import type { Landmark3D } from '../types/tryon';

export interface SampleModel {
  id: string;
  name: string;
  subtitle: string;
  /** Draws a clean studio portrait/half-body backdrop + person on canvas when no webcam is active */
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number, phaseRad: number) => Landmark3D[];
}

function buildLandmarks(
  cx: number,
  topY: number,
  shoulderW: number,
  torsoH: number,
  swayX: number,
  swayTilt: number,
  yawZ: number,
): Landmark3D[] {
  const arr: Landmark3D[] = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 0,
  }));

  const headX = cx + swayX * 0.7;
  const headY = topY;
  const sMidX = cx + swayX;
  const sMidY = topY + torsoH * 0.29;
  const halfS = shoulderW * 0.5;
  const dx = Math.cos(swayTilt) * halfS;
  const dy = Math.sin(swayTilt) * halfS;

  arr[0] = { x: headX, y: headY, z: -0.1, visibility: 0.98 }; // Nose
  arr[2] = { x: headX - shoulderW * 0.095, y: headY - torsoH * 0.03, z: -0.09, visibility: 0.98 }; // Left eye
  arr[5] = { x: headX + shoulderW * 0.095, y: headY - torsoH * 0.03, z: -0.09, visibility: 0.98 }; // Right eye
  arr[7] = { x: headX - shoulderW * 0.18, y: headY - torsoH * 0.01, z: 0.04, visibility: 0.95 }; // Left ear
  arr[8] = { x: headX + shoulderW * 0.18, y: headY - torsoH * 0.01, z: 0.04, visibility: 0.95 }; // Right ear

  arr[11] = { x: sMidX - dx, y: sMidY - dy, z: -yawZ, visibility: 0.99 }; // Left shoulder
  arr[12] = { x: sMidX + dx, y: sMidY + dy, z: yawZ, visibility: 0.99 }; // Right shoulder

  arr[13] = { x: sMidX - dx * 1.24, y: sMidY + torsoH * 0.32, z: 0.02, visibility: 0.92 }; // Left elbow
  arr[14] = { x: sMidX + dx * 1.24, y: sMidY + torsoH * 0.32, z: 0.02, visibility: 0.92 }; // Right elbow
  arr[15] = { x: sMidX - dx * 1.15, y: sMidY + torsoH * 0.62, z: -0.05, visibility: 0.88 }; // Left wrist
  arr[16] = { x: sMidX + dx * 1.15, y: sMidY + torsoH * 0.62, z: -0.05, visibility: 0.88 }; // Right wrist

  const hipY = sMidY + torsoH * 0.66;
  arr[23] = { x: sMidX - halfS * 0.68, y: hipY, z: 0, visibility: 0.9 }; // Left hip
  arr[24] = { x: sMidX + halfS * 0.68, y: hipY, z: 0, visibility: 0.9 }; // Right hip

  return arr;
}

function drawTetBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#2a1215');
  bg.addColorStop(0.55, '#1d1014');
  bg.addColorStop(1, '#120b0d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Soft warm lantern glow behind subject
  const glow = ctx.createRadialGradient(w * 0.5, h * 0.36, 10, w * 0.5, h * 0.4, w * 0.48);
  glow.addColorStop(0, 'rgba(251, 191, 36, 0.16)');
  glow.addColorStop(0.6, 'rgba(220, 38, 38, 0.09)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // Decorative blossom branch corner silhouette
  ctx.save();
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.25)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.16);
  ctx.quadraticCurveTo(w * 0.14, h * 0.14, w * 0.24, h * 0.06);
  ctx.stroke();
  for (const [bx, by] of [
    [w * 0.09, h * 0.13],
    [w * 0.16, h * 0.11],
    [w * 0.22, h * 0.07],
  ]) {
    ctx.fillStyle = 'rgba(251, 191, 36, 0.42)';
    ctx.beginPath();
    ctx.arc(bx, by, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPersonFigure(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  landmarks: Landmark3D[],
  skinTone: string,
  hairColor: string,
  style: 'female' | 'male',
): void {
  const px = (idx: number) => ({ x: landmarks[idx].x * w, y: landmarks[idx].y * h });
  const nose = px(0);
  const ls = px(11);
  const rs = px(12);
  const le = px(13);
  const re = px(14);
  const lw = px(15);
  const rw = px(16);
  const lh = px(23);
  const rh = px(24);

  const sSpan = Math.hypot(rs.x - ls.x, rs.y - ls.y);
  const headR = sSpan * 0.23;

  ctx.save();
  // Base neutral T-shirt / trousers silhouette under try-on garment
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.moveTo(ls.x, ls.y);
  ctx.lineTo(rs.x, rs.y);
  ctx.lineTo(rh.x + sSpan * 0.06, h);
  ctx.lineTo(lh.x - sSpan * 0.06, h);
  ctx.closePath();
  ctx.fill();

  // Arms
  ctx.strokeStyle = skinTone;
  ctx.lineWidth = sSpan * 0.17;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [s, e, wr] of [
    [ls, le, lw],
    [rs, re, rw],
  ]) {
    ctx.beginPath();
    ctx.moveTo(s.x, s.y + sSpan * 0.04);
    ctx.lineTo(e.x, e.y);
    ctx.lineTo(wr.x, wr.y);
    ctx.stroke();
  }

  // Neck
  const sMidY = (ls.y + rs.y) / 2;
  ctx.fillStyle = skinTone;
  ctx.fillRect(nose.x - headR * 0.34, nose.y + headR * 0.55, headR * 0.68, sMidY - nose.y - headR * 0.35);

  // Back hair for female portrait
  if (style === 'female') {
    ctx.fillStyle = hairColor;
    ctx.beginPath();
    ctx.ellipse(nose.x, nose.y + headR * 0.2, headR * 1.26, headR * 1.65, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Head
  ctx.fillStyle = skinTone;
  ctx.beginPath();
  ctx.ellipse(nose.x, nose.y - headR * 0.12, headR * 0.94, headR * 1.15, 0, 0, Math.PI * 2);
  ctx.fill();

  // Hair cap
  ctx.fillStyle = hairColor;
  ctx.beginPath();
  ctx.ellipse(nose.x, nose.y - headR * 0.85, headR * 1.02, headR * 0.68, 0, Math.PI, Math.PI * 2);
  ctx.fill();

  // Eyes & warm smile
  const eyeLeft = px(2);
  const eyeRight = px(5);
  ctx.fillStyle = '#1f2937';
  ctx.beginPath();
  ctx.arc(eyeLeft.x, eyeLeft.y, headR * 0.09, 0, Math.PI * 2);
  ctx.arc(eyeRight.x, eyeRight.y, headR * 0.09, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = style === 'female' ? '#be123c' : '#9a3412';
  ctx.lineWidth = Math.max(2, headR * 0.07);
  ctx.beginPath();
  ctx.arc(nose.x, nose.y + headR * 0.34, headR * 0.28, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  ctx.restore();
}

export const SAMPLE_MODELS: SampleModel[] = [
  {
    id: 'demo-nu',
    name: 'Mẫu Nữ · Du Xuân',
    subtitle: 'Chuyển động nhẹ real-time để test mesh',
    draw: (ctx, w, h, phaseRad) => {
      drawTetBackdrop(ctx, w, h);
      const swayX = Math.sin(phaseRad) * 0.018;
      const tilt = Math.sin(phaseRad * 0.8) * 0.045;
      const yawZ = Math.cos(phaseRad * 0.6) * 0.08;
      const landmarks = buildLandmarks(0.5, 0.21, 0.29, 0.52, swayX, tilt, yawZ);
      drawPersonFigure(ctx, w, h, landmarks, '#f1c2a5', '#1c1917', 'female');
      return landmarks;
    },
  },
  {
    id: 'demo-nam',
    name: 'Mẫu Nam · Đón Tết',
    subtitle: 'Phom vai rộng · Test Blazer & Áo dài nam',
    draw: (ctx, w, h, phaseRad) => {
      drawTetBackdrop(ctx, w, h);
      const swayX = Math.sin(phaseRad) * 0.015;
      const tilt = Math.sin(phaseRad * 0.7) * 0.035;
      const yawZ = Math.cos(phaseRad * 0.5) * 0.07;
      const landmarks = buildLandmarks(0.5, 0.20, 0.34, 0.54, swayX, tilt, yawZ);
      drawPersonFigure(ctx, w, h, landmarks, '#e7b18e', '#111827', 'male');
      return landmarks;
    },
  },
];
