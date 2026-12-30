import test from 'node:test';
import assert from 'node:assert/strict';
import { BONE_DEFS, LANDMARKS, type FingerName } from './anatomy';
import {
  GESTURE_SPECS,
  sampleCardiacPulse,
  sampleBreath,
  evaluateTargetPose,
  computeFingertipPositions,
  damp,
} from './kinematics';

test('cardiac pulse produces bounded periodic lub-dub double peak', () => {
  const bpm = 60;
  const lub = sampleCardiacPulse(0.16, bpm);
  const notch = sampleCardiacPulse(0.25, bpm);
  const dub = sampleCardiacPulse(0.34, bpm);
  const rest = sampleCardiacPulse(0.80, bpm);

  assert.ok(lub > 0.85, `Expected strong lub peak, got ${lub}`);
  assert.ok(dub > 0.35 && dub < lub, `Expected secondary dub peak, got ${dub}`);
  assert.ok(notch < lub, 'Dicrotic notch should dip below systolic peak');
  assert.ok(rest < 0.05, `Diastole rest should stay near zero, got ${rest}`);
  assert.ok(Math.abs(sampleCardiacPulse(0.16, bpm) - sampleCardiacPulse(2.16, bpm)) < 1e-6);
});

test('breath cycle stays bounded in [-1, 1]', () => {
  for (let t = 0; t < 20; t += 0.25) {
    const b = sampleBreath(t);
    assert.ok(b >= -1.01 && b <= 1.01, `Breath out of bounds: ${b}`);
  }
});

test('all gestures supply finite joint angles and lock forearm root to zero', () => {
  assert.equal(GESTURE_SPECS.length, 8);
  for (const g of GESTURE_SPECS) {
    assert.equal(g.pose.forearm.x, 0);
    assert.equal(g.pose.forearm.y, 0);
    assert.equal(g.pose.forearm.z, 0);
    for (const b of BONE_DEFS) {
      const e = g.pose[b.id];
      assert.ok(e, `Gesture ${g.id} missing bone ${b.id}`);
      assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y) && Number.isFinite(e.z));
    }
  }
});

test('curling the thumb opposes it forward (+Z) and medially across the palm (-X), never backward', () => {
  const openPose = evaluateTargetPose('open', 0, 0, 0, 0, {
    enabled: true, thumb: 0, index: 0, middle: 0, ring: 0, pinky: 0,
  });
  const curledPose = evaluateTargetPose('open', 0, 0, 0, 0, {
    enabled: true, thumb: 1, index: 0, middle: 0, ring: 0, pinky: 0,
  });
  const tipOpen = computeFingertipPositions(openPose).thumb;
  const tipCurled = computeFingertipPositions(curledPose).thumb;

  assert.ok(tipCurled.x < tipOpen.x - 3.0, `Thumb should sweep across palm (-X): open=${tipOpen.x.toFixed(2)}, curled=${tipCurled.x.toFixed(2)}`);
  assert.ok(tipCurled.z > tipOpen.z + 1.0, `Thumb should oppose forward (+Z): open=${tipOpen.z.toFixed(2)}, curled=${tipCurled.z.toFixed(2)}`);

  // Should stay cleanly in front of the palm (+Z) and move closer to center of palm
  assert.ok(tipCurled.z > 4.0, `Curled thumb should stay forward of palm (+Z): curledZ=${tipCurled.z.toFixed(2)}`);
  const dOpen = Math.hypot(tipOpen.x - LANDMARKS.palmCenter.x, tipOpen.y - LANDMARKS.palmCenter.y, tipOpen.z - LANDMARKS.palmCenter.z);
  const dCurled = Math.hypot(tipCurled.x - LANDMARKS.palmCenter.x, tipCurled.y - LANDMARKS.palmCenter.y, tipCurled.z - LANDMARKS.palmCenter.z);
  assert.ok(dCurled < dOpen - 1.0, `Curled thumb should approach palm center: dOpen=${dOpen.toFixed(2)}, dCurled=${dCurled.toFixed(2)}`);
});

test('curling each finger flexes its tip strictly palmar (+Z) and downward (-Y) toward the palm', () => {
  const fingers: FingerName[] = ['index', 'middle', 'ring', 'pinky'];
  for (const f of fingers) {
    const open = evaluateTargetPose('open', 0, 0, 0, 0, {
      enabled: true, thumb: 0, index: 0, middle: 0, ring: 0, pinky: 0,
    });
    const curled = evaluateTargetPose('open', 0, 0, 0, 0, {
      enabled: true,
      thumb: 0,
      index: f === 'index' ? 1 : 0,
      middle: f === 'middle' ? 1 : 0,
      ring: f === 'ring' ? 1 : 0,
      pinky: f === 'pinky' ? 1 : 0,
    });
    const t0 = computeFingertipPositions(open)[f];
    const t1 = computeFingertipPositions(curled)[f];
    assert.ok(t1.z > t0.z + 2.0, `${f} should curl forward (+Z): open=${t0.z.toFixed(2)}, curled=${t1.z.toFixed(2)}`);
    assert.ok(t1.y < t0.y - 5.0, `${f} should curl down (-Y): open=${t0.y.toFixed(2)}, curled=${t1.y.toFixed(2)}`);
    if (f === 'pinky') {
      assert.ok(t1.x > t0.x, `pinky should converge inward (+X) toward palm center: open=${t0.x.toFixed(2)}, curled=${t1.x.toFixed(2)}`);
    }
    if (f === 'index') {
      assert.ok(t1.x < t0.x, `index should converge inward (-X) toward palm center: open=${t0.x.toFixed(2)}, curled=${t1.x.toFixed(2)}`);
    }
  }
});

test('damp converges monotonically', () => {
  let v = 0;
  for (let i = 0; i < 60; i++) v = damp(v, 1, 8, 1 / 60);
  assert.ok(Math.abs(v - 1) < 0.01, `Damp should converge close to 1, got ${v}`);
});
