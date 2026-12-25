'use client';

import dynamic from 'next/dynamic';
import { telegramReady } from '@/lib/telegramSdk';

// Ilova to'liq mijoz tomonida ishlaydi (Telegram SDK, localStorage) — SSR o'chirilgan
const AppShell = dynamic(() => Promise.all([import('@/components/AppShell'), telegramReady()]).then(([m]) => m.AppShell), {
  ssr: false,
  loading: () => <Splash />,
});

function Splash() {
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-4">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icon.svg" alt="" className="h-16 w-16 rounded-[18px] shadow-lift" />
      <div className="h-1 w-24 overflow-hidden rounded-full bg-black/[0.06]">
        <div className="h-full w-1/2 animate-pulse rounded-full bg-graphite/40" />
      </div>
    </div>
  );
}

export default function Page() {
  return <AppShell />;
}
