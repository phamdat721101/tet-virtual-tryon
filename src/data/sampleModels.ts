import type { Landmark3D } from '../types/tryon';

export interface SampleModel {
  id: string;
  name: string;
  subtitle: string;
  imageUrl: string;
  /** Pre-calibrated anatomical fallback landmarks while MediaPipe loads */
  fallbackLandmarks: Landmark3D[];
}

function makeFallback(
  eyeY: number,
  noseY: number,
  shoulderY: number,
  leftSX: number,
  rightSX: number,
  hipY: number,
): Landmark3D[] {
  const arr: Landmark3D[] = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 0.2,
  }));
  arr[0] = { x: 0.5, y: noseY, z: -0.1, visibility: 0.98 };
  arr[2] = { x: 0.47, y: eyeY, z: -0.09, visibility: 0.98 };
  arr[5] = { x: 0.53, y: eyeY, z: -0.09, visibility: 0.98 };
  arr[7] = { x: 0.44, y: eyeY + 0.01, z: 0.02, visibility: 0.95 };
  arr[8] = { x: 0.56, y: eyeY + 0.01, z: 0.02, visibility: 0.95 };
  arr[11] = { x: leftSX, y: shoulderY, z: 0, visibility: 0.98 };
  arr[12] = { x: rightSX, y: shoulderY, z: 0, visibility: 0.98 };
  arr[23] = { x: leftSX + 0.04, y: hipY, z: 0, visibility: 0.9 };
  arr[24] = { x: rightSX - 0.04, y: hipY, z: 0, visibility: 0.9 };
  return arr;
}

export const SAMPLE_MODELS: SampleModel[] = [
  {
    id: 'demo-nu',
    name: 'Female Model · Studio',
    subtitle: 'Studio portrait · Ready for instant or AI try-on',
    imageUrl: '/models/model-nu.jpg',
    fallbackLandmarks: makeFallback(0.185, 0.21, 0.355, 0.31, 0.69, 0.74),
  },
  {
    id: 'demo-nam',
    name: 'Male Model · Studio',
    subtitle: 'Studio portrait · Ready for instant or AI try-on',
    imageUrl: '/models/model-nam.jpg',
    fallbackLandmarks: makeFallback(0.18, 0.205, 0.34, 0.29, 0.71, 0.73),
  },
];
