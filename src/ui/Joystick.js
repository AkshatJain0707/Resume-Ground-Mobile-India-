import { isMobileDevice } from '../core/Quality.js';
import { MATCH_PHASES } from '../core/State.js';

export class Joystick {
  constructor(rootEl, input, state, events) {
    this.input = input;
    this.state = state;
    this.events = events;
    this.touchActive = isMobileDevice() || ('ontouchstart' in window && navigator.maxTouchPoints > 0);

    this.el = document.createElement('div');
    this.el.className = 'cdc-mobile-layer';
    this.el.innerHTML = `
      <div class="cdc-touch-zone-left"></div>
      <div class="cdc-touch-zone-right"></div>
      <div class="cdc-joy-base">
        <div class="cdc-joy-sprint">SPRINT</div>
        <div class="cdc-joy-knob"></div>
      </div>
      <button type="button" class="cdc-touch-btn cdc-touch-fire-r" data-action="fire">FIRE</button>
      <button type="button" class="cdc-touch-btn cdc-touch-fire-l" data-action="fire">FIRE</button>
      <button type="button" class="cdc-touch-btn cdc-touch-ads" data-action="ads">ADS</button>
      <button type="button" class="cdc-touch-btn cdc-touch-jump" data-action="jump">JUMP</button>
      <button type="button" class="cdc-touch-btn cdc-touch-crouch" data-action="crouch">CROUCH</button>
      <button type="button" class="cdc-touch-btn cdc-touch-reload" data-action="reload">RLD</button>
      <button type="button" class="cdc-touch-btn cdc-touch-emp" data-action="emp">EMP</button>
      <button type="button" class="cdc-touch-btn cdc-touch-interact" data-action="interact" style="display:none">USE [E]</button>
    `;
    rootEl.appendChild(this.el);

    this.leftZone = this.el.querySelector('.cdc-touch-zone-left');
    this.rightZone = this.el.querySelector('.cdc-touch-zone-right');
    this.joyBase = this.el.querySelector('.cdc-joy-base');
    this.joyKnob = this.el.querySelector('.cdc-joy-knob');
    this.interactBtn = this.el.querySelector('[data-action="interact"]');

    this.leftPointerId = null;
    this.leftOrigin = { x: 0, y: 0 };
    this.rightPointerId = null;
    this.rightLast = { x: 0, y: 0 };
    this.firePointers = new Set();

    this._handlers = {};
    this._bind();
    this._refreshVisibility();
  }

  _bind() {
    this._handlers.onFirstTouch = () => {
      if (!this.touchActive) {
        this.touchActive = true;
        this._refreshVisibility();
      }
    };
    window.addEventListener('touchstart', this._handlers.onFirstTouch, { passive: true });

    // Left movement joystick
    this.leftZone.addEventListener('pointerdown', (e) => {
      if (this.leftPointerId !== null) return;
      this.leftPointerId = e.pointerId;
      this.leftOrigin.x = e.clientX;
      this.leftOrigin.y = e.clientY;
      this.joyBase.style.left = `${e.clientX}px`;
      this.joyBase.style.top = `${e.clientY}px`;
      this.joyBase.style.display = 'block';
      this.joyKnob.style.transform = 'translate(0px, 0px)';
      this.leftZone.setPointerCapture(e.pointerId);
    });

    this.leftZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.leftPointerId) return;
      const dx = e.clientX - this.leftOrigin.x;
      const dy = e.clientY - this.leftOrigin.y;
      const maxR = 46;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(dist, maxR);
      const ang = Math.atan2(dy, dx);
      const kx = Math.cos(ang) * clamped;
      const ky = Math.sin(ang) * clamped;

      this.joyKnob.style.transform = `translate(${kx}px, ${ky}px)`;
      this.input.touch.moveX = kx / maxR;
      this.input.touch.moveY = -ky / maxR;
      this.input.touch.sprint = dy < -40;
    });

    const resetLeft = (e) => {
      if (e.pointerId !== this.leftPointerId) return;
      this.leftPointerId = null;
      this.joyBase.style.display = 'none';
      this.input.touch.moveX = 0;
      this.input.touch.moveY = 0;
      this.input.touch.sprint = false;
    };
    this.leftZone.addEventListener('pointerup', resetLeft);
    this.leftZone.addEventListener('pointercancel', resetLeft);

    // Right look drag
    this.rightZone.addEventListener('pointerdown', (e) => {
      if (this.rightPointerId !== null) return;
      this.rightPointerId = e.pointerId;
      this.rightLast.x = e.clientX;
      this.rightLast.y = e.clientY;
      this.rightZone.setPointerCapture(e.pointerId);
    });

    this.rightZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.rightPointerId) return;
      const dx = e.clientX - this.rightLast.x;
      const dy = e.clientY - this.rightLast.y;
      this.rightLast.x = e.clientX;
      this.rightLast.y = e.clientY;
      this.input.touch.lookDX += dx * 2.1;
      this.input.touch.lookDY += dy * 2.1;
    });

    const resetRight = (e) => {
      if (e.pointerId !== this.rightPointerId) return;
      this.rightPointerId = null;
    };
    this.rightZone.addEventListener('pointerup', resetRight);
    this.rightZone.addEventListener('pointercancel', resetRight);

    // Action buttons
    this.el.querySelectorAll('[data-action]').forEach((btn) => {
      const act = btn.dataset.action;
      if (act === 'fire') {
        btn.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          this.firePointers.add(e.pointerId);
          this.input.touch.firing = true;
          btn.setPointerCapture(e.pointerId);
        });
        const stopFire = (e) => {
          this.firePointers.delete(e.pointerId);
          this.input.touch.firing = this.firePointers.size > 0;
        };
        btn.addEventListener('pointerup', stopFire);
        btn.addEventListener('pointercancel', stopFire);
      } else if (act === 'ads') {
        btn.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          this.input.touch.ads = !this.input.touch.ads;
          btn.style.borderColor = this.input.touch.ads ? '#ffd24a' : 'rgba(34, 230, 255, 0.6)';
        });
      } else if (act === 'jump') {
        btn.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          this.input.triggerJump();
        });
      } else if (act === 'crouch') {
        btn.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          this.events.emit('input:crouchToggle');
        });
      } else if (act === 'reload') {
        btn.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          this.events.emit('input:reload');
        });
      } else if (act === 'emp') {
        btn.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          this.events.emit('input:grenade');
        });
      } else if (act === 'interact') {
        btn.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          this.events.emit('input:interact');
        });
      }
    });
  }

  _refreshVisibility() {
    const p = this.state.phase;
    const activePlay =
      (p === MATCH_PHASES.PLAY ||
        p === MATCH_PHASES.WAITING_AREA ||
        p === MATCH_PHASES.AIRCRAFT ||
        p === MATCH_PHASES.FREEFALL ||
        p === MATCH_PHASES.PARACHUTE) &&
      !this.state.activeModal;
    this.el.classList.toggle('is-visible', this.touchActive && activePlay);
  }

  update(hasPrompt) {
    this._refreshVisibility();
    this.interactBtn.style.display = hasPrompt ? 'flex' : 'none';
  }

  dispose() {
    window.removeEventListener('touchstart', this._handlers.onFirstTouch);
    this.el.remove();
  }
}
