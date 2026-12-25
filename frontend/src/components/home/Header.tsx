'use client';

import { Download } from 'lucide-react';
import clsx from 'clsx';
import { roleLabel, userName } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { useAppStore } from '@/store/useAppStore';
import { useInstall } from '../ui/InstallApp';

export function Header() {
  const t = useT();
  const user = useAppStore((s) => s.user)!;
  const shop = useAppStore((s) => s.shop);
  const { support, install, modal } = useInstall();

  return (
    <header className="flex items-center gap-3 px-5 pb-2" style={{ paddingTop: 'calc(14px + var(--safe-top))' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icon.svg" alt="" className="h-11 w-11 rounded-[14px] shadow-glass" />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[17px] font-bold tracking-[-0.02em]">{shop.name}</div>
        <div className="flex items-center gap-1.5 text-[12.5px] text-steel">
          <span className="truncate">{userName(user)}</span>
          <span
            className={clsx(
              'chip !py-0.5',
              user.role === 'admin' ? 'bg-bronze-100 text-bronze-700' : user.role === 'staff' ? 'bg-graphite/10 text-graphite' : 'bg-black/[0.05] text-steel'
            )}
          >
            {roleLabel(user.role)}
          </span>
        </div>
      </div>
      {support && support !== 'installed' && (
        <button
          onClick={install}
          className="glass flex h-10 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-semibold text-graphite"
          aria-label={t('inst.button')}
        >
          <Download className="h-4 w-4" />
          <span className="hidden min-[380px]:inline">{t('hdr.addHome')}</span>
        </button>
      )}
      {modal}
    </header>
  );
}
