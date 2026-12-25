import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Темир Уста — ворота, беседки, печи и стройматериалы',
  description: 'Кузнечная мастерская и магазин стройматериалов: каталог, заказ, выбор цвета и узора. Темир Уста — дарбаза, беседка, меш.',
  applicationName: 'Темир Уста',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    title: 'Темир Уста',
    statusBarStyle: 'default',
  },
  icons: {
    icon: [{ url: '/icon.svg', type: 'image/svg+xml' }, { url: '/icon-192.png', sizes: '192x192', type: 'image/png' }],
    // iOS faqat PNG va shaffofliksiz ikonkani qabul qiladi
    apple: '/apple-touch-icon.png',
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: '#FAF9F6',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // Telegram SDK gidratsiyadan oldin <html> ga CSS o'zgaruvchilarini yozadi — bu kutilgan farq
    <html lang="ru" suppressHydrationWarning>
      <head>
        {/* Chrome o'rnatish taklifini ilova kodi yuklanguncha yuborishi mumkin — yo'qotmaymiz (lib/telegram.ts) */}
        <script
          dangerouslySetInnerHTML={{
            __html: "window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__installPrompt=e})",
          }}
        />
      </head>
      <body>
        <div className="ambient" aria-hidden />
        {children}
      </body>
    </html>
  );
}
