import * as THREE from 'three';

export const EMOTE_LIST = [
  { id: 'bhangra', label: 'Bhangra' },
  { id: 'bharatnatyam', label: 'Bharatanatyam' },
  { id: 'garba', label: 'Garba' },
  { id: 'backflip', label: 'Backflip' },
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
    this._smoothBlend = 0;
    this._smoothAir = 0;
    this.pose = {
      bodyY: 0,
      pelvisPitch: 0,
      pelvisYaw: 0,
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
      localMoveX = 0,
      localMoveZ = 0,
      isAirborne = false,
      vertVel = 0,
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
      doubleJumpT = 0,
      landSquash = 0,
      vehicleKind = 'bike',
    } = ctx;

    const targetBlend = Math.min(1, speedRatio);
    const activeTarget = speedRatio > 0.12 ? Math.max(0.45, targetBlend) : targetBlend;
    const blendRate = activeTarget > this._smoothBlend ? 30 : 16;
    this._smoothBlend = THREE.MathUtils.lerp(this._smoothBlend, activeTarget, 1 - Math.exp(-blendRate * dt));
    this._smoothAir = THREE.MathUtils.lerp(this._smoothAir, isAirborne ? 1 : 0, 1 - Math.exp(-14 * dt));
    const blend = this._smoothBlend;
    const breath = Math.sin(elapsed * 2.1);

    // Defaults
    let bodyY = breath * 0.012 * (1 - blend);
    let pelvisPitch = 0;
    let pelvisYaw = 0;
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
      // Dynamic confident BGMI low-ready idle with subtle weight shift & breathing
      const sway = Math.sin(elapsed * 1.15);
      bodyY = breath * 0.014;
      pelvisPitch = 0.02;
      pelvisRoll = sway * 0.025;
      torsoYaw = -0.18 + sway * 0.04;
      headYaw = 0.18 - sway * 0.03;
      headPitch = Math.sin(elapsed * 0.85) * 0.03;
      rArmX = -0.58 + breath * 0.025;
      rArmY = 0.14;
      rForearmX = -0.78;
      lArmX = -0.48 + breath * 0.02;
      lArmY = -0.26;
      lForearmX = -0.82;
      lLegX = -0.14;
      lLegZ = 0.09;
      rLegX = 0.12;
      rLegZ = -0.09;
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
      // Positioned cleanly ABOVE terrain (pelvis at 0.84 - 0.64 = +0.20m) so character & rifle are 100% visible!
      bodyY = -0.64;
      pelvisPitch = 1.38;
      headPitch = -0.88;
      const crawl = Math.sin(walkPhase * 0.85) * 0.36 * blend;
      if (isAiming || isFiring) {
        torsoPitch = -0.14 + aimPitch * 0.28;
        headPitch = -0.82 - aimPitch * 0.35;
        lArmX = -1.48;
        rArmX = -1.42;
        lArmY = -0.42;
        rArmY = 0.08;
        lForearmX = -0.88;
        rForearmX = -0.88;
      } else {
        lArmX = -1.5 + crawl;
        rArmX = -1.35 - crawl;
        lForearmX = -0.78;
        rForearmX = -0.78;
      }
      lLegX = -crawl * 0.55;
      rLegX = crawl * 0.55;
      lKneeX = 0.28;
      rKneeX = 0.28;
    } else if (mode === 'pillion') {
      if (vehicleKind === 'car') {
        // Supercar Co-Pilot Racing Bucket Seat Pose
        bodyY = -0.34;
        pelvisPitch = -0.14;
        pelvisRoll = THREE.MathUtils.clamp(-turnLean * 0.14, -0.1, 0.1);
        torsoPitch = -0.04;
        headPitch = 0.02;
        headYaw = Math.sin(elapsed * 0.7) * 0.16;
        lLegX = -1.26;
        rLegX = -1.26;
        lLegZ = 0.08;
        rLegZ = -0.08;
        lKneeX = 0.96;
        rKneeX = 0.96;
        lArmX = -0.72;
        rArmX = -0.72;
        lArmY = -0.12;
        rArmY = 0.12;
        lArmZ = 0.14;
        rArmZ = -0.14;
        lForearmX = -0.68;
        rForearmX = -0.68;
      } else {
        // Pillion Passenger seated directly behind driver gripping hips/tail-bars and leaning smoothly into turns
        bodyY = -0.4;
        pelvisPitch = 0.06;
        pelvisRoll = THREE.MathUtils.clamp(turnLean * 0.38, -0.28, 0.28);
        torsoPitch = 0.24;
        headPitch = -0.16;
        headYaw = Math.sin(elapsed * 0.8) * 0.14;
        lLegX = -0.94;
        rLegX = -0.94;
        lLegZ = 0.26;
        rLegZ = -0.26;
        lKneeX = 1.38;
        rKneeX = 1.38;
        lArmX = -0.84;
        rArmX = -0.84;
        lArmY = -0.28;
        rArmY = 0.28;
        lArmZ = 0.12;
        rArmZ = -0.12;
        lForearmX = -0.58;
        rForearmX = -0.58;
      }
    } else if (mode === 'vehicle') {
      if (vehicleKind === 'car') {
        // Supercar Cockpit Bucket-Seat Driving Pose with interactive wheel-turn arms
        bodyY = -0.34;
        pelvisPitch = -0.14;
        pelvisRoll = THREE.MathUtils.clamp(-turnLean * 0.14, -0.1, 0.1);
        torsoPitch = -0.05;
        headPitch = 0.02;
        headYaw = THREE.MathUtils.clamp(-turnLean * 0.22, -0.28, 0.28);
        lLegX = -1.28;
        rLegX = -1.28;
        lLegZ = 0.08;
        rLegZ = -0.08;
        lKneeX = 0.96;
        rKneeX = 0.96;
        lArmX = -1.08 + turnLean * 0.18;
        rArmX = -1.08 - turnLean * 0.18;
        lArmY = -0.14;
        rArmY = 0.14;
        lArmZ = 0.18;
        rArmZ = -0.18;
        lForearmX = -0.44;
        rForearmX = -0.44;
      } else {
        // Proper Motorcycle Riding Pose: straddling tank, leaning forward, gripping handlebars
        bodyY = -0.44;
        pelvisPitch = 0.08;
        pelvisRoll = THREE.MathUtils.clamp(turnLean * 0.32, -0.24, 0.24);
        torsoPitch = 0.28;
        headPitch = -0.22;
        headYaw = THREE.MathUtils.clamp(-turnLean * 0.22, -0.3, 0.3);
        lLegX = -0.92;
        rLegX = -0.92;
        lLegZ = 0.24;
        rLegZ = -0.24;
        lKneeX = 1.32;
        rKneeX = 1.32;
        lArmX = -1.18;
        rArmX = -1.18;
        lArmY = -0.18;
        rArmY = 0.18;
        lArmZ = 0.16;
        rArmZ = -0.16;
        lForearmX = -0.32;
        rForearmX = -0.32;
      }
    } else {
      // Silky-smooth Ground & Airborne Locomotion with rich athletic dynamicity
      const isCrouch = mode === 'crouch';
      const crouchOffset = isCrouch ? -0.36 : 0;
      const stride = Math.sin(walkPhase);
      const strideCos = Math.cos(walkPhase);
      const fwdDir = localMoveZ < -0.15 ? -1 : 1;
      const amp = 0.66 * THREE.MathUtils.clamp(blend * (speedRatio > 1 ? speedRatio : 1), 0, 1.42) * fwdDir;
      const strafeNorm = THREE.MathUtils.clamp(localMoveX, -1, 1);

      // Smooth C-infinity softplus for natural knee lift & foot plant without sudden bends
      const softLift = (v) => 0.5 * (v + Math.sqrt(v * v + 0.14));

      // Fluid athletic gait curve: crisp heel strike extension, spring cushion & energetic push-off knee tuck!
      const idleShift = Math.sin(elapsed * 0.95) * 0.036 * (1 - blend) * (isAiming ? 0.2 : 1);
      const strideBob = (Math.abs(Math.sin(walkPhase)) * 0.102 + Math.abs(strafeNorm) * 0.026 * Math.abs(Math.cos(walkPhase))) * blend;
      const gBodyY = crouchOffset + strideBob + breath * 0.015 * (1 - blend);
      const sprintLean = THREE.MathUtils.clamp((speedRatio - 0.85) * 0.22, 0, 0.22);
      const gTorsoPitch = (isCrouch ? 0.28 : 0.07) + (blend * 0.21 + sprintLean) * Math.max(0, localMoveZ);
      pelvisRoll += -strafeNorm * 0.14 * blend + stride * 0.058 * blend + idleShift;
      pelvisYaw += stride * 0.125 * blend;
      torsoYaw = -stride * 0.155 * blend * (isAiming ? 0.2 : 1) - strafeNorm * 0.14 * (isAiming ? 0.2 : 1);
      headYaw += Math.sin(elapsed * 0.65) * 0.06 * (1 - blend) * (isAiming ? 0 : 1);

      let gLLegX, gRLegX, gLLegZ, gRLegZ, gLKneeX, gRKneeX;
      if (isCrouch) {
        gLLegX = -0.66 + stride * amp * 0.65;
        gRLegX = -0.66 - stride * amp * 0.65;
        gLLegZ = 0.07 + Math.max(0, strafeNorm) * 0.14;
        gRLegZ = -0.07 + Math.min(0, strafeNorm) * 0.14;
        gLKneeX = 1.14 + Math.max(0, -strideCos) * 0.45 * blend;
        gRKneeX = 1.14 + Math.max(0, strideCos) * 0.45 * blend;
      } else {
        // Swing thigh forward cleanly (-stride) while knee bends only during recovery swing so foot clears ground!
        const lSwing = Math.max(0, -stride * fwdDir);
        const rSwing = Math.max(0, stride * fwdDir);
        gLLegX = stride * amp;
        gRLegX = -stride * amp;
        gLLegZ = 0.045 + strideCos * 0.16 * strafeNorm;
        gRLegZ = -0.045 - strideCos * 0.16 * strafeNorm;
        gLKneeX = 0.08 + (softLift(-strideCos * fwdDir) * 0.78 + lSwing * 0.24) * blend;
        gRKneeX = 0.08 + (softLift(strideCos * fwdDir) * 0.78 + rSwing * 0.24) * blend;
      }

      // Airborne blend (smoothly fades in/out across takeoff and landing!)
      const rising = vertVel > 0;
      const airBodyY = rising ? 0.04 : -0.04;
      const airTorsoPitch = rising ? -0.08 : 0.14;
      const airLLegX = rising ? -0.56 : -0.26;
      const airRLegX = rising ? -0.22 : -0.4;
      const airLKneeX = rising ? 1.08 : 0.62;
      const airRKneeX = rising ? 0.54 : 0.82;

      const airW = this._smoothAir;
      bodyY = THREE.MathUtils.lerp(gBodyY, airBodyY, airW);
      torsoPitch = THREE.MathUtils.lerp(gTorsoPitch, airTorsoPitch, airW);
      lLegX = THREE.MathUtils.lerp(gLLegX, airLLegX, airW);
      rLegX = THREE.MathUtils.lerp(gRLegX, airRLegX, airW);
      lLegZ = THREE.MathUtils.lerp(gLLegZ, 0.08, airW);
      rLegZ = THREE.MathUtils.lerp(gRLegZ, -0.08, airW);
      lKneeX = THREE.MathUtils.lerp(gLKneeX, airLKneeX, airW);
      rKneeX = THREE.MathUtils.lerp(gRKneeX, airRKneeX, airW);
      if (airW > 0.15 && !isAiming && !isFiring) {
        lArmX = THREE.MathUtils.lerp(lArmX, rising ? -0.92 : -1.15, airW * 0.72);
        rArmX = THREE.MathUtils.lerp(rArmX, rising ? -0.42 : -0.68, airW * 0.55);
        lArmZ = THREE.MathUtils.lerp(lArmZ, 0.34, airW * 0.7);
      }

      // Mid-air Double Jump Parkour Spin + Landing Impact Knee Absorb!
      if (doubleJumpT > 0 && airW > 0.25) {
        const dtuck = Math.sin(doubleJumpT * Math.PI);
        pelvisPitch += doubleJumpT * Math.PI * 2 * airW;
        lLegX -= 0.7 * dtuck;
        rLegX -= 0.7 * dtuck;
        lKneeX += 0.85 * dtuck;
        rKneeX += 0.85 * dtuck;
      }
      if (landSquash > 0 && airW < 0.6) {
        bodyY -= landSquash * 0.14;
        torsoPitch += landSquash * 0.22;
        lLegX -= landSquash * 0.34;
        rLegX -= landSquash * 0.34;
        lKneeX += landSquash * 0.58;
        rKneeX += landSquash * 0.58;
      }

      const sprintDrive = THREE.MathUtils.clamp((speedRatio - 0.8) / 0.8, 0, 1);
      const armSwing = stride * (0.52 + sprintDrive * 0.26) * blend;
      if (isAiming || isFiring) {
        rArmX = -0.78 + aimPitch * 0.45;
        rArmY = 0.08;
        rArmZ = -0.08;
        rForearmX = -0.68;
        lArmX = -0.88 + aimPitch * 0.45;
        lArmY = -0.58;
        lArmZ = 0.14;
        lForearmX = -0.58;
        torsoPitch += -aimPitch * 0.28;
        headPitch += -aimPitch * 0.48;
      } else {
        lArmX = THREE.MathUtils.lerp(-0.26 + breath * 0.02, -0.44 - armSwing, blend);
        lForearmX = THREE.MathUtils.lerp(-0.52, -0.88 - sprintDrive * 0.28, blend);
        rArmX = THREE.MathUtils.lerp(-0.52, -0.72 + armSwing * 0.38, blend);
        rArmY = THREE.MathUtils.lerp(0.12, 0.26, blend);
        rForearmX = THREE.MathUtils.lerp(-0.68, -0.88 - sprintDrive * 0.2, blend);
      }

      // Layer 3: Uphill-safe Ground Foot IK fade (never drags downhill leg below terrain!)
      if (!isCrouch) {
        const ikFade = (1 - THREE.MathUtils.smoothstep(blend, 0.12, 0.48)) * (1 - airW);
        if (ikFade > 0.01) {
          const footLift = Math.max(0, Math.max(footDeltaL, footDeltaR));
          bodyY += THREE.MathUtils.clamp(footLift, 0, 0.14) * ikFade;
          if (footDeltaL > 0.02) lKneeX += footDeltaL * 1.45 * ikFade;
          if (footDeltaR > 0.02) rKneeX += footDeltaR * 1.45 * ikFade;
        }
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
      // Trapezoid weight curve holds full dance steps cleanly instead of fading immediately to zero
      const rampIn = THREE.MathUtils.smoothstep(emoteT, 0, 0.14);
      const rampOut = 1 - THREE.MathUtils.smoothstep(emoteT, 0.86, 1.0);
      const ew = rampIn * rampOut;
      if (emoteId === 'bhangra') {
        // Authentic High-Energy Bhangra: Dhol double-bounce, vigorous alternating shoulder pump, high knee kicks & raised flicking palms!
        const beat = elapsed * 11.2;
        const step = Math.sin(beat);
        const hop = Math.abs(Math.sin(beat));
        const doubleBounce = Math.abs(Math.sin(beat * 2));
        bodyY = THREE.MathUtils.lerp(bodyY, hop * 0.15 + doubleBounce * 0.04 - 0.04, ew);
        pelvisRoll = THREE.MathUtils.lerp(pelvisRoll, step * 0.16, ew);
        torsoYaw = THREE.MathUtils.lerp(torsoYaw, step * 0.28, ew);
        torsoPitch = THREE.MathUtils.lerp(torsoPitch, 0.1 + doubleBounce * 0.1, ew);
        headYaw = THREE.MathUtils.lerp(headYaw, -step * 0.24, ew);
        headPitch = THREE.MathUtils.lerp(headPitch, -0.06 + doubleBounce * 0.1, ew);

        // Raised V-arms with rhythmic wrist/elbow flicks + alternating chest cross accent
        const armFlickL = Math.sin(beat * 2);
        const armFlickR = -Math.sin(beat * 2);
        lArmX = THREE.MathUtils.lerp(lArmX, -2.25 + armFlickL * 0.28, ew);
        rArmX = THREE.MathUtils.lerp(rArmX, -2.25 + armFlickR * 0.28, ew);
        lArmZ = THREE.MathUtils.lerp(lArmZ, 0.72 + Math.cos(beat) * 0.2, ew);
        rArmZ = THREE.MathUtils.lerp(rArmZ, -0.72 - Math.cos(beat) * 0.2, ew);
        lForearmX = THREE.MathUtils.lerp(lForearmX, -0.62 + armFlickL * 0.38, ew);
        rForearmX = THREE.MathUtils.lerp(rForearmX, -0.62 + armFlickR * 0.38, ew);

        // Vigorous alternating Bhangra knee lifts & brisk heel taps
        const liftL = Math.pow(Math.max(0, step), 0.75);
        const liftR = Math.pow(Math.max(0, -step), 0.75);
        lLegX = THREE.MathUtils.lerp(lLegX, -1.05 * liftL + 0.14 * liftR, ew);
        lKneeX = THREE.MathUtils.lerp(lKneeX, 1.58 * liftL + 0.22, ew);
        rLegX = THREE.MathUtils.lerp(rLegX, -1.05 * liftR + 0.14 * liftL, ew);
        rKneeX = THREE.MathUtils.lerp(rKneeX, 1.58 * liftR + 0.22, ew);
        lLegZ = THREE.MathUtils.lerp(lLegZ, 0.12 * liftL, ew);
        rLegZ = THREE.MathUtils.lerp(rLegZ, -0.12 * liftR, ew);
      } else if (emoteId === 'bharatnatyam') {
        // Classical Bharatanatyam: Crisp Aramandi half-seated stance, Natyarambha diagonal mudra sweeps, foot stamp & classical neck-head glide!
        const flow = elapsed * 3.8;
        const sideSwitch = Math.sin(flow);
        const stamp = Math.pow(Math.abs(Math.sin(elapsed * 7.6)), 1.6);
        bodyY = THREE.MathUtils.lerp(bodyY, -0.26 + stamp * 0.055, ew);
        pelvisPitch = THREE.MathUtils.lerp(pelvisPitch, 0.04, ew);
        torsoYaw = THREE.MathUtils.lerp(torsoYaw, sideSwitch * 0.34, ew);
        pelvisRoll = THREE.MathUtils.lerp(pelvisRoll, -sideSwitch * 0.06, ew);
        headYaw = THREE.MathUtils.lerp(headYaw, -sideSwitch * 0.44, ew);
        headPitch = THREE.MathUtils.lerp(headPitch, Math.sin(flow * 2) * 0.09, ew);

        // Deep turned-out Aramandi knees + crisp rhythmic Thattadavu foot stamp
        const stepL = Math.max(0, sideSwitch);
        const stepR = Math.max(0, -sideSwitch);
        lLegX = THREE.MathUtils.lerp(lLegX, -0.58 - stepL * 0.22 * stamp, ew);
        rLegX = THREE.MathUtils.lerp(rLegX, -0.58 - stepR * 0.22 * stamp, ew);
        lLegZ = THREE.MathUtils.lerp(lLegZ, 0.44, ew);
        rLegZ = THREE.MathUtils.lerp(rLegZ, -0.44, ew);
        lKneeX = THREE.MathUtils.lerp(lKneeX, 1.12 + stepL * 0.28 * stamp, ew);
        rKneeX = THREE.MathUtils.lerp(rKneeX, 1.12 + stepR * 0.28 * stamp, ew);

        // Graceful alternating diagonal Natyarambha extension + Alapadma crown/heart mudra!
        const tA = THREE.MathUtils.smoothstep(sideSwitch, -0.85, 0.85);
        lArmX = THREE.MathUtils.lerp(lArmX, THREE.MathUtils.lerp(-0.48, -1.78, tA), ew);
        lArmZ = THREE.MathUtils.lerp(lArmZ, THREE.MathUtils.lerp(1.48, 0.42, tA), ew);
        lArmY = THREE.MathUtils.lerp(lArmY, THREE.MathUtils.lerp(0.16, -0.72, tA), ew);
        lForearmX = THREE.MathUtils.lerp(lForearmX, THREE.MathUtils.lerp(-0.18, -1.32, tA), ew);

        rArmX = THREE.MathUtils.lerp(rArmX, THREE.MathUtils.lerp(-1.78, -0.48, tA), ew);
        rArmZ = THREE.MathUtils.lerp(rArmZ, THREE.MathUtils.lerp(-0.42, -1.48, tA), ew);
        rArmY = THREE.MathUtils.lerp(rArmY, THREE.MathUtils.lerp(0.72, -0.16, tA), ew);
        rForearmX = THREE.MathUtils.lerp(rForearmX, THREE.MathUtils.lerp(-1.32, -0.18, tA), ew);
      } else if (emoteId === 'garba') {
        // Festive Garba: Smooth 360° circular twirl, wide flowing dandiya/arm scoop, & rhythmic dual chest claps!
        const gBeat = elapsed * 8.4;
        const clapWave = (Math.sin(elapsed * 3.1) + 1) * 0.5;
        pelvisYaw = emoteT * Math.PI * 2;
        torsoYaw = 0;
        headYaw = Math.sin(gBeat * 0.5) * 0.14 * ew;
        bodyY = THREE.MathUtils.lerp(bodyY, Math.abs(Math.sin(gBeat)) * 0.14 - 0.03, ew);
        pelvisRoll = THREE.MathUtils.lerp(pelvisRoll, Math.sin(gBeat * 0.5) * 0.13, ew);
        torsoPitch = THREE.MathUtils.lerp(torsoPitch, 0.09, ew);
        headPitch = THREE.MathUtils.lerp(headPitch, Math.sin(gBeat) * 0.07, ew);

        const clapAmt = THREE.MathUtils.smoothstep(clapWave, 0.3, 0.72) * (0.6 + 0.4 * Math.abs(Math.sin(gBeat * 1.5)));
        lArmX = THREE.MathUtils.lerp(lArmX, THREE.MathUtils.lerp(-1.62, -1.18, clapAmt), ew);
        rArmX = THREE.MathUtils.lerp(rArmX, THREE.MathUtils.lerp(-1.62, -1.18, clapAmt), ew);
        lArmZ = THREE.MathUtils.lerp(lArmZ, THREE.MathUtils.lerp(1.24, 0.16, clapAmt), ew);
        rArmZ = THREE.MathUtils.lerp(rArmZ, THREE.MathUtils.lerp(-1.24, -0.16, clapAmt), ew);
        lArmY = THREE.MathUtils.lerp(lArmY, THREE.MathUtils.lerp(0.18, -0.62, clapAmt), ew);
        rArmY = THREE.MathUtils.lerp(rArmY, THREE.MathUtils.lerp(-0.18, 0.62, clapAmt), ew);
        lForearmX = THREE.MathUtils.lerp(lForearmX, THREE.MathUtils.lerp(-0.38, -1.18, clapAmt), ew);
        rForearmX = THREE.MathUtils.lerp(rForearmX, THREE.MathUtils.lerp(-0.38, -1.18, clapAmt), ew);

        // Brisk rhythmic circular step-and-hop
        const stepG = Math.sin(gBeat);
        const hopL = Math.max(0, stepG);
        const hopR = Math.max(0, -stepG);
        lLegX = THREE.MathUtils.lerp(lLegX, stepG * 0.48, ew);
        rLegX = THREE.MathUtils.lerp(rLegX, -stepG * 0.48, ew);
        lKneeX = THREE.MathUtils.lerp(lKneeX, 0.22 + hopR * 0.72, ew);
        rKneeX = THREE.MathUtils.lerp(rKneeX, 0.22 + hopL * 0.72, ew);
      } else if (emoteId === 'backflip') {
        torsoYaw = 0;
        headYaw = 0;
        // Athletic 360° Backward Somersault: Crouch -> Launch + Full Tuck Flip -> Superhero Landing
        if (emoteT < 0.2) {
          const t0 = emoteT / 0.2;
          const dip = Math.sin(t0 * Math.PI * 0.5);
          bodyY = -0.28 * dip;
          torsoPitch = 0.24 * dip;
          lArmX = 0.85 * dip;
          rArmX = 0.85 * dip;
          lLegX = -0.68 * dip;
          rLegX = -0.68 * dip;
          lKneeX = 1.18 * dip;
          rKneeX = 1.18 * dip;
        } else if (emoteT < 0.8) {
          const u = (emoteT - 0.2) / 0.6;
          const jumpArc = Math.sin(u * Math.PI);
          const tuck = Math.sin(u * Math.PI);
          bodyY = jumpArc * 1.42;
          pelvisPitch = -u * Math.PI * 2; // full 360° backward flip!
          torsoPitch = -0.25 * tuck;
          headPitch = -0.35 * tuck;
          lArmX = -1.95 * tuck;
          rArmX = -1.95 * tuck;
          lForearmX = -1.2 * tuck;
          rForearmX = -1.2 * tuck;
          lLegX = -1.25 * tuck;
          rLegX = -1.25 * tuck;
          lKneeX = 1.85 * tuck;
          rKneeX = 1.85 * tuck;
        } else {
          const t2 = (emoteT - 0.8) / 0.2;
          const absorb = Math.sin(t2 * Math.PI);
          bodyY = -0.22 * absorb;
          torsoPitch = 0.18 * absorb;
          lArmX = -0.45;
          rArmX = -0.45;
          lArmZ = 0.48 * absorb;
          rArmZ = -0.48 * absorb;
          lLegX = -0.52 * absorb;
          rLegX = -0.52 * absorb;
          lKneeX = 0.92 * absorb;
          rKneeX = 0.92 * absorb;
        }
      } else if (emoteId === 'wave') {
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

    // Hit Flinch & Upper-Body Gunfire Recoil Kick
    torsoPitch += flinchPitch - fireImpulse * 0.14;
    pelvisRoll += flinchRoll;

    // Smooth pose integration (use crisp exact pitch/yaw for fast backflip & garba spin!)
    const sm = 1 - Math.exp(-24 * dt);
    const isFlipOrSpin = emoteId === 'backflip' || emoteId === 'garba';
    p.bodyY = isFlipOrSpin ? bodyY : THREE.MathUtils.lerp(p.bodyY, bodyY, sm);
    p.pelvisPitch = emoteId === 'backflip' ? pelvisPitch : THREE.MathUtils.lerp(p.pelvisPitch, pelvisPitch, sm);
    p.pelvisYaw = emoteId === 'garba' ? pelvisYaw : THREE.MathUtils.lerp(p.pelvisYaw, pelvisYaw, sm);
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

    p.weaponKickZ = THREE.MathUtils.lerp(p.weaponKickZ, -fireImpulse * 0.085, sm);
    p.weaponKickPitch = THREE.MathUtils.lerp(p.weaponKickPitch, -fireImpulse * 0.22, sm);

    return p;
  }
}
