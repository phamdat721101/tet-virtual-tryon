export interface BgRemovalResult {
  dataUrl: string;
  width: number;
  height: number;
  removedPixelsPct: number;
}

function colorDistSq(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number,
): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return dr * dr + dg * dg + db * db;
}

/**
 * Pure pixel-buffer flood-fill background remover starting from image borders.
 * Preserves interior light-colored patterns on clothing (unlike naive global color keying).
 */
export function removeSolidBorderBackground(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  tolerance = 44,
): { output: Uint8ClampedArray; removedCount: number } {
  const out = new Uint8ClampedArray(rgba);
  const total = width * height;
  if (total === 0) return { output: out, removedCount: 0 };

  // Sample average border background color from the 4 corners
  const cornerCoords = [
    0,
    width - 1,
    (height - 1) * width,
    height * width - 1,
  ];

  // Skip flood fill if image already has substantial transparency around corners
  let transparentCorners = 0;
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  for (const idx of cornerCoords) {
    const p = idx * 4;
    if (out[p + 3] < 32) {
      transparentCorners++;
    } else {
      sumR += out[p];
      sumG += out[p + 1];
      sumB += out[p + 2];
    }
  }
  if (transparentCorners >= 3) {
    return { output: out, removedCount: 0 };
  }

  const opaqueCorners = 4 - transparentCorners;
  const bgR = sumR / opaqueCorners;
  const bgG = sumG / opaqueCorners;
  const bgB = sumB / opaqueCorners;

  const hardTolSq = tolerance * tolerance;
  const softTolSq = (tolerance + 18) * (tolerance + 18);

  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const enqueueIfBg = (idx: number) => {
    if (visited[idx]) return;
    const p = idx * 4;
    if (out[p + 3] < 20) {
      visited[idx] = 1;
      queue[tail++] = idx;
      return;
    }
    const dSq = colorDistSq(out[p], out[p + 1], out[p + 2], bgR, bgG, bgB);
    if (dSq <= hardTolSq) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < width; x++) {
    enqueueIfBg(x);
    enqueueIfBg((height - 1) * width + x);
  }
  for (let y = 0; y < height; y++) {
    enqueueIfBg(y * width);
    enqueueIfBg(y * width + (width - 1));
  }

  let removedCount = 0;
  while (head < tail) {
    const idx = queue[head++];
    const p = idx * 4;
    out[p + 3] = 0;
    removedCount++;

    const x = idx % width;
    const y = (idx - x) / width;

    if (x > 0) enqueueIfBg(idx - 1);
    if (x < width - 1) enqueueIfBg(idx + 1);
    if (y > 0) enqueueIfBg(idx - width);
    if (y < height - 1) enqueueIfBg(idx + width);
  }

  // Feather pixels directly bordering transparent pixels within soft tolerance
  for (let i = 0; i < total; i++) {
    if (visited[i]) continue;
    const x = i % width;
    const y = (i - x) / width;
    const hasClearedNeighbor =
      (x > 0 && visited[i - 1]) ||
      (x < width - 1 && visited[i + 1]) ||
      (y > 0 && visited[i - width]) ||
      (y < height - 1 && visited[i + width]);
    if (!hasClearedNeighbor) continue;

    const p = i * 4;
    const dSq = colorDistSq(out[p], out[p + 1], out[p + 2], bgR, bgG, bgB);
    if (dSq <= softTolSq) {
      const t = (Math.sqrt(dSq) - tolerance) / 18;
      out[p + 3] = Math.round(out[p + 3] * Math.max(0.15, Math.min(1, t)));
    }
  }

  return { output: out, removedCount };
}

/**
 * Browser helper that loads an uploaded clothing file, optionally strips solid
 * backdrop, and trims empty transparent margins.
 */
export async function processUploadedGarmentFile(
  file: File,
  removeBg: boolean,
  tolerance = 46,
): Promise<BgRemovalResult> {
  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Không thể đọc file ảnh quần áo.'));
      el.src = bitmapUrl;
    });

    const maxDim = 720;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D không khả dụng.');

    ctx.drawImage(img, 0, 0, w, h);
    let removedPixelsPct = 0;

    if (removeBg) {
      const imgData = ctx.getImageData(0, 0, w, h);
      const { output, removedCount } = removeSolidBorderBackground(
        imgData.data,
        w,
        h,
        tolerance,
      );
      imgData.data.set(output);
      ctx.putImageData(imgData, 0, 0);
      removedPixelsPct = Math.round((removedCount / (w * h)) * 100);
    }

    // Auto-trim transparent margins so anchor mapping stays accurate
    const finalData = ctx.getImageData(0, 0, w, h).data;
    let minX = w;
    let minY = h;
    let maxX = 0;
    let maxY = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (finalData[(y * w + x) * 4 + 3] > 20) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX > minX && maxY > minY) {
      const cw = maxX - minX + 1;
      const ch = maxY - minY + 1;
      const cropped = document.createElement('canvas');
      cropped.width = cw;
      cropped.height = ch;
      const cCtx = cropped.getContext('2d');
      if (cCtx) {
        cCtx.drawImage(canvas, minX, minY, cw, ch, 0, 0, cw, ch);
        return {
          dataUrl: cropped.toDataURL('image/png'),
          width: cw,
          height: ch,
          removedPixelsPct,
        };
      }
    }

    return {
      dataUrl: canvas.toDataURL('image/png'),
      width: w,
      height: h,
      removedPixelsPct,
    };
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}
