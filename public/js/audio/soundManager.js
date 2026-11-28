// Authentic wooden chess piece knock acoustics (board moves only; zero arcade beeps/chimes)

class SoundManager {
  constructor() {
    this.ctx = null;
    this.noiseBuffer = null;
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
    if (!this.noiseBuffer && this.ctx) {
      const len = Math.floor(this.ctx.sampleRate * 0.08);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        ch[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    return this.ctx;
  }

  // Synthesize physical wood-on-wood chess piece knock (contact click + hollow board thud)
  woodKnock({ delay = 0, gain = 0.28, pitch = 1.0 } = {}) {
    const ctx = this.ensureCtx();
    if (!ctx || !this.noiseBuffer) return;

    const t = ctx.currentTime + delay;

    // 1. Crisp hardwood contact transient (~14ms)
    const clickSrc = ctx.createBufferSource();
    clickSrc.buffer = this.noiseBuffer;
    const clickFilter = ctx.createBiquadFilter();
    clickFilter.type = 'bandpass';
    clickFilter.frequency.setValueAtTime(1750 * pitch, t);
    clickFilter.Q.setValueAtTime(2.2, t);
    const clickGain = ctx.createGain();
    clickGain.gain.setValueAtTime(0.0008, t);
    clickGain.gain.linearRampToValueAtTime(gain * 0.85, t + 0.0015);
    clickGain.gain.exponentialRampToValueAtTime(0.0008, t + 0.015);
    clickSrc.connect(clickFilter);
    clickFilter.connect(clickGain);
    clickGain.connect(ctx.destination);
    clickSrc.start(t);
    clickSrc.stop(t + 0.02);

    // 2. Hollow wooden board body resonance (~42ms)
    const bodySrc = ctx.createBufferSource();
    bodySrc.buffer = this.noiseBuffer;
    const bodyFilter = ctx.createBiquadFilter();
    bodyFilter.type = 'bandpass';
    bodyFilter.frequency.setValueAtTime(330 * pitch, t);
    bodyFilter.Q.setValueAtTime(3.6, t);
    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.0008, t);
    bodyGain.gain.linearRampToValueAtTime(gain, t + 0.002);
    bodyGain.gain.exponentialRampToValueAtTime(0.0008, t + 0.044);
    bodySrc.connect(bodyFilter);
    bodyFilter.connect(bodyGain);
    bodyGain.connect(ctx.destination);
    bodySrc.start(t);
    bodySrc.stop(t + 0.05);

    // 3. Weighted Staunton felt-base low thump (~30ms, zero sustain)
    const thumpOsc = ctx.createOscillator();
    thumpOsc.type = 'sine';
    thumpOsc.frequency.setValueAtTime(138 * pitch, t);
    thumpOsc.frequency.exponentialRampToValueAtTime(64 * pitch, t + 0.028);
    const thumpGain = ctx.createGain();
    thumpGain.gain.setValueAtTime(0.0008, t);
    thumpGain.gain.linearRampToValueAtTime(gain * 0.45, t + 0.002);
    thumpGain.gain.exponentialRampToValueAtTime(0.0008, t + 0.032);
    thumpOsc.connect(thumpGain);
    thumpGain.connect(ctx.destination);
    thumpOsc.start(t);
    thumpOsc.stop(t + 0.036);
  }

  play(name) {
    if (!this.enabled) return;
    const jitter = 0.96 + Math.random() * 0.08;
    switch (name) {
      case 'move':
        this.woodKnock({ gain: 0.26, pitch: 1.0 * jitter });
        break;
      case 'capture':
      case 'shoot':
      case 'shieldBreak':
        this.woodKnock({ delay: 0, gain: 0.16, pitch: 1.38 * jitter });
        this.woodKnock({ delay: 0.015, gain: 0.34, pitch: 0.88 * jitter });
        break;
      case 'castle':
      case 'swap':
        this.woodKnock({ delay: 0, gain: 0.25, pitch: 1.0 * jitter });
        this.woodKnock({ delay: 0.085, gain: 0.24, pitch: 1.06 * jitter });
        break;
      case 'check':
        this.woodKnock({ delay: 0, gain: 0.32, pitch: 1.16 * jitter });
        break;
      default:
        // No UI, gacha, coin, or electronic arcade sounds
        break;
    }
  }
}

export const soundManager = new SoundManager();
