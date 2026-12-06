import * as THREE from 'three';
import { RANKS, MODES, MATCH_PHASES } from '../core/State.js';
import { STATIONS } from '../resume/Stations.config.js';
import { Terrain } from '../world/Terrain.js';
import { EMOTE_LIST } from '../player/AnimationGraph.js';
import { Compass } from './Compass.js';
import { Minimap } from './Minimap.js';
import { Feed } from './Feed.js';

export class Hud {
  constructor(rootEl, state, events) {
    this.state = state;
    this.events = events;
    this._offs = [];
    this.emoteOpen = false;

    this.el = document.createElement('div');
    this.el.className = 'cdc-hud';
    this.el.innerHTML = `
      <div class="cdc-letterbox-top" data-lb-top></div>
      <div class="cdc-letterbox-bottom" data-lb-bot></div>
      <div class="cdc-whiteout" data-whiteout></div>
      <div class="cdc-speedlines" data-speedlines></div>

      <div class="cdc-hud-top-left">
        <div class="cdc-panel">
          <div class="cdc-obj-title">CLINICAL TRIAL STATUS</div>
          <div class="cdc-obj-count" data-obj>OPEN QUERIES: 7</div>
          <div class="cdc-rank-row">
            <span data-rank>Rank: Intern</span>
            <span data-xp>0 XP</span>
          </div>
          <div class="cdc-xp-track"><div class="cdc-xp-fill" data-xp-fill></div></div>
          <div class="cdc-zone-badge" data-zone></div>
        </div>
        <div class="cdc-quick-actions">
          <button type="button" class="cdc-btn cdc-btn-gold" data-classic>Classic Resume</button>
          <button type="button" class="cdc-btn" data-map>Map [M]</button>
          <button type="button" class="cdc-btn" data-aim-lock>Aim Lock [L]</button>
          <button type="button" class="cdc-btn" data-hud-audio>Audio</button>
          <button type="button" class="cdc-btn" data-pause>Menu [Esc]</button>
        </div>
      </div>

      <div class="cdc-station-tags" data-tags></div>

      <!-- Final Showdown Boss Integrity HUD -->
      <div class="cdc-boss-hud" data-boss-hud style="display:none">
        <div class="cdc-boss-top">
          <span class="cdc-boss-name" data-boss-name>AUDIT-PRIME · VAULT GUARDIAN</span>
          <span class="cdc-boss-phase" data-boss-phase>PHASE I · BARRIER</span>
        </div>
        <div class="cdc-boss-bar-wrap">
          <div class="cdc-boss-shield" data-boss-shield style="width:100%"></div>
        </div>
        <div class="cdc-boss-bar-wrap is-hp">
          <div class="cdc-boss-hp" data-boss-hp style="width:100%"></div>
        </div>
        <div class="cdc-boss-warn" data-boss-warn style="display:none"></div>
      </div>

      <div class="cdc-target-hp" data-target-hp>
        <div class="cdc-target-row">
          <span data-target-name>TARGET</span>
          <span data-target-val>100 / 100</span>
        </div>
        <div class="cdc-target-track"><div class="cdc-target-fill" data-target-fill></div></div>
      </div>

      <div class="cdc-airdrop-banner" data-airdrop>
        <span data-airdrop-txt></span>
        <button type="button" class="cdc-btn cdc-btn-gold cdc-skip-pill" data-skip-btn style="display:none">Skip</button>
      </div>
      <div class="cdc-toasts" data-toasts></div>

      <div class="cdc-crosshair" data-crosshair>
        <div class="cdc-ch-dot"></div>
        <div class="cdc-ch-tick" data-tick="t" style="left:-1px;width:2px;height:7px;"></div>
        <div class="cdc-ch-tick" data-tick="b" style="left:-1px;width:2px;height:7px;"></div>
        <div class="cdc-ch-tick" data-tick="l" style="top:-1px;height:2px;width:7px;"></div>
        <div class="cdc-ch-tick" data-tick="r" style="top:-1px;height:2px;width:7px;"></div>
      </div>
      <div class="cdc-hitmarker" data-hit></div>
      <div class="cdc-dmg-dir" data-dmg-dir></div>
      <div class="cdc-channel-bar" data-channel>
        <span data-channel-text>Applying...</span>
        <div class="cdc-channel-fill" data-channel-fill></div>
      </div>
      <button type="button" class="cdc-prompt" data-prompt></button>

      <div class="cdc-emote-wheel" data-emote-wheel style="display:none">
        <div class="cdc-emote-title">EMOTES [B]</div>
        <div class="cdc-emote-grid">
          ${EMOTE_LIST.map((e) => `<button type="button" class="cdc-btn cdc-btn-mag" data-emote-id="${e.id}">${e.label}</button>`).join('')}
        </div>
      </div>

      <div class="cdc-hud-bottom-left">
        <div data-feed-host></div>
        <div class="cdc-vitals">
          <div class="cdc-bar-label"><span>SHIELD</span><span data-shield-val>50/50</span></div>
          <div class="cdc-bar-track"><div class="cdc-bar-shield" data-shield-bar style="width:100%"></div></div>
          <div class="cdc-bar-label"><span>INTEGRITY</span><span data-hp-val>100/100</span></div>
          <div class="cdc-bar-track"><div class="cdc-bar-hp" data-hp-bar style="width:100%"></div></div>
          <div class="cdc-consumables-row">
            <button type="button" class="cdc-hud-mini-btn" data-use-med>[3] Audit Pack: 1</button>
            <button type="button" class="cdc-hud-mini-btn" data-use-shield>Shield Cell: 1</button>
          </div>
        </div>
      </div>

      <div class="cdc-hud-bottom-right">
        <div class="cdc-weapon-card">
          <div class="cdc-weapon-slots">
            <button type="button" class="cdc-slot-pill is-active" data-slot="0">[1] QS-7</button>
            <button type="button" class="cdc-slot-pill" data-slot="1">[2] PP-3</button>
          </div>
          <div class="cdc-ammo-row">
            <span class="cdc-ammo-mag" data-ammo-mag>30</span>
            <span class="cdc-ammo-res" data-ammo-res>/ 120 · READY</span>
          </div>
          <div class="cdc-utility-hints">
            <button type="button" class="cdc-hud-mini-btn" data-act-emp>[G] EMP ×2</button>
            <button type="button" class="cdc-hud-mini-btn" data-act-bash>[F] Bash</button>
            <button type="button" class="cdc-hud-mini-btn" data-act-emote>[B] Emote</button>
            <button type="button" class="cdc-hud-mini-btn" data-act-crouch>[C] Crouch</button>
            <button type="button" class="cdc-hud-mini-btn" data-act-prone>[Ctrl] Prone</button>
            <button type="button" class="cdc-hud-mini-btn" data-act-shoulder>[Q] Cam</button>
          </div>
        </div>
      </div>
    `;
    rootEl.appendChild(this.el);

    this.compass = new Compass(this.el);
    this.minimap = new Minimap(this.el, events);
    this.feed = new Feed(this.el.querySelector('[data-feed-host]'), events);

    this.lbTopEl = this.el.querySelector('[data-lb-top]');
    this.lbBotEl = this.el.querySelector('[data-lb-bot]');
    this.whiteoutEl = this.el.querySelector('[data-whiteout]');
    this.speedlinesEl = this.el.querySelector('[data-speedlines]');
    this.objEl = this.el.querySelector('[data-obj]');
    this.rankEl = this.el.querySelector('[data-rank]');
    this.xpEl = this.el.querySelector('[data-xp]');
    this.xpFillEl = this.el.querySelector('[data-xp-fill]');
    this.zoneEl = this.el.querySelector('[data-zone]');
    this.tagsHost = this.el.querySelector('[data-tags]');
    this.bossHudEl = this.el.querySelector('[data-boss-hud]');
    this.bossNameEl = this.el.querySelector('[data-boss-name]');
    this.bossPhaseEl = this.el.querySelector('[data-boss-phase]');
    this.bossShieldEl = this.el.querySelector('[data-boss-shield]');
    this.bossHpEl = this.el.querySelector('[data-boss-hp]');
    this.bossWarnEl = this.el.querySelector('[data-boss-warn]');
    this.targetBoxEl = this.el.querySelector('[data-target-hp]');
    this.targetNameEl = this.el.querySelector('[data-target-name]');
    this.targetValEl = this.el.querySelector('[data-target-val]');
    this.targetFillEl = this.el.querySelector('[data-target-fill]');
    this.airdropEl = this.el.querySelector('[data-airdrop]');
    this.airdropTxtEl = this.el.querySelector('[data-airdrop-txt]');
    this.skipBtn = this.el.querySelector('[data-skip-btn]');
    this.toastsEl = this.el.querySelector('[data-toasts]');
    this.crosshairEl = this.el.querySelector('[data-crosshair]');
    this.ticks = {
      t: this.el.querySelector('[data-tick="t"]'),
      b: this.el.querySelector('[data-tick="b"]'),
      l: this.el.querySelector('[data-tick="l"]'),
      r: this.el.querySelector('[data-tick="r"]'),
    };
    this.hitEl = this.el.querySelector('[data-hit]');
    this.dmgDirEl = this.el.querySelector('[data-dmg-dir]');
    this.channelEl = this.el.querySelector('[data-channel]');
    this.channelTextEl = this.el.querySelector('[data-channel-text]');
    this.channelFillEl = this.el.querySelector('[data-channel-fill]');
    this.promptEl = this.el.querySelector('[data-prompt]');
    this.emoteWheelEl = this.el.querySelector('[data-emote-wheel]');
    this.shieldValEl = this.el.querySelector('[data-shield-val]');
    this.shieldBarEl = this.el.querySelector('[data-shield-bar]');
    this.hpValEl = this.el.querySelector('[data-hp-val]');
    this.hpBarEl = this.el.querySelector('[data-hp-bar]');
    this.useMedBtn = this.el.querySelector('[data-use-med]');
    this.useShieldBtn = this.el.querySelector('[data-use-shield]');
    this.slotEls = [this.el.querySelector('[data-slot="0"]'), this.el.querySelector('[data-slot="1"]')];
    this.ammoMagEl = this.el.querySelector('[data-ammo-mag]');
    this.ammoResEl = this.el.querySelector('[data-ammo-res]');
    this.empBtn = this.el.querySelector('[data-act-emp]');
    this.aimLockBtn = this.el.querySelector('[data-aim-lock]');
    this.audioBtn = this.el.querySelector('[data-hud-audio]');
    this.crouchBtn = this.el.querySelector('[data-act-crouch]');
    this.proneBtn = this.el.querySelector('[data-act-prone]');

    this.stationTags = STATIONS.map((st) => {
      const node = document.createElement('div');
      node.className = 'cdc-station-tag';
      this.tagsHost.appendChild(node);
      return { st, el: node, y: Terrain.getHeightAt(st.pos[0], st.pos[1]) + 3.9 };
    });

    this.hitTimer = 0;
    this.dmgDirTimer = 0;
    this.targetHpTimer = 0;
    this.dmgSourcePos = null;
    this.toasts = [];
    this.dmgNumbers = [];
    this._projVec = new THREE.Vector3();
    this._skipMode = null;

    this.el.querySelector('[data-classic]').addEventListener('click', () => events.emit('ui:openClassic'));
    this.el.querySelector('[data-map]').addEventListener('click', () => events.emit('input:mapToggle'));
    this.el.querySelector('[data-pause]').addEventListener('click', () => events.emit('input:menuToggle'));
    this.aimLockBtn.addEventListener('click', () => events.emit('input:aimLockToggle'));
    this.audioBtn.addEventListener('click', () => events.emit('ui:toggleAudio'));
    this.promptEl.addEventListener('click', () => events.emit('input:interact'));
    this.skipBtn.addEventListener('click', () => {
      if (this._skipMode === 'waiting') events.emit('airdrop:skipWaiting');
      else if (this._skipMode === 'intro') events.emit('airdrop:skipIntro');
    });

    this.slotEls[0].addEventListener('click', () => events.emit('input:weapon', 0));
    this.slotEls[1].addEventListener('click', () => events.emit('input:weapon', 1));
    this.useMedBtn.addEventListener('click', () => events.emit('input:consumable'));
    this.useShieldBtn.addEventListener('click', () => events.emit('input:useShield'));
    this.empBtn.addEventListener('click', () => events.emit('input:grenade'));
    this.el.querySelector('[data-act-bash]').addEventListener('click', () => events.emit('input:melee'));
    this.el.querySelector('[data-act-emote]').addEventListener('click', () => events.emit('input:emoteToggle'));
    this.crouchBtn.addEventListener('click', () => events.emit('input:crouchToggle'));
    this.proneBtn.addEventListener('click', () => events.emit('input:proneToggle'));
    this.el.querySelector('[data-act-shoulder]').addEventListener('click', () => events.emit('input:shoulderSwap'));

    this.emoteWheelEl.querySelectorAll('[data-emote-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.emoteOpen = false;
        this.emoteWheelEl.style.display = 'none';
        events.emit('player:emote', btn.dataset.emoteId);
      });
    });

    this._offs.push(
      events.on('input:pointerlock', (locked) => {
        this.aimLockBtn.textContent = locked ? 'Aim Locked' : 'Aim Lock [L]';
        this.aimLockBtn.classList.toggle('is-active', !!locked);
      }),
      events.on('ui:audioChanged', (on) => {
        this.audioBtn.textContent = on ? 'Audio On' : 'Audio Off';
        this.audioBtn.classList.toggle('is-active', !!on);
      }),
      events.on('input:emoteToggle', () => {
        if (this.state.phase !== MATCH_PHASES.PLAY && this.state.phase !== MATCH_PHASES.WAITING_AREA) return;
        if (this.state.activeModal) return;
        this.emoteOpen = !this.emoteOpen;
        this.emoteWheelEl.style.display = this.emoteOpen ? 'block' : 'none';
        if (this.emoteOpen) {
          events.emit('ui:unlockPointer');
        }
      }),
      events.on('ui:toast', (payload) => this.pushToast(payload.text, payload.type)),
      events.on('ui:hitmarker', (payload) => {
        this.hitTimer = 0.14;
        this.hitEl.classList.add('is-active');
        this.hitEl.classList.toggle('is-weak', !!payload?.weak);
      }),
      events.on('ui:targetHit', (payload) => {
        if (!payload) return;
        this.targetHpTimer = 2.0;
        this.targetBoxEl.style.display = 'block';
        this.targetNameEl.textContent = payload.name;
        this.targetValEl.textContent = `${Math.ceil(payload.hp)} / ${payload.maxHp}`;
        const pct = payload.maxHp > 0 ? (payload.hp / payload.maxHp) * 100 : 0;
        this.targetFillEl.style.width = `${Math.max(0, Math.min(100, pct))}%`;
        this.targetFillEl.style.background = payload.color || '#22e6ff';
      }),
      events.on('player:damaged', (payload) => {
        if (payload?.sourcePos) {
          this.dmgSourcePos = payload.sourcePos.clone();
          this.dmgDirTimer = 0.65;
        }
      }),
      events.on('ui:damageNumber', (payload) => {
        const node = document.createElement('div');
        node.className = `cdc-dmg-float ${payload.weak ? 'is-weak' : ''}`;
        node.textContent = String(payload.amount);
        this.el.appendChild(node);
        this.dmgNumbers.push({
          el: node,
          worldPos: payload.worldPos.clone(),
          ttl: 0.7,
        });
      })
    );
  }

  pushToast(text, type = 'cyan') {
    const el = document.createElement('div');
    el.className = `cdc-toast ${type === 'gold' ? 'is-gold' : type === 'green' ? 'is-green' : type === 'danger' ? 'is-danger' : ''}`;
    el.textContent = text;
    this.toastsEl.appendChild(el);
    this.toasts.push({ el, ttl: 3.2 });
    while (this.toasts.length > 4) {
      this.toasts.shift().el.remove();
    }
  }

  reset() {
    this.feed.reset();
    for (const t of this.toasts) t.el.remove();
    this.toasts = [];
    for (const d of this.dmgNumbers) d.el.remove();
    this.dmgNumbers = [];
    this.hitTimer = 0;
    this.dmgDirTimer = 0;
    this.targetHpTimer = 0;
    this.emoteOpen = false;
    this.emoteWheelEl.style.display = 'none';
    this.targetBoxEl.style.display = 'none';
    this.hitEl.classList.remove('is-active');
    this.dmgDirEl.style.opacity = '0';
  }

  update(dt, ctx) {
    const {
      camera,
      playerCtrl,
      cameraRig,
      parachute,
      waitingArea,
      vehicle,
      stats,
      inventory,
      weapon,
      destructible,
      lootPrompt,
      bots,
      cloudWhiteout = 0,
      aircraftElapsed = 0,
    } = ctx;

    const p = this.state.phase;
    const hideAll =
      p === MATCH_PHASES.LOBBY ||
      p === MATCH_PHASES.MATCH_SEARCH ||
      p === MATCH_PHASES.RESULTS ||
      p === MATCH_PHASES.DEFEAT;
    this.el.style.display = hideAll ? 'none' : 'block';
    if (hideAll) return false;

    const isGroundPlay = p === MATCH_PHASES.PLAY || p === MATCH_PHASES.WAITING_AREA || p === MATCH_PHASES.FINALE;

    // Cinematic letterbox bars + cloud whiteout + speedlines
    const lbH = `${Math.round((cameraRig.letterbox || 0) * 58)}px`;
    this.lbTopEl.style.height = lbH;
    this.lbBotEl.style.height = lbH;
    this.whiteoutEl.style.opacity = String(cloudWhiteout);
    const speedIntensity =
      p === MATCH_PHASES.FREEFALL ? 0.55 + parachute.diveFactor * 0.45 : playerCtrl.speedRatio > 1.2 ? 0.25 : 0;
    this.speedlinesEl.style.opacity = String(speedIntensity);

    const rem = Math.max(0, this.state.totalQueries - this.state.resolvedQueries);
    this.objEl.className = 'cdc-obj-count';
    if (this.state.databaseLocked) {
      this.objEl.textContent = 'DATABASE LOCKED: CLEAN SWEEP';
      this.objEl.classList.add('is-locked');
    } else if (this.state.vaultUnlocked) {
      this.objEl.textContent = 'VAULT BUNKER UNLOCKED (NORTH)';
      this.objEl.classList.add('is-unlocked');
    } else {
      this.objEl.textContent = `OPEN QUERIES: ${rem} / ${this.state.totalQueries}`;
    }

    const curRank = RANKS[this.state.rankIndex];
    const nextRank = RANKS[this.state.rankIndex + 1];
    this.rankEl.textContent = `Rank: ${curRank.name}`;
    this.xpEl.textContent = `${this.state.xp} XP`;
    const pct = nextRank ? ((this.state.xp - curRank.xp) / (nextRank.xp - curRank.xp)) * 100 : 100;
    this.xpFillEl.style.width = `${Math.max(0, Math.min(100, pct))}%`;

    if (this.state.zone.active) {
      this.zoneEl.style.display = 'block';
      if (this.state.zone.isShrinking) {
        this.zoneEl.textContent = `DATA FREEZE SHRINKING · ${Math.ceil(this.state.zone.shrinkTimer)}s · ${Math.round(this.state.zone.currentRadius)}m`;
      } else if (this.state.zone.phase >= 3) {
        this.zoneEl.textContent = `FINAL SAFE ZONE · ${Math.round(this.state.zone.currentRadius)}m`;
      } else {
        this.zoneEl.textContent = `FREEZE PHASE ${this.state.zone.phase + 1} IN ${Math.ceil(this.state.zone.warningTimer)}s`;
      }
    } else {
      this.zoneEl.style.display = 'none';
    }

    // Staging & Airdrop Top Banner
    this._skipMode = null;
    if (p === MATCH_PHASES.WAITING_AREA) {
      this.airdropEl.style.display = 'flex';
      this.airdropTxtEl.textContent = `STAGING DECK · MULE-9 BOARDING IN ${Math.ceil(waitingArea?.timer || 0)}s · SHOOT SKILL HOLO-TARGETS`;
      this.skipBtn.style.display = 'inline-block';
      this.skipBtn.textContent = 'Board Plane Now';
      this._skipMode = 'waiting';
    } else if (p === MATCH_PHASES.AIRCRAFT) {
      this.airdropEl.style.display = 'flex';
      if (cameraRig.cinematic) {
        this.airdropTxtEl.textContent = 'MULE-9 APPROACH OVER CAMPUS ISLAND';
        this.skipBtn.style.display = aircraftElapsed >= 1.8 ? 'inline-block' : 'none';
        this.skipBtn.textContent = 'Skip Intro';
        this._skipMode = 'intro';
      } else {
        this.airdropTxtEl.textContent = 'MULE-9 JUMP DOOR OPEN · PRESS [SPACE] TO DROP';
        this.skipBtn.style.display = 'none';
      }
    } else if (p === MATCH_PHASES.FREEFALL) {
      const alt = Math.max(0, Math.round(playerCtrl.pos.y - Terrain.getHeightAt(playerCtrl.pos.x, playerCtrl.pos.z)));
      const spd = Math.round(Math.abs(playerCtrl.vel.y));
      this.airdropEl.style.display = 'flex';
      this.airdropTxtEl.textContent = `ALT ${alt}m AGL · ${spd} m/s · [SPACE] OPEN CHUTE · LOOK DOWN TO DIVE`;
      this.skipBtn.style.display = 'none';
    } else if (p === MATCH_PHASES.PARACHUTE) {
      const alt = Math.max(0, Math.round(playerCtrl.pos.y - Terrain.getHeightAt(playerCtrl.pos.x, playerCtrl.pos.z)));
      this.airdropEl.style.display = 'flex';
      this.airdropTxtEl.textContent = `ALT ${alt}m AGL · RAM-AIR CANOPY · WASD STEER TO CAMPUS`;
      this.skipBtn.style.display = 'none';
    } else {
      this.airdropEl.style.display = 'none';
    }

    this.shieldValEl.textContent = `${Math.ceil(stats.shield)}/${stats.maxShield}`;
    this.shieldBarEl.style.width = `${(stats.shield / stats.maxShield) * 100}%`;
    this.hpValEl.textContent = `${Math.ceil(stats.health)}/${stats.maxHealth}`;
    this.hpBarEl.style.width = `${(stats.health / stats.maxHealth) * 100}%`;
    this.hpBarEl.classList.toggle('is-low', stats.health <= 30);

    this.useMedBtn.textContent = `[3] Audit Pack: ${inventory.consumables.medkit}`;
    this.useMedBtn.classList.toggle('is-empty', inventory.consumables.medkit <= 0);
    this.useShieldBtn.textContent = `Shield Cell: ${inventory.consumables.shield}`;
    this.useShieldBtn.classList.toggle('is-empty', inventory.consumables.shield <= 0);

    this.slotEls[0].classList.toggle('is-active', inventory.activeSlot === 0);
    this.slotEls[1].classList.toggle('is-active', inventory.activeSlot === 1);
    const slot = inventory.getActive();
    this.ammoMagEl.textContent = String(slot.mag);
    const status = weapon.reloadTimer > 0 ? `RELOADING ${weapon.reloadTimer.toFixed(1)}s` : `${slot.cfg.shortName}`;
    this.ammoResEl.textContent = `/ ${slot.reserve} · ${status}`;

    this.empBtn.textContent = `[G] EMP ×${inventory.empCount}`;
    this.empBtn.classList.toggle('is-empty', inventory.empCount <= 0);
    this.crouchBtn.classList.toggle('is-active', !!playerCtrl.crouching);
    this.proneBtn.classList.toggle('is-active', !!playerCtrl.prone);

    // Final Showdown Boss Integrity Bar
    const boss = this.state.boss;
    if (boss && boss.active && !boss.defeated) {
      this.bossHudEl.style.display = 'block';
      this.bossNameEl.textContent = `${boss.name} · VAULT GUARDIAN`;
      this.bossPhaseEl.textContent = boss.phase >= 2 ? 'PHASE II · OVERDRIVE' : 'PHASE I · BARRIER';
      this.bossPhaseEl.classList.toggle('is-overdrive', boss.phase >= 2);
      const sPct = boss.maxShield > 0 ? (boss.shield / boss.maxShield) * 100 : 0;
      const hPct = boss.maxHp > 0 ? (boss.hp / boss.maxHp) * 100 : 0;
      this.bossShieldEl.style.width = `${Math.max(0, Math.min(100, sPct))}%`;
      this.bossHpEl.style.width = `${Math.max(0, Math.min(100, hPct))}%`;
      if (boss.warning) {
        this.bossWarnEl.style.display = 'block';
        this.bossWarnEl.textContent = boss.warning;
      } else {
        this.bossWarnEl.style.display = 'none';
      }
    } else {
      this.bossHudEl.style.display = 'none';
    }

    this.crosshairEl.style.display = isGroundPlay && !this.state.activeModal && !this.emoteOpen ? 'block' : 'none';
    const gap = 5 + weapon.spreadDeg * 4.5;
    this.ticks.t.style.top = `${-gap - 7}px`;
    this.ticks.b.style.top = `${gap}px`;
    this.ticks.l.style.left = `${-gap - 7}px`;
    this.ticks.r.style.left = `${gap}px`;

    if (this.hitTimer > 0) {
      this.hitTimer -= dt;
      if (this.hitTimer <= 0) this.hitEl.classList.remove('is-active');
    }

    if (this.targetHpTimer > 0) {
      this.targetHpTimer -= dt;
      if (this.targetHpTimer <= 0) this.targetBoxEl.style.display = 'none';
    }

    if (this.dmgDirTimer > 0 && this.dmgSourcePos) {
      this.dmgDirTimer -= dt;
      const dx = this.dmgSourcePos.x - playerCtrl.pos.x;
      const dz = this.dmgSourcePos.z - playerCtrl.pos.z;
      const angleToSrc = Math.atan2(dx, -dz);
      const camHeading = Math.atan2(-Math.sin(cameraRig.yaw), -Math.cos(cameraRig.yaw));
      const relDeg = ((angleToSrc - camHeading) * 180) / Math.PI;
      this.dmgDirEl.style.transform = `rotate(${relDeg}deg)`;
      this.dmgDirEl.style.opacity = String(Math.min(1, this.dmgDirTimer * 1.8));
    } else {
      this.dmgDirEl.style.opacity = '0';
    }

    if (stats.activeUse) {
      const pr = 1 - stats.activeUse.timer / stats.activeUse.duration;
      this.channelEl.style.display = 'block';
      this.channelTextEl.textContent =
        stats.activeUse.type === 'medkit' ? 'Applying Audit Pack...' : 'Charging Shield Cell...';
      this.channelFillEl.style.width = `${Math.max(0, Math.min(100, pr * 100))}%`;
    } else {
      this.channelEl.style.display = 'none';
    }

    let promptText = '';
    if (p === MATCH_PHASES.PLAY && !this.state.activeModal) {
      if (lootPrompt) {
        promptText = `[E] Pick up ${lootPrompt.def.name}`;
      } else if (vehicle.mounted) {
        promptText = '[E] Dismount Hover-Skiff';
      } else if (vehicle.canMount(playerCtrl.pos)) {
        promptText = '[E] Ride Hover-Skiff';
      } else {
        const stEntry = destructible.getNearestPrompt(playerCtrl.pos);
        if (stEntry) {
          if (stEntry.cfg.isVault) {
            promptText = this.state.vaultUnlocked
              ? '[E] Open Vault Bunker (Database Lock)'
              : `[E] Vault Locked (${rem} Open Queries left)`;
          } else if (stEntry.cfg.destroyable && !stEntry.destroyed) {
            promptText =
              this.state.mode === MODES.RECRUITER_FAST
                ? `[E] Resolve ${stEntry.cfg.section} (or Shoot)`
                : `Shoot ${stEntry.cfg.id} to Resolve ${stEntry.cfg.section}`;
          } else {
            promptText = `[E] Read ${stEntry.cfg.section}`;
          }
        }
      }
    }

    if (promptText) {
      this.promptEl.style.display = 'block';
      this.promptEl.textContent = promptText;
    } else {
      this.promptEl.style.display = 'none';
    }

    const vw = window.innerWidth;
    const vh = window.innerHeight;

    // 3D-projected landmark tags
    const showTags = p !== MATCH_PHASES.WAITING_AREA && !this.state.activeModal;
    for (const tag of this.stationTags) {
      const st = tag.st;
      const dist = Math.hypot(st.pos[0] - playerCtrl.pos.x, st.pos[1] - playerCtrl.pos.z);
      const isAir = p === MATCH_PHASES.AIRCRAFT || p === MATCH_PHASES.FREEFALL || p === MATCH_PHASES.PARACHUTE;
      const show = showTags && (isAir || dist < 105 || (st.isVault && this.state.vaultUnlocked));
      if (!show) {
        tag.el.style.display = 'none';
        continue;
      }
      this._projVec.set(st.pos[0], tag.y, st.pos[1]).project(camera);
      if (this._projVec.z > 1 || Math.abs(this._projVec.x) > 0.96 || Math.abs(this._projVec.y) > 0.95) {
        tag.el.style.display = 'none';
        continue;
      }
      const resolved = this.state.resolvedIds.has(st.id);
      tag.el.style.display = 'block';
      tag.el.style.left = `${(this._projVec.x * 0.5 + 0.5) * vw}px`;
      tag.el.style.top = `${(-this._projVec.y * 0.5 + 0.5) * vh}px`;
      tag.el.className = 'cdc-station-tag';
      if (resolved) tag.el.classList.add('is-resolved');
      else if (st.isVault && this.state.vaultUnlocked) tag.el.classList.add('is-vault-unlocked');
      const statusTxt = st.isVault
        ? this.state.databaseLocked
          ? 'LOCKED ✓'
          : this.state.vaultUnlocked
            ? 'UNLOCKED'
            : 'VAULT'
        : resolved
          ? '✓'
          : `${Math.round(dist)}m`;
      tag.el.textContent = `${st.section.toUpperCase()} · ${statusTxt}`;
    }

    for (let i = this.dmgNumbers.length - 1; i >= 0; i--) {
      const d = this.dmgNumbers[i];
      d.ttl -= dt;
      d.worldPos.y += dt * 1.4;
      if (d.ttl <= 0) {
        d.el.remove();
        this.dmgNumbers.splice(i, 1);
        continue;
      }
      this._projVec.copy(d.worldPos).project(camera);
      if (this._projVec.z > 1) {
        d.el.style.display = 'none';
      } else {
        d.el.style.display = 'block';
        d.el.style.left = `${(this._projVec.x * 0.5 + 0.5) * vw}px`;
        d.el.style.top = `${(-this._projVec.y * 0.5 + 0.5) * vh}px`;
        d.el.style.opacity = String(Math.min(1, d.ttl * 2));
      }
    }

    for (let i = this.toasts.length - 1; i >= 0; i--) {
      this.toasts[i].ttl -= dt;
      if (this.toasts[i].ttl <= 0) {
        this.toasts[i].el.remove();
        this.toasts.splice(i, 1);
      }
    }
    this.feed.update(dt);
    this.compass.update(cameraRig.yaw, playerCtrl.pos, this.state);
    this.minimap.update(playerCtrl.pos, playerCtrl.yaw, this.state, bots);

    return !!promptText;
  }

  dispose() {
    for (const off of this._offs) off();
    for (const t of this.toasts) t.el.remove();
    for (const d of this.dmgNumbers) d.el.remove();
    this.compass.dispose();
    this.minimap.dispose();
    this.feed.dispose();
    this.el.remove();
  }
}
