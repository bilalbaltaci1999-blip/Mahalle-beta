import * as THREE from 'three';

function finalizeTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
  isColor = true,
  shared = false
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.min(16, maxAnisotropy);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  if (shared) tex.userData.shared = true;
  tex.needsUpdate = true;
  return tex;
}

// Deterministic pseudo-random for crisp repeatable procedural detail
function hash2(i: number, seed = 1337): number {
  let x = (i ^ seed) * 0x27d4eb2d;
  x = (x ^ (x >>> 15)) * 0x85ebca6b;
  return ((x ^ (x >>> 13)) >>> 0) / 4294967295;
}

// ============================================================================
// WORLD TEXTURES (512x512 Albedo + Companion Bump Maps)
// ============================================================================

export function createAsphaltTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const S = 512;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#252a32';
  ctx.fillRect(0, 0, S, S);

  // Subtle weathered tonal patches & sun-bleached aggregate zones (tile-safe)
  for (let i = 0; i < 64; i++) {
    const x = hash2(i * 3, 11) * S;
    const y = hash2(i * 3 + 1, 11) * S;
    const r = 18 + hash2(i * 3 + 2, 11) * 56;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(
      0,
      i % 3 === 0
        ? 'rgba(14,17,22,0.28)'
        : i % 3 === 1
        ? 'rgba(72,80,92,0.18)'
        : 'rgba(46,52,60,0.2)'
    );
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle darker asphalt patch repair rectangles (authentic Turkish neighborhood street feel)
  for (let p = 0; p < 3; p++) {
    const px = 40 + hash2(p * 5, 19) * (S - 140);
    const py = 40 + hash2(p * 5 + 1, 19) * (S - 140);
    const pw = 42 + hash2(p * 5 + 2, 19) * 56;
    const ph = 30 + hash2(p * 5 + 3, 19) * 44;
    ctx.fillStyle = 'rgba(20, 24, 30, 0.24)';
    ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = 'rgba(10, 12, 16, 0.38)';
    ctx.lineWidth = 2;
    ctx.strokeRect(px, py, pw, ph);
  }

  // Fine mineral aggregate stone flecks + quartz sparkles
  for (let i = 0; i < 16500; i++) {
    const x = hash2(i * 2, 23) * S;
    const y = hash2(i * 2 + 1, 23) * S;
    const roll = hash2(i, 47);
    const v = 24 + Math.floor(roll * 54);
    if (roll > 0.965) {
      ctx.fillStyle = `rgb(${v + 42},${v + 44},${v + 48})`;
    } else if (roll < 0.14) {
      ctx.fillStyle = `rgb(${Math.max(12, v - 10)},${Math.max(13, v - 9)},${Math.max(16, v - 6)})`;
    } else {
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    }
    const sz = i % 7 === 0 ? 2 : 1.3;
    ctx.fillRect(x, y, sz, sz);
  }

  // Hairline tar cracks & bitumen seam sealing
  ctx.strokeStyle = 'rgba(8, 10, 14, 0.62)';
  ctx.lineWidth = 1.6;
  for (let c = 0; c < 7; c++) {
    let cx = hash2(c, 81) * S;
    let cy = hash2(c + 10, 81) * S;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 11; s++) {
      cx += (hash2(c * 20 + s, 99) - 0.45) * 26;
      cy += (hash2(c * 20 + s + 100, 99) - 0.45) * 26;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  return finalizeTexture(canvas, maxAnisotropy, 1, 1, true);
}

export function createAsphaltBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#7c7c7c';
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 9200; i++) {
    const x = hash2(i * 2, 23) * S;
    const y = hash2(i * 2 + 1, 23) * S;
    const v = 76 + Math.floor(hash2(i, 47) * 165);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, i % 4 === 0 ? 2 : 1.5, i % 4 === 0 ? 2 : 1.5);
  }
  return finalizeTexture(canvas, maxAnisotropy, 18, 18, false);
}

export function createSidewalkTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const S = 512;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;

  // Dark sandy mortar base between pavers
  ctx.fillStyle = '#626872';
  ctx.fillRect(0, 0, S, S);

  // Turkish kilit taşı interlocking concrete pavers (crisp staggered brick bond with realistic wear)
  const w = 64;
  const h = 32;
  for (let row = 0; row < S / h; row++) {
    const offset = (row % 2) * (w * 0.5);
    for (let col = -1; col <= S / w; col++) {
      const x = col * w + offset;
      const y = row * h;
      const idx = row * 32 + col;
      const warmShift = (hash2(idx, 31) - 0.5) * 28;
      const accentRoll = hash2(idx, 77);
      const isTerracotta = accentRoll > 0.86;
      const isCharcoal = accentRoll < 0.09;
      const r = isTerracotta ? 168 + warmShift : isCharcoal ? 118 + warmShift : 162 + warmShift;
      const g = isTerracotta ? 132 + warmShift : isCharcoal ? 120 + warmShift : 159 + warmShift;
      const b = isTerracotta ? 122 + warmShift : isCharcoal ? 124 + warmShift : 152 + warmShift;

      ctx.fillStyle = `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`;
      ctx.fillRect(x + 2, y + 2, w - 4, h - 4);

      // Subtle inner stone tone wash
      const wash = ctx.createLinearGradient(x, y, x, y + h);
      wash.addColorStop(0, 'rgba(255,255,255,0.12)');
      wash.addColorStop(1, 'rgba(0,0,0,0.12)');
      ctx.fillStyle = wash;
      ctx.fillRect(x + 2, y + 2, w - 4, h - 4);

      // Top/Left chamfer bevel highlight
      ctx.fillStyle = 'rgba(255,255,255,0.24)';
      ctx.fillRect(x + 2, y + 2, w - 4, 2);
      ctx.fillRect(x + 2, y + 2, 2, h - 4);

      // Bottom/Right chamfer shadow edge
      ctx.fillStyle = 'rgba(24,32,46,0.34)';
      ctx.fillRect(x + 2, y + h - 4, w - 4, 2);
      ctx.fillRect(x + w - 4, y + 2, 2, h - 4);
    }
  }

  // Subtle grime & fine quartz sand grain
  for (let i = 0; i < 3800; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.075)' : 'rgba(18,22,28,0.075)';
    ctx.fillRect(hash2(i, 55) * S, hash2(i + 5, 55) * S, 2, 2);
  }

  return finalizeTexture(canvas, maxAnisotropy, 1, 1, true);
}

export function createSidewalkBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#202020';
  ctx.fillRect(0, 0, S, S);
  const w = 32;
  const h = 16;
  for (let row = 0; row < S / h; row++) {
    const offset = (row % 2) * (w * 0.5);
    for (let col = -1; col <= S / w; col++) {
      const x = col * w + offset;
      const y = row * h;
      ctx.fillStyle = '#dcdcdc';
      ctx.fillRect(x + 1.5, y + 1.5, w - 3, h - 3);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x + 2.5, y + 2.5, w - 5, h - 5);
    }
  }
  return finalizeTexture(canvas, maxAnisotropy, 1, 1, false);
}

export function createGrassTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const S = 512;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#477535';
  ctx.fillRect(0, 0, S, S);

  // Mediterranean dry soil & lush grass patches
  for (let i = 0; i < 85; i++) {
    const x = hash2(i * 3, 61) * S;
    const y = hash2(i * 3 + 1, 61) * S;
    const r = 18 + hash2(i * 3 + 2, 61) * 48;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(
      0,
      i % 4 === 0
        ? 'rgba(130, 114, 72, 0.34)'
        : i % 3 === 0
        ? 'rgba(118, 128, 64, 0.28)'
        : 'rgba(54, 96, 40, 0.32)'
    );
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 11000; i++) {
    const x = hash2(i * 2, 71) * S;
    const y = hash2(i * 2 + 1, 71) * S;
    const gVal = 78 + Math.floor(hash2(i, 73) * 66);
    ctx.fillStyle = `rgb(${Math.floor(gVal * 0.62)}, ${gVal}, ${Math.floor(gVal * 0.42)})`;
    ctx.fillRect(x, y, 1.8, 4.4);
  }

  // Subtle scattered pebbles & clover specks
  for (let i = 0; i < 450; i++) {
    const x = hash2(i * 2, 177) * S;
    const y = hash2(i * 2 + 1, 177) * S;
    ctx.fillStyle = i % 5 === 0 ? 'rgba(254, 240, 138, 0.35)' : 'rgba(148, 140, 124, 0.32)';
    ctx.fillRect(x, y, 2.2, 2.2);
  }

  return finalizeTexture(canvas, maxAnisotropy, 36, 36, true);
}

export function createFacadeTexture(
  baseHex: string,
  windowLit: boolean,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const S = 512;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, S, S);

  // Fine stucco / mineral render grain
  for (let i = 0; i < 3200; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.045)';
    ctx.fillRect(hash2(i * 2, 101) * S, hash2(i * 2 + 1, 101) * S, 3, 3);
  }

  // Horizontal concrete slab stringcourses + subtle ambient occlusion under each floor ledge
  for (let y = 0; y < S; y += 128) {
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(0, y, S, 8);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(0, y + 8, S, 3);
  }

  // Turkish apartment windows with recessed frames, reflection gradient, blinds & stone sills
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 3; col++) {
      const wx = 44 + col * 156;
      const wy = 26 + row * 128;
      const ww = 104;
      const wh = 76;

      // Exterior recess shadow
      ctx.fillStyle = 'rgba(15, 23, 42, 0.34)';
      ctx.fillRect(wx - 7, wy - 7, ww + 14, wh + 14);

      // White PVC / aluminum frame
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);

      // Glass interior (warm lit curtain vs deep sky reflection)
      const lit = windowLit && (row + col) % 2 === 0;
      const glassGrad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
      if (lit) {
        glassGrad.addColorStop(0, '#fef3c7');
        glassGrad.addColorStop(0.55, '#fde68a');
        glassGrad.addColorStop(1, '#d97706');
      } else {
        glassGrad.addColorStop(0, '#38bdf8');
        glassGrad.addColorStop(0.28, '#1e293b');
        glassGrad.addColorStop(1, '#0f172a');
      }
      ctx.fillStyle = glassGrad;
      ctx.fillRect(wx, wy, ww, wh);

      // Subtle diagonal sky specular reflection across pane
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.beginPath();
      ctx.moveTo(wx + 8, wy);
      ctx.lineTo(wx + 34, wy);
      ctx.lineTo(wx + 12, wy + wh);
      ctx.lineTo(wx, wy + wh);
      ctx.closePath();
      ctx.fill();

      // Curtain / blind drape at top
      ctx.fillStyle = lit ? 'rgba(255,255,255,0.35)' : 'rgba(148,163,184,0.22)';
      ctx.fillRect(wx, wy, ww, 16);

      // Double casement vertical & horizontal mullions
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(wx + ww * 0.5 - 3, wy, 6, wh);
      ctx.fillRect(wx, wy + wh * 0.32, ww, 4);

      // Marble / stone window sill
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(wx - 10, wy + wh + 4, ww + 20, 9);
      ctx.fillStyle = 'rgba(0,0,0,0.24)';
      ctx.fillRect(wx - 8, wy + wh + 13, ww + 16, 5);
    }
  }

  return finalizeTexture(canvas, maxAnisotropy, 1, 1, true);
}

export function createFacadeBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#969696';
  ctx.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 64) {
    ctx.fillStyle = '#c8c8c8';
    ctx.fillRect(0, y, S, 4);
  }
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 3; col++) {
      const wx = 22 + col * 78;
      const wy = 13 + row * 64;
      ctx.fillStyle = '#383838';
      ctx.fillRect(wx, wy, 52, 38);
      ctx.fillStyle = '#e5e5e5';
      ctx.fillRect(wx - 5, wy + 40, 62, 5);
    }
  }
  return finalizeTexture(canvas, maxAnisotropy, 1, 1, false);
}

export function createShopSignTexture(
  title: string,
  subtitle: string,
  bgColor: string,
  textColor: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, bgColor);
  grad.addColorStop(1, '#090d16');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 128);

  ctx.fillStyle = bgColor;
  ctx.fillRect(4, 4, 504, 120);

  ctx.strokeStyle = textColor;
  ctx.lineWidth = 5;
  ctx.strokeRect(8, 8, 496, 112);

  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.font = 'bold 42px "Barlow Condensed", sans-serif';
  ctx.fillText(title, 256, 62);

  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillText(subtitle, 256, 98);

  return finalizeTexture(canvas, maxAnisotropy, 1, 1, true);
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.68)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.3)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createRoofTileTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#9a3412';
  ctx.fillRect(0, 0, S, S);

  for (let y = 0; y < S; y += 24) {
    ctx.fillStyle = 'rgba(67, 20, 7, 0.55)';
    ctx.fillRect(0, y, S, 4);
    for (let x = (y % 48 === 0 ? 0 : 16); x < S; x += 32) {
      const g = ctx.createLinearGradient(x, y, x + 28, y);
      g.addColorStop(0, 'rgba(255,255,255,0.14)');
      g.addColorStop(0.6, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(0,0,0,0.28)');
      ctx.fillStyle = g;
      ctx.fillRect(x, y + 4, 28, 20);
    }
  }
  return finalizeTexture(canvas, maxAnisotropy, 3, 3, true);
}

export function createDirtRoadTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const S = 512;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#8b6f47';
  ctx.fillRect(0, 0, S, S);

  for (let i = 0; i < 8200; i++) {
    const x = hash2(i * 2, 151) * S;
    const y = hash2(i * 2 + 1, 151) * S;
    const tone = 92 + Math.floor(hash2(i, 157) * 68);
    ctx.fillStyle = `rgb(${Math.min(255, tone + 24)}, ${tone + 6}, ${Math.max(30, tone - 28)})`;
    ctx.fillRect(x, y, i % 5 === 0 ? 3.5 : 2, 2);
  }

  ctx.fillStyle = 'rgba(72, 52, 28, 0.25)';
  ctx.fillRect(92, 0, 84, S);
  ctx.fillRect(336, 0, 84, S);

  return finalizeTexture(canvas, maxAnisotropy, 1, 1, true);
}

export function createSkyGradientTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#172554');
  grad.addColorStop(0.28, '#2563eb');
  grad.addColorStop(0.52, '#7dd3fc');
  grad.addColorStop(0.66, '#e0f2fe');
  grad.addColorStop(0.76, '#f8fafc');
  grad.addColorStop(1.0, '#94a3b8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 4, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// ============================================================================
// SHARED CHARACTER & VEHICLE PBR MAPS (Cached once, marked userData.shared)
// ============================================================================

let _tireBumpTex: THREE.CanvasTexture | null = null;
export function getSharedTireBumpTexture(): THREE.CanvasTexture {
  if (_tireBumpTex) return _tireBumpTex;
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#cfcfcf';
  ctx.fillRect(0, 0, S, S);

  // Center slick rib + directional V-tread sport-touring drainage sipes
  ctx.strokeStyle = '#1f1f1f';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  for (let y = -16; y < S + 32; y += 26) {
    // Left V-groove
    ctx.beginPath();
    ctx.moveTo(S * 0.44, y);
    ctx.lineTo(S * 0.24, y + 18);
    ctx.stroke();

    // Right V-groove (offset)
    ctx.beginPath();
    ctx.moveTo(S * 0.56, y + 13);
    ctx.lineTo(S * 0.76, y + 31);
    ctx.stroke();

    // Shoulder sipes
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(S * 0.16, y + 8);
    ctx.lineTo(S * 0.08, y + 16);
    ctx.moveTo(S * 0.84, y + 20);
    ctx.lineTo(S * 0.92, y + 28);
    ctx.stroke();
    ctx.lineWidth = 7;
  }

  // Sidewall rib ridges along U edges
  ctx.fillStyle = '#9a9a9a';
  ctx.fillRect(0, 0, 12, S);
  ctx.fillRect(S - 12, 0, 12, S);

  _tireBumpTex = finalizeTexture(canvas, 4, 1, 14, false, true);
  return _tireBumpTex;
}

let _brakeDiscTex: THREE.CanvasTexture | null = null;
export function getSharedBrakeDiscTexture(): THREE.CanvasTexture {
  if (_brakeDiscTex) return _brakeDiscTex;
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, S, S);

  // Concentric brushed steel rotor sweep
  for (let r = 56; r < 126; r += 2) {
    ctx.strokeStyle = r % 4 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(51,65,85,0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(128, 128, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Inner carrier spider
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(128, 128, 66, 0, Math.PI * 2);
  ctx.fill();

  // Drilled ventilation cooling holes
  ctx.fillStyle = '#090d16';
  for (let i = 0; i < 18; i++) {
    const a = (i * Math.PI * 2) / 18;
    for (let ring = 0; ring < 3; ring++) {
      const rr = 78 + ring * 15;
      const ang = a + ring * 0.08;
      ctx.beginPath();
      ctx.arc(128 + Math.cos(ang) * rr, 128 + Math.sin(ang) * rr, 3.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Floating rotor bobbins
  ctx.fillStyle = '#f59e0b';
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI * 2) / 8;
    ctx.beginPath();
    ctx.arc(128 + Math.cos(a) * 66, 128 + Math.sin(a) * 66, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  _brakeDiscTex = finalizeTexture(canvas, 4, 1, 1, true, true);
  return _brakeDiscTex;
}

let _carbonTex: THREE.CanvasTexture | null = null;
export function getSharedCarbonTexture(): THREE.CanvasTexture {
  if (_carbonTex) return _carbonTex;
  const S = 64;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#18181b';
  ctx.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 8) {
    for (let x = 0; x < S; x += 8) {
      const diag = ((x + y) / 8) % 2 === 0;
      ctx.fillStyle = diag ? '#2d2d34' : '#111114';
      ctx.fillRect(x, y, 7, 7);
    }
  }
  _carbonTex = finalizeTexture(canvas, 4, 4, 4, true, true);
  return _carbonTex;
}

let _fabricBumpTex: THREE.CanvasTexture | null = null;
export function getSharedFabricBumpTexture(): THREE.CanvasTexture {
  if (_fabricBumpTex) return _fabricBumpTex;
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, S, S);

  // Fine woven twill / fabric grain
  for (let i = 0; i < 6000; i++) {
    const x = hash2(i * 2, 211) * S;
    const y = hash2(i * 2 + 1, 211) * S;
    const v = 104 + Math.floor(hash2(i, 213) * 48);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, 2, 1);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  for (let d = -S; d < S * 2; d += 6) {
    ctx.beginPath();
    ctx.moveTo(d, 0);
    ctx.lineTo(d + S, S);
    ctx.stroke();
  }
  _fabricBumpTex = finalizeTexture(canvas, 4, 3, 3, false, true);
  return _fabricBumpTex;
}

let _faceTex: THREE.CanvasTexture | null = null;
export function getSharedFaceTexture(): THREE.CanvasTexture {
  if (_faceTex) return _faceTex;
  const W = 512;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Base warm sun-tanned Mediterranean / Anatolian olive-bronze skin tone
  const baseGrad = ctx.createLinearGradient(0, 0, 0, H);
  baseGrad.addColorStop(0.0, '#c48664');
  baseGrad.addColorStop(0.3, '#d49876');
  baseGrad.addColorStop(0.62, '#c98b68');
  baseGrad.addColorStop(1.0, '#a86e50');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, W, H);

  // Realistic skin pores & micro tan variation
  for (let i = 0; i < 4200; i++) {
    const px = hash2(i * 2, 301) * W;
    const py = hash2(i * 2 + 1, 301) * H;
    ctx.fillStyle = i % 3 === 0
      ? 'rgba(255,228,204,0.065)'
      : i % 3 === 1
        ? 'rgba(98,52,32,0.07)'
        : 'rgba(154,82,58,0.045)';
    ctx.fillRect(px, py, 2.0, 2.0);
  }

  // UV convention on Cylinder/Loft head: u=0.5 is front (+Z), v=0.5 is eye line
  const cx = W * 0.5;

  // Forehead warm sunlight highlight + subtle mature brow creases
  const foreheadGlow = ctx.createRadialGradient(cx, H * 0.34, 8, cx, H * 0.34, 76);
  foreheadGlow.addColorStop(0, 'rgba(255, 224, 196, 0.24)');
  foreheadGlow.addColorStop(1, 'rgba(255, 224, 196, 0)');
  ctx.fillStyle = foreheadGlow;
  ctx.fillRect(cx - 86, H * 0.22, 172, 120);

  ctx.strokeStyle = 'rgba(96, 48, 30, 0.22)';
  ctx.lineWidth = 1.4;
  [0.34, 0.37].forEach((fy) => {
    ctx.beginPath();
    ctx.moveTo(cx - 32, H * fy);
    ctx.quadraticCurveTo(cx, H * (fy - 0.008), cx + 32, H * fy);
    ctx.stroke();
  });

  [-82, 82].forEach((dx) => {
    const temple = ctx.createRadialGradient(cx + dx, H * 0.39, 6, cx + dx, H * 0.39, 46);
    temple.addColorStop(0, 'rgba(88, 42, 26, 0.24)');
    temple.addColorStop(1, 'rgba(88, 42, 26, 0)');
    ctx.fillStyle = temple;
    ctx.beginPath();
    ctx.arc(cx + dx, H * 0.39, 46, 0, Math.PI * 2);
    ctx.fill();
  });

  // Under-jaw & neck shadow
  const neckShadow = ctx.createLinearGradient(0, H * 0.72, 0, H);
  neckShadow.addColorStop(0, 'rgba(72, 34, 20, 0)');
  neckShadow.addColorStop(1, 'rgba(54, 24, 14, 0.52)');
  ctx.fillStyle = neckShadow;
  ctx.fillRect(0, H * 0.72, W, H * 0.28);

  // Masculine cheekbone sculpting + subtle nasolabial smile lines
  [-54, 54].forEach((dx) => {
    const sign = Math.sign(dx);
    const cheekHi = ctx.createRadialGradient(cx + dx, H * 0.52, 3, cx + dx, H * 0.52, 30);
    cheekHi.addColorStop(0, 'rgba(255, 220, 194, 0.22)');
    cheekHi.addColorStop(1, 'rgba(255, 220, 194, 0)');
    ctx.fillStyle = cheekHi;
    ctx.beginPath();
    ctx.arc(cx + dx, H * 0.52, 30, 0, Math.PI * 2);
    ctx.fill();

    const hollow = ctx.createRadialGradient(cx + dx * 1.12, H * 0.6, 6, cx + dx * 1.12, H * 0.6, 34);
    hollow.addColorStop(0, 'rgba(84, 42, 26, 0.24)');
    hollow.addColorStop(1, 'rgba(84, 42, 26, 0)');
    ctx.fillStyle = hollow;
    ctx.beginPath();
    ctx.arc(cx + dx * 1.12, H * 0.6, 34, 0, Math.PI * 2);
    ctx.fill();

    // Subtle mature smile/nasolabial crease
    ctx.strokeStyle = 'rgba(86, 40, 26, 0.28)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx + sign * 15, H * 0.578);
    ctx.quadraticCurveTo(cx + sign * 30, H * 0.618, cx + sign * 28, H * 0.658);
    ctx.stroke();
  });

  // Authentic groomed Turkish boxed beard & full connected mustache ("mahalle abisi sakalı")
  const beardBase = ctx.createRadialGradient(cx, H * 0.715, 16, cx, H * 0.71, 108);
  beardBase.addColorStop(0, 'rgba(24, 17, 13, 0.76)');
  beardBase.addColorStop(0.58, 'rgba(28, 20, 15, 0.64)');
  beardBase.addColorStop(0.84, 'rgba(32, 22, 16, 0.26)');
  beardBase.addColorStop(1, 'rgba(32, 22, 16, 0)');
  ctx.fillStyle = beardBase;
  ctx.beginPath();
  ctx.ellipse(cx, H * 0.708, 92, 62, 0, 0, Math.PI * 2);
  ctx.fill();

  // Soft razor-fade cheekline tapering smoothly up into sideburns
  [-1, 1].forEach((side) => {
    const burnGrad = ctx.createLinearGradient(cx + side * 66, H * 0.52, cx + side * 96, H * 0.66);
    burnGrad.addColorStop(0, 'rgba(26, 18, 14, 0.22)');
    burnGrad.addColorStop(0.55, 'rgba(24, 17, 13, 0.62)');
    burnGrad.addColorStop(1, 'rgba(22, 15, 12, 0.72)');
    ctx.fillStyle = burnGrad;
    ctx.beginPath();
    ctx.ellipse(cx + side * 78, H * 0.6, 20, 52, side * 0.28, 0, Math.PI * 2);
    ctx.fill();
  });

  // Dense individual directional beard hairs (dark espresso with subtle warm brown flecks)
  ctx.lineCap = 'round';
  for (let i = 0; i < 2400; i++) {
    const u = (hash2(i * 3, 709) - 0.5) * 184;
    const v = H * (0.585 + hash2(i * 3 + 1, 709) * 0.2);
    const distNorm = Math.hypot(u / 92, (v - H * 0.705) / 62);
    if (distNorm > 1.0) continue;
    // Crisp trimmed cheek drop near mouth corners
    if (Math.abs(u) < 56 && v < H * (0.618 + Math.abs(u) * 0.0004)) continue;
    // Keep clean opening for lips & slight soul-patch contour
    if (Math.abs(u) < 23 && v > H * 0.64 && v < H * 0.676) continue;
    if (Math.abs(u) > 7 && Math.abs(u) < 21 && v > H * 0.672 && v < H * 0.692) continue;

    ctx.strokeStyle =
      i % 7 === 0
        ? 'rgba(72, 52, 38, 0.55)'
        : i % 3 === 0
          ? 'rgba(18, 13, 10, 0.78)'
          : 'rgba(28, 21, 17, 0.68)';
    ctx.lineWidth = i % 5 === 0 ? 1.45 : 1.05;
    const tilt = u * 0.022;
    ctx.beginPath();
    ctx.moveTo(cx + u, v);
    ctx.lineTo(cx + u + tilt, v + 4.0 + hash2(i * 3 + 2, 709) * 3.4);
    ctx.stroke();
  }

  // Full sculpted Turkish mustache connecting seamlessly down around mouth corners
  for (let i = 0; i < 420; i++) {
    const t = (hash2(i * 2, 919) - 0.5) * 2;
    const u = t * 30;
    const droop = Math.pow(Math.abs(t), 1.8) * 14;
    const v = H * 0.617 + droop * 0.55 + hash2(i * 2 + 1, 919) * 11;
    ctx.strokeStyle = i % 6 === 0 ? 'rgba(66, 48, 36, 0.62)' : 'rgba(18, 13, 10, 0.85)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx + u, v);
    ctx.lineTo(cx + u + Math.sign(u || 1) * 2.4, v + 4.2);
    ctx.stroke();
  }

  // Eye socket shading + confident dark-hazel eyes + strong straight-angled Turkish brows
  [-34, 34].forEach((dx) => {
    const sign = Math.sign(dx || 1);
    const ex = cx + dx;
    const ey = H * 0.45;

    // Deeper realistic orbital depth
    const sock = ctx.createRadialGradient(ex, ey, 4, ex, ey, 28);
    sock.addColorStop(0, 'rgba(84, 42, 26, 0.4)');
    sock.addColorStop(1, 'rgba(84, 42, 26, 0)');
    ctx.fillStyle = sock;
    ctx.beginPath();
    ctx.arc(ex, ey, 28, 0, Math.PI * 2);
    ctx.fill();

    // Sclera slightly shaded under heavy masculine brow
    const scleraGrad = ctx.createRadialGradient(ex, ey, 4, ex, ey, 14);
    scleraGrad.addColorStop(0, '#f8fafc');
    scleraGrad.addColorStop(0.85, '#e5dfd8');
    scleraGrad.addColorStop(1, '#c4b1a4');
    ctx.fillStyle = scleraGrad;
    ctx.beginPath();
    ctx.ellipse(ex, ey, 14.2, 6.8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tear duct soft pink inner corner
    ctx.fillStyle = 'rgba(186, 102, 96, 0.72)';
    ctx.beginPath();
    ctx.arc(ex - sign * 12, ey + 0.6, 2.1, 0, Math.PI * 2);
    ctx.fill();

    // Deep dark espresso-hazel iris & crisp pupil
    ctx.fillStyle = '#140b06';
    ctx.beginPath();
    ctx.arc(ex, ey, 6.5, 0, Math.PI * 2);
    ctx.fill();

    const irisGrad = ctx.createRadialGradient(ex, ey, 1.3, ex, ey, 5.8);
    irisGrad.addColorStop(0, '#221208');
    irisGrad.addColorStop(0.55, '#4c2c15');
    irisGrad.addColorStop(0.92, '#2d180b');
    irisGrad.addColorStop(1, '#120904');
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.arc(ex, ey, 5.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#05070b';
    ctx.beginPath();
    ctx.arc(ex, ey, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - 1.9, ey - 1.9, 1.45, 0, Math.PI * 2);
    ctx.fill();

    // Strong upper lid lash line & eyelid crease
    ctx.strokeStyle = '#14100e';
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.ellipse(ex, ey - 0.8, 15.0, 6.9, 0, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(72, 34, 22, 0.56)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(ex, ey - 4.6, 15.2, 5.8, 0, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();

    // Lower lid subtle character line
    ctx.strokeStyle = 'rgba(84, 42, 26, 0.48)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(ex, ey + 0.8, 13.6, 6.8, 0, Math.PI * 0.14, Math.PI * 0.86);
    ctx.stroke();

    // Thick, confident straight-angled masculine Turkish eyebrows
    ctx.lineCap = 'round';
    for (let s = 0; s < 30; s++) {
      const k = s / 29;
      const bx = ex - 18 * sign + k * 35 * sign;
      const arch = k < 0.65 ? k * 5.2 : (1 - k) * 9.6;
      const by = ey - 13.0 - arch + (hash2(s, dx > 0 ? 411 : 412) - 0.5) * 1.8;
      ctx.strokeStyle = s % 4 === 0 ? 'rgba(38, 26, 20, 0.82)' : '#15100d';
      ctx.lineWidth = 3.0 - k * 0.85;
      ctx.beginPath();
      ctx.moveTo(bx, by + 1.8);
      ctx.lineTo(bx + sign * 3.0, by - 2.6);
      ctx.stroke();
    }
  });

  // Strong sculpted nose bridge highlight & side shadow
  const noseGrad = ctx.createLinearGradient(cx - 13, H * 0.44, cx + 13, H * 0.44);
  noseGrad.addColorStop(0, 'rgba(92, 46, 28, 0.28)');
  noseGrad.addColorStop(0.45, 'rgba(255, 224, 198, 0.28)');
  noseGrad.addColorStop(0.55, 'rgba(255, 230, 204, 0.3)');
  noseGrad.addColorStop(1, 'rgba(92, 46, 28, 0.28)');
  ctx.fillStyle = noseGrad;
  ctx.fillRect(cx - 13, H * 0.44, 26, 58);

  [-9, 9].forEach((dx) => {
    ctx.fillStyle = 'rgba(58, 26, 18, 0.52)';
    ctx.beginPath();
    ctx.ellipse(cx + dx, H * 0.585, 4.4, 2.4, dx > 0 ? -0.25 : 0.25, 0, Math.PI * 2);
    ctx.fill();
  });

  // Natural masculine lips framed by mustache & beard
  const lipGrad = ctx.createLinearGradient(0, H * 0.642, 0, H * 0.672);
  lipGrad.addColorStop(0, '#8d483b');
  lipGrad.addColorStop(0.5, '#a85e50');
  lipGrad.addColorStop(1, '#964f42');
  ctx.fillStyle = lipGrad;
  ctx.beginPath();
  ctx.moveTo(cx - 21, H * 0.654);
  ctx.quadraticCurveTo(cx - 10, H * 0.643, cx, H * 0.649);
  ctx.quadraticCurveTo(cx + 10, H * 0.643, cx + 21, H * 0.654);
  ctx.quadraticCurveTo(cx + 11, H * 0.672, cx, H * 0.672);
  ctx.quadraticCurveTo(cx - 11, H * 0.672, cx - 21, H * 0.654);
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 210, 198, 0.2)';
  ctx.beginPath();
  ctx.ellipse(cx, H * 0.662, 9.0, 2.0, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(52, 20, 16, 0.7)';
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(cx - 21, H * 0.654);
  ctx.quadraticCurveTo(cx, H * 0.658, cx + 21, H * 0.654);
  ctx.stroke();

  _faceTex = finalizeTexture(canvas, 4, 1, 1, true, true);
  _faceTex.wrapS = THREE.ClampToEdgeWrapping;
  _faceTex.wrapT = THREE.ClampToEdgeWrapping;
  return _faceTex;
}

const _npcFaceTexCache = new Map<number, THREE.CanvasTexture>();

export interface NpcFaceProfile {
  skinTop: string;
  skinMid: string;
  skinBot: string;
  iris: string;
  brow: string;
  lip: string;
  facialHair: 'none' | 'stubble' | 'mustache' | 'beard';
  isFemale?: boolean;
}

const NPC_FACE_PROFILES: NpcFaceProfile[] = [
  // 0: Mahalle delikanlısı (light olive, light stubble)
  { skinTop: '#dfad8c', skinMid: '#e6b898', skinBot: '#cf9f80', iris: '#3b2314', brow: '#1c1917', lip: '#b4695a', facialHair: 'stubble' },
  // 1: Esnaf amca (warm tan, classic mustache)
  { skinTop: '#ce9572', skinMid: '#d9a17f', skinBot: '#be8968', iris: '#2e1d12', brow: '#292524', lip: '#a35d4e', facialHair: 'mustache' },
  // 2: Genç kadın (fair warm, soft brows/lips)
  { skinTop: '#ecc1a5', skinMid: '#f2ccb2', skinBot: '#dfb294', iris: '#3f6212', brow: '#2c1e16', lip: '#c66c6c', facialHair: 'none', isFemale: true },
  // 3: Kavgacı / Sporcu (bronze tan, trimmed beard)
  { skinTop: '#c48662', skinMid: '#ce916d', skinBot: '#b37958', iris: '#1f1510', brow: '#18181b', lip: '#9c5749', facialHair: 'beard' },
  // 4: Genç adam (fair olive, clean-shaven)
  { skinTop: '#e3b596', skinMid: '#eac0a2', skinBot: '#d4a687', iris: '#3b5266', brow: '#29201a', lip: '#b86f60', facialHair: 'none' },
  // 5: Mahalle kadını (olive warm, hazel eyes)
  { skinTop: '#dda786', skinMid: '#e4b293', skinBot: '#cf9b7c', iris: '#543518', brow: '#1f1612', lip: '#be5f61', facialHair: 'none', isFemale: true },
];

export function getSharedNpcFaceTexture(variantIdx: number): THREE.CanvasTexture {
  const idx = ((variantIdx % NPC_FACE_PROFILES.length) + NPC_FACE_PROFILES.length) % NPC_FACE_PROFILES.length;
  const cached = _npcFaceTexCache.get(idx);
  if (cached) return cached;

  const profile = NPC_FACE_PROFILES[idx];
  const W = 256;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const baseGrad = ctx.createLinearGradient(0, 0, 0, H);
  baseGrad.addColorStop(0.0, profile.skinTop);
  baseGrad.addColorStop(0.55, profile.skinMid);
  baseGrad.addColorStop(1.0, profile.skinBot);
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, W, H);

  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,235,220,0.05)' : 'rgba(110,60,40,0.045)';
    ctx.fillRect(hash2(i * 2, 410 + idx * 13) * W, hash2(i * 2 + 1, 410 + idx * 13) * H, 2, 2);
  }

  const cx = W * 0.5;

  // Neck shadow
  const neckShadow = ctx.createLinearGradient(0, H * 0.72, 0, H);
  neckShadow.addColorStop(0, 'rgba(95, 48, 32, 0)');
  neckShadow.addColorStop(1, 'rgba(95, 48, 32, 0.34)');
  ctx.fillStyle = neckShadow;
  ctx.fillRect(0, H * 0.72, W, H * 0.28);

  // Facial hair styles
  if (profile.facialHair === 'stubble') {
    const g = ctx.createRadialGradient(cx, H * 0.7, 6, cx, H * 0.7, 48);
    g.addColorStop(0, 'rgba(38, 28, 22, 0.24)');
    g.addColorStop(1, 'rgba(38, 28, 22, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - 56, H * 0.55, 112, 82);
  } else if (profile.facialHair === 'beard') {
    ctx.fillStyle = 'rgba(28, 20, 16, 0.72)';
    ctx.beginPath();
    ctx.ellipse(cx, H * 0.72, 44, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    // Sideburn cheeks
    ctx.fillRect(cx - 46, H * 0.55, 12, 34);
    ctx.fillRect(cx + 34, H * 0.55, 12, 34);
    // Mustache strip
    ctx.fillStyle = 'rgba(24, 18, 14, 0.85)';
    ctx.beginPath();
    ctx.ellipse(cx, H * 0.618, 18, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (profile.facialHair === 'mustache') {
    ctx.fillStyle = 'rgba(32, 24, 20, 0.88)';
    ctx.beginPath();
    ctx.ellipse(cx - 9, H * 0.618, 11, 5.2, -0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx + 9, H * 0.618, 11, 5.2, 0.14, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cheek warmth
  [-26, 26].forEach((dx) => {
    const blush = ctx.createRadialGradient(cx + dx, H * 0.55, 2, cx + dx, H * 0.55, 18);
    blush.addColorStop(0, profile.isFemale ? 'rgba(224, 108, 116, 0.28)' : 'rgba(204, 108, 92, 0.18)');
    blush.addColorStop(1, 'rgba(204, 108, 92, 0)');
    ctx.fillStyle = blush;
    ctx.beginPath();
    ctx.arc(cx + dx, H * 0.55, 18, 0, Math.PI * 2);
    ctx.fill();
  });

  // Detailed eyes & brows
  [-17, 17].forEach((dx) => {
    const ex = cx + dx;
    const ey = H * 0.45;
    const sock = ctx.createRadialGradient(ex, ey, 2, ex, ey, 12);
    sock.addColorStop(0, 'rgba(110, 62, 42, 0.24)');
    sock.addColorStop(1, 'rgba(110, 62, 42, 0)');
    ctx.fillStyle = sock;
    ctx.beginPath();
    ctx.arc(ex, ey, 12, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.ellipse(ex, ey, 7.2, profile.isFemale ? 4.4 : 3.8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = profile.iris;
    ctx.beginPath();
    ctx.arc(ex, ey, 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#090d16';
    ctx.beginPath();
    ctx.arc(ex, ey, 1.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - 1, ey - 1, 0.85, 0, Math.PI * 2);
    ctx.fill();

    // Lashes
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = profile.isFemale ? 2.1 : 1.4;
    ctx.beginPath();
    ctx.ellipse(ex, ey - 0.5, 7.6, profile.isFemale ? 4.5 : 3.8, 0, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();

    // Brow
    ctx.strokeStyle = profile.brow;
    ctx.lineWidth = profile.isFemale ? 2.1 : 2.9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ex - 8 * Math.sign(dx || 1), ey - 7.5);
    ctx.quadraticCurveTo(ex, ey - (profile.isFemale ? 11 : 10), ex + 7.5 * Math.sign(dx || 1), ey - 8);
    ctx.stroke();
  });

  // Subtle nose shading
  const noseGrad = ctx.createLinearGradient(cx - 5, H * 0.44, cx + 5, H * 0.44);
  noseGrad.addColorStop(0, 'rgba(120, 68, 44, 0.16)');
  noseGrad.addColorStop(0.5, 'rgba(255, 235, 218, 0.24)');
  noseGrad.addColorStop(1, 'rgba(120, 68, 44, 0.16)');
  ctx.fillStyle = noseGrad;
  ctx.fillRect(cx - 5, H * 0.46, 10, 24);

  // Mouth / lips
  ctx.fillStyle = profile.lip;
  ctx.beginPath();
  ctx.ellipse(cx, H * 0.655, profile.isFemale ? 9.5 : 10, profile.isFemale ? 3.2 : 2.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(72, 28, 22, 0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx - 9, H * 0.654);
  ctx.lineTo(cx + 9, H * 0.654);
  ctx.stroke();

  const tex = finalizeTexture(canvas, 4, 1, 1, true, true);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  _npcFaceTexCache.set(idx, tex);
  return tex;
}

let _hairTex: THREE.CanvasTexture | null = null;
let _reisFaceTex: THREE.Texture | null = null;
/** Face taken from the Reis character render, already unwrapped for the player head loft. */
export function getSharedReisFaceTexture(): THREE.Texture {
  if (_reisFaceTex) return _reisFaceTex;
  const tex = new THREE.TextureLoader().load('/assets/reis-face.jpg');
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.userData.shared = true;
  _reisFaceTex = tex;
  return tex;
}

let _reisFadeTex: THREE.CanvasTexture | null = null;
/** Skin fade: skin-toned at the bottom of the hair cap, solid hair above. */
export function getSharedReisFadeTexture(): THREE.CanvasTexture {
  if (_reisFadeTex) return _reisFadeTex;
  const canvas = document.createElement('canvas');
  canvas.width = 8;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 128, 0, 0);
  grad.addColorStop(0, '#8d685a');
  grad.addColorStop(0.72, '#1e1713');
  grad.addColorStop(1, '#1e1713');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 8, 128);
  _reisFadeTex = finalizeTexture(canvas, 4, 1, 1, true, true);
  return _reisFadeTex;
}

export function getSharedHairTexture(): THREE.CanvasTexture {
  if (_hairTex) return _hairTex;
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#201813';
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 1200; i++) {
    const x = hash2(i, 401) * S;
    ctx.fillStyle =
      i % 4 === 0
        ? 'rgba(110, 86, 68, 0.28)'
        : i % 4 === 1
          ? 'rgba(64, 48, 38, 0.34)'
          : 'rgba(14, 10, 8, 0.42)';
    ctx.fillRect(x, 0, 1.35, S);
  }
  _hairTex = finalizeTexture(canvas, 4, 2, 1, true, true);
  return _hairTex;
}

export function createTerraceTileTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#a89f91';
  ctx.fillRect(0, 0, S, S);

  const tile = 64;
  for (let r = 0; r < S / tile; r++) {
    for (let c = 0; c < S / tile; c++) {
      const shade = Math.floor((hash2(r * 13 + c * 7, 521) - 0.5) * 20);
      ctx.fillStyle = `rgb(${168 + shade}, ${156 + shade}, ${142 + shade})`;
      ctx.fillRect(c * tile + 2, r * tile + 2, tile - 4, tile - 4);
      ctx.strokeStyle = 'rgba(55, 48, 42, 0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(c * tile + 1, r * tile + 1, tile - 2, tile - 2);
    }
  }
  for (let i = 0; i < 1800; i++) {
    const x = hash2(i * 2, 523) * S;
    const y = hash2(i * 2 + 1, 523) * S;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(30,25,20,0.07)';
    ctx.fillRect(x, y, 2, 2);
  }
  return finalizeTexture(canvas, maxAnisotropy, 3, 3, true);
}

export function createWoodPlankTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#8b5a2b';
  ctx.fillRect(0, 0, S, S);

  const plankH = 32;
  for (let r = 0; r < S / plankH; r++) {
    const y = r * plankH;
    const tone = Math.floor((hash2(r, 613) - 0.5) * 24);
    ctx.fillStyle = `rgb(${139 + tone}, ${88 + Math.round(tone * 0.7)}, ${42 + Math.round(tone * 0.4)})`;
    ctx.fillRect(0, y + 1, S, plankH - 2);
    ctx.fillStyle = 'rgba(38, 20, 8, 0.55)';
    ctx.fillRect(0, y, S, 2);

    // Subtle wood grain streaks
    for (let g = 0; g < 6; g++) {
      const gy = y + 5 + hash2(r * 10 + g, 619) * (plankH - 10);
      ctx.strokeStyle = 'rgba(56, 30, 12, 0.22)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(S, gy + (hash2(r * 7 + g, 631) - 0.5) * 3);
      ctx.stroke();
    }
  }
  return finalizeTexture(canvas, maxAnisotropy, 2, 2, true);
}

export function createSpeedBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const W = 256;
  const H = 64;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1f2937';
  ctx.fillRect(0, 0, W, H);

  // Alternating amber warning chevrons on vulcanized black rubber speed cushion
  ctx.fillStyle = '#f59e0b';
  for (let x = 0; x < W; x += 32) {
    ctx.fillRect(x, 4, 16, H - 8);
  }

  // Subtle rubber tread ribs
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  for (let y = 0; y < H; y += 8) {
    ctx.fillRect(0, y, W, 2);
  }

  return finalizeTexture(canvas, maxAnisotropy, 3, 1, true);
}

export function createTurkishCurbTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const W = 256;
  const H = 64;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const seg = 64;
  for (let i = 0; i < W / seg; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#dc2626' : '#f1f5f9';
    ctx.fillRect(i * seg, 0, seg, H);
    // Subtle bevel joint between painted concrete curb stones
    ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.fillRect(i * seg, 0, 3, H);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(i * seg, 0, seg, 6);
  }

  // Light pavement dust grain along lower curb edge
  for (let i = 0; i < 650; i++) {
    const x = hash2(i * 2, 509) * W;
    const y = hash2(i * 2 + 1, 509) * H;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.08)';
    ctx.fillRect(x, y, 2, 2);
  }

  return finalizeTexture(canvas, maxAnisotropy, 1, 1, true);
}

export function createFacadeEmissiveTexture(
  windowLit: boolean,
  maxAnisotropy: number,
  seedOffset = 0
): THREE.CanvasTexture {
  const S = 512;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, S, S);

  if (!windowLit) {
    return finalizeTexture(canvas, maxAnisotropy, 1, 1, true);
  }

  // Match exact window positions in createFacadeTexture (4 rows x 3 cols)
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 3; col++) {
      const h = hash2(row * 7 + col * 13 + seedOffset, 911);
      if (h < 0.56) continue; // Keep most apartments dark for realistic lived-in night skyline

      const wx = 44 + col * 156;
      const wy = 26 + row * 128;
      const ww = 104;
      const wh = 76;

      const isCoolTv = h > 0.88;
      const grad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
      if (isCoolTv) {
        grad.addColorStop(0, '#7dd3fc');
        grad.addColorStop(0.55, '#38bdf8');
        grad.addColorStop(1, '#1e3a8a');
      } else {
        grad.addColorStop(0, '#fef08a');
        grad.addColorStop(0.55, '#fbbf24');
        grad.addColorStop(1, '#b45309');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(wx, wy, ww, wh);

      // Window mullions block light realistically
      ctx.fillStyle = '#0a0d12';
      ctx.fillRect(wx + ww * 0.5 - 3, wy, 6, wh);
      ctx.fillRect(wx, wy + wh * 0.32, ww, 4);

      // Subtle sheer curtain dimming at top
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(wx, wy, ww, 14);
    }
  }

  return finalizeTexture(canvas, maxAnisotropy, 1, 1, true);
}

export function createAwningStripeTexture(
  colorA: string,
  colorB: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  const stripeW = 32;
  for (let x = 0; x < S; x += stripeW) {
    ctx.fillStyle = (x / stripeW) % 2 === 0 ? colorA : colorB;
    ctx.fillRect(x, 0, stripeW, S);
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(x, 0, 2, S);
  }
  // Subtle canvas weave shading toward front edge
  const g = ctx.createLinearGradient(0, 0, 0, S);
  g.addColorStop(0, 'rgba(0,0,0,0.22)');
  g.addColorStop(0.65, 'rgba(255,255,255,0.06)');
  g.addColorStop(1, 'rgba(0,0,0,0.18)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  return finalizeTexture(canvas, maxAnisotropy, 2, 1, true);
}

export function createBarberPoleTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const S = 128;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, S, S);
  ctx.save();
  ctx.lineWidth = 22;
  for (let i = -S * 2; i < S * 2; i += 64) {
    ctx.strokeStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + S, S);
    ctx.stroke();

    ctx.strokeStyle = '#1d4ed8';
    ctx.beginPath();
    ctx.moveTo(i + 32, 0);
    ctx.lineTo(i + 32 + S, S);
    ctx.stroke();
  }
  ctx.restore();
  return finalizeTexture(canvas, maxAnisotropy, 1, 2, true);
}

export function createShutterTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#64748b';
  ctx.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 12) {
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(0, y, S, 3);
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, y + 6, S, 4);
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, y + 10, S, 2);
  }
  // Vertical seam guides
  ctx.fillStyle = 'rgba(15,23,42,0.38)';
  ctx.fillRect(0, 0, 8, S);
  ctx.fillRect(S - 8, 0, 8, S);
  return finalizeTexture(canvas, maxAnisotropy, 1, 1, true);
}

export function createStoreInteriorTexture(
  kind: 'barber' | 'grocery' | 'cafe',
  maxAnisotropy: number
): THREE.CanvasTexture {
  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 0, H);
  if (kind === 'barber') {
    bg.addColorStop(0, '#fef3c7');
    bg.addColorStop(0.55, '#fde68a');
    bg.addColorStop(1, '#78350f');
  } else if (kind === 'grocery') {
    bg.addColorStop(0, '#fef9c3');
    bg.addColorStop(0.65, '#f59e0b');
    bg.addColorStop(1, '#451a03');
  } else {
    bg.addColorStop(0, '#fde68a');
    bg.addColorStop(0.65, '#b45309');
    bg.addColorStop(1, '#292524');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  if (kind === 'barber') {
    // Warm mirrors & barber station silhouettes
    for (let i = 0; i < 3; i++) {
      const mx = 42 + i * 160;
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(mx - 6, 36, 112, 134);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(mx, 42, 100, 122);
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(mx + 8, 46, 16, 114);
      // Chair silhouette
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(mx + 22, 152, 56, 86);
      ctx.fillRect(mx + 30, 134, 40, 22);
    }
    // Ceiling pendant glows
    [100, 256, 412].forEach((lx) => {
      const glow = ctx.createRadialGradient(lx, 24, 4, lx, 24, 62);
      glow.addColorStop(0, '#ffffff');
      glow.addColorStop(1, 'rgba(254,243,199,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(lx, 24, 62, 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (kind === 'grocery') {
    // Market shelves stocked with colorful packages & warm light
    for (let s = 0; s < 4; s++) {
      const sy = 56 + s * 46;
      ctx.fillStyle = '#78350f';
      ctx.fillRect(16, sy + 28, W - 32, 8);
      for (let x = 22; x < W - 28; x += 26) {
        const hue = ['#ef4444', '#f97316', '#22c55e', '#3b82f6', '#eab308', '#f8fafc'][
          Math.floor(hash2(s * 30 + x, 733) * 6)
        ];
        ctx.fillStyle = hue;
        ctx.fillRect(x, sy + 4, 20, 24);
      }
    }
  } else {
    // Cozy warm kahvehane silhouettes
    for (let i = 0; i < 3; i++) {
      const tx = 66 + i * 160;
      ctx.fillStyle = '#451a03';
      ctx.fillRect(tx - 32, 168, 96, 12);
      ctx.fillRect(tx + 12, 180, 10, 62);
      ctx.fillStyle = '#1c1917';
      ctx.fillRect(tx - 44, 152, 22, 84);
      ctx.fillRect(tx + 54, 152, 22, 84);
    }
  }

  // Dark aluminum storefront mullions & glass glare
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, W, 12);
  ctx.fillRect(0, H - 14, W, 14);
  ctx.fillRect(0, 0, 12, H);
  ctx.fillRect(W - 12, 0, 12, H);
  ctx.fillRect(W * 0.5 - 5, 0, 10, H);

  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath();
  ctx.moveTo(46, 0);
  ctx.lineTo(106, 0);
  ctx.lineTo(52, H);
  ctx.lineTo(10, H);
  ctx.closePath();
  ctx.fill();

  return finalizeTexture(canvas, maxAnisotropy, 1, 1, true);
}

export function createHeadlightGroundPoolTexture(): THREE.CanvasTexture {
  const W = 256;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);

  // Bright core right in front of the wheel spreading smoothly into a soft wide road fan
  const g = ctx.createRadialGradient(W * 0.5, H * 0.92, 10, W * 0.5, H * 0.52, H * 0.56);
  g.addColorStop(0.0, 'rgba(255, 255, 255, 0.92)');
  g.addColorStop(0.22, 'rgba(224, 242, 254, 0.56)');
  g.addColorStop(0.55, 'rgba(186, 230, 253, 0.24)');
  g.addColorStop(1.0, 'rgba(56, 189, 248, 0.0)');
  ctx.fillStyle = g;

  ctx.beginPath();
  ctx.moveTo(W * 0.42, H * 0.98);
  ctx.lineTo(W * 0.02, H * 0.04);
  ctx.lineTo(W * 0.98, H * 0.04);
  ctx.lineTo(W * 0.58, H * 0.98);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// ============================================================================
// KARA CEMIL (Cemil Yılmaz, 35) SIGNATURE PROCEDURAL PBR TEXTURES
// Faithfully matched to reference portrait (light stubble, diamond shirt, brown leather)
// ============================================================================

let _karaCemilFaceTex: THREE.CanvasTexture | null = null;
export function getSharedKaraCemilFaceTexture(): THREE.CanvasTexture {
  if (_karaCemilFaceTex) return _karaCemilFaceTex;
  const W = 512;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Olive / warm light-tan Turkish skin matching reference portrait
  const baseGrad = ctx.createLinearGradient(0, 0, 0, H);
  baseGrad.addColorStop(0.0, '#d2a282');
  baseGrad.addColorStop(0.28, '#e0b394');
  baseGrad.addColorStop(0.62, '#d6a584');
  baseGrad.addColorStop(1.0, '#b98869');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, W, H);

  // Fine realistic skin pores & micro tone variation
  for (let i = 0; i < 4000; i++) {
    const px = hash2(i * 2, 1301) * W;
    const py = hash2(i * 2 + 1, 1301) * H;
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(255,235,216,0.065)'
        : i % 3 === 1
          ? 'rgba(110,64,42,0.06)'
          : 'rgba(164,96,70,0.04)';
    ctx.fillRect(px, py, 2.0, 2.0);
  }

  const cx = W * 0.5;

  // Forehead highlight & calm subtle brow creases
  const foreheadGlow = ctx.createRadialGradient(cx, H * 0.34, 8, cx, H * 0.34, 76);
  foreheadGlow.addColorStop(0, 'rgba(255, 234, 214, 0.25)');
  foreheadGlow.addColorStop(1, 'rgba(255, 234, 214, 0)');
  ctx.fillStyle = foreheadGlow;
  ctx.fillRect(cx - 86, H * 0.22, 172, 120);

  ctx.strokeStyle = 'rgba(104, 60, 40, 0.16)';
  ctx.lineWidth = 1.2;
  [0.34, 0.372].forEach((fy) => {
    ctx.beginPath();
    ctx.moveTo(cx - 28, H * fy);
    ctx.quadraticCurveTo(cx, H * (fy - 0.006), cx + 28, H * fy);
    ctx.stroke();
  });

  // Under-jaw & neck contour shadow (square jaw definition)
  const neckShadow = ctx.createLinearGradient(0, H * 0.72, 0, H);
  neckShadow.addColorStop(0, 'rgba(78, 42, 26, 0)');
  neckShadow.addColorStop(1, 'rgba(60, 30, 18, 0.45)');
  ctx.fillStyle = neckShadow;
  ctx.fillRect(0, H * 0.72, W, H * 0.28);

  // Sculpted masculine cheekbones & light nasolabial lines
  [-56, 56].forEach((dx) => {
    const sign = Math.sign(dx);
    const cheekHi = ctx.createRadialGradient(cx + dx, H * 0.515, 3, cx + dx, H * 0.515, 30);
    cheekHi.addColorStop(0, 'rgba(255, 228, 206, 0.22)');
    cheekHi.addColorStop(1, 'rgba(255, 228, 206, 0)');
    ctx.fillStyle = cheekHi;
    ctx.beginPath();
    ctx.arc(cx + dx, H * 0.515, 30, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(92, 48, 32, 0.24)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx + sign * 16, H * 0.576);
    ctx.quadraticCurveTo(cx + sign * 30, H * 0.618, cx + sign * 28, H * 0.662);
    ctx.stroke();
  });

  // Light 5 o'clock stubble shadow ONLY (NO heavy boxed beard!)
  const stubbleWash = ctx.createRadialGradient(cx, H * 0.7, 14, cx, H * 0.7, 94);
  stubbleWash.addColorStop(0, 'rgba(54, 42, 36, 0.26)');
  stubbleWash.addColorStop(0.62, 'rgba(58, 44, 38, 0.2)');
  stubbleWash.addColorStop(1, 'rgba(58, 44, 38, 0)');
  ctx.fillStyle = stubbleWash;
  ctx.beginPath();
  ctx.ellipse(cx, H * 0.695, 84, 54, 0, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 1900; i++) {
    const u = (hash2(i * 3, 1709) - 0.5) * 164;
    const v = H * (0.6 + hash2(i * 3 + 1, 1709) * 0.16);
    const distNorm = Math.hypot(u / 82, (v - H * 0.695) / 52);
    if (distNorm > 1.0) continue;
    if (Math.abs(u) < 48 && v < H * 0.624) continue;
    if (Math.abs(u) < 22 && v > H * 0.638 && v < H * 0.674) continue;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(26, 20, 17, 0.34)' : 'rgba(42, 33, 28, 0.24)';
    ctx.fillRect(cx + u, v, 1.3, 1.8);
  }

  // Tapered short sideburns blending cleanly downward
  [-1, 1].forEach((side) => {
    const burnGrad = ctx.createLinearGradient(cx + side * 72, H * 0.44, cx + side * 90, H * 0.62);
    burnGrad.addColorStop(0, 'rgba(20, 15, 13, 0.72)');
    burnGrad.addColorStop(0.65, 'rgba(24, 18, 15, 0.42)');
    burnGrad.addColorStop(1, 'rgba(24, 18, 15, 0)');
    ctx.fillStyle = burnGrad;
    ctx.beginPath();
    ctx.ellipse(cx + side * 80, H * 0.535, 13, 38, side * 0.14, 0, Math.PI * 2);
    ctx.fill();
  });

  // Prominent jet-black handlebar Turkish mustache base across upper lip (pairs with 3D mustache)
  ctx.lineCap = 'round';
  for (let i = 0; i < 620; i++) {
    const t = (hash2(i * 2, 1919) - 0.5) * 2;
    const u = t * 34;
    const curl = Math.pow(Math.abs(t), 2.4) * -9;
    const arch = Math.pow(Math.abs(t), 1.4) * 7;
    const v = H * 0.612 + arch + curl + hash2(i * 2 + 1, 1919) * 11;
    ctx.strokeStyle = i % 5 === 0 ? 'rgba(34, 26, 22, 0.85)' : 'rgba(12, 10, 9, 0.94)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx + u, v);
    ctx.lineTo(cx + u + Math.sign(u || 1) * 3.0, v + (Math.abs(t) > 0.72 ? -1.4 : 2.8));
    ctx.stroke();
  }

  // Calm, confident dark espresso eyes + defined straight Turkish eyebrows
  [-34, 34].forEach((dx) => {
    const sign = Math.sign(dx || 1);
    const ex = cx + dx;
    const ey = H * 0.452;

    const sock = ctx.createRadialGradient(ex, ey, 4, ex, ey, 26);
    sock.addColorStop(0, 'rgba(92, 50, 34, 0.34)');
    sock.addColorStop(1, 'rgba(92, 50, 34, 0)');
    ctx.fillStyle = sock;
    ctx.beginPath();
    ctx.arc(ex, ey, 26, 0, Math.PI * 2);
    ctx.fill();

    const scleraGrad = ctx.createRadialGradient(ex, ey, 4, ex, ey, 14);
    scleraGrad.addColorStop(0, '#f8fafc');
    scleraGrad.addColorStop(0.85, '#ece4dd');
    scleraGrad.addColorStop(1, '#c9b4a6');
    ctx.fillStyle = scleraGrad;
    ctx.beginPath();
    ctx.ellipse(ex, ey, 13.8, 6.2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#140c07';
    ctx.beginPath();
    ctx.arc(ex, ey, 6.1, 0, Math.PI * 2);
    ctx.fill();

    const irisGrad = ctx.createRadialGradient(ex, ey, 1.2, ex, ey, 5.4);
    irisGrad.addColorStop(0, '#1e1008');
    irisGrad.addColorStop(0.55, '#3f2412');
    irisGrad.addColorStop(1, '#120804');
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.arc(ex, ey, 5.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#05070b';
    ctx.beginPath();
    ctx.arc(ex, ey, 2.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - 1.7, ey - 1.7, 1.35, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#140f0c';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.ellipse(ex, ey - 0.7, 14.5, 6.4, 0, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(78, 42, 26, 0.5)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(ex, ey - 4.4, 14.8, 5.2, 0, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();

    // Thick, sharp dark eyebrows
    for (let s = 0; s < 32; s++) {
      const k = s / 31;
      const bx = ex - 18 * sign + k * 36 * sign;
      const arch = k < 0.62 ? k * 3.8 : (1 - k) * 7.2;
      const by = ey - 13.0 - arch + (hash2(s, dx > 0 ? 1411 : 1412) - 0.5) * 1.4;
      ctx.strokeStyle = s % 5 === 0 ? 'rgba(30, 22, 18, 0.88)' : '#100c0a';
      ctx.lineWidth = 3.2 - k * 0.9;
      ctx.beginPath();
      ctx.moveTo(bx, by + 1.6);
      ctx.lineTo(bx + sign * 2.8, by - 2.3);
      ctx.stroke();
    }
  });

  // Straight sculpted nose bridge shading & nostrils
  const noseGrad = ctx.createLinearGradient(cx - 12, H * 0.44, cx + 12, H * 0.44);
  noseGrad.addColorStop(0, 'rgba(98, 54, 34, 0.24)');
  noseGrad.addColorStop(0.5, 'rgba(255, 232, 212, 0.3)');
  noseGrad.addColorStop(1, 'rgba(98, 54, 34, 0.24)');
  ctx.fillStyle = noseGrad;
  ctx.fillRect(cx - 12, H * 0.44, 24, 58);

  [-9, 9].forEach((dx) => {
    ctx.fillStyle = 'rgba(64, 30, 20, 0.48)';
    ctx.beginPath();
    ctx.ellipse(cx + dx, H * 0.585, 4.2, 2.3, dx > 0 ? -0.25 : 0.25, 0, Math.PI * 2);
    ctx.fill();
  });

  // Natural composed lips with subtle confident half-smile
  const lipGrad = ctx.createLinearGradient(0, H * 0.644, 0, H * 0.674);
  lipGrad.addColorStop(0, '#9a5446');
  lipGrad.addColorStop(0.5, '#b66c5d');
  lipGrad.addColorStop(1, '#a05a4d');
  ctx.fillStyle = lipGrad;
  ctx.beginPath();
  ctx.moveTo(cx - 21, H * 0.653);
  ctx.quadraticCurveTo(cx - 10, H * 0.646, cx, H * 0.651);
  ctx.quadraticCurveTo(cx + 10, H * 0.646, cx + 21, H * 0.653);
  ctx.quadraticCurveTo(cx + 11, H * 0.672, cx, H * 0.673);
  ctx.quadraticCurveTo(cx - 11, H * 0.672, cx - 21, H * 0.653);
  ctx.fill();

  ctx.strokeStyle = 'rgba(58, 24, 18, 0.68)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx - 21, H * 0.652);
  ctx.quadraticCurveTo(cx, H * 0.66, cx + 21, H * 0.651);
  ctx.stroke();

  _karaCemilFaceTex = finalizeTexture(canvas, 4, 1, 1, true, true);
  _karaCemilFaceTex.wrapS = THREE.ClampToEdgeWrapping;
  _karaCemilFaceTex.wrapT = THREE.ClampToEdgeWrapping;
  return _karaCemilFaceTex;
}

let _karaCemilShirtTex: THREE.CanvasTexture | null = null;
export function getSharedKaraCemilShirtTexture(): THREE.CanvasTexture {
  if (_karaCemilShirtTex) return _karaCemilShirtTex;
  const W = 512;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Cream / off-white retro Turkish shirt base
  ctx.fillStyle = '#efe2cb';
  ctx.fillRect(0, 0, W, H);

  // Subtle woven cotton texture
  for (let y = 0; y < H; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(130,96,64,0.04)' : 'rgba(255,250,240,0.06)';
    ctx.fillRect(0, y, W, 1);
  }

  // Geometric retro diamond / rhombus tile motif (terracotta, burnt orange, tan, cream)
  const tile = 64;
  for (let row = -1; row <= H / tile + 1; row++) {
    for (let col = -1; col <= W / tile + 1; col++) {
      const cx = col * tile + (row % 2 === 0 ? 0 : tile * 0.5);
      const cy = row * tile;

      // Outer terracotta-brown diamond frame
      ctx.strokeStyle = '#7c4527';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 26);
      ctx.lineTo(cx + 26, cy);
      ctx.lineTo(cx, cy + 26);
      ctx.lineTo(cx - 26, cy);
      ctx.closePath();
      ctx.stroke();

      // Secondary tan inner diamond
      ctx.fillStyle = '#c88c5d';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 17);
      ctx.lineTo(cx + 17, cy);
      ctx.lineTo(cx, cy + 17);
      ctx.lineTo(cx - 17, cy);
      ctx.closePath();
      ctx.fill();

      // Cream ring inset
      ctx.fillStyle = '#f3e7d2';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 11);
      ctx.lineTo(cx + 11, cy);
      ctx.lineTo(cx, cy + 11);
      ctx.lineTo(cx - 11, cy);
      ctx.closePath();
      ctx.fill();

      // Burnt orange center lozenge
      ctx.fillStyle = (row + col) % 2 === 0 ? '#a85124' : '#5e3420';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 6);
      ctx.lineTo(cx + 6, cy);
      ctx.lineTo(cx, cy + 6);
      ctx.lineTo(cx - 6, cy);
      ctx.closePath();
      ctx.fill();

      // Corner micro dot accents
      ctx.fillStyle = '#6c3c22';
      ctx.beginPath();
      ctx.arc(cx + tile * 0.5, cy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  _karaCemilShirtTex = finalizeTexture(canvas, 4, 1.5, 1.5, true, true);
  _karaCemilShirtTex.wrapS = THREE.RepeatWrapping;
  _karaCemilShirtTex.wrapT = THREE.RepeatWrapping;
  return _karaCemilShirtTex;
}

let _karaCemilLeatherTex: THREE.CanvasTexture | null = null;
export function getSharedKaraCemilLeatherTexture(): THREE.CanvasTexture {
  if (_karaCemilLeatherTex) return _karaCemilLeatherTex;
  const W = 512;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Distressed dark espresso-brown leather base
  ctx.fillStyle = '#33241b';
  ctx.fillRect(0, 0, W, H);

  // Subtle mottled leather grain & warm patina highlights
  for (let i = 0; i < 6500; i++) {
    const px = hash2(i * 2, 2201) * W;
    const py = hash2(i * 2 + 1, 2201) * H;
    const w = 2 + hash2(i, 2202) * 5;
    const h = 2 + hash2(i, 2203) * 4;
    ctx.fillStyle =
      i % 5 === 0
        ? 'rgba(92, 62, 42, 0.14)'
        : i % 3 === 0
          ? 'rgba(20, 12, 8, 0.2)'
          : 'rgba(62, 42, 28, 0.12)';
    ctx.fillRect(px, py, w, h);
  }

  // Fine horizontal & diagonal jacket crease folds
  ctx.strokeStyle = 'rgba(18, 11, 7, 0.36)';
  ctx.lineWidth = 2;
  for (let k = 0; k < 28; k++) {
    const y0 = hash2(k, 2255) * H;
    const x0 = hash2(k, 2256) * W;
    ctx.beginPath();
    ctx.moveTo(x0 - 40, y0);
    ctx.quadraticCurveTo(x0, y0 + (hash2(k, 2257) - 0.5) * 14, x0 + 40, y0 + (hash2(k, 2258) - 0.5) * 10);
    ctx.stroke();
  }

  _karaCemilLeatherTex = finalizeTexture(canvas, 4, 1, 1, true, true);
  _karaCemilLeatherTex.wrapS = THREE.RepeatWrapping;
  _karaCemilLeatherTex.wrapT = THREE.RepeatWrapping;
  return _karaCemilLeatherTex;
}


