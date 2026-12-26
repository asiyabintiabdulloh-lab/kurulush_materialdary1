# Темир Уста — loyiha xulosasi (2026-12-14)

## Bu nima
Temirchilik ustaxonasi va qurilish mollari do'koni uchun **Telegram Mini App + ERP/CRM**.
Mijoz Qirg'izistondan. Ilova **mijoz uchun** yasalgan, unga topshirilishi kerak.

- **Joyi:** `/Users/admin/Desktop/usta zakaz` (eski nusxa: `/Users/admin/kurulush_materialdary1_miniapp`)
- **backend/** — Express, Telegraf (bot), PostgreSQL (Neon), node-cron.
  - Nasiya bo'yicha WhatsApp eslatmalari shu yerdan yuboriladi.
- **frontend/** — Next.js 14, Tailwind, Framer Motion, Zustand, «Liquid Glass» dizayni.

## Tayyor bo'lgan ishlar
- **Mijozlar uchun:** katalog, rang va naqsh tanlash (narx darhol hisoblanadi), savatcha, buyurtma, «Мои заказы».
- **Admin va ishchilar uchun:**
  - moliya: kunlik, oylik va yillik hisobot, grafik;
  - buyurtmalar va ularning bosqichlari;
  - nasiyalar: WhatsApp orqali avtomatik eslatma;
  - ombor;
  - narxlar va katalogni boshqarish;
  - xodimlarga ruxsat berish;
  - tezkor xizmat kiritish.
- **Qirg'izistonga moslangan:**
  - valyuta KGS («сом»), vaqt Bishkek bo'yicha, telefonlar +996;
  - to'lov usullari: naqd, **MBank**, **О!Деньги**, **karta** (Элкарт, Visa, MC) va nasiya;
  - buyurtmadan keyin mijozga rekvizitlar, summa va izoh (#raqam) nusxalash tugmasi bilan ko'rsatiladi.
- **3 til:**
  - rus (asosiy), qirg'iz va o'zbek — o'zbekchasi **faqat kirill yozuvida**;
  - til Telegram sozlamasidan avtomatik aniqlanadi, Profil bo'limida almashtiriladi.
- **Haqiqiy rasmlar ilovaning o'zidan yuklanadi.** Yo'li: Управление → Каталог.
  - Mahsulot uchun bir nechta rasm, naqsh rasmlari va stories yuklash mumkin;
  - rasmlar bazada saqlanadi.
- **A4 pechat (2026-12-14):** buyurtma varag'i — har bir mahsulot rasmi, o'lchami, profil, metall qalinligi, bo'yoq, rang (namuna + RAL/HEX) va naqsh rasmlari, mijoz ma'lumoti, summa, imzo joylari.
  - Ochish: Управление → Заказы → buyurtma → «Печать заказа (A4)». Tashqi brauzerda ochiladi (Telegram ichida pechat ishlamaydi) → «Печать / PDF».
  - Yangi buyurtma haqidagi bot xabarida ham «🖨 Печать (A4)» tugmasi chiqadi — faqat `PUBLIC_API_URL` (yoki `WEBHOOK_DOMAIN`) https bo'lsa.
  - Havola imzolangan, 14 kun amal qiladi (`PRINT_SECRET`, bo'lmasa BOT_TOKEN bilan). Kod: `backend/src/services/printSheet.js`.
- **Sinovlar:** `tsc` va `next build` xatosiz o'tdi. Brauzerda uchala tilda tekshirildi: mahsulot tahrirlash va MBank orqali buyurtma ishladi.

## Hali qilinmagan ishlar
1. **Ishga tushirish (deploy):**
   - Neon — baza;
   - Railway — backend va frontend uchun 2 ta servis;
   - `npm run migrate`;
   - `.env` faylini to'ldirish (`PUBLIC_API_URL=https://<backend-manzil>` — bot xabaridagi pechat tugmasi uchun).
2. **Mijozdan olinadigan ma'lumotlar:**
   - **bot tokeni** — @BotFather'da ochiladi. Bot mijoz nomida bo'lgani ma'qul, buning uchun Transfer Ownership qilinadi;
   - mijozning **Telegram ID** raqami — `ADMIN_TELEGRAM_IDS` ga yoziladi, shu odam admin bo'ladi;
   - **to'lov rekvizitlari:** `PAY_MBANK_PHONE`, `PAY_ODENGI_PHONE`, `PAY_CARD_NUMBER`, `PAY_CARD_HOLDER`, `PAY_CARD_BANK`. Endi ularni admin ilovaning o'zida ham kiritadi (Boshqaruv → To'lov). Raqami yo'q MBank va О!Деньги ko'rinmaydi;
   - `SHOP_PHONE` — ustaxona telefoni;
   - **WhatsApp uchun Green-API:** mijozning raqami QR-kod orqali ulanadi, keyin `WHATSAPP_PROVIDER=greenapi` qilinadi va token hamda instance ID qo'yiladi.
3. **Hal qilinishi kerak:** hosting kimning akkauntida bo'ladi?
   - **A** — siz yuritasiz, mijoz sizga oyiga to'laydi;
   - **B** — hamma narsa mijozning o'z akkauntlarida bo'ladi.
4. **Deploydan keyin:**
   - BotFather → Menu Button ga frontend manzilini qo'yish;
   - o'zingiz sinab ko'rish;
   - mijozga bot havolasini berish va 10–15 daqiqa ko'rsatib o'rgatish: rasm va narx, buyurtmalar, nasiya, moliya, xodim qo'shish.
5. **Tarjima:** qirg'izcha va o'zbekcha matnlar mashina sifatida yozilgan, ona tilida so'zlashuvchi tekshirishi kerak. Matnlar `frontend/src/lib/i18n/strings/*.ts` va `backend/src/i18n/index.js` da.
6. **Hali sinalmagan:** haqiqiy Telegram bot, Neon bazasi va WhatsApp yuborish.

## Texnik eslatmalar
- **Node:** kompyuterda tizim Node'i yo'q. Sinov uchun vaqtinchalik Node 22 ishlatildi, deploy uchun Node o'rnatish kerak bo'lishi mumkin.
- **Lokal sinov:**
  - frontend — 3100-port, backend — 4000-port, baza — PGlite 54329-port;
  - `backend/.env` da hozir **soxta sinov qiymatlari** turibdi.
- **Kod hali git'ga qo'yilmagan.**
- **Yangi UI matni** qo'shilsa, uni 3 tilga `strings` fayllariga yozish kerak.
