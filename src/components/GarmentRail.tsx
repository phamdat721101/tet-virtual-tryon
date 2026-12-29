import React from 'react';
import { Plus, Sparkles, Check, Layers } from 'lucide-react';
import type { GarmentCategory, GarmentColorVariant, GarmentItem } from '../types/tryon';
import { getGarmentPreviewUrl } from '../engine/textureCache';

interface GarmentRailProps {
  items: GarmentItem[];
  activeOutfitId: string;
  activeAccessoryId: string | null;
  selectedVariants: Record<string, string>;
  activeCategory: GarmentCategory | 'all' | 'custom';
  onCategoryChange: (cat: GarmentCategory | 'all' | 'custom') => void;
  onSelectGarment: (item: GarmentItem) => void;
  onSelectVariant: (garmentId: string, variant: GarmentColorVariant) => void;
  onOpenCustomUpload: () => void;
}

const CATEGORIES: Array<{ id: GarmentCategory | 'all' | 'custom'; label: string }> = [
  { id: 'all', label: 'Tất cả' },
  { id: 'ao-dai', label: 'Áo Dài' },
  { id: 'outerwear', label: 'Blazer & Khoác' },
  { id: 'tops', label: 'Áo Du Xuân' },
  { id: 'accessories', label: 'Phụ Kiện AR' },
  { id: 'custom', label: 'Ảnh Tự Tải' },
];

export const GarmentRail: React.FC<GarmentRailProps> = ({
  items,
  activeOutfitId,
  activeAccessoryId,
  selectedVariants,
  activeCategory,
  onCategoryChange,
  onSelectGarment,
  onSelectVariant,
  onOpenCustomUpload,
}) => {
  const filtered = items.filter((item) => {
    if (activeCategory === 'all') return true;
    if (activeCategory === 'custom') return Boolean(item.isCustom);
    return item.category === activeCategory;
  });

  return (
    <section className="rounded-2xl border border-border-subtle bg-bg-panel/90 p-4 backdrop-blur-md">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="size-4 text-tet-gold" />
          <h2 className="text-sm font-semibold tracking-wide text-text-primary uppercase">
            Tủ Đồ Du Xuân · Chọn Để Thử Ngay
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {CATEGORIES.map((cat) => {
            const active = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onCategoryChange(cat.id)}
                className={`cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition ${
                  active
                    ? 'bg-tet-red text-white shadow-sm shadow-tet-red/30'
                    : 'bg-bg-elevated text-text-muted hover:text-text-primary'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={onOpenCustomUpload}
            className="ml-1 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-tet-gold/40 bg-tet-gold/10 px-3 py-1 text-xs font-medium text-tet-gold transition hover:bg-tet-gold/20"
          >
            <Plus className="size-3.5" />
            Tải đồ từ Shop
          </button>
        </div>
      </div>

      <div className="no-scrollbar flex gap-3 overflow-x-auto pb-1">
        {filtered.length === 0 ? (
          <div className="flex w-full items-center justify-between rounded-xl border border-dashed border-border-subtle bg-bg-base/50 px-4 py-6 text-sm text-text-muted">
            <span>Chưa có ảnh đồ tự tải nào. Bạn có thể tải ảnh áo từ Shopee/Zara và tách nền tự động.</span>
            <button
              type="button"
              onClick={onOpenCustomUpload}
              className="cursor-pointer rounded-lg bg-tet-red px-3 py-1.5 text-xs font-semibold text-white hover:bg-tet-red-bright"
            >
              + Tải ảnh ngay
            </button>
          </div>
        ) : (
          filtered.map((item) => {
            const isSelected =
              item.slot === 'outfit' ? item.id === activeOutfitId : item.id === activeAccessoryId;
            const variantId = selectedVariants[item.id] ?? item.variants[0].id;
            const activeVariant =
              item.variants.find((v) => v.id === variantId) ?? item.variants[0];
            const thumbSrc = getGarmentPreviewUrl(item, activeVariant);

            return (
              <div
                key={item.id}
                onClick={() => onSelectGarment(item)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectGarment(item);
                  }
                }}
                className={`group relative flex w-44 shrink-0 cursor-pointer flex-col justify-between rounded-xl border p-2.5 transition ${
                  isSelected
                    ? 'border-tet-gold bg-bg-elevated shadow-lg shadow-tet-red/15'
                    : 'border-border-subtle bg-bg-base/60 hover:border-tet-gold/45 hover:bg-bg-elevated/80'
                }`}
              >
                <div className="flex items-start justify-between gap-1">
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                      item.slot === 'accessory'
                        ? 'bg-tet-jade/20 text-tet-jade'
                        : 'bg-tet-red/20 text-tet-gold'
                    }`}
                  >
                    {item.slot === 'accessory' ? (
                      <span className="inline-flex items-center gap-1">
                        <Layers className="size-2.5" /> Phối kèm
                      </span>
                    ) : (
                      item.badge ?? 'Trang phục'
                    )}
                  </span>

                  {isSelected && (
                    <span className="inline-flex size-5 items-center justify-center rounded-full bg-tet-gold text-bg-base">
                      <Check className="size-3 stroke-[2.8]" />
                    </span>
                  )}
                </div>

                <div className="my-2 flex h-24 items-center justify-center rounded-lg bg-bg-panel/80 p-1.5">
                  <img
                    src={thumbSrc}
                    alt={item.name}
                    loading="lazy"
                    decoding="async"
                    className="max-h-full max-w-full object-contain transition-transform duration-200 group-hover:scale-105"
                  />
                </div>

                <div>
                  <p className="truncate text-xs font-semibold text-text-primary">{item.name}</p>
                  <p className="truncate text-[11px] text-text-muted">{item.subtitle}</p>

                  {item.variants.length > 1 && (
                    <div
                      className="mt-2 flex items-center gap-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {item.variants.map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          title={v.label}
                          onClick={() => {
                            onSelectVariant(item.id, v);
                            if (!isSelected) onSelectGarment(item);
                          }}
                          style={{ backgroundColor: v.primary }}
                          className={`size-4 cursor-pointer rounded-full border transition ${
                            v.id === activeVariant.id
                              ? 'scale-110 border-tet-gold ring-2 ring-tet-gold/40'
                              : 'border-white/30 opacity-80 hover:opacity-100'
                          }`}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
};
