'use client';

import { useEffect, useState } from 'react';
import { Copy, Download, ExternalLink, Smartphone } from 'lucide-react';
import { useT, type TKey } from '@/lib/i18n';
import {
  addTelegramShortcut,
  canAddShortcut,
  installSupport,
  installUrl,
  onInstallChange,
  openInstallPage,
  promptInstall,
  type InstallSupport,
} from '@/lib/telegram';
import { useAppStore } from '@/store/useAppStore';
import { Button } from './Button';
import { GlassModal } from './GlassModal';

/** Ilovani telefon ekraniga o'rnatish (PWA). installed bo'lsa — hech narsa ko'rsatish shart emas */
export function useInstall() {
  const [support, setSupport] = useState<InstallSupport>(installSupport);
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
  if (support === 'installed') return null;
  return (
    <>
      <Button block variant={variant} onClick={install} icon={<Download className="h-5 w-5" />}>
        {t('inst.button')}
      </Button>
      {modal}
    </>
  );
}

const STEPS: Record<'ios' | 'menu' | 'browser', TKey[]> = {
  ios: ['hdr.ios1', 'hdr.ios2', 'hdr.ios3'],
  menu: ['inst.menu1', 'inst.menu2'],
  browser: ['inst.tg1', 'inst.tg2', 'inst.tg3'],
};

function InstallHelp({ support, open, onClose }: { support: InstallSupport; open: boolean; onClose: () => void }) {
  const t = useT();
  const toast = useAppStore((s) => s.toast);
  // Telegram ichida (yoki uning brauzerida) o'rnatib bo'lmaydi — avval Chrome / Safari'da ochiladi
  const needBrowser = support === 'telegram' || support === 'inapp';
  const steps = STEPS[needBrowser ? 'browser' : support === 'ios' ? 'ios' : 'menu'];

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(installUrl());
      toast(t('inst.copied'), 'ok');
    } catch {
      window.prompt(t('inst.copy'), installUrl());
    }
  };

  return (
    <GlassModal
      open={open}
      onClose={onClose}
      title={t('inst.title')}
      actions={
        needBrowser ? undefined : (
          <Button block onClick={onClose}>
            {t('btn.ok')}
          </Button>
        )
      }
    >
      <ol className="list-decimal space-y-1.5 pl-5 text-left text-[14px] text-graphite/80">
        {steps.map((s) => (
          <li key={s}>{t(s)}</li>
        ))}
      </ol>
      {needBrowser && (
        <div className="mt-4 space-y-2">
          <Button block onClick={openInstallPage} icon={<ExternalLink className="h-5 w-5" />}>
            {t('inst.openBrowser')}
          </Button>
          <Button block variant="glass" onClick={copy} icon={<Copy className="h-4 w-4" />}>
            {t('inst.copy')}
          </Button>
          <p className="text-[12.5px] leading-snug text-steel">{t('inst.copyHint')}</p>
          {canAddShortcut() && (
            <Button
              block
              variant="ghost"
              icon={<Smartphone className="h-4 w-4" />}
              onClick={() => {
                addTelegramShortcut();
                onClose();
              }}
            >
              {t('inst.tgShortcut')}
            </Button>
          )}
        </div>
      )}
    </GlassModal>
  );
}
