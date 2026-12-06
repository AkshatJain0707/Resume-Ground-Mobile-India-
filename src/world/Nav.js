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

  _buildRoads() {
    const roadMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.34,
      metalness: 0.35,
      envMapIntensity: 1.4,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const stripeMat = new THREE.MeshBasicMaterial({
      color: 0x22e6ff,
      transparent: true,
      opacity: 0.5,
    });
    this.disposables.push(roadMat, stripeMat);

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
        const sy = Terrain.getHeightAt(sx, sz) + 0.05;

        const rGeo = new THREE.PlaneGeometry(5.6, segLen + 0.6);
        const rMesh = new THREE.Mesh(rGeo, roadMat);
        rMesh.rotation.order = 'YXZ';
        rMesh.rotation.y = angle;
        rMesh.rotation.x = -Math.PI / 2;
        rMesh.position.set(sx, sy, sz);
        rMesh.receiveShadow = true;
        this.scene.add(rMesh);

        const sGeo = new THREE.PlaneGeometry(0.18, segLen * 0.65);
        const sMesh = new THREE.Mesh(sGeo, stripeMat);
        sMesh.rotation.order = 'YXZ';
        sMesh.rotation.y = angle;
        sMesh.rotation.x = -Math.PI / 2;
        sMesh.position.set(sx, sy + 0.02, sz);
        this.scene.add(sMesh);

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
