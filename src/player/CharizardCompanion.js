import * as THREE from 'three';
import { Terrain } from '../world/Terrain.js';

/**
 * High-Craft 3D Charizard Companion for Cmdr. Vikram.
 * Features sculpted reptile-scaled orange hide, cream belly/neck/under-tail plating,
 * articulated S-curved dragon neck & fiercely ridged head with opening jaw + fangs,
 * custom scalloped bat-wing membranes with finger ribs & apex wing-horns,
 * 3-clawed arms and dragon legs, undulating tail with layered flame + rising embers,
 * and an interactive Blaze Flamethrower Burst signature ability.
 */
export class CharizardCompanion {
  constructor(scene) {
    this.scene = scene;
    this.disposables = [];
    this.root = new THREE.Group();

    this.pos = new THREE.Vector3(-0.92, 1.0, -0.3);
    this.vel = new THREE.Vector3();
    this.yaw = 0.25;
    this._hopTimer = 0;
    this._backflipTimer = 0;
    this._skillTimer = 0;
    this._hasInit = false;
    this._opacity = 1.0;
    this._embers = [];

    this._buildMesh();
    scene.add(this.root);
  }

  _track(res) {
    this.disposables.push(res);
    return res;
  }

  _makeScaleTexture() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 16) {
      const off = (y / 16) % 2 === 0 ? 0 : 8;
      for (let x = -8; x < 136; x += 16) {
        const g = ctx.createRadialGradient(x + off + 8, y + 8, 1, x + off + 8, y + 8, 9);
        g.addColorStop(0, '#c6c6c6');
        g.addColorStop(0.75, '#8c8c8c');
        g.addColorStop(1, '#585858');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x + off + 8, y + 8, 8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 4);
    return this._track(tex);
  }

  _makeWingMembraneTex() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 128, 128);
    grad.addColorStop(0, '#0f5c6e');
    grad.addColorStop(0.55, '#0d9488');
    grad.addColorStop(1, '#115e59');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = 'rgba(153, 246, 228, 0.18)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(0, 20);
      ctx.quadraticCurveTo(50 + i * 10, 45 + i * 6, 128, i * 24);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return this._track(tex);
  }

  _buildMesh() {
    const scaleBump = this._makeScaleTexture();
    const wingTex = this._makeWingMembraneTex();

    const orangeMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0xea580c,
        bumpMap: scaleBump,
        bumpScale: 0.008,
        roughness: 0.54,
        metalness: 0.08,
      })
    );
    const orangeDeepMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0xc2410c,
        bumpMap: scaleBump,
        bumpScale: 0.006,
        roughness: 0.58,
        metalness: 0.08,
      })
    );
    const creamMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0xfde68a,
        roughness: 0.72,
        metalness: 0.02,
      })
    );
    const wingMembraneMat = this._track(
      new THREE.MeshStandardMaterial({
        map: wingTex,
        color: 0xffffff,
        roughness: 0.45,
        metalness: 0.12,
        side: THREE.DoubleSide,
      })
    );
    const clawMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        roughness: 0.28,
        metalness: 0.1,
      })
    );
    const mouthInnerMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x9f1239,
        emissive: 0x7f1d1d,
        emissiveIntensity: 0.25,
        roughness: 0.45,
      })
    );
    const eyeScleraMat = this._track(new THREE.MeshBasicMaterial({ color: 0xf8fafc }));
    const eyeIrisMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x06b6d4,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.75,
        roughness: 0.12,
      })
    );
    const pupilMat = this._track(new THREE.MeshBasicMaterial({ color: 0x050811 }));

    this.flameOuterMat = this._track(
      new THREE.MeshBasicMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0.84,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.flameMidMat = this._track(
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.flameInnerMat = this._track(
      new THREE.MeshBasicMaterial({
        color: 0xfef9c3,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.breathMat = this._track(
      new THREE.MeshBasicMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    this.breathCoreMat = this._track(
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );

    this._fadeMats = [
      orangeMat,
      orangeDeepMat,
      creamMat,
      wingMembraneMat,
      clawMat,
      mouthInnerMat,
      eyeScleraMat,
      eyeIrisMat,
      pupilMat,
    ];

    this.bodyPivot = new THREE.Group();
    this.bodyPivot.position.y = 0.34;
    this.root.add(this.bodyPivot);

    // === SCULPTED HEAVY DRAGON TORSO ===
    const torsoPts = [
      new THREE.Vector2(0.01, -0.24),
      new THREE.Vector2(0.165, -0.18),
      new THREE.Vector2(0.205, -0.07),
      new THREE.Vector2(0.185, 0.06),
      new THREE.Vector2(0.135, 0.18),
      new THREE.Vector2(0.088, 0.27),
      new THREE.Vector2(0.068, 0.32),
    ];
    const torso = new THREE.Mesh(this._track(new THREE.LatheGeometry(torsoPts, 18)), orangeMat);
    torso.scale.set(1.02, 1.0, 0.96);
    torso.castShadow = true;
    this.bodyPivot.add(torso);

    // Cream Belly + Chest Armor Plate tapering cleanly up the lower neck
    const bellyPts = [
      new THREE.Vector2(0.01, -0.2),
      new THREE.Vector2(0.138, -0.15),
      new THREE.Vector2(0.158, -0.05),
      new THREE.Vector2(0.135, 0.08),
      new THREE.Vector2(0.092, 0.21),
      new THREE.Vector2(0.055, 0.29),
    ];
    const belly = new THREE.Mesh(this._track(new THREE.LatheGeometry(bellyPts, 14)), creamMat);
    belly.scale.set(0.84, 1.0, 0.56);
    belly.position.set(0, 0.0, 0.085);
    this.bodyPivot.add(belly);

    // Subtle spinal dorsal ridges down the back
    const ridgeGeo = this._track(new THREE.ConeGeometry(0.02, 0.055, 5));
    for (let i = 0; i < 4; i++) {
      const ridge = new THREE.Mesh(ridgeGeo, orangeDeepMat);
      ridge.position.set(0, 0.22 - i * 0.1, -0.12 - i * 0.018);
      ridge.rotation.x = -0.95;
      this.bodyPivot.add(ridge);
    }

    // === S-CURVED DRAGON NECK + FIERCE HORNED HEAD + OPENING JAW ===
    this.neckPivot = new THREE.Group();
    this.neckPivot.position.set(0, 0.26, 0.02);
    this.bodyPivot.add(this.neckPivot);

    const neckLower = new THREE.Mesh(this._track(new THREE.CylinderGeometry(0.066, 0.09, 0.16, 12)), orangeMat);
    neckLower.position.set(0, 0.06, -0.015);
    neckLower.rotation.x = -0.14;
    neckLower.castShadow = true;

    const neckFrontCream = new THREE.Mesh(this._track(new THREE.CylinderGeometry(0.044, 0.064, 0.15, 10)), creamMat);
    neckFrontCream.position.set(0, 0.06, 0.024);
    neckFrontCream.rotation.x = -0.14;

    const neckUpper = new THREE.Mesh(this._track(new THREE.CylinderGeometry(0.06, 0.072, 0.14, 12)), orangeMat);
    neckUpper.position.set(0, 0.16, 0.005);
    neckUpper.rotation.x = 0.22;
    neckUpper.castShadow = true;

    this.neckPivot.add(neckLower, neckFrontCream, neckUpper);

    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.23, 0.035);
    this.neckPivot.add(this.headGroup);

    // Sculpted Cranium
    const cranium = new THREE.Mesh(this._track(new THREE.SphereGeometry(0.105, 16, 14)), orangeMat);
    cranium.scale.set(0.95, 0.88, 1.16);
    cranium.castShadow = true;

    // Tapered Wedge Snout (wider bridge, rounded tip + nostril humps)
    const snoutGeo = this._track(new THREE.CylinderGeometry(0.046, 0.082, 0.175, 12));
    const snout = new THREE.Mesh(snoutGeo, orangeMat);
    snout.rotation.x = Math.PI * 0.52;
    snout.scale.set(1.06, 1.0, 0.68);
    snout.position.set(0, -0.005, 0.12);
    snout.castShadow = true;

    const snoutTip = new THREE.Mesh(this._track(new THREE.SphereGeometry(0.048, 12, 10)), orangeMat);
    snoutTip.scale.set(1.05, 0.72, 0.9);
    snoutTip.position.set(0, -0.01, 0.2);

    // Articulated Lower Jaw + Fangs + Flame Breath Emitter
    this.jawPivot = new THREE.Group();
    this.jawPivot.position.set(0, -0.04, 0.03);
    const lowerJaw = new THREE.Mesh(this._track(new THREE.CylinderGeometry(0.038, 0.066, 0.155, 10)), orangeDeepMat);
    lowerJaw.rotation.x = Math.PI * 0.5;
    lowerJaw.scale.set(1.0, 1.0, 0.45);
    lowerJaw.position.set(0, -0.008, 0.082);

    const tongueMesh = new THREE.Mesh(this._track(new THREE.SphereGeometry(0.035, 8, 6)), mouthInnerMat);
    tongueMesh.scale.set(0.9, 0.3, 1.8);
    tongueMesh.position.set(0, 0.004, 0.075);

    const fangGeo = this._track(new THREE.ConeGeometry(0.008, 0.024, 6));
    for (const sx of [-1, 1]) {
      const fang = new THREE.Mesh(fangGeo, clawMat);
      fang.position.set(sx * 0.032, 0.006, 0.125);
      this.jawPivot.add(fang);
    }
    this.jawPivot.add(lowerJaw, tongueMesh);
    this.headGroup.add(this.jawPivot);

    // Breath Flame Jet (visible during [X] Blaze Burst!)
    this.breathGroup = new THREE.Group();
    this.breathGroup.position.set(0, -0.025, 0.21);
    const bJetGeo = this._track(new THREE.ConeGeometry(0.26, 1.45, 14, 1, true));
    bJetGeo.translate(0, -0.72, 0);
    bJetGeo.rotateX(-Math.PI / 2);
    const bJetOuter = new THREE.Mesh(bJetGeo, this.breathMat);
    const bJetInnerGeo = this._track(new THREE.ConeGeometry(0.11, 1.05, 10));
    bJetInnerGeo.translate(0, -0.52, 0);
    bJetInnerGeo.rotateX(-Math.PI / 2);
    const bJetInner = new THREE.Mesh(bJetInnerGeo, this.breathCoreMat);
    this.breathGroup.add(bJetOuter, bJetInner);
    this.breathGroup.visible = false;
    this.headGroup.add(this.breathGroup);

    // Swept Curved Horns + Fierce Angled Brow Ridges + Nostril Slits + Slanted Eyes
    for (const sx of [-1, 1]) {
      const hornCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.048, 0.06, -0.03),
        new THREE.Vector3(sx * 0.078, 0.12, -0.11),
        new THREE.Vector3(sx * 0.105, 0.18, -0.2),
      ]);
      const hornMesh = new THREE.Mesh(
        this._track(new THREE.TubeGeometry(hornCurve, 8, 0.022, 8, false)),
        orangeMat
      );
      // Taper horn cleanly with a tip cone
      const hornTip = new THREE.Mesh(this._track(new THREE.ConeGeometry(0.02, 0.075, 8)), orangeMat);
      hornTip.position.set(sx * 0.114, 0.205, -0.232);
      hornTip.rotation.set(-1.12, sx * 0.18, sx * -0.18);

      const brow = new THREE.Mesh(this._track(new THREE.CapsuleGeometry(0.018, 0.055, 4, 8)), orangeMat);
      brow.position.set(sx * 0.064, 0.052, 0.058);
      brow.rotation.set(0.32, sx * 0.45, sx * 0.34);

      const nostril = new THREE.Mesh(this._track(new THREE.SphereGeometry(0.008, 6, 6)), pupilMat);
      nostril.scale.set(0.6, 0.8, 1.3);
      nostril.position.set(sx * 0.024, 0.012, 0.2);

      // Slanted Dragon Eye (white triangle-feel sclera + glowing teal iris + slit pupil)
      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(sx * 0.072, 0.026, 0.064);
      eyeGroup.rotation.set(0.05, sx * 0.56, sx * -0.22);

      const sclera = new THREE.Mesh(this._track(new THREE.SphereGeometry(0.024, 10, 8)), eyeScleraMat);
      sclera.scale.set(0.35, 0.9, 1.3);
      const iris = new THREE.Mesh(this._track(new THREE.SphereGeometry(0.017, 10, 8)), eyeIrisMat);
      iris.scale.set(0.45, 0.95, 1.0);
      iris.position.set(sx * 0.004, 0, 0.005);
      const pupil = new THREE.Mesh(this._track(new THREE.SphereGeometry(0.01, 8, 6)), pupilMat);
      pupil.scale.set(0.5, 1.25, 0.55);
      pupil.position.set(sx * 0.007, 0, 0.008);
      const glint = new THREE.Mesh(this._track(new THREE.SphereGeometry(0.005, 6, 6)), eyeScleraMat);
      glint.position.set(sx * 0.008, 0.006, 0.011);

      eyeGroup.add(sclera, iris, pupil, glint);
      this.headGroup.add(hornMesh, hornTip, brow, nostril, eyeGroup);
    }
    this.headGroup.add(cranium, snout, snoutTip);

    // === ICONIC SCALLOPED BAT-DRAGON WINGS ===
    const buildWingShape = () => {
      const s = new THREE.Shape();
      // Local wing spans +X outward from x=0 to x=0.72, top spar at y=+0.34, scalloped trailing edge down to y=-0.26
      s.moveTo(0.0, 0.02);
      s.lineTo(0.24, 0.24);
      s.lineTo(0.68, 0.34);
      // Outer tip down to first scallop
      s.quadraticCurveTo(0.6, 0.08, 0.54, -0.14);
      // Scallop arches inward along bottom trailing edge
      s.quadraticCurveTo(0.42, -0.02, 0.34, -0.22);
      s.quadraticCurveTo(0.22, -0.06, 0.14, -0.24);
      s.quadraticCurveTo(0.06, -0.08, 0.0, -0.14);
      s.closePath();
      return s;
    };
    const wingShape = buildWingShape();
    const wingMemGeo = this._track(new THREE.ShapeGeometry(wingShape, 10));

    const makeWing = (sideSign) => {
      const wingPivot = new THREE.Group();
      wingPivot.position.set(sideSign * 0.085, 0.19, -0.1);

      // Shoulder to elbow spar
      const spar1 = new THREE.Mesh(this._track(new THREE.CylinderGeometry(0.019, 0.026, 0.34, 8)), orangeMat);
      spar1.position.set(sideSign * 0.12, 0.13, 0);
      spar1.rotation.z = sideSign * -0.72;

      // Elbow to apex wing-tip spar
      const spar2 = new THREE.Mesh(this._track(new THREE.CylinderGeometry(0.013, 0.019, 0.46, 8)), orangeMat);
      spar2.position.set(sideSign * 0.46, 0.29, 0);
      spar2.rotation.z = sideSign * -1.34;

      // Apex Wing Horn!
      const wingHorn = new THREE.Mesh(this._track(new THREE.ConeGeometry(0.018, 0.095, 7)), orangeMat);
      wingHorn.position.set(sideSign * 0.69, 0.38, 0);
      wingHorn.rotation.z = sideSign * -0.58;

      // Two inner wing finger ribs tracing the scallop tips
      const rib1 = new THREE.Mesh(this._track(new THREE.CylinderGeometry(0.007, 0.013, 0.44, 6)), orangeDeepMat);
      rib1.position.set(sideSign * 0.3, 0.02, 0);
      rib1.rotation.z = sideSign * 0.25;

      const rib2 = new THREE.Mesh(this._track(new THREE.CylinderGeometry(0.007, 0.012, 0.46, 6)), orangeDeepMat);
      rib2.position.set(sideSign * 0.44, 0.08, 0);
      rib2.rotation.z = sideSign * 0.56;

      // Shaped Scalloped Teal Membrane
      const membrane = new THREE.Mesh(wingMemGeo, wingMembraneMat);
      membrane.scale.x = sideSign;
      membrane.position.set(0, 0, -0.005);
      membrane.castShadow = true;

      wingPivot.add(spar1, spar2, wingHorn, rib1, rib2, membrane);
      this.bodyPivot.add(wingPivot);
      return wingPivot;
    };
    this.wingL = makeWing(1);
    this.wingR = makeWing(-1);

    // === ARTICULATED CLAWED ARMS & DIGITIGRADE DRAGON LEGS ===
    const makeArm = (sx) => {
      const armPivot = new THREE.Group();
      armPivot.position.set(sx * 0.135, 0.14, 0.075);

      const upper = new THREE.Mesh(this._track(new THREE.CylinderGeometry(0.024, 0.02, 0.12, 8)), orangeMat);
      upper.position.set(sx * 0.02, -0.05, 0.02);
      upper.rotation.set(0.45, 0, sx * -0.25);

      const fore = new THREE.Mesh(this._track(new THREE.CylinderGeometry(0.02, 0.017, 0.11, 8)), orangeMat);
      fore.position.set(sx * 0.02, -0.11, 0.09);
      fore.rotation.set(1.05, 0, 0);

      const hand = new THREE.Mesh(this._track(new THREE.SphereGeometry(0.024, 8, 8)), orangeMat);
      hand.position.set(sx * 0.02, -0.13, 0.145);
      armPivot.add(upper, fore, hand);

      const hClawGeo = this._track(new THREE.ConeGeometry(0.007, 0.032, 6));
      for (const cx of [-0.014, 0, 0.014]) {
        const claw = new THREE.Mesh(hClawGeo, clawMat);
        claw.rotation.x = Math.PI * 0.55;
        claw.position.set(sx * 0.02 + cx, -0.135, 0.172);
        armPivot.add(claw);
      }
      this.bodyPivot.add(armPivot);
      return armPivot;
    };
    this.armL = makeArm(1);
    this.armR = makeArm(-1);

    const fClawGeo = this._track(new THREE.ConeGeometry(0.012, 0.048, 6));
    for (const sx of [-1, 1]) {
      const thigh = new THREE.Mesh(this._track(new THREE.SphereGeometry(0.078, 12, 10)), orangeMat);
      thigh.scale.set(0.85, 1.35, 1.05);
      thigh.position.set(sx * 0.125, -0.14, 0.01);
      thigh.castShadow = true;

      const shin = new THREE.Mesh(this._track(new THREE.CylinderGeometry(0.048, 0.036, 0.15, 10)), orangeMat);
      shin.position.set(sx * 0.125, -0.24, -0.01);
      shin.rotation.x = 0.24;

      const foot = new THREE.Mesh(this._track(new THREE.SphereGeometry(0.056, 10, 8)), orangeMat);
      foot.scale.set(0.95, 0.5, 1.45);
      foot.position.set(sx * 0.125, -0.31, 0.035);

      this.bodyPivot.add(thigh, shin, foot);
      for (const cx of [-0.024, 0, 0.024]) {
        const claw = new THREE.Mesh(fClawGeo, clawMat);
        claw.rotation.x = Math.PI * 0.52;
        claw.position.set(sx * 0.125 + cx, -0.315, 0.115);
        this.bodyPivot.add(claw);
      }
    }

    // === TAPERED S-CURVED TAIL + CREAM STRIPE + MULTI-LAYER FLAME + EMBERS ===
    this.tailPivot = new THREE.Group();
    this.tailPivot.position.set(0, -0.15, -0.13);

    const tSeg1 = new THREE.Mesh(this._track(new THREE.CylinderGeometry(0.056, 0.09, 0.22, 12)), orangeMat);
    tSeg1.rotation.x = -1.25;
    tSeg1.position.set(0, -0.03, -0.1);
    tSeg1.castShadow = true;

    const tSeg1Cream = new THREE.Mesh(this._track(new THREE.CylinderGeometry(0.036, 0.058, 0.2, 10)), creamMat);
    tSeg1Cream.rotation.x = -1.25;
    tSeg1Cream.position.set(0, -0.055, -0.1);

    const tSeg2 = new THREE.Mesh(this._track(new THREE.CylinderGeometry(0.034, 0.056, 0.22, 12)), orangeMat);
    tSeg2.rotation.x = -0.82;
    tSeg2.position.set(0, 0.015, -0.28);

    const tSeg3 = new THREE.Mesh(this._track(new THREE.CylinderGeometry(0.016, 0.034, 0.2, 10)), orangeMat);
    tSeg3.rotation.x = -0.3;
    tSeg3.position.set(0, 0.12, -0.41);

    this.flameGroup = new THREE.Group();
    this.flameGroup.position.set(0, 0.22, -0.45);
    const fOuter = new THREE.Mesh(this._track(new THREE.ConeGeometry(0.072, 0.21, 12)), this.flameOuterMat);
    fOuter.position.y = 0.08;
    const fMid = new THREE.Mesh(this._track(new THREE.ConeGeometry(0.048, 0.16, 10)), this.flameMidMat);
    fMid.position.y = 0.065;
    const fInner = new THREE.Mesh(this._track(new THREE.ConeGeometry(0.026, 0.11, 8)), this.flameInnerMat);
    fInner.position.y = 0.045;
    this.flameGroup.add(fOuter, fMid, fInner);

    // Floating Tail Embers
    const emberGeo = this._track(new THREE.SphereGeometry(0.012, 6, 6));
    for (let i = 0; i < 6; i++) {
      const em = new THREE.Mesh(emberGeo, i % 2 === 0 ? this.flameMidMat : this.flameOuterMat);
      this.flameGroup.add(em);
      this._embers.push({ mesh: em, phase: i * 1.05, speed: 1.5 + (i % 3) * 0.45 });
    }

    this.tailPivot.add(tSeg1, tSeg1Cream, tSeg2, tSeg3, this.flameGroup);
    this.bodyPivot.add(this.tailPivot);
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
    this._hopTimer = 1.2;
  }

  triggerBackflip() {
    this._backflipTimer = 1.35;
  }

  triggerSignatureSkill() {
    this._skillTimer = 1.65;
    this._backflipTimer = Math.max(this._backflipTimer, 1.35);
  }

  reset(ownerPos, ownerYaw = 0) {
    const sinY = Math.sin(ownerYaw);
    const cosY = Math.cos(ownerYaw);
    const ox = -0.92 * cosY - 0.18 * sinY;
    const oz = 0.92 * sinY - 0.18 * cosY;
    this.pos.set(ownerPos.x + ox, ownerPos.y + 0.88, ownerPos.z + oz);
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
      lobbySideOffset = 0.88,
    } = opts;

    this.root.visible = !hidden;
    if (hidden) return;

    if (!this._hasInit) {
      this.reset(ownerPos, ownerYaw);
    }
    if (this._hopTimer > 0) this._hopTimer = Math.max(0, this._hopTimer - dt);
    if (this._backflipTimer > 0) this._backflipTimer = Math.max(0, this._backflipTimer - dt);
    if (this._skillTimer > 0) this._skillTimer = Math.max(0, this._skillTimer - dt);

    if (lobbyMode) {
      const sinY = Math.sin(ownerYaw);
      const cosY = Math.cos(ownerYaw);
      const localX = lobbySideOffset;
      const localZ = 0.18;
      const wx = ownerPos.x + localX * cosY + localZ * sinY;
      const wz = ownerPos.z - localX * sinY + localZ * cosY;
      const gy = groundHeightFn ? groundHeightFn(wx, wz) : ownerPos.y;
      const hoverY = gy + 0.46 + Math.sin(elapsed * 3.0) * 0.08;
      this.pos.set(wx, hoverY, wz);
      this.yaw = ownerYaw + 0.22;
    } else {
      const sinY = Math.sin(ownerYaw);
      const cosY = Math.cos(ownerYaw);
      // When operator rides Cyber-Moto X9, Charizard flies high overhead with wide dragon wings!
      const localX = vehicleMounted ? -1.45 : -0.98;
      const localZ = vehicleMounted ? -0.55 : -0.25;
      const tx = ownerPos.x + localX * cosY + localZ * sinY;
      const tz = ownerPos.z - localX * sinY + localZ * cosY;
      const groundAt = groundHeightFn ? groundHeightFn(tx, tz) : ownerPos.y;
      const flyLift = vehicleMounted ? 3.15 : 0.98;
      const soarBob = vehicleMounted ? Math.sin(elapsed * 3.8) * 0.24 : Math.sin(elapsed * 3.3) * 0.11;
      const ty = Math.max(ownerPos.y + flyLift - 0.1, groundAt + flyLift) + soarBob;

      const dx = tx - this.pos.x;
      const dy = ty - this.pos.y;
      const dz = tz - this.pos.z;
      const dist = Math.hypot(dx, dy, dz);

      const maxLeash = vehicleMounted ? 34 : 16;
      if (dist > maxLeash) {
        this.reset(ownerPos, ownerYaw);
      } else {
        const k = vehicleMounted ? 48 : 30;
        const c = 2 * Math.sqrt(k) * 0.9;
        this.vel.x += (dx * k - this.vel.x * c) * dt;
        this.vel.y += (dy * k - this.vel.y * c) * dt;
        this.vel.z += (dz * k - this.vel.z * c) * dt;
        this.pos.addScaledVector(this.vel, dt);
      }

      const moveSpd = Math.hypot(this.vel.x, this.vel.z);
      if (moveSpd > 0.32) {
        const targetYaw = Math.atan2(this.vel.x, this.vel.z);
        let diff = targetYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.yaw += diff * (1 - Math.exp(-10 * dt));
      } else {
        let diff = ownerYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.yaw += diff * (1 - Math.exp(-6 * dt));
      }
    }

    const boostArc = this._hopTimer > 0 ? Math.abs(Math.sin((1 - this._hopTimer / 1.2) * Math.PI)) * 0.32 : 0;

    // Dragon Aerial Loop Backflip!
    let flipArc = 0;
    let flipPitch = 0;
    if (this._backflipTimer > 0) {
      const bfT = 1 - this._backflipTimer / 1.35;
      if (bfT > 0.14 && bfT < 0.86) {
        const u = (bfT - 0.14) / 0.72;
        flipArc = Math.sin(u * Math.PI) * 0.92;
        flipPitch = -u * Math.PI * 2;
      }
    }

    this.root.position.set(this.pos.x, this.pos.y + boostArc + flipArc, this.pos.z);
    this.root.rotation.y = this.yaw;

    // Signature Skill (Blaze Flamethrower Burst) curve
    const skP = this._skillTimer > 0 ? 1 - this._skillTimer / 1.65 : 0;
    const isBreathing = this._skillTimer > 0 && skP > 0.16 && skP < 0.88;
    const roarEnv = this._skillTimer > 0 ? Math.sin(skP * Math.PI) : 0;

    // Expressive bat-wing flap + roar sweep!
    const spd = lobbyMode ? 0 : Math.hypot(this.vel.x, this.vel.z);
    const flapFreq =
      this._backflipTimer > 0
        ? 17
        : this._skillTimer > 0
          ? 16
          : this._hopTimer > 0
            ? 14
            : (vehicleMounted ? 8.2 : 5.8) + Math.min(9, spd * 0.75);
    const flap = Math.sin(elapsed * flapFreq);
    const wingSweep = isBreathing ? -0.42 : 0;
    const flapAmp = vehicleMounted ? 0.62 : 0.48;
    this.wingL.rotation.y = -0.34 + wingSweep + flap * flapAmp;
    this.wingR.rotation.y = 0.34 - wingSweep - flap * flapAmp;
    this.wingL.rotation.z = flap * 0.24 + roarEnv * 0.18;
    this.wingR.rotation.z = -flap * 0.24 - roarEnv * 0.18;

    // Articulated neck, jaw & dragon arms (aero pitch while soaring high alongside bike!)
    const basePitch = lobbyMode ? 0.06 : THREE.MathUtils.clamp(spd * (vehicleMounted ? 0.035 : 0.04), 0, 0.46);
    this.bodyPivot.rotation.x = this._backflipTimer > 0 ? flipPitch : basePitch;
    this.neckPivot.rotation.x = roarEnv * -0.18 + Math.sin(elapsed * 2.1) * 0.04;
    this.headGroup.rotation.set(
      Math.sin(elapsed * 2.3) * 0.05 + roarEnv * -0.14,
      Math.sin(elapsed * 1.15) * 0.09,
      0
    );
    this.jawPivot.rotation.x = 0.04 + Math.max(0, Math.sin(elapsed * 2.2) * 0.05) + roarEnv * 0.58;
    this.armL.rotation.x = Math.sin(elapsed * 3.1) * 0.08 - roarEnv * 0.35;
    this.armR.rotation.x = Math.cos(elapsed * 3.1) * 0.08 - roarEnv * 0.35;

    // Breath cone VFX
    if (isBreathing) {
      this.breathGroup.visible = true;
      const bEnv = Math.sin(((skP - 0.16) / 0.72) * Math.PI);
      const pulse = 0.85 + Math.sin(elapsed * 42) * 0.22;
      this.breathGroup.scale.set(0.7 + bEnv * 0.55 * pulse, 0.7 + bEnv * 0.55 * pulse, (0.4 + bEnv * 0.85) * pulse);
      this.breathMat.opacity = 0.58 * bEnv * this._opacity;
      this.breathCoreMat.opacity = 0.85 * bEnv * this._opacity;
    } else {
      this.breathGroup.visible = false;
    }

    // Tail sway + Multi-layer flame + floating embers
    this.tailPivot.rotation.y = Math.sin(elapsed * 4.4) * 0.28;
    const flicker = 0.88 + Math.sin(elapsed * 30) * 0.18 + Math.cos(elapsed * 18) * 0.12 + roarEnv * 0.65;
    this.flameGroup.scale.set(flicker, flicker * 1.2, flicker);
    for (const e of this._embers) {
      const t = (elapsed * e.speed + e.phase) % 1;
      e.mesh.position.set(
        Math.sin(elapsed * 6 + e.phase) * 0.045 * t,
        0.12 + t * 0.26,
        Math.cos(elapsed * 5 + e.phase) * 0.045 * t
      );
      const sc = Math.max(0.05, 1 - t);
      e.mesh.scale.setScalar(sc);
    }
  }

  dispose() {
    this.scene.remove(this.root);
    for (const d of this.disposables) d.dispose();
  }
}
