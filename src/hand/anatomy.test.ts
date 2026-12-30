import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BONE_COUNT,
  BONE_DEFS,
  FINGER_SPECS,
  handSDF,
  handSDFNormal,
  computeSkinWeights,
  buildHandMeshData,
} from './anatomy';

test('skeleton defines 18 hierarchical bones with stationary forearm root', () => {
  assert.equal(BONE_DEFS.length, BONE_COUNT);
  assert.equal(BONE_DEFS[0].id, 'forearm');
  assert.equal(BONE_DEFS[0].parentIndex, -1);
  for (let i = 1; i < BONE_DEFS.length; i++) {
    assert.ok(BONE_DEFS[i].parentIndex >= 0 && BONE_DEFS[i].parentIndex < i);
  }
});

test('hand SDF is solid inside palm and fingers, empty outside and between fingers', () => {
  // Inside palm core
  assert.ok(handSDF(0, 4.5, 0) < -0.5, 'Palm center should be solidly inside');
  // Inside middle finger mid-shaft
  assert.ok(handSDF(0.65, 14.0, -0.06) < -0.2, 'Middle finger should be solid');
  // Inside thumb
  assert.ok(handSDF(4.7, 6.2, 1.42) < -0.2, 'Thumb should be solid');
  // Well outside above middle fingertip
  assert.ok(handSDF(0.66, 22.0, 0) > 1.0, 'Above fingertip should be empty space');
  // Gap between upper index and middle fingers
  assert.ok(handSDF(1.75, 16.0, 0.05) > 0.1, 'Interdigital gap should remain open');
});

test('analytical SDF normal is unit length and points outward on dorsal palm', () => {
  const n = handSDFNormal(0, 5.0, -1.6);
  const len = Math.hypot(n.x, n.y, n.z);
  assert.ok(Math.abs(len - 1) < 1e-3, `Expected unit normal, got length ${len}`);
  assert.ok(n.z < -0.5, `Dorsal normal should point toward -Z, got ${n.z}`);
});

test('forearm cuff stays pinned 100% to stationary forearm bone and all weights normalize to 1.0', () => {
  const cuff = computeSkinWeights(0, -4.8, 0);
  assert.equal(cuff.indices[0], 0);
  assert.equal(cuff.weights[0], 1);

  const probes: [number, number, number][] = [
    [0, -2.5, 0],
    [0, 5.0, 1.1],
    [5.3, 7.6, 1.5],
    [2.85, 14.5, 0.16],
    [0.66, 17.5, -0.02],
    [-1.56, 14.2, 0.0],
    [-3.55, 13.0, 0.2],
  ];
  for (const [x, y, z] of probes) {
    const sw = computeSkinWeights(x, y, z);
    const sum = sw.weights[0] + sw.weights[1] + sw.weights[2] + sw.weights[3];
    assert.ok(Math.abs(sum - 1) < 1e-4, `Weights at (${x},${y},${z}) summed to ${sum}`);
    for (const idx of sw.indices) {
      assert.ok(idx >= 0 && idx < BONE_COUNT, `Invalid bone index ${idx}`);
    }
  }
});

test('surface nets mesh builder produces manifold-ready indexed geometry with finite attributes', () => {
  const mesh = buildHandMeshData(0.36);
  assert.ok(mesh.vertexCount > 1500, `Expected >1500 verts, got ${mesh.vertexCount}`);
  assert.ok(mesh.triangleCount > 2500, `Expected >2500 tris, got ${mesh.triangleCount}`);
  assert.equal(mesh.positions.length, mesh.vertexCount * 3);
  assert.equal(mesh.normals.length, mesh.vertexCount * 3);
  assert.equal(mesh.skinIndices.length, mesh.vertexCount * 4);
  assert.equal(mesh.skinWeights.length, mesh.vertexCount * 4);
  assert.equal(mesh.zones.length, mesh.vertexCount * 4);
  for (let i = 0; i < mesh.indices.length; i++) {
    assert.ok(mesh.indices[i] < mesh.vertexCount);
  }
  assert.equal(FINGER_SPECS.length, 5);
});
