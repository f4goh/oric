/*
 * JASMIN / FT-DOS Filesystem Reader & Writer
 */
'use strict';

(function (global) {
  function readAscii(buf, start, len) {
    var s = '';
    for (var i = 0; i < len; i++) {
      var c = buf[start + i] & 0x7f;
      s += (c >= 0x20 && c < 0x7f) ? String.fromCharCode(c) : ' ';
    }
    return s.replace(/\s+$/, '');
  }

  function writeAscii(buf, start, len, str) {
    var up = (str || '').toUpperCase();
    for (var i = 0; i < len; i++) {
      buf[start + i] = i < up.length ? (up.charCodeAt(i) & 0x7f) : 0x20;
    }
  }

  function isJasmin(disk) {
    // FT-DOS has Track 20 Sector 1 without SEDORIC D0 D0 D0 D0, or Track 0 Sector 1 containing FT-DOS boot
    if (!disk.hasSector(0, 20, 1)) return false;
    var s1 = disk.getSector(0, 20, 1);
    if (s1[0] === 0xd0 && s1[1] === 0xd0 && s1[2] === 0xd0 && s1[3] === 0xd0) return false;
    // Check if Track 20 Sector 1 has valid FT-DOS header or directory entries
    var t0s1 = disk.getSector(0, 0, 1);
    for (var i = 0; i < t0s1.length - 5; i++) {
      if (t0s1[i] === 0x46 && t0s1[i + 1] === 0x54 && t0s1[i + 2] === 0x44 && t0s1[i + 3] === 0x4f && t0s1[i + 4] === 0x53) {
        return true;
      }
    }
    return (s1[0] === 0x00 && s1[1] === 0x00 && s1[2] !== 0x00);
  }

  function readJasmin(disk) {
    var t0s1 = disk.getSector(0, 0, 1);
    var bootable = false;
    for (var bi = 0; bi < 64; bi++) {
      if (t0s1[bi] !== 0) { bootable = true; break; }
    }

    var archives = [];
    var dirSec = 1;
    var spt = disk.sectorsPerTrack || 17;

    while (dirSec <= spt) {
      var dirBuf = disk.getSector(0, 20, dirSec);
      var anyEntry = false;
      for (var off = 16; off < 256; off += 16) {
        var firstChar = dirBuf[off];
        if (firstChar === 0x00 || firstChar === 0xff) continue;
        var name = readAscii(dirBuf, off, 8);
        var ext = readAscii(dirBuf, off + 8, 3);
        var descTrack = dirBuf[off + 11] & 0x7f;
        var descSide = (dirBuf[off + 11] & 0x80) ? 1 : 0;
        var descSec = dirBuf[off + 12];
        var flags = dirBuf[off + 15];
        if (!name || descTrack === 0 && descSec === 0) continue;
        anyEntry = true;

        var desc = disk.getSector(descSide, descTrack, descSec);
        var loadAddr = desc[4] | (desc[5] << 8);
        var endAddr = desc[6] | (desc[7] << 8);
        var execAddr = desc[8] | (desc[9] << 8);
        var chunks = [];
        for (var p = 12; p < 255; p += 2) {
          var pt = desc[p];
          var ps = desc[p + 1];
          if (pt === 0 && ps === 0) break;
          chunks.push(disk.getSector((pt & 0x80) ? 1 : 0, pt & 0x7f, ps));
        }
        var fullBuf = new Uint8Array(chunks.length * 256);
        for (var ci = 0; ci < chunks.length; ci++) fullBuf.set(chunks[ci], ci * 256);
        var exactLen = (endAddr >= loadAddr && (endAddr - loadAddr + 1) <= fullBuf.length)
          ? (endAddr - loadAddr + 1) : fullBuf.length;

        archives.push({
          name: name,
          ext: ext,
          loadAddr: loadAddr,
          execAddr: execAddr,
          protected: (flags & 0x80) !== 0,
          executable: (flags & 0x40) !== 0,
          block: (flags & 0x20) !== 0,
          isBasic: ext.toUpperCase() === 'BAS',
          data: fullBuf.slice(0, exactLen)
        });
      }
      if (!anyEntry && dirSec > 1) break;
      dirSec++;
    }

    return {
      format: 'JASMIN',
      sides: disk.sides,
      tracks: disk.tracks,
      sectorsPerTrack: spt,
      bootable: bootable,
      diskName: 'JASMIN',
      initString: '',
      archives: archives
    };
  }

  function writeJasmin(opts) {
    var sides = opts.sides || 2;
    var tracks = opts.tracks || 40;
    var spt = opts.sectorsPerTrack || 17;
    var disk = new global.OricDskFormats.OricDisk(sides, tracks, spt);

    var used = new Set();
    function markUsed(s, t, sec) { used.add(s + ':' + t + ':' + sec); }
    function isUsed(s, t, sec) { return used.has(s + ':' + t + ':' + sec); }

    // 1. Write Jasmin boot (patched or unpatched)
    if (opts.bootable && global.ORIC_BOOT_ASSETS_B64) {
      var bootKey = opts.jasminPatched ? 'jasmin-boot.bin' : 'jasmin-boot-unpatched.bin';
      var b64 = global.ORIC_BOOT_ASSETS_B64[bootKey];
      if (b64) {
        var bootBytes = global.OricDskFormats.decodeBase64ToUint8(b64).slice();
        // Apply Jasmin boot colors if patched and selected (0..7)
        if (opts.jasminPatched) {
          if (opts.bootPaper >= 0 && opts.bootPaper <= 7) {
            // Standard Jasmin boot paper/ink patch offsets if applicable
            bootBytes[0x1f0] = opts.bootPaper & 7;
          }
          if (opts.bootInk >= 0 && opts.bootInk <= 7) {
            bootBytes[0x1f1] = opts.bootInk & 7;
          }
        }
        var numBootSecs = Math.ceil(bootBytes.length / 256);
        var bSide = 0, bTrack = 0, bSec = 1;
        for (var bi = 0; bi < numBootSecs; bi++) {
          disk.setSector(bSide, bTrack, bSec, bootBytes.subarray(bi * 256, Math.min((bi + 1) * 256, bootBytes.length)));
          markUsed(bSide, bTrack, bSec);
          bSec++;
          if (bSec > spt) { bSec = 1; bTrack++; }
        }
      }
    }

    // Reserve Track 20
    for (var rs = 1; rs <= spt; rs++) markUsed(0, 20, rs);

    var freeList = [];
    for (var s = 0; s < sides; s++) {
      for (var t = 0; t < tracks; t++) {
        for (var sec = 1; sec <= spt; sec++) {
          if (!isUsed(s, t, sec)) freeList.push({ side: s, track: t, sector: sec });
        }
      }
    }
    var freeIdx = 0;
    function allocSector() {
      if (freeIdx >= freeList.length) throw new Error('Disquette pleine.');
      var loc = freeList[freeIdx++];
      markUsed(loc.side, loc.track, loc.sector);
      return loc;
    }

    // 2. Write files
    var dirEntries = [];
    var archives = opts.archives || [];
    for (var ai = 0; ai < archives.length; ai++) {
      var arch = archives[ai];
      var data = arch.data || new Uint8Array(0);
      var numDataSecs = Math.max(1, Math.ceil(data.length / 256));
      var dataLocs = [];
      for (var di = 0; di < numDataSecs; di++) {
        var dl = allocSector();
        disk.setSector(dl.side, dl.track, dl.sector, data.subarray(di * 256, Math.min((di + 1) * 256, data.length)));
        dataLocs.push(dl);
      }
      var descLoc = allocSector();
      var desc = new Uint8Array(256);
      var loadAddr = arch.loadAddr & 0xffff;
      var endAddr = (loadAddr + Math.max(data.length, 1) - 1) & 0xffff;
      var execAddr = (arch.execAddr || 0) & 0xffff;
      desc[2] = (arch.isBasic || (arch.ext && arch.ext.toUpperCase() === 'BAS')) ? 0x00 : 0xff;
      desc[4] = loadAddr & 0xff; desc[5] = (loadAddr >> 8) & 0xff;
      desc[6] = endAddr & 0xff; desc[7] = (endAddr >> 8) & 0xff;
      desc[8] = execAddr & 0xff; desc[9] = (execAddr >> 8) & 0xff;
      desc[10] = dataLocs.length & 0xff;
      desc[11] = (dataLocs.length >> 8) & 0xff;
      for (var p = 0; p < Math.min(dataLocs.length, 122); p++) {
        desc[12 + p * 2] = (dataLocs[p].track & 0x7f) | (dataLocs[p].side ? 0x80 : 0);
        desc[12 + p * 2 + 1] = dataLocs[p].sector;
      }
      disk.setSector(descLoc.side, descLoc.track, descLoc.sector, desc);

      dirEntries.push({
        name: (arch.name || 'FILE').slice(0, 8),
        ext: (arch.ext || 'BIN').slice(0, 3),
        descLoc: descLoc,
        totalSectors: dataLocs.length + 1,
        flags: (arch.protected ? 0x80 : 0) | (arch.executable ? 0x40 : 0) | (arch.block ? 0x20 : 0)
      });
    }

    // 3. Write FT-DOS directory on T20
    var entriesPerSec = 15;
    var numDirSecs = Math.max(1, Math.ceil(dirEntries.length / entriesPerSec));
    for (var ds = 0; ds < numDirSecs; ds++) {
      var curSec = 1 + ds;
      if (curSec > spt) break;
      var dirBuf = new Uint8Array(256);
      dirBuf[2] = dirEntries.length & 0xff;
      // Handle !START "X" / !UNSTART marker in T20 S1
      if (ds === 0 && opts.initString) {
        var mStart = opts.initString.trim().match(/^!START\s+"?([A-Za-z])(?:\.BAS)?"?/i);
        if (mStart) {
          dirBuf[3] = mStart[1].toUpperCase().charCodeAt(0);
        }
      }
      for (var ei = 0; ei < entriesPerSec; ei++) {
        var idx = ds * entriesPerSec + ei;
        if (idx >= dirEntries.length) break;
        var ent = dirEntries[idx];
        var eOff = 16 + ei * 16;
        writeAscii(dirBuf, eOff, 8, ent.name);
        writeAscii(dirBuf, eOff + 8, 3, ent.ext);
        dirBuf[eOff + 11] = (ent.descLoc.track & 0x7f) | (ent.descLoc.side ? 0x80 : 0);
        dirBuf[eOff + 12] = ent.descLoc.sector;
        dirBuf[eOff + 14] = ent.totalSectors & 0xff;
        dirBuf[eOff + 15] = ent.flags & 0xff;
      }
      disk.setSector(0, 20, curSec, dirBuf);
    }

    return disk;
  }

  global.JasminFS = {
    isJasmin: isJasmin,
    read: readJasmin,
    write: writeJasmin
  };
})(window);
