import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';

import { Events } from './Events.js';
import { createInitialState, MODES, MATCH_PHASES } from './State.js';
import { Save } from './Save.js';
import { AutoQualityScaler, detectSoftwareWebGL, resolveQualityProfile } from './Quality.js';
import { Input } from './Input.js';
import { Loop } from './Loop.js';
import { Assets } from './Assets.js';
import { Debug } from './Debug.js';
import { Timers } from './Timers.js';

import { Physics } from '../physics/Physics.js';
import { Sky } from '../world/Sky.js';
import { Ocean } from '../world/Ocean.js';
import { Terrain } from '../world/Terrain.js';
import { Nav } from '../world/Nav.js';
import { Zones } from '../world/Zones.js';
import { Buildings } from '../world/Buildings.js';
import { Props } from '../world/Props.js';
import { Loot } from '../world/Loot.js';
import { WaitingArea } from '../world/WaitingArea.js';

import { LobbyScene } from '../lobby/LobbyScene.js';
import { LobbyUI } from '../ui/LobbyUI.js';

import { PlayerAnim } from '../player/PlayerAnim.js';
import { PlayerController } from '../player/PlayerController.js';
import { CameraDirector } from '../player/CameraDirector.js';
import { AIRCRAFT_CINEMATIC_SHOTS } from '../player/Camera.config.js';
import { Parachute } from '../player/Parachute.js';
import { Vehicle } from '../player/Vehicle.js';
import { Inventory } from '../player/Inventory.js';
import { Stats } from '../player/Stats.js';

import { FX } from '../combat/FX.js';
import { Decals } from '../combat/Decals.js';
import { Tracers } from '../combat/Tracers.js';
import { Projectiles } from '../combat/Projectiles.js';
import { Weapon } from '../combat/Weapon.js';

import { Spawner } from '../ai/Spawner.js';
import { ShowdownBoss } from '../ai/ShowdownBoss.js';

import { Destructible } from '../resume/Destructible.js';
import { Cards } from '../resume/Cards.js';
import { Classic } from '../resume/Classic.js';
import { WORLD_PLAY_LIMIT } from '../resume/Stations.config.js';

import { AudioBus } from '../audio/AudioBus.js';
import { Sfx } from '../audio/Sfx.js';
import { Music } from '../audio/Music.js';

import { Hud } from '../ui/Hud.js';
import { Joystick } from '../ui/Joystick.js';
import { Menus } from '../ui/Menus.js';
import { TacticalMap } from '../ui/Map.js';
import { SettingsModal } from '../ui/Settings.js';

const V3PostShader = {
  uniforms: {
    tDiffuse: { value: null },
    uVignette: { value: 0.22 },
    uDamage: { value: 0.0 },
    uLowHp: { value: 0.0 },
    uSprint: { value: 0.0 },
    uShieldFlash: { value: 0.0 },
    uMotionBlur: { value: 1.0 },
    uTime: { value: 0.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uVignette;
    uniform float uDamage;
    uniform float uLowHp;
    uniform float uSprint;
    uniform float uShieldFlash;
    uniform float uMotionBlur;
    uniform float uTime;
    varying vec2 vUv;

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);
      vec2 dir = dist > 0.0001 ? centered / dist : vec2(0.0);

      // Edge radial blur during sprint or skydiving
      vec3 baseCol = texture2D(tDiffuse, vUv).rgb;
      if (uMotionBlur > 0.5 && uSprint > 0.01) {
        float blurAmt = uSprint * 0.0045 * smoothstep(0.18, 0.78, dist);
        vec3 b1 = texture2D(tDiffuse, vUv - dir * blurAmt).rgb;
        vec3 b2 = texture2D(tDiffuse, vUv - dir * blurAmt * 2.0).rgb;
        baseCol = baseCol * 0.5 + b1 * 0.32 + b2 * 0.18;
      }

      // Subtle chromatic aberration on hit or sprint edge
      float ca = (uDamage * 0.009 + uSprint * 0.0018) * smoothstep(0.18, 0.78, dist);
      float r = texture2D(tDiffuse, vUv + dir * ca).r;
      float b = texture2D(tDiffuse, vUv - dir * ca).b;
      vec3 col = vec3(mix(baseCol.r, r, 0.7), baseCol.g, mix(baseCol.b, b, 0.7));

      // Subtle clinical-filmic contrast curve
      col = max(col, vec3(0.0));
      col = pow(col, vec3(0.96));

      // Gentle film grain (dithering)
      float grain = fract(sin(dot(vUv * vec2(12.9898, 78.233) + uTime * 0.17, vec2(37.719, 19.317))) * 43758.5453);
      col += (grain - 0.5) * 0.014;

      // Vignette + low-HP / damage / shield edge pulse
      float vig = smoothstep(0.34, 0.94, dist);
      col *= 1.0 - vig * uVignette;

      float pulse = 0.65 + 0.35 * sin(uTime * 7.0);
      float redMask = vig * (uDamage * 0.72 + uLowHp * 0.45 * pulse);
      col = mix(col, vec3(1.0, 0.14, 0.28), clamp(redMask, 0.0, 0.65));

      float cyanMask = vig * uShieldFlash * 0.55;
      col = mix(col, vec3(0.14, 0.9, 1.0), clamp(cyanMask, 0.0, 0.45));

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export class Game {
  constructor() {
    this.viewport = document.getElementById('viewport');
    this.uiRoot = document.getElementById('ui-root');
    this.events = new Events();
    this.state = createInitialState();
    this.settings = Save.loadSettings();
    this.isSoftwareGl = detectSoftwareWebGL();
    this.quality = resolveQualityProfile(this.settings.quality, this.isSoftwareGl);

    this._offs = [];
    this._handlers = {};
    this.slowmoTimer = 0;
    this.slowmoScale = 1.0;
    this.damageFlash = 0;
    this.shieldFlash = 0;
    this.disposed = false;

    this.matchSearchTimer = 0;
    this.pendingMode = MODES.RECRUITER_FAST;
    this.pendingSkipWaiting = false;
    this.aircraftElapsed = 0;
  }

  async init() {
    this._initRenderer();
    if (!this.renderer) {
      this._mountFallbackUI();
      return;
    }

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      this.settings.fov || 68,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.15,
      4500
    );

    this.timers = new Timers();
    this.assets = new Assets(this.renderer);
    this.audioBus = new AudioBus();
    this.sfx = new Sfx(this.audioBus);
    this.music = new Music(this.audioBus);

    this.physics = new Physics();
    await this.physics.init();

    // World & Campus Island (640m x 640m + 6km Ocean + Cloud Deck)
    this.sky = new Sky(this.scene, this.renderer, this.quality);
    this.ocean = new Ocean(this.scene, this.quality);
    this.sky.applyPreset(this.settings.skyPreset || 'golden_dusk', this.ocean);
    this.terrain = new Terrain(this.scene, this.physics, this.renderer);
    this.nav = new Nav(this.scene, this.quality);
    this.zones = new Zones(this.scene, this.events);
    this.buildings = new Buildings(this.scene, this.physics);
    this.props = new Props(this.scene);
    this.loot = new Loot(this.scene, this.events);

    // Player & Combat
    this.stats = new Stats(this.state, this.events);
    this.inventory = new Inventory(this.events);
    this.playerAnim = new PlayerAnim(this.scene, this.physics);
    this.playerAnim.applyColors(this.settings);
    this.cameraRig = new CameraDirector(this.camera, this.physics);
    this.playerCtrl = new PlayerController(this.physics, this.playerAnim, (impactSpeed) => {
      this.cameraRig.addLandingDip(impactSpeed);
      this.sfx.land(impactSpeed > 10);
    });
    this.parachute = new Parachute(this.scene, this.events);
    this.vehicle = new Vehicle(this.scene);

    this.fx = new FX(this.scene, this.quality);
    this.decals = new Decals(this.scene);
    this.tracers = new Tracers(this.scene, 64);
    this.waitingArea = new WaitingArea(this.scene, this.physics, this.fx);
    this.projectiles = new Projectiles(this.scene, this.fx, this.events);
    this.weapon = new Weapon(
      this.physics,
      this.cameraRig,
      this.fx,
      this.decals,
      this.tracers,
      this.projectiles,
      this.events
    );

    // AI & Destructibles
    this.spawner = new Spawner(this.scene, this.fx, this.loot, this.stats, this.events, this.state);
    this.showdownBoss = new ShowdownBoss(this.scene, this.fx, this.state, this.events, () => {
      this.stats.addXp(250, 'Audit-Prime Defeated');
      this.destructible.completeVaultFinale();
    });
    this.destructible = new Destructible(
      this.scene,
      this.physics,
      this.props,
      this.fx,
      this.stats,
      this.state,
      this.events,
      this.loot,
      this.decals,
      this.timers
    );

    // 3D Ping Beacon
    const pingGeo = new THREE.CylinderGeometry(0.24, 0.24, 40, 12);
    const pingMat = new THREE.MeshBasicMaterial({
      color: 0xffd24a,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    this.pingMesh = new THREE.Mesh(pingGeo, pingMat);
    this.pingMesh.visible = false;
    this.scene.add(this.pingMesh);
    this._pingGeo = pingGeo;
    this._pingMat = pingMat;

    // Input & UI
    this.input = new Input(this.renderer.domElement, this.events);
    this.input.setGyroEnabled(this.settings.gyroEnabled);

    const onModalClose = () => {
      // Keep cursor free by default unless player explicitly toggled Aim Lock
      if (this._isPlayablePhase() && this.input.aimLockEnabled) {
        this.input.tryPointerLock();
      }
    };

    this.cards = new Cards(this.uiRoot, this.state, this.events, onModalClose);
    this.classic = new Classic(this.uiRoot, this.state, this.events, onModalClose);
    this.mapModal = new TacticalMap(this.uiRoot, this.state, this.events, onModalClose);
    this.settingsModal = new SettingsModal(
      this.uiRoot,
      this.state,
      this.settings,
      (s) => this._applySettings(s),
      (returnModal) => {
        if (returnModal === 'pause') this.menus.renderPauseMenu();
        else if (this.state.phase === MATCH_PHASES.LOBBY) {
          this.lobbyUI?.syncSettings(this.settings);
          this.lobbyUI?.setVisible(true);
        } else onModalClose();
      }
    );

    this.menus = new Menus(this.uiRoot, this.state, this.events, {
      onStartMode: (mode) => this.startMatch(mode, false),
      onReturnToLobby: () => this.returnToLobby(),
      onResume: onModalClose,
    });

    this.hud = new Hud(this.uiRoot, this.state, this.events);
    this.joystick = new Joystick(this.uiRoot, this.input, this.state, this.events);
    this.debug = new Debug(this.events, {
      decals: this.decals,
      tracers: this.tracers,
      fx: this.fx,
      scene: this.scene,
      renderer: this.renderer,
      quality: this.quality,
    });

    // V3 3D Lobby & AutoQualityScaler
    this.lobbyScene = this._createLobbyScene();
    this.lobbyUI = new LobbyUI(this.uiRoot, this.state, this.settings, this.events, {
      onSkyPreset: (preset) => {
        this.sky.applyPreset(preset, this.ocean);
        this.lobbyScene?.setSkyPreset(preset);
      },
      onApplySettings: (s) => this._applySettings(s),
      onLobbyWeapon: (slot) => this.lobbyScene?.setWeaponSlot(slot),
      onCameraPreset: (preset) => this.lobbyScene?.setCameraPreset(preset),
      onToggleRoam: (enabled) => this.lobbyScene?.setRoamMode(enabled),
      onTriggerHotspot: () => {
        const hs = this.lobbyScene?.getNearestHotspot();
        if (hs) this.lobbyScene.triggerHotspot(hs.id);
      },
      onCustomize: (s) => {
        this.lobbyScene?.applyColors(s);
        this.playerAnim.applyColors(s);
      },
      onLobbyEmote: (id) => {
        this.sfx.uiClick();
        this.lobbyScene?.triggerEmote(id);
      },
      onStartMatchFlow: (mode, skipWait) => this._beginMatchFlow(mode, skipWait),
      onSkipSearch: () => this._finishMatchSearch(),
    });

    this.autoQuality = new AutoQualityScaler(this.quality.tier, this.isSoftwareGl, (nextTier) => {
      if (this.settings.quality === 'auto') {
        this.quality = resolveQualityProfile('auto', this.isSoftwareGl, nextTier);
        this.debug.setRefs({
          decals: this.decals,
          tracers: this.tracers,
          fx: this.fx,
          scene: this.scene,
          renderer: this.renderer,
          quality: this.quality,
        });
        this._rebuildRendererQuality();
      }
    });

    this._initPostProcessing();
    this._bindEvents();
    this._applySettings(this.settings);

    this.loop = new Loop(this.renderer, this.isSoftwareGl, (dt, elapsed) => this._update(dt, elapsed));
    this.loop.start();
  }

  _createLobbyScene() {
    return new LobbyScene(this.renderer, this.settings, {
      isSoftwareGl: this.isSoftwareGl,
      qualityTier: this.quality.tier,
      isInputBlocked: () => !!this.state.activeModal || this.state.phase !== MATCH_PHASES.LOBBY,
      onRoamChange: (roaming) => {
        this.sfx.uiClick();
        this.lobbyUI?.setRoamState(roaming);
      },
      onHotspotTrigger: (id) => {
        this.sfx.uiClick();
        if (id === 'showdown_gate') {
          this._beginMatchFlow(MODES.SHOWDOWN, true);
        } else if (id === 'holo_table') {
          this.events.emit('ui:openClassic');
        } else if (id === 'hover_skiff') {
          this.events.emit('ui:toast', { text: 'Hover-Skiff Thrusters Online', type: 'cyan' });
        }
      },
    });
  }

  _isPlayablePhase() {
    const p = this.state.phase;
    return (
      p === MATCH_PHASES.WAITING_AREA ||
      p === MATCH_PHASES.AIRCRAFT ||
      p === MATCH_PHASES.FREEFALL ||
      p === MATCH_PHASES.PARACHUTE ||
      p === MATCH_PHASES.PLAY ||
      p === MATCH_PHASES.FINALE
    );
  }

  _initRenderer() {
    try {
      const renderer = new THREE.WebGLRenderer({
        antialias: this.quality.antialias,
        powerPreference: 'high-performance',
      });
      renderer.setPixelRatio(this.quality.dpr);
      renderer.setSize(window.innerWidth, window.innerHeight);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.shadowMap.enabled = this.quality.shadows;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      renderer.domElement.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        this.events.emit('ui:toast', { text: 'WebGL context lost — Classic Resume remains available', type: 'danger' });
      });

      this.viewport.appendChild(renderer.domElement);
      this.renderer = renderer;
    } catch {
      this.renderer = null;
    }
  }

  _mountFallbackUI() {
    this.classic = new Classic(this.uiRoot, this.state, this.events, null);
    this.classic.open();
  }

  _initPostProcessing() {
    if (this.composer) {
      this.gtaoPass?.dispose?.();
      this.bokehPass?.dispose?.();
      this.composer.dispose();
      this.composer = null;
    }
    this.renderPass = null;
    this.gtaoPass = null;
    this.bloomPass = null;
    this.bokehPass = null;
    this.colorPass = null;
    this.smaaPass = null;

    if (!this.quality.bloom && !this.quality.colorGrade) return;
    if (this.isSoftwareGl) return;

    const scale = this.quality.resScale || 1.0;
    const w = Math.max(1, Math.round(window.innerWidth * scale));
    const h = Math.max(1, Math.round(window.innerHeight * scale));
    const dpr = this.quality.dpr;

    const rt = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
    });
    const composer = new EffectComposer(this.renderer, rt);

    const activeScene = this.lobbyScene ? this.lobbyScene.scene : this.scene;
    const activeCam = this.lobbyScene ? this.lobbyScene.camera : this.camera;

    this.renderPass = new RenderPass(activeScene, activeCam);
    composer.addPass(this.renderPass);

    if (this.quality.gtao) {
      try {
        this.gtaoPass = new GTAOPass(activeScene, activeCam, w, h);
        this.gtaoPass.enabled = false;
        composer.addPass(this.gtaoPass);
      } catch {
        this.gtaoPass = null;
      }
    }

    if (this.quality.bloom) {
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.42, 0.46, 0.88);
      composer.addPass(this.bloomPass);
    }

    if (this.quality.dof) {
      try {
        this.bokehPass = new BokehPass(activeScene, activeCam, {
          focus: 4.35,
          aperture: 0.00018,
          maxblur: 0.006,
        });
        this.bokehPass.enabled = false;
        composer.addPass(this.bokehPass);
      } catch {
        this.bokehPass = null;
      }
    }

    if (this.quality.colorGrade) {
      this.colorPass = new ShaderPass(V3PostShader);
      this.colorPass.uniforms.uMotionBlur.value = this.quality.motionBlur ? 1.0 : 0.0;
      composer.addPass(this.colorPass);
    }

    if (this.quality.smaa) {
      this.smaaPass = new SMAAPass();
      composer.addPass(this.smaaPass);
    }

    composer.addPass(new OutputPass());
    composer.setPixelRatio(dpr);
    composer.setSize(w, h);
    this.composer = composer;
  }

  _rebuildRendererQuality() {
    if (!this.renderer) return;
    this.renderer.setPixelRatio(this.quality.dpr);
    this.renderer.shadowMap.enabled = this.quality.shadows;
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    if (this.scene && this.camera) {
      this._initPostProcessing();
    }
  }

  _applySettings(s) {
    this.settings = s;
    this.quality = resolveQualityProfile(s.quality, this.isSoftwareGl);
    this.autoQuality?.setBaseTier(this.quality.tier);
    this._rebuildRendererQuality();
    if (this.audioBus) this.audioBus.applySettings(s);
    if (this.input) this.input.setGyroEnabled(!!s.gyroEnabled);
    if (this.cameraRig) this.cameraRig.baseFov = s.fov || 68;
    if (this.sky && s.skyPreset) this.sky.applyPreset(s.skyPreset, this.ocean);
    this.playerAnim?.applyColors(s);
    this.lobbyScene?.applyColors(s);
    if (s.skyPreset) this.lobbyScene?.setSkyPreset(s.skyPreset);
    this.events.emit('ui:audioChanged', (s.masterVolume ?? 0.7) > 0);
    this.lobbyUI?.syncSettings(s);
    this.debug?.setRefs({
      decals: this.decals,
      tracers: this.tracers,
      fx: this.fx,
      scene: this.scene,
      renderer: this.renderer,
      quality: this.quality,
    });
  }

  _bindEvents() {
    this._handlers.resize = () => {
      if (!this.renderer || !this.camera) return;
      const w = window.innerWidth;
      const h = Math.max(1, window.innerHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.lobbyScene?.setAspect(w / h);
      this.renderer.setSize(w, h);
      if (this.composer) {
        const scale = this.quality.resScale || 1.0;
        this.composer.setPixelRatio(this.quality.dpr);
        this.composer.setSize(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)));
      }
    };
    window.addEventListener('resize', this._handlers.resize);

    const unlockAudio = () => {
      if (this.audioBus.unlock()) {
        this.audioBus.applySettings(this.settings);
      }
    };

    this._offs.push(
      this.events.on('input:interact', () => {
        if (this.state.phase !== MATCH_PHASES.PLAY || this.state.activeModal) return;
        if (this.loot.tryManualPickup(this.playerCtrl.pos, this.inventory, this.stats)) return;
        if (this.vehicle.mounted || this.vehicle.canMount(this.playerCtrl.pos)) {
          const mounted = this.vehicle.toggleMount(this.playerCtrl);
          this.events.emit('ui:toast', {
            text: mounted ? 'Mounted Hover-Skiff' : 'Dismounted Hover-Skiff',
            type: 'cyan',
          });
          return;
        }
        this.destructible.interactNearest(this.playerCtrl.pos, this.showdownBoss);
      }),
      this.events.on('input:reload', () => {
        if ((this.state.phase === MATCH_PHASES.PLAY || this.state.phase === MATCH_PHASES.WAITING_AREA) && !this.state.activeModal) {
          this.weapon.startReload(this.inventory);
        }
      }),
      this.events.on('input:melee', () => {
        if (this.state.phase === MATCH_PHASES.PLAY && !this.state.activeModal) {
          this.weapon.triggerMelee(this.playerCtrl.pos, this.playerAnim, this.destructible, this.spawner.bots, this.showdownBoss);
        }
      }),
      this.events.on('input:grenade', () => {
        if (this.state.phase === MATCH_PHASES.PLAY && !this.state.activeModal) {
          this.weapon.throwEmp(this.inventory, this.playerCtrl.pos);
        }
      }),
      this.events.on('input:crouchToggle', () => {
        if ((this.state.phase === MATCH_PHASES.PLAY || this.state.phase === MATCH_PHASES.WAITING_AREA) && !this.state.activeModal) {
          this.playerCtrl.toggleCrouch();
        }
      }),
      this.events.on('input:proneToggle', () => {
        if ((this.state.phase === MATCH_PHASES.PLAY || this.state.phase === MATCH_PHASES.WAITING_AREA) && !this.state.activeModal) {
          this.playerCtrl.toggleProne();
        }
      }),
      this.events.on('input:shoulderSwap', () => {
        this.cameraRig.swapShoulder();
      }),
      this.events.on('input:aimLockToggle', () => {
        if (!this._isPlayablePhase() || this.state.activeModal) return;
        this.input.setAimLock(!this.input.aimLockEnabled);
      }),
      this.events.on('ui:toggleAudio', () => {
        this.settings.masterVolume = this.settings.masterVolume > 0 ? 0 : 0.7;
        Save.saveSettings(this.settings);
        this._applySettings(this.settings);
      }),
      this.events.on('input:weapon', (slot) => {
        if ((this.state.phase === MATCH_PHASES.PLAY || this.state.phase === MATCH_PHASES.WAITING_AREA) && !this.state.activeModal) {
          this.weapon.swapWeapon(slot, this.inventory, this.playerAnim);
        }
      }),
      this.events.on('input:consumable', () => {
        if (this.state.phase !== MATCH_PHASES.PLAY || this.state.activeModal) return;
        if (!this.stats.startConsumable('medkit', this.inventory)) {
          if (!this.stats.startConsumable('shield', this.inventory)) {
            this.events.emit('ui:toast', { text: 'No applicable consumable ready', type: 'cyan' });
          }
        }
      }),
      this.events.on('input:useShield', () => {
        if (this.state.phase !== MATCH_PHASES.PLAY || this.state.activeModal) return;
        if (!this.stats.startConsumable('shield', this.inventory)) {
          this.events.emit('ui:toast', { text: 'Shield full or no Shield Cell ready', type: 'cyan' });
        }
      }),
      this.events.on('player:emote', (id) => {
        this.playerAnim.triggerEmote(id);
      }),
      this.events.on('ui:unlockPointer', () => {
        this.input.exitPointerLock();
      }),
      this.events.on('input:mapToggle', () => {
        if (!this._isPlayablePhase()) return;
        if (this.state.activeModal === 'map') {
          this.mapModal.close();
        } else if (!this.state.activeModal) {
          this.input.exitPointerLock();
          this.mapModal.open();
        }
      }),
      this.events.on('input:ping', () => {
        if (!this._isPlayablePhase()) return;
        const orig = new THREE.Vector3();
        const dir = new THREE.Vector3();
        this.cameraRig.getAimRay(orig, dir);
        const px = THREE.MathUtils.clamp(orig.x + dir.x * 48, -WORLD_PLAY_LIMIT, WORLD_PLAY_LIMIT);
        const pz = THREE.MathUtils.clamp(orig.z + dir.z * 48, -WORLD_PLAY_LIMIT, WORLD_PLAY_LIMIT);
        this._setPing(px, pz);
      }),
      this.events.on('map:setPing', ({ x, z }) => {
        this._setPing(x, z);
        this.mapModal.close();
      }),
      this.events.on('input:menuToggle', () => {
        if (this.state.activeModal === 'card') this.cards.close();
        else if (this.state.activeModal === 'classic') this.classic.close();
        else if (this.state.activeModal === 'map') this.mapModal.close();
        else if (this.state.activeModal === 'settings') this.settingsModal.close();
        else if (this.state.activeModal === 'pause') this.menus.closePause();
        else if (this._isPlayablePhase()) {
          this.input.exitPointerLock();
          this.menus.renderPauseMenu();
        }
      }),
      this.events.on('resume:openCard', ({ stationId, isFinale }) => {
        this.input.exitPointerLock();
        this.cards.open(stationId, isFinale);
      }),
      this.events.on('ui:openClassic', () => {
        this.input.exitPointerLock();
        this.classic.open();
      }),
      this.events.on('ui:openSettings', (returnModal) => {
        this.input.exitPointerLock();
        this.menus.hide();
        this.settingsModal.open(returnModal);
      }),
      this.events.on('ui:openResults', () => {
        this.input.exitPointerLock();
        this.menus.renderResults();
      }),
      this.events.on('station:resolved', (id) => {
        this.buildings.setZoneBeaconResolved(id, true);
      }),
      this.events.on('combat:shotFired', () => {
        if (this.state.phase === MATCH_PHASES.PLAY) this.state.shotsFired++;
      }),
      this.events.on('combat:shotHit', () => {
        if (this.state.phase === MATCH_PHASES.PLAY) this.state.shotsHit++;
      }),
      this.events.on('airdrop:skipWaiting', () => {
        if (this.state.phase === MATCH_PHASES.WAITING_AREA) {
          this._launchMule9Airdrop();
        }
      }),
      this.events.on('airdrop:skipIntro', () => {
        this.cameraRig.stopSequence();
      }),
      this.events.on('airdrop:phase', (nextPhase) => {
        this.cameraRig.stopSequence();
        this.state.phase = nextPhase;
      }),
      this.events.on('airdrop:landed', ({ accuracyBonus = 0, impactSpeed = 7.5 } = {}) => {
        this.cameraRig.stopSequence();
        this.state.phase = MATCH_PHASES.PLAY;
        this.cameraRig.addLandingDip(impactSpeed);
        this.sfx.land(true);
        if (accuracyBonus > 0) {
          this.state.landingAccuracyBonus = accuracyBonus;
          this.stats.addXp(accuracyBonus, 'Precision Drop');
        }
        this.events.emit('ui:toast', { text: 'Landed on Campus Island — Resolve 7 Open Queries', type: 'cyan' });
      }),
      this.events.on('player:damaged', () => {
        this.damageFlash = 1.0;
        this.cameraRig.addShake(0.09);
        this.playerAnim.triggerHitFlinch(Math.random() > 0.5 ? 1 : -1);
      }),
      this.events.on('player:defeated', () => {
        this.state.phase = MATCH_PHASES.DEFEAT;
        this.playerAnim.triggerRagdoll();
        this.input.exitPointerLock();
        this.timers.after(2.4, () => {
          if (this.state.phase === MATCH_PHASES.DEFEAT) {
            this.menus.renderDefeat();
          }
        });
      }),
      this.events.on('fx:cameraShake', (amount) => {
        this.cameraRig.addShake(amount || 0.2);
      }),
      this.events.on('fx:slowmo', ({ scale, duration }) => {
        this.slowmoScale = scale || 0.35;
        this.slowmoTimer = duration || 0.24;
      }),
      this.events.on('loot:pickup', (payload) => {
        if (payload?.type === 'chip') this.state.chipsCollected++;
        if (payload?.type === 'shield') this.shieldFlash = 1.0;
        this.sfx.pickup();
        if (payload?.label) this.events.emit('ui:toast', { text: payload.label, type: 'green' });
      }),
      this.events.on('sfx:shot', (id) => {
        unlockAudio();
        this.sfx.shot(id);
      }),
      this.events.on('sfx:chute', (stage) => {
        unlockAudio();
        this.sfx.chute(stage);
      }),
      this.events.on('sfx:melee', () => this.sfx.melee()),
      this.events.on('sfx:reload', () => this.sfx.reload()),
      this.events.on('sfx:swap', () => this.sfx.swap()),
      this.events.on('sfx:crack', () => this.sfx.crack()),
      this.events.on('sfx:shatter', () => this.sfx.shatter()),
      this.events.on('sfx:emp', () => this.sfx.emp()),
      this.events.on('sfx:botKill', () => this.sfx.botKill()),
      this.events.on('sfx:unlock', () => this.sfx.unlock()),
      this.events.on('sfx:finale', () => this.sfx.finale())
    );
  }

  _beginMatchFlow(mode, skipWaiting) {
    this.audioBus.unlock();
    this.audioBus.applySettings(this.settings);
    this.sfx.uiClick();
    this.pendingMode = mode;
    this.pendingSkipWaiting = skipWaiting;
    this.state.phase = MATCH_PHASES.MATCH_SEARCH;
    this.matchSearchTimer = 1.15;
    this.lobbyUI?.setMatchSearchProgress(0);
  }

  _finishMatchSearch() {
    if (this.state.phase !== MATCH_PHASES.MATCH_SEARCH) return;
    this.lobbyUI?.setMatchSearchProgress(null);
    this.lobbyUI?.setVisible(false);
    if (this.lobbyScene) {
      this.lobbyScene.dispose();
      this.lobbyScene = null;
    }
    this.startMatch(this.pendingMode, this.pendingSkipWaiting);
  }

  returnToLobby() {
    this.timers.clear();
    this.decals.reset();
    this.tracers.reset();
    this.fx.reset();
    this.projectiles.reset();
    this.waitingArea.exit();
    this.parachute.skipToGround();
    this.cameraRig.stopSequence();
    this.playerAnim.clearRagdoll();
    this.hud.reset();
    this.input.exitPointerLock();

    const fresh = createInitialState();
    Object.assign(this.state, fresh);
    this.state.phase = MATCH_PHASES.LOBBY;

    if (!this.lobbyScene) {
      this.lobbyScene = this._createLobbyScene();
    }
    this.lobbyUI?.setRoamState(false);
    this.lobbyUI?.setMatchSearchProgress(null);
    this.lobbyUI?.setVisible(true);
  }

  _launchMule9Airdrop() {
    this.waitingArea.exit();
    this.state.phase = MATCH_PHASES.AIRCRAFT;
    this.aircraftElapsed = 0;
    this.parachute.startAirdrop(this.playerCtrl);
    this.cameraRig.yaw = -Math.PI / 2;
    this.cameraRig.playSequence(AIRCRAFT_CINEMATIC_SHOTS, () => this.parachute.shipPos);
    this.events.emit('ui:toast', {
      text: 'Mule-9 Approach — Press [SPACE] to Drop over Campus',
      type: 'cyan',
    });
  }

  _setPing(x, z) {
    const wx = THREE.MathUtils.clamp(x, -WORLD_PLAY_LIMIT, WORLD_PLAY_LIMIT);
    const wz = THREE.MathUtils.clamp(z, -WORLD_PLAY_LIMIT, WORLD_PLAY_LIMIT);
    this.state.ping = { x: wx, y: Terrain.getHeightAt(wx, wz), z: wz, ttl: 25 };
    this.pingMesh.position.set(wx, this.state.ping.y + 20, wz);
    this.pingMesh.visible = true;
    this.events.emit('ui:toast', { text: `Ping placed (${Math.round(wx)}, ${Math.round(wz)})`, type: 'gold' });
  }

  startMatch(mode, skipWaiting = false) {
    this.audioBus.unlock();
    this.audioBus.applySettings(this.settings);

    const fresh = createInitialState();
    Object.assign(this.state, fresh);
    this.state.mode = mode;

    this.timers.clear();
    this.decals.reset();
    this.tracers.reset();
    this.fx.reset();
    this.projectiles.reset();
    this.loot.reset();
    this.destructible.reset();
    this.buildings.resetBeacons();
    this.playerAnim.clearRagdoll();
    this.cameraRig.stopSequence();
    this.waitingArea.exit();

    this.stats.reset();
    this.inventory.reset();
    this.playerAnim.setWeaponSlot(0);
    this.spawner.reset();
    this.showdownBoss.reset();
    this.zones.reset(this.state);
    this.hud.reset();
    this.pingMesh.visible = false;
    this.vehicle.mounted = false;
    this.vehicle.speed = 0;
    this.slowmoTimer = 0;
    this.slowmoScale = 1.0;

    // Never steal pointer lock on match entry so every HUD & Staging toggle works immediately
    this.input.setAimLock(false);

    if (mode === MODES.SHOWDOWN) {
      this.state.phase = MATCH_PHASES.PLAY;
      this.parachute.skipToGround();
      this.destructible.unlockAllForShowdown();
      this.inventory.slots[0].reserve = 240;
      this.inventory.empCount = 3;
      this.inventory.consumables.medkit = 2;
      this.inventory.consumables.shield = 2;
      this.playerCtrl.setPosition(0, Terrain.getHeightAt(0, 152) + 0.12, 152);
      this.playerCtrl.vel.set(0, 0, 0);
      this.playerCtrl.yaw = 0;
      this.cameraRig.yaw = Math.PI;
      this.showdownBoss.spawn();
    } else if (mode === MODES.RECRUITER_FAST) {
      this.state.phase = MATCH_PHASES.PLAY;
      this.parachute.skipToGround();
      this.playerCtrl.setPosition(0, Terrain.getHeightAt(0, 10) + 0.1, 10);
      this.playerCtrl.vel.set(0, 0, 0);
      this.cameraRig.yaw = 0;
      this.events.emit('ui:toast', {
        text: 'Recruiter Fast: Press [E] or Shoot any landmark to resolve!',
        type: 'green',
      });
    } else if (!skipWaiting) {
      this.state.phase = MATCH_PHASES.WAITING_AREA;
      this.parachute.skipToGround();
      this.waitingArea.enter(this.playerCtrl);
      this.cameraRig.yaw = 0;
      this.events.emit('ui:toast', {
        text: 'Staging Deck: Test weapons on Skill Holo-Targets while Mule-9 approaches!',
        type: 'cyan',
      });
    } else {
      this._launchMule9Airdrop();
    }
  }

  _update(dt, elapsed) {
    if (this.disposed) return;

    this.autoQuality?.update(dt, this.settings.quality === 'auto' && !this.state.activeModal);

    if (this.slowmoTimer > 0) {
      this.slowmoTimer -= dt;
      if (this.slowmoTimer <= 0) this.slowmoScale = 1.0;
    }
    const simDt = dt * this.slowmoScale;

    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - dt * 2.8);
    if (this.shieldFlash > 0) this.shieldFlash = Math.max(0, this.shieldFlash - dt * 2.2);

    this.timers.update(simDt);
    this.ocean.update(dt);

    const p = this.state.phase;
    const inLobby = p === MATCH_PHASES.LOBBY || p === MATCH_PHASES.MATCH_SEARCH;

    if (inLobby) {
      if (p === MATCH_PHASES.MATCH_SEARCH) {
        this.matchSearchTimer -= dt;
        const pct = 1 - Math.max(0, this.matchSearchTimer) / 1.15;
        this.lobbyUI?.setMatchSearchProgress(pct);
        if (this.matchSearchTimer <= 0) {
          this._finishMatchSearch();
        }
      }
      this.lobbyUI?.update(dt);
      this.lobbyScene?.update(dt, elapsed);
      this.lobbyUI?.setHotspotPrompt(this.lobbyScene?.getNearestHotspot() || null);
      this.music.setLayer('explore');
      this.music.update(dt);
      this._renderActiveScene(true, elapsed, 0);
      return;
    }

    const modalOpen = !!this.state.activeModal;
    const activePlay = !modalOpen && this._isPlayablePhase() && !this.hud.emoteOpen;

    const inputData = activePlay
      ? this.input.update(dt, this.settings)
      : {
          moveX: 0,
          moveY: 0,
          sprint: false,
          fire: false,
          ads: false,
          freeLook: false,
          peekLeft: false,
          peekRight: false,
          jumpQueued: false,
          lookX: 0,
          lookY: 0,
        };

    let cloudWhiteout = 0;

    if (p === MATCH_PHASES.DEFEAT) {
      this.playerAnim.update(simDt, elapsed, this.playerCtrl);
      this.physics.step(simDt);
    } else if (activePlay) {
      if (p === MATCH_PHASES.PLAY) {
        this.state.elapsedPlayTime += dt;
      }

      if (p === MATCH_PHASES.WAITING_AREA) {
        const done = this.waitingArea.update(simDt, elapsed);
        this.playerCtrl.update(simDt, inputData, this.input, this.cameraRig.yaw, inputData.ads);
        const presetName = this._pickCameraPreset(inputData, false);
        this.playerAnim.update(simDt, elapsed, this.playerCtrl, {
          aimPitch: this.cameraRig.pitch,
          reloadRatio: this.weapon.reloadTimer > 0 ? 1 - this.weapon.reloadTimer / 2.0 : 0,
          isFiring: inputData.fire,
        });
        this.weapon.update(
          simDt,
          inputData,
          this.inventory,
          this.playerAnim,
          this.destructible,
          this.spawner.bots,
          this.playerCtrl,
          this.waitingArea
        );
        this.cameraRig.update(dt, inputData, this.playerCtrl.pos, {
          presetName,
          adsZoom: this.inventory.getActive().cfg.adsZoom,
          playerVel: this.playerCtrl.vel,
          settings: this.settings,
        });
        this.physics.step(simDt);
        if (done) this._launchMule9Airdrop();
      } else if (p === MATCH_PHASES.AIRCRAFT || p === MATCH_PHASES.FREEFALL || p === MATCH_PHASES.PARACHUTE) {
        if (p === MATCH_PHASES.AIRCRAFT) {
          this.aircraftElapsed += dt;
          if (inputData.jumpQueued && this.cameraRig.cinematic) {
            this.cameraRig.stopSequence();
          }
        }
        this.parachute.update(simDt, elapsed, inputData, this.playerCtrl, this.cameraRig.yaw, this.cameraRig.pitch);
        const dropPreset =
          this.parachute.phase === 'aircraft'
            ? 'Aircraft'
            : this.parachute.phase === 'freefall'
              ? 'Freefall'
              : 'Parachute';

        this.playerAnim.update(simDt, elapsed, this.playerCtrl, {
          dropMode: this.parachute.phase === 'freefall' || this.parachute.phase === 'parachute' ? this.parachute.phase : null,
          diveFactor: this.parachute.diveFactor,
          chuteSwing: this.parachute.chuteSwing,
        });

        this.cameraRig.update(dt, inputData, this.playerCtrl.pos, {
          presetName: dropPreset,
          playerVel: this.playerCtrl.vel,
          settings: this.settings,
        });
        cloudWhiteout = this.sky.getCloudWhiteoutAt(this.playerCtrl.pos);
        this.physics.step(simDt);
      } else {
        // PLAY or FINALE
        const activeCfg = this.inventory.getActive().cfg;
        const driving = this.vehicle.update(simDt, inputData, this.playerCtrl, this.cameraRig.yaw);

        if (!driving) {
          this.playerCtrl.update(simDt, inputData, this.input, this.cameraRig.yaw, inputData.ads);
          this.weapon.update(
            simDt,
            inputData,
            this.inventory,
            this.playerAnim,
            this.destructible,
            this.spawner.bots,
            this.playerCtrl,
            null,
            this.showdownBoss
          );
        }

        this.playerAnim.update(simDt, elapsed, this.playerCtrl, {
          aimPitch: this.cameraRig.pitch,
          reloadRatio: this.weapon.reloadTimer > 0 ? 1 - this.weapon.reloadTimer / activeCfg.reloadTime : 0,
          isFiring: inputData.fire,
          vehicleMounted: driving,
        });

        const presetName = this._pickCameraPreset(inputData, driving);
        this.cameraRig.update(dt, inputData, this.playerCtrl.pos, {
          presetName,
          adsZoom: activeCfg.adsZoom,
          playerVel: this.playerCtrl.vel,
          settings: this.settings,
        });

        this.stats.update(simDt, this.inventory);
        this.spawner.update(simDt, elapsed, this.playerCtrl.pos, this.playerCtrl.vel, this.projectiles);
        this.showdownBoss.update(simDt, elapsed, this.playerCtrl.pos, this.stats, this.projectiles);
        this.projectiles.update(
          simDt,
          this.playerCtrl.pos,
          this.stats,
          this.spawner.bots,
          this.destructible,
          this.showdownBoss
        );

        const zoneDmg = this.zones.update(simDt, this.state, this.playerCtrl.pos);
        if (zoneDmg > 0) {
          this.stats.takeDamage(zoneDmg * simDt, new THREE.Vector3(this.state.zone.centerX, 1, this.state.zone.centerZ));
        }

        this.physics.step(simDt);
      }
    }

    // Close-range occlusion opacity fade
    this.playerAnim.setOpacity(this.cameraRig.playerOpacity);

    if (this.state.ping) {
      this.state.ping.ttl -= dt;
      if (this.state.ping.ttl <= 0) {
        this.state.ping = null;
        this.pingMesh.visible = false;
      }
    }

    this.sky.update(dt, this.playerCtrl.pos);
    this.nav.update(this.playerCtrl.pos);
    this.buildings.update(dt);
    this.props.update(dt);
    this.fx.update(simDt);
    this.tracers.update(simDt);
    this.decals.update(simDt);
    this.destructible.update(simDt, elapsed);
    const lootPrompt =
      this.state.phase === MATCH_PHASES.PLAY
        ? this.loot.update(simDt, elapsed, this.playerCtrl.pos, this.inventory, this.stats)
        : null;

    if (this.state.databaseLocked || this.showdownBoss.active) this.music.setLayer('finale');
    else if (this.state.mode === MODES.CHALLENGE && this.spawner.bots.some((b) => b.alive && b.alerted)) {
      this.music.setLayer('combat');
    } else {
      this.music.setLayer('explore');
    }
    this.music.update(dt);

    const hasPrompt = this.hud.update(dt, {
      camera: this.camera,
      playerCtrl: this.playerCtrl,
      cameraRig: this.cameraRig,
      parachute: this.parachute,
      waitingArea: this.waitingArea,
      vehicle: this.vehicle,
      stats: this.stats,
      inventory: this.inventory,
      weapon: this.weapon,
      destructible: this.destructible,
      lootPrompt,
      bots: this.spawner.bots,
      cloudWhiteout,
      aircraftElapsed: this.aircraftElapsed,
    });
    this.joystick.update(hasPrompt);
    this.mapModal.render(this.playerCtrl.pos, this.spawner.bots);
    this.debug.update(this.loop.fps, this.playerCtrl.pos, this.renderer);

    this._renderActiveScene(false, elapsed, cloudWhiteout);
  }

  _pickCameraPreset(inputData, driving) {
    if (driving) return 'Vehicle';
    if (this.playerCtrl.sliding) return 'Slide';
    if (inputData.ads) return 'ADS';
    if (this.playerCtrl.prone) return 'Prone';
    if (this.playerCtrl.crouching) return 'Crouch';
    if (this.playerCtrl.speedRatio > 1.1) return 'Sprint';
    return 'Idle';
  }

  _renderActiveScene(inLobby, elapsed, cloudWhiteout) {
    const activeScene = inLobby && this.lobbyScene ? this.lobbyScene.scene : this.scene;
    const activeCam = inLobby && this.lobbyScene ? this.lobbyScene.camera : this.camera;

    if (this.colorPass) {
      this.colorPass.uniforms.uDamage.value = inLobby ? 0 : this.damageFlash;
      this.colorPass.uniforms.uLowHp.value =
        !inLobby && this.stats.health < 35 ? Math.max(0, (35 - this.stats.health) / 35) : 0;
      const freefallBlur = this.state.phase === MATCH_PHASES.FREEFALL ? 1.0 : 0.0;
      const sprintBlur = !inLobby && this.playerCtrl.speedRatio > 1.15 ? 0.65 : 0.0;
      this.colorPass.uniforms.uSprint.value = Math.max(freefallBlur, sprintBlur) * (1 - cloudWhiteout * 0.5);
      this.colorPass.uniforms.uShieldFlash.value = inLobby ? 0 : this.shieldFlash;
      this.colorPass.uniforms.uTime.value = elapsed;
    }

    if (this.composer && this.renderPass) {
      this.renderPass.scene = activeScene;
      this.renderPass.camera = activeCam;

      if (this.gtaoPass) {
        this.gtaoPass.scene = activeScene;
        this.gtaoPass.camera = activeCam;
        this.gtaoPass.enabled =
          !inLobby &&
          this.quality.gtao &&
          (this.state.phase === MATCH_PHASES.PLAY || this.state.phase === MATCH_PHASES.WAITING_AREA);
      }

      if (this.bokehPass) {
        this.bokehPass.scene = activeScene;
        this.bokehPass.camera = activeCam;
        this.bokehPass.enabled = this.quality.dof && (inLobby || !!this.cameraRig.cinematic);
        if (this.bokehPass.enabled) {
          this.bokehPass.uniforms.focus.value =
            inLobby && this.lobbyScene ? this.lobbyScene.getFocusDistance() : 22.0;
          this.bokehPass.uniforms.aspect.value = activeCam.aspect;
          this.bokehPass.uniforms.nearClip.value = activeCam.near;
          this.bokehPass.uniforms.farClip.value = activeCam.far;
        }
      }

      this.composer.render();
    } else {
      this.renderer.render(activeScene, activeCam);
    }
  }

  dispose() {
    this.disposed = true;
    if (this.loop) this.loop.stop();
    window.removeEventListener('resize', this._handlers.resize);
    for (const off of this._offs) off();
    this.timers?.clear();
    this.lobbyUI?.dispose();
    this.lobbyScene?.dispose();
    this.waitingArea?.dispose();
    this.input?.dispose();
    this.hud?.dispose();
    this.joystick?.dispose();
    this.menus?.dispose();
    this.cards?.dispose();
    this.classic?.dispose();
    this.mapModal?.dispose();
    this.settingsModal?.dispose();
    this.debug?.dispose();
    this.showdownBoss?.dispose();
    this.spawner?.dispose();
    this.destructible?.dispose();
    this.projectiles?.dispose();
    this.decals?.dispose();
    this.tracers?.dispose();
    this.fx?.dispose();
    this.parachute?.dispose();
    this.vehicle?.dispose();
    this.playerAnim?.dispose();
    this.loot?.dispose();
    this.props?.dispose();
    this.buildings?.dispose();
    this.zones?.dispose();
    this.nav?.dispose();
    this.ocean?.dispose();
    this.terrain?.dispose();
    this.sky?.dispose();
    this.assets?.dispose();
    this.music?.dispose();
    this.audioBus?.dispose();
    this._pingGeo?.dispose();
    this._pingMat?.dispose();
    this.gtaoPass?.dispose?.();
    this.bokehPass?.dispose?.();
    this.composer?.dispose();
    this.renderer?.dispose();
  }
}
