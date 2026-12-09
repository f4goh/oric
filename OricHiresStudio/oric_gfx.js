/*
 * Oric Atmos HIRES Core Engine (240x200, 40 bytes/line = 8000 bytes)
 * Handles RAM model, Attribute Layer, Undo/Redo, Drawing Primitives
 */
'use strict';

var ORIC_W = 240;
var ORIC_H = 200;
var ORIC_COLS = 40;
var ORIC_RAM_SIZE = ORIC_H * ORIC_COLS; // 8000 bytes

var ORIC_COLORS = [
  [0, 0, 0],       // 0: Noir
  [255, 0, 0],     // 1: Rouge
  [0, 255, 0],     // 2: Vert
  [255, 255, 0],   // 3: Jaune
  [0, 0, 255],     // 4: Bleu
  [255, 0, 255],   // 5: Magenta
  [0, 255, 255],   // 6: Cyan
  [255, 255, 255]  // 7: Blanc
];

var ORIC_COLOR_NAMES = ['Noir', 'Rouge', 'Vert', 'Jaune', 'Bleu', 'Magenta', 'Cyan', 'Blanc'];

// Shared ULA + Attribute Layer renderer for both HIRES (40x200) and Sprites (cols x height)
function renderOricBufferToImageData(buf, cols, height, imgData, viewMode) {
  var width = cols * 6;
  var d = imgData.data;
  for (var y = 0; y < height; y++) {
    var ink = 7;
    var paper = 0;
    for (var col = 0; col < cols; col++) {
      var b = buf[y * cols + col];
      var inv = (b & 0x80) !== 0;
      var isAttr = (b & 0x60) === 0;
      var attrKind = -1; // 0=ink, 1=paper

      if (isAttr) {
        if ((b & 0x18) === 0x00) { ink = b & 7; attrKind = 0; }
        else if ((b & 0x18) === 0x10) { paper = b & 7; attrKind = 1; }
      }

      var cInk = inv ? (ink ^ 7) : ink;
      var cPap = inv ? (paper ^ 7) : paper;
      var rgbInk = ORIC_COLORS[cInk];
      var rgbPap = ORIC_COLORS[cPap];

      for (var bit = 0; bit < 6; bit++) {
        var px = col * 6 + bit;
        var pOff = (y * width + px) * 4;

        if (viewMode === 'attributes') {
          if (isAttr) {
            var ac = ORIC_COLORS[b & 7];
            if (attrKind === 0) {
              // INK attribute: narrow 2px centered band (bits 2..3)
              if (bit === 2 || bit === 3) {
                d[pOff] = ac[0]; d[pOff + 1] = ac[1]; d[pOff + 2] = ac[2];
              } else {
                d[pOff] = 36; d[pOff + 1] = 36; d[pOff + 2] = 42;
              }
            } else {
              // PAPER attribute: full 6px wide band (bits 0..5)
              d[pOff] = ac[0]; d[pOff + 1] = ac[1]; d[pOff + 2] = ac[2];
            }
            d[pOff + 3] = 255;
          } else {
            var g = ((col + y) & 1) ? 58 : 48;
            if (inv) { d[pOff] = 120; d[pOff + 1] = 120; d[pOff + 2] = 168; }
            else { d[pOff] = g; d[pOff + 1] = g; d[pOff + 2] = g; }
            d[pOff + 3] = 255;
          }
        } else {
          var isOn = !isAttr && (((b >> (5 - bit)) & 1) !== 0);
          var rgb = isOn ? rgbInk : rgbPap;
          var r = rgb[0], gr = rgb[1], bl = rgb[2];

          if (viewMode === 'overlay' && isAttr) {
            var ac2 = ORIC_COLORS[b & 7];
            if (attrKind === 0) {
              // INK overlay: narrow 2px band in INK color
              if (bit === 2 || bit === 3) {
                r = ac2[0]; gr = ac2[1]; bl = ac2[2];
              } else if (bit === 1 || bit === 4) {
                r = 40; gr = 40; bl = 40;
              }
            } else {
              // PAPER overlay: full 6px band with border marker
              if (bit === 0 || bit === 5) {
                r = 255; gr = 200; bl = 40;
              } else {
                r = Math.floor((r + ac2[0] * 2) / 3);
                gr = Math.floor((gr + ac2[1] * 2) / 3);
                bl = Math.floor((bl + ac2[2] * 2) / 3);
              }
            }
          }
          d[pOff] = r; d[pOff + 1] = gr; d[pOff + 2] = bl; d[pOff + 3] = 255;
        }
      }
    }
  }
}

function OricHiresModel() {
  var ram = new Uint8Array(ORIC_RAM_SIZE);
  var undoStack = [];
  var redoStack = [];
  var MAX_UNDO = 40;

  function clear() {
    ram.fill(0x40);
  }

  function pushUndo() {
    undoStack.push(new Uint8Array(ram));
    if (undoStack.length > MAX_UNDO) undoStack.shift();
    redoStack.length = 0;
  }

  function undo() {
    if (undoStack.length === 0) return false;
    redoStack.push(new Uint8Array(ram));
    ram.set(undoStack.pop());
    return true;
  }

  function redo() {
    if (redoStack.length === 0) return false;
    undoStack.push(new Uint8Array(ram));
    ram.set(redoStack.pop());
    return true;
  }

  function idx(col, y) {
    return y * ORIC_COLS + col;
  }

  function isAttrByte(b) {
    return (b & 0x60) === 0;
  }

  function setPixel(x, y, on) {
    if (x < 0 || x >= ORIC_W || y < 0 || y >= ORIC_H) return;
    var col = Math.floor(x / 6);
    var bit = 5 - (x % 6);
    var i = idx(col, y);
    if (ram[i] & 0x40) {
      if (on) ram[i] |= (1 << bit);
      else ram[i] &= ~(1 << bit);
    }
  }

  function getPixelBit(x, y) {
    if (x < 0 || x >= ORIC_W || y < 0 || y >= ORIC_H) return false;
    var col = Math.floor(x / 6);
    var bit = 5 - (x % 6);
    var b = ram[idx(col, y)];
    if (isAttrByte(b)) return false;
    return ((b >> bit) & 1) !== 0;
  }

  function setAttribute(col, y, color, attrKind, invert) {
    if (col < 0 || col >= ORIC_COLS || y < 0 || y >= ORIC_H) return;
    var i = idx(col, y);
    var val = ram[i];
    if (attrKind === 'ink') {
      val = (color & 0x07) | (invert ? 0x80 : 0x00);
    } else if (attrKind === 'paper') {
      val = (0x10 | (color & 0x07)) | (invert ? 0x80 : 0x00);
    } else if (attrKind === 'noip') {
      if (invert) val |= 0x80;
      else val &= 0x7f;
    }
    ram[i] = val;
  }

  function resetAttribute(col, y) {
    if (col < 0 || col >= ORIC_COLS || y < 0 || y >= ORIC_H) return;
    ram[idx(col, y)] = 0x40;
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

  function drawRect(x0, y0, x1, y1, filled, on) {
    var minX = Math.max(0, Math.min(x0, x1));
    var maxX = Math.min(ORIC_W - 1, Math.max(x0, x1));
    var minY = Math.max(0, Math.min(y0, y1));
    var maxY = Math.min(ORIC_H - 1, Math.max(y0, y1));
    if (filled) {
      for (var y = minY; y <= maxY; y++) {
        for (var x = minX; x <= maxX; x++) setPixel(x, y, on);
      }
    } else {
      drawLine(minX, minY, maxX, minY, on);
      drawLine(minX, maxY, maxX, maxY, on);
      drawLine(minX, minY, minX, maxY, on);
      drawLine(maxX, minY, maxX, maxY, on);
    }
  }

  function drawCircle(cx, cy, x1, y1, filled, on) {
    var r = Math.round(Math.hypot(x1 - cx, y1 - cy));
    if (r <= 0) { setPixel(cx, cy, on); return; }
    if (filled) {
      for (var dy = -r; dy <= r; dy++) {
        var span = Math.floor(Math.sqrt(r * r - dy * dy));
        for (var dx = -span; dx <= span; dx++) {
          setPixel(cx + dx, cy + dy, on);
        }
      }
    } else {
      var x = r, y = 0, err = 1 - r;
      while (x >= y) {
        setPixel(cx + x, cy + y, on);
        setPixel(cx + y, cy + x, on);
        setPixel(cx - y, cy + x, on);
        setPixel(cx - x, cy + y, on);
        setPixel(cx - x, cy - y, on);
        setPixel(cx - y, cy - x, on);
        setPixel(cx + y, cy - x, on);
        setPixel(cx + x, cy - y, on);
        y++;
        if (err < 0) {
          err += 2 * y + 1;
        } else {
          x--;
          err += 2 * (y - x) + 1;
        }
      }
    }
  }

  function floodFill(startX, startY, targetOn) {
    if (startX < 0 || startX >= ORIC_W || startY < 0 || startY >= ORIC_H) return;
    var startCol = Math.floor(startX / 6);
    if (isAttrByte(ram[idx(startCol, startY)])) return;
    var orig = getPixelBit(startX, startY);
    if (orig === targetOn) return;

    var visited = new Uint8Array(ORIC_W * ORIC_H);
    var stack = [startX, startY];
    while (stack.length > 0) {
      var y = stack.pop();
      var x = stack.pop();
      if (x < 0 || x >= ORIC_W || y < 0 || y >= ORIC_H) continue;
      var pIdx = y * ORIC_W + x;
      if (visited[pIdx]) continue;
      var col = Math.floor(x / 6);
      if (isAttrByte(ram[idx(col, y)])) continue;
      if (getPixelBit(x, y) !== orig) continue;

      visited[pIdx] = 1;
      setPixel(x, y, targetOn);
      stack.push(x + 1, y, x - 1, y, x, y + 1, x, y - 1);
    }
  }

  function getCellInfo(x, y) {
    if (x < 0 || x >= ORIC_W || y < 0 || y >= ORIC_H) return null;
    var col = Math.floor(x / 6);
    var ink = 7, paper = 0;
    for (var c = 0; c <= col; c++) {
      var b = ram[idx(c, y)];
      if (isAttrByte(b)) {
        if ((b & 0x18) === 0x00) ink = b & 7;
        else if ((b & 0x18) === 0x10) paper = b & 7;
      }
    }
    var cur = ram[idx(col, y)];
    return {
      x: x, y: y, col: col,
      addr: 0xa000 + idx(col, y),
      byte: cur,
      isAttr: isAttrByte(cur),
      invert: (cur & 0x80) !== 0,
      ink: ink,
      paper: paper
    };
  }

  function renderToImageData(imgData, viewMode) {
    renderOricBufferToImageData(ram, ORIC_COLS, ORIC_H, imgData, viewMode);
  }

  clear();

  return {
    ram: ram,
    clear: clear,
    pushUndo: pushUndo,
    undo: undo,
    redo: redo,
    canUndo: function () { return undoStack.length > 0; },
    canRedo: function () { return redoStack.length > 0; },
    undoCount: function () { return undoStack.length; },
    redoCount: function () { return redoStack.length; },
    setPixel: setPixel,
    getPixelBit: getPixelBit,
    setAttribute: setAttribute,
    resetAttribute: resetAttribute,
    drawLine: drawLine,
    drawRect: drawRect,
    drawCircle: drawCircle,
    floodFill: floodFill,
    getCellInfo: getCellInfo,
    renderToImageData: renderToImageData
  };
}
