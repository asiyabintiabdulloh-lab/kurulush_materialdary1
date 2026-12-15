'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useT } from '@/lib/i18n';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { money } from '@/lib/format';
import { haptic } from '@/lib/telegram';
import { useAppStore, type PricedLine } from '@/store/useAppStore';
import { ProductArt } from '../catalog/ProductArt';

/** Tanlangan mahsulotlar — rang va naqshlari bilan */
export function OrderStack({ lines }: { lines: PricedLine[] }) {
  const t = useT();
  const setQuantity = useAppStore((s) => s.setQuantity);
  const removeFromCart = useAppStore((s) => s.removeFromCart);
  const openProduct = useAppStore((s) => s.openProduct);

  return (
    <div className="space-y-2.5">
      <AnimatePresence initial={false}>
        {lines.map(({ item, product, colorName, colorHex, patternNames, unitPrice, lineTotal }) => (
          <motion.div
            key={item.key}
            layout
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, x: -60, height: 0, marginTop: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={{ left: 0.4, right: 0 }}
            onDragEnd={(_, info) => {
              if (info.offset.x < -110) {
                haptic.warning();
                removeFromCart(item.key);
              }
            }}
            className="glass flex gap-3 rounded-3xl p-3"
          >
            <button onClick={() => openProduct(product.id)} className="h-[76px] w-[76px] shrink-0 overflow-hidden rounded-2xl">
              <ProductArt category={product.category} imageUrl={product.image_url} tint={colorHex ?? '#2C2C2E'} ornate={patternNames.length > 0} />
            </button>
            <div className="flex min-w-0 flex-1 flex-col">
              <div className="flex items-start gap-2">
                <div className="line-clamp-2 flex-1 text-[14px] font-semibold leading-tight">{product.name}</div>
                <button aria-label={t('cart.remove')} onClick={() => { haptic.tap(); removeFromCart(item.key); }} className="-m-1 p-1 text-steel/70">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              {(colorName || patternNames.length > 0) && (
                <div className="mt-1 flex flex-wrap items-center gap-1">
                  {colorName && (
                    <span className="chip bg-black/[0.045] !py-0.5 text-[11px] text-graphite/75">
                      <span className="h-2.5 w-2.5 rounded-full ring-1 ring-black/10" style={{ background: colorHex ?? '#888' }} />
                      {colorName}
                    </span>
                  )}
                  {patternNames.map((n) => (
                    <span key={n} className="chip bg-bronze-100/80 !py-0.5 text-[11px] text-bronze-700">
                      {n}
                    </span>
                  ))}
                </div>
              )}
              <div className="mt-auto flex items-end justify-between pt-2">
                <div>
                  <div className="tabular text-[15px] font-bold tracking-[-0.02em]">{money(lineTotal)}</div>
                  {item.quantity > 1 && <div className="tabular text-[11px] text-steel">{money(unitPrice, false)} × {item.quantity}</div>}
                </div>
                <div className="flex items-center rounded-full bg-black/[0.05]">
                  <button aria-label={t('cart.decrease')} onClick={() => { haptic.select(); setQuantity(item.key, item.quantity - 1); }} className="flex h-8 w-8 items-center justify-center">
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="tabular w-6 text-center text-[14px] font-semibold">{item.quantity}</span>
                  <button aria-label={t('cart.increase')} onClick={() => { haptic.select(); setQuantity(item.key, item.quantity + 1); }} className="flex h-8 w-8 items-center justify-center">
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
