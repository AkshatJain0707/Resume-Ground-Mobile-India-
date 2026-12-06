import { DEFAULT_SETTINGS, Save } from '../core/Save.js';

export class SettingsModal {
  constructor(rootEl, state, settings, onApply, onClose) {
    this.state = state;
    this.settings = settings;
    this.onApply = onApply;
    this.onClose = onClose;

    this.backdrop = document.createElement('div');
    this.backdrop.className = 'cdc-modal-backdrop';
    this.backdrop.innerHTML = `
      <div class="cdc-card" role="dialog" aria-modal="true">
        <div class="cdc-card-kicker">SYSTEM PREFERENCES</div>
        <div class="cdc-card-header">
          <div>
            <h2 class="cdc-card-title">Settings</h2>
            <p class="cdc-card-sub">Graphics pipeline, camera sensitivity, audio, and mobile gyroscope</p>
          </div>
          <button type="button" class="cdc-btn" data-close>Close [Esc]</button>
        </div>
        <div class="cdc-card-body">
          <div class="cdc-settings-grid">
            <label class="cdc-setting-row">
              <span>Graphics Quality</span>
              <select data-key="quality">
                <option value="auto">Auto (Adaptive FPS)</option>
                <option value="ultra">Ultra (GTAO + Bloom + DOF + SMAA)</option>
                <option value="high">High (Bloom + SMAA + Shadows)</option>
                <option value="medium">Medium</option>
                <option value="low">Low (Max FPS)</option>
              </select>
            </label>
            <label class="cdc-setting-row">
              <span>Time of Day / Sky Preset</span>
              <select data-key="skyPreset">
                <option value="golden_dusk">Golden Dusk</option>
                <option value="neon_night">Neon Night</option>
                <option value="overcast_dawn">Overcast Dawn</option>
              </select>
            </label>
            <label class="cdc-setting-row">
              <span>Mouse / Touch Sensitivity (<b data-val="sensitivity"></b>)</span>
              <input type="range" min="0.3" max="2.4" step="0.1" data-key="sensitivity" />
            </label>
            <label class="cdc-setting-row">
              <span>Field of View (<b data-val="fov"></b>°)</span>
              <input type="range" min="55" max="90" step="1" data-key="fov" />
            </label>
            <label class="cdc-setting-row">
              <span>Master Volume (<b data-val="masterVolume"></b>)</span>
              <input type="range" min="0" max="1" step="0.05" data-key="masterVolume" />
            </label>
            <label class="cdc-setting-row">
              <span>SFX Volume (<b data-val="sfxVolume"></b>)</span>
              <input type="range" min="0" max="1" step="0.05" data-key="sfxVolume" />
            </label>
            <label class="cdc-setting-row">
              <span>Music Volume (<b data-val="musicVolume"></b>)</span>
              <input type="range" min="0" max="1" step="0.05" data-key="musicVolume" />
            </label>
            <label class="cdc-setting-row">
              <span>Invert Look Y</span>
              <input type="checkbox" data-key="invertY" />
            </label>
            <label class="cdc-setting-row">
              <span>Mobile Gyroscope Aim</span>
              <input type="checkbox" data-key="gyroEnabled" />
            </label>
          </div>
        </div>
        <div class="cdc-card-footer">
          <button type="button" class="cdc-btn cdc-btn-danger" data-reset>Reset Defaults</button>
          <button type="button" class="cdc-btn" data-close-btn>Save &amp; Return</button>
        </div>
      </div>
    `;
    rootEl.appendChild(this.backdrop);

    this.inputs = this.backdrop.querySelectorAll('[data-key]');
    this.inputs.forEach((el) => {
      el.addEventListener('input', () => this._handleChange(el));
      el.addEventListener('change', () => this._handleChange(el));
    });

    this.backdrop.querySelector('[data-close]').addEventListener('click', () => this.close());
    this.backdrop.querySelector('[data-close-btn]').addEventListener('click', () => this.close());
    this.backdrop.querySelector('[data-reset]').addEventListener('click', () => {
      Object.assign(this.settings, DEFAULT_SETTINGS);
      this._syncUI();
      Save.saveSettings(this.settings);
      if (this.onApply) this.onApply(this.settings);
    });
    this.backdrop.addEventListener('click', (e) => {
      if (e.target === this.backdrop) this.close();
    });

    this._syncUI();
  }

  _handleChange(el) {
    const k = el.dataset.key;
    if (el.type === 'checkbox') {
      this.settings[k] = el.checked;
    } else if (el.type === 'range') {
      this.settings[k] = parseFloat(el.value);
    } else {
      this.settings[k] = el.value;
    }
    this._syncUI();
    Save.saveSettings(this.settings);
    if (this.onApply) this.onApply(this.settings);
  }

  _syncUI() {
    this.inputs.forEach((el) => {
      const k = el.dataset.key;
      const val = this.settings[k];
      if (el.type === 'checkbox') el.checked = !!val;
      else el.value = String(val);

      const label = this.backdrop.querySelector(`[data-val="${k}"]`);
      if (label) {
        label.textContent = typeof val === 'number' ? (k === 'fov' ? String(val) : val.toFixed(2)) : String(val);
      }
    });
  }

  open(returnModal = null) {
    this._returnModal = returnModal;
    this.state.activeModal = 'settings';
    this._syncUI();
    this.backdrop.classList.add('is-open');
  }

  close() {
    if (this.state.activeModal !== 'settings') return;
    this.state.activeModal = this._returnModal || null;
    this.backdrop.classList.remove('is-open');
    if (this.onClose) this.onClose(this._returnModal);
  }

  dispose() {
    this.backdrop.remove();
  }
}
