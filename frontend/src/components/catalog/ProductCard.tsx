'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import { Plus, Check, Pencil, Scissors } from 'lucide-react';
import { money, unitLabel } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { haptic } from '@/lib/telegram';
import type { Product } from '@/lib/types';
import { isAdminRole, useAppStore } from '@/store/useAppStore';
import { ProductArt } from './ProductArt';
import { PriceEditModal } from '../erp/AdminPriceEditor';

export function ProductCard({ product }: { product: Product }) {
  const t = useT();
  const addToCart = useAppStore((s) => s.addToCart);
  const openProduct = useAppStore((s) => s.openProduct);
  const toast = useAppStore((s) => s.toast);
  const user = useAppStore((s) => s.user);
  const defaultColor = useAppStore((s) => s.catalog?.colors[0]);
  const [added, setAdded] = useState(false);
  const [editing, setEditing] = useState(false);

  const quickAdd = (e: React.MouseEvent) => {
    e.stopPropagation();
    haptic.press();
    // Profil / list: avval butun, yarim yoki o'lcham tanlanadi
    if (product.cut_mode) return openProduct(product.id);
    addToCart({
      product_id: product.id,
      quantity: 1,
      // Rang tanlanadigan buyumga standart rang (qora mat) qo'yiladi — savatchada o'zgartirish mumkin
      color_id: product.customizable && defaultColor ? defaultColor.id : null,
      pattern_ids: [],
    });
    setAdded(true);
    toast(t('card.added', { name: product.name }), 'ok');
    setTimeout(() => setAdded(false), 1200);
  };

  return (
    <>
      <motion.article
        layout
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.96 }}
        whileTap={{ scale: 0.97 }}
        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
        onClick={() => {
          haptic.tap();
          openProduct(product.id);
        }}
        className="glass relative flex cursor-pointer flex-col overflow-hidden rounded-[26px]"
      >
        <div className="relative aspect-square">
          <ProductArt category={product.category} imageUrl={product.image_url} alt={product.name} ornate={product.category === 'gates' && product.price > 12e6} />
          {product.cut_mode && (
            <span className="chip glass absolute left-2.5 top-2.5 !px-2 text-[10.5px] text-graphite/80">
              <Scissors className="h-3 w-3" /> {t('cut.badge')}
            </span>
          )}
          {isAdminRole(user) && (
            <button
              aria-label={t('card.editPrice')}
              onClick={(e) => {
                e.stopPropagation();
                haptic.tap();
                setEditing(true);
              }}
              className="glass absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full text-bronze-700"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          )}
          {!product.is_active && (
            <span className="chip absolute bottom-2.5 right-2.5 bg-danger/90 text-[10.5px] text-white">{t('card.hidden')}</span>
          )}
        </div>

        <div className="flex flex-1 flex-col p-3 pr-2.5">
          <h4 className="line-clamp-2 min-h-[2.5em] text-[14px] font-semibold leading-tight tracking-[-0.01em]">{product.name}</h4>
          <div className="mt-2 flex items-end justify-between gap-1">
            <div className="min-w-0">
              {product.customizable && <div className="text-[10.5px] text-steel">{t('card.from')}</div>}
              <div className="tabular whitespace-nowrap text-[15px] font-bold tracking-[-0.02em]">{money(product.price, false)}</div>
              <div className="text-[11px] text-steel">{t('card.perUnit', { unit: unitLabel(product.unit) })}</div>
            </div>
            <motion.button
              aria-label={t('card.addToCart')}
              onClick={quickAdd}
              whileTap={{ scale: 0.85 }}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-graphite-700 to-graphite-900 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_4px_12px_rgba(28,28,30,0.3)]"
            >
              <AnimatePresence mode="wait" initial={false}>
                {added ? (
                  <motion.span key="c" initial={{ scale: 0, rotate: -90 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }}>
                    <Check className="h-5 w-5" />
                  </motion.span>
                ) : (
                  <motion.span key="p" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}>
                    <Plus className="h-5 w-5" />
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>
          </div>
        </div>
      </motion.article>

      {editing && <PriceEditModal product={product} onClose={() => setEditing(false)} />}
    </>
  );
}
