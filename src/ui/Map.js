import { STATIONS, ROAD_LINKS, ISLAND_SIZE } from '../resume/Stations.config.js';

export class TacticalMap {
  constructor(rootEl, state, events, onClose) {
    this.state = state;
    this.events = events;
    this.onClose = onClose;

    this.backdrop = document.createElement('div');
    this.backdrop.className = 'cdc-modal-backdrop';
    this.backdrop.innerHTML = `
      <div class="cdc-card" role="dialog" aria-modal="true">
        <div class="cdc-card-kicker">CAMPUS ISLAND OVERVIEW · 640m × 640m</div>
        <div class="cdc-card-header">
          <div>
            <h2 class="cdc-card-title">Clinical Data Campus Map</h2>
            <p class="cdc-card-sub">Click anywhere on the island to set a navigation ping</p>
          </div>
          <button type="button" class="cdc-btn" data-close>Close [M / Esc]</button>
        </div>
        <div class="cdc-card-body">
          <div class="cdc-map-canvas-wrap">
            <canvas class="cdc-map-canvas" width="520" height="520"></canvas>
            <div class="cdc-map-legend">
              <span style="color:#22e6ff">● Open Query</span>
              <span style="color:#37ff8b">● Resolved</span>
              <span style="color:#ff3355">● Vault Locked</span>
              <span style="color:#ffd24a">◎ Vault Unlocked / Ping</span>
            </div>
          </div>
        </div>
      </div>
    `;
    rootEl.appendChild(this.backdrop);

    this.canvas = this.backdrop.querySelector('.cdc-map-canvas');
    this.ctx = this.canvas.getContext('2d');

    this.backdrop.querySelector('[data-close]').addEventListener('click', () => this.close());
    this.backdrop.addEventListener('click', (e) => {
      if (e.target === this.backdrop) this.close();
    });

    this.canvas.addEventListener('click', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width - 0.5;
      const nz = (e.clientY - rect.top) / rect.height - 0.5;
      const wx = nx * ISLAND_SIZE;
      const wz = nz * ISLAND_SIZE;
      this.events.emit('map:setPing', { x: wx, z: wz });
    });
  }

  open() {
    this.state.activeModal = 'map';
    this.backdrop.classList.add('is-open');
  }

  close() {
    if (this.state.activeModal !== 'map') return;
    this.state.activeModal = null;
    this.backdrop.classList.remove('is-open');
    if (this.onClose) this.onClose();
  }

  render(playerPos, bots) {
    if (this.state.activeModal !== 'map') return;
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const scale = w / ISLAND_SIZE;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#040b18';
    ctx.fillRect(0, 0, w, h);

    // Island shoreline fill
    ctx.fillStyle = '#0b162a';
    ctx.strokeStyle = 'rgba(34, 230, 255, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 260 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Grid
    ctx.strokeStyle = 'rgba(34, 230, 255, 0.1)';
    ctx.lineWidth = 1;
    for (let g = -240; g <= 240; g += 80) {
      const p = cx + g * scale;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, h);
      ctx.moveTo(0, p);
      ctx.lineTo(w, p);
      ctx.stroke();
    }

    // Roads
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.3)';
    ctx.lineWidth = 5;
    for (const [a, b] of ROAD_LINKS) {
      ctx.beginPath();
      ctx.moveTo(cx + a[0] * scale, cy + a[1] * scale);
      ctx.lineTo(cx + b[0] * scale, cy + b[1] * scale);
      ctx.stroke();
    }

    // Safe Zone
    if (this.state.zone.active) {
      ctx.strokeStyle = '#ff3355';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(
        cx + this.state.zone.centerX * scale,
        cy + this.state.zone.centerZ * scale,
        this.state.zone.currentRadius * scale,
        0,
        Math.PI * 2
      );
      ctx.stroke();
    }

    // Stations + labels
    ctx.font = 'bold 11px ui-monospace, monospace';
    ctx.textAlign = 'center';
    for (const st of STATIONS) {
      const sx = cx + st.pos[0] * scale;
      const sy = cy + st.pos[1] * scale;
      const resolved = this.state.resolvedIds.has(st.id);

      let col = '#22e6ff';
      if (st.isVault) {
        col = this.state.databaseLocked ? '#37ff8b' : this.state.vaultUnlocked ? '#ffd24a' : '#ff3355';
      } else if (!st.destroyable) {
        col = '#94a3b8';
      } else if (resolved) {
        col = '#37ff8b';
      }

      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(sx, sy, st.isVault ? 8 : 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(st.section, sx, sy - 11);
    }

    if (bots && bots.length) {
      ctx.fillStyle = '#ff3355';
      for (const b of bots) {
        if (!b.alive) continue;
        ctx.fillRect(cx + b.pos.x * scale - 4, cy + b.pos.z * scale - 4, 8, 8);
      }
    }

    if (this.state.ping) {
      ctx.strokeStyle = '#ffd24a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx + this.state.ping.x * scale, cy + this.state.ping.z * scale, 12, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx + playerPos.x * scale, cy + playerPos.z * scale, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  dispose() {
    this.backdrop.remove();
  }
}
