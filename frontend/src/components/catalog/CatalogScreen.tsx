'use client';

import { AnimatePresence } from 'framer-motion';
import { useT } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Search, X, PackageSearch } from 'lucide-react';
import type { Category } from '@/lib/types';
import { useAppStore } from '@/store/useAppStore';
import { CategoryFilter } from './CategoryFilter';
import { ProductCard } from './ProductCard';
import { EmptyState } from '../ui/Field';

export function CatalogScreen() {
  const t = useT();
  const catalog = useAppStore((s) => s.catalog);
  const category = useAppStore((s) => s.category);
  const setCategory = useAppStore((s) => s.setCategory);
  const [q, setQ] = useState('');

  const products = useMemo(() => (catalog?.products ?? []).filter((p) => p.is_active), [catalog]);

  const counts = useMemo(() => {
    const c: Partial<Record<Category | 'all', number>> = { all: products.length };
    for (const p of products) c[p.category] = (c[p.category] ?? 0) + 1;
    return c;
  }, [products]);

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return products.filter(
      (p) =>
        (category === 'all' || p.category === category) &&
        (!needle || p.name.toLowerCase().includes(needle) || (p.description ?? '').toLowerCase().includes(needle))
    );
  }, [products, category, q]);

  return (
    <div className="px-5" style={{ paddingTop: 'calc(14px + var(--safe-top))' }}>
      <div className="sticky top-0 z-20 -mx-5 space-y-3 bg-gradient-to-b from-ivory via-ivory/95 to-ivory/0 px-5 pb-3 pt-1">
        <h1 className="text-[30px] font-bold tracking-[-0.035em]">{t('cat.title')}</h1>
        <div className="glass flex items-center gap-2 rounded-2xl px-3.5">
          <Search className="h-[18px] w-[18px] text-steel" />
          <input
            className="h-11 flex-1 bg-transparent text-[15px] outline-none placeholder:text-steel/80"
            placeholder={t('cat.search')}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            type="search"
            enterKeyHint="search"
          />
          {q && (
            <button aria-label={t('cat.clear')} onClick={() => setQ('')} className="rounded-full bg-black/10 p-0.5 text-white">
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <CategoryFilter value={category} onChange={setCategory} counts={counts} />
      </div>

      {visible.length === 0 ? (
        <EmptyState icon={<PackageSearch className="h-7 w-7" />} title={t('cat.nothing')} text={t('cat.nothingHint')} />
      ) : (
        <div className="grid grid-cols-2 gap-3 pt-1">
          <AnimatePresence initial={false}>
            {visible.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
