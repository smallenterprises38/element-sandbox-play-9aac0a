// ============================================================================
// PROCEDURAL WEB AUDIO WITH IOS SAFARI / WKWEBVIEW RESUME SUPPORT
// ============================================================================

class SandboxAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.lastSizzle = 0;
    this.lastFizz = 0;
    this.lastBoom = 0;
    this.lastZap = 0;
    this.lastChomp = 0;

    // Resume AudioContext reliably when returning from background on iOS
    const wake = () => this.resume();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') wake();
    });
    window.addEventListener('pageshow', wake);
    window.addEventListener('focus', wake);
    window.addEventListener('pointerdown', wake, { passive: true });
    window.addEventListener('touchstart', wake, { passive: true });
  }

  ensure() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { this.ctx = new AC(); } catch (e) { return null; }
    }
    if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  resume() {
    if (!this.ctx || this.muted) return;
    if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') {
      this.ctx.resume().catch(() => {});
    }
  }

  playBoom(radius = 8) {
    const now = performance.now();
    if (now - this.lastBoom < 90) return;
    this.lastBoom = now;
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110, t);
    osc.frequency.exponentialRampToValueAtTime(28, t + 0.24);
    const vol = Math.min(0.24, 0.08 + radius * 0.012);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.27);
  }

  playSizzle() {
    const now = performance.now();
    if (now - this.lastSizzle < 140) return;
    this.lastSizzle = now;
    const ctx = this.ensure();
    if (!ctx) return;
    this.playNoise(ctx, 0.07, 2600, 0.035);
  }

  playFizz() {
    const now = performance.now();
    if (now - this.lastFizz < 160) return;
    this.lastFizz = now;
    const ctx = this.ensure();
    if (!ctx) return;
    this.playNoise(ctx, 0.06, 3800, 0.025);
  }

  playZap() {
    const now = performance.now();
    if (now - this.lastZap < 110) return;
    this.lastZap = now;
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(640, t);
    osc.frequency.exponentialRampToValueAtTime(190, t + 0.08);
    gain.gain.setValueAtTime(0.05, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.095);
  }


  _shot(freqStart, freqEnd, dur, vol, noiseF, noiseDur, noiseVol, type) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'triangle';
    osc.frequency.setValueAtTime(freqStart, t);
    osc.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.01);
    this.playNoise(ctx, noiseDur, noiseF, noiseVol);
  }
  playRifle() { this._shot(220, 60, 0.12, 0.09, 1800, 0.10, 0.09); }
  playShotgun() { this._shot(150, 40, 0.2, 0.11, 900, 0.18, 0.12); }
  playRailgun() { this._shot(900, 120, 0.28, 0.05, 2400, 0.12, 0.05, 'sawtooth'); }
  playRicochet() {
    const now = performance.now();
    if (now - (this.lastRic || 0) < 70) return;
    this.lastRic = now;
    this._shot(2400, 1400, 0.16, 0.03, 3200, 0.04, 0.02, 'sine');
  }
  playGlassShatter() {
    const now = performance.now();
    if (now - (this.lastGlass || 0) < 90) return;
    this.lastGlass = now;
    const ctx = this.ensure();
    if (!ctx) return;
    this.playNoise(ctx, 0.22, 5200, 0.06);
    this.playNoise(ctx, 0.12, 3000, 0.04);
  }
  playChomp() {
    const now = performance.now();
    if (now - this.lastChomp < 180) return;
    this.lastChomp = now;
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, t);
    osc.frequency.exponentialRampToValueAtTime(68, t + 0.065);
    gain.gain.setValueAtTime(0.085, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.08);
    this.playNoise(ctx, 0.045, 1100, 0.03);
  }

    playNoise(ctx, dur, freq, vol) {
    const len = Math.max(1, (ctx.sampleRate * dur) | 0);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    src.connect(filt).connect(gain).connect(ctx.destination);
    src.start();
  }
}

SandboxAudio.prototype.playRocketLaunch = function () { this._shot(320, 70, 0.35, 0.08, 700, 0.4, 0.1, 'sawtooth'); };
SandboxAudio.prototype.playExplosion = function (big) { this._shot(90, 28, big ? 1.4 : 0.6, 0.2, 400, big ? 1.6 : 0.7, big ? 0.3 : 0.2); };
