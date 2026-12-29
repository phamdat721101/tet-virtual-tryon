import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles, Cpu, Camera, Layers, ShieldCheck } from 'lucide-react';
import { TET_CATALOG } from './data/tetCatalog';
import { SAMPLE_MODELS } from './data/sampleModels';
import type {
  GarmentCategory,
  GarmentColorVariant,
  GarmentFitAdjustment,
  GarmentItem,
  PinQuad,
  TrackingTelemetry,
  TryOnMode,
  VtonProviderConfig,
} from './types/tryon';
import {
  TryOnStage,
  type SnapshotCapture,
  type StageSource,
  type TryOnStageHandle,
} from './components/TryOnStage';
import { GarmentRail } from './components/GarmentRail';
import { FitControlsPanel } from './components/FitControlsPanel';
import { CustomGarmentModal } from './components/CustomGarmentModal';
import { SnapshotModal } from './components/SnapshotModal';
import { getGarmentPreviewUrl } from './engine/textureCache';
import { runGenerativeVton } from './engine/vtonAdapter';

const FIT_STORAGE_KEY = 'tet-vto-fit-v1';

export function App() {
  const stageRef = useRef<TryOnStageHandle | null>(null);

  const [catalog, setCatalog] = useState<GarmentItem[]>(TET_CATALOG);
  const [activeOutfitId, setActiveOutfitId] = useState<string>(TET_CATALOG[0].id);
  const [activeAccessoryId, setActiveAccessoryId] = useState<string | null>(null);
  const [selectedVariants, setSelectedVariants] = useState<Record<string, string>>({});
  const [activeCategory, setActiveCategory] = useState<GarmentCategory | 'all' | 'custom'>('all');

  const [fitByGarment, setFitByGarment] = useState<Record<string, GarmentFitAdjustment>>(() => {
    try {
      const raw = localStorage.getItem(FIT_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Record<string, GarmentFitAdjustment>) : {};
    } catch {
      return {};
    }
  });

  const [source, setSource] = useState<StageSource>('sample');
  const [sampleIdx, setSampleIdx] = useState(0);
  const [uploadedPhotoUrl, setUploadedPhotoUrl] = useState<string | null>(null);
  const [webcamError, setWebcamError] = useState<string | null>(null);

  const [occlusionEnabled, setOcclusionEnabled] = useState(true);
  const [mirrorX, setMirrorX] = useState(true);
  const [debugSkeleton, setDebugSkeleton] = useState(false);

  const [manualPinsEnabled, setManualPinsEnabled] = useState(false);
  const [manualPins, setManualPins] = useState<PinQuad | null>(null);

  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [snapshot, setSnapshot] = useState<SnapshotCapture | null>(null);

  const [aiVtonBusy, setAiVtonBusy] = useState(false);
  const [aiVtonError, setAiVtonError] = useState<string | null>(null);
  const [aiVtonResultUrl, setAiVtonResultUrl] = useState<string | null>(null);
  const [vtonConfig, setVtonConfig] = useState<VtonProviderConfig>({
    provider: 'hf-idm-vton',
    apiKey: '',
  });
  const [aiPrompt, setAiPrompt] = useState(
    TET_CATALOG[0].aiDescription ?? TET_CATALOG[0].name,
  );

  const [telemetry, setTelemetry] = useState<TrackingTelemetry>({
    fps: 60,
    poseDetected: true,
    virtualHipsUsed: false,
    segmentationActive: false,
    confidence: 0.98,
    latencyMs: 1.2,
    yawDeg: 0,
  });

  useEffect(() => {
    try {
      localStorage.setItem(FIT_STORAGE_KEY, JSON.stringify(fitByGarment));
    } catch {
      // Ignore storage quota errors
    }
  }, [fitByGarment]);

  const activeOutfit = useMemo(
    () => catalog.find((g) => g.id === activeOutfitId) ?? catalog[0],
    [catalog, activeOutfitId],
  );

  const activeAccessory = useMemo(
    () => (activeAccessoryId ? catalog.find((g) => g.id === activeAccessoryId) ?? null : null),
    [catalog, activeAccessoryId],
  );

  const outfitVariant = useMemo(() => {
    const vid = selectedVariants[activeOutfit.id];
    return activeOutfit.variants.find((v) => v.id === vid) ?? activeOutfit.variants[0];
  }, [activeOutfit, selectedVariants]);

  const accessoryVariant = useMemo(() => {
    if (!activeAccessory) return null;
    const vid = selectedVariants[activeAccessory.id];
    return activeAccessory.variants.find((v) => v.id === vid) ?? activeAccessory.variants[0];
  }, [activeAccessory, selectedVariants]);

  const currentFit = fitByGarment[activeOutfit.id] ?? activeOutfit.defaultFit;
  const mode: TryOnMode = source === 'photo' ? 'photo' : 'live';

  const handleSelectGarment = useCallback(
    (item: GarmentItem) => {
      setAiVtonResultUrl(null);
      if (item.slot === 'accessory') {
        setActiveAccessoryId((prev) => (prev === item.id ? null : item.id));
      } else {
        setActiveOutfitId(item.id);
        setAiPrompt(item.aiDescription ?? item.name);
      }
    },
    [],
  );

  const handleSelectVariant = useCallback((garmentId: string, variant: GarmentColorVariant) => {
    setSelectedVariants((prev) => ({ ...prev, [garmentId]: variant.id }));
    setAiVtonResultUrl(null);
  }, []);

  const handleStartWebcam = async () => {
    setWebcamError(null);
    setAiVtonResultUrl(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setWebcamError('Trình duyệt này không hỗ trợ getUserMedia Webcam.');
      setSource('sample');
      return;
    }
    setSource('webcam');
  };

  const handleUploadPhoto = (file: File) => {
    const url = URL.createObjectURL(file);
    setUploadedPhotoUrl(url);
    setManualPins(null);
    setAiVtonResultUrl(null);
    setAiVtonError(null);
    setSource('photo');
  };

  const handleUploadPhotoUrl = (url: string) => {
    const clean = url.trim();
    if (!clean) return;
    setUploadedPhotoUrl(clean);
    setManualPins(null);
    setAiVtonResultUrl(null);
    setAiVtonError(null);
    setSource('photo');
  };

  const handleTakeSnapshot = () => {
    const cap = stageRef.current?.captureSnapshot();
    if (cap) setSnapshot(cap);
  };

  const handleRunAiVton = async (config: VtonProviderConfig = vtonConfig) => {
    const personUrl = stageRef.current?.getPersonPhotoDataUrl();
    if (!personUrl) return;
    const garmentUrl = getGarmentPreviewUrl(activeOutfit, outfitVariant);
    setAiVtonBusy(true);
    setAiVtonError(null);
    const desc =
      aiPrompt.trim() ||
      `${activeOutfit.aiDescription ?? activeOutfit.name} (${outfitVariant.label})`;
    const res = await runGenerativeVton(personUrl, garmentUrl, config, desc);
    setAiVtonBusy(false);
    if (res.ok) {
      setAiVtonResultUrl(res.imageUrl);
    } else {
      setAiVtonError(res.message);
    }
  };

  return (
    <div className="min-h-screen px-4 py-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-4">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border-subtle bg-bg-panel/90 px-5 py-3.5 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-gradient-to-br from-tet-red to-amber-500 text-white shadow-lg shadow-tet-red/30">
              <Sparkles className="size-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-lg font-bold tracking-tight text-text-primary sm:text-xl">
                  Tết Fit Studio
                </h1>
                <span className="rounded-full border border-tet-gold/40 bg-tet-gold/15 px-2 py-0.5 text-[10px] font-semibold text-tet-gold">
                  Xuân Đinh Mùi 2027
                </span>
              </div>
              <p className="text-xs text-text-muted">
                Thử đồ đi chơi Tết real-time như web mắt kính · Pose 33 điểm + Mesh Uốn Vai + Tách Lớp Cổ Áo
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            {source === 'sample' && (
              <div className="flex items-center gap-1 rounded-xl border border-border-subtle bg-bg-base/70 p-1">
                {SAMPLE_MODELS.map((m, idx) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setSampleIdx(idx);
                      setAiVtonResultUrl(null);
                      setAiVtonError(null);
                    }}
                    className={`cursor-pointer rounded-lg px-2.5 py-1 font-medium transition ${
                      sampleIdx === idx
                        ? 'bg-tet-red text-white'
                        : 'text-text-muted hover:text-text-primary'
                    }`}
                  >
                    {m.name}
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center gap-2 rounded-xl border border-border-subtle bg-bg-base/70 px-3 py-1.5 font-mono text-text-muted">
              <Cpu className="size-3.5 text-tet-jade" />
              <span>{telemetry.fps} FPS</span>
              <span>·</span>
              <span className={telemetry.poseDetected ? 'text-emerald-400' : 'text-amber-400'}>
                {telemetry.poseDetected ? 'Pose OK' : 'Chờ dáng'}
              </span>
              {telemetry.virtualHipsUsed && (
                <>
                  <span>·</span>
                  <span className="text-tet-gold">Hông ảo (Desk)</span>
                </>
              )}
            </div>

            <div className="hidden items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-emerald-300 xl:flex">
              <ShieldCheck className="size-3.5" />
              <span>Xử lý 100% trên máy bạn</span>
            </div>
          </div>
        </header>

        {/* Main Studio Grid */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            <TryOnStage
              ref={stageRef}
              mode={mode}
              source={source}
              sampleModel={SAMPLE_MODELS[sampleIdx]}
              uploadedPhotoUrl={uploadedPhotoUrl}
              aiVtonResultUrl={aiVtonResultUrl}
              activeOutfit={activeOutfit}
              outfitVariant={outfitVariant}
              activeAccessory={activeAccessory}
              accessoryVariant={accessoryVariant}
              fit={currentFit}
              occlusionEnabled={occlusionEnabled}
              mirrorX={mirrorX}
              debugSkeleton={debugSkeleton}
              manualPinsEnabled={manualPinsEnabled}
              manualPins={manualPins}
              onManualPinsChange={setManualPins}
              onStartWebcam={handleStartWebcam}
              onStopWebcam={() => setSource('sample')}
              onWebcamError={setWebcamError}
              onUploadPhoto={handleUploadPhoto}
              onUploadPhotoUrl={handleUploadPhotoUrl}
              onSwitchToSample={() => {
                setAiVtonResultUrl(null);
                setAiVtonError(null);
                setSource('sample');
              }}
              onTakeSnapshot={handleTakeSnapshot}
              webcamError={webcamError}
              onTelemetry={setTelemetry}
              aiPrompt={aiPrompt}
              onChangeAiPrompt={setAiPrompt}
              aiVtonBusy={aiVtonBusy}
              aiVtonError={aiVtonError}
              vtonProviderLabel={
                vtonConfig.provider === 'hf-idm-vton'
                  ? 'IDM-VTON Miễn phí'
                  : vtonConfig.provider === 'fal-fashn'
                    ? 'fal.ai FASHN v1.6'
                    : 'fal.ai IDM-VTON'
              }
              onRunAiVton={() => handleRunAiVton(vtonConfig)}
              onClearAiVton={() => setAiVtonResultUrl(null)}
            />

            {/* Quick mode explanation cards */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div className="flex items-start gap-2.5 rounded-xl border border-border-subtle bg-bg-panel/70 p-3 text-xs">
                <Camera className="mt-0.5 size-4 shrink-0 text-tet-red-bright" />
                <div>
                  <p className="font-semibold text-text-primary">1. Real-Time Webcam</p>
                  <p className="text-[11px] text-text-muted">
                    Ngồi trước laptop vẫn mặc vừa nhờ tự ước lượng hông ảo & làm mượt One-Euro.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5 rounded-xl border border-border-subtle bg-bg-panel/70 p-3 text-xs">
                <Layers className="mt-0.5 size-4 shrink-0 text-tet-gold" />
                <div>
                  <p className="font-semibold text-text-primary">2. Phối Đồ + Kính / Nón</p>
                  <p className="text-[11px] text-text-muted">
                    Chọn 1 trang phục Tết và đeo kèm Kính Mát hoặc Nón Lá cùng lúc.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5 rounded-xl border border-border-subtle bg-bg-panel/70 p-3 text-xs">
                <Sparkles className="mt-0.5 size-4 shrink-0 text-tet-jade" />
                <div>
                  <p className="font-semibold text-text-primary">3. Thử Ảnh Từ Shop</p>
                  <p className="text-[11px] text-text-muted">
                    Tải ảnh áo Shopee/TikTok, app tự tách nền trắng để thử ngay lập tức.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-4">
            <FitControlsPanel
              activeOutfit={activeOutfit}
              activeAccessory={activeAccessory}
              fit={currentFit}
              onChangeFit={(next) =>
                setFitByGarment((prev) => ({ ...prev, [activeOutfit.id]: next }))
              }
              onResetFit={() =>
                setFitByGarment((prev) => {
                  const copy = { ...prev };
                  delete copy[activeOutfit.id];
                  return copy;
                })
              }
              onClearAccessory={() => setActiveAccessoryId(null)}
              occlusionEnabled={occlusionEnabled}
              onToggleOcclusion={() => setOcclusionEnabled((v) => !v)}
              mirrorX={mirrorX}
              onToggleMirror={() => setMirrorX((v) => !v)}
              debugSkeleton={debugSkeleton}
              onToggleDebugSkeleton={() => setDebugSkeleton((v) => !v)}
              mode={mode}
              manualPinsEnabled={manualPinsEnabled}
              onToggleManualPins={() => setManualPinsEnabled((v) => !v)}
              onResetManualPins={() => setManualPins(null)}
              canRunAiVton={source === 'photo' ? Boolean(uploadedPhotoUrl) : source === 'sample'}
              aiVtonBusy={aiVtonBusy}
              aiVtonError={aiVtonError}
              vtonConfig={vtonConfig}
              onChangeVtonConfig={setVtonConfig}
              onRunAiVton={handleRunAiVton}
            />
          </div>
        </div>

        {/* Bottom Garment Carousel */}
        <GarmentRail
          items={catalog}
          activeOutfitId={activeOutfitId}
          activeAccessoryId={activeAccessoryId}
          selectedVariants={selectedVariants}
          activeCategory={activeCategory}
          onCategoryChange={setActiveCategory}
          onSelectGarment={handleSelectGarment}
          onSelectVariant={handleSelectVariant}
          onOpenCustomUpload={() => setCustomModalOpen(true)}
        />
      </div>

      <CustomGarmentModal
        open={customModalOpen}
        onClose={() => setCustomModalOpen(false)}
        onAddGarment={(item) => {
          setCatalog((prev) => [item, ...prev]);
          if (item.slot === 'accessory') {
            setActiveAccessoryId(item.id);
          } else {
            setActiveOutfitId(item.id);
          }
        }}
      />

      <SnapshotModal
        open={Boolean(snapshot)}
        beforeUrl={snapshot?.beforeUrl ?? ''}
        afterUrl={snapshot?.afterUrl ?? ''}
        framedAfterUrl={snapshot?.framedAfterUrl ?? ''}
        garmentName={activeOutfit.name}
        onClose={() => setSnapshot(null)}
      />
    </div>
  );
}

export default App;
