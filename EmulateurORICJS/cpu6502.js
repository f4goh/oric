/*
 * Cycle-accurate MOS 6502 CPU Emulator for Oric Atmos
 */
'use strict';

function CPU6502(bus) {
  var A = 0, X = 0, Y = 0, SP = 0xfd, PC = 0xfffc, P = 0x24;
  var currentOpcodeAddr = 0;

  var FLAG_C = 0x01;
  var FLAG_Z = 0x02;
  var FLAG_I = 0x04;
  var FLAG_D = 0x08;
  var FLAG_B = 0x10;
  var FLAG_U = 0x20;
  var FLAG_V = 0x40;
  var FLAG_N = 0x80;

  function rd(addr) {
    return bus.read(addr & 0xffff, false) & 0xff;
  }

  function wr(addr, val) {
    bus.write(addr & 0xffff, val & 0xff);
  }

  function rd16(addr) {
    return rd(addr) | (rd((addr + 1) & 0xffff) << 8);
  }

  function push(v) {
    wr(0x0100 + SP, v);
    SP = (SP - 1) & 0xff;
  }

  function pop() {
    SP = (SP + 1) & 0xff;
    return rd(0x0100 + SP);
  }

  function setNZ(v) {
    v &= 0xff;
    P = (P & ~(FLAG_N | FLAG_Z)) | (v === 0 ? FLAG_Z : 0) | (v & 0x80);
    return v;
  }

  function fetch() {
    var v = rd(PC);
    PC = (PC + 1) & 0xffff;
    return v;
  }

  function fetch16() {
    var lo = fetch();
    var hi = fetch();
    return lo | (hi << 8);
  }

  function reset() {
    A = 0;
    X = 0;
    Y = 0;
    SP = 0xfd;
    P = FLAG_U | FLAG_I;
    PC = rd16(0xfffc);
    currentOpcodeAddr = PC;
  }

  function nmi() {
    push((PC >> 8) & 0xff);
    push(PC & 0xff);
    push((P & ~FLAG_B) | FLAG_U);
    P |= FLAG_I;
    PC = rd16(0xfffa);
    return 7;
  }

  function irq() {
    if (P & FLAG_I) return 0;
    push((PC >> 8) & 0xff);
    push(PC & 0xff);
    push((P & ~FLAG_B) | FLAG_U);
    P |= FLAG_I;
    PC = rd16(0xfffe);
    return 7;
  }

  function adc(val) {
    var c = (P & FLAG_C) ? 1 : 0;
    if (P & FLAG_D) {
      var lo = (A & 0x0f) + (val & 0x0f) + c;
      if (lo > 9) lo += 6;
      var hi = (A >> 4) + (val >> 4) + (lo > 0x0f ? 1 : 0);
      var bin = A + val + c;
      P &= ~(FLAG_C | FLAG_V | FLAG_N | FLAG_Z);
      if ((bin & 0xff) === 0) P |= FLAG_Z;
      if (hi & 0x08) P |= FLAG_N;
      if ((~(A ^ val) & (A ^ (hi << 4))) & 0x80) P |= FLAG_V;
      if (hi > 9) hi += 6;
      if (hi > 0x0f) P |= FLAG_C;
      A = ((hi & 0x0f) << 4) | (lo & 0x0f);
    } else {
      var sum = A + val + c;
      P &= ~(FLAG_C | FLAG_V | FLAG_N | FLAG_Z);
      if (sum > 0xff) P |= FLAG_C;
      if ((~(A ^ val) & (A ^ sum)) & 0x80) P |= FLAG_V;
      A = setNZ(sum);
    }
  }

  function sbc(val) {
    var c = (P & FLAG_C) ? 0 : 1;
    if (P & FLAG_D) {
      var lo = (A & 0x0f) - (val & 0x0f) - c;
      var borrowLo = 0;
      if (lo < 0) { lo = ((lo - 6) & 0x0f); borrowLo = 1; }
      var hi = (A >> 4) - (val >> 4) - borrowLo;
      var diff = A - val - c;
      P &= ~(FLAG_C | FLAG_V | FLAG_N | FLAG_Z);
      if ((diff & 0xff) === 0) P |= FLAG_Z;
      if (diff & 0x80) P |= FLAG_N;
      if (((A ^ val) & (A ^ diff)) & 0x80) P |= FLAG_V;
      if (diff >= 0) P |= FLAG_C;
      if (hi < 0) hi = (hi - 6) & 0x0f;
      A = ((hi & 0x0f) << 4) | (lo & 0x0f);
    } else {
      var inv = val ^ 0xff;
      var sum = A + inv + ((P & FLAG_C) ? 1 : 0);
      P &= ~(FLAG_C | FLAG_V | FLAG_N | FLAG_Z);
      if (sum > 0xff) P |= FLAG_C;
      if ((~(A ^ inv) & (A ^ sum)) & 0x80) P |= FLAG_V;
      A = setNZ(sum);
    }
  }

  function cmp(reg, val) {
    var d = reg - val;
    P = (P & ~FLAG_C) | (reg >= val ? FLAG_C : 0);
    setNZ(d);
  }

  function branch(cond) {
    var off = fetch();
    if (!cond) return 2;
    var rel = (off < 0x80) ? off : (off - 256);
    var nextPC = (PC + rel) & 0xffff;
    var extra = ((PC & 0xff00) !== (nextPC & 0xff00)) ? 2 : 1;
    PC = nextPC;
    return 2 + extra;
  }

  // Addressing helpers
  function zp()   { return fetch(); }
  function zpx()  { return (fetch() + X) & 0xff; }
  function zpy()  { return (fetch() + Y) & 0xff; }
  function abs()  { return fetch16(); }
  function absx(checkPage) {
    var base = fetch16();
    var addr = (base + X) & 0xffff;
    return { addr: addr, cross: checkPage && ((base & 0xff00) !== (addr & 0xff00)) ? 1 : 0 };
  }
  function absy(checkPage) {
    var base = fetch16();
    var addr = (base + Y) & 0xffff;
    return { addr: addr, cross: checkPage && ((base & 0xff00) !== (addr & 0xff00)) ? 1 : 0 };
  }
  function indx() {
    var zpAddr = (fetch() + X) & 0xff;
    return rd(zpAddr) | (rd((zpAddr + 1) & 0xff) << 8);
  }
  function indy(checkPage) {
    var zpAddr = fetch();
    var base = rd(zpAddr) | (rd((zpAddr + 1) & 0xff) << 8);
    var addr = (base + Y) & 0xffff;
    return { addr: addr, cross: checkPage && ((base & 0xff00) !== (addr & 0xff00)) ? 1 : 0 };
  }

  function step() {
    currentOpcodeAddr = PC;
    var op = fetch();
    var a, v, c, r;

    switch (op) {
      // BRK / RTI / RTS / JSR / JMP
      case 0x00: fetch(); push((PC >> 8) & 0xff); push(PC & 0xff); push(P | FLAG_B | FLAG_U); P |= FLAG_I; PC = rd16(0xfffe); return 7;
      case 0x40: P = (pop() & ~FLAG_B) | FLAG_U; PC = pop() | (pop() << 8); return 6;
      case 0x60: PC = ((pop() | (pop() << 8)) + 1) & 0xffff; return 6;
      case 0x20: a = fetch16(); r = (PC - 1) & 0xffff; push((r >> 8) & 0xff); push(r & 0xff); PC = a; return 6;
      case 0x4C: PC = fetch16(); return 3;
      case 0x6C: a = fetch16(); PC = rd(a) | (rd((a & 0xff00) | ((a + 1) & 0x00ff)) << 8); return 5;

      // Branches
      case 0x10: return branch((P & FLAG_N) === 0);
      case 0x30: return branch((P & FLAG_N) !== 0);
      case 0x50: return branch((P & FLAG_V) === 0);
      case 0x70: return branch((P & FLAG_V) !== 0);
      case 0x90: return branch((P & FLAG_C) === 0);
      case 0xB0: return branch((P & FLAG_C) !== 0);
      case 0xD0: return branch((P & FLAG_Z) === 0);
      case 0xF0: return branch((P & FLAG_Z) !== 0);

      // Flags & Stack & Transfers & NOP
      case 0x18: P &= ~FLAG_C; return 2;
      case 0x38: P |= FLAG_C; return 2;
      case 0x58: P &= ~FLAG_I; return 2;
      case 0x78: P |= FLAG_I; return 2;
      case 0xB8: P &= ~FLAG_V; return 2;
      case 0xD8: P &= ~FLAG_D; return 2;
      case 0xF8: P |= FLAG_D; return 2;
      case 0x08: push(P | FLAG_B | FLAG_U); return 3;
      case 0x28: P = (pop() & ~FLAG_B) | FLAG_U; return 4;
      case 0x48: push(A); return 3;
      case 0x68: A = setNZ(pop()); return 4;
      case 0xAA: X = setNZ(A); return 2;
      case 0xA8: Y = setNZ(A); return 2;
      case 0x8A: A = setNZ(X); return 2;
      case 0x98: A = setNZ(Y); return 2;
      case 0xBA: X = setNZ(SP); return 2;
      case 0x9A: SP = X; return 2;
      case 0xE8: X = setNZ(X + 1); return 2;
      case 0xCA: X = setNZ(X - 1); return 2;
      case 0xC8: Y = setNZ(Y + 1); return 2;
      case 0x88: Y = setNZ(Y - 1); return 2;
      case 0xEA: return 2;

      // LDA
      case 0xA9: A = setNZ(fetch()); return 2;
      case 0xA5: A = setNZ(rd(zp())); return 3;
      case 0xB5: A = setNZ(rd(zpx())); return 4;
      case 0xAD: A = setNZ(rd(abs())); return 4;
      case 0xBD: r = absx(true); A = setNZ(rd(r.addr)); return 4 + r.cross;
      case 0xB9: r = absy(true); A = setNZ(rd(r.addr)); return 4 + r.cross;
      case 0xA1: A = setNZ(rd(indx())); return 6;
      case 0xB1: r = indy(true); A = setNZ(rd(r.addr)); return 5 + r.cross;

      // LDX
      case 0xA2: X = setNZ(fetch()); return 2;
      case 0xA6: X = setNZ(rd(zp())); return 3;
      case 0xB6: X = setNZ(rd(zpy())); return 4;
      case 0xAE: X = setNZ(rd(abs())); return 4;
      case 0xBE: r = absy(true); X = setNZ(rd(r.addr)); return 4 + r.cross;

      // LDY
      case 0xA0: Y = setNZ(fetch()); return 2;
      case 0xA4: Y = setNZ(rd(zp())); return 3;
      case 0xB4: Y = setNZ(rd(zpx())); return 4;
      case 0xAC: Y = setNZ(rd(abs())); return 4;
      case 0xBC: r = absx(true); Y = setNZ(rd(r.addr)); return 4 + r.cross;

      // STA
      case 0x85: wr(zp(), A); return 3;
      case 0x95: wr(zpx(), A); return 4;
      case 0x8D: wr(abs(), A); return 4;
      case 0x9D: wr(absx(false).addr, A); return 5;
      case 0x99: wr(absy(false).addr, A); return 5;
      case 0x81: wr(indx(), A); return 6;
      case 0x91: wr(indy(false).addr, A); return 6;

      // STX
      case 0x86: wr(zp(), X); return 3;
      case 0x96: wr(zpy(), X); return 4;
      case 0x8E: wr(abs(), X); return 4;

      // STY
      case 0x84: wr(zp(), Y); return 3;
      case 0x94: wr(zpx(), Y); return 4;
      case 0x8C: wr(abs(), Y); return 4;

      // ADC
      case 0x69: adc(fetch()); return 2;
      case 0x65: adc(rd(zp())); return 3;
      case 0x75: adc(rd(zpx())); return 4;
      case 0x6D: adc(rd(abs())); return 4;
      case 0x7D: r = absx(true); adc(rd(r.addr)); return 4 + r.cross;
      case 0x79: r = absy(true); adc(rd(r.addr)); return 4 + r.cross;
      case 0x61: adc(rd(indx())); return 6;
      case 0x71: r = indy(true); adc(rd(r.addr)); return 5 + r.cross;

      // SBC
      case 0xE9: sbc(fetch()); return 2;
      case 0xE5: sbc(rd(zp())); return 3;
      case 0xF5: sbc(rd(zpx())); return 4;
      case 0xED: sbc(rd(abs())); return 4;
      case 0xFD: r = absx(true); sbc(rd(r.addr)); return 4 + r.cross;
      case 0xF9: r = absy(true); sbc(rd(r.addr)); return 4 + r.cross;
      case 0xE1: sbc(rd(indx())); return 6;
      case 0xF1: r = indy(true); sbc(rd(r.addr)); return 5 + r.cross;

      // AND
      case 0x29: A = setNZ(A & fetch()); return 2;
      case 0x25: A = setNZ(A & rd(zp())); return 3;
      case 0x35: A = setNZ(A & rd(zpx())); return 4;
      case 0x2D: A = setNZ(A & rd(abs())); return 4;
      case 0x3D: r = absx(true); A = setNZ(A & rd(r.addr)); return 4 + r.cross;
      case 0x39: r = absy(true); A = setNZ(A & rd(r.addr)); return 4 + r.cross;
      case 0x21: A = setNZ(A & rd(indx())); return 6;
      case 0x31: r = indy(true); A = setNZ(A & rd(r.addr)); return 5 + r.cross;

      // ORA
      case 0x09: A = setNZ(A | fetch()); return 2;
      case 0x05: A = setNZ(A | rd(zp())); return 3;
      case 0x15: A = setNZ(A | rd(zpx())); return 4;
      case 0x0D: A = setNZ(A | rd(abs())); return 4;
      case 0x1D: r = absx(true); A = setNZ(A | rd(r.addr)); return 4 + r.cross;
      case 0x19: r = absy(true); A = setNZ(A | rd(r.addr)); return 4 + r.cross;
      case 0x01: A = setNZ(A | rd(indx())); return 6;
      case 0x11: r = indy(true); A = setNZ(A | rd(r.addr)); return 5 + r.cross;

      // EOR
      case 0x49: A = setNZ(A ^ fetch()); return 2;
      case 0x45: A = setNZ(A ^ rd(zp())); return 3;
      case 0x55: A = setNZ(A ^ rd(zpx())); return 4;
      case 0x4D: A = setNZ(A ^ rd(abs())); return 4;
      case 0x5D: r = absx(true); A = setNZ(A ^ rd(r.addr)); return 4 + r.cross;
      case 0x59: r = absy(true); A = setNZ(A ^ rd(r.addr)); return 4 + r.cross;
      case 0x41: A = setNZ(A ^ rd(indx())); return 6;
      case 0x51: r = indy(true); A = setNZ(A ^ rd(r.addr)); return 5 + r.cross;

      // BIT
      case 0x24: v = rd(zp()); P = (P & ~(FLAG_N | FLAG_V | FLAG_Z)) | (v & (FLAG_N | FLAG_V)) | ((A & v) === 0 ? FLAG_Z : 0); return 3;
      case 0x2C: v = rd(abs()); P = (P & ~(FLAG_N | FLAG_V | FLAG_Z)) | (v & (FLAG_N | FLAG_V)) | ((A & v) === 0 ? FLAG_Z : 0); return 4;

      // CMP / CPX / CPY
      case 0xC9: cmp(A, fetch()); return 2;
      case 0xC5: cmp(A, rd(zp())); return 3;
      case 0xD5: cmp(A, rd(zpx())); return 4;
      case 0xCD: cmp(A, rd(abs())); return 4;
      case 0xDD: r = absx(true); cmp(A, rd(r.addr)); return 4 + r.cross;
      case 0xD9: r = absy(true); cmp(A, rd(r.addr)); return 4 + r.cross;
      case 0xC1: cmp(A, rd(indx())); return 6;
      case 0xD1: r = indy(true); cmp(A, rd(r.addr)); return 5 + r.cross;

      case 0xE0: cmp(X, fetch()); return 2;
      case 0xE4: cmp(X, rd(zp())); return 3;
      case 0xEC: cmp(X, rd(abs())); return 4;

      case 0xC0: cmp(Y, fetch()); return 2;
      case 0xC4: cmp(Y, rd(zp())); return 3;
      case 0xCC: cmp(Y, rd(abs())); return 4;

      // INC / DEC
      case 0xE6: a = zp(); wr(a, setNZ(rd(a) + 1)); return 5;
      case 0xF6: a = zpx(); wr(a, setNZ(rd(a) + 1)); return 6;
      case 0xEE: a = abs(); wr(a, setNZ(rd(a) + 1)); return 6;
      case 0xFE: a = absx(false).addr; wr(a, setNZ(rd(a) + 1)); return 7;

      case 0xC6: a = zp(); wr(a, setNZ(rd(a) - 1)); return 5;
      case 0xD6: a = zpx(); wr(a, setNZ(rd(a) - 1)); return 6;
      case 0xCE: a = abs(); wr(a, setNZ(rd(a) - 1)); return 6;
      case 0xDE: a = absx(false).addr; wr(a, setNZ(rd(a) - 1)); return 7;

      // ASL
      case 0x0A: P = (P & ~FLAG_C) | ((A >> 7) & 1); A = setNZ(A << 1); return 2;
      case 0x06: a = zp(); v = rd(a); P = (P & ~FLAG_C) | ((v >> 7) & 1); wr(a, setNZ(v << 1)); return 5;
      case 0x16: a = zpx(); v = rd(a); P = (P & ~FLAG_C) | ((v >> 7) & 1); wr(a, setNZ(v << 1)); return 6;
      case 0x0E: a = abs(); v = rd(a); P = (P & ~FLAG_C) | ((v >> 7) & 1); wr(a, setNZ(v << 1)); return 6;
      case 0x1E: a = absx(false).addr; v = rd(a); P = (P & ~FLAG_C) | ((v >> 7) & 1); wr(a, setNZ(v << 1)); return 7;

      // LSR
      case 0x4A: P = (P & ~FLAG_C) | (A & 1); A = setNZ(A >> 1); return 2;
      case 0x46: a = zp(); v = rd(a); P = (P & ~FLAG_C) | (v & 1); wr(a, setNZ(v >> 1)); return 5;
      case 0x56: a = zpx(); v = rd(a); P = (P & ~FLAG_C) | (v & 1); wr(a, setNZ(v >> 1)); return 6;
      case 0x4E: a = abs(); v = rd(a); P = (P & ~FLAG_C) | (v & 1); wr(a, setNZ(v >> 1)); return 6;
      case 0x5E: a = absx(false).addr; v = rd(a); P = (P & ~FLAG_C) | (v & 1); wr(a, setNZ(v >> 1)); return 7;

      // ROL
      case 0x2A: c = (P & FLAG_C) ? 1 : 0; P = (P & ~FLAG_C) | ((A >> 7) & 1); A = setNZ((A << 1) | c); return 2;
      case 0x26: a = zp(); v = rd(a); c = (P & FLAG_C) ? 1 : 0; P = (P & ~FLAG_C) | ((v >> 7) & 1); wr(a, setNZ((v << 1) | c)); return 5;
      case 0x36: a = zpx(); v = rd(a); c = (P & FLAG_C) ? 1 : 0; P = (P & ~FLAG_C) | ((v >> 7) & 1); wr(a, setNZ((v << 1) | c)); return 6;
      case 0x2E: a = abs(); v = rd(a); c = (P & FLAG_C) ? 1 : 0; P = (P & ~FLAG_C) | ((v >> 7) & 1); wr(a, setNZ((v << 1) | c)); return 6;
      case 0x3E: a = absx(false).addr; v = rd(a); c = (P & FLAG_C) ? 1 : 0; P = (P & ~FLAG_C) | ((v >> 7) & 1); wr(a, setNZ((v << 1) | c)); return 7;

      // ROR
      case 0x6A: c = (P & FLAG_C) ? 0x80 : 0; P = (P & ~FLAG_C) | (A & 1); A = setNZ((A >> 1) | c); return 2;
      case 0x66: a = zp(); v = rd(a); c = (P & FLAG_C) ? 0x80 : 0; P = (P & ~FLAG_C) | (v & 1); wr(a, setNZ((v >> 1) | c)); return 5;
      case 0x76: a = zpx(); v = rd(a); c = (P & FLAG_C) ? 0x80 : 0; P = (P & ~FLAG_C) | (v & 1); wr(a, setNZ((v >> 1) | c)); return 6;
      case 0x6E: a = abs(); v = rd(a); c = (P & FLAG_C) ? 0x80 : 0; P = (P & ~FLAG_C) | (v & 1); wr(a, setNZ((v >> 1) | c)); return 6;
      case 0x7E: a = absx(false).addr; v = rd(a); c = (P & FLAG_C) ? 0x80 : 0; P = (P & ~FLAG_C) | (v & 1); wr(a, setNZ((v >> 1) | c)); return 7;

      default:
        return 2;
    }
  }

  return {
    reset: reset,
    step: step,
    irq: irq,
    nmi: nmi,
    getCurrentOpcodeAddr: function () { return currentOpcodeAddr; },
    getRegs: function () { return { A: A, X: X, Y: Y, SP: SP, PC: PC, P: P }; },
    setRegs: function (r) {
      if (r.A !== undefined) A = r.A & 0xff;
      if (r.X !== undefined) X = r.X & 0xff;
      if (r.Y !== undefined) Y = r.Y & 0xff;
      if (r.SP !== undefined) SP = r.SP & 0xff;
      if (r.PC !== undefined) PC = r.PC & 0xffff;
      if (r.P !== undefined) P = (r.P & 0xff) | FLAG_U;
    }
  };
}
