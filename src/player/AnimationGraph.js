import * as THREE from 'three';

export const EMOTE_LIST = [
  { id: 'salute', label: 'Clinical Salute' },
  { id: 'wave', label: 'Recruiter Wave' },
  { id: 'scan', label: 'Tablet Scan' },
  { id: 'victory', label: 'Clean Sweep' },
  { id: 'ready', label: 'Weapon Inspect' },
  { id: 'cheer', label: 'Trial Lock' },
];

/**
 * Layered Procedural Animation Graph for Dr. Akki:
 * Layer 0: Base locomotion / skydiving / parachute / slide / vault / prone / lobby idle
 * Layer 1: Turn & acceleration lean + spine/head aim offset
 * Layer 2: Upper-body action masks (fire kick, reload, melee, hit flinch, emote)
 * Layer 3: Ground foot IK & pelvis drop
 */
export class AnimationGraph {
  constructor() {
    this.pose = {
      bodyY: 0,
      pelvisPitch: 0,
      pelvisRoll: 0,
      torsoPitch: 0,
      torsoYaw: 0,
      headPitch: 0,
      headYaw: 0,
      lArmX: -0.25,
      lArmY: 0,
      lArmZ: 0.14,
      lForearmX: -0.45,
      rArmX: -0.45,
      rArmY: 0,
      rArmZ: -0.12,
      rForearmX: -0.55,
      lLegX: 0,
      lLegZ: 0.04,
      lKneeX: 0.06,
      rLegX: 0,
      rLegZ: -0.04,
      rKneeX: 0.06,
      weaponKickZ: 0,
      weaponKickPitch: 0,
    };
  }

  evaluate(dt, elapsed, ctx) {
    const p = this.pose;
    const {
      mode = 'ground', // 'lobby' | 'freefall' | 'parachute' | 'slide' | 'vault' | 'prone' | 'crouch' | 'ground' | 'vehicle'
      speedRatio = 0,
      walkPhase = 0,
      isAiming = false,
      isFiring = false,
      aimPitch = 0,
      turnLean = 0,
      diveFactor = 0,
      chuteSwing = 0,
      meleeAmt = 0,
      fireImpulse = 0,
      reloadProgress = 0,
      flinchPitch = 0,
      flinchRoll = 0,
      fidgetId = null,
      fidgetT = 0,
      emoteId = null,
      emoteT = 0,
      footDeltaL = 0,
      footDeltaR = 0,
    } = ctx;

    const blend = Math.min(1, speedRatio);
    const breath = Math.sin(elapsed * 2.1);

    // Defaults
    let bodyY = breath * 0.012 * (1 - blend);
    let pelvisPitch = 0;
    let pelvisRoll = THREE.MathUtils.clamp(turnLean * 0.18, -0.22, 0.22);
    let torsoPitch = 0;
    let torsoYaw = 0;
    let headPitch = 0;
    let headYaw = 0;

    let lArmX = -0.25 + breath * 0.02;
    let lArmY = 0.08;
    let lArmZ = 0.12;
    let lForearmX = -0.55;

    let rArmX = -0.45;
    let rArmY = -0.08;
    let rArmZ = -0.1;
    let rForearmX = -0.55;

    let lLegX = 0;
    let lLegZ = 0.03;
    let lKneeX = 0.06;
    let rLegX = 0;
    let rLegZ = -0.03;
    let rKneeX = 0.06;

    if (mode === 'lobby') {
      // Confident BGMI-style low-ready stance
      pelvisPitch = 0.02;
      torsoYaw = -0.18;
      headYaw = 0.18;
      rArmX = -0.62;
      rArmY = 0.15;
      rForearmX = -0.78;
      lArmX = -0.48;
      lArmY = -0.22;
      lForearmX = -0.82;
      lLegX = -0.14;
      lLegZ = 0.08;
      rLegX = 0.12;
      rLegZ = -0.08;
      lKneeX = 0.14;
      rKneeX = 0.12;

      if (fidgetId === 'visor' && fidgetT > 0) {
        const w = Math.sin(fidgetT * Math.PI);
        lArmX = THREE.MathUtils.lerp(lArmX, -1.85, w);
        lForearmX = THREE.MathUtils.lerp(lForearmX, -1.25, w);
        headYaw = THREE.MathUtils.lerp(headYaw, 0.28, w);
      } else if (fidgetId === 'tablet' && fidgetT > 0) {
        const w = Math.sin(fidgetT * Math.PI);
        lArmX = THREE.MathUtils.lerp(lArmX, -1.15, w);
        lArmY = THREE.MathUtils.lerp(lArmY, -0.42, w);
        headPitch = THREE.MathUtils.lerp(0, 0.35, w);
      } else if (fidgetId === 'inspect' && fidgetT > 0) {
        const w = Math.sin(fidgetT * Math.PI);
        rArmX = THREE.MathUtils.lerp(rArmX, -1.1, w);
        rArmY = THREE.MathUtils.lerp(rArmY, 0.45, w);
        headYaw = THREE.MathUtils.lerp(headYaw, -0.25, w);
      }
    } else if (mode === 'freefall') {
      // Belly-flat spread-eagle -> head-down dive
      pelvisPitch = THREE.MathUtils.lerp(1.38, 2.35, diveFactor);
      headPitch = -0.75;
      const flutter = Math.sin(elapsed * 20) * 0.08;
      lArmX = -0.5 + flutter;
      lArmZ = 1.05 - diveFactor * 0.7;
      rArmX = -0.5 - flutter;
      rArmZ = -1.05 + diveFactor * 0.7;
      lForearmX = -0.35;
      rForearmX = -0.35;
      lLegX = 0.25 + flutter * 0.7;
      rLegX = 0.25 - flutter * 0.7;
      lLegZ = 0.28 - diveFactor * 0.15;
      rLegZ = -0.28 + diveFactor * 0.15;
      lKneeX = 0.35;
      rKneeX = 0.35;
    } else if (mode === 'parachute') {
      pelvisPitch = chuteSwing * 0.22;
      lArmX = -2.45;
      rArmX = -2.45;
      lArmZ = 0.35;
      rArmZ = -0.35;
      lForearmX = -0.45;
      rForearmX = -0.45;
      lLegX = -0.32 + Math.sin(elapsed * 2.5) * 0.06;
      rLegX = -0.22 - Math.sin(elapsed * 2.5) * 0.06;
      lKneeX = 0.55;
      rKneeX = 0.45;
    } else if (mode === 'slide') {
      bodyY = -0.66;
      pelvisPitch = -0.72;
      pelvisRoll = 0.12;
      lLegX = -0.95;
      lKneeX = 0.15;
      rLegX = -0.35;
      rKneeX = 1.45;
      lArmX = 0.35;
      lArmZ = 0.45;
      rArmX = -1.05;
    } else if (mode === 'vault') {
      bodyY = 0.12;
      pelvisPitch = 0.42;
      lLegX = -0.95;
      lKneeX = 1.25;
      rLegX = 0.45;
      rKneeX = 0.9;
      lArmX = -1.55;
      rArmX = -1.1;
    } else if (mode === 'prone') {
      bodyY = -1.18;
      pelvisPitch = 1.42;
      headPitch = -0.95;
      const crawl = Math.sin(walkPhase * 0.85) * 0.38 * blend;
      lArmX = -1.6 + crawl;
      rArmX = -1.4 - crawl;
      lForearmX = -0.8;
      rForearmX = -0.8;
      lLegX = -crawl * 0.6;
      rLegX = crawl * 0.6;
      lKneeX = 0.35;
      rKneeX = 0.35;
    } else if (mode === 'vehicle') {
      bodyY = -0.38;
      lLegX = -0.75;
      rLegX = -0.75;
      lKneeX = 0.95;
      rKneeX = 0.95;
      lArmX = -1.05;
      rArmX = -1.05;
      lForearmX = -0.45;
      rForearmX = -0.45;
    } else {
      // Ground locomotion (Idle / Walk / Sprint / Crouch)
      const isCrouch = mode === 'crouch';
      const crouchOffset = isCrouch ? -0.38 : 0;
      const stride = Math.sin(walkPhase);
      const strideCos = Math.cos(walkPhase);
      const amp = 0.62 * Math.min(speedRatio, 1.45);

      bodyY = crouchOffset + Math.abs(stride) * 0.055 * blend + breath * 0.012 * (1 - blend);
      torsoPitch = (isCrouch ? 0.22 : 0.06) + blend * 0.14;

      if (isCrouch) {
        lLegX = -0.68 + stride * amp * 0.65;
        rLegX = -0.68 - stride * amp * 0.65;
        lKneeX = 1.12 + Math.max(0, -strideCos) * 0.45 * blend;
        rKneeX = 1.12 + Math.max(0, strideCos) * 0.45 * blend;
      } else {
        lLegX = stride * amp;
        rLegX = -stride * amp;
        lKneeX = 0.08 + Math.max(0, -strideCos) * 0.72 * blend;
        rKneeX = 0.08 + Math.max(0, strideCos) * 0.72 * blend;
      }

      const armSwing = stride * 0.48 * Math.min(speedRatio, 1.4);
      if (isAiming || isFiring) {
        // Two-handed tactical aim + left hand reaching toward foregrip
        rArmX = -1.48 - aimPitch * 0.65;
        rArmY = 0.16;
        rForearmX = -0.32;
        lArmX = -1.32 - aimPitch * 0.65;
        lArmY = -0.52;
        lForearmX = -0.68;
        torsoPitch += aimPitch * 0.35;
        headPitch += aimPitch * 0.55;
      } else {
        lArmX = THREE.MathUtils.lerp(-0.22 + breath * 0.02, -0.35 - armSwing, blend);
        lForearmX = THREE.MathUtils.lerp(-0.48, -0.78, blend);
        rArmX = THREE.MathUtils.lerp(-0.52, -0.75 + armSwing * 0.35, blend);
        rArmY = THREE.MathUtils.lerp(0.1, 0.25, blend);
        rForearmX = THREE.MathUtils.lerp(-0.65, -0.82, blend);
      }

      // Layer 3: Ground Foot IK adjustment on slopes
      if (blend < 0.35 && !isCrouch) {
        const footDrop = Math.min(footDeltaL, footDeltaR);
        bodyY += THREE.MathUtils.clamp(footDrop, -0.18, 0.08);
        if (footDeltaL > 0.02) lKneeX += footDeltaL * 1.4;
        if (footDeltaR > 0.02) rKneeX += footDeltaR * 1.4;
      }
    }

    // Layer 2: Upper-body masks (Reload, Melee, Fire Kick, Hit Flinch, Emote)
    if (reloadProgress > 0) {
      const rw = Math.sin(reloadProgress * Math.PI);
      lArmX = THREE.MathUtils.lerp(lArmX, -1.25, rw);
      lArmY = THREE.MathUtils.lerp(lArmY, -0.58, rw);
      lForearmX = THREE.MathUtils.lerp(lForearmX, -1.15, rw);
      rArmX = THREE.MathUtils.lerp(rArmX, -0.95, rw * 0.6);
    }

    if (meleeAmt > 0) {
      const mw = Math.sin(meleeAmt * Math.PI);
      lArmX = -1.75 * mw;
      lForearmX = -0.2;
      torsoYaw += 0.45 * mw;
    }

    if (emoteId && emoteT > 0) {
      const ew = Math.sin(emoteT * Math.PI);
      if (emoteId === 'wave') {
        lArmX = -2.65 * ew;
        lArmZ = 0.45 + Math.sin(elapsed * 14) * 0.25;
        lForearmX = -0.45 + Math.sin(elapsed * 14) * 0.3;
      } else if (emoteId === 'salute') {
        rArmX = -2.15 * ew;
        rForearmX = -1.65 * ew;
      } else if (emoteId === 'victory' || emoteId === 'cheer') {
        lArmX = -2.75 * ew;
        rArmX = -2.75 * ew;
        lArmZ = 0.45;
        rArmZ = -0.45;
        bodyY += Math.abs(Math.sin(elapsed * 9)) * 0.14 * ew;
      } else if (emoteId === 'scan') {
        lArmX = -1.35 * ew;
        lArmY = -0.45;
        headPitch = 0.35 * ew;
      } else if (emoteId === 'ready') {
        rArmX = -1.35 * ew;
        rArmY = 0.45 * ew;
        headYaw = -0.25 * ew;
      }
    }

    // Hit Flinch
    torsoPitch += flinchPitch;
    pelvisRoll += flinchRoll;

    // Smooth pose integration
    const sm = 1 - Math.exp(-18 * dt);
    p.bodyY = THREE.MathUtils.lerp(p.bodyY, bodyY, sm);
    p.pelvisPitch = THREE.MathUtils.lerp(p.pelvisPitch, pelvisPitch, sm);
    p.pelvisRoll = THREE.MathUtils.lerp(p.pelvisRoll, pelvisRoll, sm);
    p.torsoPitch = THREE.MathUtils.lerp(p.torsoPitch, torsoPitch, sm);
    p.torsoYaw = THREE.MathUtils.lerp(p.torsoYaw, torsoYaw, sm);
    p.headPitch = THREE.MathUtils.lerp(p.headPitch, headPitch, sm);
    p.headYaw = THREE.MathUtils.lerp(p.headYaw, headYaw, sm);

    p.lArmX = THREE.MathUtils.lerp(p.lArmX, lArmX, sm);
    p.lArmY = THREE.MathUtils.lerp(p.lArmY, lArmY, sm);
    p.lArmZ = THREE.MathUtils.lerp(p.lArmZ, lArmZ, sm);
    p.lForearmX = THREE.MathUtils.lerp(p.lForearmX, lForearmX, sm);

    p.rArmX = THREE.MathUtils.lerp(p.rArmX, rArmX - fireImpulse * 0.16, sm);
    p.rArmY = THREE.MathUtils.lerp(p.rArmY, rArmY, sm);
    p.rArmZ = THREE.MathUtils.lerp(p.rArmZ, rArmZ, sm);
    p.rForearmX = THREE.MathUtils.lerp(p.rForearmX, rForearmX, sm);

    p.lLegX = THREE.MathUtils.lerp(p.lLegX, lLegX, sm);
    p.lLegZ = THREE.MathUtils.lerp(p.lLegZ, lLegZ, sm);
    p.lKneeX = THREE.MathUtils.lerp(p.lKneeX, lKneeX, sm);
    p.rLegX = THREE.MathUtils.lerp(p.rLegX, rLegX, sm);
    p.rLegZ = THREE.MathUtils.lerp(p.rLegZ, rLegZ, sm);
    p.rKneeX = THREE.MathUtils.lerp(p.rKneeX, rKneeX, sm);

    p.weaponKickZ = THREE.MathUtils.lerp(p.weaponKickZ, -fireImpulse * 0.055, sm);
    p.weaponKickPitch = THREE.MathUtils.lerp(p.weaponKickPitch, -fireImpulse * 0.14, sm);

    return p;
  }
}
