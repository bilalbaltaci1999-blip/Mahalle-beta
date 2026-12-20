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

  ctx.fillStyle = '#292e36';
  ctx.fillRect(0, 0, S, S);

  // Subtle weathered tonal patches (tile-safe, without distracting dual dark tracks across intersections)
  for (let i = 0; i < 48; i++) {
    const x = hash2(i * 3, 11) * S;
    const y = hash2(i * 3 + 1, 11) * S;
    const r = 20 + hash2(i * 3 + 2, 11) * 52;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(18,22,28,0.22)' : 'rgba(68,75,86,0.16)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine mineral aggregate stone flecks
  for (let i = 0; i < 14000; i++) {
    const x = hash2(i * 2, 23) * S;
    const y = hash2(i * 2 + 1, 23) * S;
    const v = 30 + Math.floor(hash2(i, 47) * 46);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    ctx.fillRect(x, y, i % 6 === 0 ? 2 : 1.4, i % 6 === 0 ? 2 : 1.4);
  }

  // Hairline tar cracks & bitumen repairs
  ctx.strokeStyle = 'rgba(10, 13, 18, 0.55)';
  ctx.lineWidth = 1.5;
  for (let c = 0; c < 6; c++) {
    let cx = hash2(c, 81) * S;
    let cy = hash2(c + 10, 81) * S;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 10; s++) {
      cx += (hash2(c * 20 + s, 99) - 0.45) * 28;
      cy += (hash2(c * 20 + s + 100, 99) - 0.45) * 28;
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
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 7500; i++) {
    const x = hash2(i * 2, 23) * S;
    const y = hash2(i * 2 + 1, 23) * S;
    const v = 90 + Math.floor(hash2(i, 47) * 145);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, 2, 2);
  }
  return finalizeTexture(canvas, maxAnisotropy, 18, 18, false);
}

export function createSidewalkTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const S = 512;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#7b828e';
  ctx.fillRect(0, 0, S, S);

  // Turkish kilit taşı interlocking concrete pavers (staggered brick bond with bevel highlights)
  const w = 64;
  const h = 32;
  for (let row = 0; row < S / h; row++) {
    const offset = (row % 2) * (w * 0.5);
    for (let col = -1; col <= S / w; col++) {
      const x = col * w + offset;
      const y = row * h;
      const idx = row * 32 + col;
      const warmShift = (hash2(idx, 31) - 0.5) * 24;
      const isAccent = hash2(idx, 77) > 0.88;
      const r = isAccent ? 156 + warmShift : 158 + warmShift;
      const g = isAccent ? 132 + warmShift : 156 + warmShift;
      const b = isAccent ? 124 + warmShift : 150 + warmShift;

      ctx.fillStyle = `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`;
      ctx.fillRect(x + 2, y + 2, w - 4, h - 4);

      // Top/Left bevel highlight
      ctx.fillStyle = 'rgba(255,255,255,0.2)';
      ctx.fillRect(x + 2, y + 2, w - 4, 2);
      ctx.fillRect(x + 2, y + 2, 2, h - 4);

      // Bottom/Right shadow edge
      ctx.fillStyle = 'rgba(30,41,59,0.28)';
      ctx.fillRect(x + 2, y + h - 4, w - 4, 2);
      ctx.fillRect(x + w - 4, y + 2, 2, h - 4);
    }
  }

  // Fine sand grain
  for (let i = 0; i < 2500; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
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
  ctx.fillStyle = '#303030';
  ctx.fillRect(0, 0, S, S);
  const w = 32;
  const h = 16;
  for (let row = 0; row < S / h; row++) {
    const offset = (row % 2) * (w * 0.5);
    for (let col = -1; col <= S / w; col++) {
      const x = col * w + offset;
      const y = row * h;
      ctx.fillStyle = '#d4d4d4';
      ctx.fillRect(x + 1.5, y + 1.5, w - 3, h - 3);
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

  // Base warm Mediterranean olive/tan skin tone with subtle vertical lighting gradient
  const baseGrad = ctx.createLinearGradient(0, 0, 0, H);
  baseGrad.addColorStop(0.0, '#d39b7a');
  baseGrad.addColorStop(0.32, '#e2b090');
  baseGrad.addColorStop(0.62, '#dca786');
  baseGrad.addColorStop(1.0, '#c69376');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle pores / micro skin warmth variation
  for (let i = 0; i < 3400; i++) {
    const px = hash2(i * 2, 301) * W;
    const py = hash2(i * 2 + 1, 301) * H;
    ctx.fillStyle = i % 3 === 0
      ? 'rgba(255,235,218,0.065)'
      : i % 3 === 1
        ? 'rgba(130,72,48,0.055)'
        : 'rgba(175,98,74,0.035)';
    ctx.fillRect(px, py, 2.2, 2.2);
  }

  // UV convention on Cylinder/Loft head: u=0.5 is front (+Z), v=0.5 is eye line
  const cx = W * 0.5;

  // Forehead subtle warm center highlight & temple contour
  const foreheadGlow = ctx.createRadialGradient(cx, H * 0.34, 8, cx, H * 0.34, 72);
  foreheadGlow.addColorStop(0, 'rgba(255, 232, 210, 0.22)');
  foreheadGlow.addColorStop(1, 'rgba(255, 232, 210, 0)');
  ctx.fillStyle = foreheadGlow;
  ctx.fillRect(cx - 80, H * 0.22, 160, 120);

  [-82, 82].forEach((dx) => {
    const temple = ctx.createRadialGradient(cx + dx, H * 0.39, 6, cx + dx, H * 0.39, 44);
    temple.addColorStop(0, 'rgba(116, 62, 42, 0.16)');
    temple.addColorStop(1, 'rgba(116, 62, 42, 0)');
    ctx.fillStyle = temple;
    ctx.beginPath();
    ctx.arc(cx + dx, H * 0.39, 44, 0, Math.PI * 2);
    ctx.fill();
  });

  // Under-jaw & neck shadow
  const neckShadow = ctx.createLinearGradient(0, H * 0.74, 0, H);
  neckShadow.addColorStop(0, 'rgba(98, 48, 30, 0)');
  neckShadow.addColorStop(1, 'rgba(84, 40, 26, 0.42)');
  ctx.fillStyle = neckShadow;
  ctx.fillRect(0, H * 0.74, W, H * 0.26);

  // Subtle cheekbone sculpting (highlight above, warm hollow below)
  [-54, 54].forEach((dx) => {
    const cheekHi = ctx.createRadialGradient(cx + dx, H * 0.525, 3, cx + dx, H * 0.525, 28);
    cheekHi.addColorStop(0, 'rgba(255, 224, 200, 0.24)');
    cheekHi.addColorStop(1, 'rgba(255, 224, 200, 0)');
    ctx.fillStyle = cheekHi;
    ctx.beginPath();
    ctx.arc(cx + dx, H * 0.525, 28, 0, Math.PI * 2);
    ctx.fill();

    const blush = ctx.createRadialGradient(cx + dx, H * 0.555, 4, cx + dx, H * 0.555, 34);
    blush.addColorStop(0, 'rgba(204, 102, 86, 0.2)');
    blush.addColorStop(1, 'rgba(204, 102, 86, 0)');
    ctx.fillStyle = blush;
    ctx.beginPath();
    ctx.arc(cx + dx, H * 0.555, 34, 0, Math.PI * 2);
    ctx.fill();

    const hollow = ctx.createRadialGradient(cx + dx * 1.15, H * 0.62, 6, cx + dx * 1.15, H * 0.62, 30);
    hollow.addColorStop(0, 'rgba(116, 62, 42, 0.16)');
    hollow.addColorStop(1, 'rgba(116, 62, 42, 0)');
    ctx.fillStyle = hollow;
    ctx.beginPath();
    ctx.arc(cx + dx * 1.15, H * 0.62, 30, 0, Math.PI * 2);
    ctx.fill();
  });

  // Realistic Turkish light stubble / beard shadow + fine individual hair specks
  const stubble = ctx.createRadialGradient(cx, H * 0.72, 10, cx, H * 0.71, 98);
  stubble.addColorStop(0, 'rgba(38, 26, 20, 0.24)');
  stubble.addColorStop(0.62, 'rgba(38, 26, 20, 0.15)');
  stubble.addColorStop(1, 'rgba(38, 26, 20, 0)');
  ctx.fillStyle = stubble;
  ctx.fillRect(cx - 115, H * 0.57, 230, 155);

  ctx.strokeStyle = 'rgba(28, 20, 16, 0.28)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 650; i++) {
    const u = (hash2(i * 3, 709) - 0.5) * 165;
    const v = H * (0.61 + hash2(i * 3 + 1, 709) * 0.17);
    const distNorm = Math.hypot(u / 86, (v - H * 0.705) / 56);
    if (distNorm > 1.02) continue;
    // Leave clean opening around mouth/lips
    if (Math.abs(u) < 23 && Math.abs(v - H * 0.655) < 11) continue;
    const tilt = u * 0.015;
    ctx.beginPath();
    ctx.moveTo(cx + u, v);
    ctx.lineTo(cx + u + tilt, v + 2.6 + hash2(i * 3 + 2, 709) * 2.2);
    ctx.stroke();
  }

  // Mustache stubble band subtly hugging upper lip
  for (let i = 0; i < 150; i++) {
    const u = (hash2(i * 2, 919) - 0.5) * 52;
    const v = H * (0.623 + hash2(i * 2 + 1, 919) * 0.022);
    ctx.beginPath();
    ctx.moveTo(cx + u, v);
    ctx.lineTo(cx + u * 1.02, v + 3.2);
    ctx.stroke();
  }

  // Eye socket shading + detailed hazel-brown almond eyes + eyelids + textured brows
  [-34, 34].forEach((dx) => {
    const sign = Math.sign(dx || 1);
    const ex = cx + dx;
    const ey = H * 0.45;

    // Soft orbital depth & slight under-eye warmth
    const sock = ctx.createRadialGradient(ex, ey, 4, ex, ey, 26);
    sock.addColorStop(0, 'rgba(116, 62, 42, 0.32)');
    sock.addColorStop(1, 'rgba(116, 62, 42, 0)');
    ctx.fillStyle = sock;
    ctx.beginPath();
    ctx.arc(ex, ey, 26, 0, Math.PI * 2);
    ctx.fill();

    // Sclera with subtle outer edge shadow
    const scleraGrad = ctx.createRadialGradient(ex, ey, 4, ex, ey, 14);
    scleraGrad.addColorStop(0, '#f8fafc');
    scleraGrad.addColorStop(0.85, '#ebe6e1');
    scleraGrad.addColorStop(1, '#d1c2b8');
    ctx.fillStyle = scleraGrad;
    ctx.beginPath();
    ctx.ellipse(ex, ey, 14.5, 7.6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tear duct soft pink inner corner
    ctx.fillStyle = 'rgba(202, 114, 108, 0.72)';
    ctx.beginPath();
    ctx.arc(ex - sign * 12.2, ey + 0.8, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Outer dark limbal ring + layered warm hazel/amber iris
    ctx.fillStyle = '#1f120b';
    ctx.beginPath();
    ctx.arc(ex, ey, 6.7, 0, Math.PI * 2);
    ctx.fill();

    const irisGrad = ctx.createRadialGradient(ex, ey, 1.4, ex, ey, 6.0);
    irisGrad.addColorStop(0, '#2a180d');
    irisGrad.addColorStop(0.55, '#5e3a1f');
    irisGrad.addColorStop(0.92, '#3d2412');
    irisGrad.addColorStop(1, '#1a0e08');
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.arc(ex, ey, 6.0, 0, Math.PI * 2);
    ctx.fill();

    // Pupil + crisp dual catchlights
    ctx.fillStyle = '#07090e';
    ctx.beginPath();
    ctx.arc(ex, ey, 2.85, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - 2.0, ey - 2.1, 1.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.beginPath();
    ctx.arc(ex + 1.9, ey + 1.8, 0.85, 0, Math.PI * 2);
    ctx.fill();

    // Crisp upper lid lash line & eyelid crease above
    ctx.strokeStyle = '#191412';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.ellipse(ex, ey - 0.8, 15.2, 7.6, 0, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(92, 48, 32, 0.48)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(ex, ey - 4.8, 15.5, 6.2, 0, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();

    // Subtle lower waterline shadow
    ctx.strokeStyle = 'rgba(116, 62, 42, 0.42)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.ellipse(ex, ey + 0.6, 13.8, 7.3, 0, Math.PI * 0.14, Math.PI * 0.86);
    ctx.stroke();

    // Multi-stroke textured eyebrow arch
    ctx.lineCap = 'round';
    for (let s = 0; s < 22; s++) {
      const k = s / 21;
      const bx = ex - 16 * sign + k * 31 * sign;
      const arch = Math.sin(k * Math.PI) * 4.8;
      const by = ey - 14.5 - arch + (hash2(s, dx > 0 ? 411 : 412) - 0.5) * 1.8;
      ctx.strokeStyle = s % 3 === 0 ? 'rgba(42, 30, 24, 0.78)' : '#1c1512';
      ctx.lineWidth = 2.1 - k * 0.6;
      ctx.beginPath();
      ctx.moveTo(bx, by + 1.4);
      ctx.lineTo(bx + sign * 2.8, by - 2.6);
      ctx.stroke();
    }
  });

  // Nose bridge highlight, side shadows & soft nostril wings
  const noseGrad = ctx.createLinearGradient(cx - 12, H * 0.44, cx + 12, H * 0.44);
  noseGrad.addColorStop(0, 'rgba(118, 64, 42, 0.2)');
  noseGrad.addColorStop(0.45, 'rgba(255, 232, 212, 0.28)');
  noseGrad.addColorStop(0.55, 'rgba(255, 236, 218, 0.3)');
  noseGrad.addColorStop(1, 'rgba(118, 64, 42, 0.2)');
  ctx.fillStyle = noseGrad;
  ctx.fillRect(cx - 12, H * 0.45, 24, 54);

  // Subtle nostril shadows under nose tip
  [-8.5, 8.5].forEach((dx) => {
    ctx.fillStyle = 'rgba(72, 34, 24, 0.45)';
    ctx.beginPath();
    ctx.ellipse(cx + dx, H * 0.585, 4.2, 2.3, dx > 0 ? -0.25 : 0.25, 0, Math.PI * 2);
    ctx.fill();
  });

  // Subtle philtrum vertical groove highlight
  ctx.fillStyle = 'rgba(116, 62, 42, 0.16)';
  ctx.fillRect(cx - 3, H * 0.598, 6, 18);
  ctx.fillStyle = 'rgba(255, 228, 208, 0.2)';
  ctx.fillRect(cx - 5.5, H * 0.598, 2, 18);
  ctx.fillRect(cx + 3.5, H * 0.598, 2, 18);

  // Sculpted lips: upper cupid bow + fuller lower lip + natural specular highlight
  const lipGrad = ctx.createLinearGradient(0, H * 0.642, 0, H * 0.672);
  lipGrad.addColorStop(0, '#9e5446');
  lipGrad.addColorStop(0.48, '#b96c5d');
  lipGrad.addColorStop(1, '#a95c4e');
  ctx.fillStyle = lipGrad;
  ctx.beginPath();
  ctx.moveTo(cx - 21, H * 0.654);
  ctx.quadraticCurveTo(cx - 10, H * 0.642, cx, H * 0.649);
  ctx.quadraticCurveTo(cx + 10, H * 0.642, cx + 21, H * 0.654);
  ctx.quadraticCurveTo(cx + 11, H * 0.672, cx, H * 0.672);
  ctx.quadraticCurveTo(cx - 11, H * 0.672, cx - 21, H * 0.654);
  ctx.fill();

  // Lower lip soft sheen
  ctx.fillStyle = 'rgba(255, 214, 204, 0.26)';
  ctx.beginPath();
  ctx.ellipse(cx, H * 0.662, 9.5, 2.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Lip parting crease & soft corner dimples
  ctx.strokeStyle = 'rgba(66, 26, 22, 0.62)';
  ctx.lineWidth = 1.6;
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

