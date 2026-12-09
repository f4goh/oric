/*
 * Oric Atmos 8x8 Keyboard Matrix + PC AZERTY/QWERTY Mapping + Auto-Type Queue
 */
'use strict';

function OricKeyboard(via) {
  var layout = 'azerty'; // 'azerty' | 'qwerty'
  var pressedKeys = new Map(); // code -> { row, colBit, shiftRow?, shiftCol? }

  // Oric 8x8 matrix: [row, colBit] where colBit = 0..7 (0=0xFE .. 7=0x7F)
  // Row 0: 7, N, 5, V, RCtrl, 1, X, 3
  // Row 1: J, T, R, F, -, ESC, Q, D
  // Row 2: M, 6, B, 4, LCtrl, Z, 2, C
  // Row 3: K, 9, ;, -, -, -, \, '
  // Row 4: SPACE, ,, ., UP, LSHIFT, LEFT, DOWN, RIGHT
  // Row 5: U, I, O, P, FCT(Alt), DEL, ], [
  // Row 6: Y, H, G, E, -, A, S, W
  // Row 7: 8, L, 0, /, RSHIFT, RETURN, -, =
  var CODE_MAP_QWERTY = {
    'Digit7': [0, 0], 'KeyN': [0, 1], 'Digit5': [0, 2], 'KeyV': [0, 3],
    'ControlRight': [0, 4], 'Digit1': [0, 5], 'KeyX': [0, 6], 'Digit3': [0, 7],

    'KeyJ': [1, 0], 'KeyT': [1, 1], 'KeyR': [1, 2], 'KeyF': [1, 3],
    'Escape': [1, 5], 'KeyQ': [1, 6], 'KeyD': [1, 7],

    'KeyM': [2, 0], 'Digit6': [2, 1], 'KeyB': [2, 2], 'Digit4': [2, 3],
    'ControlLeft': [2, 4], 'KeyZ': [2, 5], 'Digit2': [2, 6], 'KeyC': [2, 7],

    'KeyK': [3, 0], 'Digit9': [3, 1], 'Semicolon': [3, 2], 'Minus': [3, 3],
    'Backslash': [3, 6], 'Quote': [3, 7],

    'Space': [4, 0], 'Comma': [4, 1], 'Period': [4, 2], 'ArrowUp': [4, 3],
    'ShiftLeft': [4, 4], 'ArrowLeft': [4, 5], 'ArrowDown': [4, 6], 'ArrowRight': [4, 7],

    'KeyU': [5, 0], 'KeyI': [5, 1], 'KeyO': [5, 2], 'KeyP': [5, 3],
    'AltLeft': [5, 4], 'Backspace': [5, 5], 'Delete': [5, 5],
    'BracketRight': [5, 6], 'BracketLeft': [5, 7],

    'KeyY': [6, 0], 'KeyH': [6, 1], 'KeyG': [6, 2], 'KeyE': [6, 3],
    'KeyA': [6, 5], 'KeyS': [6, 6], 'KeyW': [6, 7],

    'Digit8': [7, 0], 'KeyL': [7, 1], 'Digit0': [7, 2], 'Slash': [7, 3],
    'ShiftRight': [7, 4], 'Enter': [7, 5], 'Equal': [7, 7],

    'Numpad0': [7, 2], 'Numpad1': [0, 5], 'Numpad2': [2, 6], 'Numpad3': [0, 7],
    'Numpad4': [2, 3], 'Numpad5': [0, 2], 'Numpad6': [2, 1], 'Numpad7': [0, 0],
    'Numpad8': [7, 0], 'Numpad9': [3, 1], 'NumpadSubtract': [3, 3],
    'NumpadDecimal': [4, 2], 'NumpadDivide': [7, 3], 'NumpadEnter': [7, 5]
  };

  var CODE_MAP_AZERTY = Object.assign({}, CODE_MAP_QWERTY, {
    'KeyQ': [6, 5], // A on AZERTY
    'KeyA': [1, 6], // Q on AZERTY
    'KeyW': [2, 5], // Z on AZERTY
    'KeyZ': [6, 7], // W on AZERTY
    'Semicolon': [2, 0], // M on AZERTY
    'KeyM': [4, 1],      // , on AZERTY
    'Comma': [3, 2],     // ; on AZERTY
    'Period': [4, 2],    // : / .
    'Slash': [7, 3],     // ! / =
    'Minus': [3, 3],     // ) / °
    'Equal': [7, 7]      // = / +
  });

  // Character -> Oric matrix + shift for auto-typing (CLOAD"", RUN, etc.)
  var CHAR_MAP = {
    'A': [6,5,false], 'B': [2,2,false], 'C': [2,7,false], 'D': [1,7,false],
    'E': [6,3,false], 'F': [1,3,false], 'G': [6,2,false], 'H': [6,1,false],
    'I': [5,1,false], 'J': [1,0,false], 'K': [3,0,false], 'L': [7,1,false],
    'M': [2,0,false], 'N': [0,1,false], 'O': [5,2,false], 'P': [5,3,false],
    'Q': [1,6,false], 'R': [1,2,false], 'S': [6,6,false], 'T': [1,1,false],
    'U': [5,0,false], 'V': [0,3,false], 'W': [6,7,false], 'X': [0,6,false],
    'Y': [6,0,false], 'Z': [2,5,false],
    '0': [7,2,false], '1': [0,5,false], '2': [2,6,false], '3': [0,7,false],
    '4': [2,3,false], '5': [0,2,false], '6': [2,1,false], '7': [0,0,false],
    '8': [7,0,false], '9': [3,1,false],
    ' ': [4,0,false], '\r': [7,5,false], '\n': [7,5,false],
    '"': [3,7,true],  '\'': [3,7,false], ',': [4,1,false], '.': [4,2,false],
    ';': [3,2,false], ':': [3,2,true],  '-': [3,3,false], '=': [7,7,false],
    '+': [7,7,true],  '/': [7,3,false], '?': [7,3,true],  '!': [0,5,true],
    '(': [7,0,true],  ')': [3,1,true],  '*': [7,0,true]
  };

  var autoQueue = [];
  var autoTimer = 0;
  var autoHolding = null;

  function setMatrix(row, colBit, down) {
    via.setKeyMatrix(row, colBit, down);
  }

  function handleKeyDown(e) {
    var map = (layout === 'azerty') ? CODE_MAP_AZERTY : CODE_MAP_QWERTY;

    // Special convenience for French AZERTY Quote (") on Digit3 without Shift if user presses "
    if (layout === 'azerty' && e.key === '"' && !e.shiftKey) {
      if (!pressedKeys.has(e.code)) {
        pressedKeys.set(e.code, { row: 3, col: 7, shift: true });
        setMatrix(4, 4, true);
        setMatrix(3, 7, true);
      }
      return true;
    }

    var entry = map[e.code];
    if (!entry) return false;
    if (!pressedKeys.has(e.code)) {
      pressedKeys.set(e.code, { row: entry[0], col: entry[1], shift: false });
      setMatrix(entry[0], entry[1], true);
    }
    return true;
  }

  function handleKeyUp(e) {
    var info = pressedKeys.get(e.code);
    if (!info) return false;
    setMatrix(info.row, info.col, false);
    if (info.shift) {
      setMatrix(4, 4, false);
    }
    pressedKeys.delete(e.code);
    return true;
  }

  function clear() {
    pressedKeys.forEach(function (info) {
      setMatrix(info.row, info.col, false);
      if (info.shift) setMatrix(4, 4, false);
    });
    pressedKeys.clear();
    if (autoHolding) {
      setMatrix(autoHolding[0], autoHolding[1], false);
      if (autoHolding[2]) setMatrix(4, 4, false);
      autoHolding = null;
    }
    autoQueue = [];
  }

  function typeString(str) {
    for (var i = 0; i < str.length; i++) {
      autoQueue.push(str[i].toUpperCase());
    }
    autoTimer = 0;
  }

  function tickFrame() {
    if (autoHolding) {
      autoTimer--;
      if (autoTimer <= 0) {
        setMatrix(autoHolding[0], autoHolding[1], false);
        if (autoHolding[2]) setMatrix(4, 4, false);
        autoHolding = null;
        autoTimer = 2; // 2 frames gap between keys
      }
      return;
    }
    if (autoQueue.length > 0) {
      if (autoTimer > 0) {
        autoTimer--;
        return;
      }
      var ch = autoQueue.shift();
      var m = CHAR_MAP[ch];
      if (m) {
        if (m[2]) setMatrix(4, 4, true);
        setMatrix(m[0], m[1], true);
        autoHolding = m;
        autoTimer = 3; // hold 3 frames (~50ms)
      }
    }
  }

  return {
    handleKeyDown: handleKeyDown,
    handleKeyUp: handleKeyUp,
    clear: clear,
    typeString: typeString,
    tickFrame: tickFrame,
    setLayout: function (l) { layout = (l === 'qwerty') ? 'qwerty' : 'azerty'; },
    getLayout: function () { return layout; }
  };
}
