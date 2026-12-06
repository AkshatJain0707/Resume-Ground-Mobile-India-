import { MODES, MATCH_PHASES } from '../core/State.js';
import { BOT_SPAWN_MARKERS } from '../resume/Stations.config.js';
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
    this.maxAlive = 6;
    this.spawnTimer = 3.0;
  }

  reset() {
    for (const b of this.bots) b.dispose();
    this.bots = [];
    this.spawnTimer = 2.0;
    if (this.state.mode === MODES.CHALLENGE) {
      for (let i = 0; i < 4; i++) {
        const pt = BOT_SPAWN_MARKERS[i % BOT_SPAWN_MARKERS.length];
        this._spawnAt(pt[0], pt[1]);
      }
    }
  }

  _spawnAt(x, z) {
    const bot = new Bot(this.scene, x, z, this.fx, this.loot, this.stats, this.events, (weak) => {
      this.state.kills++;
      if (weak) this.state.headshots++;
    });
    this.bots.push(bot);
  }

  update(dt, elapsed, playerPos, playerVel, projectiles) {
    if (this.state.mode !== MODES.CHALLENGE || this.state.phase !== MATCH_PHASES.PLAY) return;

    for (let i = this.bots.length - 1; i >= 0; i--) {
      const b = this.bots[i];
      if (!b.alive) {
        b.dispose();
        this.bots.splice(i, 1);
      } else {
        b.update(dt, elapsed, playerPos, playerVel, projectiles);
      }
    }

    if (this.bots.length < this.maxAlive) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnTimer = 9.0;
        const pt = BOT_SPAWN_MARKERS[Math.floor(Math.random() * BOT_SPAWN_MARKERS.length)];
        if (Math.hypot(pt[0] - playerPos.x, pt[1] - playerPos.z) > 16) {
          this._spawnAt(pt[0], pt[1]);
        }
      }
    }
  }

  dispose() {
    for (const b of this.bots) b.dispose();
    this.bots = [];
  }
}
