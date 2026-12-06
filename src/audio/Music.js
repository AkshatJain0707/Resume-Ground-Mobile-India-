export class Music {
  constructor(bus) {
    this.bus = bus;
    this.running = false;
    this.layer = 'explore'; // 'explore' | 'combat' | 'finale'
    this.step = 0;
    this.timer = 0;
  }

  setLayer(layer) {
    this.layer = layer;
  }

  update(dt) {
    if (!this.bus.ctx || this.bus.ctx.state !== 'running') return;
    this.timer -= dt;
    if (this.timer > 0) return;

    const tempo = this.layer === 'combat' ? 0.24 : this.layer === 'finale' ? 0.32 : 0.48;
    this.timer = tempo;

    const scale =
      this.layer === 'finale'
        ? [261.6, 329.6, 392.0, 523.2]
        : this.layer === 'combat'
          ? [110.0, 130.8, 146.8, 164.8]
          : [130.8, 164.8, 196.0, 246.9];

    const freq = scale[this.step % scale.length];
    this.step++;

    const ctx = this.bus.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = this.layer === 'combat' ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + tempo * 0.9);
    osc.connect(gain);
    gain.connect(this.bus.musicGain);
    osc.start(now);
    osc.stop(now + tempo);
  }

  dispose() {
    this.running = false;
  }
}
