import * as THREE from 'three';

export const SKY_PRESETS = {
  golden_dusk: {
    top: 0x050b1c,
    mid: 0x13274a,
    horizon: 0x4b2b52,
    sunGlow: 0xff8a4c,
    fog: 0x0c1428,
    fogDensity: 0.00145,
    sunDir: [0.5, 0.24, -0.82],
    sunColor: 0xffd7a8,
    hemiSky: 0x9bc4ff,
    hemiGround: 0x162238,
    hemiInt: 1.15,
    dirInt: 1.85,
    oceanDeep: 0x030e24,
    oceanShallow: 0x0b526e,
    oceanSky: 0x263f66,
  },
  neon_night: {
    top: 0x03050b,
    mid: 0x0b1530,
    horizon: 0x23133e,
    sunGlow: 0x22e6ff,
    fog: 0x060a16,
    fogDensity: 0.0016,
    sunDir: [0.45, 0.58, -0.68],
    sunColor: 0xdbeafe,
    hemiSky: 0x90c2ff,
    hemiGround: 0x11192e,
    hemiInt: 1.05,
    dirInt: 1.65,
    oceanDeep: 0x020816,
    oceanShallow: 0x093c54,
    oceanSky: 0x16294a,
  },
  overcast_dawn: {
    top: 0x1b2b44,
    mid: 0x3b4d6b,
    horizon: 0x73859c,
    sunGlow: 0xa5d8ff,
    fog: 0x33445e,
    fogDensity: 0.0017,
    sunDir: [-0.4, 0.45, -0.78],
    sunColor: 0xf1f5f9,
    hemiSky: 0xcbd5e1,
    hemiGround: 0x243044,
    hemiInt: 1.3,
    dirInt: 1.4,
    oceanDeep: 0x0d2138,
    oceanShallow: 0x1b5266,
    oceanSky: 0x5c728f,
  },
};

/**
 * Rayleigh/Mie dusk sky dome + cirrus wisps + PMREM env + y=300-420m instanced cloud deck.
 */
export class Sky {
  constructor(scene, renderer, quality) {
    this.scene = scene;
    this.renderer = renderer;
    this.quality = quality;
    this.disposables = [];
    this.mistLayers = [];
    this.cloudData = [];
    this.currentPreset = 'golden_dusk';

    const p = SKY_PRESETS[this.currentPreset];
    scene.background = new THREE.Color(p.fog);
    scene.fog = new THREE.FogExp2(p.fog, p.fogDensity);

    this._buildSkyDome(p);
    this._buildCelestialDisc(p);
    this._buildCloudDeck();
    this._buildEnvMap(renderer);
    this._buildLights(quality, p);
    if (quality.volumetrics) {
      this._buildGroundMist();
    }
  }

  _buildSkyDome(p) {
    const geo = new THREE.SphereGeometry(3600, 32, 20);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTop: { value: new THREE.Color(p.top) },
        uMid: { value: new THREE.Color(p.mid) },
        uHorizon: { value: new THREE.Color(p.horizon) },
        uSunGlow: { value: new THREE.Color(p.sunGlow) },
        uSunDir: { value: new THREE.Vector3(...p.sunDir).normalize() },
        uTime: { value: 0 },
      },
      vertexShader: `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        uniform vec3 uSunGlow;
        uniform vec3 uSunDir;
        uniform float uTime;
        varying vec3 vPos;
        void main() {
          vec3 dir = normalize(vPos);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.32, h));
          col = mix(col, uTop, smoothstep(0.28, 0.85, h));

          // Mie forward sun/moon scatter halo
          float sunCos = max(dot(dir, uSunDir), 0.0);
          float mie = pow(sunCos, 10.0) * 0.45 + pow(sunCos, 64.0) * 0.55;
          col += uSunGlow * mie;

          // Subtle upper cirrus wisps
          float cirrus = sin(dir.x * 9.0 + uTime * 0.02) * cos(dir.z * 7.0 - uTime * 0.015);
          col += uSunGlow * smoothstep(0.35, 0.95, cirrus) * smoothstep(0.1, 0.5, h) * 0.06;

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this._domeMat = mat;
    const dome = new THREE.Mesh(geo, mat);
    this.scene.add(dome);
    this.disposables.push(geo, mat);

    const starCount = 460;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.42;
      const r = 3200;
      starPos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      starPos[i * 3 + 1] = Math.cos(phi) * r + 150;
      starPos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({ color: 0xbfe7ff, size: 7.5, transparent: true, opacity: 0.65, fog: false });
    const stars = new THREE.Points(starGeo, starMat);
    this.scene.add(stars);
    this.disposables.push(starGeo, starMat);
  }

  _buildCelestialDisc(p) {
    const moonGeo = new THREE.SphereGeometry(48, 24, 18);
    const moonMat = new THREE.MeshBasicMaterial({ color: p.sunColor, fog: false });
    this._celestialMat = moonMat;
    this._celestial = new THREE.Mesh(moonGeo, moonMat);
    this._celestial.position.set(p.sunDir[0] * 2400, p.sunDir[1] * 2400, p.sunDir[2] * 2400);
    this.scene.add(this._celestial);

    const haloGeo = new THREE.PlaneGeometry(340, 340);
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 64);
    g.addColorStop(0, 'rgba(255, 220, 175, 0.55)');
    g.addColorStop(0.45, 'rgba(34, 230, 255, 0.2)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const haloTex = new THREE.CanvasTexture(c);
    haloTex.colorSpace = THREE.SRGBColorSpace;

    const haloMat = new THREE.MeshBasicMaterial({
      map: haloTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this._halo = new THREE.Mesh(haloGeo, haloMat);
    this._halo.position.copy(this._celestial.position);
    this._halo.lookAt(0, 0, 0);
    this.scene.add(this._halo);

    this.disposables.push(moonGeo, moonMat, haloGeo, haloTex, haloMat);
  }

  _buildCloudDeck() {
    // Soft radial puff texture
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
    g.addColorStop(0, 'rgba(226, 238, 255, 0.52)');
    g.addColorStop(0.45, 'rgba(180, 206, 238, 0.25)');
    g.addColorStop(1, 'rgba(120, 150, 190, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;

    const cloudGeo = new THREE.PlaneGeometry(1, 1);
    const cloudMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });
    this.disposables.push(tex, cloudGeo, cloudMat);

    // ~360 cloud puffs arranged in distinct drifting banks between y=300..420m, leaving clear central lanes
    const count = 360;
    this.cloudInst = new THREE.InstancedMesh(cloudGeo, cloudMat, count);
    this.cloudInst.frustumCulled = false;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const bank = i % 16;
      const bankAngle = (bank / 16) * Math.PI * 2;
      const bankR = 140 + (bank % 4) * 145;
      const bx = Math.cos(bankAngle) * bankR;
      const bz = Math.sin(bankAngle) * bankR;

      const x = bx + (Math.sin(i * 12.989) * 0.5) * 95;
      const z = bz + (Math.cos(i * 78.233) * 0.5) * 95;
      const y = 305 + ((i * 37) % 112);
      const scale = 42 + ((i * 19) % 48);

      this.cloudData.push({ x, y, z, scale, drift: 2.5 + (i % 5) * 0.6 });

      dummy.position.set(x, y, z);
      dummy.rotation.set(-Math.PI / 2, 0, (i * 0.7) % Math.PI);
      dummy.scale.set(scale, scale * 0.85, 1);
      dummy.updateMatrix();
      this.cloudInst.setMatrixAt(i, dummy.matrix);
    }
    this.cloudInst.instanceMatrix.needsUpdate = true;
    this.scene.add(this.cloudInst);
    this._cloudDummy = dummy;
  }

  getCloudWhiteoutAt(pos) {
    if (!pos || pos.y < 290 || pos.y > 430) return 0;
    const bandT = 1 - Math.abs(pos.y - 360) / 70;
    let proximity = 0;
    for (let i = 0; i < this.cloudData.length; i += 3) {
      const c = this.cloudData[i];
      const dx = pos.x - c.x;
      const dz = pos.z - c.z;
      const dy = pos.y - c.y;
      const d = Math.hypot(dx, dz, dy * 1.6);
      if (d < c.scale * 0.7) {
        proximity = Math.max(proximity, 1 - d / (c.scale * 0.7));
      }
    }
    return THREE.MathUtils.clamp(bandT * 0.35 + proximity * 0.48, 0, 0.68);
  }

  _buildGroundMist() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(128, 128, 14, 128, 128, 128);
    g.addColorStop(0, 'rgba(34, 230, 255, 0.11)');
    g.addColorStop(0.55, 'rgba(255, 61, 240, 0.04)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(5, 5);

    const geo = new THREE.PlaneGeometry(540, 540);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mist = new THREE.Mesh(geo, mat);
    mist.position.y = 2.6;
    this.scene.add(mist);
    this.mistLayers.push({ tex, mesh: mist });
    this.disposables.push(tex, geo, mat);
  }

  _buildEnvMap(renderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x0c1933);

    const pGeo = new THREE.PlaneGeometry(12, 5);
    const p1Mat = new THREE.MeshBasicMaterial({ color: 0x22e6ff, side: THREE.DoubleSide });
    const p1 = new THREE.Mesh(pGeo, p1Mat);
    p1.position.set(0, 6, -7);
    p1.rotation.x = Math.PI / 4;
    envScene.add(p1);

    const p2Mat = new THREE.MeshBasicMaterial({ color: 0xff8a4c, side: THREE.DoubleSide });
    const p2 = new THREE.Mesh(pGeo, p2Mat);
    p2.position.set(-7, 4, 5);
    p2.rotation.y = Math.PI / 2;
    envScene.add(p2);

    const p3Mat = new THREE.MeshBasicMaterial({ color: 0xdbeafe, side: THREE.DoubleSide });
    const p3 = new THREE.Mesh(pGeo, p3Mat);
    p3.position.set(4, 10, 2);
    p3.rotation.x = Math.PI / 2;
    envScene.add(p3);

    const rt = pmrem.fromScene(envScene, 0.035);
    this.scene.environment = rt.texture;
    this.disposables.push(rt);

    pGeo.dispose();
    p1Mat.dispose();
    p2Mat.dispose();
    p3Mat.dispose();
    pmrem.dispose();
  }

  _buildLights(quality, p) {
    this.hemiLight = new THREE.HemisphereLight(p.hemiSky, p.hemiGround, p.hemiInt);
    this.scene.add(this.hemiLight);

    const dir = new THREE.DirectionalLight(p.sunColor, p.dirInt);
    dir.position.set(p.sunDir[0] * 120, p.sunDir[1] * 120, p.sunDir[2] * 120);
    dir.castShadow = quality.shadows;
    dir.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
    dir.shadow.camera.near = 5;
    dir.shadow.camera.far = 260;
    const halfExtent = quality.shadowDist || 56;
    dir.shadow.camera.left = -halfExtent;
    dir.shadow.camera.right = halfExtent;
    dir.shadow.camera.top = halfExtent;
    dir.shadow.camera.bottom = -halfExtent;
    dir.shadow.bias = -0.0004;
    dir.shadow.normalBias = 0.025;
    this.scene.add(dir);
    this.scene.add(dir.target);
    this.moonLight = dir;
    this._shadowHalf = halfExtent;

    this.rimLight = new THREE.DirectionalLight(0xff3df0, 0.55);
    this.rimLight.position.set(-65, 28, 72);
    this.scene.add(this.rimLight);
    this._sunOffset = new THREE.Vector3(p.sunDir[0] * 120, p.sunDir[1] * 120, p.sunDir[2] * 120);
  }

  applyPreset(presetId, ocean) {
    const p = SKY_PRESETS[presetId] || SKY_PRESETS.golden_dusk;
    this.currentPreset = presetId;
    this.scene.background.setHex(p.fog);
    this.scene.fog.color.setHex(p.fog);
    this.scene.fog.density = p.fogDensity;

    this._domeMat.uniforms.uTop.value.setHex(p.top);
    this._domeMat.uniforms.uMid.value.setHex(p.mid);
    this._domeMat.uniforms.uHorizon.value.setHex(p.horizon);
    this._domeMat.uniforms.uSunGlow.value.setHex(p.sunGlow);
    this._domeMat.uniforms.uSunDir.value.set(...p.sunDir).normalize();

    this._celestialMat.color.setHex(p.sunColor);
    this._celestial.position.set(p.sunDir[0] * 2400, p.sunDir[1] * 2400, p.sunDir[2] * 2400);
    this._halo.position.copy(this._celestial.position);
    this._halo.lookAt(0, 0, 0);

    this.hemiLight.color.setHex(p.hemiSky);
    this.hemiLight.groundColor.setHex(p.hemiGround);
    this.hemiLight.intensity = p.hemiInt;
    this.moonLight.color.setHex(p.sunColor);
    this.moonLight.intensity = p.dirInt;
    this._sunOffset.set(p.sunDir[0] * 120, p.sunDir[1] * 120, p.sunDir[2] * 120);

    if (ocean) {
      ocean.setColors({
        deep: p.oceanDeep,
        shallow: p.oceanShallow,
        sky: p.oceanSky,
        sunColor: p.sunColor,
        sunDir: this._domeMat.uniforms.uSunDir.value,
        fogColor: p.fog,
      });
    }
  }

  update(dt, playerPos) {
    this._domeMat.uniforms.uTime.value += dt;

    for (const m of this.mistLayers) {
      m.tex.offset.x = (m.tex.offset.x + dt * 0.008) % 1;
      m.tex.offset.y = (m.tex.offset.y + dt * 0.005) % 1;
    }

    // Drift cloud puffs gently across sky
    if (this.cloudInst && playerPos && playerPos.y > 140) {
      for (let i = 0; i < this.cloudData.length; i++) {
        const c = this.cloudData[i];
        c.x += c.drift * dt;
        if (c.x > 640) c.x = -640;
        this._cloudDummy.position.set(c.x, c.y, c.z);
        this._cloudDummy.rotation.set(-Math.PI / 2, 0, (i * 0.7) % Math.PI);
        this._cloudDummy.scale.set(c.scale, c.scale * 0.85, 1);
        this._cloudDummy.updateMatrix();
        this.cloudInst.setMatrixAt(i, this._cloudDummy.matrix);
      }
      this.cloudInst.instanceMatrix.needsUpdate = true;
    }

    // Player-centered shadow frustum with world-space texel snapping
    if (this.moonLight && playerPos) {
      const mapSize = this.quality.shadowMapSize || 1024;
      const worldUnitsPerTexel = (this._shadowHalf * 2) / mapSize;
      const sx = Math.round(playerPos.x / worldUnitsPerTexel) * worldUnitsPerTexel;
      const sz = Math.round(playerPos.z / worldUnitsPerTexel) * worldUnitsPerTexel;
      const sy = playerPos.y > 100 ? 0 : playerPos.y;
      this.moonLight.target.position.set(sx, sy, sz);
      this.moonLight.position.set(sx + this._sunOffset.x, sy + this._sunOffset.y, sz + this._sunOffset.z);
      this.moonLight.target.updateMatrixWorld();
    }
  }

  dispose() {
    for (const d of this.disposables) d.dispose();
  }
}
