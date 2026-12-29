import type { GarmentColorVariant, GarmentItem } from '../types/tryon';

const canvasCache = new Map<string, HTMLCanvasElement>();
const pendingCache = new Map<string, Promise<HTMLCanvasElement>>();

function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function getGarmentTextureKey(item: GarmentItem, variant: GarmentColorVariant): string {
  if (item.customDataUrl) return `custom:${item.id}`;
  return `${item.id}:${variant.id}`;
}

export function getGarmentPreviewUrl(item: GarmentItem, variant: GarmentColorVariant): string {
  if (item.customDataUrl) return item.customDataUrl;
  if (item.imageUrl) return item.imageUrl;
  if (item.renderSvg) return svgToDataUrl(item.renderSvg(variant));
  return '';
}

/**
 * Loads and pre-rasterizes a garment texture into a fixed bitmap canvas
 * (applying any variant cssFilter once during rasterization) so 240-triangle
 * mesh draws at 60 FPS with zero per-frame filter overhead.
 */
export async function loadGarmentImage(
  item: GarmentItem,
  variant: GarmentColorVariant,
): Promise<HTMLCanvasElement> {
  const key = getGarmentTextureKey(item, variant);
  const existing = canvasCache.get(key);
  if (existing && existing.width > 0) {
    return existing;
  }

  const inflight = pendingCache.get(key);
  if (inflight) return inflight;

  const src = getGarmentPreviewUrl(item, variant);
  const promise = new Promise<HTMLCanvasElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const w = img.naturalWidth || img.width || 400;
      const h = img.naturalHeight || img.height || 520;
      const off = document.createElement('canvas');
      off.width = w;
      off.height = h;
      const ctx = off.getContext('2d');
      if (ctx) {
        if (variant.cssFilter) {
          ctx.filter = variant.cssFilter;
        }
        ctx.drawImage(img, 0, 0, w, h);
        ctx.filter = 'none';
      }
      canvasCache.set(key, off);
      pendingCache.delete(key);
      resolve(off);
    };
    img.onerror = () => {
      pendingCache.delete(key);
      reject(new Error(`Không thể tải texture cho ${item.name}`));
    };
    img.src = src;
  });

  pendingCache.set(key, promise);
  return promise;
}
