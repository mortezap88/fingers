/**
 * Zero-404 procedural PBR texture synthesizer for human skin micro-relief,
 * dermal pores, keratin fingernail anatomy (cuticle, lunula, nail bed, free edge),
 * and soft studio contact shadow / cyclorama gradients.
 */

import * as THREE from 'three';

function hash2D(x: number, y: number, seed = 1337): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

/** Tileable smooth value noise on a torus [0, period). */
function tileNoise(x: number, y: number, period: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);

  const x0 = ((xi % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y0 = ((yi % period) + period) % period;
  const y1 = (y0 + 1) % period;

  const a = hash2D(x0, y0, seed);
  const b = hash2D(x1, y0, seed);
  const c = hash2D(x0, y1, seed);
  const d = hash2D(x1, y1, seed);

  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export interface SkinTextureSet {
  /** Tileable micro-pore & fine epidermal crease normal map (linear). */
  poreNormalMap: THREE.DataTexture;
  /** Tileable skin roughness / oil micro-variation map (linear). */
  roughnessMap: THREE.DataTexture;
  /** Detailed keratin fingernail color texture (sRGB). */
  nailColorMap: THREE.CanvasTexture;
  /** Subtle longitudinal keratin striation bump map (linear). */
  nailBumpMap: THREE.CanvasTexture;
  /** Soft radial studio contact shadow disc texture (sRGB). */
  shadowDiscMap: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates a tileable skin dermal pore + fine Voronoi-like skin-cell
 * heightfield converted to tangent-space normal map + roughness variation map.
 */
function buildSkinMaps(size = 256, maxAnisotropy = 4): {
  poreNormalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
} {
  const heights = new Float32Array(size * size);
  const roughData = new Uint8Array(size * size * 4);

  // Fine hexagonal-ish cellular micro-grid + multi-octave noise + pores
  for (let y = 0; y < size; y++) {
    const ny = y / size;
    for (let x = 0; x < size; x++) {
      const nx = x / size;

      // Multi-octave tileable grain (micro-skin folds)
      const n1 = tileNoise(nx * 10, ny * 10, 10, 11);
      const n2 = tileNoise(nx * 22, ny * 22, 22, 37);
      const n3 = tileNoise(nx * 44, ny * 44, 44, 71);
      const grain = n1 * 0.45 + n2 * 0.35 + n3 * 0.20;

      // Crisp criss-crossing micro-sulci (authentic skin triangle lattice!)
      const c1 = Math.abs(Math.sin((nx * 18 + ny * 10 + n1 * 0.85) * Math.PI));
      const c2 = Math.abs(Math.sin((nx * 10 - ny * 19 + n2 * 0.72) * Math.PI));
      const cellLines = Math.min(Math.pow(c1, 0.38), Math.pow(c2, 0.38));

      // Tiny recessed dermal pores
      const poreSeed = tileNoise(nx * 36, ny * 36, 36, 109);
      const pore = poreSeed > 0.79 ? -Math.pow((poreSeed - 0.79) / 0.21, 1.8) * 0.62 : 0;

      heights[y * size + x] = cellLines * 0.62 + grain * 0.38 + pore;

      // Subtle oiliness / dry micro-roughness variation (range ~0.46 to 0.76)
      const rVal = Math.max(0.38, Math.min(0.84, 0.50 + (1 - cellLines) * 0.16 + grain * 0.12 - pore * 0.18));
      const byte = Math.round(rVal * 255);
      const idx = (y * size + x) * 4;
      roughData[idx] = byte;
      roughData[idx + 1] = byte;
      roughData[idx + 2] = byte;
      roughData[idx + 3] = 255;
    }
  }

  // Sobel-style derivative -> tangent-space normal map
  const normalData = new Uint8Array(size * size * 4);
  const strength = 2.6;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      const dx = (heights[y * size + xp] - heights[y * size + xm]) * strength;
      const dy = (heights[yp * size + x] - heights[ym * size + x]) * strength;
      const invLen = 1 / Math.hypot(dx, dy, 1);

      const idx = (y * size + x) * 4;
      normalData[idx] = Math.round(((-dx * invLen) * 0.5 + 0.5) * 255);
      normalData[idx + 1] = Math.round(((-dy * invLen) * 0.5 + 0.5) * 255);
      normalData[idx + 2] = Math.round((invLen * 0.5 + 0.5) * 255);
      normalData[idx + 3] = 255;
    }
  }

  const poreNormalMap = new THREE.DataTexture(normalData, size, size, THREE.RGBAFormat);
  poreNormalMap.wrapS = THREE.RepeatWrapping;
  poreNormalMap.wrapT = THREE.RepeatWrapping;
  poreNormalMap.anisotropy = maxAnisotropy;
  poreNormalMap.generateMipmaps = true;
  poreNormalMap.minFilter = THREE.LinearMipmapLinearFilter;
  poreNormalMap.magFilter = THREE.LinearFilter;
  poreNormalMap.needsUpdate = true;

  const roughnessMap = new THREE.DataTexture(roughData, size, size, THREE.RGBAFormat);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAnisotropy;
  roughnessMap.generateMipmaps = true;
  roughnessMap.minFilter = THREE.LinearMipmapLinearFilter;
  roughnessMap.magFilter = THREE.LinearFilter;
  roughnessMap.needsUpdate = true;

  return { poreNormalMap, roughnessMap };
}

/**
 * Generates realistic, muted, natural keratin fingernail color + subtle striation bump textures.
 * UV v = 0 is cuticle base (canvas bottom), v = 1 is distal free edge (canvas top).
 */
function buildNailMaps(maxAnisotropy = 4): {
  nailColorMap: THREE.CanvasTexture;
  nailBumpMap: THREE.CanvasTexture;
} {
  const w = 256;
  const h = 256;

  const colCanvas = document.createElement('canvas');
  colCanvas.width = w;
  colCanvas.height = h;
  const ctx = colCanvas.getContext('2d')!;

  // Soft natural translucent peach-rose nail bed (neutral so skin tone tint harmonizes it)
  const grad = ctx.createLinearGradient(0, h, 0, 0);
  grad.addColorStop(0.0, '#d8c0b4');   // cuticle transition (blends seamlessly into skin)
  grad.addColorStop(0.14, '#e0c6ba');  // subtle proximal lunula wash
  grad.addColorStop(0.32, '#dbada2');  // healthy soft rose-beige nail bed
  grad.addColorStop(0.76, '#dbaea4');  // mid plate
  grad.addColorStop(0.84, '#e2cfc4');  // soft onychodermal transition
  grad.addColorStop(0.92, '#e8dbd0');  // subtle muted ivory-pink free edge (NOT stark white!)
  grad.addColorStop(1.0, '#e2d2c6');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Delicate, barely-there natural lunula crescent at base
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 1.0, w * 0.30, h * 0.22, 0, Math.PI, Math.PI * 2);
  ctx.closePath();
  const lunGrad = ctx.createRadialGradient(w * 0.5, h * 1.0, 4, w * 0.5, h * 0.94, w * 0.34);
  lunGrad.addColorStop(0, 'rgba(244, 232, 224, 0.42)');
  lunGrad.addColorStop(0.65, 'rgba(238, 220, 210, 0.20)');
  lunGrad.addColorStop(1, 'rgba(220, 185, 175, 0.0)');
  ctx.fillStyle = lunGrad;
  ctx.fill();
  ctx.restore();

  // Gentle lateral shading where nail curves into fleshy side folds (soft warmth, never dark black seam)
  const sideShadow = ctx.createLinearGradient(0, 0, w, 0);
  sideShadow.addColorStop(0.0, 'rgba(155, 108, 96, 0.20)');
  sideShadow.addColorStop(0.16, 'rgba(165, 118, 106, 0.0)');
  sideShadow.addColorStop(0.84, 'rgba(165, 118, 106, 0.0)');
  sideShadow.addColorStop(1.0, 'rgba(155, 108, 96, 0.20)');
  ctx.fillStyle = sideShadow;
  ctx.fillRect(0, 0, w, h);

  // Very subtle soft smile-line transition
  ctx.save();
  ctx.strokeStyle = 'rgba(242, 228, 218, 0.22)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.17);
  ctx.quadraticCurveTo(w * 0.5, h * 0.11, w, h * 0.17);
  ctx.stroke();
  ctx.restore();

  // Very fine longitudinal keratin striations
  for (let i = 0; i < 48; i++) {
    const x = (i / 48) * w + (hash2D(i, 3, 21) - 0.5) * 3;
    const alpha = 0.012 + hash2D(i, 7, 42) * 0.022;
    ctx.strokeStyle = i % 2 === 0 ? `rgba(255,244,238,${alpha})` : `rgba(175,122,110,${alpha})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + (hash2D(i, 11, 9) - 0.5) * 2, h);
    ctx.stroke();
  }

  const nailColorMap = new THREE.CanvasTexture(colCanvas);
  nailColorMap.colorSpace = THREE.SRGBColorSpace;
  nailColorMap.anisotropy = maxAnisotropy;
  nailColorMap.needsUpdate = true;

  // Delicate longitudinal ridge bump map
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 128;
  bumpCanvas.height = 128;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x++) {
    const v = 120 + Math.round((Math.sin(x * 0.65) * 0.5 + hash2D(x, 1, 77) * 0.5) * 16);
    bCtx.fillStyle = `rgb(${v},${v},${v})`;
    bCtx.fillRect(x, 0, 1, 128);
  }
  const nailBumpMap = new THREE.CanvasTexture(bumpCanvas);
  nailBumpMap.anisotropy = maxAnisotropy;
  nailBumpMap.needsUpdate = true;

  return { nailColorMap, nailBumpMap };
}

function buildShadowDisc(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, 'rgba(0, 0, 0, 0.58)');
  grad.addColorStop(0.38, 'rgba(0, 0, 0, 0.28)');
  grad.addColorStop(0.75, 'rgba(0, 0, 0, 0.06)');
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createSkinTextureSet(maxAnisotropy = 4): SkinTextureSet {
  const { poreNormalMap, roughnessMap } = buildSkinMaps(256, maxAnisotropy);
  const { nailColorMap, nailBumpMap } = buildNailMaps(maxAnisotropy);
  const shadowDiscMap = buildShadowDisc();

  return {
    poreNormalMap,
    roughnessMap,
    nailColorMap,
    nailBumpMap,
    shadowDiscMap,
    dispose: () => {
      poreNormalMap.dispose();
      roughnessMap.dispose();
      nailColorMap.dispose();
      nailBumpMap.dispose();
      shadowDiscMap.dispose();
    },
  };
}
