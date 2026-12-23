/*
 * SEDORIC 3.0 Filesystem Reader & Writer
 */
'use strict';

(function (global) {
  function decodeTrackByte(tb) {
    return { side: (tb & 0x80) ? 1 : 0, track: tb & 0x7f };
  }

  function encodeTrackByte(side, track) {
    return (track & 0x7f) | (side ? 0x80 : 0);
  }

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

  function isSedoric(disk) {
    if (!disk.hasSector(0, 20, 1)) return false;
    var s1 = disk.getSector(0, 20, 1);
    return s1[0] === 0xd0 && s1[1] === 0xd0 && s1[2] === 0xd0 && s1[3] === 0xd0;
  }

  function readSedoric(disk) {
    var s1 = disk.getSector(0, 20, 1);
    var s2 = disk.getSector(0, 20, 2);

    var diskName = readAscii(s1, 9, 21);
    var initString = readAscii(s1, 30, 60);

    var tracks = s2[6] || disk.tracks || 40;
    var sectorsPerTrack = s2[7] || disk.sectorsPerTrack || 17;
    var sides = (s2[9] & 0x80) ? 2 : (disk.sides || 1);
    // Check bootable (Track 0 Sector 1 non-zero)
    var t0s1 = disk.getSector(0, 0, 1);
    var bootable = false;
    for (var bi = 0; bi < 64; bi++) {
      if (t0s1[bi] !== 0) { bootable = true; break; }
    }

    var archives = [];
    var dirTrack = 20;
    var dirSide = 0;
    var dirSec = 4;
    var visitedDir = new Set();

    while (dirTrack !== 0 && dirSec !== 0) {
      var dKey = dirSide + ':' + dirTrack + ':' + dirSec;
      if (visitedDir.has(dKey)) break;
      visitedDir.add(dKey);

      var dirBuf = disk.getSector(dirSide, dirTrack, dirSec);
      for (var off = 16; off < 256; off += 16) {
        var name = readAscii(dirBuf, off, 9);
        var ext = readAscii(dirBuf, off + 9, 3);
        var firstDescTB = dirBuf[off + 12];
        var firstDescSec = dirBuf[off + 13];
        var flags = dirBuf[off + 15];

        if (!name && !ext) continue;
        if (firstDescTB === 0 && firstDescSec === 0) continue;

        var descLoc = decodeTrackByte(firstDescTB);
        var descSide = descLoc.side;
        var descTrack = descLoc.track;
        var descSec = firstDescSec;

        var chunks = [];
        var loadAddr = 0x0501;
        var endAddr = 0x0501;
        var execAddr = 0x0000;
        var isBasic = false;
        var isExec = false;
        var firstDesc = true;
        var visitedDesc = new Set();

        while (descTrack !== 0 && descSec !== 0) {
          var dk = descSide + ':' + descTrack + ':' + descSec;
          if (visitedDesc.has(dk)) break;
          visitedDesc.add(dk);

          var desc = disk.getSector(descSide, descTrack, descSec);
          var pairStart = firstDesc ? 12 : 2;
          if (firstDesc) {
            isBasic = (desc[2] === 0x00) || ((desc[3] & 0x80) !== 0);
            isExec = ((desc[3] & 0x01) !== 0) || ((desc[3] & 0x40) !== 0 && (desc[8] !== 0 || desc[9] !== 0));
            loadAddr = desc[4] | (desc[5] << 8);
            endAddr = desc[6] | (desc[7] << 8);
            execAddr = desc[8] | (desc[9] << 8);
            firstDesc = false;
          }
          var maxPairs = Math.floor((256 - pairStart) / 2);
          for (var p = 0; p < maxPairs; p++) {
            var ptb = desc[pairStart + p * 2];
            var psec = desc[pairStart + p * 2 + 1];
            if (ptb === 0 && psec === 0) break;
            var ploc = decodeTrackByte(ptb);
            chunks.push(disk.getSector(ploc.side, ploc.track, psec));
          }
          var nextTB = desc[0];
          var nextSec = desc[1];
          if (nextTB === 0 && nextSec === 0) break;
          var nloc = decodeTrackByte(nextTB);
          descSide = nloc.side;
          descTrack = nloc.track;
          descSec = nextSec;
        }

        var rawTotal = chunks.length * 256;
        var fullBuf = new Uint8Array(rawTotal);
        for (var ci = 0; ci < chunks.length; ci++) {
          fullBuf.set(chunks[ci], ci * 256);
        }

        var exactLen = rawTotal;
        if (!(flags & 0x20) && endAddr >= loadAddr) {
          var calc = (endAddr - loadAddr + 1);
          if (calc > 0 && calc <= rawTotal) {
            exactLen = calc;
          }
        }

        archives.push({
          name: name,
          ext: ext,
          loadAddr: loadAddr,
          execAddr: execAddr,
          protected: (flags & 0x80) !== 0,
          executable: isExec || ext.toUpperCase() === 'COM',
          block: (flags & 0x20) !== 0,
          isBasic: isBasic || ext.toUpperCase() === 'BAS',
          data: fullBuf.slice(0, exactLen)
        });
      }

      if (dirBuf[0] === 0 && dirBuf[1] === 0) break;
      var nextDirLoc = decodeTrackByte(dirBuf[0]);
      dirSide = nextDirLoc.side;
      dirTrack = nextDirLoc.track;
      dirSec = dirBuf[1];
    }

    return {
      format: 'SEDORIC',
      sides: sides,
      tracks: tracks,
      sectorsPerTrack: sectorsPerTrack,
      bootable: bootable,
      diskName: diskName,
      initString: initString,
      archives: archives
    };
  }

  function writeSedoric(opts) {
    var sides = opts.sides || 2;
    var tracks = opts.tracks || 40;
    var spt = opts.sectorsPerTrack || 17;
    var disk = new global.OricDskFormats.OricDisk(sides, tracks, spt);

    var used = new Set();
    function markUsed(s, t, sec) { used.add(s + ':' + t + ':' + sec); }
    function isUsed(s, t, sec) { return used.has(s + ':' + t + ':' + sec); }

    // 1. Write boot sectors if bootable
    if (opts.bootable && global.ORIC_BOOT_ASSETS_B64 && global.ORIC_BOOT_ASSETS_B64['sedoric-boot.bin']) {
      var bootBytes = global.OricDskFormats.decodeBase64ToUint8(global.ORIC_BOOT_ASSETS_B64['sedoric-boot.bin']);
      var numBootSecs = Math.ceil(bootBytes.length / 256);
      var bSide = 0, bTrack = 0, bSec = 1;
      for (var bi = 0; bi < numBootSecs; bi++) {
        var chunk = bootBytes.subarray(bi * 256, Math.min((bi + 1) * 256, bootBytes.length));
        disk.setSector(bSide, bTrack, bSec, chunk);
        markUsed(bSide, bTrack, bSec);
        bSec++;
        if (bSec > spt) { bSec = 1; bTrack++; }
        if (bTrack >= tracks) { bTrack = 0; bSide++; }
      }
    }

    // Reserve Track 20 (catalogue)
    for (var rs = 1; rs <= spt; rs++) {
      markUsed(0, 20, rs);
    }

    // Build free sector allocator
    var freeList = [];
    for (var s = 0; s < sides; s++) {
      for (var t = 0; t < tracks; t++) {
        for (var sec = 1; sec <= spt; sec++) {
          if (!isUsed(s, t, sec)) {
            freeList.push({ side: s, track: t, sector: sec });
          }
        }
      }
    }
    var freeIdx = 0;
    function allocSector() {
      if (freeIdx >= freeList.length) {
        throw new Error('Disquette pleine : plus assez de secteurs libres.');
      }
      var loc = freeList[freeIdx++];
      markUsed(loc.side, loc.track, loc.sector);
      return loc;
    }

    // 2. Write T20 S1 (Header)
    var s1 = new Uint8Array(256);
    s1.fill(0x20);
    s1[0] = 0xd0; s1[1] = 0xd0; s1[2] = 0xd0; s1[3] = 0xd0;
    s1[4] = 0x00; s1[5] = 0x64; s1[6] = 0x00; s1[7] = 0x0a; s1[8] = 0x00;
    writeAscii(s1, 9, 21, opts.diskName || 'ORIC DISC');
    writeAscii(s1, 30, 60, opts.initString || '');
    disk.setSector(0, 20, 1, s1);

    // 3. Allocate files & descriptors
    var dirEntries = [];
    var archives = opts.archives || [];

    for (var ai = 0; ai < archives.length; ai++) {
      var arch = archives[ai];
      var data = arch.data || new Uint8Array(0);
      var numDataSecs = Math.max(1, Math.ceil(data.length / 256));
      var dataLocs = [];
      for (var di = 0; di < numDataSecs; di++) {
        var dLoc = allocSector();
        var secData = data.subarray(di * 256, Math.min((di + 1) * 256, data.length));
        disk.setSector(dLoc.side, dLoc.track, dLoc.sector, secData);
        dataLocs.push(dLoc);
      }

      // First descriptor holds 122 pairs (offset 12..255), subsequent descriptors hold 127 pairs (offset 2..255)
      var numDescs = 1;
      if (dataLocs.length > 122) {
        numDescs += Math.ceil((dataLocs.length - 122) / 127);
      }
      var descLocs = [];
      for (var k = 0; k < numDescs; k++) descLocs.push(allocSector());

      var loadAddr = arch.loadAddr & 0xffff;
      var endAddr = (loadAddr + Math.max(data.length, 1) - 1) & 0xffff;
      var execAddr = (arch.execAddr || 0) & 0xffff;
      var isBasic = arch.isBasic || (arch.ext && arch.ext.toUpperCase() === 'BAS');
      var flags = arch.protected ? 0x80 : 0x40;

      var dataCursor = 0;
      for (var k2 = 0; k2 < numDescs; k2++) {
        var desc = new Uint8Array(256);
        if (k2 + 1 < numDescs) {
          desc[0] = encodeTrackByte(descLocs[k2 + 1].side, descLocs[k2 + 1].track);
          desc[1] = descLocs[k2 + 1].sector;
        }
        var pairOff = (k2 === 0) ? 12 : 2;
        var cap = (k2 === 0) ? 122 : 127;
        if (k2 === 0) {
          desc[2] = 0xff;
          desc[3] = (isBasic ? 0x80 : 0x40) | (arch.executable ? 0x01 : 0x00);
          desc[4] = loadAddr & 0xff;
          desc[5] = (loadAddr >> 8) & 0xff;
          desc[6] = endAddr & 0xff;
          desc[7] = (endAddr >> 8) & 0xff;
          desc[8] = execAddr & 0xff;
          desc[9] = (execAddr >> 8) & 0xff;
          desc[10] = dataLocs.length & 0xff;
          desc[11] = (dataLocs.length >> 8) & 0xff;
        }

        var count = Math.min(cap, dataLocs.length - dataCursor);
        for (var p = 0; p < count; p++) {
          var dl = dataLocs[dataCursor++];
          desc[pairOff + p * 2] = encodeTrackByte(dl.side, dl.track);
          desc[pairOff + p * 2 + 1] = dl.sector;
        }
        disk.setSector(descLocs[k2].side, descLocs[k2].track, descLocs[k2].sector, desc);
      }

      dirEntries.push({
        name: arch.name || 'FILE',
        ext: arch.ext || 'BIN',
        descLoc: descLocs[0],
        totalSectors: dataLocs.length + descLocs.length,
        flags: flags
      });
    }

    // 4. Write Directory Sectors (starting at T20 S4..S17)
    var entriesPerSec = 15;
    var numDirSecs = Math.max(1, Math.ceil(dirEntries.length / entriesPerSec));
    for (var ds = 0; ds < numDirSecs; ds++) {
      var curSecNum = 4 + ds;
      if (curSecNum > spt) break;
      var dirBuf = new Uint8Array(256);
      if (ds + 1 < numDirSecs && (curSecNum + 1) <= spt) {
        dirBuf[0] = encodeTrackByte(0, 20);
        dirBuf[1] = curSecNum + 1;
      }
      var countInSec = 0;
      for (var ei = 0; ei < entriesPerSec; ei++) {
        var idx = ds * entriesPerSec + ei;
        if (idx >= dirEntries.length) break;
        countInSec++;
        var ent = dirEntries[idx];
        var eOff = 16 + ei * 16;
        writeAscii(dirBuf, eOff, 9, ent.name);
        writeAscii(dirBuf, eOff + 9, 3, ent.ext);
        dirBuf[eOff + 12] = encodeTrackByte(ent.descLoc.side, ent.descLoc.track);
        dirBuf[eOff + 13] = ent.descLoc.sector;
        dirBuf[eOff + 14] = ent.totalSectors & 0xff;
        dirBuf[eOff + 15] = ent.flags & 0xff;
      }
      dirBuf[2] = (countInSec === entriesPerSec) ? 0x00 : (16 + countInSec * 16);
      disk.setSector(0, 20, curSecNum, dirBuf);
    }

    // 5. Write T20 S2 (System sector + bitmap)
    var s2 = new Uint8Array(256);
    var freeCount = freeList.length - freeIdx;
    s2[0] = 0xff; s2[1] = 0x00;
    s2[2] = freeCount & 0xff;
    s2[3] = (freeCount >> 8) & 0xff;
    s2[4] = dirEntries.length & 0xff;
    s2[5] = (dirEntries.length >> 8) & 0xff;
    s2[6] = tracks & 0xff;
    s2[7] = spt & 0xff;
    s2[8] = numDirSecs & 0xff;
    s2[9] = (tracks & 0x7f) | (sides === 2 ? 0x80 : 0);

    // Fill bitmap (1 = free, 0 = used) starting at byte 16
    var bitIdx = 0;
    for (var bs = 0; bs < sides; bs++) {
      for (var bt = 0; bt < tracks; bt++) {
        for (var bsec = 1; bsec <= spt; bsec++) {
          var bytePos = 16 + (bitIdx >> 3);
          var bitPos = bitIdx & 7;
          if (bytePos < 256 && !isUsed(bs, bt, bsec)) {
            s2[bytePos] |= (1 << bitPos);
          }
          bitIdx++;
        }
      }
    }
    disk.setSector(0, 20, 2, s2);

    return disk;
  }

  global.SedoricFS = {
    isSedoric: isSedoric,
    read: readSedoric,
    write: writeSedoric
  };
})(window);
