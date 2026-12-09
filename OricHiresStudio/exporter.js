/*
 * Exporter for Oric HIRES Studio (.TAP, .BIN, .PNG, ASM .byt / DCB)
 */
'use strict';

var OricExporter = (function () {
  var TAP_HEADER = new Uint8Array([
    0x16, 0x16, 0x16, 0x24, 0x00, 0xFF, 0x00, 0xC7, 0x05, 0x11, 0x05, 0x01, 0x00,
    0x48, 0x49, 0x52, 0x4C, 0x4F, 0x41, 0x44, 0x00, 0x07, 0x05, 0x0A, 0x00, 0xA2,
    0x00, 0x0F, 0x05, 0x14, 0x00, 0xB6, 0x22, 0x22, 0x00, 0x00, 0x00, 0x55,
    0x16, 0x16, 0x16, 0x24, 0x00, 0x00, 0x80, 0x00, 0xBF, 0x3F, 0xA0, 0x00,
    0x00, 0x00
  ]);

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

  function exportBIN(ram, filename) {
    downloadBlob(new Blob([ram], { type: 'application/octet-stream' }), filename || 'oric_hires.bin');
  }

  function exportTAP(ram, filename) {
    var out = new Uint8Array(TAP_HEADER.length + ram.length);
    out.set(TAP_HEADER, 0);
    out.set(ram, TAP_HEADER.length);
    downloadBlob(new Blob([out], { type: 'application/octet-stream' }), filename || 'oric_hires.tap');
  }

  function exportPNG(model, filename) {
    var c = document.createElement('canvas');
    c.width = ORIC_W;
    c.height = ORIC_H;
    var ctx = c.getContext('2d');
    var img = ctx.createImageData(ORIC_W, ORIC_H);
    model.renderToImageData(img, 'pixels');
    ctx.putImageData(img, 0, 0);
    c.toBlob(function (blob) {
      if (blob) downloadBlob(blob, filename || 'oric_hires.png');
    }, 'image/png');
  }

  function exportASM(ram, x, y, w, h, directive) {
    var dir = directive || '.byt';
    var x0 = Math.max(0, Math.min(39, x));
    var y0 = Math.max(0, Math.min(199, y));
    var w0 = Math.max(1, Math.min(40 - x0, w));
    var h0 = Math.max(1, Math.min(200 - y0, h));

    var lines = [];
    lines.push('; Oric HIRES (' + w0 + 'x' + h0 + ' @ col ' + x0 + ', line ' + y0 + ')');
    for (var yy = y0; yy < y0 + h0; yy++) {
      var row = [];
      for (var xx = x0; xx < x0 + w0; xx++) {
        var v = ram[yy * ORIC_COLS + xx];
        row.push('$' + v.toString(16).toUpperCase().padStart(2, '0'));
      }
      lines.push('\t' + dir + ' ' + row.join(','));
    }
    return lines.join('\n');
  }

  return {
    exportBIN: exportBIN,
    exportTAP: exportTAP,
    exportPNG: exportPNG,
    exportASM: exportASM,
    downloadBlob: downloadBlob
  };
})();
