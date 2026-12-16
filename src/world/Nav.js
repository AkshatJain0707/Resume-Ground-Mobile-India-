import * as THREE from 'three';
import { STATIONS, ROAD_LINKS } from '../resume/Stations.config.js';
import { Terrain } from './Terrain.js';

export class Nav {
  constructor(scene, quality) {
    this.scene = scene;
    this.quality = quality;
    this.disposables = [];
    this.waypoints = STATIONS.map((s) => new THREE.Vector3(s.pos[0], Terrain.getHeightAt(s.pos[0], s.pos[1]) + 0.5, s.pos[1]));
    this.lampCoords = [];
    this.pointLights = [];

    this._buildRoads();
    this._buildStreetLampsAndBollards();
    this._buildPooledLights();
  }

  _makeRoadMaps() {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');

    const rc = document.createElement('canvas');
    rc.width = size;
    rc.height = size;
    const rCtx = rc.getContext('2d');

    const bc = document.createElement('canvas');
    bc.width = size;
    bc.height = size;
    const bCtx = bc.getContext('2d');

    ctx.fillStyle = '#1c2a42';
    ctx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#9a9a9a';
    rCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);

    // Subtle smooth dual tire-wear tracks (slightly lower roughness = sleeker specular reflection)
    for (const tx of [size * 0.3, size * 0.7]) {
      const wg = rCtx.createLinearGradient(tx - 32, 0, tx + 32, 0);
      wg.addColorStop(0, 'rgba(154,154,154,0)');
      wg.addColorStop(0.5, 'rgba(60,60,60,0.65)');
      wg.addColorStop(1, 'rgba(154,154,154,0)');
      rCtx.fillStyle = wg;
      rCtx.fillRect(tx - 32, 0, 64, size);

      ctx.fillStyle = 'rgba(8, 14, 28, 0.22)';
      ctx.fillRect(tx - 18, 0, 36, size);
    }

    // Aggregate asphalt mineral grain
    for (let i = 0; i < 3200; i++) {
      const x = (Math.sin(i * 12.9898) * 43758.5453 % 1 + 1) % 1 * size;
      const y = (Math.sin(i * 78.233) * 43758.5453 % 1 + 1) % 1 * size;
      const bright = i % 2 === 0;
      ctx.fillStyle = bright ? 'rgba(255,255,255,0.06)' : 'rgba(5,10,20,0.12)';
      ctx.fillRect(x, y, 1.5, 1.5);
      bCtx.fillStyle = bright ? 'rgba(205,205,205,0.38)' : 'rgba(55,55,55,0.38)';
      bCtx.fillRect(x, y, 1.5, 1.5);
    }

    const prep = (canvas, isColor) => {
      const tex = new THREE.CanvasTexture(canvas);
      if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(1, 2);
      return tex;
    };

    return {
      albedo: prep(c, true),
      roughness: prep(rc, false),
      bump: prep(bc, false),
    };
  }

  _buildRoads() {
    const roadMaps = this._makeRoadMaps();
    const roadMat = new THREE.MeshStandardMaterial({
      color: 0x162238,
      map: roadMaps.albedo,
      roughnessMap: roadMaps.roughness,
      bumpMap: roadMaps.bump,
      bumpScale: 0.032,
      roughness: 0.42,
      metalness: 0.28,
      envMapIntensity: 1.55,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const stripeMat = new THREE.MeshBasicMaterial({
      color: 0x22e6ff,
      transparent: true,
      opacity: 0.56,
    });
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0x22e6ff });
    this.disposables.push(roadMaps.albedo, roadMaps.roughness, roadMaps.bump, roadMat, stripeMat, bulbMat);

    // Research Campus Illuminated Sector Gantries spanning major boulevards
    const archPts = [
      { x: 0, z: -38, ry: 0, col: 0x22e6ff },
      { x: 0, z: 56, ry: 0, col: 0xff3355 },
      { x: -48, z: -30, ry: Math.PI / 2, col: 0x37ff8b },
      { x: 48, z: -30, ry: Math.PI / 2, col: 0xff3df0 },
    ];
    const pilGeo = new THREE.BoxGeometry(0.46, 5.6, 0.56);
    const spanGeo = new THREE.BoxGeometry(9.6, 0.48, 0.65);
    const stripGeo = new THREE.BoxGeometry(8.8, 0.12, 0.14);
    const archBodyMat = new THREE.MeshStandardMaterial({ color: 0xdbe7f5, roughness: 0.34, metalness: 0.25 });
    this.disposables.push(pilGeo, spanGeo, stripGeo, archBodyMat);

    for (const ap of archPts) {
      const ay = Terrain.getHeightAt(ap.x, ap.z);
      const ag = new THREE.Group();
      ag.position.set(ap.x, ay, ap.z);
      ag.rotation.y = ap.ry;

      const stripMat = new THREE.MeshBasicMaterial({ color: ap.col });
      this.disposables.push(stripMat);

      const leftP = new THREE.Mesh(pilGeo, archBodyMat);
      leftP.position.set(-4.5, 2.8, 0);
      leftP.castShadow = true;
      const rightP = new THREE.Mesh(pilGeo, archBodyMat);
      rightP.position.set(4.5, 2.8, 0);
      rightP.castShadow = true;
      const topSpan = new THREE.Mesh(spanGeo, archBodyMat);
      topSpan.position.set(0, 5.75, 0);
      topSpan.castShadow = true;
      const neonFront = new THREE.Mesh(stripGeo, stripMat);
      neonFront.position.set(0, 5.55, 0.36);
      const neonBack = new THREE.Mesh(stripGeo, stripMat);
      neonBack.position.set(0, 5.55, -0.36);

      ag.add(leftP, rightP, topSpan, neonFront, neonBack);
      this.scene.add(ag);
    }

    for (const [a, b] of ROAD_LINKS) {
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const len = Math.hypot(dx, dz);
      const angle = Math.atan2(dx, dz);
      const segs = Math.max(6, Math.floor(len / 8));
      const segLen = len / segs;

      for (let i = 0; i < segs; i++) {
        const t = (i + 0.5) / segs;
        const sx = a[0] + dx * t;
        const sz = a[1] + dz * t;
        const cosY = Math.cos(angle);
        const sinY = Math.sin(angle);

        const snapToTerrain = (geo, yLift) => {
          const posAttr = geo.attributes.position;
          for (let v = 0; v < posAttr.count; v++) {
            const lx = posAttr.getX(v);
            const lz = posAttr.getZ(v);
            const wx = sx + lx * cosY + lz * sinY;
            const wz = sz - lx * sinY + lz * cosY;
            posAttr.setY(v, Terrain.getHeightAt(wx, wz) + yLift);
          }
          geo.computeVertexNormals();
        };

        const rGeo = new THREE.PlaneGeometry(5.6, segLen + 0.45, 3, 4);
        rGeo.rotateX(-Math.PI / 2);
        snapToTerrain(rGeo, 0.045);
        const rMesh = new THREE.Mesh(rGeo, roadMat);
        rMesh.rotation.order = 'YXZ';
        rMesh.rotation.y = angle;
        rMesh.position.set(sx, 0, sz);
        rMesh.receiveShadow = true;
        this.scene.add(rMesh);

        const sGeo = new THREE.PlaneGeometry(0.18, segLen * 0.65, 1, 2);
        sGeo.rotateX(-Math.PI / 2);
        snapToTerrain(sGeo, 0.062);
        const sMesh = new THREE.Mesh(sGeo, stripeMat);
        sMesh.rotation.order = 'YXZ';
        sMesh.rotation.y = angle;
        sMesh.position.set(sx, 0, sz);
        this.scene.add(sMesh);

        // Glowing boulevard shoulder lane curbs conforming to terrain hills
        for (const side of [-2.65, 2.65]) {
          const curbGeo = new THREE.PlaneGeometry(0.11, segLen + 0.25, 1, 3);
          curbGeo.rotateX(-Math.PI / 2);
          const posAttr = curbGeo.attributes.position;
          for (let v = 0; v < posAttr.count; v++) {
            const lx = posAttr.getX(v) + side;
            const lz = posAttr.getZ(v);
            const wx = sx + lx * cosY + lz * sinY;
            const wz = sz - lx * sinY + lz * cosY;
            posAttr.setY(v, Terrain.getHeightAt(wx, wz) + 0.06);
          }
          const curb = new THREE.Mesh(curbGeo, bulbMat);
          curb.rotation.order = 'YXZ';
          curb.rotation.y = angle;
          curb.position.set(sx + cosY * side, 0, sz - sinY * side);
          this.scene.add(curb);
          this.disposables.push(curbGeo);
        }

        this.disposables.push(rGeo, sGeo);

        if (i % 3 === 1 && len > 40) {
          const side = i % 2 === 0 ? 1 : -1;
          const perpX = Math.cos(angle) * 3.6 * side;
          const perpZ = -Math.sin(angle) * 3.6 * side;
          const lx = sx + perpX;
          const lz = sz + perpZ;
          if (Math.hypot(lx, lz) > 18) {
            this.lampCoords.push({ x: lx, y: Terrain.getHeightAt(lx, lz), z: lz });
          }
        }
      }
    }
  }

  _buildStreetLampsAndBollards() {
    if (this.lampCoords.length === 0) return;

    const poleGeo = new THREE.CylinderGeometry(0.08, 0.11, 4.8, 8);
    const headGeo = new THREE.BoxGeometry(0.75, 0.16, 0.3);
    const coneGeo = new THREE.ConeGeometry(2.4, 4.6, 12, 1, true);

    const poleMat = new THREE.MeshStandardMaterial({ color: 0x162238, metalness: 0.7, roughness: 0.35 });
    const headMat = new THREE.MeshBasicMaterial({ color: 0x22e6ff });
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0x22e6ff,
      transparent: true,
      opacity: 0.055,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.disposables.push(poleGeo, headGeo, coneGeo, poleMat, headMat, coneMat);

    const count = this.lampCoords.length;
    const poles = new THREE.InstancedMesh(poleGeo, poleMat, count);
    const heads = new THREE.InstancedMesh(headGeo, headMat, count);
    const cones = this.quality?.volumetrics !== false ? new THREE.InstancedMesh(coneGeo, coneMat, count) : null;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const p = this.lampCoords[i];
      dummy.position.set(p.x, p.y + 2.4, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      poles.setMatrixAt(i, dummy.matrix);

      dummy.position.set(p.x, p.y + 4.85, p.z);
      heads.setMatrixAt(i, dummy.matrix);

      if (cones) {
        dummy.position.set(p.x, p.y + 2.4, p.z);
        cones.setMatrixAt(i, dummy.matrix);
      }
    }
    poles.instanceMatrix.needsUpdate = true;
    heads.instanceMatrix.needsUpdate = true;
    this.scene.add(poles, heads);
    if (cones) {
      cones.instanceMatrix.needsUpdate = true;
      this.scene.add(cones);
    }

    // Plaza bollards at Landing Plaza
    const bolGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.9, 8);
    const bolMat = new THREE.MeshStandardMaterial({ color: 0x1a263e, roughness: 0.4, metalness: 0.6 });
    const bolRingGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.08, 8);
    const bolRingMat = new THREE.MeshBasicMaterial({ color: 0xff3df0 });
    this.disposables.push(bolGeo, bolMat, bolRingGeo, bolRingMat);

    const bCount = 12;
    const bols = new THREE.InstancedMesh(bolGeo, bolMat, bCount);
    const bRings = new THREE.InstancedMesh(bolRingGeo, bolRingMat, bCount);
    const baseH = Terrain.getHeightAt(0, 0);
    for (let i = 0; i < bCount; i++) {
      const a = (i / bCount) * Math.PI * 2;
      const bx = Math.cos(a) * 9.5;
      const bz = Math.sin(a) * 9.5;
      dummy.position.set(bx, baseH + 0.45, bz);
      dummy.updateMatrix();
      bols.setMatrixAt(i, dummy.matrix);
      dummy.position.set(bx, baseH + 0.82, bz);
      dummy.updateMatrix();
      bRings.setMatrixAt(i, dummy.matrix);
    }
    bols.instanceMatrix.needsUpdate = true;
    bRings.instanceMatrix.needsUpdate = true;
    this.scene.add(bols, bRings);

    // Central Plaza Holographic Hub Seal tying campus avenues together
    const hubRingGeo = new THREE.RingGeometry(11.8, 12.25, 64);
    hubRingGeo.rotateX(-Math.PI / 2);
    const hubRingMat = new THREE.MeshBasicMaterial({
      color: 0x22e6ff,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const hubRing = new THREE.Mesh(hubRingGeo, hubRingMat);
    hubRing.position.set(0, baseH + 0.07, 0);
    this.scene.add(hubRing);
    this.disposables.push(hubRingGeo, hubRingMat);
  }

  _buildPooledLights() {
    for (let i = 0; i < 2; i++) {
      const pl = new THREE.PointLight(i === 0 ? 0x22e6ff : 0xff3df0, 6.5, 22, 1.8);
      pl.position.set(0, 6.0, i === 0 ? -15 : 15);
      this.scene.add(pl);
      this.pointLights.push(pl);
    }
  }

  update(playerPos) {
    if (!playerPos || this.lampCoords.length < 2) return;
    let b1 = 0;
    let b2 = 1;
    let d1 = Infinity;
    let d2 = Infinity;
    for (let i = 0; i < this.lampCoords.length; i++) {
      const c = this.lampCoords[i];
      const d = (c.x - playerPos.x) ** 2 + (c.z - playerPos.z) ** 2;
      if (d < d1) {
        d2 = d1;
        b2 = b1;
        d1 = d;
        b1 = i;
      } else if (d < d2) {
        d2 = d;
        b2 = i;
      }
    }
    const l1 = this.lampCoords[b1];
    const l2 = this.lampCoords[b2];
    if (l1) this.pointLights[0].position.set(l1.x, l1.y + 4.4, l1.z);
    if (l2) this.pointLights[1].position.set(l2.x, l2.y + 4.4, l2.z);
  }

  getNearestWaypointIndex(x, z) {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < this.waypoints.length; i++) {
      const w = this.waypoints[i];
      const d = (w.x - x) * (w.x - x) + (w.z - z) * (w.z - z);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  dispose() {
    for (const d of this.disposables) d.dispose();
  }
}
