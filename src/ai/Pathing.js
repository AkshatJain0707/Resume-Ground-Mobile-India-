export const Pathing = {
  steerToward(pos, targetX, targetZ, speed, dt) {
    const dx = targetX - pos.x;
    const dz = targetZ - pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.1) return 0;
    const step = Math.min(dist, speed * dt);
    pos.x += (dx / dist) * step;
    pos.z += (dz / dist) * step;
    return Math.atan2(dx, dz);
  },
};
