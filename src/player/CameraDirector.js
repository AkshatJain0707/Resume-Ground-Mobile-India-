import * as THREE from 'three';
import { GROUPS, packGroups } from '../physics/Groups.js';
import { CAMERA_PRESETS } from './Camera.config.js';

function smoothDamp(current, velocity, target, stiffness, dt) {
  const omega = Math.sqrt(stiffness);
  const x = omega * dt;
  const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = current - target;
  const temp = (velocity + omega * change) * dt;
  const newVel = (velocity - omega * temp) * exp;
  const newVal = target + (change + temp) * exp;
  return [newVal, newVel];
}

/**
 * V3 CameraDirector:
 * - Critically damped spring rig across 11 gameplay presets
 * - Multi-frequency trauma shake + landing dip
 * - Sprint look-ahead + crouch/prone/slide/ADS transitions
 * - Physics wall collision push-in + close-range character opacity fade (<0.8m)
 * - Keyframed cinematic shot player with letterbox bars
 */
export class CameraDirector {
  constructor(camera, physics) {
    this.camera = camera;
    this.physics = physics;

    this.yaw = 0;
    this.pitch = 0.22;
    this.freeYawOffset = 0;
    this.shoulderSign = 1;

    this.baseFov = 68;
    this.currentFov = 68;
    this.trauma = 0;
    this.shakeTime = 0;
    this.recoilPitch = 0;
    this.recoilYaw = 0;

    // Critically damped state channels
    this._dist = 3.25;
    this._distVel = 0;
    this._shX = 0.62;
    this._shXVel = 0;
    this._shY = 1.52;
    this._shYVel = 0;
    this._fovVel = 0;
    this._landDip = 0;
    this._landDipVel = 0;
    this._lookAheadX = 0;
    this._lookAheadZ = 0;

    this.currentPos = new THREE.Vector3(0, 3.5, 4);
    this.currentTarget = new THREE.Vector3(0, 1.5, 0);
    this.playerOpacity = 1.0;
    this.letterbox = 0.0;

    // Cinematic shot sequence state
    this.cinematic = null;

    this.reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this._rayOrig = { x: 0, y: 0, z: 0 };
    this._rayDir = { x: 0, y: 0, z: 0 };
    this._camDir = new THREE.Vector3();
    this._anchorPos = new THREE.Vector3();
    this._lookPos = new THREE.Vector3();
  }

  swapShoulder() {
    this.shoulderSign *= -1;
  }

  addRecoil(pitchDeg, yawDeg) {
    this.recoilPitch += (pitchDeg * Math.PI) / 180;
    this.recoilYaw += (yawDeg * Math.PI) / 180;
  }

  addShake(amount) {
    if (this.reducedMotion) return;
    this.trauma = Math.min(1.0, this.trauma + amount * 2.2);
  }

  addLandingDip(impactSpeed) {
    if (this.reducedMotion) return;
    this._landDipVel -= Math.min(4.2, Math.max(0.8, impactSpeed * 0.25));
  }

  playSequence(shots, anchorGetter, onComplete = null) {
    this.cinematic = {
      shots,
      index: 0,
      elapsed: 0,
      anchorGetter,
      onComplete,
    };
  }

  stopSequence() {
    this.cinematic = null;
    this.letterbox = 0;
  }

  update(dt, inputData, playerPos, opts = {}) {
    const {
      presetName = 'Idle',
      adsZoom = 1.55,
      playerVel = null,
      settings = null,
    } = opts;

    // 1. Keyframed cinematic shot player
    if (this.cinematic) {
      const seq = this.cinematic;
      const shot = seq.shots[seq.index];
      if (!shot) {
        const done = seq.onComplete;
        this.cinematic = null;
        this.letterbox = 0;
        done?.();
      } else {
        seq.elapsed += dt;
        const t = Math.min(1, seq.elapsed / shot.duration);
        const smooth = t * t * (3 - 2 * t);
        const anchor = seq.anchorGetter ? seq.anchorGetter() : playerPos;

        const ox = THREE.MathUtils.lerp(shot.offsetStart[0], shot.offsetEnd[0], smooth);
        const oy = THREE.MathUtils.lerp(shot.offsetStart[1], shot.offsetEnd[1], smooth);
        const oz = THREE.MathUtils.lerp(shot.offsetStart[2], shot.offsetEnd[2], smooth);

        const lx = THREE.MathUtils.lerp(shot.lookOffsetStart[0], shot.lookOffsetEnd[0], smooth);
        const ly = THREE.MathUtils.lerp(shot.lookOffsetStart[1], shot.lookOffsetEnd[1], smooth);
        const lz = THREE.MathUtils.lerp(shot.lookOffsetStart[2], shot.lookOffsetEnd[2], smooth);

        this.currentPos.set(anchor.x + ox, anchor.y + oy, anchor.z + oz);
        this.currentTarget.set(anchor.x + lx, anchor.y + ly, anchor.z + lz);
        this.camera.position.copy(this.currentPos);
        this.camera.lookAt(this.currentTarget);

        this.currentFov = THREE.MathUtils.lerp(this.currentFov, shot.fov || 62, 1 - Math.exp(-8 * dt));
        if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
          this.camera.fov = this.currentFov;
          this.camera.updateProjectionMatrix();
        }
        this.letterbox = THREE.MathUtils.lerp(this.letterbox, 1.0, 1 - Math.exp(-10 * dt));
        this.playerOpacity = 1.0;

        if (t >= 1) {
          seq.index++;
          seq.elapsed = 0;
          if (seq.index >= seq.shots.length) {
            const done = seq.onComplete;
            this.cinematic = null;
            done?.();
          }
        }
        return;
      }
    }

    this.letterbox = THREE.MathUtils.lerp(this.letterbox, 0.0, 1 - Math.exp(-10 * dt));

    const preset = CAMERA_PRESETS[presetName] || CAMERA_PRESETS.Idle;
    const baseFov = settings?.fov || this.baseFov;

    if (inputData.freeLook) {
      this.freeYawOffset -= inputData.lookX;
    } else {
      this.yaw -= inputData.lookX;
      this.freeYawOffset = THREE.MathUtils.lerp(this.freeYawOffset, 0, 1 - Math.exp(-14 * dt));
    }

    this.pitch = THREE.MathUtils.clamp(this.pitch + inputData.lookY, preset.pitchMin, preset.pitchMax);

    // Decay recoil
    this.recoilPitch *= Math.exp(-11 * dt);
    this.recoilYaw *= Math.exp(-11 * dt);

    const effYaw = this.yaw + this.freeYawOffset + this.recoilYaw;
    const effPitch = THREE.MathUtils.clamp(this.pitch - this.recoilPitch, -0.7, 1.35);

    // Critically damped spring solver for preset transitions
    const stiff = preset.stiffness || 140;
    [this._dist, this._distVel] = smoothDamp(this._dist, this._distVel, preset.dist, stiff, dt);
    [this._shX, this._shXVel] = smoothDamp(
      this._shX,
      this._shXVel,
      this.shoulderSign * preset.shoulderX,
      stiff,
      dt
    );
    [this._shY, this._shYVel] = smoothDamp(this._shY, this._shYVel, preset.shoulderY, stiff, dt);

    // Landing dip spring
    [this._landDip, this._landDipVel] = smoothDamp(this._landDip, this._landDipVel, 0, 180, dt);
    this._landDip = THREE.MathUtils.clamp(this._landDip, -0.35, 0.18);

    // Sprint / Velocity look-ahead
    const targetLaX = playerVel ? THREE.MathUtils.clamp(playerVel.x * 0.06 * preset.lookAhead, -0.8, 0.8) : 0;
    const targetLaZ = playerVel ? THREE.MathUtils.clamp(playerVel.z * 0.06 * preset.lookAhead, -0.8, 0.8) : 0;
    this._lookAheadX = THREE.MathUtils.lerp(this._lookAheadX, targetLaX, 1 - Math.exp(-6 * dt));
    this._lookAheadZ = THREE.MathUtils.lerp(this._lookAheadZ, targetLaZ, 1 - Math.exp(-6 * dt));

    const cosP = Math.cos(effPitch);
    const sinP = Math.sin(effPitch);
    const rx = Math.cos(effYaw);
    const rz = -Math.sin(effYaw);
    const bx = Math.sin(effYaw) * cosP;
    const by = sinP;
    const bz = Math.cos(effYaw) * cosP;

    const headX = playerPos.x + this._lookAheadX + rx * this._shX;
    const headY = playerPos.y + this._shY + this._landDip;
    const headZ = playerPos.z + this._lookAheadZ + rz * this._shX;

    let desiredX = headX + bx * this._dist;
    let desiredY = headY + 0.28 + by * this._dist;
    let desiredZ = headZ + bz * this._dist;

    // Wall collision push-in raycast (skip at high altitude above campus)
    let actualDist = this._dist;
    if (playerPos.y < 80) {
      const dx = desiredX - playerPos.x;
      const dy = desiredY - headY;
      const dz = desiredZ - playerPos.z;
      const rayLen = Math.hypot(dx, dy, dz);
      if (rayLen > 0.05) {
        this._rayOrig.x = playerPos.x;
        this._rayOrig.y = headY;
        this._rayOrig.z = playerPos.z;
        this._rayDir.x = dx / rayLen;
        this._rayDir.y = dy / rayLen;
        this._rayDir.z = dz / rayLen;

        const filter = packGroups(GROUPS.CAMERA_BLOCK, GROUPS.WORLD | GROUPS.CAMERA_BLOCK);
        const hit = this.physics.castRay(this._rayOrig, this._rayDir, rayLen, filter);
        if (hit && hit.toi < rayLen) {
          const clamped = Math.max(0.38, hit.toi - 0.22);
          actualDist = clamped;
          const ratio = clamped / rayLen;
          desiredX = playerPos.x + dx * ratio;
          desiredY = headY + dy * ratio;
          desiredZ = playerPos.z + dz * ratio;
        }
      }
    }

    // Fade character smoothly when camera pushes closer than 0.8m
    this.playerOpacity = actualDist < 0.8 ? THREE.MathUtils.clamp((actualDist - 0.35) / 0.45, 0.15, 1.0) : 1.0;

    const posAlpha = 1 - Math.exp(-20 * dt);
    this.currentPos.lerp({ x: desiredX, y: desiredY, z: desiredZ }, posAlpha);
    this.currentTarget.set(
      headX - Math.sin(effYaw) * cosP * 14,
      headY - sinP * 14,
      headZ - Math.cos(effYaw) * cosP * 14
    );

    this.camera.position.copy(this.currentPos);

    // Trauma-squared Perlin-like procedural camera shake
    if (this.trauma > 0.002 && !this.reducedMotion) {
      this.shakeTime += dt * 28;
      const s = this.trauma * this.trauma * 0.24;
      const nx = Math.sin(this.shakeTime * 1.7) + 0.5 * Math.cos(this.shakeTime * 3.1);
      const ny = Math.cos(this.shakeTime * 2.3) + 0.5 * Math.sin(this.shakeTime * 4.1);
      this.camera.position.x += nx * s;
      this.camera.position.y += ny * s;
      this.trauma = Math.max(0, this.trauma - dt * 1.85);
    } else {
      this.trauma = 0;
    }

    this.camera.lookAt(this.currentTarget);

    // FOV preset target + ADS override
    let targetFov = presetName === 'Idle' ? baseFov : preset.fov;
    if (presetName === 'ADS') targetFov = baseFov / (adsZoom || 1.55);
    else if (presetName === 'Sprint') targetFov = baseFov + 7;

    [this.currentFov, this._fovVel] = smoothDamp(this.currentFov, this._fovVel, targetFov, 110, dt);
    if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }
  }

  getAimRay(outOrigin, outDir) {
    outOrigin.copy(this.camera.position);
    this.camera.getWorldDirection(this._camDir);
    outDir.copy(this._camDir).normalize();
  }
}
