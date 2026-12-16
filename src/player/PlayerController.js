import * as THREE from 'three';
import { GROUPS, packGroups } from '../physics/Groups.js';
import { Terrain } from '../world/Terrain.js';

export class PlayerController {
  constructor(physics, anim, onLand = null) {
    this.physics = physics;
    this.anim = anim;
    this.onLand = onLand;

    this.radius = 0.35;
    this.halfHeight = 0.5;
    this.centerOffset = 0.85;

    this.walkSpeed = 4.65;
    this.sprintSpeed = 8.85;
    this.crouchSpeed = 2.55;
    this.proneSpeed = 1.4;
    this.gravity = 20.5;
    this.jumpSpeed = Math.sqrt(2 * this.gravity * 2.15);
    this.airJumpsLeft = 1;
    this.aimYawOverride = null;

    this.pos = new THREE.Vector3(0, 2.0, 0);
    this.renderPos = new THREE.Vector3(0, 2.0, 0);
    this.visualY = 2.0;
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
    this.vaultDuration = 0.30;
    this.vaultStart = new THREE.Vector3();
    this.vaultEnd = new THREE.Vector3();
    this.peekOffset = 0; // -1 left, +1 right

    this.isAirborne = false;
    this.isAiming = false;
    this.aimHoldTimer = 0;
    this.speedRatio = 0;
    this.walkPhase = 0;
    this.localMoveX = 0;
    this.localMoveZ = 0;
    this.turnRateSmooth = 0;
    this.coyoteTimer = 0;
    this.doubleJumpTimer = 0;
    this.justDoubleJumped = false;
    this.justSlideJumped = false;
    this.landSquashTimer = 0;
    this._slideFxTimer = 0;
    this._sprintDustTimer = 0;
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
    this.visualY = y;
    this.renderPos.set(x, y, z);
    this.body.setTranslation({ x, y: y + this.centerOffset, z }, true);
    this.anim.root.position.copy(this.renderPos);
    this.anim.secondary.reset(this.renderPos);
    this.anim.puppy?.reset(this.renderPos, this.yaw);
    this.anim.pikachu?.reset(this.renderPos, this.yaw);
    this.anim.charizard?.reset(this.renderPos, this.yaw);
    this.anim.greninja?.reset(this.renderPos, this.yaw);
  }

  toggleCrouch() {
    if (this.prone) {
      this.prone = false;
      this.crouching = true;
      return;
    }
    if (!this.crouching && this.grounded && this.speedRatio > 1.08 && !this.sliding) {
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

    // Waist/chest-height obstacle hit + clear overhead (2.35m) to smoothly vault & cross barriers
    const lowHit = this.physics.castRay(
      { x: this.pos.x, y: this.pos.y + 0.65, z: this.pos.z },
      { x: fx, y: 0, z: fz },
      1.35,
      filter
    );
    if (!lowHit || lowHit.toi > 1.25) return false;

    const highHit = this.physics.castRay(
      { x: this.pos.x, y: this.pos.y + 2.35, z: this.pos.z },
      { x: fx, y: 0, z: fz },
      1.9,
      filter
    );
    if (highHit) return false;

    this.vaulting = true;
    this.vaultTimer = 0;
    this.vaultStart.copy(this.pos);
    const vx = this.pos.x + fx * 2.15;
    const vz = this.pos.z + fz * 2.15;
    this.vaultEnd.set(vx, Math.max(this.pos.y + 1.15, Terrain.getHeightAt(vx, vz) + 0.15), vz);
    this.crouching = false;
    return true;
  }

  update(dt, inputData, inputMgr, camYaw, isAiming, fx = null) {
    if (this.doubleJumpTimer > 0) this.doubleJumpTimer = Math.max(0, this.doubleJumpTimer - dt);
    if (this.landSquashTimer > 0) this.landSquashTimer = Math.max(0, this.landSquashTimer - dt);
    if (this._slideFxTimer > 0) this._slideFxTimer = Math.max(0, this._slideFxTimer - dt);
    if (this._sprintDustTimer > 0) this._sprintDustTimer = Math.max(0, this._sprintDustTimer - dt);

    if (isAiming || inputData.fire) {
      this.aimHoldTimer = 0.55;
    } else if (this.aimHoldTimer > 0) {
      this.aimHoldTimer = Math.max(0, this.aimHoldTimer - dt);
    }
    this.isAiming = isAiming || this.aimHoldTimer > 0;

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

    if (this.grounded) this.coyoteTimer = 0.14;
    else this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);

    // Slide burst with dynamic spark/dust trail
    let jumpedThisFrame = false;
    if (this.sliding) {
      this.slideTimer -= dt;
      const spd = 12.6 * Math.max(0.28, this.slideTimer / 0.9);
      this.vel.x = this.slideDir.x * spd;
      this.vel.z = this.slideDir.z * spd;
      if (fx && this._slideFxTimer <= 0) {
        this._slideFxTimer = 0.065;
        fx.spawnSparks(this.renderPos, 0x22e6ff, 3);
      }
      if (this.slideTimer <= 0) {
        this.sliding = false;
      }
      if (inputData.jumpQueued && this.coyoteTimer > 0) {
        // Momentum-preserving Slide-Jump Launch (Titanfall/Apex kinetic chain!)
        jumpedThisFrame = true;
        this.sliding = false;
        this.crouching = false;
        this.vel.x = this.slideDir.x * 12.4;
        this.vel.z = this.slideDir.z * 12.4;
        this.vel.y = this.jumpSpeed * 1.08;
        this.coyoteTimer = 0;
        this.airJumpsLeft = 1;
        this.grounded = false;
        this.justSlideJumped = true;
        if (fx) fx.spawnSparks(this.renderPos, 0x22e6ff, 8);
        inputMgr.consumeJumpBuffer();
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
      const counterStrafe = hasInput && (this.vel.x * tvx + this.vel.z * tvz) < -0.5;
      const accelRate = this.grounded ? (counterStrafe ? 46 : hasInput ? 32 : 26) : (hasInput ? 13 : 4.5);
      const lerpA = 1 - Math.exp(-accelRate * dt);
      this.vel.x = THREE.MathUtils.lerp(this.vel.x, tvx, lerpA);
      this.vel.z = THREE.MathUtils.lerp(this.vel.z, tvz, lerpA);
    }

    // Jump, Parkour Vault, or Mid-Air Double Jump Spin
    if (!jumpedThisFrame && inputData.jumpQueued && this.coyoteTimer > 0) {
      if (this._tryVault()) {
        inputMgr.consumeJumpBuffer();
        return;
      }
      this.vel.y = this.jumpSpeed;
      this.coyoteTimer = 0;
      this.airJumpsLeft = 1;
      this.grounded = false;
      this.crouching = false;
      this.prone = false;
      this.sliding = false;
      if (fx) fx.spawnSmoke(this.renderPos, 2);
      inputMgr.consumeJumpBuffer();
    } else if (!jumpedThisFrame && inputData.jumpQueued && !this.grounded && this.airJumpsLeft > 0) {
      this.vel.y = this.jumpSpeed * 0.96;
      // Add slight directional impulse along current input or facing direction on mid-air double jump
      const fxDir = this._move.lengthSq() > 0.01 ? this._move.x : Math.sin(this.yaw);
      const fzDir = this._move.lengthSq() > 0.01 ? this._move.z : Math.cos(this.yaw);
      this.vel.x += fxDir * 2.2;
      this.vel.z += fzDir * 2.2;
      this.airJumpsLeft--;
      this.doubleJumpTimer = 0.52;
      this.justDoubleJumped = true;
      if (fx) {
        fx.spawnSparks(this.renderPos, 0x38bdf8, 10);
        fx.spawnShockwave(this.renderPos, 0x38bdf8, 2.8);
      }
      inputMgr.consumeJumpBuffer();
    } else if (!this.grounded) {
      this.vel.y -= this.gravity * dt;
    } else {
      this.airJumpsLeft = 1;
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
      if (this._prevAirSpeedY > 3.5) {
        this.landSquashTimer = 0.26;
        if (fx) fx.spawnSmoke(this.renderPos, 2);
      }
      if (this._prevAirSpeedY > 4.5 && this.onLand) {
        this.onLand(this._prevAirSpeedY);
      }
      this._prevAirSpeedY = 0;
    }
    if (this.grounded && this.vel.y < 0) this.vel.y = 0;

    const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
    const targetSpeedRatio = THREE.MathUtils.clamp(horizSpeed / this.walkSpeed, 0, 1.95);
    const srRate = targetSpeedRatio > this.speedRatio ? 28 : 16;
    this.speedRatio = THREE.MathUtils.lerp(this.speedRatio, targetSpeedRatio, 1 - Math.exp(-srRate * dt));
    if ((this.speedRatio > 0.04 || horizSpeed > 0.2) && this.grounded) {
      if (!this.sliding) {
        this.walkPhase += dt * Math.max(5.5, horizSpeed * 2.25);
        if (fx && this.speedRatio > 1.15 && this._sprintDustTimer <= 0) {
          this._sprintDustTimer = 0.22;
          fx.spawnSmoke(this.renderPos, 1);
        }
      } else if (fx && horizSpeed > 3.5 && this._sprintDustTimer <= 0) {
        this._sprintDustTimer = 0.08;
        fx.spawnSmoke(this.renderPos, 1);
        fx.spawnSparks(this.renderPos, 0x22e6ff, 2);
      }
    }

    // Never sink visualY below terrain curve, station titanium floor decks (+0.168m), or road decks
    const supportY = Terrain.getSupportHeightAt(this.pos.x, this.pos.z);
    const safeGroundY = Math.max(supportY, this.pos.y) + 0.02;
    const targetVisY = this.grounded ? safeGroundY : Math.max(supportY + 0.02, this.pos.y);
    this.visualY = THREE.MathUtils.lerp(
      this.visualY,
      targetVisY,
      1 - Math.exp(-(this.grounded ? 48 : 46) * dt)
    );
    if (this.grounded && this.visualY < safeGroundY) this.visualY = safeGroundY;
    this.renderPos.set(this.pos.x, this.visualY, this.pos.z);

    // Project velocity into character local space for 4-way dynamic strafe animation
    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    const lFwd = (this.vel.x * sinY + this.vel.z * cosY) / this.walkSpeed;
    const lStrafe = (this.vel.x * cosY - this.vel.z * sinY) / this.walkSpeed;
    this.localMoveZ = THREE.MathUtils.lerp(this.localMoveZ, THREE.MathUtils.clamp(lFwd, -1.6, 1.8), 1 - Math.exp(-14 * dt));
    this.localMoveX = THREE.MathUtils.lerp(this.localMoveX, THREE.MathUtils.clamp(lStrafe, -1.5, 1.5), 1 - Math.exp(-14 * dt));

    let targetYaw = this.yaw;
    if (this.aimYawOverride !== null) {
      targetYaw = this.aimYawOverride;
    } else if (this.isAiming) {
      targetYaw = camYaw + Math.PI;
    } else if (horizSpeed > 0.25) {
      targetYaw = Math.atan2(this.vel.x, this.vel.z);
    }

    let diff = targetYaw - this.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const turnSpeed = this.isAiming ? 34 : 26;
    const stepYaw = diff * (1 - Math.exp(-turnSpeed * dt));
    this.yaw += stepYaw;
    this.turnRateSmooth = THREE.MathUtils.lerp(
      this.turnRateSmooth,
      THREE.MathUtils.clamp(diff, -1.6, 1.6),
      1 - Math.exp(-14 * dt)
    );

    this.anim.root.position.copy(this.renderPos);
    this.anim.root.rotation.y = this.yaw;
  }
}
