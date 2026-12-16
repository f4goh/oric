/*
 *  6502 assembler and simulator in Javascript
 *  (C)2006-2010 Stian Soreng - www.6502asm.com
 *
 *  Adapted by Nick Morgan
 *  https://github.com/skilldrick/6502js
 *
 *  Released under the GNU General Public License
 *  see http://gnu.org/licenses/gpl.html
 *  
 */

'use strict';

function SimulatorWidget(node) {
  var $node = $(node);
  var psg = (typeof AY38910 === 'function') ? AY38910() : null;
  var via = (typeof VIA6522 === 'function') ? VIA6522(psg) : null;
  var tape = (typeof OricTape === 'function') ? OricTape() : null;
  var keyboard = (typeof OricKeyboard === 'function' && via) ? OricKeyboard(via) : null;
  var oricKbdActive = false;
  var aciaTxBytes = [];
  var aciaHexMode = false;
  var acia = (typeof ACIA6551 === 'function') ? ACIA6551(function (byte) {
    aciaTxBytes.push(byte & 0xff);
    if (aciaTxBytes.length > 2048) aciaTxBytes.shift();
    renderAciaOutput();
  }) : null;

  function renderAciaOutput() {
    var el = $node.find('.aciaOutput')[0];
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
    if (!acia) return;
    var inp = $node.find('.aciaInput')[0];
    if (!inp || !inp.value) return;
    var val = inp.value;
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
      if ($node.find('.aciaSendCr').is(':checked')) {
        bytes.push(0x0d);
      }
    }
    if (bytes.length > 0) acia.pushRxBytes(bytes);
    inp.value = '';
  }

  var ui = UI();
  var display = Display();
  var memory = Memory();
  var labels = Labels();
  var simulator = Simulator();
  var assembler = Assembler();

  function initialize() {
    stripText();
    ui.initialize();
    display.initialize();
    simulator.reset();

    $node.find('.assembleButton').click(function () {
      if (assembler.assembleCode()) {
        simulator.prepareProgram();
      }
    });
    $node.find('.runButton').click(function () {
      if (psg) psg.initAudio();
      simulator.runBinary();
    });
    $node.find('.resetButton').click(simulator.reset);
    $node.find('.hexdumpButton').click(assembler.hexdump);
    $node.find('.disassembleButton').click(assembler.disassemble);
    $node.find('.debug').change(function () {
      var debug = $(this).is(':checked');
      if (debug) {
        ui.debugOn();
        simulator.enableDebugger();
      } else {
        ui.debugOff();
        simulator.stopDebugger();
      }
    });
    $node.find('.monitoring').change(function () {
      var state = this.checked;
      ui.toggleMonitor(state);
      simulator.toggleMonitor(state);
      if (state) simulator.updateMonitor();
    });
    $node.find('.start, .length').blur(simulator.handleMonitorRangeChange);
    $node.find('.monitorCols').change(simulator.updateMonitor);
    $node.find('.stepButton').click(function () {
      if (psg) psg.initAudio();
      simulator.debugExec();
    });
    $node.find('.stepOverButton').click(function () {
      if (psg) psg.initAudio();
      simulator.stepOver();
    });
    $node.find('.continueButton').click(function () {
      if (psg) psg.initAudio();
      simulator.continueToBreakpoint();
    });
    window.oricSimMemory = memory;
    window.oricSimDisplay = display;
    // Oric Keyboard Capture on Screen Click (Escape to release)
    function setOricKbdActive(active) {
      oricKbdActive = !!active;
      var $sf = $node.find('.screen-frame');
      var $kb = $node.find('.kbdBadge');
      if (oricKbdActive) {
        $sf.addClass('kbd-active');
        $kb.text('Clavier Oric ACTIF (Échap pour sortir)').addClass('active');
      } else {
        $sf.removeClass('kbd-active');
        $kb.text('Cliquer écran = Clavier Oric').removeClass('active');
        if (keyboard) keyboard.clear();
      }
    }

    $node.find('.screen-frame').click(function () {
      if (psg) psg.initAudio();
      setOricKbdActive(true);
    });

    $(document).on('keydown', function (e) {
      var ev = e.originalEvent || e;
      var key = ev.key || e.key;
      if (oricKbdActive) {
        if (key === 'Escape' || e.which === 27) {
          e.preventDefault();
          setOricKbdActive(false);
          return;
        }
        if (keyboard && keyboard.handleKeyDown(ev)) {
          e.preventDefault();
        }
        return;
      }
      if (key === 'F7' || e.which === 118) {
        if (!$node.find('.stepButton').prop('disabled')) {
          e.preventDefault();
          if (psg) psg.initAudio();
          simulator.debugExec();
        }
      } else if (key === 'F8' || e.which === 119) {
        if (!$node.find('.stepOverButton').prop('disabled')) {
          e.preventDefault();
          if (psg) psg.initAudio();
          simulator.stepOver();
        }
      } else if (key === 'F9' || e.which === 120) {
        if (!$node.find('.continueButton').prop('disabled')) {
          e.preventDefault();
          if (psg) psg.initAudio();
          simulator.continueToBreakpoint();
        }
      }
    });

    $(document).on('keyup', function (e) {
      if (oricKbdActive && keyboard) {
        keyboard.handleKeyUp(e.originalEvent || e);
      }
    });
    $node.find('.gotoButton').click(simulator.gotoAddr);
    $node.find('.notesButton').click(ui.showNotes);
    $node.find('.downloadButton').click(display.downloadTap);

    $node.find('.muteAudio').change(function () {
      if (psg) {
        psg.initAudio();
        psg.setMuted(this.checked);
      }
    });
    $node.find('.audioVolume').on('input change', function () {
      if (psg) {
        psg.setVolume(parseInt(this.value, 10) / 100);
      }
    });
    $node.find('.simSpeed').change(function () {
      simulator.setSpeed(this.value);
    });

    $node.find('.aciaHexMode').change(function () {
      aciaHexMode = this.checked;
      var inp = $node.find('.aciaInput')[0];
      if (inp) {
        inp.placeholder = aciaHexMode
          ? 'Octets Hex séparés par espace (ex: 41 42 0D)...'
          : 'Texte à envoyer vers l\'Oric (ex: Bonjour)...';
      }
      renderAciaOutput();
    });
    $node.find('.aciaClearBtn').click(function () {
      aciaTxBytes = [];
      renderAciaOutput();
    });
    $node.find('.aciaSendBtn').click(sendAciaInput);
    $node.find('.aciaInput').keydown(function (e) {
      if (e.keyCode === 13) {
        e.preventDefault();
        sendAciaInput();
      }
    });

    var editor = $node.find('.code');
    var highlights = $node.find('.code-highlights');
    var gutterInner = $node.find('.code-gutter-inner');

    function updateLineNumbers() {
      if (!editor[0] || !gutterInner.length) return;
      var count = editor[0].value.split('\n').length;
      gutterInner.empty();
      for (var i = 0; i < count; i++) {
        var isBp = simulator.hasBreakpoint(i);
        var $ln = $('<div class="gutter-line"></div>')
          .attr('data-line', i)
          .text(i + 1);
        if (isBp) $ln.addClass('bp-active');
        gutterInner.append($ln);
      }
    }

    gutterInner.on('click', '.gutter-line', function () {
      var lineIdx = parseInt($(this).attr('data-line'), 10);
      var active = simulator.toggleBreakpoint(lineIdx);
      $(this).toggleClass('bp-active', active);
    });

    function syncHighlightScroll() {
      var st = editor[0] ? editor[0].scrollTop : 0;
      var sl = editor[0] ? editor[0].scrollLeft : 0;
      highlights.css('transform', 'translate(' + (-sl) + 'px, ' + (-st) + 'px)');
      gutterInner.css('transform', 'translateY(' + (-st) + 'px)');
    }

    updateLineNumbers();
    editor.on('scroll', syncHighlightScroll);
    editor.on('keypress input', function () {
      updateLineNumbers();
      assembler.clearLineMap();
      ui.highlightLine(-1);
    });
    editor.on('keypress input', simulator.stop);
    editor.on('keypress input', ui.initialize);
    editor.keydown(ui.captureTabInEditor);

    simulator.handleMonitorRangeChange();
  }

  function stripText() {
    //Remove leading and trailing space in textarea
    var text = $node.find('.code').val();
    text = text.replace(/^\n+/, '').replace(/\s+$/, '');
    $node.find('.code').val(text);
  }

  function UI() {
    var currentState;

    var start = {
      assemble: true,
      run: [false, 'Démarrer'],
      reset: false,
      hexdump: false,
      disassemble: false,
      debug: [false, false]
    };
    var assembled = {
      assemble: false,
      run: [true, 'Démarrer'],
      reset: true,
      hexdump: true,
      disassemble: true,
      debug: [true, false]
    };
    var running = {
      assemble: false,
      run: [true, 'Arrêter'],
      reset: true,
      hexdump: false,
      disassemble: false,
      debug: [true, false]
    };
    var debugging = {
      assemble: false,
      run: [true, 'Démarrer'],
      reset: true,
      hexdump: true,
      disassemble: true,
      debug: [true, true]
    };
    var postDebugging = {
      assemble: false,
      run: [true, 'Démarrer'],
      reset: true,
      hexdump: true,
      disassemble: true,
      debug: [true, false]
    };


    function setState(state) {
      $node.find('.assembleButton').attr('disabled', !state.assemble);
      if (state.run) {
        $node.find('.runButton').attr('disabled', !state.run[0]);
        $node.find('.runButton').val(state.run[1]);
      }
      $node.find('.resetButton').attr('disabled', !state.reset);
      $node.find('.hexdumpButton').attr('disabled', !state.hexdump);
      $node.find('.disassembleButton').attr('disabled', !state.disassemble);
      $node.find('.debug').attr('disabled', !state.debug[0]);
      $node.find('.debug').attr('checked', state.debug[1]);
      $node.find('.stepButton').attr('disabled', !state.debug[1]);
      $node.find('.stepOverButton').attr('disabled', !state.debug[1]);
      $node.find('.continueButton').attr('disabled', !state.debug[1]);
      $node.find('.gotoButton').attr('disabled', !state.debug[1]);
      if (state.run) {
        $node.find('.downloadButton').attr('disabled', !state.run[0]);
      }
      currentState = state;
    }

    function initialize() {
      setState(start);
    }

    function play() {
      setState(running);
    }

    function stop() {
      setState(assembled);
    }

    function debugOn() {
      setState(debugging);
    }

    function debugOff() {
      setState(postDebugging);
    }

    function assembleSuccess() {
      setState(assembled);
    }

    function toggleMonitor (state) {
      $node.find('.monitor').toggle(state);
    }

    function showNotes() {
      $node.find('.messages code').html($node.find('.notes').html());
    }

    function highlightLine(lineNum) {
      var $hl = $node.find('.code-highlights');
      if (!$hl.length) return;
      $hl.empty();
      if (lineNum < 0) return;
      var lineHeight = 19;
      var topPx = lineNum * lineHeight;
      var $marker = $('<div class="hl-line"></div>').css('top', topPx + 'px');
      $hl.append($marker);

      var $ed = $node.find('.code');
      if ($ed[0]) {
        var st = $ed[0].scrollTop;
        var sl = $ed[0].scrollLeft;
        $hl.css('transform', 'translate(' + (-sl) + 'px, ' + (-st) + 'px)');
      }
    }

    function captureTabInEditor(e) {
      // Tab Key
      if(e.keyCode === 9) {

        // Prevent focus loss
        e.preventDefault();

        // Insert tab at caret position (instead of losing focus)
        var caretStart = this.selectionStart,
            caretEnd   = this.selectionEnd,
            currentValue = this.value;

        this.value = currentValue.substring(0, caretStart) + "\t" + currentValue.substring(caretEnd);

        // Move cursor forwards one (after tab)
        this.selectionStart = this.selectionEnd = caretStart + 1;
      }
    }

    return {
      initialize: initialize,
      play: play,
      stop: stop,
      assembleSuccess: assembleSuccess,
      debugOn: debugOn,
      debugOff: debugOff,
      toggleMonitor: toggleMonitor,
      showNotes: showNotes,
      highlightLine: highlightLine,
      captureTabInEditor: captureTabInEditor
    };
  }


  function Display() {
    var paletteRGB = [
      [0x00, 0x00, 0x00], // 0: black
      [0xff, 0x00, 0x00], // 1: red
      [0x00, 0xff, 0x00], // 2: green
      [0xff, 0xff, 0x00], // 3: yellow
      [0x00, 0x00, 0xff], // 4: blue
      [0xff, 0x00, 0xff], // 5: magenta
      [0x00, 0xff, 0xff], // 6: cyan
      [0xff, 0xff, 0xff]  // 7: white
    ];

    var ctx;
    var imgData;
    var buf32;
    var width = 240;
    var height = 224;
    var pattr = 0;
    var blinkCounter = 0;
    var dirty = true;

    function initialize() {
      var canvas = $node.find('.screen')[0];
      width = canvas.width;
      height = canvas.height;
      ctx = canvas.getContext('2d');
      imgData = ctx.createImageData(width, height);
      buf32 = new Uint32Array(imgData.data.buffer);
      reset();
    }

    function reset() {
      pattr = 0;
      blinkCounter = 0;
      var adBase, x;
      for (var ad = 0xbb80; ad < 0xbfe0; ad++) {
        adBase = ad - 0xbb80;
        x = adBase % 40;
        if (x === 0) {
          memory.set(ad, 23);
          memory.set(ad + 1, 0);
        }
        if (x > 1) {
          memory.set(ad, 0x20);
        }
      }
      memory.set(0xbb80, 16);
      memory.set(0xbb81, 7);
      memory.set(0xbbA4, 'C'.charCodeAt(0));
      memory.set(0xbbA5, 'A'.charCodeAt(0));
      memory.set(0xbbA6, 'P'.charCodeAt(0));
      memory.set(0xbbA7, 'S'.charCodeAt(0));
      dirty = true;
      render(true);
    }

    function render(force) {
      if (!ctx || (!dirty && !force)) return;
      dirty = false;
      blinkCounter = (blinkCounter + 1) & 0x3f;
      var blinkHide = (blinkCounter & 0x10) !== 0;
      var curPattr = pattr;

      for (var y = 0; y < 224; y++) {
        var lattr = 0;
        var fgcol = 7;
        var bgcol = 0;
        var rowOffset = y * 240;

        for (var x = 0; x < 40; x++) {
          var ch, pat;
          if ((curPattr & 0x04) && y < 200) {
            ch = pat = memory.get(0xa000 + y * 40 + x);
          } else {
            var cell = (y >> 3) * 40 + x;
            ch = memory.get(0xbb80 + cell);
            var off = ((lattr & 0x02) ? (y >> 1) : y) & 7;
            var base;
            if (curPattr & 0x04) {
              base = (lattr & 0x01) ? 0x9c00 : 0x9800;
            } else if (lattr & 0x01) {
              base = 0xb800;
            } else {
              base = 0xb400;
            }
            pat = memory.get(base + ((ch & 0x7f) << 3) + off);
          }

          if ((ch & 0x60) === 0) {
            pat = 0x00;
            switch (ch & 0x18) {
              case 0x00: fgcol = ch & 7; break;
              case 0x08: lattr = ch & 7; break;
              case 0x10: bgcol = ch & 7; break;
              case 0x18: curPattr = ch & 7; break;
            }
          }

          var c_fg = fgcol;
          var c_bg = bgcol;
          if (ch & 0x80) {
            c_fg ^= 0x07;
            c_bg ^= 0x07;
          }
          if ((lattr & 0x04) && blinkHide) {
            c_fg = c_bg;
          }

          var fgRGB = paletteRGB[c_fg];
          var bgRGB = paletteRGB[c_bg];
          var fg32 = (0xff << 24) | (fgRGB[2] << 16) | (fgRGB[1] << 8) | fgRGB[0];
          var bg32 = (0xff << 24) | (bgRGB[2] << 16) | (bgRGB[1] << 8) | bgRGB[0];

          var pxBase = rowOffset + x * 6;
          buf32[pxBase + 0] = (pat & 0x20) ? fg32 : bg32;
          buf32[pxBase + 1] = (pat & 0x10) ? fg32 : bg32;
          buf32[pxBase + 2] = (pat & 0x08) ? fg32 : bg32;
          buf32[pxBase + 3] = (pat & 0x04) ? fg32 : bg32;
          buf32[pxBase + 4] = (pat & 0x02) ? fg32 : bg32;
          buf32[pxBase + 5] = (pat & 0x01) ? fg32 : bg32;
        }
      }

      pattr = curPattr;
      ctx.putImageData(imgData, 0, 0);

      var badge = $node.find('.videoModeBadge');
      if (badge.length) {
        badge.text((pattr & 0x04) ? 'HIRES (240×200 + 3 Text)' : 'TEXT (40×28)');
      }
    }

    function updatePixel(addr) {
      dirty = true;
    }

    function markDirty() {
      dirty = true;
    }

    function isDirty() {
      return dirty;
    }

    function isHires() {
      return (pattr & 0x04) !== 0;
    }

        function downloadTap() {
            
            var header =[0x16,0x16,0x16,0x24,0x00,0x00,0x80,0xC7,0x04,0x1A,0x04,0x00,0x00];
            
            var texte = "FILE";

            texte += '\0';

            // Utiliser TextEncoder pour convertir la chaîne en tableau d'octets (Uint8Array)
            var encodeur = new TextEncoder();
            var tableauOctets = encodeur.encode(texte);
           
            var uint8Array = memory.getSource(0x600);
            var adFin = 0x600 + uint8Array.length;
            header[8]=(adFin >> 8) & 0xFF;
            header[9]=(adFin & 0xFF);
            header[10]=(0x600 >> 8) & 0xFF;
            header[11]=(0x600 & 0xFF);

            // Concaténer les trois tableaux
            var tableauConcatene = new Uint8Array(header.length + tableauOctets.length + uint8Array.length);
            tableauConcatene.set(header);
            tableauConcatene.set(tableauOctets, header.length);
            tableauConcatene.set(uint8Array, header.length + tableauOctets.length);

            // Création d'un objet Blob à partir du tableau d'octets
            var blob = new Blob([tableauConcatene], {type: 'application/octet-stream'});
            // Utilisation de window.URL pour créer un objet URL
            var url = window.URL.createObjectURL(blob);
            // Création d'un élément <a> pour déclencher le téléchargement
            var a = document.createElement('a');
            a.href = url;
            a.download = 'fichier.tap';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            window.URL.revokeObjectURL(url);
        }


    return {
      initialize: initialize,
      reset: reset,
      updatePixel: updatePixel,
      render: render,
      markDirty: markDirty,
      isDirty: isDirty,
      isHires: isHires,
      downloadTap : downloadTap
    };
  }




  function Memory() {
    var memArray = new Uint8Array(0x10000);

    function initRomAndCharsets(romArray) {
      for (var i = 0; i < romArray.length && i < 0x4000; i++) {
        memArray[i + 0xc000] = romArray[i];
      }
      // Copy standard Oric Atmos charset ($FC78..$FF77) to TEXT ($B500) and HIRES ($9900)
      for (var j = 0; j < 0x300; j++) {
        var b = memArray[j + 0xfc78];
        memArray[j + 0xb500] = b;
        memArray[j + 0x9900] = b;
      }
      // Also populate alternate charset regions ($B900 / $9D00) with base glyphs if zero
      for (var k = 0; k < 0x300; k++) {
        var b2 = memArray[k + 0xfc78];
        memArray[k + 0xb900] = b2;
        memArray[k + 0x9d00] = b2;
      }
      // Enable HIRES flag bit 1 in Oric Atmos system variable $02C0
      memArray[0x02c0] = 0x02;
      // Initialize Oric Atmos page-2 ROM hook vectors to RTS ($60) / RTI ($40)
      var rtsHooks = [0x0238, 0x023b, 0x023e, 0x0241, 0x0247, 0x024a, 0x024d];
      for (var h = 0; h < rtsHooks.length; h++) {
        memArray[rtsHooks[h]] = 0x60;
      }
      memArray[0x0244] = 0x40; // RTI for IRQ vector
    }

    function loadEmbeddedRom() {
      if (typeof ORIC_ATMOS_ROM_B64 === 'string') {
        var binStr = atob(ORIC_ATMOS_ROM_B64);
        var romArray = new Uint8Array(binStr.length);
        for (var i = 0; i < binStr.length; i++) {
          romArray[i] = binStr.charCodeAt(i);
        }
        initRomAndCharsets(romArray);
      }
    }

    async function loadBinaryFile(url) {
      try {
        const response = await fetch(url);
        if (!response.ok) return;
        const data = await response.arrayBuffer();
        const romArray = new Uint8Array(data);
        initRomAndCharsets(romArray);
        display.markDirty();
        display.render(true);
      } catch (error) {
        // Fallback to embedded ROM already loaded
      }
    }

    loadEmbeddedRom();
    if (typeof ORIC_ATMOS_ROM_B64 !== 'string') {
      loadBinaryFile('basic11b.rom');
    }

    function reloadCharsetsIfNeeded() {
      initRomAndCharsets(memArray.subarray(0xc000, 0x10000));
    }

    var currentOpcodeAddr = 0;
    var latchedTape = 0;
    var trapsEnabled = false;

    function set(addr, val) {
      addr &= 0xffff;
      memArray[addr] = val & 0xff;
      return memArray[addr];
    }

    function get(addr) {
      addr &= 0xffff;
      if (addr >= 0xc000 && trapsEnabled && tape) {
        switch (addr) {
          case 0xe4ac:
            if (currentOpcodeAddr === 0xe4ac) tape.onE4AC();
            break;
          case 0xe735:
          case 0xe736:
            if (currentOpcodeAddr === 0xe735) {
              if (addr === 0xe735) { tape.onE735(); return 0xa2; }
              return 0x00;
            }
            break;
          case 0xe737:
            if (currentOpcodeAddr === 0xe737) return 0x60;
            break;
          case 0xe6c9:
          case 0xe6ca:
            if (currentOpcodeAddr === 0xe6c9) {
              if (addr === 0xe6c9) { latchedTape = tape.readByte(); return 0xa9; }
              return latchedTape;
            }
            break;
          case 0xe6cb:
            if (currentOpcodeAddr === 0xe6cb) return 0x60;
            break;
          case 0xf5dc:
          case 0xf5dd:
            if (currentOpcodeAddr === addr) return 0xea;
            break;
        }
      }
      if (acia && addr >= 0x031c && addr <= 0x031f) {
        return acia.read(addr & 3);
      }
      if ((addr & 0xff00) === 0x0300 && via) {
        return via.read(addr & 0x0f);
      }
      return memArray[addr];
    }

    function getWord(addr) {
      return get(addr) + (get((addr + 1) & 0xffff) << 8);
    }

    // Poke a byte, don't touch any registers
    function storeByte(addr, value) {
      addr &= 0xffff;
      value &= 0xff;
      if (addr >= 0xc000) {
        return; // ROM is read-only
      }
      if (acia && addr >= 0x031c && addr <= 0x031f) {
        acia.write(addr & 3, value);
        return;
      }
      if ((addr & 0xff00) === 0x0300 && via) {
        via.write(addr & 0x0f, value);
        return;
      }
      memArray[addr] = value;
      if ((addr >= 0x9800) && (addr <= 0xbfdf)) {
        display.markDirty();
      }
    }
    
    // Store keycode in ZP $ff
    function storeKeypress(e) {
      var value = e.which;
      memory.storeByte(0xff, value);
    }

    function format(start, length, cols) {
      var html = '';
      var n;
      var perLine = cols || 40;

      for (var x = 0; x < length; x++) {
        if ((x % perLine) === 0) {
          if (x > 0) { html += "\n"; }
          n = (start + x);
          html += num2hex(((n >> 8) & 0xff));
          html += num2hex((n & 0xff));
          html += ": ";
        }
        html += num2hex(memory.get(start + x));
        html += " ";
      }
      return html;
    }

    function getSource(start) {
      var codeLen = assembler.getCodeLen();
      var uint8Array = new Uint8Array(memArray.slice(start, start+codeLen));
      return uint8Array;
    }

    return {
      set: set,
      get: get,
      getWord: getWord,
      storeByte: storeByte,
      storeKeypress: storeKeypress,
      format: format,
      getSource: getSource,
      reloadCharsetsIfNeeded: reloadCharsetsIfNeeded,
      setOpcodeAddr: function (pc) { currentOpcodeAddr = pc & 0xffff; },
      setTrapsEnabled: function (e) { trapsEnabled = !!e; },
      saveRam: function () { return new Uint8Array(memArray.subarray(0, 0xc000)); },
      restoreRam: function (buf) { memArray.set(buf, 0); display.markDirty(); }
    };
  }

  function Simulator() {
    var regA = 0;
    var regX = 0;
    var regY = 0;
    var regP = 0;
    var regPC = 0x600;
    var regSP = 0xff;
    var codeRunning = false;
    var debug = false;
    var monitoring = false;
    var executeId;

    // Set zero and negative processor flags based on result
    function setNVflags(value) {
      if (value) {
        regP &= 0xfd;
      } else {
        regP |= 0x02;
      }
      if (value & 0x80) {
        regP |= 0x80;
      } else {
        regP &= 0x7f;
      }
    }

    function setCarryFlagFromBit0(value) {
      regP = (regP & 0xfe) | (value & 1);
    }

    function setCarryFlagFromBit7(value) {
      regP = (regP & 0xfe) | ((value >> 7) & 1);
    }

    function setNVflagsForRegA() {
      setNVflags(regA);
    }

    function setNVflagsForRegX() {
      setNVflags(regX);
    }

    function setNVflagsForRegY() {
      setNVflags(regY);
    }

    var ORA = setNVflagsForRegA;
    var AND = setNVflagsForRegA;
    var EOR = setNVflagsForRegA;
    var ASL = setNVflags;
    var LSR = setNVflags;
    var ROL = setNVflags;
    var ROR = setNVflags;
    var LDA = setNVflagsForRegA;
    var LDX = setNVflagsForRegX;
    var LDY = setNVflagsForRegY;

    function BIT(value) {
      if (value & 0x80) {
        regP |= 0x80;
      } else {
        regP &= 0x7f;
      }
      if (value & 0x40) {
        regP |= 0x40;
      } else {
        regP &= ~0x40;
      }
      if (regA & value) {
        regP &= 0xfd;
      } else {
        regP |= 0x02;
      }
    }

    function CLC() {
      regP &= 0xfe;
    }

    function SEC() {
      regP |= 1;
    }


    function CLV() {
      regP &= 0xbf;
    }

    function setOverflow() {
      regP |= 0x40;
    }

    function DEC(addr) {
      var value = memory.get(addr);
      value--;
      value &= 0xff;
      memory.storeByte(addr, value);
      setNVflags(value);
    }

    function INC(addr) {
      var value = memory.get(addr);
      value++;
      value &= 0xff;
      memory.storeByte(addr, value);
      setNVflags(value);
    }

    function jumpBranch(offset) {
      if (offset > 0x7f) {
        regPC = (regPC - (0x100 - offset));
      } else {
        regPC = (regPC + offset);
      }
    }

    function overflowSet() {
      return regP & 0x40;
    }

    function decimalMode() {
      return regP & 8;
    }

    function carrySet() {
      return regP & 1;
    }

    function negativeSet() {
      return regP & 0x80;
    }

    function zeroSet() {
      return regP & 0x02;
    }

    function doCompare(reg, val) {
      if (reg >= val) {
        SEC();
      } else {
        CLC();
      }
      val = (reg - val);
      setNVflags(val);
    }

    function testSBC(value) {
      var tmp, w;
      if ((regA ^ value) & 0x80) {
        setOverflow();
      } else {
        CLV();
      }

      if (decimalMode()) {
        tmp = 0xf + (regA & 0xf) - (value & 0xf) + carrySet();
        if (tmp < 0x10) {
          w = 0;
          tmp -= 6;
        } else {
          w = 0x10;
          tmp -= 0x10;
        }
        w += 0xf0 + (regA & 0xf0) - (value & 0xf0);
        if (w < 0x100) {
          CLC();
          if (overflowSet() && w < 0x80) { CLV(); }
          w -= 0x60;
        } else {
          SEC();
          if (overflowSet() && w >= 0x180) { CLV(); }
        }
        w += tmp;
      } else {
        w = 0xff + regA - value + carrySet();
        if (w < 0x100) {
          CLC();
          if (overflowSet() && w < 0x80) { CLV(); }
        } else {
          SEC();
          if (overflowSet() && w >= 0x180) { CLV(); }
        }
      }
      regA = w & 0xff;
      setNVflagsForRegA();
    }

    function testADC(value) {
      var tmp;
      if ((regA ^ value) & 0x80) {
        CLV();
      } else {
        setOverflow();
      }

      if (decimalMode()) {
        tmp = (regA & 0xf) + (value & 0xf) + carrySet();
        if (tmp >= 10) {
          tmp = 0x10 | ((tmp + 6) & 0xf);
        }
        tmp += (regA & 0xf0) + (value & 0xf0);
        if (tmp >= 160) {
          SEC();
          if (overflowSet() && tmp >= 0x180) { CLV(); }
          tmp += 0x60;
        } else {
          CLC();
          if (overflowSet() && tmp < 0x80) { CLV(); }
        }
      } else {
        tmp = regA + value + carrySet();
        if (tmp >= 0x100) {
          SEC();
          if (overflowSet() && tmp >= 0x180) { CLV(); }
        } else {
          CLC();
          if (overflowSet() && tmp < 0x80) { CLV(); }
        }
      }
      regA = tmp & 0xff;
      setNVflagsForRegA();
    }

    var instructions = {
      i00: function () {
        codeRunning = false;
        //BRK
      },

      i01: function () {
        var zp = (popByte() + regX) & 0xff;
        var addr = memory.getWord(zp);
        var value = memory.get(addr);
        regA |= value;
        ORA();
      },

      i05: function () {
        var zp = popByte();
        regA |= memory.get(zp);
        ORA();
      },

      i06: function () {
        var zp = popByte();
        var value = memory.get(zp);
        setCarryFlagFromBit7(value);
        value = (value << 1) & 0xff;
        memory.storeByte(zp, value);
        ASL(value);
      },

      i08: function () {
        stackPush(regP | 0x30);
        //PHP
      },

      i09: function () {
        regA |= popByte();
        ORA();
      },

      i0a: function () {
        setCarryFlagFromBit7(regA);
        regA = (regA << 1) & 0xff;
        ASL(regA);
      },

      i0d: function () {
        regA |= memory.get(popWord());
        ORA();
      },

      i0e: function () {
        var addr = popWord();
        var value = memory.get(addr);
        setCarryFlagFromBit7(value);
        value = (value << 1) & 0xff;
        memory.storeByte(addr, value);
        ASL(value);
      },

      i10: function () {
        var offset = popByte();
        if (!negativeSet()) { jumpBranch(offset); }
        //BPL
      },

      i11: function () {
        var zp = popByte();
        var value = memory.getWord(zp) + regY;
        regA |= memory.get(value);
        ORA();
      },

      i15: function () {
        var addr = (popByte() + regX) & 0xff;
        regA |= memory.get(addr);
        ORA();
      },

      i16: function () {
        var addr = (popByte() + regX) & 0xff;
        var value = memory.get(addr);
        setCarryFlagFromBit7(value);
        value = (value << 1) & 0xff;
        memory.storeByte(addr, value);
        ASL(value);
      },

      i18: function () {
        CLC();
      },

      i19: function () {
        var addr = popWord() + regY;
        regA |= memory.get(addr);
        ORA();
      },

      i1d: function () {
        var addr = popWord() + regX;
        regA |= memory.get(addr);
        ORA();
      },

      i1e: function () {
        var addr = popWord() + regX;
        var value = memory.get(addr);
        setCarryFlagFromBit7(value);
        value = (value << 1) & 0xff;
        memory.storeByte(addr, value);
        ASL(value);
      },

      i20: function () {
        var addr = popWord();
        var currAddr = regPC - 1;
        stackPush(((currAddr >> 8) & 0xff));
        stackPush((currAddr & 0xff));
        regPC = addr;
        //JSR
      },

      i21: function () {
        var zp = (popByte() + regX) & 0xff;
        var addr = memory.getWord(zp);
        var value = memory.get(addr);
        regA &= value;
        AND();
      },

      i24: function () {
        var zp = popByte();
        var value = memory.get(zp);
        BIT(value);
      },

      i25: function () {
        var zp = popByte();
        regA &= memory.get(zp);
        AND();
      },

      i26: function () {
        var sf = carrySet();
        var addr = popByte();
        var value = memory.get(addr);
        setCarryFlagFromBit7(value);
        value = (value << 1) & 0xff;
        value |= sf;
        memory.storeByte(addr, value);
        ROL(value);
      },

      i28: function () {
        regP = stackPop() | 0x30; // There is no B bit!
        //PLP
      },

      i29: function () {
        regA &= popByte();
        AND();
      },

      i2a: function () {
        var sf = carrySet();
        setCarryFlagFromBit7(regA);
        regA = (regA << 1) & 0xff;
        regA |= sf;
        ROL(regA);
      },

      i2c: function () {
        var value = memory.get(popWord());
        BIT(value);
      },

      i2d: function () {
        var value = memory.get(popWord());
        regA &= value;
        AND();
      },

      i2e: function () {
        var sf = carrySet();
        var addr = popWord();
        var value = memory.get(addr);
        setCarryFlagFromBit7(value);
        value = (value << 1) & 0xff;
        value |= sf;
        memory.storeByte(addr, value);
        ROL(value);
      },

      i30: function () {
        var offset = popByte();
        if (negativeSet()) { jumpBranch(offset); }
        //BMI
      },

      i31: function () {
        var zp = popByte();
        var value = memory.getWord(zp) + regY;
        regA &= memory.get(value);
        AND();
      },

      i35: function () {
        var addr = (popByte() + regX) & 0xff;
        regA &= memory.get(addr);
        AND();
      },

      i36: function () {
        var sf = carrySet();
        var addr = (popByte() + regX) & 0xff;
        var value = memory.get(addr);
        setCarryFlagFromBit7(value);
        value = (value << 1) & 0xff;
        value |= sf;
        memory.storeByte(addr, value);
        ROL(value);
      },

      i38: function () {
        SEC();
      },

      i39: function () {
        var addr = popWord() + regY;
        var value = memory.get(addr);
        regA &= value;
        AND();
      },

      i3d: function () {
        var addr = popWord() + regX;
        var value = memory.get(addr);
        regA &= value;
        AND();
      },

      i3e: function () {
        var sf = carrySet();
        var addr = popWord() + regX;
        var value = memory.get(addr);
        setCarryFlagFromBit7(value);
        value = (value << 1) & 0xff;
        value |= sf;
        memory.storeByte(addr, value);
        ROL(value);
      },

      i40: function () {
        regP = stackPop() | 0x30; // There is no B bit!
        regPC = stackPop() | (stackPop() << 8);
        //RTI
      },

      i41: function () {
        var zp = (popByte() + regX) & 0xff;
        var value = memory.getWord(zp);
        regA ^= memory.get(value);
        EOR();
      },

      i45: function () {
        var addr = popByte() & 0xff;
        var value = memory.get(addr);
        regA ^= value;
        EOR();
      },

      i46: function () {
        var addr = popByte() & 0xff;
        var value = memory.get(addr);
        setCarryFlagFromBit0(value);
        value = value >> 1;
        memory.storeByte(addr, value);
        LSR(value);
      },

      i48: function () {
        stackPush(regA);
        //PHA
      },

      i49: function () {
        regA ^= popByte();
        EOR();
      },

      i4a: function () {
        setCarryFlagFromBit0(regA);
        regA = regA >> 1;
        LSR(regA);
      },

      i4c: function () {
        regPC = popWord();
        //JMP
      },

      i4d: function () {
        var addr = popWord();
        var value = memory.get(addr);
        regA ^= value;
        EOR();
      },

      i4e: function () {
        var addr = popWord();
        var value = memory.get(addr);
        setCarryFlagFromBit0(value);
        value = value >> 1;
        memory.storeByte(addr, value);
        LSR(value);
      },

      i50: function () {
        var offset = popByte();
        if (!overflowSet()) { jumpBranch(offset); }
        //BVC
      },

      i51: function () {
        var zp = popByte();
        var value = memory.getWord(zp) + regY;
        regA ^= memory.get(value);
        EOR();
      },

      i55: function () {
        var addr = (popByte() + regX) & 0xff;
        regA ^= memory.get(addr);
        EOR();
      },

      i56: function () {
        var addr = (popByte() + regX) & 0xff;
        var value = memory.get(addr);
        setCarryFlagFromBit0(value);
        value = value >> 1;
        memory.storeByte(addr, value);
        LSR(value);
      },

      i58: function () {
        regP &= ~0x04;
        //CLI
      },

      i59: function () {
        var addr = popWord() + regY;
        var value = memory.get(addr);
        regA ^= value;
        EOR();
      },

      i5d: function () {
        var addr = popWord() + regX;
        var value = memory.get(addr);
        regA ^= value;
        EOR();
      },

      i5e: function () {
        var addr = popWord() + regX;
        var value = memory.get(addr);
        setCarryFlagFromBit0(value);
        value = value >> 1;
        memory.storeByte(addr, value);
        LSR(value);
      },

      i60: function () {
        regPC = (stackPop() | (stackPop() << 8)) + 1;
        //RTS
      },

      i61: function () {
        var zp = (popByte() + regX) & 0xff;
        var addr = memory.getWord(zp);
        var value = memory.get(addr);
        testADC(value);
        //ADC
      },

      i65: function () {
        var addr = popByte();
        var value = memory.get(addr);
        testADC(value);
        //ADC
      },

      i66: function () {
        var sf = carrySet();
        var addr = popByte();
        var value = memory.get(addr);
        setCarryFlagFromBit0(value);
        value = value >> 1;
        if (sf) { value |= 0x80; }
        memory.storeByte(addr, value);
        ROR(value);
      },

      i68: function () {
        regA = stackPop();
        setNVflagsForRegA();
        //PLA
      },

      i69: function () {
        var value = popByte();
        testADC(value);
        //ADC
      },

      i6a: function () {
        var sf = carrySet();
        setCarryFlagFromBit0(regA);
        regA = regA >> 1;
        if (sf) { regA |= 0x80; }
        ROR(regA);
      },

      i6c: function () {
        regPC = memory.getWord(popWord());
        //JMP
      },

      i6d: function () {
        var addr = popWord();
        var value = memory.get(addr);
        testADC(value);
        //ADC
      },

      i6e: function () {
        var sf = carrySet();
        var addr = popWord();
        var value = memory.get(addr);
        setCarryFlagFromBit0(value);
        value = value >> 1;
        if (sf) { value |= 0x80; }
        memory.storeByte(addr, value);
        ROR(value);
      },

      i70: function () {
        var offset = popByte();
        if (overflowSet()) { jumpBranch(offset); }
        //BVS
      },

      i71: function () {
        var zp = popByte();
        var addr = memory.getWord(zp);
        var value = memory.get(addr + regY);
        testADC(value);
        //ADC
      },

      i75: function () {
        var addr = (popByte() + regX) & 0xff;
        var value = memory.get(addr);
        testADC(value);
        //ADC
      },

      i76: function () {
        var sf = carrySet();
        var addr = (popByte() + regX) & 0xff;
        var value = memory.get(addr);
        setCarryFlagFromBit0(value);
        value = value >> 1;
        if (sf) { value |= 0x80; }
        memory.storeByte(addr, value);
        ROR(value);
      },

      i78: function () {
        regP |= 0x04;
        //SEI
      },

      i79: function () {
        var addr = popWord();
        var value = memory.get(addr + regY);
        testADC(value);
        //ADC
      },

      i7d: function () {
        var addr = popWord();
        var value = memory.get(addr + regX);
        testADC(value);
        //ADC
      },

      i7e: function () {
        var sf = carrySet();
        var addr = popWord() + regX;
        var value = memory.get(addr);
        setCarryFlagFromBit0(value);
        value = value >> 1;
        if (sf) { value |= 0x80; }
        memory.storeByte(addr, value);
        ROR(value);
      },

      i81: function () {
        var zp = (popByte() + regX) & 0xff;
        var addr = memory.getWord(zp);
        memory.storeByte(addr, regA);
        //STA
      },

      i84: function () {
        memory.storeByte(popByte(), regY);
        //STY
      },

      i85: function () {
        memory.storeByte(popByte(), regA);
        //STA
      },

      i86: function () {
        memory.storeByte(popByte(), regX);
        //STX
      },

      i88: function () {
        regY = (regY - 1) & 0xff;
        setNVflagsForRegY();
        //DEY
      },

      i8a: function () {
        regA = regX & 0xff;
        setNVflagsForRegA();
        //TXA
      },

      i8c: function () {
        memory.storeByte(popWord(), regY);
        //STY
      },

      i8d: function () {
        memory.storeByte(popWord(), regA);
        //STA
      },

      i8e: function () {
        memory.storeByte(popWord(), regX);
        //STX
      },

      i90: function () {
        var offset = popByte();
        if (!carrySet()) { jumpBranch(offset); }
        //BCC
      },

      i91: function () {
        var zp = popByte();
        var addr = memory.getWord(zp) + regY;
        memory.storeByte(addr, regA);
        //STA
      },

      i94: function () {
        memory.storeByte((popByte() + regX) & 0xff, regY);
        //STY
      },

      i95: function () {
        memory.storeByte((popByte() + regX) & 0xff, regA);
        //STA
      },

      i96: function () {
        memory.storeByte((popByte() + regY) & 0xff, regX);
        //STX
      },

      i98: function () {
        regA = regY & 0xff;
        setNVflagsForRegA();
        //TYA
      },

      i99: function () {
        memory.storeByte(popWord() + regY, regA);
        //STA
      },

      i9a: function () {
        regSP = regX & 0xff;
        //TXS
      },

      i9d: function () {
        var addr = popWord();
        memory.storeByte(addr + regX, regA);
        //STA
      },

      ia0: function () {
        regY = popByte();
        LDY();
      },

      ia1: function () {
        var zp = (popByte() + regX) & 0xff;
        var addr = memory.getWord(zp);
        regA = memory.get(addr);
        LDA();
      },

      ia2: function () {
        regX = popByte();
        LDX();
      },

      ia4: function () {
        regY = memory.get(popByte());
        LDY();
      },

      ia5: function () {
        regA = memory.get(popByte());
        LDA();
      },

      ia6: function () {
        regX = memory.get(popByte());
        LDX();
      },

      ia8: function () {
        regY = regA & 0xff;
        setNVflagsForRegY();
        //TAY
      },

      ia9: function () {
        regA = popByte();
        LDA();
      },

      iaa: function () {
        regX = regA & 0xff;
        setNVflagsForRegX();
        //TAX
      },

      iac: function () {
        regY = memory.get(popWord());
        LDY();
      },

      iad: function () {
        regA = memory.get(popWord());
        LDA();
      },

      iae: function () {
        regX = memory.get(popWord());
        LDX();
      },

      ib0: function () {
        var offset = popByte();
        if (carrySet()) { jumpBranch(offset); }
        //BCS
      },

      ib1: function () {
        var zp = popByte();
        var addr = memory.getWord(zp) + regY;
        regA = memory.get(addr);
        LDA();
      },

      ib4: function () {
        regY = memory.get((popByte() + regX) & 0xff);
        LDY();
      },

      ib5: function () {
        regA = memory.get((popByte() + regX) & 0xff);
        LDA();
      },

      ib6: function () {
        regX = memory.get((popByte() + regY) & 0xff);
        LDX();
      },

      ib8: function () {
        CLV();
      },

      ib9: function () {
        var addr = popWord() + regY;
        regA = memory.get(addr);
        LDA();
      },

      iba: function () {
        regX = regSP & 0xff;
        LDX();
        //TSX
      },

      ibc: function () {
        var addr = popWord() + regX;
        regY = memory.get(addr);
        LDY();
      },

      ibd: function () {
        var addr = popWord() + regX;
        regA = memory.get(addr);
        LDA();
      },

      ibe: function () {
        var addr = popWord() + regY;
        regX = memory.get(addr);
        LDX();
      },

      ic0: function () {
        var value = popByte();
        doCompare(regY, value);
        //CPY
      },

      ic1: function () {
        var zp = (popByte() + regX) & 0xff;
        var addr = memory.getWord(zp);
        var value = memory.get(addr);
        doCompare(regA, value);
        //CPA
      },

      ic4: function () {
        var value = memory.get(popByte());
        doCompare(regY, value);
        //CPY
      },

      ic5: function () {
        var value = memory.get(popByte());
        doCompare(regA, value);
        //CPA
      },

      ic6: function () {
        var zp = popByte();
        DEC(zp);
      },

      ic8: function () {
        regY = (regY + 1) & 0xff;
        setNVflagsForRegY();
        //INY
      },

      ic9: function () {
        var value = popByte();
        doCompare(regA, value);
        //CMP
      },

      ica: function () {
        regX = (regX - 1) & 0xff;
        setNVflagsForRegX();
        //DEX
      },

      icc: function () {
        var value = memory.get(popWord());
        doCompare(regY, value);
        //CPY
      },

      icd: function () {
        var value = memory.get(popWord());
        doCompare(regA, value);
        //CPA
      },

      ice: function () {
        var addr = popWord();
        DEC(addr);
      },

      id0: function () {
        var offset = popByte();
        if (!zeroSet()) { jumpBranch(offset); }
        //BNE
      },

      id1: function () {
        var zp = popByte();
        var addr = memory.getWord(zp) + regY;
        var value = memory.get(addr);
        doCompare(regA, value);
        //CMP
      },

      id5: function () {
        var value = memory.get((popByte() + regX) & 0xff);
        doCompare(regA, value);
        //CMP
      },

      id6: function () {
        var addr = (popByte() + regX) & 0xff;
        DEC(addr);
      },

      id8: function () {
        regP &= 0xf7;
        //CLD
      },

      id9: function () {
        var addr = popWord() + regY;
        var value = memory.get(addr);
        doCompare(regA, value);
        //CMP
      },

      idd: function () {
        var addr = popWord() + regX;
        var value = memory.get(addr);
        doCompare(regA, value);
        //CMP
      },

      ide: function () {
        var addr = popWord() + regX;
        DEC(addr);
      },

      ie0: function () {
        var value = popByte();
        doCompare(regX, value);
        //CPX
      },

      ie1: function () {
        var zp = (popByte() + regX) & 0xff;
        var addr = memory.getWord(zp);
        var value = memory.get(addr);
        testSBC(value);
        //SBC
      },

      ie4: function () {
        var value = memory.get(popByte());
        doCompare(regX, value);
        //CPX
      },

      ie5: function () {
        var addr = popByte();
        var value = memory.get(addr);
        testSBC(value);
        //SBC
      },

      ie6: function () {
        var zp = popByte();
        INC(zp);
      },

      ie8: function () {
        regX = (regX + 1) & 0xff;
        setNVflagsForRegX();
        //INX
      },

      ie9: function () {
        var value = popByte();
        testSBC(value);
        //SBC
      },

      iea: function () {
        //NOP
      },

      i42: function () {
        //WDM  -- pseudo op for emulator: arg 0 to output A to message box
        var value = popByte();
        if (value == 0)
          message(String.fromCharCode(regA));
      },

      iec: function () {
        var value = memory.get(popWord());
        doCompare(regX, value);
        //CPX
      },

      ied: function () {
        var addr = popWord();
        var value = memory.get(addr);
        testSBC(value);
        //SBC
      },

      iee: function () {
        var addr = popWord();
        INC(addr);
      },

      if0: function () {
        var offset = popByte();
        if (zeroSet()) { jumpBranch(offset); }
        //BEQ
      },

      if1: function () {
        var zp = popByte();
        var addr = memory.getWord(zp);
        var value = memory.get(addr + regY);
        testSBC(value);
        //SBC
      },

      if5: function () {
        var addr = (popByte() + regX) & 0xff;
        var value = memory.get(addr);
        testSBC(value);
        //SBC
      },

      if6: function () {
        var addr = (popByte() + regX) & 0xff;
        INC(addr);
      },

      if8: function () {
        regP |= 8;
        //SED
      },

      if9: function () {
        var addr = popWord();
        var value = memory.get(addr + regY);
        testSBC(value);
        //SBC
      },

      ifd: function () {
        var addr = popWord();
        var value = memory.get(addr + regX);
        testSBC(value);
        //SBC
      },

      ife: function () {
        var addr = popWord() + regX;
        INC(addr);
      },

      ierr: function () {
        message("Address $" + addr2hex(regPC) + " - unknown opcode");
        codeRunning = false;
      }
    };

    function stackPush(value) {
      memory.set((regSP & 0xff) + 0x100, value & 0xff);
      regSP--;
      if (regSP < 0) {
        regSP &= 0xff;
        message("6502 Stack filled! Wrapping...");
      }
    }

    function stackPop() {
      var value;
      regSP++;
      if (regSP >= 0x100) {
        regSP &= 0xff;
        message("6502 Stack emptied! Wrapping...");
      }
      value = memory.get(regSP + 0x100);
      return value;
    }

    // Pops a byte
    function popByte() {
      return(memory.get(regPC++) & 0xff);
    }

    // Pops a little-endian word
    function popWord() {
      return popByte() + (popByte() << 8);
    }

    var OP_CYCLES = [
      7,6,2,8,3,3,5,5,3,2,2,2,4,4,6,6, 2,5,2,8,4,4,6,6,2,4,2,7,4,4,7,7,
      6,6,2,8,3,3,5,5,4,2,2,2,4,4,6,6, 2,5,2,8,4,4,6,6,2,4,2,7,4,4,7,7,
      6,6,2,8,3,3,5,5,3,2,2,2,3,4,6,6, 2,5,2,8,4,4,6,6,2,4,2,7,4,4,7,7,
      6,6,2,8,3,3,5,5,4,2,2,2,5,4,6,6, 2,5,2,8,4,4,6,6,2,4,2,7,4,4,7,7,
      2,6,2,6,3,3,3,3,2,2,2,2,4,4,4,4, 2,6,2,6,4,4,4,4,2,5,2,5,5,5,5,5,
      2,6,2,6,3,3,3,3,2,2,2,2,4,4,4,4, 2,5,2,5,4,4,4,4,2,4,2,4,4,4,4,4,
      2,6,2,8,3,3,5,5,2,2,2,2,4,4,6,6, 2,5,2,8,4,4,6,6,2,4,2,7,4,4,7,7,
      2,6,2,8,3,3,5,5,2,2,2,2,4,4,6,6, 2,5,2,8,4,4,6,6,2,4,2,7,4,4,7,7
    ];
    var simSpeed = '1mhz';
    var lastRunTime = 0;
    var cachedBoot = null;
    var assembledBytes = null;
    var programLoaded = false;
    var breakpoints = {};
    var breakpointPCs = {};
    var skipBreakpointPC = -1;

    function setSpeed(spd) {
      simSpeed = spd || '1mhz';
    }

    function toggleBreakpoint(lineIdx) {
      if (breakpoints[lineIdx]) delete breakpoints[lineIdx];
      else breakpoints[lineIdx] = true;
      rebuildBreakpointPCs();
      return !!breakpoints[lineIdx];
    }

    function hasBreakpoint(lineIdx) {
      return !!breakpoints[lineIdx];
    }

    function rebuildBreakpointPCs() {
      breakpointPCs = {};
      if (typeof assembler === 'undefined' || !assembler.getPCForLine) return;
      for (var ln in breakpoints) {
        if (!breakpoints[ln]) continue;
        var pc = assembler.getPCForLine(parseInt(ln, 10));
        if (pc >= 0) breakpointPCs[pc] = parseInt(ln, 10);
      }
    }

    function initDramPattern() {
      for (var i = 0; i < 0xc000; i += 256) {
        for (var j = 0; j < 128; j++) memory.set(i + j, 0x00);
        for (var k = 128; k < 256; k++) memory.set(i + k, 0xff);
      }
    }

    function stepRaw(withAudio) {
      memory.setOpcodeAddr(regPC);
      var cycles = executeNextInstruction();
      if (via) via.clock(cycles);
      if (acia) acia.clock(cycles);
      if (((via && via.irqPending()) || (acia && acia.irqPending())) && (regP & 0x04) === 0) {
        stackPush((regPC >> 8) & 0xff);
        stackPush(regPC & 0xff);
        stackPush((regP & 0xef) | 0x20);
        regP |= 0x04;
        regPC = memory.getWord(0xfffe);
        cycles += 7;
        if (via) via.clock(7);
        if (acia) acia.clock(7);
      }
      if (withAudio && psg) psg.stepCycles(cycles);
      return cycles;
    }

    function bootOricToReady() {
      if (cachedBoot) {
        memory.restoreRam(cachedBoot.ram);
        if (via) via.importFullState(cachedBoot.via);
        if (acia) acia.reset();
        if (psg) psg.reset();
        regA = cachedBoot.a; regX = cachedBoot.x; regY = cachedBoot.y;
        regSP = cachedBoot.sp; regP = cachedBoot.p; regPC = cachedBoot.pc;
        memory.setTrapsEnabled(true);
        return;
      }

      initDramPattern();
      if (via) via.reset();
      if (acia) acia.reset();
      if (psg) psg.reset();
      if (keyboard) keyboard.clear();
      memory.setTrapsEnabled(true);

      regA = regX = regY = 0;
      regSP = 0xfd;
      regP = 0x24;
      regPC = memory.getWord(0xfffc);

      // Run cold boot at turbo speed until Ready prompt (~3.5M cycles max)
      var total = 0;
      while (total < 4500000) {
        total += stepRaw(false);
        if (regPC === 0xeb78 && total > 1500000) {
          // Run a few more frames so Ready + cursor settle
          for (var extra = 0; extra < 50000; extra += stepRaw(false)) {}
          break;
        }
      }

      cachedBoot = {
        ram: memory.saveRam(),
        via: via ? via.exportFullState() : null,
        a: regA, x: regX, y: regY, sp: regSP, p: regP, pc: regPC
      };
    }

    function buildInternalTap(startAddr, bytes) {
      var endAddr = (startAddr + bytes.length - 1) & 0xffff;
      var header = [
        0x16, 0x16, 0x16, 0x24, 0x00, 0x00, 0x80, 0xC7,
        (endAddr >> 8) & 0xff, endAddr & 0xff,
        (startAddr >> 8) & 0xff, startAddr & 0xff, 0x00
      ];
      var nameBytes = [0x50, 0x52, 0x4f, 0x47, 0x00]; // "PROG\0"
      var tap = new Uint8Array(header.length + nameBytes.length + bytes.length);
      tap.set(header, 0);
      tap.set(nameBytes, header.length);
      tap.set(bytes, header.length + nameBytes.length);
      return tap;
    }

    function injectAndCload() {
      if (!assembledBytes || assembledBytes.length === 0) return false;
      bootOricToReady();
      if (tape && keyboard) {
        var tap = buildInternalTap(0x0600, assembledBytes);
        tape.insert('PROG.TAP', tap);
        keyboard.clear();
        keyboard.typeString('CLOAD""\r');

        // Turbo-run CLOAD"" until Oric ROM jumps to $0600 (autorun)
        var frameCy = 0;
        var total = 0;
        while (total < 4000000 && regPC !== 0x0600) {
          var c = stepRaw(false);
          total += c;
          frameCy += c;
          if (frameCy >= 16667) {
            frameCy -= 16667;
            keyboard.tickFrame();
          }
        }
        keyboard.clear();
      }
      // Ensure $0600 is exact and PC is $0600
      if (regPC !== 0x0600) {
        for (var i = 0; i < assembledBytes.length; i++) {
          memory.set(0x0600 + i, assembledBytes[i]);
        }
        regPC = 0x0600;
      }
      programLoaded = true;
      display.markDirty();
      display.render(true);
      return true;
    }

    function prepareProgram() {
      assembledBytes = memory.getSource(0x0600);
      rebuildBreakpointPCs();
      bootOricToReady();
      // Also write assembled bytes at $0600 for immediate inspection / Step debugging
      for (var i = 0; i < assembledBytes.length; i++) {
        memory.set(0x0600 + i, assembledBytes[i]);
      }
      regPC = 0x0600;
      programLoaded = false;
      skipBreakpointPC = -1;
      display.markDirty();
      display.render(true);
      updateDebugInfo();
    }

    function rewindPC() {
      prepareProgram();
    }

    // Executes the assembled code via virtual Oric boot + CLOAD""
    function runBinary() {
      if (codeRunning) {
        stop();
        ui.stop();
      } else {
        if (psg) psg.initAudio();
        if (!programLoaded || regPC < 0x0600) {
          injectAndCload();
        }
        if (debug || breakpointPCs[0x0600] !== undefined) {
          // If debugger is active and we just loaded at $0600, pause ready to step!
          if (debug && !programLoaded) {
            updateDebugInfo();
            return;
          }
        }
        if (debug) {
          // Resuming from debugger: uncheck debug and continue running until breakpoint/stop
          debug = false;
          $node.find('.debug').prop('checked', false);
          skipBreakpointPC = regPC;
        }
        ui.play();
        codeRunning = true;
        lastRunTime = performance.now();
        executeId = setInterval(multiExecute, 15);
      }
    }

    function multiExecute() {
      if (!debug) {
        if (keyboard) keyboard.tickFrame();
        if (simSpeed === 'slow') {
          for (var w = 0; w < 97; w++) {
            if (!codeRunning) break;
            if (breakpointPCs[regPC] !== undefined && regPC !== skipBreakpointPC) {
              hitBreakpoint();
              break;
            }
            skipBreakpointPC = -1;
            execute();
          }
        } else {
          // Exact wall-clock 1.00 MHz Oric clock (1000 cycles/ms, capped at 40ms)
          var now = performance.now();
          var dt = Math.min(Math.max(now - lastRunTime, 0), 40);
          lastRunTime = now;
          var budget = Math.floor(dt * 1000);
          while (budget > 0 && codeRunning) {
            if (breakpointPCs[regPC] !== undefined && regPC !== skipBreakpointPC) {
              hitBreakpoint();
              break;
            }
            skipBreakpointPC = -1;
            budget -= execute();
          }
        }
      }
      display.render(false);
      updateDebugInfo();
    }

    function continueToBreakpoint() {
      if (codeRunning) return;
      if (psg) psg.initAudio();
      if (!programLoaded || regPC < 0x0600) {
        injectAndCload();
      }
      debug = false;
      $node.find('.debug').prop('checked', false);
      skipBreakpointPC = regPC;
      ui.play();
      codeRunning = true;
      lastRunTime = performance.now();
      executeId = setInterval(multiExecute, 15);
    }

    function hitBreakpoint() {
      var bpLine = breakpointPCs[regPC];
      codeRunning = false;
      clearInterval(executeId);
      debug = true;
      skipBreakpointPC = regPC;
      $node.find('.debug').prop('checked', true);
      ui.stop();
      ui.debugOn();
      display.render(true);
      updateDebugInfo();
      message("Point d'arrêt atteint à $" + addr2hex(regPC) + " (ligne " + (bpLine + 1) + ")");
    }


    function executeNextInstruction() {
      var opcode = popByte();
      var cycles = OP_CYCLES[opcode] || 2;
      var instructionName = opcode.toString(16).toLowerCase();
      if (instructionName.length === 1) {
        instructionName = '0' + instructionName;
      }
      var instruction = instructions['i' + instructionName];

      if (instruction) {
        instruction();
      } else {
        instructions.ierr();
      }
      return cycles;
    }

    // Executes one instruction. This is the main part of the CPU simulator.
    function execute(debugging) {
      if (!codeRunning && !debugging) { return 0; }

      setRandomByte();
      var cycles = stepRaw(true);

      if ((regPC === 0) || (!codeRunning && !debugging)) {
        stop();
        message("Program end at PC=$" + addr2hex(regPC - 1));
        ui.stop();
      }
      return cycles;
    }

    function setRandomByte() {
      memory.set(0xfe, Math.floor(Math.random() * 256));
    }

    function updateMonitor() {
      if (monitoring) {
        var start = parseInt($node.find('.start').val(), 16);
        var length = parseInt($node.find('.length').val(), 16);

        var end = start + length - 1;

        var monitorNode = $node.find('.monitor code');

        var cols = parseInt($node.find('.monitorCols').val(), 10) || 40;

        if (!isNaN(start) && !isNaN(length) && start >= 0 && length > 0 && end <= 0xffff) {
          monitorNode.html(memory.format(start, length, cols));
        } else {
          monitorNode.html('Cannot monitor this range. Valid ranges are between $0000 and $ffff, inclusive.');
        }
      }
    }

    function handleMonitorRangeChange() {

      var $start  = $node.find('.start'),
          $length = $node.find('.length'),
          start   = parseInt($start.val(), 16),
          length  = parseInt($length.val(), 16),
          end     = start + length - 1;

      $start.removeClass('monitor-invalid');
      $length.removeClass('monitor-invalid');

      if(isNaN(start) || start < 0 || start > 0xffff) {

        $start.addClass('monitor-invalid');

      } else if(isNaN(length) || end > 0xffff) {

        $length.addClass('monitor-invalid');
      }
    }

    // Execute one instruction and print values
    function debugExec() {
      execute(true);
      display.render(true);
      updateDebugInfo();
    }

    // Step Over: if current instruction is JSR ($20), run until return address
    function stepOver() {
      var op = memory.get(regPC) & 0xff;
      if (op !== 0x20) {
        debugExec();
        return;
      }
      var returnPC = (regPC + 3) & 0xffff;
      var maxCycles = 2000000;
      var total = 0;
      while (total < maxCycles) {
        total += execute(true);
        if (regPC === returnPC || regPC === 0) {
          break;
        }
      }
      display.render(true);
      updateDebugInfo();
    }

    var DIS_TABLE = {
      0x00:['BRK','imp'],0x01:['ORA','inx'],0x05:['ORA','zp'],0x06:['ASL','zp'],0x08:['PHP','imp'],0x09:['ORA','imm'],0x0A:['ASL','acc'],0x0D:['ORA','abs'],0x0E:['ASL','abs'],
      0x10:['BPL','rel'],0x11:['ORA','iny'],0x15:['ORA','zpx'],0x16:['ASL','zpx'],0x18:['CLC','imp'],0x19:['ORA','aby'],0x1D:['ORA','abx'],0x1E:['ASL','abx'],
      0x20:['JSR','abs'],0x21:['AND','inx'],0x24:['BIT','zp'],0x25:['AND','zp'],0x26:['ROL','zp'],0x28:['PLP','imp'],0x29:['AND','imm'],0x2A:['ROL','acc'],0x2C:['BIT','abs'],0x2D:['AND','abs'],0x2E:['ROL','abs'],
      0x30:['BMI','rel'],0x31:['AND','iny'],0x35:['AND','zpx'],0x36:['ROL','zpx'],0x38:['SEC','imp'],0x39:['AND','aby'],0x3D:['AND','abx'],0x3E:['ROL','abx'],
      0x40:['RTI','imp'],0x41:['EOR','inx'],0x45:['EOR','zp'],0x46:['LSR','zp'],0x48:['PHA','imp'],0x49:['EOR','imm'],0x4A:['LSR','acc'],0x4C:['JMP','abs'],0x4D:['EOR','abs'],0x4E:['LSR','abs'],
      0x50:['BVC','rel'],0x51:['EOR','iny'],0x55:['EOR','zpx'],0x56:['LSR','zpx'],0x58:['CLI','imp'],0x59:['EOR','aby'],0x5D:['EOR','abx'],0x5E:['LSR','abx'],
      0x60:['RTS','imp'],0x61:['ADC','inx'],0x65:['ADC','zp'],0x66:['ROR','zp'],0x68:['PLA','imp'],0x69:['ADC','imm'],0x6A:['ROR','acc'],0x6C:['JMP','ind'],0x6D:['ADC','abs'],0x6E:['ROR','abs'],
      0x70:['BVS','rel'],0x71:['ADC','iny'],0x75:['ADC','zpx'],0x76:['ROR','zpx'],0x78:['SEI','imp'],0x79:['ADC','aby'],0x7D:['ADC','abx'],0x7E:['ROR','abx'],
      0x81:['STA','inx'],0x84:['STY','zp'],0x85:['STA','zp'],0x86:['STX','zp'],0x88:['DEY','imp'],0x8A:['TXA','imp'],0x8C:['STY','abs'],0x8D:['STA','abs'],0x8E:['STX','abs'],
      0x90:['BCC','rel'],0x91:['STA','iny'],0x94:['STY','zpx'],0x95:['STA','zpx'],0x96:['STX','zpy'],0x98:['TYA','imp'],0x99:['STA','aby'],0x9A:['TXS','imp'],0x9D:['STA','abx'],
      0xA0:['LDY','imm'],0xA1:['LDA','inx'],0xA2:['LDX','imm'],0xA4:['LDY','zp'],0xA5:['LDA','zp'],0xA6:['LDX','zp'],0xA8:['TAY','imp'],0xA9:['LDA','imm'],0xAA:['TAX','imp'],0xAC:['LDY','abs'],0xAD:['LDA','abs'],0xAE:['LDX','abs'],
      0xB0:['BCS','rel'],0xB1:['LDA','iny'],0xB4:['LDY','zpx'],0xB5:['LDA','zpx'],0xB6:['LDX','zpy'],0xB8:['CLV','imp'],0xB9:['LDA','aby'],0xBA:['TSX','imp'],0xBC:['LDY','abx'],0xBD:['LDA','abx'],0xBE:['LDX','aby'],
      0xC0:['CPY','imm'],0xC1:['CMP','inx'],0xC4:['CPY','zp'],0xC5:['CMP','zp'],0xC6:['DEC','zp'],0xC8:['INY','imp'],0xC9:['CMP','imm'],0xCA:['DEX','imp'],0xCC:['CPY','abs'],0xCD:['CMP','abs'],0xCE:['DEC','abs'],
      0xD0:['BNE','rel'],0xD1:['CMP','iny'],0xD5:['CMP','zpx'],0xD6:['DEC','zpx'],0xD8:['CLD','imp'],0xD9:['CMP','aby'],0xDD:['CMP','abx'],0xDE:['DEC','abx'],
      0xE0:['CPX','imm'],0xE1:['SBC','inx'],0xE4:['CPX','zp'],0xE5:['SBC','zp'],0xE6:['INC','zp'],0xE8:['INX','imp'],0xE9:['SBC','imm'],0xEA:['NOP','imp'],0xEC:['CPX','abs'],0xED:['SBC','abs'],0xEE:['INC','abs'],
      0xF0:['BEQ','rel'],0xF1:['SBC','iny'],0xF5:['SBC','zpx'],0xF6:['INC','zpx'],0xF8:['SED','imp'],0xF9:['SBC','aby'],0xFD:['SBC','abx'],0xFE:['INC','abx']
    };

    function disassembleAt(pc) {
      var op = memory.get(pc) & 0xff;
      var info = DIS_TABLE[op];
      if (!info) return '$' + addr2hex(pc) + ': ??? ($' + num2hex(op) + ')';
      var mn = info[0], m = info[1];
      var b1 = memory.get((pc + 1) & 0xffff) & 0xff;
      var b2 = memory.get((pc + 2) & 0xffff) & 0xff;
      var arg = '';
      if (m === 'acc') arg = 'A';
      else if (m === 'imm') arg = '#$' + num2hex(b1);
      else if (m === 'zp') arg = '$' + num2hex(b1);
      else if (m === 'zpx') arg = '$' + num2hex(b1) + ',X';
      else if (m === 'zpy') arg = '$' + num2hex(b1) + ',Y';
      else if (m === 'inx') arg = '($' + num2hex(b1) + ',X)';
      else if (m === 'iny') arg = '($' + num2hex(b1) + '),Y';
      else if (m === 'rel') {
        var rel = (b1 < 0x80) ? b1 : (b1 - 256);
        arg = '$' + addr2hex((pc + 2 + rel) & 0xffff);
      }
      else if (m === 'abs') arg = '$' + addr2hex(b1 | (b2 << 8));
      else if (m === 'abx') arg = '$' + addr2hex(b1 | (b2 << 8)) + ',X';
      else if (m === 'aby') arg = '$' + addr2hex(b1 | (b2 << 8)) + ',Y';
      else if (m === 'ind') arg = '($' + addr2hex(b1 | (b2 << 8)) + ')';
      return '$' + addr2hex(pc) + ': <strong>' + mn + ' ' + arg + '</strong>';
    }

    function updateDebugInfo() {
      var html = '<div class="dbg-regs">' +
        '<span><b>A</b> $' + num2hex(regA) + '</span>' +
        '<span><b>X</b> $' + num2hex(regX) + '</span>' +
        '<span><b>Y</b> $' + num2hex(regY) + '</span>' +
        '<span><b>SP</b> $' + num2hex(regSP) + '</span>' +
        '<span class="dbg-pc"><b>PC</b> $' + addr2hex(regPC) + '</span>' +
        '</div>';

      html += '<div class="dbg-instr">&#9654; ' + disassembleAt(regPC) + '</div>';

      var flagNames = ['N', 'V', '-', 'B', 'D', 'I', 'Z', 'C'];
      html += '<div class="dbg-flags">';
      for (var i = 7; i >= 0; i--) {
        var bit = (regP >> i) & 1;
        var fn = flagNames[7 - i];
        html += '<span class="dbg-flag ' + (bit ? 'on' : 'off') + '">' + fn + ':' + bit + '</span>';
      }
      html += '</div>';

      if (via) {
        var vs = via.getState();
        html += '<div class="dbg-hw">' +
          '<span><b>VIA</b> PCR=$' + num2hex(vs.pcr) + ' IFR=$' + num2hex(vs.ifr) + '</span>' +
          '<span><b>AY</b> R=' + vs.ayCreg + ' ORA=$' + num2hex(vs.ora) + '</span>' +
          '</div>';
      }
      $node.find('.minidebugger').html(html);
      if (typeof ui.highlightLine === 'function') {
        if (debug || !codeRunning) {
          ui.highlightLine(assembler.getLineForPC(regPC));
        } else {
          ui.highlightLine(-1);
        }
      }
      updateMonitor();
    }

    // gotoAddr() - Set PC to address (or address of label)
    function gotoAddr() {
      var inp = prompt("Enter address or label", "");
      var addr = 0;
      if (labels.find(inp)) {
        addr = parseInt(labels.getPC(inp), 10);
      } else {
        if (inp.match(/^0x[0-9a-f]{1,4}$/i)) {
          inp = inp.replace(/^0x/, "");
          addr = parseInt(inp, 16);
        } else if (inp.match(/^\$[0-9a-f]{1,4}$/i)) {
          inp = inp.replace(/^\$/, "");
          addr = parseInt(inp, 16);
        }
      }
      if (addr === 0) {
        message("Unable to find/parse given address/label");
      } else {
        regPC = addr;
      }
      updateDebugInfo();
    }


    function stopDebugger() {
      debug = false;
    }

    function enableDebugger() {
      debug = true;
      if (codeRunning) {
        updateDebugInfo();
      }
    }

    // reset() - Reset Oric Atmos to Ready prompt.
    function reset() {
      bootOricToReady();
      programLoaded = false;
      skipBreakpointPC = -1;
      if (assembledBytes) {
        for (var i = 0; i < assembledBytes.length; i++) {
          memory.set(0x0600 + i, assembledBytes[i]);
        }
        regPC = 0x0600;
      }
      display.markDirty();
      display.render(true);
      updateDebugInfo();
    }

    function stop() {
      codeRunning = false;
      clearInterval(executeId);
      display.render(true);
      message("\nStopped\n");
    }

    function toggleMonitor (state) {
      monitoring = state;
    }

    return {
      runBinary: runBinary,
      enableDebugger: enableDebugger,
      stopDebugger: stopDebugger,
      debugExec: debugExec,
      stepOver: stepOver,
      continueToBreakpoint: continueToBreakpoint,
      updateMonitor: updateMonitor,
      gotoAddr: gotoAddr,
      reset: reset,
      rewindPC: rewindPC,
      prepareProgram: prepareProgram,
      toggleBreakpoint: toggleBreakpoint,
      hasBreakpoint: hasBreakpoint,
      stop: stop,
      toggleMonitor: toggleMonitor,
      handleMonitorRangeChange: handleMonitorRangeChange,
      setSpeed: setSpeed
    };
  }


  function Labels() {
    var labelIndex = [];

    function indexLines(lines, symbols) {
      for (var i = 0; i < lines.length; i++) {
        if (!indexLine(lines[i], symbols)) {
          message("**Label already defined at line " + (i + 1) + ":** " + lines[i]);
          return false;
        }
      }
      return true;
    }

    // Extract label if line contains one and calculate position in memory.
    // Return false if label already exists.
    function indexLine(input, symbols) {
          
      // Figure out how many bytes this instruction takes
      var currentPC = assembler.getCurrentPC();
      assembler.assembleLine(input, 0, symbols); //TODO: find a better way for Labels to have access to assembler

      // Find command or label
      if (input.match(/^\w+:/)) {
        var label = input.replace(/(^\w+):.*$/, "$1");
        
        if (symbols.lookup(label)) {
          message("**Label " + label + "is already used as a symbol; please rename one of them**");
          return false;
        }
        
        return push(label + "|" + currentPC);
      }
      return true;
    }

    // Push label to array. Return false if label already exists.
    function push(name) {
      if (find(name)) {
        return false;
      }
      labelIndex.push(name + "|");
      return true;
    }

    // Returns true if label exists.
    function find(name) {
      var nameAndAddr;
      for (var i = 0; i < labelIndex.length; i++) {
        nameAndAddr = labelIndex[i].split("|");
        if (name === nameAndAddr[0]) {
          return true;
        }
      }
      return false;
    }

    // Associates label with address
    function setPC(name, addr) {
      var nameAndAddr;
      for (var i = 0; i < labelIndex.length; i++) {
        nameAndAddr = labelIndex[i].split("|");
        if (name === nameAndAddr[0]) {
          labelIndex[i] = name + "|" + addr;
          return true;
        }
      }
      return false;
    }

    // Get address associated with label
    function getPC(name) {
      var nameAndAddr;
      for (var i = 0; i < labelIndex.length; i++) {
        nameAndAddr = labelIndex[i].split("|");
        if (name === nameAndAddr[0]) {
          return (nameAndAddr[1]);
        }
      }
      return -1;
    }

    function displayMessage() {
      var str = "Found " + labelIndex.length + " label";
      if (labelIndex.length !== 1) {
        str += "s";
      }
      message(str + ".");
    }

    function reset() {
      labelIndex = [];
    }

    return {
      indexLines: indexLines,
      find: find,
      getPC: getPC,
      displayMessage: displayMessage,
      reset: reset
    };
  }


  function Assembler() {
    var defaultCodePC;
    var codeLen;
    var codeAssembledOK = false;
    var wasOutOfRangeBranch = false;
    var pcToLine = {};
    var lineToPC = {};

    var Opcodes = [
      /* Name, Imm,  ZP,   ZPX,  ZPY,  ABS, ABSX, ABSY,  IND, INDX, INDY, SNGL, BRA */
      ["ADC", 0x69, 0x65, 0x75, null, 0x6d, 0x7d, 0x79, null, 0x61, 0x71, null, null],
      ["AND", 0x29, 0x25, 0x35, null, 0x2d, 0x3d, 0x39, null, 0x21, 0x31, null, null],
      ["ASL", null, 0x06, 0x16, null, 0x0e, 0x1e, null, null, null, null, 0x0a, null],
      ["BIT", null, 0x24, null, null, 0x2c, null, null, null, null, null, null, null],
      ["BPL", null, null, null, null, null, null, null, null, null, null, null, 0x10],
      ["BMI", null, null, null, null, null, null, null, null, null, null, null, 0x30],
      ["BVC", null, null, null, null, null, null, null, null, null, null, null, 0x50],
      ["BVS", null, null, null, null, null, null, null, null, null, null, null, 0x70],
      ["BCC", null, null, null, null, null, null, null, null, null, null, null, 0x90],
      ["BCS", null, null, null, null, null, null, null, null, null, null, null, 0xb0],
      ["BNE", null, null, null, null, null, null, null, null, null, null, null, 0xd0],
      ["BEQ", null, null, null, null, null, null, null, null, null, null, null, 0xf0],
      ["BRK", null, null, null, null, null, null, null, null, null, null, 0x00, null],
      ["CMP", 0xc9, 0xc5, 0xd5, null, 0xcd, 0xdd, 0xd9, null, 0xc1, 0xd1, null, null],
      ["CPX", 0xe0, 0xe4, null, null, 0xec, null, null, null, null, null, null, null],
      ["CPY", 0xc0, 0xc4, null, null, 0xcc, null, null, null, null, null, null, null],
      ["DEC", null, 0xc6, 0xd6, null, 0xce, 0xde, null, null, null, null, null, null],
      ["EOR", 0x49, 0x45, 0x55, null, 0x4d, 0x5d, 0x59, null, 0x41, 0x51, null, null],
      ["CLC", null, null, null, null, null, null, null, null, null, null, 0x18, null],
      ["SEC", null, null, null, null, null, null, null, null, null, null, 0x38, null],
      ["CLI", null, null, null, null, null, null, null, null, null, null, 0x58, null],
      ["SEI", null, null, null, null, null, null, null, null, null, null, 0x78, null],
      ["CLV", null, null, null, null, null, null, null, null, null, null, 0xb8, null],
      ["CLD", null, null, null, null, null, null, null, null, null, null, 0xd8, null],
      ["SED", null, null, null, null, null, null, null, null, null, null, 0xf8, null],
      ["INC", null, 0xe6, 0xf6, null, 0xee, 0xfe, null, null, null, null, null, null],
      ["JMP", null, null, null, null, 0x4c, null, null, 0x6c, null, null, null, null],
      ["JSR", null, null, null, null, 0x20, null, null, null, null, null, null, null],
      ["LDA", 0xa9, 0xa5, 0xb5, null, 0xad, 0xbd, 0xb9, null, 0xa1, 0xb1, null, null],
      ["LDX", 0xa2, 0xa6, null, 0xb6, 0xae, null, 0xbe, null, null, null, null, null],
      ["LDY", 0xa0, 0xa4, 0xb4, null, 0xac, 0xbc, null, null, null, null, null, null],
      ["LSR", null, 0x46, 0x56, null, 0x4e, 0x5e, null, null, null, null, 0x4a, null],
      ["NOP", null, null, null, null, null, null, null, null, null, null, 0xea, null],
      ["ORA", 0x09, 0x05, 0x15, null, 0x0d, 0x1d, 0x19, null, 0x01, 0x11, null, null],
      ["TAX", null, null, null, null, null, null, null, null, null, null, 0xaa, null],
      ["TXA", null, null, null, null, null, null, null, null, null, null, 0x8a, null],
      ["DEX", null, null, null, null, null, null, null, null, null, null, 0xca, null],
      ["INX", null, null, null, null, null, null, null, null, null, null, 0xe8, null],
      ["TAY", null, null, null, null, null, null, null, null, null, null, 0xa8, null],
      ["TYA", null, null, null, null, null, null, null, null, null, null, 0x98, null],
      ["DEY", null, null, null, null, null, null, null, null, null, null, 0x88, null],
      ["INY", null, null, null, null, null, null, null, null, null, null, 0xc8, null],
      ["ROR", null, 0x66, 0x76, null, 0x6e, 0x7e, null, null, null, null, 0x6a, null],
      ["ROL", null, 0x26, 0x36, null, 0x2e, 0x3e, null, null, null, null, 0x2a, null],
      ["RTI", null, null, null, null, null, null, null, null, null, null, 0x40, null],
      ["RTS", null, null, null, null, null, null, null, null, null, null, 0x60, null],
      ["SBC", 0xe9, 0xe5, 0xf5, null, 0xed, 0xfd, 0xf9, null, 0xe1, 0xf1, null, null],
      ["STA", null, 0x85, 0x95, null, 0x8d, 0x9d, 0x99, null, 0x81, 0x91, null, null],
      ["TXS", null, null, null, null, null, null, null, null, null, null, 0x9a, null],
      ["TSX", null, null, null, null, null, null, null, null, null, null, 0xba, null],
      ["PHA", null, null, null, null, null, null, null, null, null, null, 0x48, null],
      ["PLA", null, null, null, null, null, null, null, null, null, null, 0x68, null],
      ["PHP", null, null, null, null, null, null, null, null, null, null, 0x08, null],
      ["PLP", null, null, null, null, null, null, null, null, null, null, 0x28, null],
      ["STX", null, 0x86, null, 0x96, 0x8e, null, null, null, null, null, null, null],
      ["STY", null, 0x84, 0x94, null, 0x8c, null, null, null, null, null, null, null],
      ["WDM", 0x42, 0x42, null, null, null, null, null, null, null, null, null, null],
      ["---", null, null, null, null, null, null, null, null, null, null, null, null]
    ];
    
    // Assembles the code into memory
    function assembleCode() {
      var BOOTSTRAP_ADDRESS = 0x600;

      wasOutOfRangeBranch = false;
  
      simulator.reset();
      labels.reset();
      defaultCodePC = BOOTSTRAP_ADDRESS;
      $node.find('.messages code').empty();

      var code = $node.find('.code').val();
      if (typeof OSDKCompat !== 'undefined' && OSDKCompat.preprocessOSDK) {
        code = OSDKCompat.preprocessOSDK(code);
      }
      code += "\n\n";
      var lines = code.split("\n");
      codeAssembledOK = true;

      message("Preprocessing ...");
      var symbols = preprocess(lines);

      message("Indexing labels ...");
      defaultCodePC = BOOTSTRAP_ADDRESS;
      if (!labels.indexLines(lines, symbols)) {
        return false;
      }
      labels.displayMessage();

      defaultCodePC = BOOTSTRAP_ADDRESS;
      message("Assembling code ...");
      
      codeLen = 0;
      pcToLine = {};
      lineToPC = {};
      for (var i = 0; i < lines.length; i++) {
        var lineStartPC = defaultCodePC;
        if (!assembleLine(lines[i], i, symbols)) {
          codeAssembledOK = false;
          break;
        }
        if (defaultCodePC > lineStartPC) {
          pcToLine[lineStartPC] = i;
          lineToPC[i] = lineStartPC;
        }
      }

      if (codeLen === 0) {
        codeAssembledOK = false;
        message("No code to run.");
      }

      if (codeAssembledOK) {
        ui.assembleSuccess();
        memory.set(defaultCodePC, 0x00); //set a null byte at the end of the code
      } else {

        var str = lines[i].replace("<", "&lt;").replace(">", "&gt;");

        if(!wasOutOfRangeBranch) {
          message("**Syntax error line " + (i + 1) + ": " + str + "**");
        } else {
          message('**Out of range branch on line ' + (i + 1) + ' (branches are limited to -128 to +127): ' + str + '**');
        }

        ui.initialize();
        return false;
      }

      message("Code assembled successfully, " + codeLen + " bytes.");
      return true;
    }

    // Sanitize input: remove comments and trim leading/trailing whitespace
    function sanitize(line) {
      // remove comments
      var no_comments = line.replace(/^(.*?);.*/, "$1");
  
      // trim line
      return no_comments.replace(/^\s+/, "").replace(/\s+$/, "");
    }

    function preprocess(lines) {
      var table = [];
      var PREFIX = "__"; // Using a prefix avoids clobbering any predefined properties
      
      function lookup(key) {
        if (table.hasOwnProperty(PREFIX + key)) return table[PREFIX + key];
        else return undefined;
      }
      
      function add(key, value) {
        var valueAlreadyExists = table.hasOwnProperty(PREFIX + key)
        if (!valueAlreadyExists) {
          table[PREFIX + key] = value;
        }
      }
        
      // Build the substitution table
      for (var i = 0; i < lines.length; i++) {
        lines[i] = sanitize(lines[i]);
        var match_data = lines[i].match(/^define\s+(\w+)\s+(\S+)/);
        if (match_data) {
          add(match_data[1], sanitize(match_data[2]));
          lines[i] = ""; // We're done with this preprocessor directive, so delete it
        }
      }
      
      // Callers will only need the lookup function
      return {
        lookup: lookup
      }
    }
  
    // Assembles one line of code.
    // Returns true if it assembled successfully, false otherwise.
    function assembleLine(input, lineno, symbols) {
      var label, command, param, addr;

      // Find command or label
      if (input.match(/^\w+:/)) {
        label = input.replace(/(^\w+):.*$/, "$1");
        if (input.match(/^\w+:[\s]*\w+.*$/)) {
          input = input.replace(/^\w+:[\s]*(.*)$/, "$1");
          command = input.replace(/^(\w+).*$/, "$1");
        } else {
          command = "";
        }
      } else {
        command = input.replace(/^(\w+).*$/, "$1");
      }

      // Nothing to do for blank lines
      if (command === "") {
        return true;
      }

      command = command.toUpperCase();

      if (input.match(/^\*\s*=\s*\$?[0-9a-f]*$/)) {
        // equ spotted
        param = input.replace(/^\s*\*\s*=\s*/, "");
        if (param[0] === "$") {
          param = param.replace(/^\$/, "");
          addr = parseInt(param, 16);
        } else {
          addr = parseInt(param, 10);
        }
        if ((addr < 0) || (addr > 0xffff)) {
          message("Unable to relocate code outside 64k memory");
          return false;
        }
        defaultCodePC = addr;
        return true;
      }

      if (input.match(/^\w+\s+.*?$/)) {
        param = input.replace(/^\w+\s+(.*?)/, "$1");
      } else if (input.match(/^\w+$/)) {
        param = "";
      } else {
        return false;
      }

      param = param.replace(/[ ]/g, "");

      if (command === "DCB") {
        return DCB(param);
      }
      for (var o = 0; o < Opcodes.length; o++) {
        if (Opcodes[o][0] === command) {
          if (checkSingle(param, Opcodes[o][11])) { return true; }
          if (checkImmediate(param, Opcodes[o][1], symbols)) { return true; }
          if (checkZeroPage(param, Opcodes[o][2], symbols)) { return true; }
          if (checkZeroPageX(param, Opcodes[o][3], symbols)) { return true; }
          if (checkZeroPageY(param, Opcodes[o][4], symbols)) { return true; }
          if (checkAbsoluteX(param, Opcodes[o][6], symbols)) { return true; }
          if (checkAbsoluteY(param, Opcodes[o][7], symbols)) { return true; }
          if (checkIndirect(param, Opcodes[o][8], symbols)) { return true; }
          if (checkIndirectX(param, Opcodes[o][9], symbols)) { return true; }
          if (checkIndirectY(param, Opcodes[o][10], symbols)) { return true; }
          if (checkAbsolute(param, Opcodes[o][5], symbols)) { return true; }
          if (checkBranch(param, Opcodes[o][12])) { return true; }
        }
      }
      
      return false; // Unknown syntax
    }

    function DCB(param) {
      var values, number, str, ch;
      values = param.split(",");
      if (values.length === 0) { return false; }
      for (var v = 0; v < values.length; v++) {
        str = values[v];
        if (str) {
          ch = str.substring(0, 1);
          if (ch === "$") {
            number = parseInt(str.replace(/^\$/, ""), 16);
            pushByte(number);
          } else if (ch ==="%") {
            number = parseInt(str.replace(/^%/, ""), 2)
            pushByte(number)
          } else if (ch >= "0" && ch <= "9") {
            number = parseInt(str, 10);
            pushByte(number);
          } else {
            return false;
          }
        }
      }
      return true;
    }
    
    // Try to parse the given parameter as a byte operand.
    // Returns the (positive) value if successful, otherwise -1
    function tryParseByteOperand(param, symbols) {
      if (param.match(/^\w+$/)) {
        var lookupVal = symbols.lookup(param); // Substitute symbol by actual value, then proceed
        if (lookupVal) {
          param = lookupVal;
        }
      }
      
      var value;
      var match_data;

      // Is it a decimal operand?
      match_data = param.match(/^([0-9]{1,3})$/);
      if (match_data) {
        value = parseInt(match_data[1], 10);
      }

      // Is it a hexadecimal operand?
      match_data = param.match(/^\$([0-9a-f]{1,2})$/i);
      if (match_data) {
        value = parseInt(match_data[1], 16);
      }

      // Is it a binary operand?
      match_data = param.match(/^%([0-1]{1,8})$/);
      if (match_data) {
        value = parseInt(match_data[1], 2);
      }
      
      // Validate range
      if (value >= 0 && value <= 0xff) {
        return value;
      } else {
        return -1;  
      }
    }
    
    // Try to parse the given parameter as a word operand.
    // Returns the (positive) value if successful, otherwise -1
    function tryParseWordOperand(param, symbols) {
      if (param.match(/^\w+$/)) {
        var lookupVal = symbols.lookup(param); // Substitute symbol by actual value, then proceed
        if (lookupVal) {
          param = lookupVal;
        }
      }
      
      var value;
    
      // Is it a hexadecimal operand?
      var match_data = param.match(/^\$([0-9a-f]{3,4})$/i);
      if (match_data) {
        value = parseInt(match_data[1], 16);
      } else {
        // Is it a decimal operand?
        match_data = param.match(/^([0-9]{1,5})$/i);
        if (match_data) {
          value = parseInt(match_data[1], 10);
        }
      }
      
      // Validate range
      if (value >= 0 && value <= 0xffff) {
        return value;
      } else {
        return -1;
      }
    }

    // Common branch function for all branches (BCC, BCS, BEQ, BNE..)
    function checkBranch(param, opcode) {
      var addr;
      if (opcode === null) { return false; }

      addr = -1;
      if (param.match(/\w+/)) {
        addr = labels.getPC(param);
      }
      if (addr === -1) { pushWord(0x00); return false; }
      pushByte(opcode);

      var distance = addr - defaultCodePC - 1;

      if(distance < -128 || distance > 127) {
          wasOutOfRangeBranch = true;
          return false;
      }

      pushByte(distance);
      return true;
    }

    // Check if param is immediate and push value
    function checkImmediate(param, opcode, symbols) {
      var value, label, hilo, addr;
      if (opcode === null) { return false; }
      
      var match_data = param.match(/^#([\w\$%]+)$/i);
      if (match_data) {
        var operand = tryParseByteOperand(match_data[1], symbols);
        if (operand >= 0) {
          pushByte(opcode);
          pushByte(operand);
          return true;
        }
      }
      
      // Label lo/hi
      if (param.match(/^#[<>]\w+$/)) {
        label = param.replace(/^#[<>](\w+)$/, "$1");
        hilo = param.replace(/^#([<>]).*$/, "$1");
        pushByte(opcode);
        if (labels.find(label)) {
          addr = labels.getPC(label);
          switch(hilo) {
          case ">":
            pushByte((addr >> 8) & 0xff);
            return true;
          case "<":
            pushByte(addr & 0xff);
            return true;
          default:
            return false;
          }
        } else {
          pushByte(0x00);
          return true;
        }
      }
      
      return false;
    }

    // Check if param is indirect and push value
    function checkIndirect(param, opcode, symbols) {
      var value;
      if (opcode === null) { return false; }
      
      var match_data = param.match(/^\(([\w\$]+)\)$/i);
      if (match_data) {
        var operand = tryParseWordOperand(match_data[1], symbols);
        if (operand >= 0) {
          pushByte(opcode);
          pushWord(operand);
          return true;
        }
      }
      return false;
    }

    // Check if param is indirect X and push value
    function checkIndirectX(param, opcode, symbols) {
      var value;
      if (opcode === null) { return false; }
      
      var match_data = param.match(/^\(([\w\$]+),X\)$/i);
      if (match_data) {
        var operand = tryParseByteOperand(match_data[1], symbols);
        if (operand >= 0) {
          pushByte(opcode);
          pushByte(operand);
          return true;
        }
      }
      return false;
    }

    // Check if param is indirect Y and push value
    function checkIndirectY(param, opcode, symbols) {
      var value;
      if (opcode === null) { return false; }
      
      var match_data = param.match(/^\(([\w\$]+)\),Y$/i);
      if (match_data) {
        var operand = tryParseByteOperand(match_data[1], symbols);
        if (operand >= 0) {
          pushByte(opcode);
          pushByte(operand);
          return true;
        }
      }
      return false;
    }

    // Check single-byte opcodes
    function checkSingle(param, opcode) {
      if (opcode === null) { return false; }
      // Accumulator instructions are counted as single-byte opcodes
      if (param !== "" && param !== "A") { return false; }
      pushByte(opcode);
      return true;
    }

    // Check if param is ZP and push value
    function checkZeroPage(param, opcode, symbols) {
      var value;
      if (opcode === null) { return false; }

      var operand = tryParseByteOperand(param, symbols);
      if (operand >= 0) {
        pushByte(opcode);
        pushByte(operand);
        return true;
      }
      
      return false;
    }

    // Check if param is ABSX and push value
    function checkAbsoluteX(param, opcode, symbols) {
      var number, value, addr;
      if (opcode === null) { return false; }
      
      var match_data = param.match(/^([\w\$]+),X$/i);
      if (match_data) {
        var operand = tryParseWordOperand(match_data[1], symbols);
        if (operand >= 0) {
          pushByte(opcode);
          pushWord(operand);
          return true;
        }
      }

      // it could be a label too..
      if (param.match(/^\w+,X$/i)) {
        param = param.replace(/,X$/i, "");
        pushByte(opcode);
        if (labels.find(param)) {
          addr = labels.getPC(param);
          if (addr < 0 || addr > 0xffff) { return false; }
          pushWord(addr);
          return true;
        } else {
          pushWord(0xffff); // filler, only used while indexing labels
          return true;
        }
      }

      return false;
    }

    // Check if param is ABSY and push value
    function checkAbsoluteY(param, opcode, symbols) {
      var number, value, addr;
      if (opcode === null) { return false; }
      
      var match_data = param.match(/^([\w\$]+),Y$/i);
      if (match_data) {
        var operand = tryParseWordOperand(match_data[1], symbols);
        if (operand >= 0) {
          pushByte(opcode);
          pushWord(operand);
          return true;
        }
      }

      // it could be a label too..
      if (param.match(/^\w+,Y$/i)) {
        param = param.replace(/,Y$/i, "");
        pushByte(opcode);
        if (labels.find(param)) {
          addr = labels.getPC(param);
          if (addr < 0 || addr > 0xffff) { return false; }
          pushWord(addr);
          return true;
        } else {
          pushWord(0xffff); // filler, only used while indexing labels
          return true;
        }
      }
      return false;
    }

    // Check if param is ZPX and push value
    function checkZeroPageX(param, opcode, symbols) {
      var number, value;
      if (opcode === null) { return false; }
      
      var match_data = param.match(/^([\w\$]+),X$/i);
      if (match_data) {
        var operand = tryParseByteOperand(match_data[1], symbols);
        if (operand >= 0) {
          pushByte(opcode);
          pushByte(operand);
          return true;
        }
      }
      
      return false;
    }

    // Check if param is ZPY and push value
    function checkZeroPageY(param, opcode, symbols) {
      var number, value;
      if (opcode === null) { return false; }
      
      var match_data = param.match(/^([\w\$]+),Y$/i);
      if (match_data) {
        var operand = tryParseByteOperand(match_data[1], symbols);
        if (operand >= 0) {
          pushByte(opcode);
          pushByte(operand);
          return true;
        }
      }
      
      return false;
    }

    // Check if param is ABS and push value
    function checkAbsolute(param, opcode, symbols) {
      var value, number, addr;
      if (opcode === null) { return false; }

      var match_data = param.match(/^([\w\$]+)$/i);
      if (match_data) {
        var operand = tryParseWordOperand(match_data[1], symbols);
        if (operand >= 0) {
          pushByte(opcode);
          pushWord(operand);
          return true;
        }
      }

      // it could be a label too..
      if (param.match(/^\w+$/)) {
        pushByte(opcode);
        if (labels.find(param)) {
          addr = (labels.getPC(param));
          if (addr < 0 || addr > 0xffff) { return false; }
          pushWord(addr);
          return true;
        } else {
          pushWord(0xffff); // filler, only used while indexing labels
          return true;
        }
      }
      return false;
    }

    // Push a byte to memory
    function pushByte(value) {
      memory.set(defaultCodePC, value & 0xff);
      defaultCodePC++;
      codeLen++;
    }

    // Push a word to memory in little-endian order
    function pushWord(value) {
      pushByte(value & 0xff);
      pushByte((value >> 8) & 0xff);
    }

    function openPopup(content, title) {
      var w = window.open('', title, 'width=500,height=300,resizable=yes,scrollbars=yes,toolbar=no,location=no,menubar=no,status=no');

      var html = "<html><head>";
      html += "<link href='style.css' rel='stylesheet' type='text/css' />";
      html += "<title>" + title + "</title></head><body>";
      html += "<pre><code>";

      html += content;

      html += "</code></pre></body></html>";
      w.document.write(html);
      w.document.close();
    }

    // Dump binary as hex to new window
    function hexdump() {
      openPopup(memory.format(0x600, codeLen), 'Hexdump');
    }

    // TODO: Create separate disassembler object?
    var addressingModes = [
      null,
      'Imm',
      'ZP',
      'ZPX',
      'ZPY',
      'ABS',
      'ABSX',
      'ABSY',
      'IND',
      'INDX',
      'INDY',
      'SNGL',
      'BRA'
    ];

    var instructionLength = {
      Imm: 2,
      ZP: 2,
      ZPX: 2,
      ZPY: 2,
      ABS: 3,
      ABSX: 3,
      ABSY: 3,
      IND: 3,
      INDX: 2,
      INDY: 2,
      SNGL: 1,
      BRA: 2
    };

    function getModeAndCode(byte) {
      var index;
      var line = Opcodes.filter(function (line) {
        var possibleIndex = line.indexOf(byte);
        if (possibleIndex > -1) {
          index = possibleIndex;
          return true;
        }
      })[0];

      if (!line) { //instruction not found
        return {
          opCode: '???',
          mode: 'SNGL'
        };
      } else {
        return {
          opCode: line[0],
          mode: addressingModes[index]
        };
      }
    }

    function createInstruction(address) {
      var bytes = [];
      var opCode;
      var args = [];
      var mode;

      function isAccumulatorInstruction() {
        var accumulatorBytes = [0x0a, 0x4a, 0x2a, 0x6a];
        if (accumulatorBytes.indexOf(bytes[0]) > -1) {
          return true;
        }
      }

      function isBranchInstruction() {
        return opCode.match(/^B/) && !(opCode == 'BIT' || opCode == 'BRK');
      }

      //This is gnarly, but unavoidably so?
      function formatArguments() {
        var argsString = args.map(num2hex).reverse().join('');

        if (isBranchInstruction()) {
          var destination = address + 2;
          if (args[0] > 0x7f) {
            destination -= 0x100 - args[0];
          } else {
            destination += args[0];
          }
          argsString = addr2hex(destination);
        }

        if (argsString) {
          argsString = '$' + argsString;
        }
        if (mode == 'Imm') {
          argsString = '#' + argsString;
        }
        if (mode.match(/X$/)) {
          argsString += ',X';
        }
        if (mode.match(/^IND/)) {
          argsString = '(' + argsString + ')';
        }
        if (mode.match(/Y$/)) {
          argsString += ',Y';
        }

        if (isAccumulatorInstruction()) {
          argsString = 'A';
        }

        return argsString;
      }

      return {
        addByte: function (byte) {
          bytes.push(byte);
        },
        setModeAndCode: function (modeAndCode) {
          opCode = modeAndCode.opCode;
          mode = modeAndCode.mode;
        },
        addArg: function (arg) {
          args.push(arg);
        },
        toString: function () {
          var bytesString = bytes.map(num2hex).join(' ');
          var padding = Array(11 - bytesString.length).join(' ');
          return '$' + addr2hex(address) + '    ' + bytesString + padding + opCode +
            ' ' + formatArguments(args);
        }
      };
    }

    function disassemble() {
      var startAddress = 0x600;
      var currentAddress = startAddress;
      var endAddress = startAddress + codeLen;
      var instructions = [];
      var length;
      var inst;
      var byte;
      var modeAndCode;

      while (currentAddress < endAddress) {
        inst = createInstruction(currentAddress);
        byte = memory.get(currentAddress);
        inst.addByte(byte);

        modeAndCode = getModeAndCode(byte);
        length = instructionLength[modeAndCode.mode];
        inst.setModeAndCode(modeAndCode);

        for (var i = 1; i < length; i++) {
          currentAddress++;
          byte = memory.get(currentAddress);
          inst.addByte(byte);
          inst.addArg(byte);
        }
        instructions.push(inst);
        currentAddress++;
      }

      var html = 'Address  Hexdump   Dissassembly\n';
      html +=    '-------------------------------\n';
      html += instructions.join('\n');
      openPopup(html, 'Disassembly');
    }

 function getCodeLen() {
     return codeLen;
 }


    return {
      assembleLine: assembleLine,
      assembleCode: assembleCode,
      getCurrentPC: function () {
        return defaultCodePC;
      },
      hexdump: hexdump,
      disassemble: disassemble,
      getCodeLen : getCodeLen,
      getLineForPC: function (pc) {
        return (pcToLine[pc] !== undefined) ? pcToLine[pc] : -1;
      },
      getPCForLine: function (lineIdx) {
        return (lineToPC[lineIdx] !== undefined) ? lineToPC[lineIdx] : -1;
      },
      clearLineMap: function () {
        pcToLine = {};
        lineToPC = {};
      }
    };
  }


  function addr2hex(addr) {
    return num2hex((addr >> 8) & 0xff) + num2hex(addr & 0xff);
  }

  function num2hex(nr) {
    var str = "0123456789abcdef";
    var hi = ((nr & 0xf0) >> 4);
    var lo = (nr & 15);
    return str.substring(hi, hi + 1) + str.substring(lo, lo + 1);
  }

  // Prints text in the message window
  function message(text) {
    if (text.length>1)
      text += '\n'; // allow putc operations from the simulator (WDM opcode)
    $node.find('.messages code').append(text).scrollTop(10000);
  }

  initialize();
}

$(document).ready(function () {
  $('.widget').each(function () {
    SimulatorWidget(this);
  });
});
