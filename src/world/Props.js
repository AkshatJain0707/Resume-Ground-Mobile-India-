import * as THREE from 'three';
import { STATIONS } from '../resume/Stations.config.js';
import { Terrain } from './Terrain.js';

export class Props {
  constructor(scene, quality = { tier: 'high' }) {
    this.scene = scene;
    this.quality = quality;
    this.disposables = [];
    this.landmarks = new Map();
    this.animatedScreens = [];
    this.banners = [];
    this.helices = [];
    this.bioVats = [];
    this.motePoints = null;
    this.grassUniforms = { uTime: { value: 0 } };

    this.darkMetal = new THREE.MeshStandardMaterial({ color: 0x151e30, roughness: 0.42, metalness: 0.65 });
    this.lightSteel = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.78 });
    this.slateMat = new THREE.MeshStandardMaterial({ color: 0x24324a, roughness: 0.58, metalness: 0.32 });
    this.glassMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.38,
      roughness: 0.08,
      metalness: 0.25,
    });
    this.cyanMat = new THREE.MeshStandardMaterial({ color: 0x22e6ff, emissive: 0x22e6ff, emissiveIntensity: 2.1 });
    this.magMat = new THREE.MeshStandardMaterial({ color: 0xff3df0, emissive: 0xff3df0, emissiveIntensity: 2.1 });
    this.greenMat = new THREE.MeshStandardMaterial({ color: 0x37ff8b, emissive: 0x37ff8b, emissiveIntensity: 2.1 });
    this.goldMat = new THREE.MeshStandardMaterial({
      color: 0xffd24a,
      emissive: 0xffd24a,
      emissiveIntensity: 1.5,
      roughness: 0.2,
      metalness: 0.85,
    });

    this.disposables.push(
      this.darkMetal,
      this.lightSteel,
      this.slateMat,
      this.glassMat,
      this.cyanMat,
      this.magMat,
      this.greenMat,
      this.goldMat
    );

    this._buildAllLandmarks();
    this._buildResearchLabDecor();
    this._buildIslandFoliageAndGrass();
    this._buildCampusBanners();
    this._buildCampusStreetlightsAndBoulders();
  }

  _buildResearchLabDecor() {
    // 1. Rotating Holographic DNA Double-Helix Towers at Plaza & Clinical Research Sector
    const helixSites = [
      { x: 10.5, z: -10.5, colA: 0x22e6ff, colB: 0x37ff8b },
      { x: -10.5, z: -10.5, colA: 0xff3df0, colB: 0x22e6ff },
      { x: -152, z: -30, colA: 0x37ff8b, colB: 0x22e6ff },
    ];
    const orbGeo = new THREE.SphereGeometry(0.14, 10, 10);
    const rungGeo = new THREE.CylinderGeometry(0.035, 0.035, 1.32, 6);
    const pedGeo = new THREE.CylinderGeometry(0.95, 1.15, 0.42, 16);
    const emitterGeo = new THREE.CylinderGeometry(0.65, 0.85, 0.14, 16);
    this.disposables.push(orbGeo, rungGeo, pedGeo, emitterGeo);

    for (const site of helixSites) {
      const baseY = Terrain.getHeightAt(site.x, site.z);
      const plinth = new THREE.Group();
      plinth.position.set(site.x, baseY, site.z);

      const ped = new THREE.Mesh(pedGeo, this.darkMetal);
      ped.position.y = 0.21;
      const matA = new THREE.MeshStandardMaterial({ color: site.colA, emissive: site.colA, emissiveIntensity: 1.9 });
      const matB = new THREE.MeshStandardMaterial({ color: site.colB, emissive: site.colB, emissiveIntensity: 1.9 });
      this.disposables.push(matA, matB);

      const em = new THREE.Mesh(emitterGeo, matA);
      em.position.y = 0.48;
      plinth.add(ped, em);

      const helix = new THREE.Group();
      helix.position.y = 0.8;
      const rungs = 7;
      for (let i = 0; i < rungs; i++) {
        const y = i * 0.56;
        const a = i * 0.78;
        const cx = Math.cos(a) * 0.66;
        const cz = Math.sin(a) * 0.66;

        const orb1 = new THREE.Mesh(orbGeo, matA);
        orb1.position.set(cx, y, cz);
        const orb2 = new THREE.Mesh(orbGeo, matB);
        orb2.position.set(-cx, y, -cz);
        const rung = new THREE.Mesh(rungGeo, this.glassMat);
        rung.position.set(0, y, 0);
        rung.rotation.order = 'YXZ';
        rung.rotation.y = -a;
        rung.rotation.z = Math.PI / 2;
        helix.add(orb1, orb2, rung);
      }
      plinth.add(helix);
      this.scene.add(plinth);
      this.helices.push(helix);
    }

    // 2. Bio-Tech Cryo Incubation Pods & Specimen Chambers around Research Lab & Data Center
    const vatSites = [
      { x: -158, z: -18, col: 0x37ff8b },
      { x: -158, z: -42, col: 0x22e6ff },
      { x: -10, z: -158, col: 0x22e6ff },
      { x: 10, z: -158, col: 0xa78bfa },
      { x: 112, z: -142, col: 0x22e6ff },
    ];
    const vatGlassGeo = new THREE.CylinderGeometry(0.55, 0.55, 2.1, 14);
    const vatCapGeo = new THREE.CylinderGeometry(0.64, 0.64, 0.24, 14);
    const specGeo = new THREE.OctahedronGeometry(0.28, 1);
    this.disposables.push(vatGlassGeo, vatCapGeo, specGeo);

    for (const vs of vatSites) {
      const vy = Terrain.getHeightAt(vs.x, vs.z);
      const vg = new THREE.Group();
      vg.position.set(vs.x, vy, vs.z);

      const botCap = new THREE.Mesh(vatCapGeo, this.darkMetal);
      botCap.position.y = 0.12;
      const topCap = new THREE.Mesh(vatCapGeo, this.darkMetal);
      topCap.position.y = 2.34;
      const vatGlass = new THREE.Mesh(vatGlassGeo, this.glassMat);
      vatGlass.position.y = 1.23;

      const sMat = new THREE.MeshStandardMaterial({ color: vs.col, emissive: vs.col, emissiveIntensity: 2.0, roughness: 0.2 });
      this.disposables.push(sMat);
      const spec = new THREE.Mesh(specGeo, sMat);
      spec.position.y = 1.23;

      vg.add(botCap, topCap, vatGlass, spec);
      this.scene.add(vg);
      this.bioVats.push({ spec, baseY: 1.23, phase: vs.x * 0.13 + vs.z * 0.07 });
    }

    // 3. Cleanroom Solar Energy Collector Arrays flanking hillside campus approaches
    if (this.quality.tier !== 'low') {
      const solarCount = 16;
      const panelGeo = new THREE.BoxGeometry(2.6, 0.08, 1.5);
      const standGeo = new THREE.CylinderGeometry(0.08, 0.12, 1.1, 6);
      const solarMat = new THREE.MeshStandardMaterial({
        color: 0x0f2744,
        roughness: 0.14,
        metalness: 0.82,
        envMapIntensity: 1.5,
      });
      this.disposables.push(panelGeo, standGeo, solarMat);
      const panels = new THREE.InstancedMesh(panelGeo, solarMat, solarCount);
      const stands = new THREE.InstancedMesh(standGeo, this.lightSteel, solarCount);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < solarCount; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const row = Math.floor(i / 2);
        const sx = side * (36 + (row % 2) * 5.2);
        const sz = -72 - Math.floor(row / 2) * 14;
        const sy = Terrain.getHeightAt(sx, sz);

        dummy.position.set(sx, sy + 0.55, sz);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        stands.setMatrixAt(i, dummy.matrix);

        dummy.position.set(sx, sy + 1.1, sz);
        dummy.rotation.set(0.42, side * 0.2, 0);
        dummy.updateMatrix();
        panels.setMatrixAt(i, dummy.matrix);
      }
      panels.instanceMatrix.needsUpdate = true;
      stands.instanceMatrix.needsUpdate = true;
      this.scene.add(stands, panels);
    }

    // 4. Ambient Floating Bio-Lab Nano-Motes
    if (this.quality.tier !== 'low') {
      const moteCount = this.quality.tier === 'ultra' ? 280 : 180;
      const mPos = new Float32Array(moteCount * 3);
      for (let i = 0; i < moteCount; i++) {
        const a = i * 2.39996;
        const r = 10 + (i / moteCount) * 195;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        const y = Terrain.getHeightAt(x, z) + 0.9 + ((i * 13) % 45) * 0.12;
        mPos[i * 3] = x;
        mPos[i * 3 + 1] = y;
        mPos[i * 3 + 2] = z;
      }
      const mGeo = new THREE.BufferGeometry();
      mGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
      const mMat = new THREE.PointsMaterial({
        color: 0x67e8f9,
        size: 0.24,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.motePoints = new THREE.Points(mGeo, mMat);
      this.scene.add(this.motePoints);
      this.disposables.push(mGeo, mMat);
    }

    // 5. North Vault Citadel Final Showdown Arena Pylons & Illuminated Ring
    const arenaPts = [
      [-15, 160],
      [15, 160],
      [-16, 184],
      [16, 184],
    ];
    const pylonGeo = new THREE.CylinderGeometry(0.32, 0.48, 5.2, 8);
    const pylonRingGeo = new THREE.TorusGeometry(0.68, 0.06, 6, 16);
    const pylonCoreGeo = new THREE.OctahedronGeometry(0.42, 0);
    const beamGeo = new THREE.CylinderGeometry(0.16, 0.48, 34, 10, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xff3355,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const pylonGlowMat = new THREE.MeshStandardMaterial({
      color: 0xff3355,
      emissive: 0xff3355,
      emissiveIntensity: 1.9,
      roughness: 0.2,
    });
    this.disposables.push(pylonGeo, pylonRingGeo, pylonCoreGeo, beamGeo, beamMat, pylonGlowMat);
    for (const [ax, az] of arenaPts) {
      const ay = Terrain.getHeightAt(ax, az);
      const pg = new THREE.Group();
      pg.position.set(ax, ay, az);
      const col = new THREE.Mesh(pylonGeo, this.darkMetal);
      col.position.y = 2.6;
      const ring = new THREE.Mesh(pylonRingGeo, pylonGlowMat);
      ring.position.y = 4.6;
      ring.rotation.x = Math.PI / 2;
      const crystal = new THREE.Mesh(pylonCoreGeo, this.goldMat);
      crystal.position.y = 5.75;
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.y = 22.8;
      pg.add(col, ring, crystal, beam);
      this.scene.add(pg);
      this.bioVats.push({ spec: crystal, baseY: 5.75, phase: ax * 0.2 + az * 0.1 });
    }
    const arenaRingGeo = new THREE.RingGeometry(21.4, 22.0, 64);
    arenaRingGeo.rotateX(-Math.PI / 2);
    const innerRingGeo = new THREE.RingGeometry(13.6, 13.9, 64);
    innerRingGeo.rotateX(-Math.PI / 2);
    const arenaRingMat = new THREE.MeshBasicMaterial({
      color: 0xff3355,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const innerRingMat = new THREE.MeshBasicMaterial({
      color: 0xffd24a,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const arenaY = Terrain.getHeightAt(0, 174) + 0.14;
    const arenaRing = new THREE.Mesh(arenaRingGeo, arenaRingMat);
    arenaRing.position.set(0, arenaY, 174);
    const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
    innerRing.position.set(0, arenaY + 0.01, 174);
    const crownHaloGeo = new THREE.TorusGeometry(14.5, 0.14, 8, 48);
    const crownHaloMat = new THREE.MeshBasicMaterial({
      color: 0xff3355,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const crownHalo = new THREE.Mesh(crownHaloGeo, crownHaloMat);
    crownHalo.position.set(0, arenaY + 12.2, 174);
    crownHalo.rotation.x = Math.PI * 0.42;
    this.arenaRingMat = arenaRingMat;
    this.innerRingMat = innerRingMat;
    this.arenaCrownHalo = crownHalo;
    this.scene.add(arenaRing, innerRing, crownHalo);
    this.disposables.push(arenaRingGeo, innerRingGeo, arenaRingMat, innerRingMat, crownHaloGeo, crownHaloMat);
  }

  _makeScreenTex(title, sub, hex) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#060c1a';
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = hex;
    ctx.lineWidth = 5;
    ctx.strokeRect(10, 10, 492, 236);
    ctx.fillStyle = hex;
    ctx.font = 'bold 26px monospace';
    ctx.fillText(title, 28, 54);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '16px monospace';
    ctx.fillText(sub, 28, 92);
    for (let i = 0; i < 8; i++) {
      const h = 24 + ((i * 31) % 72);
      ctx.fillStyle = i % 2 === 0 ? hex : '#ff3df0';
      ctx.fillRect(28 + i * 56, 224 - h, 36, h);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    this.disposables.push(tex);
    this.animatedScreens.push(tex);
    return tex;
  }

  _makeWeakMat(hex) {
    const m = new THREE.MeshStandardMaterial({
      color: hex,
      emissive: hex,
      emissiveIntensity: 2.3,
      roughness: 0.2,
    });
    this.disposables.push(m);
    return m;
  }

  _addPart(group, geo, mat, x, y, z, rx = 0, ry = 0, castShadow = false) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, 0);
    m.castShadow = castShadow;
    m.receiveShadow = true;
    group.add(m);
    this.disposables.push(geo);
    return m;
  }

  _buildAllLandmarks() {
    for (const st of STATIONS) {
      const padY = Terrain.getHeightAt(st.pos[0], st.pos[1]);
      const g = new THREE.Group();
      g.position.set(st.pos[0], padY + 0.16, st.pos[1]);
      g.rotation.y = st.rotY;

      let weakPointMesh = null;

      if (st.id === 'BRIEFING_KIOSK') {
        this._addPart(g, new THREE.BoxGeometry(1.3, 1.0, 0.8), this.darkMetal, 0, 0.5, 0);
        this._addPart(g, new THREE.BoxGeometry(1.5, 0.08, 0.95), this.slateMat, 0, 1.04, 0.08);
        const scrMat = new THREE.MeshBasicMaterial({
          map: this._makeScreenTex('BRIEFING KIOSK', 'SUMMARY · PRESS [E]', '#22e6ff'),
        });
        this.disposables.push(scrMat);
        this._addPart(g, new THREE.BoxGeometry(1.65, 0.95, 0.07), scrMat, 0, 1.75, -0.1, -0.15);
      } else if (st.id === 'SERVER_RACK') {
        for (const rx of [-1.25, 0, 1.25]) {
          this._addPart(g, new THREE.BoxGeometry(1.1, 2.55, 0.9), this.darkMetal, rx, 1.275, 0);
          for (let b = 0; b < 5; b++) {
            this._addPart(
              g,
              new THREE.BoxGeometry(0.84, 0.045, 0.05),
              b % 2 === 0 ? this.cyanMat : this.greenMat,
              rx,
              0.45 + b * 0.4,
              0.46
            );
          }
        }
        weakPointMesh = this._addPart(g, new THREE.BoxGeometry(0.62, 0.62, 0.18), this._makeWeakMat(0x22e6ff), 0, 1.5, 0.52);
      } else if (st.id === 'FUME_HOOD') {
        this._addPart(g, new THREE.BoxGeometry(2.1, 1.0, 1.1), this.darkMetal, 0, 0.5, 0);
        this._addPart(g, new THREE.BoxGeometry(2.05, 0.08, 1.15), this.lightSteel, 0, 1.04, 0);
        this._addPart(g, new THREE.BoxGeometry(2.05, 1.5, 0.22), this.slateMat, 0, 1.8, -0.42);
        this._addPart(g, new THREE.BoxGeometry(2.1, 0.25, 1.1), this.darkMetal, 0, 2.65, 0);
        this._addPart(g, new THREE.BoxGeometry(1.85, 1.1, 0.04), this.glassMat, 0, 1.7, 0.45);
        weakPointMesh = this._addPart(g, new THREE.CylinderGeometry(0.22, 0.28, 0.56, 14), this._makeWeakMat(0x37ff8b), 0, 1.36, 0.05);
      } else if (st.id === 'BOOKSHELF') {
        this._addPart(g, new THREE.BoxGeometry(2.6, 2.6, 0.65), this.darkMetal, 0, 1.3, -0.05);
        const mats = [this.cyanMat, this.magMat, this.goldMat, this.lightSteel];
        for (let s = 0; s < 4; s++) {
          this._addPart(g, new THREE.BoxGeometry(2.4, 0.06, 0.68), this.slateMat, 0, 0.35 + s * 0.64, 0.02);
          for (let bk = 0; bk < 8; bk++) {
            this._addPart(
              g,
              new THREE.BoxGeometry(0.18, 0.42, 0.44),
              mats[(s + bk) % mats.length],
              -0.95 + bk * 0.27,
              0.59 + s * 0.64,
              0.08
            );
          }
        }
        weakPointMesh = this._addPart(g, new THREE.BoxGeometry(0.56, 0.56, 0.22), this._makeWeakMat(0xff3df0), 0, 1.5, 0.36);
      } else if (st.id === 'MONITOR_WALL') {
        this._addPart(g, new THREE.BoxGeometry(3.6, 2.6, 0.38), this.darkMetal, 0, 1.3, 0);
        const mTex = this._makeScreenTex('INNOVATION WALL', '6-SYSTEM ARCHITECTURE', '#22e6ff');
        const mMat = new THREE.MeshBasicMaterial({ map: mTex });
        this.disposables.push(mMat);
        for (let r = 0; r < 2; r++) {
          for (let c = -1; c <= 1; c++) {
            this._addPart(g, new THREE.BoxGeometry(1.02, 0.72, 0.06), mMat, c * 1.12, 1.1 + r * 0.85, 0.22);
          }
        }
        weakPointMesh = this._addPart(g, new THREE.BoxGeometry(0.52, 0.52, 0.16), this._makeWeakMat(0x22e6ff), 0, 1.5, 0.3);
      } else if (st.id === 'TROPHY_CABINET') {
        this._addPart(g, new THREE.BoxGeometry(2.1, 0.9, 0.95), this.darkMetal, 0, 0.45, 0);
        this._addPart(g, new THREE.BoxGeometry(1.95, 1.45, 0.8), this.glassMat, 0, 1.62, 0);
        this._addPart(g, new THREE.BoxGeometry(2.1, 0.16, 0.95), this.darkMetal, 0, 2.42, 0);
        weakPointMesh = this._addPart(g, new THREE.OctahedronGeometry(0.32, 0), this._makeWeakMat(0xffd24a), 0, 1.5, 0.05);
        this._addPart(g, new THREE.CylinderGeometry(0.18, 0.1, 0.42, 12), this.cyanMat, -0.55, 1.25, 0.05);
        this._addPart(g, new THREE.CylinderGeometry(0.18, 0.1, 0.42, 12), this.cyanMat, 0.55, 1.25, 0.05);
      } else if (st.id === 'WHITEBOARD') {
        this._addPart(g, new THREE.BoxGeometry(3.0, 1.9, 0.18), this.lightSteel, 0, 1.55, 0);
        const wTex = this._makeScreenTex('TEACHING & LEADERSHIP', 'MENTORSHIP · EVALS · DESIGN', '#ff3df0');
        const wMat = new THREE.MeshBasicMaterial({ map: wTex });
        this.disposables.push(wMat);
        this._addPart(g, new THREE.BoxGeometry(2.78, 1.68, 0.05), wMat, 0, 1.55, 0.1);
        this._addPart(g, new THREE.BoxGeometry(0.15, 0.65, 0.45), this.darkMetal, -1.2, 0.32, 0);
        this._addPart(g, new THREE.BoxGeometry(0.15, 0.65, 0.45), this.darkMetal, 1.2, 0.32, 0);
        weakPointMesh = this._addPart(g, new THREE.BoxGeometry(0.48, 0.48, 0.14), this._makeWeakMat(0xff3df0), 0, 1.55, 0.18);
      } else if (st.id === 'SKILL_CRATES') {
        this._addPart(g, new THREE.BoxGeometry(1.25, 0.95, 1.25), this.slateMat, -0.45, 0.475, 0);
        this._addPart(g, new THREE.BoxGeometry(1.1, 0.85, 1.1), this.darkMetal, 0.62, 0.425, 0.2, 0, 0.22);
        this._addPart(g, new THREE.BoxGeometry(0.95, 0.75, 0.95), this.slateMat, -0.25, 1.325, -0.05, 0, -0.18);
        weakPointMesh = this._addPart(g, new THREE.BoxGeometry(0.52, 0.52, 0.24), this._makeWeakMat(0xffd24a), -0.25, 1.35, 0.48);
      } else if (st.id === 'VAULT_DOOR') {
        this._addPart(g, new THREE.BoxGeometry(3.8, 0.48, 0.8), this.darkMetal, 0, 3.15, 0);
        this._addPart(g, new THREE.BoxGeometry(0.48, 3.1, 0.8), this.darkMetal, -1.65, 1.55, 0);
        this._addPart(g, new THREE.BoxGeometry(0.48, 3.1, 0.8), this.darkMetal, 1.65, 1.55, 0);
        const leftDoor = this._addPart(g, new THREE.BoxGeometry(1.4, 2.9, 0.38), this.slateMat, -0.68, 1.45, 0);
        const rightDoor = this._addPart(g, new THREE.BoxGeometry(1.4, 2.9, 0.38), this.slateMat, 0.68, 1.45, 0);
        const lockMat = new THREE.MeshStandardMaterial({
          color: 0xff3355,
          emissive: 0xff3355,
          emissiveIntensity: 2.4,
        });
        this.disposables.push(lockMat);
        const lockRing = this._addPart(g, new THREE.RingGeometry(0.42, 0.6, 32), lockMat, 0, 1.5, 0.22);
        const lockWheel = this._addPart(
          g,
          new THREE.CylinderGeometry(0.32, 0.32, 0.14, 16),
          this.lightSteel,
          0,
          1.5,
          0.22,
          Math.PI / 2
        );
        g.userData.vaultParts = { leftDoor, rightDoor, lockRing, lockWheel, lockMat };
      }

      const ringX = st.pos[0] + Math.sin(st.rotY) * st.ringOffset;
      const ringZ = st.pos[1] + Math.cos(st.rotY) * st.ringOffset;
      const ringY = Terrain.getHeightAt(ringX, ringZ) + 0.18;
      const ringColor = st.isVault ? 0xff3355 : st.accent;
      const ringMat = new THREE.MeshStandardMaterial({
        color: ringColor,
        emissive: ringColor,
        emissiveIntensity: 1.7,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const ringGeo = new THREE.RingGeometry(0.78, 1.1, 36);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.position.set(ringX, ringY, ringZ);
      this.scene.add(ringMesh);
      this.disposables.push(ringGeo, ringMat);

      this.scene.add(g);
      this.landmarks.set(st.id, {
        cfg: st,
        group: g,
        weakPointMesh,
        ringMesh,
        ringMat,
        ringPos: new THREE.Vector3(ringX, ringY, ringZ),
      });
    }
  }

  _buildIslandFoliageAndGrass() {
    // 1. Coastal Palm Trees (instanced trunks + layered multi-frond canopies)
    const palmCount = this.quality.tier === 'low' ? 35 : 85;
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.34, 6.2, 8);
    const crownGeo = new THREE.ConeGeometry(2.6, 1.5, 7);
    const upperCrownGeo = new THREE.ConeGeometry(1.75, 1.35, 7);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x463226, roughness: 0.88 });
    const crownMat = new THREE.MeshStandardMaterial({ color: 0x185c43, roughness: 0.72 });
    const upperCrownMat = new THREE.MeshStandardMaterial({ color: 0x227858, roughness: 0.68 });
    this.disposables.push(trunkGeo, crownGeo, upperCrownGeo, trunkMat, crownMat, upperCrownMat);

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, palmCount);
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, palmCount);
    const upperCrowns = new THREE.InstancedMesh(upperCrownGeo, upperCrownMat, palmCount);
    const dummy = new THREE.Object3D();

    let placed = 0;
    for (let i = 0; i < palmCount * 3 && placed < palmCount; i++) {
      const a = i * 2.39996;
      const r = 185 + ((i * 37) % 68);
      const px = Math.cos(a) * r;
      const pz = Math.sin(a) * r;
      if (Terrain.isOnRoadOrPad(px, pz)) continue;
      const py = Terrain.getHeightAt(px, pz);
      if (py < 0.6) continue;

      const tiltX = Math.sin(i * 1.7) * 0.14;
      const tiltZ = Math.cos(i * 2.1) * 0.14;
      const sc = 0.85 + (i % 4) * 0.16;
      dummy.position.set(px, py + 2.9, pz);
      dummy.rotation.set(tiltX, a, tiltZ);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      trunks.setMatrixAt(placed, dummy.matrix);

      dummy.position.set(px + Math.sin(tiltZ) * 1.35, py + 5.95, pz + Math.sin(tiltX) * 1.35);
      dummy.rotation.set(tiltX * 0.6, a, tiltZ * 0.6);
      dummy.scale.setScalar(0.95 + (i % 3) * 0.22);
      dummy.updateMatrix();
      crowns.setMatrixAt(placed, dummy.matrix);

      dummy.position.set(px + Math.sin(tiltZ) * 1.45, py + 6.75, pz + Math.sin(tiltX) * 1.45);
      dummy.rotation.set(tiltX * 0.4, a + 0.45, tiltZ * 0.4);
      dummy.scale.setScalar(0.88 + (i % 3) * 0.18);
      dummy.updateMatrix();
      upperCrowns.setMatrixAt(placed, dummy.matrix);
      placed++;
    }
    trunks.count = placed;
    crowns.count = placed;
    upperCrowns.count = placed;
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    upperCrowns.instanceMatrix.needsUpdate = true;
    this.scene.add(trunks, crowns, upperCrowns);

    // 2. GPU Wind-Swaying Grass Blades (traveling gust waves + sunlit tip gradient)
    if (this.quality.tier === 'low') return;
    const grassCount = this.quality.tier === 'medium' ? 750 : this.quality.tier === 'ultra' ? 1650 : 1150;
    const bladeGeo = new THREE.PlaneGeometry(0.19, 0.72, 1, 2);
    bladeGeo.translate(0, 0.36, 0);
    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0x226952,
      roughness: 0.72,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });
    bladeMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.grassUniforms.uTime;
      shader.vertexShader = `uniform float uTime;\nvarying float vBladeH;\n` + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vBladeH = uv.y;
         vec4 instPos = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
         float gust = sin(uTime * 1.45 - instPos.x * 0.055 + instPos.z * 0.04) * 0.5 + 0.5;
         float sway = (sin(uTime * 2.4 + instPos.x * 0.16 + instPos.z * 0.13) + gust * 0.85) * 0.21 * uv.y * uv.y;
         transformed.x += sway;
         transformed.z += sway * 0.48;`
      );
      shader.fragmentShader = `varying float vBladeH;\n` + shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         diffuseColor.rgb = mix(diffuseColor.rgb * 0.52, diffuseColor.rgb * 1.38 + vec3(0.06, 0.09, 0.02), vBladeH);`
      );
    };
    this.disposables.push(bladeGeo, bladeMat);

    const grassInst = new THREE.InstancedMesh(bladeGeo, bladeMat, grassCount);
    let gPlaced = 0;
    for (let i = 0; i < grassCount * 2 && gPlaced < grassCount; i++) {
      const a = i * 2.39996;
      const r = 24 + Math.sqrt((i + 1) / (grassCount * 2)) * 215;
      const gx = Math.cos(a) * r;
      const gz = Math.sin(a) * r;
      if (Terrain.isOnRoadOrPad(gx, gz)) continue;
      const gy = Terrain.getHeightAt(gx, gz);
      if (gy < 1.0) continue;

      dummy.position.set(gx, gy - 0.04, gz);
      dummy.rotation.set(0, (i * 1.1) % Math.PI, 0);
      dummy.scale.set(1, 0.7 + (i % 5) * 0.18, 1);
      dummy.updateMatrix();
      grassInst.setMatrixAt(gPlaced, dummy.matrix);
      gPlaced++;
    }
    grassInst.count = gPlaced;
    grassInst.instanceMatrix.needsUpdate = true;
    grassInst.frustumCulled = false;
    this.scene.add(grassInst);
  }

  _buildCampusBanners() {
    const bannerGeo = new THREE.PlaneGeometry(0.85, 2.8, 1, 6);
    const poleGeo = new THREE.CylinderGeometry(0.05, 0.06, 4.2, 6);
    const poleMat = this.darkMetal;
    this.disposables.push(bannerGeo, poleGeo);

    const bannerLocs = [
      [-12, 12, 0x22e6ff],
      [12, 12, 0xff3df0],
      [-12, -12, 0xffd24a],
      [12, -12, 0x37ff8b],
      [-12, 178, 0xff3355],
      [12, 178, 0xff3355],
    ];
    for (const [bx, bz, col] of bannerLocs) {
      const by = Terrain.getHeightAt(bx, bz);
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(bx, by + 2.1, bz);
      this.scene.add(pole);

      const mat = new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 0.7,
        side: THREE.DoubleSide,
        roughness: 0.6,
      });
      this.disposables.push(mat);
      const cloth = new THREE.Mesh(bannerGeo.clone(), mat);
      cloth.position.set(bx + 0.45, by + 2.5, bz);
      this.scene.add(cloth);
      this.disposables.push(cloth.geometry);
      this.banners.push({ mesh: cloth, seed: bx * 0.3 + bz * 0.1 });
    }
  }

  _buildCampusStreetlightsAndBoulders() {
    // 1. Tactical Road Bollard Streetlights around station approaches
    const poleGeo = new THREE.CylinderGeometry(0.06, 0.09, 4.6, 8);
    const armGeo = new THREE.BoxGeometry(0.9, 0.08, 0.12);
    const bulbGeo = new THREE.BoxGeometry(0.45, 0.06, 0.18);
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.95,
      roughness: 0.2,
    });
    this.disposables.push(poleGeo, armGeo, bulbGeo, bulbMat);

    const lampPositions = [];
    for (const st of STATIONS) {
      const ang = st.rotY;
      const sx = st.pos[0] + Math.cos(ang) * 9.5;
      const sz = st.pos[1] - Math.sin(ang) * 9.5;
      lampPositions.push([sx, sz, ang]);
    }
    const poles = new THREE.InstancedMesh(poleGeo, this.darkMetal, lampPositions.length);
    const arms = new THREE.InstancedMesh(armGeo, this.lightSteel, lampPositions.length);
    const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, lampPositions.length);
    const dummy = new THREE.Object3D();

    lampPositions.forEach(([lx, lz, rot], idx) => {
      const ly = Terrain.getHeightAt(lx, lz);
      dummy.position.set(lx, ly + 2.3, lz);
      dummy.rotation.set(0, rot, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      poles.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(lx - Math.cos(rot) * 0.38, ly + 4.55, lz + Math.sin(rot) * 0.38);
      dummy.updateMatrix();
      arms.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(lx - Math.cos(rot) * 0.62, ly + 4.49, lz + Math.sin(rot) * 0.62);
      dummy.updateMatrix();
      bulbs.setMatrixAt(idx, dummy.matrix);
    });
    poles.instanceMatrix.needsUpdate = true;
    arms.instanceMatrix.needsUpdate = true;
    bulbs.instanceMatrix.needsUpdate = true;
    this.scene.add(poles, arms, bulbs);

    // 2. Sculpted Island Boulders along hills & coastline
    if (this.quality.tier === 'low') return;
    const rockCount = 70;
    const rockGeo = new THREE.DodecahedronGeometry(1.0, 1);
    const rPos = rockGeo.attributes.position;
    for (let i = 0; i < rPos.count; i++) {
      const x = rPos.getX(i);
      const y = rPos.getY(i);
      const z = rPos.getZ(i);
      const d = 0.82 + 0.18 * Math.sin(x * 2.4 + y * 1.9) + 0.12 * Math.cos(z * 2.7 - x * 1.5);
      rPos.setXYZ(i, x * d, y * d, z * d);
    }
    rockGeo.computeVertexNormals();
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x2d3b52, roughness: 0.85, metalness: 0.14 });
    this.disposables.push(rockGeo, rockMat);
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    let rPlaced = 0;
    for (let i = 0; i < rockCount * 3 && rPlaced < rockCount; i++) {
      const a = i * 2.39996 + 0.7;
      const r = 45 + ((i * 53) % 210);
      const rx = Math.cos(a) * r;
      const rz = Math.sin(a) * r;
      if (Terrain.isOnRoadOrPad(rx, rz)) continue;
      const ry = Terrain.getHeightAt(rx, rz);
      if (ry < 0.2) continue;
      dummy.position.set(rx, ry + 0.35, rz);
      dummy.rotation.set(i * 0.5, i * 1.1, i * 0.3);
      dummy.scale.set(1.1 + (i % 4) * 0.55, 0.7 + (i % 3) * 0.35, 1.0 + (i % 5) * 0.45);
      dummy.updateMatrix();
      rocks.setMatrixAt(rPlaced, dummy.matrix);
      rPlaced++;
    }
    rocks.count = rPlaced;
    rocks.instanceMatrix.needsUpdate = true;
    this.scene.add(rocks);
  }

  update(dt) {
    this.grassUniforms.uTime.value += dt;
    const t = this.grassUniforms.uTime.value;

    for (const tex of this.animatedScreens) {
      tex.offset.x = (tex.offset.x + dt * 0.025) % 1;
    }
    const trophy = this.landmarks.get('TROPHY_CABINET');
    if (trophy && trophy.weakPointMesh) {
      trophy.weakPointMesh.rotation.y += dt * 1.6;
    }

    for (const h of this.helices) {
      h.rotation.y += dt * 0.9;
    }
    for (const v of this.bioVats) {
      v.spec.rotation.y += dt * 1.4;
      v.spec.position.y = v.baseY + Math.sin(t * 2.4 + v.phase) * 0.22;
    }
    if (this.motePoints) {
      this.motePoints.rotation.y += dt * 0.015;
    }
    if (this.arenaCrownHalo) {
      this.arenaCrownHalo.rotation.y += dt * 0.45;
      this.arenaCrownHalo.rotation.z = Math.sin(t * 0.9) * 0.12;
    }
    if (this.arenaRingMat && this.innerRingMat) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 3.2);
      this.arenaRingMat.opacity = 0.32 + pulse * 0.24;
      this.innerRingMat.opacity = 0.22 + (1 - pulse) * 0.22;
    }

    // Zero-allocation gentle cloth wave (avoids per-frame vertex buffer re-uploads)
    for (const b of this.banners) {
      b.mesh.rotation.y = Math.sin(t * 2.8 + b.seed) * 0.14;
      b.mesh.rotation.z = Math.cos(t * 2.2 + b.seed) * 0.05;
    }
  }

  dispose() {
    for (const d of this.disposables) d.dispose();
  }
}
