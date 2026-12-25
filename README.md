# Temir Usta — Telegram Mini App + ERP/CRM

Temirchilik ustaxonasi va qurilish mollari do'koni uchun Telegram Mini App: mijozlar katalogdan rang/naqsh tanlab buyurtma beradi, ishchilar xizmat va sotuvlarni kiritadi, egasi esa moliya, ombor va nasiyalarni boshqaradi.

```
backend/   Node.js · Express · Telegraf · PostgreSQL (Neon) · node-cron
frontend/  Next.js 14 (App Router) · TypeScript · Tailwind · Framer Motion · Zustand
```

## Imkoniyatlar

| Rol | Nima ko'radi |
|---|---|
| **Mijoz** | Onboarding (4 slayd, bir marta) · Stories · Katalog (6 kategoriya) · Bottom Sheet: rang (RAL) va naqsh tanlash, narx jonli o'zgaradi · profil va listni **butun, yarim yoki kerakli o'lchamda** olish · Savatcha: order bump, Naqd / Karta / MBank / О!Деньги / Nasiya, **zaklat va ostatok** · O'z buyurtmalari holati |
| **Ishchi** | + Bosh sahifada **tezkor xizmat kiritish doskasi** · Buyurtmalar bosqichlari, zaklat/ostatok qabul qilish, umumiy summani kelishish, A4 pechat · Ombor kirim/chiqim · Nasiyalar va to'lov qabul qilish |
| **Admin** | + Kunlik/oylik/yillik moliya hisobotlari (grafik va jadval) · Qo'lda kirim/chiqim · Narxlarni katalogning o'zida tahrirlash · Yangi mahsulot/rang/naqsh/taklif · **To'lov rekvizitlari** (MBank raqami, karta) · Xodimlarga dostup berish/olish |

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

## 5. Telefonga ilova sifatida o'rnatish (PWA)

- Ilovadagi «Иловани телефонга ўрнатиш» tugmasi: Telegram ichida avval oddiy brauzerda ochishni taklif qiladi, Android Chrome'da o'rnatish oynasini chiqaradi, iPhone'da (Safari) qadamlarni ko'rsatadi.
- O'rnatilgan ilova Telegramdan tashqarida ishlaydi, shuning uchun bir marta **bot orqali kiriladi**: ilova kod ko'rsatadi → botda «Старт» → kod solishtirilib tasdiqlanadi. Sessiya 180 kun amal qiladi.
- Bot nomi Telegram'dan avtomatik olinadi; xohlasangiz backend `.env` da `BOT_USERNAME` ni yozing.

## API (qisqacha)

Har bir so'rov `Authorization: tma <initData>` (Telegram ichida, HMAC-SHA256 bilan tekshiriladi) yoki `Authorization: Bearer <token>` (o'rnatilgan ilova) sarlavhasi bilan yuboriladi.

| Yo'l | Rol |
|---|---|
| `GET /api/me`, `POST /api/me/onboarded` | hamma |
| `GET /api/catalog` | hamma |
| `POST /api/orders`, `GET /api/orders/my` | hamma |
| `GET /api/orders`, `PATCH /api/orders/:id/status`, `POST /api/orders/:id/paid` | ishchi |
| `POST /api/orders/:id/payments`, `PATCH /api/orders/:id/total` | ishchi |
| `POST/GET/DELETE /api/services` | ishchi |
| `GET /api/inventory`, `POST /api/inventory/:id/move` | ishchi |
| `GET/POST /api/debts`, `POST /api/debts/:id/payments`, `POST /api/debts/:id/remind` | ishchi |
| `GET /api/finance/report?period=day|month|year&date=` | admin |
| `POST /api/finance/transactions` | admin |
| `PATCH /api/products/:id/price`, `POST /api/products`, `POST /api/options`, `POST /api/bumps` | admin |
| `GET/PATCH /api/settings/payments` | admin |
| `GET /api/users`, `PATCH /api/users/:id/role` | admin |
| `POST /api/auth/request`, `POST /api/auth/claim` | kirish (tokensiz) |
| `POST /api/debts/cron/run?slot=morning|evening` | admin |

## Eslatmalar

- **Narxlar faqat serverda hisoblanadi** — mijoz yuborgan narxga ishonilmaydi.
- **To'lov:** MBank / karta raqamini admin ilovada kiritadi (Boshqaruv → To'lov); `.env` dagi `PAY_*` faqat zaxira. Pul o'tkazma orqali keladi, avtomatik tasdiqlanmaydi: xodim buyurtmada «To'lov qabul qilish» ni bosadi.
- **Zaklat / ostatok:** ostatok = umumiy summa − olingan pul. Xodim yozgan zaklat darhol kirimga yoziladi, mijoz yozgani xodim tasdiqlashini kutadi. Buyurtma bekor qilinsa, olingan to'lovlar kirimdan chiqariladi.
- **Kesib sotish:** mahsulotda «Bo'lib sotish» yoqilib, butun bo'lak o'lchami yozilgan bo'lsa ishlaydi; narx butun narxdan mutanosib hisoblanadi.
- **Meta WhatsApp Cloud API:** 24 soatlik oynadan tashqarida faqat tasdiqlangan shablon xabarlar yetkaziladi. Nasiya eslatmalari uchun Green-API eng oson variant.
- **Mahsulot rasmlari:** hozircha chiziqli illyustratsiyalar ko'rsatiladi. Admin → Narxlar → «+ Yangi» yoki `image_url` orqali haqiqiy rasm qo'shing.
- **Onboarding matnlari** (`frontend/src/components/onboarding/Onboarding.tsx`) va Hero banneridagi raqamni (1000+) o'zingizning haqiqiy natijalaringizga moslang.
# Yangi loyiha
