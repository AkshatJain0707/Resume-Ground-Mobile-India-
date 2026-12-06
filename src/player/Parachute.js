import * as THREE from 'three';
import { Terrain } from '../world/Terrain.js';
import { WORLD_PLAY_LIMIT } from '../resume/Stations.config.js';
import { MATCH_PHASES } from '../core/State.js';

/**
 * V3 Next-Gen Airdrop & Parachute System:
 * - Twin-engine "Mule-9" cargo aircraft (32m wingspan, spinning props, open rear jump ramp, nav strobes)
 * - 450m flight altitude across 1260m Campus Island crossing (42 m/s)
 * - Belly-flat (52 m/s) vs Head-down dive (78 m/s) freefall with cloud whiteout feedback
 * - 24x10 Verlet-deformed ram-air parachute canopy with 12 suspension lines, deploy overshoot,
 *   pendulum hang swing, auto-flare below 15m AGL, and target accuracy XP bonus
 * - Full cleanup on landing into PLAY
 */
export class Parachute {
  constructor(scene, events) {
    this.scene = scene;
    this.events = events;
    this.phase = 'inactive'; // 'inactive' | 'aircraft' | 'freefall' | 'parachute'
    this.shipPos = new THREE.Vector3(-420, 450, -140);
    this.shipDir = new THREE.Vector3(0.84, 0, 0.54).normalize();
    this.targetPos = new THREE.Vector3(0, Terrain.getHeightAt(0, 0), 0);
    this.disposables = [];

    this.diveFactor = 0;
    this.chuteSwing = 0;
    this.chuteDeployAnim = 0;
    this.canopyScale = 1.0;
    this.altDropStartTime = 0;
    this.propsRot = 0;

    this._buildMule9();
    this._buildRamAirChute();
    this._buildTargetBeacon();
  }

  _buildMule9() {
    this.airship = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x162238, roughness: 0.42, metalness: 0.68 });
    const wingMat = new THREE.MeshStandardMaterial({ color: 0x1e2e49, roughness: 0.46, metalness: 0.58 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x22e6ff, emissive: 0x22e6ff, emissiveIntensity: 1.8 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0xffd24a, emissive: 0xff9f43, emissiveIntensity: 1.4 });
    const redStrobeMat = new THREE.MeshBasicMaterial({ color: 0xff3355 });
    const greenStrobeMat = new THREE.MeshBasicMaterial({ color: 0x37ff8b });

    // Main fuselage (facing +Z locally, rotated along shipDir)
    const fuseGeo = new THREE.BoxGeometry(4.8, 4.4, 24);
    const fuse = new THREE.Mesh(fuseGeo, hullMat);
    const noseGeo = new THREE.ConeGeometry(2.6, 5.2, 8);
    noseGeo.rotateX(Math.PI / 2);
    const nose = new THREE.Mesh(noseGeo, hullMat);
    nose.position.z = 14.5;

    const cockpitGeo = new THREE.BoxGeometry(3.2, 1.3, 2.2);
    const cockpit = new THREE.Mesh(cockpitGeo, glassMat);
    cockpit.position.set(0, 1.1, 11.4);

    // 32m Wingspan
    const wingGeo = new THREE.BoxGeometry(32, 0.55, 5.2);
    const wing = new THREE.Mesh(wingGeo, wingMat);
    wing.position.set(0, 1.2, 1.2);

    // Tail stabilizer
    const vTailGeo = new THREE.BoxGeometry(0.45, 5.2, 3.8);
    const vTail = new THREE.Mesh(vTailGeo, wingMat);
    vTail.position.set(0, 3.8, -10.5);
    const hTailGeo = new THREE.BoxGeometry(10.5, 0.38, 2.6);
    const hTail = new THREE.Mesh(hTailGeo, wingMat);
    hTail.position.set(0, 2.2, -10.6);

    // Side fuselage neon stripes
    const stripGeo = new THREE.BoxGeometry(5.0, 0.28, 21);
    const strip = new THREE.Mesh(stripGeo, trimMat);
    strip.position.y = 0.2;

    // Open rear cargo ramp & glowing green/red jump-door bay light
    const rampGeo = new THREE.BoxGeometry(3.6, 0.25, 4.6);
    const ramp = new THREE.Mesh(rampGeo, wingMat);
    ramp.position.set(0, -1.65, -13.4);
    ramp.rotation.x = 0.28;

    const bayLightMat = new THREE.MeshBasicMaterial({ color: 0x37ff8b });
    const bayLightGeo = new THREE.BoxGeometry(2.6, 0.35, 0.35);
    const bayLight = new THREE.Mesh(bayLightGeo, bayLightMat);
    bayLight.position.set(0, 1.4, -11.9);
    this._bayPointLight = new THREE.PointLight(0x37ff8b, 8, 16, 1.5);
    this._bayPointLight.position.set(0, 0.6, -11.5);

    // Twin Turboprop Nacelles + Spinning Propellers
    this.propellers = [];
    const nacGeo = new THREE.CylinderGeometry(0.85, 0.72, 4.2, 10);
    nacGeo.rotateX(Math.PI / 2);
    const bladeGeo = new THREE.BoxGeometry(3.8, 0.24, 0.08);
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.3 });

    for (const wx of [-6.8, 6.8]) {
      const nac = new THREE.Mesh(nacGeo, hullMat);
      nac.position.set(wx, 0.7, 3.2);
      this.airship.add(nac);

      const propGroup = new THREE.Group();
      propGroup.position.set(wx, 0.7, 5.4);
      const b1 = new THREE.Mesh(bladeGeo, bladeMat);
      const b2 = new THREE.Mesh(bladeGeo, bladeMat);
      b2.rotation.z = Math.PI / 2;
      propGroup.add(b1, b2);
      this.airship.add(propGroup);
      this.propellers.push(propGroup);
    }

    // Wingtip Nav Strobes
    const strobeGeo = new THREE.SphereGeometry(0.32, 8, 8);
    this.portStrobe = new THREE.Mesh(strobeGeo, redStrobeMat);
    this.portStrobe.position.set(-15.9, 1.25, 1.2);
    this.stbdStrobe = new THREE.Mesh(strobeGeo, greenStrobeMat);
    this.stbdStrobe.position.set(15.9, 1.25, 1.2);

    this.airship.add(
      fuse,
      nose,
      cockpit,
      wing,
      vTail,
      hTail,
      strip,
      ramp,
      bayLight,
      this._bayPointLight,
      this.portStrobe,
      this.stbdStrobe
    );
    this.airship.visible = false;
    this.scene.add(this.airship);

    this.disposables.push(
      hullMat,
      wingMat,
      trimMat,
      glassMat,
      redStrobeMat,
      greenStrobeMat,
      bayLightMat,
      bladeMat,
      fuseGeo,
      noseGeo,
      cockpitGeo,
      wingGeo,
      vTailGeo,
      hTailGeo,
      stripGeo,
      rampGeo,
      bayLightGeo,
      nacGeo,
      bladeGeo,
      strobeGeo
    );
  }

  _buildRamAirChute() {
    this.chuteGroup = new THREE.Group();

    // 24x10 cloth grid deformed into a pressurized ram-air wing
    const geo = new THREE.PlaneGeometry(5.6, 2.5, 24, 10);
    const pos = geo.attributes.position;
    this._baseCanopyPos = new Float32Array(pos.array.length);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const u = x / 2.8; // -1..1 spanwise
      const v = y / 1.25; // -1..1 chordwise
      const archY = Math.cos(u * 1.15) * 0.85 + Math.cos(v * 1.1) * 0.16;
      pos.setXYZ(i, x, archY, -y);
    }
    geo.computeVertexNormals();
    this._baseCanopyPos.set(pos.array);

    const tex = this._createChuteTexture();
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.55,
      metalness: 0.12,
      side: THREE.DoubleSide,
    });
    this.canopyMesh = new THREE.Mesh(geo, mat);
    this.canopyMesh.position.y = 3.2;
    this.chuteGroup.add(this.canopyMesh);

    // 12 Suspension lines connecting canopy edge down to shoulder risers
    const linePts = new Float32Array(12 * 2 * 3);
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.BufferAttribute(linePts, 3));
    const lineMat = new THREE.LineBasicMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0.8 });
    this.linesMesh = new THREE.LineSegments(lineGeo, lineMat);
    this.chuteGroup.add(this.linesMesh);

    this.chuteGroup.visible = false;
    this.scene.add(this.chuteGroup);

    this.disposables.push(geo, tex, mat, lineGeo, lineMat);
  }

  _createChuteTexture() {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d');
    const cells = 8;
    const cw = 512 / cells;
    for (let i = 0; i < cells; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#0b182e' : '#22e6ff';
      if (i === 0 || i === cells - 1) ctx.fillStyle = '#ff3df0';
      ctx.fillRect(i * cw, 0, cw, 256);
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 3;
      ctx.strokeRect(i * cw, 0, cw, 256);
    }
    ctx.fillStyle = '#ffd24a';
    ctx.fillRect(0, 198, 512, 16);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _buildTargetBeacon() {
    const beamGeo = new THREE.CylinderGeometry(0.9, 1.8, 360, 16, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x22e6ff,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.beam = new THREE.Mesh(beamGeo, beamMat);
    this.beam.visible = false;
    this.scene.add(this.beam);
    this.disposables.push(beamGeo, beamMat);
  }

  startAirdrop(playerCtrl) {
    this.phase = 'aircraft';
    this.shipPos.set(-460, 450, -295);
    this.shipDir.set(0.84, 0, 0.54).normalize();
    this.airship.visible = true;
    this.airship.rotation.y = Math.atan2(this.shipDir.x, this.shipDir.z);
    this.chuteGroup.visible = false;
    this.beam.visible = true;
    this.diveFactor = 0;
    this.chuteSwing = 0;
    this.canopyScale = 1;
    this.targetPos.set(0, Terrain.getHeightAt(0, 0), 0);
    this.beam.position.set(0, 180, 0);

    playerCtrl.setPosition(this.shipPos.x, this.shipPos.y - 2.0, this.shipPos.z);
    playerCtrl.vel.set(0, 0, 0);
  }

  skipToGround() {
    this.phase = 'inactive';
    this.airship.visible = false;
    this.chuteGroup.visible = false;
    this.beam.visible = false;
  }

  handleJumpPress(playerPos = null) {
    if (this.phase === 'aircraft') {
      this.phase = 'freefall';
      this.events.emit('sfx:chute', 'jump');
      this.events.emit('airdrop:phase', MATCH_PHASES.FREEFALL);
      return true;
    }
    if (this.phase === 'freefall') {
      const gy = playerPos ? Terrain.getHeightAt(playerPos.x, playerPos.z) : 0;
      if (!playerPos || playerPos.y - gy <= 360) {
        this._openChute();
        return true;
      }
    }
    return false;
  }

  _openChute() {
    if (this.phase === 'parachute') return;
    this.phase = 'parachute';
    this.chuteGroup.visible = true;
    this.chuteDeployAnim = 1.0;
    this.canopyScale = 0.25;
    this.events.emit('sfx:chute', 'open');
    this.events.emit('airdrop:phase', MATCH_PHASES.PARACHUTE);
  }

  _updateClothAndLines(dt, elapsed, steerInput) {
    const pos = this.canopyMesh.geometry.attributes.position;
    const base = this._baseCanopyPos;
    for (let i = 0; i < pos.count; i++) {
      const bx = base[i * 3];
      const by = base[i * 3 + 1];
      const bz = base[i * 3 + 2];
      const u = bx / 2.8;
      const v = bz / 1.25;
      const ripple = Math.sin(elapsed * 9.5 + u * 5.0 + v * 3.0) * 0.055;
      const togglePull = (steerInput * u > 0 ? Math.abs(steerInput * u) * -0.22 : 0) * Math.max(0, -v);
      pos.setY(i, by + ripple + togglePull);
    }
    pos.needsUpdate = true;

    // Update 12 suspension lines from canopy perimeter to shoulder risers
    const linePos = this.linesMesh.geometry.attributes.position;
    const anchors = [
      [-2.55, 3.25, 1.0],
      [-1.7, 3.65, 1.05],
      [-0.85, 3.9, 1.1],
      [0.85, 3.9, 1.1],
      [1.7, 3.65, 1.05],
      [2.55, 3.25, 1.0],
      [-2.55, 3.25, -1.0],
      [-1.7, 3.65, -1.05],
      [-0.85, 3.9, -1.1],
      [0.85, 3.9, -1.1],
      [1.7, 3.65, -1.05],
      [2.55, 3.25, -1.0],
    ];
    for (let i = 0; i < 12; i++) {
      const a = anchors[i];
      const shoulderX = a[0] < 0 ? -0.26 : 0.26;
      linePos.setXYZ(i * 2, a[0] * this.canopyScale, a[1], a[2] * this.canopyScale);
      linePos.setXYZ(i * 2 + 1, shoulderX, 1.32, 0);
    }
    linePos.needsUpdate = true;
  }

  update(dt, elapsed, inputData, playerCtrl, camYaw, camPitch) {
    if (this.phase === 'inactive') return false;

    // Move Mule-9 across 1260m route at 42 m/s
    this.shipPos.addScaledVector(this.shipDir, 42 * dt);
    this.airship.position.copy(this.shipPos);
    this.propsRot += dt * 42;
    for (const p of this.propellers) p.rotation.z = this.propsRot;

    const strobeOn = Math.floor(elapsed * 3) % 2 === 0;
    this.portStrobe.visible = strobeOn;
    this.stbdStrobe.visible = strobeOn;

    if (this.shipPos.x > 420 && this.phase === 'aircraft') {
      this.handleJumpPress(playerCtrl.pos);
    }

    if (this.phase === 'aircraft') {
      playerCtrl.setPosition(this.shipPos.x, this.shipPos.y - 2.2, this.shipPos.z);
      playerCtrl.yaw = Math.atan2(this.shipDir.x, this.shipDir.z);
      if (inputData.jumpQueued) {
        this.handleJumpPress(playerCtrl.pos);
      }
      return true;
    }

    const pos = playerCtrl.pos;
    const groundY = Math.max(0, Terrain.getHeightAt(pos.x, pos.z));
    const altitude = pos.y - groundY;

    const fx = -Math.sin(camYaw);
    const fz = -Math.cos(camYaw);
    const rx = Math.cos(camYaw);
    const rz = -Math.sin(camYaw);

    const steerX = rx * inputData.moveX + fx * inputData.moveY;
    const steerZ = rz * inputData.moveX + fz * inputData.moveY;

    if (this.phase === 'freefall') {
      // Belly-flat (52 m/s) vs head-down dive (78 m/s)
      this.diveFactor = THREE.MathUtils.clamp((camPitch - 0.15) / 0.95, 0, 1);
      const fallSpeed = THREE.MathUtils.lerp(52, 78, this.diveFactor);
      const horizSpeed = THREE.MathUtils.lerp(24, 15, this.diveFactor);

      pos.x = THREE.MathUtils.clamp(pos.x + steerX * horizSpeed * dt, -WORLD_PLAY_LIMIT, WORLD_PLAY_LIMIT);
      pos.z = THREE.MathUtils.clamp(pos.z + steerZ * horizSpeed * dt, -WORLD_PLAY_LIMIT, WORLD_PLAY_LIMIT);
      pos.y -= fallSpeed * dt;

      if (Math.hypot(steerX, steerZ) > 0.1) {
        playerCtrl.yaw = Math.atan2(steerX, steerZ);
      }
      playerCtrl.vel.y = -fallSpeed;

      if (altitude <= 120 || inputData.jumpQueued) {
        this._openChute();
      }
    } else if (this.phase === 'parachute') {
      // Deploy overshoot 0.25 -> 1.18 -> 1.0
      if (this.chuteDeployAnim > 0) {
        this.chuteDeployAnim = Math.max(0, this.chuteDeployAnim - dt * 2.1);
        const s = 1 - this.chuteDeployAnim;
        this.canopyScale = s < 0.7 ? THREE.MathUtils.lerp(0.25, 1.18, s / 0.7) : THREE.MathUtils.lerp(1.18, 1.0, (s - 0.7) / 0.3);
      } else {
        this.canopyScale = 1.0;
      }

      // Auto-flare below 15m AGL (sink 9.5 -> 3.2 m/s)
      const flareT = altitude < 15 ? 1 - altitude / 15 : 0;
      const sinkSpeed = THREE.MathUtils.lerp(9.5, 3.2, flareT);
      const glideSpeed = THREE.MathUtils.lerp(14.5, 8.5, flareT);

      const gx = Math.hypot(steerX, steerZ) > 0.1 ? steerX : fx * 0.55;
      const gz = Math.hypot(steerX, steerZ) > 0.1 ? steerZ : fz * 0.55;
      pos.x = THREE.MathUtils.clamp(pos.x + gx * glideSpeed * dt, -WORLD_PLAY_LIMIT, WORLD_PLAY_LIMIT);
      pos.z = THREE.MathUtils.clamp(pos.z + gz * glideSpeed * dt, -WORLD_PLAY_LIMIT, WORLD_PLAY_LIMIT);
      pos.y -= sinkSpeed * dt;
      playerCtrl.vel.y = -sinkSpeed;

      const targetYaw = Math.atan2(gx, gz);
      let diff = targetYaw - playerCtrl.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      playerCtrl.yaw += diff * (1 - Math.exp(-5 * dt));

      this.chuteSwing = THREE.MathUtils.lerp(this.chuteSwing, inputData.moveX * 0.35, 1 - Math.exp(-6 * dt));
      this.canopyMesh.scale.setScalar(this.canopyScale);
      this.chuteGroup.position.set(pos.x, pos.y, pos.z);
      this.chuteGroup.rotation.set(flareT * 0.22, playerCtrl.yaw, this.chuteSwing);
      this._updateClothAndLines(dt, elapsed, inputData.moveX);
    }

    this.beam.position.set(pos.x, groundY + 180, pos.z);
    playerCtrl.setPosition(pos.x, pos.y, pos.z);
    playerCtrl.anim.root.rotation.y = playerCtrl.yaw;

    if (pos.y <= groundY + 0.18) {
      const distFromCenter = Math.hypot(pos.x, pos.z);
      const accuracyBonus = distFromCenter <= 18 ? 50 : distFromCenter <= 45 ? 25 : 0;
      playerCtrl.setPosition(pos.x, groundY + 0.1, pos.z);
      playerCtrl.vel.set(0, 0, 0);
      this.skipToGround();
      this.events.emit('airdrop:landed', { accuracyBonus, impactSpeed: 7.5 });
      return false;
    }

    return true;
  }

  dispose() {
    this.scene.remove(this.airship, this.chuteGroup, this.beam);
    for (const d of this.disposables) d.dispose();
  }
}
