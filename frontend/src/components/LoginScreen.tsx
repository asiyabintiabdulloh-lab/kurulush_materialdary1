'use client';

import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Send } from 'lucide-react';
import { api } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { saveLogin, savedLogin, setSessionToken, type LoginRequest } from '@/lib/session';
import { Button } from './ui/Button';
import { InstallButton } from './ui/InstallApp';
import { Toaster } from './ui/Toaster';
import { installSupport } from '@/lib/telegram';
import { LangSwitch } from './ui/LangSwitch';

const POLL_MS = 2500;

/** https://t.me/bot?start=x -> tg://… : Telegram ilovasi to'g'ridan-to'g'ri ochiladi (t.me ba'zi internetlarda ochilmaydi) */
function telegramAppUrl(url: string) {
  const u = new URL(url);
  return `tg://resolve?domain=${u.pathname.slice(1)}&start=${u.searchParams.get('start')}`;
}

/** Telegramdan tashqarida (telefon ekranidagi ilova): bot orqali kirish */
export function LoginScreen({ onDone }: { onDone: () => void }) {
  const t = useT();
  const [login, setLogin] = useState<LoginRequest | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Telegram'dan o'rnatish uchun ochilgan: avval o'rnatish, kirish esa o'rnatilgan ilovaning o'zida
  const [installing, setInstalling] = useState(
    () => new URLSearchParams(window.location.search).get('source') === 'install' && installSupport() !== 'installed'
  );

  const start = useCallback(async () => {
    setError(null);
    const saved = savedLogin();
    if (saved) return setLogin(saved);
    try {
      const r = await api.post<Omit<LoginRequest, 'expires_at'> & { expires_in: number }>('/auth/request');
      const next = { id: r.id, secret: r.secret, code: r.code, url: r.url, expires_at: Date.now() + r.expires_in * 1000 };
      saveLogin(next);
      setLogin(next);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    if (!installing) start();
  }, [start, installing]);

  // Botda tasdiqlanishini kutamiz (Telegramdan qaytganda darhol tekshiriladi)
  useEffect(() => {
    if (!login) return;
    let stop = false;
    let busy = false;
    const check = async () => {
      if (stop || busy || document.hidden) return;
      busy = true;
      try {
        const r = await api.post<{ status: 'pending' | 'expired' | 'ok'; token?: string }>('/auth/claim', { id: login.id, secret: login.secret });
        if (stop) {
          // Token bir martalik: ekran almashib ulgurgan bo'lsa ham yo'qotmaymiz
          if (r.token) setSessionToken(r.token);
          return;
        }
        if (r.status === 'ok' && r.token) {
          stop = true;
          setSessionToken(r.token);
          saveLogin(null);
          onDone();
        } else if (r.status === 'expired') {
          stop = true;
          saveLogin(null);
          setLogin(null);
          start();
        }
      } catch {
        /* internet uzildi — keyingi urinishda */
      } finally {
        busy = false;
      }
    };
    const timer = setInterval(check, POLL_MS);
    document.addEventListener('visibilitychange', check);
    check();
    return () => {
      stop = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [login, onDone, start]);

  if (installing) {
    return (
      <div className="mx-auto flex min-h-[100dvh] max-w-[420px] flex-col items-center justify-center px-8 py-10 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon.svg" alt="" className="mb-5 h-20 w-20 rounded-[22px] shadow-lift" />
        <h1 className="text-[24px] font-bold tracking-[-0.03em]">{t('inst.title')}</h1>
        <p className="mb-6 mt-2 text-[14px] leading-relaxed text-steel">{t('inst.pageText')}</p>
        <InstallButton variant="primary" />
        <button onClick={() => setInstalling(false)} className="mb-6 mt-4 text-[14px] font-semibold text-bronze">
          {t('inst.continue')}
        </button>
        <LangSwitch size="sm" />
        <Toaster />
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-[420px] flex-col items-center justify-center px-8 py-10 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icon.svg" alt="" className="mb-5 h-20 w-20 rounded-[22px] shadow-lift" />
      <h1 className="text-[24px] font-bold tracking-[-0.03em]">{t('login.title')}</h1>
      <p className="mt-2 text-[14px] leading-relaxed text-steel">{t('login.text')}</p>

      {login && (
        <>
          <div className="glass mt-6 w-full rounded-3xl p-4">
            <div className="text-[13px] text-steel">{t('login.code')}</div>
            <div className="tabular mt-1 text-[34px] font-bold tracking-[0.2em]">{login.code}</div>
          </div>
          <a
            href={telegramAppUrl(login.url)}
            className="mt-4 flex h-14 w-full items-center justify-center gap-2.5 rounded-[20px] bg-gradient-to-b from-graphite-700 to-graphite-900 text-[16px] font-semibold text-white"
          >
            <Send className="h-5 w-5" /> {t('login.open')}
          </a>
          <p className="mt-2 text-[12.5px] text-steel">{t('login.wait')}</p>
          <a href={login.url} target="_blank" rel="noopener noreferrer" className="mt-2 text-[13px] font-semibold text-bronze">
            {t('login.fallback')}
          </a>
        </>
      )}

      {error && (
        <div className="mt-6 space-y-3">
          <p className="text-[14px] text-danger">{error}</p>
          <Button onClick={start} icon={<RefreshCw className="h-4 w-4" />}>
            {t('btn.retry')}
          </Button>
        </div>
      )}

      <div className="mt-6 w-full space-y-4">
        <InstallButton />
        <div className="flex justify-center">
          <LangSwitch size="sm" />
        </div>
      </div>
      <Toaster />
    </div>
  );
}
