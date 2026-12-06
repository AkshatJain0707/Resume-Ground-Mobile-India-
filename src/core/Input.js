export class Input {
  constructor(canvas, events) {
    this.canvas = canvas;
    this.events = events;
    this.keys = new Set();
    this.mouseButtons = new Set();
    this.pointerLocked = false;
    this.aimLockEnabled = false;
    this.isDragging = false;
    this.lastMouseX = 0;
    this.lastMouseY = 0;

    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    this.jumpBufferTimer = 0;

    // Touch / Mobile virtual inputs
    this.touch = {
      moveX: 0,
      moveY: 0,
      sprint: false,
      firing: false,
      ads: false,
      lookDX: 0,
      lookDY: 0,
      gyroDX: 0,
      gyroDY: 0,
    };

    // Gamepad edge state
    this._prevPadButtons = [];
    this._gyroHandler = null;
    this._handlers = {};
    this._bind();
  }

  _bind() {
    const h = this._handlers;

    h.keydown = (e) => {
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
      const firstPress = !this.keys.has(e.code);
      this.keys.add(e.code);

      if (firstPress) {
        if (e.code === 'Space') this.jumpBufferTimer = 0.1;
        if (e.code === 'KeyE') this.events.emit('input:interact');
        if (e.code === 'KeyR') this.events.emit('input:reload');
        if (e.code === 'KeyF') this.events.emit('input:melee');
        if (e.code === 'KeyG') this.events.emit('input:grenade');
        if (e.code === 'KeyC') this.events.emit('input:crouchToggle');
        if (e.code === 'ControlLeft' || e.code === 'ControlRight') this.events.emit('input:proneToggle');
        if (e.code === 'KeyB') this.events.emit('input:emoteToggle');
        if (e.code === 'KeyQ' || e.code === 'KeyV') this.events.emit('input:shoulderSwap');
        if (e.code === 'KeyL') this.events.emit('input:aimLockToggle');
        if (e.code === 'Digit1') this.events.emit('input:weapon', 0);
        if (e.code === 'Digit2') this.events.emit('input:weapon', 1);
        if (e.code === 'Digit3') this.events.emit('input:consumable');
        if (e.code === 'Tab' || e.code === 'KeyM') this.events.emit('input:mapToggle');
        if (e.code === 'KeyP') this.events.emit('input:ping');
        if (e.code === 'Escape') {
          if (this.pointerLocked) {
            this.aimLockEnabled = false;
            this.exitPointerLock();
          } else {
            this.events.emit('input:menuToggle');
          }
        }
        if (e.code === 'Backquote') this.events.emit('input:debugToggle');
      }
    };

    h.keyup = (e) => {
      this.keys.delete(e.code);
    };

    h.mousedown = (e) => {
      if (e.target !== this.canvas) return;
      this.mouseButtons.add(e.button);
      if (e.button === 1) {
        e.preventDefault();
        this.events.emit('input:ping');
      }
      if ((e.button === 0 || e.button === 2) && !this.pointerLocked) {
        this.isDragging = true;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
        if (this.aimLockEnabled && e.button === 0) {
          this.tryPointerLock();
        }
      }
    };

    h.mouseup = (e) => {
      this.mouseButtons.delete(e.button);
      if (!this.mouseButtons.has(0) && !this.mouseButtons.has(2)) {
        this.isDragging = false;
      }
    };

    h.mousemove = (e) => {
      if (this.pointerLocked) {
        this.lookDeltaX += e.movementX || 0;
        this.lookDeltaY += e.movementY || 0;
      } else if (this.isDragging) {
        const dx = e.clientX - this.lastMouseX;
        const dy = e.clientY - this.lastMouseY;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
        this.lookDeltaX += dx;
        this.lookDeltaY += dy;
      }
    };

    h.contextmenu = (e) => {
      if (e.target === this.canvas) e.preventDefault();
    };

    h.pointerlockchange = () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
      if (!this.pointerLocked) this.aimLockEnabled = false;
      this.events.emit('input:pointerlock', this.pointerLocked);
    };

    h.blur = () => {
      this.keys.clear();
      this.mouseButtons.clear();
      this.isDragging = false;
    };

    window.addEventListener('keydown', h.keydown);
    window.addEventListener('keyup', h.keyup);
    window.addEventListener('mousedown', h.mousedown);
    window.addEventListener('mouseup', h.mouseup);
    window.addEventListener('mousemove', h.mousemove);
    window.addEventListener('contextmenu', h.contextmenu);
    document.addEventListener('pointerlockchange', h.pointerlockchange);
    window.addEventListener('blur', h.blur);
  }

  setAimLock(enabled) {
    this.aimLockEnabled = !!enabled;
    if (this.aimLockEnabled) this.tryPointerLock();
    else this.exitPointerLock();
  }

  tryPointerLock() {
    try {
      if (document.pointerLockElement !== this.canvas && this.canvas.requestPointerLock) {
        const res = this.canvas.requestPointerLock();
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      }
    } catch {
      // Fallback drag look remains active if pointer lock is disallowed
    }
  }

  exitPointerLock() {
    try {
      if (document.pointerLockElement) {
        document.exitPointerLock();
      }
    } catch {
      // Ignore
    }
  }

  setGyroEnabled(enabled) {
    if (enabled && !this._gyroHandler && window.DeviceOrientationEvent) {
      let lastAlpha = null;
      let lastBeta = null;
      this._gyroHandler = (e) => {
        if (e.alpha == null || e.beta == null) return;
        if (lastAlpha !== null) {
          let da = e.alpha - lastAlpha;
          if (da > 180) da -= 360;
          if (da < -180) da += 360;
          const db = e.beta - lastBeta;
          this.touch.gyroDX += -da * 2.5;
          this.touch.gyroDY += -db * 2.5;
        }
        lastAlpha = e.alpha;
        lastBeta = e.beta;
      };
      window.addEventListener('deviceorientation', this._gyroHandler);
    } else if (!enabled && this._gyroHandler) {
      window.removeEventListener('deviceorientation', this._gyroHandler);
      this._gyroHandler = null;
    }
  }

  triggerJump() {
    this.jumpBufferTimer = 0.1;
  }

  update(dt, settings) {
    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    const sens = (settings?.sensitivity || 1.0) * 0.0024;
    const invertY = settings?.invertY ? -1 : 1;

    // Poll Gamepad API
    let padMoveX = 0;
    let padMoveY = 0;
    let padSprint = false;
    let padFire = false;
    let padAds = false;
    let padLookX = 0;
    let padLookY = 0;

    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads && (pads[0] || pads[1]);
    if (pad) {
      const dead = 0.16;
      const ax0 = Math.abs(pad.axes[0] || 0) > dead ? pad.axes[0] : 0;
      const ax1 = Math.abs(pad.axes[1] || 0) > dead ? pad.axes[1] : 0;
      const ax2 = Math.abs(pad.axes[2] || 0) > dead ? pad.axes[2] : 0;
      const ax3 = Math.abs(pad.axes[3] || 0) > dead ? pad.axes[3] : 0;

      padMoveX = ax0;
      padMoveY = -ax1;
      padLookX = ax2 * 2.4 * dt * 60;
      padLookY = ax3 * 1.9 * dt * 60;

      const pressed = (idx) => !!(pad.buttons[idx] && pad.buttons[idx].pressed);
      const justPressed = (idx) => pressed(idx) && !this._prevPadButtons[idx];

      padFire = pressed(7); // RT
      padAds = pressed(6); // LT
      padSprint = pressed(10); // L3

      if (justPressed(0)) this.triggerJump(); // A
      if (justPressed(1)) this.events.emit('input:crouchToggle'); // B
      if (justPressed(2)) this.events.emit('input:reload'); // X
      if (justPressed(3)) this.events.emit('input:interact'); // Y
      if (justPressed(4)) this.events.emit('input:weapon', 0); // LB
      if (justPressed(5)) this.events.emit('input:weapon', 1); // RB
      if (justPressed(8)) this.events.emit('input:mapToggle'); // Back
      if (justPressed(9)) this.events.emit('input:menuToggle'); // Start

      for (let i = 0; i < pad.buttons.length; i++) {
        this._prevPadButtons[i] = !!pad.buttons[i].pressed;
      }
    }

    const kbX = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    const kbY = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);

    let moveX = kbX + this.touch.moveX + padMoveX;
    let moveY = kbY + this.touch.moveY + padMoveY;
    const mag = Math.hypot(moveX, moveY);
    if (mag > 1) {
      moveX /= mag;
      moveY /= mag;
    }

    const lookX = (this.lookDeltaX + this.touch.lookDX + this.touch.gyroDX + padLookX * 4) * sens;
    const lookY = (this.lookDeltaY + this.touch.lookDY + this.touch.gyroDY + padLookY * 4) * sens * invertY;

    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    this.touch.lookDX = 0;
    this.touch.lookDY = 0;
    this.touch.gyroDX = 0;
    this.touch.gyroDY = 0;

    return {
      moveX,
      moveY,
      sprint: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touch.sprint || padSprint,
      fire: this.mouseButtons.has(0) || this.touch.firing || padFire,
      ads: this.mouseButtons.has(2) || this.touch.ads || padAds,
      freeLook: this.keys.has('AltLeft') || this.keys.has('AltRight'),
      peekLeft: this.keys.has('KeyZ'),
      peekRight: this.keys.has('KeyX'),
      jumpQueued: this.jumpBufferTimer > 0,
      lookX,
      lookY,
    };
  }

  consumeJumpBuffer() {
    this.jumpBufferTimer = 0;
  }

  dispose() {
    const h = this._handlers;
    window.removeEventListener('keydown', h.keydown);
    window.removeEventListener('keyup', h.keyup);
    window.removeEventListener('mousedown', h.mousedown);
    window.removeEventListener('mouseup', h.mouseup);
    window.removeEventListener('mousemove', h.mousemove);
    window.removeEventListener('contextmenu', h.contextmenu);
    document.removeEventListener('pointerlockchange', h.pointerlockchange);
    window.removeEventListener('blur', h.blur);
    this.setGyroEnabled(false);
  }
}
