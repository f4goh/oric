/*
 * Oric HIRES Studio - Main UI & Tool Controller
 * Combines gfxPaintV2's Attribute Layer with clean drawing tools & PNG/TAP/BIN/ASM I/O
 */
'use strict';

(function () {
  var model = OricHiresModel();
  var canvas = document.getElementById('oricCanvas');
  var ctx = canvas.getContext('2d', { alpha: false });
  var overlay = document.getElementById('overlayCanvas');
  var octx = overlay.getContext('2d');
  var imgData = ctx.createImageData(ORIC_W, ORIC_H);

  // State
  var editMode = 'pixels'; // 'pixels' | 'attributes'
  var activeTool = 'pencil'; // 'pencil' | 'eraser' | 'line' | 'rect' | 'rectFill' | 'circle' | 'circleFill' | 'fill' | 'picker'
  var viewMode = 'pixels'; // 'pixels' | 'attributes' | 'overlay'
  var attrKind = 'ink'; // 'ink' | 'paper' | 'noip'
  var lineFilter = 'all'; // 'all' | 'even' | 'odd'
  var activeColor = 7;
  var attrInvert = false;
  var zoom = 3;
  var showGrid = false;

  var isDrawing = false;
  var mouseBtn = 0;
  var startX = 0, startY = 0;
  var lastX = 0, lastY = 0;
  var pendingImg = null;

  function applyZoom() {
    var w = ORIC_W * zoom;
    var h = ORIC_H * zoom;
    var stage = document.getElementById('canvasStage');
    stage.style.width = w + 'px';
    stage.style.height = h + 'px';
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    overlay.width = w;
    overlay.height = h;
    drawGridOverlay();
  }

  function drawGridOverlay(previewShape) {
    octx.clearRect(0, 0, overlay.width, overlay.height);
    if (showGrid && zoom >= 2) {
      octx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      octx.lineWidth = 1;
      octx.beginPath();
      for (var c = 1; c < ORIC_COLS; c++) {
        var gx = c * 6 * zoom + 0.5;
        octx.moveTo(gx, 0);
        octx.lineTo(gx, overlay.height);
      }
      for (var r = 8; r < ORIC_H; r += 8) {
        var gy = r * zoom + 0.5;
        octx.moveTo(0, gy);
        octx.lineTo(overlay.width, gy);
      }
      octx.stroke();
    }

    if (previewShape) {
      octx.strokeStyle = '#ffd43b';
      octx.lineWidth = Math.max(1, zoom * 0.6);
      if (previewShape.kind === 'line') {
        octx.beginPath();
        octx.moveTo((previewShape.x0 + 0.5) * zoom, (previewShape.y0 + 0.5) * zoom);
        octx.lineTo((previewShape.x1 + 0.5) * zoom, (previewShape.y1 + 0.5) * zoom);
        octx.stroke();
      } else if (previewShape.kind === 'rect') {
        var rx = Math.min(previewShape.x0, previewShape.x1) * zoom;
        var ry = Math.min(previewShape.y0, previewShape.y1) * zoom;
        var rw = (Math.abs(previewShape.x1 - previewShape.x0) + 1) * zoom;
        var rh = (Math.abs(previewShape.y1 - previewShape.y0) + 1) * zoom;
        octx.strokeRect(rx, ry, rw, rh);
      } else if (previewShape.kind === 'circle') {
        var rad = Math.hypot(previewShape.x1 - previewShape.x0, previewShape.y1 - previewShape.y0) * zoom;
        octx.beginPath();
        octx.arc((previewShape.x0 + 0.5) * zoom, (previewShape.y0 + 0.5) * zoom, rad, 0, Math.PI * 2);
        octx.stroke();
      }
    }
  }

  function render() {
    model.renderToImageData(imgData, viewMode);
    ctx.putImageData(imgData, 0, 0);
    updateHistoryButtons();
  }

  function updateHistoryButtons() {
    document.getElementById('btnUndo').disabled = !model.canUndo();
    document.getElementById('btnRedo').disabled = !model.canRedo();
    document.getElementById('statusHistory').textContent = 'Undo:' + model.undoCount() + ' Redo:' + model.redoCount();
  }

  function updateInspector(x, y) {
    var info = model.getCellInfo(x, y);
    if (!info) return;
    var hxAddr = '$' + info.addr.toString(16).toUpperCase().padStart(4, '0');
    var hxByte = '$' + info.byte.toString(16).toUpperCase().padStart(2, '0');
    document.getElementById('statusCoords').textContent = 'X:' + info.x + ' Y:' + info.y + ' | Col:' + info.col + ' (' + hxAddr + '=' + hxByte + ')';
    document.getElementById('statusAttr').textContent = 'INK:' + ORIC_COLOR_NAMES[info.ink] + ' PAPER:' + ORIC_COLOR_NAMES[info.paper] + (info.invert ? ' [INV]' : '');
  }

  function matchesLineFilter(y) {
    if (lineFilter === 'even') return (y & 1) === 0;
    if (lineFilter === 'odd') return (y & 1) === 1;
    return true;
  }

  function getCanvasPos(e) {
    var rect = canvas.getBoundingClientRect();
    var x = Math.floor(((e.clientX - rect.left) / rect.width) * ORIC_W);
    var y = Math.floor(((e.clientY - rect.top) / rect.height) * ORIC_H);
    x = Math.max(0, Math.min(ORIC_W - 1, x));
    y = Math.max(0, Math.min(ORIC_H - 1, y));
    return { x: x, y: y };
  }

  function applyAttributeAt(x, y, isRight) {
    if (!matchesLineFilter(y)) return;
    var col = Math.floor(x / 6);
    if (isRight) {
      model.resetAttribute(col, y);
    } else {
      model.setAttribute(col, y, activeColor, attrKind, attrInvert);
    }
  }

  function pickAt(x, y) {
    var info = model.getCellInfo(x, y);
    if (!info) return;
    if (info.isAttr) {
      if ((info.byte & 0x18) === 0x10) setAttrKind('paper');
      else setAttrKind('ink');
      setColor(info.byte & 7);
      attrInvert = info.invert;
      document.getElementById('checkInvert').checked = attrInvert;
    } else {
      setColor(info.ink);
    }
  }

  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  canvas.addEventListener('mousedown', function (e) {
    var pos = getCanvasPos(e);
    mouseBtn = e.button;
    isDrawing = true;
    startX = pos.x; startY = pos.y;
    lastX = pos.x; lastY = pos.y;

    if (editMode === 'attributes') {
      model.pushUndo();
      applyAttributeAt(pos.x, pos.y, mouseBtn === 2);
      render();
      updateInspector(pos.x, pos.y);
      return;
    }

    if (activeTool === 'picker') {
      pickAt(pos.x, pos.y);
      isDrawing = false;
      return;
    }

    model.pushUndo();
    var on = (activeTool === 'eraser') ? false : (mouseBtn !== 2);

    if (activeTool === 'pencil' || activeTool === 'eraser') {
      model.setPixel(pos.x, pos.y, on);
      render();
    } else if (activeTool === 'fill') {
      model.floodFill(pos.x, pos.y, on);
      render();
      isDrawing = false;
    }
    updateInspector(pos.x, pos.y);
  });

  window.addEventListener('mousemove', function (e) {
    var pos = getCanvasPos(e);
    updateInspector(pos.x, pos.y);
    if (!isDrawing) return;

    if (editMode === 'attributes') {
      applyAttributeAt(pos.x, pos.y, mouseBtn === 2);
      render();
      return;
    }

    var on = (activeTool === 'eraser') ? false : (mouseBtn !== 2);
    if (activeTool === 'pencil' || activeTool === 'eraser') {
      model.drawLine(lastX, lastY, pos.x, pos.y, on);
      lastX = pos.x; lastY = pos.y;
      render();
    } else if (activeTool === 'line') {
      drawGridOverlay({ kind: 'line', x0: startX, y0: startY, x1: pos.x, y1: pos.y });
    } else if (activeTool === 'rect' || activeTool === 'rectFill') {
      drawGridOverlay({ kind: 'rect', x0: startX, y0: startY, x1: pos.x, y1: pos.y });
    } else if (activeTool === 'circle' || activeTool === 'circleFill') {
      drawGridOverlay({ kind: 'circle', x0: startX, y0: startY, x1: pos.x, y1: pos.y });
    }
  });

  window.addEventListener('mouseup', function (e) {
    if (!isDrawing) return;
    isDrawing = false;
    var pos = getCanvasPos(e);
    drawGridOverlay(null);

    if (editMode === 'pixels') {
      var on = (mouseBtn !== 2);
      if (activeTool === 'line') {
        model.drawLine(startX, startY, pos.x, pos.y, on);
        render();
      } else if (activeTool === 'rect') {
        model.drawRect(startX, startY, pos.x, pos.y, false, on);
        render();
      } else if (activeTool === 'rectFill') {
        model.drawRect(startX, startY, pos.x, pos.y, true, on);
        render();
      } else if (activeTool === 'circle') {
        model.drawCircle(startX, startY, pos.x, pos.y, false, on);
        render();
      } else if (activeTool === 'circleFill') {
        model.drawCircle(startX, startY, pos.x, pos.y, true, on);
        render();
      }
    }
  });

  // UI Helpers
  function setEditMode(m) {
    editMode = m;
    document.getElementById('modePixels').classList.toggle('active', m === 'pixels');
    document.getElementById('modeAttrs').classList.toggle('active', m === 'attributes');
  }

  function setTool(t) {
    activeTool = t;
    setEditMode('pixels');
    document.querySelectorAll('[data-tool]').forEach(function (b) {
      b.classList.toggle('active', b.dataset.tool === t);
    });
  }

  function setAttrKind(k) {
    attrKind = k;
    document.querySelectorAll('[data-attr]').forEach(function (b) {
      b.classList.toggle('active', b.dataset.attr === k);
    });
  }

  function setColor(c) {
    activeColor = c & 7;
    document.querySelectorAll('.color-btn').forEach(function (b) {
      b.classList.toggle('selected', parseInt(b.dataset.code, 10) === activeColor);
    });
  }

  // Bind sidebar
  document.getElementById('modePixels').addEventListener('click', function () { setEditMode('pixels'); });
  document.getElementById('modeAttrs').addEventListener('click', function () { setEditMode('attributes'); });

  document.querySelectorAll('[data-tool]').forEach(function (btn) {
    btn.addEventListener('click', function () { setTool(this.dataset.tool); });
  });
  document.querySelectorAll('[data-attr]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      setAttrKind(this.dataset.attr);
      setEditMode('attributes');
    });
  });
  document.querySelectorAll('.color-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      setColor(parseInt(this.dataset.code, 10));
      setEditMode('attributes');
    });
  });

  document.getElementById('viewModeSelect').addEventListener('change', function () {
    viewMode = this.value;
    render();
  });
  document.getElementById('lineFilterSelect').addEventListener('change', function () {
    lineFilter = this.value;
  });
  document.getElementById('checkInvert').addEventListener('change', function () {
    attrInvert = this.checked;
  });

  // Quick column fill helpers
  document.getElementById('btnFillCol0Paper').addEventListener('click', function () {
    model.pushUndo();
    for (var y = 0; y < ORIC_H; y++) {
      if (matchesLineFilter(y)) model.setAttribute(0, y, activeColor, 'paper', attrInvert);
    }
    render();
  });
  document.getElementById('btnFillCol1Ink').addEventListener('click', function () {
    model.pushUndo();
    for (var y = 0; y < ORIC_H; y++) {
      if (matchesLineFilter(y)) model.setAttribute(1, y, activeColor, 'ink', attrInvert);
    }
    render();
  });

  // Topbar actions
  document.getElementById('btnClear').addEventListener('click', function () {
    model.pushUndo();
    model.clear();
    render();
  });
  document.getElementById('btnUndo').addEventListener('click', function () {
    if (model.undo()) render();
  });
  document.getElementById('btnRedo').addEventListener('click', function () {
    if (model.redo()) render();
  });
  document.getElementById('zoomSelect').addEventListener('change', function () {
    zoom = parseInt(this.value, 10);
    applyZoom();
  });
  document.getElementById('checkGrid').addEventListener('change', function () {
    showGrid = this.checked;
    drawGridOverlay();
  });
  document.getElementById('checkScanlines').addEventListener('change', function () {
    document.getElementById('scanlinesOverlay').classList.toggle('active', this.checked);
  });

  // Keyboard shortcuts
  window.addEventListener('keydown', function (e) {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (model.undo()) render();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      if (model.redo()) render();
    } else if (e.key.toLowerCase() === 'g') {
      showGrid = !showGrid;
      document.getElementById('checkGrid').checked = showGrid;
      drawGridOverlay();
    }
  });

  // File BIN/TAP Load & Save
  document.getElementById('btnLoadBin').addEventListener('click', function () {
    document.getElementById('fileInputBin').click();
  });
  document.getElementById('fileInputBin').addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0];
    if (!f) return;
    var r = new FileReader();
    r.onload = function () {
      var loaded = OricImporter.loadBinOrTap(new Uint8Array(r.result));
      if (!loaded) {
        alert('Fichier .BIN ou .TAP HIRES invalide (taille attendue : 8000 octets ou bloc $A000).');
        return;
      }
      model.pushUndo();
      model.ram.set(loaded);
      render();
    };
    r.readAsArrayBuffer(f);
    e.target.value = '';
  });

  document.getElementById('btnSaveBin').addEventListener('click', function () {
    OricExporter.exportBIN(model.ram, 'oric_hires.bin');
  });
  document.getElementById('btnSaveTap').addEventListener('click', function () {
    OricExporter.exportTAP(model.ram, 'oric_hires.tap');
  });
  document.getElementById('btnSavePng').addEventListener('click', function () {
    OricExporter.exportPNG(model, 'oric_hires.png');
  });

  // Image Import Modal
  var importModal = document.getElementById('importModal');
  var previewCanvas = document.getElementById('importPreview');
  var pctx = previewCanvas.getContext('2d');
  var previewImgData = pctx.createImageData(ORIC_W, ORIC_H);
  var previewRam = null;

  function updateImportPreview() {
    if (!pendingImg) return;
    previewRam = OricImporter.imageToOricRam(pendingImg, {
      mode: document.getElementById('impMode').value,
      threshold: parseInt(document.getElementById('impThreshold').value, 10),
      contrast: parseInt(document.getElementById('impContrast').value, 10),
      brightness: parseInt(document.getElementById('impBrightness').value, 10),
      invert: document.getElementById('impInvert').checked
    });
    var tmpModel = OricHiresModel();
    tmpModel.ram.set(previewRam);
    tmpModel.renderToImageData(previewImgData, 'pixels');
    pctx.putImageData(previewImgData, 0, 0);
  }

  document.getElementById('btnImportImg').addEventListener('click', function () {
    document.getElementById('fileInputImg').click();
  });
  document.getElementById('fileInputImg').addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0];
    if (!f) return;
    var r = new FileReader();
    r.onload = function () {
      var img = new Image();
      img.onload = function () {
        pendingImg = img;
        updateImportPreview();
        importModal.classList.add('open');
      };
      img.src = r.result;
    };
    r.readAsDataURL(f);
    e.target.value = '';
  });

  ['impMode', 'impThreshold', 'impContrast', 'impBrightness', 'impInvert'].forEach(function (id) {
    document.getElementById(id).addEventListener('input', updateImportPreview);
    document.getElementById(id).addEventListener('change', updateImportPreview);
  });

  document.getElementById('btnImpApply').addEventListener('click', function () {
    if (previewRam) {
      model.pushUndo();
      model.ram.set(previewRam);
      render();
    }
    importModal.classList.remove('open');
  });
  document.getElementById('btnImpCancel').addEventListener('click', function () {
    importModal.classList.remove('open');
  });

  // Export ASM Modal
  var asmModal = document.getElementById('asmModal');
  function refreshAsmPreview() {
    var x = parseInt(document.getElementById('expX').value, 10) || 0;
    var y = parseInt(document.getElementById('expY').value, 10) || 0;
    var w = parseInt(document.getElementById('expW').value, 10) || 40;
    var h = parseInt(document.getElementById('expH').value, 10) || 200;
    var dir = document.getElementById('expDirective').value;
    document.getElementById('asmOutput').value = OricExporter.exportASM(model.ram, x, y, w, h, dir);
  }

  document.getElementById('btnExportAsm').addEventListener('click', function () {
    refreshAsmPreview();
    asmModal.classList.add('open');
  });
  ['expX', 'expY', 'expW', 'expH', 'expDirective'].forEach(function (id) {
    document.getElementById(id).addEventListener('input', refreshAsmPreview);
    document.getElementById(id).addEventListener('change', refreshAsmPreview);
  });
  document.getElementById('btnAsmCopy').addEventListener('click', function () {
    var txt = document.getElementById('asmOutput').value;
    if (navigator.clipboard) navigator.clipboard.writeText(txt);
    this.textContent = 'Copié !';
    var self = this;
    setTimeout(function () { self.textContent = 'Copier'; }, 1200);
  });
  document.getElementById('btnAsmDownload').addEventListener('click', function () {
    var txt = document.getElementById('asmOutput').value;
    OricExporter.downloadBlob(new Blob([txt], { type: 'text/plain' }), 'oric_hires.s');
  });
  document.getElementById('btnAsmClose').addEventListener('click', function () {
    asmModal.classList.remove('open');
  });

  // Init
  var charsetEditor = (typeof OricCharsetEditor === 'function') ? OricCharsetEditor() : null;
  var spriteEditor = (typeof OricSpriteEditor === 'function') ? OricSpriteEditor() : null;

  // Workspace tabs
  document.querySelectorAll('.studio-tab').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var target = this.dataset.studiotab;
      document.querySelectorAll('.studio-tab').forEach(function (b) { b.classList.remove('active'); });
      this.classList.add('active');
      document.querySelectorAll('.studio-panel').forEach(function (p) { p.classList.remove('active'); });
      var panel = document.getElementById(target);
      if (panel) panel.classList.add('active');
    });
  });

  // Save / Load complete project (.oricproj JSON)
  document.getElementById('btnSaveProj').addEventListener('click', function () {
    var project = {
      magic: 'ORIC_HIRES_STUDIO_V1',
      hiresRam: Array.from(model.ram),
      charset: charsetEditor ? charsetEditor.getState() : null,
      sprites: spriteEditor ? spriteEditor.getState() : null
    };
    OricExporter.downloadBlob(new Blob([JSON.stringify(project)], { type: 'application/json' }), 'projet_oric.oricproj');
  });

  document.getElementById('btnLoadProj').addEventListener('click', function () {
    document.getElementById('fileInputProj').click();
  });

  document.getElementById('fileInputProj').addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0];
    if (!f) return;
    var r = new FileReader();
    r.onload = function () {
      try {
        var proj = JSON.parse(r.result);
        if (!proj || proj.magic !== 'ORIC_HIRES_STUDIO_V1') {
          alert('Fichier projet .oricproj invalide.');
          return;
        }
        if (proj.hiresRam && proj.hiresRam.length === ORIC_RAM_SIZE) {
          model.pushUndo();
          model.ram.set(proj.hiresRam);
          render();
        }
        if (proj.charset && charsetEditor) charsetEditor.setState(proj.charset);
        if (proj.sprites && spriteEditor) spriteEditor.setState(proj.sprites);
      } catch (err) {
        alert('Erreur de lecture du fichier projet.');
      }
    };
    r.readAsText(f);
    e.target.value = '';
  });

  applyZoom();
  setTool('pencil');
  setAttrKind('ink');
  setColor(7);
  render();
})();
