import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { PlayerAnim } from '../player/PlayerAnim.js';
import { CHARACTERS } from '../player/Characters.config.js';
import { Vehicle } from '../player/Vehicle.js';

const CAMERA_PRESETS = {
  full: { pos: [0.18, 1.48, 4.35], target: [0, 1.02, -0.08], focus: 4.38 },
  visor: { pos: [0.12, 1.62, 1.58], target: [0, 1.56, 0.04], focus: 1.58 },
  weapon: { pos: [-0.58, 1.24, 1.76], target: [-0.14, 1.14, 0.26], focus: 1.62 },
  companion: { pos: [1.05, 0.94, 2.35], target: [0.55, 0.62, 0.14], focus: 2.3 },
};

const LOBBY_HOTSPOTS = [
  { id: 'showdown_gate', pos: [0, -9.2], radius: 2.6, label: '[E] Launch Final Showdown' },
  { id: 'holo_table', pos: [3.25, -1.85], radius: 2.4, label: '[E] Inspect Campus Resume Cards' },
  { id: 'hover_skiff', pos: [-3.45, -2.1], radius: 2.6, label: '[E] Test Hover-Skiff Thrusters' },
  { id: 'pedestal', pos: [0, 0], radius: 1.9, label: '[E] Return to Showcase Pedestal' },
];

const LOBBY_OBSTACLES = [
  { x: -3.45, z: -2.1, r: 1.45 },
  { x: 3.25, z: -1.85, r: 1.15 },
  { x: -4.45, z: -4.65, r: 0.95 },
  { x: 4.4, z: -4.3, r: 0.78 },
  { x: 0, z: -9.2, r: 0.72 },
  { x: -1.85, z: -1.9, r: 0.58 },
  { x: 1.85, z: -1.9, r: 0.58 },
  { x: -2.35, z: -4.2, r: 0.58 },
  { x: 2.35, z: -4.2, r: 0.58 },
];

/**
 * Next-Gen BGMI-Caliber 3D Deployment Hangar Lobby:
 * - RoomEnvironment PMREM studio IBL + RectAreaLight softboxes + 3-point hero lighting
 * - Procedural brushed-steel hangar floor + real-time planar Reflector mirror bay
 * - Architectural steel rib arches, overhead gantry crane, backlit Mule-9 blast doors,
 *   volumetric light shafts, Hover-Skiff (left), Holo-Campus Table (right), & Showdown Gate
 * - Interactive 360 turntable & Camera Zoom presets + toggleable Hangar Free-Roam (WASD + Orbit)
 */
export class LobbyScene {
  constructor(renderer, settings, opts = {}) {
    this.renderer = renderer;
    this.isSoftwareGl = !!opts.isSoftwareGl;
    this.qualityTier = opts.qualityTier || 'high';
    this.isInputBlocked = opts.isInputBlocked || (() => false);
    this.onRoamChange = opts.onRoamChange || null;
    this.onHotspotTrigger = opts.onHotspotTrigger || null;
    this.onCamPresetChange = opts.onCamPresetChange || null;
    this.onCharacterStep = opts.onCharacterStep || null;
    this.disposables = [];

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x050914);
    this.scene.fog = new THREE.FogExp2(0x060b18, 0.024);

    this.camera = new THREE.PerspectiveCamera(
      36,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.1,
      160
    );
    this.cameraPreset = 'full';
    this._camTarget = new THREE.Vector3(0, 1.02, 0);
    this._desiredCamPos = new THREE.Vector3(...CAMERA_PRESETS.full.pos);
    this._desiredCamTarget = new THREE.Vector3(...CAMERA_PRESETS.full.target);
    this.camera.position.copy(this._desiredCamPos);
    this.camera.lookAt(this._camTarget);

    this.turntableYaw = 0.28;
    this.turntableVel = 0;
    this.parallaxX = 0;
    this.parallaxY = 0;
    this._dragging = false;
    this._lastX = 0;
    this._lastY = 0;

    // Hangar Free-Roam state
    this.roamMode = false;
    this._keys = new Set();
    this._roamCamYaw = Math.PI;
    this._roamCamPitch = 0.24;
    this._roamCamDist = 3.85;
    this._skiffBoostTimer = 0;
    this._nearestHotspot = null;
    this._roamCtrl = {
      pos: new THREE.Vector3(0, 0.19, 0),
      vel: new THREE.Vector3(0, 0, 0),
      yaw: 0.28,
      speedRatio: 0,
      walkPhase: 0,
      grounded: true,
      isAiming: false,
      sliding: false,
      vaulting: false,
      prone: false,
      crouching: false,
      peekOffset: 0,
    };

    this._initIBL();
    this._buildLights();
    this._buildHangarFloor();
    this._buildPedestal();
    this._buildHangarArchitecture();
    this._buildFlankingProps();
    this._buildShowdownTerminal();
    this._buildAtmosphere();

    this.activeCharacterId = settings?.characterId || 'akki';
    this.charPool = new Map();
    this.squadMates = [];
    this._charTargets = new Map();
    for (const cfg of CHARACTERS) {
      const anim = new PlayerAnim(this.scene, null, cfg.id, { withCompanion: true });
      this.charPool.set(cfg.id, anim);
    }
    this.playerAnim = this.charPool.get(this.activeCharacterId) || this.charPool.get('akki');
    this.playerAnim.applyColors(settings);
    this._arrangeSquadSlots(0, true);

    this.setSkyPreset(settings?.skyPreset || 'golden_dusk');
    this._bindControls();
  }

  _track(res) {
    if (res) this.disposables.push(res);
    return res;
  }

  _initIBL() {
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const roomEnv = new RoomEnvironment();
      const rt = pmrem.fromScene(roomEnv, 0.04);
      this.scene.environment = rt.texture;
      this.scene.environmentIntensity = 0.96;
      this._track(rt);
      roomEnv.dispose();
      pmrem.dispose();
    } catch {
      // Safe fallback if PMREM fails in restricted WebGL context
    }
  }

  _buildLights() {
    this.hemiLight = new THREE.HemisphereLight(0x9bc7ff, 0x0c1428, 0.72);
    this.scene.add(this.hemiLight);

    // Balanced warm-white hero key spotlight (rich shadows, zero suit overexposure)
    const key = new THREE.SpotLight(0xfff1dc, 19, 24, Math.PI * 0.28, 0.62, 1.2);
    key.position.set(2.8, 5.4, 3.6);
    key.target.position.set(0, 1.05, 0);
    if (!this.isSoftwareGl) {
      key.castShadow = true;
      const smSize = this.qualityTier === 'ultra' ? 1024 : 512;
      key.shadow.mapSize.set(smSize, smSize);
      key.shadow.bias = -0.0002;
      key.shadow.normalBias = 0.02;
    }
    this.scene.add(key, key.target);

    // Restrained dual dramatic rim lights (electric cyan + warm amber)
    const rimCyan = new THREE.DirectionalLight(0x22e6ff, 0.85);
    rimCyan.position.set(-3.8, 2.6, -3.4);
    this.scene.add(rimCyan);

    const rimAmber = new THREE.DirectionalLight(0xff8c3a, 0.68);
    rimAmber.position.set(3.8, 2.4, -3.6);
    this.scene.add(rimAmber);

    // Hangar bay warm spill from open rear apron
    this.bayBackLight = new THREE.PointLight(0xffa94d, 20, 26, 1.4);
    this.bayBackLight.position.set(0, 4.2, -16.5);
    this.scene.add(this.bayBackLight);

    // Subtle under-pedestal bounce (doesn't wash out boots/coat)
    const pedBounce = new THREE.PointLight(0x22e6ff, 1.8, 5.0, 1.8);
    pedBounce.position.set(0, 0.45, 0.8);
    this.scene.add(pedBounce);

    // Studio softbox RectAreaLights on Ultra tier GPU WebGL (gentle fill)
    if (!this.isSoftwareGl && this.qualityTier === 'ultra') {
      RectAreaLightUniformsLib.init();
      const leftSoftbox = new THREE.RectAreaLight(0x38bdf8, 2.1, 2.8, 4.0);
      leftSoftbox.position.set(-4.2, 2.4, 1.2);
      leftSoftbox.lookAt(0, 1.1, 0);

      const rightSoftbox = new THREE.RectAreaLight(0xfbbf24, 1.6, 2.4, 3.6);
      rightSoftbox.position.set(4.2, 2.2, 1.4);
      rightSoftbox.lookAt(0, 1.1, 0);

      this.scene.add(leftSoftbox, rightSoftbox);
    }
  }

  _makeDeckTexture() {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');

    ctx.fillStyle = '#09101f';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle steel plate grid & rivets
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 512; i += 128) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }

    // Fine brushed panel seams
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    for (let i = 64; i < 512; i += 128) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }

    // Subtle tonal variation
    for (let x = 0; x < 4; x++) {
      for (let y = 0; y < 4; y++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? 'rgba(255,255,255,0.015)' : 'rgba(0,0,0,0.06)';
        ctx.fillRect(x * 128 + 2, y * 128 + 2, 124, 124);
      }
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(14, 14);
    tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy?.() || 1);
    return this._track(tex);
  }

  _buildHangarFloor() {
    const deckTex = this._makeDeckTexture();
    const floorGeo = new THREE.PlaneGeometry(56, 56);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      map: deckTex,
      bumpMap: deckTex,
      bumpScale: 0.02,
      color: 0x13223d,
      roughness: 0.24,
      metalness: 0.78,
      envMapIntensity: 1.45,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.receiveShadow = true;
    this.scene.add(floor);
    this._track(floorGeo);
    this._track(floorMat);

    // Real-time planar mirror deck inlay on Ultra tier only (avoids 2x full-scene render cost on High/default)
    if (!this.isSoftwareGl && this.qualityTier === 'ultra') {
      const mirrorSize = 512;
      const mirrorGeo = new THREE.CircleGeometry(4.35, 48);
      const reflector = new Reflector(mirrorGeo, {
        clipBias: 0.003,
        textureWidth: mirrorSize,
        textureHeight: mirrorSize,
        color: 0x2a3b58,
        multisample: 0,
      });
      reflector.rotation.x = -Math.PI / 2;
      reflector.position.y = 0.005;
      this.scene.add(reflector);
      this.reflector = reflector;
      this._track(mirrorGeo);

      // Subtle glossy dark overlay tint so reflection feels like waxed tactical hangar steel
      const veilGeo = new THREE.RingGeometry(1.3, 4.35, 48);
      veilGeo.rotateX(-Math.PI / 2);
      const veilMat = new THREE.MeshBasicMaterial({
        color: 0x070e1c,
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
      });
      const veil = new THREE.Mesh(veilGeo, veilMat);
      veil.position.y = 0.008;
      this.scene.add(veil);
      this._track(veilGeo);
      this._track(veilMat);
    }

    // Painted deck taxi/hazard guide lines leading toward rear bay
    const guideMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.52,
    });
    this._track(guideMat);
    const lineGeo = new THREE.PlaneGeometry(0.09, 16);
    lineGeo.rotateX(-Math.PI / 2);
    this._track(lineGeo);
    for (const gx of [-2.45, 2.45]) {
      const strip = new THREE.Mesh(lineGeo, guideMat);
      strip.position.set(gx, 0.012, -9.5);
      this.scene.add(strip);
    }
  }

  _buildPedestal() {
    this.pedestal = new THREE.Group();

    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x0f1a2e,
      roughness: 0.28,
      metalness: 0.82,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.22,
      metalness: 0.9,
    });
    const cyanGlow = new THREE.MeshBasicMaterial({ color: 0x22e6ff });
    const amberGlow = new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.8 });

    // Lower armored bevel tier
    const tier1Geo = new THREE.CylinderGeometry(1.42, 1.56, 0.1, 8);
    const tier1 = new THREE.Mesh(tier1Geo, baseMat);
    tier1.position.y = 0.05;
    tier1.receiveShadow = true;

    // Upper hero turntable platform
    const tier2Geo = new THREE.CylinderGeometry(1.12, 1.24, 0.09, 8);
    const tier2 = new THREE.Mesh(tier2Geo, trimMat);
    tier2.position.y = 0.145;
    tier2.receiveShadow = true;

    // Glowing cyan bevel ring (subdued so it frames the boots cleanly)
    const ringGeo = new THREE.RingGeometry(1.13, 1.18, 8);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x16a3c7 });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.position.y = 0.193;
    this._track(ringMat);

    // Contact shadow disc directly beneath boots
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const sCtx = shadowCanvas.getContext('2d');
    const sg = sCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
    sg.addColorStop(0, 'rgba(0,0,0,0.72)');
    sg.addColorStop(0.55, 'rgba(0,0,0,0.3)');
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    sCtx.fillStyle = sg;
    sCtx.fillRect(0, 0, 128, 128);
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    const contactGeo = new THREE.PlaneGeometry(1.15, 1.15);
    contactGeo.rotateX(-Math.PI / 2);
    const contactMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    });
    const contactShadow = new THREE.Mesh(contactGeo, contactMat);
    contactShadow.position.y = 0.195;

    // Outer segmented holo-ring (rotates gently counter to pedestal) + subtle showroom pedestal aura veil
    this.holoRingGroup = new THREE.Group();
    const arcGeo = new THREE.RingGeometry(1.66, 1.72, 14, 1, 0, Math.PI * 0.36);
    arcGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      const arc = new THREE.Mesh(arcGeo, i % 2 === 0 ? cyanGlow : amberGlow);
      arc.rotation.y = (i * Math.PI) / 2;
      arc.position.y = 0.016;
      this.holoRingGroup.add(arc);
    }
    const outerArcGeo = new THREE.RingGeometry(2.02, 2.06, 20, 1, 0, Math.PI * 0.28);
    outerArcGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 6; i++) {
      const oArc = new THREE.Mesh(outerArcGeo, i % 2 === 0 ? amberGlow : cyanGlow);
      oArc.rotation.y = (i * Math.PI) / 3 + 0.25;
      oArc.position.y = 0.014;
      this.holoRingGroup.add(oArc);
    }
    const auraConeGeo = this._track(new THREE.CylinderGeometry(1.16, 1.56, 2.2, 24, 1, true));
    const auraConeMat = this._track(
      new THREE.MeshBasicMaterial({
        color: 0x22e6ff,
        transparent: true,
        opacity: 0.045,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    const auraCone = new THREE.Mesh(auraConeGeo, auraConeMat);
    auraCone.position.y = 1.25;
    this.holoRingGroup.add(auraCone);
    this._track(outerArcGeo);

    // Squad standee pedestals flanking the hero bay (all 4 non-active squadmates)
    this.squadPadGeo = this._track(new THREE.CylinderGeometry(0.58, 0.68, 0.08, 8));
    this.squadRingGeo = this._track(new THREE.RingGeometry(0.56, 0.62, 8));
    this.squadRingGeo.rotateX(-Math.PI / 2);
    for (const [sx, sz] of [
      [-1.85, -1.9],
      [1.85, -1.9],
      [-2.35, -4.2],
      [2.35, -4.2],
    ]) {
      const pad = new THREE.Mesh(this.squadPadGeo, baseMat);
      pad.position.set(sx, 0.04, sz);
      pad.receiveShadow = true;
      const sRing = new THREE.Mesh(this.squadRingGeo, sx > 0 ? amberGlow : cyanGlow);
      sRing.position.set(sx, 0.084, sz);
      this.scene.add(pad, sRing);
    }

    // Overhead Hangar Banner Signage: RESUME GROUND MOBILE INDIA (RGMI)
    const signCanvas = document.createElement('canvas');
    signCanvas.width = 1024;
    signCanvas.height = 192;
    const sctx = signCanvas.getContext('2d');
    const bgGrad = sctx.createLinearGradient(0, 0, 1024, 192);
    bgGrad.addColorStop(0, '#071022');
    bgGrad.addColorStop(0.5, '#0c1833');
    bgGrad.addColorStop(1, '#071022');
    sctx.fillStyle = bgGrad;
    sctx.fillRect(0, 0, 1024, 192);
    sctx.strokeStyle = '#fbbf24';
    sctx.lineWidth = 5;
    sctx.strokeRect(8, 8, 1008, 176);

    // Draw Tricolor Tactical Emblem Chevrons on Left & Right Wings
    const drawWing = (x, dir) => {
      sctx.fillStyle = '#ff9933';
      sctx.fillRect(x, 42, dir * 72, 16);
      sctx.fillStyle = '#f8fafc';
      sctx.fillRect(x, 66, dir * 58, 14);
      sctx.fillStyle = '#10b981';
      sctx.fillRect(x, 88, dir * 44, 14);
    };
    drawWing(36, 1);
    drawWing(988, -1);

    sctx.fillStyle = '#f8fafc';
    sctx.font = '900 44px sans-serif';
    sctx.textAlign = 'center';
    sctx.fillText('RESUME GROUND MOBILE INDIA', 512, 86);
    sctx.fillStyle = '#38bdf8';
    sctx.font = 'bold 26px monospace';
    sctx.fillText('RGMI · HANGAR 01 · CLINICAL DATA OPS SQUADRON', 512, 142);
    const signTex = this._track(new THREE.CanvasTexture(signCanvas));
    signTex.colorSpace = THREE.SRGBColorSpace;
    const signMat = this._track(new THREE.MeshBasicMaterial({ map: signTex }));
    const signGeo = this._track(new THREE.PlaneGeometry(6.2, 1.15));
    const signMesh = new THREE.Mesh(signGeo, signMat);
    signMesh.position.set(0, 4.95, -6.2);
    this.scene.add(signMesh);

    this.pedestal.add(tier1, tier2, ringMesh, contactShadow);
    this.scene.add(this.pedestal, this.holoRingGroup);

    this._track(baseMat);
    this._track(trimMat);
    this._track(cyanGlow);
    this._track(amberGlow);
    this._track(tier1Geo);
    this._track(tier2Geo);
    this._track(ringGeo);
    this._track(shadowTex);
    this._track(contactGeo);
    this._track(contactMat);
    this._track(arcGeo);
  }

  _buildHangarArchitecture() {
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x111a2d, roughness: 0.52, metalness: 0.62 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x26354d, roughness: 0.34, metalness: 0.78 });
    const cyanBarMat = new THREE.MeshBasicMaterial({ color: 0x22e6ff });
    const amberBarMat = new THREE.MeshBasicMaterial({ color: 0xffa94d });

    const pillarGeo = new THREE.BoxGeometry(0.65, 6.2, 0.85);
    const beamGeo = new THREE.BoxGeometry(14.5, 0.55, 0.75);
    const kneeGeo = new THREE.BoxGeometry(0.45, 2.2, 0.55);
    const stripGeo = new THREE.BoxGeometry(0.08, 3.6, 0.08);
    const ceilingStripGeo = new THREE.BoxGeometry(8.5, 0.08, 0.14);

    // 5 heavy steel structural rib bays framing the hangar depth
    const bayZs = [-1.6, -6.2, -10.8, -15.4, -19.8];
    for (let i = 0; i < bayZs.length; i++) {
      const z = bayZs[i];
      for (const side of [-1, 1]) {
        const pillar = new THREE.Mesh(pillarGeo, steelMat);
        pillar.position.set(side * 6.9, 3.1, z);
        this.scene.add(pillar);

        const knee = new THREE.Mesh(kneeGeo, trimMat);
        knee.position.set(side * 5.95, 5.4, z);
        knee.rotation.z = side * 0.62;
        this.scene.add(knee);

        const vertGlow = new THREE.Mesh(stripGeo, i % 2 === 0 ? cyanBarMat : amberBarMat);
        vertGlow.position.set(side * 6.52, 2.6, z + 0.36);
        this.scene.add(vertGlow);
      }

      const roofBeam = new THREE.Mesh(beamGeo, steelMat);
      roofBeam.position.set(0, 6.45, z);
      this.scene.add(roofBeam);

      const ceilingLed = new THREE.Mesh(ceilingStripGeo, i % 2 === 0 ? cyanBarMat : amberBarMat);
      ceilingLed.position.set(0, 6.14, z);
      this.scene.add(ceilingLed);
    }

    // Overhead gantry crane trolley
    const gantryGeo = new THREE.BoxGeometry(13.2, 0.42, 0.9);
    const gantry = new THREE.Mesh(gantryGeo, trimMat);
    gantry.position.set(0, 5.65, -8.4);
    const hoistGeo = new THREE.BoxGeometry(1.4, 0.55, 1.1);
    const hoist = new THREE.Mesh(hoistGeo, steelMat);
    hoist.position.set(-1.8, 5.2, -8.4);
    this.scene.add(gantry, hoist);

    // Rear open hangar blast doors + glowing horizon backdrop
    const doorGeo = new THREE.BoxGeometry(6.8, 6.4, 0.55);
    const doorL = new THREE.Mesh(doorGeo, steelMat);
    doorL.position.set(-6.6, 3.2, -21.2);
    doorL.rotation.y = 0.08;
    const doorR = new THREE.Mesh(doorGeo, steelMat);
    doorR.position.set(6.6, 3.2, -21.2);
    doorR.rotation.y = -0.08;

    // Backlit sunset/amber apron backdrop visible through the blast door gap
    const backdropGeo = new THREE.PlaneGeometry(24, 10);
    const bdCanvas = document.createElement('canvas');
    bdCanvas.width = 256;
    bdCanvas.height = 128;
    const bctx = bdCanvas.getContext('2d');
    const bg = bctx.createLinearGradient(0, 0, 0, 128);
    bg.addColorStop(0, '#09152d');
    bg.addColorStop(0.55, '#1e2f4f');
    bg.addColorStop(0.85, '#9a4c28');
    bg.addColorStop(1, '#f59e0b');
    bctx.fillStyle = bg;
    bctx.fillRect(0, 0, 256, 128);
    const bdTex = new THREE.CanvasTexture(bdCanvas);
    bdTex.colorSpace = THREE.SRGBColorSpace;
    const bdMat = new THREE.MeshBasicMaterial({ map: bdTex, fog: false });
    const backdrop = new THREE.Mesh(backdropGeo, bdMat);
    backdrop.position.set(0, 3.6, -28);

    // Parked Mule-9 Dropship silhouette on rear apron
    const muleGroup = new THREE.Group();
    muleGroup.position.set(1.2, 2.35, -24.5);
    muleGroup.rotation.y = -0.45;
    const mFuseGeo = new THREE.BoxGeometry(2.2, 1.8, 9.5);
    const mWingGeo = new THREE.BoxGeometry(13.5, 0.28, 2.4);
    const mTailGeo = new THREE.BoxGeometry(0.24, 2.2, 1.6);
    const mEngineGlowGeo = new THREE.BoxGeometry(0.9, 0.35, 0.2);
    const mFuse = new THREE.Mesh(mFuseGeo, steelMat);
    const mWing = new THREE.Mesh(mWingGeo, trimMat);
    mWing.position.set(0, 0.45, 0.5);
    const mTail = new THREE.Mesh(mTailGeo, trimMat);
    mTail.position.set(0, 1.5, -4.1);
    const mGlowMat = this._track(new THREE.MeshBasicMaterial({ color: 0x22e6ff }));
    const mGlowL = new THREE.Mesh(mEngineGlowGeo, mGlowMat);
    mGlowL.position.set(-3.1, 0.2, 1.8);
    const mGlowR = new THREE.Mesh(mEngineGlowGeo, mGlowMat);
    mGlowR.position.set(3.1, 0.2, 1.8);
    muleGroup.add(mFuse, mWing, mTail, mGlowL, mGlowR);
    this._muleGlows = [mGlowL, mGlowR];

    this.scene.add(doorL, doorR, backdrop, muleGroup);

    this._track(steelMat);
    this._track(trimMat);
    this._track(cyanBarMat);
    this._track(amberBarMat);
    this._track(pillarGeo);
    this._track(beamGeo);
    this._track(kneeGeo);
    this._track(stripGeo);
    this._track(ceilingStripGeo);
    this._track(gantryGeo);
    this._track(hoistGeo);
    this._track(doorGeo);
    this._track(backdropGeo);
    this._track(bdTex);
    this._track(bdMat);
    this._track(mFuseGeo);
    this._track(mWingGeo);
    this._track(mTailGeo);
    this._track(mEngineGlowGeo);
  }

  _buildFlankingProps() {
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x152238, roughness: 0.35, metalness: 0.72 });
    const alloyMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.24, metalness: 0.88 });
    const crateMat = new THREE.MeshStandardMaterial({ color: 0x1b2b44, roughness: 0.55, metalness: 0.35 });
    const canopyMat = new THREE.MeshPhysicalMaterial({
      color: 0x0b1526,
      roughness: 0.1,
      metalness: 0.4,
      clearcoat: 1.0,
    });
    const cyanGlow = new THREE.MeshBasicMaterial({ color: 0x22e6ff });
    const magGlow = new THREE.MeshBasicMaterial({ color: 0xff3df0 });
    const goldGlow = new THREE.MeshBasicMaterial({ color: 0xffd24a });

    // === LEFT BAY: Tactical Hover-Skiff ===
    this.skiffGroup = new THREE.Group();
    this.skiffGroup.position.set(-3.45, 0.42, -2.1);
    this.skiffGroup.rotation.y = 0.62;

    const hullGeo = new THREE.BoxGeometry(1.22, 0.36, 2.55);
    const noseGeo = new THREE.BoxGeometry(0.92, 0.26, 0.75);
    const podGeo = new THREE.BoxGeometry(0.32, 0.28, 1.9);
    const skiffCanopyGeo = new THREE.BoxGeometry(0.76, 0.28, 1.05);
    const padGlowGeo = new THREE.BoxGeometry(0.28, 0.05, 0.7);
    const hullTrimGeo = new THREE.BoxGeometry(1.26, 0.045, 2.3);

    const hull = new THREE.Mesh(hullGeo, bodyMat);
    hull.castShadow = true;
    const nose = new THREE.Mesh(noseGeo, alloyMat);
    nose.position.set(0, -0.02, 1.48);
    nose.rotation.x = 0.14;
    const canopy = new THREE.Mesh(skiffCanopyGeo, canopyMat);
    canopy.position.set(0, 0.24, 0.15);
    canopy.rotation.x = 0.12;
    const trim = new THREE.Mesh(hullTrimGeo, cyanGlow);
    trim.position.y = 0.04;

    this.skiffGroup.add(hull, nose, canopy, trim);
    for (const sx of [-0.74, 0.74]) {
      const pod = new THREE.Mesh(podGeo, alloyMat);
      pod.position.set(sx, -0.03, -0.08);
      pod.castShadow = true;
      const glow = new THREE.Mesh(padGlowGeo, cyanGlow);
      glow.position.set(sx, -0.18, 0.2);
      this.skiffGroup.add(pod, glow);
    }
    this.scene.add(this.skiffGroup);

    // Showroom Cyber-Moto X9 Superbike parked on left-front hangar deck
    this.lobbyBike = new Vehicle(this.scene);
    for (let i = 1; i < this.lobbyBike.bikes.length; i++) {
      this.lobbyBike.bikes[i].group.visible = false;
    }
    const showBike = this.lobbyBike.bikes[0];
    if (showBike) {
      showBike.pos.set(-2.95, 0, 0.45);
      showBike.group.position.set(-2.95, 0, 0.45);
      showBike.group.rotation.y = -0.82;
      showBike.bodyTilt.rotation.z = 0.08;
      showBike.beacon.visible = false;
    }

    // === RIGHT BAY: Holographic Campus Island Tactical Table + Supply Crates ===
    const tableGroup = new THREE.Group();
    tableGroup.position.set(3.25, 0, -1.85);
    tableGroup.rotation.y = -0.58;

    const tblBaseGeo = new THREE.CylinderGeometry(0.75, 0.92, 0.78, 8);
    const tblTopGeo = new THREE.CylinderGeometry(1.02, 0.94, 0.12, 8);
    const tblRimGeo = new THREE.RingGeometry(0.95, 1.02, 8);
    tblRimGeo.rotateX(-Math.PI / 2);

    const tblBase = new THREE.Mesh(tblBaseGeo, bodyMat);
    tblBase.position.y = 0.39;
    tblBase.castShadow = true;
    const tblTop = new THREE.Mesh(tblTopGeo, alloyMat);
    tblTop.position.y = 0.84;
    const tblRim = new THREE.Mesh(tblRimGeo, cyanGlow);
    tblRim.position.y = 0.905;
    tableGroup.add(tblBase, tblTop, tblRim);

    // Rotating 3D holographic campus island projection
    this.holoTableGroup = new THREE.Group();
    this.holoTableGroup.position.y = 1.24;
    const holoGridGeo = new THREE.OctahedronGeometry(0.42, 1);
    const holoGridMat = new THREE.MeshBasicMaterial({
      color: 0x22e6ff,
      wireframe: true,
      transparent: true,
      opacity: 0.45,
    });
    const holoCore = new THREE.Mesh(holoGridGeo, holoGridMat);
    holoCore.scale.set(1.25, 0.48, 1.25);

    const holoRingGeo = new THREE.TorusGeometry(0.68, 0.012, 8, 32);
    holoRingGeo.rotateX(Math.PI / 2);
    const holoRing = new THREE.Mesh(holoRingGeo, magGlow);

    const pipGeo = new THREE.BoxGeometry(0.05, 0.18, 0.05);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const pip = new THREE.Mesh(pipGeo, i === 0 ? goldGlow : cyanGlow);
      pip.position.set(Math.cos(a) * 0.42, 0.08, Math.sin(a) * 0.42);
      this.holoTableGroup.add(pip);
    }
    this.holoTableGroup.add(holoCore, holoRing);
    tableGroup.add(this.holoTableGroup);
    this.scene.add(tableGroup);

    // Tactical armored supply crates flanking rear left & right
    const crateGeo = new THREE.BoxGeometry(0.85, 0.62, 0.85);
    const crateBandGeo = new THREE.BoxGeometry(0.87, 0.06, 0.87);
    const cratePositions = [
      [-4.6, 0.31, -4.6, 0.25],
      [-4.2, 0.93, -4.7, -0.15],
      [4.4, 0.31, -4.3, -0.32],
    ];
    for (const [cx, cy, cz, ry] of cratePositions) {
      const cg = new THREE.Group();
      cg.position.set(cx, cy, cz);
      cg.rotation.y = ry;
      const box = new THREE.Mesh(crateGeo, crateMat);
      box.castShadow = true;
      box.receiveShadow = true;
      const band = new THREE.Mesh(crateBandGeo, goldGlow);
      band.position.y = 0.14;
      cg.add(box, band);
      this.scene.add(cg);
    }

    this._track(bodyMat);
    this._track(alloyMat);
    this._track(crateMat);
    this._track(canopyMat);
    this._track(cyanGlow);
    this._track(magGlow);
    this._track(goldGlow);
    this._track(hullGeo);
    this._track(noseGeo);
    this._track(podGeo);
    this._track(skiffCanopyGeo);
    this._track(padGlowGeo);
    this._track(hullTrimGeo);
    this._track(tblBaseGeo);
    this._track(tblTopGeo);
    this._track(tblRimGeo);
    this._track(holoGridGeo);
    this._track(holoGridMat);
    this._track(holoRingGeo);
    this._track(pipGeo);
    this._track(crateGeo);
    this._track(crateBandGeo);
  }

  _buildShowdownTerminal() {
    // Interactive Final Showdown Vault Gate Terminal along the rear taxi centerline (z = -9.2)
    this.showdownTerm = new THREE.Group();
    this.showdownTerm.position.set(0, 0, -9.2);

    const baseMat = new THREE.MeshStandardMaterial({ color: 0x161f33, roughness: 0.34, metalness: 0.82 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.22, metalness: 0.9 });
    const crimsonGlow = new THREE.MeshBasicMaterial({ color: 0xff3355 });
    const goldGlow = new THREE.MeshBasicMaterial({ color: 0xffd24a });

    const plinthGeo = new THREE.CylinderGeometry(0.62, 0.78, 0.92, 8);
    const plinth = new THREE.Mesh(plinthGeo, baseMat);
    plinth.position.y = 0.46;
    plinth.castShadow = true;

    const collarGeo = new THREE.CylinderGeometry(0.68, 0.68, 0.1, 8);
    const collar = new THREE.Mesh(collarGeo, trimMat);
    collar.position.y = 0.95;

    const ringGeo = new THREE.RingGeometry(1.08, 1.24, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const floorRing = new THREE.Mesh(ringGeo, goldGlow);
    floorRing.position.y = 0.018;

    this.showdownOrbGroup = new THREE.Group();
    this.showdownOrbGroup.position.y = 1.52;
    const coreGeo = new THREE.OctahedronGeometry(0.28, 0);
    const core = new THREE.Mesh(coreGeo, crimsonGlow);
    const orbitGeo = new THREE.TorusGeometry(0.46, 0.016, 8, 28);
    const orbitA = new THREE.Mesh(orbitGeo, goldGlow);
    orbitA.rotation.x = Math.PI * 0.32;
    const orbitB = new THREE.Mesh(orbitGeo, crimsonGlow);
    orbitB.rotation.y = Math.PI * 0.45;
    this.showdownOrbGroup.add(core, orbitA, orbitB);

    const beamGeo = new THREE.CylinderGeometry(0.08, 0.28, 4.8, 12, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xffd24a,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.y = 2.6;

    this.showdownTerm.add(plinth, collar, floorRing, this.showdownOrbGroup, beam);
    this.scene.add(this.showdownTerm);

    this._track(baseMat);
    this._track(trimMat);
    this._track(crimsonGlow);
    this._track(goldGlow);
    this._track(plinthGeo);
    this._track(collarGeo);
    this._track(ringGeo);
    this._track(coreGeo);
    this._track(orbitGeo);
    this._track(beamGeo);
    this._track(beamMat);
  }

  _buildAtmosphere() {
    // Soft vertical gradient texture for volumetric light shafts (no harsh cone seams)
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 256;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, 'rgba(255,255,255,0.45)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.12)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 256);
    const beamTex = new THREE.CanvasTexture(c);
    beamTex.colorSpace = THREE.SRGBColorSpace;

    // Overhead hero cyan spotlight shaft
    const heroBeamGeo = new THREE.CylinderGeometry(0.55, 2.45, 6.2, 24, 1, true);
    const heroBeamMat = new THREE.MeshBasicMaterial({
      map: beamTex,
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const heroBeam = new THREE.Mesh(heroBeamGeo, heroBeamMat);
    heroBeam.position.set(0, 3.1, 0);
    this.scene.add(heroBeam);

    // Diagonal warm amber hangar door god-rays
    const rayGeo = new THREE.CylinderGeometry(1.1, 3.8, 12, 20, 1, true);
    const rayMat = new THREE.MeshBasicMaterial({
      map: beamTex,
      color: 0xffa94d,
      transparent: true,
      opacity: 0.11,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    for (const rx of [-2.4, 2.4]) {
      const ray = new THREE.Mesh(rayGeo, rayMat);
      ray.position.set(rx, 3.6, -13.5);
      ray.rotation.x = 0.65;
      ray.rotation.z = rx * -0.06;
      this.scene.add(ray);
    }

    // Floating illuminated atmospheric dust & spark motes
    const moteCount = 130;
    const motePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      motePos[i * 3] = (Math.random() - 0.5) * 11;
      motePos[i * 3 + 1] = 0.25 + Math.random() * 4.4;
      motePos[i * 3 + 2] = -12 + Math.random() * 14;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    const moteMat = new THREE.PointsMaterial({
      color: 0x93c5fd,
      size: 0.042,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.motes = new THREE.Points(moteGeo, moteMat);
    this.scene.add(this.motes);

    this._track(beamTex);
    this._track(heroBeamGeo);
    this._track(heroBeamMat);
    this._track(rayGeo);
    this._track(rayMat);
    this._track(moteGeo);
    this._track(moteMat);
  }

  _bindControls() {
    const dom = this.renderer.domElement;
    this._onDown = (e) => {
      if (e.target !== dom) return;
      this._dragging = true;
      this._lastX = e.clientX;
      this._lastY = e.clientY;
    };
    this._onMove = (e) => {
      const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      const ny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
      this.parallaxX = nx * 0.22;
      this.parallaxY = -ny * 0.08;

      if (!this._dragging) return;
      const dx = e.clientX - this._lastX;
      const dy = e.clientY - this._lastY;
      this._lastX = e.clientX;
      this._lastY = e.clientY;

      if (this.roamMode) {
        this._roamCamYaw -= dx * 0.0065;
        this._roamCamPitch = THREE.MathUtils.clamp(this._roamCamPitch + dy * 0.0045, -0.08, 0.72);
      } else {
        this.turntableVel = dx * 0.025;
        this.turntableYaw += dx * 0.012;
      }
    };
    this._onUp = () => {
      this._dragging = false;
    };
    this._onWheel = (e) => {
      if (!this.roamMode || e.target !== dom) return;
      this._roamCamDist = THREE.MathUtils.clamp(this._roamCamDist + e.deltaY * 0.0025, 2.3, 6.2);
    };
    this._onDblClick = (e) => {
      if (e.target !== dom || this.roamMode) return;
      this.turntableYaw = 0.28;
      this.turntableVel = 0;
      this.setCameraPreset('full');
      this.onCamPresetChange?.('full');
    };
    this._onKeyDown = (e) => {
      if (this.isInputBlocked()) return;
      this._keys.add(e.code);
      if (!e.repeat) {
        if (e.code === 'Escape' && this.cameraPreset !== 'full') {
          this.setCameraPreset('full');
          this.onCamPresetChange?.('full');
        } else if (!this.roamMode && (e.code === 'ArrowLeft' || e.code === 'KeyA')) {
          this.onCharacterStep?.(-1);
        } else if (!this.roamMode && (e.code === 'ArrowRight' || e.code === 'KeyD')) {
          this.onCharacterStep?.(1);
        } else if (e.code === 'KeyR') {
          this.setRoamMode(!this.roamMode);
        } else if (e.code === 'KeyE' && this.roamMode && this._nearestHotspot) {
          this.triggerHotspot(this._nearestHotspot.id);
        } else if (e.code === 'Space' && this.roamMode && this._roamCtrl.grounded) {
          this._roamCtrl.vel.y = 5.4;
          this._roamCtrl.grounded = false;
        }
      }
    };
    this._onKeyUp = (e) => {
      this._keys.delete(e.code);
    };
    this._onBlur = () => {
      this._keys.clear();
      this._dragging = false;
    };

    window.addEventListener('pointerdown', this._onDown);
    window.addEventListener('pointermove', this._onMove);
    window.addEventListener('pointerup', this._onUp);
    window.addEventListener('wheel', this._onWheel, { passive: true });
    window.addEventListener('dblclick', this._onDblClick);
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
  }

  setSkyPreset(presetId) {
    if (presetId === 'neon_night') {
      this.scene.background.setHex(0x03060f);
      this.scene.fog.color.setHex(0x040916);
      this.hemiLight.color.setHex(0x60a5fa);
      this.hemiLight.intensity = 0.72;
      this.bayBackLight.color.setHex(0x22e6ff);
      this.bayBackLight.intensity = 22;
    } else if (presetId === 'overcast_dawn') {
      this.scene.background.setHex(0x16243a);
      this.scene.fog.color.setHex(0x1c2c44);
      this.hemiLight.color.setHex(0xdbeafe);
      this.hemiLight.intensity = 1.2;
      this.bayBackLight.color.setHex(0xf1f5f9);
      this.bayBackLight.intensity = 24;
    } else {
      this.scene.background.setHex(0x050914);
      this.scene.fog.color.setHex(0x060b18);
      this.hemiLight.color.setHex(0x9bc7ff);
      this.hemiLight.intensity = 0.85;
      this.bayBackLight.color.setHex(0xffa94d);
      this.bayBackLight.intensity = 26;
    }
  }

  setRoamMode(enabled) {
    this.roamMode = !!enabled;
    this._keys.clear();
    if (this.roamMode) {
      // Step character smoothly onto the hangar deck facing down the hangar apron
      this._roamCtrl.pos.set(0, 0.19, 0.2);
      this._roamCtrl.vel.set(0, 0, 0);
      this._roamCtrl.yaw = Math.PI;
      this._roamCamYaw = Math.PI;
      this._roamCamPitch = 0.24;
      this._roamCamDist = 3.85;
      this.camera.fov = 52;
      this.camera.updateProjectionMatrix();
    } else {
      this._roamCtrl.pos.set(0, 0.19, 0);
      this._roamCtrl.vel.set(0, 0, 0);
      this._roamCtrl.speedRatio = 0;
      this.playerAnim.root.position.set(0, 0.19, 0);
      this.playerAnim.secondary.reset(this.playerAnim.root.position);
      this.playerAnim.puppy?.reset(this.playerAnim.root.position, this.turntableYaw);
      this.playerAnim.pikachu?.reset(this.playerAnim.root.position, this.turntableYaw);
      this.playerAnim.charizard?.reset(this.playerAnim.root.position, this.turntableYaw);
      this.playerAnim.greninja?.reset(this.playerAnim.root.position, this.turntableYaw);
      this.camera.fov = 36;
      this.camera.updateProjectionMatrix();
      this._nearestHotspot = null;
    }
    this.onRoamChange?.(this.roamMode);
  }

  getNearestHotspot() {
    return this.roamMode ? this._nearestHotspot : null;
  }

  triggerHotspot(id) {
    if (id === 'pedestal') {
      this.setRoamMode(false);
      return;
    }
    if (id === 'hover_skiff') {
      this._skiffBoostTimer = 1.6;
      this.playerAnim.triggerEmote('ready');
    }
    this.onHotspotTrigger?.(id);
  }

  _arrangeSquadSlots(slideDir = 0, immediate = false) {
    this.squadMates = [];
    const others = CHARACTERS.filter((c) => c.id !== this.activeCharacterId);
    const priority = ['aria', 'maya', 'sora', 'vikram', 'akki'];
    others.sort((a, b) => priority.indexOf(a.id) - priority.indexOf(b.id));

    const slots = [
      { x: -1.85, z: -1.9, yaw: 0.32, puppyOff: -0.68 },
      { x: 1.85, z: -1.9, yaw: -0.34, puppyOff: 0.68 },
      { x: -2.35, z: -4.2, yaw: 0.38, puppyOff: -0.72 },
      { x: 2.35, z: -4.2, yaw: -0.38, puppyOff: 0.72 },
    ];

    const snapOrSet = (anim, tx, ty, tz, tyaw, puppyOff) => {
      this._charTargets.set(anim, { x: tx, y: ty, z: tz, yaw: tyaw, puppyOff });
      if (immediate) {
        anim.root.position.set(tx, ty, tz);
        anim.root.rotation.y = tyaw;
        anim.secondary.reset(anim.root.position);
        anim.puppy?.reset(anim.root.position, tyaw);
        anim.pikachu?.reset(anim.root.position, tyaw);
        anim.charizard?.reset(anim.root.position, tyaw);
        anim.greninja?.reset(anim.root.position, tyaw);
      }
    };

    snapOrSet(this.playerAnim, 0, 0.19, 0, this.turntableYaw, 0.72);
    if (!immediate && slideDir !== 0) {
      this.turntableVel = slideDir * 0.042;
      this.playerAnim.triggerEmote('ready');
    }

    others.slice(0, 4).forEach((cfg, idx) => {
      const anim = this.charPool.get(cfg.id);
      if (!anim) return;
      const slot = slots[idx];
      snapOrSet(anim, slot.x, 0.08, slot.z, slot.yaw, slot.puppyOff);
      this.squadMates.push({ anim, yaw: slot.yaw, puppyOff: slot.puppyOff });
    });
  }

  setCharacter(characterId, settings) {
    if (this.activeCharacterId === characterId) return;
    const prevIdx = CHARACTERS.findIndex((c) => c.id === this.activeCharacterId);
    const nextIdx = CHARACTERS.findIndex((c) => c.id === characterId);
    const slideDir = prevIdx >= 0 && nextIdx >= 0 ? (nextIdx > prevIdx ? 1 : -1) : 1;

    this.activeCharacterId = characterId;
    this.playerAnim = this.charPool.get(characterId) || this.playerAnim;
    this.playerAnim.applyColors(settings);
    this._arrangeSquadSlots(slideDir, false);
  }

  setAspect(aspect) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  setCameraPreset(presetId) {
    if (this.roamMode) this.setRoamMode(false);
    const p = CAMERA_PRESETS[presetId] || CAMERA_PRESETS.full;
    this.cameraPreset = presetId;
    this._desiredCamPos.set(...p.pos);
    this._desiredCamTarget.set(...p.target);
    if (presetId === 'companion') {
      this.triggerCompanionSkill();
    }
  }

  getFocusDistance() {
    return (CAMERA_PRESETS[this.cameraPreset] || CAMERA_PRESETS.full).focus;
  }

  applyColors(settings) {
    this.playerAnim.applyColors(settings);
  }

  setWeaponSlot(slotIdx) {
    this.playerAnim.setWeaponSlot(slotIdx);
  }

  triggerEmote(id) {
    this.playerAnim.triggerEmote(id);
  }

  triggerCompanionSkill() {
    this.playerAnim.triggerCompanionSkill();
  }

  _getFloorHeightAt(x, z) {
    const r = Math.hypot(x, z);
    if (r < 1.18) return 0.19;
    if (r < 1.52) return 0.1;
    if (
      Math.hypot(x + 1.85, z + 1.9) < 0.65 ||
      Math.hypot(x - 1.85, z + 1.9) < 0.65 ||
      Math.hypot(x + 2.35, z + 4.2) < 0.65 ||
      Math.hypot(x - 2.35, z + 4.2) < 0.65
    )
      return 0.08;
    return 0.0;
  }

  _updateRoam(dt, elapsed) {
    const ctrl = this._roamCtrl;
    const blocked = this.isInputBlocked();
    const moveX = blocked
      ? 0
      : (this._keys.has('KeyD') || this._keys.has('ArrowRight') ? 1 : 0) -
        (this._keys.has('KeyA') || this._keys.has('ArrowLeft') ? 1 : 0);
    const moveY = blocked
      ? 0
      : (this._keys.has('KeyW') || this._keys.has('ArrowUp') ? 1 : 0) -
        (this._keys.has('KeyS') || this._keys.has('ArrowDown') ? 1 : 0);
    const sprint = !blocked && (this._keys.has('ShiftLeft') || this._keys.has('ShiftRight'));

    // Camera-relative planar movement
    const fwdX = -Math.sin(this._roamCamYaw);
    const fwdZ = -Math.cos(this._roamCamYaw);
    const rightX = Math.cos(this._roamCamYaw);
    const rightZ = -Math.sin(this._roamCamYaw);

    let dx = rightX * moveX + fwdX * moveY;
    let dz = rightZ * moveX + fwdZ * moveY;
    const mag = Math.hypot(dx, dz);
    if (mag > 0.001) {
      dx /= mag;
      dz /= mag;
    }

    const maxSpeed = sprint ? 6.4 : 3.6;
    const tvx = mag > 0.001 ? dx * maxSpeed : 0;
    const tvz = mag > 0.001 ? dz * maxSpeed : 0;
    const accel = 1 - Math.exp(-(mag > 0.001 ? 14 : 16) * dt);
    ctrl.vel.x = THREE.MathUtils.lerp(ctrl.vel.x, tvx, accel);
    ctrl.vel.z = THREE.MathUtils.lerp(ctrl.vel.z, tvz, accel);

    ctrl.pos.x += ctrl.vel.x * dt;
    ctrl.pos.z += ctrl.vel.z * dt;

    // Hangar interior bounds + obstacle circle push-out
    ctrl.pos.x = THREE.MathUtils.clamp(ctrl.pos.x, -5.7, 5.7);
    ctrl.pos.z = THREE.MathUtils.clamp(ctrl.pos.z, -18.2, 4.4);
    for (const ob of LOBBY_OBSTACLES) {
      const ox = ctrl.pos.x - ob.x;
      const oz = ctrl.pos.z - ob.z;
      const d = Math.hypot(ox, oz);
      if (d < ob.r && d > 0.0001) {
        ctrl.pos.x = ob.x + (ox / d) * ob.r;
        ctrl.pos.z = ob.z + (oz / d) * ob.r;
      }
    }

    // Vertical hop & pedestal step-up
    const floorY = this._getFloorHeightAt(ctrl.pos.x, ctrl.pos.z);
    if (!ctrl.grounded) {
      ctrl.vel.y -= 18 * dt;
      ctrl.pos.y += ctrl.vel.y * dt;
      if (ctrl.pos.y <= floorY) {
        ctrl.pos.y = floorY;
        ctrl.vel.y = 0;
        ctrl.grounded = true;
      }
    } else {
      ctrl.pos.y = THREE.MathUtils.lerp(ctrl.pos.y, floorY, 1 - Math.exp(-16 * dt));
    }

    const horizSpeed = Math.hypot(ctrl.vel.x, ctrl.vel.z);
    ctrl.speedRatio = THREE.MathUtils.clamp(horizSpeed / 3.6, 0, 1.8);
    if (ctrl.speedRatio > 0.05 && ctrl.grounded) {
      ctrl.walkPhase += dt * (7.5 + ctrl.speedRatio * 3.5);
    }

    if (horizSpeed > 0.2) {
      const targetYaw = Math.atan2(ctrl.vel.x, ctrl.vel.z);
      let diff = targetYaw - ctrl.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      ctrl.yaw += diff * (1 - Math.exp(-13 * dt));
    }

    this.playerAnim.root.position.copy(ctrl.pos);
    this.playerAnim.root.rotation.y = ctrl.yaw;
    this.playerAnim.update(dt, elapsed, ctrl, {
      lobbyMode: false,
      lobbyRoam: true,
      groundHeightFn: (x, z) => this._getFloorHeightAt(x, z),
    });

    // Third-person Hangar Orbit Camera
    const cosP = Math.cos(this._roamCamPitch);
    const sinP = Math.sin(this._roamCamPitch);
    const camGoalX = THREE.MathUtils.clamp(
      ctrl.pos.x + Math.sin(this._roamCamYaw) * cosP * this._roamCamDist,
      -6.2,
      6.2
    );
    const camGoalY = THREE.MathUtils.clamp(ctrl.pos.y + 1.45 + sinP * this._roamCamDist, 0.65, 5.4);
    const camGoalZ = THREE.MathUtils.clamp(
      ctrl.pos.z + Math.cos(this._roamCamYaw) * cosP * this._roamCamDist,
      -19.5,
      6.4
    );

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, camGoalX, 11, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, camGoalY, 11, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, camGoalZ, 11, dt);

    this._camTarget.x = THREE.MathUtils.damp(this._camTarget.x, ctrl.pos.x, 12, dt);
    this._camTarget.y = THREE.MathUtils.damp(this._camTarget.y, ctrl.pos.y + 1.25, 12, dt);
    this._camTarget.z = THREE.MathUtils.damp(this._camTarget.z, ctrl.pos.z, 12, dt);
    this.camera.lookAt(this._camTarget);

    // Find nearest Hangar hotspot
    let best = null;
    let bestD = Infinity;
    for (const h of LOBBY_HOTSPOTS) {
      const d = Math.hypot(ctrl.pos.x - h.pos[0], ctrl.pos.z - h.pos[1]);
      if (d <= h.radius && d < bestD) {
        bestD = d;
        best = h;
      }
    }
    this._nearestHotspot = best;
  }

  update(dt, elapsed) {
    this.holoRingGroup.rotation.y = -elapsed * 0.28;
    if (this.bayBackLight) {
      this.bayBackLight.intensity = 18.5 + Math.sin(elapsed * 1.5) * 3.5;
    }
    if (this._muleGlows) {
      const mg = 0.85 + Math.sin(elapsed * 5.2) * 0.25;
      for (const g of this._muleGlows) g.scale.set(mg, 1, 1);
    }
    if (this.showdownOrbGroup) {
      this.showdownOrbGroup.rotation.y = elapsed * 1.1;
      this.showdownOrbGroup.position.y = 1.52 + Math.sin(elapsed * 2.5) * 0.08;
    }

    if (this._skiffBoostTimer > 0) this._skiffBoostTimer = Math.max(0, this._skiffBoostTimer - dt);
    if (this.skiffGroup) {
      const boostAmp = this._skiffBoostTimer > 0 ? 0.14 : 0.035;
      const boostFreq = this._skiffBoostTimer > 0 ? 12 : 1.9;
      this.skiffGroup.position.y = 0.42 + (this._skiffBoostTimer > 0 ? 0.14 : 0) + Math.sin(elapsed * boostFreq) * boostAmp;
    }
    if (this.holoTableGroup) {
      this.holoTableGroup.rotation.y = elapsed * 0.55;
      this.holoTableGroup.position.y = 1.24 + Math.sin(elapsed * 2.4) * 0.025;
    }

    this.motes.rotation.y = elapsed * 0.04;

    for (const mate of this.squadMates) {
      const tgt = this._charTargets.get(mate.anim);
      if (tgt) {
        mate.anim.root.position.x = THREE.MathUtils.damp(mate.anim.root.position.x, tgt.x, 11, dt);
        mate.anim.root.position.y = THREE.MathUtils.damp(mate.anim.root.position.y, tgt.y, 11, dt);
        mate.anim.root.position.z = THREE.MathUtils.damp(mate.anim.root.position.z, tgt.z, 11, dt);
        let diff = tgt.yaw - mate.anim.root.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        mate.anim.root.rotation.y += diff * (1 - Math.exp(-10 * dt));
      }
      mate.anim.update(dt, elapsed, null, {
        lobbyMode: true,
        groundHeightFn: (x, z) => this._getFloorHeightAt(x, z),
        puppyLobbySideOffset: mate.puppyOff,
      });
    }

    if (this.roamMode) {
      this._updateRoam(dt, elapsed);
      return;
    }

    if (!this._dragging) {
      this.turntableYaw += this.turntableVel * dt * 60;
      this.turntableVel *= Math.exp(-7 * dt);
    }
    this.playerAnim.root.position.x = THREE.MathUtils.damp(this.playerAnim.root.position.x, 0, 12, dt);
    this.playerAnim.root.position.y = THREE.MathUtils.damp(this.playerAnim.root.position.y, 0.19, 12, dt);
    this.playerAnim.root.position.z = THREE.MathUtils.damp(this.playerAnim.root.position.z, 0, 12, dt);
    this.playerAnim.root.rotation.y = this.turntableYaw;
    this.pedestal.rotation.y = this.turntableYaw;
    this.playerAnim.update(dt, elapsed, null, {
      lobbyMode: true,
      groundHeightFn: (x, z) => this._getFloorHeightAt(x, z),
      puppyLobbySideOffset: 0.72,
    });

    const pScale = this.cameraPreset === 'full' ? 1.0 : 0.35;
    const goalX = this._desiredCamPos.x + this.parallaxX * pScale;
    const goalY = this._desiredCamPos.y + this.parallaxY * pScale;
    const goalZ = this._desiredCamPos.z;

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, goalX, 6.5, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, goalY, 6.5, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, goalZ, 6.5, dt);

    this._camTarget.x = THREE.MathUtils.damp(this._camTarget.x, this._desiredCamTarget.x, 7.5, dt);
    this._camTarget.y = THREE.MathUtils.damp(this._camTarget.y, this._desiredCamTarget.y, 7.5, dt);
    this._camTarget.z = THREE.MathUtils.damp(this._camTarget.z, this._desiredCamTarget.z, 7.5, dt);
    this.camera.lookAt(this._camTarget);
  }

  dispose() {
    window.removeEventListener('pointerdown', this._onDown);
    window.removeEventListener('pointermove', this._onMove);
    window.removeEventListener('pointerup', this._onUp);
    window.removeEventListener('wheel', this._onWheel);
    window.removeEventListener('dblclick', this._onDblClick);
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
    this.reflector?.dispose?.();
    this.lobbyBike?.dispose?.();
    for (const anim of this.charPool.values()) anim.dispose();
    this.charPool.clear();
    for (const d of this.disposables) d.dispose();
  }
}
