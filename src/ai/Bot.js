import * as THREE from 'three';
import { Terrain } from '../world/Terrain.js';
import { BotBrain } from './BotBrain.js';

export class Bot {
  constructor(scene, x, z, fx, loot, stats, events, onKill) {
    this.scene = scene;
    this.fx = fx;
    this.loot = loot;
    this.stats = stats;
    this.events = events;
    this.onKill = onKill;

    this.hp = 40;
    this.alive = true;
    this.stunTimer = 0;
    this.alerted = false;
    this.hasAcquired = false;
    this.fireCooldown = 0.8;

    this.home = { x, z };
    this.patrolTarget = { x: x + 3, z: z + 2 };
    this.pos = new THREE.Vector3(x, Terrain.getHeightAt(x, z) + 1.5, z);
    this.yaw = Math.random() * Math.PI * 2;

    this.hitGroup = new THREE.Group();
    this.disposables = [];

    const shellGeo = new THREE.OctahedronGeometry(0.42, 0);
    const shellMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.4,
      metalness: 0.7,
    });
    const shell = new THREE.Mesh(shellGeo, shellMat);
    shell.userData = { bot: this, isWeakPoint: false };

    const coreGeo = new THREE.SphereGeometry(0.2, 10, 10);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xff3355,
      emissive: 0xff3355,
      emissiveIntensity: 2.0,
    });
    const core = new THREE.Mesh(coreGeo, coreMat);
    core.position.z = 0.3;
    core.userData = { bot: this, isWeakPoint: true };

    this.hitGroup.add(shell, core);
    this.hitGroup.position.copy(this.pos);
    scene.add(this.hitGroup);
    this.disposables.push(shellGeo, shellMat, coreGeo, coreMat);
  }

  stun(duration) {
    this.stunTimer = Math.max(this.stunTimer, duration);
    this.fx.spawnSparks(this.pos, 0x22e6ff, 10);
  }

  takeDamage(amount, isWeakPoint) {
    if (!this.alive) return;
    this.hp -= amount;
    this.alerted = true;
    if (this.hp <= 0) {
      this.alive = false;
      this.scene.remove(this.hitGroup);
      this.fx.spawnSparks(this.pos, 0xff3355, 18);
      this.fx.spawnSmoke(this.pos, 3);

      // Drop loot
      const roll = Math.random();
      const dropType = roll < 0.4 ? 'chip' : roll < 0.75 ? 'ammo' : roll < 0.9 ? 'shield' : 'medkit';
      this.loot.spawn(dropType, this.pos.x, this.pos.z);

      this.stats.addXp(30 + (isWeakPoint ? 10 : 0), isWeakPoint ? 'Bot Critical' : 'Glitch Drone');
      this.events.emit('feed:push', 'GLITCH DRONE NEUTRALIZED');
      this.events.emit('sfx:botKill');
      if (this.onKill) this.onKill(isWeakPoint);
    }
  }

  update(dt, elapsed, playerPos, playerVel, projectiles) {
    if (!this.alive) return;
    BotBrain.updateAI(this, dt, playerPos, playerVel, projectiles);
    this.pos.y = Terrain.getHeightAt(this.pos.x, this.pos.z) + 1.5 + Math.sin(elapsed * 3.5 + this.home.x) * 0.16;
    this.hitGroup.position.copy(this.pos);
    this.hitGroup.rotation.y = this.yaw;
  }

  dispose() {
    this.scene.remove(this.hitGroup);
    for (const d of this.disposables) d.dispose();
  }
}
