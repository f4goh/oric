/*
 * Oric Atmos Cassette (.TAP) Reader & CSAVE Writer
 * Ported from tape.c
 */
'use strict';

function OricTape() {
  var tapeData = null;
  var tapePos = 0;
  var tapeName = '';

  var sawSync24 = false;
  var hdrIdx = 0;
  var inFilename = false;
  var hdrBytes = new Uint8Array(9);
  var payloadRem = 0;

  var savedChunks = [];
  var savedName = 'save.tap';

  function reset() {
    tapePos = 0;
    sawSync24 = false;
    hdrIdx = 0;
    inFilename = false;
    payloadRem = 0;
  }

  function insert(name, uint8Data) {
    tapeData = new Uint8Array(uint8Data);
    tapeName = name || 'cassette.tap';
    reset();
  }

  function eject() {
    tapeData = null;
    tapeName = '';
    reset();
  }

  function isActive() {
    return tapeData !== null && tapeData.length > 0;
  }

  function bytesRemaining() {
    if (!tapeData) return 0;
    return Math.max(0, tapeData.length - tapePos);
  }

  function onE4AC() {
    // Nothing to block on in JS; tape is inserted via UI
  }

  function onE735() {
    if (!isActive()) return;

    if (payloadRem > 0) {
      var target = tapePos + payloadRem;
      if (target >= tapeData.length) {
        eject();
        return;
      }
      tapePos = target;
      payloadRem = 0;
    }

    while (tapePos < tapeData.length) {
      if (tapeData[tapePos] === 0x24) {
        break;
      }
      tapePos++;
    }

    sawSync24 = false;
    hdrIdx = 0;
    inFilename = false;
    payloadRem = 0;
  }

  function readByte() {
    if (!isActive() || tapePos >= tapeData.length) {
      return 0;
    }
    var b = tapeData[tapePos++];

    if (!sawSync24) {
      if (b === 0x24) {
        sawSync24 = true;
        hdrIdx = 0;
      }
    } else if (hdrIdx < 9) {
      hdrBytes[hdrIdx++] = b;
      if (hdrIdx === 9) {
        inFilename = true;
      }
    } else if (inFilename) {
      if (b === 0x00) {
        inFilename = false;
        var endAddr = (hdrBytes[4] << 8) | hdrBytes[5];
        var startAddr = (hdrBytes[6] << 8) | hdrBytes[7];
        payloadRem = (endAddr >= startAddr) ? (endAddr - startAddr + 1) : 0;
        if (payloadRem === 0) {
          sawSync24 = false;
        }
      }
    } else if (payloadRem > 0) {
      payloadRem--;
      if (payloadRem === 0) {
        sawSync24 = false;
        if (bytesRemaining() < 12) {
          // Rewind or keep at end; next CLOAD will rewind if needed
          tapePos = 0;
        }
      }
    }

    return b;
  }

  function csave(ram) {
    var hdr = new Uint8Array(9);
    hdr[0] = ram[0x02b0];
    hdr[1] = ram[0x02af];
    hdr[2] = ram[0x02ae];
    hdr[3] = ram[0x02ad];
    hdr[4] = ram[0x02ac];
    hdr[5] = ram[0x02ab];
    hdr[6] = ram[0x02aa];
    hdr[7] = ram[0x02a9];
    hdr[8] = ram[0x02a8];

    var nameBytes = [];
    for (var i = 0; i < 15; i++) {
      var c = ram[0x027f + i];
      if (c === 0) break;
      nameBytes.push(c);
    }
    var fileLabel = nameBytes.length
      ? String.fromCharCode.apply(null, nameBytes)
      : 'save';
    savedName = fileLabel.replace(/[^a-zA-Z0-9_-]/g, '_') + '.tap';

    var startAddr = (hdr[6] << 8) | hdr[7];
    var endAddr = (hdr[4] << 8) | hdr[5];
    var dataLen = (endAddr >= startAddr) ? (endAddr - startAddr + 1) : 0;

    var out = new Uint8Array(4 + 9 + nameBytes.length + 1 + dataLen);
    var p = 0;
    out[p++] = 0x16; out[p++] = 0x16; out[p++] = 0x16; out[p++] = 0x24;
    for (var j = 0; j < 9; j++) out[p++] = hdr[j];
    for (var k = 0; k < nameBytes.length; k++) out[p++] = nameBytes[k];
    out[p++] = 0x00;
    for (var m = 0; m < dataLen; m++) {
      out[p++] = ram[(startAddr + m) & 0xffff];
    }

    savedChunks.push(out);
    return savedName;
  }

  function getSavedTapBlob() {
    if (savedChunks.length === 0) return null;
    return {
      name: savedName,
      blob: new Blob(savedChunks, { type: 'application/octet-stream' })
    };
  }

  function clearSavedTap() {
    savedChunks = [];
  }

  return {
    reset: reset,
    insert: insert,
    eject: eject,
    rewind: function () { reset(); },
    isActive: isActive,
    currentName: function () { return tapeName; },
    bytesRemaining: bytesRemaining,
    totalBytes: function () { return tapeData ? tapeData.length : 0; },
    onE4AC: onE4AC,
    onE735: onE735,
    readByte: readByte,
    csave: csave,
    getSavedTapBlob: getSavedTapBlob,
    hasSavedTap: function () { return savedChunks.length > 0; },
    clearSavedTap: clearSavedTap
  };
}
