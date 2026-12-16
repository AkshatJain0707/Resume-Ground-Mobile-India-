import * as THREE from 'three';
import { GROUPS } from '../physics/Groups.js';
import { MODES, MATCH_PHASES } from '../core/State.js';

export class Destructible {
  constructor(scene, physics, props, fx, stats, state, events, loot, decals = null, timers = null) {
    this.scene = scene;
    this.physics = physics;
    this.props = props;
    this.fx = fx;
    this.stats = stats;
    this.state = state;
    this.events = events;
    this.loot = loot;
    this.decals = decals;
    this.timers = timers;

    this.entries = new Map();
    this.holoCards = [];
    this.disposables = [];

    this._holoGeo = new THREE.BoxGeometry(1.05, 0.68, 0.05);
    this._holoMat = new THREE.MeshStandardMaterial({
      color: 0x22e6ff,
      emissive: 0x22e6ff,
      emissiveIntensity: 1.85,
      roughness: 0.14,
      metalness: 0.82,
      transparent: true,
      opacity: 0.92,
    });
    this._hitProxyMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false,
    });

    // Vault Unlock Sky Beacon (120m tall pillar visible from anywhere)
    const beaconGeo = new THREE.CylinderGeometry(0.55, 0.95, 120, 16, 1, true);
    const beaconMat = new THREE.MeshBasicMaterial({
      color: 0xffd24a,
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.vaultBeacon = new THREE.Mesh(beaconGeo, beaconMat);
    this.vaultBeacon.visible = false;
    this.scene.add(this.vaultBeacon);

    this.disposables.push(this._holoGeo, this._holoMat, this._hitProxyMat, beaconGeo, beaconMat);

    this._box = new THREE.Box3();
    this._center = new THREE.Vector3();
    this._size = new THREE.Vector3();

    this._initEntries();
  }

  _initEntries() {
    for (const [id, lm] of this.props.landmarks.entries()) {
      const cfg = lm.cfg;

      // Add an invisible generous hit-proxy volume inside each destroyable prop
      // so rapid shots never slip through gaps between racks/books/shelves.
      if (cfg.destroyable) {
        const [hx, hy, hz] = cfg.colliderHalf;
        const proxyGeo = new THREE.BoxGeometry(hx * 2.05, hy * 2.1, hz * 2.15);
        const proxy = new THREE.Mesh(proxyGeo, this._hitProxyMat);
        proxy.position.set(0, hy, 0);
        lm.group.add(proxy);
        lm.hitProxy = proxy;
        this.disposables.push(proxyGeo);
      }

      lm.group.traverse((child) => {
        if (child.isMesh) {
          child.userData.stationId = id;
          child.userData.isWeakPoint = child === lm.weakPointMesh;
        }
      });

      const [hx, hy, hz] = cfg.colliderHalf;
      const cos = Math.cos(cfg.rotY);
      const sin = Math.sin(cfg.rotY);
      const rhx = Math.abs(hx * cos) + Math.abs(hz * sin);
      const rhz = Math.abs(hx * sin) + Math.abs(hz * cos);
      const colliderObj = this.physics.addStaticBox(
        cfg.pos[0],
        hy,
        cfg.pos[1],
        rhx,
        hy,
        rhz,
        GROUPS.PROP | GROUPS.CAMERA_BLOCK
      );

      if (cfg.isVault) {
        this.vaultBeacon.position.set(cfg.pos[0], 60, cfg.pos[1]);
      }

      this.entries.set(id, {
        id,
        lm,
        cfg,
        hp: cfg.hp,
        maxHp: cfg.hp,
        destroyed: false,
        stage: 0, // 0=intact, 1=<66%, 2=<33%
        flickerTimer: 0,
        hitFlashTimer: 0,
        smokeTimer: 0,
        vaultOpenProgress: 0,
        colliderObj,
      });
    }
  }

  reset() {
    for (const h of this.holoCards) this.scene.remove(h.mesh);
    this.holoCards = [];
    this.vaultBeacon.visible = false;

    for (const entry of this.entries.values()) {
      entry.hp = entry.maxHp;
      entry.destroyed = false;
      entry.stage = 0;
      entry.flickerTimer = 0;
      entry.hitFlashTimer = 0;
      entry.smokeTimer = 0;
      entry.vaultOpenProgress = 0;
      entry.lm.group.visible = true;
      entry.lm.group.scale.setScalar(1);

      if (!entry.colliderObj) {
        const [hx, hy, hz] = entry.cfg.colliderHalf;
        const cos = Math.cos(entry.cfg.rotY);
        const sin = Math.sin(entry.cfg.rotY);
        entry.colliderObj = this.physics.addStaticBox(
          entry.cfg.pos[0],
          hy,
          entry.cfg.pos[1],
          Math.abs(hx * cos) + Math.abs(hz * sin),
          hy,
          Math.abs(hx * sin) + Math.abs(hz * cos),
          GROUPS.PROP | GROUPS.CAMERA_BLOCK
        );
      }

      const ringColor = entry.cfg.isVault ? 0xff3355 : entry.cfg.accent;
      entry.lm.ringMat.color.setHex(ringColor);
      entry.lm.ringMat.emissive.setHex(ringColor);

      if (entry.lm.weakPointMesh?.material?.emissive) {
        entry.lm.weakPointMesh.material.emissive.setHex(entry.cfg.accent);
      }

      if (entry.cfg.isVault && entry.lm.group.userData.vaultParts) {
        const vp = entry.lm.group.userData.vaultParts;
        vp.leftDoor.position.x = -0.68;
        vp.rightDoor.position.x = 0.68;
        vp.lockRing.visible = true;
        vp.lockWheel.visible = true;
        vp.lockMat.color.setHex(0xff3355);
        vp.lockMat.emissive.setHex(0xff3355);
      }
    }
  }

  collectTargets(out) {
    for (const entry of this.entries.values()) {
      if (!entry.destroyed && entry.cfg.destroyable) {
        if (entry.lm.weakPointMesh) out.push(entry.lm.weakPointMesh);
        if (entry.lm.hitProxy) out.push(entry.lm.hitProxy);
        else if (!entry.lm.weakPointMesh) out.push(entry.lm.group);
      }
    }
  }

  damageInRadius(pos, radius, amount) {
    for (const entry of this.entries.values()) {
      if (entry.destroyed || !entry.cfg.destroyable) continue;
      const d = Math.hypot(pos.x - entry.cfg.pos[0], pos.z - entry.cfg.pos[1]);
      if (d <= radius + 1.8) {
        this.applyDamage(entry.id, amount, pos);
      }
    }
  }

  applyDamage(id, amount, hitPoint) {
    const entry = this.entries.get(id);
    if (!entry || entry.destroyed || !entry.cfg.destroyable) return null;

    entry.hp = Math.max(0, entry.hp - amount);
    entry.hitFlashTimer = 0.08;
    const ratio = entry.hp / entry.maxHp;

    if (ratio <= 0.66 && entry.stage < 1) {
      entry.stage = 1;
      entry.flickerTimer = 0.45;
      this.fx.spawnSparks(hitPoint, 0xffd24a, 18);
      this.fx.spawnSmoke(hitPoint, 4);
      this.events.emit('sfx:crack');
      if (entry.lm.weakPointMesh?.material?.emissive) {
        entry.lm.weakPointMesh.material.emissive.setHex(0xffd24a);
      }
    } else if (ratio <= 0.33 && entry.stage < 2) {
      entry.stage = 2;
      entry.flickerTimer = 0.85;
      this.fx.spawnSparks(hitPoint, 0xff3355, 24);
      this.fx.spawnSmoke(hitPoint, 6);
      this.events.emit('sfx:crack');
      if (entry.lm.weakPointMesh?.material?.emissive) {
        entry.lm.weakPointMesh.material.emissive.setHex(0xff3355);
      }
    }

    if (entry.hp <= 0) {
      this._shatter(entry, 380);
    }
    return entry;
  }

  unlockAllForShowdown() {
    for (const entry of this.entries.values()) {
      if (entry.cfg.destroyable && !entry.destroyed) {
        entry.destroyed = true;
        entry.hp = 0;
        entry.lm.group.visible = false;
        if (entry.colliderObj) {
          this.physics.removeBody(entry.colliderObj);
          entry.colliderObj = null;
        }
        entry.lm.ringMat.color.setHex(0x37ff8b);
        entry.lm.ringMat.emissive.setHex(0x37ff8b);
        this.state.resolvedIds.add(entry.id);
        this.events.emit('station:resolved', entry.id);
      }
    }
    this.state.resolvedQueries = this.state.resolvedIds.size;
    this.state.vaultUnlocked = true;
    this.vaultBeacon.visible = true;
    const vault = this.entries.get('VAULT_DOOR');
    if (vault) {
      vault.lm.ringMat.color.setHex(0xffd24a);
      vault.lm.ringMat.emissive.setHex(0xffd24a);
      const vp = vault.lm.group.userData.vaultParts;
      if (vp) {
        vp.lockMat.color.setHex(0xffd24a);
        vp.lockMat.emissive.setHex(0xffd24a);
      }
    }
  }

  completeVaultFinale() {
    const best = this.entries.get('VAULT_DOOR');
    if (!best || this.state.databaseLocked) return;
    this.state.databaseLocked = true;
    this.state.phase = MATCH_PHASES.FINALE;
    const vaultCenter = new THREE.Vector3(best.cfg.pos[0], 1.6, best.cfg.pos[1] - 0.8);
    this.fx.spawnSparks(vaultCenter, 0xffd24a, 65);
    this.fx.spawnShockwave(vaultCenter, 0xffd24a, 16);
    this.fx.spawnShockwave(vaultCenter, 0x22e6ff, 9.5);
    this.fx.spawnSmoke(vaultCenter, 6);
    this.events.emit('fx:cameraShake', 0.34);
    best.lm.ringMat.color.setHex(0x37ff8b);
    best.lm.ringMat.emissive.setHex(0x37ff8b);
    this.events.emit('sfx:finale');
    this.events.emit('feed:push', 'DATABASE LOCKED: CLEAN SWEEP');
    this.events.emit('ui:toast', { text: 'DATABASE LOCKED: CLEAN SWEEP!', type: 'gold' });
    if (best.colliderObj) {
      this.physics.removeBody(best.colliderObj);
      best.colliderObj = null;
    }
    const openFinale = () => this.events.emit('resume:openCard', { stationId: best.id, isFinale: true });
    if (this.timers) this.timers.after(1.35, openFinale);
    else setTimeout(openFinale, 1350);
  }

  interactNearest(playerPos, showdownBoss = null) {
    let best = null;
    let bestDist = Infinity;
    for (const entry of this.entries.values()) {
      const d = Math.hypot(playerPos.x - entry.lm.ringPos.x, playerPos.z - entry.lm.ringPos.z);
      if (d <= 2.8 && d < bestDist) {
        bestDist = d;
        best = entry;
      }
    }
    if (!best) return false;

    if (best.cfg.isVault) {
      if (!this.state.vaultUnlocked) {
        const rem = this.state.totalQueries - this.state.resolvedQueries;
        this.events.emit('ui:toast', {
          text: `Vault Locked — Resolve ${rem} more Open ${rem === 1 ? 'Query' : 'Queries'}`,
          type: 'danger',
        });
        return true;
      }
      if (showdownBoss && !showdownBoss.defeated) {
        if (!showdownBoss.active) {
          showdownBoss.spawn();
        } else {
          this.events.emit('ui:toast', {
            text: 'Defeat AUDIT-PRIME to breach the Vault Bunker!',
            type: 'danger',
          });
        }
        return true;
      }
      if (!this.state.databaseLocked) {
        this.completeVaultFinale();
      } else {
        this.events.emit('resume:openCard', { stationId: best.id, isFinale: true });
      }
      return true;
    }

    if (best.cfg.destroyable && !best.destroyed) {
      if (this.state.mode === MODES.RECRUITER_FAST) {
        best.flickerTimer = 0.28;
        this.fx.spawnSparks(best.lm.group.position.clone().add(new THREE.Vector3(0, 1.3, 0)), best.cfg.accent, 22);
        this.events.emit('sfx:crack');
        const doShatter = () => {
          if (!best.destroyed) this._shatter(best, 380);
        };
        if (this.timers) this.timers.after(0.22, doShatter);
        else setTimeout(doShatter, 220);
      } else {
        this.events.emit('ui:toast', {
          text: `Shoot ${best.cfg.id} to destroy & resolve query!`,
          type: 'cyan',
        });
      }
      return true;
    }

    this.events.emit('resume:openCard', { stationId: best.id, isFinale: false });
    return true;
  }

  _shatter(entry, cardDelayMs = 380) {
    if (entry.destroyed) return;
    entry.destroyed = true;
    entry.hp = 0;
    entry.lm.group.updateMatrixWorld(true);
    this._box.setFromObject(entry.lm.group);
    this._box.getCenter(this._center);
    this._box.getSize(this._size);

    entry.lm.group.visible = false;
    this.decals?.releaseForStation(entry.id);
    if (entry.colliderObj) {
      this.physics.removeBody(entry.colliderObj);
      entry.colliderObj = null;
    }

    this.fx.spawnShatter(this._center, this._size, entry.cfg.accent);
    this.events.emit('sfx:shatter');
    this.events.emit('fx:cameraShake', 0.26);
    this.events.emit('fx:slowmo', { scale: 0.35, duration: 0.24 });

    // Drop 3 Data Chips + 50% Audit Pack around shattered landmark
    if (this.loot) {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.4;
        this.loot.spawn('chip', this._center.x + Math.cos(a) * 1.9, this._center.z + Math.sin(a) * 1.9);
      }
      if (Math.random() < 0.5) {
        this.loot.spawn('medkit', this._center.x + 1.4, this._center.z - 1.2);
      }
    }

    // Floating Holo-Card rising from debris
    const holo = new THREE.Mesh(this._holoGeo, this._holoMat);
    holo.position.set(this._center.x, 0.9, this._center.z);
    this.scene.add(holo);
    this.holoCards.push({ mesh: holo, baseY: 1.55, phase: Math.random() * Math.PI });

    entry.lm.ringMat.color.setHex(0x37ff8b);
    entry.lm.ringMat.emissive.setHex(0x37ff8b);

    if (!this.state.resolvedIds.has(entry.id)) {
      this.state.resolvedIds.add(entry.id);
      this.state.resolvedQueries = this.state.resolvedIds.size;
      this.stats.addXp(50, `${entry.cfg.section} Query`);
      this.events.emit('feed:push', `QUERY RESOLVED: ${entry.cfg.section.toUpperCase()}`);
      this.events.emit('station:resolved', entry.id);
    }

    if (this.state.resolvedQueries >= this.state.totalQueries && !this.state.vaultUnlocked) {
      this.state.vaultUnlocked = true;
      this.vaultBeacon.visible = true;
      const vault = this.entries.get('VAULT_DOOR');
      if (vault) {
        vault.lm.ringMat.color.setHex(0xffd24a);
        vault.lm.ringMat.emissive.setHex(0xffd24a);
        const vp = vault.lm.group.userData.vaultParts;
        if (vp) {
          vp.lockMat.color.setHex(0xffd24a);
          vp.lockMat.emissive.setHex(0xffd24a);
        }
      }
      this.events.emit('ui:toast', {
        text: 'ALL 7 QUERIES RESOLVED — VAULT BUNKER UNLOCKED!',
        type: 'gold',
      });
      this.events.emit('sfx:unlock');
    }

    // Never auto-open full-screen resume modals while the player is rapidly clicking/shooting;
    // highlight the unlocked section and let [E] open it deliberately!
    this.events.emit('ui:toast', {
      text: `✓ ${entry.cfg.section} Unlocked! Walk to Ring & Press [E] to Read`,
      type: 'green',
    });
  }

  getNearestPrompt(playerPos) {
    let best = null;
    let bestDist = Infinity;
    for (const entry of this.entries.values()) {
      const d = Math.hypot(playerPos.x - entry.lm.ringPos.x, playerPos.z - entry.lm.ringPos.z);
      if (d <= 2.8 && d < bestDist) {
        bestDist = d;
        best = entry;
      }
    }
    return best;
  }

  update(dt, elapsed) {
    for (const entry of this.entries.values()) {
      if (!entry.destroyed) {
        if (entry.hitFlashTimer > 0) {
          entry.hitFlashTimer -= dt;
          const s = 1 + entry.hitFlashTimer * 0.4;
          entry.lm.group.scale.set(s, 1 / Math.sqrt(s), s);
        } else {
          entry.lm.group.scale.setScalar(1);
        }

        if (entry.flickerTimer > 0) {
          entry.flickerTimer -= dt;
          entry.lm.group.visible = Math.floor(elapsed * 26) % 2 === 0;
          if (entry.flickerTimer <= 0) entry.lm.group.visible = true;
        }

        if (entry.stage >= 2) {
          entry.smokeTimer -= dt;
          if (entry.smokeTimer <= 0) {
            entry.smokeTimer = 0.55;
            this.fx.spawnSmoke(
              new THREE.Vector3(entry.cfg.pos[0], 1.5, entry.cfg.pos[1]),
              1
            );
          }
        }
      }

      if (entry.cfg.isVault && this.state.databaseLocked && entry.vaultOpenProgress < 1) {
        entry.vaultOpenProgress = Math.min(1, entry.vaultOpenProgress + dt * 1.2);
        const vp = entry.lm.group.userData.vaultParts;
        if (vp) {
          vp.leftDoor.position.x = -0.68 - entry.vaultOpenProgress * 1.15;
          vp.rightDoor.position.x = 0.68 + entry.vaultOpenProgress * 1.15;
          vp.lockRing.visible = false;
          vp.lockWheel.visible = false;
        }
      }

      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 2.8);
      entry.lm.ringMat.emissiveIntensity = 1.2 + pulse * 0.7;
    }

    if (this.vaultBeacon.visible) {
      this.vaultBeacon.rotation.y += dt * (this.state.databaseLocked ? 3.2 : 0.8);
    }

    for (const h of this.holoCards) {
      h.mesh.position.y = THREE.MathUtils.lerp(h.mesh.position.y, h.baseY + Math.sin(elapsed * 2.4 + h.phase) * 0.14, 4 * dt);
      h.mesh.rotation.y += dt * 1.4;
    }
  }

  dispose() {
    for (const h of this.holoCards) this.scene.remove(h.mesh);
    this.scene.remove(this.vaultBeacon);
    for (const d of this.disposables) d.dispose();
  }
}
