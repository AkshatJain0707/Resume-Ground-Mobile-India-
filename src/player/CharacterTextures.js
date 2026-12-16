import * as THREE from 'three';

let _cached = null;

/**
 * Generates high-detail procedural PBR CanvasTextures for realistic character rendering:
 * - Distressed weathered cloth with vertical folds & hem grime gradient
 * - Skin micro-pore bump + warm tonal variation
 * - Hair strand flow albedo + bump
 * - Woodland/urban tactical camo cargo weave
 * - Beveled carbon-kevlar Molle webbing
 * - Brushed gunmetal wear + ID badge card
 */
export function getCharacterTextures() {
  if (_cached) return _cached;

  const makeTex = (size, drawFn, repeatX = 2, repeatY = 2, isColor = true) => {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    drawFn(ctx, size);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    return tex;
  };

  // 1. Weathered Tactical Coat / Jacket Fabric with Realistic Crease Folds & Hem Grime
  const fabricMap = makeTex(
    512,
    (ctx, s) => {
      const grad = ctx.createLinearGradient(0, 0, 0, s);
      grad.addColorStop(0, '#f0f2f4');
      grad.addColorStop(0.65, '#e2e6ea');
      grad.addColorStop(1, '#bcc2c8');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);

      // Soft vertical fabric drape folds
      for (let x = 0; x < s; x += 28) {
        const fg = ctx.createLinearGradient(x, 0, x + 28, 0);
        fg.addColorStop(0, 'rgba(0,0,0,0.05)');
        fg.addColorStop(0.5, 'rgba(255,255,255,0.08)');
        fg.addColorStop(1, 'rgba(0,0,0,0.05)');
        ctx.fillStyle = fg;
        ctx.fillRect(x, 0, 28, s);
      }

      // Fine twill weave
      ctx.strokeStyle = 'rgba(0,0,0,0.045)';
      ctx.lineWidth = 1;
      for (let i = 0; i < s; i += 6) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, s);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(s, i);
        ctx.stroke();
      }

      // Field-worn splatters & scuffs near lower panels
      for (let i = 0; i < 420; i++) {
        const x = (i * 79) % s;
        const y = ((i * 131) % (s * 0.65)) + s * 0.35;
        const r = 1 + (i % 4);
        ctx.fillStyle = i % 3 === 0 ? 'rgba(38,40,36,0.09)' : 'rgba(92,84,74,0.06)';
        ctx.fillRect(x, y, r, r * 1.4);
      }

      // Double-stitched tailored seams
      ctx.strokeStyle = 'rgba(0,0,0,0.18)';
      ctx.lineWidth = 2;
      ctx.strokeRect(8, 8, s - 16, s - 16);
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = 'rgba(30,41,59,0.22)';
      ctx.strokeRect(14, 14, s - 28, s - 28);
    },
    1,
    1,
    true
  );

  const fabricBump = makeTex(
    512,
    (ctx, s) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, s, s);
      // Soft cloth crease ridges
      for (let x = 0; x < s; x += 32) {
        const fg = ctx.createLinearGradient(x, 0, x + 32, 0);
        fg.addColorStop(0, '#6c6c6c');
        fg.addColorStop(0.5, '#969696');
        fg.addColorStop(1, '#6c6c6c');
        ctx.fillStyle = fg;
        ctx.fillRect(x, 0, 32, s);
      }
      for (let y = 0; y < s; y += 4) {
        for (let x = 0; x < s; x += 4) {
          if ((x + y) % 8 === 0) {
            ctx.fillStyle = 'rgba(255,255,255,0.08)';
            ctx.fillRect(x, y, 2, 2);
          }
        }
      }
    },
    2,
    2,
    false
  );

  // 2. Realistic Skin Micro-Pores + Warm Tonal Subsurface Variation
  const skinMap = makeTex(
    256,
    (ctx, s) => {
      const baseGrad = ctx.createLinearGradient(0, 0, 0, s);
      baseGrad.addColorStop(0, '#f3dfd4');
      baseGrad.addColorStop(0.55, '#f6e4d9');
      baseGrad.addColorStop(1, '#ecd3c4');
      ctx.fillStyle = baseGrad;
      ctx.fillRect(0, 0, s, s);
      // Soft organic subsurface skin warmth & cheek flush
      for (let i = 0; i < 42; i++) {
        const x = (i * 61) % s;
        const y = (i * 97) % s;
        const r = 18 + (i % 24);
        const g = ctx.createRadialGradient(x, y, 2, x, y, r);
        g.addColorStop(0, i % 2 === 0 ? 'rgba(226, 138, 122, 0.065)' : 'rgba(255, 245, 238, 0.06)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    1,
    1,
    true
  );

  const skinBump = makeTex(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 2400; i++) {
        const x = (i * 47) % s;
        const y = (i * 103) % s;
        const v = i % 2 === 0 ? 132 : 124;
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, 1, 1);
      }
    },
    2,
    2,
    false
  );

  // 3. Natural Hair Strand Flow Bump
  const hairBump = makeTex(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#7c7c7c';
      ctx.fillRect(0, 0, s, s);
      for (let x = 0; x < s; x += 2) {
        const v = 104 + ((x * 29) % 48);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, 0, 1, s);
      }
    },
    3,
    2,
    false
  );

  // 4. Tactical Woodland/Urban Camo Cargo Pants Texture
  const camoMap = makeTex(
    512,
    (ctx, s) => {
      ctx.fillStyle = '#40453c';
      ctx.fillRect(0, 0, s, s);
      const patches = ['#282c26', '#525648', '#1c1f1b', '#605a4a'];
      for (let i = 0; i < 95; i++) {
        ctx.fillStyle = patches[i % patches.length];
        const x = ((i * 83) % (s + 50)) - 25;
        const y = ((i * 127) % (s + 50)) - 25;
        const w = 28 + ((i * 19) % 48);
        const h = 18 + ((i * 23) % 34);
        ctx.beginPath();
        ctx.ellipse(x, y, w * 0.65, h * 0.55, (i % 5) * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.12)';
      ctx.lineWidth = 1;
      for (let i = 0; i < s; i += 8) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, s);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(s, i);
        ctx.stroke();
      }
    },
    2,
    2,
    true
  );

  // 5. Hexagonal Carbon-Kevlar & Molle Plate Carrier Texture
  const armorMap = makeTex(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#dcdcdc';
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = 'rgba(0,0,0,0.16)';
      ctx.lineWidth = 1.5;
      const step = 16;
      for (let y = 0; y < s + step; y += step) {
        for (let x = 0; x < s + step; x += step) {
          const ox = (Math.floor(y / step) % 2) * (step * 0.5);
          ctx.beginPath();
          for (let k = 0; k < 6; k++) {
            const a = (k * Math.PI) / 3;
            const px = x + ox + Math.cos(a) * 6.5;
            const py = y + Math.sin(a) * 6.5;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.stroke();
        }
      }
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      for (let y = 16; y < s; y += 32) {
        ctx.fillRect(0, y, s, 6);
      }
    },
    3,
    3,
    true
  );

  const armorBump = makeTex(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#707070';
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#9e9e9e';
      const step = 16;
      for (let y = 0; y < s + step; y += step) {
        for (let x = 0; x < s + step; x += step) {
          const ox = (Math.floor(y / step) % 2) * (step * 0.5);
          ctx.beginPath();
          ctx.arc(x + ox, y, 5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    },
    3,
    3,
    false
  );

  // 6. Brushed & Micro-Scratched Gunmetal
  const metalBump = makeTex(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 2) {
        const v = 112 + ((y * 37) % 34);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(0, y, s, 1);
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 24; i++) {
        const x = (i * 41) % s;
        const y = (i * 67) % s;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 18, y + 6);
        ctx.stroke();
      }
    },
    2,
    2,
    false
  );

  // 7. Visor Micro-HUD Reticle Scanlines
  const visorMap = makeTex(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#d8f3ff';
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = 'rgba(0, 20, 40, 0.25)';
      for (let y = 0; y < s; y += 6) {
        ctx.fillRect(0, y, s, 2);
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(18, 48, s - 36, s - 96);
    },
    1,
    1,
    true
  );

  // 8. Field Researcher ID Badge Card
  const badgeMap = makeTex(
    128,
    (ctx, s) => {
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, s, 28);
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 14px monospace';
      ctx.fillText('BTZ · LAB', 18, 20);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(16, 40, 42, 48);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(68, 44, 46, 8);
      ctx.fillRect(68, 60, 40, 6);
      ctx.fillRect(16, 98, 96, 12);
    },
    1,
    1,
    true
  );

  // 9. Soft Fur Grain
  const furBump = makeTex(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 1800; i++) {
        const x = (i * 73) % s;
        const y = (i * 137) % s;
        const v = i % 2 === 0 ? 156 : 102;
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, 2, 5);
      }
    },
    3,
    3,
    false
  );

  _cached = {
    fabricMap,
    fabricBump,
    skinMap,
    skinBump,
    hairBump,
    camoMap,
    armorMap,
    armorBump,
    metalBump,
    visorMap,
    badgeMap,
    furBump,
  };
  return _cached;
}
