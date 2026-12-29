import { useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  Check,
  ChevronRight,
  ImagePlus,
  Link2,
  Loader2,
  Paperclip,
  Shirt,
  SlidersHorizontal,
  Sparkles,
  Upload,
} from 'lucide-react';
import { TET_CATALOG } from './data/tetCatalog';
import { SAMPLE_MODELS } from './data/sampleModels';
import { processUploadedGarmentFile } from './engine/bgRemover';
import { getGarmentPreviewUrl } from './engine/textureCache';
import { runGenerativeVton } from './engine/vtonAdapter';
import { TryOnStage, type TryOnStageHandle } from './components/TryOnStage';
import type { GarmentCategory, GarmentItem, VtonProviderConfig } from './types/tryon';

const INSPIRE_PRESETS = [
  {
    id: 'ao-dai-hoa-mai',
    label: 'Crimson Silk Ao Dai',
    prompt:
      'Traditional crimson silk Ao Dai with delicate gold apricot blossom embroidery, tailored fit',
  },
  {
    id: 'blazer-du-xuan',
    label: 'Wine Wool Blazer',
    prompt: 'Tailored burgundy luxury wool blazer over a crisp white dress shirt',
  },
  {
    id: 'bomber-tet-lan',
    label: 'Varsity Bomber',
    prompt: 'Crimson wool varsity bomber jacket with cream leather sleeves and embroidered crest',
  },
  {
    id: 'somi-lua-tet',
    label: 'Champagne Silk Shirt',
    prompt: 'Luxury champagne-gold silk button-down dress shirt with natural fabric drape',
  },
];

const HOW_TO_STEPS = [
  {
    step: '01',
    title: 'Upload your photo',
    desc: 'Add a portrait from your device, paste an image URL, or start with a built-in studio model.',
  },
  {
    step: '02',
    title: 'Choose your outfit',
    desc: 'Pick a real studio outfit below, upload clothing from a shop, or describe your style.',
  },
  {
    step: '03',
    title: 'Let AI style you',
    desc: 'Click generate to render realistic fabric drape matching your pose and lighting.',
  },
  {
    step: '04',
    title: 'Compare or export',
    desc: 'Use the Before/After compare slider or instant preview and export your look in PNG.',
  },
];

export function App() {
  const stageRef = useRef<TryOnStageHandle | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const garmentFileInputRef = useRef<HTMLInputElement | null>(null);
  const catalogSectionRef = useRef<HTMLElement | null>(null);

  const [catalog, setCatalog] = useState<GarmentItem[]>(() =>
    TET_CATALOG.filter((item) => item.slot === 'outfit'),
  );
  const [activeOutfitId, setActiveOutfitId] = useState<string>('ao-dai-hoa-mai');
  const [selectedCategory, setSelectedCategory] = useState<GarmentCategory | 'all'>('all');

  const [personSource, setPersonSource] = useState<'sample' | 'photo'>('sample');
  const [sampleIdx, setSampleIdx] = useState(0);
  const [uploadedPhotoUrl, setUploadedPhotoUrl] = useState<string | null>(null);

  const [showUrlInput, setShowUrlInput] = useState(false);
  const [personUrlDraft, setPersonUrlDraft] = useState('');
  const [isDragOver, setIsDragOver] = useState(false);

  const [promptText, setPromptText] = useState(
    TET_CATALOG[0].aiDescription ?? TET_CATALOG[0].name,
  );
  const [previewMode, setPreviewMode] = useState<'ai' | 'instant'>('instant');
  const [showModelSettings, setShowModelSettings] = useState(false);
  const [vtonConfig, setVtonConfig] = useState<VtonProviderConfig>({
    provider: 'hf-idm-vton',
    apiKey: '',
  });

  const [aiVtonBusy, setAiVtonBusy] = useState(false);
  const [aiVtonError, setAiVtonError] = useState<string | null>(null);
  const [aiVtonResultUrl, setAiVtonResultUrl] = useState<string | null>(null);

  const activeOutfit = useMemo(
    () => catalog.find((item) => item.id === activeOutfitId) ?? catalog[0],
    [catalog, activeOutfitId],
  );
  const activeVariant = activeOutfit.variants[0];

  const filteredOutfits = useMemo(() => {
    if (selectedCategory === 'all') return catalog;
    return catalog.filter((item) => item.category === selectedCategory);
  }, [catalog, selectedCategory]);

  const handlePersonFile = (file: File) => {
    const objectUrl = URL.createObjectURL(file);
    setUploadedPhotoUrl(objectUrl);
    setPersonSource('photo');
    setAiVtonResultUrl(null);
    setAiVtonError(null);
  };

  const handlePersonUrlSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = personUrlDraft.trim();
    if (!trimmed) return;
    setUploadedPhotoUrl(trimmed);
    setPersonSource('photo');
    setAiVtonResultUrl(null);
    setAiVtonError(null);
    setShowUrlInput(false);
    setPersonUrlDraft('');
  };

  const handleGarmentUpload = async (file: File) => {
    try {
      const { dataUrl } = await processUploadedGarmentFile(file, true, 46);
      const customItem: GarmentItem = {
        id: `custom-${Date.now()}`,
        name: file.name.replace(/\.[^.]+$/, '') || 'Custom Outfit',
        subtitle: 'Uploaded outfit · Auto cutout',
        category: 'tops',
        slot: 'outfit',
        occasion: 'Custom upload',
        imageUrl: dataUrl,
        aiDescription: promptText || 'Stylish outfit uploaded by user',
        anchors: {
          leftShoulderU: 0.2,
          rightShoulderU: 0.8,
          shoulderV: 0.12,
          collarV: 0.06,
          hemV: 0.96,
          waistRatio: 0.96,
          hemRatio: 1.02,
        },
        defaultFit: {
          scaleX: 1.14,
          scaleY: 1.24,
          offsetX: 0,
          offsetY: -0.02,
          rotationDeg: 0,
          opacity: 0.98,
          curveDepth: 0.22,
        },
        variants: [{ id: 'default', label: 'Original', primary: '#d946ef', accent: '#ffffff' }],
      };
      setCatalog((prev) => [customItem, ...prev]);
      setActiveOutfitId(customItem.id);
      setAiVtonResultUrl(null);
    } catch {
      setAiVtonError('Could not process uploaded garment image.');
    }
  };

  const handleSelectOutfit = (item: GarmentItem) => {
    setActiveOutfitId(item.id);
    setPromptText(item.aiDescription ?? item.name);
    setAiVtonResultUrl(null);
    setAiVtonError(null);
  };

  const handleInspireClick = () => {
    const idx = INSPIRE_PRESETS.findIndex((p) => p.id === activeOutfit.id);
    const next = INSPIRE_PRESETS[(idx + 1) % INSPIRE_PRESETS.length];
    const match = catalog.find((c) => c.id === next.id);
    if (match) setActiveOutfitId(match.id);
    setPromptText(next.prompt);
    setAiVtonResultUrl(null);
  };

  const handleRunTryOn = async () => {
    if (previewMode === 'instant') {
      // Switch to AI generation when clicking the primary generate CTA
      setPreviewMode('ai');
    }
    const personUrl = stageRef.current?.getPersonPhotoDataUrl();
    if (!personUrl) return;
    const garmentUrl = getGarmentPreviewUrl(activeOutfit, activeVariant);
    setAiVtonBusy(true);
    setAiVtonError(null);
    const res = await runGenerativeVton(
      personUrl,
      garmentUrl,
      vtonConfig,
      promptText.trim() || activeOutfit.aiDescription || activeOutfit.name,
    );
    setAiVtonBusy(false);
    if (res.ok) {
      setAiVtonResultUrl(res.imageUrl);
    } else {
      setAiVtonError(res.message);
    }
  };

  return (
    <div className="min-h-screen bg-bg-base text-text-primary">
      {/* Minimal top header */}
      <header className="border-b border-border-subtle/80 bg-bg-base/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex size-8 items-center justify-center rounded-lg bg-gradient-to-br from-brand-magenta to-violet-500 text-white shadow-md shadow-brand-magenta/30">
              <Shirt className="size-4" />
            </div>
            <span className="text-sm font-bold tracking-tight text-white sm:text-base">
              Virtual Try-On Studio
            </span>
          </div>

          <nav className="hidden items-center gap-1.5 text-xs text-text-muted sm:flex">
            <span>Home</span>
            <ChevronRight className="size-3.5" />
            <span>Image</span>
            <ChevronRight className="size-3.5" />
            <span className="font-medium text-white">Virtual Try On Clothes</span>
          </nav>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="cursor-pointer rounded-full bg-brand-magenta px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-brand-accent"
          >
            Start creating
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pt-8 pb-16 sm:px-6">
        {/* Hero Headline matching Picsart */}
        <section className="mx-auto max-w-3xl text-center">
          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-5xl">
            Explore your style with Virtual Try On Clothes
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-text-muted sm:text-base">
            See how your next outfit really looks — without leaving your seat. Upload a photo,
            choose any outfit style, and watch AI dress you in seconds.
          </p>
        </section>

        {/* Core 2-Column Picsart Studio */}
        <section className="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left: Showcase / Result Canvas */}
          <div className="lg:col-span-6">
            <TryOnStage
              ref={stageRef}
              personSource={personSource}
              sampleModel={SAMPLE_MODELS[sampleIdx]}
              uploadedPhotoUrl={uploadedPhotoUrl}
              aiVtonResultUrl={aiVtonResultUrl}
              aiVtonBusy={aiVtonBusy}
              previewMode={previewMode}
              activeOutfit={activeOutfit}
              outfitVariant={activeVariant}
              onClearAiResult={() => setAiVtonResultUrl(null)}
            />
          </div>

          {/* Right: "Try on an outfit" Upload Dropzone Card */}
          <div
            className={`flex flex-col justify-between rounded-2xl border bg-bg-panel p-5 transition lg:col-span-6 ${
              isDragOver ? 'border-brand-magenta ring-2 ring-brand-magenta/40' : 'border-border-subtle'
            }`}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragOver(true);
            }}
            onDragLeave={() => setIsDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragOver(false);
              const file = e.dataTransfer.files?.[0];
              if (file && file.type.startsWith('image/')) handlePersonFile(file);
            }}
          >
            <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-bg-base/45 px-6 py-10 text-center">
              <div className="flex size-14 items-center justify-center rounded-2xl bg-brand-magenta/15 text-brand-magenta-bright">
                <ImagePlus className="size-7" />
              </div>

              <h2 className="mt-4 text-xl font-semibold text-white">Try on an outfit</h2>
              <p className="mt-1.5 max-w-sm text-sm text-text-muted">
                See how an outfit could look on a person in your photo.
              </p>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-brand-magenta px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-brand-magenta/25 transition hover:bg-brand-accent"
                >
                  <Upload className="size-4" />
                  Add file
                </button>
                <button
                  type="button"
                  onClick={() => setShowUrlInput((prev) => !prev)}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-bg-elevated px-5 py-2.5 text-sm font-medium text-white transition hover:bg-white/15"
                >
                  <Link2 className="size-4" />
                  Add a URL
                </button>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) handlePersonFile(file);
                }}
              />

              {showUrlInput && (
                <form
                  onSubmit={handlePersonUrlSubmit}
                  className="mt-4 flex w-full max-w-md items-center gap-2"
                >
                  <input
                    type="url"
                    value={personUrlDraft}
                    onChange={(e) => setPersonUrlDraft(e.target.value)}
                    placeholder="https://example.com/person.jpg"
                    className="flex-1 rounded-full border border-border-subtle bg-bg-base px-4 py-2 text-xs text-white placeholder:text-text-muted/60 focus:border-brand-magenta focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="cursor-pointer rounded-full bg-brand-magenta px-4 py-2 text-xs font-semibold text-white hover:bg-brand-accent"
                  >
                    Load
                  </button>
                </form>
              )}

              <p className="mt-4 text-[11px] text-text-muted">
                Drag and drop an image anywhere in this box, or choose a studio model below.
              </p>
            </div>

            {/* Quick sample model thumbnails inside the dropzone card */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-4">
              <div className="flex items-center gap-2.5">
                <span className="text-xs font-medium text-text-muted">Studio models:</span>
                {SAMPLE_MODELS.map((model, idx) => {
                  const active = personSource === 'sample' && sampleIdx === idx;
                  return (
                    <button
                      key={model.id}
                      type="button"
                      onClick={() => {
                        setSampleIdx(idx);
                        setPersonSource('sample');
                        setAiVtonResultUrl(null);
                        setAiVtonError(null);
                      }}
                      className={`inline-flex cursor-pointer items-center gap-2 rounded-full border py-1 pr-3 pl-1 text-xs font-medium transition ${
                        active
                          ? 'border-brand-magenta bg-brand-magenta/15 text-white'
                          : 'border-border-subtle bg-bg-elevated text-text-muted hover:text-white'
                      }`}
                    >
                      <img
                        src={model.imageUrl}
                        alt={model.name}
                        className="size-6 rounded-full object-cover"
                      />
                      <span>{idx === 0 ? 'Female Model' : 'Male Model'}</span>
                    </button>
                  );
                })}
              </div>

              {personSource === 'photo' && (
                <button
                  type="button"
                  onClick={() => {
                    setPersonSource('sample');
                    setAiVtonResultUrl(null);
                  }}
                  className="cursor-pointer text-xs font-medium text-brand-magenta-bright hover:underline"
                >
                  Use studio model
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Floating Picsart-Style Prompt & Reference Bar */}
        <section className="mx-auto mt-6 max-w-3xl rounded-2xl border border-white/10 bg-bg-panel/95 p-3.5 shadow-2xl shadow-black/60 backdrop-blur-xl">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }
                className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/10 bg-bg-elevated px-3 py-1 text-xs font-medium text-white transition hover:border-brand-magenta"
              >
                <Paperclip className="size-3.5 text-brand-magenta-bright" />
                <span>Ref:</span>
                <img
                  src={getGarmentPreviewUrl(activeOutfit, activeVariant)}
                  alt={activeOutfit.name}
                  className="size-4 rounded object-contain"
                />
                <span className="max-w-36 truncate">{activeOutfit.name}</span>
              </button>

              <button
                type="button"
                onClick={handleInspireClick}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/10 bg-bg-elevated px-3 py-1 text-xs font-medium text-text-muted transition hover:text-white"
              >
                <Sparkles className="size-3.5 text-brand-magenta-bright" />
                Inspire me
              </button>
            </div>

            {aiVtonError && (
              <span className="text-[11px] font-medium text-amber-300">{aiVtonError}</span>
            )}
          </div>

          <input
            type="text"
            value={promptText}
            onChange={(e) => setPromptText(e.target.value)}
            placeholder="Upload a photo and describe the outfit you want to try..."
            className="w-full bg-transparent px-1 py-2 text-sm text-white placeholder:text-text-muted/70 focus:outline-none"
          />

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setPreviewMode((prev) => (prev === 'instant' ? 'ai' : 'instant'))
                }
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/10 bg-bg-elevated px-3 py-1.5 text-xs font-medium text-white transition hover:border-brand-magenta"
              >
                <span>Mode: {previewMode === 'instant' ? 'Instant Preview' : 'AI Studio'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowModelSettings((v) => !v)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/10 bg-bg-elevated px-3 py-1.5 text-xs font-medium text-text-muted transition hover:text-white"
              >
                <SlidersHorizontal className="size-3.5" />
                <span>
                  {vtonConfig.provider === 'hf-idm-vton'
                    ? 'IDM-VTON · Free'
                    : vtonConfig.provider === 'fal-fashn'
                      ? 'fal.ai · FASHN v1.6'
                      : 'fal.ai · IDM-VTON'}
                </span>
              </button>
            </div>

            <button
              type="button"
              disabled={aiVtonBusy}
              onClick={handleRunTryOn}
              aria-label="Generate AI Virtual Try-On"
              className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-brand-magenta px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-brand-magenta/30 transition hover:bg-brand-accent disabled:cursor-not-allowed disabled:opacity-50"
            >
              {aiVtonBusy ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  <span>Generating...</span>
                </>
              ) : (
                <>
                  <span>Try On</span>
                  <ArrowUp className="size-4" />
                </>
              )}
            </button>
          </div>

          {showModelSettings && (
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border-subtle pt-3 text-xs">
              <select
                value={vtonConfig.provider}
                onChange={(e) =>
                  setVtonConfig((prev) => ({
                    ...prev,
                    provider: e.target.value as VtonProviderConfig['provider'],
                  }))
                }
                className="rounded-xl border border-border-subtle bg-bg-base px-3 py-1.5 text-xs text-white"
              >
                <option value="hf-idm-vton">IDM-VTON (Free community ZeroGPU)</option>
                <option value="fal-fashn">fal.ai · FASHN v1.6 (Fast · API key)</option>
                <option value="fal-idm-vton">fal.ai · IDM-VTON (API key)</option>
              </select>
              {vtonConfig.provider !== 'hf-idm-vton' && (
                <input
                  type="password"
                  value={vtonConfig.apiKey}
                  onChange={(e) =>
                    setVtonConfig((prev) => ({ ...prev, apiKey: e.target.value }))
                  }
                  placeholder="Enter fal_key_..."
                  className="min-w-48 flex-1 rounded-xl border border-border-subtle bg-bg-base px-3 py-1.5 text-xs text-white placeholder:text-text-muted/60"
                />
              )}
            </div>
          )}
        </section>

        {/* Clean Outfit Reference Gallery */}
        <section ref={catalogSectionRef} className="mt-14">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-white sm:text-2xl">
                Explore outfit references
              </h2>
              <p className="mt-1 text-xs text-text-muted sm:text-sm">
                Pick a studio garment or upload your own clothing photo to try on.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'ao-dai', label: 'Ao Dai' },
                  { id: 'outerwear', label: 'Jackets' },
                  { id: 'tops', label: 'Tops' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSelectedCategory(tab.id)}
                  className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                    selectedCategory === tab.id
                      ? 'bg-brand-magenta text-white'
                      : 'bg-bg-panel text-text-muted hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}

              <button
                type="button"
                onClick={() => garmentFileInputRef.current?.click()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-bg-elevated px-3.5 py-1.5 text-xs font-medium text-white transition hover:border-brand-magenta"
              >
                <Upload className="size-3.5 text-brand-magenta-bright" />
                Upload outfit
              </button>
              <input
                ref={garmentFileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) handleGarmentUpload(file);
                }}
              />
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {filteredOutfits.map((item) => {
              const selected = item.id === activeOutfitId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectOutfit(item)}
                  className={`group relative flex cursor-pointer flex-col overflow-hidden rounded-2xl border p-3 text-left transition ${
                    selected
                      ? 'border-brand-magenta bg-bg-elevated shadow-lg shadow-brand-magenta/15'
                      : 'border-border-subtle bg-bg-panel hover:border-white/25'
                  }`}
                >
                  {selected && (
                    <span className="absolute top-2.5 right-2.5 inline-flex size-5 items-center justify-center rounded-full bg-brand-magenta text-white">
                      <Check className="size-3 stroke-[3]" />
                    </span>
                  )}
                  <div className="flex h-36 items-center justify-center rounded-xl bg-bg-base/70 p-2">
                    <img
                      src={getGarmentPreviewUrl(item, item.variants[0])}
                      alt={item.name}
                      loading="lazy"
                      decoding="async"
                      className="max-h-full max-w-full object-contain transition-transform duration-200 group-hover:scale-105"
                    />
                  </div>
                  <p className="mt-2.5 truncate text-xs font-semibold text-white">{item.name}</p>
                  <p className="truncate text-[11px] text-text-muted">{item.subtitle}</p>
                </button>
              );
            })}
          </div>
        </section>

        {/* How to use section matching Picsart */}
        <section className="mt-14 rounded-2xl border border-border-subtle bg-bg-panel/70 p-6 sm:p-8">
          <h2 className="text-center text-xl font-bold text-white sm:text-2xl">
            How to use the Virtual Try On Clothes tool
          </h2>
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {HOW_TO_STEPS.map((item) => (
              <div
                key={item.step}
                className="rounded-xl border border-border-subtle bg-bg-base/60 p-4"
              >
                <span className="text-xs font-bold text-brand-magenta-bright">{item.step}</span>
                <h3 className="mt-1.5 text-sm font-semibold text-white">{item.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-text-muted">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
