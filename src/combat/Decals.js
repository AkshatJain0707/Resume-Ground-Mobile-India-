import * as THREE from 'three';
import { isMobileDevice } from '../core/Quality.js';

const SURFACE_UV_INDEX = {
  concrete: 0,
  metal: 1,
  glass: 2,
  wood: 3,
};

/**
 * Pooled bullet-impact decals with 4-surface canvas atlas, 10s lifetime + 1s fade,
 * and automatic detachment when a destructible prop shatters.
 */
export class Decals {
  constructor(scene, maxCount = isMobileDevice() ? 24 : 48) {
    this.scene = scene;
    this.maxCount = maxCount;
    this.pool = [];
    this.cursor = 0;

    this._atlasTex = this._createAtlasTexture();
    this._geos = this._createSurfaceGeometries();
    this._tmpWorldLook = new THREE.Vector3();
    this._tmpLocalPos = new THREE.Vector3();
    this._tmpLocalLook = new THREE.Vector3();

    for (let i = 0; i < maxCount; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this._atlasTex,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      });
      const mesh = new THREE.Mesh(this._geos[0], mat);
      mesh.visible = false;
      mesh.renderOrder = 2;
      scene.add(mesh);

      this.pool.push({
        mesh,
        mat,
        active: false,
        age: 0,
        life: 10.0,
        fadeTime: 1.0,
        parent: scene,
        stationId: null,
      });
    }
  }

  _createAtlasTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);

    const drawQuadrant = (qx, qy, fn) => {
      ctx.save();
      ctx.translate(qx * 128 + 64, qy * 128 + 64);
      fn();
      ctx.restore();
    };

    // 0: Concrete crater + soot
    drawQuadrant(0, 0, () => {
      const g = ctx.createRadialGradient(0, 0, 3, 0, 0, 48);
      g.addColorStop(0, 'rgba(6,8,12,0.95)');
      g.addColorStop(0.35, 'rgba(26,32,42,0.72)');
      g.addColorStop(0.72, 'rgba(42,48,58,0.22)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 48, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(15,18,24,0.85)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + 0.3;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 10, Math.sin(a) * 10);
        ctx.lineTo(Math.cos(a) * 34, Math.sin(a) * 34);
        ctx.stroke();
      }
    });

    // 1: Metal scorch + cyan plasma rim
    drawQuadrant(1, 0, () => {
      const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 44);
      g.addColorStop(0, 'rgba(5,7,12,0.98)');
      g.addColorStop(0.32, 'rgba(34,230,255,0.65)');
      g.addColorStop(0.58, 'rgba(14,22,36,0.45)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 44, 0, Math.PI * 2);
      ctx.fill();
    });

    // 2: Glass star-crack
    drawQuadrant(0, 1, () => {
      const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 48);
      g.addColorStop(0, 'rgba(200,245,255,0.85)');
      g.addColorStop(0.25, 'rgba(130,220,255,0.35)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 48, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(220,250,255,0.9)';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * (24 + (i % 3) * 10), Math.sin(a) * (24 + (i % 3) * 10));
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.stroke();
    });

    // 3: Wood/crate splinter hole
    drawQuadrant(1, 1, () => {
      const g = ctx.createRadialGradient(0, 0, 3, 0, 0, 42);
      g.addColorStop(0, 'rgba(18,12,8,0.96)');
      g.addColorStop(0.45, 'rgba(92,62,36,0.65)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 42, 0, Math.PI * 2);
      ctx.fill();
    });

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _createSurfaceGeometries() {
    const geos = [];
    const uvBounds = [
      [0.0, 0.5, 0.5, 1.0],
      [0.5, 0.5, 1.0, 1.0],
      [0.0, 0.0, 0.5, 0.5],
      [0.5, 0.0, 1.0, 0.5],
    ];
    for (let i = 0; i < 4; i++) {
      const geo = new THREE.PlaneGeometry(0.24, 0.24);
      const uv = geo.attributes.uv;
      const [u0, v0, u1, v1] = uvBounds[i];
      for (let k = 0; k < uv.count; k++) {
        const u = uv.getX(k);
        const v = uv.getY(k);
        uv.setXY(k, u0 + u * (u1 - u0), v0 + v * (v1 - v0));
      }
      geos.push(geo);
    }
    return geos;
  }

  spawn(pos, normal, surfaceType = 'concrete', parentGroup = null, stationId = null) {
    const slot = this.pool[this.cursor];
    this.cursor = (this.cursor + 1) % this.maxCount;

    const targetParent = parentGroup || this.scene;
    if (slot.parent !== targetParent) {
      if (slot.parent) slot.parent.remove(slot.mesh);
      targetParent.add(slot.mesh);
      slot.parent = targetParent;
    }

    const geoIdx = SURFACE_UV_INDEX[surfaceType] ?? 0;
    slot.mesh.geometry = this._geos[geoIdx];
    slot.stationId = stationId;
    slot.age = 0;
    slot.active = true;
    slot.mat.opacity = 0.88;

    this._tmpWorldLook.copy(pos).add(normal);
    if (targetParent !== this.scene) {
      targetParent.updateMatrixWorld(true);
      this._tmpLocalPos.copy(pos).addScaledVector(normal, 0.015);
      targetParent.worldToLocal(this._tmpLocalPos);
      this._tmpLocalLook.copy(this._tmpWorldLook);
      targetParent.worldToLocal(this._tmpLocalLook);
      slot.mesh.position.copy(this._tmpLocalPos);
      slot.mesh.lookAt(this._tmpLocalLook);
    } else {
      slot.mesh.position.copy(pos).addScaledVector(normal, 0.015);
      slot.mesh.lookAt(this._tmpWorldLook);
    }

    slot.mesh.rotateZ(Math.random() * Math.PI * 2);
    const s = 0.78 + Math.random() * 0.44;
    slot.mesh.scale.set(s, s, 1);
    slot.mesh.visible = true;
  }

  releaseForStation(stationId) {
    for (let i = 0; i < this.pool.length; i++) {
      const slot = this.pool[i];
      if (slot.active && slot.stationId === stationId) {
        this._deactivate(slot);
      }
    }
  }

  _deactivate(slot) {
    slot.active = false;
    slot.stationId = null;
    slot.mesh.visible = false;
    if (slot.parent !== this.scene) {
      slot.parent.remove(slot.mesh);
      this.scene.add(slot.mesh);
      slot.parent = this.scene;
    }
  }

  update(dt) {
    for (let i = 0; i < this.pool.length; i++) {
      const slot = this.pool[i];
      if (!slot.active) continue;
      slot.age += dt;
      if (slot.age >= slot.life) {
        this._deactivate(slot);
        continue;
      }
      const fadeStart = slot.life - slot.fadeTime;
      if (slot.age > fadeStart) {
        const t = (slot.age - fadeStart) / slot.fadeTime;
        slot.mat.opacity = 0.88 * (1 - t);
      }
    }
  }

  get activeCount() {
    let n = 0;
    for (let i = 0; i < this.pool.length; i++) {
      if (this.pool[i].active) n++;
    }
    return n;
  }

  reset() {
    for (let i = 0; i < this.pool.length; i++) {
      this._deactivate(this.pool[i]);
    }
  }

  dispose() {
    for (const slot of this.pool) {
      if (slot.parent) slot.parent.remove(slot.mesh);
      slot.mat.dispose();
    }
    for (const g of this._geos) g.dispose();
    this._atlasTex.dispose();
  }
}
