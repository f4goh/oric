/*
 * Oric Atmos Charset (6x8) Editor Tab
 * Right click = white pixel (1), Left click = erase pixel (0)
 */
'use strict';

function OricCharsetEditor() {
  var CHAR_COUNT = 96; // $20..$7F
  var banks = {
    std: new Uint8Array(CHAR_COUNT * 8),
    alt: new Uint8Array(CHAR_COUNT * 8)
  };
  if (typeof ORIC_STD_CHARSET !== 'undefined') {
    banks.std.set(ORIC_STD_CHARSET);
  }
  if (typeof ORIC_ALT_CHARSET !== 'undefined') {
    banks.alt.set(ORIC_ALT_CHARSET);
  } else if (typeof ORIC_STD_CHARSET !== 'undefined') {
    banks.alt.set(ORIC_STD_CHARSET);
  }
  var activeBank = 'std';
  var data = banks.std;

  var selectedChar = 0x41; // 'A'
  var gridCanvas = document.getElementById('csEditCanvas');
  var gctx = gridCanvas ? gridCanvas.getContext('2d') : null;
  var CELL = 36; // 6*36 = 216, 8*36 = 288
  var isDrawing = false;
  var drawBtn = 0;

  var miniCanvases = {};

  function charLabel(code) {
    if (code === 0x20) return 'SPC';
    if (code === 0x7f) return 'DEL';
    return String.fromCharCode(code);
  }

  function drawMiniChar(code) {
    var c = miniCanvases[code];
    if (!c) return;
    var ctx = c.getContext('2d');
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 18, 24);
    ctx.fillStyle = '#fff';
    var base = (code - 0x20) * 8;
    for (var y = 0; y < 8; y++) {
      var row = data[base + y];
      for (var x = 0; x < 6; x++) {
        if ((row >> (5 - x)) & 1) {
          ctx.fillRect(x * 3, y * 3, 3, 3);
        }
      }
    }
  }

  function renderEditor() {
    if (!gctx) return;
    gctx.fillStyle = '#000';
    gctx.fillRect(0, 0, gridCanvas.width, gridCanvas.height);

    var base = (selectedChar - 0x20) * 8;
    for (var y = 0; y < 8; y++) {
      var row = data[base + y];
      for (var x = 0; x < 6; x++) {
        var on = ((row >> (5 - x)) & 1) !== 0;
        gctx.fillStyle = on ? '#ffffff' : '#14161a';
        gctx.fillRect(x * CELL + 1, y * CELL + 1, CELL - 2, CELL - 2);
      }
    }

    // Grid lines
    gctx.strokeStyle = '#3a414e';
    gctx.lineWidth = 1;
    gctx.beginPath();
    for (var gx = 0; gx <= 6; gx++) {
      gctx.moveTo(gx * CELL + 0.5, 0);
      gctx.lineTo(gx * CELL + 0.5, 8 * CELL);
    }
    for (var gy = 0; gy <= 8; gy++) {
      gctx.moveTo(0, gy * CELL + 0.5);
      gctx.lineTo(6 * CELL, gy * CELL + 0.5);
    }
    gctx.stroke();

    var hx = '$' + selectedChar.toString(16).toUpperCase().padStart(2, '0');
    document.getElementById('csCurrentLabel').textContent =
      "Caractère : '" + charLabel(selectedChar) + "' (" + hx + ' / ' + selectedChar + ')';

    var bytesHex = [];
    for (var i = 0; i < 8; i++) {
      bytesHex.push('$' + data[base + i].toString(16).toUpperCase().padStart(2, '0'));
    }
    document.getElementById('csCurrentBytes').textContent = '.byt ' + bytesHex.join(',');

    drawMiniChar(selectedChar);
  }

  function buildCharGrid() {
    var host = document.getElementById('csCharGrid');
    if (!host) return;
    host.innerHTML = '';
    for (var code = 0x20; code <= 0x7f; code++) {
      (function (cCode) {
        var item = document.createElement('button');
        item.type = 'button';
        item.className = 'cs-char-btn' + (cCode === selectedChar ? ' active' : '');
        item.dataset.code = cCode;
        item.title = charLabel(cCode) + ' ($' + cCode.toString(16).toUpperCase() + ')';

        var mc = document.createElement('canvas');
        mc.width = 18;
        mc.height = 24;
        miniCanvases[cCode] = mc;

        var lbl = document.createElement('span');
        lbl.textContent = charLabel(cCode);

        item.appendChild(mc);
        item.appendChild(lbl);
        item.addEventListener('click', function () {
          selectedChar = cCode;
          host.querySelectorAll('.cs-char-btn').forEach(function (b) {
            b.classList.toggle('active', parseInt(b.dataset.code, 10) === selectedChar);
          });
          renderEditor();
        });
        host.appendChild(item);
        drawMiniChar(cCode);
      })(code);
    }
  }

  function populateRangeSelects() {
    var sStart = document.getElementById('csStartChar');
    var sEnd = document.getElementById('csEndChar');
    if (!sStart || !sEnd) return;
    sStart.innerHTML = '';
    sEnd.innerHTML = '';
    for (var code = 0x20; code <= 0x7f; code++) {
      var txt = charLabel(code) + ' ($' + code.toString(16).toUpperCase() + ')';
      var o1 = document.createElement('option'); o1.value = code; o1.textContent = txt;
      var o2 = document.createElement('option'); o2.value = code; o2.textContent = txt;
      sStart.appendChild(o1);
      sEnd.appendChild(o2);
    }
    sStart.value = '65'; // 'A'
    sEnd.value = '90';   // 'Z'
  }

  function setPixelFromEvent(e) {
    var rect = gridCanvas.getBoundingClientRect();
    var x = Math.floor(((e.clientX - rect.left) / rect.width) * 6);
    var y = Math.floor(((e.clientY - rect.top) / rect.height) * 8);
    if (x < 0 || x >= 6 || y < 0 || y >= 8) return;

    var base = (selectedChar - 0x20) * 8;
    var bit = 1 << (5 - x);
    // Left click (button 0) = white pixel (1), Right click (button 2) = erase pixel (0)
    if (drawBtn === 2) {
      data[base + y] &= (~bit & 0x3f);
    } else {
      data[base + y] |= bit;
    }
    renderEditor();
  }

  if (gridCanvas) {
    gridCanvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    gridCanvas.addEventListener('mousedown', function (e) {
      isDrawing = true;
      drawBtn = e.button;
      setPixelFromEvent(e);
    });
    window.addEventListener('mousemove', function (e) {
      if (isDrawing) setPixelFromEvent(e);
    });
    window.addEventListener('mouseup', function () {
      isDrawing = false;
    });
  }

  var bankSel = document.getElementById('csBankSelect');
  if (bankSel) {
    bankSel.addEventListener('change', function () {
      activeBank = (this.value === 'alt') ? 'alt' : 'std';
      data = banks[activeBank];
      for (var code = 0x20; code <= 0x7f; code++) drawMiniChar(code);
      renderEditor();
    });
  }

  // Transform buttons
  document.getElementById('csBtnInvert').addEventListener('click', function () {
    var base = (selectedChar - 0x20) * 8;
    for (var y = 0; y < 8; y++) data[base + y] = (~data[base + y]) & 0x3f;
    renderEditor();
  });
  document.getElementById('csBtnClearChar').addEventListener('click', function () {
    var base = (selectedChar - 0x20) * 8;
    for (var y = 0; y < 8; y++) data[base + y] = 0;
    renderEditor();
  });
  document.getElementById('csBtnResetChar').addEventListener('click', function () {
    var src = (activeBank === 'alt' && typeof ORIC_ALT_CHARSET !== 'undefined') ? ORIC_ALT_CHARSET : ORIC_STD_CHARSET;
    if (typeof src === 'undefined') return;
    var base = (selectedChar - 0x20) * 8;
    for (var y = 0; y < 8; y++) data[base + y] = src[base + y];
    renderEditor();
  });
  document.getElementById('csBtnResetAll').addEventListener('click', function () {
    var src = (activeBank === 'alt' && typeof ORIC_ALT_CHARSET !== 'undefined') ? ORIC_ALT_CHARSET : ORIC_STD_CHARSET;
    if (typeof src === 'undefined') return;
    data.set(src);
    for (var code = 0x20; code <= 0x7f; code++) drawMiniChar(code);
    renderEditor();
  });
  document.getElementById('csShiftLeft').addEventListener('click', function () {
    var base = (selectedChar - 0x20) * 8;
    for (var y = 0; y < 8; y++) data[base + y] = (data[base + y] << 1) & 0x3f;
    renderEditor();
  });
  document.getElementById('csShiftRight').addEventListener('click', function () {
    var base = (selectedChar - 0x20) * 8;
    for (var y = 0; y < 8; y++) data[base + y] = (data[base + y] >> 1) & 0x3f;
    renderEditor();
  });
  document.getElementById('csShiftUp').addEventListener('click', function () {
    var base = (selectedChar - 0x20) * 8;
    var top = data[base];
    for (var y = 0; y < 7; y++) data[base + y] = data[base + y + 1];
    data[base + 7] = top;
    renderEditor();
  });
  document.getElementById('csShiftDown').addEventListener('click', function () {
    var base = (selectedChar - 0x20) * 8;
    var bot = data[base + 7];
    for (var y = 7; y > 0; y--) data[base + y] = data[base + y - 1];
    data[base] = bot;
    renderEditor();
  });

  function generateExportText() {
    var s = parseInt(document.getElementById('csStartChar').value, 10);
    var e = parseInt(document.getElementById('csEndChar').value, 10);
    if (e < s) { var t = s; s = e; e = t; }
    var dir = document.getElementById('csDirective').value || '.byt';

    var lines = [];
    lines.push('; Oric Charset ' + activeBank.toUpperCase() + ' ($' + s.toString(16).toUpperCase() + ' - $' + e.toString(16).toUpperCase() + ')');
    lines.push('charset_' + activeBank + '_data:');
    for (var code = s; code <= e; code++) {
      var base = (code - 0x20) * 8;
      var arr = [];
      for (var y = 0; y < 8; y++) {
        arr.push('$' + data[base + y].toString(16).toUpperCase().padStart(2, '0'));
      }
      lines.push('\t' + dir + ' ' + arr.join(',') + ' ; ' + charLabel(code) + ' ($' + code.toString(16).toUpperCase() + ')');
    }
    return lines.join('\n');
  }

  document.getElementById('csBtnExport').addEventListener('click', function () {
    document.getElementById('csExportOutput').value = generateExportText();
  });
  document.getElementById('csBtnCopy').addEventListener('click', function () {
    var txt = generateExportText();
    document.getElementById('csExportOutput').value = txt;
    if (navigator.clipboard) navigator.clipboard.writeText(txt);
    this.textContent = 'Copié !';
    var self = this;
    setTimeout(function () { self.textContent = 'Copier'; }, 1200);
  });
  document.getElementById('csBtnDownload').addEventListener('click', function () {
    var txt = generateExportText();
    document.getElementById('csExportOutput').value = txt;
    OricExporter.downloadBlob(new Blob([txt], { type: 'text/plain' }), 'oric_charset.s');
  });

  buildCharGrid();
  populateRangeSelects();
  renderEditor();

  return {
    getState: function () {
      return {
        std: Array.from(banks.std),
        alt: Array.from(banks.alt)
      };
    },
    setState: function (st) {
      if (!st) return;
      if (Array.isArray(st) && st.length === CHAR_COUNT * 8) {
        banks.std.set(st);
      } else {
        if (st.std && st.std.length === CHAR_COUNT * 8) banks.std.set(st.std);
        if (st.alt && st.alt.length === CHAR_COUNT * 8) banks.alt.set(st.alt);
      }
      data = banks[activeBank];
      for (var code = 0x20; code <= 0x7f; code++) drawMiniChar(code);
      renderEditor();
    }
  };
}
