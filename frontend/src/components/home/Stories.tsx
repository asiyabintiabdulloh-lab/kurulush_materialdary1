'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { getLang, translate } from '@/lib/i18n';
import { mediaSrc } from '@/lib/api';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Flame, Hammer, PackageOpen, Percent, Sparkles, X, CheckCircle2 } from 'lucide-react';
import { haptic, pushBack } from '@/lib/telegram';
import type { Story } from '@/lib/types';
import { useAppStore } from '@/store/useAppStore';

const STORY_MS = 5000;
const ICONS = [Hammer, CheckCircle2, PackageOpen, Percent, Sparkles, Flame];

/** Instagram uslubidagi stories qatori + to'liq ekranli ko'ruvchi */
export function Stories() {
  const stories = useAppStore((s) => s.catalog?.stories ?? []);
  const [openAt, setOpenAt] = useState<number | null>(null);
  const [seen, setSeen] = useState<number[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('stories-seen') || '[]');
    } catch {
      return [];
    }
  });

  const markSeen = useCallback((id: number) => {
    setSeen((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      localStorage.setItem('stories-seen', JSON.stringify(next));
      return next;
    });
  }, []);

  if (!stories.length) return null;

  return (
    <>
      <div className="no-scrollbar -mx-5 flex gap-3.5 overflow-x-auto px-5 py-1">
        {stories.map((s, i) => {
          const Icon = ICONS[i % ICONS.length];
          const isSeen = seen.includes(s.id);
          return (
            <motion.button
              key={s.id}
              whileTap={{ scale: 0.92 }}
              onClick={() => {
                haptic.tap();
                setOpenAt(i);
              }}
              className="flex w-[68px] shrink-0 flex-col items-center gap-1.5"
            >
              <span
                className="rounded-full p-[2.5px]"
                style={{
                  background: isSeen ? 'rgba(142,142,147,0.35)' : `conic-gradient(from 210deg, ${s.accent}, #C9AD84, ${s.accent})`,
                }}
              >
                <span className="block rounded-full bg-ivory p-[2.5px]">
                  <span
                    className="flex h-[56px] w-[56px] items-center justify-center overflow-hidden rounded-full"
                    style={{ background: `linear-gradient(160deg, ${s.accent}22, ${s.accent}55)` }}
                  >
                    {s.media_url && s.media_type === 'image' ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={mediaSrc(s.media_url)!} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <Icon className="h-6 w-6" style={{ color: s.accent }} strokeWidth={1.8} />
                    )}
                  </span>
                </span>
              </span>
              <span className="w-full truncate text-center text-[11.5px] font-medium text-graphite/80">{s.title}</span>
            </motion.button>
          );
        })}
      </div>
      <StoryViewer stories={stories} index={openAt} onIndex={setOpenAt} onSeen={markSeen} />
    </>
  );
}

function StoryViewer({
  stories,
  index,
  onIndex,
  onSeen,
}: {
  stories: Story[];
  index: number | null;
  onIndex: (i: number | null) => void;
  onSeen: (id: number) => void;
}) {
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const raf = useRef<number>();
  const startedAt = useRef(0);
  const elapsedBeforePause = useRef(0);
  const open = index !== null;
  const story = index !== null ? stories[index] : null;

  const close = useCallback(() => onIndex(null), [onIndex]);
  const next = useCallback(() => {
    if (index === null) return;
    if (index < stories.length - 1) onIndex(index + 1);
    else close();
  }, [index, stories.length, onIndex, close]);
  const prev = () => index !== null && index > 0 && onIndex(index - 1);

  useEffect(() => {
    if (!open) return;
    return pushBack(close);
  }, [open, close]);

  useEffect(() => {
    if (!story) return;
    onSeen(story.id);
    setProgress(0);
    elapsedBeforePause.current = 0;
    startedAt.current = performance.now();
  }, [story, onSeen]);

  useEffect(() => {
    if (!story) return;
    if (paused) {
      elapsedBeforePause.current += performance.now() - startedAt.current;
      return;
    }
    startedAt.current = performance.now();
    const tick = () => {
      const p = (elapsedBeforePause.current + performance.now() - startedAt.current) / STORY_MS;
      if (p >= 1) {
        next();
        return;
      }
      setProgress(p);
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
    };
  }, [story, paused, next]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {story && index !== null && (
        <motion.div
          className="fixed inset-0 z-[70] flex flex-col bg-graphite-900"
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.96 }}
          transition={{ type: 'spring', stiffness: 360, damping: 34 }}
          drag="y"
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0, bottom: 0.5 }}
          onDragEnd={(_, info) => info.offset.y > 100 && close()}
        >
          <div
            className="absolute inset-0"
            style={{ background: `radial-gradient(120% 80% at 50% 20%, ${story.accent} 0%, #1C1C1E 75%)` }}
          />
          {story.media_url &&
            (story.media_type === 'video' ? (
              <video src={mediaSrc(story.media_url)!} className="absolute inset-0 h-full w-full object-cover" autoPlay muted playsInline loop />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={mediaSrc(story.media_url)!} alt="" className="absolute inset-0 h-full w-full object-cover" />
            ))}
          <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-transparent to-black/70" />

          <div className="relative flex gap-1 px-3" style={{ paddingTop: 'calc(10px + var(--safe-top))' }}>
            {stories.map((s, i) => (
              <div key={s.id} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/30">
                <div
                  className="h-full rounded-full bg-white"
                  style={{ width: `${i < index ? 100 : i === index ? progress * 100 : 0}%` }}
                />
              </div>
            ))}
          </div>
          <div className="relative flex items-center justify-between px-4 pt-3 text-white">
            <div className="text-[15px] font-semibold">{story.title}</div>
            <button aria-label={translate(getLang(), 'btn.close')} onClick={close} className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15">
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* bosish zonalari: chap — oldingi, o'ng — keyingi, ushlab turish — pauza */}
          <div
            className="relative flex flex-1"
            onPointerDown={() => setPaused(true)}
            onPointerUp={() => setPaused(false)}
            onPointerLeave={() => setPaused(false)}
          >
            <button aria-label={translate(getLang(), 'fin.prev')} className="h-full w-1/3" onClick={prev} />
            <button aria-label={translate(getLang(), 'fin.next')} className="h-full w-2/3" onClick={next} />
          </div>

          {story.caption && (
            <div className="relative px-6 text-white" style={{ paddingBottom: 'calc(36px + var(--safe-bottom))' }}>
              <p className="text-[22px] font-semibold leading-snug tracking-[-0.02em]">{story.caption}</p>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
