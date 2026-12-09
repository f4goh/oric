/*
 * Oric Atmos F4 OSD Configurator (40x28)
 * Ported from config_menu.c
 */
'use strict';

function OricConfigMenu(ula, bus, tape, microdisc, keyboard, gamepad, psg, onUiSync) {
  var active = false;
  var tab = 0; // 0=FIC, 1=CFG, 2=INF, 3=PAD
  var sel = 0;

  var PAL_NAMES = ['RGB Couleur', 'Vert CRT', 'Ambre CRT', 'Noir & Blanc'];

  function putStr(scr, row, col, txt) {
    var base = row * 40 + col;
    for (var i = 0; i < txt.length && col + i < 40; i++) {
      scr[base + i] = txt.charCodeAt(i);
    }
  }

  function getOricKeyLabel(keyId) {
    var keys = gamepad.getOricKeys();
    for (var i = 0; i < keys.length; i++) {
      if (keys[i][0] === keyId) return keys[i][1];
    }
    return keyId;
  }

  function getTabItems() {
    if (tab === 0) {
      return [
        'TAPE: ' + (tape.isActive() ? tape.currentName() : '(Vide)'),
        'Rembobiner Cassette (.TAP)',
        'Ejecter Cassette (.TAP)',
        'DSK A: ' + (microdisc.hasDisk(0) ? microdisc.diskName(0) : '(Vide)'),
        'Ejecter DSK A:',
        'DSK B: ' + (microdisc.hasDisk(1) ? microdisc.diskName(1) : '(Vide)')
      ];
    }
    if (tab === 1) {
      return [
        'Machine : ' + (microdisc.isEnabled() ? 'Atmos + Microdisc' : 'Atmos Simple'),
        'Clavier : ' + (keyboard.getLayout() === 'azerty' ? 'AZERTY FR' : 'QWERTY US'),
        'Palette : ' + PAL_NAMES[ula.getPalette()],
        'Audio   : ' + (psg.isMuted() ? 'Muet' : 'Actif'),
        'Reset Oric Atmos'
      ];
    }
    if (tab === 2) {
      return [
        'CPU     : MOS 6502 @ 1.00 MHz',
        'RAM     : 48 Ko + 16 Ko Overlay',
        'ROM     : Oric Atmos v1.1b (16 Ko)',
        'FDC     : Microdisc WD1793 (8 Ko)',
        'Video   : ULA ' + (ula.isHires() ? 'HIRES 240x200' : 'TEXT 40x28'),
        'Audio   : AY-3-8910 PSG (WebAudio)'
      ];
    }
    var presets = gamepad.getPresets();
    var pKey = gamepad.getPreset();
    var pName = presets[pKey] ? presets[pKey].name : 'Perso (PAD)';
    var inputs = gamepad.getInputs();
    var map = gamepad.getMapping();
    var padItems = ['Preset rapide : <' + pName + '>'];
    for (var p = 0; p < inputs.length; p++) {
      var inp = inputs[p];
      var lbl = inp.label.padEnd(11, ' ');
      padItems.push(lbl + ' -> ' + getOricKeyLabel(map[inp.id].oricKey));
    }
    padItems.push('Reinitialiser par defaut');
    return padItems;
  }

  function redraw() {
    var scr = ula.ramMoni;
    for (var y = 0; y < 28; y++) {
      var r = y * 40;
      scr[r] = 0x10; scr[r + 1] = 0x07;
      for (var x = 2; x < 40; x++) scr[r + x] = 0x20;
    }

    scr[0] = 0x14; scr[1] = 0x03;
    putStr(scr, 0, 2, 'CONFIGURATEUR ORIC ATMOS (F4)');

    var tabs = ['1:FIC', '2:CFG', '3:INF', '4:PAD'];
    scr[40] = 0x14; scr[41] = 0x07;
    var tx = 3;
    for (var t = 0; t < tabs.length; t++) {
      var label = (t === tab ? '[' + tabs[t] + ']' : ' ' + tabs[t] + ' ');
      putStr(scr, 1, tx, label);
      tx += 9;
    }

    var items = getTabItems();
    if (sel >= items.length) sel = Math.max(0, items.length - 1);

    var step = (items.length > 10) ? 1 : 2;
    var startRow = (items.length > 10) ? 4 : 4;
    for (var i = 0; i < items.length; i++) {
      var row = startRow + i * step;
      if (row >= 26) break;
      scr[row * 40] = (i === sel) ? 0x16 : 0x10;
      scr[row * 40 + 1] = (i === sel) ? 0x00 : 0x07;
      putStr(scr, row, 3, (i === sel ? '> ' : '  ') + items[i]);
    }

    scr[27 * 40] = 0x14; scr[27 * 40 + 1] = 0x06;
    putStr(scr, 27, 2, 'TAB/G/D:ONGLET  ENTREE:OK  F4:FIN');
  }

  function activateItem() {
    if (tab === 0) {
      if (sel === 1) tape.rewind();
      else if (sel === 2) tape.eject();
      else if (sel === 4) microdisc.ejectDisk(0);
    } else if (tab === 1) {
      if (sel === 0) { microdisc.setEnabled(!microdisc.isEnabled()); bus.reset(); }
      else if (sel === 1) keyboard.setLayout(keyboard.getLayout() === 'azerty' ? 'qwerty' : 'azerty');
      else if (sel === 2) ula.setPalette((ula.getPalette() + 1) & 3);
      else if (sel === 3) psg.setMuted(!psg.isMuted());
      else if (sel === 4) bus.reset();
    } else if (tab === 3) {
      var inputs = gamepad.getInputs();
      if (sel === 0) {
        var keys = ['arrows', 'zqsd', 'wasd', 'ijkl'];
        var idx = keys.indexOf(gamepad.getPreset());
        gamepad.applyPreset(keys[(idx + 1) % keys.length]);
      } else if (sel - 1 < inputs.length) {
        gamepad.cycleOricKey(inputs[sel - 1].id, 1);
      } else {
        gamepad.resetDefaults();
      }
    }
    if (onUiSync) onUiSync();
    redraw();
  }

  function open() {
    active = true;
    ula.setMonitor(true);
    redraw();
  }

  function close() {
    active = false;
    ula.setMonitor(false);
  }

  function handleKeyDown(e) {
    if (!active) return false;
    var items = getTabItems();
    if (e.key === 'Escape' || e.key === 'F4') { close(); return true; }
    if (e.key === 'Tab') {
      tab = e.shiftKey ? ((tab + 3) & 3) : ((tab + 1) & 3);
      sel = 0;
      redraw();
      return true;
    }
    if (e.key === 'ArrowLeft') { tab = (tab + 3) & 3; sel = 0; redraw(); return true; }
    if (e.key === 'ArrowRight') { tab = (tab + 1) & 3; sel = 0; redraw(); return true; }
    if (e.key === 'ArrowUp') { sel = (sel + items.length - 1) % items.length; redraw(); return true; }
    if (e.key === 'ArrowDown') { sel = (sel + 1) % items.length; redraw(); return true; }
    if (e.key === 'Enter' || e.key === ' ') { activateItem(); return true; }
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
