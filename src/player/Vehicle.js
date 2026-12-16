import * as THREE from 'three';
import { Terrain } from '../world/Terrain.js';
import { WORLD_PLAY_LIMIT } from '../resume/Stations.config.js';
import { MODES } from '../core/State.js';

const BIKE_COLORS = [
  { frame: 0x162133, accent: 0x22e6ff },
  { frame: 0x2b1720, accent: 0xf59e0b },
  { frame: 0x142620, accent: 0x37ff8b },
  { frame: 0x1f1a33, accent: 0xa78bfa },
];

const CAR_COLORS = [
  { frame: 0x0f1f3d, accent: 0x22e6ff },
  { frame: 0x2e0f1d, accent: 0xff3b6b },
  { frame: 0x102822, accent: 0x37ff8b },
];

/**
 * Multi-Vehicle Tactical Fleet System (CYBER-MOTO X9 Superbike & VORTEX-GT Supercar).
 * - Exact 3D anchor transform sync between chassis, driver, and co-pilot/pillion passenger
 * - [E] Mount / Dismount anywhere (Drop-On / Drop-Off)
 * - [WASD] Drive & Steer · [Shift] Nitro Boost · [C] Power Wheelie (Bike) / Power-Drift (Car)
 * - [Space] Stunt Ramp Jump · Mid-Air [W/S] Backflip/Frontflip · Mid-Air [A/D] 360° Barrel Roll
 */
export class Vehicle {
  constructor(scene, physics = null, fx = null, onStunt = null) {
    this.scene = scene;
    this.physics = physics;
    this.fx = fx;
    this.onStunt = onStunt;
    this.pillionAnim = null;

    this.mounted = false;
    this.activeBike = null;
    this.speed = 0;
    this.steerInput = 0;
    this.leanAngle = 0;
    this.turnRate = 0;
    this.driftAngle = 0;
    this.drifting = false;
    this._driftBoostTimer = 0;
    this.boostFuel = 100;
    this.boosting = false;
    this._scrapeFxTimer = 0;
    this._driftFxTimer = 0;
    this._suspBounce = 0;
    this._suspVel = 0;
    this._accelPitch = 0;

    // Stunt & airborne physics state
    this.airY = 0;
    this.airVelY = 0;
    this.grounded = true;
    this.wheeliePitch = 0;
    this.airPitchSpin = 0;
    this.airRollSpin = 0;
    this._flipAccum = 0;
    this._rollAccum = 0;
    this._wheelieTimer = 0;
    this._wheelieRewarded = false;
    this._jumpCooldown = 0;
    this._slopePitch = 0;
    this.justLandedImpact = 0;

    this._riderPos = new THREE.Vector3();
    this._riderQuat = new THREE.Quaternion();
    this._pillionPos = new THREE.Vector3();
    this._pillionQuat = new THREE.Quaternion();

    this.disposables = [];
    this.bikes = [];
    this._colliderEntry = this.physics ? this.physics.createVehicleCollider(0, 5, 0, 0.54, 0.35) : null;

    this._initSharedMaterials();
    this._spawnFleet();
  }

  setPillionAnim(anim) {
    this.pillionAnim = anim;
    if (this.pillionAnim) {
      this.pillionAnim.root.visible = this.mounted;
    }
  }

  _track(res) {
    this.disposables.push(res);
    return res;
  }

  _initSharedMaterials() {
    this.tireMat = this._track(new THREE.MeshStandardMaterial({ color: 0x101318, roughness: 0.84, metalness: 0.12 }));
    this.alloyMat = this._track(
      new THREE.MeshStandardMaterial({ color: 0xa6b5c8, roughness: 0.2, metalness: 0.92, envMapIntensity: 1.55 })
    );
    this.seatMat = this._track(new THREE.MeshStandardMaterial({ color: 0x17181c, roughness: 0.7, metalness: 0.08 }));
    this.darkMat = this._track(new THREE.MeshStandardMaterial({ color: 0x0d121a, roughness: 0.4, metalness: 0.62, envMapIntensity: 1.25 }));
    this.headlightMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0xe0f2fe,
        emissive: 0xbae6fd,
        emissiveIntensity: 1.4,
        roughness: 0.1,
      })
    );
    this.tailMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0xff3355,
        emissive: 0xff3355,
        emissiveIntensity: 0.9,
        roughness: 0.2,
      })
    );
    this.windscreenMat = this._track(
      new THREE.MeshPhysicalMaterial({
        color: 0x0b1526,
        roughness: 0.08,
        metalness: 0.35,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.8,
      })
    );
  }

  _buildBikeMesh(palette) {
    const group = new THREE.Group();
    const bodyTilt = new THREE.Group();
    bodyTilt.rotation.order = 'YXZ';
    group.add(bodyTilt);

    const frameMat = this._track(
      new THREE.MeshStandardMaterial({
        color: palette.frame,
        roughness: 0.16,
        metalness: 0.85,
        envMapIntensity: 1.75,
      })
    );
    const accentMat = this._track(
      new THREE.MeshStandardMaterial({
        color: palette.accent,
        emissive: palette.accent,
        emissiveIntensity: 0.85,
        roughness: 0.22,
      })
    );

    const makeWheel = (zPos) => {
      const wheelPivot = new THREE.Group();
      wheelPivot.position.set(0, 0.37, zPos);

      const tire = new THREE.Mesh(this._track(new THREE.TorusGeometry(0.28, 0.088, 12, 24)), this.tireMat);
      tire.rotation.y = Math.PI / 2;
      tire.castShadow = true;

      const rim = new THREE.Mesh(this._track(new THREE.CylinderGeometry(0.19, 0.19, 0.1, 14)), this.alloyMat);
      rim.rotation.z = Math.PI / 2;

      const disc = new THREE.Mesh(this._track(new THREE.CylinderGeometry(0.145, 0.145, 0.115, 12)), this.darkMat);
      disc.rotation.z = Math.PI / 2;

      const caliper = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.08, 0.08, 0.07)), accentMat);
      caliper.position.set(0, 0.09, -0.09);

      const rimRing = new THREE.Mesh(this._track(new THREE.TorusGeometry(0.21, 0.014, 6, 20)), accentMat);
      rimRing.rotation.y = Math.PI / 2;

      wheelPivot.add(tire, rim, disc, caliper, rimRing);
      bodyTilt.add(wheelPivot);
      return wheelPivot;
    };

    const frontWheel = makeWheel(-0.84);
    const rearWheel = makeWheel(0.78);

    // Front Aero Fender + Rear Tire Hugger
    const fenderF = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.18, 0.05, 0.38)), frameMat);
    fenderF.position.set(0, 0.65, -0.84);
    fenderF.rotation.x = -0.18;

    const huggerR = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.19, 0.05, 0.34)), this.darkMat);
    huggerR.position.set(0, 0.63, 0.7);
    huggerR.rotation.x = 0.28;

    // Chassis Twin-Turbo Engine Core + Longer Two-Up Subframe + Aero Winglets
    const engine = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.32, 0.34, 0.66)), this.darkMat);
    engine.position.set(0, 0.44, 0.02);
    engine.castShadow = true;

    const turboCore = new THREE.Mesh(this._track(new THREE.CylinderGeometry(0.08, 0.08, 0.36, 12)), accentMat);
    turboCore.rotation.z = Math.PI / 2;
    turboCore.position.set(0, 0.44, -0.02);

    const swingarm = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.24, 0.08, 0.72)), this.alloyMat);
    swingarm.position.set(0, 0.35, 0.48);

    const tank = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.38, 0.24, 0.58)), frameMat);
    tank.position.set(0, 0.74, -0.2);
    tank.rotation.x = 0.14;
    tank.castShadow = true;

    const fairing = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.36, 0.3, 0.52)), frameMat);
    fairing.position.set(0, 0.77, -0.62);
    fairing.rotation.x = -0.34;
    fairing.castShadow = true;

    for (const sx of [-1, 1]) {
      const sideCowl = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.06, 0.24, 0.66)), frameMat);
      sideCowl.position.set(sx * 0.2, 0.56, -0.28);
      sideCowl.rotation.y = sx * -0.1;
      const winglet = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.18, 0.03, 0.22)), accentMat);
      winglet.position.set(sx * 0.25, 0.66, -0.58);
      winglet.rotation.z = sx * 0.22;
      bodyTilt.add(sideCowl, winglet);
    }

    const windscreen = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.28, 0.24, 0.04)), this.windscreenMat);
    windscreen.position.set(0, 0.97, -0.66);
    windscreen.rotation.x = -0.68;

    bodyTilt.add(fenderF, huggerR, turboCore);

    const stripeL = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.02, 0.04, 0.82)), accentMat);
    stripeL.position.set(0.185, 0.74, -0.24);
    const stripeR = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.02, 0.04, 0.82)), accentMat);
    stripeR.position.set(-0.185, 0.74, -0.24);

    // Dual Tandem Two-Up Saddle Seat (Driver front + Pillion passenger rear!)
    const seat = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.29, 0.11, 0.78)), this.seatMat);
    seat.position.set(0, 0.69, 0.32);
    seat.rotation.x = -0.05;

    const pillionPad = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.26, 0.08, 0.34)), this.seatMat);
    pillionPad.position.set(0, 0.75, 0.58);
    pillionPad.rotation.x = 0.08;

    const tailCowl = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.25, 0.13, 0.36)), frameMat);
    tailCowl.position.set(0, 0.76, 0.78);
    tailCowl.rotation.x = -0.18;

    // Exact World-Transform Anchors for Driver & Pillion Passenger!
    // Human models face +Z locally while motorcycle faces -Z, so rotate anchors Math.PI on Y
    const riderAnchor = new THREE.Object3D();
    riderAnchor.position.set(0, 0.29, 0.12);
    riderAnchor.rotation.y = Math.PI;
    bodyTilt.add(riderAnchor);

    const pillionAnchor = new THREE.Object3D();
    pillionAnchor.position.set(0, 0.36, 0.56);
    pillionAnchor.rotation.y = Math.PI;
    bodyTilt.add(pillionAnchor);

    // Front Fork & Wide Handlebars
    const forkGroup = new THREE.Group();
    forkGroup.position.set(0, 0.72, -0.66);
    for (const sx of [-0.11, 0.11]) {
      const forkTube = new THREE.Mesh(this._track(new THREE.CylinderGeometry(0.026, 0.026, 0.68, 8)), this.alloyMat);
      forkTube.position.set(sx, -0.14, -0.08);
      forkTube.rotation.x = 0.36;
      forkGroup.add(forkTube);
    }
    const barCenter = new THREE.Mesh(this._track(new THREE.CylinderGeometry(0.018, 0.018, 0.68, 8)), this.darkMat);
    barCenter.rotation.z = Math.PI / 2;
    barCenter.position.set(0, 0.24, 0.06);
    for (const sx of [-0.32, 0.32]) {
      const grip = new THREE.Mesh(this._track(new THREE.CylinderGeometry(0.024, 0.024, 0.14, 8)), this.seatMat);
      grip.rotation.z = Math.PI / 2;
      grip.position.set(sx, 0.24, 0.06);
      forkGroup.add(grip);
    }
    const dash = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.16, 0.06, 0.04)), accentMat);
    dash.position.set(0, 0.24, -0.04);
    dash.rotation.x = -0.45;
    forkGroup.add(barCenter, dash);

    const headlight = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.24, 0.09, 0.06)), this.headlightMat);
    headlight.position.set(0, 0.72, -0.86);
    const beamGeo = this._track(new THREE.ConeGeometry(0.95, 5.2, 16, 1, true));
    beamGeo.rotateX(Math.PI / 2);
    const beamMat = this._track(
      new THREE.MeshBasicMaterial({
        color: 0xbae6fd,
        transparent: true,
        opacity: 0.11,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    const headBeam = new THREE.Mesh(beamGeo, beamMat);
    headBeam.position.set(0, 0.52, -3.45);
    const taillight = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.18, 0.06, 0.05)), this.tailMat);
    taillight.position.set(0, 0.77, 0.96);

    for (const sx of [-0.17, 0.17]) {
      const coolantPipe = new THREE.Mesh(this._track(new THREE.CylinderGeometry(0.016, 0.016, 0.44, 8)), accentMat);
      coolantPipe.rotation.x = Math.PI / 2 - 0.35;
      coolantPipe.position.set(sx * 0.9, 0.56, -0.14);

      const shock = new THREE.Mesh(this._track(new THREE.CylinderGeometry(0.025, 0.025, 0.34, 8)), accentMat);
      shock.position.set(sx * 0.72, 0.52, 0.45);
      shock.rotation.x = 0.45;
      bodyTilt.add(coolantPipe, shock);
    }

    const flames = [];
    for (const sx of [-0.17, 0.17]) {
      const pipe = new THREE.Mesh(this._track(new THREE.CylinderGeometry(0.038, 0.048, 0.58, 12)), this.alloyMat);
      pipe.rotation.x = Math.PI / 2 - 0.14;
      pipe.position.set(sx, 0.44, 0.56);

      const flameGeo = this._track(new THREE.ConeGeometry(0.042, 0.42, 10));
      flameGeo.rotateX(Math.PI / 2);
      const flameMat = this._track(
        new THREE.MeshBasicMaterial({
          color: palette.accent,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const flame = new THREE.Mesh(flameGeo, flameMat);
      flame.position.set(sx, 0.47, 1.0);
      flame.visible = false;
      flames.push(flame);
      bodyTilt.add(pipe, flame);
    }

    const beacon = new THREE.Mesh(this._track(new THREE.OctahedronGeometry(0.13, 0)), accentMat);
    beacon.position.set(0, 1.55, 0);

    // Neon Chassis Ground Underglow Ring
    const ugGeo = this._track(new THREE.RingGeometry(0.45, 1.05, 24));
    ugGeo.rotateX(-Math.PI / 2);
    const ugMat = this._track(
      new THREE.MeshBasicMaterial({
        color: palette.accent,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    const underglow = new THREE.Mesh(ugGeo, ugMat);
    underglow.position.set(0, 0.04, 0);
    underglow.scale.set(0.85, 1, 1.55);

    bodyTilt.add(
      engine,
      swingarm,
      tank,
      fairing,
      windscreen,
      stripeL,
      stripeR,
      seat,
      pillionPad,
      tailCowl,
      forkGroup,
      headlight,
      headBeam,
      taillight
    );
    group.add(beacon, underglow);

    return {
      kind: 'bike',
      label: 'CYBER-MOTO X9',
      group,
      bodyTilt,
      frontWheel,
      rearWheel,
      forkGroup,
      beacon,
      underglow,
      underglowMat: ugMat,
      flames,
      riderAnchor,
      pillionAnchor,
    };
  }

  _buildCarMesh(palette) {
    const group = new THREE.Group();
    const bodyTilt = new THREE.Group();
    bodyTilt.rotation.order = 'YXZ';
    group.add(bodyTilt);

    const bodyMat = this._track(
      new THREE.MeshStandardMaterial({
        color: palette.frame,
        roughness: 0.15,
        metalness: 0.86,
        envMapIntensity: 1.8,
      })
    );
    const accentMat = this._track(
      new THREE.MeshStandardMaterial({
        color: palette.accent,
        emissive: palette.accent,
        emissiveIntensity: 0.88,
        roughness: 0.22,
      })
    );

    // 4 Wide Performance Wheels with Steerable Front Knuckles
    const makeCarWheel = (xPos, zPos, steerable = false) => {
      const knuckle = new THREE.Group();
      knuckle.position.set(xPos, 0.36, zPos);
      const wheelPivot = new THREE.Group();

      const tire = new THREE.Mesh(this._track(new THREE.CylinderGeometry(0.35, 0.35, 0.28, 18)), this.tireMat);
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;

      const rim = new THREE.Mesh(this._track(new THREE.CylinderGeometry(0.22, 0.22, 0.295, 12)), this.alloyMat);
      rim.rotation.z = Math.PI / 2;

      const rimRing = new THREE.Mesh(this._track(new THREE.TorusGeometry(0.225, 0.016, 6, 20)), accentMat);
      rimRing.rotation.y = Math.PI / 2;
      rimRing.position.x = xPos < 0 ? -0.14 : 0.14;

      const caliper = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.1, 0.1, 0.08)), accentMat);
      caliper.position.set(xPos < 0 ? -0.06 : 0.06, 0.09, -0.09);

      wheelPivot.add(tire, rim, rimRing, caliper);
      knuckle.add(wheelPivot);
      bodyTilt.add(knuckle);
      return { knuckle: steerable ? knuckle : null, wheelPivot };
    };

    const fl = makeCarWheel(-0.92, -1.32, true);
    const fr = makeCarWheel(0.92, -1.32, true);
    const rl = makeCarWheel(-0.94, 1.32, false);
    const rr = makeCarWheel(0.94, 1.32, false);

    // Carbon Floor Pan + Front Aero Splitter + Side Skirts + Rear Diffuser
    const chassis = new THREE.Mesh(this._track(new THREE.BoxGeometry(1.96, 0.18, 4.1)), this.darkMat);
    chassis.position.set(0, 0.27, 0);
    chassis.castShadow = true;

    const splitter = new THREE.Mesh(this._track(new THREE.BoxGeometry(2.04, 0.06, 0.42)), this.darkMat);
    splitter.position.set(0, 0.19, -2.02);

    const splitterAccent = new THREE.Mesh(this._track(new THREE.BoxGeometry(1.96, 0.03, 0.05)), accentMat);
    splitterAccent.position.set(0, 0.2, -2.22);

    const diffuser = new THREE.Mesh(this._track(new THREE.BoxGeometry(1.88, 0.18, 0.28)), this.darkMat);
    diffuser.position.set(0, 0.24, 2.02);

    for (const sx of [-1, 1]) {
      const skirt = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.12, 0.1, 2.0)), this.darkMat);
      skirt.position.set(sx * 0.99, 0.2, 0);
      const skirtNeon = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.03, 0.03, 1.85)), accentMat);
      skirtNeon.position.set(sx * 1.05, 0.2, 0);
      const fender = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.32, 0.34, 3.85)), bodyMat);
      fender.position.set(sx * 0.84, 0.56, -0.02);
      fender.castShadow = true;
      const door = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.14, 0.36, 1.48)), bodyMat);
      door.position.set(sx * 0.94, 0.55, 0.02);
      bodyTilt.add(skirt, skirtNeon, fender, door);
    }

    // Wedge Nose Hood + Rear Mid-Engine Cover + Glass Louver
    const hood = new THREE.Mesh(this._track(new THREE.BoxGeometry(1.48, 0.22, 1.55)), bodyMat);
    hood.position.set(0, 0.56, -1.32);
    hood.rotation.x = 0.14;
    hood.castShadow = true;

    const noseTrim = new THREE.Mesh(this._track(new THREE.BoxGeometry(1.5, 0.05, 0.08)), accentMat);
    noseTrim.position.set(0, 0.44, -2.08);

    const rearDeck = new THREE.Mesh(this._track(new THREE.BoxGeometry(1.56, 0.3, 1.38)), bodyMat);
    rearDeck.position.set(0, 0.67, 1.32);
    rearDeck.castShadow = true;

    const engineCore = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.76, 0.12, 0.72)), accentMat);
    engineCore.position.set(0, 0.81, 1.28);

    const louverGlass = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.92, 0.05, 0.88)), this.windscreenMat);
    louverGlass.position.set(0, 0.84, 1.28);
    louverGlass.rotation.x = 0.08;

    // Smoked-Glass Targa Canopy & Twin Roll Hoops
    const windshield = new THREE.Mesh(this._track(new THREE.BoxGeometry(1.48, 0.46, 0.06)), this.windscreenMat);
    windshield.position.set(0, 0.9, -0.48);
    windshield.rotation.x = -0.92;

    const rollBar = new THREE.Mesh(this._track(new THREE.BoxGeometry(1.46, 0.1, 0.14)), bodyMat);
    rollBar.position.set(0, 1.07, 0.56);

    for (const sx of [-0.66, 0.66]) {
      const pillar = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.08, 0.08, 0.88)), bodyMat);
      pillar.position.set(sx, 1.04, 0.06);
      pillar.rotation.x = -0.06;
      bodyTilt.add(pillar);
    }

    // Open Cockpit Tub + Dual Racing Bucket Seats + Steering Wheel
    const tub = new THREE.Mesh(this._track(new THREE.BoxGeometry(1.42, 0.14, 1.3)), this.darkMat);
    tub.position.set(0, 0.34, 0.08);

    const dash = new THREE.Mesh(this._track(new THREE.BoxGeometry(1.42, 0.24, 0.38)), this.darkMat);
    dash.position.set(0, 0.66, -0.45);

    const dashScreen = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.46, 0.09, 0.04)), accentMat);
    dashScreen.position.set(-0.22, 0.74, -0.34);

    for (const sx of [-0.42, 0.42]) {
      const seatBase = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.42, 0.12, 0.48)), this.seatMat);
      seatBase.position.set(sx, 0.44, 0.12);
      const seatBack = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.42, 0.54, 0.12)), this.seatMat);
      seatBack.position.set(sx, 0.68, 0.34);
      seatBack.rotation.x = 0.18;
      bodyTilt.add(seatBase, seatBack);
    }

    // Steering Wheel Group (uses forkGroup slot cleanly for rotational steering angle)
    const forkGroup = new THREE.Group();
    forkGroup.position.set(-0.42, 0.71, -0.26);
    const wheelRim = new THREE.Mesh(this._track(new THREE.TorusGeometry(0.13, 0.018, 8, 18)), this.seatMat);
    const wheelHub = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.14, 0.035, 0.03)), accentMat);
    forkGroup.add(wheelRim, wheelHub);

    // GT Carbon Rear Wing Spoiler
    for (const sx of [-0.52, 0.52]) {
      const pylon = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.05, 0.26, 0.2)), this.darkMat);
      pylon.position.set(sx, 0.94, 1.86);
      pylon.rotation.x = 0.22;
      bodyTilt.add(pylon);
    }
    const wingBlade = new THREE.Mesh(this._track(new THREE.BoxGeometry(1.94, 0.05, 0.3)), this.darkMat);
    wingBlade.position.set(0, 1.07, 1.9);
    wingBlade.rotation.x = -0.12;
    wingBlade.castShadow = true;
    const wingEdge = new THREE.Mesh(this._track(new THREE.BoxGeometry(1.96, 0.025, 0.04)), accentMat);
    wingEdge.position.set(0, 1.09, 2.04);

    // Side-by-side Driver & Co-Pilot Anchors
    const riderAnchor = new THREE.Object3D();
    riderAnchor.position.set(-0.42, 0.08, 0.08);
    riderAnchor.rotation.y = Math.PI;
    bodyTilt.add(riderAnchor);

    const pillionAnchor = new THREE.Object3D();
    pillionAnchor.position.set(0.42, 0.08, 0.1);
    pillionAnchor.rotation.y = Math.PI;
    bodyTilt.add(pillionAnchor);

    // Dual Volumetric Headlights + Full-Width LED Taillight Strip
    for (const sx of [-0.66, 0.66]) {
      const hl = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.3, 0.08, 0.06)), this.headlightMat);
      hl.position.set(sx, 0.5, -2.07);
      const beamGeo = this._track(new THREE.ConeGeometry(1.05, 6.2, 16, 1, true));
      beamGeo.rotateX(Math.PI / 2);
      const beamMat = this._track(
        new THREE.MeshBasicMaterial({
          color: 0xbae6fd,
          transparent: true,
          opacity: 0.1,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      const headBeam = new THREE.Mesh(beamGeo, beamMat);
      headBeam.position.set(sx, 0.42, -5.1);
      bodyTilt.add(hl, headBeam);
    }

    const taillight = new THREE.Mesh(this._track(new THREE.BoxGeometry(1.66, 0.075, 0.06)), this.tailMat);
    taillight.position.set(0, 0.72, 2.03);

    // Quad Titanium Exhausts + Afterburner Flames
    const flames = [];
    for (const sx of [-0.52, -0.34, 0.34, 0.52]) {
      const pipe = new THREE.Mesh(this._track(new THREE.CylinderGeometry(0.045, 0.045, 0.24, 10)), this.alloyMat);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(sx, 0.28, 2.06);

      const flameGeo = this._track(new THREE.ConeGeometry(0.048, 0.48, 10));
      flameGeo.rotateX(Math.PI / 2);
      const flameMat = this._track(
        new THREE.MeshBasicMaterial({
          color: palette.accent,
          transparent: true,
          opacity: 0.88,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const flame = new THREE.Mesh(flameGeo, flameMat);
      flame.position.set(sx, 0.28, 2.34);
      flame.visible = false;
      flames.push(flame);
      bodyTilt.add(pipe, flame);
    }

    const beacon = new THREE.Mesh(this._track(new THREE.OctahedronGeometry(0.16, 0)), accentMat);
    beacon.position.set(0, 1.85, 0);

    const ugGeo = this._track(new THREE.RingGeometry(0.65, 1.15, 24));
    ugGeo.rotateX(-Math.PI / 2);
    const ugMat = this._track(
      new THREE.MeshBasicMaterial({
        color: palette.accent,
        transparent: true,
        opacity: 0.26,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    const underglow = new THREE.Mesh(ugGeo, ugMat);
    underglow.position.set(0, 0.04, 0);
    underglow.scale.set(1.85, 1, 3.8);

    bodyTilt.add(
      chassis,
      splitter,
      splitterAccent,
      diffuser,
      hood,
      noseTrim,
      rearDeck,
      engineCore,
      louverGlass,
      windshield,
      rollBar,
      tub,
      dash,
      dashScreen,
      forkGroup,
      wingBlade,
      wingEdge,
      taillight
    );
    group.add(beacon, underglow);

    return {
      kind: 'car',
      label: 'VORTEX-GT SUPERCAR',
      group,
      bodyTilt,
      frontWheel: fl.wheelPivot,
      rearWheel: rl.wheelPivot,
      steerFL: fl.knuckle,
      steerFR: fr.knuckle,
      wheelFL: fl.wheelPivot,
      wheelFR: fr.wheelPivot,
      wheelRL: rl.wheelPivot,
      wheelRR: rr.wheelPivot,
      forkGroup,
      beacon,
      underglow,
      underglowMat: ugMat,
      flames,
      riderAnchor,
      pillionAnchor,
    };
  }

  _spawnFleet() {
    const spots = [
      { kind: 'bike', x: 0, z: 15.8, yaw: Math.PI },
      { kind: 'car', x: 6.8, z: 16.4, yaw: Math.PI * 0.92 },
      { kind: 'bike', x: -55, z: 34, yaw: 1.1 },
      { kind: 'car', x: 62, z: -45, yaw: -0.7 },
      { kind: 'bike', x: 0, z: 118, yaw: Math.PI },
      { kind: 'car', x: -12, z: 132, yaw: Math.PI * 0.95 },
    ];
    let bikeIdx = 0;
    let carIdx = 0;
    spots.forEach((sp, i) => {
      const meshParts =
        sp.kind === 'car'
          ? this._buildCarMesh(CAR_COLORS[carIdx++ % CAR_COLORS.length])
          : this._buildBikeMesh(BIKE_COLORS[bikeIdx++ % BIKE_COLORS.length]);
      const y = Terrain.getSupportHeightAt(sp.x, sp.z);
      const bike = {
        id: i,
        pos: new THREE.Vector3(sp.x, y, sp.z),
        yaw: sp.yaw,
        ...meshParts,
      };
      bike.group.position.set(sp.x, y, sp.z);
      bike.group.rotation.y = sp.yaw;
      this.scene.add(bike.group);
      this.bikes.push(bike);
    });
  }

  resetForMode(mode) {
    this.mounted = false;
    this.activeBike = null;
    this.speed = 0;
    this.leanAngle = 0;
    this.steerInput = 0;
    this.driftAngle = 0;
    this.drifting = false;
    this._driftBoostTimer = 0;
    this._suspBounce = 0;
    this._suspVel = 0;
    this._accelPitch = 0;
    this.boostFuel = 100;
    this.boosting = false;
    this.airY = 0;
    this.airVelY = 0;
    this.grounded = true;
    this.wheeliePitch = 0;
    this.airPitchSpin = 0;
    this.airRollSpin = 0;
    this._flipAccum = 0;
    this._rollAccum = 0;
    this._wheelieTimer = 0;
    this._wheelieRewarded = false;
    if (this.pillionAnim) this.pillionAnim.root.visible = false;

    const spots =
      mode === MODES.SHOWDOWN
        ? [
            { x: 5.5, z: 149, yaw: 0.25 },
            { x: -6.5, z: 146, yaw: -0.2 },
            { x: 55, z: 40, yaw: 1.0 },
            { x: -55, z: 34, yaw: 0.8 },
            { x: 18, z: 125, yaw: 0.1 },
            { x: -18, z: 125, yaw: -0.1 },
          ]
        : [
            { x: 0, z: 15.8, yaw: Math.PI },
            { x: 6.8, z: 16.4, yaw: Math.PI * 0.92 },
            { x: -55, z: 34, yaw: 1.1 },
            { x: 62, z: -45, yaw: -0.7 },
            { x: 0, z: 118, yaw: Math.PI },
            { x: -12, z: 132, yaw: Math.PI * 0.95 },
          ];

    this.bikes.forEach((b, i) => {
      const sp = spots[i];
      if (!sp) return;
      const y = Terrain.getSupportHeightAt(sp.x, sp.z);
      b.pos.set(sp.x, y, sp.z);
      b.yaw = sp.yaw;
      b.group.position.set(sp.x, y, sp.z);
      b.group.rotation.y = sp.yaw;
      b.bodyTilt.rotation.set(0, 0, 0);
      b.beacon.visible = true;
      for (const fl of b.flames || []) fl.visible = false;
    });
  }

  get activeKind() {
    return this.activeBike?.kind || 'bike';
  }

  get activeLabel() {
    return this.activeBike?.label || 'CYBER-MOTO X9';
  }

  getNearestBike(playerPos) {
    let best = null;
    let bestD = Infinity;
    for (const b of this.bikes) {
      const d = Math.hypot(playerPos.x - b.pos.x, playerPos.z - b.pos.z);
      if (d < bestD) {
        bestD = d;
        best = b;
      }
    }
    return { bike: best, dist: bestD };
  }

  getNearestPrompt(playerPos) {
    const { bike, dist } = this.getNearestBike(playerPos);
    return {
      vehicle: bike,
      dist,
      kind: bike?.kind || 'bike',
      label: bike?.label || 'CYBER-MOTO X9',
    };
  }

  canMount(playerPos) {
    if (this.mounted) return false;
    const { bike, dist } = this.getNearestBike(playerPos);
    if (!bike) return false;
    return dist <= (bike.kind === 'car' ? 4.1 : 3.4);
  }

  toggleMount(playerCtrl) {
    if (this.mounted && this.activeBike) {
      const b = this.activeBike;
      const rightX = Math.cos(b.yaw);
      const rightZ = -Math.sin(b.yaw);
      const fwdX = -Math.sin(b.yaw);
      const fwdZ = -Math.cos(b.yaw);

      // Probe clear drop-off spots so dismounting near a wall never traps the player inside geometry
      const sideOff = b.kind === 'car' ? 2.15 : 1.55;
      const endOff = b.kind === 'car' ? 2.85 : 2.1;
      const candidates = [
        [rightX * sideOff, rightZ * sideOff],
        [-rightX * sideOff, -rightZ * sideOff],
        [-fwdX * endOff, -fwdZ * endOff],
        [fwdX * endOff, fwdZ * endOff],
        [0, 0],
      ];
      let dropX = THREE.MathUtils.clamp(b.pos.x + rightX * sideOff, -WORLD_PLAY_LIMIT, WORLD_PLAY_LIMIT);
      let dropZ = THREE.MathUtils.clamp(b.pos.z + rightZ * sideOff, -WORLD_PLAY_LIMIT, WORLD_PLAY_LIMIT);
      let dropY = Terrain.getHeightAt(dropX, dropZ) + 0.08;

      if (this.physics) {
        const origin = { x: b.pos.x, y: b.pos.y + 1.1, z: b.pos.z };
        for (const [ox, oz] of candidates) {
          const cx = THREE.MathUtils.clamp(b.pos.x + ox, -WORLD_PLAY_LIMIT, WORLD_PLAY_LIMIT);
          const cz = THREE.MathUtils.clamp(b.pos.z + oz, -WORLD_PLAY_LIMIT, WORLD_PLAY_LIMIT);
          const cy = Terrain.getHeightAt(cx, cz) + 0.9;
          if (this.physics.isSegmentClear(origin, { x: cx, y: cy, z: cz })) {
            dropX = cx;
            dropZ = cz;
            dropY = Terrain.getHeightAt(cx, cz) + 0.08;
            break;
          }
        }
      }

      playerCtrl.anim.root.quaternion.set(0, 0, 0, 1);
      playerCtrl.yaw = b.yaw + Math.PI;
      playerCtrl.anim.root.rotation.set(0, playerCtrl.yaw, 0);
      playerCtrl.setPosition(dropX, dropY, dropZ);
      playerCtrl.vel.set(0, 0, 0);
      playerCtrl.grounded = true;
      playerCtrl.isAirborne = false;

      if (this.pillionAnim) {
        this.pillionAnim.root.visible = false;
        this.pillionAnim.root.quaternion.set(0, 0, 0, 1);
      }

      b.beacon.visible = true;
      b.pos.y = Terrain.getSupportHeightAt(b.pos.x, b.pos.z);
      b.group.position.copy(b.pos);
      b.bodyTilt.rotation.set(0, 0, b.kind === 'car' ? 0 : 0.08);
      this.mounted = false;
      this.activeBike = null;
      this.speed = 0;
      this.leanAngle = 0;
      this.turnRate = 0;
      this.boosting = false;
      this.airVelY = 0;
      this.grounded = true;
      this.wheeliePitch = 0;
      this.airPitchSpin = 0;
      this.airRollSpin = 0;
      for (const fl of b.flames || []) fl.visible = false;
      return false;
    }

    const { bike, dist } = this.getNearestBike(playerCtrl.pos);
    if (!bike || dist > (bike.kind === 'car' ? 4.1 : 3.4)) return false;
    this.mounted = true;
    this.activeBike = bike;
    this.speed = 0;
    this.turnRate = 0;
    this.grounded = true;
    this.airVelY = 0;
    this.airY = bike.pos.y;
    this.wheeliePitch = 0;
    this.airPitchSpin = 0;
    this.airRollSpin = 0;
    this._flipAccum = 0;
    this._rollAccum = 0;
    bike.beacon.visible = false;
    bike.bodyTilt.rotation.set(0, 0, 0);
    if (this._colliderEntry) {
      this._colliderEntry.body.setNextKinematicTranslation({
        x: bike.pos.x,
        y: bike.pos.y + 1.15,
        z: bike.pos.z,
      });
    }
    playerCtrl.crouching = false;
    playerCtrl.prone = false;
    playerCtrl.sliding = false;

    if (this.pillionAnim) {
      this.pillionAnim.root.visible = true;
    }
    return true;
  }

  update(dt, inputData, playerCtrl, camYaw, elapsed = 0) {
    for (const b of this.bikes) {
      if (b.beacon.visible) {
        b.beacon.rotation.y = elapsed * 2.1;
        b.beacon.position.y = 1.52 + Math.sin(elapsed * 3.0 + b.id) * 0.12;
      }
    }

    if (!this.mounted || !this.activeBike) return false;
    const bike = this.activeBike;
    const isCar = bike.kind === 'car';
    if (this._jumpCooldown > 0) this._jumpCooldown = Math.max(0, this._jumpCooldown - dt);
    if (this._driftBoostTimer > 0) this._driftBoostTimer = Math.max(0, this._driftBoostTimer - dt);
    if (this._driftFxTimer > 0) this._driftFxTimer = Math.max(0, this._driftFxTimer - dt);

    const handbrake = !!inputData.freeLook || (isCar && !!inputData.wheelie);
    const wantBoost =
      (!!inputData.sprint && inputData.moveY > 0.1 && this.boostFuel > 3) || this._driftBoostTimer > 0;
    this.boosting = wantBoost;
    if (inputData.sprint && inputData.moveY > 0.1 && this.boostFuel > 3) {
      this.boostFuel = Math.max(0, this.boostFuel - dt * 22);
    } else {
      this.boostFuel = Math.min(100, this.boostFuel + dt * 19);
    }

    const topSpeed = isCar ? (wantBoost ? 46.0 : 31.5) : (wantBoost ? 40.0 : 28.5);
    const accelForce = isCar ? (wantBoost ? 68.0 : 44.0) : (wantBoost ? 62.0 : 40.0);

    // Dynamic high-speed powerslide / rear-wheel drift + mini-turbo exit burst!
    const wasDrifting = this.drifting;
    this.drifting =
      this.grounded && Math.abs(this.speed) > 12.5 && (handbrake || Math.abs(inputData.moveX) > 0.72) && Math.abs(inputData.moveX) > 0.25;
    if (wasDrifting && !this.drifting && Math.abs(this.driftAngle) > 0.14 && inputData.moveY > 0) {
      this._driftBoostTimer = 0.72;
      if (this.fx) {
        this.fx.spawnSparks(new THREE.Vector3(bike.pos.x, bike.pos.y + 0.35, bike.pos.z), 0x22e6ff, 8);
      }
    }
    const targetDrift = this.drifting ? -inputData.moveX * 0.34 : 0;
    this.driftAngle = THREE.MathUtils.lerp(this.driftAngle, targetDrift, 1 - Math.exp(-(this.drifting ? 11 : 14) * dt));

    if (this.grounded) {
      if (handbrake && Math.abs(inputData.moveX) < 0.2) {
        this.speed *= Math.exp(-9.5 * dt);
      } else if (Math.abs(inputData.moveY) > 0.05) {
        const dir = inputData.moveY;
        this.speed = THREE.MathUtils.clamp(this.speed + dir * accelForce * dt, -11.0, topSpeed);
      } else {
        this.speed *= Math.exp(-2.6 * dt);
      }
    } else {
      // Carry forward momentum smoothly through mid-air jumps!
      this.speed *= Math.exp(-0.22 * dt);
    }

    // Steering scales smoothly with speed (supports crisp reverse, drift slip, & stationary pivot out of tight corners)
    const speedFactor = THREE.MathUtils.clamp(Math.abs(this.speed) / 7.0, 0.7, 1.32);
    const steerDir = this.speed < -0.35 ? -1 : 1;
    this.steerInput = THREE.MathUtils.lerp(this.steerInput, inputData.moveX, 1 - Math.exp(-15 * dt));
    let deltaYaw = 0;
    if (this.grounded) {
      deltaYaw = -this.steerInput * (this.drifting ? 3.1 : 2.7) * speedFactor * steerDir * dt;
      bike.yaw += deltaYaw;
    } else {
      deltaYaw = -this.steerInput * 1.05 * dt;
      bike.yaw += deltaYaw;
    }

    // Gentle camera-assist alignment ONLY when riding fast straight forward
    if (this.grounded && inputData.moveY > 0.15 && Math.abs(inputData.moveX) < 0.08 && this.speed > 5) {
      let diff = camYaw - bike.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const assist = diff * 1.1 * dt;
      bike.yaw += assist;
      deltaYaw += assist;
    }
    this.turnRate = deltaYaw / Math.max(dt, 0.001);

    // Move along bike heading offset subtly by rear drift slip angle
    const travelYaw = bike.yaw + this.driftAngle * 0.45;
    const prevX = bike.pos.x;
    const prevY = bike.pos.y;
    const prevZ = bike.pos.z;
    const wantDx = -Math.sin(travelYaw) * this.speed * dt;
    const wantDz = -Math.cos(travelYaw) * this.speed * dt;
    const wantDist = Math.hypot(wantDx, wantDz);

    if (this.physics && this._colliderEntry) {
      // Keep sweep capsule suspended slightly above sloped terrain triangles while hitting all walls/crates/props
      const sweepY = prevY + 1.15;
      this._colliderEntry.body.setNextKinematicTranslation({ x: prevX, y: sweepY, z: prevZ });
      const futureGroundY = Terrain.getHeightAt(
        THREE.MathUtils.clamp(prevX + wantDx, -WORLD_PLAY_LIMIT, WORLD_PLAY_LIMIT),
        THREE.MathUtils.clamp(prevZ + wantDz, -WORLD_PLAY_LIMIT, WORLD_PLAY_LIMIT)
      );
      const res = this.physics.moveVehicle(this._colliderEntry.collider, this._colliderEntry.body, {
        x: wantDx,
        y: Math.max(0, futureGroundY - prevY) + 0.01,
        z: wantDz,
      });

      bike.pos.x = THREE.MathUtils.clamp(res.x, -WORLD_PLAY_LIMIT, WORLD_PLAY_LIMIT);
      bike.pos.z = THREE.MathUtils.clamp(res.z, -WORLD_PLAY_LIMIT, WORLD_PLAY_LIMIT);

      const movedDist = Math.hypot(bike.pos.x - prevX, bike.pos.z - prevZ);
      this._scrapeFxTimer = Math.max(0, this._scrapeFxTimer - dt);
      if (res.collided && wantDist > 0.005) {
        const slideRatio = THREE.MathUtils.clamp(movedDist / wantDist, 0, 1);
        // Bleed head-on speed while keeping tangential wall-slide fluid so bike never wedges inside walls
        this.speed *= THREE.MathUtils.lerp(0.35, 0.98, slideRatio);
        if (this.fx && this._scrapeFxTimer <= 0 && Math.abs(this.speed) > 4) {
          this._scrapeFxTimer = 0.09;
          this.fx.spawnSparks(new THREE.Vector3(bike.pos.x, prevY + 0.55, bike.pos.z), 0xffd24a, 4);
        }
      }
    } else {
      bike.pos.x = THREE.MathUtils.clamp(prevX + wantDx, -WORLD_PLAY_LIMIT, WORLD_PLAY_LIMIT);
      bike.pos.z = THREE.MathUtils.clamp(prevZ + wantDz, -WORLD_PLAY_LIMIT, WORLD_PLAY_LIMIT);
    }

    const sinBike = Math.sin(bike.yaw);
    const cosBike = Math.cos(bike.yaw);
    const halfWheelbase = isCar ? 1.32 : 0.84;
    const centerGroundY = Terrain.getSupportHeightAt(bike.pos.x, bike.pos.z);
    const frontGroundY = Terrain.getSupportHeightAt(bike.pos.x - sinBike * halfWheelbase, bike.pos.z - cosBike * halfWheelbase);
    const rearGroundY = Terrain.getSupportHeightAt(bike.pos.x + sinBike * halfWheelbase, bike.pos.z + cosBike * halfWheelbase);
    const groundY =
      Math.max(centerGroundY, (frontGroundY + rearGroundY) * 0.5 + 0.025, Math.max(frontGroundY, rearGroundY) - 0.08) +
      0.018;

    // [Space] Stunt Ramp Jump OR natural crest launch!
    if (this.grounded && inputData.jumpQueued && this._jumpCooldown <= 0) {
      this.airVelY = 12.0 + Math.min(3.6, Math.abs(this.speed) * 0.16);
      this.grounded = false;
      this._jumpCooldown = 0.42;
      this.airPitchSpin = this.wheeliePitch;
      this.airRollSpin = 0;
      this._flipAccum = 0;
      this._rollAccum = 0;
      if (this.fx) {
        this.fx.spawnSmoke(new THREE.Vector3(bike.pos.x, bike.pos.y + 0.18, bike.pos.z), 3);
      }
    }

    if (this.grounded) {
      // Natural downhill crest jump if speeding fast off a ridge drop!
      const dropDelta = prevY - groundY;
      if (this.speed > 13 && dropDelta > 0.22) {
        this.grounded = false;
        this.airVelY = Math.max(2.5, (groundY - prevY) / Math.max(dt, 0.016));
        bike.pos.y = prevY + this.airVelY * dt;
      } else {
        bike.pos.y = groundY;
      }
    } else {
      this.airVelY -= 21.0 * dt;
      bike.pos.y += this.airVelY * dt;
      if (bike.pos.y <= groundY) {
        const impact = Math.abs(this.airVelY);
        bike.pos.y = groundY;
        this.grounded = true;
        this.airVelY = 0;
        this.airPitchSpin = 0;
        this.airRollSpin = 0;
        this._suspVel = -Math.min(2.4, impact * 0.16);
        this.justLandedImpact = impact;
        if (this.fx) {
          this.fx.spawnSparks(new THREE.Vector3(bike.pos.x, groundY + 0.15, bike.pos.z), 0x22e6ff, 12);
          this.fx.spawnSmoke(new THREE.Vector3(bike.pos.x, groundY + 0.12, bike.pos.z), 3);
        }
      }
    }

    // Active suspension spring bounce + acceleration squat / brake nose-dive
    this._suspVel += (-this._suspBounce * 140 - this._suspVel * 14) * dt;
    this._suspBounce = THREE.MathUtils.clamp(this._suspBounce + this._suspVel * dt, -0.22, 0.14);
    const targetAccelPitch = this.grounded
      ? (wantBoost ? 0.11 : inputData.moveY > 0.2 ? 0.045 : inputData.moveY < -0.2 ? -0.09 : 0)
      : 0;
    this._accelPitch = THREE.MathUtils.lerp(this._accelPitch, targetAccelPitch, 1 - Math.exp(-10 * dt));

    // Grounded Wheelie (Bike) or Power-Drift Bonus (Supercar) + Mid-Air Stunt Flips & Barrel Rolls!
    const vehicleTag = isCar ? 'VORTEX-GT' : 'CYBER-MOTO';
    if (this.grounded) {
      if (isCar) {
        this.wheeliePitch = THREE.MathUtils.lerp(this.wheeliePitch, 0, 1 - Math.exp(-10 * dt));
        if (this.drifting) {
          this._wheelieTimer += dt;
          if (this._wheelieTimer > 1.0 && !this._wheelieRewarded) {
            this._wheelieRewarded = true;
            this.onStunt?.('VORTEX-GT SUPERCAR DRIFT!', 20);
          }
        } else {
          this._wheelieTimer = 0;
          this._wheelieRewarded = false;
        }
      } else {
        const wantWheelie = (!!inputData.wheelie || (wantBoost && this.speed > 11)) && this.speed > 6;
        const targetWheelie = wantWheelie ? 0.42 : 0;
        this.wheeliePitch = THREE.MathUtils.lerp(this.wheeliePitch, targetWheelie, 1 - Math.exp(-8 * dt));
        if (wantWheelie) {
          this._wheelieTimer += dt;
          if (this._wheelieTimer > 1.1 && !this._wheelieRewarded) {
            this._wheelieRewarded = true;
            this.onStunt?.('CYBER-MOTO POWER WHEELIE!', 15);
          }
        } else {
          this._wheelieTimer = 0;
          this._wheelieRewarded = false;
        }
      }
      this.airPitchSpin = THREE.MathUtils.lerp(this.airPitchSpin, 0, 1 - Math.exp(-12 * dt));
      this.airRollSpin = THREE.MathUtils.lerp(this.airRollSpin, 0, 1 - Math.exp(-12 * dt));
    } else {
      this.wheeliePitch *= Math.exp(-4 * dt);
      // Mid-air Pitch Backflip (S) / Frontflip (W)
      if (Math.abs(inputData.moveY) > 0.15) {
        const dp = -inputData.moveY * 6.8 * dt;
        this.airPitchSpin += dp;
        this._flipAccum += Math.abs(dp);
        if (this._flipAccum >= Math.PI * 1.75) {
          this._flipAccum = 0;
          this.onStunt?.(inputData.moveY < 0 ? `${vehicleTag} BACKFLIP!` : `${vehicleTag} FRONTFLIP!`, 35);
        }
      }
      // Mid-air 360° Barrel Roll (A / D)
      if (Math.abs(inputData.moveX) > 0.15) {
        const dr = -inputData.moveX * 7.4 * dt;
        this.airRollSpin += dr;
        this._rollAccum += Math.abs(dr);
        if (this._rollAccum >= Math.PI * 1.75) {
          this._rollAccum = 0;
          this.onStunt?.(`${vehicleTag} 360° BARREL ROLL!`, 40);
        }
      }
    }

    // Terrain slope pitch estimation from actual tire contact points (never sinks front or rear tire into hills)
    const targetSlopePitch = this.grounded ? Math.atan2(frontGroundY - rearGroundY, halfWheelbase * 2) : 0;
    this._slopePitch = THREE.MathUtils.lerp(this._slopePitch, targetSlopePitch, 1 - Math.exp(-16 * dt));

    // Motorcycle bank/lean OR Supercar cornering suspension roll + powerslide tail slip
    const rollNorm = THREE.MathUtils.clamp(Math.abs(this.speed) / 13, 0, 1);
    const targetLean = this.grounded
      ? isCar
        ? this.steerInput * rollNorm * (this.drifting ? 0.15 : 0.095)
        : -this.steerInput * rollNorm * (this.drifting ? 0.56 : 0.48)
      : 0;
    this.leanAngle = THREE.MathUtils.lerp(this.leanAngle, targetLean, 1 - Math.exp(-16 * dt));

    bike.group.position.set(bike.pos.x, bike.pos.y, bike.pos.z);
    bike.group.rotation.y = bike.yaw + this.driftAngle;
    bike.bodyTilt.position.y = this._suspBounce;
    bike.bodyTilt.rotation.x =
      THREE.MathUtils.clamp(this._slopePitch, -0.56, 0.56) + this.wheeliePitch + this._accelPitch + this.airPitchSpin;
    bike.bodyTilt.rotation.z = this.leanAngle + this.airRollSpin;

    const steerVisualAngle = this.drifting ? this.steerInput * 0.28 : -this.steerInput * 0.36;
    if (isCar) {
      if (bike.steerFL) bike.steerFL.rotation.y = steerVisualAngle;
      if (bike.steerFR) bike.steerFR.rotation.y = steerVisualAngle;
      bike.forkGroup.rotation.z = -this.steerInput * 0.65;
    } else {
      bike.forkGroup.rotation.y = steerVisualAngle;
    }

    // Dynamic brake taillight intensity surge + rear tire off-road dust / drift sparks
    const braking = this.grounded && (inputData.moveY < -0.1 || handbrake);
    this.tailMat.emissiveIntensity = THREE.MathUtils.lerp(this.tailMat.emissiveIntensity, braking ? 2.8 : 0.95, 1 - Math.exp(-16 * dt));

    const rearExDist = isCar ? 1.55 : 0.88;
    if (this.drifting && this.fx && this._driftFxTimer <= 0) {
      this._driftFxTimer = 0.05;
      const rearX = bike.pos.x + Math.sin(bike.yaw + this.driftAngle) * rearExDist;
      const rearZ = bike.pos.z + Math.cos(bike.yaw + this.driftAngle) * rearExDist;
      const rearPos = new THREE.Vector3(rearX, bike.pos.y + 0.16, rearZ);
      this.fx.spawnSparks(rearPos, 0x22e6ff, isCar ? 6 : 4);
      this.fx.spawnSmoke(rearPos, 1);
    } else if (this.grounded && Math.abs(this.speed) > 10 && !Terrain.isOnRoadOrPad(bike.pos.x, bike.pos.z) && this.fx && this._driftFxTimer <= 0) {
      this._driftFxTimer = 0.095;
      const rearX = bike.pos.x + Math.sin(bike.yaw) * rearExDist;
      const rearZ = bike.pos.z + Math.cos(bike.yaw) * rearExDist;
      this.fx.spawnSmoke(new THREE.Vector3(rearX, bike.pos.y + 0.14, rearZ), 1);
    }

    // Spin wheels proportionally to speed + dynamic exhaust turbo flames
    const wheelDelta = -(this.speed * dt) / (isCar ? 0.35 : 0.34);
    if (isCar) {
      bike.wheelFL.rotation.x += wheelDelta;
      bike.wheelFR.rotation.x += wheelDelta;
      bike.wheelRL.rotation.x += wheelDelta;
      bike.wheelRR.rotation.x += wheelDelta;
    } else {
      bike.frontWheel.rotation.x += wheelDelta;
      bike.rearWheel.rotation.x += wheelDelta;
    }
    const showFlame = Math.abs(this.speed) > 8 || wantBoost || !this.grounded;
    for (const fl of bike.flames || []) {
      fl.visible = showFlame;
      if (showFlame) {
        const s = wantBoost ? 1.55 + Math.sin(elapsed * 45) * 0.35 : 0.8 + Math.sin(elapsed * 30) * 0.2;
        fl.scale.set(wantBoost ? 1.25 : 0.85, wantBoost ? 1.25 : 0.85, s);
      }
    }
    if (bike.underglow && bike.underglowMat) {
      const spdNorm = THREE.MathUtils.clamp(Math.abs(this.speed) / 28, 0, 1);
      const ugPulse = wantBoost ? 0.56 + Math.sin(elapsed * 24) * 0.14 : 0.24 + spdNorm * 0.22;
      bike.underglowMat.opacity = this.grounded ? ugPulse : ugPulse * 0.45;
      const ugScale = wantBoost ? 1.18 : 0.95 + spdNorm * 0.15;
      if (isCar) {
        bike.underglow.scale.set(1.85 * ugScale, 1, 3.8 * ugScale);
      } else {
        bike.underglow.scale.set(0.85 * ugScale, 1, 1.55 * ugScale);
      }
    }

    // EXACT 3D WORLD ANCHOR SYNC: Rider & Pillion Passenger move & lean 100% locked to the motorcycle!
    bike.group.updateMatrixWorld(true);
    bike.riderAnchor.getWorldPosition(this._riderPos);
    bike.riderAnchor.getWorldQuaternion(this._riderQuat);

    playerCtrl.pos.copy(this._riderPos);
    playerCtrl.renderPos.copy(this._riderPos);
    playerCtrl.visualY = this._riderPos.y;
    playerCtrl.yaw = bike.yaw + Math.PI;
    playerCtrl.body.setNextKinematicTranslation({
      x: this._riderPos.x,
      y: this._riderPos.y + playerCtrl.centerOffset,
      z: this._riderPos.z,
    });
    playerCtrl.anim.root.position.copy(this._riderPos);
    playerCtrl.anim.root.quaternion.copy(this._riderQuat);

    playerCtrl.vel.set(
      (bike.pos.x - prevX) / Math.max(dt, 0.001),
      (bike.pos.y - prevY) / Math.max(dt, 0.001),
      (bike.pos.z - prevZ) / Math.max(dt, 0.001)
    );
    playerCtrl.speedRatio = THREE.MathUtils.clamp(Math.abs(this.speed) / 7.0, 0, 2.2);

    // Sync Pillion Squadmate seated directly behind driver!
    if (this.pillionAnim) {
      this.pillionAnim.root.visible = true;
      bike.pillionAnchor.getWorldPosition(this._pillionPos);
      bike.pillionAnchor.getWorldQuaternion(this._pillionQuat);
      this.pillionAnim.root.position.copy(this._pillionPos);
      this.pillionAnim.root.quaternion.copy(this._pillionQuat);
      this.pillionAnim.update(dt, elapsed, playerCtrl, {
        vehicleMounted: true,
        vehiclePillion: true,
        vehicleKind: bike.kind,
        vehicleSteer: this.steerInput,
      });
    }

    // Boost exhaust sparks!
    if (this.fx && wantBoost && Math.random() < 0.55) {
      const exDist = isCar ? 2.18 : 1.0;
      const exX = bike.pos.x + Math.sin(bike.yaw) * exDist;
      const exZ = bike.pos.z + Math.cos(bike.yaw) * exDist;
      this.fx.spawnSparks(new THREE.Vector3(exX, bike.pos.y + (isCar ? 0.3 : 0.42), exZ), 0x22e6ff, isCar ? 3 : 2);
    }

    return true;
  }

  dispose() {
    if (this.physics && this._colliderEntry) {
      this.physics.removeBody(this._colliderEntry);
      this._colliderEntry = null;
    }
    for (const b of this.bikes) this.scene.remove(b.group);
    for (const d of this.disposables) d.dispose();
  }
}
