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
    this._shockCooldown = 4.6;
    this._shockWarnTimer = 0;
    this._shockWaveActive = false;
    this._shockWaveRadius = 1.0;
    this._shockHitPlayer = false;
    this._hitFlashTimer = 0;
    this._cannonRecoil = 0;
    this._dashTimer = 0;
    this._dashCooldown = 3.2;
    this._dashDir = 1;
    this._bankRoll = 0;
    this._pitchTilt = 0;
    this._postDefeatBursts = 0;
    this._postDefeatTimer = 0;

    this._tmpDir = new THREE.Vector3();
    this._tmpMuzzle = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0);
    this.disposables = [];
    this.thrusters = [];
    this.cannonPods = [];

    this._buildMesh();
  }

  _buildMesh() {
    this.hitGroup = new THREE.Group();
    this.hitGroup.rotation.order = 'YXZ';
    this.hitGroup.visible = false;

    const obsidianMat = new THREE.MeshPhysicalMaterial({
      color: 0x0c162b,
      roughness: 0.24,
      metalness: 0.88,
      clearcoat: 1.0,
      clearcoatRoughness: 0.1,
      envMapIntensity: 1.65,
    });
    const alloyMat = new THREE.MeshStandardMaterial({
      color: 0x8294ad,
      roughness: 0.2,
      metalness: 0.94,
      envMapIntensity: 1.75,
    });
    this.coreMat = new THREE.MeshStandardMaterial({
      color: 0xff3355,
      emissive: 0xff3355,
      emissiveIntensity: 3.1,
      roughness: 0.12,
    });
    this.shieldMat = new THREE.MeshBasicMaterial({
      color: 0x22e6ff,
      transparent: true,
      opacity: 0.88,
    });
    this.domeMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(0x22e6ff) },
      },
      vertexShader: `
        varying vec3 vNormalW;
        varying vec3 vViewPos;
        varying vec3 vLocal;
        void main() {
          vLocal = position;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mv.xyz;
          vNormalW = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColor;
        varying vec3 vNormalW;
        varying vec3 vViewPos;
        varying vec3 vLocal;
        void main() {
          vec3 V = normalize(vViewPos);
          float fresnel = pow(1.0 - max(dot(normalize(vNormalW), V), 0.0), 2.4);
          float scan = sin(vLocal.y * 14.0 - uTime * 5.2) * 0.5 + 0.5;
          float hexBand = sin(vLocal.x * 12.0 + vLocal.z * 12.0 + uTime * 2.4) * 0.5 + 0.5;
          float alpha = clamp(fresnel * 0.52 + scan * hexBand * 0.14, 0.04, 0.68);
          gl_FragColor = vec4(uColor * (0.9 + fresnel * 0.6), alpha);
        }
      `,
    });
    const goldMat = new THREE.MeshBasicMaterial({ color: 0xffd24a });
    const flameMat = new THREE.MeshBasicMaterial({
      color: 0xff6b35,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    // Central armored Titan sentinel chassis
    const torsoGeo = new THREE.BoxGeometry(1.72, 2.1, 1.3);
    const torso = new THREE.Mesh(torsoGeo, obsidianMat);
    torso.castShadow = true;

    const chestArmorGeo = new THREE.BoxGeometry(2.0, 0.78, 1.42);
    const chestArmor = new THREE.Mesh(chestArmorGeo, alloyMat);
    chestArmor.position.y = 0.5;

    const crownGeo = new THREE.ConeGeometry(0.6, 1.25, 6);
    const crown = new THREE.Mesh(crownGeo, alloyMat);
    crown.position.set(0, 1.62, 0);

    const haloGeo = new THREE.TorusGeometry(0.88, 0.045, 8, 24);
    this.haloRing = new THREE.Mesh(haloGeo, goldMat);
    this.haloRing.position.set(0, 1.75, -0.1);
    this.haloRing.rotation.x = Math.PI * 0.44;

    const visorGeo = new THREE.BoxGeometry(1.05, 0.24, 0.22);
    const visor = new THREE.Mesh(visorGeo, goldMat);
    visor.position.set(0, 1.22, 0.65);

    // Articulated Twin Shoulder Wing-Pods + Plasma Cannons + Jet Plumes
    const wingGeo = new THREE.BoxGeometry(0.36, 2.55, 0.92);
    const cannonGeo = new THREE.CylinderGeometry(0.2, 0.24, 1.5, 10);
    cannonGeo.rotateX(Math.PI / 2);
    const tipGeo = new THREE.SphereGeometry(0.18, 10, 10);
    const flameGeo = new THREE.ConeGeometry(0.24, 1.35, 10);
    flameGeo.rotateX(Math.PI);

    for (const sx of [-1, 1]) {
      const pod = new THREE.Group();
      pod.position.set(sx * 1.55, 0.4, -0.05);

      const wing = new THREE.Mesh(wingGeo, obsidianMat);
      wing.rotation.z = sx * -0.22;

      const cannon = new THREE.Mesh(cannonGeo, alloyMat);
      cannon.position.set(0, 0.2, 0.62);

      const tip = new THREE.Mesh(tipGeo, this.coreMat);
      tip.position.set(0, 0.2, 1.36);

      const thruster = new THREE.Mesh(flameGeo, flameMat);
      thruster.position.set(0, -1.65, -0.2);

      pod.add(wing, cannon, tip, thruster);
      this.hitGroup.add(pod);
      this.cannonPods.push(pod);
      this.thrusters.push(thruster);
    }

    const mainFlame = new THREE.Mesh(flameGeo, flameMat);
    mainFlame.scale.set(1.5, 1.4, 1.5);
    mainFlame.position.set(0, -1.75, -0.2);
    this.thrusters.push(mainFlame);

    // Exposed Crimson Reactor Core + Orbiting Shield Barrier Sphere + Rings
    const coreGeo = new THREE.OctahedronGeometry(0.54, 1);
    this.coreMesh = new THREE.Mesh(coreGeo, this.coreMat);
    this.coreMesh.position.set(0, 0.05, 0.76);

    const domeGeo = new THREE.IcosahedronGeometry(2.65, 1);
    this.shieldDome = new THREE.Mesh(domeGeo, this.domeMat);

    const ringGeoA = new THREE.TorusGeometry(2.25, 0.06, 8, 40);
    this.shieldRingA = new THREE.Mesh(ringGeoA, this.shieldMat);
    this.shieldRingA.rotation.x = Math.PI * 0.35;

    const ringGeoB = new THREE.TorusGeometry(2.6, 0.05, 8, 40);
    this.shieldRingB = new THREE.Mesh(ringGeoB, this.shieldMat);
    this.shieldRingB.rotation.y = Math.PI * 0.4;

    // Crimson Laser Targeting Beam Telegraph
    const laserGeo = new THREE.CylinderGeometry(0.03, 0.03, 42, 6);
    laserGeo.rotateX(Math.PI / 2);
    laserGeo.translate(0, 0, 21);
    this.laserMat = new THREE.MeshBasicMaterial({
      color: 0xff3355,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.laserBeam = new THREE.Mesh(laserGeo, this.laserMat);
    this.laserBeam.position.set(0, 0.15, 0.8);
    this.laserBeam.visible = false;

    // 3 Revolving Orbital Defense Satellites around AUDIT-PRIME
    this.orbitalGroup = new THREE.Group();
    const satGeo = new THREE.OctahedronGeometry(0.32, 0);
    const satRingGeo = new THREE.TorusGeometry(0.46, 0.03, 6, 16);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const sat = new THREE.Group();
      sat.position.set(Math.cos(a) * 3.1, Math.sin(i * 1.4) * 0.45, Math.sin(a) * 3.1);
      const body = new THREE.Mesh(satGeo, alloyMat);
      const ring = new THREE.Mesh(satRingGeo, this.coreMat);
      ring.rotation.x = Math.PI / 2;
      sat.add(body, ring);
      this.orbitalGroup.add(sat);
    }

    // Persistent Boss Dynamic Arena PointLight (intensity modulated -> zero shader recompile!)
    this.bossLight = new THREE.PointLight(0xff3355, 0, 24, 1.5);
    this.bossLight.position.set(0, 0.5, 1.0);

    this.hitGroup.add(
      torso,
      chestArmor,
      crown,
      this.haloRing,
      visor,
      mainFlame,
      this.coreMesh,
      this.shieldDome,
      this.shieldRingA,
      this.shieldRingB,
      this.laserBeam,
      this.orbitalGroup,
      this.bossLight
    );
    this.hitGroup.traverse((c) => {
      if (c.isMesh) {
        c.userData.boss = this;
        c.userData.isWeakPoint = c === this.coreMesh;
      }
    });

    // Ground Hazard Telegraph Warning Ring + Expanding Audit Shockwave Ring
    const warnGeo = new THREE.RingGeometry(0.4, 2.2, 48);
    warnGeo.rotateX(-Math.PI / 2);
    this.warnMat = new THREE.MeshBasicMaterial({
      color: 0xffd24a,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.warnMesh = new THREE.Mesh(warnGeo, this.warnMat);
    this.warnMesh.visible = false;

    const waveGeo = new THREE.RingGeometry(0.75, 1.48, 48);
    waveGeo.rotateX(-Math.PI / 2);
    this.waveMat = new THREE.MeshBasicMaterial({
      color: 0xff3355,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.waveMesh = new THREE.Mesh(waveGeo, this.waveMat);
    this.waveMesh.visible = false;

    this.scene.add(this.hitGroup, this.warnMesh, this.waveMesh);

    this.disposables.push(
      obsidianMat,
      alloyMat,
      this.coreMat,
      this.shieldMat,
      this.domeMat,
      goldMat,
      flameMat,
      this.laserMat,
      this.warnMat,
      torsoGeo,
      chestArmorGeo,
      crownGeo,
      haloGeo,
      visorGeo,
      wingGeo,
      cannonGeo,
      tipGeo,
      flameGeo,
      coreGeo,
      domeGeo,
      ringGeoA,
      ringGeoB,
      laserGeo,
      warnGeo,
      waveGeo,
      satGeo,
      satRingGeo,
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
    this._cannonRecoil = 0;
    this._dashTimer = 0;
    this._dashCooldown = 3.2;
    this._bankRoll = 0;
    this._pitchTilt = 0;
    this._postDefeatBursts = 0;
    this._postDefeatTimer = 0;

    this.hitGroup.visible = false;
    this.bossLight.intensity = 0;
    this.warnMesh.visible = false;
    this.waveMesh.visible = false;
    this.laserBeam.visible = false;
    this.shieldDome.visible = true;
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
    this.bossLight.color.setHex(0x22e6ff);
    this.bossLight.intensity = 10.5;
    if (this.domeMat?.uniforms?.uColor) {
      this.domeMat.uniforms.uColor.value.setHex(0x22e6ff);
    }
    this.shieldDome.visible = true;
    this.shieldRingA.visible = true;
    this.shieldRingB.visible = true;
    this.warnMesh.visible = false;
    this.laserBeam.visible = false;

    this.fx.spawnShockwave(this.pos, 0xff3355, 11);
    this.fx.spawnSparks(this.pos, 0x22e6ff, 34);
    this.events.emit('fx:cameraShake', 0.25);
    this.events.emit('boss:intro', { name: 'AUDIT-PRIME', sub: 'VAULT CITADEL APEX GUARDIAN' });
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
        this.shieldDome.visible = false;
        this.shieldRingA.visible = false;
        this.shieldRingB.visible = false;
        this.bossLight.color.setHex(0xff3355);
        this.fx.spawnShatter(this.pos, { x: 3.2, y: 3.2, z: 3.2 }, 0x22e6ff);
        this.fx.spawnShockwave(this.pos, 0x22e6ff, 11);
        this.events.emit('sfx:shatter');
        this.events.emit('fx:cameraShake', 0.24);
        this.events.emit('fx:slowmo', { scale: 0.45, duration: 0.22 });
        this.events.emit('ui:toast', { text: 'AUDIT-PRIME BARRIER SHATTERED — CORE EXPOSED!', type: 'gold' });
      }
    } else {
      this.hp = Math.max(0, this.hp - dmg);
      if (this.phase === 1 && this.hp <= this.maxHp * 0.5 && this.hp > 0) {
        this.phase = 2;
        this.coreMat.color.setHex(0xffd24a);
        this.coreMat.emissive.setHex(0xffd24a);
        this.bossLight.color.setHex(0xffd24a);
        this.fx.spawnShockwave(this.pos, 0xffd24a, 13.5);
        this.fx.spawnShockwave(this.pos, 0xff3355, 8.0);
        this.fx.spawnSparks(this.pos, 0xffd24a, 42);
        this.events.emit('fx:cameraShake', 0.34);
        this.events.emit('fx:slowmo', { scale: 0.45, duration: 0.25 });
        this.events.emit('boss:phase2', this.pos);
        this.events.emit('boss:intro', {
          name: 'AUDIT-PRIME · OVERDRIVE',
          sub: 'PHASE II UNLEASHED · JUMP [SPACE] OVER SHOCKWAVES!',
        });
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
    this.bossLight.intensity = 0;
    this.warnMesh.visible = false;
    this.waveMesh.visible = false;
    this.laserBeam.visible = false;

    this._postDefeatBursts = 5;
    this._postDefeatTimer = 0.14;

    this.fx.spawnShatter(this.pos, { x: 5.2, y: 5.2, z: 5.2 }, 0xffd24a);
    this.fx.spawnSparks(this.pos, 0x22e6ff, 60);
    this.fx.spawnShockwave(this.pos, 0xffd24a, 15);
    this.fx.spawnSmoke(this.pos, 6);
    this.events.emit('sfx:shatter');
    this.events.emit('fx:cameraShake', 0.42);
    this.events.emit('fx:slowmo', { scale: 0.22, duration: 0.72 });
    this.events.emit('boss:intro', {
      name: 'AUDIT-PRIME DESTROYED',
      sub: 'VAULT BUNKER BREACHED · DATABASE LOCKED!',
    });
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
    // Chained multi-stage Victory Explosion sequence after defeat
    if (this.defeated && this._postDefeatBursts > 0) {
      this._postDefeatTimer -= dt;
      if (this._postDefeatTimer <= 0) {
        this._postDefeatBursts--;
        this._postDefeatTimer = 0.16;
        const off = new THREE.Vector3((Math.random() - 0.5) * 4.5, (Math.random() - 0.3) * 2.5, (Math.random() - 0.5) * 4.5);
        const burstPos = this.pos.clone().add(off);
        this.fx.spawnShockwave(burstPos, this._postDefeatBursts % 2 === 0 ? 0xffd24a : 0x22e6ff, 11);
        this.fx.spawnSparks(burstPos, 0xff3355, 28);
        this.events.emit('fx:cameraShake', 0.2);
      }
    }

    if (!this.alive) return;

    if (this._cannonRecoil > 0) this._cannonRecoil = Math.max(0, this._cannonRecoil - dt * 5.5);
    this.bossLight.intensity = (this.phase === 2 ? 9.5 : 7.0) + Math.sin(elapsed * 8) * 1.5 + this._cannonRecoil * 5.0;
    if (this._hitFlashTimer > 0) {
      this._hitFlashTimer -= dt;
      const sc = 1 + this._hitFlashTimer * 0.45;
      this.hitGroup.scale.set(sc, sc, sc);
    } else {
      this.hitGroup.scale.setScalar(1);
    }

    // Orbit shield dome, rings, halo crown & thruster flames
    if (this.domeMat?.uniforms?.uTime) {
      this.domeMat.uniforms.uTime.value = elapsed;
    }
    if (this.shield > 0) {
      this.shieldDome.rotation.y = elapsed * 0.85;
      this.shieldRingA.rotation.y = elapsed * 2.5;
      this.shieldRingB.rotation.x = elapsed * -2.1;
    }
    this.haloRing.rotation.z = elapsed * 2.6;
    this.orbitalGroup.rotation.y = elapsed * (this.phase === 2 ? 3.2 : 1.5);
    this.orbitalGroup.rotation.z = Math.sin(elapsed * 1.3) * 0.22;
    this.coreMesh.rotation.y = elapsed * 3.4;
    this.coreMesh.rotation.x = elapsed * 1.6;
    const corePulse = this.shield <= 0 || this.phase >= 2 ? 1.2 + Math.sin(elapsed * 10) * 0.16 : 1.0 + Math.sin(elapsed * 4) * 0.06;
    this.coreMesh.scale.setScalar(corePulse);
    if (this.phase >= 2 && Math.random() < 0.25) {
      this.fx.spawnSparks(this.pos, 0xffd24a, 2);
    }
    for (const th of this.thrusters) {
      const s = 0.85 + Math.sin(elapsed * 38) * 0.25 + (this._dashTimer > 0 ? 0.55 : 0);
      th.scale.set(1, s, 1);
    }
    for (const pod of this.cannonPods) {
      pod.position.z = -0.05 - this._cannonRecoil * 0.35;
    }

    if (this.stunTimer > 0) {
      this.stunTimer -= dt;
      this.laserBeam.visible = false;
      this.state.boss.warning = `SYSTEM STUNNED (${this.stunTimer.toFixed(1)}s) · +40% DMG!`;
      return;
    }

    // Lateral Turbo Dash maneuver across Vault Citadel
    if (this._dashTimer > 0) {
      this._dashTimer -= dt;
    } else {
      this._dashCooldown -= dt;
      if (this._dashCooldown <= 0) {
        this._dashCooldown = this.phase === 2 ? 2.6 : 3.8;
        this._dashTimer = 0.44;
        this._dashDir *= -1;
        this.fx.spawnSparks(this.pos, 0x22e6ff, 12);
      }
    }

    // Hover-strafe & velocity banking across North Vault Citadel facing player
    const strafeFreq = this.phase === 2 ? 1.05 : 0.68;
    const prevX = this.pos.x;
    const prevZ = this.pos.z;
    const dashBonus = this._dashTimer > 0 ? this._dashDir * 9.5 : 0;
    const targetX = THREE.MathUtils.clamp(this.anchorX + Math.sin(elapsed * strafeFreq) * 13.5 + dashBonus, -24, 24);
    const targetZ = this.anchorZ + Math.cos(elapsed * 0.5) * 5.0;
    this.pos.x = THREE.MathUtils.lerp(this.pos.x, targetX, 1 - Math.exp(-(this._dashTimer > 0 ? 7.5 : 3.2) * dt));
    this.pos.z = THREE.MathUtils.lerp(this.pos.z, targetZ, 1 - Math.exp(-3.2 * dt));
    const gy = Terrain.getHeightAt(this.pos.x, this.pos.z);
    this.pos.y = gy + 2.65 + Math.sin(elapsed * 2.6) * 0.38 + (this._dashTimer > 0 ? 0.3 : 0);

    const dx = playerPos.x - this.pos.x;
    const dz = playerPos.z - this.pos.z;
    this.yaw = Math.atan2(dx, dz);

    const vx = (this.pos.x - prevX) / Math.max(dt, 0.001);
    const vz = (this.pos.z - prevZ) / Math.max(dt, 0.001);
    const sideVel = vx * Math.cos(this.yaw) - vz * Math.sin(this.yaw);
    this._bankRoll = THREE.MathUtils.lerp(this._bankRoll, THREE.MathUtils.clamp(-sideVel * 0.032, -0.44, 0.44), 1 - Math.exp(-10 * dt));
    this._pitchTilt = THREE.MathUtils.lerp(this._pitchTilt, this._fireTimer < 0.35 ? 0.16 : 0.04, 1 - Math.exp(-8 * dt));

    this.hitGroup.position.copy(this.pos);
    this.hitGroup.rotation.set(this._pitchTilt, this.yaw, this._bankRoll);

    // Laser Targeting Telegraph + Twin Shoulder Cannon Plasma Salvo
    this._fireTimer -= dt;
    const dist = Math.hypot(dx, dz);
    if (this._fireTimer > 0 && this._fireTimer < 0.42 && dist < 85) {
      this.laserBeam.visible = true;
      this.laserMat.opacity = THREE.MathUtils.clamp((0.42 - this._fireTimer) * 1.9, 0.12, 0.72);
    } else {
      this.laserBeam.visible = false;
    }

    if (this._fireTimer <= 0 && dist < 85) {
      this._fireTimer = this.phase === 2 ? 1.45 : 2.05;
      this._cannonRecoil = 1.0;
      const spreadList = this.phase === 2 ? [-0.14, 0, 0.14] : [-0.09, 0.09];
      this.cannonPods.forEach((pod, pIdx) => {
        pod.updateMatrixWorld(true);
        this._tmpMuzzle.set(0, 0.2, 1.4).applyMatrix4(pod.matrixWorld);
        for (const sp of spreadList) {
          if (this.phase === 1 && pIdx === 1 && sp === spreadList[0]) continue;
          const dir = this._tmpDir.set(dx, playerPos.y + 1.0 - this._tmpMuzzle.y, dz).normalize();
          dir.applyAxisAngle(this._up, sp);
          projectiles.spawnBotPulse(this._tmpMuzzle, dir, this.phase === 2 ? 8 : 6, this.phase === 2 ? 29 : 25);
        }
      });
    }

    // Phase 2 Telegraphed Audit Shockwave Ring (with expanding Ground Telegraph Disc + Jumpable Blast!)
    if (this.phase >= 2 && !this._shockWaveActive) {
      if (this._shockWarnTimer > 0) {
        this._shockWarnTimer -= dt;
        this.warnMesh.visible = true;
        this.warnMesh.position.set(this.pos.x, gy + 0.26, this.pos.z);
        const warnProgress = 1 - this._shockWarnTimer / 1.35;
        this.warnMesh.scale.setScalar(1.2 + warnProgress * 3.8);
        this.warnMat.opacity = 0.4 + Math.abs(Math.sin(elapsed * 18)) * 0.48;
        this.state.boss.warning = '⚡ INCOMING AUDIT SHOCKWAVE — PRESS [SPACE] TO JUMP!';
        if (this._shockWarnTimer <= 0) {
          this.warnMesh.visible = false;
          this._shockWaveActive = true;
          this._shockWaveRadius = 1.4;
          this._shockHitPlayer = false;
          this.waveMesh.position.set(this.pos.x, gy + 0.28, this.pos.z);
          this.waveMesh.scale.setScalar(1.4);
          this.waveMesh.visible = true;
          this.state.boss.warning = '';
          this.events.emit('sfx:emp');
          this.events.emit('fx:cameraShake', 0.18);
        }
      } else {
        this.warnMesh.visible = false;
        this._shockCooldown -= dt;
        this.state.boss.warning = '';
        if (this._shockCooldown <= 0) {
          this._shockCooldown = 4.9;
          this._shockWarnTimer = 1.35;
        }
      }
    } else if (this._shockWaveActive) {
      this.warnMesh.visible = false;
      this._shockWaveRadius += dt * 25;
      this.waveMesh.scale.setScalar(this._shockWaveRadius);
      this.waveMat.opacity = Math.max(0, 1 - this._shockWaveRadius / 21);

      const pDist = Math.hypot(playerPos.x - this.waveMesh.position.x, playerPos.z - this.waveMesh.position.z);
      const pGroundY = Terrain.getHeightAt(playerPos.x, playerPos.z);
      const playerJumpHeight = playerPos.y - pGroundY;

      if (!this._shockHitPlayer && Math.abs(pDist - this._shockWaveRadius) < 1.45 && playerJumpHeight < 0.75) {
        this._shockHitPlayer = true;
        stats.takeDamage(14, this.pos);
        this.fx.spawnSparks(playerPos, 0xff3355, 14);
      }

      if (this._shockWaveRadius >= 21) {
        this._shockWaveActive = false;
        this.waveMesh.visible = false;
      }
    } else {
      this.warnMesh.visible = false;
      this.state.boss.warning = '';
    }
  }

  dispose() {
    this.scene.remove(this.hitGroup, this.warnMesh, this.waveMesh);
    for (const d of this.disposables) d.dispose();
  }
}
