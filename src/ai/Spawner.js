import { MODES, MATCH_PHASES } from '../core/State.js';
import { BOT_SPAWN_MARKERS, CAMPUS_INTERCEPTORS } from '../resume/Stations.config.js';
import { Bot } from './Bot.js';

export class Spawner {
  constructor(scene, fx, loot, stats, events, state) {
    this.scene = scene;
    this.fx = fx;
    this.loot = loot;
    this.stats = stats;
    this.events = events;
    this.state = state;
    this.bots = [];
    this.maxAlive = 7;
    this.spawnTimer = 6.0;
    this._warnedOnLand = false;
  }

  _getModeProfile() {
    const m = this.state.mode;
    if (m === MODES.CHALLENGE) {
      return { initial: 10, maxAlive: 10, interval: 7.0, damageScale: 1.0 };
    }
    if (m === MODES.SHOWDOWN) {
      return { initial: 3, maxAlive: 3, interval: 18.0, damageScale: 0.9 };
    }
    if (m === MODES.EXPLORER) {
      return { initial: 8, maxAlive: 8, interval: 10.0, damageScale: 0.85 };
    }
    // MODES.RECRUITER_FAST (Default Campus Drop!)
    return { initial: 7, maxAlive: 7, interval: 11.0, damageScale: 0.78 };
  }

  reset() {
    for (const b of this.bots) b.dispose();
    this.bots = [];
    this._warnedOnLand = false;
    const prof = this._getModeProfile();
    this.maxAlive = prof.maxAlive;
    this.spawnTimer = 6.0;

    if (this.state.mode === MODES.SHOWDOWN) {
      // Spawn Citadel Sentry Guards defending Vault Bunker approach
      const sentryPts = [
        { pos: [-14, 174], kind: 'blocker' },
        { pos: [14, 174], kind: 'blocker' },
        { pos: [0, 148], kind: 'drone' },
      ];
      for (const sp of sentryPts) {
        this._spawnAt(sp.pos[0], sp.pos[1], sp.kind, prof.damageScale);
      }
      return;
    }

    for (let i = 0; i < prof.initial; i++) {
      const entry = CAMPUS_INTERCEPTORS[i % CAMPUS_INTERCEPTORS.length];
      this._spawnAt(entry.pos[0], entry.pos[1], entry.kind, prof.damageScale);
    }
  }

  _spawnAt(x, z, kind = 'drone', damageScale = 1.0) {
    const bot = new Bot(
      this.scene,
      x,
      z,
      this.fx,
      this.loot,
      this.stats,
      this.events,
      (weak) => {
        this.state.kills++;
        if (weak) this.state.headshots++;
      },
      { kind, damageScale }
    );
    this.bots.push(bot);
  }

  updateVisualsDuringDrop(elapsed) {
    for (const b of this.bots) {
      b.updateVisualOnly(elapsed);
    }
  }

  update(dt, elapsed, playerPos, playerVel, projectiles, vehicleSpeed = 0) {
    const p = this.state.phase;
    if (p === MATCH_PHASES.FREEFALL || p === MATCH_PHASES.PARACHUTE || p === MATCH_PHASES.AIRCRAFT) {
      this.updateVisualsDuringDrop(elapsed);
      return;
    }
    if (p !== MATCH_PHASES.PLAY && p !== MATCH_PHASES.FINALE) return;

    if (!this._warnedOnLand && this.bots.length > 0) {
      this._warnedOnLand = true;
      this.events.emit('feed:push', 'CAMPUS INTERCEPTORS DETECTED ON ROUTES');
    }

    const ramming = Math.abs(vehicleSpeed) > 10.5;
    for (let i = this.bots.length - 1; i >= 0; i--) {
      const b = this.bots[i];
      if (!b.alive) {
        b.dispose();
        this.bots.splice(i, 1);
        continue;
      }
      // Cyber-Moto X9 high-speed ram attack!
      if (ramming && b.ramCooldown <= 0) {
        const rd = Math.hypot(b.pos.x - playerPos.x, b.pos.z - playerPos.z);
        if (rd <= 1.75) {
          b.ramCooldown = 0.65;
          this.fx.spawnSparks(b.pos, 0x22e6ff, 12);
          b.takeDamage(50, false);
          if (!b.alive) {
            b.dispose();
            this.bots.splice(i, 1);
            continue;
          }
        }
      }
      b.update(dt, elapsed, playerPos, playerVel, projectiles);
    }

    const prof = this._getModeProfile();
    if (this.bots.length < prof.maxAlive) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnTimer = prof.interval;
        const entry = CAMPUS_INTERCEPTORS[Math.floor(Math.random() * CAMPUS_INTERCEPTORS.length)];
        const pt = entry ? entry.pos : BOT_SPAWN_MARKERS[Math.floor(Math.random() * BOT_SPAWN_MARKERS.length)];
        if (Math.hypot(pt[0] - playerPos.x, pt[1] - playerPos.z) > 22) {
          this._spawnAt(pt[0], pt[1], entry?.kind || 'drone', prof.damageScale);
        }
      }
    }
  }

  dispose() {
    for (const b of this.bots) b.dispose();
    this.bots = [];
  }
}
