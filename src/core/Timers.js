/**
 * Game-clock timer scheduler.
 * Pauses automatically when the simulation dt is not ticked,
 * and clears cleanly on match reset / lobby return.
 */
export class Timers {
  constructor() {
    this.time = 0;
    this._nextId = 1;
    this._tasks = [];
  }

  after(delaySec, fn) {
    const id = this._nextId++;
    this._tasks.push({
      id,
      at: this.time + Math.max(0, delaySec),
      fn,
      cancelled: false,
    });
    return id;
  }

  cancel(id) {
    for (let i = 0; i < this._tasks.length; i++) {
      if (this._tasks[i].id === id) {
        this._tasks[i].cancelled = true;
      }
    }
  }

  update(dt) {
    if (dt <= 0) return;
    this.time += dt;
    if (this._tasks.length === 0) return;

    for (let i = this._tasks.length - 1; i >= 0; i--) {
      const task = this._tasks[i];
      if (task.cancelled) {
        this._tasks.splice(i, 1);
        continue;
      }
      if (this.time >= task.at) {
        this._tasks.splice(i, 1);
        try {
          task.fn();
        } catch (err) {
          console.error('Timer task failed:', err);
        }
      }
    }
  }

  clear() {
    this._tasks.length = 0;
    this.time = 0;
  }

  get pendingCount() {
    return this._tasks.length;
  }
}
