'use client';

import { motion } from 'framer-motion';
import { useT } from '@/lib/i18n';
import { mediaSrc } from '@/lib/api';
import { Check } from 'lucide-react';
import clsx from 'clsx';
import { money, moneyShort } from '@/lib/format';
import { haptic } from '@/lib/telegram';
import type { OptionItem } from '@/lib/types';

/** Kraska rangi (RAL) va temir gul / naqsh tanlash */
export function ColorAndPatternPicker({
  colors,
  patterns,
  colorId,
  patternIds,
  onColor,
  onPatterns,
}: {
  colors: OptionItem[];
  patterns: OptionItem[];
  colorId: number | null;
  patternIds: number[];
  onColor: (id: number) => void;
  onPatterns: (ids: number[]) => void;
}) {
  const t = useT();
  const selectedColor = colors.find((c) => c.id === colorId);

  return (
    <div className="space-y-5">
      <div>
        <div className="mb-2.5 flex items-baseline justify-between">
          <div className="text-[15px] font-semibold">{t('pick.color')}</div>
          {selectedColor && (
            <div className="text-[13px] text-steel">
              {selectedColor.name}
              {selectedColor.ral_code ? ` · ${selectedColor.ral_code}` : ''}
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-3" role="radiogroup" aria-label={t('pick.color')}>
          {colors.map((c) => {
            const active = c.id === colorId;
            return (
              <button
                key={c.id}
                role="radio"
                aria-checked={active}
                aria-label={c.name}
                onClick={() => {
                  haptic.select();
                  onColor(c.id);
                }}
                className="flex w-[54px] flex-col items-center gap-1"
              >
                <motion.span
                  animate={{ scale: active ? 1.08 : 1 }}
                  transition={{ type: 'spring', stiffness: 500, damping: 24 }}
                  className={clsx(
                    'relative flex h-11 w-11 items-center justify-center rounded-full ring-offset-2 ring-offset-ivory',
                    active ? 'ring-2 ring-graphite' : 'ring-1 ring-black/10'
                  )}
                  style={{
                    background: `radial-gradient(circle at 30% 25%, rgba(255,255,255,0.45), transparent 45%), ${c.hex || '#888'}`,
                  }}
                >
                  {active && <Check className={clsx('h-4 w-4', isLight(c.hex) ? 'text-graphite' : 'text-white')} strokeWidth={3} />}
                </motion.span>
                <span className="w-full truncate text-center text-[10.5px] leading-tight text-graphite/70">{c.name}</span>
                {c.price_delta > 0 && <span className="tabular text-[10px] font-semibold text-bronze-700">+{shortK(c.price_delta)}</span>}
              </button>
            );
          })}
        </div>
      </div>

      {patterns.length > 0 && (
        <div>
          <div className="mb-2.5 flex items-baseline justify-between">
            <div className="text-[15px] font-semibold">{t('pick.patterns')}</div>
            <div className="text-[13px] text-steel">{patternIds.length ? t('pick.selected', { n: patternIds.length }) : t('pick.optional')}</div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {patterns.map((p) => {
              const active = patternIds.includes(p.id);
              return (
                <motion.button
                  key={p.id}
                  whileTap={{ scale: 0.96 }}
                  aria-pressed={active}
                  onClick={() => {
                    haptic.select();
                    onPatterns(active ? patternIds.filter((x) => x !== p.id) : [...patternIds, p.id]);
                  }}
                  className={clsx(
                    'flex items-center gap-2.5 rounded-2xl border p-2.5 text-left transition-colors',
                    active ? 'border-graphite bg-graphite text-white' : 'border-black/[0.06] bg-white/60'
                  )}
                >
                  <span
                    className={clsx(
                      'flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl',
                      active ? 'bg-white/10' : 'bg-graphite/[0.05]'
                    )}
                  >
                    {p.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={mediaSrc(p.image_url)!} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <PatternGlyph seed={p.id} />
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="line-clamp-2 block text-[13px] font-semibold leading-tight">{p.name}</span>
                    <span className={clsx('tabular block text-[12px]', active ? 'text-white/70' : 'text-bronze-700')}>
                      +{money(p.price_delta)}
                    </span>
                  </span>
                </motion.button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function shortK(n: number) {
  return n >= 10000 ? moneyShort(n) : money(n, false);
}

function isLight(hex: string | null) {
  if (!hex) return false;
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 160;
}

function PatternGlyph({ seed }: { seed: number }) {
  const variants = [
    'M12 30 C 6 22 10 12 20 12 C 30 12 34 22 28 30 M20 12 V34',
    'M8 20 q6 -10 12 0 t12 0 M8 28 q6 -10 12 0 t12 0',
    'M20 6 L32 20 L20 34 L8 20 Z M20 12 L26 20 L20 28 L14 20 Z',
    'M10 34 L14 10 L18 34 M22 34 L26 10 L30 34',
    'M20 20 m-10 0 a10 10 0 1 0 20 0 a10 10 0 1 0 -20 0 M20 6 V10 M20 30 V34 M6 20 H10 M30 20 H34',
    'M20 20 c 0 -6 8 -6 8 0 c 0 10 -16 10 -16 0 c 0 -14 24 -14 24 0',
  ];
  return (
    <svg viewBox="0 0 40 40" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d={variants[seed % variants.length]} />
    </svg>
  );
}
