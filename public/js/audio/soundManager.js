// Procedural Web Audio API sound effects (Chess.com tactile wooden clicks, check chime, gacha fanfare)

class SoundManager {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  setEnabled(val) {
    this.enabled = !!val;
  }

  ensureCtx() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  tone(freq, dur, type = 'sine', vol = 0.14, delay = 0, freqEnd = null) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + dur);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  play(name) {
    if (!this.enabled) return;
    switch (name) {
      case 'move':
        this.tone(240, 0.075, 'triangle', 0.16, 0, 120);
        this.tone(520, 0.035, 'sine', 0.06, 0, 260);
        break;
      case 'capture':
        this.tone(190, 0.11, 'sawtooth', 0.13, 0, 75);
        this.tone(420, 0.06, 'triangle', 0.11, 0.02, 160);
        break;
      case 'castle':
        this.tone(240, 0.07, 'triangle', 0.15, 0, 130);
        this.tone(290, 0.07, 'triangle', 0.15, 0.09, 150);
        break;
      case 'check':
        this.tone(660, 0.14, 'square', 0.10, 0, 520);
        this.tone(880, 0.18, 'triangle', 0.13, 0.06, 660);
        break;
      case 'premove':
        this.tone(440, 0.045, 'sine', 0.08, 0, 620);
        break;
      case 'shoot':
        this.tone(720, 0.12, 'sawtooth', 0.11, 0, 140);
        break;
      case 'shieldBreak':
        this.tone(920, 0.09, 'triangle', 0.13, 0, 310);
        this.tone(1240, 0.12, 'sine', 0.09, 0.03, 480);
        break;
      case 'swap':
        this.tone(360, 0.09, 'sine', 0.1, 0, 680);
        this.tone(680, 0.09, 'sine', 0.1, 0.08, 360);
        break;
      case 'lowTime':
        this.tone(880, 0.06, 'square', 0.07, 0, 880);
        break;
      case 'gameStart':
        this.tone(392, 0.11, 'triangle', 0.13, 0);
        this.tone(523, 0.15, 'triangle', 0.15, 0.1);
        break;
      case 'win':
        this.tone(523, 0.12, 'triangle', 0.14, 0);
        this.tone(659, 0.12, 'triangle', 0.14, 0.11);
        this.tone(784, 0.14, 'triangle', 0.15, 0.22);
        this.tone(1046, 0.30, 'triangle', 0.17, 0.33);
        break;
      case 'lose':
        this.tone(392, 0.14, 'sawtooth', 0.08, 0);
        this.tone(330, 0.16, 'sawtooth', 0.08, 0.14);
        this.tone(262, 0.28, 'sawtooth', 0.09, 0.28);
        break;
      case 'draw':
        this.tone(440, 0.12, 'triangle', 0.12, 0);
        this.tone(440, 0.20, 'triangle', 0.12, 0.14);
        break;
      case 'coin':
        this.tone(987, 0.07, 'sine', 0.11, 0);
        this.tone(1318, 0.16, 'sine', 0.12, 0.06);
        break;
      case 'gachaRoll':
        this.tone(330, 0.08, 'triangle', 0.1, 0, 520);
        this.tone(520, 0.12, 'triangle', 0.11, 0.09, 780);
        break;
      case 'gachaRare':
        this.tone(523, 0.1, 'triangle', 0.13, 0);
        this.tone(659, 0.18, 'triangle', 0.14, 0.08);
        break;
      case 'gachaEpic':
        this.tone(587, 0.1, 'triangle', 0.14, 0);
        this.tone(740, 0.1, 'triangle', 0.14, 0.09);
        this.tone(880, 0.22, 'triangle', 0.16, 0.18);
        break;
      case 'gachaLegendary':
      case 'gachaMythic':
        this.tone(523, 0.1, 'triangle', 0.15, 0);
        this.tone(659, 0.1, 'triangle', 0.15, 0.08);
        this.tone(784, 0.1, 'triangle', 0.16, 0.16);
        this.tone(1046, 0.12, 'triangle', 0.17, 0.24);
        this.tone(1318, 0.35, 'sine', 0.18, 0.34);
        break;
      default:
        break;
    }
  }
}

export const soundManager = new SoundManager();
