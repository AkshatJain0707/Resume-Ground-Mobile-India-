import * as THREE from 'three';
import { getCharacterTextures } from './CharacterTextures.js';
import { Terrain } from '../world/Terrain.js';

/**
 * Animated 3D Pikachu Companion for Maya "Volt" Sato.
 * Features electric-yellow sculpted chubby body, rosy-red spark cheeks,
 * long black-tipped ears, two brown back stripes, iconic zigzag lightning-bolt tail,
 * hopping trot gait, and electric spark hop on emotes.
 */
export class PikachuCompanion {
  constructor(scene) {
    this.scene = scene;
    this.disposables = [];
    this.root = new THREE.Group();

    this.pos = new THREE.Vector3(-0.75, 0, 0.35);
    this.vel = new THREE.Vector3();
    this.yaw = -0.25;
    this._walkPhase = 0;
    this._hopTimer = 0;
    this._skillTimer = 0;
    this._bolts = [];
    this._hasInit = false;
    this._opacity = 1.0;

    this._buildMesh();
    scene.add(this.root);
  }

  _track(res) {
    this.disposables.push(res);
    return res;
  }

  _buildMesh() {
    const tex = getCharacterTextures();

    const yellowMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        bumpMap: tex.furBump,
        bumpScale: 0.005,
        roughness: 0.72,
        metalness: 0.02,
      })
    );
    const bellyMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0xfde68a,
        roughness: 0.76,
        metalness: 0.02,
      })
    );
    const blackMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x11141c,
        roughness: 0.4,
        metalness: 0.08,
      })
    );
    const brownMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x6b3a18,
        roughness: 0.78,
      })
    );
    this.cheekMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xef4444,
        emissiveIntensity: 0.38,
        roughness: 0.4,
      })
    );
    const eyeMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x0b0d14,
        roughness: 0.08,
        metalness: 0.2,
      })
    );
    const glintMat = this._track(new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const mouthMat = this._track(new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.5 }));

    this._fadeMats = [yellowMat, bellyMat, blackMat, brownMat, this.cheekMat, eyeMat, glintMat, mouthMat];

    this.bodyPivot = new THREE.Group();
    this.bodyPivot.position.y = 0.24;
    this.root.add(this.bodyPivot);

    // Sculpted pear-shaped Pikachu torso
    const torsoPts = [
      new THREE.Vector2(0.01, -0.17),
      new THREE.Vector2(0.115, -0.14),
      new THREE.Vector2(0.138, -0.05),
      new THREE.Vector2(0.125, 0.06),
      new THREE.Vector2(0.105, 0.14),
      new THREE.Vector2(0.06, 0.18),
    ];
    const torsoGeo = this._track(new THREE.LatheGeometry(torsoPts, 18));
    const torso = new THREE.Mesh(torsoGeo, yellowMat);
    torso.scale.set(1.02, 1.0, 0.94);
    torso.castShadow = true;
    this.bodyPivot.add(torso);

    // Subtle soft belly highlight patch
    const belly = new THREE.Mesh(this._track(new THREE.SphereGeometry(0.105, 12, 10)), bellyMat);
    belly.scale.set(0.82, 1.05, 0.55);
    belly.position.set(0, -0.02, 0.082);
    this.bodyPivot.add(belly);

    // Two iconic brown horizontal stripes on the lower back
    for (const sy of [-0.01, -0.075]) {
      const stripe = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.14, 0.032, 0.045)), brownMat);
      stripe.position.set(0, sy, -0.115);
      stripe.rotation.x = 0.15;
      this.bodyPivot.add(stripe);
    }

    // === ROUNDED HEAD + ROSY CHEEKS + BLACK-TIPPED EARS ===
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.22, 0.01);
    this.bodyPivot.add(this.headGroup);

    const head = new THREE.Mesh(this._track(new THREE.SphereGeometry(0.132, 18, 16)), yellowMat);
    head.scale.set(1.08, 0.95, 0.98);
    head.castShadow = true;
    this.headGroup.add(head);

    // Rosy Red Electric Cheeks!
    for (const sx of [-1, 1]) {
      const cheek = new THREE.Mesh(this._track(new THREE.SphereGeometry(0.032, 10, 10)), this.cheekMat);
      cheek.scale.set(0.95, 0.95, 0.52);
      cheek.position.set(sx * 0.095, -0.028, 0.095);
      cheek.rotation.y = sx * 0.45;

      // Expressive large dark eyes + crisp white catchlight
      const eye = new THREE.Mesh(this._track(new THREE.SphereGeometry(0.022, 10, 10)), eyeMat);
      eye.scale.set(0.95, 1.08, 0.65);
      eye.position.set(sx * 0.056, 0.022, 0.114);

      const glint = new THREE.Mesh(this._track(new THREE.SphereGeometry(0.008, 6, 6)), glintMat);
      glint.position.set(sx * 0.06, 0.03, 0.128);

      this.headGroup.add(cheek, eye, glint);
    }

    // Tiny black button nose + cheerful open smile
    const nose = new THREE.Mesh(this._track(new THREE.SphereGeometry(0.011, 8, 8)), blackMat);
    nose.scale.set(1.2, 0.75, 0.8);
    nose.position.set(0, 0.005, 0.13);
    const smile = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.028, 0.016, 0.012)), mouthMat);
    smile.position.set(0, -0.026, 0.126);
    this.headGroup.add(nose, smile);

    // Tall yellow ears with black pointed tips!
    this.earL = new THREE.Group();
    this.earL.position.set(0.082, 0.105, -0.01);
    this.earR = new THREE.Group();
    this.earR.position.set(-0.082, 0.105, -0.01);

    const earLowerGeo = this._track(new THREE.CylinderGeometry(0.028, 0.032, 0.115, 10));
    const earTipGeo = this._track(new THREE.ConeGeometry(0.029, 0.075, 10));
    for (const [grp, sx] of [[this.earL, 1], [this.earR, -1]]) {
      const lower = new THREE.Mesh(earLowerGeo, yellowMat);
      lower.position.y = 0.055;
      lower.castShadow = true;
      const tip = new THREE.Mesh(earTipGeo, blackMat);
      tip.position.y = 0.148;
      grp.add(lower, tip);
      grp.rotation.z = sx * -0.42;
      grp.rotation.x = -0.1;
      this.headGroup.add(grp);
    }

    // === ICONIC ZIGZAG LIGHTNING-BOLT TAIL ===
    this.tailPivot = new THREE.Group();
    this.tailPivot.position.set(0, -0.09, -0.11);

    const tBase = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.028, 0.095, 0.026)), brownMat);
    tBase.position.set(0, 0.038, -0.03);
    tBase.rotation.x = -0.45;
    tBase.rotation.z = -0.25;

    const tSeg1 = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.036, 0.11, 0.024)), yellowMat);
    tSeg1.position.set(0.028, 0.115, -0.065);
    tSeg1.rotation.x = -0.3;
    tSeg1.rotation.z = 0.55;

    const tSeg2 = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.048, 0.125, 0.024)), yellowMat);
    tSeg2.position.set(0.002, 0.21, -0.092);
    tSeg2.rotation.x = -0.25;
    tSeg2.rotation.z = -0.42;

    const tTip = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.095, 0.145, 0.024)), yellowMat);
    tTip.position.set(0.052, 0.305, -0.115);
    tTip.rotation.x = -0.2;
    tTip.rotation.z = -0.28;
    tTip.castShadow = true;

    this.tailPivot.add(tBase, tSeg1, tSeg2, tTip);
    this.bodyPivot.add(this.tailPivot);

    // === ARMS & FEET ===
    const armGeo = this._track(new THREE.CylinderGeometry(0.026, 0.022, 0.115, 8));
    const footGeo = this._track(new THREE.SphereGeometry(0.034, 10, 8));
    this.armL = new THREE.Mesh(armGeo, yellowMat);
    this.armL.position.set(0.115, 0.055, 0.065);
    this.armL.rotation.set(0.55, 0, -0.5);

    this.armR = new THREE.Mesh(armGeo, yellowMat);
    this.armR.position.set(-0.115, 0.055, 0.065);
    this.armR.rotation.set(0.55, 0, 0.5);

    this.footL = new THREE.Mesh(footGeo, yellowMat);
    this.footL.scale.set(0.85, 0.55, 1.5);
    this.footL.position.set(0.068, -0.175, 0.035);

    this.footR = new THREE.Mesh(footGeo, yellowMat);
    this.footR.scale.set(0.85, 0.55, 1.5);
    this.footR.position.set(-0.068, -0.175, 0.035);

    this.bodyPivot.add(this.armL, this.armR, this.footL, this.footR);

    // === 100,000V THUNDERBOLT VFX (Jagged 3D Lightning Arcs + Electric Aura Ring) ===
    this.boltMat = this._track(
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.boltCoreMat = this._track(
      new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );

    this.thunderGroup = new THREE.Group();
    this.thunderGroup.visible = false;
    this.bodyPivot.add(this.thunderGroup);

    const makeBolt = (pts, radius = 0.016) => {
      const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
      const geo = this._track(new THREE.TubeGeometry(curve, 16, radius, 6, false));
      return new THREE.Mesh(geo, radius > 0.012 ? this.boltMat : this.boltCoreMat);
    };

    const boltPaths = [
      // Skyward Thunderbolt Strike down onto Pikachu / erupting up!
      [[0.0, 2.1, 0.15], [0.22, 1.55, 0.22], [-0.18, 1.15, 0.1], [0.16, 0.65, 0.14], [0, 0.15, 0.05]],
      // Forward Cheek Arc L & R
      [[0.12, 0.22, 0.14], [0.28, 0.35, 0.42], [0.14, 0.25, 0.85], [0.32, 0.12, 1.35]],
      [[-0.12, 0.22, 0.14], [-0.28, 0.38, 0.44], [-0.15, 0.22, 0.88], [-0.3, 0.1, 1.35]],
      // Ground Discharge Radial Bolts
      [[0.08, 0.05, 0], [0.35, 0.18, -0.25], [0.65, 0.02, -0.55]],
      [[-0.08, 0.05, 0], [-0.38, 0.16, -0.28], [-0.68, 0.02, -0.58]],
    ];
    for (const path of boltPaths) {
      const outer = makeBolt(path, 0.022);
      const inner = makeBolt(path, 0.009);
      this.thunderGroup.add(outer, inner);
      this._bolts.push({ outer, inner });
    }

    this.shockRing = new THREE.Mesh(
      this._track(new THREE.RingGeometry(0.2, 0.38, 28)),
      this.boltMat
    );
    this.shockRing.rotation.x = -Math.PI / 2;
    this.shockRing.position.y = -0.22;
    this.thunderGroup.add(this.shockRing);
  }

  setOpacity(alpha) {
    if (Math.abs(this._opacity - alpha) < 0.02) return;
    this._opacity = alpha;
    const isTrans = alpha < 0.98;
    for (const m of this._fadeMats) {
      m.transparent = isTrans;
      m.opacity = alpha;
    }
  }

  triggerPlayBow() {
    this._hopTimer = 1.1;
  }

  triggerSignatureSkill() {
    this._skillTimer = 1.55;
    this._hopTimer = Math.max(this._hopTimer, 1.1);
  }

  reset(ownerPos, ownerYaw = 0) {
    const sinY = Math.sin(ownerYaw);
    const cosY = Math.cos(ownerYaw);
    const ox = -0.72 * cosY + 0.34 * sinY;
    const oz = 0.72 * sinY + 0.34 * cosY;
    this.pos.set(ownerPos.x + ox, ownerPos.y, ownerPos.z + oz);
    this.vel.set(0, 0, 0);
    this.yaw = ownerYaw;
    this._hasInit = true;
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
  }

  update(dt, elapsed, ownerPos, ownerYaw, speedRatio = 0, opts = {}) {
    const {
      lobbyMode = false,
      hidden = false,
      vehicleMounted = false,
      groundHeightFn = Terrain.getHeightAt,
      lobbySideOffset = 0.72,
    } = opts;

    this.root.visible = !hidden;
    if (hidden) return;

    if (!this._hasInit) {
      this.reset(ownerPos, ownerYaw);
    }

    if (this._hopTimer > 0) this._hopTimer = Math.max(0, this._hopTimer - dt);
    if (this._skillTimer > 0) this._skillTimer = Math.max(0, this._skillTimer - dt);

    if (lobbyMode) {
      const sinY = Math.sin(ownerYaw);
      const cosY = Math.cos(ownerYaw);
      const localX = lobbySideOffset;
      const localZ = 0.28;
      const wx = ownerPos.x + localX * cosY + localZ * sinY;
      const wz = ownerPos.z - localX * sinY + localZ * cosY;
      const gy = groundHeightFn ? groundHeightFn(wx, wz) : ownerPos.y;
      this.pos.set(wx, gy, wz);
      this.yaw = ownerYaw + 0.22;
    } else {
      const sinY = Math.sin(ownerYaw);
      const cosY = Math.cos(ownerYaw);
      const localX = -0.78;
      const localZ = -0.32;
      const tx = ownerPos.x + localX * cosY + localZ * sinY;
      const tz = ownerPos.z - localX * sinY + localZ * cosY;

      const dx = tx - this.pos.x;
      const dz = tz - this.pos.z;
      const dist = Math.hypot(dx, dz);

      if (dist > (vehicleMounted ? 28 : 14)) {
        this.reset(ownerPos, ownerYaw);
      } else {
        const k = vehicleMounted ? 48 : 34;
        const c = 2 * Math.sqrt(k) * 0.9;
        this.vel.x += (dx * k - this.vel.x * c) * dt;
        this.vel.z += (dz * k - this.vel.z * c) * dt;
        this.pos.x += this.vel.x * dt;
        this.pos.z += this.vel.z * dt;
      }

      const gy = groundHeightFn ? groundHeightFn(this.pos.x, this.pos.z) : ownerPos.y;
      this.pos.y = THREE.MathUtils.lerp(this.pos.y, gy, 1 - Math.exp(-16 * dt));

      const moveSpd = Math.hypot(this.vel.x, this.vel.z);
      if (moveSpd > 0.28) {
        const targetYaw = Math.atan2(this.vel.x, this.vel.z);
        let diff = targetYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.yaw += diff * (1 - Math.exp(-12 * dt));
      } else {
        let diff = ownerYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.yaw += diff * (1 - Math.exp(-6 * dt));
      }
    }

    const curSpeed = lobbyMode ? 0 : Math.hypot(this.vel.x, this.vel.z);
    const runRatio = THREE.MathUtils.clamp(curSpeed / 3.8, 0, 1.8);
    if (runRatio > 0.08) {
      this._walkPhase += dt * (12 + runRatio * 6);
    }

    const hopArc = this._hopTimer > 0 ? Math.abs(Math.sin((1 - this._hopTimer / 1.1) * Math.PI * 2)) * 0.22 : 0;
    const bounce = runRatio > 0.08 ? Math.abs(Math.sin(this._walkPhase)) * 0.075 * Math.min(1, runRatio) : 0;

    this.root.position.set(this.pos.x, this.pos.y + hopArc + bounce, this.pos.z);
    this.root.rotation.y = this.yaw;

    // Joyful arm wave & foot patter
    const stride = Math.sin(this._walkPhase) * 0.45 * Math.min(1.2, runRatio);
    this.footL.position.z = 0.035 + stride * 0.06;
    this.footR.position.z = 0.035 - stride * 0.06;
    this.armL.rotation.x = 0.55 - (this._hopTimer > 0 ? 0.9 : 0) + Math.sin(elapsed * 4.5) * 0.14;
    this.armR.rotation.x = 0.55 - (this._hopTimer > 0 ? 0.9 : 0) - Math.sin(elapsed * 4.5) * 0.14;

    // Ear perk & head tilt
    this.headGroup.rotation.set(
      Math.sin(elapsed * 2.8) * 0.05,
      Math.sin(elapsed * 1.1) * 0.1,
      Math.sin(elapsed * 1.6) * 0.09
    );
    this.earL.rotation.z = -0.42 + Math.sin(elapsed * 4.2 + this._walkPhase) * 0.08;
    this.earR.rotation.z = 0.42 - Math.sin(elapsed * 4.2 + this._walkPhase) * 0.08;

    // Lightning tail wag + bright red cheek spark pulse + 3D Thunderbolt VFX!
    const wagFreq = this._skillTimer > 0 ? 22 : this._hopTimer > 0 ? 16 : runRatio > 0.2 ? 12 : 6.5;
    this.tailPivot.rotation.z = Math.sin(elapsed * wagFreq) * 0.28;
    const isBolt = this._skillTimer > 0;
    this.cheekMat.emissiveIntensity = isBolt ? 2.4 + Math.sin(elapsed * 40) * 0.7 : this._hopTimer > 0 ? 0.75 + Math.sin(elapsed * 24) * 0.3 : 0.36;

    if (isBolt) {
      this.thunderGroup.visible = true;
      const p = 1 - this._skillTimer / 1.55;
      const flicker = Math.sin(elapsed * 46) > -0.35 ? 1 : 0.35;
      const env = Math.sin(p * Math.PI);
      this.boltMat.opacity = Math.min(1, env * 1.15 * flicker * this._opacity);
      this.boltCoreMat.opacity = Math.min(1, env * 1.25 * flicker * this._opacity);
      this.thunderGroup.rotation.y = Math.sin(elapsed * 24) * 0.35;
      const ringSc = 0.8 + p * 3.8;
      this.shockRing.scale.set(ringSc, ringSc, 1);
    } else {
      this.thunderGroup.visible = false;
    }
  }

  dispose() {
    this.scene.remove(this.root);
    for (const d of this.disposables) d.dispose();
  }
}
