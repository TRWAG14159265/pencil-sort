/* Pencil Sort Cozy Acoustic Xylophone BGM + Tactile Wooden Pencil Click SFX */

const PS_MUSIC_KEY = 'pencil_sort_music_on_v1';
const PS_SFX_KEY = 'pencil_sort_sfx_on_v1';

function pHz(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

class PencilAudio {
  constructor() {
    this.ctx = null;
    this.musicGain = null;
    this.musicFilter = null;
    this.sfxGain = null;

    this.musicEnabled = localStorage.getItem(PS_MUSIC_KEY) !== '0';
    this.sfxEnabled = localStorage.getItem(PS_SFX_KEY) !== '0';
    this.unlocked = false;
    this.playing = false;
    this.timerId = null;
    this.nextTime = 0;
    this.step = 0;
    this.isHidden = false;

    const unlock = () => this.unlock();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('touchstart', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });

    document.addEventListener('visibilitychange', () => {
      this.isHidden = document.hidden;
      if (this.isHidden) {
        this.stopScheduler();
        if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
      } else {
        if (this.ctx && (this.musicEnabled || this.sfxEnabled)) this.ctx.resume().catch(() => {});
        if (this.musicEnabled && this.playing) this.startScheduler();
      }
    });
  }

  ensureCtx() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();

      this.musicFilter = this.ctx.createBiquadFilter();
      this.musicFilter.type = 'lowpass';
      this.musicFilter.frequency.value = 2600;

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicEnabled ? 0.3 : 0;
      this.musicFilter.connect(this.musicGain);
      this.musicGain.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxEnabled ? 1 : 0;
      this.sfxGain.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  unlock() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    if (ctx.state === 'suspended' && !this.isHidden) ctx.resume().catch(() => {});
    if (!this.unlocked) {
      try {
        const b = ctx.createBuffer(1, 1, 22050);
        const s = ctx.createBufferSource();
        s.buffer = b;
        s.connect(ctx.destination);
        s.start(0);
        this.unlocked = true;
      } catch (_) {}
    }
    if (this.musicEnabled && !this.playing && !this.isHidden) {
      this.playing = true;
      this.startScheduler();
    }
  }

  toggleMusic() {
    this.musicEnabled = !this.musicEnabled;
    try { localStorage.setItem(PS_MUSIC_KEY, this.musicEnabled ? '1' : '0'); } catch (_) {}
    const ctx = this.ensureCtx();
    if (ctx && this.musicGain) {
      const now = ctx.currentTime;
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setTargetAtTime(this.musicEnabled ? 0.3 : 0, now, 0.05);
    }
    if (this.musicEnabled) {
      this.playing = true;
      this.unlock();
      this.startScheduler();
    } else {
      this.stopScheduler();
    }
    return this.musicEnabled;
  }

  toggleSfx() {
    this.sfxEnabled = !this.sfxEnabled;
    try { localStorage.setItem(PS_SFX_KEY, this.sfxEnabled ? '1' : '0'); } catch (_) {}
    const ctx = this.ensureCtx();
    if (ctx && this.sfxGain) {
      this.sfxGain.gain.setValueAtTime(this.sfxEnabled ? 1 : 0, ctx.currentTime);
    }
    if (this.sfxEnabled) {
      this.unlock();
      this.pick();
    }
    return this.sfxEnabled;
  }

  startScheduler() {
    if (this.timerId || !this.ctx || !this.musicEnabled || this.isHidden) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    this.nextTime = this.ctx.currentTime + 0.05;
    this.timerId = setInterval(() => this.tick(), 40);
  }

  stopScheduler() {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  tick() {
    if (!this.ctx || !this.musicEnabled || this.isHidden) return;
    while (this.nextTime < this.ctx.currentTime + 0.16) {
      this.scheduleCozy(this.step, this.nextTime);
      this.nextTime += 60 / 92 / 2;
      this.step = (this.step + 1) % 32;
    }
  }

  mNote(freq, t, dur, vol = 0.08, type = 'sine', attack = 0.015) {
    if (!this.ctx || !this.musicFilter) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(this.musicFilter);
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  scheduleCozy(step, t) {
    const bar = Math.floor(step / 8);
    const b = step % 8;
    const bars = [
      { bass: 48, pad: [60, 64, 67], mel: [72, 0, 76, 79, 76, 0, 74, 0] },
      { bass: 43, pad: [59, 62, 67], mel: [71, 0, 74, 79, 74, 0, 72, 0] },
      { bass: 45, pad: [57, 60, 64], mel: [69, 0, 72, 76, 72, 0, 71, 0] },
      { bass: 41, pad: [53, 57, 60], mel: [69, 0, 72, 74, 72, 0, 67, 0] }
    ];
    const br = bars[bar];
    if (b === 0) {
      for (const n of br.pad) this.mNote(pHz(n), t, 2.2, 0.048, 'sine', 0.14);
      this.mNote(pHz(br.bass), t, 1.3, 0.1, 'triangle', 0.03);
    }
    const m = br.mel[b];
    if (m > 0) this.mNote(pHz(m), t, 0.34, 0.085, 'sine', 0.008);
  }

  /* SFX */
  sfx({ freq = 440, freqEnd = null, type = 'sine', dur = 0.09, vol = 0.1, delay = 0 }) {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, now);
    if (freqEnd !== null) o.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + dur);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.connect(g);
    g.connect(this.sfxGain);
    o.start(now);
    o.stop(now + dur + 0.02);
  }

  pick() {
    this.sfx({ freq: 540, freqEnd: 740, type: 'triangle', dur: 0.065, vol: 0.09 });
  }

  drop(index = 0) {
    const f = 440 + index * 55;
    this.sfx({ freq: f, freqEnd: f * 0.82, type: 'triangle', dur: 0.065, vol: 0.1 });
  }

  invalid() {
    this.sfx({ freq: 210, freqEnd: 150, type: 'sawtooth', dur: 0.1, vol: 0.07 });
  }

  rackComplete() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.sfx({ freq: f, type: 'sine', dur: 0.18, vol: 0.1, delay: i * 0.045 });
    });
  }

  levelClear() {
    [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) => {
      this.sfx({ freq: f, type: 'triangle', dur: 0.25, vol: 0.11, delay: i * 0.07 });
    });
  }

  undo() {
    this.sfx({ freq: 480, freqEnd: 330, type: 'sine', dur: 0.08, vol: 0.08 });
  }
}

window.PencilAudio = PencilAudio;
