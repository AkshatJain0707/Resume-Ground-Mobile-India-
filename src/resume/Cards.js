import content from './Content.json';
import { STATIONS } from './Stations.config.js';
import { MATCH_PHASES } from '../core/State.js';

export function renderSectionBody(sec, activeTab = 0) {
  let html = '';

  if (sec.tabs && sec.entries && sec.entries.length) {
    html += '<div class="cdc-tabs" role="tablist">';
    sec.entries.forEach((ent, idx) => {
      html += `<button type="button" class="cdc-tab ${idx === activeTab ? 'is-active' : ''}" data-tab="${idx}">${ent.tab || ent.head}</button>`;
    });
    html += '</div>';
    const ent = sec.entries[activeTab] || sec.entries[0];
    html += '<div class="cdc-entry">';
    html += `<div class="cdc-entry-head"><span>${ent.head}</span><span class="cdc-entry-meta">${ent.meta}</span></div>`;
    if (ent.desc) html += `<p class="cdc-entry-desc">${ent.desc}</p>`;
    if (ent.bullets && ent.bullets.length) {
      html += '<ul class="cdc-list">';
      for (const b of ent.bullets) html += `<li>${b}</li>`;
      html += '</ul>';
    }
    html += '</div>';
    return html;
  }

  if (sec.groups && sec.groups.length) {
    for (const grp of sec.groups) {
      html += `<div class="cdc-skill-group"><div class="cdc-skill-label">${grp.label}</div><div class="cdc-chips">`;
      for (const item of grp.items) {
        html += `<span class="cdc-chip">${item}</span>`;
      }
      html += '</div></div>';
    }
    return html;
  }

  for (const ent of sec.entries || []) {
    html += '<div class="cdc-entry">';
    html += `<div class="cdc-entry-head"><span>${ent.head}</span><span class="cdc-entry-meta">${ent.meta}</span></div>`;
    if (ent.desc) html += `<p class="cdc-entry-desc">${ent.desc}</p>`;
    if (ent.bullets && ent.bullets.length) {
      html += '<ul class="cdc-list">';
      for (const b of ent.bullets) html += `<li>${b}</li>`;
      html += '</ul>';
    }
    html += '</div>';
  }

  if (sec.isContact) {
    html += `
      <div class="cdc-contact-actions">
        <button type="button" class="cdc-btn cdc-btn-gold" data-print-resume>Print / Save PDF Resume</button>
        <button type="button" class="cdc-btn" data-copy-email>Copy Email (${content.owner.email})</button>
        <a class="cdc-btn cdc-btn-mag" href="mailto:${content.owner.email}" style="text-decoration:none;">Send Email</a>
      </div>
    `;
  }

  return html;
}

export function renderSectionEntries(entries) {
  let html = '';
  for (const ent of entries || []) {
    html += '<div class="cdc-entry">';
    html += `<div class="cdc-entry-head"><span>${ent.head}</span><span class="cdc-entry-meta">${ent.meta}</span></div>`;
    if (ent.desc) html += `<p class="cdc-entry-desc">${ent.desc}</p>`;
    if (ent.bullets && ent.bullets.length) {
      html += '<ul class="cdc-list">';
      for (const b of ent.bullets) html += `<li>${b}</li>`;
      html += '</ul>';
    }
    html += '</div>';
  }
  return html;
}

export class Cards {
  constructor(rootEl, state, events, onClose) {
    this.state = state;
    this.events = events;
    this.onClose = onClose;
    this.currentStationId = null;
    this.currentTab = 0;
    this._openedAt = 0;

    this.backdrop = document.createElement('div');
    this.backdrop.className = 'cdc-modal-backdrop';
    this.backdrop.innerHTML = `
      <div class="cdc-card" role="dialog" aria-modal="true">
        <div class="cdc-card-kicker"></div>
        <div class="cdc-card-header">
          <div>
            <h2 class="cdc-card-title"></h2>
            <p class="cdc-card-sub"></p>
          </div>
          <button type="button" class="cdc-btn" data-close>Close [Esc]</button>
        </div>
        <div class="cdc-finale-banner" style="display:none">
          DATABASE LOCKED: CLEAN SWEEP · ALL 7 OPEN QUERIES RESOLVED
        </div>
        <div class="cdc-resolved-tray" data-tray></div>
        <div class="cdc-card-body"></div>
        <div class="cdc-card-footer">
          <span class="cdc-card-foot-note"></span>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="cdc-btn cdc-btn-gold" data-challenge>Resume Challenge [+XP]</button>
            <button type="button" class="cdc-btn cdc-btn-gold" data-results style="display:none">Match Results</button>
            <button type="button" class="cdc-btn" data-classic>Classic Resume</button>
          </div>
        </div>
      </div>
    `;
    rootEl.appendChild(this.backdrop);

    this.cardEl = this.backdrop.querySelector('.cdc-card');
    this.kickerEl = this.backdrop.querySelector('.cdc-card-kicker');
    this.titleEl = this.backdrop.querySelector('.cdc-card-title');
    this.subEl = this.backdrop.querySelector('.cdc-card-sub');
    this.finaleEl = this.backdrop.querySelector('.cdc-finale-banner');
    this.trayEl = this.backdrop.querySelector('[data-tray]');
    this.bodyEl = this.backdrop.querySelector('.cdc-card-body');
    this.footEl = this.backdrop.querySelector('.cdc-card-foot-note');
    this.resultsBtn = this.backdrop.querySelector('[data-results]');

    this.backdrop.querySelector('[data-close]').addEventListener('click', () => this.close());
    this.resultsBtn.addEventListener('click', () => {
      if (performance.now() - this._openedAt < 400) return;
      this.close();
      this.events.emit('ui:openResults');
    });
    this.backdrop.querySelector('[data-classic]').addEventListener('click', () => {
      if (performance.now() - this._openedAt < 400) return;
      this.close();
      this.events.emit('ui:openClassic');
    });
    this.backdrop.querySelector('[data-challenge]').addEventListener('click', () => {
      if (performance.now() - this._openedAt < 400) return;
      this.close();
      this.events.emit('ui:openChallenge');
    });
    this.backdrop.addEventListener('click', (e) => {
      if (e.target === this.backdrop && performance.now() - this._openedAt >= 400) this.close();
    });
  }

  _renderTray() {
    let html = '';
    for (const st of STATIONS) {
      const unlocked = !st.destroyable && !st.isVault ? true : st.isVault ? this.state.vaultUnlocked : this.state.resolvedIds.has(st.id);
      if (!unlocked) continue;
      html += `<button type="button" class="cdc-tray-pill ${st.id === this.currentStationId ? 'is-active' : ''}" data-station="${st.id}">${st.section}</button>`;
    }
    this.trayEl.innerHTML = html;
    this.trayEl.querySelectorAll('[data-station]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.open(btn.dataset.station, btn.dataset.station === 'VAULT_DOOR' && this.state.databaseLocked);
      });
    });
  }

  _renderBody(sec) {
    this.bodyEl.innerHTML = renderSectionBody(sec, this.currentTab);
    this.bodyEl.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.currentTab = parseInt(btn.dataset.tab, 10) || 0;
        this._renderBody(sec);
      });
    });
    this.bodyEl.querySelector('[data-print-resume]')?.addEventListener('click', () => {
      if (performance.now() - this._openedAt < 450) return;
      window.print();
    });
    this.bodyEl.querySelector('[data-copy-email]')?.addEventListener('click', () => {
      if (performance.now() - this._openedAt < 400) return;
      navigator.clipboard?.writeText(content.owner.email).catch(() => {});
      this.events.emit('ui:toast', { text: `Copied ${content.owner.email}`, type: 'gold' });
    });
  }

  open(stationId, isFinale = false) {
    const sec = content.sections[stationId];
    if (!sec) return;
    this.currentStationId = stationId;
    this.currentTab = 0;
    this._openedAt = performance.now();
    this.state.activeModal = 'card';
    this.cardEl.classList.toggle('is-finale', isFinale);
    this.kickerEl.textContent = sec.kicker;
    this.titleEl.textContent = sec.title;
    this.subEl.textContent = sec.subtitle;
    this.finaleEl.style.display = isFinale ? 'block' : 'none';
    this.resultsBtn.style.display = this.state.databaseLocked ? 'inline-block' : 'none';
    this._renderTray();
    this._renderBody(sec);
    this.footEl.textContent = isFinale
      ? 'Clinical Trial Milestone Reached'
      : `Open Queries Resolved: ${this.state.resolvedQueries} / ${this.state.totalQueries}`;
    this.backdrop.classList.add('is-open');
  }

  close() {
    if (this.state.activeModal !== 'card') return;
    this.state.activeModal = null;
    if (this.state.phase === MATCH_PHASES.FINALE) {
      this.state.phase = MATCH_PHASES.PLAY;
    }
    this.backdrop.classList.remove('is-open');
    if (this.onClose) this.onClose();
  }

  dispose() {
    this.backdrop.remove();
  }
}
