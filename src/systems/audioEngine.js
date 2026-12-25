// WebAudio 擬真公升級四缸重機引擎聲浪、排氣回火共鳴、高速風切聲與雙音喇叭合成器

export class MotoAudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.started = false;
  }

  init() {
    if (this.started) {
      if (this.ctx?.state === 'suspended') this.ctx.resume();
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.28;
    this.master.connect(this.ctx.destination);

    // 四缸點火主頻與高八度排氣諧波
    this.osc1 = this.ctx.createOscillator();
    this.osc1.type = 'sawtooth';
    this.osc2 = this.ctx.createOscillator();
    this.osc2.type = 'triangle';
    this.oscSub = this.ctx.createOscillator();
    this.oscSub.type = 'sine';

    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 320;
    this.engineFilter.Q.value = 2.8;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.22;

    const g2 = this.ctx.createGain();
    g2.gain.value = 0.45;
    const gSub = this.ctx.createGain();
    gSub.gain.value = 0.55;

    this.osc1.connect(this.engineFilter);
    this.osc2.connect(g2);
    g2.connect(this.engineFilter);
    this.oscSub.connect(gSub);
    gSub.connect(this.engineFilter);

    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);

    // 高速騎乘風切聲與海岸環境白噪音
    const bufferSize = this.ctx.sampleRate * 2;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    this.windNode = this.ctx.createBufferSource();
    this.windNode.buffer = noiseBuffer;
    this.windNode.loop = true;

    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 480;
    this.windFilter.Q.value = 0.7;

    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.01;

    this.windNode.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.master);

    this.osc1.start();
    this.osc2.start();
    this.oscSub.start();
    this.windNode.start();
    this.started = true;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.28, this.ctx.currentTime, 0.06);
    }
    return this.muted;
  }

  update(rpm, speedKmh, throttleOn) {
    if (!this.started || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;

    // 四衝程四缸點火頻率 (RPM / 60 * 2)
    const baseFreq = Math.max(36, (rpm / 60) * 0.92);
    this.osc1.frequency.setTargetAtTime(baseFreq, now, 0.04);
    this.osc2.frequency.setTargetAtTime(baseFreq * 1.99, now, 0.04);
    this.oscSub.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.04);

    const cutoff = 220 + (rpm / 14000) * 1450 + (throttleOn ? 380 : 0);
    this.engineFilter.frequency.setTargetAtTime(cutoff, now, 0.05);
    this.engineGain.gain.setTargetAtTime(0.16 + (throttleOn ? 0.14 : 0.04), now, 0.05);

    const windVol = Math.min(0.26, 0.012 + Math.pow(speedKmh / 210, 1.7) * 0.24);
    this.windGain.gain.setTargetAtTime(windVol, now, 0.08);
    this.windFilter.frequency.setTargetAtTime(360 + speedKmh * 4.5, now, 0.08);
  }

  honk() {
    if (!this.started || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    g.connect(this.master);

    for (const freq of [415, 520]) {
      const o = this.ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = freq;
      o.connect(g);
      o.start(now);
      o.stop(now + 0.32);
    }
  }

  playShutter() {
    if (!this.started || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(880, now);
    o.frequency.exponentialRampToValueAtTime(1320, now + 0.09);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    o.connect(g);
    g.connect(this.master);
    o.start(now);
    o.stop(now + 0.16);
  }
}
