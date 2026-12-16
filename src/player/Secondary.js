import * as THREE from 'three';
import { SECONDARY_CONFIG } from './Secondary.config.js';

/**
 * 60Hz fixed-timestep Verlet solver for Dr. Akki's coat tails, backpack antenna,
 * tablet bounce, and critically damped QUERY-BOT companion drone.
 */
export class Secondary {
  constructor() {
    this._accum = 0;

    // Coat left/right flap pitch & roll angles (Verlet 1D/2D spring state)
    this.coatL = { val: 0, vel: 0, roll: 0, rollVel: 0 };
    this.coatR = { val: 0, vel: 0, roll: 0, rollVel: 0 };
    this.antenna = { pitch: 0, pitchVel: 0, roll: 0, rollVel: 0 };
    this.tablet = { val: 0, vel: 0 };
    this.hair = { val: 0, vel: 0 };

    // QUERY-BOT world-space critically damped follower
    this.dronePos = new THREE.Vector3(0.58, 1.72, -0.08);
    this.droneVel = new THREE.Vector3();
    this._desiredDrone = new THREE.Vector3();
    this._prevRootPos = new THREE.Vector3();
    this._rootVel = new THREE.Vector3();
    this._hasInit = false;
  }

  reset(rootPos) {
    this._accum = 0;
    this.coatL.val = this.coatL.vel = this.coatL.roll = this.coatL.rollVel = 0;
    this.coatR.val = this.coatR.vel = this.coatR.roll = this.coatR.rollVel = 0;
    this.antenna.pitch = this.antenna.pitchVel = this.antenna.roll = this.antenna.rollVel = 0;
    this.tablet.val = this.tablet.vel = 0;
    this.hair.val = this.hair.vel = 0;
    if (rootPos) {
      this._prevRootPos.copy(rootPos);
      this.dronePos.set(rootPos.x + 0.58, rootPos.y + 1.72, rootPos.z - 0.08);
      this.droneVel.set(0, 0, 0);
      this._hasInit = true;
    }
  }

  _stepSpring(state, target, stiffness, damping, dt) {
    const force = (target - state.val) * stiffness - state.vel * damping;
    state.vel += force * dt;
    state.val += state.vel * dt;
  }

  update(dt, elapsed, rootPos, rootYaw, isFreefall = false, speedRatio = 0, turnRate = 0, vertVel = 0) {
    if (!this._hasInit) {
      this.reset(rootPos);
    }

    if (dt > 0.0001) {
      this._rootVel.subVectors(rootPos, this._prevRootPos).divideScalar(dt);
      this._prevRootPos.copy(rootPos);
    }

    // Transform world velocity into character local space
    const sinY = Math.sin(rootYaw);
    const cosY = Math.cos(rootYaw);
    const localFwdVel = this._rootVel.x * sinY + this._rootVel.z * cosY;
    const localSideVel = this._rootVel.x * cosY - this._rootVel.z * sinY;

    this._accum += Math.min(dt, 0.05);
    const h = SECONDARY_CONFIG.fixedStep;

    while (this._accum >= h) {
      this._accum -= h;

      const windFlutter = Math.sin(elapsed * (isFreefall ? 26 : 10.6)) * (isFreefall ? 0.56 : 0.115 * speedRatio);
      const coatPitchTarget = THREE.MathUtils.clamp(
        localFwdVel * 0.105 + (isFreefall ? 0.85 : 0.1) + windFlutter - vertVel * 0.036,
        -0.42,
        1.28
      );
      const coatRollTarget = THREE.MathUtils.clamp(-localSideVel * 0.105 + turnRate * 0.165, -0.78, 0.78);

      this._stepSpring(this.coatL, coatPitchTarget + Math.sin(elapsed * 6.5) * 0.065 * speedRatio, 84, 6.4, h);
      this._stepSpring(this.coatR, coatPitchTarget - Math.sin(elapsed * 6.5) * 0.065 * speedRatio, 84, 6.4, h);

      this.coatL.rollVel += ((coatRollTarget - 0.06 - this.coatL.roll) * 64 - this.coatL.rollVel * 6.4) * h;
      this.coatL.roll += this.coatL.rollVel * h;
      this.coatR.rollVel += ((coatRollTarget + 0.06 - this.coatR.roll) * 64 - this.coatR.rollVel * 6.4) * h;
      this.coatR.roll += this.coatR.rollVel * h;

      const antPitchTarget = THREE.MathUtils.clamp(-localFwdVel * 0.08 + vertVel * 0.055, -0.68, 0.68);
      const antRollTarget = THREE.MathUtils.clamp(localSideVel * 0.09 - turnRate * 0.15, -0.68, 0.68);
      this.antenna.pitchVel += ((antPitchTarget - this.antenna.pitch) * 125 - this.antenna.pitchVel * 7.0) * h;
      this.antenna.pitch += this.antenna.pitchVel * h;
      this.antenna.rollVel += ((antRollTarget - this.antenna.roll) * 125 - this.antenna.rollVel * 7.0) * h;
      this.antenna.roll += this.antenna.rollVel * h;

      this._stepSpring(this.tablet, THREE.MathUtils.clamp(vertVel * 0.028, -0.26, 0.26), 102, 7.8, h);
      this._stepSpring(this.hair, THREE.MathUtils.clamp(-localFwdVel * 0.072 + vertVel * 0.045, -0.55, 0.55), 96, 7.2, h);
    }

    // Critically damped QUERY-BOT world follower
    const off = SECONDARY_CONFIG.drone.offsetLocal;
    const ox = off[0] * cosY + off[2] * sinY;
    const oz = -off[0] * sinY + off[2] * cosY;
    this._desiredDrone.set(
      rootPos.x + ox,
      rootPos.y + off[1] + Math.sin(elapsed * SECONDARY_CONFIG.drone.bobFreq) * SECONDARY_CONFIG.drone.bobAmp,
      rootPos.z + oz
    );

    const k = SECONDARY_CONFIG.drone.stiffness;
    const c = 2 * Math.sqrt(k) * 0.92;
    const ax = (this._desiredDrone.x - this.dronePos.x) * k - this.droneVel.x * c;
    const ay = (this._desiredDrone.y - this.dronePos.y) * k - this.droneVel.y * c;
    const az = (this._desiredDrone.z - this.dronePos.z) * k - this.droneVel.z * c;
    this.droneVel.x += ax * dt;
    this.droneVel.y += ay * dt;
    this.droneVel.z += az * dt;
    this.dronePos.addScaledVector(this.droneVel, dt);
  }
}
