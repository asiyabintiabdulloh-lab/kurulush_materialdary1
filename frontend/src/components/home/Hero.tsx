'use client';

import { motion } from 'framer-motion';
import { ArrowRight, ShieldCheck, Ruler, Truck, Paintbrush } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { ProductArt } from '../catalog/ProductArt';
import { haptic } from '@/lib/telegram';
import { useT, type TKey } from '@/lib/i18n';

const ADVANTAGES: { icon: React.ElementType; title: TKey; text: TKey }[] = [
  { icon: ShieldCheck, title: 'adv.warranty.title', text: 'adv.warranty.text' },
  { icon: Ruler, title: 'adv.measure.title', text: 'adv.measure.text' },
  { icon: Paintbrush, title: 'adv.color.title', text: 'adv.color.text' },
  { icon: Truck, title: 'adv.install.title', text: 'adv.install.text' },
];

export function Hero() {
  const t = useT();
  const setTab = useAppStore((s) => s.setTab);
  const setCategory = useAppStore((s) => s.setCategory);

  return (
    <section className="space-y-3">
      <motion.div
        className="glass-dark relative overflow-hidden rounded-[30px] p-5"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 260, damping: 26 }}
      >
        <div
          className="pointer-events-none absolute -right-10 -top-16 h-56 w-56 rounded-full opacity-60 blur-3xl"
          style={{ background: 'radial-gradient(circle, #C9AD84 0%, transparent 70%)' }}
        />
        <div className="pointer-events-none absolute -bottom-6 right-0 h-36 w-48 opacity-90 mix-blend-screen">
          <ProductArt category="gates" tint="#C9AD84" ornate bare />
        </div>
        <div className="relative max-w-[62%]">
          <div className="text-[12px] font-semibold uppercase tracking-[0.1em] text-bronze-300">{t('hero.eyebrow')}</div>
          <h2 className="mt-2 text-[24px] font-bold leading-[1.1] tracking-[-0.03em] text-white">{t('hero.title')}</h2>
          <p className="mt-2 text-[13.5px] leading-relaxed text-white/65">{t('hero.text')}</p>
          <motion.button
            whileTap={{ scale: 0.95 }}
            onClick={() => {
              haptic.tap();
              setCategory('gates');
              setTab('catalog');
            }}
            className="mt-4 inline-flex h-11 items-center gap-2 rounded-2xl bg-white px-4 text-[14px] font-semibold text-graphite shadow-[0_6px_20px_rgba(0,0,0,0.25)]"
          >
            {t('hero.cta')} <ArrowRight className="h-4 w-4" />
          </motion.button>
        </div>
      </motion.div>

      <div className="grid grid-cols-2 gap-2.5">
        {ADVANTAGES.map(({ icon: Icon, title, text }, i) => (
          <motion.div
            key={title}
            className="glass rounded-3xl p-3.5"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 * i + 0.1, type: 'spring', stiffness: 300, damping: 26 }}
          >
            <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-xl bg-graphite/[0.06]">
              <Icon className="h-[18px] w-[18px] text-graphite" strokeWidth={1.9} />
            </div>
            <div className="text-[14px] font-semibold tracking-[-0.01em]">{t(title)}</div>
            <div className="text-[12px] leading-snug text-steel">{t(text)}</div>
          </motion.div>
        ))}
      </div>
    </section>
  );
}
