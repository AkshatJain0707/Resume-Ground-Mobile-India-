import * as THREE from 'three';
import { getCharacterTextures } from './CharacterTextures.js';
import { Terrain } from '../world/Terrain.js';

/**
 * Adorable procedural K-9 Tactical Puppy Companion ("Pixel").
 * Features sculpted body, cream chest/paws, floppy-tipped ears,
 * glossy eyes with catchlights, mini K-9 tactical vest, wagging tail,
 * 4-leg trot gait, idle sit/head-tilt, and play-bow hop on emotes.
 */
export class PuppyCompanion {
  constructor(scene) {
    this.scene = scene;
    this.disposables = [];
    this.root = new THREE.Group();

    this.pos = new THREE.Vector3(0.75, 0, 0.35);
    this.vel = new THREE.Vector3();
    this.yaw = 0.25;
    this._walkPhase = 0;
    this._sitBlend = 0;
    this._idleTimer = 0;
    this._hopTimer = 0;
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

    const furGolden = this._track(
      new THREE.MeshStandardMaterial({
        color: 0xd9924c,
        bumpMap: tex.furBump,
        bumpScale: 0.008,
        roughness: 0.84,
        metalness: 0.02,
      })
    );
    const furCream = this._track(
      new THREE.MeshStandardMaterial({
        color: 0xf4e4c9,
        bumpMap: tex.furBump,
        bumpScale: 0.006,
        roughness: 0.86,
        metalness: 0.02,
      })
    );
    const furEarTip = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x8a4e24,
        roughness: 0.86,
        metalness: 0.02,
      })
    );
    const noseMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x16161a,
        roughness: 0.22,
        metalness: 0.1,
      })
    );
    const eyeMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x0b0c10,
        roughness: 0.08,
        metalness: 0.2,
      })
    );
    const catchlightMat = this._track(new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const tongueMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0xf47288,
        roughness: 0.45,
      })
    );
    const vestMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        map: tex.armorMap,
        bumpMap: tex.armorBump,
        bumpScale: 0.008,
        roughness: 0.42,
        metalness: 0.48,
      })
    );
    const collarMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0xb45309,
        roughness: 0.5,
        metalness: 0.2,
      })
    );
    const tagMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x22e6ff,
        emissiveIntensity: 0.48,
        roughness: 0.2,
      })
    );

    this._fadeMats = [
      furGolden,
      furCream,
      furEarTip,
      noseMat,
      eyeMat,
      catchlightMat,
      tongueMat,
      vestMat,
      collarMat,
      tagMat,
    ];

    this.bodyPivot = new THREE.Group();
    this.bodyPivot.position.y = 0.22;
    this.root.add(this.bodyPivot);

    // Sculpted chubby puppy torso using LatheGeometry (oriented along Z)
    const torsoPts = [
      new THREE.Vector2(0.01, -0.2),
      new THREE.Vector2(0.095, -0.17),
      new THREE.Vector2(0.115, -0.06),
      new THREE.Vector2(0.11, 0.05),
      new THREE.Vector2(0.122, 0.14),
      new THREE.Vector2(0.078, 0.2),
      new THREE.Vector2(0.01, 0.215),
    ];
    const torsoGeo = this._track(new THREE.LatheGeometry(torsoPts, 16));
    torsoGeo.rotateX(Math.PI / 2);
    const torso = new THREE.Mesh(torsoGeo, furGolden);
    torso.scale.set(0.95, 0.92, 1.0);
    torso.castShadow = true;
    this.bodyPivot.add(torso);

    // Fluffy cream chest bib
    const chestFluff = new THREE.Mesh(
      this._track(new THREE.SphereGeometry(0.105, 14, 12)),
      furCream
    );
    chestFluff.scale.set(0.88, 0.95, 0.78);
    chestFluff.position.set(0, -0.01, 0.145);
    chestFluff.castShadow = true;
    this.bodyPivot.add(chestFluff);

    // Tiny K-9 Tactical Vest Saddle
    const vest = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(0.123, 0.118, 0.18, 14, 1, false, -Math.PI * 0.7, Math.PI * 1.4)),
      vestMat
    );
    vest.rotation.x = Math.PI / 2;
    vest.rotation.z = Math.PI;
    vest.position.set(0, 0.018, 0.02);
    vest.castShadow = true;
    this.bodyPivot.add(vest);

    // Side mini pouches on vest
    for (const sx of [-1, 1]) {
      const miniPouch = new THREE.Mesh(
        this._track(new THREE.BoxGeometry(0.032, 0.055, 0.09)),
        vestMat
      );
      miniPouch.position.set(sx * 0.12, 0.02, 0.01);
      const patch = new THREE.Mesh(
        this._track(new THREE.BoxGeometry(0.008, 0.022, 0.055)),
        tagMat
      );
      patch.position.set(sx * 0.136, 0.024, 0.01);
      this.bodyPivot.add(miniPouch, patch);
    }

    // Collar + glowing ID tag
    const collar = new THREE.Mesh(
      this._track(new THREE.TorusGeometry(0.09, 0.016, 8, 18)),
      collarMat
    );
    collar.position.set(0, 0.065, 0.165);
    collar.rotation.x = Math.PI * 0.34;
    const collarTag = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(0.018, 0.018, 0.008, 10)),
      tagMat
    );
    collarTag.position.set(0, 0.005, 0.242);
    collarTag.rotation.x = 0.3;
    this.bodyPivot.add(collar, collarTag);

    // === HEAD & CUTE FACE ===
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.13, 0.19);
    this.bodyPivot.add(this.headGroup);

    const cranium = new THREE.Mesh(
      this._track(new THREE.SphereGeometry(0.118, 16, 14)),
      furGolden
    );
    cranium.scale.set(1.04, 0.96, 1.0);
    cranium.castShadow = true;
    this.headGroup.add(cranium);

    // Fluffy cheek tufts
    for (const sx of [-1, 1]) {
      const cheek = new THREE.Mesh(
        this._track(new THREE.SphereGeometry(0.055, 10, 10)),
        furCream
      );
      cheek.position.set(sx * 0.072, -0.028, 0.04);
      cheek.scale.set(0.9, 0.78, 0.85);
      this.headGroup.add(cheek);
    }

    // Cream snout/muzzle + button nose + happy pink tongue
    const snout = new THREE.Mesh(
      this._track(new THREE.SphereGeometry(0.058, 12, 10)),
      furCream
    );
    snout.scale.set(0.98, 0.78, 1.08);
    snout.position.set(0, -0.025, 0.098);
    const nose = new THREE.Mesh(
      this._track(new THREE.SphereGeometry(0.022, 10, 8)),
      noseMat
    );
    nose.scale.set(1.15, 0.85, 0.85);
    nose.position.set(0, -0.005, 0.155);
    const tongue = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(0.026, 0.009, 0.036)),
      tongueMat
    );
    tongue.position.set(0.006, -0.058, 0.125);
    tongue.rotation.x = 0.42;
    this.headGroup.add(snout, nose, tongue);

    // Big glossy puppy eyes + tiny white catchlights + cute eyebrow dots
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(
        this._track(new THREE.SphereGeometry(0.022, 10, 10)),
        eyeMat
      );
      eye.position.set(sx * 0.05, 0.026, 0.098);

      const glint = new THREE.Mesh(
        this._track(new THREE.SphereGeometry(0.007, 6, 6)),
        catchlightMat
      );
      glint.position.set(sx * 0.056, 0.034, 0.115);

      const browDot = new THREE.Mesh(
        this._track(new THREE.SphereGeometry(0.014, 8, 8)),
        furCream
      );
      browDot.scale.set(1.1, 0.65, 0.6);
      browDot.position.set(sx * 0.046, 0.062, 0.095);

      this.headGroup.add(eye, glint, browDot);
    }

    // Articulated floppy-tipped puppy ears
    this.earL = new THREE.Group();
    this.earL.position.set(0.088, 0.082, 0.0);
    this.earR = new THREE.Group();
    this.earR.position.set(-0.088, 0.082, 0.0);

    const earGeo = this._track(new THREE.ConeGeometry(0.042, 0.115, 10));
    const earTipGeo = this._track(new THREE.SphereGeometry(0.024, 8, 8));
    for (const [grp, sx] of [[this.earL, 1], [this.earR, -1]]) {
      const earBase = new THREE.Mesh(earGeo, furGolden);
      earBase.position.set(sx * 0.015, 0.038, 0);
      earBase.rotation.z = sx * -0.32;
      earBase.rotation.x = 0.18;
      earBase.castShadow = true;
      const tip = new THREE.Mesh(earTipGeo, furEarTip);
      tip.position.set(sx * 0.035, 0.082, 0.025);
      tip.scale.set(0.95, 0.72, 1.15);
      grp.add(earBase, tip);
      this.headGroup.add(grp);
    }

    // === WAGGING CURVED TAIL ===
    this.tailPivot = new THREE.Group();
    this.tailPivot.position.set(0, 0.065, -0.185);
    const tailSeg1 = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(0.024, 0.03, 0.11, 8)),
      furGolden
    );
    tailSeg1.position.set(0, 0.045, -0.03);
    tailSeg1.rotation.x = -0.62;
    const tailTip = new THREE.Mesh(
      this._track(new THREE.SphereGeometry(0.028, 8, 8)),
      furCream
    );
    tailTip.position.set(0, 0.09, -0.065);
    this.tailPivot.add(tailSeg1, tailTip);
    this.bodyPivot.add(this.tailPivot);

    // === 4 ARTICULATED LEGS WITH WHITE PAWS ===
    const legGeo = this._track(new THREE.CylinderGeometry(0.032, 0.026, 0.16, 10));
    const pawGeo = this._track(new THREE.SphereGeometry(0.032, 10, 8));
    const makeLeg = (x, z) => {
      const hip = new THREE.Group();
      hip.position.set(x, -0.05, z);
      const leg = new THREE.Mesh(legGeo, furGolden);
      leg.position.y = -0.075;
      leg.castShadow = true;
      const paw = new THREE.Mesh(pawGeo, furCream);
      paw.scale.set(1.0, 0.65, 1.25);
      paw.position.set(0, -0.155, 0.015);
      hip.add(leg, paw);
      this.bodyPivot.add(hip);
      return hip;
    };

    this.legFL = makeLeg(0.075, 0.12);
    this.legFR = makeLeg(-0.075, 0.12);
    this.legBL = makeLeg(0.078, -0.125);
    this.legBR = makeLeg(-0.078, -0.125);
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
      crouching = false,
      groundHeightFn = Terrain.getHeightAt,
      lobbySideOffset = 0.76,
    } = opts;

    this.root.visible = !hidden;
    if (hidden) return;

    if (!this._hasInit) {
      this.reset(ownerPos, ownerYaw);
    }

    if (this._hopTimer > 0) this._hopTimer = Math.max(0, this._hopTimer - dt);

    if (lobbyMode) {
      // Positioned cleanly beside the owner on/near the showcase pedestal
      const sinY = Math.sin(ownerYaw);
      const cosY = Math.cos(ownerYaw);
      const localX = lobbySideOffset;
      const localZ = 0.28;
      const wx = ownerPos.x + localX * cosY + localZ * sinY;
      const wz = ownerPos.z - localX * sinY + localZ * cosY;
      const gy = groundHeightFn ? groundHeightFn(wx, wz) : ownerPos.y;
      this.pos.set(wx, gy, wz);
      this.yaw = ownerYaw + 0.25;
      this._sitBlend = THREE.MathUtils.lerp(this._sitBlend, this._hopTimer > 0 ? 0 : 0.72, 1 - Math.exp(-6 * dt));
    } else {
      // Follow smoothly alongside/behind the owner
      const sinY = Math.sin(ownerYaw);
      const cosY = Math.cos(ownerYaw);
      const localX = -0.78;
      const localZ = -0.35;
      const tx = ownerPos.x + localX * cosY + localZ * sinY;
      const tz = ownerPos.z - localX * sinY + localZ * cosY;

      const dx = tx - this.pos.x;
      const dz = tz - this.pos.z;
      const dist = Math.hypot(dx, dz);

      if (dist > 14) {
        this.reset(ownerPos, ownerYaw);
      } else {
        const k = 32;
        const c = 2 * Math.sqrt(k) * 0.9;
        const ax = dx * k - this.vel.x * c;
        const az = dz * k - this.vel.z * c;
        this.vel.x += ax * dt;
        this.vel.z += az * dt;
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
        this._idleTimer = 0;
        this._sitBlend = THREE.MathUtils.lerp(this._sitBlend, 0, 1 - Math.exp(-10 * dt));
      } else {
        let diff = ownerYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.yaw += diff * (1 - Math.exp(-6 * dt));
        this._idleTimer += dt;
        const wantSit = crouching || this._idleTimer > 1.2 ? 0.85 : 0;
        this._sitBlend = THREE.MathUtils.lerp(this._sitBlend, wantSit, 1 - Math.exp(-5 * dt));
      }
    }

    const curSpeed = lobbyMode ? 0 : Math.hypot(this.vel.x, this.vel.z);
    const runRatio = THREE.MathUtils.clamp(curSpeed / 3.8, 0, 1.6);
    if (runRatio > 0.08) {
      this._walkPhase += dt * (11 + runRatio * 6);
    }

    // Playful hop offset
    const hopArc = this._hopTimer > 0 ? Math.abs(Math.sin((1 - this._hopTimer / 1.1) * Math.PI * 2)) * 0.16 : 0;

    // Body pitch (sitting tilts rear down & front up slightly; trotting bobs cheerfully)
    const sitAngle = -0.34 * this._sitBlend;
    const sitDrop = -0.032 * this._sitBlend;
    const trotBob = runRatio > 0.08 ? Math.abs(Math.sin(this._walkPhase)) * 0.038 * Math.min(1, runRatio) : 0;

    this.root.position.set(this.pos.x, this.pos.y + hopArc, this.pos.z);
    this.root.rotation.y = this.yaw;

    this.bodyPivot.position.y = 0.22 + sitDrop + trotBob;
    this.bodyPivot.rotation.x = sitAngle;

    // 4-leg trotting animation vs seated pose
    const stride = Math.sin(this._walkPhase) * 0.65 * Math.min(1.2, runRatio);
    this.legFL.rotation.x = THREE.MathUtils.lerp(stride, 0.26, this._sitBlend);
    this.legFR.rotation.x = THREE.MathUtils.lerp(-stride, 0.26, this._sitBlend);
    this.legBL.rotation.x = THREE.MathUtils.lerp(-stride * 0.9, -0.78, this._sitBlend);
    this.legBR.rotation.x = THREE.MathUtils.lerp(stride * 0.9, -0.78, this._sitBlend);

    // Curious head tilt & bobbing
    const headTilt = Math.sin(elapsed * 1.45) * 0.12 * (1 - Math.min(1, runRatio));
    const headNod = Math.sin(elapsed * 3.6) * 0.045;
    this.headGroup.rotation.set(-sitAngle * 0.75 + headNod, Math.sin(elapsed * 0.9) * 0.12, headTilt);

    // Bouncy ears
    const earBounce = Math.sin(this._walkPhase * 2) * 0.12 * runRatio + Math.sin(elapsed * 3.1) * 0.04;
    this.earL.rotation.z = -earBounce;
    this.earR.rotation.z = earBounce;

    // Happy wagging tail!
    const wagFreq = this._hopTimer > 0 ? 18 : runRatio > 0.2 ? 14 : 8.5;
    const wagAmp = this._hopTimer > 0 ? 0.58 : 0.36;
    this.tailPivot.rotation.z = Math.sin(elapsed * wagFreq) * wagAmp;
    this.tailPivot.rotation.x = 0.15 + Math.cos(elapsed * wagFreq * 0.5) * 0.08;
  }

  dispose() {
    this.scene.remove(this.root);
    for (const d of this.disposables) d.dispose();
  }
}
