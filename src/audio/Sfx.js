export class Sfx {
  constructor(bus) {
    this.bus = bus;
    this._noiseBuf = null;
  }

  _getNoiseBuffer(ctx) {
    if (this._noiseBuf && this._noiseBuf.sampleRate === ctx.sampleRate) return this._noiseBuf;
    const len = Math.floor(ctx.sampleRate * 0.5);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this._noiseBuf = buf;
    return buf;
  }

  _noise(dur, filterFreq, q = 1.2, vol = 0.22, type = 'bandpass') {
    if (!this.bus.ctx || this.bus.ctx.state !== 'running') return;
    const ctx = this.bus.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this._getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.value = q;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.bus.sfxGain);
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  _tone(freq, endFreq, dur, type = 'sine', vol = 0.25) {
    if (!this.bus.ctx || this.bus.ctx.state !== 'running') return;
    const ctx = this.bus.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + dur);

    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(gain);
    gain.connect(this.bus.sfxGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  shot(weaponId) {
    if (weaponId === 'pistol') {
      this._tone(480, 110, 0.09, 'triangle', 0.24);
      this._tone(130, 52, 0.08, 'sine', 0.16);
      this._noise(0.06, 2200, 1.0, 0.16, 'highpass');
    } else {
      this._tone(240, 68, 0.085, 'sawtooth', 0.22);
      this._tone(115, 42, 0.095, 'sine', 0.2);
      this._noise(0.075, 1600, 0.9, 0.22, 'bandpass');
    }
  }

  hitConfirm(weak = false) {
    if (weak) {
      this._tone(1380, 1980, 0.075, 'triangle', 0.16);
    } else {
      this._tone(860, 620, 0.045, 'sine', 0.11);
    }
  }

  melee() {
    this._tone(180, 65, 0.15, 'triangle', 0.26);
    this._noise(0.11, 900, 1.2, 0.14, 'lowpass');
  }

  reload() {
    this._tone(420, 660, 0.09, 'sine', 0.15);
    setTimeout(() => this._tone(580, 820, 0.08, 'triangle', 0.14), 110);
  }

  swap() {
    this._tone(300, 480, 0.08, 'sine', 0.13);
  }

  crack() {
    this._tone(220, 75, 0.22, 'square', 0.22);
    this._noise(0.14, 2800, 1.5, 0.18, 'highpass');
  }

  shatter() {
    this._tone(160, 34, 0.48, 'sawtooth', 0.34);
    this._noise(0.36, 2200, 0.8, 0.3, 'highpass');
    setTimeout(() => this._noise(0.24, 3800, 1.4, 0.22, 'highpass'), 45);
    setTimeout(() => this._tone(740, 260, 0.22, 'triangle', 0.2), 55);
  }

  emp() {
    this._tone(900, 75, 0.42, 'sine', 0.32);
    this._noise(0.28, 1200, 1.1, 0.22, 'bandpass');
  }

  pickup() {
    this._tone(540, 880, 0.14, 'sine', 0.18);
  }

  botKill() {
    this._tone(320, 920, 0.18, 'triangle', 0.22);
    this._noise(0.15, 1400, 1.0, 0.16, 'bandpass');
  }

  unlock() {
    this._tone(440, 660, 0.2, 'triangle', 0.24);
    setTimeout(() => this._tone(660, 880, 0.26, 'triangle', 0.24), 140);
  }

  finale() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      setTimeout(() => this._tone(n, n * 1.01, 0.38, 'triangle', 0.24), idx * 110);
    });
  }

  chute(stage) {
    if (stage === 'jump') {
      this._noise(0.55, 580, 0.65, 0.22, 'bandpass');
      this._tone(210, 82, 0.35, 'sine', 0.16);
    } else if (stage === 'open') {
      this._noise(0.28, 1250, 0.85, 0.28, 'lowpass');
      this._tone(160, 340, 0.16, 'triangle', 0.2);
    }
  }

  land(heavy = false) {
    this._tone(heavy ? 110 : 140, 42, heavy ? 0.2 : 0.11, 'sine', heavy ? 0.26 : 0.14);
    this._noise(heavy ? 0.18 : 0.08, 420, 0.9, heavy ? 0.2 : 0.1, 'lowpass');
  }

  uiClick() {
    this._tone(680, 920, 0.05, 'sine', 0.11);
  }
}
