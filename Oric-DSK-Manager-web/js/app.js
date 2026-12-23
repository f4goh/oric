/*
 * Oric DSK Manager Web — Main Application Controller
 */
'use strict';

(function () {
  var state = {
    archives: [],
    selectedIdx: -1,
    viewerMode: 'AUTO', // 'AUTO' | 'BAS' | 'HLP' | 'HEX'
    activeViewerMode: 'HEX',
    format: 'SEDORIC',
    sides: 2,
    tracks: 40,
    sectorsPerTrack: 17,
    bootable: true,
    jasminPatched: true,
    bootPaper: -1,
    bootInk: -1,
    diskName: 'ORIC DISC',
    initString: '',
    currentDskFilename: 'oric-disk.dsk'
  };

  // DOM helpers
  function $(id) { return document.getElementById(id); }

  function formatHexAddr(val) {
    return '0x' + (val & 0xffff).toString(16).toUpperCase().padStart(4, '0');
  }

  function parseHexAddr(str, fallback) {
    var s = (str || '').trim().replace(/^0x/i, '').replace(/^\$/, '');
    var n = parseInt(s, 16);
    return (!isNaN(n) && n >= 0 && n <= 0xffff) ? n : fallback;
  }

  function setStatus(msg) {
    $('globalStatus').textContent = msg;
  }

  function showModal(title, bodyText) {
    $('modalTitle').textContent = title;
    $('modalBody').textContent = bodyText;
    $('modalBackdrop').hidden = false;
  }

  function hideModal() {
    $('modalBackdrop').hidden = true;
  }

  function downloadBlob(uint8, filename) {
    var blob = new Blob([uint8], { type: 'application/octet-stream' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  // Determine effective viewer mode for an archive
  function resolveViewerMode(arch) {
    if (!arch) return 'HEX';
    if (state.viewerMode !== 'AUTO') return state.viewerMode;
    var ext = (arch.ext || '').toUpperCase();
    if (arch.isBasic || ext === 'BAS') return 'BAS';
    if (ext === 'HLP') return 'HLP';
    return 'HEX';
  }

  function renderArchiveTable() {
    var tbody = $('archiveTableBody');
    tbody.innerHTML = '';
    $('emptyDropHint').style.display = state.archives.length === 0 ? 'flex' : 'none';

    state.archives.forEach(function (arch, idx) {
      var tr = document.createElement('tr');
      if (idx === state.selectedIdx) tr.classList.add('selected');

      var fullName = arch.name + (arch.ext ? '.' + arch.ext : '');
      var tdName = document.createElement('td');
      tdName.textContent = fullName;

      var tdSize = document.createElement('td');
      tdSize.className = 'col-size';
      tdSize.textContent = String(arch.data ? arch.data.length : 0);

      tr.appendChild(tdName);
      tr.appendChild(tdSize);
      tr.addEventListener('click', function () {
        state.selectedIdx = idx;
        renderAll();
      });
      tbody.appendChild(tr);
    });

    var hasSel = state.selectedIdx >= 0 && state.selectedIdx < state.archives.length;
    $('btnRemoveArchive').disabled = !hasSel;
    $('btnPurgeArchives').disabled = state.archives.length === 0;
    $('actExportArchive').disabled = !hasSel;
    $('actExportBinary').disabled = !hasSel;
    $('actExportTap').disabled = !hasSel;
  }

  function renderInspector() {
    var arch = (state.selectedIdx >= 0 && state.selectedIdx < state.archives.length)
      ? state.archives[state.selectedIdx] : null;

    var dis = !arch;
    $('archiveName').disabled = dis;
    $('archiveExtension').disabled = dis;
    $('archiveLoadAddr').disabled = dis;
    $('archiveExecAddr').disabled = dis;
    $('chkProtected').disabled = dis;
    $('chkExecutable').disabled = dis;
    $('chkBlock').disabled = dis;
    $('viewerTextArea').disabled = dis;
    $('btnSaveViewer').disabled = dis;
    $('btnConvertBas').disabled = dis;

    // Update mode pills
    document.querySelectorAll('.mode-pill').forEach(function (btn) {
      btn.classList.toggle('active', btn.dataset.mode === state.viewerMode);
    });

    if (!arch) {
      $('archiveName').value = '';
      $('archiveExtension').value = '';
      $('archiveSize').textContent = '-';
      $('archiveLoadAddr').value = '';
      $('archiveExecAddr').value = '';
      $('chkProtected').checked = false;
      $('chkExecutable').checked = false;
      $('chkBlock').checked = false;
      $('viewerTextArea').value = '';
      $('viewerStatus').textContent = '-';
      return;
    }

    $('archiveName').value = arch.name || '';
    $('archiveExtension').value = arch.ext || '';
    $('archiveSize').textContent = String(arch.data ? arch.data.length : 0);
    $('archiveLoadAddr').value = formatHexAddr(arch.loadAddr || 0);
    $('archiveExecAddr').value = formatHexAddr(arch.execAddr || 0);
    $('chkProtected').checked = !!arch.protected;
    $('chkExecutable').checked = !!arch.executable;
    $('chkBlock').checked = !!arch.block;

    var mode = resolveViewerMode(arch);
    state.activeViewerMode = mode;

    if (mode === 'BAS') {
      var res = window.OricBasicCodec.detokenize(arch.data || new Uint8Array(0));
      $('viewerTextArea').value = res.text;
      $('viewerTextArea').readOnly = false;
      $('viewerStatus').textContent = res.hasUnknown
        ? 'Editeur BASIC tokenisé prêt (tokens inconnus préservés en \\xNN)'
        : 'Editeur BASIC tokenisé prêt';
      $('btnSaveViewer').disabled = false;
    } else if (mode === 'HLP') {
      $('viewerTextArea').value = window.OricBasicCodec.formatHlp(arch.data || new Uint8Array(0));
      $('viewerTextArea').readOnly = true;
      $('viewerStatus').textContent = 'Visionneuse HLP prête (Oric 40x28)';
      $('btnSaveViewer').disabled = true;
    } else {
      $('viewerTextArea').value = window.OricBasicCodec.formatHex(arch.data || new Uint8Array(0));
      $('viewerTextArea').readOnly = false;
      $('viewerStatus').textContent = 'Editeur HEX prêt';
      $('btnSaveViewer').disabled = false;
    }
  }

  function computeDiskUsage() {
    var totalSectors = state.sides * state.tracks * state.sectorsPerTrack;
    var reservedSectors = state.sectorsPerTrack; // Track 20 catalogue
    if (state.bootable) {
      reservedSectors += (state.format === 'SEDORIC') ? 99 : 62;
    }
    var availableSectors = Math.max(0, totalSectors - reservedSectors);
    var usedSectors = 0;
    state.archives.forEach(function (a) {
      var dataSecs = Math.max(1, Math.ceil((a.data ? a.data.length : 0) / 256));
      var descSecs = Math.ceil(dataSecs / 122);
      usedSectors += dataSecs + descSecs;
    });

    var totalBytes = availableSectors * 256;
    var usedBytes = usedSectors * 256;
    var freeBytes = Math.max(0, totalBytes - usedBytes);
    var pct = totalBytes > 0 ? Math.min(100, Math.round((usedBytes / totalBytes) * 100)) : 100;

    return {
      totalBytes: totalBytes,
      usedBytes: usedBytes,
      freeBytes: freeBytes,
      pct: pct,
      overCapacity: usedBytes > totalBytes
    };
  }

  function renderDiskSettings() {
    $('chkBoot').checked = state.bootable;
    $('chkSingleSided').checked = (state.sides === 1);
    $('selFormat').value = state.format;
    $('chkJasminPatched').checked = state.jasminPatched;
    $('diskName').value = state.diskName;
    $('initString').value = state.initString;
    $('spinSides').value = state.sides;
    $('spinTracks').value = state.tracks;
    $('spinSectors').value = state.sectorsPerTrack;

    var isJasmin = (state.format === 'JASMIN');
    $('chkJasminPatched').disabled = !isJasmin;
    $('selBootPaper').disabled = !(isJasmin && state.jasminPatched);
    $('selBootInk').disabled = !(isJasmin && state.jasminPatched);
    $('selBootPaper').value = String(state.bootPaper);
    $('selBootInk').value = String(state.bootInk);
    $('diskName').disabled = isJasmin;

    var maxName = isJasmin ? 8 : 9;
    $('archiveName').maxLength = maxName;

    $('diskGeometrySummary').textContent =
      state.format + ' - ' + state.tracks + 'T x ' + state.sides + 'S x ' + state.sectorsPerTrack + ' - 256B';

    var usage = computeDiskUsage();
    var bar = $('usageBar');
    bar.style.width = usage.pct + '%';
    bar.classList.toggle('full', usage.overCapacity);
    $('usageText').textContent = usage.freeBytes + ' octets disponibles sur ' + usage.totalBytes + ' octets';
  }

  function renderAll() {
    renderArchiveTable();
    renderInspector();
    renderDiskSettings();
  }

  // Load DSK or TAP bytes
  function loadDskOrTapBuffer(uint8, filename, mergeMode) {
    var lower = filename.toLowerCase();
    if (lower.endsWith('.tap')) {
      var tapArchives = window.OricDskFormats.parseTap(uint8, filename);
      if (tapArchives.length === 0) {
        showModal('Erreur d’importation', 'Aucune entrée valide trouvée dans le fichier .TAP.');
        return;
      }
      if (!mergeMode) {
        state.archives = [];
        state.selectedIdx = -1;
      }
      tapArchives.forEach(function (a) { state.archives.push(a); });
      state.selectedIdx = state.archives.length > 0 ? 0 : -1;
      if (!state.initString && tapArchives.length > 0) {
        var autoEntry = tapArchives.find(function (a) { return a.executable; }) || tapArchives[0];
        if (autoEntry) {
          state.initString = 'LOAD "' + autoEntry.name + (autoEntry.ext ? '.' + autoEntry.ext : '') + '"';
          state.bootable = true;
        }
      }
      setStatus('TAP converti (tap2dsk) : ' + filename + ' (' + tapArchives.length + ' fichier(s))');
      renderAll();
      return;
    }

    if (lower.endsWith('.dsk')) {
      var disk = window.OricDskFormats.parseDsk(uint8);
      var parsed;
      if (window.SedoricFS.isSedoric(disk)) {
        parsed = window.SedoricFS.read(disk);
      } else if (window.JasminFS.isJasmin(disk)) {
        parsed = window.JasminFS.read(disk);
      } else {
        throw new Error('Système de fichiers non reconnu (SEDORIC ou JASMIN attendu).');
      }

      if (!mergeMode) {
        state.archives = parsed.archives;
        state.format = parsed.format;
        state.sides = parsed.sides;
        state.tracks = parsed.tracks;
        state.sectorsPerTrack = parsed.sectorsPerTrack;
        state.bootable = parsed.bootable;
        state.diskName = parsed.diskName || 'ORIC DISC';
        state.initString = parsed.initString || '';
        state.currentDskFilename = filename;
        state.selectedIdx = state.archives.length > 0 ? 0 : -1;
      } else {
        parsed.archives.forEach(function (a) { state.archives.push(a); });
      }
      setStatus('Disque chargé : ' + filename + ' (' + parsed.format + ', ' + parsed.archives.length + ' fichier(s))');
      renderAll();
      return;
    }

    // Raw file import (BIN / BAS / HLP / etc.)
    var base = filename.replace(/\.[^.]+$/, '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 9) || 'FILE';
    var extMatch = filename.match(/\.([^.]+)$/);
    var ext = extMatch ? extMatch[1].toUpperCase().slice(0, 3) : 'BIN';

    // Check if plain text BASIC lines
    var isBas = (ext === 'BAS');
    var data = uint8;
    var loadAddr = isBas ? 0x0501 : 0x0600;

    if (isBas && uint8.length > 0 && uint8[0] >= 0x30 && uint8[0] <= 0x39) {
      // Looks like ASCII BASIC listing -> tokenize it
      var txt = new TextDecoder().decode(uint8);
      var tokRes = window.OricBasicCodec.tokenize(txt, 0x0501);
      if (tokRes.bytes) data = tokRes.bytes;
    }

    state.archives.push({
      name: base,
      ext: ext,
      loadAddr: loadAddr,
      execAddr: isBas ? 0x0000 : loadAddr,
      protected: false,
      executable: false,
      block: false,
      isBasic: isBas,
      data: data
    });
    state.selectedIdx = state.archives.length - 1;
    setStatus('Fichier ajouté : ' + base + '.' + ext);
    renderAll();
  }

  function handleFileList(files, mergeMode) {
    Array.from(files).forEach(function (file) {
      var reader = new FileReader();
      reader.onload = function (ev) {
        try {
          var arr = new Uint8Array(ev.target.result);
          loadDskOrTapBuffer(arr, file.name, mergeMode);
        } catch (err) {
          showModal('Erreur d’importation', file.name + ' : ' + err.message);
        }
      };
      reader.readAsArrayBuffer(file);
    });
  }

  function buildAndDownloadDsk() {
    try {
      var opts = {
        sides: state.sides,
        tracks: state.tracks,
        sectorsPerTrack: state.sectorsPerTrack,
        bootable: state.bootable,
        jasminPatched: state.jasminPatched,
        bootPaper: state.bootPaper,
        bootInk: state.bootInk,
        diskName: state.diskName,
        initString: state.initString,
        archives: state.archives
      };
      var disk = (state.format === 'JASMIN')
        ? window.JasminFS.write(opts)
        : window.SedoricFS.write(opts);

      var mfmBytes = window.OricDskFormats.buildMfmDsk(disk);
      var outName = state.currentDskFilename || 'oric-disk.dsk';
      if (!/\.dsk$/i.test(outName)) outName += '.dsk';
      downloadBlob(mfmBytes, outName);
      setStatus('Disquette enregistrée : ' + outName + ' (' + mfmBytes.length + ' octets)');
    } catch (err) {
      showModal('Erreur lors de la création du DSK', err.message);
    }
  }

  // Menu dropdown handling
  function closeAllMenus() {
    document.querySelectorAll('.menu-group').forEach(function (g) { g.classList.remove('open'); });
  }

  document.querySelectorAll('.menu-trigger').forEach(function (btn) {
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      var group = btn.parentElement;
      var wasOpen = group.classList.contains('open');
      closeAllMenus();
      if (!wasOpen) group.classList.add('open');
    });
  });
  document.addEventListener('click', closeAllMenus);

  // Menu Actions
  $('actNewDsk').addEventListener('click', function () {
    closeAllMenus();
    if (state.archives.length > 0 && !confirm('La liste actuelle sera effacée ! Continuer ?')) return;
    state.archives = [];
    state.selectedIdx = -1;
    state.diskName = 'ORIC DISC';
    state.initString = '';
    state.currentDskFilename = 'oric-disk.dsk';
    setStatus('Nouvelle disquette');
    renderAll();
  });

  $('actOpenDsk').addEventListener('click', function () {
    closeAllMenus();
    $('inputOpenDsk').click();
  });

  $('actMergeFile').addEventListener('click', function () {
    closeAllMenus();
    $('inputMergeFile').click();
  });

  $('actSaveDsk').addEventListener('click', function () {
    closeAllMenus();
    buildAndDownloadDsk();
  });

  $('actExportArchive').addEventListener('click', function () {
    closeAllMenus();
    var arch = state.archives[state.selectedIdx];
    if (!arch) return;
    var fname = (arch.name || 'FILE') + (arch.ext ? '.' + arch.ext : '');
    downloadBlob(arch.data || new Uint8Array(0), fname);
  });

  $('actExportBinary').addEventListener('click', function () {
    closeAllMenus();
    var arch = state.archives[state.selectedIdx];
    if (!arch) return;
    var fname = (arch.name || 'FILE') + '.BIN';
    downloadBlob(arch.data || new Uint8Array(0), fname);
  });

  $('actExportTap').addEventListener('click', function () {
    closeAllMenus();
    var arch = state.archives[state.selectedIdx];
    if (!arch) return;
    var tap = window.OricDskFormats.buildTap(arch);
    var fname = (arch.name || 'FILE') + '.TAP';
    downloadBlob(tap, fname);
  });

  var HELP_SEDORIC =
    'SEDORIC — instructions exécutées par Sedoric au démarrage\n\n' +
    'La chaîne est enregistrée telle quelle, sans analyse ni validation. Maximum : 60 caractères. Écrire en majuscules et séparer les instructions par :\n\n' +
    'DIR\nAffiche le catalogue.\n\n' +
    'PAPER 0:INK 2:CLS\nFond noir, texte vert, écran effacé.\n\n' +
    'LOAD "MENU.BAS",N:RUN\nCharge MENU.BAS sans lancement automatique, puis lance le BASIC.\n\n' +
    'LOAD "JEU.COM"\nCharge le fichier ; il ne démarre automatiquement que s\'il a été enregistré avec l\'attribut AUTO.';

  var HELP_JASMIN =
    'JASMIN / FT-DOS — disque bootable requis\n\n' +
    '!START "M"\nLance automatiquement M.BAS au démarrage.\n!START "M.BAS" est également accepté.\nLe nom doit être UNE lettre de A à Z ; le fichier BASIC doit déjà être présent sur la disquette.\n\n' +
    '!UNSTART\nDésactive le lancement automatique.\n\n' +
    'Couleurs : utiliser Fond et Texte avec Boot Jasmin patché.';

  $('actHelpInit').addEventListener('click', function () {
    closeAllMenus();
    showModal('Commandes de la chaîne d\'init', state.format === 'JASMIN' ? HELP_JASMIN : HELP_SEDORIC);
  });
  $('btnHelpInit').addEventListener('click', function () {
    showModal('Commandes de la chaîne d\'init', state.format === 'JASMIN' ? HELP_JASMIN : HELP_SEDORIC);
  });

  $('actAbout').addEventListener('click', function () {
    closeAllMenus();
    showModal('À propos — Oric DSK Manager Web',
      'Oric DSK Manager Web (HTML / CSS / JS)\n' +
      'Portage navigateur de Oric DSK Manager 2.0\n\n' +
      '• Lecture / écriture MFM_DISK (.DSK) et Plain/ORICDISK\n' +
      '• Systèmes de fichiers SEDORIC 3.0 et JASMIN / FT-DOS\n' +
      '• Import / export .TAP et binaire brut\n' +
      '• Visionneuse / éditeur BASIC tokenisé, HLP (40×28) et HEX');
  });

  $('modalCloseBtn').addEventListener('click', hideModal);
  $('modalOkBtn').addEventListener('click', hideModal);

  // File Inputs
  $('inputOpenDsk').addEventListener('change', function (e) {
    if (e.target.files.length) handleFileList(e.target.files, false);
    e.target.value = '';
  });
  $('inputMergeFile').addEventListener('change', function (e) {
    if (e.target.files.length) handleFileList(e.target.files, true);
    e.target.value = '';
  });
  $('inputAddArchive').addEventListener('change', function (e) {
    if (e.target.files.length) handleFileList(e.target.files, true);
    e.target.value = '';
  });

  // Drag & Drop
  var dropZone = $('dropZone');
  dropZone.addEventListener('dragover', function (e) {
    e.preventDefault();
    dropZone.classList.add('drag-over');
  });
  dropZone.addEventListener('dragleave', function () {
    dropZone.classList.remove('drag-over');
  });
  dropZone.addEventListener('drop', function (e) {
    e.preventDefault();
    dropZone.classList.remove('drag-over');
    if (e.dataTransfer && e.dataTransfer.files.length) {
      var first = e.dataTransfer.files[0];
      var isSingleDsk = e.dataTransfer.files.length === 1 && /\.dsk$/i.test(first.name);
      handleFileList(e.dataTransfer.files, !isSingleDsk);
    }
  });

  // Left toolbar buttons
  $('btnAddArchive').addEventListener('click', function () { $('inputAddArchive').click(); });
  $('btnRemoveArchive').addEventListener('click', function () {
    if (state.selectedIdx < 0) return;
    state.archives.splice(state.selectedIdx, 1);
    if (state.selectedIdx >= state.archives.length) state.selectedIdx = state.archives.length - 1;
    renderAll();
  });
  $('btnPurgeArchives').addEventListener('click', function () {
    if (state.archives.length === 0) return;
    if (!confirm('La liste actuelle sera effacée ! Continuer ?')) return;
    state.archives = [];
    state.selectedIdx = -1;
    renderAll();
  });
  $('btnCreateDsk').addEventListener('click', buildAndDownloadDsk);

  // Archive property editors
  $('archiveName').addEventListener('input', function () {
    var arch = state.archives[state.selectedIdx];
    if (!arch) return;
    arch.name = $('archiveName').value.toUpperCase();
    renderArchiveTable();
  });
  $('archiveExtension').addEventListener('input', function () {
    var arch = state.archives[state.selectedIdx];
    if (!arch) return;
    arch.ext = $('archiveExtension').value.toUpperCase();
    arch.isBasic = (arch.ext === 'BAS');
    renderArchiveTable();
  });
  $('archiveLoadAddr').addEventListener('blur', function () {
    var arch = state.archives[state.selectedIdx];
    if (!arch) return;
    arch.loadAddr = parseHexAddr($('archiveLoadAddr').value, arch.loadAddr);
    $('archiveLoadAddr').value = formatHexAddr(arch.loadAddr);
  });
  $('archiveExecAddr').addEventListener('blur', function () {
    var arch = state.archives[state.selectedIdx];
    if (!arch) return;
    arch.execAddr = parseHexAddr($('archiveExecAddr').value, arch.execAddr);
    $('archiveExecAddr').value = formatHexAddr(arch.execAddr);
  });
  $('chkProtected').addEventListener('change', function () {
    if (state.archives[state.selectedIdx]) state.archives[state.selectedIdx].protected = this.checked;
  });
  $('chkExecutable').addEventListener('change', function () {
    if (state.archives[state.selectedIdx]) state.archives[state.selectedIdx].executable = this.checked;
  });
  $('chkBlock').addEventListener('change', function () {
    if (state.archives[state.selectedIdx]) state.archives[state.selectedIdx].block = this.checked;
  });

  // Viewer controls
  document.querySelectorAll('.mode-pill').forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.viewerMode = btn.dataset.mode;
      renderInspector();
    });
  });

  $('btnSaveViewer').addEventListener('click', function () {
    var arch = state.archives[state.selectedIdx];
    if (!arch) return;
    var text = $('viewerTextArea').value;
    if (state.activeViewerMode === 'BAS') {
      var tokRes = window.OricBasicCodec.tokenize(text, arch.loadAddr || 0x0501);
      if (tokRes.error) {
        $('viewerStatus').textContent = tokRes.error;
        return;
      }
      arch.data = tokRes.bytes;
      arch.isBasic = true;
      $('viewerStatus').textContent = 'Enregistré';
      renderArchiveTable();
      renderDiskSettings();
      $('archiveSize').textContent = String(arch.data.length);
    } else if (state.activeViewerMode === 'HEX') {
      var hexRes = window.OricBasicCodec.parseHex(text);
      if (hexRes.error) {
        $('viewerStatus').textContent = hexRes.error;
        return;
      }
      arch.data = hexRes.bytes;
      $('viewerStatus').textContent = 'Enregistré';
      renderArchiveTable();
      renderDiskSettings();
      $('archiveSize').textContent = String(arch.data.length);
    }
  });

  $('btnConvertBas').addEventListener('click', function () {
    var arch = state.archives[state.selectedIdx];
    if (!arch) return;
    var res = window.OricBasicCodec.detokenize(arch.data || new Uint8Array(0));
    var tok = window.OricBasicCodec.tokenize(res.text, arch.loadAddr || 0x0501);
    if (tok.bytes) {
      arch.data = tok.bytes;
      arch.isBasic = true;
      $('viewerStatus').textContent = 'BASIC converti vers ' + state.format;
      renderAll();
    }
  });

  // Disk geometry & options
  $('chkBoot').addEventListener('change', function () {
    state.bootable = this.checked;
    renderDiskSettings();
  });
  $('chkSingleSided').addEventListener('change', function () {
    state.sides = this.checked ? 1 : 2;
    renderDiskSettings();
  });
  $('selFormat').addEventListener('change', function () {
    state.format = this.value;
    renderDiskSettings();
  });
  $('chkJasminPatched').addEventListener('change', function () {
    state.jasminPatched = this.checked;
    renderDiskSettings();
  });
  $('selBootPaper').addEventListener('change', function () {
    state.bootPaper = parseInt(this.value, 10);
  });
  $('selBootInk').addEventListener('change', function () {
    state.bootInk = parseInt(this.value, 10);
  });
  $('diskName').addEventListener('input', function () {
    state.diskName = this.value.toUpperCase();
  });
  $('initString').addEventListener('input', function () {
    state.initString = this.value.toUpperCase();
  });
  $('spinSides').addEventListener('change', function () {
    state.sides = Math.max(1, Math.min(2, parseInt(this.value, 10) || 1));
    renderDiskSettings();
  });
  $('spinTracks').addEventListener('change', function () {
    state.tracks = Math.max(1, Math.min(80, parseInt(this.value, 10) || 40));
    renderDiskSettings();
  });
  $('spinSectors').addEventListener('change', function () {
    state.sectorsPerTrack = Math.max(1, Math.min(18, parseInt(this.value, 10) || 17));
    renderDiskSettings();
  });

  // Initial render
  renderAll();
})();
