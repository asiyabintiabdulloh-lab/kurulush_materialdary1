'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useRef, useState } from 'react';
import { Camera, ImagePlus, Loader2, Star, X } from 'lucide-react';
import clsx from 'clsx';
import { api, ApiError, mediaSrc } from '@/lib/api';
import { compressImage } from '@/lib/image';
import { useT } from '@/lib/i18n';
import { haptic } from '@/lib/telegram';
import { useAppStore } from '@/store/useAppStore';

/** Bitta faylni siqib yuklaydi va "/api/media/12" manzilini qaytaradi */
function useUpload() {
  const toast = useAppStore((s) => s.toast);
  const t = useT();
  return async (file: File): Promise<string | null> => {
    try {
      const { blob, width, height } = await compressImage(file);
      const media = await api.upload(blob, { w: width, h: height });
      return media.url;
    } catch (e) {
      haptic.error();
      toast(e instanceof ApiError ? e.message : t('media.failed'), 'error');
      return null;
    }
  };
}

function FilePicker({ onFiles, multiple, children, className }: { onFiles: (f: File[]) => void; multiple?: boolean; children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" onClick={() => ref.current?.click()} className={className}>
        {children}
      </button>
      <input
        ref={ref}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        multiple={multiple}
        hidden
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          e.target.value = '';
          if (files.length) onFiles(files);
        }}
      />
    </>
  );
}

/** Bitta rasm (naqsh, story, bump uchun) */
export function SingleImageUploader({
  value,
  onChange,
  aspect = 'aspect-[4/3]',
  contain,
}: {
  value: string | null;
  onChange: (url: string | null) => void;
  aspect?: string;
  /** Rasm qirqilmasdan to'liq ko'rinsin (QR kod) */
  contain?: boolean;
}) {
  const t = useT();
  const upload = useUpload();
  const [busy, setBusy] = useState(false);
  const src = mediaSrc(value);

  const pick = async (files: File[]) => {
    setBusy(true);
    const url = await upload(files[0]);
    setBusy(false);
    if (url) {
      haptic.success();
      onChange(url);
    }
  };

  return (
    <div className={clsx('relative w-full overflow-hidden rounded-2xl bg-black/[0.04]', aspect)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src && <img src={src} alt="" className={clsx('absolute inset-0 h-full w-full', contain ? 'object-contain' : 'object-cover')} />}
      <FilePicker
        onFiles={pick}
        className={clsx(
          'absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-[13px] font-semibold',
          src ? 'bg-black/0 text-transparent hover:bg-black/30 hover:text-white' : 'text-steel'
        )}
      >
        {busy ? <Loader2 className="h-6 w-6 animate-spin text-graphite" /> : !src && <Camera className="h-6 w-6" />}
        {busy ? <span className="text-graphite">{t('media.uploading')}</span> : !src && t('media.upload')}
      </FilePicker>
      {src && !busy && (
        <div className="absolute bottom-2 right-2 flex gap-1.5">
          <FilePicker onFiles={pick} className="glass flex h-8 items-center gap-1 rounded-full px-3 text-[12px] font-semibold text-graphite">
            <ImagePlus className="h-3.5 w-3.5" /> {t('media.change')}
          </FilePicker>
          <button
            type="button"
            aria-label={t('media.remove')}
            onClick={() => onChange(null)}
            className="glass flex h-8 w-8 items-center justify-center rounded-full text-danger"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Mahsulot rasmlari: asosiy rasm (cover) + qo'shimchalar (gallery), 12 tagacha.
 * Birinchi rasm — asosiy; yulduzcha bilan boshqasini asosiy qilish mumkin.
 */
export function GalleryUploader({
  cover,
  gallery,
  onChange,
}: {
  cover: string | null;
  gallery: string[];
  onChange: (next: { cover: string | null; gallery: string[] }) => void;
}) {
  const t = useT();
  const upload = useUpload();
  const [busy, setBusy] = useState(0);
  // Takrorlanuvchi manzillar olib tashlanadi (bir rasm ikki marta saqlanib qolgan bo'lsa)
  const all = Array.from(new Set([cover, ...gallery].filter(Boolean) as string[]));

  const emit = (list: string[]) => onChange({ cover: list[0] ?? null, gallery: list.slice(1) });

  const pick = async (files: File[]) => {
    const room = Math.max(0, 13 - all.length);
    const batch = files.slice(0, room);
    setBusy(batch.length);
    const urls: string[] = [];
    for (const f of batch) {
      const url = await upload(f);
      if (url) urls.push(url);
      setBusy((n) => n - 1);
    }
    if (urls.length) {
      haptic.success();
      emit([...all, ...urls]);
    }
  };

  return (
    <div>
      <div className="grid grid-cols-3 gap-2">
        <AnimatePresence initial={false}>
          {all.map((url, i) => (
            <motion.div
              key={url}
              layout
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className={clsx('relative aspect-square overflow-hidden rounded-2xl bg-black/[0.04]', i === 0 && 'ring-2 ring-bronze')}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={mediaSrc(url)!} alt="" className="h-full w-full object-cover" />
              {i === 0 ? (
                <span className="chip absolute bottom-1.5 left-1.5 !px-2 bg-bronze text-[10px] text-white">{t('media.cover')}</span>
              ) : (
                <button
                  type="button"
                  aria-label={t('media.makeCover')}
                  onClick={() => emit([url, ...all.filter((u) => u !== url)])}
                  className="glass absolute bottom-1.5 left-1.5 flex h-7 w-7 items-center justify-center rounded-full text-bronze-700"
                >
                  <Star className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                aria-label={t('media.remove')}
                onClick={() => emit(all.filter((u) => u !== url))}
                className="glass absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full text-danger"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
        {Array.from({ length: busy }).map((_, i) => (
          <div key={`b${i}`} className="flex aspect-square items-center justify-center rounded-2xl bg-black/[0.04]">
            <Loader2 className="h-5 w-5 animate-spin text-steel" />
          </div>
        ))}
        {all.length + busy < 13 && (
          <FilePicker
            multiple
            onFiles={pick}
            className="flex aspect-square flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-graphite/20 text-[11.5px] font-semibold text-steel"
          >
            <Camera className="h-5 w-5" />
            {t('media.upload')}
          </FilePicker>
        )}
      </div>
      <p className="mt-1.5 text-[11.5px] text-steel">{t('media.hint')}</p>
    </div>
  );
}
