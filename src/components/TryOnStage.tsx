import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {
  Camera,
  ImagePlus,
  Sparkles,
  UserCheck,
  VideoOff,
  Loader2,
  Link2,
  Wand2,
  RotateCcw,
  SplitSquareHorizontal,
} from 'lucide-react';
import type {
  GarmentColorVariant,
  GarmentFitAdjustment,
  GarmentItem,
  Landmark3D,
  PinQuad,
  Point2D,
  TrackingTelemetry,
  TryOnMode,
} from '../types/tryon';
import type { SampleModel } from '../data/sampleModels';
import { PoseLandmarkSmoother } from '../engine/smoothing';
import {
  buildSubdividedMesh,
  computeAccessoryPlacement,
  computeTorsoQuad,
  type TorsoFitResult,
} from '../engine/poseFit';
import {
  drawSkeletonDebug,
  OcclusionCompositor,
  renderAccessoryOverlay,
  renderGarmentMesh,
} from '../engine/meshWarp';
import { getGarmentPreviewUrl, loadGarmentImage } from '../engine/textureCache';
import { visionRuntime, type VisionDiagnostics } from '../engine/visionService';

export type StageSource = 'sample' | 'webcam' | 'photo';

export interface SnapshotCapture {
  beforeUrl: string;
  afterUrl: string;
  framedAfterUrl: string;
}

export interface TryOnStageHandle {
  captureSnapshot: () => SnapshotCapture | null;
  getPersonPhotoDataUrl: () => string | null;
}

interface TryOnStageProps {
  mode: TryOnMode;
  source: StageSource;
  sampleModel: SampleModel;
  uploadedPhotoUrl: string | null;
  aiVtonResultUrl: string | null;
  activeOutfit: GarmentItem;
  outfitVariant: GarmentColorVariant;
  activeAccessory: GarmentItem | null;
  accessoryVariant: GarmentColorVariant | null;
  fit: GarmentFitAdjustment;
  occlusionEnabled: boolean;
  mirrorX: boolean;
  debugSkeleton: boolean;
  manualPinsEnabled: boolean;
  manualPins: PinQuad | null;
  onManualPinsChange: (pins: PinQuad) => void;
  onStartWebcam: () => void;
  onStopWebcam: () => void;
  onWebcamError: (msg: string | null) => void;
  onUploadPhoto: (file: File) => void;
  onUploadPhotoUrl: (url: string) => void;
  onSwitchToSample: () => void;
  onTakeSnapshot: () => void;
  webcamError: string | null;
  onTelemetry: (t: TrackingTelemetry) => void;
  aiPrompt: string;
  onChangeAiPrompt: (prompt: string) => void;
  aiVtonBusy: boolean;
  aiVtonError: string | null;
  vtonProviderLabel: string;
  onRunAiVton: () => void;
  onClearAiVton: () => void;
}

const STAGE_W = 800;
const STAGE_H = 600;

function addTetGreetingFrame(sourceCanvas: HTMLCanvasElement): string {
  const out = document.createElement('canvas');
  out.width = sourceCanvas.width;
  out.height = sourceCanvas.height;
  const ctx = out.getContext('2d');
  if (!ctx) return sourceCanvas.toDataURL('image/png');

  ctx.drawImage(sourceCanvas, 0, 0);

  // Festive border
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 10;
  ctx.strokeRect(12, 12, out.width - 24, out.height - 24);
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 3;
  ctx.strokeRect(20, 20, out.width - 40, out.height - 40);

  // Bottom greeting banner
  const barH = 56;
  ctx.fillStyle = 'rgba(127, 29, 29, 0.88)';
  ctx.fillRect(22, out.height - barH - 22, out.width - 44, barH);
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.7)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(22, out.height - barH - 22, out.width - 44, barH);

  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 20px "Playfair Display", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    'XUÂN ĐINH MÙI 2027 · CHÚC MỪNG NĂM MỚI · AN KHANG THỊNH VƯỢNG',
    out.width / 2,
    out.height - 44,
  );

  return out.toDataURL('image/png');
}

export const TryOnStage = forwardRef<TryOnStageHandle, TryOnStageProps>(function TryOnStage(
  {
    source,
    sampleModel,
    uploadedPhotoUrl,
    aiVtonResultUrl,
    activeOutfit,
    outfitVariant,
    activeAccessory,
    accessoryVariant,
    fit,
    occlusionEnabled,
    mirrorX,
    debugSkeleton,
    manualPinsEnabled,
    manualPins,
    onManualPinsChange,
    onStartWebcam,
    onStopWebcam,
    onWebcamError,
    onUploadPhoto,
    onUploadPhotoUrl,
    onSwitchToSample,
    onTakeSnapshot,
    webcamError,
    onTelemetry,
    aiPrompt,
    onChangeAiPrompt,
    aiVtonBusy,
    aiVtonError,
    vtonProviderLabel,
    onRunAiVton,
    onClearAiVton,
  },
  ref,
) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const beforeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const photoImgRef = useRef<HTMLImageElement | null>(null);
  const sampleImgRef = useRef<HTMLImageElement | null>(null);
  const aiResultImgRef = useRef<HTMLImageElement | null>(null);

  const [visionDiag, setVisionDiag] = useState<VisionDiagnostics>(() =>
    visionRuntime.getDiagnostics(),
  );
  const [draggingPin, setDraggingPin] = useState<keyof PinQuad | null>(null);
  const [noPoseInPhoto, setNoPoseInPhoto] = useState(false);
  const [photoLoadError, setPhotoLoadError] = useState<string | null>(null);
  const [sampleImgLoaded, setSampleImgLoaded] = useState(false);
  const [urlPopoverOpen, setUrlPopoverOpen] = useState(false);
  const [personUrlInput, setPersonUrlInput] = useState('');
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [aiComparePct, setAiComparePct] = useState(100);
  const latestAutoQuadRef = useRef<PinQuad | null>(null);
  const lastDrawnRectRef = useRef({ dx: 0, dy: 0, drawW: STAGE_W, drawH: STAGE_H });
  const aiComparePctRef = useRef(aiComparePct);
  aiComparePctRef.current = aiComparePct;

  const outfitImgRef = useRef<HTMLCanvasElement | null>(null);
  const accessoryImgRef = useRef<HTMLCanvasElement | null>(null);

  const smootherRef = useRef(new PoseLandmarkSmoother(1.5, 0.05));
  const occlusionRef = useRef(new OcclusionCompositor());
  const cachedMaskRef = useRef<{
    data: Uint8Array;
    width: number;
    height: number;
  } | null>(null);

  const stateRef = useRef({
    source,
    sampleModel,
    activeOutfit,
    activeAccessory,
    fit,
    occlusionEnabled,
    mirrorX,
    debugSkeleton,
    manualPinsEnabled,
    manualPins,
    aiVtonResultUrl,
    onManualPinsChange,
    onWebcamError,
    onTelemetry,
  });

  stateRef.current = {
    source,
    sampleModel,
    activeOutfit,
    activeAccessory,
    fit,
    occlusionEnabled,
    mirrorX,
    debugSkeleton,
    manualPinsEnabled,
    manualPins,
    aiVtonResultUrl,
    onManualPinsChange,
    onWebcamError,
    onTelemetry,
  };

  useImperativeHandle(ref, () => ({
    captureSnapshot: () => {
      const mainCanvas = canvasRef.current;
      const beforeCanvas = beforeCanvasRef.current;
      if (!mainCanvas || !beforeCanvas) return null;
      return {
        beforeUrl: beforeCanvas.toDataURL('image/png'),
        afterUrl: mainCanvas.toDataURL('image/png'),
        framedAfterUrl: addTetGreetingFrame(mainCanvas),
      };
    },
    getPersonPhotoDataUrl: () => {
      const beforeCanvas = beforeCanvasRef.current;
      if (!beforeCanvas) return null;
      const { dx, dy, drawW, drawH } = lastDrawnRectRef.current;
      if (stateRef.current.source !== 'webcam' && drawW > 80 && drawH > 80) {
        const crop = document.createElement('canvas');
        crop.width = Math.round(drawW);
        crop.height = Math.round(drawH);
        const cCtx = crop.getContext('2d');
        if (cCtx) {
          cCtx.drawImage(
            beforeCanvas,
            dx,
            dy,
            drawW,
            drawH,
            0,
            0,
            crop.width,
            crop.height,
          );
          return crop.toDataURL('image/jpeg', 0.92);
        }
      }
      return beforeCanvas.toDataURL('image/jpeg', 0.92);
    },
  }));

  // Preload active outfit texture
  useEffect(() => {
    let cancelled = false;
    loadGarmentImage(activeOutfit, outfitVariant)
      .then((img) => {
        if (!cancelled) outfitImgRef.current = img;
      })
      .catch(() => {
        if (!cancelled) outfitImgRef.current = null;
      });
    return () => {
      cancelled = true;
    };
  }, [activeOutfit, outfitVariant]);

  // Preload active accessory texture
  useEffect(() => {
    if (!activeAccessory || !accessoryVariant) {
      accessoryImgRef.current = null;
      return;
    }
    let cancelled = false;
    loadGarmentImage(activeAccessory, accessoryVariant)
      .then((img) => {
        if (!cancelled) accessoryImgRef.current = img;
      })
      .catch(() => {
        if (!cancelled) accessoryImgRef.current = null;
      });
    return () => {
      cancelled = true;
    };
  }, [activeAccessory, accessoryVariant]);

  // Load demo studio model photo
  useEffect(() => {
    let cancelled = false;
    setSampleImgLoaded(false);
    const img = new Image();
    img.onload = () => {
      if (!cancelled) {
        sampleImgRef.current = img;
        cachedMaskRef.current = null;
        setSampleImgLoaded(true);
      }
    };
    img.src = sampleModel.imageUrl;
    return () => {
      cancelled = true;
    };
  }, [sampleModel]);

  // Load uploaded photo image element
  useEffect(() => {
    setNoPoseInPhoto(false);
    setPhotoLoadError(null);
    if (!uploadedPhotoUrl) {
      photoImgRef.current = null;
      return;
    }
    let cancelled = false;
    const img = new Image();
    if (/^https?:\/\//i.test(uploadedPhotoUrl)) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      if (!cancelled) {
        photoImgRef.current = img;
        cachedMaskRef.current = null;
      }
    };
    img.onerror = () => {
      if (!cancelled) {
        photoImgRef.current = null;
        setPhotoLoadError(
          'Không giải mã được ảnh này (file .HEIC hoặc URL chặn CORS — hãy chọn JPG/PNG hoặc tải file về máy).',
        );
      }
    };
    img.src = uploadedPhotoUrl;
    return () => {
      cancelled = true;
    };
  }, [uploadedPhotoUrl]);

  // Load AI VTON output image if generated
  useEffect(() => {
    if (!aiVtonResultUrl) {
      aiResultImgRef.current = null;
      return;
    }
    setAiComparePct(100);
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!cancelled) aiResultImgRef.current = img;
    };
    img.src = aiVtonResultUrl;
    return () => {
      cancelled = true;
    };
  }, [aiVtonResultUrl]);

  // Initialize MediaPipe Vision (slightly deferred in sample mode so hero photos paint first)
  useEffect(() => {
    const delayMs = source === 'sample' ? 350 : 0;
    const timer = setTimeout(() => {
      visionRuntime
        .ensureInitialized(source === 'webcam' ? 'VIDEO' : 'IMAGE', setVisionDiag)
        .then(setVisionDiag);
    }, delayMs);
    return () => clearTimeout(timer);
  }, [source]);

  // Manage webcam MediaStream lifecycle
  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;

    if (source !== 'webcam') {
      if (videoRef.current) videoRef.current.srcObject = null;
      return;
    }

    smootherRef.current.reset();
    cachedMaskRef.current = null;

    navigator.mediaDevices
      .getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
        audio: false,
      })
      .then((s) => {
        if (cancelled) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          videoRef.current.play().catch(() => {});
        }
      })
      .catch((err) => {
        if (cancelled) return;
        const msg =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Bạn đã từ chối quyền Camera. Hãy cấp quyền trình duyệt hoặc thử chế độ Ảnh / Mẫu Demo.'
            : 'Không thể mở Camera (thiết bị bận hoặc không có webcam). Bạn có thể tải ảnh hoặc dùng Mẫu Demo.';
        stateRef.current.onWebcamError(msg);
      });

    return () => {
      cancelled = true;
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, [source]);

  // Main 60 FPS Render & AR Tracking Loop
  useEffect(() => {
    if (!beforeCanvasRef.current) {
      const c = document.createElement('canvas');
      c.width = STAGE_W;
      c.height = STAGE_H;
      beforeCanvasRef.current = c;
    }

    let rafId = 0;
    let lastVideoTime = -1;
    let frameCounter = 0;
    let fpsFrames = 0;
    let fpsWindowStart = performance.now();
    let currentFps = 60;
    let lastDrawnKey: string | null = null;
    let lastDrawnImg: HTMLImageElement | null = null;
    let lastDrawnRect = { dx: 0, dy: 0, drawW: STAGE_W, drawH: STAGE_H };
    let lastPoseKey: string | null = null;
    let lastSegKey: string | null = null;
    let cachedStaticLandmarks: Landmark3D[] | null = null;

    const renderFrame = (now: number) => {
      const canvas = canvasRef.current;
      const beforeCanvas = beforeCanvasRef.current;
      if (!canvas || !beforeCanvas) {
        rafId = requestAnimationFrame(renderFrame);
        return;
      }

      const ctx = canvas.getContext('2d');
      const bCtx = beforeCanvas.getContext('2d');
      if (!ctx || !bCtx) {
        rafId = requestAnimationFrame(renderFrame);
        return;
      }

      const st = stateRef.current;
      const startMs = performance.now();
      frameCounter++;

      let landmarks: Landmark3D[] | null = null;
      let segSource: CanvasImageSource | null = null;
      let effectiveMirror = false;

      if (st.source === 'sample' || st.source === 'photo') {
        const img = st.source === 'photo' ? photoImgRef.current : sampleImgRef.current;
        if (img && img.complete && img.naturalWidth > 0) {
          const imgKey = `${st.source}:${st.source === 'sample' ? st.sampleModel.id : ''}:${img.src}`;
          if (lastDrawnKey !== imgKey || lastDrawnImg !== img) {
            lastDrawnKey = imgKey;
            lastDrawnImg = img;
            lastPoseKey = null;
            lastSegKey = null;
            cachedStaticLandmarks = null;

            // Contain-fit portrait or uploaded photo inside 800x600 stage once per load
            const pRatio = img.naturalWidth / img.naturalHeight;
            const cRatio = STAGE_W / STAGE_H;
            let drawW = STAGE_W;
            let drawH = STAGE_H;
            let dx = 0;
            let dy = 0;
            if (pRatio > cRatio) {
              drawH = STAGE_W / pRatio;
              dy = (STAGE_H - drawH) / 2;
            } else {
              drawW = STAGE_H * pRatio;
              dx = (STAGE_W - drawW) / 2;
            }
            lastDrawnRect = { dx, dy, drawW, drawH };
            lastDrawnRectRef.current = lastDrawnRect;
            bCtx.fillStyle = '#120b0d';
            bCtx.fillRect(0, 0, STAGE_W, STAGE_H);
            bCtx.drawImage(img, dx, dy, drawW, drawH);
          }

          const { dx, dy, drawW, drawH } = lastDrawnRect;

          if (st.aiVtonResultUrl && aiResultImgRef.current?.complete) {
            const splitX = dx + (drawW * aiComparePctRef.current) / 100;
            ctx.fillStyle = '#120b0d';
            ctx.fillRect(0, 0, STAGE_W, STAGE_H);
            ctx.drawImage(beforeCanvas, 0, 0);
            ctx.save();
            ctx.beginPath();
            ctx.rect(dx, dy, Math.max(0, splitX - dx), drawH);
            ctx.clip();
            ctx.drawImage(aiResultImgRef.current, dx, dy, drawW, drawH);
            ctx.restore();
            if (aiComparePctRef.current > 2 && aiComparePctRef.current < 98) {
              ctx.strokeStyle = '#facc15';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.moveTo(splitX, dy);
              ctx.lineTo(splitX, dy + drawH);
              ctx.stroke();
            }
          } else {
            ctx.clearRect(0, 0, STAGE_W, STAGE_H);
            ctx.drawImage(beforeCanvas, 0, 0);

            const diag = visionRuntime.getDiagnostics();
            if (lastPoseKey !== imgKey && diag.poseReady) {
              lastPoseKey = imgKey;
              const poseRes = visionRuntime.detectPoseImage(beforeCanvas);
              if (poseRes?.landmarks?.[0]) {
                cachedStaticLandmarks = poseRes.landmarks[0];
                if (st.source === 'photo') setNoPoseInPhoto(false);
              } else {
                cachedStaticLandmarks = null;
                if (st.source === 'photo') setNoPoseInPhoto(true);
              }
            }
            if (lastSegKey !== imgKey && diag.segmentationReady) {
              lastSegKey = imgKey;
              visionRuntime.segmentImage(beforeCanvas, (mask, mw, mh) => {
                cachedMaskRef.current = {
                  data: new Uint8Array(mask),
                  width: mw,
                  height: mh,
                };
              });
            }
            landmarks =
              cachedStaticLandmarks ??
              (st.source === 'sample' ? st.sampleModel.fallbackLandmarks : null);
            segSource = beforeCanvas;
          }
        } else {
          ctx.fillStyle = '#140c0e';
          ctx.fillRect(0, 0, STAGE_W, STAGE_H);
        }
      } else if (st.source === 'webcam') {
        lastDrawnKey = null;
        const video = videoRef.current;
        effectiveMirror = st.mirrorX;
        if (video && video.readyState >= 2 && video.videoWidth > 0) {
          // Cover-fit webcam inside 800x600 canvas
          const vRatio = video.videoWidth / video.videoHeight;
          const cRatio = STAGE_W / STAGE_H;
          let drawW = STAGE_W;
          let drawH = STAGE_H;
          let dx = 0;
          let dy = 0;
          if (vRatio > cRatio) {
            drawW = STAGE_H * vRatio;
            dx = (STAGE_W - drawW) / 2;
          } else {
            drawH = STAGE_W / vRatio;
            dy = (STAGE_H - drawH) / 2;
          }

          bCtx.save();
          bCtx.clearRect(0, 0, STAGE_W, STAGE_H);
          if (effectiveMirror) {
            bCtx.translate(STAGE_W, 0);
            bCtx.scale(-1, 1);
          }
          bCtx.drawImage(video, dx, dy, drawW, drawH);
          bCtx.restore();

          ctx.clearRect(0, 0, STAGE_W, STAGE_H);
          ctx.drawImage(beforeCanvas, 0, 0);

          if (video.currentTime !== lastVideoTime) {
            lastVideoTime = video.currentTime;
            const poseRes = visionRuntime.detectPoseVideo(video, now);
            if (poseRes?.landmarks?.[0]) {
              // Remap normalized video coordinates to cover-fitted canvas coordinates
              const remapped = poseRes.landmarks[0].map((lm) => ({
                x: (dx + lm.x * drawW) / STAGE_W,
                y: (dy + lm.y * drawH) / STAGE_H,
                z: lm.z,
                visibility: lm.visibility,
              }));
              landmarks = smootherRef.current.smooth(remapped, now);
            }
            if (st.occlusionEnabled && frameCounter % 2 === 0) {
              visionRuntime.segmentVideo(video, now, (mask, mw, mh) => {
                cachedMaskRef.current = {
                  data: new Uint8Array(mask),
                  width: mw,
                  height: mh,
                };
              });
            }
          } else if (poseFallbackRef.current) {
            landmarks = poseFallbackRef.current;
          }
          segSource = beforeCanvas;
        } else {
          ctx.fillStyle = '#140c0e';
          ctx.fillRect(0, 0, STAGE_W, STAGE_H);
          ctx.fillStyle = '#fde68a';
          ctx.font = '600 16px "Be Vietnam Pro", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('Đang kết nối Camera...', STAGE_W / 2, STAGE_H / 2);
        }
      }

      if (landmarks) {
        poseFallbackRef.current = landmarks;
      }

      // Compute outfit quad (from pose or manual pins in photo mode)
      let torsoFit: TorsoFitResult | null = null;
      if (landmarks) {
        torsoFit = computeTorsoQuad(
          landmarks,
          STAGE_W,
          STAGE_H,
          effectiveMirror,
          st.activeOutfit.anchors,
          st.fit,
        );
      }

      const activeQuad =
        st.source === 'photo' && st.manualPinsEnabled && st.manualPins
          ? st.manualPins
          : torsoFit?.quad ??
            (st.source === 'photo'
              ? {
                  topLeft: { x: 270, y: 150 },
                  topRight: { x: 530, y: 150 },
                  bottomRight: { x: 550, y: 460 },
                  bottomLeft: { x: 250, y: 460 },
                }
              : null);

      if (torsoFit) {
        latestAutoQuadRef.current = torsoFit.quad;
      }

      const skipOutfitMesh =
        (st.source === 'photo' || st.source === 'sample') && Boolean(st.aiVtonResultUrl);

      if (!skipOutfitMesh && activeQuad && outfitImgRef.current) {
        const mesh = buildSubdividedMesh(
          activeQuad,
          st.activeOutfit.anchors,
          st.fit.curveDepth,
          10,
          12,
        );
        renderGarmentMesh(ctx, outfitImgRef.current, mesh, st.fit.opacity);
      }

      // Composite user face + hair above collar if multiclass segmentation mask is active
      if (
        !skipOutfitMesh &&
        st.occlusionEnabled &&
        segSource &&
        cachedMaskRef.current
      ) {
        const neckCutoffNorm = torsoFit
          ? Math.max(
              0.24,
              Math.min(0.46, (torsoFit.shoulderMid.y - torsoFit.shoulderSpanPx * 0.04) / STAGE_H),
            )
          : 0.34;
        occlusionRef.current.apply(
          ctx,
          segSource,
          cachedMaskRef.current.data,
          cachedMaskRef.current.width,
          cachedMaskRef.current.height,
          STAGE_W,
          STAGE_H,
          false, // beforeCanvas is already mirrored
          false,
          neckCutoffNorm,
        );
      }

      // Layer Tet Accessory (Eyewear / Non La / Scarf)
      if (!skipOutfitMesh && landmarks && st.activeAccessory && accessoryImgRef.current) {
        const accPlacement = computeAccessoryPlacement(
          landmarks,
          STAGE_W,
          STAGE_H,
          effectiveMirror,
          st.activeAccessory.id,
          st.fit,
        );
        if (accPlacement) {
          renderAccessoryOverlay(ctx, accessoryImgRef.current, accPlacement, st.fit.opacity);
        }
      }

      if (st.debugSkeleton && landmarks) {
        const corners: [Point2D, Point2D, Point2D, Point2D] | undefined = activeQuad
          ? [
              activeQuad.topLeft,
              activeQuad.topRight,
              activeQuad.bottomRight,
              activeQuad.bottomLeft,
            ]
          : undefined;
        drawSkeletonDebug(
          ctx,
          landmarks,
          STAGE_W,
          STAGE_H,
          effectiveMirror,
          corners,
          torsoFit?.virtualHipsUsed ?? false,
        );
      }

      fpsFrames++;
      if (now - fpsWindowStart >= 500) {
        currentFps = Math.round((fpsFrames * 1000) / (now - fpsWindowStart));
        fpsFrames = 0;
        fpsWindowStart = now;

        st.onTelemetry({
          fps: currentFps,
          poseDetected: Boolean(landmarks),
          virtualHipsUsed: torsoFit?.virtualHipsUsed ?? false,
          segmentationActive: Boolean(st.occlusionEnabled && cachedMaskRef.current),
          confidence: torsoFit?.confidence ?? 0,
          latencyMs: Math.round((performance.now() - startMs) * 10) / 10,
          yawDeg: Math.round(torsoFit?.yawDeg ?? 0),
        });
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    const poseFallbackRef = { current: null as Landmark3D[] | null };
    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Dragging 4-corner pins in Photo Mode
  const displayedPins = manualPins ?? latestAutoQuadRef.current ?? {
    topLeft: { x: 270, y: 150 },
    topRight: { x: 530, y: 150 },
    bottomRight: { x: 550, y: 460 },
    bottomLeft: { x: 250, y: 460 },
  };

  const toStageCoords = (clientX: number, clientY: number): Point2D => {
    const el = canvasRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(STAGE_W, ((clientX - rect.left) / rect.width) * STAGE_W)),
      y: Math.max(0, Math.min(STAGE_H, ((clientY - rect.top) / rect.height) * STAGE_H)),
    };
  };

  return (
    <div className="relative overflow-hidden rounded-2xl border border-border-subtle bg-bg-panel shadow-2xl">
      {/* Hidden video element feeding MediaPipe */}
      <video ref={videoRef} playsInline muted className="hidden" />

      {/* Top HUD */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-bg-base/80 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={source === 'webcam' ? onStopWebcam : onStartWebcam}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
              source === 'webcam'
                ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/30 hover:bg-emerald-500'
                : 'bg-tet-red text-white shadow-sm shadow-tet-red/30 hover:bg-tet-red-bright'
            }`}
          >
            {source === 'webcam' ? (
              <>
                <VideoOff className="size-3.5" />
                Tắt Camera
              </>
            ) : (
              <>
                <Camera className="size-3.5" />
                Bật Camera Real-Time
              </>
            )}
          </button>

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-border-subtle bg-bg-elevated px-3 py-1.5 text-xs font-medium text-text-primary transition hover:border-tet-gold/50">
            <ImagePlus className="size-3.5 text-tet-gold" />
            <span>Tải Ảnh Của Bạn</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) onUploadPhoto(f);
              }}
            />
          </label>

          <button
            type="button"
            onClick={() => setUrlPopoverOpen((v) => !v)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-border-subtle bg-bg-elevated px-3 py-1.5 text-xs font-medium text-text-muted transition hover:border-tet-gold/40 hover:text-text-primary"
          >
            <Link2 className="size-3.5 text-tet-gold" />
            <span>Dán Link Ảnh</span>
          </button>

          {source !== 'sample' && (
            <button
              type="button"
              onClick={onSwitchToSample}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-border-subtle bg-bg-elevated px-3 py-1.5 text-xs font-medium text-text-muted hover:text-text-primary"
            >
              <UserCheck className="size-3.5" />
              Mẫu Thử Demo
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onTakeSnapshot}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-tet-gold/50 bg-tet-gold/15 px-3.5 py-1.5 text-xs font-semibold text-tet-gold transition hover:bg-tet-gold/25"
        >
          <Sparkles className="size-3.5" />
          Chụp Ảnh Tết & So Sánh
        </button>
      </div>

      {/* Optional Add-by-URL inline bar (Picsart Add a URL parity) */}
      {urlPopoverOpen && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!personUrlInput.trim()) return;
            onUploadPhotoUrl(personUrlInput);
            setPersonUrlInput('');
            setUrlPopoverOpen(false);
          }}
          className="flex flex-wrap items-center gap-2 border-b border-border-subtle bg-bg-elevated/90 px-4 py-2 text-xs"
        >
          <input
            type="url"
            value={personUrlInput}
            onChange={(e) => setPersonUrlInput(e.target.value)}
            placeholder="Dán URL ảnh người (https://.../portrait.jpg)"
            className="min-w-52 flex-1 rounded-lg border border-border-subtle bg-bg-base px-3 py-1.5 text-xs text-text-primary placeholder:text-text-muted/60"
          />
          <button
            type="submit"
            className="cursor-pointer rounded-lg bg-tet-gold px-3 py-1.5 font-semibold text-bg-base hover:brightness-110"
          >
            Dùng Ảnh Này
          </button>
          <button
            type="button"
            onClick={() => setUrlPopoverOpen(false)}
            className="cursor-pointer rounded-lg border border-border-subtle px-2.5 py-1.5 text-text-muted hover:text-text-primary"
          >
            Đóng
          </button>
        </form>
      )}

      {/* Main AR Stage Canvas (supports Drag & Drop file upload) */}
      <div
        className={`relative aspect-[4/3] w-full bg-black select-none ${
          isDraggingFile ? 'ring-2 ring-tet-gold ring-inset' : ''
        }`}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDraggingFile(true);
        }}
        onDragLeave={() => setIsDraggingFile(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDraggingFile(false);
          const f = e.dataTransfer.files?.[0];
          if (f && f.type.startsWith('image/')) onUploadPhoto(f);
        }}
        onPointerMove={(e) => {
          if (!draggingPin || !displayedPins) return;
          const pt = toStageCoords(e.clientX, e.clientY);
          onManualPinsChange({
            ...displayedPins,
            [draggingPin]: pt,
          });
        }}
        onPointerUp={() => setDraggingPin(null)}
        onPointerLeave={() => setDraggingPin(null)}
      >
        <canvas
          ref={canvasRef}
          width={STAGE_W}
          height={STAGE_H}
          className="h-full w-full object-contain"
        />

        {/* Draggable 4-corner pin handles in Photo Mode */}
        {source === 'photo' && manualPinsEnabled && displayedPins && (
          <div className="absolute inset-0">
            {(['topLeft', 'topRight', 'bottomRight', 'bottomLeft'] as Array<keyof PinQuad>).map(
              (key) => {
                const pt = displayedPins[key];
                return (
                  <button
                    key={key}
                    type="button"
                    aria-label={`Pin ${key}`}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      if (!manualPins) onManualPinsChange(displayedPins);
                      setDraggingPin(key);
                    }}
                    style={{
                      left: `${(pt.x / STAGE_W) * 100}%`,
                      top: `${(pt.y / STAGE_H) * 100}%`,
                    }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 cursor-grab rounded-full border-2 border-white bg-tet-red p-2 shadow-lg active:cursor-grabbing"
                  />
                );
              },
            )}
          </div>
        )}

        {source === 'sample' && !sampleImgLoaded && (
          <div className="absolute inset-0 flex items-center justify-center bg-bg-base/80 text-xs text-tet-gold">
            <span className="inline-flex items-center gap-2 rounded-full border border-tet-gold/40 bg-black/75 px-3.5 py-2 backdrop-blur-sm">
              <Loader2 className="size-3.5 animate-spin" />
              Đang tải ảnh mẫu Studio Tết...
            </span>
          </div>
        )}

        {(source === 'photo' || source === 'sample') && aiVtonResultUrl && (
          <div className="absolute inset-x-4 bottom-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-tet-gold/45 bg-black/80 px-3.5 py-2 text-xs backdrop-blur-md">
            <div className="flex items-center gap-2">
              <SplitSquareHorizontal className="size-3.5 text-tet-gold" />
              <span className="font-semibold text-tet-gold">Kết quả AI</span>
              <input
                type="range"
                min={0}
                max={100}
                value={aiComparePct}
                onChange={(e) => setAiComparePct(Number(e.target.value))}
                aria-label="So sánh Trước / Sau AI"
                className="h-1.5 w-28 cursor-pointer accent-tet-gold"
              />
              <span className="font-mono text-[11px] text-text-muted">{aiComparePct}%</span>
              <button
                type="button"
                onClick={() => setAiComparePct((v) => (v === 50 ? 100 : 50))}
                className="cursor-pointer rounded-md border border-border-subtle px-2 py-0.5 text-[11px] text-text-primary hover:border-tet-gold/50"
              >
                {aiComparePct === 50 ? '100% AI' : '50/50'}
              </button>
            </div>
            <button
              type="button"
              onClick={onClearAiVton}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-bg-elevated px-2.5 py-1 text-[11px] font-medium text-text-primary hover:text-tet-gold"
            >
              <RotateCcw className="size-3" />
              Quay lại AR Mesh
            </button>
          </div>
        )}

        {isDraggingFile && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/70 text-sm font-semibold text-tet-gold backdrop-blur-xs">
            Thả ảnh của bạn vào đây để thử đồ Tết ngay
          </div>
        )}

        {/* Loading / Error / Hint Overlays */}
        {(source === 'webcam' || source === 'photo') &&
          visionDiag.stage !== 'ready' &&
          visionDiag.stage !== 'error' && (
            <div className="absolute top-3 left-3 flex items-center gap-2 rounded-full border border-tet-gold/40 bg-black/75 px-3 py-1.5 text-xs text-tet-gold backdrop-blur-sm">
              <Loader2 className="size-3.5 animate-spin" />
              <span>
                {visionDiag.stage === 'loading-wasm'
                  ? 'Đang nạp MediaPipe WASM...'
                  : visionDiag.stage === 'loading-pose'
                    ? 'Đang nạp mô hình Pose 33 điểm...'
                    : 'Pose đã sẵn sàng · Đang nạp tách lớp mặt & tóc...'}
              </span>
            </div>
          )}

        {source === 'photo' && photoLoadError && (
          <div className="absolute inset-x-4 bottom-4 rounded-xl border border-red-500/45 bg-black/85 px-3.5 py-2.5 text-xs text-red-200 backdrop-blur-md">
            {photoLoadError}
          </div>
        )}

        {source === 'photo' && !photoLoadError && noPoseInPhoto && !manualPinsEnabled && (
          <div className="absolute inset-x-4 bottom-4 rounded-xl border border-tet-gold/45 bg-black/80 px-3.5 py-2.5 text-xs text-tet-gold backdrop-blur-md">
            Chưa nhận diện rõ 2 vai trong ảnh này (ví dụ ảnh chụp quá cận mặt). Bạn hãy chọn ảnh
            thấy rõ phần vai/thân trên hoặc bật <strong>Kéo Pin 4 góc thủ công</strong> bên phải.
          </div>
        )}

        {(source === 'webcam' || source === 'photo') && visionDiag.stage === 'error' && (
          <div className="absolute inset-x-4 bottom-4 rounded-xl border border-red-500/40 bg-black/85 p-3 text-xs text-red-200 backdrop-blur-md">
            Không nạp được mô hình AI ({visionDiag.errorMessage}). Trong chế độ Ảnh tĩnh bạn vẫn có
            thể bật <strong>Kéo Pin 4 góc thủ công</strong> bên phải để ướm đồ.
          </div>
        )}

        {webcamError && source === 'webcam' && (
          <div className="absolute inset-x-4 bottom-4 rounded-xl border border-red-500/40 bg-black/85 p-3 text-xs text-red-200 backdrop-blur-md">
            {webcamError}
          </div>
        )}
      </div>

      {/* Picsart-style AI Prompt & Reference Bar */}
      {source !== 'webcam' && (
        <div className="border-t border-border-subtle bg-bg-base/90 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 rounded-xl border border-border-subtle bg-bg-panel px-2.5 py-1.5 text-xs">
              <img
                src={getGarmentPreviewUrl(activeOutfit, outfitVariant)}
                alt={activeOutfit.name}
                className="size-6 rounded object-contain"
              />
              <span className="max-w-32 truncate font-medium text-tet-gold">
                Ref: {activeOutfit.name}
              </span>
            </div>

            <input
              type="text"
              value={aiPrompt}
              onChange={(e) => onChangeAiPrompt(e.target.value)}
              placeholder="Mô tả kiểu trang phục hoặc giữ nguyên mẫu đang chọn..."
              className="min-w-52 flex-1 rounded-xl border border-border-subtle bg-bg-panel px-3 py-2 text-xs text-text-primary placeholder:text-text-muted/60 focus:border-tet-gold/60 focus:outline-none"
            />

            <button
              type="button"
              disabled={aiVtonBusy || (source === 'photo' && !uploadedPhotoUrl)}
              onClick={onRunAiVton}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-r from-tet-red to-amber-500 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-tet-red/25 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {aiVtonBusy ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  Đang ghép AI...
                </>
              ) : (
                <>
                  <Wand2 className="size-3.5" />
                  Thử AI Siêu Thực ({vtonProviderLabel})
                </>
              )}
            </button>
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-text-muted">Gợi ý:</span>
              {[
                {
                  label: 'Áo dài đỏ thêu mai vàng',
                  text: 'Traditional Vietnamese crimson silk Ao Dai with delicate gold apricot embroidery, tailored fit',
                },
                {
                  label: 'Blazer đỏ đô sang trọng',
                  text: 'Tailored burgundy luxury wool blazer over crisp white shirt with natural lighting folds',
                },
                {
                  label: 'Sơ mi lụa champagne',
                  text: 'Luxury champagne silk button-down dress shirt with natural fabric drape and soft studio shadow',
                },
              ].map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => onChangeAiPrompt(chip.text)}
                  className="cursor-pointer rounded-full border border-border-subtle bg-bg-panel px-2.5 py-0.5 text-[11px] text-text-muted transition hover:border-tet-gold/45 hover:text-tet-gold"
                >
                  {chip.label}
                </button>
              ))}
            </div>
            {aiVtonError && <span className="text-red-300">{aiVtonError}</span>}
          </div>
        </div>
      )}
    </div>
  );
});
