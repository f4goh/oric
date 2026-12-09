/*
 * MOS 6551 ACIA (UART) Emulator for Oric Atmos
 * Ported from acia6551.c ($031C-$031F)
 */
'use strict';

function ACIA6551(onTxByte) {
  var ACIA_RXDATA  = 0;
  var ACIA_TXDATA  = 0;
  var ACIA_STATUS  = 1;
  var ACIA_COMMAND = 2;
  var ACIA_CONTROL = 3;

  var ASTF_IRQ       = 0x80;
  var ASTF_DSR       = 0x40;
  var ASTF_CARRIER   = 0x20;
  var ASTF_TXEMPTY   = 0x10;
  var ASTF_RXDATA    = 0x08;
  var ASTF_OVRUNERR  = 0x04;

  var ACOMF_DTR      = 0x01;
  var ACOMF_IRQDIS   = 0x02;
  var ACOMF_TXCON    = 0x0C;
  var ACOMF_ECHO     = 0x10;

  var ACONF_BAUD     = 0x0F;
  var ACONF_SRC      = 0x10;
  var ACONF_WLEN     = 0x60;

  var BAUDRATES = [
    0, 50, 75, 110, 134, 150, 300, 600,
    1200, 1800, 2400, 3600, 4800, 7200, 9600, 19200
  ];

  var regs = new Uint8Array(4);
  var rxQueue = [];
  var bitmask = 0xff;
  var rxEnabled = false;
  var txEnabled = false;
  var irqRx = false;
  var irqTx = false;
  var echoMode = false;
  var baudrate = 0;
  var frameCycles = 0;
  var cycleAccum = 0;

  function updateParams() {
    var wlen = 8 - ((regs[ACIA_CONTROL] & ACONF_WLEN) >> 5);
    if (wlen === 5) bitmask = 0x1f;
    else if (wlen === 6) bitmask = 0x3f;
    else if (wlen === 7) bitmask = 0x7f;
    else bitmask = 0xff;

    rxEnabled = (regs[ACIA_COMMAND] & ACOMF_DTR) !== 0;
    irqRx = rxEnabled && ((regs[ACIA_COMMAND] & ACOMF_IRQDIS) === 0);

    var txcon = (regs[ACIA_COMMAND] & ACOMF_TXCON) >> 2;
    if (txcon === 1) {
      txEnabled = true; irqTx = true;
    } else if (txcon === 2) {
      txEnabled = true; irqTx = false;
    } else {
      // Allow TX if DTR or default UART usage
      txEnabled = (txcon !== 0);
      irqTx = false;
    }

    echoMode = (regs[ACIA_COMMAND] & ACOMF_ECHO) !== 0;
    baudrate = BAUDRATES[regs[ACIA_CONTROL] & ACONF_BAUD];
    if (baudrate > 0) {
      frameCycles = Math.max(100, Math.floor((1000000 * 10) / baudrate));
    } else {
      frameCycles = 0;
    }
  }

  function reset() {
    regs[0] = 0;
    regs[ACIA_STATUS] = ASTF_TXEMPTY | ASTF_CARRIER | ASTF_DSR;
    regs[ACIA_COMMAND] = ACOMF_IRQDIS;
    regs[ACIA_CONTROL] = 0;
    rxQueue = [];
    cycleAccum = 0;
    updateParams();
  }

  function clock(cycles) {
    if ((regs[ACIA_CONTROL] & ACONF_SRC) === 0 || frameCycles === 0) {
      return;
    }
    cycleAccum += cycles;
    while (cycleAccum >= frameCycles) {
      cycleAccum -= frameCycles;

      if (txEnabled && (regs[ACIA_STATUS] & ASTF_TXEMPTY) === 0) {
        var txByte = regs[0];
        regs[ACIA_STATUS] |= ASTF_TXEMPTY;
        if (irqTx) regs[ACIA_STATUS] |= ASTF_IRQ;
        if (typeof onTxByte === 'function') onTxByte(txByte);
        if (echoMode && typeof onTxByte === 'function') onTxByte(txByte);
      }

      if (rxEnabled && rxQueue.length > 0 && (regs[ACIA_STATUS] & ASTF_RXDATA) === 0) {
        var rxByte = rxQueue.shift() & bitmask;
        regs[0] = rxByte;
        regs[ACIA_STATUS] |= ASTF_RXDATA;
        if (irqRx) regs[ACIA_STATUS] |= ASTF_IRQ;
      }
    }
    regs[ACIA_STATUS] |= (ASTF_CARRIER | ASTF_DSR);
  }

  function write(offset, data) {
    offset &= 3;
    data &= 0xff;
    switch (offset) {
      case 0: // TXDATA
        regs[0] = data & bitmask;
        regs[ACIA_STATUS] &= ~ASTF_TXEMPTY;
        // If internal baud clock is not configured yet, still flush on next clock if enabled
        break;
      case ACIA_STATUS: // Programmed Reset
        regs[ACIA_COMMAND] = (regs[ACIA_COMMAND] & 0xe0) | ACOMF_IRQDIS;
        regs[ACIA_STATUS] &= ~ASTF_OVRUNERR;
        updateParams();
        break;
      case ACIA_COMMAND:
        regs[ACIA_COMMAND] = data;
        updateParams();
        break;
      case ACIA_CONTROL:
        regs[ACIA_CONTROL] = data;
        updateParams();
        break;
    }
  }

  function read(offset) {
    offset &= 3;
    var val = regs[offset];
    if (offset === 0) {
      // If rxQueue has pending byte and ASTF_RXDATA wasn't clocked yet, serve it
      if ((regs[ACIA_STATUS] & ASTF_RXDATA) === 0 && rxQueue.length > 0) {
        val = rxQueue.shift() & bitmask;
        regs[0] = val;
      }
      regs[ACIA_STATUS] &= ~(0x01 | 0x02 | ASTF_OVRUNERR | ASTF_RXDATA);
    } else if (offset === ACIA_STATUS) {
      regs[ACIA_STATUS] &= ~ASTF_IRQ;
    }
    return val;
  }

  function pushRxBytes(bytes) {
    for (var i = 0; i < bytes.length; i++) {
      rxQueue.push(bytes[i] & 0xff);
    }
  }

  function irqPending() {
    return (regs[ACIA_STATUS] & ASTF_IRQ) !== 0;
  }

  reset();

  return {
    reset: reset,
    clock: clock,
    write: write,
    read: read,
    pushRxBytes: pushRxBytes,
    irqPending: irqPending,
    getRegs: function () { return regs; }
  };
}
