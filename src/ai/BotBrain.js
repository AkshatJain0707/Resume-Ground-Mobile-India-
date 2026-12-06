import { Pathing } from './Pathing.js';

export const BotBrain = {
  updateAI(bot, dt, playerPos, playerVelocity, projectiles) {
    if (!bot.alive) return;

    if (bot.stunTimer > 0) {
      bot.stunTimer = Math.max(0, bot.stunTimer - dt);
      return;
    }

    const dx = playerPos.x - bot.pos.x;
    const dz = playerPos.z - bot.pos.z;
    const dist = Math.hypot(dx, dz);

    // Detection: 100 deg cone up to 25m, or 12m hearing radius
    let seesPlayer = false;
    if (dist <= 12) {
      seesPlayer = true;
    } else if (dist <= 25 && dist > 0.01) {
      const fx = Math.sin(bot.yaw);
      const fz = Math.cos(bot.yaw);
      const dot = (dx / dist) * fx + (dz / dist) * fz;
      const halfConeCos = Math.cos((50 * Math.PI) / 180);
      if (dot >= halfConeCos) seesPlayer = true;
    }

    if (seesPlayer) {
      bot.alerted = true;
    } else if (dist > 34) {
      bot.alerted = false;
    }

    if (bot.alerted) {
      // Chase at 5.5 m/s until within 11m stand-off range
      if (dist > 11) {
        bot.yaw = Pathing.steerToward(bot.pos, playerPos.x, playerPos.z, 5.5, dt);
      } else {
        bot.yaw = Math.atan2(dx, dz);
      }

      if (!bot.hasAcquired) {
        bot.hasAcquired = true;
        bot.fireCooldown = 0.8; // First-shot delay 0.8s
      }

      bot.fireCooldown -= dt;
      if (bot.fireCooldown <= 0 && dist <= 28) {
        bot.fireCooldown = 1.2;
        const aimPos = playerPos.clone().addScaledVector(playerVelocity, 0.15);
        aimPos.y += 1.1;
        const dir = aimPos.sub(bot.pos).normalize();
        // Spread grows with distance
        const spread = 0.02 + Math.min(0.1, dist * 0.003);
        dir.x += (Math.random() - 0.5) * spread;
        dir.y += (Math.random() - 0.5) * spread * 0.5;
        dir.z += (Math.random() - 0.5) * spread;
        dir.normalize();
        projectiles.spawnBotPulse(bot.pos.clone(), dir, 6, 20);
      }
    } else {
      bot.hasAcquired = false;
      // Patrol around home point at 3.5 m/s
      const pDist = Math.hypot(bot.patrolTarget.x - bot.pos.x, bot.patrolTarget.z - bot.pos.z);
      if (pDist < 1.2) {
        const a = Math.random() * Math.PI * 2;
        const r = 4 + Math.random() * 6;
        bot.patrolTarget.x = bot.home.x + Math.cos(a) * r;
        bot.patrolTarget.z = bot.home.z + Math.sin(a) * r;
      }
      bot.yaw = Pathing.steerToward(bot.pos, bot.patrolTarget.x, bot.patrolTarget.z, 3.5, dt);
    }
  },
};
