import React, { useEffect, useState } from 'react';
import { Upload, X, Sparkles, Check } from 'lucide-react';
import type { GarmentItem, GarmentSlot } from '../types/tryon';
import { processUploadedGarmentFile } from '../engine/bgRemover';

interface CustomGarmentModalProps {
  open: boolean;
  onClose: () => void;
  onAddGarment: (item: GarmentItem) => void;
}

export const CustomGarmentModal: React.FC<CustomGarmentModalProps> = ({
  open,
  onClose,
  onAddGarment,
}) => {
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState('');
  const [slot, setSlot] = useState<GarmentSlot>('outfit');
  const [removeBg, setRemoveBg] = useState(true);
  const [tolerance, setTolerance] = useState(46);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [removedPct, setRemovedPct] = useState<number>(0);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!file) return;
    let cancelled = false;
    setProcessing(true);
    setError(null);
    processUploadedGarmentFile(file, removeBg, tolerance)
      .then((res) => {
        if (cancelled) return;
        setPreviewUrl(res.dataUrl);
        setRemovedPct(res.removedPixelsPct);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Lỗi xử lý ảnh');
      })
      .finally(() => {
        if (!cancelled) setProcessing(false);
      });
    return () => {
      cancelled = true;
    };
  }, [file, removeBg, tolerance]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!previewUrl) return;
    const label = name.trim() || file?.name.replace(/\.[^.]+$/, '') || 'Đồ Tết Tự Tải';
    const id = `custom-${Date.now()}`;
    const newItem: GarmentItem = {
      id,
      name: label,
      subtitle: removeBg ? `Đã tách nền (${removedPct}%)` : 'Ảnh gốc tự tải',
      category: slot === 'accessory' ? 'accessories' : 'tops',
      slot,
      badge: 'Tự tải',
      occasion: 'Tự phối từ ảnh shop',
      isCustom: true,
      customDataUrl: previewUrl,
      anchors: {
        leftShoulderU: 0.22,
        rightShoulderU: 0.78,
        shoulderV: 0.12,
        collarV: 0.1,
        hemV: 0.94,
        waistRatio: 0.96,
        hemRatio: 1.02,
      },
      defaultFit: {
        scaleX: 1.06,
        scaleY: 1.25,
        offsetX: 0,
        offsetY: -0.02,
        rotationDeg: 0,
        opacity: 0.96,
        curveDepth: 0.22,
      },
      variants: [{ id: 'custom', label: 'Mặc định', primary: '#c81e2b', accent: '#facc15' }],
    };
    onAddGarment(newItem);
    setFile(null);
    setName('');
    setPreviewUrl('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-border-subtle bg-bg-panel p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-text-primary">
              Tải Đồ Từ Ảnh Shop (Shopee / Zara / Local Brand)
            </h3>
            <p className="text-xs text-text-muted">
              Tự động tách nền trắng/trơn trên trình duyệt để mặc thử real-time ngay.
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

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-tet-gold/40 bg-bg-base/60 p-5 text-center transition hover:border-tet-gold hover:bg-bg-elevated/60">
            <Upload className="mb-2 size-6 text-tet-gold" />
            <span className="text-xs font-semibold text-text-primary">
              {file ? file.name : 'Chọn ảnh áo dài, blazer, áo thun hoặc phụ kiện'}
            </span>
            <span className="mt-1 text-[11px] text-text-muted">PNG, JPG, WebP (nền sáng hoặc PNG trong suốt)</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const picked = e.target.files?.[0];
                e.target.value = '';
                if (picked) {
                  setFile(picked);
                  if (!name) setName(picked.name.replace(/\.[^.]+$/, ''));
                }
              }}
            />
          </label>

          {processing && !previewUrl && (
            <div className="rounded-xl border border-tet-gold/30 bg-bg-base/70 p-3 text-center text-xs text-tet-gold">
              Đang xử lý ảnh và tách nền tự động...
            </div>
          )}

          {previewUrl && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div
                className="flex h-44 items-center justify-center rounded-xl border border-border-subtle p-3"
                style={{
                  backgroundImage:
                    'linear-gradient(45deg, #1f1b1a 25%, transparent 25%), linear-gradient(-45deg, #1f1b1a 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #1f1b1a 75%), linear-gradient(-45deg, transparent 75%, #1f1b1a 75%)',
                  backgroundSize: '16px 16px',
                  backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0',
                }}
              >
                {processing ? (
                  <span className="text-xs text-tet-gold">Đang tách nền...</span>
                ) : (
                  <img
                    src={previewUrl}
                    alt="Preview"
                    className="max-h-full max-w-full object-contain"
                  />
                )}
              </div>

              <div className="space-y-2.5 text-xs">
                <label className="block space-y-1">
                  <span className="text-text-muted">Tên món đồ</span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="VD: Áo dài đỏ Shopee"
                    className="w-full rounded-lg border border-border-subtle bg-bg-elevated px-2.5 py-1.5 text-text-primary"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-text-muted">Loại layer</span>
                  <select
                    value={slot}
                    onChange={(e) => setSlot(e.target.value as GarmentSlot)}
                    className="w-full rounded-lg border border-border-subtle bg-bg-elevated px-2.5 py-1.5 text-text-primary"
                  >
                    <option value="outfit">Quần áo (Theo vai & hông)</option>
                    <option value="accessory">Phụ kiện mặt / mắt</option>
                  </select>
                </label>

                <label className="flex cursor-pointer items-center gap-2 pt-1">
                  <input
                    type="checkbox"
                    checked={removeBg}
                    onChange={(e) => setRemoveBg(e.target.checked)}
                    className="accent-tet-red"
                  />
                  <span className="flex items-center gap-1 text-text-primary">
                    <Sparkles className="size-3.5 text-tet-gold" />
                    Tự tách nền ({removedPct}%)
                  </span>
                </label>

                {removeBg && (
                  <label className="block space-y-1">
                    <div className="flex justify-between text-[11px] text-text-muted">
                      <span>Độ nhạy tách nền</span>
                      <span className="font-mono text-tet-gold">{tolerance}</span>
                    </div>
                    <input
                      type="range"
                      min={16}
                      max={96}
                      value={tolerance}
                      onChange={(e) => setTolerance(parseInt(e.target.value, 10))}
                      className="h-1.5 w-full accent-tet-red"
                    />
                  </label>
                )}
              </div>
            </div>
          )}

          {error && <p className="text-xs text-red-400">{error}</p>}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-xl border border-border-subtle px-4 py-2 text-xs font-medium text-text-muted hover:text-text-primary"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={!previewUrl || processing}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-tet-red px-4 py-2 text-xs font-semibold text-white hover:bg-tet-red-bright disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Check className="size-3.5" />
              Đưa vào tủ đồ thử ngay
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
