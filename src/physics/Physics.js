import RAPIER from '@dimforge/rapier3d-compat';
import { GROUPS, packGroups } from './Groups.js';

export class Physics {
  constructor() {
    this.RAPIER = RAPIER;
    this.world = null;
    this.controller = null;
    this.colliderToEntity = new Map();
  }

  async init() {
    await RAPIER.init();
    this.world = new RAPIER.World({ x: 0, y: -20, z: 0 });
    this.controller = this.world.createCharacterController(0.03);
    this.controller.enableAutostep(0.75, 0.2, true);
    this.controller.setMaxSlopeClimbAngle((64 * Math.PI) / 180);
    this.controller.setMinSlopeSlideAngle((68 * Math.PI) / 180);
    this.controller.enableSnapToGround(0.28);

    this.vehicleController = this.world.createCharacterController(0.05);
    this.vehicleController.enableAutostep(0.55, 0.28, true);
    this.vehicleController.setMaxSlopeClimbAngle((58 * Math.PI) / 180);
    this.vehicleController.setMinSlopeSlideAngle((64 * Math.PI) / 180);
  }

  addTerrainTrimesh(geometry) {
    const pos = geometry.attributes.position.array;
    const idx = geometry.index ? geometry.index.array : null;
    let indices;
    if (idx) {
      indices = new Uint32Array(idx);
    } else {
      indices = new Uint32Array(pos.length / 3);
      for (let i = 0; i < indices.length; i++) indices[i] = i;
    }
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const desc = RAPIER.ColliderDesc.trimesh(new Float32Array(pos), indices);
    desc.setCollisionGroups(
      packGroups(GROUPS.WORLD | GROUPS.CAMERA_BLOCK, GROUPS.PLAYER | GROUPS.BOT | GROUPS.CAMERA_BLOCK)
    );
    return this.world.createCollider(desc, body);
  }

  addStaticBox(x, y, z, hx, hy, hz, groupMask = GROUPS.WORLD | GROUPS.CAMERA_BLOCK, entity = null) {
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z));
    const desc = RAPIER.ColliderDesc.cuboid(hx, hy, hz);
    desc.setCollisionGroups(packGroups(groupMask, 0xffff));
    const col = this.world.createCollider(desc, body);
    if (entity) this.colliderToEntity.set(col.handle, entity);
    return { body, collider: col };
  }

  createPlayerCapsule(x, y, z, radius = 0.35, halfHeight = 0.5) {
    const bodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, z);
    const body = this.world.createRigidBody(bodyDesc);
    const colDesc = RAPIER.ColliderDesc.capsule(halfHeight, radius);
    colDesc.setCollisionGroups(packGroups(GROUPS.PLAYER, GROUPS.WORLD | GROUPS.PROP | GROUPS.BOT));
    const collider = this.world.createCollider(colDesc, body);
    return { body, collider };
  }

  createBotCapsule(x, y, z, radius = 0.45, entity = null) {
    const bodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, z);
    const body = this.world.createRigidBody(bodyDesc);
    const colDesc = RAPIER.ColliderDesc.sphere(radius);
    colDesc.setCollisionGroups(packGroups(GROUPS.BOT, GROUPS.WORLD | GROUPS.PLAYER | GROUPS.PROP));
    const collider = this.world.createCollider(colDesc, body);
    if (entity) this.colliderToEntity.set(collider.handle, entity);
    return { body, collider };
  }

  createVehicleCollider(x, y, z, radius = 0.72, halfHeight = 0.35) {
    const bodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, z);
    const body = this.world.createRigidBody(bodyDesc);
    const colDesc = RAPIER.ColliderDesc.capsule(halfHeight, radius);
    // Membership 0 keeps bike sweep non-intrusive for weapon/camera rays while sweeping against WORLD & PROP
    colDesc.setCollisionGroups(packGroups(0, 0));
    const collider = this.world.createCollider(colDesc, body);
    return { body, collider };
  }

  removeBody(entry) {
    if (!entry) return;
    if (entry.collider) this.colliderToEntity.delete(entry.collider.handle);
    if (entry.body) this.world.removeRigidBody(entry.body);
  }

  movePlayer(collider, body, desiredDelta) {
    const filter = packGroups(GROUPS.PLAYER, GROUPS.WORLD | GROUPS.PROP | GROUPS.BOT);
    this.controller.computeColliderMovement(collider, desiredDelta, undefined, filter);
    const corr = this.controller.computedMovement();
    const cur = body.translation();
    const nx = cur.x + corr.x;
    const ny = cur.y + corr.y;
    const nz = cur.z + corr.z;
    body.setNextKinematicTranslation({ x: nx, y: ny, z: nz });
    return {
      x: nx,
      y: ny,
      z: nz,
      grounded: this.controller.computedGrounded(),
      moved: corr,
    };
  }

  moveVehicle(collider, body, desiredDelta) {
    const filter = packGroups(GROUPS.PLAYER, GROUPS.WORLD | GROUPS.PROP);
    this.vehicleController.computeColliderMovement(collider, desiredDelta, undefined, filter);
    const corr = this.vehicleController.computedMovement();
    const cur = body.translation();
    const nx = cur.x + corr.x;
    const ny = cur.y + corr.y;
    const nz = cur.z + corr.z;
    body.setNextKinematicTranslation({ x: nx, y: ny, z: nz });
    const collided = this.vehicleController.numComputedCollisions() > 0;
    return {
      x: nx,
      y: ny,
      z: nz,
      moved: corr,
      collided,
    };
  }

  isSegmentClear(from, to, filterGroups = packGroups(GROUPS.PLAYER, GROUPS.WORLD | GROUPS.PROP)) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dz = to.z - from.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 0.05) return true;
    const hit = this.castRay(
      { x: from.x, y: from.y, z: from.z },
      { x: dx / dist, y: dy / dist, z: dz / dist },
      dist,
      filterGroups
    );
    return !hit || hit.toi >= dist - 0.1;
  }

  castRay(orig, dir, maxDist, filterGroups, excludeCollider = null) {
    const ray = new RAPIER.Ray(orig, dir);
    const hit = this.world.castRay(ray, maxDist, true, undefined, filterGroups, excludeCollider);
    if (!hit) return null;
    return {
      toi: hit.timeOfImpact,
      collider: hit.collider,
      entity: this.colliderToEntity.get(hit.collider.handle) || null,
    };
  }

  step(dt) {
    this.world.timestep = Math.min(dt, 0.05);
    this.world.step();
  }
}
