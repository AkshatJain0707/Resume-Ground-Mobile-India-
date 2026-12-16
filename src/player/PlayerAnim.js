import * as THREE from 'three';
import { AnimationGraph } from './AnimationGraph.js';
import { Secondary } from './Secondary.js';
import { Terrain } from '../world/Terrain.js';
import { getCharacterConfig } from './Characters.config.js';
import { getCharacterTextures } from './CharacterTextures.js';
import { PuppyCompanion } from './PuppyCompanion.js';
import { PikachuCompanion } from './PikachuCompanion.js';
import { CharizardCompanion } from './CharizardCompanion.js';
import { GreninjaCompanion } from './GreninjaCompanion.js';

/**
 * Next-Gen BGMI-Caliber Procedural Tactical Operators (~1.82m tall facing +Z).
 * Supports 4 distinct operators:
 * - Dr. Akki (Field Researcher: distressed lab trench coat, forehead goggles, bearded face,
 *   Molle vest + ID badge, rolled sleeves + wrist gadget, camo cargo pants, cryo-tube pack)
 * - Aria "Nova" Sen (Girl K-9 Recon Operator + Small Puppy "Pixel")
 * - Maya "Volt" Sato (Girl Volt Chemist Operator + Pikachu!)
 * - Cmdr. Vikram (Heavy Exo-Enforcer + AEGIS-MINI Shield Pod)
 */
export class PlayerAnim {
  constructor(scene, physics = null, characterId = 'akki', opts = {}) {
    this.scene = scene;
    this.physics = physics;
    this.characterId = characterId;
    this.charCfg = getCharacterConfig(characterId);
    this.withCompanion = opts.withCompanion !== false;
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
    this._smoothPelvisY = 0.89;

    this._ragdollBodies = [];
    this._ragdollActive = false;
    this._opacity = 1.0;
    this._weaponSlot = 0;

    this.droneGroup = new THREE.Group();
    this.puppy = null;
    this.pikachu = null;
    this.charizard = null;
    this.greninja = null;

    this._buildCharacter();
    scene.add(this.root);
    scene.add(this.droneGroup);
  }

  _trackGeo(g) {
    this.disposables.push(g);
    return g;
  }

  _makeBevelBox(w, h, d, bevel = 0.01) {
    const bw = Math.max(0.01, w - bevel * 2);
    const bh = Math.max(0.01, h - bevel * 2);
    const bd = Math.max(0.006, d - bevel * 2);
    const hw = bw * 0.5;
    const hh = bh * 0.5;
    const r = Math.min(bevel * 0.85, hw * 0.45, hh * 0.45);
    const shape = new THREE.Shape();
    shape.moveTo(-hw + r, -hh);
    shape.lineTo(hw - r, -hh);
    shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
    shape.lineTo(hw, hh - r);
    shape.quadraticCurveTo(hw, hh, hw - r, hh);
    shape.lineTo(-hw + r, hh);
    shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
    shape.lineTo(-hw, -hh + r);
    shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: bd,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 1,
      curveSegments: 2,
    });
    geo.center();
    return this._trackGeo(geo);
  }

  _addRimShader(mat, rimColorHex = 0x38bdf8, intensity = 0.08) {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uRimColor = { value: new THREE.Color(rimColorHex) };
      shader.uniforms.uRimPower = { value: intensity };
      shader.fragmentShader =
        `uniform vec3 uRimColor;\nuniform float uRimPower;\n` + shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `vec3 viewDirRim = normalize(vViewPosition);
         float rimTerm = pow(1.0 - max(dot(normalize(normal), viewDirRim), 0.0), 4.8);
         gl_FragColor.rgb += uRimColor * rimTerm * uRimPower;
         #include <dithering_fragment>`
      );
    };
    return mat;
  }

  _clearModel() {
    while (this.pelvisGroup.children.length > 0) {
      this.pelvisGroup.remove(this.pelvisGroup.children[0]);
    }
    while (this.torsoGroup.children.length > 0) {
      this.torsoGroup.remove(this.torsoGroup.children[0]);
    }
    while (this.headGroup.children.length > 0) {
      this.headGroup.remove(this.headGroup.children[0]);
    }
    while (this.droneGroup.children.length > 0) {
      this.droneGroup.remove(this.droneGroup.children[0]);
    }
    this.pelvisGroup.add(this.torsoGroup);
    if (this.puppy) {
      this.puppy.dispose();
      this.puppy = null;
    }
    if (this.pikachu) {
      this.pikachu.dispose();
      this.pikachu = null;
    }
    if (this.charizard) {
      this.charizard.dispose();
      this.charizard = null;
    }
    if (this.greninja) {
      this.greninja.dispose();
      this.greninja = null;
    }
    for (const d of this.disposables) d.dispose();
    this.disposables = [];
  }

  setCharacter(characterId, customSettings = null) {
    const nextCfg = getCharacterConfig(characterId);
    if (this.characterId === nextCfg.id && !customSettings) return;
    this.characterId = nextCfg.id;
    this.charCfg = nextCfg;
    const savedPos = this.root.position.clone();
    const savedYaw = this.root.rotation.y;
    this._clearModel();
    this._buildCharacter();
    this.setWeaponSlot(this._weaponSlot);
    if (customSettings) this.applyColors(customSettings);
    this.root.position.copy(savedPos);
    this.root.rotation.y = savedYaw;
    this.secondary.reset(savedPos);
    this.puppy?.reset(savedPos, savedYaw);
    this.pikachu?.reset(savedPos, savedYaw);
    this.charizard?.reset(savedPos, savedYaw);
    this.greninja?.reset(savedPos, savedYaw);
  }

  _buildCharacter() {
    const cfg = this.charCfg;
    const tex = getCharacterTextures();
    const isHeavy = cfg.bodyBuild === 'heavy';
    const isFemale = cfg.bodyBuild === 'female';
    const torsoW = isHeavy ? 1.15 : isFemale ? 0.88 : 1.02;
    const hipW = isFemale ? 0.98 : torsoW;
    const limbScale = isHeavy ? 1.14 : isFemale ? 0.86 : 1.0;

    // Grounded, realistic tactical PBR materials (no blinding emissives)
    this.coatMat = this._addRimShader(
      new THREE.MeshStandardMaterial({
        color: cfg.coatColor,
        map: tex.fabricMap,
        bumpMap: tex.fabricBump,
        bumpScale: 0.01,
        roughness: 0.72,
        metalness: 0.04,
      }),
      cfg.visorColor,
      0.07
    );
    this.navyMat = this._addRimShader(
      new THREE.MeshStandardMaterial({
        color: cfg.secondaryColor,
        map: cfg.camoPants ? tex.camoMap : tex.fabricMap,
        bumpMap: tex.fabricBump,
        bumpScale: 0.01,
        roughness: 0.78,
        metalness: 0.05,
      }),
      cfg.visorColor,
      0.06
    );
    this.armorMat = this._addRimShader(
      new THREE.MeshStandardMaterial({
        color: cfg.armorColor,
        map: tex.armorMap,
        bumpMap: tex.armorBump,
        bumpScale: 0.014,
        roughness: 0.36,
        metalness: 0.62,
        envMapIntensity: 1.45,
      }),
      cfg.visorColor,
      0.11
    );
    this.titaniumMat = this._addRimShader(
      new THREE.MeshStandardMaterial({
        color: cfg.titaniumColor,
        bumpMap: tex.metalBump,
        bumpScale: 0.008,
        roughness: 0.2,
        metalness: 0.9,
        envMapIntensity: 1.62,
      }),
      0xbae6fd,
      0.08
    );
    this.darkMat = new THREE.MeshStandardMaterial({
      color: 0x101318,
      roughness: 0.48,
      metalness: 0.38,
    });
    this.tanMat = new THREE.MeshStandardMaterial({
      color: 0x8f7a58,
      roughness: 0.54,
      metalness: 0.18,
    });
    this.skinMat = this._addRimShader(
      new THREE.MeshStandardMaterial({
        color: cfg.skinColor,
        map: tex.skinMap,
        bumpMap: tex.skinBump,
        bumpScale: 0.0022,
        roughness: 0.44,
        metalness: 0.02,
        envMapIntensity: 0.92,
      }),
      0xff9b7d,
      0.16
    );
    this.hairMat = this._addRimShader(
      new THREE.MeshStandardMaterial({
        color: cfg.hairColor,
        bumpMap: tex.hairBump,
        bumpScale: 0.012,
        roughness: 0.48,
        metalness: 0.12,
        envMapIntensity: 1.1,
      }),
      0x94a3b8,
      0.09
    );
    this.visorShellMat = new THREE.MeshStandardMaterial({
      color: 0x0b1220,
      roughness: 0.08,
      metalness: 0.72,
      envMapIntensity: 1.65,
    });

    // High-contrast tactical optics & tech screens
    this.visorMat = new THREE.MeshStandardMaterial({
      color: cfg.visorColor,
      map: tex.visorMap,
      emissive: cfg.visorColor,
      emissiveIntensity: 0.78,
      roughness: 0.12,
      metalness: 0.32,
    });
    this.antennaMat = new THREE.MeshStandardMaterial({
      color: cfg.antennaColor,
      emissive: cfg.antennaColor,
      emissiveIntensity: 0.5,
      roughness: 0.24,
    });
    this.bootMat = new THREE.MeshStandardMaterial({
      color: cfg.bootColor,
      roughness: 0.48,
      metalness: 0.25,
    });
    this.badgeMat = new THREE.MeshStandardMaterial({
      map: tex.badgeMap,
      roughness: 0.45,
      metalness: 0.1,
    });

    this.fadeMats = [
      this.coatMat,
      this.navyMat,
      this.armorMat,
      this.titaniumMat,
      this.darkMat,
      this.tanMat,
      this.skinMat,
      this.hairMat,
      this.visorShellMat,
      this.visorMat,
      this.antennaMat,
      this.bootMat,
      this.badgeMat,
    ];
    this.disposables.push(...this.fadeMats);

    // === PELVIS & TACTICAL UTILITY BELT ===
    const pelvisCore = new THREE.Mesh(
      this._trackGeo(new THREE.CylinderGeometry(0.175 * hipW, 0.16 * hipW, 0.15, 16)),
      this.navyMat
    );
    pelvisCore.position.y = 0.02;
    pelvisCore.scale.z = 0.84;
    pelvisCore.castShadow = true;
    this.pelvisGroup.add(pelvisCore);

    const belt = new THREE.Mesh(
      this._trackGeo(new THREE.BoxGeometry(0.38 * hipW, 0.072, 0.285)),
      this.darkMat
    );
    belt.position.set(0, 0.06, 0);
    belt.castShadow = true;
    const buckle = new THREE.Mesh(
      this._trackGeo(new THREE.BoxGeometry(0.088, 0.062, 0.036)),
      this.titaniumMat
    );
    buckle.position.set(0, 0.06, 0.15);
    const buckleLed = new THREE.Mesh(
      this._trackGeo(new THREE.BoxGeometry(0.038, 0.014, 0.01)),
      this.visorMat
    );
    buckleLed.position.set(0, 0.06, 0.169);
    this.pelvisGroup.add(belt, buckle, buckleLed);

    for (const px of [-0.205 * hipW, 0.205 * hipW]) {
      const pouch = new THREE.Mesh(
        this._trackGeo(new THREE.BoxGeometry(0.064, 0.11, 0.13)),
        this.armorMat
      );
      pouch.position.set(px, 0.025, 0.03);
      pouch.castShadow = true;
      const clasp = new THREE.Mesh(
        this._trackGeo(new THREE.BoxGeometry(0.068, 0.02, 0.04)),
        this.tanMat
      );
      clasp.position.set(px, 0.065, 0.05);
      this.pelvisGroup.add(pouch, clasp);
    }

    // Articulated Open Coat Tails (tattered/layered) OR Tactical Hip Pouches
    this.coatTailLeft = new THREE.Group();
    this.coatTailLeft.position.set(0.11 * hipW, 0.04, -0.02);
    this.coatTailRight = new THREE.Group();
    this.coatTailRight.position.set(-0.11 * hipW, 0.04, -0.02);

    if (cfg.torsoStyle === 'lab_trench') {
      // Realistic draped Open Lab Coat Tails (curved cylinder segments wrapping hips + back skirt)
      const backSkirt = new THREE.Mesh(
        this._trackGeo(new THREE.CylinderGeometry(0.185 * hipW, 0.215 * hipW, 0.45, 16, 1, false, Math.PI * 0.55, Math.PI * 0.9)),
        this.coatMat
      );
      backSkirt.position.set(-0.11 * hipW, -0.22, -0.02);
      backSkirt.castShadow = true;
      this.coatTailLeft.add(backSkirt);

      const sideFlapGeo = this._makeBevelBox(0.165 * hipW, 0.45, 0.2, 0.014);
      for (const [grp, s] of [[this.coatTailLeft, 1], [this.coatTailRight, -1]]) {
        const panel = new THREE.Mesh(sideFlapGeo, this.coatMat);
        panel.position.set(s * 0.048, -0.225, -0.025);
        panel.rotation.set(0.03, s * -0.18, s * -0.06);
        panel.castShadow = true;
        const notch = new THREE.Mesh(this._makeBevelBox(0.072, 0.045, 0.06, 0.008), this.coatMat);
        notch.position.set(s * 0.052, -0.455, -0.02);
        notch.rotation.z = s * 0.2;
        grp.add(panel, notch);
      }
    } else {
      const tassetGeo = this._makeBevelBox(0.145 * hipW, 0.19, 0.18, 0.014);
      for (const [grp, s] of [[this.coatTailLeft, 1], [this.coatTailRight, -1]]) {
        const tasset = new THREE.Mesh(tassetGeo, cfg.torsoStyle === 'exo_plate' ? this.armorMat : this.navyMat);
        tasset.position.set(s * 0.04, -0.1, -0.01);
        tasset.rotation.z = s * -0.08;
        tasset.castShadow = true;
        grp.add(tasset);
      }
    }
    this.pelvisGroup.add(this.coatTailLeft, this.coatTailRight);

    // === SCULPTED UPPER TORSO (Gender-differentiated LatheGeometry) ===
    const torsoPts = isFemale
      ? [
          new THREE.Vector2(0.13, 0.0),
          new THREE.Vector2(0.132, 0.14), // narrow sculpted waist
          new THREE.Vector2(0.188, 0.31), // contoured bust/chest
          new THREE.Vector2(0.196, 0.45), // trim shoulders
          new THREE.Vector2(0.165, 0.55),
          new THREE.Vector2(0.082, 0.58),
        ]
      : [
          new THREE.Vector2(0.145, 0.0),
          new THREE.Vector2(0.175, 0.14),
          new THREE.Vector2(0.215, 0.3),
          new THREE.Vector2(0.242, 0.46),
          new THREE.Vector2(0.198, 0.56),
          new THREE.Vector2(0.092, 0.585),
        ];
    const sculptedTorsoGeo = this._trackGeo(new THREE.LatheGeometry(torsoPts, 18));
    const torsoMesh = new THREE.Mesh(
      sculptedTorsoGeo,
      cfg.torsoStyle === 'exo_plate' ? this.armorMat : this.coatMat
    );
    torsoMesh.scale.set(1.05 * torsoW, 1.0, 0.78 * (isHeavy ? 1.08 : 1.0));
    torsoMesh.castShadow = true;
    this.torsoGroup.add(torsoMesh);

    // === BEVELED MOLLE TACTICAL PLATE CARRIER VEST + MAG POUCHES + ID BADGE ===
    const vestWidth = isFemale ? 0.275 : 0.31 * torsoW;
    const plateCarrier = new THREE.Mesh(
      this._makeBevelBox(vestWidth, 0.29, 0.185, 0.018),
      this.armorMat
    );
    plateCarrier.position.set(0, 0.37, 0.065);
    plateCarrier.castShadow = true;
    this.torsoGroup.add(plateCarrier);

    // Shoulder carrier straps
    for (const sx of [-1, 1]) {
      const strap = new THREE.Mesh(
        this._makeBevelBox(0.056, 0.18, 0.16, 0.01),
        this.darkMat
      );
      strap.position.set(sx * 0.115 * torsoW, 0.51, 0.02);
      strap.rotation.z = sx * -0.14;
      this.torsoGroup.add(strap);
    }

    // 3 Beveled Front Magazine Pouches on lower plate carrier
    const magPouchGeo = this._makeBevelBox(0.065, 0.105, 0.048, 0.008);
    for (let m = -1; m <= 1; m++) {
      const magPouch = new THREE.Mesh(magPouchGeo, this.armorMat);
      magPouch.position.set(m * 0.082 * torsoW, 0.275, 0.178);
      magPouch.castShadow = true;
      const strapTab = new THREE.Mesh(
        this._makeBevelBox(0.024, 0.05, 0.014, 0.003),
        this.tanMat
      );
      strapTab.position.set(m * 0.082 * torsoW, 0.295, 0.205);
      this.torsoGroup.add(magPouch, strapTab);
    }

    // Chest Tactical Telemetry Screen + Comms Radio
    const chestScreenFrame = new THREE.Mesh(
      this._trackGeo(new THREE.BoxGeometry(0.088, 0.065, 0.025)),
      this.darkMat
    );
    chestScreenFrame.position.set(0, 0.42, 0.168);
    const chestScreen = new THREE.Mesh(
      this._trackGeo(new THREE.BoxGeometry(0.07, 0.048, 0.01)),
      this.visorMat
    );
    chestScreen.position.set(0, 0.42, 0.18);
    this.torsoGroup.add(chestScreenFrame, chestScreen);

    // Hanging ID Badge Clip (like reference sheet!)
    if (cfg.idBadge) {
      const clipLanyard = new THREE.Mesh(
        this._trackGeo(new THREE.BoxGeometry(0.014, 0.045, 0.012)),
        this.titaniumMat
      );
      clipLanyard.position.set(0.11 * torsoW, 0.395, 0.165);
      const idCard = new THREE.Mesh(
        this._trackGeo(new THREE.BoxGeometry(0.052, 0.072, 0.008)),
        this.badgeMat
      );
      idCard.position.set(0.11 * torsoW, 0.34, 0.172);
      idCard.rotation.z = -0.06;
      this.torsoGroup.add(clipLanyard, idCard);
    }

    // Neck Shemagh Scarf + Popped Coat Collar
    const scarf = new THREE.Mesh(
      this._trackGeo(new THREE.TorusGeometry(0.118, 0.042, 10, 20)),
      this.darkMat
    );
    scarf.rotation.x = Math.PI * 0.44;
    scarf.position.set(0, 0.575, 0.005);
    this.torsoGroup.add(scarf);

    if (cfg.torsoStyle === 'lab_trench') {
      for (const side of [-1, 1]) {
        const lapel = new THREE.Mesh(
          this._trackGeo(new THREE.BoxGeometry(0.072, 0.25, 0.052)),
          this.coatMat
        );
        lapel.position.set(side * 0.125, 0.48, 0.13);
        lapel.rotation.set(-0.2, 0, side * -0.25);
        this.torsoGroup.add(lapel);
      }
      const backCollar = new THREE.Mesh(
        this._trackGeo(new THREE.CylinderGeometry(0.145, 0.165, 0.12, 14, 1, false, Math.PI * 0.65, Math.PI * 0.7)),
        this.coatMat
      );
      backCollar.position.set(0, 0.59, -0.02);
      this.torsoGroup.add(backCollar);
    } else if (cfg.torsoStyle === 'tactical_jacket' || cfg.torsoStyle === 'volt_bomber') {
      const jacketCollar = new THREE.Mesh(
        this._trackGeo(new THREE.CylinderGeometry(0.135, 0.15, 0.1, 14, 1, false, Math.PI * 0.6, Math.PI * 0.8)),
        this.coatMat
      );
      jacketCollar.position.set(0, 0.58, -0.015);
      this.torsoGroup.add(jacketCollar);
    } else if (cfg.torsoStyle === 'exo_plate') {
      const gorget = new THREE.Mesh(
        this._trackGeo(new THREE.CylinderGeometry(0.175, 0.21, 0.11, 12, 1, false, Math.PI * 0.55, Math.PI * 0.9)),
        this.titaniumMat
      );
      gorget.position.set(0, 0.575, -0.01);
      this.torsoGroup.add(gorget);
    }

    // === TACTICAL BACKPACK + CRYO/CONTAINMENT TUBE CANISTER ===
    const pack = new THREE.Mesh(
      this._trackGeo(new THREE.BoxGeometry(0.27 * torsoW, 0.36, 0.145)),
      this.armorMat
    );
    pack.position.set(0, 0.34, -0.21);
    pack.castShadow = true;

    const packPocket = new THREE.Mesh(
      this._trackGeo(new THREE.BoxGeometry(0.21 * torsoW, 0.15, 0.055)),
      this.darkMat
    );
    packPocket.position.set(0, 0.25, -0.285);

    const packBar = new THREE.Mesh(
      this._trackGeo(new THREE.BoxGeometry(0.12, 0.025, 0.018)),
      this.tanMat
    );
    packBar.position.set(0, 0.42, -0.286);
    this.torsoGroup.add(pack, packPocket, packBar);

    if (cfg.cryoTube) {
      // Glowing blue vertical Cryo-Containment Tube strapped onto right side of backpack!
      const tubeGlass = new THREE.Mesh(
        this._trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.25, 12)),
        this.visorMat
      );
      tubeGlass.position.set(-0.155 * torsoW, 0.36, -0.22);
      const tubeCapTop = new THREE.Mesh(
        this._trackGeo(new THREE.CylinderGeometry(0.038, 0.038, 0.04, 12)),
        this.darkMat
      );
      tubeCapTop.position.set(-0.155 * torsoW, 0.495, -0.22);
      const tubeCapBot = new THREE.Mesh(
        this._trackGeo(new THREE.CylinderGeometry(0.038, 0.038, 0.04, 12)),
        this.tanMat
      );
      tubeCapBot.position.set(-0.155 * torsoW, 0.225, -0.22);
      this.torsoGroup.add(tubeGlass, tubeCapTop, tubeCapBot);
    }

    this.antennaPivot = new THREE.Group();
    this.antennaPivot.position.set(0.11 * torsoW, 0.5, -0.22);
    const antBase = new THREE.Mesh(
      this._trackGeo(new THREE.CylinderGeometry(0.018, 0.024, 0.042, 8)),
      this.titaniumMat
    );
    antBase.position.y = 0.02;
    const antShaft = new THREE.Mesh(
      this._trackGeo(new THREE.CylinderGeometry(0.005, 0.008, 0.24, 8)),
      this.darkMat
    );
    antShaft.position.y = 0.14;
    const antBead = new THREE.Mesh(
      this._trackGeo(new THREE.SphereGeometry(0.016, 8, 8)),
      this.antennaMat
    );
    antBead.position.y = 0.265;
    this.antennaPivot.add(antBase, antShaft, antBead);
    this.torsoGroup.add(this.antennaPivot);

    // === HEAD: REALISTIC ANATOMICAL FACE, LAYERED EYES, LIPS, EARS & SWEPT HAIR ===
    // Tapered trapezius + neck blend
    const neckPts = [
      new THREE.Vector2(isFemale ? 0.082 : 0.098, -0.07),
      new THREE.Vector2(isFemale ? 0.058 : 0.068, -0.01),
      new THREE.Vector2(isFemale ? 0.054 : 0.064, 0.06),
    ];
    const neck = new THREE.Mesh(this._trackGeo(new THREE.LatheGeometry(neckPts, 14)), this.skinMat);
    neck.position.set(0, 0.61, 0);
    this.torsoGroup.add(neck);

    this.headGroup.position.set(0, 0.74, 0);
    this.torsoGroup.add(this.headGroup);

    // Sculpted anatomical cranium with recessed eye sockets, cheekbones, tapered jawline & chin
    const headPts = [
      new THREE.Vector2(0.01, -0.132), // chin tip
      new THREE.Vector2(isFemale ? 0.068 : 0.084, -0.108), // jawline
      new THREE.Vector2(isFemale ? 0.114 : 0.128, -0.044), // cheekbones
      new THREE.Vector2(isFemale ? 0.134 : 0.144, 0.025), // temples
      new THREE.Vector2(isFemale ? 0.13 : 0.14, 0.105), // upper forehead
      new THREE.Vector2(0.075, 0.158),
      new THREE.Vector2(0.01, 0.172),
    ];
    const headGeo = this._trackGeo(new THREE.LatheGeometry(headPts, 32));
    const hPos = headGeo.attributes.position;
    for (let i = 0; i < hPos.count; i++) {
      let hx = hPos.getX(i);
      let hy = hPos.getY(i);
      let hz = hPos.getZ(i);
      if (hz > 0.05) {
        // Bilateral orbital eye-socket hollows
        const ex = (Math.abs(hx) - 0.048) / 0.028;
        const ey = (hy - 0.015) / 0.026;
        const socket = Math.exp(-(ex * ex + ey * ey));
        hz -= socket * 0.016;

        // Raised zygomatic cheekbones
        const cx = (Math.abs(hx) - 0.084) / 0.036;
        const cy = (hy + 0.025) / 0.028;
        const cheek = Math.exp(-(cx * cx + cy * cy));
        hz += cheek * 0.008;
        hx += Math.sign(hx) * cheek * 0.005;

        // Subtle brow arch above orbits
        const bx = (Math.abs(hx) - 0.045) / 0.042;
        const by = (hy - 0.046) / 0.018;
        const browRidge = Math.exp(-(bx * bx + by * by));
        hz += browRidge * 0.007;
      }
      // Subtle temple & lower-cheek taper for sharp jawline silhouette
      if (Math.abs(hx) > 0.09 && hy > -0.06 && hy < 0.07) {
        hx *= 0.96;
      }
      hPos.setXYZ(i, hx, hy, hz);
    }
    headGeo.computeVertexNormals();
    const headMesh = new THREE.Mesh(headGeo, this.skinMat);
    headMesh.scale.set(0.95, 1.0, 1.04);
    headMesh.castShadow = true;

    // Smooth anatomical nose bridge, tip & subtle alar wings (no boxy edges)
    const noseBridge = new THREE.Mesh(
      this._trackGeo(new THREE.CylinderGeometry(0.01, 0.015, 0.052, 10)),
      this.skinMat
    );
    noseBridge.position.set(0, -0.004, 0.141);
    noseBridge.rotation.x = -0.26;
    const noseTip = new THREE.Mesh(this._trackGeo(new THREE.SphereGeometry(0.016, 12, 10)), this.skinMat);
    noseTip.scale.set(1.12, 0.85, 0.95);
    noseTip.position.set(0, -0.028, 0.151);
    const chinKnob = new THREE.Mesh(
      this._trackGeo(new THREE.SphereGeometry(isFemale ? 0.026 : 0.032, 12, 10)),
      this.skinMat
    );
    chinKnob.scale.set(1.22, 0.78, 0.9);
    chinKnob.position.set(0, -0.104, 0.11);

    this.headGroup.add(headMesh, noseBridge, noseTip, chinKnob);

    // Sculpted Groomed Beard / Mustache Contour for Dr. Akki (zero boxy cubes)
    if (cfg.beard) {
      const beardMat = this._trackGeo(
        new THREE.MeshPhysicalMaterial({
          color: 0x1a1719,
          bumpMap: tex.hairBump,
          bumpScale: 0.006,
          roughness: 0.84,
          metalness: 0.02,
          sheen: 0.35,
          sheenColor: 0x475569,
        })
      );
      const jawCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.116, -0.028, 0.045),
        new THREE.Vector3(-0.088, -0.088, 0.092),
        new THREE.Vector3(0, -0.112, 0.124),
        new THREE.Vector3(0.088, -0.088, 0.092),
        new THREE.Vector3(0.116, -0.028, 0.045),
      ]);
      const beardJaw = new THREE.Mesh(
        this._trackGeo(new THREE.TubeGeometry(jawCurve, 18, 0.019, 8, false)),
        beardMat
      );
      const chinBeardCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.042, -0.082, 0.118),
        new THREE.Vector3(0, -0.106, 0.128),
        new THREE.Vector3(0.042, -0.082, 0.118),
      ]);
      const chinBeard = new THREE.Mesh(
        this._trackGeo(new THREE.TubeGeometry(chinBeardCurve, 10, 0.016, 8, false)),
        beardMat
      );
      const stacheCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.036, -0.049, 0.129),
        new THREE.Vector3(0, -0.043, 0.141),
        new THREE.Vector3(0.036, -0.049, 0.129),
      ]);
      const stache = new THREE.Mesh(
        this._trackGeo(new THREE.TubeGeometry(stacheCurve, 10, 0.0085, 7, false)),
        beardMat
      );
      this.headGroup.add(beardJaw, chinBeard, stache);
    }

    // Anatomical Ears (outer helix + inner ear cup)
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(this._trackGeo(new THREE.TorusGeometry(0.022, 0.009, 8, 14)), this.skinMat);
      ear.scale.set(0.7, 1.25, 0.85);
      ear.rotation.y = side * 0.35;
      ear.position.set(side * (isFemale ? 0.13 : 0.14), -0.012, -0.008);
      this.headGroup.add(ear);
    }

    // Photorealistic Multi-Layer 3D Eyes (deep socket sclera, limbal iris, cornea gloss, curved lashes, tapered brows & contoured lips)
    if (cfg.headStyle !== 'helmet_mandible') {
      const eyeWhiteMat = this._trackGeo(new THREE.MeshStandardMaterial({ color: 0xf4f5f7, roughness: 0.18 }));
      const limbalMat = this._trackGeo(new THREE.MeshStandardMaterial({ color: 0x161214, roughness: 0.15 }));
      const irisMat = this._trackGeo(new THREE.MeshStandardMaterial({ color: isFemale ? 0x543624 : 0x362419, roughness: 0.15 }));
      const pupilMat = this._trackGeo(new THREE.MeshBasicMaterial({ color: 0x05070b }));
      const corneaMat = this._trackGeo(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.24,
          roughness: 0.04,
          metalness: 0.9,
          envMapIntensity: 2.0,
        })
      );
      const lashMat = this._trackGeo(new THREE.MeshStandardMaterial({ color: 0x141013, roughness: 0.65 }));
      const lipColor = isFemale ? 0xb55d65 : 0x9c5e56;
      const lipMat = this._trackGeo(
        new THREE.MeshStandardMaterial({ color: lipColor, roughness: 0.34, metalness: 0.05 })
      );

      for (const sx of [-1, 1]) {
        const sclera = new THREE.Mesh(this._trackGeo(new THREE.SphereGeometry(0.019, 14, 12)), eyeWhiteMat);
        sclera.scale.set(1.22, 0.7, 0.62);
        sclera.position.set(sx * 0.048, 0.014, 0.125);

        const limbal = new THREE.Mesh(this._trackGeo(new THREE.SphereGeometry(0.0125, 12, 10)), limbalMat);
        limbal.scale.set(1.0, 1.0, 0.45);
        limbal.position.set(sx * 0.048, 0.014, 0.133);

        const iris = new THREE.Mesh(this._trackGeo(new THREE.SphereGeometry(0.011, 12, 10)), irisMat);
        iris.scale.set(1.0, 1.0, 0.48);
        iris.position.set(sx * 0.048, 0.014, 0.134);

        const pupil = new THREE.Mesh(this._trackGeo(new THREE.SphereGeometry(0.006, 10, 10)), pupilMat);
        pupil.scale.set(1.0, 1.0, 0.55);
        pupil.position.set(sx * 0.048, 0.014, 0.1375);

        const cornea = new THREE.Mesh(this._trackGeo(new THREE.SphereGeometry(0.0145, 12, 10)), corneaMat);
        cornea.scale.set(1.1, 0.85, 0.6);
        cornea.position.set(sx * 0.048, 0.014, 0.133);

        // Curved upper eyelid + lash rim
        const lidCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(sx * 0.025, 0.016, 0.132),
          new THREE.Vector3(sx * 0.048, 0.025, 0.138),
          new THREE.Vector3(sx * 0.071, 0.015, 0.128),
        ]);
        const eyelid = new THREE.Mesh(
          this._trackGeo(new THREE.TubeGeometry(lidCurve, 10, 0.0042, 6, false)),
          lashMat
        );

        // Soft curved skin upper fold above lash
        const foldCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(sx * 0.024, 0.022, 0.131),
          new THREE.Vector3(sx * 0.048, 0.031, 0.137),
          new THREE.Vector3(sx * 0.072, 0.021, 0.127),
        ]);
        const eyeFold = new THREE.Mesh(
          this._trackGeo(new THREE.TubeGeometry(foldCurve, 10, 0.0055, 6, false)),
          this.skinMat
        );

        // Tapered arched natural eyebrow curve
        const browCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(sx * 0.023, 0.041, 0.136),
          new THREE.Vector3(sx * 0.05, isFemale ? 0.049 : 0.045, 0.139),
          new THREE.Vector3(sx * 0.076, 0.040, 0.126),
        ]);
        const brow = new THREE.Mesh(
          this._trackGeo(new THREE.TubeGeometry(browCurve, 10, isFemale ? 0.0045 : 0.006, 6, false)),
          this.hairMat
        );

        this.headGroup.add(sclera, limbal, iris, pupil, cornea, eyelid, eyeFold, brow);
      }

      // Contoured Cupid's-bow upper lip & cushioned lower lip (smooth curves)
      const upperLipCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.024, -0.057, 0.128),
        new THREE.Vector3(-0.008, -0.052, 0.137),
        new THREE.Vector3(0, -0.054, 0.138),
        new THREE.Vector3(0.008, -0.052, 0.137),
        new THREE.Vector3(0.024, -0.057, 0.128),
      ]);
      const upperLip = new THREE.Mesh(
        this._trackGeo(new THREE.TubeGeometry(upperLipCurve, 12, 0.0052, 7, false)),
        lipMat
      );
      const lowerLipCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.021, -0.059, 0.128),
        new THREE.Vector3(0, -0.064, 0.136),
        new THREE.Vector3(0.021, -0.059, 0.128),
      ]);
      const lowerLip = new THREE.Mesh(
        this._trackGeo(new THREE.TubeGeometry(lowerLipCurve, 10, 0.0062, 7, false)),
        lipMat
      );
      this.headGroup.add(upperLip, lowerLip);
    }

    // Layered Realistic Hair Strands (Curved Tubes) & Headgear
    this.hairGroup = new THREE.Group();
    const addHairLock = (pts, radius = 0.024) => {
      const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
      const g = this._trackGeo(new THREE.TubeGeometry(curve, 10, radius, 8, false));
      const m = new THREE.Mesh(g, this.hairMat);
      m.castShadow = true;
      this.hairGroup.add(m);
    };

    if (cfg.headStyle === 'researcher_goggles') {
      const hairCap = new THREE.Mesh(
        this._trackGeo(new THREE.SphereGeometry(0.155, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.58)),
        this.hairMat
      );
      hairCap.position.set(0, 0.028, -0.015);
      hairCap.rotation.x = -0.24;
      this.hairGroup.add(hairCap);
      // Natural tousled curved hair strands across brow & temples
      addHairLock([[0.0, 0.155, 0.03], [-0.04, 0.145, 0.11], [-0.085, 0.105, 0.135]], 0.024);
      addHairLock([[0.02, 0.16, 0.02], [0.055, 0.14, 0.105], [0.095, 0.09, 0.125]], 0.022);
      addHairLock([[-0.03, 0.162, 0.0], [0.01, 0.148, 0.095], [0.04, 0.11, 0.142]], 0.022);
      addHairLock([[-0.12, 0.09, 0.02], [-0.14, 0.03, 0.05], [-0.138, -0.02, 0.04]], 0.016); // sideburn L
      addHairLock([[0.12, 0.09, 0.02], [0.14, 0.03, 0.05], [0.138, -0.02, 0.04]], 0.016); // sideburn R
      this._addForeheadGoggles();
    } else if (cfg.headStyle === 'female_ponytail') {
      const hairCap = new THREE.Mesh(
        this._trackGeo(new THREE.SphereGeometry(0.154, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.6)),
        this.hairMat
      );
      hairCap.position.set(0, 0.026, -0.015);
      hairCap.rotation.x = -0.2;
      this.hairGroup.add(hairCap);
      // Sweeping curved side bangs + flowing curved ponytail
      addHairLock([[0.0, 0.15, 0.04], [0.07, 0.115, 0.11], [0.12, 0.02, 0.1]], 0.022);
      addHairLock([[0.0, 0.15, 0.04], [-0.06, 0.118, 0.105], [-0.11, 0.03, 0.09]], 0.018);
      const band = new THREE.Mesh(this._trackGeo(new THREE.TorusGeometry(0.032, 0.012, 8, 16)), this.visorMat);
      band.position.set(0, 0.075, -0.145);
      band.rotation.x = 0.55;
      this.hairGroup.add(band);
      addHairLock([[0, 0.075, -0.15], [0.01, -0.02, -0.22], [0.02, -0.16, -0.24]], 0.038);
      addHairLock([[0, 0.075, -0.15], [-0.025, -0.03, -0.2], [-0.03, -0.17, -0.21]], 0.03);
      this._addForeheadGoggles();
    } else if (cfg.headStyle === 'female_twintails') {
      const hairCap = new THREE.Mesh(
        this._trackGeo(new THREE.SphereGeometry(0.154, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.6)),
        this.hairMat
      );
      hairCap.position.set(0, 0.026, -0.015);
      hairCap.rotation.x = -0.18;
      this.hairGroup.add(hairCap);
      addHairLock([[0, 0.152, 0.05], [-0.055, 0.11, 0.12], [-0.08, 0.05, 0.125]], 0.02);
      addHairLock([[0, 0.152, 0.05], [0.055, 0.11, 0.12], [0.08, 0.05, 0.125]], 0.02);

      for (const sx of [-1, 1]) {
        const clip = new THREE.Mesh(this._makeBevelBox(0.032, 0.032, 0.032, 0.006), this.visorMat);
        clip.position.set(sx * 0.132, 0.075, -0.05);
        addHairLock([[sx * 0.13, 0.075, -0.05], [sx * 0.175, -0.02, -0.09], [sx * 0.18, -0.16, -0.12]], 0.032);
        const comms = new THREE.Mesh(this._trackGeo(new THREE.CylinderGeometry(0.034, 0.034, 0.026, 12)), this.armorMat);
        comms.rotation.z = Math.PI / 2;
        comms.position.set(sx * 0.148, 0.012, 0.005);
        this.hairGroup.add(clip, comms);
      }
    } else if (cfg.headStyle === 'helmet_mandible') {
      const dome = new THREE.Mesh(this._trackGeo(new THREE.SphereGeometry(0.185, 18, 14)), this.armorMat);
      dome.scale.set(0.98, 1.04, 1.05);
      dome.position.y = 0.016;
      dome.castShadow = true;
      const browPlate = new THREE.Mesh(this._makeBevelBox(0.28, 0.07, 0.14, 0.012), this.titaniumMat);
      browPlate.position.set(0, 0.085, 0.105);
      browPlate.rotation.x = 0.16;
      const mandible = new THREE.Mesh(this._makeBevelBox(0.24, 0.105, 0.15, 0.014), this.armorMat);
      mandible.position.set(0, -0.068, 0.105);
      const slit = new THREE.Mesh(
        this._trackGeo(new THREE.CylinderGeometry(0.186, 0.184, 0.032, 18, 1, true, -Math.PI * 0.33, Math.PI * 0.66)),
        this.visorMat
      );
      slit.position.set(0, 0.018, 0.014);
      this.headGroup.add(dome, browPlate, mandible, slit);
    } else if (cfg.headStyle === 'cowl_mask') {
      const hairCap = new THREE.Mesh(
        this._trackGeo(new THREE.SphereGeometry(0.156, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.58)),
        this.hairMat
      );
      hairCap.position.set(0, 0.026, -0.015);
      hairCap.rotation.x = -0.18;
      this.hairGroup.add(hairCap);
      // Swept shinobi bangs & high ponytail
      addHairLock([[0.0, 0.15, 0.05], [0.065, 0.105, 0.125], [0.105, 0.02, 0.115]], 0.022);
      addHairLock([[0.0, 0.15, 0.05], [-0.07, 0.11, 0.12], [-0.115, 0.03, 0.105]], 0.02);
      addHairLock([[0, 0.085, -0.145], [0.01, 0.01, -0.23], [0.025, -0.14, -0.26]], 0.034);
      // Stealth tactical lower-face shinobi mask + armored cheek guards
      const faceMask = new THREE.Mesh(this._makeBevelBox(0.22, 0.105, 0.135, 0.018), this.armorMat);
      faceMask.position.set(0, -0.058, 0.085);
      const maskVent = new THREE.Mesh(this._makeBevelBox(0.085, 0.048, 0.03, 0.008), this.titaniumMat);
      maskVent.position.set(0, -0.06, 0.152);
      const headband = new THREE.Mesh(
        this._trackGeo(new THREE.CylinderGeometry(0.16, 0.158, 0.034, 20, 1, true)),
        this.armorMat
      );
      headband.position.set(0, 0.086, -0.006);
      headband.rotation.x = -0.12;
      const crest = new THREE.Mesh(this._makeBevelBox(0.09, 0.026, 0.018, 0.005), this.visorMat);
      crest.position.set(0, 0.095, 0.152);
      // Trailing shinobi headband ribbons
      const ribbonCurve1 = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.02, 0.075, -0.16),
        new THREE.Vector3(0.09, 0.02, -0.24),
        new THREE.Vector3(0.16, -0.08, -0.29),
      ]);
      const ribbonCurve2 = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.02, 0.075, -0.16),
        new THREE.Vector3(-0.08, 0.0, -0.23),
        new THREE.Vector3(-0.13, -0.11, -0.27),
      ]);
      const ribbon1 = new THREE.Mesh(this._trackGeo(new THREE.TubeGeometry(ribbonCurve1, 8, 0.014, 6, false)), this.visorMat);
      const ribbon2 = new THREE.Mesh(this._trackGeo(new THREE.TubeGeometry(ribbonCurve2, 8, 0.012, 6, false)), this.visorMat);
      this.headGroup.add(faceMask, maskVent, headband, crest);
      this.hairGroup.add(ribbon1, ribbon2);
    }
    this.headGroup.add(this.hairGroup);

    // === ARMS: SCULPTED MUSCLE LATHE, ROLLED-UP SLEEVES, WRIST GADGET & FINGERLESS GLOVES ===
    const upperPts = [
      new THREE.Vector2(0.044 * limbScale, -0.24),
      new THREE.Vector2(0.052 * limbScale, -0.15),
      new THREE.Vector2(0.062 * limbScale, -0.07),
      new THREE.Vector2(0.058 * limbScale, 0.0),
    ];
    const upperArmGeo = this._trackGeo(new THREE.LatheGeometry(upperPts, 12));
    const sleeveCuffGeo = this._trackGeo(new THREE.CylinderGeometry(0.056 * limbScale, 0.056 * limbScale, 0.045, 12));
    const elbowJointGeo = this._trackGeo(new THREE.SphereGeometry(0.046 * limbScale, 10, 10));
    const forePts = [
      new THREE.Vector2(0.032 * limbScale, -0.22),
      new THREE.Vector2(0.041 * limbScale, -0.13),
      new THREE.Vector2(0.05 * limbScale, -0.04),
      new THREE.Vector2(0.045 * limbScale, 0.0),
    ];
    const forearmGeo = this._trackGeo(new THREE.LatheGeometry(forePts, 12));
    const pauldronGeo = this._trackGeo(new THREE.BoxGeometry(0.135 * limbScale, 0.09, 0.155));

    const buildFingerlessGlove = (sideSign) => {
      const hg = new THREE.Group();
      const glovePalm = new THREE.Mesh(this._makeBevelBox(0.062, 0.052, 0.058, 0.008), this.darkMat);
      const knuckle = new THREE.Mesh(this._makeBevelBox(0.066, 0.02, 0.042, 0.005), this.armorMat);
      knuckle.position.set(0, -0.012, 0.014);
      // 4 articulated individual fingers + angled thumb
      const fingerGeo = this._trackGeo(new THREE.CylinderGeometry(0.0065, 0.0055, 0.036, 7));
      for (let f = 0; f < 4; f++) {
        const fin = new THREE.Mesh(fingerGeo, this.skinMat);
        fin.position.set(-0.02 + f * 0.0135, -0.038, 0.018);
        fin.rotation.x = 0.32;
        hg.add(fin);
      }
      const thumb = new THREE.Mesh(this._trackGeo(new THREE.CylinderGeometry(0.0075, 0.0065, 0.034, 7)), this.darkMat);
      thumb.position.set(-sideSign * 0.034, -0.014, 0.024);
      thumb.rotation.set(0.45, 0, sideSign * -0.45);
      hg.add(glovePalm, knuckle, thumb);
      return hg;
    };

    const forearmMat = cfg.rolledSleeves ? this.skinMat : this.coatMat;

    // Left Arm (+X) with Wrist Tech Gadget
    this.leftArm = new THREE.Group();
    this.leftArm.position.set(0.265 * torsoW, 0.49, 0);
    const lPauldron = new THREE.Mesh(pauldronGeo, isHeavy ? this.armorMat : this.coatMat);
    lPauldron.position.set(0.018, -0.015, 0);
    lPauldron.rotation.z = -0.2;
    lPauldron.castShadow = true;
    const lPatch = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.012, 0.048, 0.058)), this.visorMat);
    lPatch.position.set(0.064 * limbScale, -0.08, 0);

    const lUpper = new THREE.Mesh(upperArmGeo, this.coatMat);
    lUpper.castShadow = true;

    this.leftForearm = new THREE.Group();
    this.leftForearm.position.y = -0.24;
    const lElbow = new THREE.Mesh(elbowJointGeo, cfg.rolledSleeves ? this.coatMat : this.armorMat);
    const lCuff = new THREE.Mesh(sleeveCuffGeo, this.coatMat);
    lCuff.position.y = -0.02;
    const lFore = new THREE.Mesh(forearmGeo, forearmMat);
    lFore.castShadow = true;
    const lHand = buildFingerlessGlove(1);
    lHand.position.y = -0.23;

    // Wrist Tech Gadget / Health Monitor on Left Wrist (Reference Sheet!)
    this.tabletGroup = new THREE.Group();
    this.tabletGroup.position.set(0.044 * limbScale, -0.145, 0.012);
    const strapWrist = new THREE.Mesh(
      this._trackGeo(new THREE.CylinderGeometry(0.042 * limbScale, 0.04 * limbScale, 0.06, 12)),
      this.darkMat
    );
    strapWrist.position.set(-0.044 * limbScale, 0, -0.012);
    const gadgetCase = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.022, 0.082, 0.065)), this.armorMat);
    const gadgetScreen = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.026, 0.064, 0.048)), this.visorMat);
    this.tabletGroup.add(strapWrist, gadgetCase, gadgetScreen);

    this.leftForearm.add(lElbow, lCuff, lFore, lHand, this.tabletGroup);
    this.leftArm.add(lPauldron, lPatch, lUpper, this.leftForearm);
    this.torsoGroup.add(this.leftArm);

    // Right Arm (-X)
    this.rightArm = new THREE.Group();
    this.rightArm.position.set(-0.265 * torsoW, 0.49, 0);
    const rPauldron = new THREE.Mesh(pauldronGeo, isHeavy ? this.armorMat : this.coatMat);
    rPauldron.position.set(-0.018, -0.015, 0);
    rPauldron.rotation.z = 0.2;
    rPauldron.castShadow = true;

    const rUpper = new THREE.Mesh(upperArmGeo, this.coatMat);
    rUpper.castShadow = true;

    this.rightForearm = new THREE.Group();
    this.rightForearm.position.y = -0.24;
    const rElbow = new THREE.Mesh(elbowJointGeo, cfg.rolledSleeves ? this.coatMat : this.armorMat);
    const rCuff = new THREE.Mesh(sleeveCuffGeo, this.coatMat);
    rCuff.position.y = -0.02;
    const rFore = new THREE.Mesh(forearmGeo, forearmMat);
    rFore.castShadow = true;
    const rHand = buildFingerlessGlove(-1);
    rHand.position.y = -0.23;

    // === CUSTOM SUPPRESSED ASSAULT RIFLE (Reference Sheet!) & PP-3 SIDEARM ===
    this.weaponHolder = new THREE.Group();
    this.weaponHolder.position.set(0, -0.228, 0.16);

    this.rifleMesh = new THREE.Group();
    const rReceiver = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.062, 0.105, 0.42)), this.darkMat);
    const rHandguard = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.056, 0.082, 0.3)), this.tanMat);
    rHandguard.position.set(0, 0.014, 0.34);
    const rRail = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.038, 0.016, 0.56)), this.darkMat);
    rRail.position.set(0, 0.06, 0.12);
    const rStock = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.048, 0.125, 0.22)), this.tanMat);
    rStock.position.set(0, -0.012, -0.27);
    const rBarrel = new THREE.Mesh(this._trackGeo(new THREE.CylinderGeometry(0.014, 0.018, 0.18, 12)), this.titaniumMat);
    rBarrel.rotation.x = Math.PI / 2;
    rBarrel.position.set(0, 0.015, 0.52);
    const rSuppressor = new THREE.Mesh(this._trackGeo(new THREE.CylinderGeometry(0.026, 0.026, 0.17, 14)), this.darkMat);
    rSuppressor.rotation.x = Math.PI / 2;
    rSuppressor.position.set(0, 0.015, 0.68);
    const rMag = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.04, 0.175, 0.072)), this.darkMat);
    rMag.position.set(0, -0.115, 0.09);
    rMag.rotation.x = 0.24;
    const rForegrip = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.036, 0.1, 0.042)), this.darkMat);
    rForegrip.position.set(0, -0.075, 0.33);
    rForegrip.rotation.x = -0.18;
    const rGrip = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.042, 0.11, 0.048)), this.darkMat);
    rGrip.position.set(0, -0.09, -0.09);
    rGrip.rotation.x = -0.35;
    const rHolo = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.046, 0.056, 0.095)), this.darkMat);
    rHolo.position.set(0, 0.092, 0.08);
    const rMagnifier = new THREE.Mesh(this._trackGeo(new THREE.CylinderGeometry(0.024, 0.024, 0.085, 12)), this.armorMat);
    rMagnifier.rotation.x = Math.PI / 2;
    rMagnifier.position.set(0, 0.092, -0.035);
    const rOpticLens = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.03, 0.03, 0.012)), this.visorMat);
    rOpticLens.position.set(0, 0.094, 0.126);

    // PEQ-15 Tactical Laser Module + Aim Laser Beam (lights up when aiming/firing!)
    const rPeq = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.036, 0.032, 0.09)), this.tanMat);
    rPeq.position.set(0.038, 0.048, 0.42);
    const rLaserGeo = this._trackGeo(new THREE.CylinderGeometry(0.003, 0.003, 14, 6));
    rLaserGeo.rotateX(Math.PI / 2);
    const rLaserMat = this._trackGeo(
      new THREE.MeshBasicMaterial({
        color: cfg.visorColor,
        transparent: true,
        opacity: 0.48,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.aimLaser = new THREE.Mesh(rLaserGeo, rLaserMat);
    this.aimLaser.position.set(0.038, 0.048, 7.46);
    this.aimLaser.visible = false;

    this.rifleMesh.add(
      rReceiver,
      rHandguard,
      rRail,
      rStock,
      rBarrel,
      rSuppressor,
      rMag,
      rForegrip,
      rGrip,
      rHolo,
      rMagnifier,
      rOpticLens,
      rPeq,
      this.aimLaser
    );
    this.rifleMesh.position.z = 0.12;

    this.pistolMesh = new THREE.Group();
    const pSlide = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.044, 0.064, 0.26)), this.titaniumMat);
    pSlide.position.set(0, 0.02, 0.03);
    const pFrame = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.04, 0.038, 0.23)), this.darkMat);
    pFrame.position.set(0, -0.015, 0.02);
    const pGrip = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.038, 0.115, 0.052)), this.darkMat);
    pGrip.position.set(0, -0.075, -0.055);
    pGrip.rotation.x = -0.28;
    this.pistolMesh.add(pSlide, pFrame, pGrip);
    this.pistolMesh.visible = false;

    this.weaponHolder.add(this.rifleMesh, this.pistolMesh);
    this.rightForearm.add(rElbow, rCuff, rFore, rHand, this.weaponHolder);
    this.rightArm.add(rPauldron, rUpper, this.rightForearm);
    this.torsoGroup.add(this.rightArm);

    // === LEGS: ANATOMICAL LATHE THIGHS/CALVES, BEVELED KNEE PADS & LACED COMBAT BOOTS ===
    const thighPts = [
      new THREE.Vector2(0.066 * limbScale, -0.38),
      new THREE.Vector2(0.076 * limbScale, -0.24),
      new THREE.Vector2(0.092 * limbScale, -0.1),
      new THREE.Vector2(0.088 * limbScale, 0.0),
    ];
    const thighGeo = this._trackGeo(new THREE.LatheGeometry(thighPts, 14));
    const kneeJointGeo = this._trackGeo(new THREE.SphereGeometry(0.064 * limbScale, 12, 10));
    const shinPts = [
      new THREE.Vector2(0.048 * limbScale, -0.35),
      new THREE.Vector2(0.068 * limbScale, -0.17), // muscular calf bulge
      new THREE.Vector2(0.072 * limbScale, -0.09),
      new THREE.Vector2(0.064 * limbScale, 0.0),
    ];
    const shinGeo = this._trackGeo(new THREE.LatheGeometry(shinPts, 14));
    const kneePadGeo = this._makeBevelBox(0.118 * limbScale, 0.118, 0.072, 0.014);
    const bootShaftGeo = this._trackGeo(new THREE.CylinderGeometry(0.066 * limbScale, 0.06 * limbScale, 0.15, 14));
    const bootGeo = this._makeBevelBox(0.136 * limbScale, 0.102, 0.23, 0.016);
    const toeCapGeo = this._trackGeo(new THREE.SphereGeometry(0.066 * limbScale, 12, 10));
    const treadGeo = this._makeBevelBox(0.146 * limbScale, 0.032, 0.256, 0.006);
    const laceGeo = this._trackGeo(new THREE.BoxGeometry(0.056 * limbScale, 0.008, 0.012));

    const makeLeg = (x, isRightSide) => {
      const hip = new THREE.Group();
      hip.position.set(x, -0.06, 0);
      const thigh = new THREE.Mesh(thighGeo, this.navyMat);
      thigh.castShadow = true;

      // Beveled utility cargo pockets & tactical thigh straps
      const cargoPocket = new THREE.Mesh(
        this._makeBevelBox(0.046, 0.13, 0.11, 0.008),
        this.navyMat
      );
      cargoPocket.position.set(isRightSide ? -0.078 * limbScale : 0.078 * limbScale, -0.21, 0.01);
      const legStrapA = new THREE.Mesh(
        this._trackGeo(new THREE.CylinderGeometry(0.088 * limbScale, 0.086 * limbScale, 0.024, 14)),
        this.darkMat
      );
      legStrapA.position.y = -0.14;
      const legStrapB = new THREE.Mesh(
        this._trackGeo(new THREE.CylinderGeometry(0.079 * limbScale, 0.077 * limbScale, 0.024, 14)),
        this.darkMat
      );
      legStrapB.position.y = -0.24;
      hip.add(cargoPocket, legStrapA, legStrapB);

      if (isRightSide) {
        const holster = new THREE.Mesh(
          this._makeBevelBox(0.058, 0.148, 0.098, 0.01),
          this.darkMat
        );
        holster.position.set(-0.088 * limbScale, -0.18, 0.01);
        hip.add(holster);
      }

      const knee = new THREE.Group();
      knee.position.y = -0.38;
      const kneeJoint = new THREE.Mesh(kneeJointGeo, this.darkMat);
      const kneePad = new THREE.Mesh(kneePadGeo, this.armorMat);
      kneePad.position.set(0, -0.01, 0.058);
      kneePad.castShadow = true;
      const kneeShell = new THREE.Mesh(
        this._makeBevelBox(0.092 * limbScale, 0.076, 0.032, 0.008),
        this.titaniumMat
      );
      kneeShell.position.set(0, -0.01, 0.09);

      const shin = new THREE.Mesh(shinGeo, this.navyMat);
      shin.castShadow = true;

      const bootShaft = new THREE.Mesh(bootShaftGeo, this.bootMat);
      bootShaft.position.set(0, -0.28, 0.005);

      const boot = new THREE.Mesh(bootGeo, this.bootMat);
      boot.position.set(0, -0.34, 0.028);
      boot.castShadow = true;

      const toe = new THREE.Mesh(toeCapGeo, this.darkMat);
      toe.scale.set(1.02, 0.72, 1.35);
      toe.position.set(0, -0.362, 0.12);

      const tread = new THREE.Mesh(treadGeo, this.darkMat);
      tread.position.set(0, -0.4, 0.038);

      knee.add(kneeJoint, kneePad, kneeShell, shin, bootShaft, boot, toe, tread);

      // Detailed 3D boot laces down the front shaft
      for (let lc = 0; lc < 4; lc++) {
        const lace = new THREE.Mesh(laceGeo, this.tanMat);
        lace.position.set(0, -0.23 - lc * 0.026, 0.068 * limbScale);
        knee.add(lace);
      }

      hip.add(thigh, knee);
      return { hip, knee };
    };

    const lLeg = makeLeg(0.115 * hipW, false);
    const rLeg = makeLeg(-0.115 * hipW, true);
    this.leftLeg = lLeg.hip;
    this.leftKnee = lLeg.knee;
    this.rightLeg = rLeg.hip;
    this.rightKnee = rLeg.knee;
    this.pelvisGroup.add(this.leftLeg, this.rightLeg);

    // === COMPANION UNIT ===
    this.droneMesh = new THREE.Group();
    if (this.withCompanion) {
      if (cfg.companion === 'puppy') {
        this.puppy = new PuppyCompanion(this.scene);
        this.droneGroup.visible = false;
      } else if (cfg.companion === 'pikachu') {
        this.pikachu = new PikachuCompanion(this.scene);
        this.droneGroup.visible = false;
      } else if (cfg.companion === 'charizard') {
        this.charizard = new CharizardCompanion(this.scene);
        this.droneGroup.visible = false;
      } else if (cfg.companion === 'greninja') {
        this.greninja = new GreninjaCompanion(this.scene);
        this.droneGroup.visible = false;
      } else {
        this.droneGroup.visible = true;
        if (cfg.companion === 'shield_pod') {
          const core = new THREE.Mesh(this._trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.09, 6)), this.armorMat);
          const eye = new THREE.Mesh(this._trackGeo(new THREE.SphereGeometry(0.048, 10, 10)), this.visorMat);
          eye.position.z = 0.095;
          const shieldBar = new THREE.Mesh(this._trackGeo(new THREE.TorusGeometry(0.17, 0.018, 6, 6)), this.antennaMat);
          this.droneMesh.add(core, eye, shieldBar);
        } else {
          const droneCore = new THREE.Mesh(this._trackGeo(new THREE.OctahedronGeometry(0.112, 1)), this.armorMat);
          const droneEye = new THREE.Mesh(this._trackGeo(new THREE.SphereGeometry(0.048, 10, 10)), this.visorMat);
          droneEye.position.z = 0.092;
          const droneRing = new THREE.Mesh(this._trackGeo(new THREE.TorusGeometry(0.172, 0.014, 8, 24)), this.antennaMat);
          droneRing.rotation.x = Math.PI / 2;
          const droneFinL = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.08, 0.02, 0.135)), this.titaniumMat);
          droneFinL.position.set(0.15, 0.04, -0.02);
          droneFinL.rotation.z = 0.35;
          const droneFinR = new THREE.Mesh(this._trackGeo(new THREE.BoxGeometry(0.08, 0.02, 0.135)), this.titaniumMat);
          droneFinR.position.set(-0.15, 0.04, -0.02);
          droneFinR.rotation.z = -0.35;
          this.droneMesh.add(droneCore, droneEye, droneRing, droneFinL, droneFinR);
        }
        this.droneGroup.add(this.droneMesh);
      }
    } else {
      this.droneGroup.visible = false;
    }
  }

  _addForeheadGoggles() {
    const goggleStrap = new THREE.Mesh(this._trackGeo(new THREE.TorusGeometry(0.148, 0.015, 8, 24)), this.darkMat);
    goggleStrap.rotation.x = Math.PI / 2 - 0.22;
    goggleStrap.position.set(0, 0.095, -0.006);
    const bridge = new THREE.Mesh(this._makeBevelBox(0.042, 0.024, 0.025, 0.005), this.darkMat);
    bridge.position.set(0, 0.098, 0.142);
    bridge.rotation.x = -0.22;
    this.headGroup.add(goggleStrap, bridge);
    for (const sx of [-1, 1]) {
      const housing = new THREE.Mesh(
        this._makeBevelBox(0.08, 0.054, 0.042, 0.01),
        this.visorShellMat
      );
      housing.position.set(sx * 0.054, 0.098, 0.14);
      housing.rotation.set(-0.22, sx * 0.18, 0);
      const lens = new THREE.Mesh(
        this._makeBevelBox(0.064, 0.038, 0.016, 0.005),
        this.visorMat
      );
      lens.position.set(sx * 0.054, 0.1, 0.158);
      lens.rotation.set(-0.22, sx * 0.18, 0);
      this.headGroup.add(housing, lens);
    }
  }

  applyColors({ coatColor, visorColor, antennaColor, bootColor } = {}) {
    const cfg = this.charCfg;
    this.coatMat.color.set(coatColor || cfg.coatColor);
    const vc = visorColor || cfg.visorColor;
    this.visorMat.color.set(vc);
    this.visorMat.emissive.set(vc);
    const ac = antennaColor || cfg.antennaColor;
    this.antennaMat.color.set(ac);
    this.antennaMat.emissive.set(ac);
    const bc = bootColor || cfg.bootColor;
    this.bootMat.color.set(bc);
  }

  setOpacity(alpha) {
    if (Math.abs(this._opacity - alpha) < 0.02) return;
    this._opacity = alpha;
    const isTrans = alpha < 0.98;
    for (const m of this.fadeMats) {
      m.transparent = isTrans;
      m.opacity = alpha;
    }
    this.puppy?.setOpacity(alpha);
    this.pikachu?.setOpacity(alpha);
    this.charizard?.setOpacity(alpha);
    this.greninja?.setOpacity(alpha);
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
    const durations = {
      backflip: 1.35,
      bhangra: 3.6,
      bharatnatyam: 4.0,
      garba: 4.0,
    };
    this.emoteId = id;
    this.emoteDuration = durations[id] || 2.0;
    this.emoteTimer = this.emoteDuration;
    this.puppy?.triggerPlayBow();
    this.pikachu?.triggerPlayBow();
    if (id === 'backflip') {
      this.charizard?.triggerBackflip();
      this.greninja?.triggerBackflip();
    } else {
      this.charizard?.triggerPlayBow();
      this.greninja?.triggerPlayBow();
    }
  }

  triggerCompanionSkill(opts = {}) {
    this.charizard?.triggerSignatureSkill();
    this.greninja?.triggerSignatureSkill();
    this.pikachu?.triggerSignatureSkill();
    this.puppy?.triggerPlayBow();
    if (!opts.vehicleMounted && (!this.emoteTimer || this.emoteTimer <= 0)) {
      this.emoteId = 'backflip';
      this.emoteDuration = 1.35;
      this.emoteTimer = 1.35;
    }
  }

  triggerFidget(id) {
    this.fidgetId = id;
    this.fidgetTimer = 1.8;
  }

  setWeaponSlot(slotIdx) {
    this._weaponSlot = slotIdx;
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
      aimTargetPos = null,
      vehicleMounted = false,
      vehiclePillion = false,
      vehicleKind = 'bike',
      vehicleSteer = 0,
      groundHeightFn = null,
      puppyLobbySideOffset = 0.72,
    } = opts;

    // Holster gun while gripping motorcycle handlebars or performing dances/backflip
    const danceOrFlip =
      this.emoteTimer > 0 &&
      (this.emoteId === 'bhangra' ||
        this.emoteId === 'bharatnatyam' ||
        this.emoteId === 'garba' ||
        this.emoteId === 'backflip' ||
        this.emoteId === 'wave' ||
        this.emoteId === 'victory' ||
        this.emoteId === 'cheer');
    this.weaponHolder.visible = !vehicleMounted && !danceOrFlip;

    if (this.meleeSwing > 0) this.meleeSwing = Math.max(0, this.meleeSwing - dt * 3.5);
    if (this.fireImpulse > 0) this.fireImpulse = Math.max(0, this.fireImpulse - dt * 10);
    if (this.visorMat) {
      const targetGlow = 1.2 + this.fireImpulse * 1.65 + (this.meleeSwing > 0 ? 1.1 : 0) + (this.emoteTimer > 0 ? 0.65 : 0);
      this.visorMat.emissiveIntensity = THREE.MathUtils.lerp(
        this.visorMat.emissiveIntensity,
        targetGlow,
        1 - Math.exp(-18 * dt)
      );
    }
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
    else if (vehiclePillion) mode = 'pillion';
    else if (vehicleMounted) mode = 'vehicle';
    else if (ctrl?.sliding) mode = 'slide';
    else if (ctrl?.vaulting) mode = 'vault';
    else if (ctrl?.prone) mode = 'prone';
    else if (ctrl?.crouching) mode = 'crouch';

    let footDeltaL = 0;
    let footDeltaR = 0;
    let slopeClearance = 0;
    if (!lobbyRoam && (mode === 'ground' || mode === 'crouch' || mode === 'slide') && ctrl && ctrl.grounded) {
      const refY = Math.max(Terrain.getSupportHeightAt(ctrl.pos.x, ctrl.pos.z), ctrl.renderPos?.y || ctrl.pos.y);
      const cosY = Math.cos(ctrl.yaw);
      const sinY = Math.sin(ctrl.yaw);
      const lx = ctrl.pos.x + cosY * 0.18;
      const lz = ctrl.pos.z - sinY * 0.18;
      const rx = ctrl.pos.x - cosY * 0.18;
      const rz = ctrl.pos.z + sinY * 0.18;
      footDeltaL = Terrain.getSupportHeightAt(lx, lz) - refY;
      footDeltaR = Terrain.getSupportHeightAt(rx, rz) - refY;
      // Sample full stride envelope ahead & behind on support deck/hills so swinging toes NEVER clip ground!
      const fY = Terrain.getSupportHeightAt(ctrl.pos.x + sinY * 0.48, ctrl.pos.z + cosY * 0.48) - refY;
      const bY = Terrain.getSupportHeightAt(ctrl.pos.x - sinY * 0.48, ctrl.pos.z - cosY * 0.48) - refY;
      slopeClearance = Math.max(0, footDeltaL, footDeltaR, fY, bY);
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
      localMoveX: ctrl ? ctrl.localMoveX || 0 : 0,
      localMoveZ: ctrl ? ctrl.localMoveZ || 0 : 0,
      isAirborne: ctrl ? !!ctrl.isAirborne : false,
      vertVel: ctrl ? ctrl.vel.y : 0,
      isAiming: ctrl ? ctrl.isAiming : false,
      isFiring,
      aimPitch,
      turnLean: vehicleMounted
        ? vehicleSteer * 1.1
        : (ctrl?.turnRateSmooth || 0) * 0.32 + turnRate * 0.08 + (ctrl?.peekOffset || 0) * 1.4,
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
      doubleJumpT: ctrl && ctrl.doubleJumpTimer > 0 ? 1 - ctrl.doubleJumpTimer / 0.52 : 0,
      landSquash: ctrl && ctrl.landSquashTimer > 0 ? Math.sin((ctrl.landSquashTimer / 0.26) * Math.PI) : 0,
      vehicleKind,
    });

    // Exact sagittal 2-link heel & toe sole clearance including pelvisPitch tilt & pad slope deltas!
    let pelvisY = 0.89 + pose.bodyY;
    if ((mode === 'ground' || mode === 'crouch' || mode === 'lobby') && !this.emoteTimer) {
      const pPitch = pose.pelvisPitch || 0;
      const legMaxDrop = (legX, legZ, kneeX) => {
        const cosZ = Math.cos(legZ);
        const a1 = pPitch + legX;
        const a2 = a1 + kneeX;
        const kneeDrop = 0.06 * Math.cos(pPitch) + 0.38 * Math.cos(a1) * cosZ;
        const heelDrop = kneeDrop + (0.422 * Math.cos(a2) - 0.09 * Math.sin(a2)) * cosZ;
        const toeDrop = kneeDrop + (0.422 * Math.cos(a2) + 0.168 * Math.sin(a2)) * cosZ;
        return Math.max(heelDrop, toeDrop);
      };
      const reachL = legMaxDrop(pose.lLegX, pose.lLegZ, pose.lKneeX);
      const reachR = legMaxDrop(pose.rLegX, pose.rLegZ, pose.rKneeX);
      const minPelvisY = Math.max(reachL, reachR) + Math.min(0.32, slopeClearance * 0.95) + 0.035;
      if (pelvisY < minPelvisY) pelvisY = minPelvisY;
    }
    this._smoothPelvisY =
      pelvisY >= this._smoothPelvisY
        ? THREE.MathUtils.lerp(this._smoothPelvisY, pelvisY, 1 - Math.exp(-36 * dt))
        : THREE.MathUtils.lerp(this._smoothPelvisY, pelvisY, 1 - Math.exp(-22 * dt));
    this.pelvisGroup.position.y = mode === 'vehicle' || mode === 'pillion' || this.emoteTimer ? pelvisY : this._smoothPelvisY;
    this.pelvisGroup.rotation.set(pose.pelvisPitch, pose.pelvisYaw || 0, pose.pelvisRoll);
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
    // Exact world-space crosshair target alignment when aiming/firing so barrel & laser always point straight at crosshair!
    const netArmPitch = pose.pelvisPitch + pose.torsoPitch + pose.rArmX + pose.rForearmX;
    const aimingNow = (mode === 'ground' || mode === 'crouch' || mode === 'prone') && (ctrl?.isAiming || isFiring);
    if (this.aimLaser) this.aimLaser.visible = aimingNow && this.rifleMesh.visible;
    if (aimingNow && aimTargetPos) {
      this.root.updateMatrixWorld(true);
      this.weaponHolder.lookAt(aimTargetPos);
      this.weaponHolder.rotateX(pose.weaponKickPitch);
    } else if (aimingNow) {
      this.weaponHolder.rotation.set(-netArmPitch + aimPitch * 0.92 + pose.weaponKickPitch, 0.04, 0);
    } else if (mode === 'lobby') {
      this.weaponHolder.rotation.set(-netArmPitch + 0.34 + pose.weaponKickPitch, 0.24, 0);
    } else {
      this.weaponHolder.rotation.set(-netArmPitch + 0.26 + pose.weaponKickPitch, 0.16, 0);
    }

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

    if (this.withCompanion) {
      const compHidden = mode === 'freefall' || mode === 'parachute';
      if (this.puppy) {
        this.puppy.update(dt, elapsed, this.root.position, this.root.rotation.y, ctrl ? ctrl.speedRatio : 0, {
          lobbyMode: lobbyMode && !lobbyRoam,
          hidden: compHidden,
          crouching: mode === 'crouch' || mode === 'prone',
          groundHeightFn: groundHeightFn || Terrain.getHeightAt,
          lobbySideOffset: puppyLobbySideOffset,
        });
      } else if (this.pikachu) {
        this.pikachu.update(dt, elapsed, this.root.position, this.root.rotation.y, ctrl ? ctrl.speedRatio : 0, {
          lobbyMode: lobbyMode && !lobbyRoam,
          hidden: compHidden,
          vehicleMounted,
          groundHeightFn: groundHeightFn || Terrain.getHeightAt,
          lobbySideOffset: puppyLobbySideOffset,
        });
      } else if (this.charizard) {
        this.charizard.update(dt, elapsed, this.root.position, this.root.rotation.y, ctrl ? ctrl.speedRatio : 0, {
          lobbyMode: lobbyMode && !lobbyRoam,
          hidden: compHidden,
          vehicleMounted,
          groundHeightFn: groundHeightFn || Terrain.getHeightAt,
          lobbySideOffset: puppyLobbySideOffset + 0.1,
        });
      } else if (this.greninja) {
        this.greninja.update(dt, elapsed, this.root.position, this.root.rotation.y, ctrl ? ctrl.speedRatio : 0, {
          lobbyMode: lobbyMode && !lobbyRoam,
          hidden: compHidden,
          vehicleMounted,
          groundHeightFn: groundHeightFn || Terrain.getHeightAt,
          lobbySideOffset: puppyLobbySideOffset,
        });
      } else {
        this.droneGroup.position.copy(this.secondary.dronePos);
        this.droneMesh.rotation.y = elapsed * 2.2;
        this.droneMesh.rotation.z = Math.sin(elapsed * 2.1) * 0.16;
      }
    }
  }

  dispose() {
    this.clearRagdoll();
    this.scene.remove(this.root);
    this.scene.remove(this.droneGroup);
    this.puppy?.dispose();
    this.pikachu?.dispose();
    this.charizard?.dispose();
    this.greninja?.dispose();
    this.puppy = null;
    this.pikachu = null;
    this.charizard = null;
    this.greninja = null;
    for (const d of this.disposables) d.dispose();
  }
}
