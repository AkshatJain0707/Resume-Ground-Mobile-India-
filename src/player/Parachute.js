import * as THREE from 'three';
import { Terrain } from '../world/Terrain.js';
import { WORLD_PLAY_LIMIT } from '../resume/Stations.config.js';
import { MATCH_PHASES } from '../core/State.js';

/**
 * Next-Gen Airdrop & Parachute System ("WELCOME TO AKKI UNIVERSE" VTX-9 Sky-Cruiser):
 * - Sculpted stealth twin-turbojet dropship with swept gull-wings, glowing jet afterburners,
 *   canted V-tail, open cargo ramp, and bold "WELCOME TO AKKI UNIVERSE" fuselage/overhead livery
 * - Two-stage aerial drop: crisp belly-flat / head-down FREEFALL first (with wind streaks),
 *   then smooth timed RAM-AIR PARACHUTE deployment before landing on Campus Island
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
    this.freefallTimer = 0;
    this.quickDrop = false;
    this.propsRot = 0;
    this._autoDropTimer = 0;

    this._buildSkyCruiser();
    this._buildRamAirChute();
    this._buildWindStreaks();
    this._buildTargetBeacon();
  }

  _track(res) {
    this.disposables.push(res);
    return res;
  }

  _makeBannerTexture(mainText, subText) {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 256;
    const ctx = c.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, 1024, 256);
    grad.addColorStop(0, '#061126');
    grad.addColorStop(0.5, '#0c1f44');
    grad.addColorStop(1, '#061126');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 256);

    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 1008, 240);

    // Tricolor tactical wing bars on left & right
    for (const [x, dir] of [
      [34, 1],
      [990, -1],
    ]) {
      ctx.fillStyle = '#ff9933';
      ctx.fillRect(x, 48, dir * 82, 24);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(x, 82, dir * 64, 22);
      ctx.fillStyle = '#10b981';
      ctx.fillRect(x, 114, dir * 48, 22);
    }

    ctx.fillStyle = '#fef08a';
    ctx.font = '900 54px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(mainText, 512, 112);

    ctx.fillStyle = '#22e6ff';
    ctx.font = 'bold 28px monospace';
    ctx.fillText(subText, 512, 184);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return this._track(tex);
  }

  _buildSkyCruiser() {
    this.airship = new THREE.Group();
    const hullMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x13203b,
        roughness: 0.22,
        metalness: 0.86,
        envMapIntensity: 1.65,
      })
    );
    const wingMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x1f3156,
        roughness: 0.28,
        metalness: 0.78,
        envMapIntensity: 1.5,
      })
    );
    const trimMat = this._track(
      new THREE.MeshStandardMaterial({ color: 0x22e6ff, emissive: 0x06b6d4, emissiveIntensity: 1.5 })
    );
    const goldMat = this._track(
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 1.1 })
    );
    const glassMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0xfde047,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.25,
        roughness: 0.12,
        metalness: 0.8,
      })
    );
    const redStrobeMat = this._track(new THREE.MeshBasicMaterial({ color: 0xff3355 }));
    const greenStrobeMat = this._track(new THREE.MeshBasicMaterial({ color: 0x37ff8b }));
    this.afterburnerMat = this._track(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.86,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );

    // Sculpted Tapered Stealth Drop Fuselage (facing +Z locally)
    const fusePts = [
      new THREE.Vector2(0.05, -14.2),
      new THREE.Vector2(1.9, -12.6),
      new THREE.Vector2(2.65, -7.0),
      new THREE.Vector2(2.85, 2.0),
      new THREE.Vector2(2.55, 9.5),
      new THREE.Vector2(1.45, 13.8),
      new THREE.Vector2(0.15, 16.5),
    ];
    const fuseGeo = this._track(new THREE.LatheGeometry(fusePts, 16));
    fuseGeo.rotateX(Math.PI / 2);
    const fuse = new THREE.Mesh(fuseGeo, hullMat);
    fuse.scale.set(1.06, 0.88, 1.0);

    // Dorsal spine & chined cockpit canopy
    const spine = new THREE.Mesh(this._track(new THREE.BoxGeometry(1.7, 1.15, 19.5)), wingMat);
    spine.position.set(0, 2.1, -1.5);

    const cockpit = new THREE.Mesh(this._track(new THREE.SphereGeometry(1.75, 12, 10)), glassMat);
    cockpit.scale.set(1.0, 0.52, 1.9);
    cockpit.position.set(0, 1.45, 10.6);

    // Swept Stealth Delta Wings + Turned-Up Cyan Winglets (34m span)
    const wingShape = new THREE.Shape();
    wingShape.moveTo(2.0, 5.2);
    wingShape.lineTo(17.2, -3.4);
    wingShape.lineTo(17.2, -6.2);
    wingShape.lineTo(2.0, -3.5);
    wingShape.closePath();
    const wingExtrude = this._track(
      new THREE.ExtrudeGeometry(wingShape, { depth: 0.42, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08 })
    );
    wingExtrude.rotateX(-Math.PI / 2);

    const wingL = new THREE.Mesh(wingExtrude, wingMat);
    wingL.position.set(0, 0.85, 0);
    const wingR = new THREE.Mesh(wingExtrude, wingMat);
    wingR.scale.x = -1;
    wingR.position.set(0, 0.85, 0);

    const wingletGeo = this._track(new THREE.BoxGeometry(0.28, 2.4, 3.0));
    const ledGeo = this._track(new THREE.BoxGeometry(0.18, 0.25, 13.5));
    for (const sx of [-1, 1]) {
      const wlet = new THREE.Mesh(wingletGeo, hullMat);
      wlet.position.set(sx * 17.2, 2.0, -4.8);
      wlet.rotation.z = sx * -0.24;
      const stripWing = new THREE.Mesh(ledGeo, trimMat);
      stripWing.position.set(sx * 9.5, 1.15, 0.8);
      stripWing.rotation.y = sx * -0.52;
      this.airship.add(wlet, stripWing);
    }

    // Twin Canted V-Tail Stabilizers
    const tailGeo = this._track(new THREE.BoxGeometry(0.32, 4.8, 3.6));
    for (const sx of [-1, 1]) {
      const vStab = new THREE.Mesh(tailGeo, wingMat);
      vStab.position.set(sx * 2.3, 3.4, -10.8);
      vStab.rotation.z = sx * -0.46;
      this.airship.add(vStab);
    }

    // Open Rear Jump Ramp + Pulsing Neon Jump Bay
    const ramp = new THREE.Mesh(this._track(new THREE.BoxGeometry(3.8, 0.28, 5.2)), wingMat);
    ramp.position.set(0, -1.55, -14.2);
    ramp.rotation.x = 0.28;
    const bayLight = new THREE.Mesh(this._track(new THREE.BoxGeometry(2.8, 0.42, 0.4)), greenStrobeMat);
    bayLight.position.set(0, 1.55, -12.4);
    this._bayPointLight = new THREE.PointLight(0x37ff8b, 10, 18, 1.4);
    this._bayPointLight.position.set(0, 0.6, -12.0);

    // Twin Plasma Turbofan Jet Pods + Rotating Blades + Glowing Afterburners
    this.propellers = [];
    this.jetPlumes = [];
    const nacGeo = this._track(new THREE.CylinderGeometry(1.02, 0.92, 5.4, 14));
    nacGeo.rotateX(Math.PI / 2);
    const bladeGeo = this._track(new THREE.BoxGeometry(1.65, 0.24, 0.08));
    const bladeMat = this._track(new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8, roughness: 0.25 }));
    const plumeGeo = this._track(new THREE.ConeGeometry(0.75, 5.8, 12));
    plumeGeo.rotateX(-Math.PI / 2);

    for (const wx of [-6.4, 6.4]) {
      const nac = new THREE.Mesh(nacGeo, hullMat);
      nac.position.set(wx, 0.2, 2.2);

      const intakeRing = new THREE.Mesh(this._track(new THREE.TorusGeometry(0.98, 0.08, 8, 18)), trimMat);
      intakeRing.position.set(wx, 0.2, 4.9);

      const exhaustRing = new THREE.Mesh(this._track(new THREE.TorusGeometry(0.88, 0.08, 8, 18)), goldMat);
      exhaustRing.position.set(wx, 0.2, -0.5);

      const plume = new THREE.Mesh(plumeGeo, this.afterburnerMat);
      plume.position.set(wx, 0.2, -3.5);
      this.jetPlumes.push(plume);

      const propGroup = new THREE.Group();
      propGroup.position.set(wx, 0.2, 4.7);
      const b1 = new THREE.Mesh(bladeGeo, bladeMat);
      const b2 = new THREE.Mesh(bladeGeo, bladeMat);
      b2.rotation.z = Math.PI / 2;
      propGroup.add(b1, b2);

      this.airship.add(nac, intakeRing, exhaustRing, plume, propGroup);
      this.propellers.push(propGroup);
    }

    // === BOLD "WELCOME TO AKKI UNIVERSE" LIVERY ON HULL FLANKS & OVERHEAD SKY MARQUEE ===
    const bannerTex = this._makeBannerTexture('WELCOME TO AKKI UNIVERSE', 'RGMI SKY-DROP · AKSHAT SUNIL JAIN');
    const bannerMat = this._track(
      new THREE.MeshBasicMaterial({ map: bannerTex, side: THREE.DoubleSide })
    );

    const sideBannerGeo = this._track(new THREE.PlaneGeometry(17.5, 3.2));
    for (const sx of [-1, 1]) {
      const sideSign = new THREE.Mesh(sideBannerGeo, bannerMat);
      sideSign.position.set(sx * 3.08, 0.4, 0.5);
      sideSign.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      this.airship.add(sideSign);
    }

    // Overhead glowing holo-banner mounted cleanly over the aircraft spine ("right over it welcome to Akki Universe")
    const roofMarqueeGeo = this._track(new THREE.PlaneGeometry(22.0, 4.8));
    const roofMarquee = new THREE.Mesh(roofMarqueeGeo, bannerMat);
    roofMarquee.position.set(0, 6.2, 0.4);
    this.airship.add(roofMarquee);

    // Wingtip Nav Strobes
    const strobeGeo = this._track(new THREE.SphereGeometry(0.36, 8, 8));
    this.portStrobe = new THREE.Mesh(strobeGeo, redStrobeMat);
    this.portStrobe.position.set(-17.3, 3.2, -4.8);
    this.stbdStrobe = new THREE.Mesh(strobeGeo, greenStrobeMat);
    this.stbdStrobe.position.set(17.3, 3.2, -4.8);

    this.airship.add(
      fuse,
      spine,
      cockpit,
      wingL,
      wingR,
      ramp,
      bayLight,
      this._bayPointLight,
      this.portStrobe,
      this.stbdStrobe
    );
    this.airship.visible = false;
    this.scene.add(this.airship);
  }

  _buildWindStreaks() {
    this.windGroup = new THREE.Group();
    const mat = this._track(
      new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.56,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const geo = this._track(new THREE.CylinderGeometry(0.018, 0.012, 6.8, 5));
    this._windLines = [];
    for (let i = 0; i < 28; i++) {
      const ang = (i / 28) * Math.PI * 2;
      const r = 1.45 + (i % 4) * 1.15;
      const m = new THREE.Mesh(geo, mat);
      m.position.set(Math.cos(ang) * r, (i % 5) * 2.4 - 4, Math.sin(ang) * r);
      this.windGroup.add(m);
      this._windLines.push({ mesh: m, phase: i * 0.65 });
    }
    this.windGroup.visible = false;
    this.scene.add(this.windGroup);
  }

  _buildRamAirChute() {
    this.chuteGroup = new THREE.Group();

    const geo = this._track(new THREE.PlaneGeometry(5.6, 2.5, 24, 10));
    const pos = geo.attributes.position;
    this._baseCanopyPos = new Float32Array(pos.array.length);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const u = x / 2.8;
      const v = y / 1.25;
      const archY = Math.cos(u * 1.15) * 0.85 + Math.cos(v * 1.1) * 0.16;
      pos.setXYZ(i, x, archY, -y);
    }
    geo.computeVertexNormals();
    this._baseCanopyPos.set(pos.array);

    const tex = this._createChuteTexture();
    const mat = this._track(
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.36,
        metalness: 0.22,
        envMapIntensity: 1.35,
        side: THREE.DoubleSide,
      })
    );
    this.canopyMesh = new THREE.Mesh(geo, mat);
    this.canopyMesh.position.y = 3.2;
    this.chuteGroup.add(this.canopyMesh);

    const linePts = new Float32Array(12 * 2 * 3);
    const lineGeo = this._track(new THREE.BufferGeometry());
    lineGeo.setAttribute('position', new THREE.BufferAttribute(linePts, 3));
    const lineMat = this._track(new THREE.LineBasicMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0.85 }));
    this.linesMesh = new THREE.LineSegments(lineGeo, lineMat);
    this.chuteGroup.add(this.linesMesh);

    this.chuteGroup.visible = false;
    this.scene.add(this.chuteGroup);
  }

  _createChuteTexture() {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d');
    const cells = 8;
    const cw = 512 / cells;
    for (let i = 0; i < cells; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#09152b' : '#22e6ff';
      if (i === 0 || i === cells - 1) ctx.fillStyle = '#ff9933';
      if (i === 3 || i === 4) ctx.fillStyle = '#10b981';
      ctx.fillRect(i * cw, 0, cw, 256);
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 3;
      ctx.strokeRect(i * cw, 0, cw, 256);
    }
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(0, 198, 512, 16);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return this._track(tex);
  }

  _buildTargetBeacon() {
    const beamGeo = this._track(new THREE.CylinderGeometry(0.9, 1.8, 360, 16, 1, true));
    const beamMat = this._track(
      new THREE.MeshBasicMaterial({
        color: 0x22e6ff,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.beam = new THREE.Mesh(beamGeo, beamMat);
    this.beam.visible = false;
    this.scene.add(this.beam);
  }

  startAirdrop(playerCtrl, opts = {}) {
    this.quickDrop = !!opts.quickDrop;
    this.phase = 'aircraft';
    this.freefallTimer = 0;
    this._autoDropTimer = 0;
    if (this.quickDrop) {
      this.shipPos.set(-95, 290, -52);
      this.shipDir.set(0.84, 0, 0.54).normalize();
    } else {
      this.shipPos.set(-440, 450, -280);
      this.shipDir.set(0.84, 0, 0.54).normalize();
    }
    this.airship.visible = true;
    this.airship.position.copy(this.shipPos);
    this.airship.rotation.y = Math.atan2(this.shipDir.x, this.shipDir.z);
    this.chuteGroup.visible = false;
    this.windGroup.visible = false;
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
    this.windGroup.visible = false;
    this.beam.visible = false;
  }

  handleJumpPress(playerPos = null) {
    if (this.phase === 'aircraft') {
      this.phase = 'freefall';
      this.freefallTimer = 0;
      this.events.emit('sfx:chute', 'jump');
      this.events.emit('airdrop:phase', MATCH_PHASES.FREEFALL);
      return true;
    }
    // Enforce minimum freefall hangtime (2.2s) before manual chute deploy so jumping doesn't instant-pop the chute!
    if (this.phase === 'freefall' && this.freefallTimer >= 2.2) {
      const gy = playerPos ? Terrain.getHeightAt(playerPos.x, playerPos.z) : 0;
      if (!playerPos || playerPos.y - gy <= 380) {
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
    this.windGroup.visible = false;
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

  update(dt, elapsed, inputData, playerCtrl, camYaw, camPitch, inputMgr = null) {
    if (this.phase === 'inactive') return false;

    const shipSpd = this.quickDrop ? 48 : 42;
    this.shipPos.addScaledVector(this.shipDir, shipSpd * dt);
    this.airship.position.copy(this.shipPos);
    this.propsRot += dt * 48;
    for (const p of this.propellers) p.rotation.z = this.propsRot;
    for (const pl of this.jetPlumes) {
      const sc = 0.85 + Math.sin(elapsed * 38) * 0.2;
      pl.scale.set(1, 1, sc);
    }

    const strobeOn = Math.floor(elapsed * 3) % 2 === 0;
    this.portStrobe.visible = strobeOn;
    this.stbdStrobe.visible = strobeOn;

    if (this.phase === 'aircraft') {
      this._autoDropTimer += dt;
      playerCtrl.setPosition(this.shipPos.x, this.shipPos.y - 2.2, this.shipPos.z);
      playerCtrl.yaw = Math.atan2(this.shipDir.x, this.shipDir.z);

      const autoDropEdge = this.quickDrop ? this._autoDropTimer >= 2.3 || this.shipPos.x > -10 : this.shipPos.x > 420;
      if (inputData.jumpQueued || autoDropEdge) {
        inputMgr?.consumeJumpBuffer?.();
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
      this.freefallTimer += dt;
      this.diveFactor = THREE.MathUtils.clamp((camPitch - 0.15) / 0.95, 0, 1);
      const fallSpeed = THREE.MathUtils.lerp(42, 68, this.diveFactor);
      const horizSpeed = THREE.MathUtils.lerp(24, 15, this.diveFactor);

      pos.x = THREE.MathUtils.clamp(pos.x + steerX * horizSpeed * dt, -WORLD_PLAY_LIMIT, WORLD_PLAY_LIMIT);
      pos.z = THREE.MathUtils.clamp(pos.z + steerZ * horizSpeed * dt, -WORLD_PLAY_LIMIT, WORLD_PLAY_LIMIT);
      pos.y -= fallSpeed * dt;

      if (Math.hypot(steerX, steerZ) > 0.1) {
        playerCtrl.yaw = Math.atan2(steerX, steerZ);
      }
      playerCtrl.vel.y = -fallSpeed;

      // Skydiving wind speed streaks rushing past!
      this.windGroup.visible = true;
      this.windGroup.position.copy(pos);
      for (const w of this._windLines) {
        const y = ((elapsed * 28 + w.phase * 4) % 10) - 5;
        w.mesh.position.y = y;
      }

      // First freefall for a clear interval, then auto-open chute smoothly at altitude / time threshold!
      const autoOpenTime = this.quickDrop ? 3.1 : 4.8;
      if (altitude <= 125 || this.freefallTimer >= autoOpenTime || (inputData.jumpQueued && this.freefallTimer >= 2.2)) {
        inputMgr?.consumeJumpBuffer?.();
        this._openChute();
      }
    } else if (this.phase === 'parachute') {
      this.windGroup.visible = false;
      if (this.chuteDeployAnim > 0) {
        this.chuteDeployAnim = Math.max(0, this.chuteDeployAnim - dt * 2.1);
        const s = 1 - this.chuteDeployAnim;
        this.canopyScale = s < 0.7 ? THREE.MathUtils.lerp(0.25, 1.18, s / 0.7) : THREE.MathUtils.lerp(1.18, 1.0, (s - 0.7) / 0.3);
      } else {
        this.canopyScale = 1.0;
      }

      const flareT = altitude < 15 ? 1 - altitude / 15 : 0;
      const sinkSpeed = THREE.MathUtils.lerp(12.5, 4.0, flareT);
      const glideSpeed = THREE.MathUtils.lerp(15.5, 9.0, flareT);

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
    this.scene.remove(this.airship, this.chuteGroup, this.windGroup, this.beam);
    for (const d of this.disposables) d.dispose();
  }
}
