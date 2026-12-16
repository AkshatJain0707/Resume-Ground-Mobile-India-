import content from '../resume/Content.json';
import { MODES } from '../core/State.js';
import { EMOTE_LIST } from '../player/AnimationGraph.js';
import { STATIONS } from '../resume/Stations.config.js';
import { Save } from '../core/Save.js';
import { CHARACTERS, getCharacterConfig } from '../player/Characters.config.js';

const COAT_SWATCHES = ['#cfd6df', '#8c2339', '#1e293b', '#2c3a36'];
const ACCENT_SWATCHES = ['#38bdf8', '#fbbf24', '#37ff8b', '#a78bfa'];

const BRIEFING_LINES = [
  'CYBER-MOTO X9: Drivable tactical motorcycle spawns right beside you — Press [E] to Ride & [Shift] to Boost!',
  'LEGENDARY COMPANIONS: Cmdr. Vikram (+ Charizard) & Sora Vance (+ Greninja) — Press [X] for Signature Elemental Bursts!',
  'FINAL SHOWDOWN: Breach the Vault Citadel & defeat AUDIT-PRIME for Database Lock Clean Sweep',
  'FREE ROAM & EMOTES: Press [R] to Roam Hangar · Bhangra, Bharatnatyam, Garba & Backflip ready!',
];

function getCompanionSvg(comp) {
  if (comp === 'charizard') {
    return `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2c2 3.2 5 5.2 5 9.2a5 5 0 1 1-10 0c0-2.5 1.3-4.6 2.5-6.2.4 1.6 1.5 2.4 2.5 2.4 0-2 0-3.6 0-5.4Z"/><path d="M9.5 15.5c.6 1 1.5 1.5 2.5 1.5s1.9-.5 2.5-1.5"/></svg>`;
  }
  if (comp === 'greninja') {
    return `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4Z"/><circle cx="12" cy="12" r="2.2"/></svg>`;
  }
  if (comp === 'pikachu') {
    return `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2L4 14h7l-1 8 9-12h-7l1-8Z"/></svg>`;
  }
  if (comp === 'puppy') {
    return `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="7" cy="8" r="1.8"/><circle cx="12" cy="6.5" r="1.8"/><circle cx="17" cy="8" r="1.8"/><path d="M7.5 16.5c0-2.8 2-4.8 4.5-4.8s4.5 2 4.5 4.8c0 1.6-1.4 2.8-4.5 2.8s-4.5-1.2-4.5-2.8Z"/></svg>`;
  }
  return `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>`;
}

/**
 * BGMI-Caliber Tactical Lobby HUD:
 * - Unobstructed center-stage character framing with Camera Zoom presets & Hangar Free-Roam toggle
 * - Sleek angled top commander plate + clickable Sky Mood & Audio toggles
 * - Compact left vertical rail (Roam, Customise, Resume Cards, Emotes, Weapon) + Squad list
 * - Iconic bottom-right Map/Mode card (including Final Showdown) + Gold-Amber START MATCH dock
 */
export class LobbyUI {
  constructor(rootEl, state, settings, events, callbacks) {
    this.state = state;
    this.settings = settings;
    this.events = events;
    this.callbacks = callbacks;

    this.selectedMode = state.mode || MODES.RECRUITER_FAST;
    this.skipWaiting = false;
    this.activeDrawer = null; // null | 'customise' | 'cards' | 'emotes'
    this.camPreset = 'full';
    this.roaming = false;
    this.tickerIdx = 0;
    this.tickerTimer = 0;

    const curSky = settings.skyPreset || 'golden_dusk';
    const curChar = getCharacterConfig(settings.characterId || 'akki');

    this.el = document.createElement('div');
    this.el.className = 'cdc-lobby';
    this.el.innerHTML = `
      <!-- Top Commander & Telemetry Strip -->
      <header class="cdc-lobby-top">
        <div class="cdc-lobby-profile">
          <div class="cdc-lobby-avatar" title="Resume Ground Mobile India (RGMI)">
            <svg viewBox="0 0 64 64" width="38" height="38" fill="none">
              <polygon points="32,3 53,10 60,29 52,51 32,61 12,51 4,29 11,10" fill="#071022" stroke="#fbbf24" stroke-width="2.6" stroke-linejoin="round"/>
              <path d="M12 18 H26 L23 22 H10 Z" fill="#ff9933"/>
              <path d="M52 18 H38 L41 22 H54 Z" fill="#ff9933"/>
              <path d="M11 25 H22 L20 28 H10 Z" fill="#f8fafc"/>
              <path d="M53 25 H42 L44 28 H54 Z" fill="#f8fafc"/>
              <path d="M11 31 H19 L17 34 H10 Z" fill="#10b981"/>
              <path d="M53 31 H45 L47 34 H54 Z" fill="#10b981"/>
              <circle cx="32" cy="23" r="5.5" stroke="#22e6ff" stroke-width="1.6"/>
              <circle cx="32" cy="23" r="1.8" fill="#fbbf24"/>
              <text x="32" y="45" text-anchor="middle" font-family="Arial Black, sans-serif" font-weight="900" font-size="13" letter-spacing="1" fill="#f8fafc">RGMI</text>
              <rect x="17" y="48.5" width="30" height="2" rx="1" fill="#22e6ff"/>
            </svg>
          </div>
          <div class="cdc-lobby-id">
            <div class="cdc-brand-title">RESUME GROUND <span class="cdc-brand-sub">MOBILE INDIA</span></div>
            <div class="cdc-lobby-role">${content.owner.name} · ${curChar.name}</div>
          </div>
          <div class="cdc-lobby-rank">
            <span>LVL 06</span>
            <div class="cdc-lobby-rank-bar"><i></i></div>
          </div>
        </div>

        <div class="cdc-lobby-actions">
          <button type="button" class="cdc-btn cdc-btn-showdown-quick" data-quick-showdown>Final Showdown</button>
          <div class="cdc-lobby-chips" data-chips>CHIPS <strong>700</strong></div>
          <div class="cdc-sky-group" role="group" aria-label="Time of Day Preset">
            <button type="button" class="cdc-sky-btn ${curSky === 'golden_dusk' ? 'is-active' : ''}" data-sky-btn="golden_dusk">Dusk</button>
            <button type="button" class="cdc-sky-btn ${curSky === 'neon_night' ? 'is-active' : ''}" data-sky-btn="neon_night">Night</button>
            <button type="button" class="cdc-sky-btn ${curSky === 'overcast_dawn' ? 'is-active' : ''}" data-sky-btn="overcast_dawn">Dawn</button>
          </div>
          <button type="button" class="cdc-btn" data-roam-top>Roam Hangar [R]</button>
          <button type="button" class="cdc-btn" data-sound>Audio On</button>
          <button type="button" class="cdc-btn" data-settings>Settings</button>
          <button type="button" class="cdc-btn cdc-btn-gold" data-classic>Classic Resume</button>
        </div>
      </header>

      <!-- Left Tactical Rail & Operator Dossier -->
      <aside class="cdc-lobby-left">
        <div class="cdc-lobby-squad">
          <div class="cdc-lobby-panel-title">Operator Dossier</div>
          <div class="cdc-dossier-head">
            <strong data-dos-callsign>${curChar.callsign}</strong>
            <span data-dos-badge>${curChar.badge}</span>
          </div>
          <div class="cdc-dossier-stats" data-dos-stats>
            ${this._renderStatBars(curChar.stats)}
          </div>
          <div class="cdc-squad-slot is-ready" data-sq-op><span>1 · ${curChar.name}</span><b>Ready</b></div>
          <div class="cdc-comp-card" data-comp-card data-comp="${curChar.companion}" style="--comp-color:${curChar.companionColor || '#38bdf8'}">
            <div class="cdc-comp-top">
              <div class="cdc-comp-icon" data-comp-icon>${getCompanionSvg(curChar.companion)}</div>
              <div class="cdc-comp-meta">
                <div class="cdc-comp-title-row">
                  <strong data-comp-name>${curChar.companionName}</strong>
                  <span class="cdc-comp-elem" data-comp-elem>${curChar.companionElement || 'PARTNER'}</span>
                </div>
                <div class="cdc-comp-desc" data-comp-desc>${curChar.companionDesc || ''}</div>
              </div>
            </div>
            <div class="cdc-comp-actions">
              <button type="button" class="cdc-comp-btn is-burst" data-comp-skill>⚡ <span data-comp-skill-txt>${curChar.companionSkill || 'Burst'}</span></button>
              <button type="button" class="cdc-comp-btn" data-comp-focus>Inspect Pet</button>
            </div>
          </div>
          <button type="button" class="cdc-squad-slot cdc-squad-invite" data-invite>
            <span>3 · Recruiter View</span><b>Open</b>
          </button>
        </div>

        <nav class="cdc-lobby-rail" aria-label="Lobby Actions">
          <button type="button" class="cdc-rail-btn" data-roam-rail>Roam Hangar [R]</button>
          <button type="button" class="cdc-rail-btn" data-tab="customise">Customise Suit</button>
          <button type="button" class="cdc-rail-btn" data-tab="cards">Resume Cards</button>
          <button type="button" class="cdc-rail-btn" data-tab="emotes">Emotes</button>
          <button type="button" class="cdc-rail-btn" data-weapon-swap>Rifle: QS-7</button>
        </nav>

        <div class="cdc-cam-bar" role="group" aria-label="Character Camera View">
          <button type="button" class="cdc-cam-btn is-active" data-cam="full">Full</button>
          <button type="button" class="cdc-cam-btn" data-cam="visor">Gear</button>
          <button type="button" class="cdc-cam-btn" data-cam="weapon">Rifle</button>
          <button type="button" class="cdc-cam-btn" data-cam="companion">Pet</button>
        </div>

        <div class="cdc-dance-bar" role="group" aria-label="Dance and Backflip">
          <button type="button" class="cdc-dance-btn" data-quick-emote="bhangra">Bhangra</button>
          <button type="button" class="cdc-dance-btn" data-quick-emote="bharatnatyam">Bharatnatyam</button>
          <button type="button" class="cdc-dance-btn" data-quick-emote="garba">Garba</button>
          <button type="button" class="cdc-dance-btn is-flip" data-quick-emote="backflip">Backflip</button>
        </div>
      </aside>

      <!-- Side-Docked Drawer (Never Covers Center Character) -->
      <div class="cdc-lobby-drawer" data-drawer style="display:none"></div>

      <!-- Interactive Hangar Proximity Action Button -->
      <button type="button" class="cdc-lobby-prompt" data-lobby-prompt style="display:none"></button>

      <!-- Floating Return-to-Hero Reset Pill when zoomed in on Pet/Gear/Rifle -->
      <button type="button" class="cdc-cam-reset-pill" data-cam-reset style="display:none">↩ Back to Main Character [Esc]</button>

      <!-- 5-Character Tactical Sliding Carousel Selector -->
      <div class="cdc-char-bar" role="group" aria-label="Select Operator">
        <button type="button" class="cdc-char-nav" data-char-prev aria-label="Previous Operator">‹</button>
        <div class="cdc-char-track" data-char-track>
          <div class="cdc-char-slider" data-char-slider></div>
          ${CHARACTERS.map((ch) => `
            <button type="button" class="cdc-char-card ${ch.id === curChar.id ? 'is-active' : ''} ${ch.companion === 'puppy' || ch.companion === 'pikachu' || ch.companion === 'charizard' || ch.companion === 'greninja' ? 'has-companion' : ''}" data-char-id="${ch.id}" data-comp="${ch.companion}" style="--comp-color:${ch.companionColor || ch.visorColor}">
              <span class="cdc-char-pip" style="background:${ch.visorColor}"></span>
              <div class="cdc-char-info">
                <strong>${ch.name}</strong>
                <span>${ch.gender === 'female' ? '♀ ' : ''}${ch.badge}</span>
              </div>
              <span class="cdc-char-comp-ico" title="${ch.companionName}">${getCompanionSvg(ch.companion)}</span>
            </button>
          `).join('')}
        </div>
        <button type="button" class="cdc-char-nav" data-char-next aria-label="Next Operator">›</button>
      </div>

      <!-- Dynamic Lobby Control Hint -->
      <div class="cdc-lobby-hint" data-lobby-hint>Drag to rotate · Double-click to reset · [R] Roam Hangar</div>

      <!-- Bottom Left Mission Briefing Strip -->
      <div class="cdc-lobby-ticker" data-ticker>${BRIEFING_LINES[0]}</div>

      <!-- Bottom Right Iconic BGMI Deployment Dock -->
      <section class="cdc-lobby-start-panel" aria-label="Deployment Mode">
        <div class="cdc-map-header">
          <div>
            <div class="cdc-map-kicker">RGMI · RESUME GROUND MOBILE INDIA · 640m</div>
            <div class="cdc-map-name">Campus Island Ops</div>
          </div>
          <span class="cdc-map-tag">CYBER-MOTO READY</span>
        </div>

        <div class="cdc-lobby-modes">
          <button type="button" class="cdc-lmode is-active" data-mode="${MODES.RECRUITER_FAST}">
            <strong>Recruiter Fast</strong>
            <span>90s · Direct Plaza</span>
          </button>
          <button type="button" class="cdc-lmode" data-mode="${MODES.EXPLORER}">
            <strong>Explorer Drop</strong>
            <span>Mule-9 · Skydive</span>
          </button>
          <button type="button" class="cdc-lmode" data-mode="${MODES.CHALLENGE}">
            <strong>Challenge Royale</strong>
            <span>Bots · Freeze Zone</span>
          </button>
          <button type="button" class="cdc-lmode is-showdown" data-mode="${MODES.SHOWDOWN}">
            <strong>Final Showdown</strong>
            <span>Vault Boss · Climax</span>
          </button>
        </div>

        <label class="cdc-lobby-skip-wait">
          <input type="checkbox" data-skip-wait />
          <span>Skip Pre-Drop Staging Deck</span>
        </label>

        <button type="button" class="cdc-lobby-start-btn" data-start>START MATCH</button>
      </section>

      <!-- Match Search Overlay -->
      <div class="cdc-match-search" data-search style="display:none">
        <div class="cdc-search-card">
          <div class="cdc-search-kicker">Deploying Clinical Data Ops</div>
          <div class="cdc-search-title" data-search-title>Preparing Campus Island...</div>
          <div class="cdc-search-bar"><div class="cdc-search-fill" data-search-fill></div></div>
          <button type="button" class="cdc-btn cdc-btn-gold" data-search-skip>Skip Countdown</button>
        </div>
      </div>
    `;
    rootEl.appendChild(this.el);

    this.drawerEl = this.el.querySelector('[data-drawer]');
    this.tickerEl = this.el.querySelector('[data-ticker]');
    this.soundBtn = this.el.querySelector('[data-sound]');
    this.weaponBtn = this.el.querySelector('[data-weapon-swap]');
    this.roamTopBtn = this.el.querySelector('[data-roam-top]');
    this.roamRailBtn = this.el.querySelector('[data-roam-rail]');
    this.promptBtn = this.el.querySelector('[data-lobby-prompt]');
    this.hintEl = this.el.querySelector('[data-lobby-hint]');
    this.skipWaitCb = this.el.querySelector('[data-skip-wait]');
    this.searchEl = this.el.querySelector('[data-search]');
    this.searchTitleEl = this.el.querySelector('[data-search-title]');
    this.searchFillEl = this.el.querySelector('[data-search-fill]');
    this.sqOpEl = this.el.querySelector('[data-sq-op]');
    this.squadBoxEl = this.el.querySelector('.cdc-lobby-squad');
    this.charTrackEl = this.el.querySelector('[data-char-track]');
    this.charSliderEl = this.el.querySelector('[data-char-slider]');
    this.compCardEl = this.el.querySelector('[data-comp-card]');
    this.compIconEl = this.el.querySelector('[data-comp-icon]');
    this.compNameEl = this.el.querySelector('[data-comp-name]');
    this.compElemEl = this.el.querySelector('[data-comp-elem]');
    this.compDescEl = this.el.querySelector('[data-comp-desc]');
    this.compSkillTxtEl = this.el.querySelector('[data-comp-skill-txt]');
    this.compFocusBtn = this.el.querySelector('[data-comp-focus]');
    this.camResetBtn = this.el.querySelector('[data-cam-reset]');
    this.dosCallsignEl = this.el.querySelector('[data-dos-callsign]');
    this.dosBadgeEl = this.el.querySelector('[data-dos-badge]');
    this.dosStatsEl = this.el.querySelector('[data-dos-stats]');
    this.roleSubEl = this.el.querySelector('.cdc-lobby-role');
    this._weaponSlot = 0;

    this._bind();
    this._syncSoundBtn();
    this._updateCharSlider();
  }

  _bind() {
    this.el.querySelector('[data-classic]').addEventListener('click', () => this.events.emit('ui:openClassic'));
    this.el.querySelector('[data-settings]').addEventListener('click', () => this.events.emit('ui:openSettings', null));
    this.el.querySelector('[data-invite]').addEventListener('click', () => this.events.emit('ui:openClassic'));
    this.el.querySelector('[data-quick-showdown]').addEventListener('click', () => {
      this.callbacks.onStartMatchFlow?.(MODES.SHOWDOWN, true);
    });

    this.el.querySelectorAll('[data-sky-btn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = btn.dataset.skyBtn;
        this.settings.skyPreset = preset;
        Save.saveSettings(this.settings);
        this.el.querySelectorAll('[data-sky-btn]').forEach((b) => b.classList.toggle('is-active', b === btn));
        this.callbacks.onSkyPreset?.(preset);
      });
    });

    const toggleRoam = () => {
      this.callbacks.onToggleRoam?.(!this.roaming);
    };
    this.roamTopBtn.addEventListener('click', toggleRoam);
    this.roamRailBtn.addEventListener('click', toggleRoam);

    this.promptBtn.addEventListener('click', () => {
      this.callbacks.onTriggerHotspot?.();
    });

    this.soundBtn.addEventListener('click', () => {
      this.settings.masterVolume = this.settings.masterVolume > 0 ? 0 : 0.7;
      Save.saveSettings(this.settings);
      this.callbacks.onApplySettings?.(this.settings);
      this._syncSoundBtn();
    });

    this.weaponBtn.addEventListener('click', () => {
      this._weaponSlot = this._weaponSlot === 0 ? 1 : 0;
      this.weaponBtn.textContent = this._weaponSlot === 0 ? 'Rifle: QS-7' : 'Sidearm: PP-3';
      this.callbacks.onLobbyWeapon?.(this._weaponSlot);
    });

    this.el.querySelectorAll('[data-cam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.cam === this.camPreset && this.camPreset !== 'full' ? 'full' : btn.dataset.cam;
        this.syncCameraPreset(next, true);
      });
    });

    this.el.querySelector('[data-comp-skill]')?.addEventListener('click', () => {
      this.callbacks.onCompanionSkill?.();
    });
    this.compFocusBtn?.addEventListener('click', () => {
      const next = this.camPreset === 'companion' ? 'full' : 'companion';
      this.syncCameraPreset(next, true);
    });
    this.camResetBtn?.addEventListener('click', () => {
      this.syncCameraPreset('full', true);
    });

    this.el.querySelectorAll('[data-quick-emote]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.callbacks.onLobbyEmote?.(btn.dataset.quickEmote);
      });
    });

    this.el.querySelectorAll('[data-char-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const charId = btn.dataset.charId;
        this.callbacks.onSelectCharacter?.(charId);
      });
    });
    this.el.querySelector('[data-char-prev]')?.addEventListener('click', () => this.stepCharacter(-1));
    this.el.querySelector('[data-char-next]')?.addEventListener('click', () => this.stepCharacter(1));

    this.el.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = btn.dataset.tab;
        this.activeDrawer = this.activeDrawer === t ? null : t;
        this.el.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('is-active', b.dataset.tab === this.activeDrawer));
        this._renderDrawer();
      });
    });

    this.el.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedMode = btn.dataset.mode;
        this.el.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('is-active', b === btn));
      });
    });

    this.skipWaitCb.addEventListener('change', () => {
      this.skipWaiting = this.skipWaitCb.checked;
    });

    this.el.querySelector('[data-start]').addEventListener('click', () => {
      this.callbacks.onStartMatchFlow?.(this.selectedMode, this.skipWaiting);
    });

    this.el.querySelector('[data-search-skip]').addEventListener('click', () => {
      this.callbacks.onSkipSearch?.();
    });
  }

  stepCharacter(dir = 1) {
    const curId = this.settings.characterId || 'akki';
    const idx = Math.max(0, CHARACTERS.findIndex((c) => c.id === curId));
    const nextIdx = (idx + dir + CHARACTERS.length) % CHARACTERS.length;
    this.callbacks.onSelectCharacter?.(CHARACTERS[nextIdx].id);
  }

  _updateCharSlider() {
    if (!this.charSliderEl || !this.charTrackEl) return;
    requestAnimationFrame(() => {
      const active = this.charTrackEl?.querySelector('.cdc-char-card.is-active');
      if (!active || !this.charSliderEl) return;
      this.charSliderEl.style.width = `${active.offsetWidth}px`;
      this.charSliderEl.style.transform = `translate3d(${active.offsetLeft}px, 0, 0)`;
      active.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    });
  }

  syncCameraPreset(presetId, notify = false) {
    this.camPreset = presetId || 'full';
    this.el.querySelectorAll('[data-cam]').forEach((b) => b.classList.toggle('is-active', b.dataset.cam === this.camPreset));
    if (this.compFocusBtn) {
      const onPet = this.camPreset === 'companion';
      this.compFocusBtn.textContent = onPet ? 'Back to Hero' : 'Inspect Pet';
      this.compFocusBtn.classList.toggle('is-active', onPet);
    }
    if (this.camResetBtn) {
      this.camResetBtn.style.display = this.camPreset !== 'full' && !this.roaming ? 'block' : 'none';
    }
    if (notify) {
      this.callbacks.onCameraPreset?.(this.camPreset);
    }
  }

  _syncSoundBtn() {
    const on = this.settings.masterVolume > 0;
    this.soundBtn.textContent = on ? 'Audio On' : 'Audio Off';
    this.soundBtn.classList.toggle('is-active', on);
  }

  setRoamState(roaming) {
    this.roaming = !!roaming;
    this.roamTopBtn.textContent = this.roaming ? 'Showcase Stand [R]' : 'Roam Hangar [R]';
    this.roamRailBtn.textContent = this.roaming ? 'Showcase Stand [R]' : 'Roam Hangar [R]';
    this.roamTopBtn.classList.toggle('is-active', this.roaming);
    this.roamRailBtn.classList.toggle('is-active', this.roaming);
    this.hintEl.textContent = this.roaming
      ? 'WASD Move · Shift Sprint · Space Hop · Drag Orbit · [E] Interact · [R] Showcase'
      : 'Drag to rotate · Scroll/Preset Camera · Double-click reset · [R] Roam Hangar';
    if (this.roaming) {
      this.syncCameraPreset('full', false);
    }
    if (!this.roaming) {
      this.promptBtn.style.display = 'none';
    }
  }

  setHotspotPrompt(hotspot) {
    if (hotspot && this.roaming) {
      this.promptBtn.style.display = 'block';
      this.promptBtn.textContent = hotspot.label;
    } else {
      this.promptBtn.style.display = 'none';
    }
  }

  syncSettings(settings) {
    this.settings = settings;
    const curSky = settings.skyPreset || 'golden_dusk';
    this.el.querySelectorAll('[data-sky-btn]').forEach((b) => b.classList.toggle('is-active', b.dataset.skyBtn === curSky));

    const ch = getCharacterConfig(settings.characterId || 'akki');
    this.el.querySelectorAll('[data-char-id]').forEach((b) => b.classList.toggle('is-active', b.dataset.charId === ch.id));
    this._updateCharSlider();
    if (this.squadBoxEl) {
      this.squadBoxEl.classList.remove('is-switching');
      void this.squadBoxEl.offsetWidth;
      this.squadBoxEl.classList.add('is-switching');
    }
    if (this.sqOpEl) this.sqOpEl.innerHTML = `<span>1 · ${ch.name}</span><b>Ready</b>`;
    if (this.compCardEl) {
      this.compCardEl.dataset.comp = ch.companion;
      this.compCardEl.style.setProperty('--comp-color', ch.companionColor || '#38bdf8');
    }
    if (this.compIconEl) this.compIconEl.innerHTML = getCompanionSvg(ch.companion);
    if (this.compNameEl) this.compNameEl.textContent = ch.companionName;
    if (this.compElemEl) this.compElemEl.textContent = ch.companionElement || 'PARTNER';
    if (this.compDescEl) this.compDescEl.textContent = ch.companionDesc || '';
    if (this.compSkillTxtEl) this.compSkillTxtEl.textContent = ch.companionSkill || 'Burst';
    if (this.dosCallsignEl) this.dosCallsignEl.textContent = ch.callsign;
    if (this.dosBadgeEl) this.dosBadgeEl.textContent = ch.badge;
    if (this.dosStatsEl) this.dosStatsEl.innerHTML = this._renderStatBars(ch.stats);
    if (this.roleSubEl) this.roleSubEl.textContent = `${content.owner.name} · ${ch.name}`;
    if (this.activeDrawer === 'customise') this._renderDrawer();

    this._syncSoundBtn();
  }

  _renderStatBars(stats = { firepower: 85, mobility: 85, tech: 85, armor: 85 }) {
    const row = (label, val) => `
      <div class="cdc-stat-row">
        <span>${label}</span>
        <div class="cdc-stat-track"><i style="width:${val}%"></i></div>
      </div>
    `;
    return row('FPW', stats.firepower) + row('MOB', stats.mobility) + row('TCH', stats.tech) + row('ARM', stats.armor);
  }

  _renderDrawer() {
    if (!this.activeDrawer) {
      this.drawerEl.style.display = 'none';
      return;
    }
    this.drawerEl.style.display = 'block';

    if (this.activeDrawer === 'customise') {
      const ch = getCharacterConfig(this.settings.characterId || 'akki');
      const row = (label, key, swatches) => {
        const activeHex = this.settings[key] || ch[key];
        return `
        <div class="cdc-cust-row">
          <span>${label}</span>
          <div class="cdc-swatch-group">
            ${swatches
              .map(
                (hex) =>
                  `<button type="button" class="cdc-swatch ${activeHex === hex ? 'is-on' : ''}" data-cust-key="${key}" data-cust-val="${hex}" style="background:${hex}" aria-label="${label} ${hex}"></button>`
              )
              .join('')}
          </div>
        </div>
      `;
      };
      this.drawerEl.innerHTML =
        `<div class="cdc-drawer-title">${ch.name} · Suit Customisation</div>` +
        row('Suit Primary', 'coatColor', COAT_SWATCHES) +
        row('HUD Visor', 'visorColor', ACCENT_SWATCHES) +
        row('Neural Trim', 'antennaColor', ACCENT_SWATCHES) +
        row('Boot Accent', 'bootColor', ACCENT_SWATCHES);

      this.drawerEl.querySelectorAll('[data-cust-key]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.settings[btn.dataset.custKey] = btn.dataset.custVal;
          Save.saveSettings(this.settings);
          this.callbacks.onCustomize?.(this.settings);
          this._renderDrawer();
        });
      });
    } else if (this.activeDrawer === 'cards') {
      this.drawerEl.innerHTML = `
        <div class="cdc-drawer-title">Resume Intel Stations</div>
        <div class="cdc-cards-tray">
          ${STATIONS.map(
            (st) =>
              `<button type="button" class="cdc-btn" data-open-st="${st.id}">${st.section}</button>`
          ).join('')}
        </div>
      `;
      this.drawerEl.querySelectorAll('[data-open-st]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.events.emit('resume:openCard', { stationId: btn.dataset.openSt, isFinale: false });
        });
      });
    } else if (this.activeDrawer === 'emotes') {
      this.drawerEl.innerHTML = `
        <div class="cdc-drawer-title">Operator Emotes</div>
        <div class="cdc-cards-tray">
          ${EMOTE_LIST.map(
            (em) =>
              `<button type="button" class="cdc-btn cdc-btn-mag" data-em="${em.id}">${em.label}</button>`
          ).join('')}
        </div>
      `;
      this.drawerEl.querySelectorAll('[data-em]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.callbacks.onLobbyEmote?.(btn.dataset.em);
        });
      });
    }
  }

  setMatchSearchProgress(pct, title = null) {
    if (pct === null) {
      this.searchEl.style.display = 'none';
    } else {
      this.searchEl.style.display = 'flex';
      if (title && this.searchTitleEl) this.searchTitleEl.textContent = title;
      this.searchFillEl.style.width = `${Math.max(0, Math.min(100, pct * 100))}%`;
    }
  }

  setVisible(visible) {
    this.el.style.display = visible ? 'block' : 'none';
  }

  update(dt) {
    this.tickerTimer += dt;
    if (this.tickerTimer >= 4.4) {
      this.tickerTimer = 0;
      this.tickerIdx = (this.tickerIdx + 1) % BRIEFING_LINES.length;
      this.tickerEl.textContent = BRIEFING_LINES[this.tickerIdx];
    }
  }

  dispose() {
    this.el.remove();
  }
}
