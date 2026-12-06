import * as THREE from 'three';
import { Terrain } from '../world/Terrain.js';

/**
 * Final Showdown Climax Boss: AUDIT-PRIME (Vault Bunker Guardian).
 * Guards the North Vault Bunker ([0, 195]).
 * - Dual rotating energy shield rings (180 Shield) + Armored Chassis + Crimson Core Weakpoint (320 HP)
 * - Phase 1: Hover strafing + 3-bolt plasma bursts
 * - Phase 2 (<50% HP): Overdrive, faster volleys + telegraphed jumpable Ground Audit Shockwave
 */
export class ShowdownBoss {
  constructor(scene, fx, state, events, onDefeat = null) {
    this.scene = scene;
    this.fx = fx;
    this.state = state;
    this.events = events;
    this.onDefeat = onDefeat;

    this.active = false;
    this.alive = false;
    this.defeated = false;
    this.phase = 1;
    this.maxShield = 180;
    this.shield = 180;
    this.maxHp = 320;
    this.hp = 320;
    this.stunTimer = 0;

    this.anchorX = 0;
    this.anchorZ = 179;
    this.pos = new THREE.Vector3(0, Terrain.getHeightAt(0, 179) + 2.5, 179);
    this.yaw = Math.PI;
    this._fireTimer = 1.4;
    this._shockCooldown = 4.8;
    this._shockWarnTimer = 0;
    this._shockWaveActive = false;
    this._shockWaveRadius = 1.0;
    this._shockHitPlayer = false;
    this._hitFlashTimer = 0;

    this._tmpDir = new THREE.Vector3();
    this._tmpMuzzle = new THREE.Vector3();
    this.disposables = [];

    this._buildMesh();
  }

  _buildMesh() {
    this.hitGroup = new THREE.Group();
    this.hitGroup.visible = false;

    const obsidianMat = new THREE.MeshStandardMaterial({
      color: 0x0e172a,
      roughness: 0.34,
      metalness: 0.82,
    });
    const alloyMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.24,
      metalness: 0.9,
    });
    this.coreMat = new THREE.MeshStandardMaterial({
      color: 0xff3355,
      emissive: 0xff3355,
      emissiveIntensity: 2.6,
      roughness: 0.16,
    });
    this.shieldMat = new THREE.MeshBasicMaterial({
      color: 0x22e6ff,
      transparent: true,
      opacity: 0.82,
    });
    const goldMat = new THREE.MeshBasicMaterial({ color: 0xffd24a });

    // Central armored sentinel chassis
    const torsoGeo = new THREE.BoxGeometry(1.65, 2.05, 1.25);
    const torso = new THREE.Mesh(torsoGeo, obsidianMat);
    torso.castShadow = true;

    const chestArmorGeo = new THREE.BoxGeometry(1.9, 0.72, 1.35);
    const chestArmor = new THREE.Mesh(chestArmorGeo, alloyMat);
    chestArmor.position.y = 0.48;

    const crownGeo = new THREE.ConeGeometry(0.55, 1.15, 6);
    const crown = new THREE.Mesh(crownGeo, alloyMat);
    crown.position.set(0, 1.55, 0);

    const visorGeo = new THREE.BoxGeometry(0.95, 0.22, 0.2);
    const visor = new THREE.Mesh(visorGeo, goldMat);
    visor.position.set(0, 1.18, 0.62);

    // Twin wing-pylons + shoulder plasma cannons
    const wingGeo = new THREE.BoxGeometry(0.32, 2.4, 0.85);
    const cannonGeo = new THREE.CylinderGeometry(0.18, 0.22, 1.35, 10);
    cannonGeo.rotateX(Math.PI / 2);
    const tipGeo = new THREE.SphereGeometry(0.16, 10, 10);

    for (const sx of [-1, 1]) {
      const wing = new THREE.Mesh(wingGeo, obsidianMat);
      wing.position.set(sx * 1.42, 0.35, -0.15);
      wing.rotation.z = sx * -0.22;

      const cannon = new THREE.Mesh(cannonGeo, alloyMat);
      cannon.position.set(sx * 1.48, 0.55, 0.55);

      const tip = new THREE.Mesh(tipGeo, this.coreMat);
      tip.position.set(sx * 1.48, 0.55, 1.24);
      this.hitGroup.add(wing, cannon, tip);
    }

    // Exposed Crimson Reactor Core (WeakPoint = 3x Critical Damage)
    const coreGeo = new THREE.OctahedronGeometry(0.48, 1);
    this.coreMesh = new THREE.Mesh(coreGeo, this.coreMat);
    this.coreMesh.position.set(0, 0.05, 0.72);

    // Counter-rotating orbital barrier rings
    const ringGeoA = new THREE.TorusGeometry(2.15, 0.055, 8, 40);
    this.shieldRingA = new THREE.Mesh(ringGeoA, this.shieldMat);
    this.shieldRingA.rotation.x = Math.PI * 0.35;

    const ringGeoB = new THREE.TorusGeometry(2.45, 0.045, 8, 40);
    this.shieldRingB = new THREE.Mesh(ringGeoB, this.shieldMat);
    this.shieldRingB.rotation.y = Math.PI * 0.4;

    this.hitGroup.add(torso, chestArmor, crown, visor, this.coreMesh, this.shieldRingA, this.shieldRingB);
    this.hitGroup.traverse((c) => {
      if (c.isMesh) {
        c.userData.boss = this;
        c.userData.isWeakPoint = c === this.coreMesh;
      }
    });

    // Expanding ground Audit Shockwave ring
    const waveGeo = new THREE.RingGeometry(0.75, 1.35, 48);
    waveGeo.rotateX(-Math.PI / 2);
    this.waveMat = new THREE.MeshBasicMaterial({
      color: 0xff3355,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.waveMesh = new THREE.Mesh(waveGeo, this.waveMat);
    this.waveMesh.visible = false;

    this.scene.add(this.hitGroup, this.waveMesh);

    this.disposables.push(
      obsidianMat,
      alloyMat,
      this.coreMat,
      this.shieldMat,
      goldMat,
      torsoGeo,
      chestArmorGeo,
      crownGeo,
      visorGeo,
      wingGeo,
      cannonGeo,
      tipGeo,
      coreGeo,
      ringGeoA,
      ringGeoB,
      waveGeo,
      this.waveMat
    );
  }

  reset() {
    this.active = false;
    this.alive = false;
    this.defeated = false;
    this.phase = 1;
    this.shield = this.maxShield;
    this.hp = this.maxHp;
    this.stunTimer = 0;
    this._fireTimer = 1.4;
    this._shockCooldown = 4.8;
    this._shockWarnTimer = 0;
    this._shockWaveActive = false;
    this._hitFlashTimer = 0;

    this.hitGroup.visible = false;
    this.waveMesh.visible = false;
    this.shieldRingA.visible = true;
    this.shieldRingB.visible = true;
    this.coreMat.color.setHex(0xff3355);
    this.coreMat.emissive.setHex(0xff3355);
    this._syncState();
  }

  spawn() {
    if (this.active || this.defeated) return;
    this.active = true;
    this.alive = true;
    this.phase = 1;
    this.shield = this.maxShield;
    this.hp = this.maxHp;
    this.stunTimer = 0;
    this._fireTimer = 1.2;
    this._shockCooldown = 4.5;
    this._shockWarnTimer = 0;
    this._shockWaveActive = false;

    const gy = Terrain.getHeightAt(this.anchorX, this.anchorZ);
    this.pos.set(this.anchorX, gy + 2.55, this.anchorZ);
    this.yaw = Math.PI;
    this.hitGroup.position.copy(this.pos);
    this.hitGroup.rotation.y = this.yaw;
    this.hitGroup.visible = true;
    this.shieldRingA.visible = true;
    this.shieldRingB.visible = true;

    this.fx.spawnShockwave(this.pos, 0xff3355, 11);
    this.fx.spawnSparks(this.pos, 0x22e6ff, 34);
    this.events.emit('fx:cameraShake', 0.22);
    this.events.emit('ui:toast', {
      text: 'FINAL SHOWDOWN: AUDIT-PRIME AWAKENED! Target Crimson Core!',
      type: 'danger',
    });
    this.events.emit('feed:push', 'BOSS DEPLOYED: AUDIT-PRIME');
    this._syncState();
  }

  stun(duration) {
    if (!this.alive) return;
    this.stunTimer = Math.max(this.stunTimer, duration);
    this.takeDamage(38, false);
    this.fx.spawnSparks(this.pos, 0x22e6ff, 20);
    this.events.emit('ui:toast', { text: 'EMP Disrupted AUDIT-PRIME!', type: 'cyan' });
  }

  takeDamage(amount, isWeakPoint = false) {
    if (!this.alive) return;
    const mult = this.stunTimer > 0 ? 1.4 : 1.0;
    const dmg = Math.round(amount * mult);
    this._hitFlashTimer = 0.08;

    if (this.shield > 0) {
      this.shield = Math.max(0, this.shield - dmg);
      if (this.shield <= 0) {
        this.shieldRingA.visible = false;
        this.shieldRingB.visible = false;
        this.fx.spawnShatter(this.pos, { x: 2.8, y: 2.8, z: 2.8 }, 0x22e6ff);
        this.events.emit('sfx:shatter');
        this.events.emit('ui:toast', { text: 'AUDIT-PRIME BARRIER SHATTERED — CORE EXPOSED!', type: 'gold' });
      }
    } else {
      this.hp = Math.max(0, this.hp - dmg);
      if (this.phase === 1 && this.hp <= this.maxHp * 0.5 && this.hp > 0) {
        this.phase = 2;
        this.coreMat.color.setHex(0xffd24a);
        this.coreMat.emissive.setHex(0xffd24a);
        this.fx.spawnShockwave(this.pos, 0xffd24a, 9);
        this.events.emit('ui:toast', { text: 'AUDIT-PRIME PHASE II: OVERDRIVE!', type: 'danger' });
      }
    }

    if (this.hp <= 0) {
      this._handleDefeat(isWeakPoint);
    }
    this._syncState();
  }

  _handleDefeat(isWeakPoint) {
    this.alive = false;
    this.active = false;
    this.defeated = true;
    this.hitGroup.visible = false;
    this.waveMesh.visible = false;

    this.fx.spawnShatter(this.pos, { x: 4.5, y: 4.5, z: 4.5 }, 0xffd24a);
    this.fx.spawnSparks(this.pos, 0x22e6ff, 50);
    this.fx.spawnShockwave(this.pos, 0xffd24a, 14);
    this.events.emit('sfx:shatter');
    this.events.emit('fx:cameraShake', 0.35);
    this.events.emit('fx:slowmo', { scale: 0.22, duration: 0.65 });
    this.events.emit('feed:push', isWeakPoint ? 'CRITICAL OVERLOAD: AUDIT-PRIME DESTROYED' : 'AUDIT-PRIME NEUTRALIZED');

    this._syncState();
    this.onDefeat?.();
  }

  _syncState() {
    this.state.boss.active = this.active;
    this.state.boss.defeated = this.defeated;
    this.state.boss.hp = this.hp;
    this.state.boss.maxHp = this.maxHp;
    this.state.boss.shield = this.shield;
    this.state.boss.maxShield = this.maxShield;
    this.state.boss.phase = this.phase;
    if (!this.alive) this.state.boss.warning = '';
  }

  update(dt, elapsed, playerPos, stats, projectiles) {
    if (!this.alive) return;

    if (this._hitFlashTimer > 0) {
      this._hitFlashTimer -= dt;
      const sc = 1 + this._hitFlashTimer * 0.45;
      this.hitGroup.scale.set(sc, sc, sc);
    } else {
      this.hitGroup.scale.setScalar(1);
    }

    // Orbit shield rings + core spin
    if (this.shield > 0) {
      this.shieldRingA.rotation.y = elapsed * 2.2;
      this.shieldRingB.rotation.x = elapsed * -1.8;
    }
    this.coreMesh.rotation.y = elapsed * 3.0;
    this.coreMesh.rotation.x = elapsed * 1.4;

    if (this.stunTimer > 0) {
      this.stunTimer -= dt;
      this.state.boss.warning = `SYSTEM STUNNED (${this.stunTimer.toFixed(1)}s)`;
      return;
    }

    // Hover-strafe across North Vault Citadel plaza facing player
    const strafeFreq = this.phase === 2 ? 0.95 : 0.62;
    const targetX = this.anchorX + Math.sin(elapsed * strafeFreq) * 12.5;
    const targetZ = this.anchorZ + Math.cos(elapsed * 0.45) * 4.5;
    this.pos.x = THREE.MathUtils.lerp(this.pos.x, targetX, 1 - Math.exp(-2.8 * dt));
    this.pos.z = THREE.MathUtils.lerp(this.pos.z, targetZ, 1 - Math.exp(-2.8 * dt));
    const gy = Terrain.getHeightAt(this.pos.x, this.pos.z);
    this.pos.y = gy + 2.55 + Math.sin(elapsed * 2.4) * 0.35;

    const dx = playerPos.x - this.pos.x;
    const dz = playerPos.z - this.pos.z;
    this.yaw = Math.atan2(dx, dz);
    this.hitGroup.position.copy(this.pos);
    this.hitGroup.rotation.y = this.yaw;

    // Plasma Burst Volley
    this._fireTimer -= dt;
    const dist = Math.hypot(dx, dz);
    if (this._fireTimer <= 0 && dist < 85) {
      this._fireTimer = this.phase === 2 ? 1.55 : 2.15;
      for (const spreadAngle of [-0.11, 0, 0.11]) {
        const dir = this._tmpDir.set(dx, playerPos.y + 1.0 - this.pos.y, dz).normalize();
        dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), spreadAngle);
        this._tmpMuzzle.copy(this.pos).addScaledVector(dir, 1.3);
        projectiles.spawnBotPulse(this._tmpMuzzle, dir, this.phase === 2 ? 8 : 6, 26);
      }
    }

    // Phase 2 Telegraphed Audit Shockwave Ring (Jumpable!)
    if (this.phase >= 2 && !this._shockWaveActive) {
      if (this._shockWarnTimer > 0) {
        this._shockWarnTimer -= dt;
        this.state.boss.warning = 'INCOMING AUDIT SHOCKWAVE — JUMP [SPACE] OR EVADE!';
        if (this._shockWarnTimer <= 0) {
          this._shockWaveActive = true;
          this._shockWaveRadius = 1.4;
          this._shockHitPlayer = false;
          this.waveMesh.position.set(this.pos.x, gy + 0.25, this.pos.z);
          this.waveMesh.scale.setScalar(1.4);
          this.waveMesh.visible = true;
          this.state.boss.warning = '';
          this.events.emit('sfx:emp');
        }
      } else {
        this._shockCooldown -= dt;
        this.state.boss.warning = '';
        if (this._shockCooldown <= 0) {
          this._shockCooldown = 5.2;
          this._shockWarnTimer = 1.35;
        }
      }
    } else if (this._shockWaveActive) {
      this._shockWaveRadius += dt * 24;
      this.waveMesh.scale.setScalar(this._shockWaveRadius);
      this.waveMat.opacity = Math.max(0, 1 - this._shockWaveRadius / 20);

      const pDist = Math.hypot(playerPos.x - this.waveMesh.position.x, playerPos.z - this.waveMesh.position.z);
      const pGroundY = Terrain.getHeightAt(playerPos.x, playerPos.z);
      const playerJumpHeight = playerPos.y - pGroundY;

      if (!this._shockHitPlayer && Math.abs(pDist - this._shockWaveRadius) < 1.35 && playerJumpHeight < 0.72) {
        this._shockHitPlayer = true;
        stats.takeDamage(14, this.pos);
        this.fx.spawnSparks(playerPos, 0xff3355, 10);
      }

      if (this._shockWaveRadius >= 20) {
        this._shockWaveActive = false;
        this.waveMesh.visible = false;
      }
    } else {
      this.state.boss.warning = '';
    }
  }

  dispose() {
    this.scene.remove(this.hitGroup, this.waveMesh);
    for (const d of this.disposables) d.dispose();
  }
}
