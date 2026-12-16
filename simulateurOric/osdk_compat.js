/*
 * OSDK / XA Assembler Preprocessor & Expression Resolver for simulateurOric-ASM
 * Supports: #define, #ifdef/#ifndef/#else/#endif, // comments, .( .) scopes,
 * +global, &escape, @local, :/:-/:+ unnamed labels, labels without ':',
 * .zero/.text/.data, *=expr, .byt/.byte/.word/.asc/.dsb/.bin, <expr, >expr,
 * and arithmetic expressions (e.g. read+1, SCREEN_BASE+LINE_WIDTH*2, End-Start).
 * Preserves 1-to-1 line numbers for fluorescent PC step-debugging!
 */
'use strict';

var OSDKCompat = (function () {
  var DEFAULT_SYMS = {
    _hires: 0xec33, _text: 0xec21, _cls: 0xccce,
    _rom_hires: 0xec33, _rom_text: 0xec21,
    tmp0: 0x50, tmp1: 0x52, tmp2: 0x54, tmp3: 0x56,
    op1: 0x58, op2: 0x5a
  };

  var MNEMONICS = {
    ADC:1, AND:1, ASL:1, BCC:1, BCS:1, BEQ:1, BIT:1, BMI:1, BNE:1, BPL:1,
    BRK:1, BVC:1, BVS:1, CLC:1, CLD:1, CLI:1, CLV:1, CMP:1, CPX:1, CPY:1,
    DEC:1, DEX:1, DEY:1, EOR:1, INC:1, INX:1, INY:1, JMP:1, JSR:1, LDA:1,
    LDX:1, LDY:1, LSR:1, NOP:1, ORA:1, PHA:1, PHP:1, PLA:1, PLP:1, ROL:1,
    ROR:1, RTI:1, RTS:1, SBC:1, SEC:1, SED:1, SEI:1, STA:1, STX:1, STY:1,
    TAX:1, TAY:1, TSX:1, TXA:1, TXS:1, TYA:1, DCB:1
  };

  var IMPLIED_OPS = {
    BRK:1, CLC:1, CLD:1, CLI:1, CLV:1, DEX:1, DEY:1, INX:1, INY:1,
    NOP:1, PHA:1, PHP:1, PLA:1, PLP:1, RTI:1, RTS:1, SEC:1, SED:1, SEI:1,
    TAX:1, TAY:1, TSX:1, TXA:1, TXS:1, TYA:1
  };

  var BRANCH_OPS = {
    BCC:1, BCS:1, BEQ:1, BMI:1, BNE:1, BPL:1, BVC:1, BVS:1
  };

  function stripComment(line) {
    var inStr = false;
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      if (ch === '"') inStr = !inStr;
      if (!inStr) {
        if (ch === ';') return line.slice(0, i);
        if (ch === '/' && line[i + 1] === '/') return line.slice(0, i);
      }
    }
    return line;
  }

  function splitCsvArgs(str) {
    var args = [];
    var cur = '';
    var inStr = false;
    var depth = 0;
    for (var i = 0; i < str.length; i++) {
      var ch = str[i];
      if (ch === '"') inStr = !inStr;
      if (!inStr) {
        if (ch === '(') depth++;
        else if (ch === ')') depth = Math.max(0, depth - 1);
        else if (ch === ',' && depth === 0) {
          args.push(cur.trim());
          cur = '';
          continue;
        }
      }
      cur += ch;
    }
    if (cur.trim().length > 0) args.push(cur.trim());
    return args;
  }

  function hex2(v) { return '$' + (v & 0xff).toString(16).toUpperCase().padStart(2, '0'); }
  function hex4(v) { return '$' + (v & 0xffff).toString(16).toUpperCase().padStart(4, '0'); }

  function decodeB64Asset(name) {
    if (typeof window !== 'undefined' && window.OSDK_VIRTUAL_FILES) {
      var vf = window.OSDK_VIRTUAL_FILES[name] || window.OSDK_VIRTUAL_FILES[name.replace(/^.*\//, '')];
      if (vf && vf.bytes) return vf.bytes;
    }
    if (typeof OSDK_BIN_ASSETS_B64 !== 'object' || !OSDK_BIN_ASSETS_B64) return null;
    var b64 = OSDK_BIN_ASSETS_B64[name] || OSDK_BIN_ASSETS_B64[name.replace(/^.*\//, '')];
    if (!b64) return null;
    var bin = atob(b64);
    var arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  }

  function evalExpr(exprStr, syms, defines, curPC, unnamedList, lineIdx) {
    var s = exprStr.trim();
    if (!s) return null;

    var unaryLo = false, unaryHi = false;
    if (s[0] === '<') { unaryLo = true; s = s.slice(1).trim(); }
    else if (s[0] === '>') { unaryHi = true; s = s.slice(1).trim(); }

    // Replace unnamed label references :+ / :- / :++ / :--
    if (/^:[-+]+$/.test(s)) {
      var dir = s[1];
      var count = s.length - 1;
      if (dir === '+') {
        var found = 0;
        for (var u = 0; u < unnamedList.length; u++) {
          if (unnamedList[u].line > lineIdx) {
            found++;
            if (found === count) return unnamedList[u].pc;
          }
        }
      } else {
        var foundB = 0;
        for (var u2 = unnamedList.length - 1; u2 >= 0; u2--) {
          if (unnamedList[u2].line <= lineIdx) {
            foundB++;
            if (foundB === count) return unnamedList[u2].pc;
          }
        }
      }
      return null;
    }

    // Expand #define macros iteratively
    for (var pass = 0; pass < 6; pass++) {
      var changed = false;
      s = s.replace(/\b[A-Za-z_][A-Za-z0-9_]*\b/g, function (tok) {
        if (defines[tok] !== undefined) {
          changed = true;
          return '(' + defines[tok] + ')';
        }
        return tok;
      });
      if (!changed) break;
    }

    // Replace '*' (current PC) when standalone
    s = s.replace(/(^|[^0-9A-Za-z_$\]])\*([^0-9A-Za-z_=]|$)/g, '$1' + curPC + '$2');

    // Replace char literals 'A' and "@"
    s = s.replace(/'([^'])'/g, function (_, c) { return String(c.charCodeAt(0)); });
    s = s.replace(/"([^"])"/g, function (_, c) { return String(c.charCodeAt(0)); });

    // Replace $hex and %bin
    s = s.replace(/\$([0-9a-fA-F]+)/g, function (_, h) { return String(parseInt(h, 16)); });
    s = s.replace(/%([01]+)/g, function (_, b) { return String(parseInt(b, 2)); });

    // Replace symbols (labels & DEFAULT_SYMS)
    var unresolved = false;
    s = s.replace(/\b[A-Za-z_][A-Za-z0-9_]*\b/g, function (tok) {
      if (syms[tok] !== undefined) return String(syms[tok]);
      if (DEFAULT_SYMS[tok] !== undefined) return String(DEFAULT_SYMS[tok]);
      unresolved = true;
      return tok;
    });
    if (unresolved) return null;

    // Safe arithmetic evaluation (only digits, spaces, operators, parens)
    if (!/^[0-9+\-*/%&|^~<>()\s]+$/.test(s)) return null;
    try {
      var val = Function('"use strict"; return (' + s + ');')();
      if (typeof val !== 'number' || !isFinite(val)) return null;
      val = Math.floor(val);
      if (unaryLo) return val & 0xff;
      if (unaryHi) return (val >> 8) & 0xff;
      return val;
    } catch (e) {
      return null;
    }
  }

  function estimateInstrSize(mn, argStr, syms, defines, curPC, unnamedList, lineIdx) {
    if (IMPLIED_OPS[mn] || !argStr || argStr.toUpperCase() === 'A') return 1;
    if (BRANCH_OPS[mn]) return 2;
    if (argStr[0] === '#') return 2;
    if (/^\(.*,(X|x)\)$/.test(argStr) || /^\(.*\),(Y|y)$/.test(argStr)) return 2;
    if (/^\(.*\)$/.test(argStr)) return 3;
    var baseArg = argStr.replace(/,\s*[XYxy]$/, '').trim();
    if (/^<[A-Za-z0-9_$]+$/.test(baseArg)) return 2;
    var val = evalExpr(baseArg, syms, defines, curPC, unnamedList, lineIdx);
    if (val !== null && val >= 0 && val <= 0xff && mn !== 'JMP' && mn !== 'JSR') {
      // Check if it was explicitly 4 hex digits like $0050 -> abs
      if (/^\$[0-9a-fA-F]{4}$/.test(baseArg)) return 3;
      return 2;
    }
    return 3;
  }

  function preprocessOSDK(sourceCode) {
    var rawLines = sourceCode.split('\n');
    var defines = {};
    var ifStack = [];
    var cleanedLines = [];

    // Pre-pass: #define, #ifdef, #ifndef, #else, #endif, strip comments
    var includedFiles = {};
    for (var i = 0; i < rawLines.length; i++) {
      var line = stripComment(rawLines[i]).trim();
      var active = ifStack.every(function (x) { return x; });

      var mIfDef = line.match(/^#ifdef\s+([A-Za-z_][A-Za-z0-9_]*)/);
      var mIfNDef = line.match(/^#ifndef\s+([A-Za-z_][A-Za-z0-9_]*)/);
      if (mIfDef) {
        ifStack.push(active && defines[mIfDef[1]] !== undefined);
        cleanedLines.push('');
        continue;
      }
      if (mIfNDef) {
        ifStack.push(active && defines[mIfNDef[1]] === undefined);
        cleanedLines.push('');
        continue;
      }
      if (/^#else\b/.test(line)) {
        if (ifStack.length > 0) {
          var parentActive = ifStack.slice(0, -1).every(function (x) { return x; });
          ifStack[ifStack.length - 1] = parentActive && !ifStack[ifStack.length - 1];
        }
        cleanedLines.push('');
        continue;
      }
      if (/^#endif\b/.test(line)) {
        ifStack.pop();
        cleanedLines.push('');
        continue;
      }
      if (!active) {
        cleanedLines.push('');
        continue;
      }

      var mDef = line.match(/^#define\s+([A-Za-z_][A-Za-z0-9_]*)(?:\s+(.*))?$/);
      if (mDef) {
        defines[mDef[1]] = (mDef[2] !== undefined && mDef[2].trim() !== '') ? mDef[2].trim() : '1';
        cleanedLines.push('');
        continue;
      }

      var mInc = line.match(/^(?:#include|\.include)\s+"([^"]+)"/i);
      if (mInc && typeof window !== 'undefined' && window.OSDK_VIRTUAL_FILES) {
        var incName = mInc[1];
        includedFiles[incName] = true;
        includedFiles[incName.replace(/^.*\//, '')] = true;
        var vfInc = window.OSDK_VIRTUAL_FILES[incName] || window.OSDK_VIRTUAL_FILES[incName.replace(/^.*\//, '')];
        if (vfInc && vfInc.bytes) {
          var incTxt = new TextDecoder().decode(vfInc.bytes).replace(/\r\n/g, '\n');
          var incLines = incTxt.split('\n');
          for (var il = 0; il < incLines.length; il++) {
            cleanedLines.push(stripComment(incLines[il]).trim());
          }
          continue;
        }
      }

      cleanedLines.push(line);
    }

    // Auto-link any extra .s / .asm files from the virtual disk (OSDK multi-file behavior)
    if (typeof window !== 'undefined' && window.OSDK_VIRTUAL_FILES) {
      var vKeys = Object.keys(window.OSDK_VIRTUAL_FILES);
      for (var vk = 0; vk < vKeys.length; vk++) {
        var vName = vKeys[vk];
        if (!/\.(s|asm|inc)$/i.test(vName)) continue;
        if (includedFiles[vName] || includedFiles[vName.replace(/^.*\//, '')]) continue;
        var vfExtra = window.OSDK_VIRTUAL_FILES[vName];
        if (vfExtra && vfExtra.bytes) {
          cleanedLines.push('.text');
          var extraTxt = new TextDecoder().decode(vfExtra.bytes).replace(/\r\n/g, '\n');
          var extraLines = extraTxt.split('\n');
          for (var el = 0; el < extraLines.length; el++) {
            cleanedLines.push(stripComment(extraLines[el]).trim());
          }
        }
      }
    }

    // Parse lines into tokens + scope tracking (.( / .), +, &, @, :)
    var scopeCounter = 0;
    var scopeStack = [0]; // 0 = global
    var currentRoutine = 'global';
    var parsed = [];
    var unnamedList = [];

    for (var j = 0; j < cleanedLines.length; j++) {
      var ln = cleanedLines[j];
      if (!ln) { parsed.push({ kind: 'empty' }); continue; }

      if (ln === '.(') {
        scopeCounter++;
        scopeStack.push(scopeCounter);
        parsed.push({ kind: 'empty' });
        continue;
      }
      if (ln === '.)') {
        if (scopeStack.length > 1) scopeStack.pop();
        parsed.push({ kind: 'empty' });
        continue;
      }
      if (/^\.(text|zero|data|bss)\b/i.test(ln)) {
        var sec = ln.slice(1).toLowerCase().split(/\s+/)[0];
        parsed.push({ kind: 'section', section: sec });
        continue;
      }

      // Check *= expr
      if (/^\*\s*=/.test(ln)) {
        parsed.push({ kind: 'org', expr: ln.replace(/^\*\s*=\s*/, '').trim() });
        continue;
      }

      // Unnamed label ':'
      if (ln === ':') {
        var uEntry = { line: j, pc: 0 };
        unnamedList.push(uEntry);
        parsed.push({ kind: 'unnamed', entry: uEntry });
        continue;
      }

      // Check label with or without ':'
      var curScope = scopeStack[scopeStack.length - 1];
      var lblName = null;
      var rest = ln;

      // Label with explicit ':' (not ':=')
      var mColon = ln.match(/^([+&@]?[A-Za-z_][A-Za-z0-9_]*)\s*:(.*)$/);
      if (mColon) {
        lblName = mColon[1];
        rest = mColon[2].trim();
      } else {
        // Check first token: if not a mnemonic and not a dot-directive, it's a label!
        var mTok = ln.match(/^([+&@]?[A-Za-z_][A-Za-z0-9_]*)(?:\s+(.*))?$/);
        if (mTok) {
          var t1 = mTok[1];
          var up1 = t1.toUpperCase();
          if (!MNEMONICS[up1] && t1[0] !== '.') {
            lblName = t1;
            rest = (mTok[2] || '').trim();
          }
        }
      }

      var resolvedLabel = null;
      if (lblName) {
        if (lblName[0] === '+') {
          resolvedLabel = lblName.slice(1);
        } else if (lblName[0] === '&') {
          var lvl = 0;
          while (lblName[lvl] === '&') lvl++;
          var targetScopeIdx = Math.max(0, scopeStack.length - 1 - lvl);
          var targetScope = scopeStack[targetScopeIdx];
          var cleanName = lblName.slice(lvl);
          resolvedLabel = (targetScope === 0) ? cleanName : ('__s' + targetScope + '_' + cleanName);
        } else if (lblName[0] === '@') {
          resolvedLabel = '__r_' + currentRoutine + '_' + lblName.slice(1);
        } else {
          if (curScope === 0) {
            resolvedLabel = lblName;
            currentRoutine = lblName;
          } else {
            resolvedLabel = '__s' + curScope + '_' + lblName;
          }
        }
      }

      // Parse rest (instruction or directive)
      var item = {
        kind: 'code',
        label: resolvedLabel,
        rawLabel: lblName,
        scopeStack: scopeStack.slice(),
        routine: currentRoutine,
        rest: rest
      };
      parsed.push(item);
    }

    function resolveSymbolName(name, item) {
      if (name[0] === '@') return '__r_' + item.routine + '_' + name.slice(1);
      // Search from innermost scope outward
      for (var k = item.scopeStack.length - 1; k >= 0; k--) {
        var sc = item.scopeStack[k];
        var cand = (sc === 0) ? name : ('__s' + sc + '_' + name);
        if (allDefinedLabels[cand]) return cand;
      }
      return name;
    }

    var allDefinedLabels = {};
    for (var p = 0; p < parsed.length; p++) {
      if (parsed[p].label) allDefinedLabels[parsed[p].label] = true;
    }

    // Two-pass PC & symbol resolution
    var syms = {};
    for (var pass = 0; pass < 3; pass++) {
      var pc = 0x0600;
      var curSec = 'text';
      var savedTextPC = 0x0600;
      var savedZeroPC = 0x0050;

      for (var n = 0; n < parsed.length; n++) {
        var it = parsed[n];
        if (it.kind === 'empty') continue;
        if (it.kind === 'section') {
          if (it.section === 'zero' && curSec !== 'zero') {
            savedTextPC = pc;
            curSec = 'zero';
            pc = savedZeroPC;
          } else if (it.section !== 'zero' && curSec === 'zero') {
            savedZeroPC = pc;
            curSec = it.section;
            pc = savedTextPC;
          } else {
            curSec = it.section;
          }
          continue;
        }
        if (it.kind === 'org') {
          var orgVal = evalExpr(it.expr, syms, defines, pc, unnamedList, n);
          if (orgVal !== null) pc = orgVal & 0xffff;
          continue;
        }
        if (it.kind === 'unnamed') {
          it.entry.pc = pc;
          continue;
        }
        if (it.label) {
          syms[it.label] = pc;
        }
        if (!it.rest) continue;

        var mOp = it.rest.match(/^(\.?[A-Za-z]+)(?:\s+(.*))?$/);
        if (!mOp) continue;
        var op = mOp[1].toUpperCase();
        var arg = (mOp[2] || '').trim();

        if (op === '.BYT' || op === '.BYTE' || op === '.ASC' || op === 'DCB') {
          var args = splitCsvArgs(arg);
          var byteCount = 0;
          for (var a = 0; a < args.length; a++) {
            if (args[a][0] === '"' && args[a][args[a].length - 1] === '"') {
              byteCount += args[a].length - 2;
            } else {
              byteCount += 1;
            }
          }
          pc = (pc + byteCount) & 0xffff;
        } else if (op === '.WORD') {
          pc = (pc + splitCsvArgs(arg).length * 2) & 0xffff;
        } else if (op === '.DSB') {
          var dArgs = splitCsvArgs(arg);
          var cnt = evalExpr(dArgs[0], syms, defines, pc, unnamedList, n);
          if (cnt !== null && cnt > 0) pc = (pc + cnt) & 0xffff;
        } else if (op === '.BIN') {
          var bArgs = splitCsvArgs(arg);
          var bLen = evalExpr(bArgs[1] || '0', syms, defines, pc, unnamedList, n);
          if (bLen !== null && bLen > 0) pc = (pc + bLen) & 0xffff;
        } else if (MNEMONICS[op]) {
          // Rewrite scoped symbol names in arg before size check
          var scopedArg = arg.replace(/(@?[A-Za-z_][A-Za-z0-9_]*)/g, function (tok) {
            if (defines[tok] !== undefined) return tok;
            if (tok.toUpperCase() === 'A' || tok.toUpperCase() === 'X' || tok.toUpperCase() === 'Y') return tok;
            return resolveSymbolName(tok, it);
          });
          pc = (pc + estimateInstrSize(op, scopedArg, syms, defines, pc, unnamedList, n)) & 0xffff;
        }
      }
    }

    // Emit 6502js-compatible lines (exact 1-to-1 line count!)
    var outLines = [];
    var pc2 = 0x0600;
    var curSec2 = 'text';
    var savedTextPC2 = 0x0600;
    var savedZeroPC2 = 0x0050;

    for (var n2 = 0; n2 < parsed.length; n2++) {
      var it2 = parsed[n2];
      if (it2.kind === 'empty' || it2.kind === 'unnamed') {
        outLines.push('');
        continue;
      }
      if (it2.kind === 'section') {
        if (it2.section === 'zero' && curSec2 !== 'zero') {
          savedTextPC2 = pc2;
          curSec2 = 'zero';
          pc2 = savedZeroPC2;
          outLines.push('*=' + hex4(pc2));
        } else if (it2.section !== 'zero' && curSec2 === 'zero') {
          savedZeroPC2 = pc2;
          curSec2 = it2.section;
          pc2 = savedTextPC2;
          outLines.push('*=' + hex4(pc2));
        } else {
          curSec2 = it2.section;
          outLines.push('');
        }
        continue;
      }
      if (it2.kind === 'org') {
        var ov = evalExpr(it2.expr, syms, defines, pc2, unnamedList, n2);
        if (ov !== null) {
          pc2 = ov & 0xffff;
          outLines.push('*=' + hex4(pc2));
        } else {
          outLines.push('');
        }
        continue;
      }

      var prefix = it2.label ? (it2.label + ': ') : '';
      if (!it2.rest) {
        outLines.push(prefix.trim());
        continue;
      }

      var mOp2 = it2.rest.match(/^(\.?[A-Za-z]+)(?:\s+(.*))?$/);
      if (!mOp2) { outLines.push(prefix.trim()); continue; }
      var op2 = mOp2[1].toUpperCase();
      var arg2 = (mOp2[2] || '').trim();

      if (op2 === '.BYT' || op2 === '.BYTE' || op2 === '.ASC' || op2 === 'DCB') {
        var args2 = splitCsvArgs(arg2);
        var bytesOut = [];
        for (var a2 = 0; a2 < args2.length; a2++) {
          var itemStr = args2[a2];
          if (itemStr[0] === '"' && itemStr[itemStr.length - 1] === '"') {
            var strVal = itemStr.slice(1, -1);
            for (var c2 = 0; c2 < strVal.length; c2++) bytesOut.push(hex2(strVal.charCodeAt(c2)));
          } else {
            var ev = evalExpr(itemStr, syms, defines, pc2, unnamedList, n2);
            bytesOut.push(hex2(ev !== null ? ev : 0));
          }
        }
        pc2 = (pc2 + bytesOut.length) & 0xffff;
        outLines.push(prefix + 'DCB ' + bytesOut.join(', '));
      } else if (op2 === '.WORD') {
        var wArgs = splitCsvArgs(arg2);
        var wBytes = [];
        for (var wi = 0; wi < wArgs.length; wi++) {
          var wv = evalExpr(wArgs[wi], syms, defines, pc2, unnamedList, n2) || 0;
          wBytes.push(hex2(wv & 0xff), hex2((wv >> 8) & 0xff));
        }
        pc2 = (pc2 + wBytes.length) & 0xffff;
        outLines.push(prefix + 'DCB ' + wBytes.join(', '));
      } else if (op2 === '.DSB') {
        var dArgs2 = splitCsvArgs(arg2);
        var cnt2 = evalExpr(dArgs2[0], syms, defines, pc2, unnamedList, n2) || 0;
        var fill2 = dArgs2[1] ? (evalExpr(dArgs2[1], syms, defines, pc2, unnamedList, n2) || 0) : 0;
        if (curSec2 === 'zero') {
          pc2 = (pc2 + cnt2) & 0xffff;
          outLines.push(prefix + '*=' + hex4(pc2));
        } else {
          var dBytes = [];
          for (var di = 0; di < cnt2; di++) dBytes.push(hex2(fill2));
          pc2 = (pc2 + cnt2) & 0xffff;
          outLines.push(prefix + (dBytes.length ? ('DCB ' + dBytes.join(', ')) : ''));
        }
      } else if (op2 === '.BIN') {
        var bArgs2 = splitCsvArgs(arg2);
        var off2 = evalExpr(bArgs2[0] || '0', syms, defines, pc2, unnamedList, n2) || 0;
        var len2 = evalExpr(bArgs2[1] || '0', syms, defines, pc2, unnamedList, n2) || 0;
        var fname = (bArgs2[2] || '').replace(/"/g, '').trim();
        var binArr = decodeB64Asset(fname);
        var bOut = [];
        if (binArr) {
          var endIdx = (len2 > 0) ? Math.min(binArr.length, off2 + len2) : binArr.length;
          for (var bi = off2; bi < endIdx; bi++) bOut.push(hex2(binArr[bi]));
        }
        pc2 = (pc2 + bOut.length) & 0xffff;
        outLines.push(prefix + (bOut.length ? ('DCB ' + bOut.join(', ')) : ''));
      } else if (MNEMONICS[op2]) {
        // Resolve operand expressions
        var finalArg = arg2;
        if (arg2) {
          var isImm = (arg2[0] === '#');
          var exprPart = isImm ? arg2.slice(1).trim() : arg2;
          var idxSuffix = '';
          var isIndX = /^\(.*,X\)$/i.test(exprPart);
          var isIndY = /^\(.*\),Y$/i.test(exprPart);
          var isInd = !isIndX && !isIndY && /^\(.*\)$/.test(exprPart);

          if (!isImm && !isIndX && !isIndY && !isInd) {
            var mIdx = exprPart.match(/^(.*),\s*([XYxy])$/);
            if (mIdx) {
              exprPart = mIdx[1].trim();
              idxSuffix = ',' + mIdx[2].toUpperCase();
            }
          } else if (isIndX) {
            exprPart = exprPart.slice(1, exprPart.lastIndexOf(',')).trim();
          } else if (isIndY) {
            exprPart = exprPart.slice(1, exprPart.lastIndexOf(')')).trim();
          } else if (isInd) {
            exprPart = exprPart.slice(1, -1).trim();
          }

          var scopedExpr = exprPart.replace(/(@?[A-Za-z_][A-Za-z0-9_]*)/g, function (tok) {
            if (defines[tok] !== undefined) return tok;
            return resolveSymbolName(tok, it2);
          });

          var evVal = evalExpr(scopedExpr, syms, defines, pc2, unnamedList, n2);
          if (BRANCH_OPS[op2]) {
            if (/^:[-+]+$/.test(scopedExpr) && evVal !== null) {
              var relB = (evVal - (pc2 + 2)) & 0xff;
              var brOp = { BPL:0x10, BMI:0x30, BVC:0x50, BVS:0x70, BCC:0x90, BCS:0xB0, BNE:0xD0, BEQ:0xF0 }[op2];
              pc2 = (pc2 + 2) & 0xffff;
              outLines.push(prefix + 'DCB ' + hex2(brOp) + ', ' + hex2(relB));
              continue;
            }
            finalArg = scopedExpr;
          } else if (evVal !== null) {
            if (isImm) {
              finalArg = '#' + hex2(evVal);
            } else if (isIndX) {
              finalArg = '(' + hex2(evVal) + ',X)';
            } else if (isIndY) {
              finalArg = '(' + hex2(evVal) + '),Y';
            } else if (isInd) {
              finalArg = '(' + hex4(evVal) + ')';
            } else {
              var sz = estimateInstrSize(op2, scopedExpr + idxSuffix, syms, defines, pc2, unnamedList, n2);
              finalArg = ((sz === 2 && evVal >= 0 && evVal <= 0xff) ? hex2(evVal) : hex4(evVal)) + idxSuffix;
            }
          }
        }
        var sz2 = estimateInstrSize(op2, finalArg, syms, defines, pc2, unnamedList, n2);
        pc2 = (pc2 + sz2) & 0xffff;
        outLines.push(prefix + op2 + (finalArg ? (' ' + finalArg) : ''));
      } else {
        outLines.push(prefix.trim());
      }
    }

    return outLines.join('\n');
  }

  return {
    preprocessOSDK: preprocessOSDK
  };
})();
