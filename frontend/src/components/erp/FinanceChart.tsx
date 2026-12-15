'use client';

import { useMemo, useRef, useState } from 'react';
import { dateShort, money, moneyShort, monthShort } from '@/lib/format';
import type { FinanceReport } from '@/lib/types';
import { useT, type TKey } from '@/lib/i18n';

// Ikki seriya: Kirim — grafit (to'q), Chiqim — bronza (och). Yorug'lik farqi katta, rangni ajratmaydiganlar uchun ham ajraladi.
export const SERIES = {
  income: { label: 'fin.income' as TKey, color: '#2C2C2E' },
  expense: { label: 'fin.expense' as TKey, color: '#C9A46E' },
} as const;

const H = 168;
const PAD = { top: 12, right: 4, bottom: 22, left: 40 };

/** Kirim va chiqim — guruhlangan ustunlar, bitta o'q, hover/tap tooltip, jadval ko'rinishi */
export function FinanceChart({ report }: { report: FinanceReport }) {
  const t = useT();
  const wrap = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [width, setWidth] = useState(340);
  const [showTable, setShowTable] = useState(false);

  const data = report.series;
  const max = useMemo(() => {
    const m = Math.max(1, ...data.flatMap((d) => [d.income, d.expense]));
    // "chiroyli" yuqori chegara
    const pow = 10 ** Math.floor(Math.log10(m));
    return Math.ceil(m / pow) * pow;
  }, [data]);

  const label = (bucket: string) => {
    if (report.period === 'year') return monthShort(Number(bucket.slice(5, 7)) - 1);
    return report.period === 'month' ? String(Number(bucket.slice(8, 10))) : dateShort(bucket).split(' ')[0];
  };

  const innerW = width - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const band = innerW / Math.max(1, data.length);
  const barW = Math.max(2, Math.min(14, (band - 4) / 2 - 1));
  const y = (v: number) => PAD.top + innerH - (v / max) * innerH;
  const ticks = [0, max / 2, max];
  const labelEvery = Math.ceil(data.length / 7);

  const measure = (el: HTMLDivElement | null) => {
    if (el && el.clientWidth && Math.abs(el.clientWidth - width) > 2) setWidth(el.clientWidth);
    (wrap as React.MutableRefObject<HTMLDivElement | null>).current = el;
  };

  const onMove = (clientX: number) => {
    const rect = wrap.current?.getBoundingClientRect();
    if (!rect) return;
    const i = Math.floor((clientX - rect.left - PAD.left) / band);
    setHover(i >= 0 && i < data.length ? i : null);
  };

  const h = hover !== null ? data[hover] : null;

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <div className="flex gap-3 text-[12px] text-graphite/70" aria-label={t('fin.legend')}>
          {(['income', 'expense'] as const).map((k) => (
            <span key={k} className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: SERIES[k].color }} />
              {t(SERIES[k].label)}
            </span>
          ))}
        </div>
        <button onClick={() => setShowTable((v) => !v)} className="text-[12px] font-medium text-bronze">
          {showTable ? t('fin.chart') : t('fin.table')}
        </button>
      </div>

      {showTable ? (
        <div className="max-h-64 overflow-y-auto rounded-2xl bg-white/60">
          <table className="tabular w-full text-[12.5px]">
            <thead className="sticky top-0 bg-ivory-200 text-left text-steel">
              <tr>
                <th className="px-3 py-2 font-medium">{t('fin.date')}</th>
                <th className="px-3 py-2 text-right font-medium">{t('fin.income')}</th>
                <th className="px-3 py-2 text-right font-medium">{t('fin.expense')}</th>
                <th className="px-3 py-2 text-right font-medium">{t('fin.profitShort')}</th>
              </tr>
            </thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.bucket} className="border-t border-black/[0.04]">
                  <td className="px-3 py-1.5">{report.period === 'year' ? monthShort(Number(d.bucket.slice(5, 7)) - 1) : dateShort(d.bucket)}</td>
                  <td className="px-3 py-1.5 text-right">{money(d.income, false)}</td>
                  <td className="px-3 py-1.5 text-right">{money(d.expense, false)}</td>
                  <td className={`px-3 py-1.5 text-right font-semibold ${d.profit < 0 ? 'text-danger' : ''}`}>{money(d.profit, false)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div
          ref={measure}
          className="relative touch-pan-y select-none"
          onPointerMove={(e) => onMove(e.clientX)}
          onPointerDown={(e) => onMove(e.clientX)}
          onPointerLeave={() => setHover(null)}
        >
          <svg width={width} height={H} role="img" aria-label={t('fin.chartAria')}>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke="rgba(28,28,30,0.07)" strokeDasharray={t === 0 ? undefined : '3 4'} />
                <text x={PAD.left - 6} y={y(t) + 3.5} textAnchor="end" fontSize="10" fill="#8E8E93" className="tabular">
                  {moneyShort(t)}
                </text>
              </g>
            ))}
            {hover !== null && (
              <rect x={PAD.left + hover * band} y={PAD.top} width={band} height={innerH} fill="rgba(28,28,30,0.04)" rx={6} />
            )}
            {data.map((d, i) => {
              const cx = PAD.left + i * band + band / 2;
              return (
                <g key={d.bucket}>
                  {(['income', 'expense'] as const).map((k, j) => {
                    const v = d[k];
                    if (v <= 0) return null;
                    const top = y(v);
                    const x = j === 0 ? cx - barW - 1 : cx + 1; // 2px oraliq
                    const hgt = PAD.top + innerH - top;
                    const r = Math.min(4, barW / 2, hgt);
                    // faqat yuqori burchaklari yumaloq, asosga yopishgan
                    return (
                      <path
                        key={k}
                        d={`M${x},${PAD.top + innerH} V${top + r} Q${x},${top} ${x + r},${top} H${x + barW - r} Q${x + barW},${top} ${x + barW},${top + r} V${PAD.top + innerH} Z`}
                        fill={SERIES[k].color}
                        opacity={hover === null || hover === i ? 1 : 0.35}
                      />
                    );
                  })}
                  {i % labelEvery === 0 && (
                    <text x={cx} y={H - 6} textAnchor="middle" fontSize="10" fill="#8E8E93">
                      {label(d.bucket)}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>

          {h && hover !== null && (
            <div
              className="glass-strong pointer-events-none absolute top-0 z-10 min-w-[150px] rounded-2xl px-3 py-2 text-[12px] shadow-lift"
              style={{
                left: Math.min(Math.max(PAD.left + hover * band + band / 2 - 75, 0), width - 150),
              }}
            >
              <div className="mb-1 font-semibold">
                {report.period === 'year' ? monthShort(Number(h.bucket.slice(5, 7)) - 1) : dateShort(h.bucket)}
              </div>
              {(['income', 'expense'] as const).map((k) => (
                <div key={k} className="tabular flex items-center justify-between gap-3">
                  <span className="flex items-center gap-1.5 text-graphite/70">
                    <span className="h-2 w-2 rounded-[2px]" style={{ background: SERIES[k].color }} />
                    {t(SERIES[k].label)}
                  </span>
                  <span className="font-semibold">{money(h[k], false)}</span>
                </div>
              ))}
              <div className="tabular mt-1 flex justify-between border-t border-black/[0.06] pt-1">
                <span className="text-graphite/70">{t('fin.profitShort')}</span>
                <span className={`font-bold ${h.profit < 0 ? 'text-danger' : ''}`}>{money(h.profit, false)}</span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
