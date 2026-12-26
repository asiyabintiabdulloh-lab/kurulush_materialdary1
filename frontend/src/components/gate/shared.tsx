'use client';

import { useCallback, useEffect, useState } from 'react';
import clsx from 'clsx';
import { api } from '@/lib/api';
import { gt, type GateStatus, type GKey } from '@/lib/gate';
import { useLang } from '@/lib/i18n';

export function useG() {
  const lang = useLang();
  return useCallback((key: GKey, params?: Record<string, string | number>) => gt(lang, key, params), [lang]);
}

const TONE: Record<GateStatus, string> = {
  draft: 'bg-black/[0.05] text-graphite/70',
  sent: 'bg-[#1F5FA8]/10 text-[#1F5FA8]',
  viewed: 'bg-[#6B3FA0]/10 text-[#6B3FA0]',
  approved: 'bg-ok/10 text-ok',
  reapprove: 'bg-warn/10 text-warn',
  cancelled: 'bg-danger/10 text-danger',
};

export function GateBadge({ status }: { status: GateStatus }) {
  const g = useG();
  return <span className={clsx('chip !py-0.5 text-[11.5px]', TONE[status])}>{g(`status.${status}`)}</span>;
}

/** Himoyalangan fayl: <img> sarlavha yubora olmaydi, shuning uchun blob qilib olamiz */
export function useGateFile(id: number | null) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    if (!id) return setSrc(null);
    let url: string | null = null;
    let alive = true;
    api
      .blob(`/gate-files/${id}`)
      .then((b) => {
        if (!alive) return;
        url = URL.createObjectURL(b);
        setSrc(url);
      })
      .catch(() => alive && setSrc(null));
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [id]);
  return src;
}
