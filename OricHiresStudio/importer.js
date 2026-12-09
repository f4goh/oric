/*
 * Image & Binary Importer for Oric HIRES Studio
 * Supports PNG/JPG/BMP (Threshold, Floyd-Steinberg, Atkinson, Bayer 4x4, Auto-Color)
 * and .BIN (8000B) / .TAP (HIRES $A000 payload)
 */
'use strict';

var OricImporter = (function () {
  var BAYER_4X4 = [
    [ 0,  8,  2, 10],
    [12,  4, 14,  6],
    [ 3, 11,  1,  9],
    [15,  7, 13,  5]
  ];

  function clamp(v) {
    return v < 0 ? 0 : (v > 255 ? 255 : v);
  }

  function nearestOricColor(r, g, b) {
    var best = 0, bestD = 1e12;
    for (var i = 0; i < 8; i++) {
      var c = ORIC_COLORS[i];
      var dr = r - c[0], dg = g - c[1], db = b - c[2];
      var d = dr * dr + dg * dg + db * db;
      if (d < bestD) { bestD = d; best = i; }
    }
    return best;
  }

  function imageToOricRam(imgElement, opts) {
    var mode = (opts && opts.mode) || 'floyd';
    var threshold = (opts && typeof opts.threshold === 'number') ? opts.threshold : 128;
    var contrast = (opts && typeof opts.contrast === 'number') ? opts.contrast : 0;
    var brightness = (opts && typeof opts.brightness === 'number') ? opts.brightness : 0;
    var invert = !!(opts && opts.invert);

    var offCanvas = document.createElement('canvas');
    offCanvas.width = ORIC_W;
    offCanvas.height = ORIC_H;
    var octx = offCanvas.getContext('2d');
    octx.fillStyle = '#000';
    octx.fillRect(0, 0, ORIC_W, ORIC_H);
    octx.drawImage(imgElement, 0, 0, ORIC_W, ORIC_H);

    var src = octx.getImageData(0, 0, ORIC_W, ORIC_H).data;
    var cFactor = (259 * (contrast + 255)) / (255 * (259 - contrast));

    var lum = new Float32Array(ORIC_W * ORIC_H);
    var rgbBuf = new Float32Array(ORIC_W * ORIC_H * 3);

    for (var i = 0; i < ORIC_W * ORIC_H; i++) {
      var r = clamp(cFactor * (src[i * 4] + brightness - 128) + 128);
      var g = clamp(cFactor * (src[i * 4 + 1] + brightness - 128) + 128);
      var b = clamp(cFactor * (src[i * 4 + 2] + brightness - 128) + 128);
      rgbBuf[i * 3] = r;
      rgbBuf[i * 3 + 1] = g;
      rgbBuf[i * 3 + 2] = b;
      var l = 0.299 * r + 0.587 * g + 0.114 * b;
      lum[i] = invert ? (255 - l) : l;
    }

    var outRam = new Uint8Array(ORIC_RAM_SIZE);
    outRam.fill(0x40);

    if (mode === 'autocolor') {
      // Reserve col 0 = PAPER, col 1 = INK, dither remaining 38 columns per line
      for (var y = 0; y < ORIC_H; y++) {
        var hist = new Int32Array(8);
        for (var x = 12; x < ORIC_W; x++) {
          var p = (y * ORIC_W + x) * 3;
          hist[nearestOricColor(rgbBuf[p], rgbBuf[p + 1], rgbBuf[p + 2])]++;
        }
        var c1 = 0, c2 = 7, m1 = -1, m2 = -1;
        for (var k = 0; k < 8; k++) {
          if (hist[k] > m1) { m2 = m1; c2 = c1; m1 = hist[k]; c1 = k; }
          else if (hist[k] > m2) { m2 = hist[k]; c2 = k; }
        }
        if (c1 === c2) c2 = (c1 === 0) ? 7 : 0;
        var paperCol = c1, inkCol = c2;
        outRam[y * ORIC_COLS + 0] = 0x10 | paperCol;
        outRam[y * ORIC_COLS + 1] = inkCol;

        var prgb = ORIC_COLORS[paperCol];
        var irgb = ORIC_COLORS[inkCol];
        for (var col = 2; col < ORIC_COLS; col++) {
          var byteVal = 0x40;
          for (var bit = 0; bit < 6; bit++) {
            var px = col * 6 + bit;
            var pi = (y * ORIC_W + px) * 3;
            var rr = rgbBuf[pi], gg = rgbBuf[pi + 1], bb = rgbBuf[pi + 2];
            var dp = (rr - prgb[0]) * (rr - prgb[0]) + (gg - prgb[1]) * (gg - prgb[1]) + (bb - prgb[2]) * (bb - prgb[2]);
            var di = (rr - irgb[0]) * (rr - irgb[0]) + (gg - irgb[1]) * (gg - irgb[1]) + (bb - irgb[2]) * (bb - irgb[2]);
            if (di < dp) byteVal |= (1 << (5 - bit));
          }
          outRam[y * ORIC_COLS + col] = byteVal;
        }
      }
      return outRam;
    }

    // Monochrome dithering / threshold into 240x200 pixels
    var bits = new Uint8Array(ORIC_W * ORIC_H);
    for (var y2 = 0; y2 < ORIC_H; y2++) {
      for (var x2 = 0; x2 < ORIC_W; x2++) {
        var idx = y2 * ORIC_W + x2;
        var oldVal = lum[idx];
        var thr = threshold;
        if (mode === 'bayer') {
          thr = ((BAYER_4X4[y2 & 3][x2 & 3] + 0.5) / 16) * 255 + (threshold - 128);
        }
        var newVal = (oldVal >= thr) ? 255 : 0;
        bits[idx] = newVal ? 1 : 0;
        var err = oldVal - newVal;

        if (mode === 'floyd') {
          if (x2 + 1 < ORIC_W) lum[idx + 1] += err * (7 / 16);
          if (y2 + 1 < ORIC_H) {
            if (x2 > 0) lum[idx + ORIC_W - 1] += err * (3 / 16);
            lum[idx + ORIC_W] += err * (5 / 16);
            if (x2 + 1 < ORIC_W) lum[idx + ORIC_W + 1] += err * (1 / 16);
          }
        } else if (mode === 'atkinson') {
          var e8 = err / 8;
          if (x2 + 1 < ORIC_W) lum[idx + 1] += e8;
          if (x2 + 2 < ORIC_W) lum[idx + 2] += e8;
          if (y2 + 1 < ORIC_H) {
            if (x2 > 0) lum[idx + ORIC_W - 1] += e8;
            lum[idx + ORIC_W] += e8;
            if (x2 + 1 < ORIC_W) lum[idx + ORIC_W + 1] += e8;
          }
          if (y2 + 2 < ORIC_H) lum[idx + ORIC_W * 2] += e8;
        }
      }
    }

    for (var y3 = 0; y3 < ORIC_H; y3++) {
      for (var col3 = 0; col3 < ORIC_COLS; col3++) {
        var bVal = 0x40;
        for (var bit3 = 0; bit3 < 6; bit3++) {
          if (bits[y3 * ORIC_W + col3 * 6 + bit3]) {
            bVal |= (1 << (5 - bit3));
          }
        }
        outRam[y3 * ORIC_COLS + col3] = bVal;
      }
    }
    return outRam;
  }

  function loadBinOrTap(uint8Data) {
    // Raw 8000-byte HIRES dump
    if (uint8Data.length === ORIC_RAM_SIZE) {
      return new Uint8Array(uint8Data);
    }
    // Check if .TAP containing a block at $A000
    for (var i = 0; i + 13 < uint8Data.length; i++) {
      if (uint8Data[i] === 0x16 && uint8Data[i + 1] === 0x24) {
        var endAddr = (uint8Data[i + 6] << 8) | uint8Data[i + 7];
        var startAddr = (uint8Data[i + 8] << 8) | uint8Data[i + 9];
        var p = i + 11;
        while (p < uint8Data.length && uint8Data[p] !== 0x00) p++;
        p++; // skip null terminator
        var len = endAddr - startAddr + 1;
        if (startAddr === 0xa000 && len >= 100 && p + len <= uint8Data.length) {
          var out = new Uint8Array(ORIC_RAM_SIZE);
          out.fill(0x40);
          out.set(uint8Data.subarray(p, p + Math.min(len, ORIC_RAM_SIZE)));
          return out;
        }
      }
    }
    // Fallback: if >= 8000 bytes, take first 8000 bytes
    if (uint8Data.length > ORIC_RAM_SIZE) {
      return new Uint8Array(uint8Data.subarray(0, ORIC_RAM_SIZE));
    }
    return null;
  }

  return {
    imageToOricRam: imageToOricRam,
    loadBinOrTap: loadBinOrTap
  };
})();
