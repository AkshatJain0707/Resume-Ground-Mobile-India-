import * as THREE from 'three';
import { Terrain } from '../world/Terrain.js';
import { BotBrain } from './BotBrain.js';

/**
 * Next-Gen Dynamic Campus Interceptor & Road Blocker Units:
 * - 'drone': Agile hunter-killer drone with glowing crimson optics, plasma thruster jets,
 *   laser targeting telegraph, velocity tilt-banking, and evasive strafe/dash AI
 * - 'blocker': Armored Sentinel Enforcer with orbiting hexagonal shield arcs, shoulder cannons,
 *   crimson core weak point, thruster plume, and floating world-space HP bar
 */
export class Bot {
  constructor(scene, x, z, fx, loot, stats, events, onKill, opts = {}) {
    this.scene = scene;
    this.fx = fx;
    this.loot = loot;
    this.stats = stats;
    this.events = events;
    this.onKill = onKill;
    this.kind = opts.kind === 'blocker' ? 'blocker' : 'drone';
    this.damageScale = opts.damageScale ?? 1.0;

    this.maxHp = this.kind === 'blocker' ? 85 : 45;
    this.hp = this.maxHp;
    this.alive = true;
    this.stunTimer = 0;
    this.ramCooldown = 0;
    this.alerted = false;
    this.hasAcquired = false;
    this.fireCooldown = 0.9;
    this.strafeSign = Math.random() < 0.5 ? 1 : -1;

    // Dynamic flight kinematics & combat telegraphs
    this.vx = 0;
    this.vz = 0;
    this.bankRoll = 0;
    this.pitchTilt = 0;
    this.dashTimer = 0;
    this.dashCooldown = 1.8 + Math.random() * 1.4;
    this.dashDir = 1;
    this._hitFlashTimer = 0;
    this._recoilTimer = 0;

    this.home = { x, z };
    this.patrolTarget = { x: x + 4, z: z + 3 };
    const groundY = Terrain.getHeightAt(x, z);
    this.baseHover = this.kind === 'blocker' ? 1.18 : 1.62;
    this.pos = new THREE.Vector3(x, groundY + this.baseHover, z);
    this.yaw = Math.random() * Math.PI * 2;

    this.hitGroup = new THREE.Group();
    this.hitGroup.rotation.order = 'YXZ';
    this.disposables = [];
    this.thrusters = [];
    this.hitProxies = [];

    if (this.kind === 'blocker') {
      this._buildBlockerMesh();
    } else {
      this._buildDroneMesh();
    }

    this._buildCombatFX();

    this.hitGroup.position.copy(this.pos);
    scene.add(this.hitGroup);
  }

  _track(res) {
    this.disposables.push(res);
    return res;
  }

  _buildDroneMesh() {
    this.armorMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x162238,
        roughness: 0.22,
        metalness: 0.88,
        envMapIntensity: 1.6,
      })
    );
    const shell = new THREE.Mesh(this._track(new THREE.OctahedronGeometry(0.48, 0)), this.armorMat);
    shell.castShadow = true;
    shell.userData = { bot: this, isWeakPoint: false };

    const coreMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0xff3355,
        emissive: 0xff3355,
        emissiveIntensity: 1.5,
      })
    );
    const core = new THREE.Mesh(this._track(new THREE.SphereGeometry(0.22, 10, 10)), coreMat);
    core.position.z = 0.34;
    core.userData = { bot: this, isWeakPoint: true };

    const gyroMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0xf43f5e,
        emissive: 0xe11d48,
        emissiveIntensity: 0.65,
        roughness: 0.22,
        metalness: 0.85,
      })
    );
    this.gyroRing = new THREE.Mesh(this._track(new THREE.TorusGeometry(0.68, 0.028, 8, 24)), gyroMat);
    this.gyroRing.rotation.x = Math.PI * 0.42;

    const wingGeo = this._track(new THREE.BoxGeometry(0.42, 0.055, 0.26));
    const wingL = new THREE.Mesh(wingGeo, this.armorMat);
    wingL.position.set(0.54, 0.08, -0.05);
    wingL.rotation.z = 0.28;
    const wingR = new THREE.Mesh(wingGeo, this.armorMat);
    wingR.position.set(-0.54, 0.08, -0.05);
    wingR.rotation.z = -0.28;

    const plumeMat = this._track(
      new THREE.MeshBasicMaterial({
        color: 0xff3355,
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const plumeGeo = this._track(new THREE.ConeGeometry(0.14, 0.55, 8));
    plumeGeo.rotateX(Math.PI);
    const thruster = new THREE.Mesh(plumeGeo, plumeMat);
    thruster.position.set(0, -0.52, -0.05);
    this.thrusters.push(thruster);

    this.hitGroup.add(shell, core, this.gyroRing, wingL, wingR, thruster);
    this.hitProxies.push(core, shell);
  }

  _buildBlockerMesh() {
    this.armorMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x131d30,
        roughness: 0.26,
        metalness: 0.88,
        envMapIntensity: 1.55,
      })
    );
    const crimsonMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0xff3355,
        emissive: 0xe11d48,
        emissiveIntensity: 1.35,
        roughness: 0.2,
      })
    );
    const trimMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x64748b,
        roughness: 0.28,
        metalness: 0.88,
      })
    );

    const chest = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.86, 0.82, 0.56)), this.armorMat);
    chest.castShadow = true;
    chest.userData = { bot: this, isWeakPoint: false };

    const head = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.4, 0.32, 0.4)), this.armorMat);
    head.position.set(0, 0.64, 0.04);
    head.castShadow = true;
    head.userData = { bot: this, isWeakPoint: true };

    const visor = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.34, 0.11, 0.08)), crimsonMat);
    visor.position.set(0, 0.65, 0.23);
    visor.userData = { bot: this, isWeakPoint: true };

    const reactor = new THREE.Mesh(this._track(new THREE.SphereGeometry(0.17, 10, 10)), crimsonMat);
    reactor.position.set(0, 0.08, 0.29);
    reactor.userData = { bot: this, isWeakPoint: true };

    const pauldronGeo = this._track(new THREE.BoxGeometry(0.36, 0.34, 0.5));
    const barrelGeo = this._track(new THREE.CylinderGeometry(0.06, 0.075, 0.56, 8));
    for (const sx of [-1, 1]) {
      const pld = new THREE.Mesh(pauldronGeo, this.armorMat);
      pld.position.set(sx * 0.58, 0.34, 0);
      pld.rotation.z = sx * -0.18;
      pld.userData = { bot: this, isWeakPoint: false };

      const arm = new THREE.Mesh(barrelGeo, trimMat);
      arm.rotation.x = Math.PI / 2;
      arm.position.set(sx * 0.6, -0.02, 0.24);
      arm.userData = { bot: this, isWeakPoint: false };

      this.hitGroup.add(pld, arm);
    }

    const skirt = new THREE.Mesh(this._track(new THREE.CylinderGeometry(0.4, 0.54, 0.44, 10)), this.armorMat);
    skirt.position.set(0, -0.62, 0);
    skirt.userData = { bot: this, isWeakPoint: false };

    // Orbiting Hexagonal Energy Shield Ring
    this.shieldOrbit = new THREE.Mesh(
      this._track(new THREE.TorusGeometry(0.95, 0.024, 6, 6, Math.PI * 1.4)),
      crimsonMat
    );
    this.shieldOrbit.position.y = 0.12;
    this.shieldOrbit.rotation.set(0.55, 0, 0.35);

    this.gyroRing = new THREE.Mesh(this._track(new THREE.TorusGeometry(0.84, 0.032, 8, 24)), crimsonMat);
    this.gyroRing.rotation.x = Math.PI / 2;
    this.gyroRing.position.y = -0.84;

    const plumeMat = this._track(
      new THREE.MeshBasicMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const plumeGeo = this._track(new THREE.ConeGeometry(0.24, 0.72, 10));
    plumeGeo.rotateX(Math.PI);
    const thruster = new THREE.Mesh(plumeGeo, plumeMat);
    thruster.position.set(0, -1.06, 0);
    this.thrusters.push(thruster);

    this.hitGroup.add(chest, head, visor, reactor, skirt, this.shieldOrbit, this.gyroRing, thruster);
    this.hitProxies.push(reactor, head, visor, chest, skirt);
  }

  _buildCombatFX() {
    // Laser Aim Telegraph Beam (flashes right before enemy fires!)
    const laserGeo = this._track(new THREE.CylinderGeometry(0.018, 0.018, 24, 6));
    laserGeo.rotateX(Math.PI / 2);
    laserGeo.translate(0, 0, 12);
    this.laserMat = this._track(
      new THREE.MeshBasicMaterial({
        color: 0xff3355,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.laserBeam = new THREE.Mesh(laserGeo, this.laserMat);
    this.laserBeam.position.set(0, this.kind === 'blocker' ? 0.15 : 0, 0.35);
    this.laserBeam.visible = false;
    this.hitGroup.add(this.laserBeam);

    // Floating Crisp World-Space HP Bar
    this.hpGroup = new THREE.Group();
    this.hpGroup.position.y = this.kind === 'blocker' ? 1.25 : 0.95;
    const bgMat = this._track(
      new THREE.MeshBasicMaterial({ color: 0x050914, transparent: true, opacity: 0.8, side: THREE.DoubleSide })
    );
    const bgMesh = new THREE.Mesh(this._track(new THREE.PlaneGeometry(0.95, 0.11)), bgMat);
    this.hpFillMat = this._track(
      new THREE.MeshBasicMaterial({ color: 0xff3355, side: THREE.DoubleSide })
    );
    const fillGeo = this._track(new THREE.PlaneGeometry(0.89, 0.065));
    fillGeo.translate(0.445, 0, 0);
    this.hpFillMesh = new THREE.Mesh(fillGeo, this.hpFillMat);
    this.hpFillMesh.position.set(-0.445, 0, 0.004);
    this.hpGroup.add(bgMesh, this.hpFillMesh);
    this.hpGroup.visible = false;
    this.hitGroup.add(this.hpGroup);
  }

  stun(duration) {
    this.stunTimer = Math.max(this.stunTimer, duration);
    this.fx.spawnSparks(this.pos, 0x22e6ff, 10);
  }

  takeDamage(amount, isWeakPoint) {
    if (!this.alive) return;
    this.hp -= amount;
    this.alerted = true;
    this._hitFlashTimer = 0.14;
    this._recoilTimer = 0.18;
    // Trigger reactive evasive dash when shot
    if (this.dashCooldown <= 0.4) {
      this.dashTimer = 0.32;
      this.dashCooldown = 2.2;
      this.dashDir *= -1;
    }

    if (this.hp <= 0) {
      this.alive = false;
      this.scene.remove(this.hitGroup);
      this.fx.spawnShockwave(
        this.pos,
        this.kind === 'blocker' ? 0xffd24a : 0xff3355,
        this.kind === 'blocker' ? 6.5 : 4.2
      );
      this.fx.spawnSparks(this.pos, this.kind === 'blocker' ? 0xffd24a : 0xff3355, this.kind === 'blocker' ? 28 : 20);
      this.fx.spawnSmoke(this.pos, this.kind === 'blocker' ? 4 : 3);
      this.events.emit('fx:cameraShake', this.kind === 'blocker' ? 0.14 : 0.08);

      const roll = Math.random();
      const dropType = roll < 0.4 ? 'chip' : roll < 0.72 ? 'ammo' : roll < 0.88 ? 'shield' : 'medkit';
      this.loot.spawn(dropType, this.pos.x, this.pos.z);

      const xp = this.kind === 'blocker' ? 50 : 30;
      this.stats.addXp(
        xp + (isWeakPoint ? 15 : 0),
        this.kind === 'blocker' ? 'Road Blocker Cleared' : isWeakPoint ? 'Bot Critical' : 'Glitch Drone'
      );
      this.events.emit('feed:push', this.kind === 'blocker' ? 'ROAD BLOCKER DESTROYED' : 'INTERCEPTOR DRONE NEUTRALIZED');
      this.events.emit('sfx:botKill');
      if (this.onKill) this.onKill(isWeakPoint);
    }
  }

  updateVisualOnly(elapsed) {
    if (!this.alive) return;
    this.pos.y = Terrain.getHeightAt(this.pos.x, this.pos.z) + this.baseHover + Math.sin(elapsed * 3.2 + this.home.x) * 0.16;
    this.hitGroup.position.copy(this.pos);
    this.hitGroup.rotation.set(0, this.yaw, 0);
    if (this.gyroRing) {
      this.gyroRing.rotation.z = elapsed * (this.kind === 'blocker' ? 2.1 : 3.2);
    }
    if (this.shieldOrbit) {
      this.shieldOrbit.rotation.y = elapsed * 2.4;
    }
  }

  update(dt, elapsed, playerPos, playerVel, projectiles) {
    if (!this.alive) return;
    if (this.ramCooldown > 0) this.ramCooldown = Math.max(0, this.ramCooldown - dt);
    if (this._hitFlashTimer > 0) this._hitFlashTimer = Math.max(0, this._hitFlashTimer - dt);
    if (this._recoilTimer > 0) this._recoilTimer = Math.max(0, this._recoilTimer - dt);

    BotBrain.updateAI(this, dt, playerPos, playerVel, projectiles);

    const dashHop = this.dashTimer > 0 ? Math.sin((this.dashTimer / 0.34) * Math.PI) * 0.25 : 0;
    this.pos.y =
      Terrain.getHeightAt(this.pos.x, this.pos.z) +
      this.baseHover +
      dashHop +
      Math.sin(elapsed * 3.8 + this.home.x) * 0.16;
    this.hitGroup.position.copy(this.pos);

    const recoilPitch = this._recoilTimer > 0 ? -Math.sin((this._recoilTimer / 0.18) * Math.PI) * 0.35 : 0;
    this.hitGroup.rotation.set(this.pitchTilt + recoilPitch, this.yaw, this.bankRoll);

    if (this.armorMat) {
      this.armorMat.emissive.setHex(this._hitFlashTimer > 0 ? 0x38bdf8 : 0x000000);
      this.armorMat.emissiveIntensity = this._hitFlashTimer > 0 ? 2.2 : 0;
    }

    if (this.gyroRing) {
      this.gyroRing.rotation.z = elapsed * (this.kind === 'blocker' ? 2.2 : 3.4);
    }
    if (this.shieldOrbit) {
      this.shieldOrbit.rotation.y = elapsed * 2.6;
    }
    for (const t of this.thrusters) {
      const f = 0.8 + Math.sin(elapsed * 36 + this.home.x) * 0.25 + (this.dashTimer > 0 ? 0.5 : 0);
      t.scale.set(1, f, 1);
    }

    // Combat Laser Telegraph right before shot!
    if (this.alerted && this.fireCooldown > 0 && this.fireCooldown < 0.42) {
      this.laserBeam.visible = true;
      this.laserMat.opacity = THREE.MathUtils.clamp((0.42 - this.fireCooldown) * 1.9, 0.1, 0.65);
    } else {
      this.laserBeam.visible = false;
    }

    // World-Space HP Bar visibility
    if (this.alerted || this.hp < this.maxHp) {
      this.hpGroup.visible = true;
      const hpRatio = THREE.MathUtils.clamp(this.hp / this.maxHp, 0.01, 1);
      this.hpFillMesh.scale.x = hpRatio;
      this.hpGroup.lookAt(playerPos.x, this.pos.y + 1.1, playerPos.z);
    } else {
      this.hpGroup.visible = false;
    }
  }

  dispose() {
    this.scene.remove(this.hitGroup);
    for (const d of this.disposables) d.dispose();
  }
}
