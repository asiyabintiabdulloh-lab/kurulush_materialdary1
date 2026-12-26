import type { Metadata, Viewport } from 'next';
import { ApproveScreen } from './ApproveScreen';

export const dynamic = 'force-dynamic';

// WhatsApp preview'ida shaxsiy ma'lumot chiqmasin: sarlavha hamma uchun bir xil
export const metadata: Metadata = {
  title: 'Darvoza zakazi',
  description: "Zakaz shartlarini o'qish va tasdiqlash",
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
  manifest: null,
  appleWebApp: null,
};

// Ko'zi yaxshi ko'rmaydigan mijoz sahifani kattalashtira olsin
export const viewport: Viewport = { width: 'device-width', initialScale: 1, maximumScale: 5, userScalable: true, themeColor: '#FFFFFF' };

export default function Page({ params }: { params: { token: string } }) {
  return <ApproveScreen token={params.token} />;
}
