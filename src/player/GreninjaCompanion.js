import * as THREE from 'three';
import { Terrain } from '../world/Terrain.js';

/**
 * High-Craft 3D Greninja Companion for Sora Vance.
 * Features hydro-sheen blue/navy shinobi frog body, cream cheek/chest accents,
 * coiled pink tongue scarf with fluid S-curved ribbon tails, swept aerodynamic head fins,
 * slanted white/crimson ninja eyes, golden 4-pointed thigh shuriken crests,
 * webbed shinobi hands & 2-toed frog feet, sculpted curved 4-blade Water Shuriken,
 * and an interactive Water Shuriken Storm signature ability.
 */
export class GreninjaCompanion {
  constructor(scene) {
    this.scene = scene;
    this.disposables = [];
    this.root = new THREE.Group();

    this.pos = new THREE.Vector3(-0.78, 0, 0.3);
    this.vel = new THREE.Vector3();
    this.yaw = 0.25;
    this._walkPhase = 0;
    this._hopTimer = 0;
    this._backflipTimer = 0;
    this._skillTimer = 0;
    this._hasInit = false;
    this._opacity = 1.0;

    this._buildMesh();
    this.root.scale.setScalar(1.38);
    scene.add(this.root);
  }

  _track(res) {
    this.disposables.push(res);
    return res;
  }

  _makeSkinBumpTex() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 140; i++) {
      const x = (i * 53) % 128;
      const y = (i * 97) % 128;
      const r = 3 + (i % 5);
      const g = ctx.createRadialGradient(x, y, 0.5, x, y, r);
      g.addColorStop(0, '#a8a8a8');
      g.addColorStop(1, '#787878');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    return this._track(tex);
  }

  _buildShurikenGeo(outerR = 0.19, innerR = 0.045, depth = 0.012) {
    const s = new THREE.Shape();
    for (let i = 0; i < 4; i++) {
      const a0 = (i * Math.PI) / 2;
      const aTip = a0 + 0.14;
      const aBack = a0 + 0.44;
      const aNext = a0 + Math.PI / 2;
      const ix = Math.cos(a0) * innerR;
      const iy = Math.sin(a0) * innerR;
      if (i === 0) s.moveTo(ix, iy);
      else s.lineTo(ix, iy);
      s.quadraticCurveTo(
        Math.cos(a0 + 0.06) * (outerR * 0.65),
        Math.sin(a0 + 0.06) * (outerR * 0.65),
        Math.cos(aTip) * outerR,
        Math.sin(aTip) * outerR
      );
      s.quadraticCurveTo(
        Math.cos(aBack) * (outerR * 0.55),
        Math.sin(aBack) * (outerR * 0.55),
        Math.cos(aNext) * innerR,
        Math.sin(aNext) * innerR
      );
    }
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.003,
      bevelSegments: 2,
      curveSegments: 8,
    });
    geo.translate(0, 0, -depth * 0.5);
    return this._track(geo);
  }

  _buildStarCrestGeo(r = 0.036) {
    const s = new THREE.Shape();
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      const rad = i % 2 === 0 ? r : r * 0.36;
      const x = Math.cos(ang) * rad;
      const y = Math.sin(ang) * rad;
      if (i === 0) s.moveTo(x, y);
      else s.lineTo(x, y);
    }
    s.closePath();
    return this._track(new THREE.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: false }));
  }

  _buildMesh() {
    const bumpTex = this._makeSkinBumpTex();

    const blueMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x1d4ed8,
        bumpMap: bumpTex,
        bumpScale: 0.004,
        roughness: 0.36,
        metalness: 0.16,
      })
    );
    const navyMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x0b1f4d,
        roughness: 0.42,
        metalness: 0.18,
      })
    );
    const creamMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        roughness: 0.62,
        metalness: 0.04,
      })
    );
    const foamWhiteMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0xf1f5f9,
        roughness: 0.55,
      })
    );
    const goldStarMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xca8a04,
        emissiveIntensity: 0.22,
        roughness: 0.32,
        metalness: 0.28,
      })
    );
    const scarfPinkMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0xf472b6,
        roughness: 0.44,
        metalness: 0.06,
      })
    );
    const scarfDeepPinkMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0xdb2777,
        roughness: 0.48,
      })
    );
    const eyeWhiteMat = this._track(new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const eyeRedMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xdc2626,
        emissiveIntensity: 0.55,
        roughness: 0.15,
      })
    );
    const pupilMat = this._track(new THREE.MeshBasicMaterial({ color: 0x050811 }));

    const shurikenMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.9,
        transparent: true,
        opacity: 0.86,
        roughness: 0.12,
        metalness: 0.22,
      })
    );
    this.burstWaveMat = this._track(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );

    this._fadeMats = [
      blueMat,
      navyMat,
      creamMat,
      foamWhiteMat,
      goldStarMat,
      scarfPinkMat,
      scarfDeepPinkMat,
      eyeWhiteMat,
      eyeRedMat,
      pupilMat,
    ];

    this.bodyPivot = new THREE.Group();
    this.bodyPivot.position.y = 0.415;
    this.root.add(this.bodyPivot);

    // === LEAN CROUCHED SHINOBI FROG TORSO ===
    const torsoPts = [
      new THREE.Vector2(0.01, -0.17),
      new THREE.Vector2(0.095, -0.14),
      new THREE.Vector2(0.088, -0.04),
      new THREE.Vector2(0.125, 0.09),
      new THREE.Vector2(0.095, 0.18),
      new THREE.Vector2(0.065, 0.22),
    ];
    const torso = new THREE.Mesh(this._track(new THREE.LatheGeometry(torsoPts, 16)), navyMat);
    torso.scale.set(0.98, 1.0, 0.84);
    torso.rotation.x = 0.22;
    torso.castShadow = true;
    this.bodyPivot.add(torso);

    // Sculpted V-shaped Cream Chest Armor & Abdominal Strip
    const chest = new THREE.Mesh(this._track(new THREE.SphereGeometry(0.096, 14, 12)), creamMat);
    chest.scale.set(0.78, 1.15, 0.52);
    chest.position.set(0, 0.04, 0.072);
    chest.rotation.x = 0.18;
    this.bodyPivot.add(chest);

    // Shoulder Foam-Bubble Crests (Signature Greninja Shoulder Nodes)
    for (const sx of [-1, 1]) {
      const shoulderPod = new THREE.Mesh(this._track(new THREE.SphereGeometry(0.046, 10, 10)), blueMat);
      shoulderPod.position.set(sx * 0.118, 0.14, 0.02);
      const shoulderBubble = new THREE.Mesh(this._track(new THREE.SphereGeometry(0.028, 8, 8)), foamWhiteMat);
      shoulderBubble.position.set(sx * 0.128, 0.155, 0.036);
      this.bodyPivot.add(shoulderPod, shoulderBubble);
    }

    // === ICONIC COILED PINK TONGUE SCARF + FLUID S-CURVED TAIL ===
    const collarCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0.095, 0.195, 0.02),
        new THREE.Vector3(0.075, 0.18, 0.115),
        new THREE.Vector3(-0.075, 0.18, 0.115),
        new THREE.Vector3(-0.105, 0.195, 0.01),
        new THREE.Vector3(-0.075, 0.21, -0.095),
        new THREE.Vector3(0.075, 0.205, -0.095),
      ],
      true
    );
    const scarfRing = new THREE.Mesh(
      this._track(new THREE.TubeGeometry(collarCurve, 28, 0.038, 10, true)),
      scarfPinkMat
    );
    scarfRing.castShadow = true;
    this.bodyPivot.add(scarfRing);

    // Lower chin wrap coil so the scarf sits high like Greninja's mask
    const maskCoilCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0.088, 0.232, 0.02),
        new THREE.Vector3(0.055, 0.225, 0.115),
        new THREE.Vector3(-0.055, 0.225, 0.115),
        new THREE.Vector3(-0.088, 0.232, 0.02),
        new THREE.Vector3(0, 0.235, -0.078),
      ],
      true
    );
    const maskCoil = new THREE.Mesh(
      this._track(new THREE.TubeGeometry(maskCoilCurve, 24, 0.026, 8, true)),
      scarfDeepPinkMat
    );
    this.bodyPivot.add(maskCoil);

    // Sculpted Flowing Tongue-Scarf Tail (Smooth curved TubeGeometry instead of flat boxes!)
    this.scarfTailPivot = new THREE.Group();
    this.scarfTailPivot.position.set(0.03, 0.205, -0.095);
    const tailPts = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.04, 0.04, -0.14),
      new THREE.Vector3(0.11, 0.07, -0.28),
      new THREE.Vector3(0.04, 0.02, -0.44),
      new THREE.Vector3(-0.02, -0.04, -0.56),
    ];
    const tailCurve = new THREE.CatmullRomCurve3(tailPts);
    const scarfTailMesh = new THREE.Mesh(
      this._track(new THREE.TubeGeometry(tailCurve, 20, 0.032, 8, false)),
      scarfPinkMat
    );
    scarfTailMesh.scale.set(1.4, 0.48, 1.0);
    scarfTailMesh.castShadow = true;
    const scarfTip = new THREE.Mesh(this._track(new THREE.ConeGeometry(0.03, 0.09, 8)), scarfPinkMat);
    scarfTip.rotation.x = -Math.PI * 0.56;
    scarfTip.scale.set(1.3, 1.0, 0.48);
    scarfTip.position.set(-0.02, -0.045, -0.59);
    this.scarfTailPivot.add(scarfTailMesh, scarfTip);
    this.bodyPivot.add(this.scarfTailPivot);

    // === SCULPTED 4-BLADED CURVED WATER SHURIKEN ON BACK ===
    const shurikenBladeGeo = this._buildShurikenGeo(0.21, 0.048, 0.012);
    this.shurikenGroup = new THREE.Group();
    this.shurikenGroup.position.set(0, 0.07, -0.135);
    this.shurikenGroup.rotation.x = 0.28;
    const shurikenMesh = new THREE.Mesh(shurikenBladeGeo, shurikenMat);
    const shurikenHub = new THREE.Mesh(this._track(new THREE.TorusGeometry(0.042, 0.013, 8, 18)), foamWhiteMat);
    const shurikenCore = new THREE.Mesh(this._track(new THREE.SphereGeometry(0.032, 10, 10)), shurikenMat);
    this.shurikenGroup.add(shurikenMesh, shurikenHub, shurikenCore);
    this.bodyPivot.add(this.shurikenGroup);

    // Projectile Burst Water Shuriken + Hydro Shockwave (visible during [X] Water Shuriken Storm!)
    this.thrownShuriken = new THREE.Group();
    const bigShuriken = new THREE.Mesh(this._buildShurikenGeo(0.32, 0.065, 0.018), shurikenMat);
    const bigHub = new THREE.Mesh(this._track(new THREE.TorusGeometry(0.058, 0.018, 8, 18)), foamWhiteMat);
    bigShuriken.rotation.x = Math.PI / 2;
    bigHub.rotation.x = Math.PI / 2;
    this.thrownShuriken.add(bigShuriken, bigHub);
    this.thrownShuriken.visible = false;
    this.bodyPivot.add(this.thrownShuriken);

    this.hydroRing = new THREE.Mesh(this._track(new THREE.RingGeometry(0.18, 0.34, 28)), this.burstWaveMat);
    this.hydroRing.rotation.x = -Math.PI / 2;
    this.hydroRing.position.y = -0.25;
    this.hydroRing.visible = false;
    this.bodyPivot.add(this.hydroRing);

    // === SLEEK AERODYNAMIC NINJA FROG HEAD + SWEPT HEAD FINS ===
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.275, 0.062);
    this.bodyPivot.add(this.headGroup);

    const skull = new THREE.Mesh(this._track(new THREE.SphereGeometry(0.105, 16, 14)), blueMat);
    skull.scale.set(1.04, 0.84, 1.18);
    skull.castShadow = true;

    // Tapered Wedge Snout
    const snout = new THREE.Mesh(this._track(new THREE.CylinderGeometry(0.036, 0.074, 0.145, 10)), blueMat);
    snout.rotation.x = Math.PI * 0.52;
    snout.scale.set(1.06, 1.0, 0.65);
    snout.position.set(0, -0.012, 0.1);
    const snoutTip = new THREE.Mesh(this._track(new THREE.SphereGeometry(0.038, 10, 8)), blueMat);
    snoutTip.scale.set(1.05, 0.65, 0.9);
    snoutTip.position.set(0, -0.018, 0.165);

    // High Curved Dorsal Center Fin (Iconic Greninja Forehead Crest)
    const crestShape = new THREE.Shape();
    crestShape.moveTo(0.08, -0.02);
    crestShape.quadraticCurveTo(0.06, 0.14, -0.14, 0.17);
    crestShape.quadraticCurveTo(-0.08, 0.06, -0.13, -0.01);
    crestShape.closePath();
    const crestGeo = this._track(
      new THREE.ExtrudeGeometry(crestShape, {
        depth: 0.018,
        bevelEnabled: true,
        bevelThickness: 0.005,
        bevelSize: 0.004,
      })
    );
    crestGeo.translate(0, 0, -0.009);
    crestGeo.rotateY(Math.PI / 2);
    const centerFin = new THREE.Mesh(crestGeo, creamMat);
    centerFin.position.set(0, 0.06, 0.01);
    centerFin.castShadow = true;

    // Pair of Wide Swept-Back Blade Ear Fins + Cheek Plates + Fierce Slanted Crimson Eyes
    const earShape = new THREE.Shape();
    earShape.moveTo(0, -0.025);
    earShape.quadraticCurveTo(0.06, 0.06, -0.19, 0.13);
    earShape.quadraticCurveTo(-0.11, 0.03, -0.12, -0.03);
    earShape.closePath();
    const earFinGeo = this._track(
      new THREE.ExtrudeGeometry(earShape, {
        depth: 0.016,
        bevelEnabled: true,
        bevelThickness: 0.004,
        bevelSize: 0.004,
      })
    );
    earFinGeo.translate(0, 0, -0.008);

    for (const sx of [-1, 1]) {
      const earFin = new THREE.Mesh(earFinGeo, blueMat);
      earFin.position.set(sx * 0.095, 0.045, -0.02);
      earFin.rotation.set(0.18, sx * -1.25, sx * -0.35);
      earFin.castShadow = true;

      // Cream jaw/cheek fin flare
      const cheekCrest = new THREE.Mesh(this._track(new THREE.ConeGeometry(0.026, 0.115, 6)), creamMat);
      cheekCrest.position.set(sx * 0.092, -0.025, 0.025);
      cheekCrest.rotation.set(-1.35, sx * 0.45, sx * -0.35);

      // Slanted Ninja Eye (White Sclera + Crimson Ring + Black Pupil + Catchlight)
      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(sx * 0.07, 0.026, 0.075);
      eyeGroup.rotation.set(-0.08, sx * 0.48, sx * -0.22);

      const sclera = new THREE.Mesh(this._track(new THREE.SphereGeometry(0.026, 12, 10)), eyeWhiteMat);
      sclera.scale.set(0.32, 0.72, 1.38);

      const iris = new THREE.Mesh(this._track(new THREE.SphereGeometry(0.017, 10, 8)), eyeRedMat);
      iris.scale.set(0.45, 0.88, 0.92);
      iris.position.set(sx * 0.004, 0, 0.006);

      const pupil = new THREE.Mesh(this._track(new THREE.SphereGeometry(0.009, 8, 6)), pupilMat);
      pupil.scale.set(0.55, 0.9, 0.6);
      pupil.position.set(sx * 0.006, 0, 0.008);

      const glint = new THREE.Mesh(this._track(new THREE.SphereGeometry(0.0045, 6, 6)), eyeWhiteMat);
      glint.position.set(sx * 0.007, 0.006, 0.011);

      eyeGroup.add(sclera, iris, pupil, glint);
      this.headGroup.add(earFin, cheekCrest, eyeGroup);
    }
    this.headGroup.add(skull, snout, snoutTip, centerFin);

    // === ARTICULATED SHINOBI ARMS + CREAM WEBBED HANDS ===
    const makeArm = (sx) => {
      const armPivot = new THREE.Group();
      armPivot.position.set(sx * 0.145, 0.148, 0.022);

      const upper = new THREE.Mesh(this._track(new THREE.CylinderGeometry(0.027, 0.022, 0.14, 10)), blueMat);
      upper.position.y = -0.065;
      upper.castShadow = true;

      const elbowPivot = new THREE.Group();
      elbowPivot.position.set(0, -0.135, 0);
      elbowPivot.rotation.x = -0.72; // natural shinobi elbow bend forward

      const fore = new THREE.Mesh(this._track(new THREE.CylinderGeometry(0.025, 0.02, 0.14, 10)), blueMat);
      fore.position.y = -0.065;
      fore.castShadow = true;

      // Hydro forearm bubble fin + white wrist cuff
      const armFin = new THREE.Mesh(this._track(new THREE.ConeGeometry(0.018, 0.072, 6)), foamWhiteMat);
      armFin.position.set(sx * 0.022, -0.055, -0.014);
      armFin.rotation.z = sx * -0.45;

      const wristCuff = new THREE.Mesh(this._track(new THREE.TorusGeometry(0.021, 0.008, 6, 12)), foamWhiteMat);
      wristCuff.rotation.x = Math.PI / 2;
      wristCuff.position.y = -0.13;

      // Webbed Cream 3-Fingered Shinobi Hand
      const handGroup = new THREE.Group();
      handGroup.position.set(0, -0.15, 0.006);
      const palm = new THREE.Mesh(this._track(new THREE.SphereGeometry(0.028, 10, 8)), creamMat);
      palm.scale.set(1.05, 0.78, 1.18);
      handGroup.add(palm);

      const fingerGeo = this._track(new THREE.CapsuleGeometry(0.0075, 0.032, 4, 6));
      for (const [fx, fz, ry] of [
        [-0.018, 0.016, -0.38],
        [0, 0.024, 0],
        [0.018, 0.016, 0.38],
      ]) {
        const fin = new THREE.Mesh(fingerGeo, creamMat);
        fin.rotation.x = Math.PI * 0.56;
        fin.rotation.z = ry;
        fin.position.set(fx, -0.022, fz);
        handGroup.add(fin);
      }

      elbowPivot.add(fore, armFin, wristCuff, handGroup);
      armPivot.add(upper, elbowPivot);
      this.bodyPivot.add(armPivot);
      armPivot.userData.elbow = elbowPivot;
      return armPivot;
    };
    this.armL = makeArm(1);
    this.armR = makeArm(-1);

    // === CROUCHED FROG LEGS WITH GOLDEN SHURIKEN THIGH CRESTS + WEBBED 2-TOED FEET ===
    const thighStarGeo = this._buildStarCrestGeo(0.036);
    const toeGeo = this._track(new THREE.CapsuleGeometry(0.014, 0.068, 4, 8));

    const makeLeg = (sx) => {
      const hip = new THREE.Group();
      hip.position.set(sx * 0.105, -0.125, -0.01);

      // Sleek Muscular Frog Thigh (wide standing shinobi stance)
      const th = new THREE.Mesh(this._track(new THREE.SphereGeometry(0.058, 12, 10)), blueMat);
      th.scale.set(0.88, 1.65, 1.04);
      th.position.set(sx * 0.012, -0.07, 0.048);
      th.rotation.set(-0.56, 0, sx * 0.12);
      th.castShadow = true;

      // Iconic Golden 4-Pointed Shuriken Crest on outer thigh!
      const star = new THREE.Mesh(thighStarGeo, goldStarMat);
      star.rotation.y = sx * (Math.PI / 2);
      star.position.set(sx * 0.068, -0.075, 0.052);

      // Navy Shin + Knee Spike Fin
      const sh = new THREE.Mesh(this._track(new THREE.CylinderGeometry(0.031, 0.022, 0.21, 10)), navyMat);
      sh.position.set(sx * 0.015, -0.175, 0.018);
      sh.rotation.set(0.46, 0, sx * -0.08);

      const kneeFin = new THREE.Mesh(this._track(new THREE.ConeGeometry(0.018, 0.058, 6)), blueMat);
      kneeFin.position.set(sx * 0.014, -0.115, 0.095);
      kneeFin.rotation.x = 0.72;

      // 2-Toed Webbed Frog Foot!
      const footPivot = new THREE.Group();
      footPivot.position.set(sx * 0.01, -0.265, 0.05);
      const heel = new THREE.Mesh(this._track(new THREE.SphereGeometry(0.029, 8, 8)), navyMat);
      heel.scale.set(1.08, 0.65, 1.24);
      footPivot.add(heel);

      for (const tx of [-0.024, 0.024]) {
        const toe = new THREE.Mesh(toeGeo, blueMat);
        toe.rotation.x = Math.PI * 0.5;
        toe.rotation.z = tx * -5.2;
        toe.position.set(tx, -0.008, 0.058);
        const toeTip = new THREE.Mesh(this._track(new THREE.SphereGeometry(0.015, 8, 6)), creamMat);
        toeTip.position.set(tx * 1.4, -0.008, 0.098);
        footPivot.add(toe, toeTip);
      }

      hip.add(th, star, sh, kneeFin, footPivot);
      this.bodyPivot.add(hip);
      return hip;
    };
    this.legL = makeLeg(1);
    this.legR = makeLeg(-1);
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
    this._hopTimer = 1.15;
  }

  triggerBackflip() {
    this._backflipTimer = 1.3;
  }

  triggerSignatureSkill() {
    this._skillTimer = 1.45;
    this._backflipTimer = Math.max(this._backflipTimer, 1.25);
  }

  reset(ownerPos, ownerYaw = 0) {
    const sinY = Math.sin(ownerYaw);
    const cosY = Math.cos(ownerYaw);
    const ox = -0.78 * cosY + 0.3 * sinY;
    const oz = 0.78 * sinY + 0.3 * cosY;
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
      lobbySideOffset = 0.78,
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
      const localZ = 0.25;
      const wx = ownerPos.x + localX * cosY + localZ * sinY;
      const wz = ownerPos.z - localX * sinY + localZ * cosY;
      const gy = groundHeightFn ? groundHeightFn(wx, wz) : ownerPos.y;
      this.pos.set(wx, gy, wz);
      this.yaw = ownerYaw + 0.22;
    } else {
      const sinY = Math.sin(ownerYaw);
      const cosY = Math.cos(ownerYaw);
      const localX = -0.84;
      const localZ = -0.3;
      const tx = ownerPos.x + localX * cosY + localZ * sinY;
      const tz = ownerPos.z - localX * sinY + localZ * cosY;

      const dx = tx - this.pos.x;
      const dz = tz - this.pos.z;
      const dist = Math.hypot(dx, dz);

      if (dist > (vehicleMounted ? 30 : 14)) {
        this.reset(ownerPos, ownerYaw);
      } else {
        const k = vehicleMounted ? 52 : 36;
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
        this.yaw += diff * (1 - Math.exp(-13 * dt));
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

    const hopArc = this._hopTimer > 0 ? Math.abs(Math.sin((1 - this._hopTimer / 1.15) * Math.PI)) * 0.42 : 0;
    const ninjaBounce = runRatio > 0.08 ? Math.abs(Math.sin(this._walkPhase)) * 0.065 * Math.min(1, runRatio) : 0;

    // Synchronized 360° Shinobi Aerial Backflip!
    let flipArc = 0;
    let flipPitch = 0;
    let flipTuck = 0;
    let flipDip = 0;
    if (this._backflipTimer > 0) {
      const bfT = 1 - this._backflipTimer / 1.3;
      if (bfT < 0.18) {
        flipDip = -0.14 * Math.sin((bfT / 0.18) * Math.PI * 0.5);
      } else if (bfT < 0.82) {
        const u = (bfT - 0.18) / 0.64;
        flipArc = Math.sin(u * Math.PI) * 1.15;
        flipPitch = -u * Math.PI * 2;
        flipTuck = Math.sin(u * Math.PI);
      } else {
        const u2 = (bfT - 0.82) / 0.18;
        flipDip = -0.12 * Math.sin(u2 * Math.PI);
      }
    }

    this.root.position.set(this.pos.x, this.pos.y + hopArc + flipArc + flipDip + ninjaBounce, this.pos.z);

    const spinAng = this._hopTimer > 0 && this._backflipTimer <= 0 ? (1 - this._hopTimer / 1.15) * Math.PI * 2 : 0;
    this.root.rotation.y = this.yaw + spinAng;

    // Signature Skill (Water Shuriken Storm!)
    if (this._skillTimer > 0) {
      const p = 1 - this._skillTimer / 1.45;
      this.thrownShuriken.visible = true;
      this.thrownShuriken.position.set(0, 0.24 + Math.sin(p * Math.PI) * 0.2, 0.34 + p * 2.4);
      this.thrownShuriken.rotation.y = elapsed * 26;
      const sc = 0.6 + Math.sin(p * Math.PI) * 0.9;
      this.thrownShuriken.scale.setScalar(sc);

      this.hydroRing.visible = true;
      const ringScale = 0.65 + p * 3.5;
      this.hydroRing.scale.setScalar(ringScale);
      this.burstWaveMat.opacity = Math.max(0, (1 - p) * 0.78 * this._opacity);
    } else {
      this.thrownShuriken.visible = false;
      this.hydroRing.visible = false;
    }

    // Upright crouched shinobi ninja posture (idle guard / Naruto sprint / aerial flip tuck)
    const idleBreath = Math.sin(elapsed * 2.4) * 0.03;
    const baseStancePitch = runRatio > 0.15 ? 0.28 * Math.min(1, runRatio) : 0.12 + idleBreath;
    this.bodyPivot.rotation.x = this._backflipTimer > 0 ? flipPitch : baseStancePitch;
    this.headGroup.rotation.x = this._backflipTimer > 0 ? -0.32 * flipTuck : -baseStancePitch * 0.85;

    const stride = Math.sin(this._walkPhase) * 0.62 * Math.min(1.2, runRatio);
    if (this._backflipTimer > 0) {
      this.legL.rotation.x = -0.9 * flipTuck;
      this.legR.rotation.x = -0.9 * flipTuck;
    } else {
      this.legL.rotation.x = stride;
      this.legR.rotation.x = -stride;
    }

    // Outward Z rotation (+sx) keeps both arms cleanly outside chest; negative X reaches forward
    const throwArm = this._skillTimer > 0 ? -1.15 * Math.sin((1 - this._skillTimer / 1.45) * Math.PI) : 0;
    if (runRatio > 0.25) {
      // Swept-back Naruto shinobi sprint arms angled outward & back
      this.armL.rotation.set(0.42 + runRatio * 0.48 - stride * 0.25, 0, 0.36);
      this.armR.rotation.set(0.42 + runRatio * 0.48 + stride * 0.25 + throwArm, 0, -0.36);
      if (this.armL.userData.elbow) this.armL.userData.elbow.rotation.x = -0.25;
      if (this.armR.userData.elbow) this.armR.userData.elbow.rotation.x = -0.25;
    } else if (this._backflipTimer > 0) {
      this.armL.rotation.set(-1.15 * flipTuck, 0, 0.44);
      this.armR.rotation.set(-1.15 * flipTuck + throwArm, 0, -0.44);
      if (this.armL.userData.elbow) this.armL.userData.elbow.rotation.x = -0.85;
      if (this.armR.userData.elbow) this.armR.userData.elbow.rotation.x = -0.85;
    } else {
      // Standing shinobi battle stance: both arms & webbed hands clearly poised forward-outward
      this.armL.rotation.set(-0.62 + idleBreath, -0.18, 0.34);
      this.armR.rotation.set(-0.22 - idleBreath + throwArm, 0.22, -0.46);
      if (this.armL.userData.elbow) this.armL.userData.elbow.rotation.x = -0.92;
      if (this.armR.userData.elbow) this.armR.userData.elbow.rotation.x = -0.68;
    }

    // Fluid Tongue Scarf flutter + Spinning Curved Water Shuriken!
    this.scarfTailPivot.rotation.y = Math.sin(elapsed * (5.2 + runRatio * 6.5)) * 0.3;
    this.scarfTailPivot.rotation.x = Math.cos(elapsed * 4.0) * 0.12 + runRatio * 0.18;
    this.shurikenGroup.rotation.z =
      elapsed * (this._backflipTimer > 0 || this._skillTimer > 0 || this._hopTimer > 0 ? 22 : 2.6 + runRatio * 4.5);
  }

  dispose() {
    this.scene.remove(this.root);
    for (const d of this.disposables) d.dispose();
  }
}
