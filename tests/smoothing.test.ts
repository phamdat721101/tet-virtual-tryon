import { describe, expect, it } from 'vitest';
import { OneEuroFilter, PoseLandmarkSmoother } from '../src/engine/smoothing';

describe('OneEuroFilter and PoseLandmarkSmoother', () => {
  it('reduces high-frequency jitter on static signals', () => {
    const filter = new OneEuroFilter(1.2, 0.03);
    const noisy = [0.5, 0.52, 0.48, 0.51, 0.49, 0.505, 0.495];
    const outputs = noisy.map((v, idx) => filter.filter(v, idx * 16));
    const lastDelta = Math.abs(outputs[outputs.length - 1] - 0.5);
    expect(lastDelta).toBeLessThan(0.01);
  });

  it('tracks rapid intentional motion and resets cleanly', () => {
    const smoother = new PoseLandmarkSmoother();
    const first = smoother.smooth([{ x: 0.2, y: 0.3, z: 0, visibility: 1 }], 0);
    expect(first[0].x).toBeCloseTo(0.2);

    const moved = smoother.smooth([{ x: 0.8, y: 0.3, z: 0, visibility: 1 }], 33);
    expect(moved[0].x).toBeGreaterThan(0.3);

    smoother.reset();
    const afterReset = smoother.smooth([{ x: 0.1, y: 0.1, z: 0, visibility: 1 }], 66);
    expect(afterReset[0].x).toBeCloseTo(0.1);
  });
});
