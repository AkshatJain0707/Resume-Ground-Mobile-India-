import * as THREE from 'three';
import { GROUPS, packGroups } from '../physics/Groups.js';

export class PlayerController {
  constructor(physics, anim, onLand = null) {
    this.physics = physics;
    this.anim = anim;
    this.onLand = onLand;

    this.radius = 0.35;
    this.halfHeight = 0.5;
    this.centerOffset = 0.85;

    this.walkSpeed = 3.8;
    this.sprintSpeed = 7.0;
    this.crouchSpeed = 1.9;
    this.proneSpeed = 1.1;
    this.gravity = 20.0;
    this.jumpSpeed = Math.sqrt(2 * this.gravity * 1.15);

    this.pos = new THREE.Vector3(0, 2.0, 0);
    this.vel = new THREE.Vector3(0, 0, 0);
    this.yaw = Math.PI;
    this.grounded = true;
    this.crouching = false;
    this.prone = false;
    this.sliding = false;
    this.slideTimer = 0;
    this.slideDir = new THREE.Vector3();
    this.vaulting = false;
    this.vaultTimer = 0;
    this.vaultDuration = 0.36;
    this.vaultStart = new THREE.Vector3();
    this.vaultEnd = new THREE.Vector3();
    this.peekOffset = 0; // -1 left, +1 right

    this.isAirborne = false;
    this.isAiming = false;
    this.speedRatio = 0;
    this.walkPhase = 0;
    this.coyoteTimer = 0;
    this._prevAirSpeedY = 0;

    const cap = physics.createPlayerCapsule(0, this.centerOffset, 0, this.radius, this.halfHeight);
    this.body = cap.body;
    this.collider = cap.collider;

    this._fwd = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._move = new THREE.Vector3();
  }

  setPosition(x, y, z) {
    this.pos.set(x, y, z);
    this.body.setTranslation({ x, y: y + this.centerOffset, z }, true);
    this.anim.root.position.copy(this.pos);
    this.anim.secondary.reset(this.pos);
  }

  toggleCrouch() {
    if (this.prone) {
      this.prone = false;
      this.crouching = true;
      return;
    }
    if (!this.crouching && this.grounded && this.speedRatio > 1.25 && !this.sliding) {
      // Sprint + Crouch => tactical Slide burst (0.9s)
      this.sliding = true;
      this.slideTimer = 0.9;
      this.slideDir.set(this.vel.x, 0, this.vel.z);
      if (this.slideDir.lengthSq() > 0.01) this.slideDir.normalize();
      else this.slideDir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      this.crouching = true;
      return;
    }
    this.crouching = !this.crouching;
  }

  toggleProne() {
    this.sliding = false;
    this.prone = !this.prone;
    if (this.prone) this.crouching = false;
  }

  _tryVault() {
    if (!this.grounded || this.vaulting || this.prone) return false;
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    const filter = packGroups(GROUPS.PLAYER, GROUPS.WORLD | GROUPS.PROP);

    // Waist-height obstacle hit (0.7m) + clear chest-height overhead (1.65m)
    const lowHit = this.physics.castRay(
      { x: this.pos.x, y: this.pos.y + 0.65, z: this.pos.z },
      { x: fx, y: 0, z: fz },
      1.25,
      filter
    );
    if (!lowHit || lowHit.toi > 1.15) return false;

    const highHit = this.physics.castRay(
      { x: this.pos.x, y: this.pos.y + 1.65, z: this.pos.z },
      { x: fx, y: 0, z: fz },
      1.6,
      filter
    );
    if (highHit) return false;

    this.vaulting = true;
    this.vaultTimer = 0;
    this.vaultStart.copy(this.pos);
    this.vaultEnd.set(this.pos.x + fx * 1.45, this.pos.y + 1.15, this.pos.z + fz * 1.45);
    this.crouching = false;
    return true;
  }

  update(dt, inputData, inputMgr, camYaw, isAiming) {
    this.isAiming = isAiming;

    // Peek lean (Z left / X right)
    const targetPeek = (inputData.peekRight ? 1 : 0) - (inputData.peekLeft ? 1 : 0);
    this.peekOffset = THREE.MathUtils.lerp(this.peekOffset, targetPeek * 0.38, 1 - Math.exp(-14 * dt));

    // Vault Bezier hop
    if (this.vaulting) {
      this.vaultTimer += dt;
      const t = Math.min(1, this.vaultTimer / this.vaultDuration);
      const arcY = Math.sin(t * Math.PI) * 0.55;
      const nx = THREE.MathUtils.lerp(this.vaultStart.x, this.vaultEnd.x, t);
      const ny = THREE.MathUtils.lerp(this.vaultStart.y, this.vaultEnd.y, t) + arcY;
      const nz = THREE.MathUtils.lerp(this.vaultStart.z, this.vaultEnd.z, t);
      this.pos.set(nx, ny, nz);
      this.body.setNextKinematicTranslation({ x: nx, y: ny + this.centerOffset, z: nz });
      this.anim.root.position.copy(this.pos);
      if (t >= 1) {
        this.vaulting = false;
        this.vel.y = 0;
      }
      return;
    }

    if (this.grounded) this.coyoteTimer = 0.1;
    else this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);

    // Slide burst
    if (this.sliding) {
      this.slideTimer -= dt;
      const spd = 9.2 * Math.max(0.25, this.slideTimer / 0.9);
      this.vel.x = this.slideDir.x * spd;
      this.vel.z = this.slideDir.z * spd;
      if (this.slideTimer <= 0 || inputData.jumpQueued) {
        this.sliding = false;
      }
    } else {
      this._fwd.set(-Math.sin(camYaw), 0, -Math.cos(camYaw));
      this._right.set(Math.cos(camYaw), 0, -Math.sin(camYaw));
      this._move
        .set(0, 0, 0)
        .addScaledVector(this._right, inputData.moveX)
        .addScaledVector(this._fwd, inputData.moveY);

      const hasInput = this._move.lengthSq() > 0.001;
      if (hasInput) this._move.normalize();

      let maxSpeed = this.walkSpeed;
      if (this.prone) maxSpeed = this.proneSpeed;
      else if (this.crouching) maxSpeed = this.crouchSpeed;
      else if (inputData.sprint && !isAiming && inputData.moveY > -0.2) maxSpeed = this.sprintSpeed;

      const tvx = hasInput ? this._move.x * maxSpeed : 0;
      const tvz = hasInput ? this._move.z * maxSpeed : 0;
      const lerpA = 1 - Math.exp(-(hasInput ? 14 : 16) * dt);
      this.vel.x = THREE.MathUtils.lerp(this.vel.x, tvx, lerpA);
      this.vel.z = THREE.MathUtils.lerp(this.vel.z, tvz, lerpA);
    }

    // Jump or Vault
    if (inputData.jumpQueued && this.coyoteTimer > 0) {
      if (this._tryVault()) {
        inputMgr.consumeJumpBuffer();
        return;
      }
      this.vel.y = this.jumpSpeed;
      this.coyoteTimer = 0;
      this.grounded = false;
      this.crouching = false;
      this.prone = false;
      this.sliding = false;
      inputMgr.consumeJumpBuffer();
    } else if (!this.grounded) {
      this.vel.y -= this.gravity * dt;
    } else {
      this.vel.y = -2.0;
    }

    const desired = {
      x: this.vel.x * dt,
      y: this.vel.y * dt,
      z: this.vel.z * dt,
    };

    const wasGrounded = this.grounded;
    if (!wasGrounded) this._prevAirSpeedY = Math.abs(this.vel.y);

    const res = this.physics.movePlayer(this.collider, this.body, desired);
    this.pos.set(res.x, res.y - this.centerOffset, res.z);
    this.grounded = res.grounded;
    this.isAirborne = !this.grounded;

    if (!wasGrounded && this.grounded) {
      if (this._prevAirSpeedY > 4.5 && this.onLand) {
        this.onLand(this._prevAirSpeedY);
      }
      this._prevAirSpeedY = 0;
    }
    if (this.grounded && this.vel.y < 0) this.vel.y = 0;

    const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
    this.speedRatio = THREE.MathUtils.clamp(horizSpeed / this.walkSpeed, 0, 1.85);
    if (this.speedRatio > 0.05 && this.grounded && !this.sliding) {
      this.walkPhase += dt * (7.5 + this.speedRatio * 3.5);
    }

    let targetYaw = this.yaw;
    if (isAiming || inputData.fire) {
      targetYaw = camYaw + Math.PI;
    } else if (horizSpeed > 0.25) {
      targetYaw = Math.atan2(this.vel.x, this.vel.z);
    }

    let diff = targetYaw - this.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.yaw += diff * (1 - Math.exp(-14 * dt));

    this.anim.root.position.copy(this.pos);
    this.anim.root.rotation.y = this.yaw;
  }
}
