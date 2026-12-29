import type {
  GarmentAnchors,
  GarmentFitAdjustment,
  Landmark3D,
  MeshGrid,
  PinQuad,
  Point2D,
} from '../types/tryon';

/** MediaPipe PoseLandmark indices */
export const POSE_IDX = {
  NOSE: 0,
  LEFT_EYE: 2,
  RIGHT_EYE: 5,
  LEFT_EAR: 7,
  RIGHT_EAR: 8,
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
} as const;

export interface TorsoFitResult {
  quad: PinQuad;
  virtualHipsUsed: boolean;
  confidence: number;
  yawDeg: number;
  shoulderMid: Point2D;
  hipMid: Point2D;
  shoulderSpanPx: number;
}

export interface AccessoryFitResult {
  center: Point2D;
  widthPx: number;
  angleRad: number;
  confidence: number;
}

function toPixel(lm: Landmark3D, width: number, height: number, mirrorX: boolean): Point2D {
  return {
    x: (mirrorX ? 1 - lm.x : lm.x) * width,
    y: lm.y * height,
  };
}

function dist(a: Point2D, b: Point2D): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function rotatePoint(p: Point2D, origin: Point2D, angleRad: number): Point2D {
  if (Math.abs(angleRad) < 1e-5) return p;
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  const dx = p.x - origin.x;
  const dy = p.y - origin.y;
  return {
    x: origin.x + dx * c - dy * s,
    y: origin.y + dx * s + dy * c,
  };
}

/**
 * Computes the garment bounding quad from MediaPipe Pose landmarks.
 * Handles desk/half-body framing by synthesizing virtual hips when hip landmarks
 * are occluded or off-screen.
 */
export function computeTorsoQuad(
  landmarks: Landmark3D[],
  canvasWidth: number,
  canvasHeight: number,
  mirrorX: boolean,
  anchors: GarmentAnchors,
  fit: GarmentFitAdjustment,
): TorsoFitResult | null {
  const lsRaw = landmarks[POSE_IDX.LEFT_SHOULDER];
  const rsRaw = landmarks[POSE_IDX.RIGHT_SHOULDER];
  if (!lsRaw || !rsRaw) return null;

  const lsVis = lsRaw.visibility ?? 1;
  const rsVis = rsRaw.visibility ?? 1;
  if (lsVis < 0.25 || rsVis < 0.25) return null;

  const lsPx = toPixel(lsRaw, canvasWidth, canvasHeight, mirrorX);
  const rsPx = toPixel(rsRaw, canvasWidth, canvasHeight, mirrorX);

  // Order screen-left vs screen-right shoulder consistently regardless of mirror state
  const screenLeftShoulder = lsPx.x <= rsPx.x ? lsPx : rsPx;
  const screenRightShoulder = lsPx.x <= rsPx.x ? rsPx : lsPx;

  const shoulderSpanPx = dist(screenLeftShoulder, screenRightShoulder);
  if (shoulderSpanPx < 16) return null;

  const shoulderMid: Point2D = {
    x: (screenLeftShoulder.x + screenRightShoulder.x) / 2,
    y: (screenLeftShoulder.y + screenRightShoulder.y) / 2,
  };

  // Torso unit axis along shoulder line and downward perpendicular
  const sx = (screenRightShoulder.x - screenLeftShoulder.x) / shoulderSpanPx;
  const sy = (screenRightShoulder.y - screenLeftShoulder.y) / shoulderSpanPx;
  // Downward normal (+y in canvas coordinates)
  const downX = -sy;
  const downY = sx;

  const lhRaw = landmarks[POSE_IDX.LEFT_HIP];
  const rhRaw = landmarks[POSE_IDX.RIGHT_HIP];

  const hipsVisible =
    Boolean(lhRaw && rhRaw) &&
    (lhRaw.visibility ?? 0) >= 0.45 &&
    (rhRaw.visibility ?? 0) >= 0.45 &&
    lhRaw.y <= 0.97 &&
    rhRaw.y <= 0.97;

  let screenLeftHip: Point2D;
  let screenRightHip: Point2D;
  let virtualHipsUsed = false;

  if (hipsVisible && lhRaw && rhRaw) {
    const lhPx = toPixel(lhRaw, canvasWidth, canvasHeight, mirrorX);
    const rhPx = toPixel(rhRaw, canvasWidth, canvasHeight, mirrorX);
    screenLeftHip = lhPx.x <= rhPx.x ? lhPx : rhPx;
    screenRightHip = lhPx.x <= rhPx.x ? rhPx : lhPx;
  } else {
    // Synthesize anatomical hips when sitting close to a laptop camera
    virtualHipsUsed = true;
    const torsoLen = shoulderSpanPx * 1.42;
    const hipHalfSpan = shoulderSpanPx * 0.44;
    const virtualHipMid: Point2D = {
      x: shoulderMid.x + downX * torsoLen,
      y: shoulderMid.y + downY * torsoLen,
    };
    screenLeftHip = {
      x: virtualHipMid.x - sx * hipHalfSpan,
      y: virtualHipMid.y - sy * hipHalfSpan,
    };
    screenRightHip = {
      x: virtualHipMid.x + sx * hipHalfSpan,
      y: virtualHipMid.y + sy * hipHalfSpan,
    };
  }

  const hipMid: Point2D = {
    x: (screenLeftHip.x + screenRightHip.x) / 2,
    y: (screenLeftHip.y + screenRightHip.y) / 2,
  };

  // Estimate body yaw from relative z-depth of shoulders
  const zDiff = mirrorX ? rsRaw.z - lsRaw.z : lsRaw.z - rsRaw.z;
  const yawDeg = clamp(zDiff * 75, -38, 38);

  // Convert anatomical shoulders/hips to full garment texture bounding quad
  const garmentShoulderNormSpan = Math.max(0.15, anchors.rightShoulderU - anchors.leftShoulderU);
  const garmentTorsoNormSpan = Math.max(0.2, anchors.hemV - anchors.shoulderV);

  const rawTorsoHeight = Math.max(shoulderSpanPx * 0.9, dist(shoulderMid, hipMid));
  const scaledWidthRatio = fit.scaleX / garmentShoulderNormSpan;
  const scaledHeightRatio = fit.scaleY / garmentTorsoNormSpan;

  const totalGarmentWidthTop = shoulderSpanPx * scaledWidthRatio;
  const totalGarmentWidthBottom = totalGarmentWidthTop * anchors.hemRatio;
  const totalGarmentHeight = rawTorsoHeight * scaledHeightRatio;

  // Lift top edge above shoulder line by shoulderV fraction (for collar/neck yoke)
  const topOffset = totalGarmentHeight * anchors.shoulderV;
  const bottomOffset = totalGarmentHeight * (1 - anchors.shoulderV);

  // Center shift if garment shoulder anchors are asymmetric + user manual offset
  const shoulderCenterU = (anchors.leftShoulderU + anchors.rightShoulderU) / 2;
  const uShiftPx = (0.5 - shoulderCenterU) * totalGarmentWidthTop;

  const centerShiftX = sx * (uShiftPx + fit.offsetX * shoulderSpanPx) + downX * (fit.offsetY * rawTorsoHeight);
  const centerShiftY = sy * (uShiftPx + fit.offsetX * shoulderSpanPx) + downY * (fit.offsetY * rawTorsoHeight);

  const topMid: Point2D = {
    x: shoulderMid.x - downX * topOffset + centerShiftX,
    y: shoulderMid.y - downY * topOffset + centerShiftY,
  };

  const botMid: Point2D = {
    x: shoulderMid.x + downX * bottomOffset + centerShiftX,
    y: shoulderMid.y + downY * bottomOffset + centerShiftY,
  };

  // Apply gentle yaw foreshortening to left vs right halves
  const yawBias = clamp(yawDeg / 140, -0.22, 0.22);
  const leftHalfScale = 1 - yawBias;
  const rightHalfScale = 1 + yawBias;

  let quad: PinQuad = {
    topLeft: {
      x: topMid.x - sx * (totalGarmentWidthTop * 0.5 * leftHalfScale),
      y: topMid.y - sy * (totalGarmentWidthTop * 0.5 * leftHalfScale),
    },
    topRight: {
      x: topMid.x + sx * (totalGarmentWidthTop * 0.5 * rightHalfScale),
      y: topMid.y + sy * (totalGarmentWidthTop * 0.5 * rightHalfScale),
    },
    bottomRight: {
      x: botMid.x + sx * (totalGarmentWidthBottom * 0.5 * rightHalfScale),
      y: botMid.y + sy * (totalGarmentWidthBottom * 0.5 * rightHalfScale),
    },
    bottomLeft: {
      x: botMid.x - sx * (totalGarmentWidthBottom * 0.5 * leftHalfScale),
      y: botMid.y - sy * (totalGarmentWidthBottom * 0.5 * leftHalfScale),
    },
  };

  if (Math.abs(fit.rotationDeg) > 0.05) {
    const angleRad = (fit.rotationDeg * Math.PI) / 180;
    const pivot: Point2D = {
      x: (topMid.x + botMid.x) / 2,
      y: (topMid.y + botMid.y) / 2,
    };
    quad = {
      topLeft: rotatePoint(quad.topLeft, pivot, angleRad),
      topRight: rotatePoint(quad.topRight, pivot, angleRad),
      bottomRight: rotatePoint(quad.bottomRight, pivot, angleRad),
      bottomLeft: rotatePoint(quad.bottomLeft, pivot, angleRad),
    };
  }

  const confidence = Math.min(lsVis, rsVis);

  return {
    quad,
    virtualHipsUsed,
    confidence,
    yawDeg,
    shoulderMid,
    hipMid,
    shoulderSpanPx,
  };
}

/**
 * Computes head/eyewear/hat or scarf placement using facial + shoulder landmarks.
 * Lets users layer Tet glasses or Non La simultaneously with clothes.
 */
export function computeAccessoryPlacement(
  landmarks: Landmark3D[],
  canvasWidth: number,
  canvasHeight: number,
  mirrorX: boolean,
  accessoryId: string,
  fit: GarmentFitAdjustment,
): AccessoryFitResult | null {
  const le = landmarks[POSE_IDX.LEFT_EYE];
  const re = landmarks[POSE_IDX.RIGHT_EYE];
  const nose = landmarks[POSE_IDX.NOSE];
  const ls = landmarks[POSE_IDX.LEFT_SHOULDER];
  const rs = landmarks[POSE_IDX.RIGHT_SHOULDER];

  if (!le || !re || !nose) return null;
  if ((le.visibility ?? 1) < 0.35 || (re.visibility ?? 1) < 0.35) return null;

  const lePx = toPixel(le, canvasWidth, canvasHeight, mirrorX);
  const rePx = toPixel(re, canvasWidth, canvasHeight, mirrorX);
  const eyeLeft = lePx.x <= rePx.x ? lePx : rePx;
  const eyeRight = lePx.x <= rePx.x ? rePx : lePx;

  const eyeSpan = dist(eyeLeft, eyeRight);
  if (eyeSpan < 8) return null;

  const eyeMid: Point2D = {
    x: (eyeLeft.x + eyeRight.x) / 2,
    y: (eyeLeft.y + eyeRight.y) / 2,
  };
  const baseAngle = Math.atan2(eyeRight.y - eyeLeft.y, eyeRight.x - eyeLeft.x);
  const extraAngle = (fit.rotationDeg * Math.PI) / 180;

  if (accessoryId.includes('non-la')) {
    // Sit above forehead relative to eye span
    const upX = Math.sin(baseAngle);
    const upY = -Math.cos(baseAngle);
    return {
      center: {
        x: eyeMid.x + upX * eyeSpan * (1.85 - fit.offsetY * 2) + fit.offsetX * eyeSpan * 2,
        y: eyeMid.y + upY * eyeSpan * (1.85 - fit.offsetY * 2),
      },
      widthPx: eyeSpan * 5.2 * fit.scaleX,
      angleRad: baseAngle + extraAngle,
      confidence: Math.min(le.visibility ?? 1, re.visibility ?? 1),
    };
  }

  if (accessoryId.includes('khan-choang') && ls && rs) {
    const lsPx = toPixel(ls, canvasWidth, canvasHeight, mirrorX);
    const rsPx = toPixel(rs, canvasWidth, canvasHeight, mirrorX);
    const sMid = { x: (lsPx.x + rsPx.x) / 2, y: (lsPx.y + rsPx.y) / 2 };
    const sSpan = dist(lsPx, rsPx);
    const sAngle = Math.atan2(
      (lsPx.x <= rsPx.x ? rsPx.y - lsPx.y : lsPx.y - rsPx.y),
      Math.abs(rsPx.x - lsPx.x) || 1,
    );
    return {
      center: {
        x: sMid.x + fit.offsetX * sSpan,
        y: sMid.y + sSpan * (0.14 + fit.offsetY),
      },
      widthPx: sSpan * 0.96 * fit.scaleX,
      angleRad: sAngle + extraAngle,
      confidence: Math.min(ls.visibility ?? 1, rs.visibility ?? 1),
    };
  }

  // Default: Tet Sunglasses / Eyewear centered between eyes
  return {
    center: {
      x: eyeMid.x + fit.offsetX * eyeSpan * 2,
      y: eyeMid.y + fit.offsetY * eyeSpan * 2,
    },
    widthPx: eyeSpan * 2.45 * fit.scaleX,
    angleRad: baseAngle + extraAngle,
    confidence: Math.min(le.visibility ?? 1, re.visibility ?? 1),
  };
}

/**
 * Generates a subdivided 2D mesh grid inside the target PinQuad with natural
 * waist tailoring, shoulder arch, and collar drape curvature.
 */
export function buildSubdividedMesh(
  quad: PinQuad,
  anchors: GarmentAnchors,
  curveDepth = 0.25,
  cols = 10,
  rows = 12,
): MeshGrid {
  const numVerts = (cols + 1) * (rows + 1);
  const positions = new Float32Array(numVerts * 2);
  const uvs = new Float32Array(numVerts * 2);
  const indices = new Uint16Array(cols * rows * 6);

  // Compute downward unit vector from top center to bottom center for organic drape arch
  const topMidX = (quad.topLeft.x + quad.topRight.x) / 2;
  const topMidY = (quad.topLeft.y + quad.topRight.y) / 2;
  const botMidX = (quad.bottomLeft.x + quad.bottomRight.x) / 2;
  const botMidY = (quad.bottomLeft.y + quad.bottomRight.y) / 2;
  const heightPx = Math.hypot(botMidX - topMidX, botMidY - topMidY) || 1;
  const downX = (botMidX - topMidX) / heightPx;
  const downY = (botMidY - topMidY) / heightPx;

  let vPtr = 0;
  for (let r = 0; r <= rows; r++) {
    const v = r / rows;

    // Interpolate left & right edges along vertical parameter v
    const rawLx = quad.topLeft.x + (quad.bottomLeft.x - quad.topLeft.x) * v;
    const rawLy = quad.topLeft.y + (quad.bottomLeft.y - quad.topLeft.y) * v;
    const rawRx = quad.topRight.x + (quad.bottomRight.x - quad.topRight.x) * v;
    const rawRy = quad.topRight.y + (quad.bottomRight.y - quad.topRight.y) * v;

    const rowMidX = (rawLx + rawRx) / 2;
    const rowMidY = (rawLy + rawRy) / 2;

    // Smooth waist tailoring curve peaking around v = 0.52 (mid-torso)
    const waistBell = Math.sin(Math.PI * clamp((v - 0.12) / 0.78, 0, 1));
    const widthScale = 1 + (anchors.waistRatio - 1) * waistBell * (1 - v * 0.35);

    const lx = rowMidX + (rawLx - rowMidX) * widthScale;
    const ly = rowMidY + (rawLy - rowMidY) * widthScale;
    const rx = rowMidX + (rawRx - rowMidX) * widthScale;
    const ry = rowMidY + (rawRy - rowMidY) * widthScale;

    for (let c = 0; c <= cols; c++) {
      const u = c / cols;

      // Subtle 3D chest/shoulder cylinder arch (center bows slightly upward/outward)
      const centerBell = Math.sin(Math.PI * u);
      const archPx = centerBell * curveDepth * heightPx * 0.038 * (1 - v * 0.6);

      positions[vPtr] = lx + (rx - lx) * u - downX * archPx;
      positions[vPtr + 1] = ly + (ry - ly) * u - downY * archPx;
      uvs[vPtr] = u;
      uvs[vPtr + 1] = v;
      vPtr += 2;
    }
  }

  let iPtr = 0;
  const stride = cols + 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i0 = r * stride + c;
      const i1 = i0 + 1;
      const i2 = (r + 1) * stride + c;
      const i3 = i2 + 1;

      indices[iPtr++] = i0;
      indices[iPtr++] = i1;
      indices[iPtr++] = i2;

      indices[iPtr++] = i1;
      indices[iPtr++] = i3;
      indices[iPtr++] = i2;
    }
  }

  return { cols, rows, positions, uvs, indices };
}
