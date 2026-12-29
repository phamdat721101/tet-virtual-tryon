import type {
  ImageSegmenter,
  ImageSource,
  PoseLandmarker,
  PoseLandmarkerResult,
} from '@mediapipe/tasks-vision';

type MediaPipeModule = typeof import('@mediapipe/tasks-vision');

const POSE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
const SEGMENTER_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite';

export type VisionInitStage =
  | 'idle'
  | 'loading-wasm'
  | 'loading-pose'
  | 'loading-segmenter'
  | 'ready'
  | 'error';

export interface VisionDiagnostics {
  stage: VisionInitStage;
  delegate: 'GPU' | 'CPU';
  poseReady: boolean;
  segmentationReady: boolean;
  errorMessage?: string;
}

function detectWebGL2Support(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2'));
  } catch {
    return false;
  }
}

async function fetchModelBuffer(url: string, retries = 2, timeoutMs = 15000): Promise<Uint8Array> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status} loading model`);
      return new Uint8Array(await res.arrayBuffer());
    } catch (err) {
      lastErr = err;
      if (attempt === retries) break;
      await new Promise((r) => setTimeout(r, 400 * Math.pow(2, attempt)));
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr;
}

/**
 * Manages MediaPipe PoseLandmarker and ImageSegmenter.
 * Uses XNNPACK CPU delegate for static IMAGE inference so large uploaded photos
 * never trigger ANGLE/Metal GL_CONTEXT_LOST_KHR GPU-process crashes (black canvas),
 * while supporting GPU delegate with automatic CPU fallback for live VIDEO streams.
 */
export class VisionRuntime {
  private poseVideo: PoseLandmarker | null = null;
  private poseImage: PoseLandmarker | null = null;
  private segVideo: ImageSegmenter | null = null;
  private segImage: ImageSegmenter | null = null;
  private poseBuffer: Uint8Array | null = null;
  private segBuffer: Uint8Array | null = null;
  private mpPromise: Promise<MediaPipeModule> | null = null;
  private initPromise: Promise<VisionDiagnostics> | null = null;

  private loadMp(): Promise<MediaPipeModule> {
    if (!this.mpPromise) {
      this.mpPromise = import('@mediapipe/tasks-vision');
    }
    return this.mpPromise;
  }
  private diagnostics: VisionDiagnostics = {
    stage: 'idle',
    delegate: 'CPU',
    poseReady: false,
    segmentationReady: false,
  };

  getDiagnostics(): VisionDiagnostics {
    return this.diagnostics;
  }

  async ensureInitialized(
    mode: 'IMAGE' | 'VIDEO' = 'IMAGE',
    onStage?: (d: VisionDiagnostics) => void,
  ): Promise<VisionDiagnostics> {
    if (this.diagnostics.stage === 'ready') {
      if (mode === 'VIDEO' && !this.poseVideo && this.poseBuffer) {
        await this.ensureVideoRunners(onStage);
      }
      return this.diagnostics;
    }
    if (this.initPromise) {
      const d = await this.initPromise;
      if (mode === 'VIDEO' && !this.poseVideo && this.poseBuffer) {
        await this.ensureVideoRunners(onStage);
      }
      return d;
    }

    this.initPromise = (async () => {
      const emit = (patch: Partial<VisionDiagnostics>) => {
        this.diagnostics = { ...this.diagnostics, ...patch };
        onStage?.(this.diagnostics);
      };

      try {
        emit({ stage: 'loading-wasm', errorMessage: undefined });
        const mp = await this.loadMp();
        const vision = await mp.FilesetResolver.forVisionTasks('/wasm');

        emit({ stage: 'loading-pose' });
        this.poseBuffer = await fetchModelBuffer(POSE_MODEL_URL);

        // Static photo pose uses CPU XNNPACK: ~35ms once, immune to GPU GL_CONTEXT_LOST_KHR
        this.poseImage = await mp.PoseLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetBuffer: this.poseBuffer.slice(), delegate: 'CPU' },
          runningMode: 'IMAGE',
          numPoses: 1,
          minPoseDetectionConfidence: 0.4,
          minPosePresenceConfidence: 0.4,
          minTrackingConfidence: 0.4,
        });

        let activeDelegate: 'GPU' | 'CPU' = 'CPU';
        if (mode === 'VIDEO') {
          activeDelegate = await this.createVideoPose(mp, vision);
        }

        emit({ stage: 'loading-segmenter', delegate: activeDelegate, poseReady: true });

        let segmentationReady = false;
        try {
          this.segBuffer = await fetchModelBuffer(SEGMENTER_MODEL_URL);
          this.segImage = await mp.ImageSegmenter.createFromOptions(vision, {
            baseOptions: { modelAssetBuffer: this.segBuffer.slice(), delegate: 'CPU' },
            runningMode: 'IMAGE',
            outputCategoryMask: true,
            outputConfidenceMasks: false,
          });
          if (mode === 'VIDEO') {
            this.segVideo = await mp.ImageSegmenter.createFromOptions(vision, {
              baseOptions: { modelAssetBuffer: this.segBuffer.slice(), delegate: activeDelegate },
              runningMode: 'VIDEO',
              outputCategoryMask: true,
              outputConfidenceMasks: false,
            });
          }
          segmentationReady = true;
        } catch {
          segmentationReady = false;
        }

        emit({
          stage: 'ready',
          delegate: activeDelegate,
          poseReady: true,
          segmentationReady,
        });
        return this.diagnostics;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Không thể khởi tạo MediaPipe Vision.';
        emit({ stage: 'error', errorMessage: message });
        this.initPromise = null;
        return this.diagnostics;
      }
    })();

    return this.initPromise;
  }

  private async createVideoPose(
    mp: MediaPipeModule,
    vision: Awaited<ReturnType<MediaPipeModule['FilesetResolver']['forVisionTasks']>>,
  ): Promise<'GPU' | 'CPU'> {
    if (!this.poseBuffer) return 'CPU';
    const tryGpu = detectWebGL2Support();
    if (tryGpu) {
      try {
        this.poseVideo = await mp.PoseLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetBuffer: this.poseBuffer.slice(), delegate: 'GPU' },
          runningMode: 'VIDEO',
          numPoses: 1,
          minPoseDetectionConfidence: 0.45,
          minPosePresenceConfidence: 0.45,
          minTrackingConfidence: 0.45,
        });
        return 'GPU';
      } catch {
        // Fall back to CPU cleanly
      }
    }
    this.poseVideo = await mp.PoseLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetBuffer: this.poseBuffer.slice(), delegate: 'CPU' },
      runningMode: 'VIDEO',
      numPoses: 1,
      minPoseDetectionConfidence: 0.45,
      minPosePresenceConfidence: 0.45,
      minTrackingConfidence: 0.45,
    });
    return 'CPU';
  }

  private async ensureVideoRunners(onStage?: (d: VisionDiagnostics) => void): Promise<void> {
    if (this.poseVideo) return;
    try {
      const mp = await this.loadMp();
      const vision = await mp.FilesetResolver.forVisionTasks('/wasm');
      const delegate = await this.createVideoPose(mp, vision);
      if (this.segBuffer && !this.segVideo) {
        this.segVideo = await mp.ImageSegmenter.createFromOptions(vision, {
          baseOptions: { modelAssetBuffer: this.segBuffer.slice(), delegate },
          runningMode: 'VIDEO',
          outputCategoryMask: true,
          outputConfidenceMasks: false,
        }).catch(() => null);
      }
      this.diagnostics = { ...this.diagnostics, delegate };
      onStage?.(this.diagnostics);
    } catch {
      // Keep CPU image mode operational
    }
  }

  detectPoseVideo(frame: ImageSource, timestampMs: number): PoseLandmarkerResult | null {
    if (!this.poseVideo) return null;
    try {
      return this.poseVideo.detectForVideo(frame, timestampMs);
    } catch {
      return null;
    }
  }

  detectPoseImage(image: ImageSource): PoseLandmarkerResult | null {
    if (!this.poseImage) return null;
    try {
      return this.poseImage.detect(image);
    } catch {
      return null;
    }
  }

  segmentVideo(
    frame: ImageSource,
    timestampMs: number,
    onMask: (mask: Uint8Array, width: number, height: number) => void,
  ): void {
    if (!this.segVideo) return;
    try {
      this.segVideo.segmentForVideo(frame, timestampMs, (result) => {
        try {
          const cat = result.categoryMask;
          if (cat) onMask(cat.getAsUint8Array(), cat.width, cat.height);
        } finally {
          result.close();
        }
      });
    } catch {
      // Non-fatal
    }
  }

  segmentImage(
    image: ImageSource,
    onMask: (mask: Uint8Array, width: number, height: number) => void,
  ): void {
    if (!this.segImage) return;
    try {
      this.segImage.segment(image, (result) => {
        try {
          const cat = result.categoryMask;
          if (cat) onMask(cat.getAsUint8Array(), cat.width, cat.height);
        } finally {
          result.close();
        }
      });
    } catch {
      // Non-fatal
    }
  }

  dispose(): void {
    this.poseVideo?.close();
    this.poseImage?.close();
    this.segVideo?.close();
    this.segImage?.close();
    this.poseVideo = null;
    this.poseImage = null;
    this.segVideo = null;
    this.segImage = null;
    this.poseBuffer = null;
    this.segBuffer = null;
    this.initPromise = null;
    this.diagnostics = {
      stage: 'idle',
      delegate: 'CPU',
      poseReady: false,
      segmentationReady: false,
    };
  }
}

export const visionRuntime = new VisionRuntime();
