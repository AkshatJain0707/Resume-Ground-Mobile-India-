import * as THREE from 'three';
import { AnimationGraph } from './AnimationGraph.js';
import { Secondary } from './Secondary.js';
import { Terrain } from '../world/Terrain.js';

/**
 * Dr. Akki, the Data Warden (~1.82m tall next-gen tactical clinical operator facing +Z).
 * Built procedurally with layered armor plates, tactical rig, holographic visor,
 * articulated QS-7 / PP-3 weapons, and companion QUERY-BOT drone.
 * Uses only Cylinders, Spheres, Boxes, Torus, Cones, Octahedrons (zero CapsuleGeometry).
 */
export class PlayerAnim {
  constructor(scene, physics = null) {
    this.scene = scene;
    this.physics = physics;
    this.disposables = [];

    this.root = new THREE.Group();
    this.pelvisGroup = new THREE.Group();
    this.torsoGroup = new THREE.Group();
    this.headGroup = new THREE.Group();

    this.pelvisGroup.position.y = 0.84;
    this.root.add(this.pelvisGroup);
    this.pelvisGroup.add(this.torsoGroup);

    this.graph = new AnimationGraph();
    this.secondary = new Secondary();

    this.meleeSwing = 0;
    this.fireImpulse = 0;
    this.reloadProgress = 0;
    this.flinchPitch = 0;
    this.flinchRoll = 0;
    this.emoteId = null;
    this.emoteTimer = 0;
    this.emoteDuration = 2.0;
    this.fidgetId = null;
    this.fidgetTimer = 0;
    this.fidgetCooldown = 6.0;
    this._prevYaw = 0;

    this._ragdollBodies = [];
    this._ragdollActive = false;
    this._opacity = 1.0;

    this._buildCharacter();
    scene.add(this.root);
    scene.add(this.droneGroup);
  }

  _trackGeo(g) {
    this.disposables.push(g);
    return g;
  }

  _addRimShader(mat, rimColorHex = 0x22e6ff, intensity = 0.38) {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uRimColor = { value: new THREE.Color(rimColorHex) };
      shader.uniforms.uRimPower = { value: intensity };
      shader.fragmentShader =
        `uniform vec3 uRimColor;\nuniform float uRimPower;\n` + shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `vec3 viewDirRim = normalize(vViewPosition);
         float rimTerm = pow(1.0 - max(dot(normalize(normal), viewDirRim), 0.0), 3.2);
         gl_FragColor.rgb += uRimColor * rimTerm * uRimPower;
         #include <dithering_fragment>`
      );
    };
    return mat;
  }

  _buildCharacter() {
    // High-contrast PBR material palette (>= 0.25 roughness delta between cloth, armor, and brushed titanium)
    this.coatMat = this._addRimShader(
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.62, metalness: 0.06 }),
      0x22e6ff,
      0.28
    );
    this.navyMat = this._addRimShader(
      new THREE.MeshStandardMaterial({ color: 0x0f1a30, roughness: 0.78, metalness: 0.08 }),
      0x22e6ff,
      0.22
    );
    this.armorMat = this._addRimShader(
      new THREE.MeshStandardMaterial({ color: 0x162136, roughness: 0.34, metalness: 0.68 }),
      0x38bdf8,
      0.34
    );
    this.titaniumMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.22,
      metalness: 0.88,
    });
    this.darkMat = new THREE.MeshStandardMaterial({
      color: 0x0b1220,
      roughness: 0.38,
      metalness: 0.62,
    });
    this.skinMat = new THREE.MeshStandardMaterial({ color: 0xa46c48, roughness: 0.54, metalness: 0.03 });
    this.hairMat = new THREE.MeshStandardMaterial({ color: 0x10131e, roughness: 0.84, metalness: 0.05 });

    this.visorShellMat = new THREE.MeshPhysicalMaterial({
      color: 0x0b1526,
      roughness: 0.1,
      metalness: 0.45,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    });
    this.visorMat = new THREE.MeshStandardMaterial({
      color: 0x22e6ff,
      emissive: 0x22e6ff,
      emissiveIntensity: 2.4,
      roughness: 0.12,
    });
    this.antennaMat = new THREE.MeshStandardMaterial({
      color: 0xff3df0,
      emissive: 0xff3df0,
      emissiveIntensity: 2.2,
      roughness: 0.18,
    });
    this.bootMat = new THREE.MeshStandardMaterial({
      color: 0xff3df0,
      emissive: 0xff3df0,
      emissiveIntensity: 2.0,
      roughness: 0.18,
    });

    this.fadeMats = [
      this.coatMat,
      this.navyMat,
      this.armorMat,
      this.titaniumMat,
      this.darkMat,
      this.skinMat,
      this.hairMat,
      this.visorShellMat,
      this.visorMat,
      this.antennaMat,
      this.bootMat,
    ];
    this.disposables.push(...this.fadeMats);

    // === PELVIS & UTILITY BELT ===
    const pelvisCore = new THREE.Mesh(this._trackGeo(new THREE.CylinderGeometry(0.185, 0.17, 0.15, 14)), this.navyMat);
    pelvisCore.position.y = 0.02;
    pelvisCore.castShadow = true;
    this.pelvisGroup.add(pelvisCore);

    const belt = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.4, 0.075, 0.29)), this.darkMat);
    belt.position.set(0, 0.06, 0);
    belt.castShadow = true;
    const buckle = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.09, 0.065, 0.035)), this.titaniumMat);
    buckle.position.set(0, 0.06, 0.155);
    const buckleLed = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.045, 0.022, 0.015)), this.visorMat);
    buckleLed.position.set(0, 0.06, 0.172);
    this.pelvisGroup.add(belt, buckle, buckleLed);

    for (const px of [-0.21, 0.21]) {
      const pouch = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.065, 0.11, 0.13)), this.armorMat);
      pouch.position.set(px, 0.03, 0.04);
      pouch.castShadow = true;
      this.pelvisGroup.add(pouch);
    }

    // Articulated Coat Tails (Left & Right panels driven by 60Hz Secondary Verlet solver)
    this.coatTailLeft = new THREE.Group();
    this.coatTailLeft.position.set(0.115, 0.04, -0.02);
    const tailLMesh = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.21, 0.39, 0.25)), this.coatMat);
    tailLMesh.position.y = -0.195;
    tailLMesh.castShadow = true;
    const hemL = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.22, 0.032, 0.26)), this.antennaMat);
    hemL.position.y = -0.38;
    const tailLStripe = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.022, 0.32, 0.02)), this.visorMat);
    tailLStripe.position.set(0.105, -0.18, 0.06);
    this.coatTailLeft.add(tailLMesh, hemL, tailLStripe);

    this.coatTailRight = new THREE.Group();
    this.coatTailRight.position.set(-0.115, 0.04, -0.02);
    const tailRMesh = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.21, 0.39, 0.25)), this.coatMat);
    tailRMesh.position.y = -0.195;
    tailRMesh.castShadow = true;
    const hemR = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.22, 0.032, 0.26)), this.antennaMat);
    hemR.position.y = -0.38;
    const tailRStripe = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.022, 0.32, 0.02)), this.visorMat);
    tailRStripe.position.set(-0.105, -0.18, 0.06);
    this.coatTailRight.add(tailRMesh, hemR, tailRStripe);
    this.pelvisGroup.add(this.coatTailLeft, this.coatTailRight);

    // === UPPER TORSO + BALLISTIC CLINICAL RIG ===
    const waist = new THREE.Mesh(this._trackGeo(new THREE.CylinderGeometry(0.195, 0.175, 0.22, 14)), this.coatMat);
    waist.position.y = 0.17;
    waist.scale.set(1.08, 1, 0.78);
    waist.castShadow = true;

    const chest = new THREE.Mesh(this._trackGeo(new THREE.CylinderGeometry(0.235, 0.195, 0.34, 14)), this.coatMat);
    chest.position.y = 0.41;
    chest.scale.set(1.14, 1, 0.8);
    chest.castShadow = true;
    this.torsoGroup.add(waist, chest);

    // Tactical armor chest rig & clavicle straps
    const rigFront = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.32, 0.26, 0.065)), this.armorMat);
    rigFront.position.set(0, 0.4, 0.165);
    rigFront.castShadow = true;
    const rigUpperPlate = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.28, 0.11, 0.04)), this.titaniumMat);
    rigUpperPlate.position.set(0, 0.46, 0.19);
    rigUpperPlate.rotation.x = -0.16;

    const frontOpen = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.12, 0.48, 0.03)), this.navyMat);
    frontOpen.position.set(0, 0.28, 0.175);
    const zip = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.018, 0.5, 0.018)), this.antennaMat);
    zip.position.set(0, 0.28, 0.196);
    const badge = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.088, 0.048, 0.02)), this.visorMat);
    badge.position.set(0.09, 0.46, 0.212);
    this.torsoGroup.add(rigFront, rigUpperPlate, frontOpen, zip, badge);

    // Sculpted Lab Coat High Collar / Lapels
    for (const side of [-1, 1]) {
      const lapel = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.065, 0.22, 0.055)), this.coatMat);
      lapel.position.set(side * 0.115, 0.52, 0.13);
      lapel.rotation.set(-0.22, 0, side * -0.25);
      const collarTrim = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.02, 0.18, 0.02)), this.visorMat);
      collarTrim.position.set(side * 0.135, 0.54, 0.09);
      collarTrim.rotation.set(-0.18, 0, side * -0.18);
      this.torsoGroup.add(lapel, collarTrim);
    }
    const backCollar = new THREE.Mesh(this._trackGeo(new THREE.CylinderGeometry(0.14, 0.155, 0.11, 12, 1, false, Math.PI * 0.65, Math.PI * 0.7)), this.coatMat);
    backCollar.position.set(0, 0.59, -0.02);
    this.torsoGroup.add(backCollar);

    // Tactical Data Backpack (-Z) + Twin Thruster Pods + Articulated Antenna
    const pack = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.28, 0.36, 0.15)), this.armorMat);
    pack.position.set(0, 0.34, -0.21);
    pack.castShadow = true;
    const packSpine = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.12, 0.4, 0.06)), this.titaniumMat);
    packSpine.position.set(0, 0.34, -0.27);
    const packBar = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.18, 0.036, 0.02)), this.visorMat);
    packBar.position.set(0, 0.4, -0.305);
    const packCore = new THREE.Mesh(this._trackGeo(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 12)), this.antennaMat);
    packCore.rotation.x = Math.PI / 2;
    packCore.position.set(0, 0.25, -0.295);
    this.torsoGroup.add(pack, packSpine, packBar, packCore);

    this.antennaPivot = new THREE.Group();
    this.antennaPivot.position.set(-0.1, 0.52, -0.23);
    const antBase = new THREE.Mesh(this._trackGeo(new THREE.CylinderGeometry(0.024, 0.03, 0.05, 8)), this.titaniumMat);
    antBase.position.y = 0.02;
    const antShaft = new THREE.Mesh(this._trackGeo(new THREE.CylinderGeometry(0.008, 0.012, 0.34, 8)), this.darkMat);
    antShaft.position.y = 0.19;
    const antBead = new THREE.Mesh(this._trackGeo(new THREE.SphereGeometry(0.032, 10, 8)), this.antennaMat);
    antBead.position.y = 0.37;
    this.antennaPivot.add(antBase, antShaft, antBead);
    this.torsoGroup.add(this.antennaPivot);

    // === HEAD + WRAPPED HOLOGRAPHIC VISOR + HAIR ===
    const neck = new THREE.Mesh(this._trackGeo(new THREE.CylinderGeometry(0.068, 0.078, 0.12, 10)), this.skinMat);
    neck.position.set(0, 0.61, 0);
    this.torsoGroup.add(neck);

    this.headGroup.position.set(0, 0.74, 0);
    this.torsoGroup.add(this.headGroup);

    const head = new THREE.Mesh(this._trackGeo(new THREE.SphereGeometry(0.175, 18, 16)), this.skinMat);
    head.scale.set(0.92, 1.04, 0.96);
    head.castShadow = true;
    this.headGroup.add(head);

    // Sculpted modern tactical hair crown + front sweep
    this.hairGroup = new THREE.Group();
    const hairTop = new THREE.Mesh(
      this._trackGeo(new THREE.SphereGeometry(0.186, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56)),
      this.hairMat
    );
    hairTop.position.set(0, 0.028, -0.02);
    hairTop.rotation.x = -0.24;
    hairTop.scale.set(0.95, 1.04, 1.0);
    const hairFringe = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.24, 0.065, 0.12)), this.hairMat);
    hairFringe.position.set(0.01, 0.125, 0.095);
    hairFringe.rotation.set(0.28, 0.12, -0.1);
    this.hairGroup.add(hairTop, hairFringe);
    this.headGroup.add(this.hairGroup);

    // Sleek wrapped HUD visor housing + luminous cyan lens + side comms headset
    const visorFrame = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.31, 0.085, 0.13)), this.visorShellMat);
    visorFrame.position.set(0, 0.018, 0.115);
    const visorLens = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.275, 0.048, 0.04)), this.visorMat);
    visorLens.position.set(0, 0.018, 0.168);
    const visorBridge = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.05, 0.06, 0.025)), this.titaniumMat);
    visorBridge.position.set(0, 0.018, 0.184);
    this.headGroup.add(visorFrame, visorLens, visorBridge);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(this._trackGeo(new THREE.SphereGeometry(0.032, 8, 8)), this.skinMat);
      ear.scale.set(0.55, 1.05, 0.75);
      ear.position.set(side * 0.165, -0.015, -0.005);

      const comms = new THREE.Mesh(this._trackGeo(new THREE.CylinderGeometry(0.042, 0.042, 0.032, 10)), this.armorMat);
      comms.rotation.z = Math.PI / 2;
      comms.position.set(side * 0.172, 0.018, 0.01);

      const commsRing = new THREE.Mesh(this._trackGeo(new THREE.CylinderGeometry(0.026, 0.026, 0.036, 10)), this.visorMat);
      commsRing.rotation.z = Math.PI / 2;
      commsRing.position.set(side * 0.172, 0.018, 0.01);
      this.headGroup.add(ear, comms, commsRing);
    }

    // === ARTICULATED 2-BONE ARMS WITH PAULDRONS & BRACERS ===
    const upperArmGeo = this._trackGeo(new THREE.CylinderGeometry(0.06, 0.052, 0.24, 10));
    const forearmGeo = this._trackGeo(new THREE.CylinderGeometry(0.05, 0.042, 0.22, 10));
    const handGeo = this._trackGeo(new THREE.BoxGeometry(0.072, 0.088, 0.072));
    const pauldronGeo = this._trackGeo(new THREE.BoxGeometry(0.145, 0.11, 0.165));
    const bracerGeo = this._trackGeo(new THREE.BoxGeometry(0.11, 0.15, 0.11));

    // Left arm (+X) with tactical wrist tablet
    this.leftArm = new THREE.Group();
    this.leftArm.position.set(0.285, 0.49, 0);
    const lPauldron = new THREE.Mesh(pauldronGeo, this.titaniumMat);
    lPauldron.position.set(0.02, -0.02, 0);
    lPauldron.rotation.z = -0.18;
    lPauldron.castShadow = true;
    const lPauldronTrim = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.15, 0.02, 0.12)), this.visorMat);
    lPauldronTrim.position.set(0.022, -0.055, 0);
    lPauldronTrim.rotation.z = -0.18;

    const lUpper = new THREE.Mesh(upperArmGeo, this.coatMat);
    lUpper.position.y = -0.12;
    lUpper.castShadow = true;
    this.leftForearm = new THREE.Group();
    this.leftForearm.position.y = -0.24;
    const lFore = new THREE.Mesh(forearmGeo, this.coatMat);
    lFore.position.y = -0.11;
    lFore.castShadow = true;
    const lBracer = new THREE.Mesh(bracerGeo, this.armorMat);
    lBracer.position.y = -0.13;
    const lHand = new THREE.Mesh(handGeo, this.darkMat);
    lHand.position.y = -0.235;

    this.tabletGroup = new THREE.Group();
    this.tabletGroup.position.set(0.068, -0.13, 0.04);
    const tablet = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.032, 0.21, 0.145)), this.armorMat);
    const tabletGlow = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.038, 0.17, 0.11)), this.visorMat);
    this.tabletGroup.add(tablet, tabletGlow);

    this.leftForearm.add(lFore, lBracer, lHand, this.tabletGroup);
    this.leftArm.add(lPauldron, lPauldronTrim, lUpper, this.leftForearm);
    this.torsoGroup.add(this.leftArm);

    // Right arm (-X) holding next-gen QS-7 / PP-3
    this.rightArm = new THREE.Group();
    this.rightArm.position.set(-0.285, 0.49, 0);
    const rPauldron = new THREE.Mesh(pauldronGeo, this.titaniumMat);
    rPauldron.position.set(-0.02, -0.02, 0);
    rPauldron.rotation.z = 0.18;
    rPauldron.castShadow = true;
    const rPauldronTrim = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.15, 0.02, 0.12)), this.antennaMat);
    rPauldronTrim.position.set(-0.022, -0.055, 0);
    rPauldronTrim.rotation.z = 0.18;

    const rUpper = new THREE.Mesh(upperArmGeo, this.coatMat);
    rUpper.position.y = -0.12;
    rUpper.castShadow = true;
    this.rightForearm = new THREE.Group();
    this.rightForearm.position.y = -0.24;
    const rFore = new THREE.Mesh(forearmGeo, this.coatMat);
    rFore.position.y = -0.11;
    rFore.castShadow = true;
    const rBracer = new THREE.Mesh(bracerGeo, this.armorMat);
    rBracer.position.y = -0.13;
    const rHand = new THREE.Mesh(handGeo, this.darkMat);
    rHand.position.y = -0.235;

    // === HIGH-DETAIL QS-7 PULSE RIFLE & PP-3 SIDEARM ===
    this.weaponHolder = new THREE.Group();
    this.weaponHolder.position.set(0, -0.23, 0.16);

    this.rifleMesh = new THREE.Group();
    const rReceiver = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.068, 0.115, 0.44)), this.armorMat);
    const rShroud = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.058, 0.088, 0.28)), this.titaniumMat);
    rShroud.position.set(0, 0.012, 0.34);
    const rStock = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.054, 0.12, 0.22)), this.darkMat);
    rStock.position.set(0, -0.01, -0.28);
    const rBarrel = new THREE.Mesh(this._trackGeo(new THREE.CylinderGeometry(0.018, 0.022, 0.24, 10)), this.titaniumMat);
    rBarrel.rotation.x = Math.PI / 2;
    rBarrel.position.set(0, 0.015, 0.56);
    const rMuzzle = new THREE.Mesh(this._trackGeo(new THREE.CylinderGeometry(0.028, 0.025, 0.07, 10)), this.darkMat);
    rMuzzle.rotation.x = Math.PI / 2;
    rMuzzle.position.set(0, 0.015, 0.67);
    const rMag = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.044, 0.16, 0.078)), this.darkMat);
    rMag.position.set(0, -0.11, 0.09);
    rMag.rotation.x = 0.24;
    const rForegrip = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.04, 0.1, 0.046)), this.darkMat);
    rForegrip.position.set(0, -0.075, 0.32);
    rForegrip.rotation.x = -0.22;
    const rGrip = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.046, 0.11, 0.052)), this.darkMat);
    rGrip.position.set(0, -0.09, -0.09);
    rGrip.rotation.x = -0.35;
    const rOpticMount = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.048, 0.055, 0.11)), this.darkMat);
    rOpticMount.position.set(0, 0.085, 0.02);
    const rOpticLens = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.036, 0.036, 0.016)), this.visorMat);
    rOpticLens.position.set(0, 0.088, 0.075);
    const rCore = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.074, 0.024, 0.36)), this.visorMat);
    rCore.position.set(0, 0.028, 0.16);
    const rMagGlow = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.048, 0.08, 0.02)), this.antennaMat);
    rMagGlow.position.set(0, -0.115, 0.11);
    rMagGlow.rotation.x = 0.24;

    this.rifleMesh.add(
      rReceiver,
      rShroud,
      rStock,
      rBarrel,
      rMuzzle,
      rMag,
      rForegrip,
      rGrip,
      rOpticMount,
      rOpticLens,
      rCore,
      rMagGlow
    );
    this.rifleMesh.position.z = 0.12;

    this.pistolMesh = new THREE.Group();
    const pSlide = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.048, 0.068, 0.27)), this.titaniumMat);
    pSlide.position.set(0, 0.02, 0.03);
    const pFrame = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.044, 0.042, 0.24)), this.armorMat);
    pFrame.position.set(0, -0.015, 0.02);
    const pGrip = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.042, 0.115, 0.056)), this.darkMat);
    pGrip.position.set(0, -0.075, -0.055);
    pGrip.rotation.x = -0.28;
    const pStrip = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.052, 0.018, 0.18)), this.antennaMat);
    pStrip.position.set(0, 0.024, 0.04);
    this.pistolMesh.add(pSlide, pFrame, pGrip, pStrip);
    this.pistolMesh.visible = false;

    this.weaponHolder.add(this.rifleMesh, this.pistolMesh);
    this.rightForearm.add(rFore, rBracer, rHand, this.weaponHolder);
    this.rightArm.add(rPauldron, rPauldronTrim, rUpper, this.rightForearm);
    this.torsoGroup.add(this.rightArm);

    // === ARTICULATED 2-BONE LEGS WITH HOLSTER, KNEE PADS & HOVER-BOOTS ===
    const thighGeo = this._trackGeo(new THREE.CylinderGeometry(0.084, 0.07, 0.38, 12));
    const shinGeo = this._trackGeo(new THREE.CylinderGeometry(0.068, 0.056, 0.36, 12));
    const kneePadGeo = this._trackGeo(new THREE.BoxGeometry(0.115, 0.11, 0.08));
    const shinGuardGeo = this._trackGeo(new THREE.BoxGeometry(0.095, 0.22, 0.065));
    const bootGeo = this._trackGeo(new THREE.BoxGeometry(0.145, 0.12, 0.25));
    const toeCapGeo = this._trackGeo(new THREE.BoxGeometry(0.138, 0.075, 0.1));
    const soleGeo = this._trackGeo(new THREE.BoxGeometry(0.152, 0.032, 0.265));

    const makeLeg = (x, isRightSide) => {
      const hip = new THREE.Group();
      hip.position.set(x, -0.06, 0);
      const thigh = new THREE.Mesh(thighGeo, this.navyMat);
      thigh.position.y = -0.19;
      thigh.castShadow = true;

      if (isRightSide) {
        // Right thigh tactical holster + strap
        const strap = new THREE.Mesh(this._trackGeo(new THREE.CylinderGeometry(0.084, 0.082, 0.04, 12)), this.darkMat);
        strap.position.y = -0.17;
        const holster = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.06, 0.15, 0.1)), this.armorMat);
        holster.position.set(-0.085, -0.17, 0.01);
        hip.add(strap, holster);
      }

      const knee = new THREE.Group();
      knee.position.y = -0.38;
      const kneePad = new THREE.Mesh(kneePadGeo, this.titaniumMat);
      kneePad.position.set(0, -0.01, 0.058);
      kneePad.castShadow = true;

      const shin = new THREE.Mesh(shinGeo, this.navyMat);
      shin.position.y = -0.18;
      shin.castShadow = true;

      const shinGuard = new THREE.Mesh(shinGuardGeo, this.armorMat);
      shinGuard.position.set(0, -0.17, 0.045);

      const boot = new THREE.Mesh(bootGeo, this.darkMat);
      boot.position.set(0, -0.34, 0.03);
      boot.castShadow = true;

      const toe = new THREE.Mesh(toeCapGeo, this.armorMat);
      toe.position.set(0, -0.36, 0.13);

      const sole = new THREE.Mesh(soleGeo, this.bootMat);
      sole.position.set(0, -0.405, 0.04);

      knee.add(kneePad, shin, shinGuard, boot, toe, sole);
      hip.add(thigh, knee);
      return { hip, knee };
    };

    const lLeg = makeLeg(0.125, false);
    const rLeg = makeLeg(-0.125, true);
    this.leftLeg = lLeg.hip;
    this.leftKnee = lLeg.knee;
    this.rightLeg = rLeg.hip;
    this.rightKnee = rLeg.knee;
    this.pelvisGroup.add(this.leftLeg, this.rightLeg);

    // === WORLD-SPACE CRITICALLY DAMPED QUERY-BOT COMPANION DRONE ===
    this.droneGroup = new THREE.Group();
    this.droneMesh = new THREE.Group();
    const droneCore = new THREE.Mesh(this._trackGeo(new THREE.OctahedronGeometry(0.115, 1)), this.armorMat);
    const droneEye = new THREE.Mesh(this._trackGeo(new THREE.SphereGeometry(0.052, 10, 10)), this.visorMat);
    droneEye.position.z = 0.095;
    const droneRing = new THREE.Mesh(this._trackGeo(new THREE.TorusGeometry(0.175, 0.016, 8, 24)), this.antennaMat);
    droneRing.rotation.x = Math.PI / 2;
    const droneFinL = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.08, 0.022, 0.14)), this.titaniumMat);
    droneFinL.position.set(0.15, 0.04, -0.02);
    droneFinL.rotation.z = 0.35;
    const droneFinR = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.08, 0.022, 0.14)), this.titaniumMat);
    droneFinR.position.set(-0.15, 0.04, -0.02);
    droneFinR.rotation.z = -0.35;
    this.droneMesh.add(droneCore, droneEye, droneRing, droneFinL, droneFinR);
    this.droneGroup.add(this.droneMesh);
  }

  applyColors({ coatColor, visorColor, antennaColor, bootColor }) {
    if (coatColor) this.coatMat.color.set(coatColor);
    if (visorColor) {
      this.visorMat.color.set(visorColor);
      this.visorMat.emissive.set(visorColor);
    }
    if (antennaColor) {
      this.antennaMat.color.set(antennaColor);
      this.antennaMat.emissive.set(antennaColor);
    }
    if (bootColor) {
      this.bootMat.color.set(bootColor);
      this.bootMat.emissive.set(bootColor);
    }
  }

  setOpacity(alpha) {
    if (Math.abs(this._opacity - alpha) < 0.02) return;
    this._opacity = alpha;
    const isTrans = alpha < 0.98;
    for (const m of this.fadeMats) {
      m.transparent = isTrans;
      m.opacity = alpha;
    }
  }

  triggerMelee() {
    this.meleeSwing = 1.0;
  }

  triggerFireImpulse() {
    this.fireImpulse = 1.0;
  }

  triggerHitFlinch(dirSign = 1) {
    this.flinchPitch = -0.28;
    this.flinchRoll = 0.22 * dirSign;
  }

  triggerEmote(id) {
    this.emoteId = id;
    this.emoteTimer = this.emoteDuration;
  }

  triggerFidget(id) {
    this.fidgetId = id;
    this.fidgetTimer = 1.8;
  }

  setWeaponSlot(slotIdx) {
    this.rifleMesh.visible = slotIdx === 0;
    this.pistolMesh.visible = slotIdx === 1;
  }

  getMuzzleWorldPos(out) {
    const active = this.rifleMesh.visible ? this.rifleMesh : this.pistolMesh;
    active.updateMatrixWorld(true);
    return out.set(0, 0.015, this.rifleMesh.visible ? 0.72 : 0.28).applyMatrix4(active.matrixWorld);
  }

  triggerRagdoll() {
    if (!this.physics || this._ragdollActive) return;
    this._ragdollActive = true;
    this.root.visible = false;

    const RAPIER = this.physics.RAPIER;
    const p = this.root.position;
    const parts = [
      { size: [0.22, 0.28, 0.16], off: [0, 1.15, 0], mat: this.coatMat },
      { size: [0.18, 0.18, 0.18], off: [0, 1.62, 0], mat: this.skinMat },
      { size: [0.06, 0.24, 0.06], off: [0.3, 1.15, 0], mat: this.coatMat },
      { size: [0.06, 0.24, 0.06], off: [-0.3, 1.15, 0], mat: this.coatMat },
      { size: [0.075, 0.32, 0.075], off: [0.12, 0.45, 0], mat: this.navyMat },
      { size: [0.075, 0.32, 0.075], off: [-0.12, 0.45, 0], mat: this.navyMat },
    ];

    for (const part of parts) {
      const geo = new THREE.BoxGeometry(part.size[0] * 2, part.size[1] * 2, part.size[2] * 2);
      const mesh = new THREE.Mesh(geo, part.mat);
      const body = this.physics.world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(p.x + part.off[0], p.y + part.off[1], p.z + part.off[2])
          .setLinvel((Math.random() - 0.5) * 4, 2.5, (Math.random() - 0.5) * 4)
          .setAngvel({ x: (Math.random() - 0.5) * 8, y: (Math.random() - 0.5) * 8, z: (Math.random() - 0.5) * 8 })
      );
      this.physics.world.createCollider(RAPIER.ColliderDesc.cuboid(part.size[0], part.size[1], part.size[2]), body);
      this.scene.add(mesh);
      this._ragdollBodies.push({ body, mesh, geo });
    }
  }

  clearRagdoll() {
    this._ragdollActive = false;
    this.root.visible = true;
    for (const r of this._ragdollBodies) {
      this.scene.remove(r.mesh);
      r.geo.dispose();
      if (this.physics) this.physics.world.removeRigidBody(r.body);
    }
    this._ragdollBodies = [];
  }

  update(dt, elapsed, ctrl, opts = {}) {
    if (this._ragdollActive) {
      for (const r of this._ragdollBodies) {
        const t = r.body.translation();
        const q = r.body.rotation();
        r.mesh.position.set(t.x, t.y, t.z);
        r.mesh.quaternion.set(q.x, q.y, q.z, q.w);
      }
      return;
    }

    const {
      lobbyMode = false,
      lobbyRoam = false,
      dropMode = null,
      diveFactor = 0,
      chuteSwing = 0,
      aimPitch = 0,
      reloadRatio = 0,
      isFiring = false,
      vehicleMounted = false,
    } = opts;

    if (this.meleeSwing > 0) this.meleeSwing = Math.max(0, this.meleeSwing - dt * 3.5);
    if (this.fireImpulse > 0) this.fireImpulse = Math.max(0, this.fireImpulse - dt * 10);
    this.flinchPitch *= Math.exp(-12 * dt);
    this.flinchRoll *= Math.exp(-12 * dt);

    if (this.emoteTimer > 0) {
      this.emoteTimer = Math.max(0, this.emoteTimer - dt);
      if (this.emoteTimer <= 0) this.emoteId = null;
    }

    if (lobbyMode) {
      if (this.fidgetTimer > 0) {
        this.fidgetTimer = Math.max(0, this.fidgetTimer - dt);
        if (this.fidgetTimer <= 0) this.fidgetId = null;
      } else {
        this.fidgetCooldown -= dt;
        if (this.fidgetCooldown <= 0) {
          const choices = ['visor', 'tablet', 'inspect'];
          this.triggerFidget(choices[Math.floor(Math.random() * choices.length)]);
          this.fidgetCooldown = 7 + Math.random() * 5;
        }
      }
    }

    let mode = 'ground';
    if (lobbyMode) mode = 'lobby';
    else if (dropMode === 'freefall') mode = 'freefall';
    else if (dropMode === 'parachute') mode = 'parachute';
    else if (vehicleMounted) mode = 'vehicle';
    else if (ctrl?.sliding) mode = 'slide';
    else if (ctrl?.vaulting) mode = 'vault';
    else if (ctrl?.prone) mode = 'prone';
    else if (ctrl?.crouching) mode = 'crouch';

    let footDeltaL = 0;
    let footDeltaR = 0;
    if (!lobbyRoam && mode === 'ground' && ctrl && ctrl.grounded && ctrl.speedRatio < 0.35) {
      const cy = Terrain.getHeightAt(ctrl.pos.x, ctrl.pos.z);
      const lx = ctrl.pos.x + Math.cos(ctrl.yaw) * 0.16;
      const lz = ctrl.pos.z - Math.sin(ctrl.yaw) * 0.16;
      const rx = ctrl.pos.x - Math.cos(ctrl.yaw) * 0.16;
      const rz = ctrl.pos.z + Math.sin(ctrl.yaw) * 0.16;
      footDeltaL = Terrain.getHeightAt(lx, lz) - cy;
      footDeltaR = Terrain.getHeightAt(rx, rz) - cy;
    }

    const curYaw = ctrl ? ctrl.yaw : this.root.rotation.y;
    let dYaw = curYaw - this._prevYaw;
    while (dYaw > Math.PI) dYaw -= Math.PI * 2;
    while (dYaw < -Math.PI) dYaw += Math.PI * 2;
    this._prevYaw = curYaw;
    const turnRate = dt > 0.0001 ? THREE.MathUtils.clamp(dYaw / dt, -6, 6) : 0;

    const pose = this.graph.evaluate(dt, elapsed, {
      mode,
      speedRatio: ctrl ? ctrl.speedRatio : 0,
      walkPhase: ctrl ? ctrl.walkPhase : 0,
      isAiming: ctrl ? ctrl.isAiming : false,
      isFiring,
      aimPitch,
      turnLean: turnRate * 0.12 + (ctrl?.peekOffset || 0) * 1.4,
      diveFactor,
      chuteSwing,
      meleeAmt: this.meleeSwing,
      fireImpulse: this.fireImpulse,
      reloadProgress: reloadRatio,
      flinchPitch: this.flinchPitch,
      flinchRoll: this.flinchRoll,
      fidgetId: this.fidgetId,
      fidgetT: this.fidgetTimer > 0 ? 1 - this.fidgetTimer / 1.8 : 0,
      emoteId: this.emoteId,
      emoteT: this.emoteTimer > 0 ? 1 - this.emoteTimer / this.emoteDuration : 0,
      footDeltaL,
      footDeltaR,
    });

    this.pelvisGroup.position.y = 0.84 + pose.bodyY;
    this.pelvisGroup.rotation.set(pose.pelvisPitch, 0, pose.pelvisRoll);
    this.torsoGroup.rotation.set(pose.torsoPitch, pose.torsoYaw, 0);
    this.headGroup.rotation.set(pose.headPitch, pose.headYaw, 0);

    this.leftArm.rotation.set(pose.lArmX, pose.lArmY, pose.lArmZ);
    this.leftForearm.rotation.x = pose.lForearmX;
    this.rightArm.rotation.set(pose.rArmX, pose.rArmY, pose.rArmZ);
    this.rightForearm.rotation.x = pose.rForearmX;

    this.leftLeg.rotation.set(pose.lLegX, 0, pose.lLegZ);
    this.leftKnee.rotation.x = pose.lKneeX;
    this.rightLeg.rotation.set(pose.rLegX, 0, pose.rLegZ);
    this.rightKnee.rotation.x = pose.rKneeX;

    this.weaponHolder.position.z = 0.16 + pose.weaponKickZ;
    this.weaponHolder.rotation.x = pose.weaponKickPitch;

    this.secondary.update(
      dt,
      elapsed,
      this.root.position,
      this.root.rotation.y,
      mode === 'freefall',
      ctrl ? ctrl.speedRatio : 0,
      turnRate,
      ctrl ? ctrl.vel.y : 0
    );

    this.coatTailLeft.rotation.set(this.secondary.coatL.val, 0, this.secondary.coatL.roll);
    this.coatTailRight.rotation.set(this.secondary.coatR.val, 0, this.secondary.coatR.roll);
    this.antennaPivot.rotation.set(this.secondary.antenna.pitch, 0, this.secondary.antenna.roll);
    this.hairGroup.rotation.x = this.secondary.hair.val;
    this.tabletGroup.rotation.z = this.secondary.tablet.val;

    this.droneGroup.position.copy(this.secondary.dronePos);
    this.droneMesh.rotation.y = elapsed * 2.2;
    this.droneMesh.rotation.z = Math.sin(elapsed * 2.1) * 0.16;
  }

  dispose() {
    this.clearRagdoll();
    this.scene.remove(this.root);
    this.scene.remove(this.droneGroup);
    for (const d of this.disposables) d.dispose();
  }
}
