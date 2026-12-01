/* ==========================================================================
   PRISMA · 折光弹球局 — Procedural Web Audio Synthesizer
   Zero external assets; crystalline pentatonic combo melodies & arcade SFX.
   ========================================================================== */

(function (global) {
  'use strict';

  const STORAGE_KEY_MUTE = 'prisma_pinball_muted';

  // Lydian / Pentatonic hybrid scale frequencies (Hz) for euphoric rising combos
  const COMBO_SCALE = [
    261.63, // C4
    293.66, // D4
    329.63, // E4
    392.00, // G4
    440.00, // A4
    523.25, // C5
    587.33, // D5
    659.25, // E5
    739.99, // F#5 (Lydian sparkle)
    783.99, // G5
    880.00, // A5
    987.77, // B5
    1046.50, // C6
    1174.66, // D6
    1318.51, // E6
    1479.98, // F#6
    1567.98, // G6
    1760.00  // A6
  ];

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.muted = false;
      this.lastHitTime = 0;

      try {
        this.muted = localStorage.getItem(STORAGE_KEY_MUTE) === '1';
      } catch (_) {
        this.muted = false;
      }
    }

    init() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        return true;
      }
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return false;
      try {
        this.ctx = new AudioCtx();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.42;

        // Subtle master compressor to prevent clipping during huge chain reactions
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -16;
        comp.knee.value = 18;
        comp.ratio.value = 6;
        comp.attack.value = 0.003;
        comp.release.value = 0.14;

        this.master.connect(comp);
        comp.connect(this.ctx.destination);
        return true;
      } catch (_) {
        return false;
      }
    }

    isMuted() {
      return this.muted;
    }

    setMuted(val) {
      this.muted = !!val;
      try {
        localStorage.setItem(STORAGE_KEY_MUTE, this.muted ? '1' : '0');
      } catch (_) {}
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(this.muted ? 0 : 0.42, this.ctx.currentTime, 0.02);
      }
      return this.muted;
    }

    toggleMute() {
      this.init();
      return this.setMuted(!this.muted);
    }

    _ready() {
      if (this.muted) return false;
      if (!this.ctx) {
        if (!this.init()) return false;
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx && this.ctx.state === 'running';
    }

    _tone(freq, {
      type = 'sine',
      duration = 0.22,
      gain = 0.22,
      delay = 0,
      endFreq = null,
      attack = 0.005
    } = {}) {
      if (!this._ready()) return;
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
      }

      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(gain, now + attack);
      env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(env);
      env.connect(this.master);

      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    _noise(duration = 0.16, { gain = 0.18, filterFreq = 1200, filterType = 'bandpass', delay = 0 } = {}) {
      if (!this._ready()) return;
      const now = this.ctx.currentTime + delay;
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
      const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.45));
      }

      const src = this.ctx.createBufferSource();
      src.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(filterFreq, now);

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(gain, now);
      env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      src.connect(filter);
      filter.connect(env);
      env.connect(this.master);

      src.start(now);
      src.stop(now + duration + 0.02);
    }

    playLaunch() {
      this._tone(190, { type: 'triangle', duration: 0.16, gain: 0.24, endFreq: 560 });
      this._tone(420, { type: 'sine', duration: 0.12, gain: 0.12, endFreq: 880, delay: 0.02 });
    }

    playWallBounce() {
      const now = performance.now();
      if (now - this.lastHitTime < 22) return;
      this.lastHitTime = now;
      this._tone(180, { type: 'sine', duration: 0.07, gain: 0.1, endFreq: 110 });
    }

    playPegHit(type, combo = 1, overdrive = false) {
      if (!this._ready()) return;
      const idx = Math.min(COMBO_SCALE.length - 1, Math.max(0, combo - 1));
      const baseFreq = COMBO_SCALE[idx] * (overdrive ? 1.122 : 1.0);

      if (type === 'gold') {
        // Radiant crystalline fifth chord
        this._tone(baseFreq, { type: 'triangle', duration: 0.34, gain: 0.24 });
        this._tone(baseFreq * 1.5, { type: 'sine', duration: 0.38, gain: 0.16, delay: 0.015 });
        this._tone(baseFreq * 2.0, { type: 'sine', duration: 0.22, gain: 0.1, delay: 0.03 });
      } else if (type === 'prism') {
        // Shimmering chromatic dispersion arpeggio
        this._tone(baseFreq, { type: 'sine', duration: 0.26, gain: 0.2 });
        this._tone(baseFreq * 1.25, { type: 'triangle', duration: 0.28, gain: 0.16, delay: 0.035 });
        this._tone(baseFreq * 1.5, { type: 'sine', duration: 0.32, gain: 0.14, delay: 0.07 });
      } else if (type === 'nova') {
        // Deep punchy cosmic detonation
        this._tone(140, { type: 'sawtooth', duration: 0.38, gain: 0.3, endFreq: 34 });
        this._tone(85, { type: 'sine', duration: 0.45, gain: 0.34, endFreq: 28 });
        this._noise(0.32, { gain: 0.24, filterFreq: 680, filterType: 'lowpass' });
      } else if (type === 'tesla') {
        // High-voltage electric zap
        this._tone(960, { type: 'sawtooth', duration: 0.12, gain: 0.14, endFreq: 260 });
        this._tone(1480, { type: 'square', duration: 0.09, gain: 0.08, endFreq: 640, delay: 0.03 });
        this._noise(0.14, { gain: 0.16, filterFreq: 2800, filterType: 'bandpass' });
      } else {
        // Clean crystalline cyan ping
        this._tone(baseFreq, { type: 'sine', duration: 0.22, gain: 0.2 });
        this._tone(baseFreq * 2.0, { type: 'triangle', duration: 0.1, gain: 0.07 });
      }
    }

    playPopCascade(index = 0) {
      const freq = COMBO_SCALE[Math.min(COMBO_SCALE.length - 1, 5 + (index % 12))];
      this._tone(freq, { type: 'sine', duration: 0.12, gain: 0.11, endFreq: freq * 1.15 });
    }

    playCatchOrb() {
      // Uplifting emerald free-ball chime
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, i) => {
        this._tone(f, { type: 'triangle', duration: 0.26, gain: 0.18, delay: i * 0.055 });
      });
    }

    playPulseBlast() {
      this._tone(120, { type: 'sine', duration: 0.26, gain: 0.32, endFreq: 420 });
      this._tone(260, { type: 'triangle', duration: 0.22, gain: 0.2, endFreq: 860, delay: 0.02 });
      this._noise(0.16, { gain: 0.12, filterFreq: 1600, filterType: 'highpass' });
    }

    playPhoenixSave() {
      const notes = [440, 554.37, 659.25, 880];
      notes.forEach((f, i) => {
        this._tone(f, { type: 'sawtooth', duration: 0.22, gain: 0.12, delay: i * 0.045 });
      });
    }

    playOverdrive() {
      const chord = [392.0, 493.88, 587.33, 783.99, 987.77];
      chord.forEach((f, i) => {
        this._tone(f, { type: 'triangle', duration: 0.55, gain: 0.15, delay: i * 0.05 });
      });
    }

    playStageClear() {
      const fanfare = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
      fanfare.forEach((f, i) => {
        this._tone(f, { type: 'triangle', duration: 0.48, gain: 0.2, delay: i * 0.075 });
        this._tone(f * 0.5, { type: 'sine', duration: 0.52, gain: 0.1, delay: i * 0.075 });
      });
    }

    playRelicPick() {
      this._tone(587.33, { type: 'sine', duration: 0.22, gain: 0.2 });
      this._tone(880.0, { type: 'triangle', duration: 0.32, gain: 0.22, delay: 0.07 });
      this._tone(1174.66, { type: 'sine', duration: 0.38, gain: 0.16, delay: 0.14 });
    }

    playGameOver() {
      const notes = [440, 392, 329.63, 261.63];
      notes.forEach((f, i) => {
        this._tone(f, { type: 'triangle', duration: 0.42, gain: 0.18, delay: i * 0.13, endFreq: f * 0.94 });
      });
    }

    playUiClick() {
      this._tone(740, { type: 'sine', duration: 0.06, gain: 0.12, endFreq: 980 });
    }
  }

  global.PRISMA = global.PRISMA || {};
  global.PRISMA.SoundEngine = SoundEngine;
})(window);
