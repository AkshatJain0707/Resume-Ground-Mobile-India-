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
          <div class="cdc-obj-title">RGMI · RESUME GROUND MOBILE INDIA</div>
          <div class="cdc-obj-count" data-obj>OPEN QUERIES: 7</div>
          <div class="cdc-query-pips" data-q-pips>
            <i></i><i></i><i></i><i></i><i></i><i></i><i></i>
          </div>
          <div class="cdc-rank-row">
            <span data-rank>Rank: Intern</span>
            <span data-xp>0 XP</span>
          </div>
          <div class="cdc-xp-track"><div class="cdc-xp-fill" data-xp-fill></div></div>
          <div class="cdc-zone-badge" data-zone></div>
        </div>
        <div class="cdc-quick-actions">
          <button type="button" class="cdc-btn cdc-btn-gold" data-classic>Classic Resume</button>
          <button type="button" class="cdc-btn cdc-btn-mag" data-challenge>Challenges [J]</button>
          <button type="button" class="cdc-btn" data-map>Map [M]</button>
          <button type="button" class="cdc-btn" data-aim-lock>Aim Lock [L]</button>
          <button type="button" class="cdc-btn" data-hud-audio>Audio</button>
          <button type="button" class="cdc-btn" data-pause>Menu [Esc]</button>
        </div>
        <div class="rgmi-mission-card" data-mission-card>
          <div class="rgmi-mission-head">
            <span>ACTIVE MISSION</span>
            <strong data-mission-quiz>0/8 QUIZ</strong>
          </div>
          <div class="rgmi-mission-title" data-mission-title>Data Center Audit</div>
          <div class="rgmi-mission-desc" data-mission-desc>Resolve 1 Resume Station ([E] or Shoot)</div>
          <div class="rgmi-mission-track"><div class="rgmi-mission-fill" data-mission-fill style="width:0%"></div></div>
        </div>
      </div>

      <div class="cdc-station-tags" data-tags></div>

      <!-- Dramatic Showdown Boss Intro Banner -->
      <div class="cdc-boss-intro" data-boss-intro style="display:none">
        <div class="cdc-boss-intro-kicker">APEX THREAT DETECTED · FINAL SHOWDOWN</div>
        <div class="cdc-boss-intro-name" data-boss-intro-name>AUDIT-PRIME</div>
        <div class="cdc-boss-intro-sub" data-boss-intro-sub>VAULT CITADEL GUARDIAN · TARGET CRIMSON CORE</div>
      </div>

      <!-- Final Showdown Boss Integrity HUD -->
      <div class="cdc-boss-hud" data-boss-hud style="display:none">
        <div class="cdc-boss-top">
          <span class="cdc-boss-name" data-boss-name>AUDIT-PRIME · VAULT GUARDIAN</span>
          <span class="cdc-boss-phase" data-boss-phase>PHASE I · BARRIER</span>
        </div>
        <div class="cdc-boss-nums">
          <span data-boss-shield-txt>SHIELD 180/180</span>
          <span class="cdc-boss-crit-hint" data-boss-crit-hint>AIM CRIMSON CORE · 3× CRIT</span>
          <span data-boss-hp-txt>CORE 320/320</span>
        </div>
        <div class="cdc-boss-bar-wrap">
          <div class="cdc-boss-shield" data-boss-shield style="width:100%"></div>
        </div>
        <div class="cdc-boss-bar-wrap is-hp">
          <div class="cdc-boss-hp" data-boss-hp style="width:100%"></div>
        </div>
        <div class="cdc-boss-tips">[G] EMP Stuns (+40% DMG) · [Space] Jump Shockwaves · [E] Ride Bike Nearby</div>
        <div class="cdc-boss-warn" data-boss-warn style="display:none"></div>
      </div>

      <!-- Live Cyber-Moto X9 Motorcycle Telemetry Cluster -->
      <div class="cdc-bike-hud" data-bike-hud style="display:none">
        <div class="cdc-bike-top">
          <div class="cdc-bike-speed"><strong data-bike-kmh>0</strong><span>KM/H</span></div>
          <div class="cdc-bike-meta">
            <div class="cdc-bike-name" data-bike-name>CYBER-MOTO X9</div>
            <div class="cdc-bike-boost-track"><div class="cdc-bike-boost-fill" data-bike-boost style="width:100%"></div></div>
            <div class="cdc-bike-keys" data-bike-keys>WASD Ride · Shift Boost · C Wheelie · Space Jump · Air WASD Stunt</div>
          </div>
          <button type="button" class="cdc-btn cdc-btn-gold cdc-bike-exit" data-bike-exit>Exit [E]</button>
        </div>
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
        <div class="cdc-hud-comp" data-hud-comp style="--comp-color:#38bdf8">
          <div class="cdc-hud-comp-row">
            <span class="cdc-hud-comp-name" data-hud-comp-name>COMPANION</span>
            <span class="cdc-hud-comp-elem" data-hud-comp-elem>PARTNER</span>
            <button type="button" class="cdc-hud-mini-btn cdc-hud-comp-btn" data-act-comp-skill>[X] Skill</button>
          </div>
          <div class="cdc-hud-comp-track"><div class="cdc-hud-comp-fill" data-hud-comp-fill style="width:100%"></div></div>
        </div>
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
            <button type="button" class="cdc-hud-mini-btn" data-act-jump>[Space] Jump</button>
            <button type="button" class="cdc-hud-mini-btn" data-act-emp>[G] EMP ×2</button>
            <button type="button" class="cdc-hud-mini-btn" data-act-bash>[F] Bash</button>
            <button type="button" class="cdc-hud-mini-btn" data-act-emote>[B] Emote</button>
            <button type="button" class="cdc-hud-mini-btn" data-act-crouch>[C] Crouch</button>
            <button type="button" class="cdc-hud-mini-btn" data-act-prone>[Ctrl] Prone</button>
            <button type="button" class="cdc-hud-mini-btn" data-act-shoulder>[Q] Shoulder</button>
            <button type="button" class="cdc-hud-mini-btn" data-act-camview>[V] View</button>
          </div>
        </div>
      </div>
    `;
    rootEl.appendChild(this.el);
    this.el.style.display = 'none';

    this.compass = new Compass(this.el);
    this.minimap = new Minimap(this.el, events);
    this.feed = new Feed(this.el.querySelector('[data-feed-host]'), events);

    this.lbTopEl = this.el.querySelector('[data-lb-top]');
    this.lbBotEl = this.el.querySelector('[data-lb-bot]');
    this.whiteoutEl = this.el.querySelector('[data-whiteout]');
    this.speedlinesEl = this.el.querySelector('[data-speedlines]');
    this.objEl = this.el.querySelector('[data-obj]');
    this.qPipEls = Array.from(this.el.querySelectorAll('[data-q-pips] i'));
    this.rankEl = this.el.querySelector('[data-rank]');
    this.xpEl = this.el.querySelector('[data-xp]');
    this.xpFillEl = this.el.querySelector('[data-xp-fill]');
    this.zoneEl = this.el.querySelector('[data-zone]');
    this.tagsHost = this.el.querySelector('[data-tags]');
    this.bossIntroEl = this.el.querySelector('[data-boss-intro]');
    this.bossIntroNameEl = this.el.querySelector('[data-boss-intro-name]');
    this.bossIntroSubEl = this.el.querySelector('[data-boss-intro-sub]');
    this.bossIntroTimer = 0;
    this.bossHudEl = this.el.querySelector('[data-boss-hud]');
    this.bossNameEl = this.el.querySelector('[data-boss-name]');
    this.bossPhaseEl = this.el.querySelector('[data-boss-phase]');
    this.bossShieldTxtEl = this.el.querySelector('[data-boss-shield-txt]');
    this.bossCritHintEl = this.el.querySelector('[data-boss-crit-hint]');
    this.bossHpTxtEl = this.el.querySelector('[data-boss-hp-txt]');
    this.bossShieldEl = this.el.querySelector('[data-boss-shield]');
    this.bossHpEl = this.el.querySelector('[data-boss-hp]');
    this.bossWarnEl = this.el.querySelector('[data-boss-warn]');
    this.bikeHudEl = this.el.querySelector('[data-bike-hud]');
    this.bikeNameEl = this.el.querySelector('[data-bike-name]');
    this.bikeKeysEl = this.el.querySelector('[data-bike-keys]');
    this.bikeKmhEl = this.el.querySelector('[data-bike-kmh]');
    this.bikeBoostEl = this.el.querySelector('[data-bike-boost]');
    this.el.querySelector('[data-bike-exit]').addEventListener('click', (e) => {
      e.currentTarget.blur();
      events.emit('input:interact');
    });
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
    this.hudCompEl = this.el.querySelector('[data-hud-comp]');
    this.hudCompNameEl = this.el.querySelector('[data-hud-comp-name]');
    this.hudCompElemEl = this.el.querySelector('[data-hud-comp-elem]');
    this.hudCompBtnEl = this.el.querySelector('[data-act-comp-skill]');
    this.hudCompFillEl = this.el.querySelector('[data-hud-comp-fill]');
    this._lastCompId = '';
    this._lastCompCdState = '';

    this.stationTags = STATIONS.map((st) => {
      const node = document.createElement('div');
      node.className = 'cdc-station-tag';
      this.tagsHost.appendChild(node);
      return { st, el: node, y: Terrain.getHeightAt(st.pos[0], st.pos[1]) + 3.9, vis: true, cls: '', txt: '', left: '', top: '' };
    });
    this._minimapAccum = 0;
    this._domCache = new WeakMap();

    this.hitTimer = 0;
    this.dmgDirTimer = 0;
    this.targetHpTimer = 0;
    this.dmgSourcePos = null;
    this.toasts = [];
    this.dmgNumbers = [];
    this._projVec = new THREE.Vector3();
    this._skipMode = null;

    this.missionCardEl = this.el.querySelector('[data-mission-card]');
    this.missionQuizEl = this.el.querySelector('[data-mission-quiz]');
    this.missionTitleEl = this.el.querySelector('[data-mission-title]');
    this.missionDescEl = this.el.querySelector('[data-mission-desc]');
    this.missionFillEl = this.el.querySelector('[data-mission-fill]');

    this.warpEl = document.createElement('div');
    this.warpEl.className = 'rgmi-scene-warp';
    this.warpEl.innerHTML = '<div class="rgmi-scene-warp-ring"></div><span data-warp-label>INITIALIZING</span>';
    rootEl.appendChild(this.warpEl);
    this._warpLabelEl = this.warpEl.querySelector('[data-warp-label]');
    this._warpTimer = null;

    this.el.querySelector('[data-classic]').addEventListener('click', (e) => {
      e.currentTarget.blur();
      events.emit('ui:openClassic');
    });
    this.el.querySelector('[data-challenge]').addEventListener('click', (e) => {
      e.currentTarget.blur();
      events.emit('ui:openChallenge');
    });
    this.missionCardEl?.addEventListener('click', () => events.emit('ui:openChallenge'));
    this.el.querySelector('[data-map]').addEventListener('click', (e) => {
      e.currentTarget.blur();
      events.emit('input:mapToggle');
    });
    this.el.querySelector('[data-pause]').addEventListener('click', (e) => {
      e.currentTarget.blur();
      events.emit('input:menuToggle');
    });
    this.aimLockBtn.addEventListener('click', (e) => {
      e.currentTarget.blur();
      events.emit('input:aimLockToggle');
    });
    this.audioBtn.addEventListener('click', (e) => {
      e.currentTarget.blur();
      events.emit('ui:toggleAudio');
    });
    this.promptEl.addEventListener('click', (e) => {
      e.currentTarget.blur();
      events.emit('input:interact');
    });
    this.skipBtn.addEventListener('click', (e) => {
      e.currentTarget.blur();
      if (this._skipMode === 'waiting') events.emit('airdrop:skipWaiting');
      else if (this._skipMode === 'intro') events.emit('airdrop:skipIntro');
    });

    this.slotEls[0].addEventListener('click', (e) => {
      e.currentTarget.blur();
      events.emit('input:weapon', 0);
    });
    this.slotEls[1].addEventListener('click', (e) => {
      e.currentTarget.blur();
      events.emit('input:weapon', 1);
    });
    this.useMedBtn.addEventListener('click', (e) => {
      e.currentTarget.blur();
      events.emit('input:consumable');
    });
    this.useShieldBtn.addEventListener('click', (e) => {
      e.currentTarget.blur();
      events.emit('input:useShield');
    });
    this.empBtn.addEventListener('click', (e) => {
      e.currentTarget.blur();
      events.emit('input:grenade');
    });
    this.el.querySelector('[data-act-bash]').addEventListener('click', (e) => {
      e.currentTarget.blur();
      events.emit('input:melee');
    });
    this.el.querySelector('[data-act-emote]').addEventListener('click', (e) => {
      e.currentTarget.blur();
      events.emit('input:emoteToggle');
    });
    this.crouchBtn.addEventListener('click', (e) => {
      e.currentTarget.blur();
      events.emit('input:crouchToggle');
    });
    this.el.querySelector('[data-act-jump]')?.addEventListener('click', (e) => {
      e.currentTarget.blur();
      events.emit('input:jump');
    });
    this.proneBtn.addEventListener('click', (e) => {
      e.currentTarget.blur();
      events.emit('input:proneToggle');
    });
    this.hudCompBtnEl?.addEventListener('click', (e) => {
      e.currentTarget.blur();
      events.emit('input:companionSkill');
    });
    this.el.querySelector('[data-act-shoulder]').addEventListener('click', (e) => {
      e.currentTarget.blur();
      events.emit('input:shoulderSwap');
    });
    this.el.querySelector('[data-act-camview]').addEventListener('click', (e) => {
      e.currentTarget.blur();
      events.emit('input:cameraModeCycle');
    });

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
      events.on('boss:intro', (payload) => {
        this.bossIntroTimer = 3.4;
        if (payload?.name) this.bossIntroNameEl.textContent = payload.name;
        if (payload?.sub) this.bossIntroSubEl.textContent = payload.sub;
        this.bossIntroEl.style.display = 'block';
        this.bossIntroEl.classList.remove('is-show');
        void this.bossIntroEl.offsetWidth;
        this.bossIntroEl.classList.add('is-show');
      }),
      events.on('challenge:updated', ({ mission, quizSolved, quizTotal }) => {
        if (this.missionQuizEl) this.missionQuizEl.textContent = `${quizSolved}/${quizTotal} QUIZ`;
        if (!mission) {
          if (this.missionTitleEl) this.missionTitleEl.textContent = 'ALL MISSIONS COMPLETE ✓';
          if (this.missionDescEl) this.missionDescEl.textContent = `Open Terminal [J] (${quizSolved}/${quizTotal} Verified)`;
          if (this.missionFillEl) this.missionFillEl.style.width = '100%';
          return;
        }
        if (this.missionTitleEl) this.missionTitleEl.textContent = `${mission.title} (${mission.progress}/${mission.target})`;
        if (this.missionDescEl) this.missionDescEl.textContent = mission.desc;
        if (this.missionFillEl) {
          this.missionFillEl.style.width = `${Math.round((mission.progress / Math.max(1, mission.target)) * 100)}%`;
        }
      }),
      events.on('ui:sceneWarp', ({ label = '' } = {}) => {
        if (!this.warpEl) return;
        if (this._warpLabelEl) this._warpLabelEl.textContent = label;
        this.warpEl.classList.remove('is-active');
        void this.warpEl.offsetWidth;
        this.warpEl.classList.add('is-active');
        clearTimeout(this._warpTimer);
        this._warpTimer = setTimeout(() => {
          this.warpEl?.classList.remove('is-active');
        }, 480);
      }),
      events.on('ui:toast', (payload) => this.pushToast(payload.text, payload.type)),
      events.on('combat:shotFired', () => {
        this._shotPulseTimer = 0.11;
        this.crosshairEl?.classList.add('is-firing');
      }),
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

  _setText(el, txt) {
    if (!el) return;
    let c = this._domCache.get(el);
    if (!c) { c = {}; this._domCache.set(el, c); }
    if (c.txt !== txt) {
      c.txt = txt;
      el.textContent = txt;
    }
  }

  _setStyle(el, prop, val) {
    if (!el) return;
    let c = this._domCache.get(el);
    if (!c) { c = {}; this._domCache.set(el, c); }
    if (c[prop] !== val) {
      c[prop] = val;
      el.style[prop] = val;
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
    this.bossIntroTimer = 0;
    this.bossIntroEl.style.display = 'none';
    this.bikeHudEl.style.display = 'none';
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
      characterCfg = null,
      companionCooldown = 0,
      companionCooldownMax = 4,
      cursorNdcX = 0,
      cursorNdcY = 0,
      pointerLocked = false,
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

    // Cinematic letterbox bars + smoothed cloud whiteout + speedlines (cached DOM writes)
    const lbH = `${Math.round((cameraRig.letterbox || 0) * 58)}px`;
    this._setStyle(this.lbTopEl, 'height', lbH);
    this._setStyle(this.lbBotEl, 'height', lbH);
    this._smoothWhiteout = THREE.MathUtils.lerp(this._smoothWhiteout || 0, cloudWhiteout, 1 - Math.exp(-10 * dt));
    this._setStyle(this.whiteoutEl, 'opacity', String(this._smoothWhiteout < 0.005 ? 0 : Math.round(this._smoothWhiteout * 100) / 100));
    const bikeSpd = vehicle?.mounted ? Math.abs(vehicle.speed || 0) : 0;
    const speedIntensity =
      p === MATCH_PHASES.FREEFALL
        ? 0.55 + parachute.diveFactor * 0.45
        : vehicle?.mounted
          ? vehicle.boosting
            ? 0.85
            : THREE.MathUtils.clamp((bikeSpd - 10) / 20, 0, 0.65)
          : playerCtrl.sliding
            ? 0.72
            : playerCtrl.doubleJumpTimer > 0
              ? 0.52
              : playerCtrl.speedRatio > 1.2
                ? 0.34
                : 0;
    this._smoothSpeedlines = THREE.MathUtils.lerp(this._smoothSpeedlines || 0, speedIntensity, 1 - Math.exp(-12 * dt));
    this._setStyle(
      this.speedlinesEl,
      'opacity',
      String(this._smoothSpeedlines < 0.005 ? 0 : Math.round(this._smoothSpeedlines * 100) / 100)
    );

    const rem = Math.max(0, this.state.totalQueries - this.state.resolvedQueries);
    if (this._lastResolvedCount !== this.state.resolvedQueries) {
      this._lastResolvedCount = this.state.resolvedQueries;
      this.qPipEls.forEach((pip, idx) => {
        pip.classList.toggle('is-done', idx < this.state.resolvedQueries);
      });
    }
    if (this.state.databaseLocked) {
      this._setText(this.objEl, 'DATABASE LOCKED: CLEAN SWEEP');
      if (this._objState !== 'locked') {
        this._objState = 'locked';
        this.objEl.className = 'cdc-obj-count is-locked';
      }
    } else if (this.state.vaultUnlocked) {
      this._setText(this.objEl, 'VAULT BUNKER UNLOCKED (NORTH)');
      if (this._objState !== 'unlocked') {
        this._objState = 'unlocked';
        this.objEl.className = 'cdc-obj-count is-unlocked';
      }
    } else {
      this._setText(this.objEl, `OPEN QUERIES: ${rem} / ${this.state.totalQueries}`);
      if (this._objState !== 'open') {
        this._objState = 'open';
        this.objEl.className = 'cdc-obj-count';
      }
    }

    const curRank = RANKS[this.state.rankIndex];
    const nextRank = RANKS[this.state.rankIndex + 1];
    this._setText(this.rankEl, `Rank: ${curRank.name}`);
    this._setText(this.xpEl, `${this.state.xp} XP`);
    const pct = nextRank ? ((this.state.xp - curRank.xp) / (nextRank.xp - curRank.xp)) * 100 : 100;
    this._setStyle(this.xpFillEl, 'width', `${Math.max(0, Math.min(100, pct)).toFixed(1)}%`);

    if (this.state.zone.active) {
      this._setStyle(this.zoneEl, 'display', 'block');
      if (this.state.zone.isShrinking) {
        this._setText(this.zoneEl, `DATA FREEZE SHRINKING · ${Math.ceil(this.state.zone.shrinkTimer)}s · ${Math.round(this.state.zone.currentRadius)}m`);
      } else if (this.state.zone.phase >= 3) {
        this._setText(this.zoneEl, `FINAL SAFE ZONE · ${Math.round(this.state.zone.currentRadius)}m`);
      } else {
        this._setText(this.zoneEl, `FREEZE PHASE ${this.state.zone.phase + 1} IN ${Math.ceil(this.state.zone.warningTimer)}s`);
      }
    } else {
      this._setStyle(this.zoneEl, 'display', 'none');
    }

    // Staging & Airdrop Top Banner
    this._skipMode = null;
    if (p === MATCH_PHASES.WAITING_AREA) {
      this._setStyle(this.airdropEl, 'display', 'flex');
      this._setText(this.airdropTxtEl, `STAGING DECK · MULE-9 BOARDING IN ${Math.ceil(waitingArea?.timer || 0)}s · SHOOT SKILL HOLO-TARGETS`);
      this._setStyle(this.skipBtn, 'display', 'inline-block');
      this._setText(this.skipBtn, 'Board Plane Now');
      this._skipMode = 'waiting';
    } else if (p === MATCH_PHASES.AIRCRAFT) {
      this._setStyle(this.airdropEl, 'display', 'flex');
      if (cameraRig.cinematic) {
        this._setText(this.airdropTxtEl, 'WELCOME TO AKKI UNIVERSE · VTX-9 APPROACH OVER CAMPUS');
        this._setStyle(this.skipBtn, 'display', aircraftElapsed >= 1.2 ? 'inline-block' : 'none');
        this._setText(this.skipBtn, 'Drop Now [Space]');
        this._skipMode = 'intro';
      } else {
        this._setText(this.airdropTxtEl, 'AKKI UNIVERSE JUMP BAY OPEN · PRESS [SPACE] TO DROP');
        this._setStyle(this.skipBtn, 'display', 'none');
      }
    } else if (p === MATCH_PHASES.FREEFALL) {
      const alt = Math.max(0, Math.round(playerCtrl.pos.y - Terrain.getHeightAt(playerCtrl.pos.x, playerCtrl.pos.z)));
      const spd = Math.round(Math.abs(playerCtrl.vel.y));
      this._setStyle(this.airdropEl, 'display', 'flex');
      this._setText(this.airdropTxtEl, `FREEFALL · ALT ${alt}m AGL · ${spd} m/s · CHUTE OPENS AUTOMATICALLY`);
      this._setStyle(this.skipBtn, 'display', 'none');
    } else if (p === MATCH_PHASES.PARACHUTE) {
      const alt = Math.max(0, Math.round(playerCtrl.pos.y - Terrain.getHeightAt(playerCtrl.pos.x, playerCtrl.pos.z)));
      this._setStyle(this.airdropEl, 'display', 'flex');
      this._setText(this.airdropTxtEl, `ALT ${alt}m AGL · RAM-AIR CANOPY · WASD STEER TO CAMPUS`);
      this._setStyle(this.skipBtn, 'display', 'none');
    } else {
      this._setStyle(this.airdropEl, 'display', 'none');
    }

    this._setText(this.shieldValEl, `${Math.ceil(stats.shield)}/${stats.maxShield}`);
    this._setStyle(this.shieldBarEl, 'width', `${((stats.shield / stats.maxShield) * 100).toFixed(1)}%`);
    this._setText(this.hpValEl, `${Math.ceil(stats.health)}/${stats.maxHealth}`);
    this._setStyle(this.hpBarEl, 'width', `${((stats.health / stats.maxHealth) * 100).toFixed(1)}%`);
    this.hpBarEl.classList.toggle('is-low', stats.health <= 30);

    this._setText(this.useMedBtn, `[3] Audit Pack: ${inventory.consumables.medkit}`);
    this.useMedBtn.classList.toggle('is-empty', inventory.consumables.medkit <= 0);
    this._setText(this.useShieldBtn, `Shield Cell: ${inventory.consumables.shield}`);
    this.useShieldBtn.classList.toggle('is-empty', inventory.consumables.shield <= 0);

    this.slotEls[0].classList.toggle('is-active', inventory.activeSlot === 0);
    this.slotEls[1].classList.toggle('is-active', inventory.activeSlot === 1);
    const slot = inventory.getActive();
    this._setText(this.ammoMagEl, String(slot.mag));
    const status = weapon.reloadTimer > 0 ? `RELOADING ${weapon.reloadTimer.toFixed(1)}s` : `${slot.cfg.shortName}`;
    this._setText(this.ammoResEl, `/ ${slot.reserve} · ${status}`);

    this._setText(this.empBtn, `[G] EMP ×${inventory.empCount}`);
    this.empBtn.classList.toggle('is-empty', inventory.empCount <= 0);
    this.crouchBtn.classList.toggle('is-active', !!playerCtrl.crouching);
    this.proneBtn.classList.toggle('is-active', !!playerCtrl.prone);

    if (characterCfg && this.hudCompEl) {
      if (this._lastCompId !== characterCfg.id) {
        this._lastCompId = characterCfg.id;
        this.hudCompEl.style.setProperty('--comp-color', characterCfg.companionColor || '#38bdf8');
        this.hudCompNameEl.textContent = characterCfg.companionName;
        this.hudCompElemEl.textContent = characterCfg.companionElement || 'PARTNER';
      }
      const ready = companionCooldown <= 0.05;
      const pct = ready ? 100 : Math.max(0, Math.min(100, (1 - companionCooldown / companionCooldownMax) * 100));
      this.hudCompFillEl.style.width = `${pct.toFixed(0)}%`;
      const lbl = ready ? `[X] ${characterCfg.companionSkill || 'Skill'}` : `${companionCooldown.toFixed(1)}s`;
      if (this._lastCompCdState !== lbl) {
        this._lastCompCdState = lbl;
        this.hudCompBtnEl.textContent = lbl;
        this.hudCompBtnEl.classList.toggle('is-ready', ready);
        this.hudCompEl.classList.toggle('is-ready', ready);
      }
    }

    // Dramatic Showdown Intro Banner timer
    if (this.bossIntroTimer > 0) {
      this.bossIntroTimer = Math.max(0, this.bossIntroTimer - dt);
      this.bossIntroEl.style.opacity = String(Math.min(1, this.bossIntroTimer * 1.4));
      if (this.bossIntroTimer <= 0) this.bossIntroEl.style.display = 'none';
    }

    // Live Vehicle Speedometer Telemetry (Cyber-Moto X9 & VORTEX-GT Supercar)
    if (vehicle && vehicle.mounted) {
      this._setStyle(this.bikeHudEl, 'display', 'block');
      const isCar = vehicle.activeKind === 'car';
      this._setText(this.bikeNameEl, vehicle.activeLabel);
      this._setText(
        this.bikeKeysEl,
        isCar
          ? 'WASD Drive · Shift Nitro · C Power-Drift · Space Jump · Air WASD Stunt'
          : 'WASD Ride · Shift Boost · C Wheelie · Space Jump · Air WASD Stunt'
      );
      const kmh = Math.round(Math.abs(vehicle.speed || 0) * 3.8);
      this._setText(this.bikeKmhEl, String(kmh));
      this._setStyle(this.bikeBoostEl, 'width', `${Math.max(0, Math.min(100, vehicle.boostFuel ?? 100)).toFixed(0)}%`);
      this.bikeBoostEl.classList.toggle('is-boosting', !!vehicle.boosting);
    } else {
      this._setStyle(this.bikeHudEl, 'display', 'none');
    }

    // Final Showdown Boss Integrity Bar
    const boss = this.state.boss;
    if (boss && boss.active && !boss.defeated) {
      this.bossHudEl.style.display = 'block';
      this.bossHudEl.classList.toggle('is-overdrive', boss.phase >= 2);
      this.bossHudEl.classList.toggle('is-shield-broken', boss.shield <= 0);
      this.bossNameEl.textContent = `${boss.name} · VAULT GUARDIAN`;
      this.bossPhaseEl.textContent = boss.phase >= 2 ? 'PHASE II · OVERDRIVE' : boss.shield <= 0 ? 'CORE EXPOSED' : 'PHASE I · BARRIER';
      this.bossPhaseEl.classList.toggle('is-overdrive', boss.phase >= 2);
      if (this.bossCritHintEl) {
        this.bossCritHintEl.textContent = boss.shield > 0 ? 'BREAK CYAN BARRIER / HIT CORE' : 'CORE EXPOSED · 3× CRIT!';
      }
      this.bossShieldTxtEl.textContent = boss.shield > 0 ? `SHIELD ${Math.ceil(boss.shield)}/${boss.maxShield}` : 'SHIELD SHATTERED';
      this.bossHpTxtEl.textContent = `CORE ${Math.ceil(boss.hp)}/${boss.maxHp}`;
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

    const showCh = isGroundPlay && !this.state.activeModal && !this.emoteOpen;
    this._setStyle(this.crosshairEl, 'display', showCh ? 'block' : 'none');
    if (showCh) {
      const px = !pointerLocked ? `${((cursorNdcX * 0.5 + 0.5) * 100).toFixed(2)}%` : '50%';
      const py = !pointerLocked ? `${((-cursorNdcY * 0.5 + 0.5) * 100).toFixed(2)}%` : '50%';
      this._setStyle(this.crosshairEl, 'left', px);
      this._setStyle(this.crosshairEl, 'top', py);
      this._setStyle(this.hitEl, 'left', px);
      this._setStyle(this.hitEl, 'top', py);
    }
    if (this._shotPulseTimer > 0) {
      this._shotPulseTimer = Math.max(0, this._shotPulseTimer - dt);
      if (this._shotPulseTimer <= 0) this.crosshairEl?.classList.remove('is-firing');
    }
    const targetGap = 5 + weapon.spreadDeg * 4.5 + (this._shotPulseTimer > 0 ? 3.5 : 0);
    this._smoothChGap = THREE.MathUtils.lerp(this._smoothChGap ?? targetGap, targetGap, 1 - Math.exp(-24 * dt));
    const gap = Math.round(this._smoothChGap * 10) / 10;
    this._setStyle(this.ticks.t, 'top', `${-gap - 7}px`);
    this._setStyle(this.ticks.b, 'top', `${gap}px`);
    this._setStyle(this.ticks.l, 'left', `${-gap - 7}px`);
    this._setStyle(this.ticks.r, 'left', `${gap}px`);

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
        promptText = `[E] Exit ${vehicle.activeLabel}`;
      } else if (vehicle.canMount(playerCtrl.pos)) {
        promptText = vehicle.getNearestPrompt(playerCtrl.pos);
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
      this._setStyle(this.promptEl, 'display', 'block');
      this._setText(this.promptEl, promptText);
    } else {
      this._setStyle(this.promptEl, 'display', 'none');
    }

    const vw = window.innerWidth;
    const vh = window.innerHeight;

    // 3D-projected landmark tags (cached DOM writes to prevent layout thrashing)
    const showTags = p !== MATCH_PHASES.WAITING_AREA && !this.state.activeModal;
    for (const tag of this.stationTags) {
      const st = tag.st;
      const dist = Math.hypot(st.pos[0] - playerCtrl.pos.x, st.pos[1] - playerCtrl.pos.z);
      const isAir = p === MATCH_PHASES.AIRCRAFT || p === MATCH_PHASES.FREEFALL || p === MATCH_PHASES.PARACHUTE;
      const show = showTags && (isAir || dist < 105 || (st.isVault && this.state.vaultUnlocked));
      if (!show) {
        if (tag.vis) {
          tag.vis = false;
          tag.el.style.display = 'none';
        }
        continue;
      }
      this._projVec.set(st.pos[0], tag.y, st.pos[1]).project(camera);
      if (this._projVec.z > 1 || Math.abs(this._projVec.x) > 0.96 || Math.abs(this._projVec.y) > 0.95) {
        if (tag.vis) {
          tag.vis = false;
          tag.el.style.display = 'none';
        }
        continue;
      }
      const resolved = this.state.resolvedIds.has(st.id);
      if (!tag.vis) {
        tag.vis = true;
        tag.el.style.display = 'block';
      }
      const lx = `${((this._projVec.x * 0.5 + 0.5) * vw).toFixed(0)}px`;
      const ly = `${((-this._projVec.y * 0.5 + 0.5) * vh).toFixed(0)}px`;
      if (tag.left !== lx) {
        tag.left = lx;
        tag.el.style.left = lx;
      }
      if (tag.top !== ly) {
        tag.top = ly;
        tag.el.style.top = ly;
      }
      const cls = resolved
        ? 'cdc-station-tag is-resolved'
        : st.isVault && this.state.vaultUnlocked
          ? 'cdc-station-tag is-vault-unlocked'
          : 'cdc-station-tag';
      if (tag.cls !== cls) {
        tag.cls = cls;
        tag.el.className = cls;
      }
      const statusTxt = st.isVault
        ? this.state.databaseLocked
          ? 'LOCKED ✓'
          : this.state.vaultUnlocked
            ? 'UNLOCKED'
            : 'VAULT'
        : resolved
          ? '✓'
          : `${Math.round(dist)}m`;
      const fullTxt = `${st.section.toUpperCase()} · ${statusTxt}`;
      if (tag.txt !== fullTxt) {
        tag.txt = fullTxt;
        tag.el.textContent = fullTxt;
      }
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
    this._minimapAccum += dt;
    if (this._minimapAccum >= 0.065) {
      this._minimapAccum = 0;
      this.minimap.update(playerCtrl.pos, playerCtrl.yaw, this.state, bots, vehicle?.bikes);
    }

    return !!promptText;
  }

  dispose() {
    for (const off of this._offs) off();
    for (const t of this.toasts) t.el.remove();
    for (const d of this.dmgNumbers) d.el.remove();
    this.compass.dispose();
    this.minimap.dispose();
    this.feed.dispose();
    clearTimeout(this._warpTimer);
    this.warpEl?.remove();
    this.el.remove();
  }
}
