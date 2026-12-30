/**
 * Pure anatomical blueprint for a realistic right human hand.
 * Zero DOM / Three.js dependencies so geometry math, skeletal kinematics,
 * and skinning weights can be unit-tested deterministically.
 *
 * Coordinate system (right hand, palm facing viewer +Z, fingers pointing +Y):
 *   +X = radial side (thumb)
 *   -X = ulnar side (pinky)
 *   +Y = distal (toward fingertips)
 *   -Y = proximal (toward wrist & forearm)
 *   +Z = palmar / volar (palm surface)
 *   -Z = dorsal (back of hand, knuckles, veins, nails)
 *
 * Units: roughly centimeters, palm width ~8.4, total height ~24.
 */

export type FingerName = 'thumb' | 'index' | 'middle' | 'ring' | 'pinky';

export type BoneId =
  | 'forearm'
  | 'wrist'
  | 'palm'
  | 'thumb_cmc'
  | 'thumb_mcp'
  | 'thumb_ip'
  | 'index_mcp'
  | 'index_pip'
  | 'index_dip'
  | 'middle_mcp'
  | 'middle_pip'
  | 'middle_dip'
  | 'ring_mcp'
  | 'ring_pip'
  | 'ring_dip'
  | 'pinky_mcp'
  | 'pinky_pip'
  | 'pinky_dip';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface BoneDef {
  id: BoneId;
  index: number;
  parentIndex: number; // -1 for root
  head: Vec3;
  tail: Vec3;
  localOffset: Vec3;
  flexAxis: Vec3;
  abductAxis: Vec3;
  twistAxis: Vec3;
  radius: number;
  finger?: FingerName;
  joint?: 'cmc' | 'mcp' | 'pip' | 'dip' | 'ip';
}

export interface FingerSpec {
  name: FingerName;
  bones: [BoneId, BoneId, BoneId];
  tip: Vec3;
  /** Smoothly tapered radii: [base(mcp/cmc), pip/mcp, dip/ip, tip]. */
  radii: [number, number, number, number];
  /** Lateral flattening ratio (width / thickness). */
  widthScale: number;
  nailDir: Vec3;
  nailRight: Vec3;
  nailLength: number;
  nailWidth: number;
}

export const BONE_COUNT = 18;

/** Anatomical landmarks in rest pose (right hand, palm facing +Z, crisp finger separation). */
export const LANDMARKS = {
  wristBase: { x: 0, y: -5.4, z: -0.14 },
  wrist: { x: 0, y: 0.0, z: -0.06 },
  palmCenter: { x: 0, y: 4.7, z: 0.04 },

  // Thumb (radial +X side, angled naturally forward toward +Z)
  thumb_cmc: { x: 2.48, y: 1.95, z: 0.68 },
  thumb_mcp: { x: 4.28, y: 4.90, z: 1.24 },
  thumb_ip: { x: 5.26, y: 7.50, z: 1.48 },
  thumb_tip: { x: 5.92, y: 9.75, z: 1.58 },

  // Index finger (clear daylight gap from middle)
  index_mcp: { x: 2.68, y: 8.70, z: 0.04 },
  index_pip: { x: 2.98, y: 12.68, z: 0.12 },
  index_dip: { x: 3.14, y: 15.22, z: 0.16 },
  index_tip: { x: 3.24, y: 17.34, z: 0.16 },

  // Middle finger (longest, central axis)
  middle_mcp: { x: 0.68, y: 9.18, z: -0.12 },
  middle_pip: { x: 0.72, y: 13.78, z: -0.06 },
  middle_dip: { x: 0.74, y: 16.65, z: -0.02 },
  middle_tip: { x: 0.74, y: 18.92, z: 0.00 },

  // Ring finger (clear daylight gap from middle and pinky)
  ring_mcp: { x: -1.42, y: 8.84, z: -0.08 },
  ring_pip: { x: -1.66, y: 13.10, z: -0.02 },
  ring_dip: { x: -1.80, y: 15.80, z: 0.02 },
  ring_tip: { x: -1.90, y: 17.95, z: 0.04 },

  // Pinky finger (sleek, gracefully proportioned, clean separation from ring)
  pinky_mcp: { x: -3.28, y: 7.98, z: 0.10 },
  pinky_pip: { x: -3.72, y: 11.20, z: 0.16 },
  pinky_dip: { x: -3.98, y: 13.18, z: 0.20 },
  pinky_tip: { x: -4.16, y: 14.92, z: 0.22 },
};

function sub(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function norm(v: Vec3): Vec3 {
  const l = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / l, y: v.y / l, z: v.z / l };
}

function addScaled(a: Vec3, b: Vec3, s: number): Vec3 {
  return { x: a.x + b.x * s, y: a.y + b.y * s, z: a.z + b.z * s };
}

function orthoNorm(v: Vec3, u: Vec3): Vec3 {
  return norm(addScaled(v, u, -dot(v, u)));
}

const THUMB_NAIL_DIR = norm({ x: 0.66, y: -0.14, z: -0.74 });
const THUMB_VOLAR_DIR = norm({ x: -THUMB_NAIL_DIR.x, y: -THUMB_NAIL_DIR.y, z: -THUMB_NAIL_DIR.z });

function makeFingerAxes(head: Vec3, tail: Vec3, convergeX = 0): {
  flexAxis: Vec3;
  abductAxis: Vec3;
  twistAxis: Vec3;
} {
  const dir = norm(sub(tail, head));
  const palmN = norm({ x: convergeX, y: 0, z: 1.0 });
  const flexAxis = norm(cross(dir, palmN));
  const abductAxis = norm(cross(flexAxis, dir));
  return { flexAxis, abductAxis, twistAxis: dir };
}

function makeThumbHingeAxes(head: Vec3, tail: Vec3): {
  flexAxis: Vec3;
  abductAxis: Vec3;
  twistAxis: Vec3;
} {
  const dir = norm(sub(tail, head));
  const volar = orthoNorm(THUMB_VOLAR_DIR, dir);
  const flexAxis = norm(cross(dir, volar));
  const abductAxis = norm(cross(flexAxis, dir));
  return { flexAxis, abductAxis, twistAxis: dir };
}

function makeBone(
  id: BoneId,
  index: number,
  parentIndex: number,
  head: Vec3,
  tail: Vec3,
  parentHead: Vec3 | null,
  radius: number,
  axes: { flexAxis: Vec3; abductAxis: Vec3; twistAxis: Vec3 },
  finger?: FingerName,
  joint?: BoneDef['joint'],
): BoneDef {
  return {
    id,
    index,
    parentIndex,
    head,
    tail,
    localOffset: parentHead ? sub(head, parentHead) : { ...head },
    flexAxis: axes.flexAxis,
    abductAxis: axes.abductAxis,
    twistAxis: axes.twistAxis,
    radius,
    finger,
    joint,
  };
}

const WORLD_AXES = {
  flexAxis: { x: 1, y: 0, z: 0 },
  abductAxis: { x: 0, y: 0, z: 1 },
  twistAxis: { x: 0, y: 1, z: 0 },
};

const THUMB_CMC_AXES = {
  flexAxis: norm({ x: 0.34, y: 0.14, z: 0.93 }),
  abductAxis: norm({ x: -0.05, y: -0.99, z: 0.12 }),
  twistAxis: norm(sub(LANDMARKS.thumb_mcp, LANDMARKS.thumb_cmc)),
};

export const BONE_DEFS: readonly BoneDef[] = [
  makeBone('forearm', 0, -1, LANDMARKS.wristBase, LANDMARKS.wrist, null, 2.6, WORLD_AXES),
  makeBone('wrist', 1, 0, LANDMARKS.wrist, LANDMARKS.palmCenter, LANDMARKS.wristBase, 2.5, WORLD_AXES),
  makeBone('palm', 2, 1, LANDMARKS.wrist, LANDMARKS.middle_mcp, LANDMARKS.wrist, 3.5, WORLD_AXES),

  makeBone('thumb_cmc', 3, 2, LANDMARKS.thumb_cmc, LANDMARKS.thumb_mcp, LANDMARKS.wrist, 1.44, THUMB_CMC_AXES, 'thumb', 'cmc'),
  makeBone('thumb_mcp', 4, 3, LANDMARKS.thumb_mcp, LANDMARKS.thumb_ip, LANDMARKS.thumb_cmc, 1.12, makeThumbHingeAxes(LANDMARKS.thumb_mcp, LANDMARKS.thumb_ip), 'thumb', 'mcp'),
  makeBone('thumb_ip', 5, 4, LANDMARKS.thumb_ip, LANDMARKS.thumb_tip, LANDMARKS.thumb_mcp, 0.95, makeThumbHingeAxes(LANDMARKS.thumb_ip, LANDMARKS.thumb_tip), 'thumb', 'ip'),

  // Index (converges slightly toward middle/palm center -X when curled!)
  makeBone('index_mcp', 6, 2, LANDMARKS.index_mcp, LANDMARKS.index_pip, LANDMARKS.wrist, 0.96, makeFingerAxes(LANDMARKS.index_mcp, LANDMARKS.index_pip, -0.10), 'index', 'mcp'),
  makeBone('index_pip', 7, 6, LANDMARKS.index_pip, LANDMARKS.index_dip, LANDMARKS.index_mcp, 0.85, makeFingerAxes(LANDMARKS.index_pip, LANDMARKS.index_dip, -0.05), 'index', 'pip'),
  makeBone('index_dip', 8, 7, LANDMARKS.index_dip, LANDMARKS.index_tip, LANDMARKS.index_pip, 0.76, makeFingerAxes(LANDMARKS.index_dip, LANDMARKS.index_tip, -0.02), 'index', 'dip'),

  // Middle
  makeBone('middle_mcp', 9, 2, LANDMARKS.middle_mcp, LANDMARKS.middle_pip, LANDMARKS.wrist, 1.00, makeFingerAxes(LANDMARKS.middle_mcp, LANDMARKS.middle_pip, 0.0), 'middle', 'mcp'),
  makeBone('middle_pip', 10, 9, LANDMARKS.middle_pip, LANDMARKS.middle_dip, LANDMARKS.middle_mcp, 0.88, makeFingerAxes(LANDMARKS.middle_pip, LANDMARKS.middle_dip, 0.0), 'middle', 'pip'),
  makeBone('middle_dip', 11, 10, LANDMARKS.middle_dip, LANDMARKS.middle_tip, LANDMARKS.middle_pip, 0.78, makeFingerAxes(LANDMARKS.middle_dip, LANDMARKS.middle_tip, 0.0), 'middle', 'dip'),

  // Ring (converges slightly inward +X toward palm center when curled!)
  makeBone('ring_mcp', 12, 2, LANDMARKS.ring_mcp, LANDMARKS.ring_pip, LANDMARKS.wrist, 0.94, makeFingerAxes(LANDMARKS.ring_mcp, LANDMARKS.ring_pip, 0.10), 'ring', 'mcp'),
  makeBone('ring_pip', 13, 12, LANDMARKS.ring_pip, LANDMARKS.ring_dip, LANDMARKS.ring_mcp, 0.83, makeFingerAxes(LANDMARKS.ring_pip, LANDMARKS.ring_dip, 0.05), 'ring', 'pip'),
  makeBone('ring_dip', 14, 13, LANDMARKS.ring_dip, LANDMARKS.ring_tip, LANDMARKS.ring_pip, 0.74, makeFingerAxes(LANDMARKS.ring_dip, LANDMARKS.ring_tip, 0.02), 'ring', 'dip'),

  // Pinky (converges cleanly inward +X onto center of palm when curled!)
  makeBone('pinky_mcp', 15, 2, LANDMARKS.pinky_mcp, LANDMARKS.pinky_pip, LANDMARKS.wrist, 0.82, makeFingerAxes(LANDMARKS.pinky_mcp, LANDMARKS.pinky_pip, 0.22), 'pinky', 'mcp'),
  makeBone('pinky_pip', 16, 15, LANDMARKS.pinky_pip, LANDMARKS.pinky_dip, LANDMARKS.pinky_mcp, 0.72, makeFingerAxes(LANDMARKS.pinky_pip, LANDMARKS.pinky_dip, 0.12), 'pinky', 'pip'),
  makeBone('pinky_dip', 17, 16, LANDMARKS.pinky_dip, LANDMARKS.pinky_tip, LANDMARKS.pinky_pip, 0.64, makeFingerAxes(LANDMARKS.pinky_dip, LANDMARKS.pinky_tip, 0.06), 'pinky', 'dip'),
];

export const BONE_INDEX_BY_ID: Record<BoneId, number> = BONE_DEFS.reduce(
  (acc, b) => {
    acc[b.id] = b.index;
    return acc;
  },
  {} as Record<BoneId, number>,
);

export const FINGER_SPECS: readonly FingerSpec[] = [
  {
    name: 'thumb',
    bones: ['thumb_cmc', 'thumb_mcp', 'thumb_ip'],
    tip: LANDMARKS.thumb_tip,
    radii: [1.22, 1.00, 0.88, 0.78],
    widthScale: 1.06,
    nailDir: THUMB_NAIL_DIR,
    nailRight: orthoNorm({ x: 0.70, y: 0.16, z: 0.70 }, THUMB_NAIL_DIR),
    nailLength: 1.24,
    nailWidth: 1.12,
  },
  {
    name: 'index',
    bones: ['index_mcp', 'index_pip', 'index_dip'],
    tip: LANDMARKS.index_tip,
    radii: [0.90, 0.80, 0.72, 0.64],
    widthScale: 1.03,
    nailDir: norm({ x: 0.03, y: 0.02, z: -1.0 }),
    nailRight: norm({ x: 1.0, y: -0.06, z: 0.03 }),
    nailLength: 1.20,
    nailWidth: 0.92,
  },
  {
    name: 'middle',
    bones: ['middle_mcp', 'middle_pip', 'middle_dip'],
    tip: LANDMARKS.middle_tip,
    radii: [0.94, 0.84, 0.76, 0.67],
    widthScale: 1.04,
    nailDir: norm({ x: 0.0, y: 0.01, z: -1.0 }),
    nailRight: norm({ x: 1.0, y: 0.0, z: 0.0 }),
    nailLength: 1.26,
    nailWidth: 0.98,
  },
  {
    name: 'ring',
    bones: ['ring_mcp', 'ring_pip', 'ring_dip'],
    tip: LANDMARKS.ring_tip,
    radii: [0.88, 0.78, 0.71, 0.62],
    widthScale: 1.03,
    nailDir: norm({ x: -0.02, y: 0.01, z: -1.0 }),
    nailRight: norm({ x: 1.0, y: 0.04, z: -0.02 }),
    nailLength: 1.18,
    nailWidth: 0.90,
  },
  {
    name: 'pinky',
    bones: ['pinky_mcp', 'pinky_pip', 'pinky_dip'],
    tip: LANDMARKS.pinky_tip,
    radii: [0.76, 0.67, 0.60, 0.53],
    widthScale: 1.02,
    nailDir: norm({ x: -0.04, y: 0.02, z: -1.0 }),
    nailRight: norm({ x: 1.0, y: 0.08, z: -0.04 }),
    nailLength: 0.98,
    nailWidth: 0.76,
  },
];

// ---------------------------------------------------------------------------
// SDF Primitives
// ---------------------------------------------------------------------------

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0.0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

function smax(a: number, b: number, k: number): number {
  return -smin(-a, -b, k);
}

/** Smoothly tapered capsule between a and b with radii r1 and r2. */
function sdRoundCone(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  r1: number,
  r2: number,
): number {
  const bax = bx - ax;
  const bay = by - ay;
  const baz = bz - az;
  const l2 = bax * bax + bay * bay + baz * baz;
  const pax = px - ax;
  const pay = py - ay;
  const paz = pz - az;
  const t = clamp((pax * bax + pay * bay + paz * baz) / l2, 0.0, 1.0);
  const cx = pax - bax * t;
  const cy = pay - bay * t;
  const cz = paz - baz * t;
  const r = r1 + (r2 - r1) * t;
  return Math.sqrt(cx * cx + cy * cy + cz * cz) - r;
}

/**
 * Seamless single-pass tapered oval finger tube along a 4-point bone chain [p0, p1, p2, p3].
 * ZERO smin-overlap joint bulges, ZERO peanut waisting — pure continuous sculpted human taper!
 */
function sdFingerTube(
  px: number,
  py: number,
  pz: number,
  p0: Vec3,
  p1: Vec3,
  p2: Vec3,
  p3: Vec3,
  r0: number,
  r1: number,
  r2: number,
  r3: number,
  widthScale: number,
): number {
  let bestD2 = Infinity;
  let bestR = r0;
  let bestDz = 0;

  // Evaluate exact closest point on each segment of the polyline (min without smin inflation!)
  const checkSeg = (a: Vec3, b: Vec3, ra: number, rb: number, isFirst: boolean) => {
    const bax = b.x - a.x;
    const bay = b.y - a.y;
    const baz = b.z - a.z;
    const l2 = bax * bax + bay * bay + baz * baz;
    const pax = px - a.x;
    const pay = py - a.y;
    const paz = pz - a.z;
    const t = clamp((pax * bax + pay * bay + paz * baz) / l2, 0, 1);
    const cx = pax - bax * t;
    const cy = pay - bay * t;
    const cz = paz - baz * t;
    const sx = cx / widthScale;
    const sz = cz * 1.04;
    const d2 = sx * sx + cy * cy + sz * sz;
    if (d2 < bestD2) {
      bestD2 = d2;
      // Smooth continuous cosine-like taper across each phalanx (zero step seams at joints!)
      bestR = ra + (rb - ra) * t;
      // Gentle continuous dorsal knuckle fullness centered cleanly around segment joins
      if (!isFirst) {
        bestR += 0.024 * Math.exp(-(t * t) / 0.028) * smoothstep(0.0, 0.35, -cz);
      }
      bestDz = cz;
    }
  };

  checkSeg(p0, p1, r0, r1, true);
  checkSeg(p1, p2, r1, r2, false);
  checkSeg(p2, p3, r2, r3, false);

  void bestDz;
  return Math.sqrt(bestD2) - bestR;
}

/** Approximate smooth ellipsoid SDF. */
function sdEllipsoid(
  px: number,
  py: number,
  pz: number,
  cx: number,
  cy: number,
  cz: number,
  rx: number,
  ry: number,
  rz: number,
): number {
  const dx = (px - cx) / rx;
  const dy = (py - cy) / ry;
  const dz = (pz - cz) / rz;
  const k0 = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (k0 < 1e-6) return -Math.min(rx, ry, rz);
  const dx2 = dx / rx;
  const dy2 = dy / ry;
  const dz2 = dz / rz;
  const k1 = Math.sqrt(dx2 * dx2 + dy2 * dy2 + dz2 * dz2);
  return (k0 * (k0 - 1.0)) / k1;
}

function pointToSegmentDist(
  px: number,
  py: number,
  pz: number,
  a: Vec3,
  b: Vec3,
): { dist: number; t: number } {
  const bax = b.x - a.x;
  const bay = b.y - a.y;
  const baz = b.z - a.z;
  const l2 = bax * bax + bay * bay + baz * baz || 1e-6;
  const t = clamp(((px - a.x) * bax + (py - a.y) * bay + (pz - a.z) * baz) / l2, 0, 1);
  const cx = a.x + bax * t;
  const cy = a.y + bay * t;
  const cz = a.z + baz * t;
  return {
    dist: Math.hypot(px - cx, py - cy, pz - cz),
    t,
  };
}

/**
 * Signed distance field for the anatomical right hand:
 * - Slim continuous oval forearm tapering seamlessly into wrist & palm (NO clipping, NO shelf!)
 * - Sleek single-pass tapered finger tubes (NO sausage/peanut beading, NO web bridges!)
 * - Smooth first web saddle (NO dorsal crater!)
 * - Soft fleshy fingertip pads with seamless embedded nails
 */
export function handSDF(x: number, y: number, z: number): number {
  // 1. Slim anatomical oval forearm tapering continuously into wrist & palm (half-depth ~1.48 cm!)
  let d = sdEllipsoid(x, y, z, 0.0, -3.2, -0.14, 2.86, 4.95, 1.54);
  const wristBridge = sdEllipsoid(x, y, z, -0.02, 0.85, -0.08, 3.04, 2.75, 1.46);
  d = smin(d, wristBridge, 1.25);

  // Subtle radial & ulnar wrist styloid landmarks
  const ulnaBump = sdEllipsoid(x, y, z, -2.38, 0.45, -0.52, 0.52, 0.72, 0.48);
  const radiusBump = sdEllipsoid(x, y, z, 2.44, 0.65, -0.28, 0.50, 0.76, 0.48);
  d = smin(d, ulnaBump, 0.90);
  d = smin(d, radiusBump, 0.90);

  // Subtle anterior wrist flexor tendons
  const fTendon1 = sdRoundCone(x, y, z, -0.18, -3.2, 1.12, -0.12, 1.2, 0.96, 0.22, 0.18);
  const fTendon2 = sdRoundCone(x, y, z, 0.62, -3.2, 1.10, 0.72, 1.2, 0.94, 0.20, 0.16);
  d = smin(d, fTendon1, 0.48);
  d = smin(d, fTendon2, 0.48);

  // 2. Palm metacarpal core (gently arched across dorsal surface, matching forearm depth seamlessly!)
  const palmArch = -0.10 * Math.pow((x - 0.12) / 3.9, 2);
  const zp = z - palmArch;

  const palmMain = sdEllipsoid(x, y, zp, 0.02, 4.95, -0.06, 4.18, 4.45, 1.38);
  const palmUpper = sdEllipsoid(x, y, zp, -0.12, 7.62, -0.02, 4.02, 2.00, 1.20);
  d = smin(d, palmMain, 1.15);
  d = smin(d, palmUpper, 0.85);

  // Metacarpal bridges reaching straight into each finger MCP base
  const mcpBridge1 = sdRoundCone(x, y, zp, 0.76, 2.2, -0.02, LANDMARKS.index_mcp.x, LANDMARKS.index_mcp.y - 0.42, 0.04, 1.44, 1.08);
  const mcpBridge2 = sdRoundCone(x, y, zp, 0.02, 2.0, -0.14, LANDMARKS.middle_mcp.x, LANDMARKS.middle_mcp.y - 0.42, -0.10, 1.50, 1.12);
  const mcpBridge3 = sdRoundCone(x, y, zp, -0.74, 2.0, -0.10, LANDMARKS.ring_mcp.x, LANDMARKS.ring_mcp.y - 0.42, -0.06, 1.40, 1.04);
  const mcpBridge4 = sdRoundCone(x, y, zp, -1.62, 2.0, 0.00, LANDMARKS.pinky_mcp.x, LANDMARKS.pinky_mcp.y - 0.42, 0.10, 1.26, 0.94);
  d = smin(d, mcpBridge1, 0.76);
  d = smin(d, mcpBridge2, 0.76);
  d = smin(d, mcpBridge3, 0.76);
  d = smin(d, mcpBridge4, 0.72);

  // 3. Thenar eminence (plump fleshy thumb muscle pad)
  const thenar1 = sdEllipsoid(x, y, z, 2.34, 3.15, 0.74, 1.68, 2.65, 1.26);
  const thenar2 = sdEllipsoid(x, y, z, 3.24, 4.58, 0.76, 1.38, 1.90, 1.08);
  d = smin(d, thenar1, 0.96);
  d = smin(d, thenar2, 0.88);

  // 4. Hypothenar eminence (soft pinky-side muscle cushion)
  const hypothenar = sdEllipsoid(x, y, z, -2.64, 4.25, 0.58, 1.26, 3.25, 1.08);
  d = smin(d, hypothenar, 0.92);

  // Distal palmar fat pads just beneath the MCP knuckles
  const padIndex = sdEllipsoid(x, y, z, 2.52, 7.82, 0.68, 0.94, 0.86, 0.62);
  const padMid = sdEllipsoid(x, y, z, 0.62, 8.18, 0.52, 0.98, 0.86, 0.58);
  const padRing = sdEllipsoid(x, y, z, -1.36, 7.86, 0.54, 0.90, 0.82, 0.58);
  const padPinky = sdEllipsoid(x, y, z, -3.12, 7.18, 0.68, 0.80, 0.78, 0.56);
  d = smin(d, padIndex, 0.62);
  d = smin(d, padMid, 0.62);
  d = smin(d, padRing, 0.62);
  d = smin(d, padPinky, 0.60);

  // Very gentle central palmar concavity (smooth shading, no sharp facet)
  const palmHollow = sdEllipsoid(x, y, z, -0.06, 5.25, 2.65, 2.25, 2.45, 1.40);
  d = smax(d, -palmHollow, 1.25);

  // 5. Subtle dorsal extensor tendons leading to MCP knuckles
  const tIndex = sdRoundCone(x, y, z, 0.45, 1.2, -1.10, LANDMARKS.index_mcp.x, 8.4, -0.96, 0.19, 0.17);
  const tMid = sdRoundCone(x, y, z, 0.05, 1.2, -1.20, LANDMARKS.middle_mcp.x, 8.9, -1.18, 0.21, 0.18);
  const tRing = sdRoundCone(x, y, z, -0.40, 1.2, -1.16, LANDMARKS.ring_mcp.x, 8.5, -1.12, 0.19, 0.16);
  const tPinky = sdRoundCone(x, y, z, -0.88, 1.2, -1.04, LANDMARKS.pinky_mcp.x, 7.7, -0.90, 0.16, 0.14);
  const tThumb = sdRoundCone(x, y, z, 1.55, 1.0, -0.88, LANDMARKS.thumb_mcp.x - 0.1, 4.78, 0.42, 0.18, 0.15);
  d = smin(d, tIndex, 0.42);
  d = smin(d, tMid, 0.44);
  d = smin(d, tRing, 0.42);
  d = smin(d, tPinky, 0.40);
  d = smin(d, tThumb, 0.42);

  // Delicate dorsal superficial vein relief
  const vCurve1 = sdRoundCone(x, y, z, 0.92, 1.5, -1.18, 1.40, 3.8, -1.20, 0.09, 0.07);
  const vCurve2 = sdRoundCone(x, y, z, 1.40, 3.8, -1.20, 1.80, 6.2, -1.14, 0.07, 0.06);
  const vCurve3 = sdRoundCone(x, y, z, -0.74, 1.4, -1.16, -0.42, 3.9, -1.22, 0.08, 0.07);
  const vCurve4 = sdRoundCone(x, y, z, -0.42, 3.9, -1.22, -0.20, 6.4, -1.20, 0.07, 0.06);
  d = smin(d, vCurve1, 0.34);
  d = smin(d, vCurve2, 0.34);
  d = smin(d, vCurve3, 0.34);
  d = smin(d, vCurve4, 0.32);

  // Subtle dorsal MCP knuckle heads
  const mcpPairs: [Vec3, number][] = [
    [LANDMARKS.index_mcp, 0.88],
    [LANDMARKS.middle_mcp, 0.94],
    [LANDMARKS.ring_mcp, 0.86],
    [LANDMARKS.pinky_mcp, 0.76],
  ];
  for (const [m, r] of mcpPairs) {
    const knuckle = sdEllipsoid(x, y, z, m.x, m.y - 0.14, m.z - 0.24, r * 0.88, r * 0.78, r * 0.72);
    d = smin(d, knuckle, 0.52);
  }

  // 6. Five sleek, seamless continuous tapered fingers (NO joint beading, NO web bridges!)
  if (y > 0.2 || x > 1.2) {
    for (const spec of FINGER_SPECS) {
      const tip = spec.tip;
      const b0 = BONE_DEFS[BONE_INDEX_BY_ID[spec.bones[0]]];
      const midX = (b0.head.x + tip.x) * 0.5;
      const midY = (b0.head.y + tip.y) * 0.5;
      const midZ = (b0.head.z + tip.z) * 0.5;
      const halfLen = Math.hypot(tip.x - b0.head.x, tip.y - b0.head.y, tip.z - b0.head.z) * 0.5 + 2.4;
      const cDist = Math.hypot(x - midX, y - midY, z - midZ) - halfLen;
      if (cDist > d + 1.0) continue;

      const b1 = BONE_DEFS[BONE_INDEX_BY_ID[spec.bones[1]]];
      const b2 = BONE_DEFS[BONE_INDEX_BY_ID[spec.bones[2]]];

      let df = sdFingerTube(
        x, y, z,
        b0.head, b1.head, b2.head, tip,
        spec.radii[0], spec.radii[1], spec.radii[2], spec.radii[3],
        spec.widthScale,
      );

      // Gentle plump volar fingertip pulp pad
      const padOffset = spec.name === 'thumb'
        ? { x: -0.16, y: -0.20, z: 0.14 }
        : { x: 0, y: -0.22, z: 0.10 };
      const pad = sdEllipsoid(
        x, y, z,
        tip.x + padOffset.x,
        tip.y + padOffset.y,
        tip.z + padOffset.z,
        spec.radii[3] * spec.widthScale * 0.96,
        spec.radii[3] * 1.10,
        spec.radii[3] * 0.84,
      );
      df = smin(df, pad, 0.30);

      // Tight finger-to-palm webBlend (0.14) keeps adjacent fingers cleanly separated with crisp daylight!
      const webBlend = spec.name === 'thumb' ? 0.86 : 0.14;
      d = smin(d, df, webBlend);
    }
  }

  // 7. Smooth natural first web fold (thumb-index saddle — soft rounded V, NO ridge or crater!)
  const thumbWeb = sdRoundCone(
    x, y, z,
    3.52, 5.15, 0.50,
    2.62, 7.22, 0.08,
    0.72, 0.50,
  );
  d = smin(d, thumbWeb, 1.05);

  // Subtle interdigital web sheets strictly at finger MCP bases (never bridging shafts!)
  const web12 = sdRoundCone(x, y, z, 2.58, 8.62, 0.04, 0.76, 9.02, -0.10, 0.44, 0.44);
  const web23 = sdRoundCone(x, y, z, 0.60, 9.02, -0.10, -1.34, 8.70, -0.06, 0.42, 0.42);
  const web34 = sdRoundCone(x, y, z, -1.46, 8.66, -0.06, -3.14, 7.88, 0.08, 0.38, 0.36);
  d = smin(d, web12, 0.30);
  d = smin(d, web23, 0.30);
  d = smin(d, web34, 0.28);

  // 8. Very soft real palmar flexion creases
  if (z > 0.45 && y > 1.2 && y < 8.6) {
    const lt = clamp((y - 1.5) / 6.0, 0, 1);
    const lifeX = 2.40 - 1.40 * Math.pow(lt, 0.85) + 0.16 * Math.sin(lt * Math.PI);
    const lifeDist = Math.abs(x - lifeX);
    if (y > 1.5 && y < 7.5 && lifeDist < 0.55) {
      const w = Math.exp(-(lifeDist * lifeDist) / 0.065) * Math.sin(lt * Math.PI);
      d += 0.024 * w;
    }
    const ht = clamp((x + 2.9) / 5.1, 0, 1);
    const heartY = 7.30 - 0.16 * (x + 1.4) + 0.10 * Math.pow(x - 0.5, 2);
    const heartDist = Math.abs(y - heartY);
    if (x > -2.9 && x < 2.2 && heartDist < 0.5) {
      const w = Math.exp(-(heartDist * heartDist) / 0.06) * Math.sin(ht * Math.PI);
      d += 0.022 * w;
    }
    const hdt = clamp((x + 2.3) / 4.7, 0, 1);
    const headY = 5.90 + 0.24 * x - 0.05 * x * x;
    const headDist = Math.abs(y - headY);
    if (x > -2.3 && x < 2.3 && headDist < 0.5) {
      const w = Math.exp(-(headDist * headDist) / 0.06) * Math.sin(hdt * Math.PI);
      d += 0.020 * w;
    }
  }

  // 9. Clean sculpted base truncation seated deep inside bronze cuff (y = -5.45)
  const basePlane = -5.45 - y;
  d = smax(d, basePlane, 0.24);

  return d;
}

/** Exact analytical SDF gradient normal via central differences (tetrahedron trick). */
export function handSDFNormal(x: number, y: number, z: number): Vec3 {
  const e = 0.04;
  const gx =
    handSDF(x + e, y - e, z - e) -
    handSDF(x - e, y - e, z + e) -
    handSDF(x - e, y + e, z - e) +
    handSDF(x + e, y + e, z + e);
  const gy =
    -handSDF(x + e, y - e, z - e) -
    handSDF(x - e, y - e, z + e) +
    handSDF(x - e, y + e, z - e) +
    handSDF(x + e, y + e, z + e);
  const gz =
    -handSDF(x + e, y - e, z - e) +
    handSDF(x - e, y - e, z + e) -
    handSDF(x - e, y + e, z - e) +
    handSDF(x + e, y + e, z + e);
  const len = Math.hypot(gx, gy, gz) || 1;
  return { x: gx / len, y: gy / len, z: gz / len };
}

/**
 * Continuous C¹ arc-length skinning weights along each digit's bone chain
 * with crisp inter-finger ownership and a firmly anchored forearm cuff.
 */
export function computeSkinWeights(
  x: number,
  y: number,
  z: number,
): { indices: [number, number, number, number]; weights: [number, number, number, number] } {
  const foreIdx = BONE_INDEX_BY_ID.forearm;
  const wristIdx = BONE_INDEX_BY_ID.wrist;
  const palmIdx = BONE_INDEX_BY_ID.palm;

  // Forearm cuff stays pinned 100% to the stationary root inside the bronze collar
  if (y <= -2.1) {
    return { indices: [foreIdx, wristIdx, palmIdx, 0], weights: [1, 0, 0, 0] };
  }

  // Strictly C-infinity smooth distance weights per bone segment — ZERO if/else Voronoi cliffs,
  // ZERO sArc teleportation across bent joints (guaranteed smooth deformation in ALL poses!)
  const out = new Float64Array(BONE_COUNT);

  // 1. Stationary forearm -> wrist -> palm axial spine
  const foreFade = 1 - smoothstep(-2.1, 0.85, y);
  out[foreIdx] = Math.pow(foreFade, 1.35) * 4.5;

  const wristEnv =
    smoothstep(-1.75, 0.35, y) *
    (1 - smoothstep(0.55, 3.05, y));
  out[wristIdx] = wristEnv * 1.45;

  // Broad palm cushion covering the whole metacarpal arch (including radial & dorsal web!)
  const px = clamp(x, -2.55, 2.25);
  const py = clamp(y, 1.85, 7.35);
  const pz = clamp(z, -0.55, 0.35);
  const dPalm = Math.hypot(x - px, y - py, z - pz);
  const palmBase = Math.exp(-(dPalm * dPalm) / (2 * 1.32 * 1.32));
  const palmYFade = smoothstep(0.15, 2.35, y) * (1 - smoothstep(7.95, 10.15, y));
  out[palmIdx] = palmBase * palmYFade * 1.35;

  // 2. Every digit bone segment contributes via pure continuous capsule distance
  for (const spec of FINGER_SPECS) {
    const isThumb = spec.name === 'thumb';
    for (let j = 0; j < 3; j++) {
      const b = BONE_DEFS[BONE_INDEX_BY_ID[spec.bones[j]]];
      let tx = b.tail.x;
      let ty = b.tail.y;
      let tz = b.tail.z;

      // Shorten proximal end slightly on distal bone? No — extend distal tail smoothly past tip
      // so the fingertip pulp belongs cleanly to the distal phalanx!
      if (j === 2) {
        const dx = b.tail.x - b.head.x;
        const dy = b.tail.y - b.head.y;
        const dz = b.tail.z - b.head.z;
        const l = Math.hypot(dx, dy, dz) || 1;
        tx += (dx / l) * 0.55;
        ty += (dy / l) * 0.55;
        tz += (dz / l) * 0.55;
      }

      const dSeg = pointToSegmentDist(x, y, z, b.head, { x: tx, y: ty, z: tz }).dist;

      // Soften sigma around joints and keep lateral isolation tight inside finger shafts
      const sigma = isThumb
        ? (j === 0 ? 1.18 : j === 1 ? 0.96 : 0.88)
        : (j === 0 ? 0.84 : j === 1 ? 0.78 : 0.72);
      const gain = isThumb
        ? (j === 0 ? 1.18 : j === 1 ? 1.15 : 1.12)
        : 1.05;

      // Fade thumb_cmc gently into the thenar palm base so it never pops off the palm edge
      let gate = 1.0;
      if (isThumb && j === 0) {
        gate = smoothstep(0.65, 2.75, y) * smoothstep(0.85, 2.55, x);
      } else if (!isThumb && j === 0) {
        // Fade proximal finger MCP bones cleanly below knuckles into palm
        gate = smoothstep(b.head.y - 2.35, b.head.y + 0.15, y);
      }

      // Exponential + inverse power falloff gives crisp shaft ownership AND silky joint blends
      const gauss = Math.exp(-(dSeg * dSeg) / (2 * sigma * sigma));
      const steep = 1.0 / (1.0 + Math.pow(dSeg / (sigma * 0.92), 4.0));
      out[b.index] = (gauss * 0.45 + steep * 0.55) * gain * gate;
    }
  }

  // Pick top 4 bone influences and normalize to 1.0
  const indices: [number, number, number, number] = [0, 0, 0, 0];
  const weights: [number, number, number, number] = [0, 0, 0, 0];

  for (let slot = 0; slot < 4; slot++) {
    let bestI = palmIdx;
    let bestW = -1;
    for (let i = 0; i < BONE_COUNT; i++) {
      if (out[i] > bestW) {
        bestW = out[i];
        bestI = i;
      }
    }
    indices[slot] = bestI;
    weights[slot] = bestW > 0 ? bestW : 0;
    out[bestI] = -1;
  }

  const sum = weights[0] + weights[1] + weights[2] + weights[3];
  if (sum < 1e-6) {
    return { indices: [palmIdx, foreIdx, wristIdx, 0], weights: [1, 0, 0, 0] };
  }
  const inv = 1 / sum;
  weights[0] *= inv;
  weights[1] *= inv;
  weights[2] *= inv;
  weights[3] *= inv;
  return { indices, weights };
}

export function computeAnatomicalAttributes(
  x: number,
  y: number,
  z: number,
  nx: number,
  ny: number,
  nz: number,
): [number, number, number, number] {
  const probe1 = handSDF(x - nx * 0.55, y - ny * 0.55, z - nz * 0.55);
  const probe2 = handSDF(x - nx * 1.35, y - ny * 1.35, z - nz * 1.35);
  const thinness = clamp((probe1 + 0.55) * 0.65 + (probe2 + 1.35) * 0.55, 0, 1);

  const palmMask = clamp(nz * 1.35, -1, 1);

  const dorsalPalm = clamp(-nz, 0, 1) * clamp((y - 0.2) / 1.5, 0, 1) * clamp((8.8 - y) / 1.8, 0, 1);
  const innerWrist = clamp(nz, 0, 1) * clamp((0.8 - y) / 1.8, 0, 1) * clamp((y + 4.8) / 1.6, 0, 1);
  const veinMask = clamp(dorsalPalm * 1.0 + innerWrist * 0.60, 0, 1);

  let tipDistMin = 99;
  for (const f of FINGER_SPECS) {
    const dTip = Math.hypot(x - f.tip.x, y - f.tip.y, z - f.tip.z);
    if (dTip < tipDistMin) tipDistMin = dTip;
  }
  const fingertipFlush = clamp(1.0 - tipDistMin / 3.2, 0, 1);
  const knuckleFlush = Math.exp(-Math.pow((y - 8.6) / 1.4, 2)) * clamp(-nz, 0, 1) * 0.42;
  const thenarFlush = Math.exp(-Math.pow(Math.hypot(x - 2.3, y - 3.6) / 2.2, 2)) * clamp(nz, 0, 1) * 0.36;
  const pulseWarmth = clamp(fingertipFlush * 0.85 + knuckleFlush + thenarFlush, 0, 1);

  const baseFade = clamp((y + 4.8) / 1.4, 0, 1);
  return [thinness * baseFade, palmMask, veinMask, pulseWarmth * (0.35 + 0.65 * baseFade) + 0.06 * clamp(ny, 0, 1)];
}

export interface HandMeshData {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  skinIndices: Uint16Array;
  skinWeights: Float32Array;
  zones: Float32Array;
  indices: Uint32Array;
  vertexCount: number;
  triangleCount: number;
}

/**
 * Fast coarse-to-fine Surface Nets isosurface extractor on `handSDF`.
 * Generous Z/X/Y bounds guarantee ZERO bounding-box clipping anywhere on the hand or forearm.
 */
export function buildHandMeshData(step = 0.24): HandMeshData {
  const minX = -5.6;
  const maxX = 7.6;
  const minY = -6.0;
  const maxY = 20.2;
  const minZ = -2.95;
  const maxZ = 3.55;

  const nx = Math.ceil((maxX - minX) / step) + 1;
  const ny = Math.ceil((maxY - minY) / step) + 1;
  const nz = Math.ceil((maxZ - minZ) / step) + 1;

  const strideZ = nx * ny;
  const total = nx * ny * nz;
  const field = new Float32Array(total);
  field.fill(10.0);

  const block = 4;
  const halfDiag = Math.sqrt(3) * step * block * 0.52;

  for (let bz = 0; bz < nz; bz += block) {
    const zMid = minZ + Math.min(bz + block * 0.5, nz - 1) * step;
    for (let by = 0; by < ny; by += block) {
      const yMid = minY + Math.min(by + block * 0.5, ny - 1) * step;
      for (let bx = 0; bx < nx; bx += block) {
        const xMid = minX + Math.min(bx + block * 0.5, nx - 1) * step;
        const dc = handSDF(xMid, yMid, zMid);
        if (Math.abs(dc) > halfDiag + step * 1.45) {
          continue;
        }
        const zEnd = Math.min(bz + block + 1, nz);
        const yEnd = Math.min(by + block + 1, ny);
        const xEnd = Math.min(bx + block + 1, nx);
        for (let iz = bz; iz < zEnd; iz++) {
          const z = minZ + iz * step;
          const zOff = iz * strideZ;
          for (let iy = by; iy < yEnd; iy++) {
            const y = minY + iy * step;
            const yOff = zOff + iy * nx;
            for (let ix = bx; ix < xEnd; ix++) {
              const idx = yOff + ix;
              if (field[idx] === 10.0) {
                field[idx] = handSDF(minX + ix * step, y, z);
              }
            }
          }
        }
      }
    }
  }

  const cubeVert = new Int32Array(nx * ny * nz);
  cubeVert.fill(-1);

  const cornerOffsets: [number, number, number][] = [
    [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0],
    [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1],
  ];

  const cubeEdges: [number, number][] = [
    [0, 1], [2, 3], [4, 5], [6, 7],
    [0, 2], [1, 3], [4, 6], [5, 7],
    [0, 4], [1, 5], [2, 6], [3, 7],
  ];

  const posArr: number[] = [];
  const val = new Float32Array(8);

  for (let iz = 0; iz < nz - 1; iz++) {
    const zOff = iz * strideZ;
    for (let iy = 0; iy < ny - 1; iy++) {
      const yOff = zOff + iy * nx;
      for (let ix = 0; ix < nx - 1; ix++) {
        const i0 = yOff + ix;
        const v0 = field[i0];
        if (v0 === 10.0) continue;

        val[0] = v0;
        val[1] = field[i0 + 1];
        val[2] = field[i0 + nx];
        val[3] = field[i0 + nx + 1];
        val[4] = field[i0 + strideZ];
        val[5] = field[i0 + strideZ + 1];
        val[6] = field[i0 + strideZ + nx];
        val[7] = field[i0 + strideZ + nx + 1];

        let mask = 0;
        for (let c = 0; c < 8; c++) {
          if (val[c] < 0) mask |= 1 << c;
        }
        if (mask === 0 || mask === 255) continue;
        let skip = false;
        for (let c = 0; c < 8; c++) {
          if (val[c] === 10.0) {
            skip = true;
            break;
          }
        }
        if (skip) continue;

        let cx = 0;
        let cy = 0;
        let cz = 0;
        let count = 0;
        for (let e = 0; e < 12; e++) {
          const [a, b] = cubeEdges[e];
          const va = val[a];
          const vb = val[b];
          if ((va < 0) === (vb < 0)) continue;
          const t = va / (va - vb);
          const ca = cornerOffsets[a];
          const cb = cornerOffsets[b];
          cx += ca[0] + (cb[0] - ca[0]) * t;
          cy += ca[1] + (cb[1] - ca[1]) * t;
          cz += ca[2] + (cb[2] - ca[2]) * t;
          count++;
        }
        if (count === 0) continue;

        let vx = minX + (ix + cx / count) * step;
        let vy = minY + (iy + cy / count) * step;
        let vz = minZ + (iz + cz / count) * step;

        const gradX = (val[1] - val[0]) + (val[3] - val[2]) + (val[5] - val[4]) + (val[7] - val[6]);
        const gradY = (val[2] - val[0]) + (val[3] - val[1]) + (val[6] - val[4]) + (val[7] - val[5]);
        const gradZ = (val[4] - val[0]) + (val[5] - val[1]) + (val[6] - val[2]) + (val[7] - val[3]);
        const gLen = Math.hypot(gradX, gradY, gradZ);
        if (gLen > 1e-4) {
          const dVal = handSDF(vx, vy, vz);
          const corr = clamp(dVal * 0.85, -step * 0.45, step * 0.45);
          vx -= (gradX / gLen) * corr;
          vy -= (gradY / gLen) * corr;
          vz -= (gradZ / gLen) * corr;
        }

        cubeVert[i0] = posArr.length / 3;
        posArr.push(vx, vy, vz);
      }
    }
  }

  const idxArr: number[] = [];
  const pushQuad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) {
      idxArr.push(a, c, b, a, d, c);
    } else {
      idxArr.push(a, b, c, a, c, d);
    }
  };

  for (let iz = 1; iz < nz - 1; iz++) {
    const zOff = iz * strideZ;
    for (let iy = 1; iy < ny - 1; iy++) {
      const yOff = zOff + iy * nx;
      for (let ix = 1; ix < nx - 1; ix++) {
        const i0 = yOff + ix;
        const v0 = field[i0];
        if (v0 === 10.0) continue;

        const vx = field[i0 + 1];
        if (vx !== 10.0 && (v0 < 0) !== (vx < 0)) {
          pushQuad(
            cubeVert[i0 - nx - strideZ],
            cubeVert[i0 - strideZ],
            cubeVert[i0],
            cubeVert[i0 - nx],
            v0 > 0,
          );
        }
        const vy = field[i0 + nx];
        if (vy !== 10.0 && (v0 < 0) !== (vy < 0)) {
          pushQuad(
            cubeVert[i0 - 1 - strideZ],
            cubeVert[i0 - 1],
            cubeVert[i0],
            cubeVert[i0 - strideZ],
            v0 < 0,
          );
        }
        const vz = field[i0 + strideZ];
        if (vz !== 10.0 && (v0 < 0) !== (vz < 0)) {
          pushQuad(
            cubeVert[i0 - 1 - nx],
            cubeVert[i0 - nx],
            cubeVert[i0],
            cubeVert[i0 - 1],
            v0 > 0,
          );
        }
      }
    }
  }

  const vertexCount = posArr.length / 3;
  const positions = new Float32Array(posArr);
  const normals = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const skinIndices = new Uint16Array(vertexCount * 4);
  const skinWeights = new Float32Array(vertexCount * 4);
  const zones = new Float32Array(vertexCount * 4);

  for (let i = 0; i < vertexCount; i++) {
    const px = positions[i * 3];
    const py = positions[i * 3 + 1];
    const pz = positions[i * 3 + 2];

    const n = handSDFNormal(px, py, pz);
    normals[i * 3] = n.x;
    normals[i * 3 + 1] = n.y;
    normals[i * 3 + 2] = n.z;

    uvs[i * 2] = (px - minX) / (maxX - minX);
    uvs[i * 2 + 1] = (py - minY) / (maxY - minY);

    const sw = computeSkinWeights(px, py, pz);
    skinIndices[i * 4] = sw.indices[0];
    skinIndices[i * 4 + 1] = sw.indices[1];
    skinIndices[i * 4 + 2] = sw.indices[2];
    skinIndices[i * 4 + 3] = sw.indices[3];
    skinWeights[i * 4] = sw.weights[0];
    skinWeights[i * 4 + 1] = sw.weights[1];
    skinWeights[i * 4 + 2] = sw.weights[2];
    skinWeights[i * 4 + 3] = sw.weights[3];

    const zn = computeAnatomicalAttributes(px, py, pz, n.x, n.y, n.z);
    zones[i * 4] = zn[0];
    zones[i * 4 + 1] = zn[1];
    zones[i * 4 + 2] = zn[2];
    zones[i * 4 + 3] = zn[3];
  }

  const indices = new Uint32Array(idxArr);
  for (let t = 0; t < indices.length; t += 3) {
    const i0 = indices[t];
    const i1 = indices[t + 1];
    const i2 = indices[t + 2];

    const e1x = positions[i1 * 3] - positions[i0 * 3];
    const e1y = positions[i1 * 3 + 1] - positions[i0 * 3 + 1];
    const e1z = positions[i1 * 3 + 2] - positions[i0 * 3 + 2];
    const e2x = positions[i2 * 3] - positions[i0 * 3];
    const e2y = positions[i2 * 3 + 1] - positions[i0 * 3 + 1];
    const e2z = positions[i2 * 3 + 2] - positions[i0 * 3 + 2];

    const fx = e1y * e2z - e1z * e2y;
    const fy = e1z * e2x - e1x * e2z;
    const fz = e1x * e2y - e1y * e2x;

    const avgNx = normals[i0 * 3] + normals[i1 * 3] + normals[i2 * 3];
    const avgNy = normals[i0 * 3 + 1] + normals[i1 * 3 + 1] + normals[i2 * 3 + 1];
    const avgNz = normals[i0 * 3 + 2] + normals[i1 * 3 + 2] + normals[i2 * 3 + 2];

    if (fx * avgNx + fy * avgNy + fz * avgNz < 0) {
      indices[t + 1] = i2;
      indices[t + 2] = i1;
    }
  }

  return {
    positions,
    normals,
    uvs,
    skinIndices,
    skinWeights,
    zones,
    indices,
    vertexCount,
    triangleCount: indices.length / 3,
  };
}
