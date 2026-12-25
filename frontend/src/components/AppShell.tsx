'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect } from 'react';
import { RefreshCw, Send } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { initTelegram, telegramLanguage, tg } from '@/lib/telegram';
import type { Catalog, Shop, User } from '@/lib/types';
import { normalizeLang, useT } from '@/lib/i18n';
import { useAppStore } from '@/store/useAppStore';
import { LoginScreen } from './LoginScreen';
import { Onboarding } from './onboarding/Onboarding';
import { BottomNav } from './layout/BottomNav';
import { HomeScreen } from './home/HomeScreen';
import { CatalogScreen } from './catalog/CatalogScreen';
import { ProductSheet } from './catalog/ProductSheet';
import { CartScreen } from './cart/CartScreen';
import { ProfileScreen } from './profile/ProfileScreen';
import { Toaster } from './ui/Toaster';
import { Button } from './ui/Button';

export function AppShell() {
  const { user, needLogin, booting, bootError, onboardedLocal, tab, lang } = useAppStore();
  const setSession = useAppStore((s) => s.setSession);
  const setCatalog = useAppStore((s) => s.setCatalog);
  const setBooting = useAppStore((s) => s.setBooting);
  const setBootError = useAppStore((s) => s.setBootError);

  const boot = useCallback(async () => {
    setBooting(true);
    setBootError(null);
    useAppStore.setState({ needLogin: false });
    const st = useAppStore.getState();
    // Birinchi kirish: til hali tanlanmagan — Telegram interfeysi tilidan (ru/ky/uz), aks holda rus tili
    if (!st.langChosen) {
      const guess = normalizeLang(telegramLanguage());
      if (guess && guess !== st.lang) useAppStore.setState({ lang: guess });
    }
    try {
      const me = await api.get<{ user: User; shop: Shop }>('/me');
      // Boshqa qurilmada tanlangan til profilda saqlangan bo'lsa — shuni olamiz
      if (!useAppStore.getState().langChosen && me.user.lang) useAppStore.setState({ lang: me.user.lang });
      const catalog = await api.get<Catalog>('/catalog', me.user.role === 'admin' ? { all: 1 } : undefined);
      setSession(me.user, me.shop);
      setCatalog(catalog);
    } catch (e) {
      // 401 Telegramdan tashqarida — xato emas, kirish kerak
      if (e instanceof ApiError && e.status === 401 && !tg()) useAppStore.setState({ needLogin: true });
      else setBootError(e instanceof ApiError ? e.message : null);
    } finally {
      setBooting(false);
    }
  }, [setBooting, setBootError, setSession, setCatalog]);

  useEffect(() => {
    initTelegram();
    boot();
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, [boot]);

  // Har bir bo'lim almashganda yuqoriga
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [tab]);

  if (booting && !user) return <BootScreen />;
  if (!user && needLogin) return <LoginScreen onDone={boot} />;
  if ((bootError !== null || !booting) && !user) return <ErrorScreen message={bootError} onRetry={boot} />;
  if (!user) return null;

  const showOnboarding = !user.onboarded && !onboardedLocal;

  // key={lang}: til almashganda butun interfeys yangi tilda qayta chiziladi
  return (
    <div key={lang} lang={lang === 'uz' ? 'uz-Cyrl' : lang}>
      <AnimatePresence mode="wait">
        {showOnboarding ? (
          <Onboarding key="onboarding" />
        ) : (
          <motion.div key="app" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.35 }}>
            <main className="mx-auto w-full max-w-[640px]" style={{ paddingBottom: 'calc(110px + var(--safe-bottom))' }}>
              {/* Chiqish animatsiyasi ataylab yo'q: ichki AnimatePresence (katalog filtri) uni qotirib, bo'sh ekran qoldirardi */}
              <motion.div
                key={tab}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, ease: [0.32, 0.72, 0, 1] }}
              >
                {tab === 'home' && <HomeScreen />}
                {tab === 'catalog' && <CatalogScreen />}
                {tab === 'cart' && <CartScreen />}
                {tab === 'profile' && <ProfileScreen />}
              </motion.div>
            </main>
            <BottomNav />
            <ProductSheet />
          </motion.div>
        )}
      </AnimatePresence>
      <Toaster />
    </div>
  );
}

function BootScreen() {
  const t = useT();
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-4">
      <motion.img
        src="/icon.svg"
        alt=""
        className="h-16 w-16 rounded-[18px] shadow-lift"
        animate={{ scale: [1, 1.05, 1] }}
        transition={{ repeat: Infinity, duration: 1.6, ease: 'easeInOut' }}
      />
      <div className="text-[13px] text-steel">{t('boot.loading')}</div>
    </div>
  );
}

function ErrorScreen({ message, onRetry }: { message: string | null; onRetry: () => void }) {
  const t = useT();
  const inTelegram = !!tg();
  const bot = process.env.NEXT_PUBLIC_BOT_USERNAME;
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center px-8 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icon.svg" alt="" className="mb-6 h-16 w-16 rounded-[18px] shadow-lift" />
      <div className="text-[20px] font-semibold tracking-[-0.02em]">
        {t('boot.connError')}
      </div>
      <p className="mt-2 max-w-[300px] text-[14px] text-steel">{message || t('boot.failed')}</p>
      <div className="mt-6 flex flex-col gap-2.5">
        <Button onClick={onRetry} icon={<RefreshCw className="h-4 w-4" />}>
          {t('btn.retry')}
        </Button>
        {!inTelegram && bot && (
          <a href={`https://t.me/${bot}`} className="inline-flex">
            <Button variant="glass" icon={<Send className="h-4 w-4" />} block>
              {t('boot.toBot')}
            </Button>
          </a>
        )}
      </div>
    </div>
  );
}
