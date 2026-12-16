import * as THREE from 'three';
import { Terrain } from '../world/Terrain.js';
import { WEAPONS_CONFIG } from './Weapons.config.js';

export class Projectiles {
  constructor(scene, fx, events) {
    this.scene = scene;
    this.fx = fx;
    this.events = events;
    this.pulses = [];
    this.grenades = [];

    this.pulseGeo = new THREE.SphereGeometry(0.18, 10, 10);
    this.pulseMat = new THREE.MeshBasicMaterial({ color: 0xff3355 });
    this.pulseHaloGeo = new THREE.SphereGeometry(0.32, 8, 8);
    this.pulseHaloMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.pulseTailGeo = new THREE.ConeGeometry(0.16, 1.15, 8);
    this.pulseTailGeo.rotateX(-Math.PI / 2);
    this.pulseTailGeo.translate(0, 0, -0.58);
    this.grenadeGeo = new THREE.SphereGeometry(0.2, 12, 12);
    this.grenadeMat = new THREE.MeshStandardMaterial({
      color: 0x22e6ff,
      emissive: 0x22e6ff,
      emissiveIntensity: 2.2,
    });
  }

  spawnBotPulse(origin, dir, damage = 6, speed = 22) {
    const mesh = new THREE.Group();
    const core = new THREE.Mesh(this.pulseGeo, this.pulseMat);
    const halo = new THREE.Mesh(this.pulseHaloGeo, this.pulseHaloMat);
    const tail = new THREE.Mesh(this.pulseTailGeo, this.pulseHaloMat);
    mesh.add(core, halo, tail);
    mesh.position.copy(origin);
    mesh.lookAt(origin.x + dir.x, origin.y + dir.y, origin.z + dir.z);
    this.scene.add(mesh);
    this.pulses.push({
      mesh,
      pos: origin.clone(),
      vel: dir.clone().multiplyScalar(speed),
      damage,
      life: 3.0,
      age: 0,
    });
  }

  throwEmp(origin, dir) {
    const cfg = WEAPONS_CONFIG.emp;
    const mesh = new THREE.Mesh(this.grenadeGeo, this.grenadeMat);
    mesh.position.copy(origin);
    this.scene.add(mesh);
    this.grenades.push({
      mesh,
      pos: origin.clone(),
      vel: dir.clone().multiplyScalar(cfg.throwSpeed).add(new THREE.Vector3(0, 4.5, 0)),
      fuse: cfg.fuse,
    });
  }

  update(dt, playerPos, stats, bots, destructibles, showdownBoss = null) {
    // Update bot plasma pulses
    for (let i = this.pulses.length - 1; i >= 0; i--) {
      const p = this.pulses[i];
      p.life -= dt;
      p.age = (p.age || 0) + dt;
      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);
      const pulseScale = 0.92 + Math.sin(p.age * 26) * 0.24;
      p.mesh.scale.setScalar(pulseScale);

      const playerCenterY = playerPos.y + 0.95;
      const dPlayer = Math.hypot(p.pos.x - playerPos.x, p.pos.y - playerCenterY, p.pos.z - playerPos.z);
      if (dPlayer <= 0.65) {
        stats.takeDamage(p.damage, p.pos);
        this.fx.spawnSparks(p.pos, 0xff3355, 10);
        this.scene.remove(p.mesh);
        this.pulses.splice(i, 1);
        continue;
      }

      if (p.life <= 0 || p.pos.y <= Terrain.getHeightAt(p.pos.x, p.pos.z)) {
        this.fx.spawnSparks(p.pos, 0xf97316, 4);
        this.scene.remove(p.mesh);
        this.pulses.splice(i, 1);
      }
    }

    // Update EMP grenades
    const empCfg = WEAPONS_CONFIG.emp;
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.fuse -= dt;
      g.vel.y -= 16 * dt;
      g.pos.addScaledVector(g.vel, dt);
      const gy = Terrain.getHeightAt(g.pos.x, g.pos.z) + 0.18;
      if (g.pos.y < gy) {
        g.pos.y = gy;
        g.vel.y = Math.abs(g.vel.y) * 0.35;
        g.vel.x *= 0.6;
        g.vel.z *= 0.6;
        this.fx.spawnSparks(g.pos, 0x22e6ff, 3);
      }
      g.mesh.position.copy(g.pos);
      g.mesh.rotation.x += dt * 10;
      g.mesh.rotation.y += dt * 14;

      if (g.fuse <= 0) {
        this.scene.remove(g.mesh);
        this.grenades.splice(i, 1);

        // Detonate EMP with expanding cyan shockwave blast & camera pulse
        this.fx.spawnShockwave(g.pos, 0x22e6ff, 9.5);
        this.fx.spawnSparks(g.pos, 0x22e6ff, 34);
        this.fx.spawnSmoke(g.pos, 4);
        this.events.emit('sfx:emp');
        this.events.emit('fx:cameraShake', 0.2);

        for (const bot of bots) {
          if (bot.alive && bot.pos.distanceTo(g.pos) <= empCfg.radius) {
            bot.stun(empCfg.stunDuration);
          }
        }
        if (showdownBoss && showdownBoss.alive && showdownBoss.pos.distanceTo(g.pos) <= empCfg.radius + 2.2) {
          showdownBoss.stun(empCfg.stunDuration * 0.85);
        }
        destructibles.damageInRadius(g.pos, empCfg.radius, empCfg.propDamage);
      }
    }
  }

  reset() {
    for (const p of this.pulses) this.scene.remove(p.mesh);
    for (const g of this.grenades) this.scene.remove(g.mesh);
    this.pulses = [];
    this.grenades = [];
  }

  dispose() {
    this.reset();
    this.pulseGeo.dispose();
    this.pulseMat.dispose();
    this.pulseHaloGeo.dispose();
    this.pulseHaloMat.dispose();
    this.pulseTailGeo.dispose();
    this.grenadeGeo.dispose();
    this.grenadeMat.dispose();
  }
}
