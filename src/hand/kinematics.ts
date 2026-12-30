/**
 * Pure biological animation & skeletal pose kinematics for the living hand.
 * Uses true anatomical joint-space angles:
 *   x = flexion (+ curls toward palmar/volar direction)
 *   y = axial twist / pronation
 *   z = abduction/adduction around bone's anatomical abductAxis
 *
 * Zero DOM / Three.js dependencies so forward kinematics & anatomical ROM
 * can be unit-tested deterministically.
 */

import { BONE_DEFS, FINGER_SPECS, type BoneId, type FingerName, type Vec3 } from './anatomy';

export type GestureId =
  | 'idle'
  | 'open'
  | 'wave'
  | 'fist'
  | 'pinch'
  | 'peace'
  | 'beckon'
  | 'point';

export interface JointAngles {
  /** Flexion/extension around bone.flexAxis (positive curls toward palm/volar pad). */
  x: number;
  /** Axial pronation/supination twist around bone.twistAxis. */
  y: number;
  /** Abduction/adduction around bone.abductAxis. */
  z: number;
}

export type HandPoseMap = Record<BoneId, JointAngles>;

export interface FingerOverrides {
  enabled: boolean;
  thumb: number;
  index: number;
  middle: number;
  ring: number;
  pinky: number;
}

export interface GestureSpec {
  id: GestureId;
  label: string;
  pose: HandPoseMap;
}

const ZERO: JointAngles = { x: 0, y: 0, z: 0 };

function makePose(overrides: Partial<Record<BoneId, Partial<JointAngles>>>): HandPoseMap {
  const out = {} as HandPoseMap;
  for (const b of BONE_DEFS) {
    const o = overrides[b.id];
    out[b.id] = {
      x: o?.x ?? ZERO.x,
      y: o?.y ?? ZERO.y,
      z: o?.z ?? ZERO.z,
    };
  }
  return out;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Clamp any joint angle triple to realistic human range of motion (radians).
 */
export function clampJointROM(boneId: BoneId, a: JointAngles): JointAngles {
  if (boneId === 'forearm') return { x: 0, y: 0, z: 0 };
  if (boneId === 'wrist') {
    return { x: clamp(a.x, -0.7, 0.7), y: clamp(a.y, -0.55, 0.55), z: clamp(a.z, -0.45, 0.45) };
  }
  if (boneId === 'palm') {
    return { x: clamp(a.x, -0.12, 0.16), y: clamp(a.y, -0.06, 0.06), z: clamp(a.z, -0.06, 0.06) };
  }
  if (boneId === 'thumb_cmc') {
    return { x: clamp(a.x, -0.25, 0.78), y: clamp(a.y, -0.20, 0.45), z: clamp(a.z, -0.28, 0.85) };
  }
  if (boneId === 'thumb_mcp') {
    return { x: clamp(a.x, -0.12, 0.92), y: clamp(a.y, -0.08, 0.12), z: clamp(a.z, -0.12, 0.12) };
  }
  if (boneId === 'thumb_ip') {
    return { x: clamp(a.x, -0.15, 1.25), y: 0, z: 0 };
  }
  if (boneId.endsWith('_mcp')) {
    return { x: clamp(a.x, -0.18, 1.42), y: 0, z: clamp(a.z, -0.32, 0.32) };
  }
  if (boneId.endsWith('_pip')) {
    return { x: clamp(a.x, -0.04, 1.56), y: 0, z: 0 };
  }
  // DIP joints
  return { x: clamp(a.x, -0.04, 1.10), y: 0, z: 0 };
}

/**
 * 8 anatomically grounded gesture poses (radians around each bone's true anatomical axes).
 * Note: for ALL 5 digits, positive `x` curls smoothly inward toward the palm / volar pad!
 * For `thumb_cmc`, positive `z` performs palmar opposition (forward +Z out of palm plane),
 * positive `x` sweeps medially across the palm (-X), and positive `y` pronates the thumb pad
 * to face the fingertips.
 */
export const GESTURE_SPECS: readonly GestureSpec[] = [
  {
    id: 'idle',
    label: 'Alive',
    pose: makePose({
      wrist: { x: -0.05, y: -0.12, z: 0.02 },
      palm: { x: 0.02, y: 0.0, z: 0.0 },
      thumb_cmc: { x: 0.14, y: 0.08, z: 0.02 },
      thumb_mcp: { x: 0.12, y: 0.0, z: 0.0 },
      thumb_ip: { x: 0.14, y: 0, z: 0 },
      index_mcp: { x: 0.18, y: 0, z: -0.03 },
      index_pip: { x: 0.24, y: 0, z: 0 },
      index_dip: { x: 0.15, y: 0, z: 0 },
      middle_mcp: { x: 0.26, y: 0, z: 0.0 },
      middle_pip: { x: 0.32, y: 0, z: 0 },
      middle_dip: { x: 0.19, y: 0, z: 0 },
      ring_mcp: { x: 0.34, y: 0, z: 0.02 },
      ring_pip: { x: 0.38, y: 0, z: 0 },
      ring_dip: { x: 0.22, y: 0, z: 0 },
      pinky_mcp: { x: 0.40, y: 0, z: 0.04 },
      pinky_pip: { x: 0.42, y: 0, z: 0 },
      pinky_dip: { x: 0.24, y: 0, z: 0 },
    }),
  },
  {
    id: 'open',
    label: 'Open',
    pose: makePose({
      wrist: { x: -0.06, y: 0.0, z: 0.0 },
      thumb_cmc: { x: -0.10, y: -0.04, z: -0.08 },
      thumb_mcp: { x: -0.02, y: 0, z: 0 },
      thumb_ip: { x: 0.02, y: 0, z: 0 },
      index_mcp: { x: -0.05, y: 0, z: -0.12 },
      index_pip: { x: 0.03, y: 0, z: 0 },
      index_dip: { x: 0.02, y: 0, z: 0 },
      middle_mcp: { x: -0.06, y: 0, z: -0.01 },
      middle_pip: { x: 0.03, y: 0, z: 0 },
      middle_dip: { x: 0.02, y: 0, z: 0 },
      ring_mcp: { x: -0.05, y: 0, z: 0.08 },
      ring_pip: { x: 0.04, y: 0, z: 0 },
      ring_dip: { x: 0.02, y: 0, z: 0 },
      pinky_mcp: { x: -0.03, y: 0, z: 0.16 },
      pinky_pip: { x: 0.05, y: 0, z: 0 },
      pinky_dip: { x: 0.03, y: 0, z: 0 },
    }),
  },
  {
    id: 'wave',
    label: 'Wave',
    pose: makePose({
      wrist: { x: -0.04, y: 0.04, z: 0.06 },
      thumb_cmc: { x: 0.04, y: 0.0, z: -0.02 },
      thumb_mcp: { x: 0.06, y: 0, z: 0 },
      thumb_ip: { x: 0.06, y: 0, z: 0 },
      index_mcp: { x: 0.06, y: 0, z: -0.06 },
      index_pip: { x: 0.08, y: 0, z: 0 },
      index_dip: { x: 0.05, y: 0, z: 0 },
      middle_mcp: { x: 0.07, y: 0, z: -0.01 },
      middle_pip: { x: 0.09, y: 0, z: 0 },
      middle_dip: { x: 0.05, y: 0, z: 0 },
      ring_mcp: { x: 0.08, y: 0, z: 0.05 },
      ring_pip: { x: 0.10, y: 0, z: 0 },
      ring_dip: { x: 0.06, y: 0, z: 0 },
      pinky_mcp: { x: 0.10, y: 0, z: 0.11 },
      pinky_pip: { x: 0.11, y: 0, z: 0 },
      pinky_dip: { x: 0.06, y: 0, z: 0 },
    }),
  },
  {
    id: 'fist',
    label: 'Fist',
    pose: makePose({
      wrist: { x: -0.08, y: -0.14, z: 0.03 },
      thumb_cmc: { x: 0.44, y: 0.22, z: -0.06 },
      thumb_mcp: { x: 0.26, y: 0, z: 0 },
      thumb_ip: { x: 0.30, y: 0, z: 0 },
      index_mcp: { x: 1.32, y: 0, z: 0.0 },
      index_pip: { x: 1.48, y: 0, z: 0 },
      index_dip: { x: 0.92, y: 0, z: 0 },
      middle_mcp: { x: 1.36, y: 0, z: 0.0 },
      middle_pip: { x: 1.50, y: 0, z: 0 },
      middle_dip: { x: 0.94, y: 0, z: 0 },
      ring_mcp: { x: 1.38, y: 0, z: 0.0 },
      ring_pip: { x: 1.50, y: 0, z: 0 },
      ring_dip: { x: 0.94, y: 0, z: 0 },
      pinky_mcp: { x: 1.38, y: 0, z: 0.0 },
      pinky_pip: { x: 1.48, y: 0, z: 0 },
      pinky_dip: { x: 0.94, y: 0, z: 0 },
    }),
  },
  {
    id: 'pinch',
    label: 'Pinch',
    pose: makePose({
      wrist: { x: -0.04, y: -0.26, z: 0.04 },
      thumb_cmc: { x: 0.52, y: 0.22, z: -0.16 },
      thumb_mcp: { x: 0.24, y: 0, z: 0 },
      thumb_ip: { x: 0.24, y: 0, z: 0 },
      index_mcp: { x: 0.72, y: 0, z: -0.02 },
      index_pip: { x: 1.12, y: 0, z: 0 },
      index_dip: { x: 0.72, y: 0, z: 0 },
      middle_mcp: { x: 0.24, y: 0, z: 0.02 },
      middle_pip: { x: 0.30, y: 0, z: 0 },
      middle_dip: { x: 0.18, y: 0, z: 0 },
      ring_mcp: { x: 0.18, y: 0, z: 0.06 },
      ring_pip: { x: 0.24, y: 0, z: 0 },
      ring_dip: { x: 0.14, y: 0, z: 0 },
      pinky_mcp: { x: 0.14, y: 0, z: 0.10 },
      pinky_pip: { x: 0.18, y: 0, z: 0 },
      pinky_dip: { x: 0.10, y: 0, z: 0 },
    }),
  },
  {
    id: 'peace',
    label: 'Peace',
    pose: makePose({
      wrist: { x: -0.02, y: -0.08, z: -0.03 },
      thumb_cmc: { x: 0.46, y: 0.20, z: -0.04 },
      thumb_mcp: { x: 0.32, y: 0, z: 0 },
      thumb_ip: { x: 0.34, y: 0, z: 0 },
      index_mcp: { x: -0.03, y: 0, z: -0.14 },
      index_pip: { x: 0.04, y: 0, z: 0 },
      index_dip: { x: 0.02, y: 0, z: 0 },
      middle_mcp: { x: -0.03, y: 0, z: 0.14 },
      middle_pip: { x: 0.04, y: 0, z: 0 },
      middle_dip: { x: 0.02, y: 0, z: 0 },
      ring_mcp: { x: 1.24, y: 0, z: 0.0 },
      ring_pip: { x: 1.42, y: 0, z: 0 },
      ring_dip: { x: 0.88, y: 0, z: 0 },
      pinky_mcp: { x: 1.28, y: 0, z: 0.0 },
      pinky_pip: { x: 1.44, y: 0, z: 0 },
      pinky_dip: { x: 0.88, y: 0, z: 0 },
    }),
  },
  {
    id: 'beckon',
    label: 'Beckon',
    pose: makePose({
      wrist: { x: 0.06, y: -0.12, z: 0.0 },
      thumb_cmc: { x: 0.16, y: 0.10, z: 0.0 },
      thumb_mcp: { x: 0.14, y: 0, z: 0 },
      thumb_ip: { x: 0.16, y: 0, z: 0 },
      index_mcp: { x: 0.34, y: 0, z: -0.02 },
      index_pip: { x: 0.42, y: 0, z: 0 },
      index_dip: { x: 0.26, y: 0, z: 0 },
      middle_mcp: { x: 0.38, y: 0, z: 0.0 },
      middle_pip: { x: 0.46, y: 0, z: 0 },
      middle_dip: { x: 0.28, y: 0, z: 0 },
      ring_mcp: { x: 0.42, y: 0, z: 0.02 },
      ring_pip: { x: 0.50, y: 0, z: 0 },
      ring_dip: { x: 0.30, y: 0, z: 0 },
      pinky_mcp: { x: 0.46, y: 0, z: 0.04 },
      pinky_pip: { x: 0.52, y: 0, z: 0 },
      pinky_dip: { x: 0.32, y: 0, z: 0 },
    }),
  },
  {
    id: 'point',
    label: 'Point',
    pose: makePose({
      wrist: { x: -0.06, y: -0.20, z: 0.02 },
      thumb_cmc: { x: 0.42, y: 0.18, z: -0.04 },
      thumb_mcp: { x: 0.28, y: 0, z: 0 },
      thumb_ip: { x: 0.30, y: 0, z: 0 },
      index_mcp: { x: -0.04, y: 0, z: -0.02 },
      index_pip: { x: 0.04, y: 0, z: 0 },
      index_dip: { x: 0.02, y: 0, z: 0 },
      middle_mcp: { x: 1.24, y: 0, z: 0.0 },
      middle_pip: { x: 1.42, y: 0, z: 0 },
      middle_dip: { x: 0.88, y: 0, z: 0 },
      ring_mcp: { x: 1.28, y: 0, z: 0.0 },
      ring_pip: { x: 1.44, y: 0, z: 0 },
      ring_dip: { x: 0.90, y: 0, z: 0 },
      pinky_mcp: { x: 1.32, y: 0, z: 0.0 },
      pinky_pip: { x: 1.46, y: 0, z: 0 },
      pinky_dip: { x: 0.90, y: 0, z: 0 },
    }),
  },
];

export const GESTURE_BY_ID: Record<GestureId, GestureSpec> = GESTURE_SPECS.reduce(
  (acc, g) => {
    acc[g.id] = g;
    return acc;
  },
  {} as Record<GestureId, GestureSpec>,
);

/**
 * Realistic double-peak arterial cardiac pulse ("lub-dub") waveform.
 * Returns normalized intensity in [0, 1].
 */
export function sampleCardiacPulse(timeSec: number, bpm = 68): number {
  const safeBpm = Math.max(30, Math.min(180, bpm));
  const period = 60 / safeBpm;
  const phase = (((timeSec % period) + period) % period) / period;

  const lub = Math.exp(-Math.pow((phase - 0.16) / 0.055, 2));
  const dub = 0.48 * Math.exp(-Math.pow((phase - 0.34) / 0.068, 2));
  return Math.max(0, Math.min(1, lub + dub));
}

/**
 * Smooth respiratory cycle returning [-1, 1] (~13 breaths/minute).
 */
export function sampleBreath(timeSec: number): number {
  const cycle = timeSec * 0.22 * Math.PI * 2;
  return Math.sin(cycle) * 0.78 + Math.sin(cycle * 2 - 0.8) * 0.22;
}

/**
 * Frame-rate independent exponential damping.
 */
export function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * Math.max(0, dt)));
}

/**
 * Compute dynamic living target pose for a given gesture, clock time,
 * pointer gaze offset, cardiac pulse, and optional manual finger overrides.
 */
export function evaluateTargetPose(
  gestureId: GestureId,
  timeSec: number,
  pulse: number,
  gazeX: number,
  gazeY: number,
  overrides: FingerOverrides,
): HandPoseMap {
  const base = GESTURE_BY_ID[gestureId].pose;
  const breath = sampleBreath(timeSec);

  const out = {} as HandPoseMap;
  for (const b of BONE_DEFS) {
    out[b.id] = { ...base[b.id] };
  }

  // Forearm stays strictly fixed inside the bronze wrist collar
  out.forearm = { x: 0, y: 0, z: 0 };

  // Subtle living respiratory drift & gaze tracking on wrist pivot (above collar!)
  out.wrist.x += breath * 0.036 + gazeY * 0.16 + pulse * 0.006;
  out.wrist.y += Math.sin(timeSec * 0.42) * 0.045 + gazeX * 0.20;
  out.wrist.z += Math.cos(timeSec * 0.31) * 0.028 - gazeX * 0.10;

  out.palm.x += breath * 0.012 + pulse * 0.003;

  const fingers: FingerName[] = ['thumb', 'index', 'middle', 'ring', 'pinky'];
  fingers.forEach((f, idx) => {
    const ph = idx * 1.17;
    const micro =
      Math.sin(timeSec * (1.1 + idx * 0.14) + ph) * 0.02 +
      Math.sin(timeSec * (2.3 + idx * 0.23) + ph * 1.7) * 0.008 +
      breath * (0.024 + idx * 0.005);

    if (f === 'thumb') {
      out.thumb_cmc.z += micro * 0.5;
      out.thumb_mcp.x += micro * 0.8;
      out.thumb_ip.x += micro * 1.0;
    } else {
      out[`${f}_mcp` as BoneId].x += micro * 0.65;
      out[`${f}_pip` as BoneId].x += micro * 0.95;
      out[`${f}_dip` as BoneId].x += micro * 0.72;
    }
  });

  if (gestureId === 'wave') {
    const w = Math.sin(timeSec * 3.1);
    out.wrist.z += w * 0.24;
    out.wrist.y += Math.sin(timeSec * 1.55) * 0.08;
    fingers.forEach((f, i) => {
      if (f === 'thumb') return;
      const lag = Math.sin(timeSec * 3.1 - i * 0.38) * 0.08;
      out[`${f}_mcp` as BoneId].z += lag * 0.45;
      out[`${f}_pip` as BoneId].x += Math.max(0, lag) * 0.58;
    });
  } else if (gestureId === 'beckon') {
    const seq = ['index', 'middle', 'ring', 'pinky'] as const;
    seq.forEach((f, i) => {
      const wave = 0.5 + 0.5 * Math.sin(timeSec * 2.5 - i * 0.42);
      const curl = Math.pow(wave, 1.35);
      out[`${f}_mcp` as BoneId].x += curl * 0.58;
      out[`${f}_pip` as BoneId].x += curl * 0.86;
      out[`${f}_dip` as BoneId].x += curl * 0.54;
    });
  } else if (gestureId === 'pinch') {
    const squeeze = 0.5 + 0.5 * Math.sin(timeSec * 1.4);
    out.thumb_ip.x += squeeze * 0.05;
    out.index_dip.x += squeeze * 0.05;
  } else if (gestureId === 'point') {
    out.index_mcp.z -= gazeX * 0.08;
    out.index_mcp.x += gazeY * 0.06;
  }

  // Optional user manual curl overrides (true anatomical flexion arc!)
  if (overrides.enabled) {
    const applyCurl = (f: FingerName, curl: number) => {
      const c = clamp(curl, 0, 1);
      if (f === 'thumb') {
        // Real human thumb opposition arc:
        // 0% = relaxed open radial thumb
        // 50% = opposed forward facing index/middle pads
        // 100% = swept smoothly across center of palm toward base of ring/pinky
        out.thumb_cmc = {
          x: -0.08 + c * 0.62, // medial + forward opposition across palm
          y: -0.04 + c * 0.28, // pronation twist
          z: -0.08 + c * 0.06, // stay cleanly in front (+Z) of palm
        };
        out.thumb_mcp = { x: -0.02 + c * 0.34, y: 0, z: 0 };
        out.thumb_ip = { x: 0.0 + c * 0.36, y: 0, z: 0 };
      } else {
        const splayKeep = out[`${f}_mcp` as BoneId].z * (1 - c * 0.92);
        const mcp = -0.05 + c * 1.38;
        const pip = 0.02 + c * 1.48;
        const dip = pip * 0.64;
        out[`${f}_mcp` as BoneId] = { x: mcp, y: 0, z: splayKeep };
        out[`${f}_pip` as BoneId] = { x: pip, y: 0, z: 0 };
        out[`${f}_dip` as BoneId] = { x: dip, y: 0, z: 0 };
      }
    };
    applyCurl('thumb', overrides.thumb);
    applyCurl('index', overrides.index);
    applyCurl('middle', overrides.middle);
    applyCurl('ring', overrides.ring);
    applyCurl('pinky', overrides.pinky);
  }

  for (const b of BONE_DEFS) {
    out[b.id] = clampJointROM(b.id, out[b.id]);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Pure quaternion forward kinematics helper (matches HandScene & unit tests)
// ---------------------------------------------------------------------------

export interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}

function quatFromAxisAngle(axis: Vec3, angle: number): Quat {
  const half = angle * 0.5;
  const s = Math.sin(half);
  return { x: axis.x * s, y: axis.y * s, z: axis.z * s, w: Math.cos(half) };
}

function quatMul(a: Quat, b: Quat): Quat {
  return {
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  };
}

function quatRotateVec(q: Quat, v: Vec3): Vec3 {
  const ix = q.w * v.x + q.y * v.z - q.z * v.y;
  const iy = q.w * v.y + q.z * v.x - q.x * v.z;
  const iz = q.w * v.z + q.x * v.y - q.y * v.x;
  const iw = -q.x * v.x - q.y * v.y - q.z * v.z;
  return {
    x: ix * q.w + iw * -q.x + iy * -q.z - iz * -q.y,
    y: iy * q.w + iw * -q.y + iz * -q.x - ix * -q.z,
    z: iz * q.w + iw * -q.z + ix * -q.y - iy * -q.x,
  };
}

/**
 * Compute world-space fingertip positions for all 5 fingers under `pose`,
 * using the exact same anatomical axis-angle quaternion composition as HandScene.
 */
export function computeFingertipPositions(pose: HandPoseMap): Record<FingerName, Vec3> {
  const worldPos: Vec3[] = new Array(BONE_DEFS.length);
  const worldQuat: Quat[] = new Array(BONE_DEFS.length);

  for (const b of BONE_DEFS) {
    const a = pose[b.id];
    const qFlex = quatFromAxisAngle(b.flexAxis, a.x);
    const qTwist = quatFromAxisAngle(b.twistAxis, a.y);
    const qAbduct = quatFromAxisAngle(b.abductAxis, a.z);
    // Apply abduction + twist + flexion in anatomical rest frame
    const qLocal = quatMul(qAbduct, quatMul(qTwist, qFlex));

    if (b.parentIndex < 0) {
      worldPos[b.index] = { ...b.localOffset };
      worldQuat[b.index] = qLocal;
    } else {
      const pPos = worldPos[b.parentIndex];
      const pQuat = worldQuat[b.parentIndex];
      const rOff = quatRotateVec(pQuat, b.localOffset);
      worldPos[b.index] = { x: pPos.x + rOff.x, y: pPos.y + rOff.y, z: pPos.z + rOff.z };
      worldQuat[b.index] = quatMul(pQuat, qLocal);
    }
  }

  const tips = {} as Record<FingerName, Vec3>;
  for (const spec of FINGER_SPECS) {
    const distalDef = BONE_DEFS.find((b) => b.id === spec.bones[2])!;
    const tipLocal: Vec3 = {
      x: spec.tip.x - distalDef.head.x,
      y: spec.tip.y - distalDef.head.y,
      z: spec.tip.z - distalDef.head.z,
    };
    const rTip = quatRotateVec(worldQuat[distalDef.index], tipLocal);
    const dPos = worldPos[distalDef.index];
    tips[spec.name] = { x: dPos.x + rTip.x, y: dPos.y + rTip.y, z: dPos.z + rTip.z };
  }
  return tips;
}
