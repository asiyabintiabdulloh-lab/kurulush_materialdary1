'use client';

import { AnimatePresence, motion, type PanInfo } from 'framer-motion';
import { useState } from 'react';
import { ArrowRight, Paintbrush, Ruler, ShieldCheck, Sparkles, Star, Wrench, LayoutGrid } from 'lucide-react';
import { api } from '@/lib/api';
import { haptic } from '@/lib/telegram';
import { useAppStore } from '@/store/useAppStore';
import { Button } from '../ui/Button';
import { ProductArt } from '../catalog/ProductArt';
import type { User } from '@/lib/types';
import { useT, type TKey } from '@/lib/i18n';
import { LangSwitch } from '../ui/LangSwitch';

const SLIDES = [
  { eyebrow: 'ob.s1.eyebrow', title: 'ob.s1.title', text: 'ob.s1.text', visual: 'problem' },
  { eyebrow: 'ob.s2.eyebrow', title: 'ob.s2.title', text: null, visual: 'steps' },
  { eyebrow: 'ob.s3.eyebrow', title: 'ob.s3.title', text: null, visual: 'proof' },
  { eyebrow: 'ob.s4.eyebrow', title: 'ob.s4.title', text: 'ob.s4.text', visual: 'start' },
] as const satisfies readonly { eyebrow: TKey; title: TKey; text: TKey | null; visual: string }[];

// Ishonch slaydidagi va'dalar — ustaxonangizning haqiqiy natijalari bilan almashtiring (strings/onboarding.ts)
const PROMISES: TKey[] = ['ob.promise1', 'ob.promise2', 'ob.promise3'];

const STEPS: { icon: React.ElementType; title: TKey; text: TKey }[] = [
  { icon: LayoutGrid, title: 'ob.step1.title', text: 'ob.step1.text' },
  { icon: Paintbrush, title: 'ob.step2.title', text: 'ob.step2.text' },
  { icon: Ruler, title: 'ob.step3.title', text: 'ob.step3.text' },
];

export function Onboarding() {
  const t = useT();
  const [index, setIndex] = useState(0);
  const [dir, setDir] = useState(1);
  const [finishing, setFinishing] = useState(false);
  const completeOnboarding = useAppStore((s) => s.completeOnboarding);
  const setUser = useAppStore((s) => s.setUser);

  const go = (next: number) => {
    if (next < 0 || next >= SLIDES.length) return;
    haptic.select();
    setDir(next > index ? 1 : -1);
    setIndex(next);
  };

  const finish = async () => {
    setFinishing(true);
    haptic.success();
    completeOnboarding(); // localStorage — darhol
    try {
      const { user } = await api.post<{ user: User }>('/me/onboarded');
      setUser(user); // baza — boshqa qurilmada ham qayta chiqmaydi
    } catch {
      /* lokal belgi yetarli */
    }
  };

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.x < -60) go(index + 1);
    else if (info.offset.x > 60) go(index - 1);
  };

  const slide = SLIDES[index];
  const last = index === SLIDES.length - 1;

  return (
    <motion.div
      className="mx-auto flex min-h-[100dvh] max-w-[640px] flex-col px-6"
      style={{ paddingTop: 'calc(16px + var(--safe-top))', paddingBottom: 'calc(20px + var(--safe-bottom))' }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ duration: 0.3 }}
    >
      <div className="flex items-center justify-between py-2">
        <div className="flex gap-1.5" role="tablist" aria-label={t('ob.slides')}>
          {SLIDES.map((_, i) => (
            <button key={i} aria-label={t('ob.slideN', { n: i + 1 })} onClick={() => go(i)} className="py-2">
              <motion.span
                className="block h-1.5 rounded-full bg-graphite"
                animate={{ width: i === index ? 24 : 6, opacity: i === index ? 1 : 0.2 }}
                transition={{ type: 'spring', stiffness: 500, damping: 34 }}
              />
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3">
          {/* Til tanlash — birinchi ekrandayoq */}
          <LangSwitch size="sm" />
          {!last && (
            <button onClick={() => go(SLIDES.length - 1)} className="text-[14px] font-medium text-steel">
              {t('ob.skip')}
            </button>
          )}
        </div>
      </div>

      <motion.div className="relative flex flex-1 flex-col" drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={0.18} onDragEnd={onDragEnd}>
        <AnimatePresence mode="wait" custom={dir}>
          <motion.div
            key={index}
            custom={dir}
            initial={{ opacity: 0, x: dir * 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: dir * -40 }}
            transition={{ type: 'spring', stiffness: 340, damping: 34 }}
            className="flex flex-1 flex-col"
          >
            <div className="flex flex-1 items-center justify-center py-6">
              <Visual kind={slide.visual} />
            </div>
            <div className="pb-6">
              <div className="mb-2 text-[13px] font-semibold uppercase tracking-[0.08em] text-bronze">{t(slide.eyebrow)}</div>
              <h1 className="text-[30px] font-bold leading-[1.1] tracking-[-0.03em] text-graphite">{t(slide.title)}</h1>
              {slide.text && <p className="mt-3 text-[16px] leading-relaxed text-graphite/65">{t(slide.text)}</p>}
            </div>
          </motion.div>
        </AnimatePresence>
      </motion.div>

      {last ? (
        <Button size="lg" variant="primary" block loading={finishing} onClick={finish} icon={<Sparkles className="h-5 w-5" />}>
          {t('ob.start')}
        </Button>
      ) : (
        <Button size="lg" variant="primary" block onClick={() => go(index + 1)}>
          {t('ob.next')} <ArrowRight className="h-5 w-5" />
        </Button>
      )}
    </motion.div>
  );
}

function Visual({ kind }: { kind: (typeof SLIDES)[number]['visual'] }) {
  const t = useT();
  if (kind === 'problem') {
    return (
      <div className="relative h-72 w-full max-w-[340px]">
        <motion.div
          className="glass absolute left-0 top-4 h-44 w-52 overflow-hidden rounded-[28px]"
          initial={{ rotate: -8, y: 20, opacity: 0 }}
          animate={{ rotate: -6, y: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 200, damping: 20, delay: 0.05 }}
        >
          <ProductArt category="gates" ornate />
        </motion.div>
        <motion.div
          className="glass absolute right-0 top-20 h-40 w-44 overflow-hidden rounded-[28px]"
          initial={{ rotate: 10, y: 30, opacity: 0 }}
          animate={{ rotate: 6, y: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 200, damping: 20, delay: 0.15 }}
        >
          <ProductArt category="stoves" tint="#6B4F2A" />
        </motion.div>
        <motion.div
          className="glass absolute bottom-0 left-12 h-32 w-48 overflow-hidden rounded-[28px]"
          initial={{ y: 40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 200, damping: 20, delay: 0.25 }}
        >
          <ProductArt category="pergolas" tint="#114232" />
        </motion.div>
      </div>
    );
  }

  if (kind === 'steps') {
    return (
      <div className="w-full max-w-[360px] space-y-3">
        {STEPS.map(({ icon: Icon, title, text }, i) => (
          <motion.div
            key={title}
            className="glass flex items-center gap-4 rounded-3xl p-4"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 24, delay: i * 0.1 }}
          >
            <div className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-b from-graphite-700 to-graphite-900 text-white">
              <Icon className="h-6 w-6" />
              <span className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-bronze text-[12px] font-bold text-white ring-2 ring-ivory">
                {i + 1}
              </span>
            </div>
            <div>
              <div className="text-[17px] font-semibold tracking-[-0.01em]">{t(title)}</div>
              <div className="text-[14px] text-steel">{t(text)}</div>
            </div>
          </motion.div>
        ))}
      </div>
    );
  }

  if (kind === 'proof') {
    const stats = [
      { value: t('ob.stat1.value'), label: t('ob.stat1.label') },
      { value: t('ob.stat2.value'), label: t('ob.stat2.label') },
      { value: t('ob.stat3.value'), label: t('ob.stat3.label') },
    ];
    return (
      <div className="w-full max-w-[360px]">
        <div className="grid grid-cols-3 gap-2.5">
          {stats.map((s, i) => (
            <motion.div
              key={s.label}
              className="glass flex flex-col items-center rounded-3xl px-2 py-5 text-center"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ type: 'spring', stiffness: 300, damping: 22, delay: i * 0.08 }}
            >
              <div className="tabular flex items-center gap-1 text-[22px] font-bold tracking-[-0.03em]">
                {s.value}
              </div>
              <div className="mt-1 text-[11.5px] leading-tight text-steel">{s.label}</div>
            </motion.div>
          ))}
        </div>
        <motion.div
          className="glass mt-3 space-y-2.5 rounded-3xl p-4"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
        >
          {PROMISES.map((p) => (
            <div key={p} className="flex items-start gap-2.5 text-[14px] leading-snug text-graphite/80">
              <Star className="mt-0.5 h-4 w-4 shrink-0 fill-bronze text-bronze" />
              {t(p)}
            </div>
          ))}
        </motion.div>
        <div className="mt-3 flex items-center justify-center gap-2 text-[13px] text-steel">
          <ShieldCheck className="h-4 w-4" /> {t('ob.proofFooter')}
        </div>
      </div>
    );
  }

  return (
    <motion.div
      className="relative flex h-60 w-60 items-center justify-center"
      initial={{ scale: 0.8, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 220, damping: 18 }}
    >
      <motion.div
        className="absolute inset-0 rounded-full bg-gradient-to-br from-bronze-300/50 to-mist/60 blur-2xl"
        animate={{ scale: [1, 1.08, 1] }}
        transition={{ repeat: Infinity, duration: 3 }}
      />
      <div className="glass relative flex h-40 w-40 items-center justify-center rounded-[44px]">
        <Wrench className="h-16 w-16 text-graphite" strokeWidth={1.5} />
      </div>
    </motion.div>
  );
}
