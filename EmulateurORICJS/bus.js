/*
 * Oric Atmos + Microdisc System Bus
 * Ported from bus.c (oric-emu-dsk)
 */
'use strict';

function OricBus(ula, tape, microdisc, via, psg, acia) {
  var ram = new Uint8Array(0x10000);
  var overlayRam = new Uint8Array(0x4000);
  var oricRom = new Uint8Array(0x4000);
  var microdiscRom = new Uint8Array(0x2000);

  var latchedTape = 0;
  var cpu = null;
  var totalCycles = 0;

  function decodeB64(b64, dst) {
    if (typeof b64 !== 'string') return;
    var bin = atob(b64);
    for (var i = 0; i < bin.length && i < dst.length; i++) {
      dst[i] = bin.charCodeAt(i);
    }
  }

  decodeB64(typeof ORIC_ROM_B64 !== 'undefined' ? ORIC_ROM_B64 : '', oricRom);
  decodeB64(typeof MICRODISC_ROM_B64 !== 'undefined' ? MICRODISC_ROM_B64 : '', microdiscRom);

  function initDramPattern(buf) {
    for (var i = 0; i < buf.length; i += 256) {
      buf.fill(0x00, i, Math.min(i + 128, buf.length));
      buf.fill(0xff, i + 128, Math.min(i + 256, buf.length));
    }
  }

  function handleBangCommand() {
    var cmd = '';
    for (var i = 0; i < 64; i++) {
      var c = ram[0x0036 + i];
      if (c === 0) break;
      cmd += String.fromCharCode(c).toUpperCase();
    }
    if (cmd.indexOf('EJECT') === 0) {
      tape.eject();
    } else if (cmd.indexOf('REWIND') === 0) {
      tape.rewind();
    }
    var ptr = ((ram[0x00ea] << 8) | ram[0x00e9]) + cmd.length;
    ram[0x00e9] = ptr & 0xff;
    ram[0x00ea] = (ptr >> 8) & 0xff;
  }

  function write(addr, val) {
    addr &= 0xffff;
    val &= 0xff;
    if (addr >= 0xc000) {
      if (microdisc.romdis() && !(microdisc.diskrom() && addr >= 0xe000)) {
        overlayRam[addr & 0x3fff] = val;
      }
      return;
    }
    if (addr >= 0x0300 && addr < 0x0400) {
      if (microdisc.isEnabled() &&
          (addr === 0x0314 || addr === 0x0318 || (addr >= 0x0310 && addr <= 0x0313))) {
        var opPc = cpu ? cpu.getCurrentOpcodeAddr() : 0;
        microdisc.write(addr, val, opPc);
        return;
      }
      if (acia && addr >= 0x031c && addr <= 0x031f) {
        acia.write(addr & 3, val);
        return;
      }
      via.write(addr & 0x0f, val);
      return;
    }
    ram[addr] = val;
  }

  function read(addr, isDbg) {
    addr &= 0xffff;
    if (addr >= 0xc000) {
      if (microdisc.romdis()) {
        if (microdisc.diskrom() && addr >= 0xe000) {
          return microdiscRom[addr & 0x1fff];
        }
        return overlayRam[addr & 0x3fff];
      }
      if (!isDbg && cpu) {
        var opPc = cpu.getCurrentOpcodeAddr();
        switch (addr) {
          case 0xe4ac:
            if (opPc === 0xe4ac) tape.onE4AC();
            break;
          case 0xe735:
          case 0xe736:
            if (opPc === 0xe735) {
              if (addr === 0xe735) {
                tape.onE735();
                return 0xa2; // LDX #$00
              }
              return 0x00;
            }
            break;
          case 0xe737:
            if (opPc === 0xe737) return 0x60; // RTS
            break;
          case 0xe6c9:
          case 0xe6ca:
            if (opPc === 0xe6c9) {
              if (addr === 0xe6c9) {
                latchedTape = tape.readByte();
                return 0xa9; // LDA #byte
              }
              return latchedTape;
            }
            break;
          case 0xe6cb:
            if (opPc === 0xe6cb) return 0x60; // RTS
            break;
          case 0xe92c:
          case 0xe92d:
          case 0xe92e:
            if (opPc === 0xe92c) {
              if (addr === 0xe92c) {
                tape.csave(ram);
                return 0x4c; // JMP $E93B
              }
              return (addr === 0xe92d) ? 0x3b : 0xe9;
            }
            break;
          case 0xcd13:
            if (opPc === 0xcd13) {
              handleBangCommand();
              return 0x60; // RTS
            }
            break;
          case 0xf5dc:
          case 0xf5dd:
            if (opPc === addr) return 0xea; // NOP
            break;
        }
      }
      return oricRom[addr & 0x3fff];
    }

    if (addr >= 0x0300 && addr < 0x0400) {
      if (microdisc.isEnabled() &&
          (addr === 0x0314 || addr === 0x0318 || (addr >= 0x0310 && addr <= 0x0313))) {
        if (isDbg) {
          return (addr === 0x0310) ? microdisc.wdStatusReg() : microdisc.statusReg();
        }
        return microdisc.read(addr);
      }
      if (acia && addr >= 0x031c && addr <= 0x031f) {
        if (isDbg) return acia.getRegs()[addr & 3];
        return acia.read(addr & 3);
      }
      if (isDbg) {
        var vs = via.getState();
        var off = addr & 0x0f;
        if (off === 0) return vs.orb;
        if (off === 1 || off === 15) return vs.ora;
        if (off === 12) return vs.pcr;
        if (off === 13) return vs.ifr;
        if (off === 14) return vs.ier | 0x80;
        return 0xff;
      }
      return via.read(addr & 0x0f);
    }

    return ram[addr];
  }

  function reset() {
    initDramPattern(ram);
    initDramPattern(overlayRam);
    via.reset();
    if (acia) acia.reset();
    psg.reset();
    ula.reset();
    microdisc.reset();
    if (cpu) cpu.reset();
  }

  function stepInstruction() {
    if (!cpu) return 0;
    var cycles = cpu.step();
    via.clock(cycles);
    if (acia) acia.clock(cycles);
    microdisc.tick(cycles);
    psg.stepCycles(cycles);

    if (via.irqPending() || microdisc.irqPending() || (acia && acia.irqPending())) {
      var irqCycles = cpu.irq();
      if (irqCycles > 0) {
        via.clock(irqCycles);
        if (acia) acia.clock(irqCycles);
        microdisc.tick(irqCycles);
        psg.stepCycles(irqCycles);
        cycles += irqCycles;
      }
    }
    totalCycles += cycles;
    return cycles;
  }

  function runCycles(budget) {
    var used = 0;
    while (used < budget) {
      used += stepInstruction();
    }
    return used;
  }

  function triggerNmi() {
    if (!cpu) return;
    var c = cpu.nmi();
    via.clock(c);
    microdisc.tick(c);
    psg.stepCycles(c);
  }

  // Snapshot .SNA export/import (JSON-wrapped or binary)
  function exportSnapshot() {
    var regs = cpu.getRegs();
    var snap = {
      magic: 'ORIC_SNA_V1',
      regs: regs,
      pattr: ula.getPattr(),
      microdiscEnabled: microdisc.isEnabled(),
      ram: Array.from(ram),
      overlayRam: Array.from(overlayRam)
    };
    return new Blob([JSON.stringify(snap)], { type: 'application/json' });
  }

  function importSnapshot(text) {
    try {
      var snap = JSON.parse(text);
      if (!snap || snap.magic !== 'ORIC_SNA_V1') return false;
      ram.set(snap.ram);
      if (snap.overlayRam) overlayRam.set(snap.overlayRam);
      cpu.setRegs(snap.regs);
      ula.setPattr(snap.pattr || 0);
      if (typeof snap.microdiscEnabled === 'boolean') {
        microdisc.setEnabled(snap.microdiscEnabled);
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  return {
    attachCPU: function (c) { cpu = c; },
    read: read,
    write: write,
    reset: reset,
    stepInstruction: stepInstruction,
    runCycles: runCycles,
    triggerNmi: triggerNmi,
    ram: ram,
    exportSnapshot: exportSnapshot,
    importSnapshot: importSnapshot,
    getTotalCycles: function () { return totalCycles; }
  };
}
