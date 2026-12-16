import * as THREE from 'three';
import { MODES, MATCH_PHASES } from '../core/State.js';

// Data Freeze Zone: 3 phases (210 -> 135 -> 75 -> 36m), starts 60s after landing.
// Target center shifts toward (0, 168) so Vault Bunker at (0, 195) stays inside final 36m circle.
const ZONE_PHASES = [
  { targetRadius: 135, shrinkDuration: 24, damage: 2 },
  { targetRadius: 75, shrinkDuration: 22, damage: 4 },
  { targetRadius: 36, shrinkDuration: 20, damage: 6 },
];

export class Zones {
  constructor(scene, events) {
    this.scene = scene;
    this.events = events;

    const wallGeo = new THREE.CylinderGeometry(1, 1, 80, 64, 1, true);
    this.wallMat = new THREE.ShaderMaterial({
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(0xff3355) },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          float scan = sin(vUv.y * 90.0 - uTime * 4.5) * 0.5 + 0.5;
          float grid = sin(vUv.x * 160.0 + uTime * 1.2) * 0.5 + 0.5;
          float groundRim = exp(-vUv.y * 12.0);
          float topFade = 1.0 - smoothstep(0.65, 1.0, vUv.y);
          float alpha = clamp((0.06 + scan * 0.08 + grid * 0.03 + groundRim * 0.34) * topFade, 0.0, 0.55);
          gl_FragColor = vec4(uColor * (1.0 + groundRim * 0.9), alpha);
        }
      `,
    });
    const wallMat = this.wallMat;
    this.wallMesh = new THREE.Mesh(wallGeo, wallMat);
    this.wallMesh.position.y = 36;
    this.wallMesh.visible = false;
    scene.add(this.wallMesh);

    const ringGeo = new THREE.RingGeometry(0.988, 1, 72);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xff3355,
      transparent: true,
      opacity: 0.7,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.ringMesh = new THREE.Mesh(ringGeo, ringMat);
    this.ringMesh.position.y = 0.35;
    this.ringMesh.visible = false;
    scene.add(this.ringMesh);

    this.disposables = [wallGeo, wallMat, ringGeo, ringMat];
    this._startRadius = 210;
    this._startX = 0;
    this._startZ = 0;
    this._shrinkElapsed = 0;
    this._warnedThisPhase = false;
  }

  reset(state) {
    const z = state.zone;
    z.active = state.mode === MODES.CHALLENGE;
    z.phase = 0;
    z.warningTimer = 60;
    z.isShrinking = false;
    z.shrinkTimer = 0;
    z.currentRadius = 210;
    z.targetRadius = 210;
    z.centerX = 0;
    z.centerZ = 0;
    z.targetX = 0;
    z.targetZ = 168;
    z.damagePerSec = 0;
    this._warnedThisPhase = false;

    this.wallMesh.visible = z.active;
    this.ringMesh.visible = z.active;
    this._syncVisual(z);
  }

  update(dt, state, playerPos) {
    if (this.wallMat?.uniforms?.uTime) {
      this.wallMat.uniforms.uTime.value += dt;
    }
    const z = state.zone;
    if (!z.active || state.phase !== MATCH_PHASES.PLAY) return 0;

    if (z.phase >= ZONE_PHASES.length && !z.isShrinking) {
      this._syncVisual(z);
    } else if (!z.isShrinking) {
      z.warningTimer -= dt;
      if (!this._warnedThisPhase && z.warningTimer <= 30) {
        this._warnedThisPhase = true;
        const nextR = ZONE_PHASES[z.phase].targetRadius;
        this.events.emit('ui:toast', {
          text: `Data Freeze Zone shrinking to ${nextR}m in 30s`,
          type: 'danger',
        });
      }
      if (z.warningTimer <= 0) {
        const spec = ZONE_PHASES[z.phase];
        z.isShrinking = true;
        z.targetRadius = spec.targetRadius;
        z.damagePerSec = spec.damage;
        this._startRadius = z.currentRadius;
        this._startX = z.centerX;
        this._startZ = z.centerZ;
        this._shrinkElapsed = 0;
        z.shrinkTimer = spec.shrinkDuration;
        this.events.emit('feed:push', `DATA FREEZE PHASE ${z.phase + 1} ACTIVE`);
      }
    } else {
      const spec = ZONE_PHASES[z.phase];
      this._shrinkElapsed += dt;
      const t = Math.min(1, this._shrinkElapsed / spec.shrinkDuration);
      z.shrinkTimer = Math.max(0, spec.shrinkDuration - this._shrinkElapsed);
      z.currentRadius = THREE.MathUtils.lerp(this._startRadius, z.targetRadius, t);

      const centerFrac = (z.phase + t) / ZONE_PHASES.length;
      z.centerX = THREE.MathUtils.lerp(0, z.targetX, centerFrac);
      z.centerZ = THREE.MathUtils.lerp(0, z.targetZ, centerFrac);

      if (t >= 1) {
        z.isShrinking = false;
        z.phase++;
        z.warningTimer = 30;
        this._warnedThisPhase = false;
      }
    }

    this._syncVisual(z);

    const dist = Math.hypot(playerPos.x - z.centerX, playerPos.z - z.centerZ);
    if (dist > z.currentRadius && z.damagePerSec > 0) {
      return z.damagePerSec;
    }
    return 0;
  }

  _syncVisual(z) {
    this.wallMesh.position.set(z.centerX, 36, z.centerZ);
    this.wallMesh.scale.set(z.currentRadius, 1, z.currentRadius);
    this.ringMesh.position.set(z.centerX, 0.35, z.centerZ);
    this.ringMesh.scale.setScalar(z.currentRadius);
  }

  dispose() {
    for (const d of this.disposables) d.dispose();
  }
}
