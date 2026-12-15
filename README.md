# Temir Usta — Telegram Mini App + ERP/CRM

Temirchilik ustaxonasi va qurilish mollari do'koni uchun Telegram Mini App: mijozlar katalogdan rang/naqsh tanlab buyurtma beradi, ishchilar xizmat va sotuvlarni kiritadi, egasi esa moliya, ombor va nasiyalarni boshqaradi.

```
backend/   Node.js · Express · Telegraf · PostgreSQL (Neon) · node-cron
frontend/  Next.js 14 (App Router) · TypeScript · Tailwind · Framer Motion · Zustand
```

## Imkoniyatlar

| Rol | Nima ko'radi |
|---|---|
| **Mijoz** | Onboarding (4 slayd, bir marta) · Stories · Katalog (6 kategoriya) · Bottom Sheet: rang (RAL) va naqsh tanlash, narx jonli o'zgaradi · Savatcha: order bump, Naqd / Click / Payme / Nasiya · O'z buyurtmalari holati |
| **Ishchi** | + Bosh sahifada **tezkor xizmat kiritish doskasi** · Buyurtmalar bosqichlari · Ombor kirim/chiqim · Nasiyalar va to'lov qabul qilish |
| **Admin** | + Kunlik/oylik/yillik moliya hisobotlari (grafik va jadval) · Qo'lda kirim/chiqim · Narxlarni katalogning o'zida tahrirlash · Yangi mahsulot/rang/naqsh/taklif · Xodimlarga dostup berish/olish |

**Nasiya eslatmalari (WhatsApp):** to'lov sanasidan 3 kun oldin soat 10:00 da bitta eslatma; to'lov kunidan boshlab, qarz yopilmaguncha har kuni 10:00 va 18:00 da. Har bir eslatma bazada bir marta qayd qilinadi — server qayta ishga tushsa ham takrorlanmaydi. Provayderlar: Green-API, Meta WhatsApp Cloud API, Twilio yoki `log` (sinov).

## 1. Tayyorgarlik

- Node.js 18.17+ (`node -v`)
- [@BotFather](https://t.me/BotFather) da bot yarating → `BOT_TOKEN`
- [Neon](https://neon.tech) da PostgreSQL bazasi → `DATABASE_URL`
- O'zingizning Telegram ID ingiz (botga `/id` yuboring yoki @userinfobot) → `ADMIN_TELEGRAM_IDS`

## 2. Backend

```bash
cd backend
cp .env.example .env      # qiymatlarni to'ldiring
npm install
npm run dev               # jadvallar avtomatik yaratiladi (schema.sql)
```

To'liq SQL sxema: [`backend/src/database/schema.sql`](backend/src/database/schema.sql). Boshlang'ich katalog, ranglar, naqshlar va ombor tovarlari bilan birga keladi.

Eslatmalarni darhol sinab ko'rish (`WHATSAPP_PROVIDER=log` bo'lsa xabarlar konsolga chiqadi):

```bash
npm run cron:test
```

## 3. Frontend

```bash
cd frontend
cp .env.example .env.local   # NEXT_PUBLIC_API_URL ni backend manziliga qo'ying
npm install
npm run dev                  # http://localhost:3000
```

Brauzerda Telegramsiz sinash uchun backend `.env` ga `DEV_AUTH_TELEGRAM_ID=<sizning ID>` qo'ying (faqat `NODE_ENV=development` da ishlaydi).

## 4. Telegramga ulash

1. Frontendni HTTPS manzilga joylang (Vercel, Railway va h.k.).
2. Backend `.env`: `WEBAPP_URL=https://...` va `CORS_ORIGINS=https://...`
3. Backend ishga tushganda bot menyusidagi «Ilova» tugmasi avtomatik sozlanadi.
4. BotFather → `/newapp` orqali Mini App ham yaratish mumkin.

## API (qisqacha)

Har bir so'rov `Authorization: tma <initData>` sarlavhasi bilan yuboriladi; server HMAC-SHA256 bilan tekshiradi.

| Yo'l | Rol |
|---|---|
| `GET /api/me`, `POST /api/me/onboarded` | hamma |
| `GET /api/catalog` | hamma |
| `POST /api/orders`, `GET /api/orders/my` | hamma |
| `GET /api/orders`, `PATCH /api/orders/:id/status`, `POST /api/orders/:id/paid` | ishchi |
| `POST/GET/DELETE /api/services` | ishchi |
| `GET /api/inventory`, `POST /api/inventory/:id/move` | ishchi |
| `GET/POST /api/debts`, `POST /api/debts/:id/payments`, `POST /api/debts/:id/remind` | ishchi |
| `GET /api/finance/report?period=day|month|year&date=` | admin |
| `POST /api/finance/transactions` | admin |
| `PATCH /api/products/:id/price`, `POST /api/products`, `POST /api/options`, `POST /api/bumps` | admin |
| `GET /api/users`, `PATCH /api/users/:id/role` | admin |
| `POST /api/debts/cron/run?slot=morning|evening` | admin |

## Eslatmalar

- **Narxlar faqat serverda hisoblanadi** — mijoz yuborgan narxga ishonilmaydi.
- **Click/Payme:** `.env` da merchant ID lar bo'lsa, buyurtmadan keyin to'lov sahifasi ochiladi. To'lovni avtomatik tasdiqlash uchun Click/Payme merchant API (callback) alohida ulanadi; ungacha xodim «To'lov qabul qilindi» tugmasini bosadi.
- **Meta WhatsApp Cloud API:** 24 soatlik oynadan tashqarida faqat tasdiqlangan shablon xabarlar yetkaziladi. Nasiya eslatmalari uchun Green-API eng oson variant.
- **Mahsulot rasmlari:** hozircha chiziqli illyustratsiyalar ko'rsatiladi. Admin → Narxlar → «+ Yangi» yoki `image_url` orqali haqiqiy rasm qo'shing.
- **Onboarding matnlari** (`frontend/src/components/onboarding/Onboarding.tsx`) va Hero banneridagi raqamlarni (1000+, 10 yil) o'zingizning haqiqiy natijalaringizga moslang.
# Yangi loyiha
