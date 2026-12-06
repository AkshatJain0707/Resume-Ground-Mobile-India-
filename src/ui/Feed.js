export class Feed {
  constructor(rootEl, events) {
    this.events = events;
    this.lines = [];

    this.el = document.createElement('div');
    this.el.className = 'cdc-feed';
    rootEl.appendChild(this.el);

    this._off = events.on('feed:push', (text) => this.push(text));
  }

  push(text) {
    const line = document.createElement('div');
    line.className = 'cdc-feed-line';
    line.textContent = text;
    this.el.appendChild(line);
    this.lines.push({ el: line, ttl: 4.5 });

    while (this.lines.length > 5) {
      const oldest = this.lines.shift();
      oldest.el.remove();
    }
  }

  update(dt) {
    for (let i = this.lines.length - 1; i >= 0; i--) {
      const item = this.lines[i];
      item.ttl -= dt;
      if (item.ttl < 0.6) {
        item.el.style.opacity = String(Math.max(0, item.ttl / 0.6));
      }
      if (item.ttl <= 0) {
        item.el.remove();
        this.lines.splice(i, 1);
      }
    }
  }

  reset() {
    for (const item of this.lines) item.el.remove();
    this.lines = [];
  }

  dispose() {
    this._off();
    this.reset();
    this.el.remove();
  }
}
