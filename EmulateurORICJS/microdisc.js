/*
 * Oric Microdisc Controller (WD1793 FDC + MFM_DISK .DSK)
 * Ported from microdisc.c (Oricutron / oric-emu-dsk)
 */
'use strict';

function MicrodiscController() {
  var HEADER_SIZE = 256;
  var TRACK_SIZE = 6400;
  var MAX_DRIVES = 2;

  var MDSF_INTRQ  = 0x80;
  var MDSF_INTENA = 0x01;
  var MDSF_ROMDIS = 0x02;
  var MDSF_SIDE   = 0x10;
  var MDSF_DRIVE  = 0x60;
  var MDSF_EPROM  = 0x80;
  var MF_DRQ      = 0x80;

  var WSF_NOTREADY = 0x80;
  var WSF_RNF      = 0x10;
  var WSF_CRCE     = 0x08;
  var WSF_DRQ      = 0x02;
  var WSF_BUSY     = 0x01;
  var WSFI_HEADL   = 0x20;
  var WSFI_TRK0    = 0x04;
  var WSFR_RECTYP  = 0x20;

  var COP_NUFFINK            = 0;
  var COP_READ_SECTOR        = 1;
  var COP_READ_SECTORS       = 2;
  var COP_WRITE_SECTOR       = 3;
  var COP_WRITE_SECTORS      = 4;
  var COP_READ_TRACK         = 5;
  var COP_WRITE_TRACK        = 6;
  var COP_READ_ADDRESS       = 7;
  var COP_READ_SECTOR_FUDGE  = 8;
  var COP_READ_SECTORS_FUDGE = 9;

  var disks = [createEmptyDisk(), createEmptyDisk()];

  var md = {
    enabled: false,
    status: 0,
    intrq: 0,
    drq: 0,
    romdis: true,
    diskrom: true,
    irqLine: false
  };

  var wd = {
    rStatus: 0,
    rTrack: 0,
    rSector: 0,
    rData: 0,
    cDrive: 0,
    cSide: 0,
    cTrack: 0,
    cSector: 0,
    lastStepIn: false,
    currentop: COP_NUFFINK,
    currsector: null,
    currseclen: 256,
    curroffs: 0,
    crc: 0,
    sectype: 0,
    delayedint: 0,
    delayeddrq: 0,
    distatus: -1,
    ddstatus: -1
  };

  function createEmptyDisk() {
    return {
      mounted: false,
      modified: false,
      filename: '',
      data: null, // Uint8Array full DSK file
      numsides: 0,
      numtracks: 0,
      geometry: 0,
      cachedTrack: -1,
      cachedSide: -1,
      sectors: [] // { idOff, dataOff } relative to data
    };
  }

  function calcCRC(crc, value) {
    crc ^= (value << 8);
    for (var i = 0; i < 8; i++) {
      if (crc & 0x8000) crc = ((crc << 1) ^ 0x1021) & 0xffff;
      else crc = (crc << 1) & 0xffff;
    }
    return crc;
  }

  function activeDisk() {
    if (wd.cDrive >= MAX_DRIVES) return null;
    var d = disks[wd.cDrive];
    return d.mounted ? d : null;
  }

  function trackOffset(dimg, side, track) {
    if (!dimg || !dimg.mounted || side >= dimg.numsides || track >= dimg.numtracks) return -1;
    var off = HEADER_SIZE + (side * dimg.numtracks + track) * TRACK_SIZE;
    if (off + TRACK_SIZE > dimg.data.length) return -1;
    return off;
  }

  function cacheTrack(dimg, track, side) {
    if (!dimg || !dimg.mounted) return;
    if (dimg.cachedTrack === track && dimg.cachedSide === side) return;
    dimg.sectors = [];
    dimg.cachedTrack = -1;
    dimg.cachedSide = -1;

    var base = trackOffset(dimg, side, track);
    if (base < 0) return;

    var data = dimg.data;
    var ptr = base;
    var eot = base + TRACK_SIZE;

    while (ptr < eot && dimg.sectors.length < 32) {
      while (ptr + 3 < eot && !(data[ptr] === 0xa1 && data[ptr + 1] === 0xa1 && data[ptr + 2] === 0xa1 && data[ptr + 3] === 0xfe)) {
        ptr++;
      }
      ptr += 3;
      if (ptr + 7 >= eot) break;
      var idOff = ptr;
      var n = data[idOff + 4];
      ptr += 7;
      while (ptr < eot && data[ptr] !== 0xfb && data[ptr] !== 0xf8) ptr++;
      if (ptr >= eot) break;
      var dataOff = ptr;
      dimg.sectors.push({ idOff: idOff, dataOff: dataOff });
      var secbytes = (n <= 7) ? (1 << (n + 7)) : 6400;
      ptr += secbytes + 3;
    }
    dimg.cachedTrack = track;
    dimg.cachedSide = side;
  }

  function findSector(secNum) {
    var dimg = activeDisk();
    if (!dimg) return null;
    cacheTrack(dimg, wd.cTrack, wd.cSide);
    for (var i = 0; i < dimg.sectors.length; i++) {
      var s = dimg.sectors[i];
      if (dimg.data[s.idOff + 3] === secNum) return s;
    }
    return null;
  }

  function mdSetDrq() { md.drq = 0; }
  function mdClrDrq() { md.drq = MF_DRQ; }
  function mdSetIntrq() {
    md.intrq = 0;
    if (md.status & MDSF_INTENA) md.irqLine = true;
  }
  function mdClrIntrq() {
    md.intrq = MDSF_INTRQ;
    md.irqLine = false;
  }

  function seekTrack(track, dofudge) {
    var dimg = activeDisk();
    if (!dimg) {
      if (dofudge) {
        wd.cTrack = 0;
        wd.rTrack = 0;
        wd.rStatus &= ~WSF_BUSY;
        wd.rStatus |= WSFI_TRK0;
        mdSetIntrq();
      }
      return;
    }
    if (track >= dimg.numtracks) track = dimg.numtracks - 1;
    wd.cTrack = track;
    wd.rTrack = track;
    cacheTrack(dimg, wd.cTrack, wd.cSide);
    wd.rStatus &= ~WSF_BUSY;
    if (wd.cTrack === 0) wd.rStatus |= WSFI_TRK0;
    else wd.rStatus &= ~WSFI_TRK0;
    mdSetIntrq();
  }

  function startReadSector(cmdByte, allowFudge) {
    var dimg = activeDisk();
    if (!dimg) {
      if (allowFudge) {
        wd.rStatus = WSF_BUSY | WSF_DRQ;
        mdSetDrq();
        wd.currentop = (cmdByte & 0x10) ? COP_READ_SECTORS_FUDGE : COP_READ_SECTOR_FUDGE;
        return;
      }
      wd.rStatus = WSF_NOTREADY | WSF_RNF;
      mdSetIntrq();
      return;
    }
    wd.rStatus = WSF_BUSY;
    wd.currsector = findSector(wd.rSector);
    wd.curroffs = 0;
    wd.crc = 0xe295;
    if (!wd.currsector) {
      wd.rStatus = WSF_RNF;
      mdSetIntrq();
      return;
    }
    var n = dimg.data[wd.currsector.idOff + 4];
    wd.currseclen = (n <= 5) ? (1 << (n + 7)) : 256;
    wd.currentop = (cmdByte & 0x10) ? COP_READ_SECTORS : COP_READ_SECTOR;
    wd.delayeddrq = 64;
  }

  function wdReadReg(reg) {
    switch (reg) {
      case 0:
        mdClrIntrq();
        return wd.rStatus;
      case 1:
        return wd.rTrack;
      case 2:
        return wd.rSector;
      case 3: {
        var dimg = activeDisk();
        switch (wd.currentop) {
          case COP_READ_SECTOR_FUDGE:
          case COP_READ_SECTORS_FUDGE:
            return 0;
          case COP_READ_SECTOR:
          case COP_READ_SECTORS:
            if (!wd.currsector || !dimg) {
              wd.rStatus = (wd.rStatus & ~WSF_DRQ) | WSF_RNF;
              mdClrDrq();
              wd.currentop = COP_NUFFINK;
              break;
            }
            if (wd.curroffs === 0) {
              wd.sectype = (dimg.data[wd.currsector.dataOff + wd.curroffs++] === 0xf8) ? WSFR_RECTYP : 0;
            }
            wd.rData = dimg.data[wd.currsector.dataOff + wd.curroffs++];
            wd.crc = calcCRC(wd.crc, wd.rData);
            wd.rStatus &= ~WSF_DRQ;
            mdClrDrq();

            if (wd.curroffs > wd.currseclen) {
              if (wd.currentop === COP_READ_SECTORS) {
                wd.rSector++;
                wd.curroffs = 0;
                wd.currsector = findSector(wd.rSector);
                wd.crc = 0xe295;
                if (!wd.currsector) {
                  wd.delayedint = 20;
                  wd.distatus = wd.sectype;
                  wd.currentop = COP_NUFFINK;
                  break;
                }
                var n2 = dimg.data[wd.currsector.idOff + 4];
                wd.currseclen = (n2 <= 5) ? (1 << (n2 + 7)) : 256;
                wd.delayeddrq = 120;
                break;
              }
              wd.delayedint = 32;
              wd.distatus = wd.sectype;
              wd.currentop = COP_NUFFINK;
            } else {
              wd.delayeddrq = 32;
            }
            break;

          case COP_READ_TRACK: {
            var base = trackOffset(dimg, wd.cSide, wd.cTrack);
            if (base < 0 || wd.curroffs >= TRACK_SIZE) {
              wd.delayedint = 20;
              wd.distatus = 0;
              wd.currentop = COP_NUFFINK;
              wd.rStatus &= ~WSF_DRQ;
              mdClrDrq();
              break;
            }
            wd.rData = dimg.data[base + wd.curroffs++];
            wd.rStatus &= ~WSF_DRQ;
            mdClrDrq();
            if (wd.curroffs >= TRACK_SIZE) {
              wd.delayedint = 20;
              wd.distatus = 0;
              wd.currentop = COP_NUFFINK;
            } else {
              wd.delayeddrq = 32;
            }
            break;
          }

          case COP_READ_ADDRESS:
            if (!wd.currsector || !dimg) {
              wd.rStatus &= ~WSF_DRQ;
              mdClrDrq();
              wd.currentop = COP_NUFFINK;
              break;
            }
            if (wd.curroffs === 0) {
              wd.rSector = dimg.data[wd.currsector.idOff + 1];
            }
            wd.rData = dimg.data[wd.currsector.idOff + (++wd.curroffs)];
            wd.rStatus &= ~WSF_DRQ;
            mdClrDrq();
            if (wd.curroffs >= 6) {
              wd.delayedint = 20;
              wd.distatus = 0;
              wd.currentop = COP_NUFFINK;
            } else {
              wd.delayeddrq = 32;
            }
            break;
        }
        return wd.rData;
      }
    }
    return 0;
  }

  function wdWriteReg(reg, data, cpuOpPC) {
    data &= 0xff;
    switch (reg) {
      case 0:
        mdClrIntrq();
        switch (data & 0xe0) {
          case 0x00:
            wd.rStatus = WSF_BUSY | ((data & 0x08) ? WSFI_HEADL : 0);
            if ((data & 0x10) === 0) { // Restore
              seekTrack(0, cpuOpPC === 0xe3a1);
            } else { // Seek
              seekTrack(wd.rData, false);
            }
            wd.currentop = COP_NUFFINK;
            break;
          case 0x20: // Step
            wd.rStatus = WSF_BUSY | ((data & 0x08) ? WSFI_HEADL : 0);
            seekTrack(wd.lastStepIn ? wd.cTrack + 1 : Math.max(0, wd.cTrack - 1), false);
            wd.currentop = COP_NUFFINK;
            break;
          case 0x40: // Step-In
            wd.rStatus = WSF_BUSY | ((data & 0x08) ? WSFI_HEADL : 0);
            wd.lastStepIn = true;
            seekTrack(wd.cTrack + 1, false);
            wd.currentop = COP_NUFFINK;
            break;
          case 0x60: // Step-Out
            wd.rStatus = WSF_BUSY | ((data & 0x08) ? WSFI_HEADL : 0);
            wd.lastStepIn = false;
            seekTrack(Math.max(0, wd.cTrack - 1), false);
            wd.currentop = COP_NUFFINK;
            break;
          case 0x80: // Read Sector(s)
            startReadSector(data, cpuOpPC === 0xe3a1);
            break;
          case 0xa0: { // Write Sector(s)
            var dimg = activeDisk();
            if (!dimg) {
              wd.rStatus = WSF_NOTREADY | WSF_RNF;
              mdSetIntrq();
              break;
            }
            wd.rStatus = WSF_BUSY;
            wd.currsector = findSector(wd.rSector);
            wd.curroffs = 0;
            wd.crc = 0xe295;
            if (!wd.currsector) {
              wd.rStatus = WSF_RNF;
              mdSetIntrq();
              break;
            }
            var n = dimg.data[wd.currsector.idOff + 4];
            wd.currseclen = (n <= 5) ? (1 << (n + 7)) : 256;
            wd.sectype = (data & 0x01) ? 0xf8 : 0xfb;
            wd.currentop = (data & 0x10) ? COP_WRITE_SECTORS : COP_WRITE_SECTOR;
            wd.delayeddrq = 64;
            break;
          }
          case 0xc0: // Read Address
            if ((data & 0x08) === 0) {
              var d2 = activeDisk();
              if (!d2) { wd.rStatus = WSF_NOTREADY; mdSetIntrq(); break; }
              cacheTrack(d2, wd.cTrack, wd.cSide);
              wd.currsector = d2.sectors[0] || null;
              wd.curroffs = 0;
              wd.currentop = COP_READ_ADDRESS;
              wd.rStatus = WSF_BUSY;
              wd.delayeddrq = 64;
            }
            break;
          case 0xe0:
            if (data === 0xd0 || (data & 0xf0) === 0xd0) { // Force Interrupt
              wd.currentop = COP_NUFFINK;
              wd.rStatus = 0;
              mdClrDrq();
              if (data & 0x0f) mdSetIntrq();
            } else if ((data & 0xf0) === 0xe0) { // Read Track
              var d3 = activeDisk();
              if (!d3) { wd.rStatus = WSF_NOTREADY; mdSetIntrq(); break; }
              wd.curroffs = 0;
              wd.currentop = COP_READ_TRACK;
              wd.rStatus = WSF_BUSY;
              wd.delayeddrq = 64;
            } else if ((data & 0xf0) === 0xf0) { // Write Track
              var d4 = activeDisk();
              if (!d4) { wd.rStatus = WSF_NOTREADY; mdSetIntrq(); break; }
              wd.curroffs = 0;
              wd.crc = 0xffff;
              wd.currentop = COP_WRITE_TRACK;
              wd.rStatus = WSF_BUSY;
              wd.delayeddrq = 64;
            }
            break;
        }
        break;
      case 1:
        wd.rTrack = data;
        break;
      case 2:
        wd.rSector = data;
        break;
      case 3: {
        wd.rData = data;
        var dimgW = activeDisk();
        if (!dimgW) break;
        if (wd.currentop === COP_WRITE_SECTOR || wd.currentop === COP_WRITE_SECTORS) {
          if (!wd.currsector) {
            wd.rStatus = (wd.rStatus & ~WSF_DRQ) | WSF_RNF;
            mdClrDrq();
            wd.currentop = COP_NUFFINK;
            break;
          }
          if (wd.curroffs === 0) {
            dimgW.data[wd.currsector.dataOff + wd.curroffs++] = wd.sectype;
          }
          dimgW.data[wd.currsector.dataOff + wd.curroffs++] = data;
          wd.crc = calcCRC(wd.crc, data);
          dimgW.modified = true;
          wd.rStatus &= ~WSF_DRQ;
          mdClrDrq();

          if (wd.curroffs > wd.currseclen) {
            dimgW.data[wd.currsector.dataOff + wd.curroffs++] = (wd.crc >> 8) & 0xff;
            dimgW.data[wd.currsector.dataOff + wd.curroffs++] = wd.crc & 0xff;
            if (wd.currentop === COP_WRITE_SECTORS) {
              wd.rSector++;
              wd.curroffs = 0;
              wd.currsector = findSector(wd.rSector);
              wd.crc = 0xe295;
              if (!wd.currsector) {
                wd.delayedint = 20;
                wd.distatus = 0;
                wd.currentop = COP_NUFFINK;
                break;
              }
              var nw = dimgW.data[wd.currsector.idOff + 4];
              wd.currseclen = (nw <= 5) ? (1 << (nw + 7)) : 256;
              wd.delayeddrq = 120;
              break;
            }
            wd.delayedint = 32;
            wd.distatus = 0;
            wd.currentop = COP_NUFFINK;
          } else {
            wd.delayeddrq = 32;
          }
        } else if (wd.currentop === COP_WRITE_TRACK) {
          var baseW = trackOffset(dimgW, wd.cSide, wd.cTrack);
          if (baseW < 0 || wd.curroffs >= TRACK_SIZE) {
            wd.delayedint = 32;
            wd.currentop = COP_NUFFINK;
            wd.rStatus = 0;
            mdClrDrq();
            break;
          }
          var outByte = data;
          if (data === 0xf5) {
            wd.crc = 0x968b;
            outByte = 0xa1;
            wd.crc = calcCRC(wd.crc, outByte);
          } else if (data === 0xf6) {
            outByte = 0xc2;
            wd.crc = calcCRC(wd.crc, outByte);
          } else if (data === 0xf7) {
            if (wd.curroffs + 1 < TRACK_SIZE) {
              dimgW.data[baseW + wd.curroffs++] = (wd.crc >> 8) & 0xff;
            }
            outByte = wd.crc & 0xff;
          } else {
            wd.crc = calcCRC(wd.crc, outByte);
          }
          if (wd.curroffs < TRACK_SIZE) {
            dimgW.data[baseW + wd.curroffs++] = outByte;
          }
          dimgW.modified = true;
          wd.rStatus &= ~WSF_DRQ;
          mdClrDrq();
          if (wd.curroffs >= TRACK_SIZE) {
            dimgW.cachedTrack = -1;
            cacheTrack(dimgW, wd.cTrack, wd.cSide);
            wd.delayedint = 32;
            wd.currentop = COP_NUFFINK;
            wd.rStatus = 0;
          } else {
            wd.delayeddrq = 64;
          }
        }
        break;
      }
    }
  }

  function reset() {
    wd.rStatus = 0; wd.rTrack = 0; wd.rSector = 0; wd.rData = 0;
    wd.cDrive = 0; wd.cSide = 0; wd.cTrack = 0; wd.cSector = 0;
    wd.currentop = COP_NUFFINK; wd.currsector = null;
    wd.delayedint = 0; wd.delayeddrq = 0; wd.distatus = -1; wd.ddstatus = -1;
    md.status = 0;
    md.intrq = 0;
    md.drq = 0;
    md.romdis = true;
    md.diskrom = true;
    md.irqLine = false;
  }

  function tick(cycles) {
    if (!md.enabled) return;
    if (wd.delayeddrq > 0) {
      wd.delayeddrq -= cycles;
      if (wd.delayeddrq <= 0) {
        wd.delayeddrq = 0;
        wd.rStatus |= WSF_DRQ;
        mdSetDrq();
        if (wd.ddstatus >= 0) {
          wd.rStatus = (wd.rStatus & ~0xff) | wd.ddstatus;
          wd.ddstatus = -1;
        }
      }
    }
    if (wd.delayedint > 0) {
      wd.delayedint -= cycles;
      if (wd.delayedint <= 0) {
        wd.delayedint = 0;
        wd.rStatus &= ~WSF_BUSY;
        if (wd.distatus >= 0) {
          wd.rStatus = wd.distatus;
          wd.distatus = -1;
        }
        mdSetIntrq();
      }
    }
  }

  function read(addr) {
    if (addr >= 0x0310 && addr < 0x0314) return wdReadReg(addr & 3);
    if (addr === 0x0314) return md.intrq | 0x7f;
    if (addr === 0x0318) return md.drq | 0x7f;
    return 0xff;
  }

  function write(addr, data, cpuOpPC) {
    if (addr >= 0x0310 && addr < 0x0314) {
      wdWriteReg(addr & 3, data, cpuOpPC);
      return;
    }
    if (addr === 0x0314) {
      md.status = data;
      md.irqLine = ((data & MDSF_INTENA) !== 0 && md.intrq === 0);
      wd.cDrive = (data & MDSF_DRIVE) >> 5;
      wd.cSide = (data & MDSF_SIDE) ? 1 : 0;
      md.romdis = (data & MDSF_ROMDIS) === 0;
      md.diskrom = (data & MDSF_EPROM) === 0;
      return;
    }
    if (addr === 0x0318) {
      md.drq = data & MF_DRQ;
    }
  }

  function insertDisk(drive, filename, uint8Data) {
    if (drive < 0 || drive >= MAX_DRIVES) return false;
    if (uint8Data.length < HEADER_SIZE + TRACK_SIZE) return false;
    var hdr = String.fromCharCode.apply(null, uint8Data.subarray(0, 8));
    if (hdr !== 'MFM_DISK') return false;

    var dv = new DataView(uint8Data.buffer, uint8Data.byteOffset, HEADER_SIZE);
    var numsides = dv.getUint32(8, true);
    var numtracks = dv.getUint32(12, true);
    var geometry = dv.getUint32(16, true);

    var d = disks[drive];
    d.mounted = true;
    d.modified = false;
    d.filename = filename || ('disk' + drive + '.dsk');
    d.data = new Uint8Array(uint8Data);
    d.numsides = numsides;
    d.numtracks = numtracks;
    d.geometry = geometry;
    d.cachedTrack = -1;
    d.cachedSide = -1;
    d.sectors = [];
    return true;
  }

  function ejectDisk(drive) {
    if (drive < 0 || drive >= MAX_DRIVES) return;
    disks[drive] = createEmptyDisk();
  }

  function exportDisk(drive) {
    if (drive < 0 || drive >= MAX_DRIVES || !disks[drive].mounted) return null;
    return {
      name: disks[drive].filename,
      blob: new Blob([disks[drive].data], { type: 'application/octet-stream' })
    };
  }

  return {
    reset: reset,
    tick: tick,
    read: read,
    write: write,
    setEnabled: function (e) { if (md.enabled !== !!e) { md.enabled = !!e; reset(); } },
    isEnabled: function () { return md.enabled; },
    romdis: function () { return md.enabled && md.romdis; },
    diskrom: function () { return md.enabled && md.diskrom; },
    irqPending: function () { return md.enabled && md.irqLine; },
    insertDisk: insertDisk,
    ejectDisk: ejectDisk,
    exportDisk: exportDisk,
    hasDisk: function (drv) { return drv >= 0 && drv < MAX_DRIVES && disks[drv].mounted; },
    isModified: function (drv) { return drv >= 0 && drv < MAX_DRIVES && disks[drv].modified; },
    diskName: function (drv) { return (drv >= 0 && drv < MAX_DRIVES && disks[drv].mounted) ? disks[drv].filename : ''; },
    currentDrive: function () { return wd.cDrive; },
    currentTrack: function () { return wd.cTrack; },
    statusReg: function () { return md.status; },
    wdStatusReg: function () { return wd.rStatus; }
  };
}
