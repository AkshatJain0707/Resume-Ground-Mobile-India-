import * as THREE from 'three';
import { GROUPS, packGroups } from '../physics/Groups.js';
import { CAMERA_PRESETS } from './Camera.config.js';
import { Terrain } from '../world/Terrain.js';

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
    this._smoothYaw = 0;
    this._smoothPitch = 0.22;
    this._followPos = new THREE.Vector3(0, 2, 0);
    this._hasFollowInit = false;
    this.freeYawOffset = 0;
    this.shoulderSign = 1;
    this.viewModeIndex = 1; // 0: Close Tactical, 1: Standard TPP, 2: Wide Action
    this.zoomOffset = 0;
    this._camRoll = 0;
    this._breathTime = 0;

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
    this._occDist = 3.25;
    this._apexSh = 0;
    this._speedDolly = 0;
    this._fovKick = 0;
    this._rollKick = 0;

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
    this._cursorRaycaster = new THREE.Raycaster();
    this._cursorNdc = new THREE.Vector2();
    this._anchorPos = new THREE.Vector3();
    this._lookPos = new THREE.Vector3();
    this._desiredPos = new THREE.Vector3();
    this._desiredTarget = new THREE.Vector3();
  }

  swapShoulder() {
    this.shoulderSign *= -1;
  }

  cycleViewMode() {
    this.viewModeIndex = (this.viewModeIndex + 1) % 3;
    const names = ['Tactical Close', 'Standard TPP', 'Wide Action'];
    this.triggerTransitionPulse(5.5, 0.025);
    return names[this.viewModeIndex];
  }

  addFovKick(deg) {
    if (this.reducedMotion) return;
    this._fovKick = Math.min(8.0, this._fovKick + deg);
  }

  triggerTransitionPulse(fovBurst = 8.0, rollBurst = 0.025) {
    if (this.reducedMotion) return;
    this._fovKick = Math.min(12.0, this._fovKick + fovBurst);
    this._rollKick = rollBurst;
  }

  addHitConfirmPulse(isWeak = false) {
    if (this.reducedMotion) return;
    this._fovKick = Math.min(9.0, this._fovKick + (isWeak ? 1.8 : 0.7));
    if (isWeak) this.addShake(0.038);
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
      leanRoll = 0,
      boosting = false,
      vehicleSpeed = 0,
      vehicleKind = 'bike',
      airborne = false,
      chaseYaw = null,
      walkPhase = 0,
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
    const sensScale = presetName === 'ADS' ? 0.52 : presetName === 'Vehicle' ? 1.15 : 1.04;
    const lx = inputData.lookX * sensScale;
    const ly = inputData.lookY * sensScale;

    if (inputData.freeLook) {
      this.freeYawOffset -= lx;
    } else {
      this.yaw -= lx;
      this.freeYawOffset = THREE.MathUtils.lerp(this.freeYawOffset, 0, 1 - Math.exp(-16 * dt));
      // Smooth dynamic chase follow when riding Cyber-Moto X9 through turns
      if (presetName === 'Vehicle' && chaseYaw !== null && Math.abs(vehicleSpeed) > 6 && Math.abs(lx) < 0.001) {
        let cDiff = chaseYaw - this.yaw;
        while (cDiff > Math.PI) cDiff -= Math.PI * 2;
        while (cDiff < -Math.PI) cDiff += Math.PI * 2;
        this.yaw += cDiff * 2.25 * dt;
      }
    }

    this.pitch = THREE.MathUtils.clamp(this.pitch + ly, preset.pitchMin, preset.pitchMax);
    if (inputData.wheel) {
      this.zoomOffset = THREE.MathUtils.clamp(this.zoomOffset + inputData.wheel * 0.004, -0.75, 2.2);
    }

    // Ultra-low-latency exponential mouse smoothing eliminates 125Hz mouse stepping on high-refresh monitors
    const lookSmooth = 1 - Math.exp(-75 * dt);
    this._smoothYaw = THREE.MathUtils.lerp(this._smoothYaw, this.yaw, lookSmooth);
    this._smoothPitch = THREE.MathUtils.lerp(this._smoothPitch, this.pitch, lookSmooth);

    // Decay recoil
    this.recoilPitch *= Math.exp(-11 * dt);
    this.recoilYaw *= Math.exp(-11 * dt);

    const effYaw = this._smoothYaw + this.freeYawOffset + this.recoilYaw;
    const effPitch = THREE.MathUtils.clamp(this._smoothPitch - this.recoilPitch, -0.7, 1.35);

    if (!this._hasFollowInit) {
      this._followPos.copy(playerPos);
      this._hasFollowInit = true;
    } else {
      const hSmooth = 1 - Math.exp(-72 * dt);
      const vSmooth = 1 - Math.exp(-40 * dt);
      this._followPos.x = THREE.MathUtils.lerp(this._followPos.x, playerPos.x, hSmooth);
      this._followPos.y = THREE.MathUtils.lerp(this._followPos.y, playerPos.y, vSmooth);
      this._followPos.z = THREE.MathUtils.lerp(this._followPos.z, playerPos.z, hSmooth);
    }

    // Dynamic speed dolly-back & cornering apex lead
    const horizSpeed = playerVel ? Math.hypot(playerVel.x, playerVel.z) : Math.abs(vehicleSpeed);
    const isCar = vehicleKind === 'car';
    const targetDolly =
      presetName === 'Vehicle'
        ? THREE.MathUtils.clamp((horizSpeed - 8) * (isCar ? 0.055 : 0.045) + (boosting ? 0.65 : 0) + (airborne ? 0.42 : 0), -0.2, isCar ? 1.95 : 1.45)
        : presetName === 'Sprint' || presetName === 'Slide'
          ? THREE.MathUtils.clamp((horizSpeed - 6) * 0.065 + (airborne ? 0.3 : 0), 0, 0.72)
          : airborne
            ? 0.28
            : 0;
    this._speedDolly = THREE.MathUtils.lerp(this._speedDolly, targetDolly, 1 - Math.exp(-7.5 * dt));

    const targetApex = THREE.MathUtils.clamp(-leanRoll * 0.36, -0.52, 0.52);
    this._apexSh = THREE.MathUtils.lerp(this._apexSh, targetApex, 1 - Math.exp(-8.5 * dt));

    // View mode distance & shoulder offsets + mouse-wheel zoom + speed dolly
    const modeDistDelta = this.viewModeIndex === 0 ? -0.65 : this.viewModeIndex === 2 ? 1.25 : 0;
    const modeShDelta = this.viewModeIndex === 0 ? -0.08 : this.viewModeIndex === 2 ? 0.14 : 0;
    const allowZoom = presetName !== 'ADS' && presetName !== 'Aircraft';
    const carDistBoost = presetName === 'Vehicle' && isCar ? 0.92 : 0;
    const carHeightBoost = presetName === 'Vehicle' && isCar ? 0.16 : 0;
    const targetDist = Math.max(1.4, preset.dist + carDistBoost + (allowZoom ? this.zoomOffset + modeDistDelta : 0) + this._speedDolly);
    const targetShX = this.shoulderSign * (preset.shoulderX > 0 ? preset.shoulderX + modeShDelta : 0) + this._apexSh;

    // Critically damped spring solver for preset transitions
    const stiff = preset.stiffness || 140;
    [this._dist, this._distVel] = smoothDamp(this._dist, this._distVel, targetDist, stiff, dt);
    [this._shX, this._shXVel] = smoothDamp(
      this._shX,
      this._shXVel,
      targetShX,
      stiff,
      dt
    );
    [this._shY, this._shYVel] = smoothDamp(this._shY, this._shYVel, preset.shoulderY + carHeightBoost, stiff, dt);

    // Landing dip spring
    [this._landDip, this._landDipVel] = smoothDamp(this._landDip, this._landDipVel, 0, 180, dt);
    this._landDip = THREE.MathUtils.clamp(this._landDip, -0.35, 0.18);

    // Sprint / Velocity look-ahead
    const targetLaX = playerVel ? THREE.MathUtils.clamp(playerVel.x * 0.032 * preset.lookAhead, -0.35, 0.35) : 0;
    const targetLaZ = playerVel ? THREE.MathUtils.clamp(playerVel.z * 0.032 * preset.lookAhead, -0.35, 0.35) : 0;
    this._lookAheadX = THREE.MathUtils.lerp(this._lookAheadX, targetLaX, 1 - Math.exp(-12 * dt));
    this._lookAheadZ = THREE.MathUtils.lerp(this._lookAheadZ, targetLaZ, 1 - Math.exp(-12 * dt));

    const cosP = Math.cos(effPitch);
    const sinP = Math.sin(effPitch);
    const rx = Math.cos(effYaw);
    const rz = -Math.sin(effYaw);
    const bx = Math.sin(effYaw) * cosP;
    const by = sinP;
    const bz = Math.cos(effYaw) * cosP;

    const spineX = this._followPos.x;
    const spineY = this._followPos.y + Math.min(this._shY, 1.52);
    const spineZ = this._followPos.z;

    let headX = this._followPos.x + this._lookAheadX + rx * this._shX;
    let headY = this._followPos.y + this._shY + this._landDip;
    let headZ = this._followPos.z + this._lookAheadZ + rz * this._shX;

    // Two-stage anti-occlusion rig: first verify spine->shoulder anchor isn't clipped inside a wall,
    // then cast a multi-probe ray fan along shoulder->eye with instant inward pull-in + floor clamp!
    const camFilter = packGroups(GROUPS.CAMERA_BLOCK, GROUPS.WORLD | GROUPS.PROP | GROUPS.CAMERA_BLOCK);
    let wallBlocked = false;
    if (this._followPos.y < 80) {
      const sx = headX - spineX;
      const sy = headY - spineY;
      const sz = headZ - spineZ;
      const sLen = Math.hypot(sx, sy, sz);
      if (sLen > 0.08) {
        this._rayOrig.x = spineX;
        this._rayOrig.y = spineY;
        this._rayOrig.z = spineZ;
        this._rayDir.x = sx / sLen;
        this._rayDir.y = sy / sLen;
        this._rayDir.z = sz / sLen;
        const sHit = this.physics.castRay(this._rayOrig, this._rayDir, sLen, camFilter);
        if (sHit && sHit.toi > 0.02 && sHit.toi < sLen) {
          const safeRatio = Math.max(0.15, (sHit.toi - 0.16) / sLen);
          headX = spineX + sx * safeRatio;
          headY = spineY + sy * safeRatio;
          headZ = spineZ + sz * safeRatio;
          wallBlocked = true;
        }
      }
    }

    let desiredDist = this._dist;
    if (this._followPos.y < 80) {
      const targetEyeX = headX + bx * this._dist;
      const targetEyeY = headY + 0.28 + by * this._dist;
      const targetEyeZ = headZ + bz * this._dist;
      const dx = targetEyeX - headX;
      const dy = targetEyeY - headY;
      const dz = targetEyeZ - headZ;
      const rayLen = Math.hypot(dx, dy, dz);
      if (rayLen > 0.08) {
        this._rayDir.x = dx / rayLen;
        this._rayDir.y = dy / rayLen;
        this._rayDir.z = dz / rayLen;

        let minHitDist = rayLen;
        // Center + left/right lateral micro-probes keep wall corners from clipping the near plane
        const offsets = [
          [0, 0, 0],
          [rx * 0.24, 0.06, rz * 0.24],
          [-rx * 0.24, 0.06, -rz * 0.24],
        ];
        for (let i = 0; i < offsets.length; i++) {
          this._rayOrig.x = headX + offsets[i][0];
          this._rayOrig.y = headY + offsets[i][1];
          this._rayOrig.z = headZ + offsets[i][2];
          const hit = this.physics.castRay(this._rayOrig, this._rayDir, rayLen, camFilter);
          if (hit && hit.toi > 0.02 && hit.toi < minHitDist) {
            minHitDist = hit.toi;
          }
        }
        if (minHitDist < rayLen) {
          desiredDist = Math.max(0.46, minHitDist - 0.26);
          wallBlocked = true;
        }
      }
    }

    // Asymmetric occlusion damping: snap inward immediately on wall contact, ease outward smoothly!
    const distRate = desiredDist < this._occDist ? 55 : 9.5;
    this._occDist = THREE.MathUtils.lerp(this._occDist, desiredDist, 1 - Math.exp(-distRate * dt));
    const actualDist = this._occDist;

    // Tight-space upward escape lift so player/bike stays clearly visible over shoulder near walls
    const tightLiftY = actualDist < 1.55 ? (1.55 - actualDist) * 0.42 : 0;

    let desiredX = headX + bx * actualDist;
    let desiredY = headY + 0.28 + tightLiftY + by * actualDist;
    let desiredZ = headZ + bz * actualDist;

    // Hard terrain floor guard so hills/slopes never bury the camera underground
    if (this._followPos.y < 80) {
      const groundFloor = Terrain.getHeightAt(desiredX, desiredZ) + 0.46;
      if (desiredY < groundFloor) desiredY = groundFloor;
    }

    // Keep player silhouette clearly visible (minimum 0.55 opacity) even in ultra-tight corners
    this.playerOpacity = actualDist < 0.72 ? THREE.MathUtils.clamp(0.55 + (actualDist - 0.45) * 1.6, 0.55, 1.0) : 1.0;

    const posAlpha = wallBlocked ? 1 - Math.exp(-68 * dt) : 1 - Math.exp(-56 * dt);
    this._desiredPos.set(desiredX, desiredY, desiredZ);
    this.currentPos.lerp(this._desiredPos, posAlpha);
    const tgtAlpha = 1 - Math.exp(-64 * dt);
    this._desiredTarget.set(
      headX - Math.sin(effYaw) * cosP * 14,
      headY + tightLiftY * 0.35 - sinP * 14,
      headZ - Math.cos(effYaw) * cosP * 14
    );
    this.currentTarget.lerp(this._desiredTarget, tgtAlpha);

    this.camera.position.copy(this.currentPos);

    // Subtle high-frequency engine/boost rumble + trauma shake
    if (boosting && !this.reducedMotion) {
      this.shakeTime += dt * 42;
      this.camera.position.x += Math.sin(this.shakeTime * 2.1) * 0.012;
      this.camera.position.y += Math.cos(this.shakeTime * 2.9) * 0.012;
    }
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

    this._breathTime += dt;
    const sprintBobAmt = !this.reducedMotion && presetName === 'Sprint' ? 0.032 : 0;
    const strideBobY = Math.sin(walkPhase * 2) * sprintBobAmt;
    const strideBobX = Math.cos(walkPhase) * sprintBobAmt * 0.65;
    const breathX = (!this.reducedMotion ? Math.sin(this._breathTime * 1.45) * 0.011 : 0) + strideBobX;
    const breathY = (!this.reducedMotion ? Math.cos(this._breathTime * 2.1) * 0.009 : 0) + strideBobY;

    this.camera.lookAt(this.currentTarget.x + breathX, this.currentTarget.y + breathY, this.currentTarget.z);

    // Dynamic cornering banking roll (punchier on bike turns & high-speed drift, balanced on strafe)
    const maxRoll = presetName === 'Vehicle' ? 0.105 : 0.055;
    const rollGain = presetName === 'Vehicle' ? 0.068 : 0.038;
    this._rollKick *= Math.exp(-9 * dt);
    const targetRoll = !this.reducedMotion
      ? THREE.MathUtils.clamp(leanRoll * rollGain + this._rollKick, -maxRoll, maxRoll)
      : 0;
    this._camRoll = THREE.MathUtils.lerp(this._camRoll, targetRoll, 1 - Math.exp(-11 * dt));
    if (Math.abs(this._camRoll) > 0.0005) {
      this.camera.rotateZ(this._camRoll);
    }

    this._fovKick *= Math.exp(-14 * dt);

    // FOV preset target + ADS override + dynamic bike/supercar/sprint/airborne speed warp + gunfire/transition FOV kick
    let targetFov = presetName === 'Idle' ? baseFov : preset.fov;
    if (presetName === 'ADS') targetFov = baseFov / (adsZoom || 1.55);
    else if (presetName === 'Sprint') targetFov = baseFov + 11.5;
    else if (presetName === 'Slide') targetFov = baseFov + 14.5;
    else if (presetName === 'Vehicle') {
      const speedFov = THREE.MathUtils.clamp(horizSpeed * (isCar ? 0.56 : 0.52), 5.0, isCar ? 22.0 : 18.0) + (boosting ? 4.8 : 0);
      targetFov = baseFov + speedFov;
    }
    if (airborne && presetName !== 'ADS') targetFov += 4.2;
    targetFov += this._fovKick;

    [this.currentFov, this._fovVel] = smoothDamp(this.currentFov, this._fovVel, targetFov, 150, dt);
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

  getCursorAimRay(ndcX, ndcY, outOrigin, outDir) {
    if (Math.abs(ndcX) < 0.0001 && Math.abs(ndcY) < 0.0001) {
      this.getAimRay(outOrigin, outDir);
      return;
    }
    this._cursorNdc.set(ndcX, ndcY);
    this._cursorRaycaster.setFromCamera(this._cursorNdc, this.camera);
    outOrigin.copy(this._cursorRaycaster.ray.origin);
    outDir.copy(this._cursorRaycaster.ray.direction).normalize();
  }
}
