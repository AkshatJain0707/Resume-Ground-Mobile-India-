export class Loop {
  constructor(renderer, isSoftwareGl, onFrame) {
    this.renderer = renderer;
    this.isSoftwareGl = isSoftwareGl;
    this.onFrame = onFrame;
    this.running = false;
    this.frameId = 0;
    this.lastTime = 0;
    this.fps = 60;
    this._smoothDt = 1 / 60;
    this._tick = this._tick.bind(this);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.frameId = requestAnimationFrame(this._tick);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
  }

  _afterDraw(cb) {
    const gl = this.renderer.getContext();
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (!this.running) {
        gl.deleteSync(sync);
        return;
      }
      const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  _tick(now) {
    if (!this.running) return;
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const clampedDt = Math.min(Math.max(rawDt, 0.001), 0.048);
    if (this.isSoftwareGl) {
      this._smoothDt = clampedDt;
    } else {
      const blend = clampedDt > this._smoothDt * 1.55 ? 0.38 : 0.72;
      this._smoothDt += (clampedDt - this._smoothDt) * blend;
    }
    const dt = Math.min(Math.max(this._smoothDt, 0.002), 0.045);
    if (rawDt > 0) {
      this.fps = this.fps * 0.9 + (1 / rawDt) * 0.1;
    }

    this.onFrame(dt, now / 1000);

    if (this.isSoftwareGl) {
      this._afterDraw(() => {
        if (this.running) this._tick(performance.now());
      });
    } else {
      this.frameId = requestAnimationFrame(this._tick);
    }
  }
}
