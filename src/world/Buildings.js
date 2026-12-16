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
    this.holoRings = [];
    this.radars = [];
    this.bioCores = [];

    const panelTex = this._makePanelTexture();
    this.darkMat = new THREE.MeshStandardMaterial({
      color: 0x15223b,
      map: panelTex,
      bumpMap: panelTex,
      bumpScale: 0.045,
      roughness: 0.44,
      metalness: 0.54,
      envMapIntensity: 1.3,
    });
    this.ceramicMat = new THREE.MeshStandardMaterial({
      color: 0xe2ebf7,
      map: panelTex,
      bumpMap: panelTex,
      bumpScale: 0.032,
      roughness: 0.26,
      metalness: 0.22,
      envMapIntensity: 1.45,
    });
    this.trimMat = new THREE.MeshStandardMaterial({
      color: 0x2a4063,
      map: panelTex,
      bumpMap: panelTex,
      bumpScale: 0.038,
      roughness: 0.28,
      metalness: 0.74,
      envMapIntensity: 1.4,
    });
    this.crateMat = new THREE.MeshStandardMaterial({ color: 0x1e2e49, roughness: 0.45, metalness: 0.44 });
    this.windowMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.45,
      roughness: 0.08,
      metalness: 0.78,
      envMapIntensity: 1.8,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    this.cleanLightMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
    this.disposables.push(panelTex, this.darkMat, this.ceramicMat, this.trimMat, this.crateMat, this.windowMat, this.cleanLightMat);

    this._buildAllZones();
  }

  _makePanelTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#d3dfec';
    ctx.fillRect(0, 0, 256, 256);

    // Subtle brushed architectural aluminum grain
    for (let x = 0; x < 256; x += 2) {
      ctx.fillStyle = x % 4 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(15,23,42,0.035)';
      ctx.fillRect(x, 0, 1, 256);
    }

    // Recessed panel seams with beveled inner highlight + micro corner fasteners
    ctx.strokeStyle = 'rgba(10, 18, 34, 0.34)';
    ctx.lineWidth = 3;
    for (let i = 0; i <= 256; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 1;
    for (let y = 0; y < 256; y += 64) {
      for (let x = 0; x < 256; x += 64) {
        ctx.strokeRect(x + 2, y + 2, 60, 60);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.32)';
        ctx.fillRect(x + 6, y + 6, 3, 3);
        ctx.fillRect(x + 55, y + 6, 3, 3);
        ctx.fillRect(x + 6, y + 55, 3, 3);
        ctx.fillRect(x + 55, y + 55, 3, 3);
      }
    }
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(4, 4, 56, 56);
    ctx.fillRect(132, 132, 56, 56);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    return tex;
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
    const isStructural = withCollider || (h >= 0.4 && Math.max(w, d) >= 0.45 && mat !== this.windowMat);
    mesh.castShadow = isStructural;
    mesh.receiveShadow = mat !== this.cleanLightMat && mat !== this.windowMat;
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
      emissiveIntensity: 1.05,
      roughness: 0.22,
    });
    this.disposables.push(accentMat);

    // Cleanroom Titanium Floor Deck with glowing bio-sector trim
    const padGeo = new THREE.BoxGeometry(14.8, 0.24, 14.8);
    const pad = new THREE.Mesh(padGeo, this.ceramicMat);
    pad.position.y = 0.04;
    pad.receiveShadow = true;
    g.add(pad);
    this.disposables.push(padGeo);

    this._addBox(g, cx, cy, cz, rotY, 0, 0.165, 7.32, 14.8, 0.04, 0.12, accentMat, false);
    this._addBox(g, cx, cy, cz, rotY, 0, 0.165, -7.32, 14.8, 0.04, 0.12, accentMat, false);
    this._addBox(g, cx, cy, cz, rotY, -7.32, 0.165, 0, 0.12, 0.04, 14.8, accentMat, false);
    this._addBox(g, cx, cy, cz, rotY, 7.32, 0.165, 0, 0.12, 0.04, 14.8, accentMat, false);

    if (st.buildingStyle === 'plaza') {
      for (const sx of [-5.5, 5.5]) {
        for (const sz of [-5.5, 5.5]) {
          this._addBox(g, cx, cy, cz, rotY, sx, 2.3, sz, 0.72, 4.6, 0.72, this.ceramicMat, true);
          this._addBox(g, cx, cy, cz, rotY, sx, 4.68, sz, 1.05, 0.18, 1.05, accentMat, false);
          this._addBox(g, cx, cy, cz, rotY, sx, 5.4, sz, 0.12, 1.5, 0.12, this.trimMat, false);
        }
      }
      this._addBox(g, cx, cy, cz, rotY, 0, 4.7, -5.5, 11.4, 0.34, 0.48, this.ceramicMat, false);
      this._addBox(g, cx, cy, cz, rotY, -4.1, 0.62, 3.3, 1.9, 1.1, 0.55, this.crateMat, true);
      this._addBox(g, cx, cy, cz, rotY, 4.1, 0.62, 3.3, 1.9, 1.1, 0.55, this.crateMat, true);

      const signTex = this._makeSignTexture(st.zoneName, st.section, st.accent);
      const signMat = new THREE.MeshBasicMaterial({ map: signTex });
      this.disposables.push(signMat);
      this._addBox(g, cx, cy, cz, rotY, 0, 4.7, -5.18, 7.6, 1.24, 0.08, signMat, false);
    } else {
      const wallH = 4.6;
      // Sleek Titanium-Clad Cleanroom Rear Core + Upper Observation Ribbon Glass
      this._addBox(g, cx, cy, cz, rotY, 0, 1.35, -5.4, 12.2, 2.7, 0.48, this.ceramicMat, true);
      this._addBox(g, cx, cy, cz, rotY, 0, 3.45, -5.4, 11.2, 1.2, 0.18, this.windowMat, false);
      this._addBox(g, cx, cy, cz, rotY, 0, 4.32, -5.4, 12.2, 0.52, 0.54, this.trimMat, true);
      this._addBox(g, cx, cy, cz, rotY, 0, 4.02, -5.06, 11.2, 0.09, 0.06, accentMat, false);

      // Panoramic Side Curtain Glass Bays + Open Drive-Through Side Breezeways (impossible to trap camera or bike!)
      for (const side of [-5.8, 5.8]) {
        this._addBox(g, cx, cy, cz, rotY, side, wallH / 2, -4.4, 0.54, wallH, 2.2, this.ceramicMat, true);
        this._addBox(g, cx, cy, cz, rotY, side, wallH / 2, 4.4, 0.54, wallH, 2.2, this.ceramicMat, true);
        // Panoramic translucent bio-glass partition with open middle walkway/sightline
        this._addBox(g, cx, cy, cz, rotY, side, 2.7, 0, 0.14, 2.6, 6.2, this.windowMat, false);
        this._addBox(g, cx, cy, cz, rotY, side, 4.35, 0, 0.42, 0.45, 6.8, this.trimMat, false);
      }

      // Wide Open Front Cleanroom Portal (9.2m clear span so bikes sweep smoothly in/out!) + Illuminated Corner Columns
      this._addBox(g, cx, cy, cz, rotY, -5.0, wallH / 2, 5.4, 1.8, wallH, 0.58, this.ceramicMat, true);
      this._addBox(g, cx, cy, cz, rotY, 5.0, wallH / 2, 5.4, 1.8, wallH, 0.58, this.ceramicMat, true);
      this._addBox(g, cx, cy, cz, rotY, -5.92, wallH / 2, 5.4, 0.08, wallH * 0.88, 0.1, accentMat, false);
      this._addBox(g, cx, cy, cz, rotY, 5.92, wallH / 2, 5.4, 0.08, wallH * 0.88, 0.1, accentMat, false);
      this._addBox(g, cx, cy, cz, rotY, 0, wallH + 0.1, 5.4, 12.0, 0.46, 0.62, this.trimMat, false);

      // Stepped Titanium Perimeter Canopy + Translucent Glass Atrium Skylight + Overhead Cleanroom Strip Lights
      this._addBox(g, cx, cy, cz, rotY, 0, wallH + 0.25, -4.5, 12.6, 0.44, 2.0, this.ceramicMat, true);
      this._addBox(g, cx, cy, cz, rotY, 0, wallH + 0.25, 4.5, 12.6, 0.44, 2.0, this.ceramicMat, true);
      this._addBox(g, cx, cy, cz, rotY, 0, wallH + 0.35, 0, 9.6, 0.12, 7.6, this.windowMat, false);
      this._addBox(g, cx, cy, cz, rotY, -2.6, wallH + 0.18, 0, 0.28, 0.08, 7.2, this.cleanLightMat, false);
      this._addBox(g, cx, cy, cz, rotY, 2.6, wallH + 0.18, 0, 0.28, 0.08, 7.2, this.cleanLightMat, false);
      this._addBox(g, cx, cy, cz, rotY, 0, wallH + 0.2, 5.75, 12.6, 0.14, 0.12, accentMat, false);

      // Rooftop Research Comms Spire + Rotating Dish Array + Cryo Bio-Reactor Column
      this._addBox(g, cx, cy, cz, rotY, 4.0, wallH + 2.4, -4.2, 0.18, 4.2, 0.18, this.trimMat, false);
      this._addBox(g, cx, cy, cz, rotY, 4.0, wallH + 4.6, -4.2, 0.46, 0.46, 0.46, accentMat, false);

      const radarDish = new THREE.Group();
      radarDish.position.set(-3.6, wallH + 1.0, -4.2);
      const dishPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.9, 10), this.trimMat);
      const dishBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.18, 0.32, 16), this.ceramicMat);
      dishBowl.position.set(0, 0.55, 0.15);
      dishBowl.rotation.x = Math.PI * 0.32;
      const dishFeed = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), accentMat);
      dishFeed.position.set(0, 0.88, 0.42);
      radarDish.add(dishPedestal, dishBowl, dishFeed);
      g.add(radarDish);
      this.disposables.push(dishPedestal.geometry, dishBowl.geometry, dishFeed.geometry);
      this.radars.push({ mesh: radarDish, speed: (st.pos[0] >= 0 ? 1 : -1) * 0.85 });

      // Exterior Lab Cryo Coolant Tank paired alongside rear corner
      const tankGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 2.4, 16), this.windowMat);
      tankGlass.position.set(-4.8, 1.5, -4.3);
      const tankCore = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.9, 14), accentMat);
      tankCore.position.set(-4.8, 1.5, -4.3);
      const tankCapTop = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.25, 16), this.trimMat);
      tankCapTop.position.set(-4.8, 2.75, -4.3);
      const tankCapBot = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.25, 16), this.trimMat);
      tankCapBot.position.set(-4.8, 0.25, -4.3);
      g.add(tankGlass, tankCore, tankCapTop, tankCapBot);
      this.disposables.push(tankGlass.geometry, tankCore.geometry, tankCapTop.geometry, tankCapBot.geometry);
      this.bioCores.push({ mesh: tankCore, phase: st.pos[0] * 0.1 });

      const signTex = this._makeSignTexture(st.zoneName, st.section, st.accent);
      const signMat = new THREE.MeshBasicMaterial({ map: signTex });
      this.disposables.push(signMat);
      this.animatedTexs.push(signTex);
      this._addBox(g, cx, cy, cz, rotY, 0, wallH + 0.78, 5.5, 6.8, 1.05, 0.12, signMat, false);

      // Rooftop HVAC & cleanroom air-handling unit
      this._addBox(g, cx, cy, cz, rotY, 0, wallH + 0.85, -4.5, 3.2, 0.65, 1.5, this.ceramicMat, false);
      this._addBox(g, cx, cy, cz, rotY, 0, wallH + 1.22, -4.5, 2.4, 0.14, 1.1, this.darkMat, false);

      // Exterior flanking research console planters / bollards (kept outside interior bay)
      this._addBox(g, cx, cy, cz, rotY, -4.6, 0.58, 3.0, 1.3, 1.05, 0.62, this.crateMat, true);
      this._addBox(g, cx, cy, cz, rotY, 4.6, 0.58, 3.0, 1.3, 1.05, 0.62, this.crateMat, true);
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

    // Next-Gen Orbiting Holographic Telemetry Rings floating above station roofs
    const holoRingGeo = new THREE.TorusGeometry(2.6, 0.08, 8, 28);
    const holoRingMat = new THREE.MeshBasicMaterial({
      color: st.accent,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const holoRing = new THREE.Mesh(holoRingGeo, holoRingMat);
    holoRing.position.set(0, 7.6, 0);
    holoRing.rotation.x = Math.PI * 0.36;
    g.add(holoRing);
    this.holoRings.push({ mesh: holoRing, speed: (st.pos[0] >= 0 ? 1 : -1) * 1.15, phase: st.pos[1] * 0.05 });

    this.zoneBeacons.set(st.id, { mesh: beacon, mat: beaconMat });
    this.disposables.push(beaconGeo, beaconMat, holoRingGeo, holoRingMat);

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
    this._holoTime = (this._holoTime || 0) + dt;
    for (const hr of this.holoRings) {
      hr.mesh.rotation.y += dt * hr.speed;
      hr.mesh.position.y = 7.6 + Math.sin(this._holoTime * 2.2 + hr.phase) * 0.45;
    }
    for (const rd of this.radars) {
      rd.mesh.rotation.y += dt * rd.speed;
    }
    for (const bc of this.bioCores) {
      const pulse = 1 + Math.sin(this._holoTime * 3.1 + bc.phase) * 0.08;
      bc.mesh.scale.set(pulse, 1, pulse);
    }
  }

  dispose() {
    for (const d of this.disposables) d.dispose();
  }
}
