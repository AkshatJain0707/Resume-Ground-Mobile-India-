import content from '../resume/Content.json';
import { MODES, RANKS, MATCH_PHASES } from '../core/State.js';

export class Menus {
  constructor(rootEl, state, events, callbacks) {
    this.state = state;
    this.events = events;
    this.callbacks = callbacks;

    this.backdrop = document.createElement('div');
    this.backdrop.className = 'cdc-modal-backdrop';
    this.backdrop.innerHTML = `
      <div class="cdc-card cdc-card-wide" role="dialog" aria-modal="true">
        <div class="cdc-card-kicker" data-kicker>RGMI · RESUME GROUND MOBILE INDIA · CLINICAL DATA OPS</div>
        <div class="cdc-card-header">
          <div>
            <h2 class="cdc-card-title" data-title>${content.owner.name}</h2>
            <p class="cdc-card-sub" data-sub>${content.owner.title}</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="cdc-btn cdc-btn-gold" data-classic>Classic Resume</button>
            <button type="button" class="cdc-btn" data-settings>Settings</button>
          </div>
        </div>
        <div class="cdc-card-body" data-body></div>
        <div class="cdc-card-footer" data-footer>
          <span class="cdc-card-foot-note">WASD Move · Mouse Aim/Shoot · C Crouch/Slide · Ctrl Prone · Z/X Peek · B Emote · M Map</span>
          <span style="font-size:11px;color:#94a3b8;">${content.owner.email}</span>
        </div>
      </div>
    `;
    rootEl.appendChild(this.backdrop);

    this.kickerEl = this.backdrop.querySelector('[data-kicker]');
    this.titleEl = this.backdrop.querySelector('[data-title]');
    this.subEl = this.backdrop.querySelector('[data-sub]');
    this.bodyEl = this.backdrop.querySelector('[data-body]');

    this.backdrop.querySelector('[data-classic]').addEventListener('click', () => {
      this.events.emit('ui:openClassic');
    });
    this.backdrop.querySelector('[data-settings]').addEventListener('click', () => {
      this.events.emit('ui:openSettings', this.state.activeModal === 'pause' ? 'pause' : null);
    });
  }

  renderPauseMenu() {
    this.state.activeModal = 'pause';
    this.kickerEl.textContent = 'SIMULATION PAUSED';
    this.titleEl.textContent = 'Tactical Pause';
    this.subEl.textContent = `Open Queries Resolved: ${this.state.resolvedQueries} / ${this.state.totalQueries}`;
    this.bodyEl.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;gap:10px;">
        <button type="button" class="cdc-btn" data-resume>Resume Match</button>
        <button type="button" class="cdc-btn" data-restart>Restart Mode</button>
        <button type="button" class="cdc-btn cdc-btn-gold" data-lobby>Return to 3D Lobby</button>
      </div>
    `;
    this.bodyEl.querySelector('[data-resume]').addEventListener('click', () => this.closePause());
    this.bodyEl.querySelector('[data-restart]').addEventListener('click', () => {
      this.closePause(true);
      this.callbacks.onStartMode(this.state.mode);
    });
    this.bodyEl.querySelector('[data-lobby]').addEventListener('click', () => {
      this.state.activeModal = null;
      this.hide();
      this.callbacks.onReturnToLobby?.();
    });
    this.backdrop.classList.add('is-open');
  }

  renderResults() {
    this.state.phase = MATCH_PHASES.RESULTS;
    this.state.activeModal = 'results';
    const secs = Math.max(1, Math.round(this.state.elapsedPlayTime));
    const mins = Math.floor(secs / 60);
    const remS = String(secs % 60).padStart(2, '0');
    const acc =
      this.state.shotsFired > 0
        ? Math.round((this.state.shotsHit / this.state.shotsFired) * 100)
        : 100;

    this.kickerEl.textContent = 'CLINICAL TRIAL MILESTONE · CLEAN SWEEP';
    const grade = secs <= 90 && acc >= 45 ? 'S-RANK ARCHITECT' : secs <= 180 ? 'A-RANK CLEAN SWEEP' : 'VERIFIED CLEAR';
    this.titleEl.textContent = `DATABASE LOCKED — ${grade}`;
    this.subEl.textContent = `${content.owner.name} · Final Rank: ${RANKS[this.state.rankIndex].name}`;
    const bossStatus = this.state.boss?.defeated ? 'AUDIT-PRIME Neutralised' : 'Vault Secured';
    this.bodyEl.innerHTML = `
      <div class="cdc-results-grid">
        <div class="cdc-res-stat"><span>Queries Resolved</span><strong>${this.state.resolvedQueries} / ${this.state.totalQueries}</strong></div>
        <div class="cdc-res-stat"><span>Completion Time</span><strong>${mins}:${remS}</strong></div>
        <div class="cdc-res-stat"><span>Shot Accuracy</span><strong>${acc}%</strong></div>
        <div class="cdc-res-stat"><span>Boss / Vault</span><strong>${bossStatus}</strong></div>
        <div class="cdc-res-stat"><span>Drones Neutralised</span><strong>${this.state.kills}</strong></div>
        <div class="cdc-res-stat"><span>Total XP</span><strong>${this.state.xp} XP</strong></div>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:16px;">
        <button type="button" class="cdc-btn" data-again>Play Again</button>
        <button type="button" class="cdc-btn cdc-btn-danger" data-showdown>Final Showdown</button>
        <button type="button" class="cdc-btn cdc-btn-gold" data-challenge>Resume Challenge [J]</button>
        <button type="button" class="cdc-btn cdc-btn-gold" data-lobby>Return to 3D Lobby</button>
        <button type="button" class="cdc-btn cdc-btn-mag" data-view-classic>Open Classic Resume</button>
      </div>
    `;

    this.bodyEl.querySelector('[data-again]').addEventListener('click', () => {
      this.state.activeModal = null;
      this.hide();
      this.callbacks.onStartMode(this.state.mode);
    });
    this.bodyEl.querySelector('[data-showdown]').addEventListener('click', () => {
      this.state.activeModal = null;
      this.hide();
      this.callbacks.onStartMode(MODES.SHOWDOWN);
    });
    this.bodyEl.querySelector('[data-challenge]').addEventListener('click', () => {
      this.state.activeModal = null;
      this.hide();
      this.events.emit('ui:openChallenge');
    });
    this.bodyEl.querySelector('[data-lobby]').addEventListener('click', () => {
      this.state.activeModal = null;
      this.hide();
      this.callbacks.onReturnToLobby?.();
    });
    this.bodyEl.querySelector('[data-view-classic]').addEventListener('click', () => {
      this.state.activeModal = null;
      this.hide();
      this.events.emit('ui:openClassic');
    });
    this.backdrop.classList.add('is-open');
  }

  renderDefeat() {
    this.kickerEl.textContent =
      this.state.mode === MODES.SHOWDOWN ? 'FINAL SHOWDOWN · VAULT CITADEL FALLBACK' : 'SYSTEM INTEGRITY DEPLETED';
    this.titleEl.textContent =
      this.state.mode === MODES.SHOWDOWN ? 'AUDIT-PRIME Overwhelmed Your Signal' : 'Signal Lost on Campus Island';
    const bossLine =
      this.state.boss?.active && this.state.boss.maxHp > 0
        ? ` · AUDIT-PRIME HP: <strong>${Math.ceil((this.state.boss.hp / this.state.boss.maxHp) * 100)}%</strong>`
        : '';
    this.subEl.textContent = `Queries Resolved: ${this.state.resolvedQueries} / ${this.state.totalQueries} · Rank: ${RANKS[this.state.rankIndex].name}`;
    this.bodyEl.innerHTML = `
      <p class="cdc-entry-desc">
        Glitch Drones neutralised: <strong>${this.state.kills}</strong> · Data Chips: <strong>${this.state.chipsCollected}</strong>${bossLine}
      </p>
      <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:12px;">
        <button type="button" class="cdc-btn" data-retry>${this.state.mode === MODES.SHOWDOWN ? 'Retry Final Showdown' : 'Retry Challenge'}</button>
        <button type="button" class="cdc-btn cdc-btn-gold" data-fast>Switch to Recruiter Fast</button>
        <button type="button" class="cdc-btn" data-lobby>Return to 3D Lobby</button>
      </div>
    `;
    this.bodyEl.querySelector('[data-retry]').addEventListener('click', () => {
      this.hide();
      this.callbacks.onStartMode(this.state.mode);
    });
    this.bodyEl.querySelector('[data-fast]').addEventListener('click', () => {
      this.hide();
      this.callbacks.onStartMode(MODES.RECRUITER_FAST);
    });
    this.bodyEl.querySelector('[data-lobby]').addEventListener('click', () => {
      this.hide();
      this.callbacks.onReturnToLobby?.();
    });
    this.backdrop.classList.add('is-open');
  }

  closePause(skipCallback = false) {
    if (this.state.activeModal === 'pause') {
      this.state.activeModal = null;
    }
    this.hide();
    if (!skipCallback && this.callbacks.onResume) this.callbacks.onResume();
  }

  show() {
    this.backdrop.classList.add('is-open');
  }

  hide() {
    this.backdrop.classList.remove('is-open');
  }

  dispose() {
    this.backdrop.remove();
  }
}
