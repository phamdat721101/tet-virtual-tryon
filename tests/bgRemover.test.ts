import { describe, expect, it } from 'vitest';
import { removeSolidBorderBackground } from '../src/engine/bgRemover';

describe('removeSolidBorderBackground', () => {
  it('strips white border background while preserving interior white garment motifs', () => {
    // 5x5 RGBA image:
    // outer ring = white (255,255,255,255)
    // middle ring (1..3, 1..3) = red garment (200,20,20,255)
    // center pixel (2,2) = interior white motif (255,255,255,255)
    const w = 5;
    const h = 5;
    const buf = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = (y * w + x) * 4;
        const isBorder = x === 0 || y === 0 || x === 4 || y === 4;
        const isCenter = x === 2 && y === 2;
        if (isBorder || isCenter) {
          buf[p] = 255;
          buf[p + 1] = 255;
          buf[p + 2] = 255;
          buf[p + 3] = 255;
        } else {
          buf[p] = 200;
          buf[p + 1] = 20;
          buf[p + 2] = 20;
          buf[p + 3] = 255;
        }
      }
    }

    const { output, removedCount } = removeSolidBorderBackground(buf, w, h, 35);
    expect(removedCount).toBe(16); // All 16 border pixels removed
    expect(output[3]).toBe(0); // Top-left corner cleared
    expect(output[(2 * w + 2) * 4 + 3]).toBe(255); // Interior white motif preserved!
    expect(output[(1 * w + 1) * 4 + 3]).toBe(255); // Red garment pixel preserved
  });

  it('skips removal when image already has transparent corners', () => {
    const buf = new Uint8ClampedArray(4 * 4 * 4); // all alpha 0
    const { removedCount } = removeSolidBorderBackground(buf, 4, 4);
    expect(removedCount).toBe(0);
  });
});
