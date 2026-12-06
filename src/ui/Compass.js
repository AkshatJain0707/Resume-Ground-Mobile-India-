import { STATIONS } from '../resume/Stations.config.js';

const CARDINALS = [
  { deg: 0, label: 'N', cardinal: true },
  { deg: 45, label: 'NE', cardinal: false },
  { deg: 90, label: 'E', cardinal: true },
  { deg: 135, label: 'SE', cardinal: false },
  { deg: 180, label: 'S', cardinal: true },
  { deg: 225, label: 'SW', cardinal: false },
  { deg: 270, label: 'W', cardinal: true },
  { deg: 315, label: 'NW', cardinal: false },
];

function wrapDeg(d) {
  let out = d % 360;
  if (out < -180) out += 360;
  if (out > 180) out -= 360;
  return out;
}

export class Compass {
  constructor(rootEl) {
    this.el = document.createElement('div');
    this.el.className = 'cdc-compass';
    this.el.innerHTML = '<div class="cdc-compass-center"></div><div class="cdc-compass-track"></div>';
    rootEl.appendChild(this.el);

    this.track = this.el.querySelector('.cdc-compass-track');
    this.cardinalEls = CARDINALS.map((c) => {
      const node = document.createElement('div');
      node.className = `cdc-compass-mark ${c.cardinal ? 'is-cardinal' : ''}`;
      node.textContent = c.label;
      this.track.appendChild(node);
      return { deg: c.deg, el: node };
    });

    this.stationPips = STATIONS.map((st) => {
      const pip = document.createElement('div');
      pip.className = 'cdc-compass-pip';
      pip.title = st.zoneName;
      this.track.appendChild(pip);
      return { st, el: pip };
    });

    this.pingPip = document.createElement('div');
    this.pingPip.className = 'cdc-compass-pip';
    this.pingPip.style.background = '#ffd24a';
    this.pingPip.style.display = 'none';
    this.track.appendChild(this.pingPip);
  }

  update(camYaw, playerPos, state) {
    // Three.js camera forward vector is (-sin(yaw), -cos(yaw)); north (-Z) = 0 deg, east (+X) = 90 deg
    const fx = -Math.sin(camYaw);
    const fz = -Math.cos(camYaw);
    const headingDeg = ((Math.atan2(fx, -fz) * 180) / Math.PI + 360) % 360;
    const spanDeg = 110;

    for (const c of this.cardinalEls) {
      const diff = wrapDeg(c.deg - headingDeg);
      if (Math.abs(diff) > spanDeg * 0.55) {
        c.el.style.display = 'none';
      } else {
        c.el.style.display = 'block';
        c.el.style.left = `${50 + (diff / spanDeg) * 100}%`;
      }
    }

    for (const p of this.stationPips) {
      const dx = p.st.pos[0] - playerPos.x;
      const dz = p.st.pos[1] - playerPos.z;
      const bearing = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
      const diff = wrapDeg(bearing - headingDeg);
      if (Math.abs(diff) > spanDeg * 0.52) {
        p.el.style.display = 'none';
      } else {
        p.el.style.display = 'block';
        p.el.style.left = `${50 + (diff / spanDeg) * 100}%`;
        const resolved = state.resolvedIds.has(p.st.id);
        let color = '#22e6ff';
        if (p.st.isVault) {
          color = state.databaseLocked ? '#37ff8b' : state.vaultUnlocked ? '#ffd24a' : '#ff3355';
        } else if (!p.st.destroyable) {
          color = '#94a3b8';
        } else if (resolved) {
          color = '#37ff8b';
        }
        p.el.style.background = color;
      }
    }

    if (state.ping) {
      const dx = state.ping.x - playerPos.x;
      const dz = state.ping.z - playerPos.z;
      const bearing = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
      const diff = wrapDeg(bearing - headingDeg);
      if (Math.abs(diff) <= spanDeg * 0.52) {
        this.pingPip.style.display = 'block';
        this.pingPip.style.left = `${50 + (diff / spanDeg) * 100}%`;
      } else {
        this.pingPip.style.display = 'none';
      }
    } else {
      this.pingPip.style.display = 'none';
    }
  }

  dispose() {
    this.el.remove();
  }
}
