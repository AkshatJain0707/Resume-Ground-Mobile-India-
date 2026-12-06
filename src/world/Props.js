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
    this._buildIslandFoliageAndGrass();
    this._buildCampusBanners();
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

  _addPart(group, geo, mat, x, y, z, rx = 0, ry = 0) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, 0);
    m.castShadow = true;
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
    // 1. Coastal Palm Trees (instanced trunks + foliage crowns)
    const palmCount = this.quality.tier === 'low' ? 35 : 85;
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.32, 6.2, 7);
    const crownGeo = new THREE.ConeGeometry(2.6, 2.2, 7);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3e2d24, roughness: 0.9 });
    const crownMat = new THREE.MeshStandardMaterial({ color: 0x18523d, roughness: 0.72 });
    this.disposables.push(trunkGeo, crownGeo, trunkMat, crownMat);

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, palmCount);
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, palmCount);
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
      dummy.position.set(px, py + 2.9, pz);
      dummy.rotation.set(tiltX, a, tiltZ);
      dummy.scale.setScalar(0.85 + (i % 4) * 0.16);
      dummy.updateMatrix();
      trunks.setMatrixAt(placed, dummy.matrix);

      dummy.position.set(px + Math.sin(tiltZ) * 1.4, py + 6.1, pz + Math.sin(tiltX) * 1.4);
      dummy.scale.setScalar(0.9 + (i % 3) * 0.22);
      dummy.updateMatrix();
      crowns.setMatrixAt(placed, dummy.matrix);
      placed++;
    }
    trunks.count = placed;
    crowns.count = placed;
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    this.scene.add(trunks, crowns);

    // 2. GPU Wind-Swaying Grass Blades (InstancedMesh with custom vertex sway)
    if (this.quality.tier === 'low') return;
    const grassCount = this.quality.tier === 'medium' ? 1400 : 2800;
    const bladeGeo = new THREE.PlaneGeometry(0.16, 0.72, 1, 2);
    bladeGeo.translate(0, 0.36, 0);
    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0x1e5c4a,
      roughness: 0.75,
      side: THREE.DoubleSide,
    });
    bladeMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.grassUniforms.uTime;
      shader.vertexShader = `uniform float uTime;\n` + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vec4 instPos = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
         float sway = sin(uTime * 2.1 + instPos.x * 0.15 + instPos.z * 0.12) * 0.22 * uv.y * uv.y;
         transformed.x += sway;
         transformed.z += sway * 0.45;`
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

    // Lightweight banner wave
    for (const b of this.banners) {
      const pos = b.mesh.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const yNorm = Math.max(0, (1.4 - pos.getY(i)) / 2.8);
        pos.setZ(i, Math.sin(t * 3.8 + b.seed + yNorm * 4.0) * 0.16 * yNorm);
      }
      pos.needsUpdate = true;
    }
  }

  dispose() {
    for (const d of this.disposables) d.dispose();
  }
}
