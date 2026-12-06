import * as THREE from 'three';
import { STATIONS } from '../resume/Stations.config.js';
import { GROUPS } from '../physics/Groups.js';
import { Terrain } from './Terrain.js';

export class Buildings {
  constructor(scene, physics) {
    this.scene = scene;
    this.physics = physics;
    this.disposables = [];
    this.animatedTexs = [];
    this.zoneBeacons = new Map();

    this.darkMat = new THREE.MeshStandardMaterial({ color: 0x0d1526, roughness: 0.72, metalness: 0.28 });
    this.trimMat = new THREE.MeshStandardMaterial({ color: 0x1b2944, roughness: 0.42, metalness: 0.52 });
    this.crateMat = new THREE.MeshStandardMaterial({ color: 0x1e2e49, roughness: 0.58, metalness: 0.3 });
    this.windowMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.85,
      roughness: 0.15,
      metalness: 0.8,
    });
    this.disposables.push(this.darkMat, this.trimMat, this.crateMat, this.windowMat);

    this._buildAllZones();
  }

  _makeSignTexture(zoneName, section, accentHex) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const ctx = c.getContext('2d');
    const hex = '#' + accentHex.toString(16).padStart(6, '0');

    ctx.fillStyle = '#060c18';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = hex;
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 504, 120);

    ctx.fillStyle = hex;
    ctx.font = 'bold 28px monospace';
    ctx.fillText(zoneName.toUpperCase(), 20, 52);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '20px monospace';
    ctx.fillText(`SECTION · ${section.toUpperCase()}`, 20, 92);

    ctx.strokeStyle = '#ff3df0';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = 350; x < 495; x += 6) {
      const y = 64 + Math.sin(x * 0.14) * 24;
      if (x === 350) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    this.disposables.push(tex);
    return tex;
  }

  _buildAllZones() {
    for (const st of STATIONS) {
      this._buildZonePavilion(st);
    }
  }

  _addBox(group, cx, cy, cz, rotY, lx, ly, lz, w, h, d, mat, withCollider = true) {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(lx, ly, lz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    this.disposables.push(geo);

    if (withCollider) {
      const cos = Math.cos(rotY);
      const sin = Math.sin(rotY);
      const wx = cx + lx * cos + lz * sin;
      const wz = cz - lx * sin + lz * cos;
      const hw = Math.abs(w * cos) + Math.abs(d * sin);
      const hd = Math.abs(w * sin) + Math.abs(d * cos);
      this.physics.addStaticBox(wx, cy + ly, wz, hw / 2, h / 2, hd / 2, GROUPS.WORLD | GROUPS.CAMERA_BLOCK);
    }
    return mesh;
  }

  _buildZonePavilion(st) {
    const [cx, cz] = st.pos;
    const cy = Terrain.getHeightAt(cx, cz);
    const rotY = st.rotY;

    const g = new THREE.Group();
    g.position.set(cx, cy, cz);
    g.rotation.y = rotY;

    const accentMat = new THREE.MeshStandardMaterial({
      color: st.accent,
      emissive: st.accent,
      emissiveIntensity: 1.75,
      roughness: 0.18,
    });
    this.disposables.push(accentMat);

    // Raised metallic floor deck
    const padGeo = new THREE.BoxGeometry(14.0, 0.24, 14.0);
    const pad = new THREE.Mesh(padGeo, this.trimMat);
    pad.position.y = 0.04;
    pad.receiveShadow = true;
    g.add(pad);
    this.disposables.push(padGeo);

    this._addBox(g, cx, cy, cz, rotY, 0, 0.165, 6.95, 14.0, 0.04, 0.1, accentMat, false);
    this._addBox(g, cx, cy, cz, rotY, 0, 0.165, -6.95, 14.0, 0.04, 0.1, accentMat, false);

    if (st.buildingStyle === 'plaza') {
      for (const sx of [-5.2, 5.2]) {
        for (const sz of [-5.2, 5.2]) {
          this._addBox(g, cx, cy, cz, rotY, sx, 2.2, sz, 0.72, 4.4, 0.72, this.darkMat, true);
          this._addBox(g, cx, cy, cz, rotY, sx, 4.48, sz, 0.95, 0.16, 0.95, accentMat, false);
          this._addBox(g, cx, cy, cz, rotY, sx, 5.2, sz, 0.1, 1.4, 0.1, this.trimMat, false);
        }
      }
      this._addBox(g, cx, cy, cz, rotY, 0, 4.5, -5.2, 10.4, 0.28, 0.38, this.trimMat, false);
      this._addBox(g, cx, cy, cz, rotY, -3.6, 0.62, 3.0, 2.0, 1.1, 0.55, this.crateMat, true);
      this._addBox(g, cx, cy, cz, rotY, 3.6, 0.62, 3.0, 2.0, 1.1, 0.55, this.crateMat, true);

      const signTex = this._makeSignTexture(st.zoneName, st.section, st.accent);
      const signMat = new THREE.MeshBasicMaterial({ map: signTex });
      this.disposables.push(signMat);
      this._addBox(g, cx, cy, cz, rotY, 0, 4.5, -4.92, 7.0, 1.18, 0.08, signMat, false);
    } else {
      const wallH = 4.4;
      this._addBox(g, cx, cy, cz, rotY, 0, 1.5, -5.0, 11.4, 3.0, 0.48, this.darkMat, true);
      this._addBox(g, cx, cy, cz, rotY, 0, 3.55, -5.0, 10.4, 0.72, 0.36, this.windowMat, false);
      this._addBox(g, cx, cy, cz, rotY, 0, 4.15, -5.0, 11.4, 0.48, 0.52, this.darkMat, false);
      this._addBox(g, cx, cy, cz, rotY, 0, 3.9, -4.68, 10.4, 0.09, 0.06, accentMat, false);

      for (const side of [-5.4, 5.4]) {
        this._addBox(g, cx, cy, cz, rotY, side, wallH / 2, -3.0, 0.48, wallH, 3.9, this.darkMat, true);
        this._addBox(g, cx, cy, cz, rotY, side, wallH / 2, 3.0, 0.48, wallH, 3.9, this.darkMat, true);
        this._addBox(g, cx, cy, cz, rotY, side, 2.6, 0, 0.32, 0.6, 1.8, this.windowMat, false);
      }

      this._addBox(g, cx, cy, cz, rotY, -3.9, wallH / 2, 5.0, 3.2, wallH, 0.52, this.darkMat, true);
      this._addBox(g, cx, cy, cz, rotY, 3.9, wallH / 2, 5.0, 3.2, wallH, 0.52, this.darkMat, true);

      // Stepped architectural roof + glowing fascia + tall aerial spire (visible from aircraft at 450m)
      this._addBox(g, cx, cy, cz, rotY, 0, wallH + 0.22, 0, 12.2, 0.4, 11.0, this.trimMat, false);
      this._addBox(g, cx, cy, cz, rotY, 0, wallH + 0.65, -0.4, 9.2, 0.45, 8.2, this.darkMat, false);
      this._addBox(g, cx, cy, cz, rotY, 0, wallH + 0.16, 5.56, 12.2, 0.14, 0.1, accentMat, false);
      this._addBox(g, cx, cy, cz, rotY, 3.6, wallH + 2.4, -2.8, 0.16, 4.0, 0.16, this.trimMat, false);
      this._addBox(g, cx, cy, cz, rotY, 3.6, wallH + 4.5, -2.8, 0.42, 0.42, 0.42, accentMat, false);

      const signTex = this._makeSignTexture(st.zoneName, st.section, st.accent);
      const signMat = new THREE.MeshBasicMaterial({ map: signTex });
      this.disposables.push(signMat);
      this.animatedTexs.push(signTex);
      this._addBox(g, cx, cy, cz, rotY, 0, wallH + 0.78, 5.15, 6.2, 0.98, 0.12, signMat, false);

      // Interior tactical cover blocks
      this._addBox(g, cx, cy, cz, rotY, -3.4, 0.58, 1.9, 1.5, 1.15, 0.72, this.crateMat, true);
      this._addBox(g, cx, cy, cz, rotY, 3.4, 0.58, 1.9, 1.5, 1.15, 0.72, this.crateMat, true);
    }

    // Tall translucent aerial drop beacon (visible from 450m altitude)
    const beaconGeo = new THREE.CylinderGeometry(0.45, 1.35, 185, 12, 1, true);
    const beaconMat = new THREE.MeshBasicMaterial({
      color: st.accent,
      transparent: true,
      opacity: st.isVault ? 0.12 : 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.position.set(0, 96, 0);
    g.add(beacon);
    this.zoneBeacons.set(st.id, { mesh: beacon, mat: beaconMat });
    this.disposables.push(beaconGeo, beaconMat);

    this.scene.add(g);
  }

  setZoneBeaconResolved(stationId, resolved) {
    const b = this.zoneBeacons.get(stationId);
    if (!b) return;
    b.mat.opacity = resolved ? 0.03 : 0.18;
    if (resolved) b.mat.color.setHex(0x37ff8b);
  }

  resetBeacons() {
    for (const st of STATIONS) {
      const b = this.zoneBeacons.get(st.id);
      if (!b) continue;
      b.mat.color.setHex(st.accent);
      b.mat.opacity = st.isVault ? 0.12 : 0.18;
    }
  }

  update(dt) {
    for (const t of this.animatedTexs) {
      t.offset.x = (t.offset.x + dt * 0.035) % 1;
    }
  }

  dispose() {
    for (const d of this.disposables) d.dispose();
  }
}
