/*
 * Oric DSK / MFM_DISK / ORICDISK / TAP / CRC16-CCITT Utilities
 */
'use strict';

(function (global) {
  function crc16ccitt(bytes, start, len) {
    var crc = 0xffff;
    for (var i = start; i < start + len; i++) {
      crc ^= (bytes[i] & 0xff) << 8;
      for (var b = 0; b < 8; b++) {
        if (crc & 0x8000) crc = ((crc << 1) ^ 0x1021) & 0xffff;
        else crc = (crc << 1) & 0xffff;
      }
    }
    return crc;
  }

  function decodeBase64ToUint8(b64) {
    var bin = atob(b64);
    var arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  }

  function readU32LE(buf, off) {
    return (buf[off] | (buf[off + 1] << 8) | (buf[off + 2] << 16) | (buf[off + 3] << 24)) >>> 0;
  }

  function writeU32LE(buf, off, val) {
    buf[off] = val & 0xff;
    buf[off + 1] = (val >>> 8) & 0xff;
    buf[off + 2] = (val >>> 16) & 0xff;
    buf[off + 3] = (val >>> 24) & 0xff;
  }

  /**
   * Represents an in-memory Oric floppy disk with tracks/sides/sectors (256B sectors).
   */
  function OricDisk(sides, tracks, sectorsPerTrack) {
    this.sides = sides || 2;
    this.tracks = tracks || 40;
    this.sectorsPerTrack = sectorsPerTrack || 17;
    this.sectorSize = 256;
    this.sectors = new Map(); // key: "s:t:sec" -> Uint8Array(256)
  }

  OricDisk.prototype.key = function (side, track, sector) {
    return side + ':' + track + ':' + sector;
  };

  OricDisk.prototype.getSector = function (side, track, sector) {
    var sec = this.sectors.get(this.key(side, track, sector));
    if (!sec) {
      sec = new Uint8Array(this.sectorSize);
      this.sectors.set(this.key(side, track, sector), sec);
    }
    return sec;
  };

  OricDisk.prototype.hasSector = function (side, track, sector) {
    return this.sectors.has(this.key(side, track, sector));
  };

  OricDisk.prototype.setSector = function (side, track, sector, data) {
    var copy = new Uint8Array(this.sectorSize);
    copy.set(data.subarray(0, Math.min(data.length, this.sectorSize)));
    this.sectors.set(this.key(side, track, sector), copy);
  };

  /**
   * Parse MFM_DISK or Plain/ORICDISK image into OricDisk.
   */
  function parseDsk(uint8) {
    if (uint8.length < 256) {
      throw new Error('Fichier DSK trop court.');
    }
    var sig = String.fromCharCode.apply(null, uint8.subarray(0, 8));
    if (sig === 'MFM_DISK') {
      return parseMfmDsk(uint8);
    }
    if (sig === 'ORICDISK') {
      return parsePlainDsk(uint8, 256);
    }
    // Raw sector dump fallback
    if (uint8.length % 256 === 0) {
      return parsePlainDsk(uint8, 0);
    }
    throw new Error('Format DSK non reconnu (signature: ' + sig + ').');
  }

  function parseMfmDsk(uint8) {
    var sides = readU32LE(uint8, 8) || 1;
    var tracks = readU32LE(uint8, 12) || 40;
    var geom = readU32LE(uint8, 16);
    var trackLen = 6400;
    var dataLen = uint8.length - 256;
    if (sides * tracks > 0) {
      var est = Math.floor(dataLen / (sides * tracks));
      if (est >= 6000 && est <= 6600 && (dataLen % (sides * tracks) === 0)) {
        trackLen = est;
      }
    }

    var disk = new OricDisk(sides, tracks, 17);
    var maxSec = 17;
    var numRawTracks = Math.floor(dataLen / trackLen);

    for (var rawIdx = 0; rawIdx < numRawTracks; rawIdx++) {
      var off = 256 + rawIdx * trackLen;
      var trk = uint8.subarray(off, off + trackLen);
      var i = 0;
      while (i < trk.length - 8) {
        // IDAM: 0xA1 0xA1 0xA1 0xFE
        if (trk[i] === 0xa1 && trk[i + 1] === 0xa1 && trk[i + 2] === 0xa1 && trk[i + 3] === 0xfe) {
          var t = trk[i + 4];
          var s = trk[i + 5];
          var sec = trk[i + 6];
          var szCode = trk[i + 7];
          var secBytes = 128 << (szCode & 3);
          // Search for DAM (0xA1 0xA1 0xA1 0xFB or 0xF8) within next 64 bytes
          var damPos = -1;
          var searchEnd = Math.min(trk.length - 4, i + 64);
          for (var j = i + 8; j < searchEnd; j++) {
            if (trk[j] === 0xa1 && trk[j + 1] === 0xa1 && trk[j + 2] === 0xa1 &&
                (trk[j + 3] === 0xfb || trk[j + 3] === 0xf8)) {
              damPos = j + 4;
              break;
            }
          }
          if (damPos !== -1 && damPos + secBytes <= trk.length) {
            if (secBytes === 256 && sec >= 1 && sec <= 24) {
              var sideVal = (sides === 1) ? 0 : (s & 1);
              disk.setSector(sideVal, t, sec, trk.subarray(damPos, damPos + 256));
              if (sec > maxSec) maxSec = sec;
              if (t + 1 > disk.tracks) disk.tracks = t + 1;
            }
            i = damPos + secBytes;
            continue;
          }
        }
        i++;
      }
    }
    disk.sectorsPerTrack = maxSec;
    return disk;
  }

  function parsePlainDsk(uint8, offset) {
    var payload = uint8.subarray(offset);
    var totalSectors = Math.floor(payload.length / 256);
    var sectorsPerTrack = 17;
    var sides = 2;
    var tracks = 40;

    if (offset === 256) {
      sides = readU32LE(uint8, 8) || 1;
      tracks = readU32LE(uint8, 12) || 40;
      sectorsPerTrack = readU32LE(uint8, 16) || 17;
    } else {
      if (totalSectors % (2 * 17) === 0) {
        sides = 2; sectorsPerTrack = 17; tracks = totalSectors / 34;
      } else if (totalSectors % 17 === 0) {
        sides = 1; sectorsPerTrack = 17; tracks = totalSectors / 17;
      } else if (totalSectors % (2 * 18) === 0) {
        sides = 2; sectorsPerTrack = 18; tracks = totalSectors / 36;
      } else {
        sides = 1; sectorsPerTrack = 17; tracks = Math.ceil(totalSectors / 17);
      }
    }

    var disk = new OricDisk(sides, tracks, sectorsPerTrack);
    var idx = 0;
    for (var s = 0; s < sides; s++) {
      for (var t = 0; t < tracks; t++) {
        for (var sec = 1; sec <= sectorsPerTrack; sec++) {
          if ((idx + 1) * 256 <= payload.length) {
            disk.setSector(s, t, sec, payload.subarray(idx * 256, (idx + 1) * 256));
          }
          idx++;
        }
      }
    }
    return disk;
  }

  /**
   * Serialize OricDisk to MFM_DISK (6400 bytes/track).
   */
  function buildMfmDsk(disk) {
    var trackLen = 6400;
    var sides = disk.sides || 1;
    var tracks = disk.tracks || 40;
    var spt = disk.sectorsPerTrack || 17;
    var totalLen = 256 + sides * tracks * trackLen;
    var out = new Uint8Array(totalLen);

    // 256-byte MFM_DISK header
    var sig = 'MFM_DISK';
    for (var i = 0; i < 8; i++) out[i] = sig.charCodeAt(i);
    writeU32LE(out, 8, sides);
    writeU32LE(out, 12, tracks);
    writeU32LE(out, 16, 1); // geometry type 1

    // Build tracks in side-major order: side 0 tracks 0..N-1, then side 1 tracks 0..N-1
    var rawIdx = 0;
    for (var side = 0; side < sides; side++) {
      for (var track = 0; track < tracks; track++) {
        var tOff = 256 + rawIdx * trackLen;
        var trk = out.subarray(tOff, tOff + trackLen);
        trk.fill(0x4e);
        var p = 40; // GAP4a

        for (var sec = 1; sec <= spt; sec++) {
          if (p + 340 >= trackLen) break;
          // Sync 12x 0x00
          for (var z = 0; z < 12; z++) trk[p++] = 0x00;
          // IDAM: 0xA1 0xA1 0xA1 0xFE
          var idCrcStart = p;
          trk[p++] = 0xa1; trk[p++] = 0xa1; trk[p++] = 0xa1; trk[p++] = 0xfe;
          trk[p++] = track & 0xff;
          trk[p++] = side & 0xff;
          trk[p++] = sec & 0xff;
          trk[p++] = 0x01; // 256 bytes
          var idCrc = crc16ccitt(trk, idCrcStart, 8);
          trk[p++] = (idCrc >> 8) & 0xff;
          trk[p++] = idCrc & 0xff;

          // GAP2: 22x 0x4E + 12x 0x00
          for (var g2 = 0; g2 < 22; g2++) trk[p++] = 0x4e;
          for (var z2 = 0; z2 < 12; z2++) trk[p++] = 0x00;

          // DAM: 0xA1 0xA1 0xA1 0xFB
          var damCrcStart = p;
          trk[p++] = 0xa1; trk[p++] = 0xa1; trk[p++] = 0xa1; trk[p++] = 0xfb;
          var secData = disk.getSector(side, track, sec);
          trk.set(secData, p);
          p += 256;
          var damCrc = crc16ccitt(trk, damCrcStart, 260);
          trk[p++] = (damCrc >> 8) & 0xff;
          trk[p++] = damCrc & 0xff;

          // GAP3
          for (var g3 = 0; g3 < 24; g3++) trk[p++] = 0x4e;
        }
        rawIdx++;
      }
    }
    return out;
  }

  /**
   * Parse an Oric .TAP file (may contain one or more entries) into Archive objects.
   */
  function parseTap(uint8, fallbackName) {
    var archives = [];
    var i = 0;
    var count = 0;
    while (i < uint8.length) {
      // Skip 0x16 sync bytes
      while (i < uint8.length && uint8[i] === 0x16) i++;
      if (i >= uint8.length) break;
      if (uint8[i] !== 0x24) {
        i++;
        continue;
      }
      i++; // skip 0x24
      if (i + 9 > uint8.length) break;
      // 9-byte TAP header: [0..1]=0, [2]=type (0x00=BASIC, 0x80=MC), [3]=auto (0x00=no, 0xC7/0x80=auto),
      // [4]=endHi, [5]=endLo, [6]=startHi, [7]=startLo, [8]=0
      var type = uint8[i + 2];
      var autoFlag = uint8[i + 3];
      var endAddr = (uint8[i + 4] << 8) | uint8[i + 5];
      var startAddr = (uint8[i + 6] << 8) | uint8[i + 7];
      i += 9;
      var nameChars = [];
      while (i < uint8.length && uint8[i] !== 0x00) {
        nameChars.push(String.fromCharCode(uint8[i] & 0x7f));
        i++;
      }
      if (i < uint8.length && uint8[i] === 0x00) i++; // skip null

      var dataLen = (endAddr >= startAddr) ? (endAddr - startAddr + 1) : 0;
      if (i + dataLen > uint8.length) dataLen = uint8.length - i;
      var payload = uint8.slice(i, i + dataLen);
      i += dataLen;

      count++;
      var rawName = nameChars.join('').trim() || (fallbackName ? fallbackName.replace(/\.[^.]+$/, '') : ('NONAME' + String(count - 1).padStart(3, '0')));
      var cleanName = rawName.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 9) || ('NONAME' + String(count - 1).padStart(3, '0'));
      var isBasic = (type === 0x00);
      var isExec = (autoFlag !== 0);
      var ext = isExec ? 'COM' : (isBasic ? 'BAS' : 'BIN');
      archives.push({
        name: cleanName,
        ext: ext,
        loadAddr: startAddr,
        execAddr: isExec ? startAddr : 0x0000,
        protected: false,
        executable: isExec,
        block: !isBasic,
        isBasic: isBasic,
        data: payload
      });
    }
    return archives;
  }

  /**
   * Build an Oric .TAP file from a single Archive.
   */
  function buildTap(archive) {
    var data = archive.data || new Uint8Array(0);
    var startAddr = archive.loadAddr & 0xffff;
    var endAddr = (startAddr + Math.max(data.length, 1) - 1) & 0xffff;
    var isBasic = archive.isBasic || (archive.ext && archive.ext.toUpperCase() === 'BAS');
    var nameStr = ((archive.name || 'PROG') + (archive.ext ? ('.' + archive.ext) : '')).toUpperCase().slice(0, 16);
    var nameBytes = [];
    for (var i = 0; i < nameStr.length; i++) nameBytes.push(nameStr.charCodeAt(i) & 0x7f);
    nameBytes.push(0x00);

    var header = [
      0x16, 0x16, 0x16, 0x24,
      0x00, 0x00,
      isBasic ? 0x00 : 0x80,
      archive.executable ? 0xc7 : 0x00,
      (endAddr >> 8) & 0xff, endAddr & 0xff,
      (startAddr >> 8) & 0xff, startAddr & 0xff,
      0x00
    ];
    var out = new Uint8Array(header.length + nameBytes.length + data.length);
    out.set(header, 0);
    out.set(nameBytes, header.length);
    out.set(data, header.length + nameBytes.length);
    return out;
  }

  global.OricDskFormats = {
    OricDisk: OricDisk,
    parseDsk: parseDsk,
    buildMfmDsk: buildMfmDsk,
    parseTap: parseTap,
    buildTap: buildTap,
    decodeBase64ToUint8: decodeBase64ToUint8,
    crc16ccitt: crc16ccitt
  };
})(window);
