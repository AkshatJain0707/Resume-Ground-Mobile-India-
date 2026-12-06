import content from './Content.json';
import { STATIONS } from './Stations.config.js';
import { renderSectionEntries } from './Cards.js';

export class Classic {
  constructor(rootEl, state, events, onClose) {
    this.state = state;
    this.events = events;
    this.onClose = onClose;

    this.backdrop = document.createElement('div');
    this.backdrop.className = 'cdc-modal-backdrop';

    let sectionsHtml = '';
    for (const st of STATIONS) {
      const sec = content.sections[st.id];
      if (!sec) continue;
      let inner = '';
      if (sec.groups && sec.groups.length) {
        for (const grp of sec.groups) {
          inner += `<div class="cdc-skill-group"><div class="cdc-skill-label">${grp.label}</div><div class="cdc-chips">`;
          for (const item of grp.items) inner += `<span class="cdc-chip">${item}</span>`;
          inner += '</div></div>';
        }
      } else if (sec.isContact) {
        inner += `
          <div class="cdc-contact-actions">
            <button type="button" class="cdc-btn" disabled>Download Resume [RESUME_URL]</button>
            <button type="button" class="cdc-btn" disabled>LinkedIn [LINKEDIN_URL]</button>
            <a class="cdc-btn cdc-btn-gold" href="mailto:${content.owner.email}" style="text-decoration:none;">Email</a>
          </div>
        `;
      } else {
        inner += renderSectionEntries(sec.entries);
      }
      sectionsHtml += `<section class="cdc-classic-sec"><h3>${st.section.toUpperCase()}</h3>${inner}</section>`;
    }

    this.backdrop.innerHTML = `
      <div class="cdc-card cdc-card-wide" role="dialog" aria-modal="true">
        <div class="cdc-card-header">
          <div>
            <h2 class="cdc-card-title">${content.owner.name}</h2>
            <p class="cdc-card-sub">${content.owner.title}</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="cdc-btn cdc-btn-gold" data-print>Save PDF / Print</button>
            <button type="button" class="cdc-btn" data-close>Close [Esc]</button>
          </div>
        </div>
        <div class="cdc-card-body">${sectionsHtml}</div>
      </div>
    `;
    rootEl.appendChild(this.backdrop);

    this.backdrop.querySelector('[data-close]').addEventListener('click', () => this.close());
    this.backdrop.querySelector('[data-print]').addEventListener('click', () => window.print());
    this.backdrop.addEventListener('click', (e) => {
      if (e.target === this.backdrop) this.close();
    });
  }

  open() {
    this.state.activeModal = 'classic';
    this.backdrop.classList.add('is-open');
  }

  close() {
    if (this.state.activeModal !== 'classic') return;
    this.state.activeModal = null;
    this.backdrop.classList.remove('is-open');
    if (this.onClose) this.onClose();
  }

  dispose() {
    this.backdrop.remove();
  }
}
