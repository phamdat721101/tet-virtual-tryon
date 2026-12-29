import type { Landmark3D } from '../types/tryon';

/**
 * Low-pass filter used internally by the One-Euro adaptive jitter filter.
 */
class LowPassFilter {
  private initialized = false;
  private lastRaw = 0;
  private lastFiltered = 0;

  filter(value: number, alpha: number): number {
    if (!this.initialized) {
      this.initialized = true;
      this.lastRaw = value;
      this.lastFiltered = value;
      return value;
    }
    this.lastRaw = value;
    this.lastFiltered = alpha * value + (1 - alpha) * this.lastFiltered;
    return this.lastFiltered;
  }

  lastRawValue(): number {
    return this.lastRaw;
  }

  hasValue(): boolean {
    return this.initialized;
  }

  reset(): void {
    this.initialized = false;
    this.lastRaw = 0;
    this.lastFiltered = 0;
  }
}

function smoothingFactor(te: number, cutoff: number): number {
  const r = 2 * Math.PI * cutoff * te;
  return r / (r + 1);
}

/**
 * One-Euro Filter (Casiez et al.) — minimizes static AR jitter while keeping
 * fast body motion responsive without sluggish lag.
 */
export class OneEuroFilter {
  private readonly minCutoff: number;
  private readonly beta: number;
  private readonly dCutoff: number;
  private readonly xFilter = new LowPassFilter();
  private readonly dxFilter = new LowPassFilter();
  private lastTimestampMs: number | null = null;

  constructor(minCutoff = 1.4, beta = 0.04, dCutoff = 1.0) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
  }

  filter(value: number, timestampMs: number): number {
    if (this.lastTimestampMs === null || timestampMs <= this.lastTimestampMs) {
      this.lastTimestampMs = timestampMs;
      return this.xFilter.filter(value, 1.0);
    }

    const te = Math.max((timestampMs - this.lastTimestampMs) / 1000, 1 / 240);
    this.lastTimestampMs = timestampMs;

    const prevRaw = this.xFilter.hasValue() ? this.xFilter.lastRawValue() : value;
    const dx = (value - prevRaw) / te;
    const edx = this.dxFilter.filter(dx, smoothingFactor(te, this.dCutoff));
    const cutoff = this.minCutoff + this.beta * Math.abs(edx);
    return this.xFilter.filter(value, smoothingFactor(te, cutoff));
  }

  reset(): void {
    this.lastTimestampMs = null;
    this.xFilter.reset();
    this.dxFilter.reset();
  }
}

interface AxisFilters {
  x: OneEuroFilter;
  y: OneEuroFilter;
  z: OneEuroFilter;
}

/**
 * Smooths all 33 MediaPipe Pose landmarks over time in video mode.
 */
export class PoseLandmarkSmoother {
  private readonly filters = new Map<number, AxisFilters>();
  private readonly minCutoff: number;
  private readonly beta: number;

  constructor(minCutoff = 1.5, beta = 0.05) {
    this.minCutoff = minCutoff;
    this.beta = beta;
  }

  smooth(landmarks: Landmark3D[], timestampMs: number): Landmark3D[] {
    return landmarks.map((lm, idx) => {
      let axis = this.filters.get(idx);
      if (!axis) {
        axis = {
          x: new OneEuroFilter(this.minCutoff, this.beta),
          y: new OneEuroFilter(this.minCutoff, this.beta),
          z: new OneEuroFilter(this.minCutoff * 0.8, this.beta * 0.5),
        };
        this.filters.set(idx, axis);
      }

      return {
        x: axis.x.filter(lm.x, timestampMs),
        y: axis.y.filter(lm.y, timestampMs),
        z: axis.z.filter(lm.z, timestampMs),
        visibility: lm.visibility,
      };
    });
  }

  reset(): void {
    for (const axis of this.filters.values()) {
      axis.x.reset();
      axis.y.reset();
      axis.z.reset();
    }
    this.filters.clear();
  }
}
