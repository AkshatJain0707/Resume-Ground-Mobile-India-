export class Debug {
  constructor(events, refs = {}) {
    this.visible = false;
    this.refs = refs;
    this.el = document.createElement('div');
    this.el.style.cssText =
      'position:fixed;bottom:10px;left:10px;z-index:90;padding:8px 10px;background:rgba(5,7,13,0.88);' +
      'border:1px solid rgba(34,230,255,0.35);border-radius:4px;font:11px/1.45 ui-monospace,monospace;' +
      'color:#22e6ff;pointer-events:none;display:none;white-space:pre;';
    document.body.appendChild(this.el);

    this._off = events.on('input:debugToggle', () => {
      this.visible = !this.visible;
      this.el.style.display = this.visible ? 'block' : 'none';
    });

    window.__debug = {
      auditCombat: () => this.auditCombat(),
      toggleOverlay: () => {
        this.visible = !this.visible;
        this.el.style.display = this.visible ? 'block' : 'none';
      },
      getStats: () => this.auditCombat(),
    };
  }

  setRefs(refs) {
    this.refs = refs;
  }

  auditCombat() {
    const { decals, tracers, fx, scene, renderer, quality } = this.refs;
    const fxStats = fx?.getStats ? fx.getStats() : { particles: 0, shells: 0, fragments: 0, lights: 0 };
    const report = {
      decalsActive: decals?.activeCount ?? 0,
      tracersActive: tracers?.activeCount ?? 0,
      particlesActive: fxStats.particles,
      shellsActive: fxStats.shells,
      fragmentsActive: fxStats.fragments,
      lightsActive: fxStats.lights,
      sceneChildren: scene?.children?.length ?? 0,
      geometries: renderer?.info?.memory?.geometries ?? 0,
      textures: renderer?.info?.memory?.textures ?? 0,
      qualityTier: quality?.tier ?? 'unknown',
    };
    return report;
  }

  update(fps, playerPos, renderer) {
    if (!this.visible) return;
    const info = renderer.info;
    const c = this.auditCombat();
    this.el.textContent =
      `FPS: ${fps.toFixed(0)} (${c.qualityTier}) | Calls: ${info.render.calls} | Tris: ${info.render.triangles}\n` +
      `Pos: (${playerPos.x.toFixed(1)}, ${playerPos.y.toFixed(1)}, ${playerPos.z.toFixed(1)}) | Scene: ${c.sceneChildren}\n` +
      `Tracers: ${c.tracersActive} | Decals: ${c.decalsActive} | Shells: ${c.shellsActive} | FxP: ${c.particlesActive} | Lights: ${c.lightsActive}`;
  }

  dispose() {
    this._off();
    this.el.remove();
    if (window.__debug) delete window.__debug;
  }
}
