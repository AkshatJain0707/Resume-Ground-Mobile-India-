import * as THREE from 'three';
import { STATIONS, ROAD_LINKS, ISLAND_SIZE, ISLAND_HALF } from '../resume/Stations.config.js';

function distToSegment(px, pz, ax, az, bx, bz) {
  const vx = bx - ax;
  const vz = bz - az;
  const wx = px - ax;
  const wz = pz - az;
  const lenSq = vx * vx + vz * vz;
  const t = lenSq > 0 ? THREE.MathUtils.clamp((wx * vx + wz * vz) / lenSq, 0, 1) : 0;
  const cx = ax + vx * t;
  const cz = az + vz * t;
  return Math.hypot(px - cx, pz - cz);
}

/**
 * 640m x 640m Campus Island terrain with rolling elevation (0..18m),
 * irregular coastline, flat station pads, road corridors, slope/height vertex tinting,
 * and 8x8 distance-culled mesh chunks + unified Rapier trimesh collider.
 */
export class Terrain {
  constructor(scene, physics, renderer) {
    this.scene = scene;
    this.size = ISLAND_SIZE;
    this.half = ISLAND_HALF;
    this.disposables = [];
    this.chunks = [];

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const maps = this._createTerrainMaps(maxAniso);
    const mat = new THREE.MeshStandardMaterial({
      map: maps.albedo,
      roughnessMap: maps.roughness,
      bumpMap: maps.bump,
      bumpScale: 0.05,
      vertexColors: true,
      roughness: 0.86,
      metalness: 0.14,
      envMapIntensity: 1.15,
    });
    this.disposables.push(mat, maps.albedo, maps.roughness, maps.bump);

    // Build 8x8 terrain chunks (80m x 80m each) for frustum culling
    const gridN = 8;
    const chunkSize = this.size / gridN;
    const segsPerChunk = 18;

    for (let gz = 0; gz < gridN; gz++) {
      for (let gx = 0; gx < gridN; gx++) {
        const cx = -this.half + (gx + 0.5) * chunkSize;
        const cz = -this.half + (gz + 0.5) * chunkSize;
        const geo = new THREE.PlaneGeometry(chunkSize, chunkSize, segsPerChunk, segsPerChunk);
        geo.rotateX(-Math.PI / 2);

        const pos = geo.attributes.position;
        const uv = geo.attributes.uv;
        const colors = new Float32Array(pos.count * 3);

        for (let i = 0; i < pos.count; i++) {
          const wx = cx + pos.getX(i);
          const wz = cz + pos.getZ(i);
          const wy = Terrain.getHeightAt(wx, wz);
          pos.setY(i, wy);
          uv.setXY(i, (wx + this.half) / 14, (wz + this.half) / 14);
        }
        geo.computeVertexNormals();

        const norm = geo.attributes.normal;
        for (let i = 0; i < pos.count; i++) {
          const wx = cx + pos.getX(i);
          const wy = pos.getY(i);
          const wz = cz + pos.getZ(i);
          const ny = norm.getY(i);
          const onRoad = Terrain.isOnRoadOrPad(wx, wz);

          let r = 0.22;
          let g = 0.34;
          let b = 0.38;
          if (wy < 0.75) {
            // Coastal wet sand
            r = 0.52;
            g = 0.46;
            b = 0.36;
          } else if (onRoad) {
            // Clinical plaza concrete
            r = 0.34;
            g = 0.42;
            b = 0.56;
          } else if (ny < 0.78 || wy > 10.5) {
            // Basalt rock ridges
            r = 0.25;
            g = 0.29;
            b = 0.38;
          } else {
            // Deep coastal meadow / highland grass
            const hMix = THREE.MathUtils.clamp(wy / 14, 0, 1);
            r = THREE.MathUtils.lerp(0.16, 0.26, hMix);
            g = THREE.MathUtils.lerp(0.36, 0.42, hMix);
            b = THREE.MathUtils.lerp(0.32, 0.36, hMix);
          }
          colors[i * 3] = r;
          colors[i * 3 + 1] = g;
          colors[i * 3 + 2] = b;
        }
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(cx, 0, cz);
        mesh.receiveShadow = true;
        scene.add(mesh);
        this.chunks.push(mesh);
        this.disposables.push(geo);
      }
    }

    // Unified physics height trimesh (128x128 resolution covers 5m per cell)
    const physGeo = new THREE.PlaneGeometry(this.size, this.size, 128, 128);
    physGeo.rotateX(-Math.PI / 2);
    const pPos = physGeo.attributes.position;
    for (let i = 0; i < pPos.count; i++) {
      pPos.setY(i, Terrain.getHeightAt(pPos.getX(i), pPos.getZ(i)));
    }
    physics.addTerrainTrimesh(physGeo);
    physGeo.dispose();

    this._buildCoastlineRocks(scene);
    this._buildBoundaryColliders(physics);
  }

  static isOnRoadOrPad(x, z) {
    for (let i = 0; i < STATIONS.length; i++) {
      const st = STATIONS[i];
      const d = Math.hypot(x - st.pos[0], z - st.pos[1]);
      if (d < (st.padRadius || 15) + 1.5) return true;
    }
    for (let i = 0; i < ROAD_LINKS.length; i++) {
      const [a, b] = ROAD_LINKS[i];
      if (distToSegment(x, z, a[0], a[1], b[0], b[1]) < 4.5) return true;
    }
    return false;
  }

  static getHeightAt(x, z) {
    // Organic irregular island radius modulation
    const angle = Math.atan2(z, x);
    const coastJitter =
      Math.sin(angle * 3.0 + 0.5) * 22 +
      Math.cos(angle * 5.0 - 0.8) * 14 +
      Math.sin(angle * 8.0) * 7;
    const coastRadius = 262 + coastJitter;
    const dist = Math.hypot(x, z);

    // Coastal falloff into ocean seabed (-5.5m)
    const coastT = 1 - THREE.MathUtils.smoothstep(dist, coastRadius - 24, coastRadius + 32);

    // Rolling campus hills & ridges (0..17.5m)
    const ridge =
      (Math.sin(x * 0.024 + 0.4) * Math.cos(z * 0.022) * 0.5 + 0.5) * 9.5 +
      (Math.sin((x - z) * 0.045) * 0.5 + 0.5) * 4.2 +
      Math.sin(x * 0.075) * Math.cos(z * 0.07) * 1.4;

    const baseElevation = 1.6 + Math.max(0, ridge) * THREE.MathUtils.smoothstep(dist, 24, 175);

    // Flatten around stations & roads cleanly at y = 1.8m
    const padLevel = 1.8;
    let padFactor = 1.0;

    for (let i = 0; i < STATIONS.length; i++) {
      const st = STATIONS[i];
      const d = Math.hypot(x - st.pos[0], z - st.pos[1]);
      const r = st.padRadius || 15;
      if (d < r) {
        padFactor = 0;
        break;
      }
      if (d < r + 14) {
        const t = (d - r) / 14;
        const s = t * t * (3 - 2 * t);
        if (s < padFactor) padFactor = s;
      }
    }

    if (padFactor > 0) {
      for (let i = 0; i < ROAD_LINKS.length; i++) {
        const [a, b] = ROAD_LINKS[i];
        const d = distToSegment(x, z, a[0], a[1], b[0], b[1]);
        if (d < 4.5) {
          padFactor = 0;
          break;
        }
        if (d < 13) {
          const t = (d - 4.5) / 8.5;
          const s = t * t * (3 - 2 * t);
          if (s < padFactor) padFactor = s;
        }
      }
    }

    const landY = THREE.MathUtils.lerp(padLevel, baseElevation, padFactor);
    return THREE.MathUtils.lerp(-5.5, landY, coastT);
  }

  _createTerrainMaps(maxAniso) {
    const size = 512;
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

    ctx.fillStyle = '#9aa8ba';
    ctx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#bcbcbc';
    rCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);

    for (let i = 0; i < 2400; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const s = 1 + Math.random() * 2.5;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(10,20,38,0.08)';
      ctx.fillRect(x, y, s, s);
      bCtx.fillStyle = i % 2 === 0 ? '#969696' : '#686868';
      bCtx.fillRect(x, y, s, s);
    }

    for (let p = 0; p < 10; p++) {
      const px = Math.random() * size;
      const py = Math.random() * size;
      const pr = 26 + Math.random() * 44;
      const g = rCtx.createRadialGradient(px, py, 4, px, py, pr);
      g.addColorStop(0, 'rgba(60, 60, 60, 0.75)');
      g.addColorStop(1, 'rgba(188, 188, 188, 0)');
      rCtx.fillStyle = g;
      rCtx.beginPath();
      rCtx.arc(px, py, pr, 0, Math.PI * 2);
      rCtx.fill();
    }

    const step = size / 8;
    ctx.strokeStyle = 'rgba(20, 38, 62, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i <= 8; i++) {
      const pos = i * step;
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, size);
      ctx.moveTo(0, pos);
      ctx.lineTo(size, pos);
    }
    ctx.stroke();

    const prep = (canvas, isColor) => {
      const tex = new THREE.CanvasTexture(canvas);
      if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = Math.min(8, maxAniso || 1);
      return tex;
    };

    return {
      albedo: prep(c, true),
      roughness: prep(rc, false),
      bump: prep(bc, false),
    };
  }

  _buildCoastlineRocks(scene) {
    const rockGeo = new THREE.DodecahedronGeometry(4.2, 1);
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x162033,
      roughness: 0.9,
      metalness: 0.12,
    });
    this.disposables.push(rockGeo, rockMat);

    const count = 88;
    const inst = new THREE.InstancedMesh(rockGeo, rockMat, count);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.sin(i * 3.7) * 0.04;
      const r = 248 + (i % 5) * 9 + Math.cos(i * 4.3) * 8;
      const rx = Math.cos(a) * r;
      const rz = Math.sin(a) * r;
      const ry = Terrain.getHeightAt(rx, rz);
      dummy.position.set(rx, ry + 0.6, rz);
      dummy.rotation.set(i * 0.7, i * 1.3, i * 0.4);
      const sc = 0.75 + (i % 4) * 0.48;
      dummy.scale.set(sc * 1.4, sc * 0.9, sc * 1.2);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    scene.add(inst);
  }

  _buildBoundaryColliders(physics) {
    // Invisible octagonal shoreline barrier at r=278m so player stays on the island
    const segs = 16;
    const r = 280;
    const segLen = 2 * r * Math.sin(Math.PI / segs) + 8;
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const cx = Math.cos(a) * r;
      const cz = Math.sin(a) * r;
      physics.addStaticBox(cx, 12, cz, 4, 24, segLen * 0.5);
    }
  }

  dispose() {
    for (const m of this.chunks) this.scene.remove(m);
    for (const d of this.disposables) d.dispose();
  }
}
