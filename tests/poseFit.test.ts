import { describe, expect, it } from 'vitest';
import {
  buildSubdividedMesh,
  computeAccessoryPlacement,
  computeTorsoQuad,
  POSE_IDX,
} from '../src/engine/poseFit';
import { TET_CATALOG } from '../src/data/tetCatalog';
import type { Landmark3D } from '../src/types/tryon';

function makeBaseLandmarks(): Landmark3D[] {
  const arr: Landmark3D[] = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 0.9,
  }));
  arr[POSE_IDX.NOSE] = { x: 0.5, y: 0.2, z: -0.1, visibility: 0.98 };
  arr[POSE_IDX.LEFT_EYE] = { x: 0.47, y: 0.18, z: -0.09, visibility: 0.98 };
  arr[POSE_IDX.RIGHT_EYE] = { x: 0.53, y: 0.18, z: -0.09, visibility: 0.98 };
  arr[POSE_IDX.LEFT_SHOULDER] = { x: 0.38, y: 0.32, z: 0, visibility: 0.98 };
  arr[POSE_IDX.RIGHT_SHOULDER] = { x: 0.62, y: 0.32, z: 0, visibility: 0.98 };
  arr[POSE_IDX.LEFT_HIP] = { x: 0.42, y: 0.68, z: 0, visibility: 0.95 };
  arr[POSE_IDX.RIGHT_HIP] = { x: 0.58, y: 0.68, z: 0, visibility: 0.95 };
  return arr;
}

describe('poseFit geometry engine', () => {
  const aoDai = TET_CATALOG[0];

  it('computes torso quad with real visible hips', () => {
    const lms = makeBaseLandmarks();
    const res = computeTorsoQuad(lms, 800, 600, false, aoDai.anchors, aoDai.defaultFit);
    expect(res).not.toBeNull();
    expect(res!.virtualHipsUsed).toBe(false);
    expect(res!.quad.topLeft.x).toBeLessThan(res!.quad.topRight.x);
    expect(res!.quad.bottomLeft.y).toBeGreaterThan(res!.quad.topLeft.y);
    expect(res!.shoulderSpanPx).toBeCloseTo(192, 1);
  });

  it('synthesizes virtual hips for close-up desk webcam framing', () => {
    const lms = makeBaseLandmarks();
    lms[POSE_IDX.LEFT_HIP] = { x: 0.42, y: 1.05, z: 0, visibility: 0.1 };
    lms[POSE_IDX.RIGHT_HIP] = { x: 0.58, y: 1.05, z: 0, visibility: 0.1 };

    const res = computeTorsoQuad(lms, 800, 600, true, aoDai.anchors, aoDai.defaultFit);
    expect(res).not.toBeNull();
    expect(res!.virtualHipsUsed).toBe(true);
    const height = res!.quad.bottomLeft.y - res!.quad.topLeft.y;
    expect(height).toBeGreaterThan(220);
  });

  it('applies yaw foreshortening when user turns torso', () => {
    const lms = makeBaseLandmarks();
    lms[POSE_IDX.LEFT_SHOULDER].z = -0.35;
    lms[POSE_IDX.RIGHT_SHOULDER].z = 0.35;
    const res = computeTorsoQuad(lms, 800, 600, false, aoDai.anchors, aoDai.defaultFit);
    expect(res).not.toBeNull();
    expect(Math.abs(res!.yawDeg)).toBeGreaterThan(20);
  });

  it('places eyewear and non la accessories from eye landmarks', () => {
    const lms = makeBaseLandmarks();
    const glasses = computeAccessoryPlacement(lms, 800, 600, false, 'kinh-mat-tet', {
      scaleX: 1,
      scaleY: 1,
      offsetX: 0,
      offsetY: 0,
      rotationDeg: 0,
      opacity: 1,
      curveDepth: 0,
    });
    const hat = computeAccessoryPlacement(lms, 800, 600, false, 'non-la-tet', {
      scaleX: 1,
      scaleY: 1,
      offsetX: 0,
      offsetY: 0,
      rotationDeg: 0,
      opacity: 1,
      curveDepth: 0,
    });
    expect(glasses).not.toBeNull();
    expect(hat).not.toBeNull();
    expect(hat!.center.y).toBeLessThan(glasses!.center.y);
  });

  it('builds valid subdivided triangle mesh grid', () => {
    const lms = makeBaseLandmarks();
    const res = computeTorsoQuad(lms, 800, 600, false, aoDai.anchors, aoDai.defaultFit)!;
    const mesh = buildSubdividedMesh(res.quad, aoDai.anchors, 0.3, 10, 12);
    expect(mesh.positions.length).toBe(11 * 13 * 2);
    expect(mesh.uvs.length).toBe(11 * 13 * 2);
    expect(mesh.indices.length).toBe(10 * 12 * 6);
    // Waist row should narrow slightly for fitted Ao Dai (waistRatio < 1)
    const waistRow = 6 * 11;
    const waistWidth =
      mesh.positions[(waistRow + 10) * 2] - mesh.positions[waistRow * 2];
    const topWidth = mesh.positions[10 * 2] - mesh.positions[0];
    expect(waistWidth).toBeLessThan(topWidth);
  });
});
