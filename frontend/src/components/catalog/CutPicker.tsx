'use client';

import { useEffect, useState } from 'react';
import { Scissors } from 'lucide-react';
import { useT } from '@/lib/i18n';
import { money } from '@/lib/format';
import type { Product } from '@/lib/types';
import { cutFits, cutLabel, cutPrice, decimal, parseDecimal, type Cut } from '@/lib/quantity';
import { Segmented } from '../ui/Field';

type Mode = 'whole' | 'half' | 'custom';

/** Profil / list: butun, yarim yoki kerakli o'lcham. onChange(null) — butun, undefined — o'lcham hali noto'g'ri */
export function CutPicker({ product, onChange }: { product: Product; onChange: (cut: Cut | null | undefined) => void }) {
  const t = useT();
  const sheet = product.cut_mode === 'sheet';
  const L = product.piece_length_m ?? 0;
  const W = product.piece_width_m ?? 0;
  const [mode, setMode] = useState<Mode>('whole');
  const [length, setLength] = useState('');
  const [width, setWidth] = useState(sheet ? decimal(W) : '');

  const half: Cut = { length: Math.round((L / 2) * 1000) / 1000, width: sheet ? W : null };
  const l = parseDecimal(length);
  const w = sheet ? parseDecimal(width) : null;
  const custom = l !== null && cutFits(product, l, w) ? { length: l, width: w } : undefined;
  const cut = mode === 'whole' ? null : mode === 'half' ? half : custom;

  useEffect(() => {
    onChange(cut);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, cut?.length, cut?.width, cut === undefined]);

  const full = sheet ? `${decimal(L)} × ${decimal(W)} м` : `${decimal(L)} м`;
  const clean = (s: string) => s.replace(/[^\d.,]/g, '').slice(0, 7);

  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-1.5 text-[15px] font-semibold">
        <Scissors className="h-4 w-4 text-bronze" /> {t('cut.title')}
      </div>
      <Segmented<Mode>
        value={mode}
        onChange={setMode}
        options={[
          { value: 'whole', label: t('cut.whole') },
          { value: 'half', label: t('cut.half') },
          { value: 'custom', label: t('cut.custom') },
        ]}
      />
      {mode === 'custom' && (
        <div className={sheet ? 'grid grid-cols-2 gap-2' : ''}>
          <label className="block">
            <span className="label">{t('cut.length')}</span>
            <input className="field tabular" inputMode="decimal" value={length} onChange={(e) => setLength(clean(e.target.value))} placeholder={decimal(L / 2)} />
          </label>
          {sheet && (
            <label className="block">
              <span className="label">{t('cut.width')}</span>
              <input className="field tabular" inputMode="decimal" value={width} onChange={(e) => setWidth(clean(e.target.value))} placeholder={decimal(W)} />
            </label>
          )}
        </div>
      )}
      <p className={mode === 'custom' && length !== '' && !custom ? 'text-[12.5px] font-medium text-danger' : 'text-[12.5px] text-steel'}>
        {cut
          ? `${cutLabel({ cut_length_m: cut.length, cut_width_m: cut.width })} = ${money(cutPrice(product, cut.length, cut.width))}`
          : t(mode === 'custom' ? 'cut.max' : 'cut.full', { size: full })}
      </p>
    </div>
  );
}
