/**
 * Assembles the composite multi-part anatomical 3D hand rig:
 *  - Seamless sculpted SDF SkinnedMesh bound to a 17-bone THREE.Skeleton
 *  - 5 curved keratin fingernail plates parented directly to each distal bone
 *  - Sculpted museum forearm collar & stepped dark plinth grounded on a contact shadow disc
 */

import * as THREE from 'three';
import {
  BONE_DEFS,
  BONE_INDEX_BY_ID,
  FINGER_SPECS,
  buildHandMeshData,
  handSDF,
  handSDFNormal,
  type BoneId,
  type FingerSpec,
} from './anatomy';
import type { HandMaterialBundle } from './materials';

export interface BuiltHandRig {
  root: THREE.Group;
  skinnedMesh: THREE.SkinnedMesh;
  bones: THREE.Bone[];
  bonesById: Record<BoneId, THREE.Bone>;
  plinthGroup: THREE.Group;
  dispose: () => void;
}

/**
 * Generates a solid, closed, softly beveled anatomical fingernail plate
 * whose perimeter skirt embeds cleanly INTO the fingertip flesh so there are
 * ZERO floating gaps, ZERO dark undercut seams, and ZERO paper-thin edges
 * from any orbit angle.
 * UV v = 0 at cuticle, v = 1 at distal muted ivory free edge.
 */
function buildFingernailGeometry(spec: FingerSpec): THREE.BufferGeometry {
  const b2 = BONE_DEFS[BONE_INDEX_BY_ID[spec.bones[2]]];
  const tip = spec.tip;

  const axis = new THREE.Vector3(
    tip.x - b2.head.x,
    tip.y - b2.head.y,
    tip.z - b2.head.z,
  ).normalize();

  const dorsal = new THREE.Vector3(spec.nailDir.x, spec.nailDir.y, spec.nailDir.z).normalize();
  const right = new THREE.Vector3().crossVectors(axis, dorsal).normalize();
  const up = new THREE.Vector3().crossVectors(right, axis).normalize();

  // Anchor nail comfortably centered on the distal phalanx dorsal face
  const center = new THREE.Vector3(
    b2.head.x * 0.44 + tip.x * 0.56,
    b2.head.y * 0.44 + tip.y * 0.56,
    b2.head.z * 0.44 + tip.z * 0.56,
  );

  const cols = 14;
  const rows = 16;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const halfW = spec.nailWidth * 0.47;
  const len = spec.nailLength * 0.92;
  const skirtDepth = 0.24; // plunges invisibly straight into finger flesh

  // Keep a grid of top-surface vertices and matching embedded underside base vertices
  const stride = cols + 1;
  const topVertCount = (rows + 1) * stride;
  const topPts: THREE.Vector3[] = [];
  const basePts: THREE.Vector3[] = [];

  for (let r = 0; r <= rows; r++) {
    const v = r / rows; // 0 = cuticle base, 1 = distal free edge
    // Balanced human squoval nail silhouette (gently tapered base, softly rounded tip)
    let widthProfile = 1.0;
    if (v < 0.28) {
      const t = (0.28 - v) / 0.28;
      widthProfile = 0.72 + 0.28 * Math.sqrt(Math.max(0, 1 - t * t));
    } else if (v > 0.72) {
      const t = (v - 0.72) / 0.28;
      widthProfile = 0.74 + 0.26 * Math.sqrt(Math.max(0, 1 - t * t));
    } else {
      widthProfile = 0.96 + 0.04 * Math.sin(((v - 0.28) / 0.44) * Math.PI);
    }

    const baseAlong = (v - 0.45) * len;

    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const s = (u - 0.5) * 2.0; // -1..1
      const across = s * halfW * widthProfile;

      // Soft smooth arcs on both cuticle and free edge (no sharp points or flat boxes)
      const tipCurve = v > 0.52 ? Math.pow((v - 0.52) / 0.48, 1.5) * (1 - s * s) * (len * 0.14) : 0;
      const cuticleCurve = v < 0.42 ? Math.pow((0.42 - v) / 0.42, 1.5) * (1 - s * s) * (-len * 0.10) : 0;
      const along = baseAlong + tipCurve + cuticleCurve;

      const pBaseX = center.x + axis.x * along + right.x * across;
      const pBaseY = center.y + axis.y * along + right.y * across;
      const pBaseZ = center.z + axis.z * along + right.z * across;

      // Ray-march inward along -up from outside to sit flush on exact SDF finger surface
      let surfH = spec.radii[3] * 1.15;
      for (let step = 0; step < 7; step++) {
        const dVal = handSDF(
          pBaseX + up.x * surfH,
          pBaseY + up.y * surfH,
          pBaseZ + up.z * surfH,
        );
        surfH -= dVal * 0.92;
      }

      // Smooth flush emergence tightly hugged into the curved nail folds:
      // - Cuticle (v=0) and lateral sides (|s|=1) tuck smoothly INTO skin (-0.038)
      // - Mid-plate sits cleanly flush (+0.024)
      // - Distal free edge rises gently (+0.030) with natural low-profile keratin curve
      const cuticleBlend = THREE.MathUtils.smoothstep(v, 0.0, 0.22);
      const sideBlend = 1.0 - Math.pow(Math.abs(s), 2.3);
      const dome = (1 - s * s) * spec.radii[3] * 0.044;
      const longitudinal = Math.sin(v * Math.PI) * 0.015;
      const heightOffset = -0.018 + (0.052 * cuticleBlend * sideBlend) + dome + longitudinal;

      const topH = surfH + heightOffset;
      const topPos = new THREE.Vector3(
        pBaseX + up.x * topH - b2.head.x,
        pBaseY + up.y * topH - b2.head.y,
        pBaseZ + up.z * topH - b2.head.z,
      );
      // Taper hidden skirt slightly inward toward the phalanx axis so walls never flare out
      const botPos = new THREE.Vector3(
        topPos.x - up.x * skirtDepth - right.x * (s * 0.06),
        topPos.y - up.y * skirtDepth - right.y * (s * 0.06),
        topPos.z - up.z * skirtDepth - right.z * (s * 0.06),
      );

      topPts.push(topPos);
      basePts.push(botPos);
      positions.push(topPos.x, topPos.y, topPos.z);
      uvs.push(u, v);
    }
  }

  // Top surface triangles ONLY (computed before adding skirt so top normals stay 100% silky!)
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * stride + c;
      const b = a + 1;
      const d = (r + 1) * stride + c;
      const e = d + 1;
      indices.push(a, d, b, b, d, e);
    }
  }

  const topGeo = new THREE.BufferGeometry();
  topGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  topGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  topGeo.setIndex(indices);
  topGeo.computeVertexNormals();

  // Confirm top normals face outward along `up`; flip winding if inverted
  const topNormalsArr = topGeo.attributes.normal.array as Float32Array;
  let align = 0;
  for (let i = 0; i < topVertCount * 3; i += 3) {
    align += topNormalsArr[i] * up.x + topNormalsArr[i + 1] * up.y + topNormalsArr[i + 2] * up.z;
  }
  const topIdx = topGeo.index!.array as Uint16Array | Uint32Array;
  if (align < 0) {
    for (let i = 0; i < topIdx.length; i += 3) {
      const tmp = topIdx[i + 1];
      topIdx[i + 1] = topIdx[i + 2];
      topIdx[i + 2] = tmp;
    }
    topGeo.index!.needsUpdate = true;
    topGeo.computeVertexNormals();
  }
  const cleanTopNormals = Array.from(topGeo.attributes.normal.array as Float32Array);
  topGeo.dispose();

  // Build decoupled perimeter skirt vertices with their own outward wall normals
  // so they NEVER bend the top nail surface normals into bright side rims or dark cuticle bands!
  const finalPositions = [...positions];
  const finalNormals = [...cleanTopNormals];
  const finalUvs = [...uvs];
  const finalIndices = Array.from(topIdx);

  const pushSkirtVert = (p: THREE.Vector3, n: THREE.Vector3, u: number, v: number): number => {
    const id = finalPositions.length / 3;
    finalPositions.push(p.x, p.y, p.z);
    finalNormals.push(n.x, n.y, n.z);
    finalUvs.push(u, v);
    return id;
  };

  const addDecoupledSkirtQuad = (i0: number, i1: number) => {
    const t0 = topPts[i0];
    const t1 = topPts[i1];
    const b0 = basePts[i0];
    const b1 = basePts[i1];
    const edge = new THREE.Vector3().subVectors(t1, t0);
    const down = new THREE.Vector3().subVectors(b0, t0);
    const nWall = new THREE.Vector3().crossVectors(edge, down).normalize();
    // Ensure wall normal points outward away from nail center
    const midOut = new THREE.Vector3(
      t0.x + t1.x - (center.x - b2.head.x) * 2,
      t0.y + t1.y - (center.y - b2.head.y) * 2,
      t0.z + t1.z - (center.z - b2.head.z) * 2,
    );
    if (nWall.dot(midOut) < 0) nWall.negate();

    const u0 = uvs[i0 * 2];
    const v0 = uvs[i0 * 2 + 1];
    const u1 = uvs[i1 * 2];
    const v1 = uvs[i1 * 2 + 1];

    const vA = pushSkirtVert(t0, nWall, u0, v0);
    const vB = pushSkirtVert(t1, nWall, u1, v1);
    const vC = pushSkirtVert(b0, nWall, u0, v0);
    const vD = pushSkirtVert(b1, nWall, u1, v1);
    finalIndices.push(vA, vB, vC, vB, vD, vC);
  };

  for (let c = 0; c < cols; c++) {
    addDecoupledSkirtQuad(c + 1, c);
    const tr = rows * stride;
    addDecoupledSkirtQuad(tr + c, tr + c + 1);
  }
  for (let r = 0; r < rows; r++) {
    addDecoupledSkirtQuad(r * stride, (r + 1) * stride);
    addDecoupledSkirtQuad((r + 1) * stride + cols, r * stride + cols);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(finalPositions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(finalNormals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(finalUvs, 2));
  geo.setIndex(finalIndices);

  void handSDFNormal;
  return geo;
}

/**
 * Builds the museum wrist cuff collar and stepped cylindrical plinth
 * gripping the stationary forearm root tightly with zero gap.
 */
function buildMuseumPlinth(materials: HandMaterialBundle): {
  group: THREE.Group;
  geometries: THREE.BufferGeometry[];
} {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];

  // Beveled dark bronze-obsidian cuff collar gripping the slim oval forearm snugly at y = -5.45..-4.65
  const collarPoints = [
    new THREE.Vector2(0.0, -5.92),
    new THREE.Vector2(2.68, -5.92),
    new THREE.Vector2(2.86, -5.72),
    new THREE.Vector2(2.88, -4.92),
    new THREE.Vector2(2.74, -4.72),
    new THREE.Vector2(2.44, -4.72),
    new THREE.Vector2(2.34, -5.18),
    new THREE.Vector2(0.0, -5.18),
  ];
  const collarGeo = new THREE.LatheGeometry(collarPoints, 56);
  collarGeo.scale(1.04, 1.0, 0.62); // matches slim oval forearm cross-section tightly
  collarGeo.computeVertexNormals();
  geometries.push(collarGeo);

  const collarMesh = new THREE.Mesh(collarGeo, materials.collarMaterial);
  collarMesh.position.set(0, 0.02, -0.14);
  collarMesh.castShadow = true;
  collarMesh.receiveShadow = true;
  group.add(collarMesh);

  // Subtle recessed dark stem connecting wrist collar to gallery plinth base
  const stemPoints = [
    new THREE.Vector2(0.0, -7.8),
    new THREE.Vector2(1.45, -7.8),
    new THREE.Vector2(1.45, -6.5),
    new THREE.Vector2(2.15, -5.78),
  ];
  const stemGeo = new THREE.LatheGeometry(stemPoints, 40);
  stemGeo.scale(1.02, 1.0, 0.88);
  geometries.push(stemGeo);
  const stemMesh = new THREE.Mesh(stemGeo, materials.plinthMaterial);
  stemMesh.position.set(0, 0, -0.22);
  stemMesh.castShadow = true;
  stemMesh.receiveShadow = true;
  group.add(stemMesh);

  // Wide low gallery pedestal disc
  const plinthPoints = [
    new THREE.Vector2(0.0, -9.1),
    new THREE.Vector2(7.6, -9.1),
    new THREE.Vector2(7.72, -8.92),
    new THREE.Vector2(7.72, -8.05),
    new THREE.Vector2(7.45, -7.82),
    new THREE.Vector2(0.0, -7.82),
  ];
  const plinthGeo = new THREE.LatheGeometry(plinthPoints, 64);
  geometries.push(plinthGeo);
  const plinthMesh = new THREE.Mesh(plinthGeo, materials.plinthMaterial);
  plinthMesh.position.set(0, 0, -0.18);
  plinthMesh.receiveShadow = true;
  plinthMesh.castShadow = true;
  group.add(plinthMesh);

  // Soft accent bevel ring inset at top edge of pedestal
  const ringGeo = new THREE.TorusGeometry(7.22, 0.06, 12, 72);
  ringGeo.rotateX(Math.PI / 2);
  geometries.push(ringGeo);
  const ringMesh = new THREE.Mesh(ringGeo, materials.collarMaterial);
  ringMesh.position.set(0, -7.81, -0.18);
  group.add(ringMesh);

  // Contact shadow disc beneath pedestal (prevents floating void look)
  const shadowGeo = new THREE.PlaneGeometry(24, 24);
  shadowGeo.rotateX(-Math.PI / 2);
  geometries.push(shadowGeo);
  const shadowMesh = new THREE.Mesh(shadowGeo, materials.shadowMaterial);
  shadowMesh.position.set(0, -9.12, -0.18);
  group.add(shadowMesh);

  return { group, geometries };
}

/**
 * Build the complete rigged living hand group with seamless skin, nails, and museum plinth.
 */
export function buildHandRig(materials: HandMaterialBundle, sdfStep = 0.25): BuiltHandRig {
  const disposables: THREE.BufferGeometry[] = [];

  // 1. Generate seamless anatomical hand geometry from SDF
  const meshData = buildHandMeshData(sdfStep);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(meshData.positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(meshData.normals, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(meshData.uvs, 2));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(meshData.skinIndices, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(meshData.skinWeights, 4));
  geometry.setAttribute('aZone', new THREE.BufferAttribute(meshData.zones, 4));
  geometry.setIndex(new THREE.BufferAttribute(meshData.indices, 1));
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  disposables.push(geometry);

  // 2. Construct the 17-bone THREE.Skeleton
  const bones: THREE.Bone[] = [];
  const bonesById = {} as Record<BoneId, THREE.Bone>;
  for (const def of BONE_DEFS) {
    const bone = new THREE.Bone();
    bone.name = def.id;
    bone.position.set(def.localOffset.x, def.localOffset.y, def.localOffset.z);
    bones.push(bone);
    bonesById[def.id] = bone;
    if (def.parentIndex >= 0) {
      bones[def.parentIndex].add(bone);
    }
  }

  const skinnedMesh = new THREE.SkinnedMesh(geometry, materials.skinMaterial);
  skinnedMesh.name = 'LivingHandSkin';
  skinnedMesh.castShadow = true;
  skinnedMesh.receiveShadow = true;
  skinnedMesh.frustumCulled = false;

  const skeleton = new THREE.Skeleton(bones);
  skinnedMesh.add(bones[0]);
  skinnedMesh.bind(skeleton);

  // 3. Attach 5 anatomically fitted glossy keratin fingernails to each distal phalanx bone
  for (const spec of FINGER_SPECS) {
    const distalBone = bonesById[spec.bones[2]];
    const nailGeo = buildFingernailGeometry(spec);
    disposables.push(nailGeo);

    const nailMesh = new THREE.Mesh(nailGeo, materials.nailMaterial);
    nailMesh.name = `Nail_${spec.name}`;
    nailMesh.castShadow = true;
    nailMesh.receiveShadow = true;
    distalBone.add(nailMesh);
  }

  // 4. Museum wrist cuff & pedestal base
  const { group: plinthGroup, geometries: plinthGeos } = buildMuseumPlinth(materials);
  disposables.push(...plinthGeos);

  // Center the entire sculpture vertically so (0, 0, 0) sits near the middle of the hand
  const root = new THREE.Group();
  root.name = 'ManusSculptureRoot';
  root.add(skinnedMesh);
  root.add(plinthGroup);
  // Shift down slightly so palm center is around y = 0
  root.position.set(-0.35, -5.8, 0);

  return {
    root,
    skinnedMesh,
    bones,
    bonesById,
    plinthGroup,
    dispose: () => {
      for (const g of disposables) g.dispose();
      skeleton.dispose();
    },
  };
}
