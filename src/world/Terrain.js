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
      bumpScale: 0.14,
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.08,
      envMapIntensity: 1.05,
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
          const macroNoise = Math.sin(wx * 0.085) * Math.cos(wz * 0.095) * 0.5 + 0.5;
          const microVar = (Math.sin(wx * 0.31 + wz * 0.27) * 0.5 + 0.5) * 0.06;
          const slopeAo = THREE.MathUtils.clamp(0.66 + ny * 0.34, 0.62, 1.0);

          let r = 0.22;
          let g = 0.34;
          let b = 0.38;
          if (wy < 0.85) {
            // Wet dark shoreline sand transitioning to sunlit coastal sand
            const wetT = THREE.MathUtils.clamp((wy + 0.4) / 1.25, 0, 1);
            r = THREE.MathUtils.lerp(0.32, 0.66, wetT);
            g = THREE.MathUtils.lerp(0.30, 0.58, wetT);
            b = THREE.MathUtils.lerp(0.24, 0.43, wetT);
          } else if (onRoad) {
            // Clinical research campus brushed concrete & aggregate apron
            r = 0.42 + microVar * 0.4;
            g = 0.50 + microVar * 0.4;
            b = 0.61 + microVar * 0.4;
          } else if (ny < 0.81 || wy > 9.8) {
            // Layered coastal basalt & slate cliff outcrops
            const rockT = THREE.MathUtils.clamp((1 - ny) * 2.2, 0, 1);
            r = THREE.MathUtils.lerp(0.24, 0.34, rockT) + macroNoise * 0.05;
            g = THREE.MathUtils.lerp(0.28, 0.37, rockT) + macroNoise * 0.04;
            b = THREE.MathUtils.lerp(0.36, 0.45, rockT) + macroNoise * 0.04;
          } else {
            // Natural emerald/moss coastal campus hills with sunlit patchiness
            const hMix = THREE.MathUtils.clamp(wy / 14, 0, 1);
            r = THREE.MathUtils.lerp(0.13, 0.28, hMix) + macroNoise * 0.07 + microVar;
            g = THREE.MathUtils.lerp(0.41, 0.52, hMix) + macroNoise * 0.09 + microVar;
            b = THREE.MathUtils.lerp(0.28, 0.33, hMix) + macroNoise * 0.04;
          }
          colors[i * 3] = r * slopeAo;
          colors[i * 3 + 1] = g * slopeAo;
          colors[i * 3 + 2] = b * slopeAo;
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

  /**
   * Returns true walkable/drivable deck height including station titanium floor pads (+0.165m)
   * and terrain-conforming boulevard decks (+0.055m).
   */
  static getSupportHeightAt(x, z) {
    let h = Terrain.getHeightAt(x, z);
    for (let i = 0; i < STATIONS.length; i++) {
      const st = STATIONS[i];
      const dx = x - st.pos[0];
      const dz = z - st.pos[1];
      if (Math.abs(dx) > 11 || Math.abs(dz) > 11) continue;
      const cos = Math.cos(st.rotY || 0);
      const sin = Math.sin(st.rotY || 0);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      if (Math.abs(lx) <= 7.55 && Math.abs(lz) <= 7.55) {
        const padTop = Terrain.getHeightAt(st.pos[0], st.pos[1]) + 0.168;
        if (padTop > h) h = padTop;
      }
    }
    for (let i = 0; i < ROAD_LINKS.length; i++) {
      const [a, b] = ROAD_LINKS[i];
      if (distToSegment(x, z, a[0], a[1], b[0], b[1]) < 3.0) {
        const roadTop = Terrain.getHeightAt(x, z) + 0.058;
        if (roadTop > h) h = roadTop;
        break;
      }
    }
    return h;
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

    // Organic mineral/turf micro-detail (no artificial grid lines)
    ctx.fillStyle = '#c9d3df';
    ctx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#c8c8c8';
    rCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);

    // Broad organic moisture & foliage tone patches (wrap-safe via tiled offsets)
    for (let p = 0; p < 28; p++) {
      const px = ((p * 173) % size);
      const py = ((p * 271) % size);
      const pr = 22 + (p % 5) * 14;
      const isDark = p % 2 === 0;
      for (const ox of [0, -size, size]) {
        for (const oy of [0, -size, size]) {
          if (px + ox < -pr || px + ox > size + pr || py + oy < -pr || py + oy > size + pr) continue;
          const ag = ctx.createRadialGradient(px + ox, py + oy, 3, px + ox, py + oy, pr);
          ag.addColorStop(0, isDark ? 'rgba(28,44,62,0.12)' : 'rgba(255,255,255,0.10)');
          ag.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = ag;
          ctx.beginPath();
          ctx.arc(px + ox, py + oy, pr, 0, Math.PI * 2);
          ctx.fill();

          const rg = rCtx.createRadialGradient(px + ox, py + oy, 4, px + ox, py + oy, pr);
          rg.addColorStop(0, isDark ? 'rgba(65,65,65,0.55)' : 'rgba(235,235,235,0.45)');
          rg.addColorStop(1, 'rgba(180,180,180,0)');
          rCtx.fillStyle = rg;
          rCtx.beginPath();
          rCtx.arc(px + ox, py + oy, pr, 0, Math.PI * 2);
          rCtx.fill();
        }
      }
    }

    // Crisp multi-scale mineral speckle & pebble relief
    for (let i = 0; i < 6500; i++) {
      const x = (Math.sin(i * 12.9898) * 43758.5453 % 1 + 1) % 1 * size;
      const y = (Math.sin(i * 78.233) * 43758.5453 % 1 + 1) % 1 * size;
      const s = 0.9 + (i % 4) * 0.75;
      const bright = i % 3 === 0;
      ctx.fillStyle = bright ? 'rgba(255,255,255,0.085)' : 'rgba(14,26,44,0.095)';
      ctx.fillRect(x, y, s, s);
      bCtx.fillStyle = bright ? 'rgba(218,218,218,0.42)' : 'rgba(42,42,42,0.42)';
      bCtx.fillRect(x, y, s, s);
    }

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
    const rockGeo = new THREE.DodecahedronGeometry(4.2, 2);
    const rPos = rockGeo.attributes.position;
    for (let i = 0; i < rPos.count; i++) {
      const x = rPos.getX(i);
      const y = rPos.getY(i);
      const z = rPos.getZ(i);
      const disp = 0.78 + 0.24 * Math.sin(x * 0.9 + y * 1.1) + 0.14 * Math.cos(z * 1.3 - x * 0.7);
      rPos.setXYZ(i, x * disp, y * disp, z * disp);
    }
    rockGeo.computeVertexNormals();
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x1b2638,
      roughness: 0.84,
      metalness: 0.14,
      envMapIntensity: 1.0,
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
