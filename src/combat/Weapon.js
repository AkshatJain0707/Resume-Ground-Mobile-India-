import * as THREE from 'three';
import { GROUPS, packGroups } from '../physics/Groups.js';
import { Damage } from './Damage.js';
import { WEAPONS_CONFIG } from './Weapons.config.js';

export class Weapon {
  constructor(physics, cameraRig, fx, decals, tracers, projectiles, events) {
    this.physics = physics;
    this.cameraRig = cameraRig;
    this.fx = fx;
    this.decals = decals;
    this.tracers = tracers;
    this.projectiles = projectiles;
    this.events = events;

    this.fireTimer = 0;
    this.reloadTimer = 0;
    this.swapTimer = 0;
    this.meleeTimer = 0;
    this.burstShots = 0;
    this.shotCounter = 0;
    this.bloomSpread = 0;
    this.prevFireDown = false;
    this.spreadDeg = 2.2;

    this.raycaster = new THREE.Raycaster();
    this._aimOrigin = new THREE.Vector3();
    this._aimDir = new THREE.Vector3();
    this._muzzlePos = new THREE.Vector3();
    this._shotDir = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0);
    this._right = new THREE.Vector3();
    this._camUp = new THREE.Vector3();
    this._endPoint = new THREE.Vector3();
    this._hitNormal = new THREE.Vector3();
    this._empStart = new THREE.Vector3();
    this._meleeHit = new THREE.Vector3();
    this._targets = [];
  }

  startReload(inventory) {
    const slot = inventory.getActive();
    if (this.reloadTimer > 0 || slot.mag >= slot.cfg.magSize || slot.reserve <= 0) return;
    this.reloadTimer = slot.cfg.reloadTime / (1 + inventory.reloadBonus);
    this.events.emit('sfx:reload');
  }

  swapWeapon(slotIdx, inventory, anim) {
    if (slotIdx === inventory.activeSlot || slotIdx < 0 || slotIdx >= inventory.slots.length) return;
    inventory.activeSlot = slotIdx;
    this.reloadTimer = 0;
    this.swapTimer = inventory.getActive().cfg.swapTime;
    anim.setWeaponSlot(slotIdx);
    this.events.emit('sfx:swap');
  }

  triggerMelee(playerPos, anim, destructibles, bots, showdownBoss = null) {
    if (this.meleeTimer > 0) return;
    const m = WEAPONS_CONFIG.melee;
    this.meleeTimer = m.cooldown;
    anim.triggerMelee();
    this.events.emit('sfx:melee');

    this.cameraRig.getAimRay(this._aimOrigin, this._aimDir);
    this._meleeHit.copy(playerPos).addScaledVector(this._aimDir, 1.4);
    this._meleeHit.y += 1.0;

    destructibles.damageInRadius(this._meleeHit, m.range + 0.6, m.damage);
    for (const bot of bots) {
      if (bot.alive && bot.pos.distanceTo(this._meleeHit) <= m.range) {
        bot.takeDamage(m.damage, false);
        this.events.emit('ui:hitmarker', { weak: false });
      }
    }
    if (showdownBoss && showdownBoss.alive && showdownBoss.pos.distanceTo(this._meleeHit) <= m.range + 1.8) {
      showdownBoss.takeDamage(m.damage, false);
      this.events.emit('ui:hitmarker', { weak: false });
    }
  }

  throwEmp(inventory, playerPos) {
    if (inventory.empCount <= 0) return;
    inventory.empCount--;
    this.cameraRig.getAimRay(this._aimOrigin, this._aimDir);
    this._empStart.copy(playerPos).add({ x: 0, y: 1.4, z: 0 });
    this.projectiles.throwEmp(this._empStart, this._aimDir);
    this.events.emit('feed:push', 'EMP GRENADE DEPLOYED');
  }

  update(dt, inputData, inventory, anim, destructibles, bots, playerCtrl, waitingArea = null, showdownBoss = null) {
    const slot = inventory.getActive();
    const cfg = slot.cfg;

    if (this.fireTimer > 0) this.fireTimer = Math.max(0, this.fireTimer - dt);
    if (this.swapTimer > 0) this.swapTimer = Math.max(0, this.swapTimer - dt);
    if (this.meleeTimer > 0) this.meleeTimer = Math.max(0, this.meleeTimer - dt);
    if (this.bloomSpread > 0) this.bloomSpread = Math.max(0, this.bloomSpread - dt * 5.5);

    if (this.reloadTimer > 0) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.reloadTimer = 0;
        const needed = cfg.magSize - slot.mag;
        const take = Math.min(needed, slot.reserve);
        slot.mag += take;
        slot.reserve -= take;
      }
    }

    let baseSpread = inputData.ads ? cfg.adsSpreadDeg : cfg.hipSpreadDeg;
    if (playerCtrl) {
      if (playerCtrl.prone) baseSpread *= 0.55;
      else if (playerCtrl.crouching) baseSpread *= 0.72;
      else if (playerCtrl.speedRatio > 1.05) baseSpread *= 1.5;
      else if (playerCtrl.speedRatio > 0.15) baseSpread *= 1.22;
    }
    this.spreadDeg = THREE.MathUtils.lerp(this.spreadDeg, baseSpread + this.bloomSpread, 1 - Math.exp(-14 * dt));

    const triggerReady = cfg.mode === 'auto' ? inputData.fire : inputData.fire && !this.prevFireDown;
    this.prevFireDown = inputData.fire;

    if (!inputData.fire) {
      this.burstShots = 0;
    }

    if (triggerReady && this.fireTimer <= 0 && this.reloadTimer <= 0 && this.swapTimer <= 0) {
      if (slot.mag <= 0) {
        this.startReload(inventory);
        return;
      }
      this._fireShot(slot, inputData, inventory, anim, destructibles, bots, waitingArea, showdownBoss);
    }
  }

  _fireShot(slot, inputData, inventory, anim, destructibles, bots, waitingArea = null, showdownBoss = null) {
    const isAds = !!(inputData && inputData.ads);
    const cfg = slot.cfg;
    slot.mag--;
    this.fireTimer = 1 / cfg.fireRate;
    this.burstShots++;
    this.shotCounter++;

    const effectiveDeg = isAds ? cfg.adsSpreadDeg + this.bloomSpread * 0.25 : this.spreadDeg;
    const spreadRad = (effectiveDeg * Math.PI) / 180;
    this.cameraRig.getCursorAimRay(inputData?.cursorNdcX || 0, inputData?.cursorNdcY || 0, this._aimOrigin, this._aimDir);
    this._right.crossVectors(this._aimDir, this._up).normalize();
    this._camUp.crossVectors(this._right, this._aimDir).normalize();

    const rx = (Math.random() - 0.5) * 2 * spreadRad;
    const ry = (Math.random() - 0.5) * 2 * spreadRad;
    this._shotDir
      .copy(this._aimDir)
      .addScaledVector(this._right, rx)
      .addScaledVector(this._camUp, ry)
      .normalize();

    const vertRecoil = this.burstShots <= cfg.recoilVertShots ? cfg.recoilVertDeg : cfg.recoilVertDeg * 0.45;
    const horizRecoil = this.burstShots > cfg.recoilVertShots ? (Math.random() - 0.5) * 2 * cfg.recoilHorizDeg : 0;
    this.cameraRig.addRecoil(vertRecoil, horizRecoil);
    this.cameraRig.addShake(0.058);
    this.cameraRig.addFovKick?.(cfg.mode === 'auto' ? 0.65 : 1.45);
    this.bloomSpread = Math.min(2.6, this.bloomSpread + 0.35);

    anim.getMuzzleWorldPos(this._muzzlePos);
    anim.triggerFireImpulse?.();
    this.fx.spawnMuzzleFlash(this._muzzlePos, this._shotDir, cfg.tracerColor);
    this.fx.spawnShell(this._muzzlePos, this._right);
    this.events.emit('sfx:shot', cfg.id);
    this.events.emit('combat:shotFired');

    const worldFilter = packGroups(GROUPS.CAMERA_BLOCK, GROUPS.WORLD);
    const wallHit = this.physics.castRay(
      { x: this._aimOrigin.x, y: this._aimOrigin.y, z: this._aimOrigin.z },
      { x: this._shotDir.x, y: this._shotDir.y, z: this._shotDir.z },
      180,
      worldFilter
    );
    const maxDist = wallHit ? wallHit.toi : 180;

    this._targets.length = 0;
    const inWaiting = !!(waitingArea && waitingArea.active);
    if (inWaiting) {
      for (let i = 0; i < waitingArea.dummies.length; i++) {
        if (waitingArea.dummies[i].mesh.visible) {
          this._targets.push(waitingArea.dummies[i].mesh);
        }
      }
    } else {
      destructibles.collectTargets(this._targets);
      for (let i = 0; i < bots.length; i++) {
        const bot = bots[i];
        if (!bot.alive) continue;
        if (bot.hitProxies && bot.hitProxies.length) {
          for (let j = 0; j < bot.hitProxies.length; j++) this._targets.push(bot.hitProxies[j]);
        } else {
          this._targets.push(bot.hitGroup);
        }
      }
      if (showdownBoss && showdownBoss.alive) {
        this._targets.push(showdownBoss.hitGroup);
      }
    }

    this.raycaster.set(this._aimOrigin, this._shotDir);
    this.raycaster.far = maxDist + 0.35;
    const hits = this.raycaster.intersectObjects(this._targets, inWaiting || !!(showdownBoss && showdownBoss.alive));

    this._endPoint.copy(this._aimOrigin).addScaledVector(this._shotDir, maxDist);
    let tracerColor = cfg.tracerColor;

    if (hits.length > 0) {
      const hit = hits[0];
      this._endPoint.copy(hit.point);
      const ud = hit.object.userData;

      if (ud && ud.waitDummyIdx !== undefined && waitingArea) {
        const d = waitingArea.dummies[ud.waitDummyIdx];
        if (d && d.mesh.visible) {
          const dmg = Damage.computeWeaponDamage(cfg, hit.distance, true);
          d.hp = Math.max(0, d.hp - dmg);
          this.fx.spawnSparks(hit.point, 0xff3df0, 14);
          this.cameraRig.addHitConfirmPulse?.(true);
          this.events.emit('ui:hitmarker', { weak: true });
          this.events.emit('ui:damageNumber', { worldPos: hit.point.clone(), amount: dmg, weak: true });
          if (d.hp <= 0) {
            d.mesh.visible = false;
            d.respawnTimer = 4.0;
            this.fx.spawnShatter(hit.point, { x: 1.1, y: 1.1, z: 1.1 }, 0xff3df0);
            this.events.emit('sfx:shatter');
            this.events.emit('ui:toast', { text: `Skill Target Cleared: ${d.label}`, type: 'cyan' });
          }
        }
      } else if (ud && ud.boss) {
        this.events.emit('combat:shotHit');
        const isWeak = !!ud.isWeakPoint;
        if (isWeak) tracerColor = 0xffd24a;
        const dmg = Damage.computeWeaponDamage(cfg, hit.distance, isWeak);
        ud.boss.takeDamage(dmg, isWeak);
        this._hitNormal.copy(this._shotDir).negate();
        this.fx.spawnSparks(hit.point, isWeak ? 0xffd24a : 0x22e6ff, isWeak ? 18 : 11, this._hitNormal);
        if (isWeak) this.fx.spawnShockwave(hit.point, 0xffd24a, 2.5);
        this.cameraRig.addHitConfirmPulse?.(isWeak);
        this.events.emit('ui:hitmarker', { weak: isWeak });
        this.events.emit('ui:damageNumber', { worldPos: hit.point.clone(), amount: dmg, weak: isWeak });
      } else if (ud && ud.bot) {
        this.events.emit('combat:shotHit');
        const isWeak = !!ud.isWeakPoint;
        if (isWeak) tracerColor = 0xffd24a;
        const dmg = Damage.computeWeaponDamage(cfg, hit.distance, isWeak);
        ud.bot.takeDamage(dmg, isWeak);
        this._hitNormal.copy(this._shotDir).negate();
        this.fx.spawnSparks(hit.point, isWeak ? 0xffd24a : 0xff3355, isWeak ? 16 : 10, this._hitNormal);
        if (isWeak) this.fx.spawnShockwave(hit.point, 0xffd24a, 2.2);
        this.cameraRig.addHitConfirmPulse?.(isWeak);
        this.events.emit('ui:hitmarker', { weak: isWeak });
        this.events.emit('ui:damageNumber', { worldPos: hit.point.clone(), amount: dmg, weak: isWeak });
        this.events.emit('ui:targetHit', {
          name: 'GLITCH DRONE',
          hp: Math.max(0, ud.bot.hp),
          maxHp: ud.bot.maxHp || 40,
          color: '#ff3355',
        });
      } else if (ud && ud.stationId) {
        this.events.emit('combat:shotHit');
        const isWeak = !!ud.isWeakPoint;
        if (isWeak) tracerColor = 0xffd24a;
        const dmg = Damage.computeWeaponDamage(cfg, hit.distance, isWeak);
        const entry = destructibles.applyDamage(ud.stationId, dmg, hit.point, isWeak);
        this._hitNormal.copy(this._shotDir).negate();
        this.fx.spawnSparks(hit.point, isWeak ? 0xffd24a : 0x22e6ff, isWeak ? 16 : 10, this._hitNormal);
        if (isWeak) this.fx.spawnShockwave(hit.point, 0xffd24a, 2.4);
        this.cameraRig.addHitConfirmPulse?.(isWeak);
        if (entry && !entry.destroyed) {
          const surf = entry.cfg.surface || (entry.cfg.id === 'BOOKSHELF' ? 'wood' : entry.cfg.id === 'MONITOR_WALL' ? 'glass' : 'metal');
          this.decals.spawn(hit.point, this._hitNormal, surf, entry.lm.group, entry.id);
        }
        this.events.emit('ui:hitmarker', { weak: isWeak });
        this.events.emit('ui:damageNumber', { worldPos: hit.point.clone(), amount: dmg, weak: isWeak });
        if (entry) {
          this.events.emit('ui:targetHit', {
            name: `${entry.cfg.id} (${entry.cfg.section})`,
            hp: entry.hp,
            maxHp: entry.maxHp,
            color: '#22e6ff',
          });
        }
      }
    } else if (wallHit) {
      this._hitNormal.copy(this._shotDir).negate();
      this.fx.spawnSparks(this._endPoint, 0x22e6ff, 8, this._hitNormal);
      this.decals.spawn(this._endPoint, this._hitNormal, 'concrete', null, null);
    }

    // Spawn luminous 400 m/s energy tracer on every shot for dynamic gunfire feedback
    this.tracers.spawn(this._muzzlePos, this._endPoint, tracerColor);

    if (slot.mag === 0 && slot.reserve > 0) {
      this.startReload(inventory);
    }
  }
}
