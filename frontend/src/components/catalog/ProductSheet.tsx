'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Minus, Plus, ShieldCheck, Ruler, Layers, Paintbrush, Box, Hammer, ShoppingBag } from 'lucide-react';
import { catLabel, money, unitLabel } from '@/lib/format';
import { mediaSrc } from '@/lib/api';
import { useT } from '@/lib/i18n';
import type { Product } from '@/lib/types';
import { haptic } from '@/lib/telegram';
import { unitPriceFor, useAppStore } from '@/store/useAppStore';
import { BottomSheet } from '../ui/BottomSheet';
import { Button } from '../ui/Button';
import { ProductArt } from './ProductArt';
import { ColorAndPatternPicker } from './ColorAndPatternPicker';

/** Mahsulot tafsilotlari — pastdan chiquvchi oyna, rang/naqsh bilan jonli narx */
export function ProductSheet() {
  const t = useT();
  const id = useAppStore((s) => s.sheetProductId);
  const catalog = useAppStore((s) => s.catalog);
  const openProduct = useAppStore((s) => s.openProduct);
  const addToCart = useAppStore((s) => s.addToCart);
  const setTab = useAppStore((s) => s.setTab);
  const toast = useAppStore((s) => s.toast);

  const product = catalog?.products.find((p) => p.id === id) ?? null;
  const [colorId, setColorId] = useState<number | null>(null);
  const [patternIds, setPatternIds] = useState<number[]>([]);
  const [qty, setQty] = useState(1);

  // Yangi mahsulot ochilganda tanlovlarni tiklash
  useEffect(() => {
    if (!product) return;
    setColorId(product.customizable ? catalog?.colors[0]?.id ?? null : null);
    setPatternIds([]);
    setQty(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product?.id]);

  const color = catalog?.colors.find((c) => c.id === colorId) ?? null;

  const unitPrice = useMemo(() => {
    if (!product || !catalog) return 0;
    const deltas = patternIds.map((pid) => catalog.patterns.find((p) => p.id === pid)?.price_delta ?? 0);
    return unitPriceFor(product, color?.price_delta ?? 0, deltas);
  }, [product, catalog, color, patternIds]);

  const total = unitPrice * qty;
  const close = () => openProduct(null);

  const add = (goToCart: boolean) => {
    if (!product) return;
    haptic.success();
    addToCart({ product_id: product.id, quantity: qty, color_id: product.customizable ? colorId : null, pattern_ids: product.customizable ? patternIds : [] });
    close();
    if (goToCart) setTab('cart');
    else toast(t('ps.addedToCart'), 'ok');
  };

  const specs = product
    ? [
        product.metal_thickness_mm != null && {
          icon: Layers,
          label: t('ps.thickness'),
          value: t('ps.mm', { n: String(product.metal_thickness_mm).replace('.', ',') }),
        },
        product.profile_size && product.profile_size !== '—' && { icon: Box, label: t('ps.profile'), value: product.profile_size },
        product.paint_type && product.paint_type !== '—' && { icon: Paintbrush, label: t('ps.paint'), value: product.paint_type },
        product.dimensions && product.dimensions !== '—' && { icon: Ruler, label: t('ps.size'), value: product.dimensions },
      ].filter(Boolean) as { icon: React.ElementType; label: string; value: string }[]
    : [];

  return (
    <BottomSheet
      open={!!product}
      onClose={close}
      footer={
        product && (
          <div className="flex items-center gap-3">
            <div className="glass flex h-14 items-center rounded-[20px] px-1">
              <button aria-label={t('ps.decrease')} onClick={() => { haptic.select(); setQty((q) => Math.max(1, q - 1)); }} className="flex h-12 w-10 items-center justify-center">
                <Minus className="h-4 w-4" />
              </button>
              <span className="tabular w-7 text-center text-[16px] font-semibold">{qty}</span>
              <button aria-label={t('ps.increase')} onClick={() => { haptic.select(); setQty((q) => Math.min(1000, q + 1)); }} className="flex h-12 w-10 items-center justify-center">
                <Plus className="h-4 w-4" />
              </button>
            </div>
            <Button size="lg" className="flex-1 !px-3" onClick={() => add(true)} icon={<ShoppingBag className="h-5 w-5" />}>
              <span className="flex flex-col items-start leading-tight">
                <span className="text-[13px] font-medium opacity-75">{t('ps.toCart')}</span>
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span
                    key={total}
                    className="tabular text-[16px]"
                    initial={{ y: 10, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: -10, opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 500, damping: 32 }}
                  >
                    {money(total)}
                  </motion.span>
                </AnimatePresence>
              </span>
            </Button>
          </div>
        )
      }
    >
      {product && catalog && (
        <div className="space-y-5 pt-2">
          <div className="relative -mx-1 aspect-[4/3] overflow-hidden rounded-[28px] shadow-glass">
            {product.video_url ? (
              <video src={product.video_url} className="h-full w-full object-cover" autoPlay muted loop playsInline poster={mediaSrc(product.image_url) || undefined} />
            ) : product.image_url ? (
              <Gallery product={product} />
            ) : (
              <ProductArt
                category={product.category}
                alt={product.name}
                tint={product.customizable && color?.hex ? color.hex : '#2C2C2E'}
                ornate={patternIds.length > 0}
              />
            )}
            <span className="chip glass absolute left-3 top-3 text-graphite/80">{catLabel(product.category)}</span>
          </div>

          <div>
            <h2 className="text-[24px] font-bold leading-tight tracking-[-0.03em]">{product.name}</h2>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="tabular text-[20px] font-bold tracking-[-0.02em]">{money(unitPrice)}</span>
              <span className="text-[13px] text-steel">/ {unitLabel(product.unit)}</span>
              {unitPrice > product.price && (
                <span className="tabular text-[13px] text-steel">{t('ps.base', { price: money(product.price, false) })}</span>
              )}
            </div>
            {product.description && <p className="mt-2.5 text-[15px] leading-relaxed text-graphite/70">{product.description}</p>}
          </div>

          {(product.warranty_years > 0 || product.category !== 'materials') && (
            <div className="grid grid-cols-2 gap-2">
              {product.warranty_years > 0 && (
                <div className="flex items-center gap-2.5 rounded-2xl bg-ok/[0.08] p-3">
                  <ShieldCheck className="h-5 w-5 shrink-0 text-ok" />
                  <div className="text-[12.5px] font-semibold leading-tight text-ok">
                    {t('ps.antiRust', { n: Math.min(product.warranty_years, 5) })}
                  </div>
                </div>
              )}
              {product.category !== 'materials' && (
                <div className="flex items-center gap-2.5 rounded-2xl bg-bronze-100/70 p-3">
                  <Ruler className="h-5 w-5 shrink-0 text-bronze-700" />
                  <div className="text-[12.5px] font-semibold leading-tight text-bronze-700">{t('ps.freeMeasure')}</div>
                </div>
              )}
            </div>
          )}

          {product.customizable && (
            <ColorAndPatternPicker
              colors={catalog.colors}
              patterns={product.category === 'stoves' ? [] : catalog.patterns}
              colorId={colorId}
              patternIds={patternIds}
              onColor={setColorId}
              onPatterns={setPatternIds}
            />
          )}

          {specs.length > 0 && (
            <div>
              <div className="mb-2 text-[15px] font-semibold">{t('ps.specs')}</div>
              <div className="divide-y divide-black/[0.05] overflow-hidden rounded-2xl bg-white/60">
                {specs.map(({ icon: Icon, label, value }) => (
                  <div key={label} className="flex items-center gap-3 px-3.5 py-3">
                    <Icon className="h-4 w-4 text-steel" />
                    <span className="flex-1 text-[14px] text-graphite/70">{label}</span>
                    <span className="text-[14px] font-semibold">{value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {product.category !== 'materials' && (
            <div className="flex items-start gap-3 rounded-2xl bg-graphite/[0.04] p-3.5 text-[13px] leading-relaxed text-graphite/70">
              <Hammer className="mt-0.5 h-4 w-4 shrink-0" />
              {t('ps.finalPrice')}
            </div>
          )}

          <button onClick={() => add(false)} className="w-full py-1 text-center text-[14px] font-semibold text-bronze">
            {t('ps.onlyAdd')}
          </button>
        </div>
      )}
    </BottomSheet>
  );
}

/** Haqiqiy rasmlar: asosiy + qo'shimchalar, barmoq bilan suriladi (scroll-snap) */
function Gallery({ product }: { product: Product }) {
  const t = useT();
  const images = Array.from(new Set([product.image_url, ...(product.gallery || [])].filter(Boolean) as string[]));
  const [index, setIndex] = useState(0);
  const ref = useRef<HTMLDivElement>(null);

  const onScroll = () => {
    const el = ref.current;
    if (!el) return;
    setIndex(Math.round(el.scrollLeft / el.clientWidth));
  };

  return (
    <div className="relative h-full w-full">
      <div ref={ref} onScroll={onScroll} className="no-scrollbar flex h-full w-full snap-x snap-mandatory overflow-x-auto">
        {images.map((url, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={url + i}
            src={mediaSrc(url)!}
            alt={i === 0 ? product.name : t('ps.photo', { n: i + 1, total: images.length })}
            loading={i === 0 ? 'eager' : 'lazy'}
            className="h-full w-full shrink-0 snap-center object-cover"
          />
        ))}
      </div>
      {images.length > 1 && (
        <div className="absolute inset-x-0 bottom-3 flex justify-center gap-1.5">
          {images.map((_, i) => (
            <span key={i} className={i === index ? 'h-1.5 w-5 rounded-full bg-white shadow transition-all' : 'h-1.5 w-1.5 rounded-full bg-white/60 transition-all'} />
          ))}
        </div>
      )}
    </div>
  );
}
