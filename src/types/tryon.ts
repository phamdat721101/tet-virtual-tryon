export interface Point2D {
  x: number;
  y: number;
}

export interface Landmark3D {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

export type GarmentCategory = 'ao-dai' | 'outerwear' | 'tops' | 'accessories';
export type GarmentSlot = 'outfit' | 'accessory';
export type TryOnMode = 'live' | 'photo';

export interface GarmentAnchors {
  /** Normalized [0..1] horizontal position of garment's left shoulder seam (viewer's left when worn facing camera) */
  leftShoulderU: number;
  /** Normalized [0..1] horizontal position of garment's right shoulder seam */
  rightShoulderU: number;
  /** Normalized [0..1] vertical position of shoulder line */
  shoulderV: number;
  /** Normalized [0..1] vertical position of collar dip */
  collarV: number;
  /** Normalized [0..1] vertical position of bottom hem */
  hemV: number;
  /** Waist pinch/flare ratio (1.0 = straight, 0.86 = fitted ao dai waist, 1.12 = wide flare) */
  waistRatio: number;
  /** Hem flare ratio relative to shoulder span */
  hemRatio: number;
}

export interface GarmentFitAdjustment {
  scaleX: number;
  scaleY: number;
  offsetX: number; // normalized fraction of shoulder width
  offsetY: number; // normalized fraction of torso height
  rotationDeg: number;
  opacity: number;
  curveDepth: number; // 0..1 shoulder curvature
}

export interface GarmentColorVariant {
  id: string;
  label: string;
  primary: string;
  accent: string;
  /** Optional CSS filter (e.g. hue-rotate / saturate) applied when rasterizing real fabric textures */
  cssFilter?: string;
}

export interface GarmentItem {
  id: string;
  name: string;
  subtitle: string;
  category: GarmentCategory;
  slot: GarmentSlot;
  badge?: string;
  occasion: string;
  anchors: GarmentAnchors;
  defaultFit: GarmentFitAdjustment;
  variants: GarmentColorVariant[];
  /** Static studio PNG path (e.g. /garments/ao-dai-hoa-mai.png) */
  imageUrl?: string;
  /** Optional prompt description for AI generative VTON */
  aiDescription?: string;
  renderSvg?: (variant: GarmentColorVariant) => string;
  customDataUrl?: string;
  isCustom?: boolean;
}

export interface PinQuad {
  topLeft: Point2D;
  topRight: Point2D;
  bottomRight: Point2D;
  bottomLeft: Point2D;
}

export interface MeshGrid {
  cols: number;
  rows: number;
  /** Interleaved [x, y] canvas coordinates per vertex */
  positions: Float32Array;
  /** Interleaved [u, v] normalized [0..1] texture coordinates per vertex */
  uvs: Float32Array;
  /** Triangle indices (3 per triangle) */
  indices: Uint16Array;
}

export interface TrackingTelemetry {
  fps: number;
  poseDetected: boolean;
  virtualHipsUsed: boolean;
  segmentationActive: boolean;
  confidence: number;
  latencyMs: number;
  yawDeg: number;
}

export interface VtonProviderConfig {
  provider: 'hf-idm-vton' | 'fal-fashn' | 'fal-idm-vton';
  apiKey: string;
}
