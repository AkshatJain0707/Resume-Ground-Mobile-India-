import { STATIONS, ROAD_LINKS, ISLAND_SIZE } from '../resume/Stations.config.js';

export class Minimap {
  constructor(rootEl, events) {
    this.events = events;
    this.wrap = document.createElement('div');
    this.wrap.className = 'cdc-minimap-wrap';

    this.btn = document.createElement('button');
    this.btn.type = 'button';
    this.btn.className = 'cdc-minimap-btn';
    this.btn.title = 'Open Tactical Map [M / Tab]';

    this.canvas = document.createElement('canvas');
    this.canvas.width = 252;
    this.canvas.height = 252;
    this.ctx = this.canvas.getContext('2d');

    this.caption = document.createElement('div');
    this.caption.className = 'cdc-minimap-caption';
    this.caption.textContent = 'MAP [M] · PING [P]';

    this.btn.appendChild(this.canvas);
    this.wrap.appendChild(this.btn);
    this.wrap.appendChild(this.caption);
    rootEl.appendChild(this.wrap);

    this.btn.addEventListener('click', () => this.events.emit('input:mapToggle'));
  }

  update(playerPos, playerYaw, state, bots, bikes = null) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const scale = w / ISLAND_SIZE;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#040b18';
    ctx.fillRect(0, 0, w, h);

    // Island shoreline contour
    ctx.fillStyle = '#0a1628';
    ctx.beginPath();
    ctx.arc(cx, cy, 260 * scale, 0, Math.PI * 2);
    ctx.fill();

    // Grid lines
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
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = 3;
    for (const [a, b] of ROAD_LINKS) {
      ctx.beginPath();
      ctx.moveTo(cx + a[0] * scale, cy + a[1] * scale);
      ctx.lineTo(cx + b[0] * scale, cy + b[1] * scale);
      ctx.stroke();
    }

    // Challenge Data Freeze Zone
    if (state.zone.active) {
      ctx.strokeStyle = '#ff3355';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(
        cx + state.zone.centerX * scale,
        cy + state.zone.centerZ * scale,
        state.zone.currentRadius * scale,
        0,
        Math.PI * 2
      );
      ctx.stroke();
    }

    // Stations
    for (const st of STATIONS) {
      const sx = cx + st.pos[0] * scale;
      const sy = cy + st.pos[1] * scale;
      const resolved = state.resolvedIds.has(st.id);

      let col = '#22e6ff';
      if (st.isVault) {
        col = state.databaseLocked ? '#37ff8b' : state.vaultUnlocked ? '#ffd24a' : '#ff3355';
      } else if (!st.destroyable) {
        col = '#94a3b8';
      } else if (resolved) {
        col = '#37ff8b';
      }

      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(sx, sy, st.isVault ? 6 : 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    if (bikes && bikes.length) {
      ctx.fillStyle = '#fbbf24';
      for (const bk of bikes) {
        ctx.fillRect(cx + bk.pos.x * scale - 2.5, cy + bk.pos.z * scale - 2.5, 5, 5);
      }
    }

    if (bots && bots.length) {
      ctx.fillStyle = '#ff3355';
      for (const b of bots) {
        if (!b.alive) continue;
        ctx.fillRect(cx + b.pos.x * scale - 2.5, cy + b.pos.z * scale - 2.5, 5, 5);
      }
    }

    if (state.ping) {
      const px = cx + state.ping.x * scale;
      const py = cy + state.ping.z * scale;
      ctx.strokeStyle = '#ffd24a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(px, py, 8, 0, Math.PI * 2);
      ctx.stroke();
    }

    const plX = cx + playerPos.x * scale;
    const plY = cy + playerPos.z * scale;
    ctx.save();
    ctx.translate(plX, plY);
    ctx.rotate(-playerYaw + Math.PI);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(5.5, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5.5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  dispose() {
    this.wrap.remove();
  }
}
