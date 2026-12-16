import * as THREE from 'three';

/**
 * Pooled InstancedMesh bullet tracers (max 64) traveling at 300 m/s.
 * Zero per-shot allocations or scene.add/remove churn.
 */
export class Tracers {
  constructor(scene, maxCount = 64) {
    this.scene = scene;
    this.maxCount = maxCount;
    this.speed = 480;
    this.cursor = 0;

    // Crossed 2-plane volumetric energy bolt along +Z (visible at full thickness from every angle!)
    const hw = 0.105;
    const pos = new Float32Array([
      -hw, 0, 0,   hw, 0, 0,   hw, 0, 1,   -hw, 0, 1,
       0, -hw, 0,  0, hw, 0,   0, hw, 1,   0, -hw, 1,
    ]);
    const uvs = new Float32Array([
      0, 0,  1, 0,  1, 1,  0, 1,
      0, 0,  1, 0,  1, 1,  0, 1,
    ]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);

    const tex = this._createTracerTexture();
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.InstancedMesh(geo, mat, maxCount);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;

    this._slots = [];
    this._zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    this._dummy = new THREE.Object3D();
    this._tmpDir = new THREE.Vector3();
    this._tmpColor = new THREE.Color();

    for (let i = 0; i < maxCount; i++) {
      this._slots.push({
        active: false,
        start: new THREE.Vector3(),
        end: new THREE.Vector3(),
        dir: new THREE.Vector3(),
        totalDist: 0,
        headDist: 0,
        streakLen: 5.5,
      });
      this.mesh.setMatrixAt(i, this._zeroMat);
      this.mesh.setColorAt(i, this._tmpColor.setHex(0x22e6ff));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.scene.add(this.mesh);

    this._geo = geo;
    this._mat = mat;
    this._tex = tex;
  }

  _createTracerTexture() {
    const c = document.createElement('canvas');
    c.width = 32;
    c.height = 128;
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0.0, 'rgba(255,255,255,0.0)');
    grad.addColorStop(0.65, 'rgba(255,255,255,0.65)');
    grad.addColorStop(0.92, 'rgba(255,255,255,1.0)');
    grad.addColorStop(1.0, 'rgba(255,255,255,0.2)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 32, 128);

    // Core hot filament
    const hGrad = ctx.createLinearGradient(0, 0, 32, 0);
    hGrad.addColorStop(0, 'rgba(0,0,0,1)');
    hGrad.addColorStop(0.35, 'rgba(0,0,0,0)');
    hGrad.addColorStop(0.65, 'rgba(0,0,0,0)');
    hGrad.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = hGrad;
    ctx.fillRect(0, 0, 32, 128);
    ctx.globalCompositeOperation = 'source-over';

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  spawn(start, end, colorHex = 0x22e6ff) {
    const totalDist = start.distanceTo(end);
    if (totalDist < 0.25) return;

    const idx = this.cursor;
    this.cursor = (this.cursor + 1) % this.maxCount;
    const s = this._slots[idx];

    s.active = true;
    s.start.copy(start);
    s.end.copy(end);
    s.dir.subVectors(end, start).divideScalar(totalDist);
    s.totalDist = totalDist;
    s.headDist = 0.9;
    s.streakLen = Math.min(12.5, Math.max(3.8, totalDist * 0.4));

    this._tmpColor.setHex(colorHex);
    this.mesh.setColorAt(idx, this._tmpColor);
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt) {
    let dirty = false;
    for (let i = 0; i < this.maxCount; i++) {
      const s = this._slots[i];
      if (!s.active) continue;
      dirty = true;

      s.headDist += this.speed * dt;
      const tailDist = Math.max(0, s.headDist - s.streakLen);
      const clampedHead = Math.min(s.totalDist, s.headDist);

      if (tailDist >= s.totalDist) {
        s.active = false;
        this.mesh.setMatrixAt(i, this._zeroMat);
        continue;
      }

      const len = Math.max(0.05, clampedHead - tailDist);
      this._dummy.position.copy(s.start).addScaledVector(s.dir, tailDist);
      this._dummy.lookAt(
        this._dummy.position.x + s.dir.x,
        this._dummy.position.y + s.dir.y,
        this._dummy.position.z + s.dir.z
      );
      this._dummy.scale.set(1, 1, len);
      this._dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this._dummy.matrix);
    }
    if (dirty) {
      this.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  get activeCount() {
    let n = 0;
    for (let i = 0; i < this.maxCount; i++) {
      if (this._slots[i].active) n++;
    }
    return n;
  }

  reset() {
    for (let i = 0; i < this.maxCount; i++) {
      this._slots[i].active = false;
      this.mesh.setMatrixAt(i, this._zeroMat);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.scene.remove(this.mesh);
    this._geo.dispose();
    this._mat.dispose();
    this._tex.dispose();
  }
}
