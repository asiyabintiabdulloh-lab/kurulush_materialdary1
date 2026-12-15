'use client';

import clsx from 'clsx';
import { mediaSrc } from '@/lib/api';
import type { Category } from '@/lib/types';

/**
 * Mahsulot rasmi bo'lmaganda chiziqli metall illyustratsiya.
 * `tint` — tanlangan kraska rangi (jonli ko'rinish uchun).
 */
export function ProductArt({
  category,
  tint = '#2C2C2E',
  imageUrl,
  alt,
  className,
  ornate = false,
  bare = false,
}: {
  category: Category;
  tint?: string;
  imageUrl?: string | null;
  alt?: string;
  className?: string;
  ornate?: boolean;
  /** fon va yaltirashsiz — faqat chiziqlar */
  bare?: boolean;
}) {
  if (imageUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={mediaSrc(imageUrl)!} alt={alt || ''} loading="lazy" className={clsx('h-full w-full object-cover', className)} />
    );
  }

  return (
    <div
      className={clsx('relative flex h-full w-full items-center justify-center overflow-hidden', className)}
      style={bare ? undefined : { background: 'radial-gradient(120% 90% at 30% 10%, #FFFFFF 0%, #F1EEE7 55%, #E7E3DA 100%)' }}
      role="img"
      aria-label={alt}
    >
      <svg viewBox="0 0 200 140" className="h-[78%] w-[78%]" fill="none" stroke={tint} strokeLinecap="round" strokeLinejoin="round">
        {ART[category](ornate)}
      </svg>
      {/* metall yaltirashi */}
      {!bare && <div className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-transparent via-white/25 to-transparent" />}
    </div>
  );
}

const Swirl = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => (
  <path
    d={`M${x} ${y} c ${6 * s} ${-8 * s} ${16 * s} ${-2 * s} ${10 * s} ${5 * s} c ${-4 * s} ${4 * s} ${-9 * s} ${0} ${-6 * s} ${-3 * s}`}
    strokeWidth={2}
  />
);

const ART: Record<Category, (ornate: boolean) => React.ReactNode> = {
  gates: (ornate) => (
    <g strokeWidth={3}>
      <path d="M22 128 V40 M178 128 V40" strokeWidth={6} />
      <path d="M30 124 H98 V48 Q64 30 30 48 Z" />
      <path d="M102 124 H170 V48 Q136 30 102 48 Z" />
      {[42, 54, 66, 78, 90].map((x) => (
        <path key={x} d={`M${x} 120 V46`} strokeWidth={2} />
      ))}
      {[114, 126, 138, 150, 162].map((x) => (
        <path key={x} d={`M${x} 120 V46`} strokeWidth={2} />
      ))}
      <path d="M30 86 H98 M102 86 H170" strokeWidth={2.5} />
      {ornate && (
        <>
          <Swirl x={52} y={70} />
          <Swirl x={72} y={70} />
          <Swirl x={124} y={70} />
          <Swirl x={144} y={70} />
          <circle cx="64" cy="102" r="7" strokeWidth={2} />
          <circle cx="136" cy="102" r="7" strokeWidth={2} />
        </>
      )}
      <circle cx="94" cy="96" r="1.5" strokeWidth={3} />
    </g>
  ),
  pergolas: (ornate) => (
    <g strokeWidth={3}>
      <path d="M30 128 V44 M80 128 V44 M120 128 V44 M170 128 V44" strokeWidth={5} />
      <path d="M18 44 H182 M18 32 H182" />
      {[26, 46, 66, 86, 106, 126, 146, 166].map((x) => (
        <path key={x} d={`M${x} 26 V50`} strokeWidth={2} />
      ))}
      <path d="M30 70 L46 44 M80 70 L64 44 M120 70 L136 44 M170 70 L154 44" strokeWidth={2} />
      {ornate && <path d="M40 34 q10 -10 20 0 t20 0 t20 0 t20 0 t20 0 t20 0" strokeWidth={2} />}
      <path d="M50 128 H150" strokeWidth={2} strokeDasharray="4 6" />
    </g>
  ),
  stoves: () => (
    <g strokeWidth={3}>
      <rect x="48" y="58" width="104" height="62" rx="6" />
      <path d="M56 120 V132 M144 120 V132" strokeWidth={4} />
      <rect x="68" y="80" width="40" height="26" rx="4" strokeWidth={2.5} />
      <path d="M74 98 q6 -10 12 -2 q4 -8 10 2" strokeWidth={2} />
      <path d="M130 58 V14 H142 V58" />
      <ellipse cx="100" cy="56" rx="38" ry="7" strokeWidth={2.5} />
      <path d="M120 84 H138 M120 94 H138" strokeWidth={2} />
    </g>
  ),
  swings: (ornate) => (
    <g strokeWidth={3}>
      <path d="M28 130 L56 24 L84 130 M116 130 L144 24 L172 130" strokeWidth={4} />
      <path d="M50 24 H150" strokeWidth={5} />
      <path d="M78 26 V92 M122 26 V92" strokeWidth={1.8} strokeDasharray="3 3" />
      <path d="M70 92 H130 V100 H70 Z" />
      <path d="M72 92 V72 H128 V92" strokeWidth={2} />
      {ornate && <path d="M60 18 Q100 -2 140 18" strokeWidth={2.5} />}
    </g>
  ),
  ornaments: () => (
    <g strokeWidth={2.6}>
      <path d="M100 128 V64" strokeWidth={3.5} />
      <path d="M100 64 C 80 60 70 40 84 30 C 96 22 104 36 96 42 C 90 46 86 40 90 36" />
      <path d="M100 64 C 120 60 130 40 116 30 C 104 22 96 36 104 42 C 110 46 114 40 110 36" />
      <path d="M100 96 C 80 96 66 84 72 72 C 76 64 86 68 84 74" />
      <path d="M100 96 C 120 96 134 84 128 72 C 124 64 114 68 116 74" />
      <path d="M100 64 L 92 50 L 100 36 L 108 50 Z" strokeWidth={2.2} />
      <path d="M100 128 C 84 128 78 118 86 112 M100 128 C 116 128 122 118 114 112" />
    </g>
  ),
  materials: () => (
    <g strokeWidth={2.6}>
      <path d="M24 112 L120 112 L140 100 L44 100 Z" />
      <path d="M24 112 V122 L120 122 V112 M120 122 L140 110 V100" />
      <path d="M40 92 L136 92 L156 80 L60 80 Z" />
      <path d="M40 92 V100 M136 92 V100 M156 80 V88" />
      <rect x="60" y="40" width="22" height="22" rx="2" />
      <rect x="66" y="46" width="10" height="10" rx="1" strokeWidth={1.8} />
      <path d="M96 62 L176 30" strokeWidth={4} />
      <path d="M104 66 L180 36" strokeWidth={2} strokeDasharray="2 5" />
    </g>
  ),
};
