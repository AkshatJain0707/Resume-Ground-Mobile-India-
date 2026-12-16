import * as THREE from 'three';
import { Pathing } from './Pathing.js';

export const BotBrain = {
  updateAI(bot, dt, playerPos, playerVelocity, projectiles) {
    if (!bot.alive) return;

    if (bot.stunTimer > 0) {
      bot.stunTimer = Math.max(0, bot.stunTimer - dt);
      bot.bankRoll = THREE.MathUtils.lerp(bot.bankRoll, 0, 1 - Math.exp(-8 * dt));
      bot.pitchTilt = THREE.MathUtils.lerp(bot.pitchTilt, 0, 1 - Math.exp(-8 * dt));
      return;
    }

    if (bot.dashTimer > 0) bot.dashTimer = Math.max(0, bot.dashTimer - dt);
    if (bot.dashCooldown > 0) bot.dashCooldown = Math.max(0, bot.dashCooldown - dt);

    const dx = playerPos.x - bot.pos.x;
    const dz = playerPos.z - bot.pos.z;
    const dist = Math.hypot(dx, dz);

    // Detection: 130 deg forward cone up to 38m, or 20m proximity / bike-noise radius
    let seesPlayer = false;
    if (dist <= 20) {
      seesPlayer = true;
    } else if (dist <= 38 && dist > 0.01) {
      const fx = Math.sin(bot.yaw);
      const fz = Math.cos(bot.yaw);
      const dot = (dx / dist) * fx + (dz / dist) * fz;
      const halfConeCos = Math.cos((65 * Math.PI) / 180);
      if (dot >= halfConeCos) seesPlayer = true;
    }

    if (seesPlayer) {
      bot.alerted = true;
    } else if (dist > 50) {
      bot.alerted = false;
    }

    let moveBank = 0;
    let movePitch = 0;

    if (bot.alerted) {
      const spd = bot.kind === 'blocker' ? 5.2 : 6.8;
      const standOff = bot.kind === 'blocker' ? 9.5 : 12.0;

      // Evasive lateral jet-dash burst every few seconds!
      if (bot.dashCooldown <= 0 && dist < 24) {
        bot.dashTimer = 0.34;
        bot.dashCooldown = bot.kind === 'blocker' ? 3.2 : 2.3;
        bot.dashDir = Math.random() < 0.5 ? 1 : -1;
      }

      if (bot.dashTimer > 0 && dist > 0.1) {
        const dashSpd = bot.kind === 'blocker' ? 11.5 : 14.5;
        const tx = bot.pos.x + (-(dz / dist) * bot.dashDir) * 6.0;
        const tz = bot.pos.z + ((dx / dist) * bot.dashDir) * 6.0;
        Pathing.steerToward(bot.pos, tx, tz, dashSpd, dt);
        bot.yaw = Math.atan2(dx, dz);
        moveBank = bot.dashDir * -0.45;
      } else if (dist > standOff) {
        // Intercept along player travel vector to cut off routes toward stations
        const leadX = playerPos.x + (playerVelocity ? playerVelocity.x * 0.45 : 0);
        const leadZ = playerPos.z + (playerVelocity ? playerVelocity.z * 0.45 : 0);
        bot.yaw = Pathing.steerToward(bot.pos, leadX, leadZ, spd, dt);
        movePitch = 0.22;
      } else {
        // Agile dynamic strafing orbit around target while firing
        if (dist > 0.1) {
          const strafeSpd = bot.kind === 'blocker' ? 2.6 : 4.6;
          const tx = bot.pos.x + (-(dz / dist) * bot.strafeSign) * 3.5;
          const tz = bot.pos.z + ((dx / dist) * bot.strafeSign) * 3.5;
          Pathing.steerToward(bot.pos, tx, tz, strafeSpd, dt);
          moveBank = bot.strafeSign * -0.22;
        }
        bot.yaw = Math.atan2(dx, dz);
      }

      if (!bot.hasAcquired) {
        bot.hasAcquired = true;
        bot.fireCooldown = 0.85;
      }

      bot.fireCooldown -= dt;
      if (bot.fireCooldown <= 0 && dist <= 34) {
        bot.fireCooldown = (bot.kind === 'blocker' ? 1.0 : 1.2) / Math.max(0.65, bot.damageScale || 1.0);
        const aimPos = playerPos.clone().addScaledVector(playerVelocity || { x: 0, y: 0, z: 0 }, 0.14);
        aimPos.y += 1.05;
        const dir = aimPos.sub(bot.pos).normalize();
        const spread = 0.025 + Math.min(0.11, dist * 0.003);
        dir.x += (Math.random() - 0.5) * spread;
        dir.y += (Math.random() - 0.5) * spread * 0.5;
        dir.z += (Math.random() - 0.5) * spread;
        dir.normalize();
        const dmg = Math.round((bot.kind === 'blocker' ? 7 : 5) * (bot.damageScale || 1.0));
        projectiles.spawnBotPulse(bot.pos.clone(), dir, dmg, 21);
      }
    } else {
      bot.hasAcquired = false;
      const pDist = Math.hypot(bot.patrolTarget.x - bot.pos.x, bot.patrolTarget.z - bot.pos.z);
      if (pDist < 1.2) {
        const a = Math.random() * Math.PI * 2;
        const r = 4.0 + Math.random() * 5.5;
        bot.patrolTarget.x = bot.home.x + Math.cos(a) * r;
        bot.patrolTarget.z = bot.home.z + Math.sin(a) * r;
      }
      bot.yaw = Pathing.steerToward(bot.pos, bot.patrolTarget.x, bot.patrolTarget.z, 3.4, dt);
      movePitch = 0.1;
    }

    bot.bankRoll = THREE.MathUtils.lerp(bot.bankRoll, moveBank, 1 - Math.exp(-10 * dt));
    bot.pitchTilt = THREE.MathUtils.lerp(bot.pitchTilt, movePitch, 1 - Math.exp(-10 * dt));
  },
};
