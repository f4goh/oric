/*
 * Oric Atmos BASIC Tokenizer / Detokenizer + HEX & HLP Viewer/Editor
 */
'use strict';

(function (global) {
  // Oric Atmos BASIC 1.1 tokens ($80..$F3)
  var TOKENS = {
    0x80: 'END', 0x81: 'EDIT', 0x82: 'STORE', 0x83: 'RECALL',
    0x84: 'TRON', 0x85: 'TROFF', 0x86: 'POP', 0x87: 'PLOT',
    0x88: 'PULL', 0x89: 'LORES', 0x8a: 'DOKE', 0x8b: 'REPEAT',
    0x8c: 'UNTIL', 0x8d: 'FOR', 0x8e: 'LLIST', 0x8f: 'LPRINT',
    0x90: 'NEXT', 0x91: 'DATA', 0x92: 'INPUT', 0x93: 'DIM',
    0x94: 'CLS', 0x95: 'READ', 0x96: 'LET', 0x97: 'GOTO',
    0x98: 'RUN', 0x99: 'IF', 0x9a: 'RESTORE', 0x9b: 'GOSUB',
    0x9c: 'RETURN', 0x9d: 'REM', 0x9e: 'HIMEM', 0x9f: 'GRAB',
    0xa0: 'RELEASE', 0xa1: 'TEXT', 0xa2: 'HIRES', 0xa3: 'SHOOT',
    0xa4: 'EXPLODE', 0xa5: 'ZAP', 0xa6: 'PING', 0xa7: 'SOUND',
    0xa8: 'MUSIC', 0xa9: 'PLAY', 0xaa: 'CURSET', 0xab: 'CURMOV',
    0xac: 'DRAW', 0xad: 'CIRCLE', 0xae: 'PATTERN', 0xaf: 'FILL',
    0xb0: 'CHAR', 0xb1: 'PAPER', 0xb2: 'INK', 0xb3: 'STOP',
    0xb4: 'ON', 0xb5: 'WAIT', 0xb6: 'CLOAD', 0xb7: 'CSAVE',
    0xb8: 'DEF', 0xb9: 'POKE', 0xba: 'PRINT', 0xbb: 'CONT',
    0xbc: 'LIST', 0xbd: 'CLEAR', 0xbe: 'GET', 0xbf: 'CALL',
    0xc0: 'NEW', 0xc1: 'TAB(', 0xc2: 'TO', 0xc3: 'FN',
    0xc4: 'SPC(', 0xc5: '@', 0xc6: 'AUTO', 0xc7: 'ELSE',
    0xc8: 'THEN', 0xc9: 'NOT', 0xca: 'STEP', 0xcb: '+',
    0xcc: '-', 0xcd: '*', 0xce: '/', 0xcf: '^',
    0xd0: 'AND', 0xd1: 'OR', 0xd2: '>', 0xd3: '=',
    0xd4: '<', 0xd5: 'SGN', 0xd6: 'INT', 0xd7: 'ABS',
    0xd8: 'USR', 0xd9: 'FRE', 0xda: 'POS', 0xdb: 'HEX$',
    0xdc: '&', 0xdd: 'SQR', 0xde: 'RND', 0xdf: 'LN',
    0xe0: 'EXP', 0xe1: 'COS', 0xe2: 'SIN', 0xe3: 'TAN',
    0xe4: 'ATN', 0xe5: 'PEEK', 0xe6: 'DEEK', 0xe7: 'LOG',
    0xe8: 'LEN', 0xe9: 'STR$', 0xea: 'VAL', 0xeb: 'ASC',
    0xec: 'CHR$', 0xed: 'LEFT$', 0xee: 'RIGHT$', 0xef: 'MID$',
    0xf0: 'GO', 0xf1: 'SCRN', 0xf2: 'KEY$', 0xf3: 'POINT'
  };

  // Build reverse lookup sorted by longest keyword first
  var KEYWORD_LIST = Object.keys(TOKENS).map(function (k) {
    return { code: parseInt(k, 10), kw: TOKENS[k] };
  }).sort(function (a, b) {
    return b.kw.length - a.kw.length;
  });

  function detokenize(bytes) {
    var lines = [];
    var hasUnknown = false;
    var i = 0;
    while (i + 3 < bytes.length) {
      var nextPtr = bytes[i] | (bytes[i + 1] << 8);
      if (nextPtr === 0) break;
      var lineNo = bytes[i + 2] | (bytes[i + 3] << 8);
      i += 4;
      var text = '';
      var inQuotes = false;
      var inRem = false;
      while (i < bytes.length && bytes[i] !== 0) {
        var b = bytes[i++];
        if (b === 0x22) inQuotes = !inQuotes;
        if (!inQuotes && !inRem && b >= 0x80) {
          var tok = TOKENS[b];
          if (tok) {
            if (b === 0x9d) inRem = true; // REM
            text += tok;
          } else {
            hasUnknown = true;
            text += '\\x' + b.toString(16).toUpperCase().padStart(2, '0');
          }
        } else {
          if (b >= 0x20 && b < 0x7f) {
            text += String.fromCharCode(b);
          } else {
            hasUnknown = true;
            text += '\\x' + b.toString(16).toUpperCase().padStart(2, '0');
          }
        }
      }
      if (i < bytes.length && bytes[i] === 0) i++;
      lines.push(lineNo + ' ' + text);
    }
    return { text: lines.join('\n'), hasUnknown: hasUnknown };
  }

  function tokenize(text, startAddr) {
    var base = (typeof startAddr === 'number' && startAddr > 0) ? startAddr : 0x0501;
    var rawLines = text.replace(/\r\n/g, '\n').split('\n');
    var encodedLines = [];
    var addr = base;

    for (var li = 0; li < rawLines.length; li++) {
      var line = rawLines[li].trim();
      if (!line) continue;
      var m = line.match(/^(\d+)\s*(.*)$/);
      if (!m) {
        return { error: 'Numéro de ligne BASIC invalide (utiliser "NUMERO_LIGNE programme") à la ligne ' + (li + 1) };
      }
      var lineNo = parseInt(m[1], 10);
      if (lineNo < 0 || lineNo > 65535) {
        return { error: 'Numéro de ligne BASIC hors plage (0..65535) : ' + lineNo };
      }
      var body = m[2];
      var out = [];
      var inQuotes = false;
      var inRem = false;
      var inData = false;
      var p = 0;

      while (p < body.length) {
        // Handle \xNN escape
        if (body[p] === '\\' && body[p + 1] === 'x' && /^[0-9a-fA-F]{2}$/.test(body.substr(p + 2, 2))) {
          out.push(parseInt(body.substr(p + 2, 2), 16));
          p += 4;
          continue;
        }
        if (body[p] === '"') {
          inQuotes = !inQuotes;
          out.push(0x22);
          p++;
          continue;
        }
        if (inQuotes || inRem || inData) {
          out.push(body.charCodeAt(p) & 0x7f);
          if (inData && body[p] === ':') inData = false;
          p++;
          continue;
        }
        // Try matching a BASIC keyword (case-insensitive)
        var upperSlice = body.slice(p).toUpperCase();
        var matched = null;
        for (var k = 0; k < KEYWORD_LIST.length; k++) {
          var kw = KEYWORD_LIST[k].kw;
          if (upperSlice.startsWith(kw)) {
            matched = KEYWORD_LIST[k];
            break;
          }
        }
        if (matched) {
          out.push(matched.code);
          if (matched.code === 0x9d) inRem = true;  // REM
          if (matched.code === 0x91) inData = true; // DATA
          p += matched.kw.length;
        } else {
          out.push(body.charCodeAt(p) & 0x7f);
          p++;
        }
      }
      out.push(0x00); // End of line
      addr += 4 + out.length;
      encodedLines.push({ nextPtr: addr, lineNo: lineNo, bytes: out });
    }

    var totalLen = 2; // trailing 00 00
    for (var i = 0; i < encodedLines.length; i++) {
      totalLen += 4 + encodedLines[i].bytes.length;
    }
    var result = new Uint8Array(totalLen);
    var pos = 0;
    for (var j = 0; j < encodedLines.length; j++) {
      var el = encodedLines[j];
      result[pos++] = el.nextPtr & 0xff;
      result[pos++] = (el.nextPtr >> 8) & 0xff;
      result[pos++] = el.lineNo & 0xff;
      result[pos++] = (el.lineNo >> 8) & 0xff;
      result.set(el.bytes, pos);
      pos += el.bytes.length;
    }
    result[pos++] = 0x00;
    result[pos++] = 0x00;
    return { bytes: result };
  }

  function formatHex(bytes) {
    var lines = [];
    for (var i = 0; i < bytes.length; i += 16) {
      var hexParts = [];
      for (var j = 0; j < 16 && i + j < bytes.length; j++) {
        hexParts.push(bytes[i + j].toString(16).toUpperCase().padStart(2, '0'));
      }
      lines.push(hexParts.join(' '));
    }
    return lines.join('\n');
  }

  function parseHex(text) {
    var cleaned = text.trim();
    if (!cleaned) return { bytes: new Uint8Array(0) };
    var tokens = cleaned.split(/\s+/);
    var out = new Uint8Array(tokens.length);
    for (var i = 0; i < tokens.length; i++) {
      if (!/^[0-9a-fA-F]{2}$/.test(tokens[i])) {
        return { error: 'Format HEX invalide (utiliser des paires comme "3A" par octet)' };
      }
      out[i] = parseInt(tokens[i], 16);
    }
    return { bytes: out };
  }

  function formatHlp(bytes) {
    // Oric 40x28 screen dump (1120 bytes or fewer)
    var lines = [];
    for (var row = 0; row < 28; row++) {
      var off = row * 40;
      if (off >= bytes.length) break;
      var line = '';
      for (var col = 0; col < 40 && off + col < bytes.length; col++) {
        var b = bytes[off + col] & 0x7f;
        if (b >= 0x20 && b < 0x7f) line += String.fromCharCode(b);
        else line += ' ';
      }
      lines.push(line);
    }
    return lines.join('\n');
  }

  global.OricBasicCodec = {
    detokenize: detokenize,
    tokenize: tokenize,
    formatHex: formatHex,
    parseHex: parseHex,
    formatHlp: formatHlp
  };
})(window);
