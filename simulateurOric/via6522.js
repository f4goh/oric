/*
 * MOS 6522 VIA Emulator for Oric Atmos
 * Handles AY-3-8910 PSG bus control (Port A + CA2/CB2), Timers T1/T2, IRQ, and Keyboard matrix
 */
'use strict';

function VIA6522(psg) {
  // Register offsets
  var VIA_IORB  = 0x00;
  var VIA_IORA  = 0x01;
  var VIA_DDRB  = 0x02;
  var VIA_DDRA  = 0x03;
  var VIA_T1C_L = 0x04;
  var VIA_T1C_H = 0x05;
  var VIA_T1L_L = 0x06;
  var VIA_T1L_H = 0x07;
  var VIA_T2C_L = 0x08;
  var VIA_T2C_H = 0x09;
  var VIA_SR    = 0x0A;
  var VIA_ACR   = 0x0B;
  var VIA_PCR   = 0x0C;
  var VIA_IFR   = 0x0D;
  var VIA_IER   = 0x0E;
  var VIA_IORA2 = 0x0F;

  // IFR/IER bits
  var VIRQF_CA2 = 0x01;
  var VIRQF_CA1 = 0x02;
  var VIRQF_SR  = 0x04;
  var VIRQF_CB2 = 0x08;
  var VIRQF_CB1 = 0x10;
  var VIRQF_T2  = 0x20;
  var VIRQF_T1  = 0x40;

  var AYBMF_BC1  = 0x01;
  var AYBMF_BDIR = 0x02;

  // Registers & internal state
  var orb = 0, irb = 0xff, irbl = 0xff, ddrb = 0;
  var ora = 0, ira = 0xff, iral = 0xff, ddra = 0;
  var t1l_l = 0, t1l_h = 0, t1c = 0, t1run = false, t1reload = false;
  var t2l_l = 0, t2l_h = 0, t2c = 0, t2run = false, t2reload = false;
  var sr = 0, acr = 0, pcr = 0, ifr = 0, ier = 0;
  var ca1 = 0, ca2 = 0, cb1 = 0, cb2 = 0;
  var ca2pulse = false, cb2pulse = false;
  var cpuIrq = false;

  // AY-3-8910 bus state
  var ayBmode = 0;
  var ayCreg = 0;
  var ayColonnes = 0xff;

  // Optional 8x8 Oric keyboard matrix (8 rows, active low bits)
  var keyMatrix = new Uint8Array(8);
  keyMatrix.fill(0x00); // bit=1 means key pressed in that row/col

  function reset() {
    orb = 0; irb = 0xff; irbl = 0xff; ddrb = 0xb7;
    ora = 0; ira = 0xff; iral = 0xff; ddra = 0xff;
    t1l_l = 0; t1l_h = 0; t1c = 0xffff; t1run = false; t1reload = false;
    t2l_l = 0; t2l_h = 0; t2c = 0xffff; t2run = false; t2reload = false;
    sr = 0; acr = 0; pcr = 0xcc; ifr = 0; ier = 0;
    ca1 = 0; ca2 = 0; cb1 = 0; cb2 = 0;
    ca2pulse = false; cb2pulse = false;
    cpuIrq = false;
    ayBmode = 0;
    ayCreg = 0;
    ayColonnes = 0xff;
  }

  function checkIrq() {
    if ((ier & ifr) & 0x7f) {
      ifr |= 0x80;
      cpuIrq = true;
    } else {
      ifr &= 0x7f;
      cpuIrq = false;
    }
  }

  function setIrq(bit) {
    ifr |= bit;
    checkIrq();
  }

  function clrIrq(bit) {
    if (bit & VIRQF_CA1) iral = ira;
    if (bit & VIRQF_CA2) irbl = irb;
    ifr &= (~bit) & 0xff;
    checkIrq();
  }

  function readPortA() {
    return ((ora & ddra) | (ira & (~ddra & 0xff))) & 0xff;
  }

  function writePortA(mask, val) {
    ira = ((ira & (~mask & 0xff)) | (val & mask)) & 0xff;
  }

  function updateKeyboardScan() {
    var row = orb & 0x07;
    var activeCols = (~ayColonnes) & 0xff;
    var pressed = (keyMatrix[row] & activeCols) !== 0;
    if (pressed) {
      irb |= 0x08;
    } else {
      irb &= ~0x08;
    }
  }

  function ayModeset() {
    if (!psg) return;
    switch (ayBmode) {
      case (AYBMF_BDIR | AYBMF_BC1): // Latch address
        ayCreg = readPortA();
        psg.writeIO(0, ayCreg);
        break;
      case AYBMF_BDIR: { // Write data
        var dataBus = readPortA();
        psg.writeIO(1, dataBus);
        if (ayCreg === 14) {
          ayColonnes = dataBus;
          updateKeyboardScan();
        }
        break;
      }
      case AYBMF_BC1: { // Read data
        var val = psg.readReg();
        writePortA(0xff, val);
        break;
      }
      default:
        break;
    }
  }

  function aySetBcMode(bc1, bdir) {
    ayBmode = (bc1 ? AYBMF_BC1 : 0) | (bdir ? AYBMF_BDIR : 0);
    ayModeset();
  }

  function aySetCa2(val) {
    // On Oric: CA2 = BC1
    if (val) ayBmode |= AYBMF_BC1;
    else ayBmode &= ~AYBMF_BC1;
    ayModeset();
  }

  function aySetCb2(val) {
    // On Oric: CB2 = BDIR
    if (val) ayBmode |= AYBMF_BDIR;
    else ayBmode &= ~AYBMF_BDIR;
    ayModeset();
  }

  function clock(cycles) {
    if (cycles <= 0) return;

    if (ca2pulse) {
      ca2 = 1;
      aySetCa2(1);
      ca2pulse = false;
    }
    if (cb2pulse) {
      cb2 = 1;
      aySetCb2(1);
      cb2pulse = false;
    }

    // Timer 1
    var t1mode = acr & 0xc0;
    if (t1mode === 0x00 || t1mode === 0x80) {
      if (t1run && cycles > t1c) {
        setIrq(VIRQF_T1);
        if (acr & 0x80) orb |= 0x80;
        t1run = false;
      }
      t1c = (t1c - cycles) & 0xffff;
    } else {
      var crem = cycles;
      if (t1reload) {
        crem--;
        t1c = ((t1l_h << 8) | t1l_l) & 0xffff;
        t1reload = false;
      }
      while (crem > t1c) {
        crem -= (t1c + 1);
        t1c = 0xffff;
        setIrq(VIRQF_T1);
        if (acr & 0x80) orb ^= 0x80;
        if (crem === 0) {
          t1reload = true;
          break;
        }
        crem--;
        t1c = ((t1l_h << 8) | t1l_l) & 0xffff;
      }
      t1c = (t1c - crem) & 0xffff;
    }

    // Timer 2 (one-shot)
    if ((acr & 0x20) === 0) {
      var crem2 = cycles;
      if (t2reload) {
        crem2--;
        t2reload = false;
      }
      if (t2run && crem2 > t2c) {
        setIrq(VIRQF_T2);
        t2run = false;
      }
      t2c = (t2c - crem2) & 0xffff;
    }
  }

  function write(offset, data) {
    offset &= 0x0f;
    data &= 0xff;

    switch (offset) {
      case VIA_IORB:
        orb = data;
        clrIrq(VIRQF_CB1);
        switch (pcr & 0xe0) {
          case 0x00:
          case 0x40: clrIrq(VIRQF_CB2); break;
          case 0xa0: cb2pulse = true; // fallthrough
          case 0x80: cb2 = 0; aySetCb2(0); break;
        }
        updateKeyboardScan();
        break;

      case VIA_IORA:
        ora = data;
        clrIrq(VIRQF_CA1);
        switch (pcr & 0x0e) {
          case 0x00:
          case 0x04: clrIrq(VIRQF_CA2); break;
          case 0x0a: ca2pulse = true; // fallthrough
          case 0x08: ca2 = 0; aySetCa2(0); break;
        }
        ayModeset();
        break;

      case VIA_DDRB:
        ddrb = data;
        updateKeyboardScan();
        break;

      case VIA_DDRA:
        ddra = data;
        break;

      case VIA_T1C_L:
      case VIA_T1L_L:
        t1l_l = data;
        break;

      case VIA_T1C_H:
        t1l_h = data;
        t1c = ((t1l_h << 8) | t1l_l) & 0xffff;
        t1reload = true;
        clrIrq(VIRQF_T1);
        t1run = true;
        if ((acr & 0xc0) === 0x80) orb &= 0x7f;
        break;

      case VIA_T1L_H:
        t1l_h = data;
        clrIrq(VIRQF_T1);
        break;

      case VIA_T2C_L:
        t2l_l = data;
        break;

      case VIA_T2C_H:
        t2l_h = data;
        t2c = ((t2l_h << 8) | t2l_l) & 0xffff;
        t2reload = true;
        clrIrq(VIRQF_T2);
        t2run = true;
        break;

      case VIA_SR:
        sr = data;
        clrIrq(VIRQF_SR);
        break;

      case VIA_ACR:
        acr = data;
        if ((data & 0xc0) !== 0x40 && (data & 0xc0) !== 0xc0) {
          t1reload = false;
        }
        break;

      case VIA_PCR:
        pcr = data;
        switch (pcr & 0x0e) {
          case 0x0c: ca2 = 0; ca2pulse = false; break;
          case 0x0e: ca2 = 1; break;
        }
        switch (pcr & 0xe0) {
          case 0xc0: cb2 = 0; cb2pulse = false; break;
          case 0xe0: cb2 = 1; break;
        }
        // Oric: PCR bits 7..5 = CB2 (BDIR), PCR bits 3..1 = CA2 (BC1)
        // Standard Oric writes: $EE (BDIR=1,BC1=1), $EC (BDIR=1,BC1=0), $CC (BDIR=0,BC1=0)
        aySetBcMode(ca2, cb2);
        break;

      case VIA_IFR:
        if (data & VIRQF_CA1) iral = ira;
        if (data & VIRQF_CB1) irbl = irb;
        ifr &= (~data) & 0x7f;
        checkIrq();
        break;

      case VIA_IER:
        if (data & 0x80) ier |= (data & 0x7f);
        else ier &= (~data) & 0x7f;
        checkIrq();
        break;

      case VIA_IORA2:
        ora = data;
        ayModeset();
        break;
    }
  }

  function read(offset) {
    offset &= 0x0f;
    switch (offset) {
      case VIA_IORB:
        clrIrq(VIRQF_CB1);
        if ((pcr & 0xe0) === 0x00 || (pcr & 0xe0) === 0x40) clrIrq(VIRQF_CB2);
        updateKeyboardScan();
        return ((orb & ddrb) | (irb & (~ddrb & 0xff))) & 0xff;

      case VIA_IORA:
        clrIrq(VIRQF_CA1);
        switch (pcr & 0x0e) {
          case 0x00:
          case 0x04: clrIrq(VIRQF_CA2); break;
          case 0x0a: ca2pulse = true; // fallthrough
          case 0x08: ca2 = 0; aySetCa2(0); break;
        }
        return ((ora & ddra) | (ira & (~ddra & 0xff))) & 0xff;

      case VIA_DDRB: return ddrb;
      case VIA_DDRA: return ddra;

      case VIA_T1C_L:
        clrIrq(VIRQF_T1);
        return t1c & 0xff;

      case VIA_T1C_H:
        return (t1c >> 8) & 0xff;

      case VIA_T1L_L: return t1l_l;
      case VIA_T1L_H: return t1l_h;

      case VIA_T2C_L:
        clrIrq(VIRQF_T2);
        return t2c & 0xff;

      case VIA_T2C_H:
        return (t2c >> 8) & 0xff;

      case VIA_SR:
        clrIrq(VIRQF_SR);
        return sr;

      case VIA_ACR: return acr;
      case VIA_PCR: return pcr;
      case VIA_IFR: return ifr;
      case VIA_IER: return ier | 0x80;
      case VIA_IORA2:
        return ((ora & ddra) | (ira & (~ddra & 0xff))) & 0xff;
    }
    return 0xff;
  }

  function irqPending() {
    return cpuIrq;
  }

  function setKeyMatrix(row, colBit, down) {
    row &= 7;
    if (down) keyMatrix[row] |= (1 << colBit);
    else keyMatrix[row] &= ~(1 << colBit);
    updateKeyboardScan();
  }

  function getState() {
    return {
      ora: ora, orb: orb, ddra: ddra, ddrb: ddrb,
      t1c: t1c, t2c: t2c, acr: acr, pcr: pcr, ifr: ifr, ier: ier,
      ayCreg: ayCreg, ayColonnes: ayColonnes
    };
  }

  function exportFullState() {
    return {
      orb: orb, irb: irb, irbl: irbl, ddrb: ddrb,
      ora: ora, ira: ira, iral: iral, ddra: ddra,
      t1l_l: t1l_l, t1l_h: t1l_h, t1c: t1c, t1run: t1run, t1reload: t1reload,
      t2l_l: t2l_l, t2l_h: t2l_h, t2c: t2c, t2run: t2run, t2reload: t2reload,
      sr: sr, acr: acr, pcr: pcr, ifr: ifr, ier: ier,
      ca1: ca1, ca2: ca2, cb1: cb1, cb2: cb2,
      ca2pulse: ca2pulse, cb2pulse: cb2pulse, cpuIrq: cpuIrq,
      ayBmode: ayBmode, ayCreg: ayCreg, ayColonnes: ayColonnes
    };
  }

  function importFullState(s) {
    if (!s) return;
    orb = s.orb; irb = s.irb; irbl = s.irbl; ddrb = s.ddrb;
    ora = s.ora; ira = s.ira; iral = s.iral; ddra = s.ddra;
    t1l_l = s.t1l_l; t1l_h = s.t1l_h; t1c = s.t1c; t1run = s.t1run; t1reload = s.t1reload;
    t2l_l = s.t2l_l; t2l_h = s.t2l_h; t2c = s.t2c; t2run = s.t2run; t2reload = s.t2reload;
    sr = s.sr; acr = s.acr; pcr = s.pcr; ifr = s.ifr; ier = s.ier;
    ca1 = s.ca1; ca2 = s.ca2; cb1 = s.cb1; cb2 = s.cb2;
    ca2pulse = s.ca2pulse; cb2pulse = s.cb2pulse; cpuIrq = s.cpuIrq;
    ayBmode = s.ayBmode; ayCreg = s.ayCreg; ayColonnes = s.ayColonnes;
    updateKeyboardScan();
  }

  reset();

  return {
    reset: reset,
    clock: clock,
    read: read,
    write: write,
    irqPending: irqPending,
    setKeyMatrix: setKeyMatrix,
    getState: getState,
    exportFullState: exportFullState,
    importFullState: importFullState
  };
}
