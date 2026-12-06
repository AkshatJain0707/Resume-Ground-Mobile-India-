export function detectSoftwareWebGL() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export function isMobileDevice() {
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
    (navigator.maxTouchPoints > 1 && window.innerWidth <= 1024);
}

export const TIER_ORDER = ['low', 'medium', 'high', 'ultra'];

export function resolveQualityProfile(setting = 'auto', isSoftwareGl = false, overrideTier = null) {
  const mobile = isMobileDevice();
  let tier = overrideTier || setting;
  if (tier === 'auto') {
    if (isSoftwareGl) tier = 'low';
    else if (mobile) tier = 'medium';
    else tier = 'high';
  }
  if (isSoftwareGl) tier = 'low';

  const profiles = {
    ultra: {
      tier: 'ultra',
      dpr: Math.min(window.devicePixelRatio || 1, 2),
      resScale: 1.0,
      shadows: true,
      shadowMapSize: 2048,
      shadowDist: 75,
      bloom: true,
      gtao: !mobile,
      dof: !mobile,
      motionBlur: true,
      colorGrade: true,
      smaa: !mobile,
      volumetrics: true,
      antialias: true,
      maxFragments: 80,
    },
    high: {
      tier: 'high',
      dpr: Math.min(window.devicePixelRatio || 1, 1.75),
      resScale: 1.0,
      shadows: true,
      shadowMapSize: 2048,
      shadowDist: 62,
      bloom: true,
      gtao: !mobile,
      dof: !mobile,
      motionBlur: true,
      colorGrade: true,
      smaa: !mobile,
      volumetrics: true,
      antialias: true,
      maxFragments: 68,
    },
    medium: {
      tier: 'medium',
      dpr: Math.min(window.devicePixelRatio || 1, 1.35),
      resScale: mobile ? 0.85 : 0.92,
      shadows: true,
      shadowMapSize: 1024,
      shadowDist: 46,
      bloom: !mobile,
      gtao: false,
      dof: false,
      motionBlur: false,
      colorGrade: true,
      smaa: false,
      volumetrics: true,
      antialias: true,
      maxFragments: 56,
    },
    low: {
      tier: 'low',
      dpr: 1,
      resScale: 0.75,
      shadows: false,
      shadowMapSize: 512,
      shadowDist: 32,
      bloom: false,
      gtao: false,
      dof: false,
      motionBlur: false,
      colorGrade: false,
      smaa: false,
      volumetrics: false,
      antialias: false,
      maxFragments: 45,
    },
  };

  return profiles[tier] || profiles.high;
}

/**
 * 3-second FPS window sampler with 5-second hysteresis for Auto quality mode.
 */
export class AutoQualityScaler {
  constructor(initialTier = 'high', isSoftwareGl = false, onTierChange = null) {
    this.tier = initialTier;
    this.maxTier = isSoftwareGl ? 'low' : isMobileDevice() ? 'high' : 'ultra';
    this.isSoftwareGl = isSoftwareGl;
    this.onTierChange = onTierChange;
    this._windowTime = 0;
    this._frameCount = 0;
    this._cooldown = 5.0;
  }

  setBaseTier(tier) {
    this.tier = tier;
    this._windowTime = 0;
    this._frameCount = 0;
    this._cooldown = 5.0;
  }

  update(dt, enabled) {
    if (!enabled || this.isSoftwareGl) return;
    if (this._cooldown > 0) this._cooldown -= dt;

    this._windowTime += dt;
    this._frameCount++;
    if (this._windowTime < 3.0) return;

    const avgFps = this._frameCount / this._windowTime;
    this._windowTime = 0;
    this._frameCount = 0;

    if (this._cooldown > 0) return;
    const idx = TIER_ORDER.indexOf(this.tier);
    const maxIdx = TIER_ORDER.indexOf(this.maxTier);

    if (avgFps < 40 && idx > 0) {
      this.tier = TIER_ORDER[idx - 1];
      this._cooldown = 5.0;
      this.onTierChange?.(this.tier);
    } else if (avgFps > 58 && idx < maxIdx) {
      this.tier = TIER_ORDER[idx + 1];
      this._cooldown = 5.0;
      this.onTierChange?.(this.tier);
    }
  }
}
