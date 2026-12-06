import * as THREE from 'three';

/**
 * 6 km x 6 km animated Gerstner wave ocean surrounding Campus Island,
 * with shallow-to-deep color gradient, shoreline foam, Fresnel sky reflection,
 * and specular moon/sun glitter. Falls back to flat reflective plane on Low.
 */
export class Ocean {
  constructor(scene, quality) {
    this.scene = scene;
    this.quality = quality;
    this.disposables = [];
    this.time = 0;

    const isLow = quality.tier === 'low';
    const geo = new THREE.PlaneGeometry(6000, 6000, isLow ? 16 : 96, isLow ? 16 : 96);
    geo.rotateX(-Math.PI / 2);

    if (isLow) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0x09243d,
        roughness: 0.2,
        metalness: 0.72,
      });
      this.mesh = new THREE.Mesh(geo, mat);
      this.mesh.position.y = -0.35;
      scene.add(this.mesh);
      this.disposables.push(geo, mat);
      this.material = null;
      return;
    }

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: new THREE.Vector3(0.45, 0.35, -0.82).normalize() },
        uDeepColor: { value: new THREE.Color(0x030e24) },
        uShallowColor: { value: new THREE.Color(0x0b526e) },
        uSkyColor: { value: new THREE.Color(0x1f365c) },
        uSunColor: { value: new THREE.Color(0xffe0b2) },
        uFogColor: { value: new THREE.Color(0x0a1326) },
        uFogDensity: { value: 0.0014 },
      },
      vertexShader: `
        uniform float uTime;
        varying vec3 vWorldPos;
        varying vec3 vNormal;

        vec3 gerstner(vec2 pos, vec2 dir, float steepness, float wavelength, float speed, inout vec3 tangent, inout vec3 binormal) {
          float k = 6.28318 / wavelength;
          float c = sqrt(9.8 / k) * speed;
          vec2 d = normalize(dir);
          float f = k * (dot(d, pos) - c * uTime);
          float a = steepness / k;

          tangent += vec3(-d.x * d.x * (steepness * sin(f)), d.x * (steepness * cos(f)), -d.x * d.y * (steepness * sin(f)));
          binormal += vec3(-d.x * d.y * (steepness * sin(f)), d.y * (steepness * cos(f)), -d.y * d.y * (steepness * sin(f)));

          return vec3(d.x * (a * cos(f)), a * sin(f), d.y * (a * cos(f)));
        }

        void main() {
          vec3 p = position;
          float r = length(p.xz);
          float waveScale = smoothstep(235.0, 420.0, r) * (1.0 - smoothstep(1400.0, 2800.0, r));
          vec3 tangent = vec3(1.0, 0.0, 0.0);
          vec3 binormal = vec3(0.0, 0.0, 1.0);

          vec3 offset = vec3(0.0);
          offset += gerstner(p.xz, vec2(0.85, 0.52), 0.16 * waveScale, 42.0, 1.0, tangent, binormal);
          offset += gerstner(p.xz, vec2(-0.45, 0.89), 0.12 * waveScale, 26.0, 1.15, tangent, binormal);
          offset += gerstner(p.xz, vec2(0.28, -0.96), 0.08 * waveScale, 15.0, 1.3, tangent, binormal);
          offset += gerstner(p.xz, vec2(-0.92, -0.38), 0.05 * waveScale, 9.0, 1.45, tangent, binormal);

          p += offset;
          vec4 world = modelMatrix * vec4(p, 1.0);
          vWorldPos = world.xyz;
          vNormal = normalize(cross(binormal, tangent));
          gl_Position = projectionMatrix * viewMatrix * world;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uDeepColor;
        uniform vec3 uShallowColor;
        uniform vec3 uSkyColor;
        uniform vec3 uSunColor;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        varying vec3 vWorldPos;
        varying vec3 vNormal;

        void main() {
          vec3 viewVec = cameraPosition - vWorldPos;
          float viewDist = length(viewVec);
          vec3 V = viewVec / max(viewDist, 0.001);

          // Micro surface ripples
          float rip = sin(vWorldPos.x * 0.22 + uTime * 1.9) * cos(vWorldPos.z * 0.25 - uTime * 1.5);
          vec3 N = normalize(vNormal + vec3(rip * 0.06, 0.0, rip * 0.06));

          float r = length(vWorldPos.xz);
          float shallowMask = 1.0 - smoothstep(245.0, 355.0, r);
          vec3 waterCol = mix(uDeepColor, uShallowColor, shallowMask);

          // Fresnel sky reflection
          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 4.0);
          waterCol = mix(waterCol, uSkyColor, clamp(fresnel * 0.82, 0.05, 0.85));

          // Specular glitter path
          vec3 H = normalize(uSunDir + V);
          float spec = pow(max(dot(N, H), 0.0), 96.0);
          waterCol += uSunColor * spec * 1.35;

          // Shoreline foam band around island perimeter
          float shoreDist = abs(r - 262.0);
          float foamNoise = 0.5 + 0.5 * sin(vWorldPos.x * 0.18 + uTime * 2.4) * cos(vWorldPos.z * 0.18 - uTime * 2.0);
          float foam = smoothstep(14.0, 0.0, shoreDist) * (0.45 + 0.55 * foamNoise);
          waterCol = mix(waterCol, vec3(0.84, 0.96, 1.0), clamp(foam * 0.65, 0.0, 0.72));

          // Distance aerial fog
          float fogFactor = 1.0 - exp(-pow(viewDist * uFogDensity, 2.0));
          waterCol = mix(waterCol, uFogColor, clamp(fogFactor, 0.0, 1.0));

          gl_FragColor = vec4(waterCol, 1.0);
        }
      `,
    });

    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.position.y = -0.25;
    scene.add(this.mesh);
    this.disposables.push(geo, this.material);
  }

  setColors({ deep, shallow, sky, sunColor, sunDir, fogColor }) {
    if (!this.material) return;
    if (deep) this.material.uniforms.uDeepColor.value.setHex(deep);
    if (shallow) this.material.uniforms.uShallowColor.value.setHex(shallow);
    if (sky) this.material.uniforms.uSkyColor.value.setHex(sky);
    if (sunColor) this.material.uniforms.uSunColor.value.setHex(sunColor);
    if (sunDir) this.material.uniforms.uSunDir.value.copy(sunDir).normalize();
    if (fogColor) this.material.uniforms.uFogColor.value.setHex(fogColor);
  }

  update(dt) {
    this.time += dt;
    if (this.material) {
      this.material.uniforms.uTime.value = this.time;
    }
  }

  dispose() {
    this.scene.remove(this.mesh);
    for (const d of this.disposables) d.dispose();
  }
}
