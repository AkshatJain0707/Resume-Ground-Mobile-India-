import * as THREE from 'three';

export const Damage = {
  computeWeaponDamage(cfg, distance, isWeakPoint) {
    const base = isWeakPoint ? cfg.weakDamage : cfg.bodyDamage;
    if (distance <= cfg.effectiveRange) return base;
    if (distance >= cfg.falloffRange) return Math.round(base * cfg.falloffMin);
    const t = (distance - cfg.effectiveRange) / (cfg.falloffRange - cfg.effectiveRange);
    const mult = THREE.MathUtils.lerp(1.0, cfg.falloffMin, t);
    return Math.max(1, Math.round(base * mult));
  },
};
