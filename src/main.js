import './ui/styles.css';
import { Game } from './core/Game.js';

const game = new Game();
game.init().catch((err) => {
  console.error('Clinical Data Campus boot error:', err);
  const root = document.getElementById('ui-root');
  if (root) {
    const fallback = document.createElement('div');
    fallback.className = 'cdc-modal-backdrop is-open';
    fallback.innerHTML = `
      <div class="cdc-card">
        <div class="cdc-card-header">
          <div>
            <h2 class="cdc-card-title">Akshat Sunil Jain — Interactive Resume</h2>
            <p class="cdc-card-sub">3D initialization failed; Classic Resume view is available below.</p>
          </div>
          <button type="button" class="cdc-btn cdc-btn-gold" id="cdc-fallback-reload">Reload</button>
        </div>
      </div>
    `;
    root.appendChild(fallback);
    fallback.querySelector('#cdc-fallback-reload')?.addEventListener('click', () => window.location.reload());
  }
});
