import * as THREE from 'three';
import { Terrain } from '../world/Terrain.js';

const MAX_SPARKS = 64;
const MAX_SMOKE = 24;
const MAX_SHELLS = 24;
const MAX_FRAGMENTS = 80;
const MAX_SHOCKWAVES = 4;
const MAX_IMPACT_LIGHTS = 2;

/**
 * Zero-allocation pooled combat FX:
 * - Crossed muzzle flash billboards + 1 pooled light
 * - 64 instanced spark/chip particles
 * - 24 instanced smoke puffs
 * - 24 instanced brass shell casings (max 3 bounces, 1.5s fade)
 * - 80 instanced shatter fragments
 * - 4 pooled shockwave rings
 * - 2 pooled impact point lights
 */
export class FX {
  constructor(scene, quality) {
    this.scene = scene;
    this.quality = quality;

    this._dummy = new THREE.Object3D();
    this._zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    this._tmpColor = new THREE.Color();

    // 1. Muzzle flash (3 crossed additive sprites + always-active PointLight modulated by intensity to prevent shader stalls)
    this.muzzleGroup = new THREE.Group();
    this._muzzleSprites = new THREE.Group();
    this._flashTex = this._createFlashTexture();
    this._flashGeo = new THREE.PlaneGeometry(0.62, 0.62);
    this._flashMat = new THREE.MeshBasicMaterial({
      map: this._flashTex,
      color: 0xfff3b0,
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const flashA = new THREE.Mesh(this._flashGeo, this._flashMat);
    const flashB = new THREE.Mesh(this._flashGeo, this._flashMat);
    flashB.rotation.z = Math.PI * 0.25;
    const flashSide = new THREE.Mesh(this._flashGeo, this._flashMat);
    flashSide.rotation.y = Math.PI * 0.5;
    flashSide.position.z = 0.16;
    this._muzzleSprites.add(flashA, flashB, flashSide);
    this._muzzleSprites.visible = false;
    this.muzzleLight = new THREE.PointLight(0x22e6ff, 0, 11.0, 2);
    this.muzzleGroup.add(this._muzzleSprites, this.muzzleLight);
    this.muzzleTimer = 0;
    this.scene.add(this.muzzleGroup);

    // 2. Pooled impact lights (always visible=true with intensity=0 when idle -> zero WebGL shader recompilation!)
    this._impactLights = [];
    this._impactLightCursor = 0;
    for (let i = 0; i < MAX_IMPACT_LIGHTS; i++) {
      const light = new THREE.PointLight(0x22e6ff, 0, 7.5, 2);
      this.scene.add(light);
      this._impactLights.push({ light, timer: 0 });
    }

    // 3. Instanced Sparks (64)
    this._sparkGeo = new THREE.BoxGeometry(0.08, 0.08, 0.22);
    this._sparkMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this._sparkMesh = new THREE.InstancedMesh(this._sparkGeo, this._sparkMat, MAX_SPARKS);
    this._sparkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this._sparkMesh.frustumCulled = false;
    this._sparks = [];
    this._sparkCursor = 0;
    for (let i = 0; i < MAX_SPARKS; i++) {
      this._sparks.push({ active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 0.4 });
      this._sparkMesh.setMatrixAt(i, this._zeroMat);
      this._sparkMesh.setColorAt(i, this._tmpColor.setHex(0x22e6ff));
    }
    this.scene.add(this._sparkMesh);

    // 4. Instanced Smoke (24)
    this._smokeGeo = new THREE.IcosahedronGeometry(0.32, 1);
    this._smokeMat = new THREE.MeshBasicMaterial({
      color: 0x64748b,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this._smokeMesh = new THREE.InstancedMesh(this._smokeGeo, this._smokeMat, MAX_SMOKE);
    this._smokeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this._smokeMesh.frustumCulled = false;
    this._smokes = [];
    this._smokeCursor = 0;
    for (let i = 0; i < MAX_SMOKE; i++) {
      this._smokes.push({ active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 1.1, scale: 1 });
      this._smokeMesh.setMatrixAt(i, this._zeroMat);
    }
    this.scene.add(this._smokeMesh);

    // 5. Instanced Shells (24, max 3 bounces, 1.5s fade)
    this._shellGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.06, 6);
    this._shellMat = new THREE.MeshStandardMaterial({
      color: 0xffd24a,
      emissive: 0xaa7c12,
      emissiveIntensity: 0.35,
      metalness: 0.85,
      roughness: 0.25,
    });
    this._shellMesh = new THREE.InstancedMesh(this._shellGeo, this._shellMat, MAX_SHELLS);
    this._shellMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this._shellMesh.frustumCulled = false;
    this._shells = [];
    this._shellCursor = 0;
    for (let i = 0; i < MAX_SHELLS; i++) {
      this._shells.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        rz: 0,
        bounces: 0,
        age: 0,
        life: 1.5,
      });
      this._shellMesh.setMatrixAt(i, this._zeroMat);
    }
    this.scene.add(this._shellMesh);

    // 6. Instanced Shatter Fragments (80)
    this._fragGeo = new THREE.BoxGeometry(1, 1, 1);
    this._fragMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.38,
      metalness: 0.45,
    });
    this._fragMesh = new THREE.InstancedMesh(this._fragGeo, this._fragMat, MAX_FRAGMENTS);
    this._fragMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this._fragMesh.frustumCulled = false;
    this._fragments = [];
    this._fragCursor = 0;
    for (let i = 0; i < MAX_FRAGMENTS; i++) {
      this._fragments.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        sx: 0.2,
        sy: 0.2,
        sz: 0.2,
        rx: 0,
        ry: 0,
        ax: 0,
        ay: 0,
        age: 0,
        life: 2.3,
      });
      this._fragMesh.setMatrixAt(i, this._zeroMat);
      this._fragMesh.setColorAt(i, this._tmpColor.setHex(0x22e6ff));
    }
    this.scene.add(this._fragMesh);

    // 7. Pooled Shockwave Rings (4)
    this._ringGeo = new THREE.RingGeometry(0.65, 1.0, 32);
    this._ringGeo.rotateX(-Math.PI / 2);
    this._shockwaves = [];
    this._shockCursor = 0;
    for (let i = 0; i < MAX_SHOCKWAVES; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x22e6ff,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(this._ringGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this._shockwaves.push({ mesh, mat, active: false, age: 0, life: 0.5, maxRadius: 6 });
    }
  }

  _createFlashTexture() {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.28, 'rgba(255,235,160,0.9)');
    g.addColorStop(0.6, 'rgba(34,230,255,0.4)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  spawnMuzzleFlash(pos, dir, colorHex = 0x22e6ff) {
    this.muzzleGroup.visible = true;
    this.muzzleGroup.position.copy(pos);
    this.muzzleGroup.lookAt(pos.x + dir.x, pos.y + dir.y, pos.z + dir.z);
    this._muzzleSprites.rotation.z = Math.random() * Math.PI * 2;
    this._muzzleSprites.scale.setScalar(1.0 + Math.random() * 0.42);
    this._flashMat.color.setHex(colorHex);
    this.muzzleLight.color.setHex(colorHex);
    this.muzzleLight.intensity = 9.0;
    this._muzzleSprites.visible = true;
    this.muzzleTimer = 0.045;
    if (Math.random() < 0.55) {
      const s = this._smokes[this._smokeCursor];
      this._smokeCursor = (this._smokeCursor + 1) % MAX_SMOKE;
      s.active = true;
      s.x = pos.x + dir.x * 0.25;
      s.y = pos.y + dir.y * 0.25;
      s.z = pos.z + dir.z * 0.25;
      s.vx = dir.x * 1.4 + (Math.random() - 0.5) * 0.35;
      s.vy = dir.y * 1.4 + 0.55;
      s.vz = dir.z * 1.4 + (Math.random() - 0.5) * 0.35;
      s.age = 0;
      s.life = 0.55;
      s.scale = 0.24 + Math.random() * 0.14;
    }
  }

  spawnImpactLight(pos, colorHex = 0x22e6ff) {
    const slot = this._impactLights[this._impactLightCursor];
    this._impactLightCursor = (this._impactLightCursor + 1) % MAX_IMPACT_LIGHTS;
    slot.light.position.copy(pos);
    slot.light.color.setHex(colorHex);
    slot.light.intensity = 5.5;
    slot.timer = 0.055;
  }

  spawnShell(pos, rightDir) {
    const sh = this._shells[this._shellCursor];
    this._shellCursor = (this._shellCursor + 1) % MAX_SHELLS;
    sh.active = true;
    sh.x = pos.x;
    sh.y = pos.y;
    sh.z = pos.z;
    sh.vx = rightDir.x * (2.2 + Math.random() * 1.3) + (Math.random() - 0.5) * 0.6;
    sh.vy = 2.1 + Math.random() * 1.1;
    sh.vz = rightDir.z * (2.2 + Math.random() * 1.3) + (Math.random() - 0.5) * 0.6;
    sh.rx = Math.random() * Math.PI;
    sh.rz = Math.random() * Math.PI;
    sh.bounces = 0;
    sh.age = 0;
    sh.life = 1.5;
  }

  spawnSparks(pos, colorHex = 0x22e6ff, count = 10, normalDir = null) {
    const n = Math.min(count, 24);
    for (let i = 0; i < n; i++) {
      const p = this._sparks[this._sparkCursor];
      const idx = this._sparkCursor;
      this._sparkCursor = (this._sparkCursor + 1) % MAX_SPARKS;

      const a = Math.random() * Math.PI * 2;
      const spd = 2.8 + Math.random() * 7.2;
      p.active = true;
      p.x = pos.x;
      p.y = pos.y;
      p.z = pos.z;
      if (normalDir) {
        const spread = 0.85;
        p.vx = (normalDir.x + (Math.random() - 0.5) * spread * 2) * spd;
        p.vy = Math.max(0.8, (normalDir.y + Math.random() * spread) * spd * 0.85);
        p.vz = (normalDir.z + (Math.random() - 0.5) * spread * 2) * spd;
      } else {
        p.vx = Math.cos(a) * spd;
        p.vy = 1.8 + Math.random() * 5.2;
        p.vz = Math.sin(a) * spd;
      }
      p.age = 0;
      p.life = 0.34 + Math.random() * 0.3;

      const cHex = i % 4 === 0 ? 0xffffff : i % 3 === 0 ? 0xffd24a : colorHex;
      this._tmpColor.setHex(cHex);
      this._sparkMesh.setColorAt(idx, this._tmpColor);
    }
    if (this._sparkMesh.instanceColor) this._sparkMesh.instanceColor.needsUpdate = true;
    this.spawnImpactLight(pos, colorHex);
  }

  spawnSmoke(pos, count = 3) {
    const n = Math.min(count, 8);
    for (let i = 0; i < n; i++) {
      const s = this._smokes[this._smokeCursor];
      this._smokeCursor = (this._smokeCursor + 1) % MAX_SMOKE;
      s.active = true;
      s.x = pos.x + (Math.random() - 0.5) * 1.1;
      s.y = pos.y + Math.random() * 0.9;
      s.z = pos.z + (Math.random() - 0.5) * 1.1;
      s.vx = (Math.random() - 0.5) * 0.9;
      s.vy = 1.3 + Math.random() * 1.3;
      s.vz = (Math.random() - 0.5) * 0.9;
      s.age = 0;
      s.life = 0.95 + Math.random() * 0.55;
      s.scale = 0.65 + Math.random() * 0.4;
    }
  }

  spawnShockwave(pos, colorHex = 0x22e6ff, maxRadius = 6.5) {
    const sw = this._shockwaves[this._shockCursor];
    this._shockCursor = (this._shockCursor + 1) % MAX_SHOCKWAVES;
    sw.active = true;
    sw.age = 0;
    sw.life = 0.5;
    sw.maxRadius = maxRadius;
    sw.mat.color.setHex(colorHex);
    sw.mat.opacity = 0.9;
    sw.mesh.position.set(pos.x, Terrain.getHeightAt(pos.x, pos.z) + 0.22, pos.z);
    sw.mesh.scale.setScalar(0.35);
    sw.mesh.visible = true;
  }

  spawnShatter(center, size, accentColor) {
    const count = Math.max(48, Math.min(MAX_FRAGMENTS, this.quality.maxFragments || 64));
    const palette = [accentColor, 0x1e293b, 0x94a3b8, 0x22e6ff, 0xff3df0, 0xffd24a];

    for (let i = 0; i < count; i++) {
      const idx = this._fragCursor;
      this._fragCursor = (this._fragCursor + 1) % MAX_FRAGMENTS;
      const f = this._fragments[idx];

      f.active = true;
      f.sx = 0.16 + Math.random() * 0.34;
      f.sy = 0.12 + Math.random() * 0.28;
      f.sz = 0.16 + Math.random() * 0.34;
      f.x = center.x + (Math.random() - 0.5) * Math.max(1.0, size.x * 0.85);
      f.y = Math.max(0.3, center.y + (Math.random() - 0.5) * Math.max(1.0, size.y * 0.8));
      f.z = center.z + (Math.random() - 0.5) * Math.max(1.0, size.z * 0.85);

      const a = Math.random() * Math.PI * 2;
      const spd = 3.2 + Math.random() * 7.8;
      f.vx = Math.cos(a) * spd;
      f.vy = 3.4 + Math.random() * 6.8;
      f.vz = Math.sin(a) * spd;
      f.rx = (Math.random() - 0.5) * 14;
      f.ry = (Math.random() - 0.5) * 14;
      f.ax = 0;
      f.ay = 0;
      f.age = 0;
      f.life = 2.0 + Math.random() * 0.8;

      this._tmpColor.setHex(palette[i % palette.length]);
      this._fragMesh.setColorAt(idx, this._tmpColor);
    }
    if (this._fragMesh.instanceColor) this._fragMesh.instanceColor.needsUpdate = true;

    this.spawnShockwave(center, accentColor, 7.2);
    this.spawnSparks(center, accentColor, 24);
    this.spawnSmoke(center, 6);
  }

  update(dt) {
    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      if (this.muzzleTimer <= 0) {
        this._muzzleSprites.visible = false;
        this.muzzleLight.intensity = 0;
      }
    }

    for (let i = 0; i < MAX_IMPACT_LIGHTS; i++) {
      const slot = this._impactLights[i];
      if (slot.timer > 0) {
        slot.timer -= dt;
        if (slot.timer <= 0) {
          slot.light.intensity = 0;
        }
      }
    }

    // Sparks
    let sparkDirty = false;
    for (let i = 0; i < MAX_SPARKS; i++) {
      const p = this._sparks[i];
      if (!p.active) continue;
      sparkDirty = true;
      p.age += dt;
      const t = p.age / p.life;
      if (t >= 1) {
        p.active = false;
        this._sparkMesh.setMatrixAt(i, this._zeroMat);
        continue;
      }
      p.vy -= 14 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const sc = 1 - t * 0.85;
      this._dummy.position.set(p.x, p.y, p.z);
      this._dummy.lookAt(p.x + p.vx, p.y + p.vy, p.z + p.vz);
      this._dummy.scale.set(sc, sc, sc * 1.4);
      this._dummy.updateMatrix();
      this._sparkMesh.setMatrixAt(i, this._dummy.matrix);
    }
    if (sparkDirty) this._sparkMesh.instanceMatrix.needsUpdate = true;

    // Smoke
    let smokeDirty = false;
    for (let i = 0; i < MAX_SMOKE; i++) {
      const s = this._smokes[i];
      if (!s.active) continue;
      smokeDirty = true;
      s.age += dt;
      const t = s.age / s.life;
      if (t >= 1) {
        s.active = false;
        this._smokeMesh.setMatrixAt(i, this._zeroMat);
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      const sc = s.scale * (1 + t * 1.4) * (1 - t * 0.7);
      this._dummy.position.set(s.x, s.y, s.z);
      this._dummy.rotation.set(0, t * 2, 0);
      this._dummy.scale.setScalar(Math.max(0.01, sc));
      this._dummy.updateMatrix();
      this._smokeMesh.setMatrixAt(i, this._dummy.matrix);
    }
    if (smokeDirty) this._smokeMesh.instanceMatrix.needsUpdate = true;

    // Shells (max 3 bounces, 1.5s fade)
    let shellDirty = false;
    for (let i = 0; i < MAX_SHELLS; i++) {
      const sh = this._shells[i];
      if (!sh.active) continue;
      shellDirty = true;
      sh.age += dt;
      if (sh.age >= sh.life) {
        sh.active = false;
        this._shellMesh.setMatrixAt(i, this._zeroMat);
        continue;
      }
      if (sh.bounces < 3) {
        sh.vy -= 14 * dt;
        sh.x += sh.vx * dt;
        sh.y += sh.vy * dt;
        sh.z += sh.vz * dt;
        sh.rx += dt * 15;
        sh.rz += dt * 11;
        const gy = Terrain.getHeightAt(sh.x, sh.z) + 0.03;
        if (sh.y < gy) {
          sh.y = gy;
          sh.bounces++;
          if (sh.bounces >= 3) {
            sh.vx = 0;
            sh.vy = 0;
            sh.vz = 0;
          } else {
            sh.vy = Math.abs(sh.vy) * 0.4;
            sh.vx *= 0.6;
            sh.vz *= 0.6;
          }
        }
      }
      const fadeStart = 1.05;
      const sc = sh.age > fadeStart ? Math.max(0.01, 1 - (sh.age - fadeStart) / (sh.life - fadeStart)) : 1;
      this._dummy.position.set(sh.x, sh.y, sh.z);
      this._dummy.rotation.set(sh.rx, 0, sh.rz);
      this._dummy.scale.setScalar(sc);
      this._dummy.updateMatrix();
      this._shellMesh.setMatrixAt(i, this._dummy.matrix);
    }
    if (shellDirty) this._shellMesh.instanceMatrix.needsUpdate = true;

    // Shatter Fragments
    let fragDirty = false;
    for (let i = 0; i < MAX_FRAGMENTS; i++) {
      const f = this._fragments[i];
      if (!f.active) continue;
      fragDirty = true;
      f.age += dt;
      const t = f.age / f.life;
      if (t >= 1) {
        f.active = false;
        this._fragMesh.setMatrixAt(i, this._zeroMat);
        continue;
      }
      f.vy -= 16 * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.z += f.vz * dt;
      f.ax += f.rx * dt;
      f.ay += f.ry * dt;
      const floorY = Terrain.getHeightAt(f.x, f.z) + f.sy * 0.5;
      if (f.y < floorY) {
        f.y = floorY;
        f.vy = Math.abs(f.vy) * 0.36;
        f.vx *= 0.72;
        f.vz *= 0.72;
      }
      const sc = t > 0.65 ? Math.max(0.01, 1 - (t - 0.65) / 0.35) : 1;
      this._dummy.position.set(f.x, f.y, f.z);
      this._dummy.rotation.set(f.ax, f.ay, 0);
      this._dummy.scale.set(f.sx * sc, f.sy * sc, f.sz * sc);
      this._dummy.updateMatrix();
      this._fragMesh.setMatrixAt(i, this._dummy.matrix);
    }
    if (fragDirty) this._fragMesh.instanceMatrix.needsUpdate = true;

    // Shockwaves
    for (let i = 0; i < MAX_SHOCKWAVES; i++) {
      const sw = this._shockwaves[i];
      if (!sw.active) continue;
      sw.age += dt;
      const t = sw.age / sw.life;
      if (t >= 1) {
        sw.active = false;
        sw.mesh.visible = false;
        continue;
      }
      const s = THREE.MathUtils.lerp(0.4, sw.maxRadius, 1 - Math.pow(1 - t, 2));
      sw.mesh.scale.setScalar(s);
      sw.mat.opacity = 0.9 * (1 - t);
    }
  }

  getStats() {
    let particles = 0;
    for (let i = 0; i < MAX_SPARKS; i++) if (this._sparks[i].active) particles++;
    for (let i = 0; i < MAX_SMOKE; i++) if (this._smokes[i].active) particles++;
    let shells = 0;
    for (let i = 0; i < MAX_SHELLS; i++) if (this._shells[i].active) shells++;
    let fragments = 0;
    for (let i = 0; i < MAX_FRAGMENTS; i++) if (this._fragments[i].active) fragments++;
    let lights = this.muzzleLight.intensity > 0.05 ? 1 : 0;
    for (let i = 0; i < MAX_IMPACT_LIGHTS; i++) if (this._impactLights[i].light.intensity > 0.05) lights++;
    return { particles, shells, fragments, lights };
  }

  reset() {
    this._muzzleSprites.visible = false;
    this.muzzleLight.intensity = 0;
    this.muzzleTimer = 0;
    for (const il of this._impactLights) {
      il.timer = 0;
      il.light.intensity = 0;
    }
    for (let i = 0; i < MAX_SPARKS; i++) {
      this._sparks[i].active = false;
      this._sparkMesh.setMatrixAt(i, this._zeroMat);
    }
    this._sparkMesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < MAX_SMOKE; i++) {
      this._smokes[i].active = false;
      this._smokeMesh.setMatrixAt(i, this._zeroMat);
    }
    this._smokeMesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < MAX_SHELLS; i++) {
      this._shells[i].active = false;
      this._shellMesh.setMatrixAt(i, this._zeroMat);
    }
    this._shellMesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < MAX_FRAGMENTS; i++) {
      this._fragments[i].active = false;
      this._fragMesh.setMatrixAt(i, this._zeroMat);
    }
    this._fragMesh.instanceMatrix.needsUpdate = true;
    for (const sw of this._shockwaves) {
      sw.active = false;
      sw.mesh.visible = false;
    }
  }

  dispose() {
    this.scene.remove(this.muzzleGroup, this._sparkMesh, this._smokeMesh, this._shellMesh, this._fragMesh);
    for (const il of this._impactLights) this.scene.remove(il.light);
    for (const sw of this._shockwaves) {
      this.scene.remove(sw.mesh);
      sw.mat.dispose();
    }
    this._flashGeo.dispose();
    this._flashMat.dispose();
    this._flashTex.dispose();
    this._sparkGeo.dispose();
    this._sparkMat.dispose();
    this._smokeGeo.dispose();
    this._smokeMat.dispose();
    this._shellGeo.dispose();
    this._shellMat.dispose();
    this._fragGeo.dispose();
    this._fragMat.dispose();
    this._ringGeo.dispose();
  }
}
