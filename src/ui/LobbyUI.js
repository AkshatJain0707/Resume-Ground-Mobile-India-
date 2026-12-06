import content from '../resume/Content.json';
import { MODES } from '../core/State.js';
import { EMOTE_LIST } from '../player/AnimationGraph.js';
import { STATIONS } from '../resume/Stations.config.js';
import { Save } from '../core/Save.js';

const COAT_SWATCHES = ['#f1f5f9', '#cbd5e1', '#1e293b', '#e0f2fe'];
const ACCENT_SWATCHES = ['#22e6ff', '#ff3df0', '#37ff8b', '#ffd24a'];

const BRIEFING_LINES = [
  'MISSION BRIEF: Resolve all 7 Open Queries across Campus Island to unlock the Vault Bunker',
  'FINAL SHOWDOWN: Breach the Vault Citadel & defeat AUDIT-PRIME for Database Lock Clean Sweep',
  'CREDENTIALS: NIPER Gold Medalist · M.S. Clinical Research · Associate Solution Architect',
  'FREE ROAM: Press [R] or click Roam Hangar to walk around the 3D Bay & inspect stations',
];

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

    this.el = document.createElement('div');
    this.el.className = 'cdc-lobby';
    this.el.innerHTML = `
      <!-- Top Commander & Telemetry Strip -->
      <header class="cdc-lobby-top">
        <div class="cdc-lobby-profile">
          <div class="cdc-lobby-avatar">DA</div>
          <div class="cdc-lobby-id">
            <div class="cdc-lobby-name">${content.owner.name}</div>
            <div class="cdc-lobby-role">${content.owner.title} · Dr. Akki</div>
          </div>
          <div class="cdc-lobby-rank">
            <span>LVL 06</span>
            <div class="cdc-lobby-rank-bar"><i></i></div>
          </div>
        </div>

        <div class="cdc-lobby-actions">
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

      <!-- Left Tactical Rail & Squad Panel -->
      <aside class="cdc-lobby-left">
        <div class="cdc-lobby-squad">
          <div class="cdc-lobby-panel-title">Squad Readiness</div>
          <div class="cdc-squad-slot is-ready"><span>1 · Dr. Akki</span><b>Ready</b></div>
          <div class="cdc-squad-slot is-ready"><span>2 · QUERY-BOT</span><b>Active</b></div>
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
          <button type="button" class="cdc-cam-btn" data-cam="visor">Visor</button>
          <button type="button" class="cdc-cam-btn" data-cam="weapon">Weapon</button>
        </div>
      </aside>

      <!-- Side-Docked Drawer (Never Covers Center Character) -->
      <div class="cdc-lobby-drawer" data-drawer style="display:none"></div>

      <!-- Interactive Hangar Proximity Action Button -->
      <button type="button" class="cdc-lobby-prompt" data-lobby-prompt style="display:none"></button>

      <!-- Dynamic Lobby Control Hint -->
      <div class="cdc-lobby-hint" data-lobby-hint>Drag to rotate · Double-click to reset · [R] Roam Hangar</div>

      <!-- Bottom Left Mission Briefing Strip -->
      <div class="cdc-lobby-ticker" data-ticker>${BRIEFING_LINES[0]}</div>

      <!-- Bottom Right Iconic BGMI Deployment Dock -->
      <section class="cdc-lobby-start-panel" aria-label="Deployment Mode">
        <div class="cdc-map-header">
          <div>
            <div class="cdc-map-kicker">Campus Island · 640m</div>
            <div class="cdc-map-name">Clinical Data Ops</div>
          </div>
          <span class="cdc-map-tag">TPP · Solo</span>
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
    this.searchFillEl = this.el.querySelector('[data-search-fill]');
    this._weaponSlot = 0;

    this._bind();
    this._syncSoundBtn();
  }

  _bind() {
    this.el.querySelector('[data-classic]').addEventListener('click', () => this.events.emit('ui:openClassic'));
    this.el.querySelector('[data-settings]').addEventListener('click', () => this.events.emit('ui:openSettings', null));
    this.el.querySelector('[data-invite]').addEventListener('click', () => this.events.emit('ui:openClassic'));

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
        this.camPreset = btn.dataset.cam;
        this.el.querySelectorAll('[data-cam]').forEach((b) => b.classList.toggle('is-active', b === btn));
        this.callbacks.onCameraPreset?.(this.camPreset);
      });
    });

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
      : 'Drag to rotate · Double-click to reset · [R] Roam Hangar';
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
    this._syncSoundBtn();
  }

  _renderDrawer() {
    if (!this.activeDrawer) {
      this.drawerEl.style.display = 'none';
      return;
    }
    this.drawerEl.style.display = 'block';

    if (this.activeDrawer === 'customise') {
      const row = (label, key, swatches) => `
        <div class="cdc-cust-row">
          <span>${label}</span>
          <div class="cdc-swatch-group">
            ${swatches
              .map(
                (hex) =>
                  `<button type="button" class="cdc-swatch ${this.settings[key] === hex ? 'is-on' : ''}" data-cust-key="${key}" data-cust-val="${hex}" style="background:${hex}" aria-label="${label} ${hex}"></button>`
              )
              .join('')}
          </div>
        </div>
      `;
      this.drawerEl.innerHTML =
        `<div class="cdc-drawer-title">Bio-Suit Customisation</div>` +
        row('Lab Coat', 'coatColor', COAT_SWATCHES) +
        row('HUD Visor', 'visorColor', ACCENT_SWATCHES) +
        row('Neural Trim', 'antennaColor', ACCENT_SWATCHES) +
        row('Hover Soles', 'bootColor', ACCENT_SWATCHES);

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

  setMatchSearchProgress(pct) {
    if (pct === null) {
      this.searchEl.style.display = 'none';
    } else {
      this.searchEl.style.display = 'flex';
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
