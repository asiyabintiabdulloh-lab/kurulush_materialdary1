'use client';

import { ChevronRight } from 'lucide-react';
import { CATEGORIES, catLabel } from '@/lib/format';
import type { Category } from '@/lib/types';
import { useT } from '@/lib/i18n';
import { isStaffRole, useAppStore } from '@/store/useAppStore';
import { Header } from './Header';
import { Stories } from './Stories';
import { Hero } from './Hero';
import { QuickServiceForm } from './QuickServiceForm';
import { GateHomeCard } from '../gate/GateHome';
import { ProductCard } from '../catalog/ProductCard';
import { ProductArt } from '../catalog/ProductArt';
import { haptic } from '@/lib/telegram';

export function HomeScreen() {
  const t = useT();
  const user = useAppStore((s) => s.user);
  const catalog = useAppStore((s) => s.catalog);
  const setTab = useAppStore((s) => s.setTab);
  const setCategory = useAppStore((s) => s.setCategory);

  const featured = (catalog?.products ?? []).filter((p) => p.is_active && p.category !== 'materials').slice(0, 4);

  const openCategory = (c: Category) => {
    haptic.tap();
    setCategory(c);
    setTab('catalog');
  };

  return (
    <div>
      <Header />
      <div className="space-y-6 px-5 pt-2">
        <Stories />

        {/* Ishchi va admin uchun — eng birinchi navbatda tezkor kiritish doskasi */}
        {isStaffRole(user) && <GateHomeCard />}
        {isStaffRole(user) && <QuickServiceForm />}

        <Hero />

        <section>
          <h3 className="section-title mb-2.5 px-1">{t('home.categories')}</h3>
          <div className="grid grid-cols-3 gap-2.5">
            {CATEGORIES.map((c) => (
              <button key={c} onClick={() => openCategory(c)} className="glass overflow-hidden rounded-3xl text-left active:scale-[0.97]">
                <div className="aspect-[4/3]">
                  <ProductArt category={c} />
                </div>
                <div className="truncate px-2.5 py-2 text-[12.5px] font-semibold">{catLabel(c)}</div>
              </button>
            ))}
          </div>
        </section>

        {featured.length > 0 && (
          <section>
            <div className="mb-2.5 flex items-center justify-between px-1">
              <h3 className="section-title">{t('home.popular')}</h3>
              <button onClick={() => setTab('catalog')} className="flex items-center text-[14px] font-medium text-bronze">
                {t('home.all')} <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {featured.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
