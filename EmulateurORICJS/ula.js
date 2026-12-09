/*
 * Oric Atmos ULA Video Emulator (TEXT, HIRES, OSD Monitor/Config, 4 Palettes, BMP Capture)
 * Ported from ula.c
 */
'use strict';

function OricULA(canvas) {
  var ctx = canvas.getContext('2d');
  var imgData = ctx.createImageData(240, 224);
  var buf32 = new Uint32Array(imgData.data.buffer);

  var PALETTE_RGB = [
    [0x00, 0x00, 0x00], // 0: Black
    [0xff, 0x00, 0x00], // 1: Red
    [0x00, 0xff, 0x00], // 2: Green
    [0xff, 0xff, 0x00], // 3: Yellow
    [0x00, 0x00, 0xff], // 4: Blue
    [0xff, 0x00, 0xff], // 5: Magenta
    [0x00, 0xff, 0xff], // 6: Cyan
    [0xff, 0xff, 0xff]  // 7: White
  ];

  var paletteMode = 0; // 0=RGB, 1=Vert CRT, 2=Ambre CRT, 3=Noir & Blanc
  var pal32 = new Uint32Array(8);
  var pattr = 0;
  var pattrSave = 0;
  var enMonitor = false;
  var blinkCounter = 0;

  // 40x28 OSD buffer for F3 Monitor & F4 Configurator
  var ramMoni = new Uint8Array(40 * 28);
  var moniCharset = new Uint8Array(1024);

  if (typeof MONI_CHARSET_B64 === 'string') {
    var bin = atob(MONI_CHARSET_B64);
    for (var i = 0; i < bin.length && i < 1024; i++) {
      moniCharset[i] = bin.charCodeAt(i);
    }
  }

  function rebuildPalette() {
    pal32[0] = 0xff000000;
    for (var i = 1; i < 8; i++) {
      var r, g, b;
      if (paletteMode === 0) {
        var c = PALETTE_RGB[i];
        r = c[0]; g = c[1]; b = c[2];
      } else if (paletteMode === 1) {
        r = 0x10; g = 0xff; b = 0x38;
      } else if (paletteMode === 2) {
        r = 0xff; g = 0xb0; b = 0x00;
      } else {
        r = 0xf2; g = 0xf2; b = 0xf2;
      }
      pal32[i] = (0xff << 24) | (b << 16) | (g << 8) | r;
    }
  }
  rebuildPalette();

  function reset() {
    pattr = 0;
    pattrSave = 0;
    enMonitor = false;
    blinkCounter = 0;
  }

  function setMonitor(enable) {
    if (enable && !enMonitor) {
      enMonitor = true;
      pattrSave = pattr;
      pattr &= ~0x04;
    } else if (!enable && enMonitor) {
      enMonitor = false;
      pattr = pattrSave;
    }
  }

  function renderFrame(ram) {
    blinkCounter = (blinkCounter + 1) & 0x3f;
    var blinkHide = (blinkCounter & 0x10) !== 0;
    var curPattr = enMonitor ? 0 : pattr;

    for (var y = 0; y < 224; y++) {
      var lattr = 0;
      var fgcol = 7;
      var bgcol = 0;
      var rowOffset = y * 240;

      for (var x = 0; x < 40; x++) {
        var ch, pat;
        if ((curPattr & 0x04) && y < 200) {
          ch = pat = ram[0xa000 + y * 40 + x];
        } else {
          var cell = (y >> 3) * 40 + x;
          ch = enMonitor ? ramMoni[cell] : ram[0xbb80 + cell];
          var off = ((lattr & 0x02) ? (y >> 1) : y) & 7;
          if (enMonitor) {
            pat = moniCharset[((ch & 0x7f) << 3) | off];
          } else {
            var base;
            if (curPattr & 0x04) {
              base = (lattr & 0x01) ? 0x9c00 : 0x9800;
            } else if (lattr & 0x01) {
              base = 0xb800;
            } else {
              base = 0xb400;
            }
            pat = ram[base + ((ch & 0x7f) << 3) + off];
          }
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
          c_fg ^= 7;
          c_bg ^= 7;
        }
        if ((lattr & 0x04) && blinkHide) {
          c_fg = c_bg;
        }

        var fg32 = pal32[c_fg];
        var bg32 = pal32[c_bg];
        var pxBase = rowOffset + x * 6;
        buf32[pxBase + 0] = (pat & 0x20) ? fg32 : bg32;
        buf32[pxBase + 1] = (pat & 0x10) ? fg32 : bg32;
        buf32[pxBase + 2] = (pat & 0x08) ? fg32 : bg32;
        buf32[pxBase + 3] = (pat & 0x04) ? fg32 : bg32;
        buf32[pxBase + 4] = (pat & 0x02) ? fg32 : bg32;
        buf32[pxBase + 5] = (pat & 0x01) ? fg32 : bg32;
      }
    }

    if (!enMonitor) {
      pattr = curPattr;
    }
    ctx.putImageData(imgData, 0, 0);
  }

  function exportBMP() {
    var w = 240, h = 224;
    var rowBytes = w * 3;
    var fileSize = 54 + rowBytes * h;
    var buf = new Uint8Array(fileSize);
    var dv = new DataView(buf.buffer);
    // BMP Header
    buf[0] = 0x42; buf[1] = 0x4d; // 'BM'
    dv.setUint32(2, fileSize, true);
    dv.setUint32(10, 54, true);
    dv.setUint32(14, 40, true);
    dv.setInt32(18, w, true);
    dv.setInt32(22, h, true);
    dv.setUint16(26, 1, true);
    dv.setUint16(28, 24, true);
    dv.setUint32(34, rowBytes * h, true);

    var d = imgData.data;
    for (var y = 0; y < h; y++) {
      var srcY = h - 1 - y;
      for (var x = 0; x < w; x++) {
        var si = (srcY * w + x) * 4;
        var di = 54 + y * rowBytes + x * 3;
        buf[di + 0] = d[si + 2]; // B
        buf[di + 1] = d[si + 1]; // G
        buf[di + 2] = d[si + 0]; // R
      }
    }
    return buf;
  }

  return {
    reset: reset,
    renderFrame: renderFrame,
    setMonitor: setMonitor,
    isMonitor: function () { return enMonitor; },
    isHires: function () { return (pattr & 0x04) !== 0; },
    getPattr: function () { return pattr; },
    setPattr: function (v) { pattr = v & 0xff; },
    setPalette: function (m) { paletteMode = m & 3; rebuildPalette(); },
    getPalette: function () { return paletteMode; },
    ramMoni: ramMoni,
    exportBMP: exportBMP
  };
}
