/*
 * USB Gamepad Support (HTML5 Gamepad API) for Oric Atmos
 * Button-by-button mapping (Retro Games LTD THEGamepad / NES / Standard)
 * Saved in localStorage
 */
'use strict';

function OricGamepad(via) {
  var STORAGE_KEY = 'oric_gamepad_map_v1';

  // Complete Oric Atmos 8x8 keyboard matrix: [keyId, label, row, colBit]
  var ORIC_KEYS = [
    ['NONE',   '(Aucune)',    -1, -1],
    ['SPACE',  'Espace',       4,  0],
    ['RETURN', 'Entree',       7,  5],
    ['UP',     'Fleche Haut',  4,  3],
    ['DOWN',   'Fleche Bas',   4,  6],
    ['LEFT',   'Fleche G',     4,  5],
    ['RIGHT',  'Fleche D',     4,  7],
    ['LSHIFT', 'Shift G',      4,  4],
    ['RSHIFT', 'Shift D',      7,  4],
    ['LCTRL',  'Ctrl G',       2,  4],
    ['RCTRL',  'Ctrl D',       0,  4],
    ['FUNCT',  'FCT (Alt)',    5,  4],
    ['ESC',    'ESC',          1,  5],
    ['DEL',    'DEL (Suppr)',  5,  5],
    ['A', 'A', 6, 5], ['B', 'B', 2, 2], ['C', 'C', 2, 7], ['D', 'D', 1, 7],
    ['E', 'E', 6, 3], ['F', 'F', 1, 3], ['G', 'G', 6, 2], ['H', 'H', 6, 1],
    ['I', 'I', 5, 1], ['J', 'J', 1, 0], ['K', 'K', 3, 0], ['L', 'L', 7, 1],
    ['M', 'M', 2, 0], ['N', 'N', 0, 1], ['O', 'O', 5, 2], ['P', 'P', 5, 3],
    ['Q', 'Q', 1, 6], ['R', 'R', 1, 2], ['S', 'S', 6, 6], ['T', 'T', 1, 1],
    ['U', 'U', 5, 0], ['V', 'V', 0, 3], ['W', 'W', 6, 7], ['X', 'X', 0, 6],
    ['Y', 'Y', 6, 0], ['Z', 'Z', 2, 5],
    ['0', '0', 7, 2], ['1', '1', 0, 5], ['2', '2', 2, 6], ['3', '3', 0, 7],
    ['4', '4', 2, 3], ['5', '5', 0, 2], ['6', '6', 2, 1], ['7', '7', 0, 0],
    ['8', '8', 7, 0], ['9', '9', 3, 1],
    ['COMMA',  ', (Virgule)',  4,  1],
    ['PERIOD', '. (Point)',    4,  2],
    ['SEMI',   '; (Pt-Virg)',  3,  2],
    ['QUOTE',  "' (Apostr.)",  3,  7],
    ['MINUS',  '- (Moins)',    3,  3],
    ['EQUAL',  '= (Egal)',     7,  7],
    ['SLASH',  '/ (Slash)',    7,  3],
    ['BSLASH', '\\ (AntiSl.)', 3,  6],
    ['LBRACK', '[ (Croch. G)', 5,  7],
    ['RBRACK', '] (Croch. D)', 5,  6]
  ];

  var PRESETS = {
    arrows: {
      name: 'Fleches + Espace',
      map: { up:'UP', down:'DOWN', left:'LEFT', right:'RIGHT', a:'SPACE', b:'RETURN', x:'LSHIFT', y:'RSHIFT', l:'Z', r:'X', home:'ESC', menu:'RETURN' }
    },
    zqsd: {
      name: 'ZQSD + Espace',
      map: { up:'Z', down:'S', left:'Q', right:'D', a:'SPACE', b:'RETURN', x:'LSHIFT', y:'RSHIFT', l:'A', r:'E', home:'ESC', menu:'RETURN' }
    },
    wasd: {
      name: 'WASD + Espace',
      map: { up:'W', down:'S', left:'A', right:'D', a:'SPACE', b:'RETURN', x:'LSHIFT', y:'RSHIFT', l:'Q', r:'E', home:'ESC', menu:'RETURN' }
    },
    ijkl: {
      name: 'IJKL + Retour',
      map: { up:'I', down:'K', left:'J', right:'L', a:'SPACE', b:'RETURN', x:'LSHIFT', y:'RSHIFT', l:'U', r:'O', home:'ESC', menu:'RETURN' }
    }
  };
  var currentPreset = 'arrows';

  var KEY_LOOKUP = {};
  for (var i = 0; i < ORIC_KEYS.length; i++) {
    KEY_LOOKUP[ORIC_KEYS[i][0]] = ORIC_KEYS[i];
  }

  // Pad inputs definition (Retro Games LTD THEGamepad + Standard)
  var PAD_INPUTS = [
    { id: 'up',     label: 'Haut',        type: 'dir',  btn: 12, oricKey: 'UP' },
    { id: 'down',   label: 'Bas',         type: 'dir',  btn: 13, oricKey: 'DOWN' },
    { id: 'left',   label: 'Gauche',      type: 'dir',  btn: 14, oricKey: 'LEFT' },
    { id: 'right',  label: 'Droite',      type: 'dir',  btn: 15, oricKey: 'RIGHT' },
    { id: 'a',      label: 'Bouton A',    type: 'btn',  btn: 0,  oricKey: 'SPACE' },
    { id: 'b',      label: 'Bouton B',    type: 'btn',  btn: 1,  oricKey: 'RETURN' },
    { id: 'x',      label: 'Bouton X',    type: 'btn',  btn: 2,  oricKey: 'LSHIFT' },
    { id: 'y',      label: 'Bouton Y',    type: 'btn',  btn: 3,  oricKey: 'RSHIFT' },
    { id: 'l',      label: 'Bouton L',    type: 'btn',  btn: 4,  oricKey: 'Z' },
    { id: 'r',      label: 'Bouton R',    type: 'btn',  btn: 5,  oricKey: 'X' },
    { id: 'home',   label: 'Home/Select', type: 'btn',  btn: 8,  oricKey: 'ESC' },
    { id: 'menu',   label: 'Menu/Start',  type: 'btn',  btn: 9,  oricKey: 'RETURN' }
  ];

  // Current mapping: id -> { btn, oricKey }
  var mapping = {};
  function resetDefaults() {
    for (var j = 0; j < PAD_INPUTS.length; j++) {
      var p = PAD_INPUTS[j];
      mapping[p.id] = { btn: p.btn, oricKey: p.oricKey };
    }
  }
  resetDefaults();

  function loadSaved() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      var parsed = JSON.parse(raw);
      for (var k in parsed) {
        if (mapping[k] && parsed[k]) {
          if (typeof parsed[k].btn === 'number') mapping[k].btn = parsed[k].btn;
          if (parsed[k].oricKey && KEY_LOOKUP[parsed[k].oricKey]) mapping[k].oricKey = parsed[k].oricKey;
        }
      }
    } catch (e) {}
  }

  function saveMapping() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(mapping));
    } catch (e) {}
  }

  loadSaved();

  var activeKeys = {}; // id -> [row, colBit]
  var connectedName = '';
  var enabled = true;
  var learnTargetId = null; // when waiting for user to press a physical gamepad button
  var prevBtnStates = [];

  function setAction(id, pressed) {
    var m = mapping[id];
    var kInfo = m ? KEY_LOOKUP[m.oricKey] : null;
    var target = (kInfo && kInfo[2] >= 0) ? [kInfo[2], kInfo[3]] : null;

    var prev = activeKeys[id];
    if (prev && (!pressed || !target || prev[0] !== target[0] || prev[1] !== target[1])) {
      via.setKeyMatrix(prev[0], prev[1], false);
      delete activeKeys[id];
    }
    if (pressed && target && !activeKeys[id]) {
      activeKeys[id] = target;
      via.setKeyMatrix(target[0], target[1], true);
    }
  }

  function releaseAll() {
    for (var k in activeKeys) {
      var t = activeKeys[k];
      via.setKeyMatrix(t[0], t[1], false);
    }
    activeKeys = {};
  }

  function poll() {
    if (!enabled || !navigator.getGamepads) {
      connectedName = '';
      return null;
    }
    var pads = navigator.getGamepads();
    var gp = null;
    for (var i = 0; i < pads.length; i++) {
      if (pads[i] && pads[i].connected) {
        gp = pads[i];
        break;
      }
    }
    if (!gp) {
      if (connectedName) {
        connectedName = '';
        releaseAll();
      }
      return null;
    }
    connectedName = gp.id || 'Manette USB';

    var b = gp.buttons || [];
    var axes = gp.axes || [];
    var axX = axes.length > 0 ? axes[0] : 0;
    var axY = axes.length > 1 ? axes[1] : 0;
    var DEADZONE = 0.4;

    // Learn mode: capture newly pressed button index
    if (learnTargetId && mapping[learnTargetId]) {
      for (var bi = 0; bi < b.length; bi++) {
        var isDown = !!(b[bi] && b[bi].pressed);
        if (isDown && !prevBtnStates[bi]) {
          mapping[learnTargetId].btn = bi;
          saveMapping();
          var learned = learnTargetId;
          learnTargetId = null;
          if (typeof onLearnComplete === 'function') onLearnComplete(learned, bi);
          break;
        }
      }
    }
    for (var ps = 0; ps < b.length; ps++) {
      prevBtnStates[ps] = !!(b[ps] && b[ps].pressed);
    }

    // D-Pad (supports buttons 12..15, axes[0..1], and Linux hat-switch axes[9])
    var hatUp = false, hatDown = false, hatLeft = false, hatRight = false;
    if (axes.length >= 10 && axes[9] <= 1.0 && axes[9] >= -1.0) {
      // Standard USB HID hat switch mapped to [-1..1]
      var hv = axes[9];
      if (hv < 1.1) {
        if (hv <= -0.75 || hv >= 0.75) hatUp = true;
        if (hv >= -0.6 && hv <= -0.1) hatRight = true;
        if (hv >= -0.2 && hv <= 0.35) hatDown = true;
        if (hv >= 0.3 && hv <= 0.85) hatLeft = true;
      }
    }

    var dirState = {
      right: (b[mapping.right.btn] && b[mapping.right.btn].pressed) || (axX > DEADZONE) || hatRight,
      left:  (b[mapping.left.btn]  && b[mapping.left.btn].pressed)  || (axX < -DEADZONE) || hatLeft,
      down:  (b[mapping.down.btn]  && b[mapping.down.btn].pressed)  || (axY > DEADZONE) || hatDown,
      up:    (b[mapping.up.btn]    && b[mapping.up.btn].pressed)    || (axY < -DEADZONE) || hatUp
    };

    var pressedList = [];
    for (var j = 0; j < PAD_INPUTS.length; j++) {
      var p = PAD_INPUTS[j];
      var isPressed = false;
      if (p.type === 'dir') {
        isPressed = dirState[p.id];
      } else {
        var btnIdx = mapping[p.id].btn;
        isPressed = !!(b[btnIdx] && b[btnIdx].pressed);
        // Fallback for Home button often at index 16
        if (!isPressed && p.id === 'home' && btnIdx === 8 && b[16] && b[16].pressed) {
          isPressed = true;
        }
      }
      setAction(p.id, isPressed);
      if (isPressed) pressedList.push(p.label);
    }

    return {
      name: connectedName,
      pressedList: pressedList
    };
  }

  var onLearnComplete = null;

  return {
    poll: poll,
    releaseAll: releaseAll,
    getInputs: function () { return PAD_INPUTS; },
    getOricKeys: function () { return ORIC_KEYS; },
    getMapping: function () { return mapping; },
    setOricKey: function (padId, oricKey) {
      if (mapping[padId] && KEY_LOOKUP[oricKey]) {
        releaseAll();
        mapping[padId].oricKey = oricKey;
        currentPreset = 'custom';
        saveMapping();
      }
    },
    cycleOricKey: function (padId, delta) {
      if (!mapping[padId]) return;
      var cur = mapping[padId].oricKey;
      var idx = 0;
      for (var i = 0; i < ORIC_KEYS.length; i++) {
        if (ORIC_KEYS[i][0] === cur) { idx = i; break; }
      }
      idx = (idx + ORIC_KEYS.length + delta) % ORIC_KEYS.length;
      releaseAll();
      mapping[padId].oricKey = ORIC_KEYS[idx][0];
      currentPreset = 'custom';
      saveMapping();
    },
    applyPreset: function (presetKey) {
      var p = PRESETS[presetKey];
      if (!p) return;
      releaseAll();
      currentPreset = presetKey;
      for (var id in p.map) {
        if (mapping[id]) mapping[id].oricKey = p.map[id];
      }
      saveMapping();
    },
    getPreset: function () { return currentPreset; },
    getPresets: function () { return PRESETS; },
    startLearnButton: function (padId, cb) {
      learnTargetId = padId;
      onLearnComplete = cb || null;
    },
    cancelLearn: function () { learnTargetId = null; },
    resetDefaults: function () {
      releaseAll();
      resetDefaults();
      saveMapping();
    },
    saveMapping: saveMapping,
    setEnabled: function (e) { enabled = !!e; if (!enabled) releaseAll(); },
    isEnabled: function () { return enabled; },
    getConnectedName: function () { return connectedName; }
  };
}
