/*
 * Oric HIRES Sprite & Animation Editor Tab
 * Width in multiples of 6px (1..16 cols), height 1..64 lines, 1..16 frames
 * Supports Oric INK/PAPER/NOIP/Invert attributes + live animation + .byt export
 */
'use strict';

function OricSpriteEditor() {
  var cols = 3;      // 18 px
  var height = 16;   // 16 lines
  var frameCount = 4;
  var curFrame = 0;
  var frames = [];

  var editMode = 'pixels'; // 'pixels' | 'attributes'
  var tool = 'pencil';     // 'pencil' | 'eraser' | 'line' | 'rect' | 'fill'
  var viewMode = 'pixels'; // 'pixels' | 'attributes' | 'overlay'
  var attrKind = 'ink';
  var attrColor = 7;
  var attrInvert = false;
  var showGrid = true;
  var zoom = 12;

  var playing = false;
  var fps = 6;
  var animFrame = 0;
  var animTimer = null;

  var editCanvas = document.getElementById('spEditCanvas');
  var ectx = editCanvas ? editCanvas.getContext('2d', { alpha: false }) : null;
  var gridCanvas = document.getElementById('spGridCanvas');
  var gctx = gridCanvas ? gridCanvas.getContext('2d') : null;
  var animCanvas = document.getElementById('spAnimCanvas');
  var actx = animCanvas ? animCanvas.getContext('2d', { alpha: false }) : null;

  var imgData = null;
  var animImgData = null;

  var isDrawing = false;
  var mouseBtn = 0;
  var startX = 0, startY = 0;
  var lastX = 0, lastY = 0;

  function makeEmptyFrame() {
    var arr = new Uint8Array(cols * height);
    arr.fill(0x40);
    return arr;
  }

  function resizeAll(newCols, newHeight, newCount) {
    newCols = Math.max(1, Math.min(16, newCols));
    newHeight = Math.max(1, Math.min(64, newHeight));
    newCount = Math.max(1, Math.min(16, newCount));

    var nextFrames = [];
    for (var f = 0; f < newCount; f++) {
      var nf = new Uint8Array(newCols * newHeight);
      nf.fill(0x40);
      if (f < frames.length) {
        var oldF = frames[f];
        var minC = Math.min(cols, newCols);
        var minH = Math.min(height, newHeight);
        for (var y = 0; y < minH; y++) {
          for (var c = 0; c < minC; c++) {
            nf[y * newCols + c] = oldF[y * cols + c];
          }
        }
      }
      nextFrames.push(nf);
    }

    cols = newCols;
    height = newHeight;
    frameCount = newCount;
    frames = nextFrames;
    if (curFrame >= frameCount) curFrame = frameCount - 1;
    if (animFrame >= frameCount) animFrame = 0;

    syncCanvasSizes();
    buildFrameTabs();
    render();
    renderAnimFrame();
  }

  function syncCanvasSizes() {
    var pxW = cols * 6;
    if (editCanvas && ectx) {
      editCanvas.width = pxW;
      editCanvas.height = height;
      // Fit nicely in editor stage
      zoom = Math.max(4, Math.min(16, Math.floor(420 / Math.max(pxW, height))));
      editCanvas.style.width = (pxW * zoom) + 'px';
      editCanvas.style.height = (height * zoom) + 'px';
      imgData = ectx.createImageData(pxW, height);
    }
    if (gridCanvas && gctx) {
      gridCanvas.width = pxW * zoom;
      gridCanvas.height = height * zoom;
    }
    if (animCanvas && actx) {
      animCanvas.width = pxW;
      animCanvas.height = height;
      var aScale = Math.max(2, Math.min(6, Math.floor(144 / Math.max(pxW, height))));
      animCanvas.style.width = (pxW * aScale) + 'px';
      animCanvas.style.height = (height * aScale) + 'px';
      animImgData = actx.createImageData(pxW, height);
    }
    document.getElementById('spSizeBadge').textContent = (cols * 6) + '×' + height + ' px (' + cols + ' octets × ' + height + ' lignes)';
  }

  function drawGrid(preview) {
    if (!gctx) return;
    gctx.clearRect(0, 0, gridCanvas.width, gridCanvas.height);
    if (showGrid) {
      gctx.strokeStyle = 'rgba(255,255,255,0.14)';
      gctx.lineWidth = 1;
      gctx.beginPath();
      for (var x = 1; x < cols * 6; x++) {
        if (x % 6 === 0) continue;
        var px = x * zoom + 0.5;
        gctx.moveTo(px, 0);
        gctx.lineTo(px, gridCanvas.height);
      }
      for (var y = 1; y < height; y++) {
        var py = y * zoom + 0.5;
        gctx.moveTo(0, py);
        gctx.lineTo(gridCanvas.width, py);
      }
      gctx.stroke();

      // Highlight 6px byte boundaries
      gctx.strokeStyle = 'rgba(116,192,252,0.45)';
      gctx.beginPath();
      for (var c = 1; c < cols; c++) {
        var cx = c * 6 * zoom + 0.5;
        gctx.moveTo(cx, 0);
        gctx.lineTo(cx, gridCanvas.height);
      }
      gctx.stroke();
    }

    if (preview) {
      gctx.strokeStyle = '#ffd43b';
      gctx.lineWidth = 2;
      if (preview.kind === 'line') {
        gctx.beginPath();
        gctx.moveTo((preview.x0 + 0.5) * zoom, (preview.y0 + 0.5) * zoom);
        gctx.lineTo((preview.x1 + 0.5) * zoom, (preview.y1 + 0.5) * zoom);
        gctx.stroke();
      } else if (preview.kind === 'rect') {
        var rx = Math.min(preview.x0, preview.x1) * zoom;
        var ry = Math.min(preview.y0, preview.y1) * zoom;
        var rw = (Math.abs(preview.x1 - preview.x0) + 1) * zoom;
        var rh = (Math.abs(preview.y1 - preview.y0) + 1) * zoom;
        gctx.strokeRect(rx, ry, rw, rh);
      }
    }
  }

  function render() {
    if (!ectx || !imgData || !frames[curFrame]) return;
    renderOricBufferToImageData(frames[curFrame], cols, height, imgData, viewMode);
    ectx.putImageData(imgData, 0, 0);
    drawGrid(null);
    if (!playing) renderAnimFrame();
  }

  function renderAnimFrame() {
    if (!actx || !animImgData || !frames[animFrame]) return;
    var fIdx = playing ? animFrame : curFrame;
    renderOricBufferToImageData(frames[fIdx], cols, height, animImgData, 'pixels');
    actx.putImageData(animImgData, 0, 0);
    document.getElementById('spAnimBadge').textContent = 'Frame ' + (fIdx + 1) + ' / ' + frameCount;
  }

  function buildFrameTabs() {
    var host = document.getElementById('spFrameTabs');
    if (!host) return;
    host.innerHTML = '';
    for (var f = 0; f < frameCount; f++) {
      (function (idx) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = (idx === curFrame ? 'active' : '');
        btn.textContent = String(idx + 1);
        btn.addEventListener('click', function () {
          curFrame = idx;
          host.querySelectorAll('button').forEach(function (b, bi) {
            b.classList.toggle('active', bi === curFrame);
          });
          render();
        });
        host.appendChild(btn);
      })(f);
    }
  }

  function setPixel(x, y, on) {
    if (x < 0 || x >= cols * 6 || y < 0 || y >= height) return;
    var buf = frames[curFrame];
    var col = Math.floor(x / 6);
    var bit = 5 - (x % 6);
    var i = y * cols + col;
    if (buf[i] & 0x40) {
      if (on) buf[i] |= (1 << bit);
      else buf[i] &= ~(1 << bit);
    }
  }

  function getPixel(x, y) {
    if (x < 0 || x >= cols * 6 || y < 0 || y >= height) return false;
    var buf = frames[curFrame];
    var b = buf[y * cols + Math.floor(x / 6)];
    if ((b & 0x60) === 0) return false;
    return ((b >> (5 - (x % 6))) & 1) !== 0;
  }

  function drawLine(x0, y0, x1, y1, on) {
    var dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1;
    var dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
    var err = dx + dy;
    while (true) {
      setPixel(x0, y0, on);
      if (x0 === x1 && y0 === y1) break;
      var e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  function drawRect(x0, y0, x1, y1, on) {
    var minX = Math.max(0, Math.min(x0, x1));
    var maxX = Math.min(cols * 6 - 1, Math.max(x0, x1));
    var minY = Math.max(0, Math.min(y0, y1));
    var maxY = Math.min(height - 1, Math.max(y0, y1));
    drawLine(minX, minY, maxX, minY, on);
    drawLine(minX, maxY, maxX, maxY, on);
    drawLine(minX, minY, minX, maxY, on);
    drawLine(maxX, minY, maxX, maxY, on);
  }

  function floodFill(sx, sy, on) {
    var buf = frames[curFrame];
    var orig = getPixel(sx, sy);
    if (orig === on) return;
    var w = cols * 6;
    var visited = new Uint8Array(w * height);
    var stack = [sx, sy];
    while (stack.length > 0) {
      var y = stack.pop();
      var x = stack.pop();
      if (x < 0 || x >= w || y < 0 || y >= height) continue;
      if (visited[y * w + x]) continue;
      if ((buf[y * cols + Math.floor(x / 6)] & 0x60) === 0) continue;
      if (getPixel(x, y) !== orig) continue;
      visited[y * w + x] = 1;
      setPixel(x, y, on);
      stack.push(x + 1, y, x - 1, y, x, y + 1, x, y - 1);
    }
  }

  function applyAttr(x, y, isRight) {
    var col = Math.floor(x / 6);
    if (col < 0 || col >= cols || y < 0 || y >= height) return;
    var buf = frames[curFrame];
    var i = y * cols + col;
    if (isRight) {
      buf[i] = 0x40;
      return;
    }
    var val = buf[i];
    if (attrKind === 'ink') val = (attrColor & 7) | (attrInvert ? 0x80 : 0);
    else if (attrKind === 'paper') val = (0x10 | (attrColor & 7)) | (attrInvert ? 0x80 : 0);
    else if (attrKind === 'noip') val = attrInvert ? (val | 0x80) : (val & 0x7f);
    buf[i] = val;
  }

  function getPos(e) {
    var rect = editCanvas.getBoundingClientRect();
    var x = Math.floor(((e.clientX - rect.left) / rect.width) * (cols * 6));
    var y = Math.floor(((e.clientY - rect.top) / rect.height) * height);
    x = Math.max(0, Math.min(cols * 6 - 1, x));
    y = Math.max(0, Math.min(height - 1, y));
    return { x: x, y: y };
  }

  if (editCanvas) {
    editCanvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    editCanvas.addEventListener('mousedown', function (e) {
      var p = getPos(e);
      mouseBtn = e.button;
      isDrawing = true;
      startX = p.x; startY = p.y;
      lastX = p.x; lastY = p.y;

      if (editMode === 'attributes') {
        applyAttr(p.x, p.y, mouseBtn === 2);
        render();
        return;
      }
      var on = (tool === 'eraser') ? false : (mouseBtn !== 2);
      if (tool === 'pencil' || tool === 'eraser') {
        setPixel(p.x, p.y, on);
        render();
      } else if (tool === 'fill') {
        floodFill(p.x, p.y, on);
        render();
        isDrawing = false;
      }
    });

    window.addEventListener('mousemove', function (e) {
      if (!isDrawing) return;
      var p = getPos(e);
      if (editMode === 'attributes') {
        applyAttr(p.x, p.y, mouseBtn === 2);
        render();
        return;
      }
      var on = (tool === 'eraser') ? false : (mouseBtn !== 2);
      if (tool === 'pencil' || tool === 'eraser') {
        drawLine(lastX, lastY, p.x, p.y, on);
        lastX = p.x; lastY = p.y;
        render();
      } else if (tool === 'line') {
        drawGrid({ kind: 'line', x0: startX, y0: startY, x1: p.x, y1: p.y });
      } else if (tool === 'rect') {
        drawGrid({ kind: 'rect', x0: startX, y0: startY, x1: p.x, y1: p.y });
      }
    });

    window.addEventListener('mouseup', function (e) {
      if (!isDrawing) return;
      isDrawing = false;
      var p = getPos(e);
      drawGrid(null);
      if (editMode === 'pixels') {
        var on = (mouseBtn !== 2);
        if (tool === 'line') { drawLine(startX, startY, p.x, p.y, on); render(); }
        else if (tool === 'rect') { drawRect(startX, startY, p.x, p.y, on); render(); }
      }
    });
  }

  // Controls
  document.getElementById('spBtnApplySize').addEventListener('click', function () {
    var c = parseInt(document.getElementById('spColsInput').value, 10) || 3;
    var h = parseInt(document.getElementById('spHeightInput').value, 10) || 16;
    var n = parseInt(document.getElementById('spCountInput').value, 10) || 4;
    resizeAll(c, h, n);
  });

  document.getElementById('spModePixels').addEventListener('click', function () {
    editMode = 'pixels';
    this.classList.add('active');
    document.getElementById('spModeAttrs').classList.remove('active');
  });
  document.getElementById('spModeAttrs').addEventListener('click', function () {
    editMode = 'attributes';
    this.classList.add('active');
    document.getElementById('spModePixels').classList.remove('active');
  });

  document.querySelectorAll('[data-sptool]').forEach(function (b) {
    b.addEventListener('click', function () {
      tool = this.dataset.sptool;
      editMode = 'pixels';
      document.getElementById('spModePixels').classList.add('active');
      document.getElementById('spModeAttrs').classList.remove('active');
      document.querySelectorAll('[data-sptool]').forEach(function (x) {
        x.classList.toggle('active', x.dataset.sptool === tool);
      });
    });
  });

  document.querySelectorAll('[data-spattr]').forEach(function (b) {
    b.addEventListener('click', function () {
      attrKind = this.dataset.spattr;
      editMode = 'attributes';
      document.getElementById('spModeAttrs').classList.add('active');
      document.getElementById('spModePixels').classList.remove('active');
      document.querySelectorAll('[data-spattr]').forEach(function (x) {
        x.classList.toggle('active', x.dataset.spattr === attrKind);
      });
    });
  });

  document.querySelectorAll('.sp-color-btn').forEach(function (b) {
    b.addEventListener('click', function () {
      attrColor = parseInt(this.dataset.code, 10);
      editMode = 'attributes';
      document.getElementById('spModeAttrs').classList.add('active');
      document.getElementById('spModePixels').classList.remove('active');
      document.querySelectorAll('.sp-color-btn').forEach(function (x) {
        x.classList.toggle('selected', parseInt(x.dataset.code, 10) === attrColor);
      });
    });
  });

  document.getElementById('spViewMode').addEventListener('change', function () {
    viewMode = this.value;
    render();
  });
  document.getElementById('spCheckInvert').addEventListener('change', function () {
    attrInvert = this.checked;
  });
  document.getElementById('spCheckGrid').addEventListener('change', function () {
    showGrid = this.checked;
    drawGrid(null);
  });

  document.getElementById('spBtnCopyPrev').addEventListener('click', function () {
    if (curFrame > 0 && frames[curFrame - 1]) {
      frames[curFrame].set(frames[curFrame - 1]);
      render();
    }
  });
  document.getElementById('spBtnClearFrame').addEventListener('click', function () {
    frames[curFrame].fill(0x40);
    render();
  });

  function stopAnim() {
    playing = false;
    if (animTimer) { clearInterval(animTimer); animTimer = null; }
    document.getElementById('spBtnPlay').textContent = '▶ Lire';
    renderAnimFrame();
  }

  function startAnim() {
    stopAnim();
    playing = true;
    document.getElementById('spBtnPlay').textContent = '⏸ Pause';
    animTimer = setInterval(function () {
      animFrame = (animFrame + 1) % frameCount;
      renderAnimFrame();
    }, Math.floor(1000 / fps));
  }

  document.getElementById('spBtnPlay').addEventListener('click', function () {
    if (playing) stopAnim();
    else startAnim();
  });
  document.getElementById('spFpsRange').addEventListener('input', function () {
    fps = parseInt(this.value, 10) || 6;
    document.getElementById('spFpsLabel').textContent = fps + ' FPS';
    if (playing) startAnim();
  });

  function generateSpritesExport() {
    var dir = document.getElementById('spDirective').value || '.byt';
    var lines = [];
    lines.push('; Oric Sprites (' + (cols * 6) + 'x' + height + ' px, ' + cols + ' octets/ligne, ' + frameCount + ' frames)');
    for (var f = 0; f < frameCount; f++) {
      lines.push('sprite_frame_' + f + ':');
      var buf = frames[f];
      for (var y = 0; y < height; y++) {
        var row = [];
        for (var c = 0; c < cols; c++) {
          row.push('$' + buf[y * cols + c].toString(16).toUpperCase().padStart(2, '0'));
        }
        lines.push('\t' + dir + ' ' + row.join(','));
      }
    }
    return lines.join('\n');
  }

  document.getElementById('spBtnExport').addEventListener('click', function () {
    document.getElementById('spExportOutput').value = generateSpritesExport();
  });
  document.getElementById('spBtnCopy').addEventListener('click', function () {
    var txt = generateSpritesExport();
    document.getElementById('spExportOutput').value = txt;
    if (navigator.clipboard) navigator.clipboard.writeText(txt);
    this.textContent = 'Copié !';
    var self = this;
    setTimeout(function () { self.textContent = 'Copier'; }, 1200);
  });
  document.getElementById('spBtnDownload').addEventListener('click', function () {
    var txt = generateSpritesExport();
    document.getElementById('spExportOutput').value = txt;
    OricExporter.downloadBlob(new Blob([txt], { type: 'text/plain' }), 'oric_sprites.s');
  });

  // Init default 3x16x4
  resizeAll(3, 16, 4);

  return {
    getState: function () {
      return {
        cols: cols,
        height: height,
        frameCount: frameCount,
        fps: fps,
        frames: frames.map(function (f) { return Array.from(f); })
      };
    },
    setState: function (st) {
      if (!st || !Array.isArray(st.frames)) return;
      stopAnim();
      cols = st.cols || 3;
      height = st.height || 16;
      frameCount = st.frames.length || 1;
      fps = st.fps || 6;
      document.getElementById('spColsInput').value = cols;
      document.getElementById('spHeightInput').value = height;
      document.getElementById('spCountInput').value = frameCount;
      document.getElementById('spFpsRange').value = fps;
      document.getElementById('spFpsLabel').textContent = fps + ' FPS';
      frames = st.frames.map(function (arr) { return new Uint8Array(arr); });
      curFrame = 0;
      animFrame = 0;
      syncCanvasSizes();
      buildFrameTabs();
      render();
    }
  };
}
