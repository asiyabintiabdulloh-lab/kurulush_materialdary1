'use client';

import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { useT, type TKey } from '@/lib/i18n';
import { addTelegramShortcut, installSupport, onInstallChange, openExternal, promptInstall, type InstallSupport } from '@/lib/telegram';
import { Button } from './Button';
import { GlassModal } from './GlassModal';

/** Ilovani telefon ekraniga o'rnatish (PWA). installed bo'lsa — hech narsa ko'rsatish shart emas */
export function useInstall() {
  const [support, setSupport] = useState<InstallSupport | null>(null);
  const [help, setHelp] = useState(false);

  useEffect(() => {
    const update = () => setSupport(installSupport());
    update();
    return onInstallChange(update);
  }, []);

  const install = async () => {
    if (support === 'prompt') await promptInstall();
    else setHelp(true);
  };

  return { support, install, modal: <InstallHelp support={support} open={help} onClose={() => setHelp(false)} /> };
}

export function InstallButton({ variant = 'glass' }: { variant?: 'glass' | 'primary' }) {
  const t = useT();
  const { support, install, modal } = useInstall();
  if (!support || support === 'installed') return null;
  return (
    <>
      <Button block variant={variant} onClick={install} icon={<Download className="h-5 w-5" />}>
        {t('inst.button')}
      </Button>
      {modal}
    </>
  );
}

const STEPS: Record<'ios' | 'menu' | 'telegram', TKey[]> = {
  ios: ['hdr.ios1', 'hdr.ios2', 'hdr.ios3'],
  menu: ['inst.menu1', 'inst.menu2'],
  telegram: ['inst.tg1', 'inst.tg2', 'inst.tg3'],
};

function InstallHelp({ support, open, onClose }: { support: InstallSupport | null; open: boolean; onClose: () => void }) {
  const t = useT();
  const steps = support === 'ios' || support === 'telegram' ? STEPS[support] : STEPS.menu;
  return (
    <GlassModal
      open={open}
      onClose={onClose}
      title={t('inst.title')}
      actions={
        support === 'telegram' ? (
          <Button block onClick={() => openExternal(`${window.location.origin}/?source=install`)}>
            {t('inst.openBrowser')}
          </Button>
        ) : (
          <Button block onClick={onClose}>
            {t('btn.ok')}
          </Button>
        )
      }
    >
      <ol className="list-decimal space-y-1.5 pl-5 text-[14px] text-graphite/80">
        {steps.map((s) => (
          <li key={s}>{t(s)}</li>
        ))}
      </ol>
      {support === 'telegram' && (
        <button
          onClick={() => {
            addTelegramShortcut();
            onClose();
          }}
          className="mt-3 text-left text-[13px] font-semibold text-bronze"
        >
          {t('inst.tgShortcut')}
        </button>
      )}
    </GlassModal>
  );
}
