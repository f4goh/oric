/*
 * AY-3-8910 / YM2149 PSG Emulator + WebAudio Output for Oric Atmos
 * Faithful port of emu2149 (Mitsutaka Okazaki)
 */
'use strict';

function AY38910() {
  // AY-3-8910 16-step logarithmic volume table (expanded to 32 indices)
  var VOLTBL_AY = [
    0x00, 0x00, 0x03, 0x03, 0x04, 0x04, 0x06, 0x06,
    0x09, 0x09, 0x0D, 0x0D, 0x12, 0x12, 0x1D, 0x1D,
    0x22, 0x22, 0x37, 0x37, 0x4D, 0x4D, 0x62, 0x62,
    0x82, 0x82, 0xA6, 0xA6, 0xD0, 0xD0, 0xFF, 0xFF
  ];

  var REG_MASK = [
    0xff, 0x0f, 0xff, 0x0f, 0xff, 0x0f, 0x1f, 0x3f,
    0x1f, 0x1f, 0x1f, 0xff, 0xff, 0x0f, 0xff, 0xff
  ];

  var CLOCK_HZ = 1000000; // Oric PSG clock = 1 MHz
  var sampleRate = 44100;

  var regs = new Uint8Array(16);
  var adr = 0;

  // Tone channels
  var freq = [0, 0, 0];
  var count = [0, 0, 0];
  var edge = [0, 0, 0];
  var volume = [0, 0, 0];
  var tmask = [1, 1, 1];
  var nmask = [1, 1, 1];
  var tEn = [0, 0, 0];

  // Noise
  var noiseSeed = 1;
  var noiseCount = 0;
  var noiseFreq = 0;
  var noiseScaler = 0;

  // Envelope
  var envPtr = 0;
  var envCount = 0;
  var envFreq = 0;
  var envPause = 0;
  var envContinue = 0;
  var envAttack = 0;
  var envAlt = 0;
  var envHold = 0;
  var envVolume = 0;

  // Fixed-point timing (emu2149 style: base_count >> 24 = integer PSG ticks at CLOCK_HZ / 8 = 125 kHz)
  var GETA_BITS = 24;
  var STEP_MASK = (1 << GETA_BITS) - 1;
  var baseIncr = Math.floor((CLOCK_HZ * (1 << GETA_BITS)) / 8 / sampleRate);
  var baseCount = 0;

  // WebAudio state
  var audioCtx = null;
  var scriptNode = null;
  var muted = false;
  var masterVolume = 0.5;

  // Ring buffer for cycle-accurate audio samples
  var RING_SIZE = 32768;
  var ringBuf = new Float32Array(RING_SIZE);
  var ringHead = 0;
  var ringTail = 0;
  var cycleAccum = 0;
  var lastSample = 0;

  // DC-offset removal high-pass filter
  var dcPrevIn = 0;
  var dcPrevOut = 0;

  function reset() {
    regs.fill(0);
    regs[7] = 0x3f;
    adr = 0;

    for (var i = 0; i < 3; i++) {
      freq[i] = 0;
      count[i] = 0;
      edge[i] = 0;
      volume[i] = 0;
      tmask[i] = 1;
      nmask[i] = 1;
      tEn[i] = 0;
    }

    noiseSeed = 1;
    noiseCount = 0;
    noiseFreq = 0;
    noiseScaler = 0;

    envPtr = 0;
    envCount = 0;
    envFreq = 0;
    envPause = 0;
    envContinue = 0;
    envAttack = 0;
    envAlt = 0;
    envHold = 0;
    envVolume = 0;

    baseCount = 0;
    ringHead = 0;
    ringTail = 0;
    cycleAccum = 0;
    lastSample = 0;
    dcPrevIn = 0;
    dcPrevOut = 0;
  }

  function writeReg(reg, val) {
    reg &= 0x0f;
    val &= REG_MASK[reg];
    regs[reg] = val;

    switch (reg) {
      case 0:
      case 1:
        freq[0] = (regs[0] | ((regs[1] & 0x0f) << 8)) & 0xfff;
        break;
      case 2:
      case 3:
        freq[1] = (regs[2] | ((regs[3] & 0x0f) << 8)) & 0xfff;
        break;
      case 4:
      case 5:
        freq[2] = (regs[4] | ((regs[5] & 0x0f) << 8)) & 0xfff;
        break;
      case 6:
        noiseFreq = (val & 0x1f) << 1;
        break;
      case 7:
        tmask[0] = (val & 1) ? 1 : 0;
        tmask[1] = (val & 2) ? 1 : 0;
        tmask[2] = (val & 4) ? 1 : 0;
        nmask[0] = (val & 8) ? 1 : 0;
        nmask[1] = (val & 16) ? 1 : 0;
        nmask[2] = (val & 32) ? 1 : 0;
        break;
      case 8:
      case 9:
      case 10: {
        var ch = reg - 8;
        volume[ch] = (val & 0x0f) << 1;
        tEn[ch] = (val & 0x10) ? 1 : 0;
        break;
      }
      case 11:
      case 12:
        envFreq = (regs[11] | (regs[12] << 8)) & 0xffff;
        break;
      case 13:
        envContinue = (val >> 3) & 1;
        envAttack = (val >> 2) & 1;
        envAlt = (val >> 1) & 1;
        envHold = val & 1;
        envPtr = envAttack ? 0 : 0x1f;
        envCount = 0;
        envPause = 0;
        envVolume = VOLTBL_AY[envPtr];
        break;
      default:
        break;
    }
  }

  function writeIO(mode, val) {
    if (mode === 0) {
      adr = val & 0x0f;
    } else {
      writeReg(adr, val);
    }
  }

  function readReg() {
    return regs[adr & 0x0f];
  }

  function calcSample() {
    baseCount += baseIncr;
    var incr = (baseCount >>> GETA_BITS);
    baseCount &= STEP_MASK;

    // Envelope (125 kHz / envFreq)
    envCount += incr;
    if (envCount >= envFreq) {
      if (!envPause) {
        if (envAttack) envPtr = (envPtr + 1) & 0x3f;
        else envPtr = (envPtr + 0x3f) & 0x3f;

        if (envPtr & 0x20) {
          if (envContinue) {
            if (envAlt ^ envHold) envAttack ^= 1;
            if (envHold) envPause = 1;
            envPtr = envAttack ? 0 : 0x1f;
          } else {
            envPause = 1;
            envPtr = 0;
          }
        }
        envVolume = VOLTBL_AY[envPtr & 0x1f];
      }
      if (envFreq >= incr) envCount -= envFreq;
      else envCount = 0;
    }

    // Noise (125 kHz / noiseFreq)
    noiseCount += incr;
    if (noiseCount >= noiseFreq) {
      noiseScaler ^= 1;
      if (noiseScaler) {
        if (noiseSeed & 1) {
          noiseSeed ^= 0x24000;
        }
        noiseSeed >>>= 1;
      }
      if (noiseFreq >= incr) noiseCount -= noiseFreq;
      else noiseCount = 0;
    }
    var noise = noiseSeed & 1;

    // Tone channels
    var mix = 0;
    for (var i = 0; i < 3; i++) {
      count[i] += incr;
      if (count[i] >= freq[i]) {
        edge[i] ^= 1;
        if (freq[i] >= incr) count[i] -= freq[i];
        else count[i] = 0;
      }
      // Low period (<= 1) acts as DC level (used for Oric keyclicks / PING)
      if (freq[i] <= 1) edge[i] = 1;

      var out = (edge[i] | tmask[i]) & (noise | nmask[i]);
      if (out) {
        var vol = tEn[i] ? envVolume : VOLTBL_AY[volume[i]];
        mix += vol;
      }
    }

    var raw = mix / (3 * 255);
    var filtered = raw - dcPrevIn + 0.995 * dcPrevOut;
    dcPrevIn = raw;
    dcPrevOut = filtered;
    return filtered;
  }

  function stepCycles(cycles) {
    if (!audioCtx) return;
    cycleAccum += cycles * sampleRate;
    while (cycleAccum >= CLOCK_HZ) {
      cycleAccum -= CLOCK_HZ;
      var s = calcSample();
      var nextHead = (ringHead + 1) & (RING_SIZE - 1);
      if (nextHead === ringTail) {
        ringTail = (ringTail + 1) & (RING_SIZE - 1); // keep freshest audio
      }
      ringBuf[ringHead] = s;
      ringHead = nextHead;
    }
  }

  function initAudio() {
    if (audioCtx) {
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(function () {});
      }
      return;
    }
    var AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      audioCtx = new AudioCtx();
      sampleRate = audioCtx.sampleRate || 44100;
      baseIncr = Math.floor((CLOCK_HZ * (1 << GETA_BITS)) / 8 / sampleRate);

      scriptNode = audioCtx.createScriptProcessor(1024, 0, 1);
      scriptNode.onaudioprocess = function (e) {
        var out = e.outputBuffer.getChannelData(0);
        var len = out.length;
        var vol = muted ? 0 : masterVolume;
        for (var i = 0; i < len; i++) {
          if (ringTail !== ringHead) {
            lastSample = ringBuf[ringTail];
            ringTail = (ringTail + 1) & (RING_SIZE - 1);
          } else {
            // Smoothly generate from current PSG state on underrun (no crackles!)
            lastSample = calcSample();
          }
          out[i] = lastSample * vol;
        }
      };
      scriptNode.connect(audioCtx.destination);
    } catch (err) {
      console.warn('WebAudio unavailable:', err);
    }
  }

  reset();

  return {
    reset: reset,
    writeIO: writeIO,
    writeReg: writeReg,
    readReg: readReg,
    stepCycles: stepCycles,
    initAudio: initAudio,
    setMuted: function (m) { muted = !!m; },
    isMuted: function () { return muted; },
    setVolume: function (v) { masterVolume = Math.max(0, Math.min(1, v)); },
    getRegs: function () { return regs; }
  };
}
