/*
 * Oric Atmos F3 6502 Mini-Monitor & Wozniak Mini-Assembler (40x28 OSD)
 * Ported from monitor.c & woz_asm.c
 */
'use strict';

function OricMonitor(ula, bus, cpu, tape, microdisc) {
  var active = false;
  var lines = [];
  var inputLine = '';
  var asmMode = false;
  var asmAddr = 0x0600;
  var curMemAddr = 0x0400;
  var curDisAddr = 0x0400;

  // 6502 Disassembler table (mnemonic + addressing mode)
  var OPS = {
    0x00:['BRK','imp'], 0x01:['ORA','inx'], 0x05:['ORA','zp'], 0x06:['ASL','zp'], 0x08:['PHP','imp'], 0x09:['ORA','imm'], 0x0A:['ASL','acc'], 0x0D:['ORA','abs'], 0x0E:['ASL','abs'],
    0x10:['BPL','rel'], 0x11:['ORA','iny'], 0x15:['ORA','zpx'], 0x16:['ASL','zpx'], 0x18:['CLC','imp'], 0x19:['ORA','aby'], 0x1D:['ORA','abx'], 0x1E:['ASL','abx'],
    0x20:['JSR','abs'], 0x21:['AND','inx'], 0x24:['BIT','zp'], 0x25:['AND','zp'], 0x26:['ROL','zp'], 0x28:['PLP','imp'], 0x29:['AND','imm'], 0x2A:['ROL','acc'], 0x2C:['BIT','abs'], 0x2D:['AND','abs'], 0x2E:['ROL','abs'],
    0x30:['BMI','rel'], 0x31:['AND','iny'], 0x35:['AND','zpx'], 0x36:['ROL','zpx'], 0x38:['SEC','imp'], 0x39:['AND','aby'], 0x3D:['AND','abx'], 0x3E:['ROL','abx'],
    0x40:['RTI','imp'], 0x41:['EOR','inx'], 0x45:['EOR','zp'], 0x46:['LSR','zp'], 0x48:['PHA','imp'], 0x49:['EOR','imm'], 0x4A:['LSR','acc'], 0x4C:['JMP','abs'], 0x4D:['EOR','abs'], 0x4E:['LSR','abs'],
    0x50:['BVC','rel'], 0x51:['EOR','iny'], 0x55:['EOR','zpx'], 0x56:['LSR','zpx'], 0x58:['CLI','imp'], 0x59:['EOR','aby'], 0x5D:['EOR','abx'], 0x5E:['LSR','abx'],
    0x60:['RTS','imp'], 0x61:['ADC','inx'], 0x65:['ADC','zp'], 0x66:['ROR','zp'], 0x68:['PLA','imp'], 0x69:['ADC','imm'], 0x6A:['ROR','acc'], 0x6C:['JMP','ind'], 0x6D:['ADC','abs'], 0x6E:['ROR','abs'],
    0x70:['BVS','rel'], 0x71:['ADC','iny'], 0x75:['ADC','zpx'], 0x76:['ROR','zpx'], 0x78:['SEI','imp'], 0x79:['ADC','aby'], 0x7D:['ADC','abx'], 0x7E:['ROR','abx'],
    0x81:['STA','inx'], 0x84:['STY','zp'], 0x85:['STA','zp'], 0x86:['STX','zp'], 0x88:['DEY','imp'], 0x8A:['TXA','imp'], 0x8C:['STY','abs'], 0x8D:['STA','abs'], 0x8E:['STX','abs'],
    0x90:['BCC','rel'], 0x91:['STA','iny'], 0x94:['STY','zpx'], 0x95:['STA','zpx'], 0x96:['STX','zpy'], 0x98:['TYA','imp'], 0x99:['STA','aby'], 0x9A:['TXS','imp'], 0x9D:['STA','abx'],
    0xA0:['LDY','imm'], 0xA1:['LDA','inx'], 0xA2:['LDX','imm'], 0xA4:['LDY','zp'], 0xA5:['LDA','zp'], 0xA6:['LDX','zp'], 0xA8:['TAY','imp'], 0xA9:['LDA','imm'], 0xAA:['TAX','imp'], 0xAC:['LDY','abs'], 0xAD:['LDA','abs'], 0xAE:['LDX','abs'],
    0xB0:['BCS','rel'], 0xB1:['LDA','iny'], 0xB4:['LDY','zpx'], 0xB5:['LDA','zpx'], 0xB6:['LDX','zpy'], 0xB8:['CLV','imp'], 0xB9:['LDA','aby'], 0xBA:['TSX','imp'], 0xBC:['LDY','abx'], 0xBD:['LDA','abx'], 0xBE:['LDX','aby'],
    0xC0:['CPY','imm'], 0xC1:['CMP','inx'], 0xC4:['CPY','zp'], 0xC5:['CMP','zp'], 0xC6:['DEC','zp'], 0xC8:['INY','imp'], 0xC9:['CMP','imm'], 0xCA:['DEX','imp'], 0xCC:['CPY','abs'], 0xCD:['CMP','abs'], 0xCE:['DEC','abs'],
    0xD0:['BNE','rel'], 0xD1:['CMP','iny'], 0xD5:['CMP','zpx'], 0xD6:['DEC','zpx'], 0xD8:['CLD','imp'], 0xD9:['CMP','aby'], 0xDD:['CMP','abx'], 0xDE:['DEC','abx'],
    0xE0:['CPX','imm'], 0xE1:['SBC','inx'], 0xE4:['CPX','zp'], 0xE5:['SBC','zp'], 0xE6:['INC','zp'], 0xE8:['INX','imp'], 0xE9:['SBC','imm'], 0xEA:['NOP','imp'], 0xEC:['CPX','abs'], 0xED:['SBC','abs'], 0xEE:['INC','abs'],
    0xF0:['BEQ','rel'], 0xF1:['SBC','iny'], 0xF5:['SBC','zpx'], 0xF6:['INC','zpx'], 0xF8:['SED','imp'], 0xF9:['SBC','aby'], 0xFD:['SBC','abx'], 0xFE:['INC','abx']
  };

  function hex2(v) { return (v & 0xff).toString(16).toUpperCase().padStart(2, '0'); }
  function hex4(v) { return (v & 0xffff).toString(16).toUpperCase().padStart(4, '0'); }

  function printLine(txt) {
    lines.push(txt.slice(0, 38));
    if (lines.length > 24) lines = lines.slice(lines.length - 24);
  }

  function redraw() {
    var scr = ula.ramMoni;
    for (var y = 0; y < 28; y++) {
      var row = y * 40;
      scr[row] = 0x10; // PAPER Black
      scr[row + 1] = 0x07; // INK White
      for (var x = 2; x < 40; x++) scr[row + x] = 0x20;
    }

    // Header
    scr[0] = 0x14; scr[1] = 0x03; // Blue paper, Yellow ink
    var hdr = 'MONITEUR 6502 (F3)   H:AIDE   Q:QUITTER';
    for (var i = 0; i < hdr.length && 2 + i < 40; i++) scr[2 + i] = hdr.charCodeAt(i);

    // Status line (row 1): registers
    var r = cpu.getRegs();
    var flags = ((r.P & 0x80)?'N':'-') + ((r.P & 0x40)?'V':'-') + '-' + ((r.P & 0x10)?'B':'-') +
                ((r.P & 0x08)?'D':'-') + ((r.P & 0x04)?'I':'-') + ((r.P & 0x02)?'Z':'-') + ((r.P & 0x01)?'C':'-');
    var regLine = 'PC:' + hex4(r.PC) + ' A:' + hex2(r.A) + ' X:' + hex2(r.X) + ' Y:' + hex2(r.Y) + ' S:' + hex2(r.SP) + ' ' + flags;
    scr[40] = 0x10; scr[41] = 0x06; // Cyan
    for (var j = 0; j < regLine.length && 2 + j < 40; j++) scr[42 + j] = regLine.charCodeAt(j);

    // Output lines (rows 2..25)
    for (var l = 0; l < lines.length && l < 24; l++) {
      var rOff = (2 + l) * 40;
      var txt = lines[l];
      for (var c = 0; c < txt.length && 2 + c < 40; c++) {
        scr[rOff + 2 + c] = txt.charCodeAt(c);
      }
    }

    // Prompt line (row 27) - use inverse space (0xA0) for block cursor instead of '_' (0x5F='£' on Oric)
    var pOff = 27 * 40;
    scr[pOff] = 0x14; scr[pOff + 1] = 0x07;
    var prompt = (asmMode ? (hex4(asmAddr) + ': ') : '> ') + inputLine + String.fromCharCode(0xA0);
    for (var k = 0; k < prompt.length && 2 + k < 40; k++) {
      scr[pOff + 2 + k] = prompt.charCodeAt(k);
    }
  }

  function disassembleOne(addr) {
    var op = bus.read(addr, true);
    var info = OPS[op];
    if (!info) return { text: hex4(addr) + ': ' + hex2(op) + '       ???', len: 1 };
    var mn = info[0], mode = info[1];
    var b1 = bus.read(addr + 1, true);
    var b2 = bus.read(addr + 2, true);
    var operand = '', len = 1, bytesStr = hex2(op);

    if (mode === 'imp' || mode === 'acc') {
      operand = (mode === 'acc') ? 'A' : '';
    } else if (mode === 'imm') {
      operand = '#$' + hex2(b1); len = 2; bytesStr += ' ' + hex2(b1);
    } else if (mode === 'zp') {
      operand = '$' + hex2(b1); len = 2; bytesStr += ' ' + hex2(b1);
    } else if (mode === 'zpx') {
      operand = '$' + hex2(b1) + ',X'; len = 2; bytesStr += ' ' + hex2(b1);
    } else if (mode === 'zpy') {
      operand = '$' + hex2(b1) + ',Y'; len = 2; bytesStr += ' ' + hex2(b1);
    } else if (mode === 'inx') {
      operand = '($' + hex2(b1) + ',X)'; len = 2; bytesStr += ' ' + hex2(b1);
    } else if (mode === 'iny') {
      operand = '($' + hex2(b1) + '),Y'; len = 2; bytesStr += ' ' + hex2(b1);
    } else if (mode === 'rel') {
      var rel = (b1 < 0x80) ? b1 : (b1 - 256);
      operand = '$' + hex4((addr + 2 + rel) & 0xffff); len = 2; bytesStr += ' ' + hex2(b1);
    } else if (mode === 'abs') {
      operand = '$' + hex4(b1 | (b2 << 8)); len = 3; bytesStr += ' ' + hex2(b1) + ' ' + hex2(b2);
    } else if (mode === 'abx') {
      operand = '$' + hex4(b1 | (b2 << 8)) + ',X'; len = 3; bytesStr += ' ' + hex2(b1) + ' ' + hex2(b2);
    } else if (mode === 'aby') {
      operand = '$' + hex4(b1 | (b2 << 8)) + ',Y'; len = 3; bytesStr += ' ' + hex2(b1) + ' ' + hex2(b2);
    } else if (mode === 'ind') {
      operand = '($' + hex4(b1 | (b2 << 8)) + ')'; len = 3; bytesStr += ' ' + hex2(b1) + ' ' + hex2(b2);
    }
    return {
      text: hex4(addr) + ': ' + bytesStr.padEnd(9, ' ') + mn + ' ' + operand,
      len: len
    };
  }

  // Oric Atmos v1.1 ROM symbols (from oric-atmos/woz_asm.c)
  var ORIC_SYMS = {
    CLS: 0xCCCE, PRINT: 0xF77C, COUT: 0xF77C, GETKEY: 0xEB78, RDKEY: 0xEB78,
    GETCHAR: 0x023B, TEXT: 0xEC21, HIRES: 0xEC33, CURSET: 0xF0C8, CURMOV: 0xF0FD,
    DRAW: 0xF110, CHAR: 0xF12D, PAPER: 0xF204, INK: 0xF210, CIRCLE: 0xF37F,
    EXPLODE: 0xFACB, ZAP: 0xFAE1, SHOOT: 0xFB14, PING: 0xFB2A, SOUND: 0xFA86,
    SCREEN: 0xBB80, SCR: 0xBB80, HIRESRAM: 0xA000
  };

  function assembleWozLine(line) {
    var s = line.trim().toUpperCase();
    if (!s) { asmMode = false; return; }
    var m = s.match(/^([A-Z.]{2,6})(?:\s+(.*))?$/);
    if (!m) { printLine('ERR SYNTAXE WOZ'); return; }
    var mn = m[1], arg = (m[2] || '').trim();

    if (mn === 'ASC' || mn === '.TEXT') {
      var sm = line.trim().match(/^(?:ASC|\.TEXT)\s+"([^"]*)"/i);
      if (!sm) { printLine('ERR: ASC "TEXTE"'); return; }
      var str = sm[1];
      for (var si = 0; si < str.length; si++) {
        bus.write((asmAddr + si) & 0xffff, str.charCodeAt(si) & 0xff);
      }
      printLine(hex4(asmAddr) + ': ASC "' + str + '"');
      asmAddr = (asmAddr + str.length) & 0xffff;
      return;
    }

    var mode = 'imp', val = 0;

    if (!arg) {
      mode = 'imp';
    } else if (arg === 'A') {
      mode = 'acc';
    } else if (arg.startsWith('#$')) {
      mode = 'imm'; val = parseInt(arg.slice(2), 16);
    } else if (arg.startsWith('#')) {
      mode = 'imm'; val = parseInt(arg.slice(1), 10);
    } else if (/^\(\$[0-9A-F]{1,2},X\)$/.test(arg)) {
      mode = 'inx'; val = parseInt(arg.slice(2, -3), 16);
    } else if (/^\(\$[0-9A-F]{1,2}\),Y$/.test(arg)) {
      mode = 'iny'; val = parseInt(arg.slice(2, -3), 16);
    } else if (/^\(\$[0-9A-F]{1,4}\)$/.test(arg)) {
      mode = 'ind'; val = parseInt(arg.slice(2, -1), 16);
    } else if (/^\$[0-9A-F]{1,2},X$/.test(arg)) {
      mode = 'zpx'; val = parseInt(arg.slice(1, -2), 16);
    } else if (/^\$[0-9A-F]{1,2},Y$/.test(arg)) {
      mode = 'zpy'; val = parseInt(arg.slice(1, -2), 16);
    } else if (/^\$[0-9A-F]{3,4},X$/.test(arg)) {
      mode = 'abx'; val = parseInt(arg.slice(1, -2), 16);
    } else if (/^\$[0-9A-F]{3,4},Y$/.test(arg)) {
      mode = 'aby'; val = parseInt(arg.slice(1, -2), 16);
    } else if (/^\$[0-9A-F]{1,2}$/.test(arg)) {
      val = parseInt(arg.slice(1), 16);
      mode = 'zp';
    } else if (/^\$[0-9A-F]{3,4}$/.test(arg)) {
      val = parseInt(arg.slice(1), 16);
      mode = 'abs';
    } else if (ORIC_SYMS[arg] !== undefined) {
      val = ORIC_SYMS[arg];
      mode = 'abs';
    } else if (/^[A-Z]+,X$/.test(arg) && ORIC_SYMS[arg.slice(0, -2)] !== undefined) {
      val = ORIC_SYMS[arg.slice(0, -2)];
      mode = 'abx';
    } else if (/^[A-Z]+,Y$/.test(arg) && ORIC_SYMS[arg.slice(0, -2)] !== undefined) {
      val = ORIC_SYMS[arg.slice(0, -2)];
      mode = 'aby';
    } else {
      printLine('ERR OPERANDE: ' + arg);
      return;
    }

    // Check branch (rel)
    var foundOp = -1;
    var foundMode = mode;
    for (var codeStr in OPS) {
      var code = parseInt(codeStr, 10);
      if (OPS[code][0] !== mn) continue;
      if (OPS[code][1] === 'rel' && (mode === 'zp' || mode === 'abs')) {
        foundOp = code; foundMode = 'rel'; break;
      }
      if (OPS[code][1] === mode) { foundOp = code; break; }
      if (mode === 'imp' && OPS[code][1] === 'acc') { foundOp = code; foundMode = 'acc'; break; }
    }
    if (foundOp < 0) { printLine('ERR OPCODE/MODE'); return; }

    bus.write(asmAddr, foundOp);
    var len = 1;
    if (foundMode === 'rel') {
      var rel = val - (asmAddr + 2);
      if (rel < -128 || rel > 127) { printLine('ERR BRANCH RANGE'); return; }
      bus.write(asmAddr + 1, rel & 0xff);
      len = 2;
    } else if (foundMode === 'imm' || foundMode === 'zp' || foundMode === 'zpx' || foundMode === 'zpy' || foundMode === 'inx' || foundMode === 'iny') {
      bus.write(asmAddr + 1, val & 0xff);
      len = 2;
    } else if (foundMode === 'abs' || foundMode === 'abx' || foundMode === 'aby' || foundMode === 'ind') {
      bus.write(asmAddr + 1, val & 0xff);
      bus.write(asmAddr + 2, (val >> 8) & 0xff);
      len = 3;
    }
    printLine(disassembleOne(asmAddr).text);
    asmAddr = (asmAddr + len) & 0xffff;
  }

  function execCommand(cmdRaw) {
    if (asmMode) {
      assembleWozLine(cmdRaw);
      redraw();
      return;
    }
    var parts = cmdRaw.trim().toUpperCase().split(/\s+/);
    var cmd = parts[0];
    if (!cmd) return;

    if (cmd === 'Q') {
      close();
      return;
    } else if (cmd === 'H' || cmd === '?') {
      lines = [];
      printLine('--- COMMANDES MONITEUR 6502 ---');
      printLine('M [ADDR]   : DUMP MEMOIRE');
      printLine('D [ADDR]   : DESASSEMBLER');
      printLine('A [ADDR]   : MINI-ASSEMBLEUR WOZ');
      printLine('MM ADR VAL : MODIFIER MEMOIRE');
      printLine('F D F VAL  : REMPLIR MEMOIRE');
      printLine('R / S / G  : REGISTRES / STEP / GO');
      printLine('TAPE/RESET : CASSETTE / RESET');
      printLine('CLS / Q    : EFFACER / QUITTER');
    } else if (cmd === 'CLS') {
      lines = [];
    } else if (cmd === 'M') {
      if (parts[1]) curMemAddr = parseInt(parts[1], 16) & 0xffff;
      for (var r = 0; r < 8; r++) {
        var line = hex4(curMemAddr) + ':';
        var asc = '';
        for (var c = 0; c < 8; c++) {
          var b = bus.read((curMemAddr + c) & 0xffff, true);
          line += ' ' + hex2(b);
          asc += (b >= 32 && b < 127) ? String.fromCharCode(b) : '.';
        }
        printLine(line + ' ' + asc);
        curMemAddr = (curMemAddr + 8) & 0xffff;
      }
    } else if (cmd === 'D') {
      if (parts[1]) curDisAddr = parseInt(parts[1], 16) & 0xffff;
      for (var i = 0; i < 8; i++) {
        var res = disassembleOne(curDisAddr);
        printLine(res.text);
        curDisAddr = (curDisAddr + res.len) & 0xffff;
      }
    } else if (cmd === 'A') {
      if (parts[1]) asmAddr = parseInt(parts[1], 16) & 0xffff;
      asmMode = true;
      printLine('WOZ ASM @ $' + hex4(asmAddr) + ' (VIDE=FIN)');
    } else if (cmd === 'MM' && parts.length >= 3) {
      var addr = parseInt(parts[1], 16) & 0xffff;
      for (var k = 2; k < parts.length; k++) {
        bus.write(addr++, parseInt(parts[k], 16) & 0xff);
      }
      printLine('OK MM');
    } else if (cmd === 'F' && parts.length >= 4) {
      var sA = parseInt(parts[1], 16) & 0xffff;
      var eA = parseInt(parts[2], 16) & 0xffff;
      var vF = parseInt(parts[3], 16) & 0xff;
      for (var a = sA; a <= eA; a++) bus.write(a, vF);
      printLine('FILL $' + hex4(sA) + '-$' + hex4(eA) + '=$' + hex2(vF));
    } else if (cmd === 'R') {
      var regs = cpu.getRegs();
      printLine('A=' + hex2(regs.A) + ' X=' + hex2(regs.X) + ' Y=' + hex2(regs.Y) + ' SP=' + hex2(regs.SP));
    } else if (cmd === 'S') {
      bus.stepInstruction();
      printLine(disassembleOne(cpu.getRegs().PC).text);
    } else if (cmd === 'G') {
      if (parts[1]) cpu.setRegs({ PC: parseInt(parts[1], 16) & 0xffff });
      close();
      return;
    } else if (cmd === 'TAPE') {
      printLine('TAPE: ' + (tape.isActive() ? tape.currentName() + ' (' + tape.bytesRemaining() + 'B)' : 'AUCUNE'));
      printLine('DSK A: ' + (microdisc.hasDisk(0) ? microdisc.diskName(0) : 'VIDE'));
    } else if (cmd === 'RESET') {
      bus.reset();
      printLine('ORIC RESET OK');
    } else {
      printLine('CMD INCONNUE (H=AIDE)');
    }
    redraw();
  }

  function open() {
    active = true;
    asmMode = false;
    inputLine = '';
    ula.setMonitor(true);
    if (lines.length === 0) {
      printLine('MINI-MONITEUR ORIC ATMOS');
      printLine('TAPEZ H POUR LA LISTE DES COMMANDES.');
    }
    redraw();
  }

  function close() {
    active = false;
    asmMode = false;
    ula.setMonitor(false);
  }

  function handleKeyDown(e) {
    if (!active) return false;
    if (e.key === 'Escape' || e.key === 'F3') {
      close();
      return true;
    }
    if (e.key === 'Enter') {
      if (e.repeat) return true;
      var cmd = inputLine;
      inputLine = '';
      execCommand(cmd);
      return true;
    }
    if (e.key === 'Backspace') {
      inputLine = inputLine.slice(0, -1);
      redraw();
      return true;
    }
    if (e.key.length === 1 && inputLine.length < 30) {
      inputLine += e.key.toUpperCase();
      redraw();
      return true;
    }
    return true;
  }

  return {
    open: open,
    close: close,
    toggle: function () { if (active) close(); else open(); },
    isActive: function () { return active; },
    handleKeyDown: handleKeyDown
  };
}
