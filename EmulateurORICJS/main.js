/*
 * Main controller for EmulateurORICJS (Oric Atmos + Microdisc + Monitor + Gamepad)
 */
'use strict';

(function () {
  var canvas = document.getElementById('oricScreen');
  var ula = OricULA(canvas);
  var psg = AY38910();
  var via = VIA6522(psg);
  var aciaTxBytes = [];
  var aciaHexMode = false;
  var acia = ACIA6551(function (byte) {
    aciaTxBytes.push(byte & 0xff);
    if (aciaTxBytes.length > 2048) aciaTxBytes.shift();
    renderAciaOutput();
  });
  var tape = OricTape();
  var microdisc = MicrodiscController();
  var bus = OricBus(ula, tape, microdisc, via, psg, acia);
  var cpu = CPU6502(bus);
  bus.attachCPU(cpu);
  window.oricApp = { bus: bus, cpu: cpu, ula: ula };

  var keyboard = OricKeyboard(via);
  var gamepad = OricGamepad(via);
  var monitor = OricMonitor(ula, bus, cpu, tape, microdisc);
  var configMenu = OricConfigMenu(ula, bus, tape, microdisc, keyboard, gamepad, psg, syncUI);

  var paused = false;
  var lastTime = performance.now();
  var cycleBudget = 0;

  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function renderAciaOutput() {
    var el = document.getElementById('aciaOutput');
    if (!el) return;
    if (aciaHexMode) {
      el.textContent = aciaTxBytes.map(function (b) {
        return b.toString(16).toUpperCase().padStart(2, '0');
      }).join(' ');
    } else {
      var s = '';
      for (var i = 0; i < aciaTxBytes.length; i++) {
        var b = aciaTxBytes[i];
        if (b === 0x0d || b === 0x0a) s += '\n';
        else if (b >= 32 && b < 127) s += String.fromCharCode(b);
        else s += '.';
      }
      el.textContent = s;
    }
    el.scrollTop = el.scrollHeight;
  }

  function sendAciaInput() {
    var inp = document.getElementById('aciaInput');
    if (!inp) return;
    var val = inp.value;
    if (!val) return;
    var bytes = [];
    if (aciaHexMode) {
      var tokens = val.trim().split(/[\s,;]+/);
      for (var i = 0; i < tokens.length; i++) {
        if (!tokens[i]) continue;
        var parsed = parseInt(tokens[i].replace(/^\$/, ''), 16);
        if (!isNaN(parsed)) bytes.push(parsed & 0xff);
      }
    } else {
      for (var j = 0; j < val.length; j++) {
        bytes.push(val.charCodeAt(j) & 0xff);
      }
      if (document.getElementById('aciaSendCr').checked) {
        bytes.push(0x0d);
      }
    }
    if (bytes.length > 0) {
      acia.pushRxBytes(bytes);
    }
    inp.value = '';
  }

  document.getElementById('aciaHexMode').addEventListener('change', function () {
    aciaHexMode = this.checked;
    var inp = document.getElementById('aciaInput');
    if (inp) {
      inp.placeholder = aciaHexMode
        ? 'Octets Hex séparés par espace (ex: 41 42 0D)...'
        : 'Texte à envoyer vers l\'Oric (ex: Bonjour)...';
    }
    renderAciaOutput();
  });
  document.getElementById('btnAciaClear').addEventListener('click', function () {
    this.blur();
    aciaTxBytes = [];
    renderAciaOutput();
  });
  document.getElementById('btnAciaSend').addEventListener('click', function () {
    this.blur();
    sendAciaInput();
  });
  document.getElementById('aciaInput').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      sendAciaInput();
    }
  });

  function syncUI() {
    document.getElementById('machineMode').value = microdisc.isEnabled() ? 'microdisc' : 'atmos';
    document.getElementById('kbdLayout').value = keyboard.getLayout();
    document.getElementById('paletteSelect').value = String(ula.getPalette());
    document.getElementById('muteAudio').checked = psg.isMuted();
    document.getElementById('gamepadEnabled').checked = gamepad.isEnabled();
    var presetSel = document.getElementById('gamepadPreset');
    if (presetSel) presetSel.value = gamepad.getPreset();
    syncGamepadGrid();

    var tapeTxt = tape.isActive()
      ? (tape.currentName() + ' (' + tape.bytesRemaining() + ' / ' + tape.totalBytes() + ' o)')
      : 'Aucune cassette (.TAP) chargée';
    document.getElementById('tapeStatus').textContent = tapeTxt;
    document.getElementById('btnSaveTape').disabled = !tape.hasSavedTap();

    var dskATxt = microdisc.hasDisk(0)
      ? (microdisc.diskName(0) + (microdisc.isModified(0) ? ' [MODIFIÉ]' : ''))
      : 'Lecteur A: Vide';
    document.getElementById('dskAStatus').textContent = dskATxt;
    document.getElementById('btnSaveDskA').disabled = !microdisc.hasDisk(0);

    var dskBTxt = microdisc.hasDisk(1)
      ? (microdisc.diskName(1) + (microdisc.isModified(1) ? ' [MODIFIÉ]' : ''))
      : 'Lecteur B: Vide';
    document.getElementById('dskBStatus').textContent = dskBTxt;
    document.getElementById('btnSaveDskB').disabled = !microdisc.hasDisk(1);

    var videoTxt = ula.isMonitor() ? 'OSD (F3/F4)' : (ula.isHires() ? 'HIRES 240×200' : 'TEXT 40×28');
    document.getElementById('statusVideo').textContent = 'Vidéo: ' + videoTxt;
    document.getElementById('statusMode').textContent = microdisc.isEnabled()
      ? ('Microdisc T:' + microdisc.currentTrack() + ' D:' + microdisc.currentDrive())
      : 'Atmos Simple';
  }

  // Unlock WebAudio on first user interaction
  function unlockAudio() {
    psg.initAudio();
  }

  // Keyboard handling
  window.addEventListener('keydown', function (e) {
    unlockAudio();
    if (e.key === 'F1') { e.preventDefault(); bus.triggerNmi(); return; }
    if (e.key === 'F2') {
      e.preventDefault();
      if (monitor.isActive()) monitor.close();
      if (configMenu.isActive()) configMenu.close();
      bus.reset();
      syncUI();
      return;
    }
    if (e.key === 'F3') {
      e.preventDefault();
      if (configMenu.isActive()) configMenu.close();
      monitor.toggle();
      syncUI();
      return;
    }
    if (e.key === 'F4') {
      e.preventDefault();
      if (monitor.isActive()) monitor.close();
      configMenu.toggle();
      syncUI();
      return;
    }

    // Do not intercept typing if focus is on an <input> or <select>
    var tag = (document.activeElement && document.activeElement.tagName) || '';
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

    if (monitor.isActive()) {
      if (monitor.handleKeyDown(e)) e.preventDefault();
      return;
    }
    if (configMenu.isActive()) {
      if (configMenu.handleKeyDown(e)) e.preventDefault();
      return;
    }
    if (keyboard.handleKeyDown(e)) {
      e.preventDefault();
    }
  });

  window.addEventListener('keyup', function (e) {
    keyboard.handleKeyUp(e);
  });

  window.addEventListener('blur', function () {
    keyboard.clear();
    gamepad.releaseAll();
  });

  // Toolbar buttons
  document.getElementById('btnNmi').addEventListener('click', function () { this.blur(); unlockAudio(); bus.triggerNmi(); });
  document.getElementById('btnReset').addEventListener('click', function () {
    this.blur();
    unlockAudio();
    if (monitor.isActive()) monitor.close();
    if (configMenu.isActive()) configMenu.close();
    bus.reset();
    syncUI();
  });
  document.getElementById('btnMonitor').addEventListener('click', function () {
    this.blur();
    unlockAudio();
    if (configMenu.isActive()) configMenu.close();
    monitor.toggle();
    syncUI();
  });
  document.getElementById('btnConfig').addEventListener('click', function () {
    this.blur();
    unlockAudio();
    if (monitor.isActive()) monitor.close();
    configMenu.toggle();
    syncUI();
  });
  document.getElementById('btnPause').addEventListener('click', function () {
    this.blur();
    paused = !paused;
    this.textContent = paused ? 'Reprendre' : 'Pause';
  });
  document.getElementById('btnBmp').addEventListener('click', function () {
    var bmp = ula.exportBMP();
    downloadBlob(new Blob([bmp], { type: 'image/bmp' }), 'oric_capture.bmp');
  });

  // Settings
  document.getElementById('machineMode').addEventListener('change', function () {
    unlockAudio();
    microdisc.setEnabled(this.value === 'microdisc');
    bus.reset();
    syncUI();
  });
  document.getElementById('kbdLayout').addEventListener('change', function () {
    keyboard.setLayout(this.value);
  });
  document.getElementById('paletteSelect').addEventListener('change', function () {
    ula.setPalette(parseInt(this.value, 10));
  });
  document.getElementById('scanlinesToggle').addEventListener('change', function () {
    document.getElementById('scanlinesOverlay').classList.toggle('active', this.checked);
  });
  document.getElementById('muteAudio').addEventListener('change', function () {
    unlockAudio();
    psg.setMuted(this.checked);
  });
  document.getElementById('audioVolume').addEventListener('input', function () {
    unlockAudio();
    psg.setVolume(parseInt(this.value, 10) / 100);
  });

  // Tape (.TAP)
  function insertTapBytes(name, uint8Data) {
    unlockAudio();
    tape.insert(name, uint8Data);
    syncUI();
    if (document.getElementById('autoCload').checked && !microdisc.isEnabled()) {
      keyboard.typeString('CLOAD""\r');
    }
  }

  function loadTapFile(file) {
    var reader = new FileReader();
    reader.onload = function () {
      insertTapBytes(file.name, new Uint8Array(reader.result));
    };
    reader.readAsArrayBuffer(file);
  }

  async function loadPreloadedTap(filename) {
    if (!filename) return;
    unlockAudio();
    // Try embedded base64 catalog first (works offline & file://), fallback to fetch
    if (typeof PRELOADED_TAPS_B64 === 'object' && PRELOADED_TAPS_B64[filename]) {
      var bin = atob(PRELOADED_TAPS_B64[filename]);
      var arr = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      insertTapBytes(filename, arr);
      return;
    }
    try {
      var resp = await fetch('roms/' + encodeURIComponent(filename));
      if (resp.ok) {
        var buf = await resp.arrayBuffer();
        insertTapBytes(filename, new Uint8Array(buf));
      }
    } catch (err) {
      alert('Impossible de charger ' + filename);
    }
  }

  (function populateTapPresets() {
    var sel = document.getElementById('tapPresetSelect');
    if (!sel || typeof PRELOADED_TAP_LIST === 'undefined') return;
    PRELOADED_TAP_LIST.forEach(function (fname) {
      var opt = document.createElement('option');
      opt.value = fname;
      opt.textContent = fname;
      sel.appendChild(opt);
    });
  })();

  document.getElementById('btnLoadPresetTap').addEventListener('click', function () {
    this.blur();
    var sel = document.getElementById('tapPresetSelect');
    if (sel && sel.value) {
      loadPreloadedTap(sel.value);
    }
  });
  document.getElementById('tapPresetSelect').addEventListener('change', function () {
    this.blur();
    if (this.value) {
      loadPreloadedTap(this.value);
    }
  });

  document.getElementById('tapFileInput').addEventListener('change', function (e) {
    if (e.target.files && e.target.files[0]) loadTapFile(e.target.files[0]);
    e.target.value = '';
  });
  document.getElementById('btnRewindTape').addEventListener('click', function () { tape.rewind(); syncUI(); });
  document.getElementById('btnEjectTape').addEventListener('click', function () { tape.eject(); syncUI(); });
  document.getElementById('btnSaveTape').addEventListener('click', function () {
    var saved = tape.getSavedTapBlob();
    if (saved) downloadBlob(saved.blob, saved.name);
  });

  // Microdisc (.DSK)
  function loadDskFile(drive, file) {
    var reader = new FileReader();
    reader.onload = function () {
      unlockAudio();
      var ok = microdisc.insertDisk(drive, file.name, new Uint8Array(reader.result));
      if (!ok) {
        alert('Fichier .DSK invalide (format attendu : MFM_DISK).');
        return;
      }
      if (!microdisc.isEnabled()) {
        microdisc.setEnabled(true);
        bus.reset();
      }
      syncUI();
    };
    reader.readAsArrayBuffer(file);
  }

  document.getElementById('dskAInput').addEventListener('change', function (e) {
    if (e.target.files && e.target.files[0]) loadDskFile(0, e.target.files[0]);
    e.target.value = '';
  });
  document.getElementById('dskBInput').addEventListener('change', function (e) {
    if (e.target.files && e.target.files[0]) loadDskFile(1, e.target.files[0]);
    e.target.value = '';
  });
  document.getElementById('btnEjectDskA').addEventListener('click', function () { microdisc.ejectDisk(0); syncUI(); });
  document.getElementById('btnEjectDskB').addEventListener('click', function () { microdisc.ejectDisk(1); syncUI(); });
  document.getElementById('btnSaveDskA').addEventListener('click', function () {
    var res = microdisc.exportDisk(0);
    if (res) downloadBlob(res.blob, res.name);
  });
  document.getElementById('btnSaveDskB').addEventListener('click', function () {
    var res = microdisc.exportDisk(1);
    if (res) downloadBlob(res.blob, res.name);
  });

  // Snapshots (.SNA)
  document.getElementById('btnSaveSna').addEventListener('click', function () {
    downloadBlob(bus.exportSnapshot(), 'oric_snapshot.sna');
  });
  document.getElementById('snaInput').addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0];
    if (!f) return;
    var r = new FileReader();
    r.onload = function () {
      if (!bus.importSnapshot(r.result)) {
        alert('Snapshot .SNA invalide.');
      }
      syncUI();
    };
    r.readAsText(f);
    e.target.value = '';
  });

  // Gamepad button-by-button UI
  var gpSelects = {};
  var gpLearnBtns = {};
  function buildGamepadGrid() {
    var grid = document.getElementById('gamepadMapGrid');
    if (!grid) return;
    grid.innerHTML = '';
    var inputs = gamepad.getInputs();
    var oricKeys = gamepad.getOricKeys();
    var map = gamepad.getMapping();

    inputs.forEach(function (inp) {
      var lbl = document.createElement('span');
      lbl.className = 'gp-lbl';
      lbl.textContent = inp.label;

      var sel = document.createElement('select');
      oricKeys.forEach(function (k) {
        var opt = document.createElement('option');
        opt.value = k[0];
        opt.textContent = k[1];
        sel.appendChild(opt);
      });
      sel.value = map[inp.id].oricKey;
      sel.addEventListener('change', function () {
        gamepad.setOricKey(inp.id, this.value);
        var presetSel = document.getElementById('gamepadPreset');
        if (presetSel) presetSel.value = gamepad.getPreset();
        this.blur();
      });
      gpSelects[inp.id] = sel;

      var learnBtn = document.createElement('button');
      learnBtn.type = 'button';
      learnBtn.className = 'gp-learn';
      if (inp.type === 'dir') {
        learnBtn.textContent = 'Pad';
        learnBtn.disabled = true;
      } else {
        learnBtn.textContent = 'B' + map[inp.id].btn;
        learnBtn.title = 'Cliquer puis appuyer sur le bouton de la manette';
        learnBtn.addEventListener('click', function () {
          this.blur();
          Object.keys(gpLearnBtns).forEach(function (k) { gpLearnBtns[k].classList.remove('listening'); });
          this.classList.add('listening');
          this.textContent = '...';
          gamepad.startLearnButton(inp.id, function (learnedId, btnIdx) {
            if (gpLearnBtns[learnedId]) {
              gpLearnBtns[learnedId].classList.remove('listening');
              gpLearnBtns[learnedId].textContent = 'B' + btnIdx;
            }
          });
        });
      }
      gpLearnBtns[inp.id] = learnBtn;

      grid.appendChild(lbl);
      grid.appendChild(sel);
      grid.appendChild(learnBtn);
    });
  }

  function syncGamepadGrid() {
    var map = gamepad.getMapping();
    for (var id in gpSelects) {
      if (map[id]) {
        gpSelects[id].value = map[id].oricKey;
        if (gpLearnBtns[id] && !gpLearnBtns[id].disabled && !gpLearnBtns[id].classList.contains('listening')) {
          gpLearnBtns[id].textContent = 'B' + map[id].btn;
        }
      }
    }
  }

  buildGamepadGrid();

  document.getElementById('gamepadEnabled').addEventListener('change', function () {
    gamepad.setEnabled(this.checked);
  });
  document.getElementById('gamepadPreset').addEventListener('change', function () {
    if (this.value !== 'custom') {
      gamepad.applyPreset(this.value);
      syncGamepadGrid();
    }
    this.blur();
  });
  document.getElementById('btnResetGamepad').addEventListener('click', function () {
    this.blur();
    gamepad.applyPreset('arrows');
    var presetSel = document.getElementById('gamepadPreset');
    if (presetSel) presetSel.value = 'arrows';
    syncGamepadGrid();
  });

  // Drag & Drop .TAP / .DSK on monitor bezel
  var bezel = document.getElementById('monitorBezel');
  bezel.addEventListener('dragover', function (e) {
    e.preventDefault();
    bezel.classList.add('drag-over');
  });
  bezel.addEventListener('dragleave', function () {
    bezel.classList.remove('drag-over');
  });
  bezel.addEventListener('drop', function (e) {
    e.preventDefault();
    bezel.classList.remove('drag-over');
    var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (!f) return;
    var lower = f.name.toLowerCase();
    if (lower.endsWith('.tap')) loadTapFile(f);
    else if (lower.endsWith('.dsk')) loadDskFile(0, f);
  });

  // Boot Oric Atmos
  bus.reset();
  syncUI();

  var frameCount = 0;
  function mainLoop(now) {
    var dt = now - lastTime;
    lastTime = now;
    if (dt < 0) dt = 0;
    if (dt > 50) dt = 50; // cap to avoid huge catchup spikes

    if (!paused && !monitor.isActive() && !configMenu.isActive()) {
      keyboard.tickFrame();
      var gp = gamepad.poll();
      var gpBadge = document.getElementById('gamepadStatus');
      if (gp) {
        gpBadge.textContent = 'Connectée: ' + gp.name;
        gpBadge.classList.add('connected');
      } else {
        gpBadge.textContent = 'Aucune manette USB détectée (appuyez sur un bouton)';
        gpBadge.classList.remove('connected');
      }
      // Exact wall-clock 1.000 MHz (1000 cycles/ms) independent of 50Hz/60Hz VSync
      cycleBudget += dt * 1000;
      var runNow = Math.floor(cycleBudget);
      if (runNow > 0) {
        var used = bus.runCycles(runNow);
        cycleBudget -= used;
      }
    } else {
      cycleBudget = 0;
    }
    ula.renderFrame(bus.ram);
    frameCount++;
    if ((frameCount % 15) === 0) {
      syncUI();
    }
    requestAnimationFrame(mainLoop);
  }

  requestAnimationFrame(mainLoop);
})();
