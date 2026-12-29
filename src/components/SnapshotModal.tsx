import React, { useState } from 'react';
import { Download, X, Sparkles, SplitSquareHorizontal } from 'lucide-react';

interface SnapshotModalProps {
  open: boolean;
  beforeUrl: string;
  afterUrl: string;
  framedAfterUrl: string;
  garmentName: string;
  onClose: () => void;
}

export const SnapshotModal: React.FC<SnapshotModalProps> = ({
  open,
  beforeUrl,
  afterUrl,
  framedAfterUrl,
  garmentName,
  onClose,
}) => {
  const [splitPct, setSplitPct] = useState(50);
  const [useTetFrame, setUseTetFrame] = useState(true);

  if (!open) return null;

  const activeResultUrl = useTetFrame ? framedAfterUrl : afterUrl;

  const handleDownload = () => {
    const a = document.createElement('a');
    a.href = activeResultUrl;
    a.download = `tet-fit-2027-${Date.now()}.png`;
    a.click();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-2xl border border-tet-gold/40 bg-bg-panel p-5 shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-text-primary">
              <Sparkles className="size-4 text-tet-gold" />
              Ảnh Thử Đồ Tết · {garmentName}
            </h3>
            <p className="text-xs text-text-muted">
              Kéo thanh trượt để so sánh Trước / Sau khi mặc thử
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg p-1.5 text-text-muted hover:bg-bg-elevated hover:text-text-primary"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Interactive Before / After comparison stage */}
        <div className="relative mx-auto aspect-[4/3] w-full overflow-hidden rounded-xl border border-border-subtle bg-black">
          <img
            src={activeResultUrl}
            alt="Sau khi mặc thử"
            className="h-full w-full object-contain"
          />
          {beforeUrl && (
            <div
              className="absolute inset-y-0 left-0 overflow-hidden border-r-2 border-tet-gold"
              style={{ width: `${splitPct}%` }}
            >
              <img
                src={beforeUrl}
                alt="Ảnh gốc"
                className="h-full max-w-none object-contain"
                style={{ width: `${10000 / Math.max(1, splitPct)}%` }}
              />
            </div>
          )}

          <span className="absolute top-3 left-3 rounded-full bg-black/65 px-2.5 py-0.5 text-[11px] font-semibold text-white">
            Trước
          </span>
          <span className="absolute top-3 right-3 rounded-full bg-tet-red/85 px-2.5 py-0.5 text-[11px] font-semibold text-tet-gold">
            Sau khi thử
          </span>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <label className="flex flex-1 items-center gap-2 text-xs text-text-muted">
            <SplitSquareHorizontal className="size-4 text-tet-gold" />
            <span>So sánh</span>
            <input
              type="range"
              min={5}
              max={95}
              value={splitPct}
              onChange={(e) => setSplitPct(parseInt(e.target.value, 10))}
              className="h-1.5 flex-1 cursor-pointer accent-tet-gold"
            />
          </label>

          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-border-subtle bg-bg-elevated px-3 py-1.5 text-xs text-text-primary">
            <input
              type="checkbox"
              checked={useTetFrame}
              onChange={(e) => setUseTetFrame(e.target.checked)}
              className="accent-tet-red"
            />
            <span>Khung Thiệp Xuân 2027</span>
          </label>

          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-tet-red px-4 py-2 text-xs font-semibold text-white hover:bg-tet-red-bright"
          >
            <Download className="size-3.5" />
            Tải ảnh PNG
          </button>
        </div>
      </div>
    </div>
  );
};
