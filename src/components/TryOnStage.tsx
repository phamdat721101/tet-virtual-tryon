import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Download, Loader2, RotateCcw, SplitSquareHorizontal } from 'lucide-react';
import type { GarmentColorVariant, GarmentItem, Landmark3D } from '../types/tryon';
import type { SampleModel } from '../data/sampleModels';
import { buildSubdividedMesh, computeTorsoQuad } from '../engine/poseFit';
import { OcclusionCompositor, renderGarmentMesh } from '../engine/meshWarp';
import { loadGarmentImage } from '../engine/textureCache';
import { visionRuntime, type VisionDiagnostics } from '../engine/visionService';

export interface TryOnStageHandle {
  getPersonPhotoDataUrl: () => string | null;
  captureResultDataUrl: () => string | null;
}

interface TryOnStageProps {
  personSource: 'sample' | 'photo';
  sampleModel: SampleModel;
  uploadedPhotoUrl: string | null;
  aiVtonResultUrl: string | null;
  aiVtonBusy: boolean;
  previewMode: 'ai' | 'instant';
  activeOutfit: GarmentItem;
  outfitVariant: GarmentColorVariant;
  onClearAiResult: () => void;
}

const STAGE_W = 540;
const STAGE_H = 720;

export const TryOnStage = forwardRef<TryOnStageHandle, TryOnStageProps>(function TryOnStage(
  {
    personSource,
    sampleModel,
    uploadedPhotoUrl,
    aiVtonResultUrl,
    aiVtonBusy,
    previewMode,
    activeOutfit,
    outfitVariant,
    onClearAiResult,
  },
  ref,
) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const beforeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sampleImgRef = useRef<HTMLImageElement | null>(null);
  const photoImgRef = useRef<HTMLImageElement | null>(null);
  const aiResultImgRef = useRef<HTMLImageElement | null>(null);
  const outfitImgRef = useRef<HTMLCanvasElement | null>(null);

  const occlusionRef = useRef(new OcclusionCompositor());
  const cachedMaskRef = useRef<{ data: Uint8Array; width: number; height: number } | null>(null);
  const lastDrawnRectRef = useRef({ dx: 0, dy: 0, drawW: STAGE_W, drawH: STAGE_H });

  const [visionDiag, setVisionDiag] = useState<VisionDiagnostics>(() =>
    visionRuntime.getDiagnostics(),
  );
  const [personLoaded, setPersonLoaded] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [comparePct, setComparePct] = useState(100);
  const [aiResultReady, setAiResultReady] = useState(false);

  const comparePctRef = useRef(comparePct);
  comparePctRef.current = comparePct;

  const stateRef = useRef({
    personSource,
    sampleModel,
    uploadedPhotoUrl,
    aiVtonResultUrl,
    previewMode,
    activeOutfit,
  });
  stateRef.current = {
    personSource,
    sampleModel,
    uploadedPhotoUrl,
    aiVtonResultUrl,
    previewMode,
    activeOutfit,
  };

  useImperativeHandle(ref, () => ({
    getPersonPhotoDataUrl: () => {
      const beforeCanvas = beforeCanvasRef.current;
      if (!beforeCanvas) return null;
      const { dx, dy, drawW, drawH } = lastDrawnRectRef.current;
      if (drawW > 64 && drawH > 64) {
        const crop = document.createElement('canvas');
        crop.width = Math.round(drawW);
        crop.height = Math.round(drawH);
        const cCtx = crop.getContext('2d');
        if (cCtx) {
          cCtx.drawImage(beforeCanvas, dx, dy, drawW, drawH, 0, 0, crop.width, crop.height);
          return crop.toDataURL('image/jpeg', 0.92);
        }
      }
      return beforeCanvas.toDataURL('image/jpeg', 0.92);
    },
    captureResultDataUrl: () => {
      const mainCanvas = canvasRef.current;
      if (!mainCanvas) return null;
      return mainCanvas.toDataURL('image/png');
    },
  }));

  // Preload active outfit cutout texture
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

  // Load sample model portrait
  useEffect(() => {
    if (personSource !== 'sample') return;
    let cancelled = false;
    setPersonLoaded(false);
    setPhotoError(null);
    const img = new Image();
    img.onload = () => {
      if (!cancelled) {
        sampleImgRef.current = img;
        cachedMaskRef.current = null;
        setPersonLoaded(true);
      }
    };
    img.src = sampleModel.imageUrl;
    return () => {
      cancelled = true;
    };
  }, [personSource, sampleModel]);

  // Load uploaded user photo
  useEffect(() => {
    if (personSource !== 'photo') return;
    setPhotoError(null);
    if (!uploadedPhotoUrl) {
      photoImgRef.current = null;
      setPersonLoaded(false);
      return;
    }
    let cancelled = false;
    setPersonLoaded(false);
    const img = new Image();
    if (/^https?:\/\//i.test(uploadedPhotoUrl)) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      if (!cancelled) {
        photoImgRef.current = img;
        cachedMaskRef.current = null;
        setPersonLoaded(true);
      }
    };
    img.onerror = () => {
      if (!cancelled) {
        photoImgRef.current = null;
        setPersonLoaded(false);
        setPhotoError(
          'Could not decode this image (if it is an iPhone HEIC or CORS-blocked URL, please choose a JPG/PNG file).',
        );
      }
    };
    img.src = uploadedPhotoUrl;
    return () => {
      cancelled = true;
    };
  }, [personSource, uploadedPhotoUrl]);

  // Load generated AI result image
  useEffect(() => {
    if (!aiVtonResultUrl) {
      aiResultImgRef.current = null;
      setAiResultReady(false);
      return;
    }
    setComparePct(100);
    setAiResultReady(false);
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!cancelled) {
        aiResultImgRef.current = img;
        setAiResultReady(true);
      }
    };
    img.src = aiVtonResultUrl;
    return () => {
      cancelled = true;
    };
  }, [aiVtonResultUrl]);

  // Defer MediaPipe Vision initialization slightly on mount so hero images paint first
  useEffect(() => {
    const timer = setTimeout(() => {
      visionRuntime.ensureInitialized('IMAGE', setVisionDiag).then(setVisionDiag);
    }, 300);
    return () => clearTimeout(timer);
  }, []);

  // Render clean preview / AI Before-After canvas
  useEffect(() => {
    if (!beforeCanvasRef.current) {
      const c = document.createElement('canvas');
      c.width = STAGE_W;
      c.height = STAGE_H;
      beforeCanvasRef.current = c;
    }

    let rafId = 0;
    let lastDrawnKey: string | null = null;
    let lastDrawnImg: HTMLImageElement | null = null;
    let lastPoseKey: string | null = null;
    let lastSegKey: string | null = null;
    let cachedLandmarks: Landmark3D[] | null = null;

    const drawLoop = () => {
      const canvas = canvasRef.current;
      const beforeCanvas = beforeCanvasRef.current;
      if (!canvas || !beforeCanvas) {
        rafId = requestAnimationFrame(drawLoop);
        return;
      }
      const ctx = canvas.getContext('2d');
      const bCtx = beforeCanvas.getContext('2d');
      if (!ctx || !bCtx) {
        rafId = requestAnimationFrame(drawLoop);
        return;
      }

      const st = stateRef.current;
      const img = st.personSource === 'photo' ? photoImgRef.current : sampleImgRef.current;

      if (img && img.complete && img.naturalWidth > 0) {
        const imgKey = `${st.personSource}:${st.personSource === 'sample' ? st.sampleModel.id : ''}:${img.src}`;
        if (lastDrawnKey !== imgKey || lastDrawnImg !== img) {
          lastDrawnKey = imgKey;
          lastDrawnImg = img;
          lastPoseKey = null;
          lastSegKey = null;
          cachedLandmarks = null;
          cachedMaskRef.current = null;

          // Cover-fit portrait cleanly in 3:4 / 5:6 studio frame so there are minimal dark borders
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
          lastDrawnRectRef.current = { dx, dy, drawW, drawH };
          bCtx.fillStyle = '#0d0d11';
          bCtx.fillRect(0, 0, STAGE_W, STAGE_H);
          bCtx.drawImage(img, dx, dy, drawW, drawH);
        }

        const { dx, dy, drawW, drawH } = lastDrawnRectRef.current;

        if (st.aiVtonResultUrl && aiResultImgRef.current?.complete) {
          const splitX = dx + (drawW * comparePctRef.current) / 100;
          ctx.fillStyle = '#0d0d11';
          ctx.fillRect(0, 0, STAGE_W, STAGE_H);
          ctx.drawImage(beforeCanvas, 0, 0);
          ctx.save();
          ctx.beginPath();
          ctx.rect(dx, dy, Math.max(0, splitX - dx), drawH);
          ctx.clip();
          ctx.drawImage(aiResultImgRef.current, dx, dy, drawW, drawH);
          ctx.restore();
          if (comparePctRef.current > 2 && comparePctRef.current < 98) {
            ctx.strokeStyle = '#e879f9';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(splitX, dy);
            ctx.lineTo(splitX, dy + drawH);
            ctx.stroke();
          }
        } else {
          ctx.clearRect(0, 0, STAGE_W, STAGE_H);
          ctx.drawImage(beforeCanvas, 0, 0);

          if (st.previewMode === 'instant') {
            const diag = visionRuntime.getDiagnostics();
            if (lastPoseKey !== imgKey && diag.poseReady) {
              lastPoseKey = imgKey;
              const poseRes = visionRuntime.detectPoseImage(beforeCanvas);
              cachedLandmarks = poseRes?.landmarks?.[0] ?? null;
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

            const lms =
              cachedLandmarks ??
              (st.personSource === 'sample' ? st.sampleModel.fallbackLandmarks : null);

            if (lms && outfitImgRef.current) {
              const torsoFit = computeTorsoQuad(
                lms,
                STAGE_W,
                STAGE_H,
                false,
                st.activeOutfit.anchors,
                st.activeOutfit.defaultFit,
              );
              if (torsoFit) {
                const mesh = buildSubdividedMesh(
                  torsoFit.quad,
                  st.activeOutfit.anchors,
                  st.activeOutfit.defaultFit.curveDepth,
                  10,
                  12,
                );
                renderGarmentMesh(
                  ctx,
                  outfitImgRef.current,
                  mesh,
                  st.activeOutfit.defaultFit.opacity,
                );

                if (cachedMaskRef.current) {
                  const neckCutoffNorm = Math.max(
                    0.22,
                    Math.min(
                      0.45,
                      (torsoFit.shoulderMid.y - torsoFit.shoulderSpanPx * 0.04) / STAGE_H,
                    ),
                  );
                  occlusionRef.current.apply(
                    ctx,
                    beforeCanvas,
                    cachedMaskRef.current.data,
                    cachedMaskRef.current.width,
                    cachedMaskRef.current.height,
                    STAGE_W,
                    STAGE_H,
                    false,
                    false,
                    neckCutoffNorm,
                  );
                }
              }
            }
          }
        }
      } else {
        ctx.fillStyle = '#15151c';
        ctx.fillRect(0, 0, STAGE_W, STAGE_H);
      }

      rafId = requestAnimationFrame(drawLoop);
    };

    rafId = requestAnimationFrame(drawLoop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handleDownload = () => {
    const url = canvasRef.current?.toDataURL('image/png');
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = `virtual-try-on-${Date.now()}.png`;
    a.click();
  };

  return (
    <div className="relative flex h-full flex-col overflow-hidden rounded-2xl border border-border-subtle bg-bg-panel">
      <div className="relative flex-1 bg-bg-base">
        <canvas
          ref={canvasRef}
          width={STAGE_W}
          height={STAGE_H}
          className="h-full max-h-[470px] w-full object-contain"
        />

        {/* Top badge + download action */}
        <div className="pointer-events-none absolute inset-x-3 top-3 flex items-center justify-between gap-2">
          <span className="pointer-events-auto rounded-full border border-white/10 bg-black/65 px-3 py-1 text-[11px] font-medium text-white/90 backdrop-blur-md">
            {aiVtonBusy
              ? 'AI generating outfit...'
              : aiResultReady
                ? 'AI Virtual Try-On Result'
                : previewMode === 'instant'
                  ? `Instant Preview · ${activeOutfit.name}`
                  : 'Original Portrait · Ready for AI'}
          </span>

          {personLoaded && (
            <button
              type="button"
              onClick={handleDownload}
              className="pointer-events-auto inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-black/65 px-3 py-1 text-[11px] font-medium text-white backdrop-blur-md transition hover:border-brand-magenta-bright hover:bg-black/85"
            >
              <Download className="size-3" />
              Export
            </button>
          )}
        </div>

        {/* Loading overlay */}
        {(!personLoaded || aiVtonBusy) && !photoError && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/55 backdrop-blur-xs">
            <div className="flex items-center gap-2 rounded-full border border-brand-magenta/40 bg-bg-panel/95 px-4 py-2 text-xs font-medium text-white shadow-xl">
              <Loader2 className="size-4 animate-spin text-brand-magenta-bright" />
              <span>
                {aiVtonBusy ? 'Dressing your photo with AI (15–30s)...' : 'Loading studio portrait...'}
              </span>
            </div>
          </div>
        )}

        {/* Decode error */}
        {photoError && (
          <div className="absolute inset-x-4 bottom-4 rounded-xl border border-red-500/40 bg-black/85 px-3.5 py-2.5 text-xs text-red-200">
            {photoError}
          </div>
        )}

        {/* Vision status when static pose is still initializing */}
        {previewMode === 'instant' &&
          visionDiag.stage !== 'ready' &&
          visionDiag.stage !== 'error' &&
          !aiVtonBusy && (
            <div className="absolute bottom-3 left-3 rounded-full bg-black/65 px-2.5 py-1 text-[10px] text-white/70 backdrop-blur-sm">
              Refining body alignment...
            </div>
          )}

        {/* Interactive Before / After comparison bar once AI result is loaded */}
        {aiResultReady && (
          <div className="absolute inset-x-3 bottom-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/15 bg-black/80 px-3 py-2 text-xs backdrop-blur-md">
            <div className="flex items-center gap-2">
              <SplitSquareHorizontal className="size-3.5 text-brand-magenta-bright" />
              <span className="font-medium text-white">Compare</span>
              <input
                type="range"
                min={0}
                max={100}
                value={comparePct}
                onChange={(e) => setComparePct(Number(e.target.value))}
                aria-label="Compare before and after AI try-on"
                className="h-1.5 w-28 cursor-pointer accent-brand-magenta"
              />
              <button
                type="button"
                onClick={() => setComparePct((v) => (v === 50 ? 100 : 50))}
                className="cursor-pointer rounded-md border border-white/15 px-2 py-0.5 text-[11px] text-white/85 hover:border-brand-magenta"
              >
                {comparePct === 50 ? '100%' : '50/50'}
              </button>
            </div>
            <button
              type="button"
              onClick={onClearAiResult}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-white/15"
            >
              <RotateCcw className="size-3" />
              Reset result
            </button>
          </div>
        )}
      </div>
    </div>
  );
});
