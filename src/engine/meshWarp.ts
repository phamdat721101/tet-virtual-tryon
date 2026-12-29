import type { Landmark3D, MeshGrid, Point2D } from '../types/tryon';
import { POSE_IDX, type AccessoryFitResult } from './poseFit';

/**
 * Draws one affine-mapped textured triangle with tiny centroid expansion
 * so adjacent triangles never show anti-aliased hairline seams in Chrome/Safari.
 */
function drawAffineTriangle(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource,
  imgW: number,
  imgH: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  u0: number,
  v0: number,
  u1: number,
  v1: number,
  u2: number,
  v2: number,
): void {
  const cx = (x0 + x1 + x2) / 3;
  const cy = (y0 + y1 + y2) / 3;
  const expand = 0.4;

  const ex0 = x0 + (x0 >= cx ? expand : -expand);
  const ey0 = y0 + (y0 >= cy ? expand : -expand);
  const ex1 = x1 + (x1 >= cx ? expand : -expand);
  const ey1 = y1 + (y1 >= cy ? expand : -expand);
  const ex2 = x2 + (x2 >= cx ? expand : -expand);
  const ey2 = y2 + (y2 >= cy ? expand : -expand);

  const su0 = u0 * imgW;
  const sv0 = v0 * imgH;
  const su1 = u1 * imgW;
  const sv1 = v1 * imgH;
  const su2 = u2 * imgW;
  const sv2 = v2 * imgH;

  const u10 = su1 - su0;
  const v10 = sv1 - sv0;
  const u20 = su2 - su0;
  const v20 = sv2 - sv0;

  const det = u10 * v20 - u20 * v10;
  if (Math.abs(det) < 1e-5) return;

  const x10 = x1 - x0;
  const y10 = y1 - y0;
  const x20 = x2 - x0;
  const y20 = y2 - y0;

  const invDet = 1 / det;
  const a = invDet * (v20 * x10 - v10 * x20);
  const b = invDet * (v20 * y10 - v10 * y20);
  const c = invDet * (u10 * x20 - u20 * x10);
  const d = invDet * (u10 * y20 - u20 * y10);
  const e = x0 - a * su0 - c * sv0;
  const f = y0 - b * su0 - d * sv0;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(ex0, ey0);
  ctx.lineTo(ex1, ey1);
  ctx.lineTo(ex2, ey2);
  ctx.closePath();
  ctx.clip();

  ctx.transform(a, b, c, d, e, f);
  ctx.drawImage(img, 0, 0);
  ctx.restore();
}

let meshScratchCanvas: HTMLCanvasElement | null = null;

/**
 * Renders the subdivided garment mesh onto an offscreen scratch canvas,
 * applies subtle cylindrical torso lighting (source-atop) so real apparel
 * photographs wrap naturally around the body, then composites onto dest ctx.
 */
export function renderGarmentMesh(
  ctx: CanvasRenderingContext2D,
  texture: HTMLCanvasElement | HTMLImageElement,
  mesh: MeshGrid,
  opacity: number,
  ambientBrightness = 1.0,
): void {
  const imgW = texture instanceof HTMLImageElement ? texture.naturalWidth : texture.width;
  const imgH = texture instanceof HTMLImageElement ? texture.naturalHeight : texture.height;
  if (!imgW || !imgH) return;

  if (!meshScratchCanvas && typeof document !== 'undefined') {
    meshScratchCanvas = document.createElement('canvas');
  }
  const scratch = meshScratchCanvas;
  const targetCtx = scratch
    ? (() => {
        if (scratch.width !== ctx.canvas.width || scratch.height !== ctx.canvas.height) {
          scratch.width = ctx.canvas.width;
          scratch.height = ctx.canvas.height;
        }
        const sctx = scratch.getContext('2d');
        if (sctx) sctx.clearRect(0, 0, scratch.width, scratch.height);
        return sctx ?? ctx;
      })()
    : ctx;

  const { positions, uvs, indices } = mesh;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (let p = 0; p < positions.length; p += 2) {
    const px = positions[p];
    const py = positions[p + 1];
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
  }

  for (let i = 0; i < indices.length; i += 3) {
    const i0 = indices[i] * 2;
    const i1 = indices[i + 1] * 2;
    const i2 = indices[i + 2] * 2;

    drawAffineTriangle(
      targetCtx,
      texture,
      imgW,
      imgH,
      positions[i0],
      positions[i0 + 1],
      positions[i1],
      positions[i1 + 1],
      positions[i2],
      positions[i2 + 1],
      uvs[i0],
      uvs[i0 + 1],
      uvs[i1],
      uvs[i1 + 1],
      uvs[i2],
      uvs[i2 + 1],
    );
  }

  if (scratch && targetCtx !== ctx && maxX > minX && maxY > minY) {
    // Cylindrical torso wrap shading (subtle side ambient shadow, soft chest highlight)
    targetCtx.save();
    targetCtx.globalCompositeOperation = 'source-atop';
    const hGrad = targetCtx.createLinearGradient(minX, 0, maxX, 0);
    hGrad.addColorStop(0, 'rgba(10, 6, 6, 0.22)');
    hGrad.addColorStop(0.22, 'rgba(0, 0, 0, 0.04)');
    hGrad.addColorStop(0.5, 'rgba(255, 252, 245, 0.07)');
    hGrad.addColorStop(0.78, 'rgba(0, 0, 0, 0.04)');
    hGrad.addColorStop(1, 'rgba(10, 6, 6, 0.24)');
    targetCtx.fillStyle = hGrad;
    targetCtx.fillRect(minX - 2, minY - 2, maxX - minX + 4, maxY - minY + 4);
    targetCtx.restore();

    ctx.save();
    ctx.globalAlpha = Math.max(0.05, Math.min(1, opacity));
    ctx.shadowColor = 'rgba(0, 0, 0, 0.34)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 5;
    if (Math.abs(ambientBrightness - 1) > 0.03) {
      ctx.filter = `brightness(${ambientBrightness.toFixed(2)})`;
    }
    ctx.drawImage(scratch, 0, 0);
    ctx.filter = 'none';
    ctx.restore();
  }
}

export function renderAccessoryOverlay(
  ctx: CanvasRenderingContext2D,
  texture: HTMLCanvasElement | HTMLImageElement,
  placement: AccessoryFitResult,
  opacity: number,
): void {
  const imgW = texture instanceof HTMLImageElement ? texture.naturalWidth : texture.width;
  const imgH = texture instanceof HTMLImageElement ? texture.naturalHeight : texture.height;
  if (!imgW || !imgH) return;

  const targetW = placement.widthPx;
  const targetH = targetW * (imgH / imgW);

  ctx.save();
  ctx.globalAlpha = Math.max(0.05, Math.min(1, opacity));
  ctx.translate(placement.center.x, placement.center.y);
  ctx.rotate(placement.angleRad);
  ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;
  ctx.drawImage(texture, -targetW / 2, -targetH / 2, targetW, targetH);
  ctx.restore();
}

/**
 * Composites user's hair and face skin (classes 1 and 3 from MediaPipe
 * selfie_multiclass_256x256) back over the garment collar so necklines and hair
 * overlap naturally instead of getting covered by flat clothes.
 */
export class OcclusionCompositor {
  private maskCanvas: HTMLCanvasElement | null = null;
  private personCanvas: HTMLCanvasElement | null = null;
  private imageData: ImageData | null = null;

  apply(
    destCtx: CanvasRenderingContext2D,
    sourceFrame: CanvasImageSource,
    maskArray: Uint8Array,
    maskWidth: number,
    maskHeight: number,
    destWidth: number,
    destHeight: number,
    mirrorX: boolean,
    includeHands = false,
    neckCutoffNorm?: number,
  ): void {
    if (!this.maskCanvas) {
      this.maskCanvas = document.createElement('canvas');
      this.personCanvas = document.createElement('canvas');
    }
    const maskCanvas = this.maskCanvas;
    const personCanvas = this.personCanvas!;

    if (maskCanvas.width !== maskWidth || maskCanvas.height !== maskHeight) {
      maskCanvas.width = maskWidth;
      maskCanvas.height = maskHeight;
      this.imageData = null;
    }
    if (personCanvas.width !== destWidth || personCanvas.height !== destHeight) {
      personCanvas.width = destWidth;
      personCanvas.height = destHeight;
    }

    const maskCtx = maskCanvas.getContext('2d');
    const personCtx = personCanvas.getContext('2d');
    if (!maskCtx || !personCtx) return;

    if (!this.imageData) {
      this.imageData = maskCtx.createImageData(maskWidth, maskHeight);
    }
    const pixels = this.imageData.data;

    // Classes in selfie_multiclass_256x256:
    // 0: background, 1: hair, 2: body-skin, 3: face-skin, 4: clothes, 5: others
    const neckCutoffRow =
      neckCutoffNorm !== undefined
        ? Math.max(0, Math.min(maskHeight, Math.round(neckCutoffNorm * maskHeight)))
        : 0;
    for (let i = 0; i < maskArray.length; i++) {
      const cls = maskArray[i];
      const row = (i / maskWidth) | 0;
      const keep =
        cls === 1 || cls === 3 || (cls === 2 && (includeHands || row <= neckCutoffRow));
      const p = i * 4;
      pixels[p] = 255;
      pixels[p + 1] = 255;
      pixels[p + 2] = 255;
      pixels[p + 3] = keep ? 255 : 0;
    }
    maskCtx.putImageData(this.imageData, 0, 0);

    personCtx.save();
    personCtx.clearRect(0, 0, destWidth, destHeight);
    if (mirrorX) {
      personCtx.translate(destWidth, 0);
      personCtx.scale(-1, 1);
    }
    personCtx.filter = 'blur(1.4px)';
    personCtx.drawImage(maskCanvas, 0, 0, destWidth, destHeight);
    personCtx.filter = 'none';
    personCtx.globalCompositeOperation = 'source-in';
    personCtx.drawImage(sourceFrame, 0, 0, destWidth, destHeight);
    personCtx.restore();

    destCtx.drawImage(personCanvas, 0, 0);
  }
}

export function drawSkeletonDebug(
  ctx: CanvasRenderingContext2D,
  landmarks: Landmark3D[],
  width: number,
  height: number,
  mirrorX: boolean,
  quadCorners?: [Point2D, Point2D, Point2D, Point2D],
  virtualHipsUsed = false,
): void {
  const toPt = (idx: number): Point2D | null => {
    const lm = landmarks[idx];
    if (!lm || (lm.visibility ?? 1) < 0.2) return null;
    return { x: (mirrorX ? 1 - lm.x : lm.x) * width, y: lm.y * height };
  };

  ctx.save();
  const pairs: Array<[number, number]> = [
    [POSE_IDX.LEFT_SHOULDER, POSE_IDX.RIGHT_SHOULDER],
    [POSE_IDX.LEFT_SHOULDER, POSE_IDX.LEFT_ELBOW],
    [POSE_IDX.LEFT_ELBOW, POSE_IDX.LEFT_WRIST],
    [POSE_IDX.RIGHT_SHOULDER, POSE_IDX.RIGHT_ELBOW],
    [POSE_IDX.RIGHT_ELBOW, POSE_IDX.RIGHT_WRIST],
    [POSE_IDX.LEFT_SHOULDER, POSE_IDX.LEFT_HIP],
    [POSE_IDX.RIGHT_SHOULDER, POSE_IDX.RIGHT_HIP],
    [POSE_IDX.LEFT_HIP, POSE_IDX.RIGHT_HIP],
  ];

  ctx.strokeStyle = 'rgba(250, 204, 21, 0.78)';
  ctx.lineWidth = 2;
  for (const [a, b] of pairs) {
    const pa = toPt(a);
    const pb = toPt(b);
    if (!pa || !pb) continue;
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.stroke();
  }

  for (const idx of [
    POSE_IDX.NOSE,
    POSE_IDX.LEFT_SHOULDER,
    POSE_IDX.RIGHT_SHOULDER,
    POSE_IDX.LEFT_ELBOW,
    POSE_IDX.RIGHT_ELBOW,
    POSE_IDX.LEFT_HIP,
    POSE_IDX.RIGHT_HIP,
  ]) {
    const p = toPt(idx);
    if (!p) continue;
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  if (quadCorners) {
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = virtualHipsUsed ? 'rgba(52, 211, 153, 0.85)' : 'rgba(248, 113, 113, 0.85)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(quadCorners[0].x, quadCorners[0].y);
    ctx.lineTo(quadCorners[1].x, quadCorners[1].y);
    ctx.lineTo(quadCorners[2].x, quadCorners[2].y);
    ctx.lineTo(quadCorners[3].x, quadCorners[3].y);
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();
}
