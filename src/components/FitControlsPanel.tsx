import React, { useState } from 'react';
import {
  Sliders,
  RotateCcw,
  Eye,
  FlipHorizontal2,
  Activity,
  Wand2,
  X,
  KeyRound,
  AlertTriangle,
} from 'lucide-react';
import type {
  GarmentFitAdjustment,
  GarmentItem,
  TryOnMode,
  VtonProviderConfig,
} from '../types/tryon';

interface FitControlsPanelProps {
  activeOutfit: GarmentItem;
  activeAccessory: GarmentItem | null;
  fit: GarmentFitAdjustment;
  onChangeFit: (next: GarmentFitAdjustment) => void;
  onResetFit: () => void;
  onClearAccessory: () => void;
  occlusionEnabled: boolean;
  onToggleOcclusion: () => void;
  mirrorX: boolean;
  onToggleMirror: () => void;
  debugSkeleton: boolean;
  onToggleDebugSkeleton: () => void;
  mode: TryOnMode;
  manualPinsEnabled: boolean;
  onToggleManualPins: () => void;
  onResetManualPins: () => void;
  canRunAiVton: boolean;
  aiVtonBusy: boolean;
  aiVtonError: string | null;
  vtonConfig: VtonProviderConfig;
  onChangeVtonConfig: (next: VtonProviderConfig) => void;
  onRunAiVton: (config: VtonProviderConfig) => void;
}

interface SliderRowProps {
  label: string;
  valueLabel: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (val: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  valueLabel,
  value,
  min,
  max,
  step,
  onChange,
}) => (
  <label className="block space-y-1">
    <div className="flex items-center justify-between text-xs">
      <span className="text-text-muted">{label}</span>
      <span className="font-mono text-[11px] text-tet-gold">{valueLabel}</span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-bg-elevated accent-tet-red-bright"
    />
  </label>
);

export const FitControlsPanel: React.FC<FitControlsPanelProps> = ({
  activeOutfit,
  activeAccessory,
  fit,
  onChangeFit,
  onResetFit,
  onClearAccessory,
  occlusionEnabled,
  onToggleOcclusion,
  mirrorX,
  onToggleMirror,
  debugSkeleton,
  onToggleDebugSkeleton,
  mode,
  manualPinsEnabled,
  onToggleManualPins,
  onResetManualPins,
  canRunAiVton,
  aiVtonBusy,
  aiVtonError,
  vtonConfig,
  onChangeVtonConfig,
  onRunAiVton,
}) => {
  const [showAiDrawer, setShowAiDrawer] = useState(false);
  const { provider, apiKey } = vtonConfig;

  return (
    <aside className="flex flex-col gap-3 rounded-2xl border border-border-subtle bg-bg-panel/90 p-4 backdrop-blur-md">
      {/* Active outfit summary */}
      <div className="rounded-xl border border-border-subtle bg-bg-base/70 p-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-tet-gold">
              Đang mặc thử
            </p>
            <h3 className="text-sm font-semibold text-text-primary">{activeOutfit.name}</h3>
            <p className="mt-0.5 text-xs text-text-muted">{activeOutfit.occasion}</p>
          </div>
          <button
            type="button"
            onClick={onResetFit}
            title="Khôi phục thông số mặc định"
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-border-subtle bg-bg-elevated px-2 py-1 text-[11px] text-text-muted hover:text-text-primary"
          >
            <RotateCcw className="size-3" />
            Reset
          </button>
        </div>

        {activeAccessory && (
          <div className="mt-2.5 flex items-center justify-between rounded-lg border border-tet-jade/30 bg-tet-jade/10 px-2.5 py-1.5 text-xs">
            <span className="truncate font-medium text-tet-jade">
              + {activeAccessory.name}
            </span>
            <button
              type="button"
              onClick={onClearAccessory}
              className="ml-2 cursor-pointer text-tet-jade/80 hover:text-white"
              title="Bỏ phụ kiện"
            >
              <X className="size-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Fit sliders */}
      <div className="space-y-3 rounded-xl border border-border-subtle bg-bg-base/50 p-3">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-text-primary">
          <Sliders className="size-3.5 text-tet-gold" />
          <span>Tinh Chỉnh Phom Áo</span>
        </div>

        <SliderRow
          label="Độ rộng vai / thân"
          valueLabel={`${Math.round(fit.scaleX * 100)}%`}
          value={fit.scaleX}
          min={0.7}
          max={1.45}
          step={0.01}
          onChange={(scaleX) => onChangeFit({ ...fit, scaleX })}
        />
        <SliderRow
          label="Độ dài tà áo"
          valueLabel={`${Math.round(fit.scaleY * 100)}%`}
          value={fit.scaleY}
          min={0.75}
          max={1.9}
          step={0.01}
          onChange={(scaleY) => onChangeFit({ ...fit, scaleY })}
        />
        <SliderRow
          label="Dịch lên / xuống"
          valueLabel={`${fit.offsetY >= 0 ? '+' : ''}${Math.round(fit.offsetY * 100)}%`}
          value={fit.offsetY}
          min={-0.25}
          max={0.25}
          step={0.01}
          onChange={(offsetY) => onChangeFit({ ...fit, offsetY })}
        />
        <SliderRow
          label="Dịch trái / phải"
          valueLabel={`${fit.offsetX >= 0 ? '+' : ''}${Math.round(fit.offsetX * 100)}%`}
          value={fit.offsetX}
          min={-0.2}
          max={0.2}
          step={0.01}
          onChange={(offsetX) => onChangeFit({ ...fit, offsetX })}
        />
        <SliderRow
          label="Xoay góc nghiêng"
          valueLabel={`${fit.rotationDeg.toFixed(1)}°`}
          value={fit.rotationDeg}
          min={-20}
          max={20}
          step={0.5}
          onChange={(rotationDeg) => onChangeFit({ ...fit, rotationDeg })}
        />
        <SliderRow
          label="Độ phủ vải (Opacity)"
          valueLabel={`${Math.round(fit.opacity * 100)}%`}
          value={fit.opacity}
          min={0.45}
          max={1}
          step={0.01}
          onChange={(opacity) => onChangeFit({ ...fit, opacity })}
        />
        <SliderRow
          label="Độ cong cầu vai 3D"
          valueLabel={`${Math.round(fit.curveDepth * 100)}%`}
          value={fit.curveDepth}
          min={0}
          max={0.8}
          step={0.02}
          onChange={(curveDepth) => onChangeFit({ ...fit, curveDepth })}
        />
      </div>

      {/* AR Engine toggles */}
      <div className="space-y-2 rounded-xl border border-border-subtle bg-bg-base/50 p-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-text-primary">
          Bộ Xử Lý AR
        </p>

        <button
          type="button"
          onClick={onToggleOcclusion}
          className={`flex w-full cursor-pointer items-center justify-between rounded-lg border px-2.5 py-2 text-xs transition ${
            occlusionEnabled
              ? 'border-tet-jade/50 bg-tet-jade/10 text-text-primary'
              : 'border-border-subtle bg-bg-elevated/50 text-text-muted'
          }`}
        >
          <span className="flex items-center gap-2">
            <Eye className="size-3.5 text-tet-jade" />
            Tách lớp mặt & tóc lên trên cổ áo
          </span>
          <span className="font-mono text-[10px]">{occlusionEnabled ? 'ON' : 'OFF'}</span>
        </button>

        <button
          type="button"
          onClick={onToggleMirror}
          className={`flex w-full cursor-pointer items-center justify-between rounded-lg border px-2.5 py-2 text-xs transition ${
            mirrorX
              ? 'border-tet-gold/40 bg-tet-gold/10 text-text-primary'
              : 'border-border-subtle bg-bg-elevated/50 text-text-muted'
          }`}
        >
          <span className="flex items-center gap-2">
            <FlipHorizontal2 className="size-3.5 text-tet-gold" />
            Lật gương Webcam
          </span>
          <span className="font-mono text-[10px]">{mirrorX ? 'ON' : 'OFF'}</span>
        </button>

        <button
          type="button"
          onClick={onToggleDebugSkeleton}
          className={`flex w-full cursor-pointer items-center justify-between rounded-lg border px-2.5 py-2 text-xs transition ${
            debugSkeleton
              ? 'border-tet-red-bright/50 bg-tet-red/15 text-text-primary'
              : 'border-border-subtle bg-bg-elevated/50 text-text-muted'
          }`}
        >
          <span className="flex items-center gap-2">
            <Activity className="size-3.5 text-tet-red-bright" />
            Hiện khung xương AI (33 điểm)
          </span>
          <span className="font-mono text-[10px]">{debugSkeleton ? 'ON' : 'OFF'}</span>
        </button>

        {mode === 'photo' && (
          <div className="flex gap-1.5 pt-1">
            <button
              type="button"
              onClick={onToggleManualPins}
              className={`flex-1 cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                manualPinsEnabled
                  ? 'border-tet-gold bg-tet-gold/20 text-tet-gold'
                  : 'border-border-subtle bg-bg-elevated text-text-muted hover:text-text-primary'
              }`}
            >
              {manualPinsEnabled ? 'Đang kéo Pin 4 góc' : 'Kéo Pin 4 góc thủ công'}
            </button>
            {manualPinsEnabled && (
              <button
                type="button"
                onClick={onResetManualPins}
                className="cursor-pointer rounded-lg border border-border-subtle bg-bg-elevated px-2.5 py-1.5 text-xs text-text-muted hover:text-text-primary"
              >
                Auto
              </button>
            )}
          </div>
        )}
      </div>

      {/* Optional Generative AI VTON Bridge */}
      <div className="rounded-xl border border-border-subtle bg-bg-base/50 p-3">
        <button
          type="button"
          onClick={() => setShowAiDrawer((prev) => !prev)}
          className="flex w-full cursor-pointer items-center justify-between text-xs font-semibold text-tet-gold"
        >
          <span className="flex items-center gap-1.5">
            <Wand2 className="size-3.5" />
            AI Diffusion VTON (Ảnh tĩnh nâng cao)
          </span>
          <span className="text-[10px] text-text-muted">{showAiDrawer ? 'Ẩn' : 'Mở'}</span>
        </button>

        {showAiDrawer && (
          <div className="mt-2.5 space-y-2 border-t border-border-subtle pt-2.5 text-xs">
            <p className="text-[11px] leading-relaxed text-text-muted">
              {provider === 'hf-idm-vton'
                ? 'Thử đồ siêu thực phong cách Picsart AI (IDM-VTON miễn phí, giữ dáng & nếp vải tự nhiên trên ảnh mẫu hoặc ảnh của bạn).'
                : 'Dùng fal.ai API key cá nhân (chỉ giữ trên trình duyệt) để render tốc độ cao.'}
            </p>
            <select
              value={provider}
              onChange={(e) =>
                onChangeVtonConfig({
                  ...vtonConfig,
                  provider: e.target.value as VtonProviderConfig['provider'],
                })
              }
              className="w-full rounded-lg border border-border-subtle bg-bg-elevated px-2.5 py-1.5 text-xs text-text-primary"
            >
              <option value="hf-idm-vton">IDM-VTON Miễn phí (Không cần API key)</option>
              <option value="fal-fashn">fal.ai · FASHN v1.6 (Nhanh · cần key)</option>
              <option value="fal-idm-vton">fal.ai · IDM-VTON (Cần key)</option>
            </select>
            {provider !== 'hf-idm-vton' && (
              <div className="relative">
                <KeyRound className="pointer-events-none absolute top-2 left-2.5 size-3.5 text-text-muted" />
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) =>
                    onChangeVtonConfig({ ...vtonConfig, apiKey: e.target.value })
                  }
                  placeholder="fal_key_..."
                  className="w-full rounded-lg border border-border-subtle bg-bg-elevated py-1.5 pr-2.5 pl-8 text-xs text-text-primary placeholder:text-text-muted/60"
                />
              </div>
            )}

            {aiVtonError && (
              <div className="flex items-start gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 p-2 text-[11px] text-red-300">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                <span>{aiVtonError}</span>
              </div>
            )}

            <button
              type="button"
              disabled={!canRunAiVton || aiVtonBusy}
              onClick={() => onRunAiVton({ provider, apiKey })}
              className="w-full cursor-pointer rounded-lg bg-tet-gold px-3 py-1.5 text-xs font-semibold text-bg-base transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {aiVtonBusy
                ? 'Đang ghép AI siêu thực (15–35s)...'
                : canRunAiVton
                  ? 'Thử đồ siêu thực bằng AI (Picsart style)'
                  : 'Chụp hoặc tải ảnh / chọn Mẫu trước khi chạy AI'}
            </button>
          </div>
        )}
      </div>
    </aside>
  );
};
