'use client';

import { useEffect, useState } from 'react';
import { MonitorSmartphone, Check } from 'lucide-react';
import clsx from 'clsx';
import { addToHomeScreen, homeScreenSupport, type HomeScreenSupport } from '@/lib/telegram';
import { roleLabel, userName } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { useAppStore } from '@/store/useAppStore';
import { GlassModal } from '../ui/GlassModal';
import { Button } from '../ui/Button';

export function Header() {
  const t = useT();
  const user = useAppStore((s) => s.user)!;
  const shop = useAppStore((s) => s.shop);
  const toast = useAppStore((s) => s.toast);
  const [support, setSupport] = useState<HomeScreenSupport>('none');
  const [iosHelp, setIosHelp] = useState(false);

  useEffect(() => {
    homeScreenSupport().then(setSupport);
  }, []);

  const onAdd = async () => {
    const result = await addToHomeScreen();
    if (result === 'ios-manual') setIosHelp(true);
    else if (result === 'none') toast(t('hdr.notSupported'), 'info');
    setTimeout(() => homeScreenSupport().then(setSupport), 1500);
  };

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
      {support !== 'none' && (
        <button
          onClick={support === 'added' ? undefined : onAdd}
          className="glass flex h-10 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-semibold text-graphite"
          aria-label={t('hdr.addHomeAria')}
        >
          {support === 'added' ? <Check className="h-4 w-4 text-ok" /> : <MonitorSmartphone className="h-4 w-4" />}
          <span className="hidden min-[380px]:inline">{support === 'added' ? t('hdr.added') : t('hdr.addHome')}</span>
        </button>
      )}

      <GlassModal
        open={iosHelp}
        onClose={() => setIosHelp(false)}
        title={t('hdr.iosTitle')}
        actions={
          <Button block onClick={() => setIosHelp(false)}>
            {t('btn.ok')}
          </Button>
        }
      >
        <ol className="list-decimal space-y-1.5 pl-5 text-[14px] text-graphite/80">
          <li>{t('hdr.ios1')}</li>
          <li>{t('hdr.ios2')}</li>
          <li>{t('hdr.ios3')}</li>
        </ol>
      </GlassModal>
    </header>
  );
}
