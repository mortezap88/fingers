/**
 * Physically based human skin, keratin fingernail, and gallery plinth materials.
 * Extends MeshPhysicalMaterial via onBeforeCompile for seamless triplanar
 * dermal pores, wrapped/backlit subsurface scattering (SSS), branching dorsal
 * and wrist veins, palm/knuckle flush, and live cardiac pulse warmth.
 */

import * as THREE from 'three';
import type { SkinTextureSet } from './skinTextures';

export type SkinToneId = 'porcelain' | 'olive' | 'amber' | 'umber';
export type FinishMode = 'living' | 'translucent' | 'clay';

export interface SkinTonePreset {
  id: SkinToneId;
  label: string;
  swatch: string;
  baseHex: string;
  palmHex: string;
  sssHex: string;
  veinHex: string;
  flushHex: string;
  nailTintHex: string;
  sheenHex: string;
  roughness: number;
  clearcoat: number;
}

export const SKIN_TONES: readonly SkinTonePreset[] = [
  {
    id: 'porcelain',
    label: 'Porcelain',
    swatch: '#d6ae95',
    baseHex: '#cda288',
    palmHex: '#dab39c',
    sssHex: '#c93c28',
    veinHex: '#4f6d7c',
    flushHex: '#b9594f',
    nailTintHex: '#f0dfd5',
    sheenHex: '#e8ccb8',
    roughness: 0.72,
    clearcoat: 0.04,
  },
  {
    id: 'olive',
    label: 'Olive',
    swatch: '#b88561',
    baseHex: '#aa7653',
    palmHex: '#bf9070',
    sssHex: '#b5341f',
    veinHex: '#3c5c60',
    flushHex: '#9d483a',
    nailTintHex: '#e7d0c2',
    sheenHex: '#d5b092',
    roughness: 0.70,
    clearcoat: 0.05,
  },
  {
    id: 'amber',
    label: 'Amber',
    swatch: '#8f5d3b',
    baseHex: '#845334',
    palmHex: '#9e6f4f',
    sssHex: '#9e2b16',
    veinHex: '#364948',
    flushHex: '#7f3728',
    nailTintHex: '#d9bca9',
    sheenHex: '#b88c6b',
    roughness: 0.67,
    clearcoat: 0.06,
  },
  {
    id: 'umber',
    label: 'Umber',
    swatch: '#593422',
    baseHex: '#502e1e',
    palmHex: '#734d37',
    sssHex: '#8a2312',
    veinHex: '#2b3235',
    flushHex: '#63281c',
    nailTintHex: '#c4a28f',
    sheenHex: '#8e654b',
    roughness: 0.62,
    clearcoat: 0.08,
  },
];

export const SKIN_TONE_BY_ID: Record<SkinToneId, SkinTonePreset> = SKIN_TONES.reduce(
  (acc, t) => {
    acc[t.id] = t;
    return acc;
  },
  {} as Record<SkinToneId, SkinTonePreset>,
);

export interface LivingSkinUniforms {
  uTime: { value: number };
  uPulse: { value: number };
  uSssColor: { value: THREE.Color };
  uSssStrength: { value: number };
  uPalmColor: { value: THREE.Color };
  uVeinColor: { value: THREE.Color };
  uVeinStrength: { value: number };
  uFlushColor: { value: THREE.Color };
  uLightDir: { value: THREE.Vector3 };
  uRimDir: { value: THREE.Vector3 };
  uRimColor: { value: THREE.Color };
  uClayMode: { value: number };
  uPoreMap: { value: THREE.Texture };
}

export interface HandMaterialBundle {
  skinMaterial: THREE.MeshPhysicalMaterial;
  nailMaterial: THREE.MeshPhysicalMaterial;
  plinthMaterial: THREE.MeshStandardMaterial;
  collarMaterial: THREE.MeshStandardMaterial;
  shadowMaterial: THREE.MeshBasicMaterial;
  uniforms: LivingSkinUniforms;
  applySkinPreset: (toneId: SkinToneId, finish: FinishMode) => void;
  dispose: () => void;
}

export function createHandMaterials(textures: SkinTextureSet): HandMaterialBundle {
  const initial = SKIN_TONE_BY_ID.olive;

  const uniforms: LivingSkinUniforms = {
    uTime: { value: 0 },
    uPulse: { value: 0 },
    uSssColor: { value: new THREE.Color(initial.sssHex) },
    uSssStrength: { value: 0.52 },
    uPalmColor: { value: new THREE.Color(initial.palmHex) },
    uVeinColor: { value: new THREE.Color(initial.veinHex) },
    uVeinStrength: { value: 0.20 },
    uFlushColor: { value: new THREE.Color(initial.flushHex) },
    uLightDir: { value: new THREE.Vector3(0.55, 0.62, 0.56).normalize() },
    uRimDir: { value: new THREE.Vector3(-0.35, 0.35, -0.87).normalize() },
    uRimColor: { value: new THREE.Color('#ffd9c0') },
    uClayMode: { value: 0.0 },
    uPoreMap: { value: textures.poreNormalMap },
  };

  const skinMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(initial.baseHex),
    roughness: initial.roughness,
    metalness: 0.0,
    roughnessMap: textures.roughnessMap,
    sheen: 0.48,
    sheenRoughness: 0.62,
    sheenColor: new THREE.Color(initial.sheenHex),
    clearcoat: initial.clearcoat,
    clearcoatRoughness: 0.48,
    reflectivity: 0.42,
    dithering: true,
  });

  skinMaterial.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);

    // Vertex: pass object-space rest position, normal, and anatomical zone vector
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `
        #include <common>
        attribute vec4 aZone;
        varying vec3 vRestPos;
        varying vec3 vRestNormal;
        varying vec4 vZone;
        varying vec3 vWorldPosCustom;
        `,
      )
      .replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vRestPos = position;
        vRestNormal = normal;
        vZone = aZone;
        `,
      )
      .replace(
        '#include <worldpos_vertex>',
        `
        #include <worldpos_vertex>
        vec4 wpCustom = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          wpCustom = instanceMatrix * wpCustom;
        #endif
        wpCustom = modelMatrix * wpCustom;
        vWorldPosCustom = wpCustom.xyz;
        `,
      );

    // Fragment: procedural triplanar skin pores, veins, palmar tint, creases, SSS, cardiac pulse
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `
        #include <common>
        uniform float uTime;
        uniform float uPulse;
        uniform vec3 uSssColor;
        uniform float uSssStrength;
        uniform vec3 uPalmColor;
        uniform vec3 uVeinColor;
        uniform float uVeinStrength;
        uniform vec3 uFlushColor;
        uniform vec3 uLightDir;
        uniform vec3 uRimDir;
        uniform vec3 uRimColor;
        uniform float uClayMode;
        uniform sampler2D uPoreMap;

        varying vec3 vRestPos;
        varying vec3 vRestNormal;
        varying vec4 vZone;
        varying vec3 vWorldPosCustom;

        float sHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float sNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(sHash(i), sHash(i + vec2(1.0, 0.0)), u.x),
            mix(sHash(i + vec2(0.0, 1.0)), sHash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        // Smooth distance to a 2D line segment for anatomical vein tracing
        float sdSeg2(vec2 p, vec2 a, vec2 b) {
          vec2 pa = p - a, ba = b - a;
          float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
          return length(pa - ba * h);
        }

        // Triplanar normal sample from procedural dermal pore texture
        vec3 sampleTriplanarPore(vec3 p, vec3 n, float scale) {
          vec3 w = abs(n);
          w = pow(w, vec3(3.0));
          w /= (w.x + w.y + w.z + 1e-5);
          vec3 tx = texture2D(uPoreMap, p.yz * scale).xyz * 2.0 - 1.0;
          vec3 ty = texture2D(uPoreMap, p.xz * scale).xyz * 2.0 - 1.0;
          vec3 tz = texture2D(uPoreMap, p.xy * scale).xyz * 2.0 - 1.0;
          return normalize(tx * w.x + ty * w.y + tz * w.z);
        }
        `,
      )
      .replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        float isLiving = 1.0 - uClayMode;

        // Multi-scale organic skin mottling (breaks up CG uniformity!)
        float mottle1 = sNoise(vRestPos.xy * 0.65 + vRestPos.z * 0.45);
        float mottle2 = sNoise(vRestPos.xy * 2.1 - vRestPos.z * 1.1 + 7.3);
        float mottle3 = sNoise(vRestPos.xy * 5.2 + vRestPos.z * 3.4 + 19.1);
        float skinVar = (mottle1 * 0.5 + mottle2 * 0.35 + mottle3 * 0.15) - 0.5;

        // Palmar skin is naturally slightly paler and rosier than dorsal skin
        float palmFactor = smoothstep(-0.15, 0.72, vZone.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, uPalmColor, palmFactor * 0.68 * isLiving);

        // Subtle warm melanin / freckle mottling
        diffuseColor.rgb *= (1.0 + skinVar * 0.095 * isLiving);

        // Rosy capillary warmth over fingertips, knuckles & thenar eminence
        float flushAmt = vZone.w * (0.28 + 0.18 * uPulse) * isLiving;
        diffuseColor.rgb = mix(diffuseColor.rgb, uFlushColor, clamp(flushAmt, 0.0, 0.52));

        // Localized soft knuckle blush pads centered on each individual knuckle (no horizontal stripes!)
        float dorsalSide = smoothstep(0.18, -0.52, vZone.y);
        float k1 = exp(-dot((vRestPos.xy - vec2(2.68, 8.70)) / vec2(0.80, 0.68), (vRestPos.xy - vec2(2.68, 8.70)) / vec2(0.80, 0.68)));
        float k2 = exp(-dot((vRestPos.xy - vec2(0.68, 9.18)) / vec2(0.85, 0.72), (vRestPos.xy - vec2(0.68, 9.18)) / vec2(0.85, 0.72)));
        float k3 = exp(-dot((vRestPos.xy - vec2(-1.42, 8.84)) / vec2(0.80, 0.68), (vRestPos.xy - vec2(-1.42, 8.84)) / vec2(0.80, 0.68)));
        float k4 = exp(-dot((vRestPos.xy - vec2(-3.28, 7.98)) / vec2(0.72, 0.64), (vRestPos.xy - vec2(-3.28, 7.98)) / vec2(0.72, 0.64)));
        float p1 = exp(-dot((vRestPos.xy - vec2(2.98, 12.68)) / vec2(0.64, 0.52), (vRestPos.xy - vec2(2.98, 12.68)) / vec2(0.64, 0.52)));
        float p2 = exp(-dot((vRestPos.xy - vec2(0.72, 13.78)) / vec2(0.68, 0.54), (vRestPos.xy - vec2(0.72, 13.78)) / vec2(0.68, 0.54)));
        float p3 = exp(-dot((vRestPos.xy - vec2(-1.66, 13.10)) / vec2(0.64, 0.52), (vRestPos.xy - vec2(-1.66, 13.10)) / vec2(0.64, 0.52)));
        float p4 = exp(-dot((vRestPos.xy - vec2(-3.72, 11.20)) / vec2(0.56, 0.44), (vRestPos.xy - vec2(-3.72, 11.20)) / vec2(0.56, 0.44)));
        float knuckleWarmth = clamp((k1 + k2 + k3 + k4) * 0.46 + (p1 + p2 + p3 + p4) * 0.34, 0.0, 1.0) * dorsalSide;
        diffuseColor.rgb = mix(diffuseColor.rgb, uFlushColor, knuckleWarmth * 0.22 * isLiving);

        // Soft palmar flexion creases + localized volar joint lines
        if (palmFactor > 0.18 && vRestPos.y > -0.2 && vRestPos.y < 17.5) {
          float lt = clamp((vRestPos.y - 1.5) / 6.0, 0.0, 1.0);
          float lx = 2.40 - 1.40 * pow(lt, 0.85) + 0.16 * sin(lt * 3.14159);
          float cLife = exp(-pow((vRestPos.x - lx) / 0.13, 2.0)) * smoothstep(1.5, 2.2, vRestPos.y) * smoothstep(7.5, 6.7, vRestPos.y);
          float ht = clamp((vRestPos.x + 2.9) / 5.1, 0.0, 1.0);
          float hy = 7.30 - 0.16 * (vRestPos.x + 1.4) + 0.10 * pow(vRestPos.x - 0.5, 2.0);
          float cHeart = exp(-pow((vRestPos.y - hy) / 0.12, 2.0)) * smoothstep(-2.9, -2.0, vRestPos.x) * smoothstep(2.2, 1.5, vRestPos.x);
          float hdt = clamp((vRestPos.x + 2.3) / 4.7, 0.0, 1.0);
          float hdy = 5.90 + 0.24 * vRestPos.x - 0.05 * vRestPos.x * vRestPos.x;
          float cHead = exp(-pow((vRestPos.y - hdy) / 0.12, 2.0)) * smoothstep(-2.3, -1.5, vRestPos.x) * smoothstep(2.3, 1.6, vRestPos.x);
          float wristC = exp(-pow((vRestPos.y - 0.42) / 0.11, 2.0)) * 0.24 + exp(-pow((vRestPos.y + 0.15) / 0.11, 2.0)) * 0.18;
          // Localized volar finger joint creases (centered strictly on each digit's PIP & DIP)
          float fIdx = (exp(-pow((vRestPos.y - 12.68) / 0.09, 2.0)) + exp(-pow((vRestPos.y - 15.22) / 0.08, 2.0))) * exp(-pow((vRestPos.x - 3.04) / 0.66, 2.0));
          float fMid = (exp(-pow((vRestPos.y - 13.78) / 0.09, 2.0)) + exp(-pow((vRestPos.y - 16.65) / 0.08, 2.0))) * exp(-pow((vRestPos.x - 0.72) / 0.70, 2.0));
          float fRng = (exp(-pow((vRestPos.y - 13.10) / 0.09, 2.0)) + exp(-pow((vRestPos.y - 15.80) / 0.08, 2.0))) * exp(-pow((vRestPos.x + 1.72) / 0.66, 2.0));
          float fPnk = (exp(-pow((vRestPos.y - 11.20) / 0.08, 2.0)) + exp(-pow((vRestPos.y - 13.18) / 0.08, 2.0))) * exp(-pow((vRestPos.x + 3.82) / 0.56, 2.0));
          float fCrease = (fIdx + fMid + fRng + fPnk) * 0.34;
          float creases = clamp(cLife + cHeart + cHead + wristC + fCrease, 0.0, 1.0) * palmFactor;
          diffuseColor.rgb = mix(diffuseColor.rgb, uFlushColor * 0.64, creases * 0.24 * isLiving);
        }

        // Organic sinuous subcutaneous veins (softly faded, never sharp drawn lines)
        float veinArea = vZone.z;
        if (veinArea > 0.05 && isLiving > 0.01) {
          float w1 = (sNoise(vRestPos.xy * 0.95 + 1.3) - 0.5) * 0.72;
          float w2 = (sNoise(vRestPos.xy * 2.25 + 6.7) - 0.5) * 0.28;
          vec2 vp = vRestPos.xy + vec2(w1 + w2, w2 * 0.45);
          float dVein = 99.0;
          float endFade = 0.0;
          if (vZone.y < -0.1) {
            // Two soft sinusoidal dorsal metacarpal veins with natural bifurcation
            float vx1 = 1.15 + 0.35 * sin(vp.y * 0.52) + 0.08 * vp.y;
            float vx2 = -0.72 + 0.32 * cos(vp.y * 0.46 + 0.4) + 0.06 * vp.y;
            float vx3 = 0.15 + 0.45 * sin(vp.y * 0.65 - 0.9);
            float d1 = abs(vp.x - vx1);
            float d2 = abs(vp.x - vx2);
            float d3 = abs(vp.x - vx3) + smoothstep(5.4, 3.2, vRestPos.y) * 0.9;
            dVein = min(min(d1, d2), d3);
            endFade = smoothstep(-0.2, 1.8, vRestPos.y) * smoothstep(7.9, 5.4, vRestPos.y) * smoothstep(-0.05, -0.58, vZone.y);
          } else if (vZone.y > 0.15 && vRestPos.y < 1.0) {
            // Subtle inner-wrist antebrachial veins
            float wx1 = 0.35 + 0.22 * sin(vp.y * 0.6);
            float wx2 = -0.78 + 0.20 * cos(vp.y * 0.55);
            dVein = min(abs(vp.x - wx1), abs(vp.x - wx2));
            endFade = smoothstep(-4.8, -3.2, vRestPos.y) * smoothstep(0.9, -0.6, vRestPos.y) * smoothstep(0.2, 0.72, vZone.y);
          }
          float veinSoft = smoothstep(0.28 + uPulse * 0.03, 0.02, dVein);
          float veinStrength = veinSoft * veinArea * endFade * uVeinStrength * (1.0 + uPulse * 0.18) * isLiving;
          diffuseColor.rgb = mix(diffuseColor.rgb, uVeinColor, clamp(veinStrength, 0.0, 0.38));
        }

        // Subtle epidermal micro-variation around dorsal wrist cut
        float baseAO = smoothstep(-5.35, -3.9, vRestPos.y);
        diffuseColor.rgb *= mix(0.66, 1.0, baseAO);
        `,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
        #include <normal_fragment_maps>
        // Seamless triplanar micro-pore & delicate LOCALIZED dorsal knuckle micro-wrinkles
        vec3 poreN = sampleTriplanarPore(vRestPos, normalize(vRestNormal), 0.92);
        vec3 poreFine = sampleTriplanarPore(vRestPos, normalize(vRestNormal), 2.85);
        vec3 combinedPore = (poreN * 0.60 + poreFine * 0.40);
        float dorsalF = smoothstep(0.18, -0.58, vZone.y);
        // Individual oval patches centered strictly over each knuckle — never accordion bands across valleys!
        float wkM = (
          exp(-dot((vRestPos.xy - vec2(2.68, 8.70)) / vec2(0.58, 0.44), (vRestPos.xy - vec2(2.68, 8.70)) / vec2(0.58, 0.44))) +
          exp(-dot((vRestPos.xy - vec2(0.68, 9.18)) / vec2(0.62, 0.48), (vRestPos.xy - vec2(0.68, 9.18)) / vec2(0.62, 0.48))) +
          exp(-dot((vRestPos.xy - vec2(-1.42, 8.84)) / vec2(0.58, 0.44), (vRestPos.xy - vec2(-1.42, 8.84)) / vec2(0.58, 0.44))) +
          exp(-dot((vRestPos.xy - vec2(-3.28, 7.98)) / vec2(0.50, 0.38), (vRestPos.xy - vec2(-3.28, 7.98)) / vec2(0.50, 0.38)))
        ) * 0.50;
        float wkP = (
          exp(-dot((vRestPos.xy - vec2(2.98, 12.68)) / vec2(0.48, 0.36), (vRestPos.xy - vec2(2.98, 12.68)) / vec2(0.48, 0.36))) +
          exp(-dot((vRestPos.xy - vec2(0.72, 13.78)) / vec2(0.52, 0.38), (vRestPos.xy - vec2(0.72, 13.78)) / vec2(0.52, 0.38))) +
          exp(-dot((vRestPos.xy - vec2(-1.66, 13.10)) / vec2(0.48, 0.36), (vRestPos.xy - vec2(-1.66, 13.10)) / vec2(0.48, 0.36))) +
          exp(-dot((vRestPos.xy - vec2(-3.72, 11.20)) / vec2(0.42, 0.32), (vRestPos.xy - vec2(-3.72, 11.20)) / vec2(0.42, 0.32)))
        ) * 0.65;
        float wBand = clamp(wkM + wkP, 0.0, 1.0) * dorsalF;
        float knuckleWrinkle = sin(vRestPos.y * 24.0 + sNoise(vRestPos.xy * 5.0) * 1.8) * wBand * 0.042 * (1.0 - uClayMode);
        float poreAmp = mix(0.16, 0.24, smoothstep(-0.3, 0.7, vZone.y)) * (1.0 - uClayMode * 0.72);
        normal = normalize(normal + vec3(combinedPore.x * poreAmp, combinedPore.y * poreAmp + knuckleWrinkle, 0.0));
        `,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `
        #include <emissivemap_fragment>
        // Real-time wrapped + backlit Subsurface Scattering approximation
        // Illuminates thin interdigital webs, edges, and fingertips warmly!
        vec3 viewN = normalize(normal);
        vec3 viewDir = normalize(vViewPosition);
        vec3 LkeyView = normalize((viewMatrix * vec4(uLightDir, 0.0)).xyz);
        vec3 LrimView = normalize((viewMatrix * vec4(uRimDir, 0.0)).xyz);

        float thinness = clamp(vZone.x, 0.08, 1.0);
        // Forward-transmitted glow when backlit (key & rim lights shine through tissue)
        float backKey = pow(clamp(dot(viewDir, -LkeyView + viewN * 0.35), 0.0, 1.0), 2.4);
        float backRim = pow(clamp(dot(viewDir, -LrimView + viewN * 0.30), 0.0, 1.0), 2.2);
        float fresnel = pow(1.0 - clamp(dot(viewDir, viewN), 0.0, 1.0), 2.8);

        // Wrapped diffuse terminator warmth (light wraps gently past N·L=0 into shadows)
        float ndl = dot(viewN, LkeyView);
        float wrap = smoothstep(-0.45, 0.55, ndl) * (1.0 - smoothstep(0.0, 0.75, ndl));

        float sssTerm = (backRim * 0.95 + backKey * 0.45 + fresnel * 0.34 + wrap * 0.28) * thinness;
        float livingPulseGlow = vZone.w * uPulse * 0.16;
        vec3 sssGlow = uSssColor * (sssTerm * uSssStrength + livingPulseGlow) * (1.0 - uClayMode);
        totalEmissiveRadiance += sssGlow * (0.48 + 0.52 * uRimColor);
        `,
      );
  };

  skinMaterial.customProgramCacheKey = () => 'manus-living-skin-v2';

  // Realistic human keratin fingernails (soft subtle satin sheen, never wet blister plastic!)
  const nailMaterial = new THREE.MeshPhysicalMaterial({
    map: textures.nailColorMap,
    bumpMap: textures.nailBumpMap,
    bumpScale: 0.009,
    color: new THREE.Color(initial.nailTintHex),
    roughness: 0.30,
    metalness: 0.0,
    clearcoat: 0.42,
    clearcoatRoughness: 0.24,
    reflectivity: 0.46,
    sheen: 0.08,
    sheenRoughness: 0.45,
  });

  // Museum gallery plinth & machined wrist collar
  const plinthMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#232024'),
    roughness: 0.78,
    metalness: 0.08,
  });

  const collarMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#473f3a'),
    roughness: 0.34,
    metalness: 0.72,
  });

  const shadowMaterial = new THREE.MeshBasicMaterial({
    map: textures.shadowDiscMap,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });

  const applySkinPreset = (toneId: SkinToneId, finish: FinishMode) => {
    const tone = SKIN_TONE_BY_ID[toneId];
    if (finish === 'clay') {
      skinMaterial.color.set('#d4cec6');
      skinMaterial.roughness = 0.82;
      skinMaterial.clearcoat = 0.0;
      skinMaterial.sheen = 0.12;
      skinMaterial.sheenColor.set('#e5dfd6');
      uniforms.uClayMode.value = 1.0;
      uniforms.uSssStrength.value = 0.0;
      uniforms.uVeinStrength.value = 0.0;

      nailMaterial.color.set('#ddd7ce');
      nailMaterial.map = null;
      nailMaterial.roughness = 0.68;
      nailMaterial.clearcoat = 0.05;
      nailMaterial.needsUpdate = true;
      return;
    }

    skinMaterial.color.set(tone.baseHex);
    skinMaterial.roughness = tone.roughness;
    skinMaterial.clearcoat = tone.clearcoat;
    skinMaterial.sheen = finish === 'translucent' ? 0.62 : 0.48;
    skinMaterial.sheenColor.set(tone.sheenHex);

    uniforms.uClayMode.value = 0.0;
    uniforms.uPalmColor.value.set(tone.palmHex);
    uniforms.uSssColor.value.set(tone.sssHex);
    uniforms.uVeinColor.value.set(tone.veinHex);
    uniforms.uFlushColor.value.set(tone.flushHex);

    if (finish === 'translucent') {
      uniforms.uSssStrength.value = 1.15;
      uniforms.uVeinStrength.value = 0.62;
    } else {
      uniforms.uSssStrength.value = 0.48;
      uniforms.uVeinStrength.value = 0.20;
    }

    nailMaterial.map = textures.nailColorMap;
    nailMaterial.color.set(tone.nailTintHex);
    nailMaterial.roughness = 0.30;
    nailMaterial.clearcoat = 0.42;
    nailMaterial.clearcoatRoughness = 0.24;
    nailMaterial.needsUpdate = true;
  };

  return {
    skinMaterial,
    nailMaterial,
    plinthMaterial,
    collarMaterial,
    shadowMaterial,
    uniforms,
    applySkinPreset,
    dispose: () => {
      skinMaterial.dispose();
      nailMaterial.dispose();
      plinthMaterial.dispose();
      collarMaterial.dispose();
      shadowMaterial.dispose();
    },
  };
}
