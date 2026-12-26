-- =====================================================================
--  Temirchilik ustaxonasi + Qurilish mollari do'koni — TMA / ERP / CRM
--  PostgreSQL 14+ (Neon DB bilan mos). Skript idempotent: qayta ishga
--  tushirilsa mavjud ma'lumotlarga tegmaydi.
-- =====================================================================

SET client_min_messages = WARNING;

-- ---------------------------------------------------------------------
-- ENUM turlari
-- ---------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('client', 'staff', 'admin');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE product_category AS ENUM (
    'gates',          -- Darvozalar
    'pergolas',       -- So'rilar
    'stoves',         -- Pechkalar
    'swings',         -- Hanchaleklar (Belanchaklar)
    'ornaments',      -- Temir gullar va naqshlar
    'materials'       -- Qurilish materiallari
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE option_kind AS ENUM ('color', 'pattern');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE order_status AS ENUM (
    'new', 'confirmed', 'measuring', 'in_production', 'installing', 'completed', 'cancelled'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  -- Qirg'iziston: naqd, bank kartasi (Элкарт/Visa/Mastercard), MBank, О!Деньги, nasiya
  CREATE TYPE payment_method AS ENUM ('cash', 'card', 'mbank', 'odengi', 'debt');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
-- Eski bazalar uchun (oldin 'click','payme' bilan yaratilgan bo'lsa)
ALTER TYPE payment_method ADD VALUE IF NOT EXISTS 'card';
ALTER TYPE payment_method ADD VALUE IF NOT EXISTS 'mbank';
ALTER TYPE payment_method ADD VALUE IF NOT EXISTS 'odengi';

DO $$ BEGIN
  CREATE TYPE payment_status AS ENUM ('unpaid', 'pending', 'paid', 'debt');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE service_type AS ENUM ('welding', 'cutting', 'repair', 'fabrication', 'shop_sale', 'other');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE transaction_type AS ENUM ('income', 'expense');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE movement_type AS ENUM ('in', 'out', 'adjust');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE debt_status AS ENUM ('open', 'paid', 'cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE reminder_kind AS ENUM ('pre_due', 'due_morning', 'due_evening');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---------------------------------------------------------------------
-- Umumiy trigger: updated_at
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ---------------------------------------------------------------------
-- USERS — Telegram orqali avtomatik ro'yxatdan o'tganlar
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id             SERIAL PRIMARY KEY,
  telegram_id    BIGINT       NOT NULL UNIQUE,
  first_name     VARCHAR(128),
  last_name      VARCHAR(128),
  username       VARCHAR(64),
  phone          VARCHAR(32),
  language_code  VARCHAR(8),
  photo_url      TEXT,
  role           user_role    NOT NULL DEFAULT 'client',
  is_active      BOOLEAN      NOT NULL DEFAULT TRUE,
  onboarded      BOOLEAN      NOT NULL DEFAULT FALSE,
  last_seen_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
-- Ilova tili: ru | ky | uz (o'zbek — kirill yozuvida)
ALTER TABLE users ADD COLUMN IF NOT EXISTS lang VARCHAR(2) CHECK (lang IN ('ru','ky','uz'));
DROP TRIGGER IF EXISTS trg_users_updated ON users;
CREATE TRIGGER trg_users_updated BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------
-- PRODUCTS — katalog
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS products (
  id                  SERIAL PRIMARY KEY,
  category            product_category NOT NULL,
  name                VARCHAR(160)  NOT NULL,
  description         TEXT,
  price               NUMERIC(14,2) NOT NULL CHECK (price >= 0),
  unit                VARCHAR(24)   NOT NULL DEFAULT 'pcs',  -- kod: pcs, set, m, m2, kg, box, can, bucket...
  image_url           TEXT,
  video_url           TEXT,
  metal_thickness_mm  NUMERIC(5,2),
  profile_size        VARCHAR(64),
  paint_type          VARCHAR(96),
  dimensions          VARCHAR(96),
  warranty_years      SMALLINT      NOT NULL DEFAULT 0,
  customizable        BOOLEAN       NOT NULL DEFAULT FALSE, -- rang/naqsh tanlash mumkinmi
  is_active           BOOLEAN       NOT NULL DEFAULT TRUE,
  sort_order          INTEGER       NOT NULL DEFAULT 0,
  created_at          TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category) WHERE is_active;
-- Tarjimalar: {"ru":{"name":..,"description":..,"paint_type":..},"ky":{..},"uz":{..}}
ALTER TABLE products ADD COLUMN IF NOT EXISTS i18n JSONB NOT NULL DEFAULT '{}';
-- Qo'shimcha rasmlar (asosiy rasm — image_url)
ALTER TABLE products ADD COLUMN IF NOT EXISTS gallery TEXT[] NOT NULL DEFAULT '{}';
-- Kesib sotish: 'length' — uzunlik bo'yicha (profil, truba, armatura), 'sheet' — list (bo'yi × eni), NULL — faqat butun
ALTER TABLE products ADD COLUMN IF NOT EXISTS cut_mode VARCHAR(8) CHECK (cut_mode IN ('length','sheet'));
ALTER TABLE products ADD COLUMN IF NOT EXISTS piece_length_m NUMERIC(8,3) CHECK (piece_length_m > 0);
ALTER TABLE products ADD COLUMN IF NOT EXISTS piece_width_m  NUMERIC(8,3) CHECK (piece_width_m > 0);
DROP TRIGGER IF EXISTS trg_products_updated ON products;
CREATE TRIGGER trg_products_updated BEFORE UPDATE ON products
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------
-- PATTERNS_COLORS — kraska ranglari (RAL) va temir gul / naqshlar
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS patterns_colors (
  id           SERIAL PRIMARY KEY,
  kind         option_kind   NOT NULL,
  name         VARCHAR(96)   NOT NULL,
  ral_code     VARCHAR(16),            -- faqat rang uchun (masalan RAL 9005)
  hex          VARCHAR(9),             -- rang namunasi
  image_url    TEXT,                   -- naqsh rasmi
  price_delta  NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (price_delta >= 0),
  is_active    BOOLEAN       NOT NULL DEFAULT TRUE,
  sort_order   INTEGER       NOT NULL DEFAULT 0,
  created_at   TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  UNIQUE (kind, name)
);
ALTER TABLE patterns_colors ADD COLUMN IF NOT EXISTS i18n JSONB NOT NULL DEFAULT '{}';

-- ---------------------------------------------------------------------
-- ORDER_BUMPS — kassa oldi qo'shimcha takliflar
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS order_bumps (
  id           SERIAL PRIMARY KEY,
  name         VARCHAR(160)  NOT NULL UNIQUE,
  description  TEXT,
  price        NUMERIC(14,2) NOT NULL CHECK (price >= 0),
  is_active    BOOLEAN       NOT NULL DEFAULT TRUE,
  sort_order   INTEGER       NOT NULL DEFAULT 0
);
ALTER TABLE order_bumps ADD COLUMN IF NOT EXISTS i18n JSONB NOT NULL DEFAULT '{}';

-- ---------------------------------------------------------------------
-- STORIES — Instagram uslubidagi bloklar
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS stories (
  id          SERIAL PRIMARY KEY,
  title       VARCHAR(96) NOT NULL UNIQUE,
  caption     TEXT,
  media_url   TEXT,
  media_type  VARCHAR(8)  NOT NULL DEFAULT 'image' CHECK (media_type IN ('image','video')),
  accent      VARCHAR(9)  NOT NULL DEFAULT '#8E8E93',
  is_active   BOOLEAN     NOT NULL DEFAULT TRUE,
  sort_order  INTEGER     NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE stories ADD COLUMN IF NOT EXISTS i18n JSONB NOT NULL DEFAULT '{}';

-- ---------------------------------------------------------------------
-- MEDIA — ilovaning o'zidan yuklangan rasmlar (mahsulot, naqsh, stories).
-- Bazada saqlanadi: alohida fayl xostingi kerak emas. /api/media/:id orqali beriladi.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS media (
  id          SERIAL PRIMARY KEY,
  mime        VARCHAR(32)  NOT NULL CHECK (mime IN ('image/jpeg','image/png','image/webp')),
  data        BYTEA        NOT NULL,
  size_bytes  INTEGER      NOT NULL,
  width       INTEGER,
  height      INTEGER,
  uploaded_by INTEGER      REFERENCES users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------
-- ORDERS — buyurtmalar
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS orders (
  id              SERIAL PRIMARY KEY,
  user_id         INTEGER        REFERENCES users(id) ON DELETE SET NULL,
  customer_name   VARCHAR(160)   NOT NULL,
  customer_phone  VARCHAR(32)    NOT NULL,
  address         TEXT,
  note            TEXT,
  status          order_status   NOT NULL DEFAULT 'new',
  payment_method  payment_method NOT NULL DEFAULT 'cash',
  payment_status  payment_status NOT NULL DEFAULT 'unpaid',
  subtotal        NUMERIC(14,2)  NOT NULL DEFAULT 0,
  bumps_total     NUMERIC(14,2)  NOT NULL DEFAULT 0,
  total           NUMERIC(14,2)  NOT NULL DEFAULT 0,
  debt_due_date   DATE,
  created_by      INTEGER        REFERENCES users(id) ON DELETE SET NULL, -- ishchi kiritgan bo'lsa
  created_at      TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS lang VARCHAR(2);
-- Zaklat: deposit — kelishilgan (kutilayotgan) summa, paid_amount — haqiqatda olingan pul. Ostatok = total - paid_amount
ALTER TABLE orders ADD COLUMN IF NOT EXISTS deposit     NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (deposit >= 0);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS paid_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at DESC);
DROP TRIGGER IF EXISTS trg_orders_updated ON orders;
CREATE TRIGGER trg_orders_updated BEFORE UPDATE ON orders
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS order_items (
  id             SERIAL PRIMARY KEY,
  order_id       INTEGER       NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id     INTEGER       REFERENCES products(id) ON DELETE SET NULL,
  product_name   VARCHAR(160)  NOT NULL,
  quantity       INTEGER       NOT NULL CHECK (quantity > 0),
  base_price     NUMERIC(14,2) NOT NULL,
  color_id       INTEGER       REFERENCES patterns_colors(id) ON DELETE SET NULL,
  color_name     VARCHAR(96),
  pattern_ids    INTEGER[]     NOT NULL DEFAULT '{}',
  pattern_names  TEXT[]        NOT NULL DEFAULT '{}',
  options_price  NUMERIC(14,2) NOT NULL DEFAULT 0,
  unit_price     NUMERIC(14,2) NOT NULL,
  line_total     NUMERIC(14,2) NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
-- Kasr miqdor (2,5 m) va kesim o'lchami (bitta bo'lak uchun, metrda)
DO $$ BEGIN
  IF (SELECT data_type FROM information_schema.columns
      WHERE table_schema = current_schema() AND table_name = 'order_items' AND column_name = 'quantity') = 'integer' THEN
    ALTER TABLE order_items ALTER COLUMN quantity TYPE NUMERIC(12,3);
  END IF;
END $$;
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS unit         VARCHAR(24);
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS cut_length_m NUMERIC(8,3);
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS cut_width_m  NUMERIC(8,3);

-- Buyurtma bo'yicha olingan to'lovlar: zaklat va ostatok (nasiya to'lovlari — debt_payments da)
CREATE TABLE IF NOT EXISTS order_payments (
  id          SERIAL PRIMARY KEY,
  order_id    INTEGER        NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  amount      NUMERIC(14,2)  NOT NULL CHECK (amount > 0),
  method      payment_method NOT NULL DEFAULT 'cash',
  user_id     INTEGER        REFERENCES users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_order_payments_order ON order_payments(order_id);

CREATE TABLE IF NOT EXISTS order_bump_items (
  id        SERIAL PRIMARY KEY,
  order_id  INTEGER       NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  bump_id   INTEGER       REFERENCES order_bumps(id) ON DELETE SET NULL,
  name      VARCHAR(160)  NOT NULL,
  price     NUMERIC(14,2) NOT NULL
);

-- ---------------------------------------------------------------------
-- SERVICES_LOG — ishchilar kiritadigan mayda xizmatlar va do'kon sotuvlari
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS services_log (
  id              SERIAL PRIMARY KEY,
  staff_id        INTEGER        REFERENCES users(id) ON DELETE SET NULL,
  service_type    service_type   NOT NULL,
  description     TEXT           NOT NULL,
  amount          NUMERIC(14,2)  NOT NULL CHECK (amount > 0),
  payment_method  payment_method NOT NULL DEFAULT 'cash',
  customer_name   VARCHAR(160),
  created_at      TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_services_created ON services_log(created_at DESC);

-- ---------------------------------------------------------------------
-- INVENTORY — ombor / do'kon tovarlari
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS inventory (
  id            SERIAL PRIMARY KEY,
  sku           VARCHAR(48)   UNIQUE,
  name          VARCHAR(160)  NOT NULL UNIQUE,
  category      VARCHAR(64)   NOT NULL DEFAULT 'Прочее',
  unit          VARCHAR(16)   NOT NULL DEFAULT 'pcs',
  quantity      NUMERIC(14,3) NOT NULL DEFAULT 0,
  min_quantity  NUMERIC(14,3) NOT NULL DEFAULT 0,
  cost_price    NUMERIC(14,2) NOT NULL DEFAULT 0,
  sale_price    NUMERIC(14,2) NOT NULL DEFAULT 0,
  is_active     BOOLEAN       NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_inventory_low ON inventory((quantity <= min_quantity)) WHERE is_active;
DROP TRIGGER IF EXISTS trg_inventory_updated ON inventory;
CREATE TRIGGER trg_inventory_updated BEFORE UPDATE ON inventory
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS inventory_movements (
  id            SERIAL PRIMARY KEY,
  inventory_id  INTEGER       NOT NULL REFERENCES inventory(id) ON DELETE CASCADE,
  type          movement_type NOT NULL,
  quantity      NUMERIC(14,3) NOT NULL,           -- 'adjust' da yangi qoldiq farqi (+/-)
  unit_price    NUMERIC(14,2),
  note          TEXT,
  user_id       INTEGER       REFERENCES users(id) ON DELETE SET NULL,
  created_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_movements_item ON inventory_movements(inventory_id, created_at DESC);

-- ---------------------------------------------------------------------
-- TRANSACTIONS — kirim / chiqim (moliyaviy hisobotlarning yagona manbai)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS transactions (
  id           SERIAL PRIMARY KEY,
  type         transaction_type NOT NULL,
  category     VARCHAR(48)      NOT NULL,
  -- kirim: order, service, shop_sale, debt_payment, other_income
  -- chiqim: raw_material, electricity, salary, rent, transport, tools, other_expense
  amount       NUMERIC(14,2)    NOT NULL CHECK (amount > 0),
  description  TEXT,
  ref_type     VARCHAR(24),       -- 'order' | 'service' | 'debt' | 'inventory'
  ref_id       INTEGER,
  user_id      INTEGER          REFERENCES users(id) ON DELETE SET NULL,
  occurred_at  TIMESTAMPTZ      NOT NULL DEFAULT NOW(),
  created_at   TIMESTAMPTZ      NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_transactions_occurred ON transactions(occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_type ON transactions(type, occurred_at);
CREATE UNIQUE INDEX IF NOT EXISTS uq_transactions_order_income
  ON transactions(ref_type, ref_id) WHERE ref_type IN ('order', 'service');

-- ---------------------------------------------------------------------
-- DEBTS — nasiyalar
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS debts (
  id              SERIAL PRIMARY KEY,
  customer_name   VARCHAR(160)  NOT NULL,
  whatsapp_phone  VARCHAR(20)   NOT NULL,     -- faqat raqamlar, masalan 996555123456
  amount          NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  paid_amount     NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  due_date        DATE          NOT NULL,
  description     TEXT,
  order_id        INTEGER       REFERENCES orders(id) ON DELETE SET NULL,
  status          debt_status   NOT NULL DEFAULT 'open',
  reminders_enabled BOOLEAN     NOT NULL DEFAULT TRUE,
  created_by      INTEGER       REFERENCES users(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  closed_at       TIMESTAMPTZ,
  CHECK (paid_amount <= amount)
);
CREATE INDEX IF NOT EXISTS idx_debts_open_due ON debts(due_date) WHERE status = 'open';
-- WhatsApp eslatmasi qaysi tilda yuborilishi
ALTER TABLE debts ADD COLUMN IF NOT EXISTS lang VARCHAR(2) NOT NULL DEFAULT 'ru';
DROP TRIGGER IF EXISTS trg_debts_updated ON debts;
CREATE TRIGGER trg_debts_updated BEFORE UPDATE ON debts
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS debt_payments (
  id          SERIAL PRIMARY KEY,
  debt_id     INTEGER       NOT NULL REFERENCES debts(id) ON DELETE CASCADE,
  amount      NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  note        TEXT,
  user_id     INTEGER       REFERENCES users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

-- Har bir eslatma bir marta yuborilishi uchun (idempotent cron)
CREATE TABLE IF NOT EXISTS debt_reminders (
  id          SERIAL PRIMARY KEY,
  debt_id     INTEGER       NOT NULL REFERENCES debts(id) ON DELETE CASCADE,
  kind        reminder_kind NOT NULL,
  sent_for    DATE          NOT NULL,
  success     BOOLEAN       NOT NULL,
  response    TEXT,
  created_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  UNIQUE (debt_id, kind, sent_for)
);

-- ---------------------------------------------------------------------
-- APP_SETTINGS — admin ilovadan o'zgartiradigan sozlamalar (MBank raqami va h.k.)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS app_settings (
  key         VARCHAR(64) PRIMARY KEY,
  value       TEXT        NOT NULL DEFAULT '',
  updated_by  INTEGER     REFERENCES users(id) ON DELETE SET NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------
-- PWA: telefon ekranidagi ilovaga (Telegramdan tashqarida) bot orqali kirish.
-- Sirlar faqat SHA-256 ko'rinishida saqlanadi.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS login_requests (
  id           VARCHAR(32) PRIMARY KEY,
  secret_hash  CHAR(64)    NOT NULL,
  code         VARCHAR(4)  NOT NULL,
  user_id      INTEGER     REFERENCES users(id) ON DELETE CASCADE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS app_sessions (
  token_hash   CHAR(64)    PRIMARY KEY,
  user_id      INTEGER     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_used_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------
-- DARVOZA ZAKAZLARI — shartnoma, masofadan tasdiq va uning dalillari.
-- Savatcha buyurtmalaridan (orders) mustaqil: eski jadvallarga tegilmaydi.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS gate_craftsmen (
  id          SERIAL PRIMARY KEY,
  name        VARCHAR(160) NOT NULL UNIQUE,
  phone       VARCHAR(20),
  is_active   BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- data — formadagi joriy qiymatlar (services/gateContract.js: FIELDS). Mijoz esa faqat gate_versions dagi nusxani ko'radi
CREATE TABLE IF NOT EXISTS gate_orders (
  id                  SERIAL PRIMARY KEY,
  owner_id            INTEGER     NOT NULL REFERENCES users(id),
  craftsman_id        INTEGER     REFERENCES gate_craftsmen(id),
  data                JSONB       NOT NULL,
  status              VARCHAR(12) NOT NULL DEFAULT 'draft'
                      CHECK (status IN ('draft','sent','viewed','approved','reapprove','cancelled')),
  current_version_id  INTEGER,
  approval_unseen     BOOLEAN     NOT NULL DEFAULT FALSE,   -- ustaga ilova ichidagi bildirishnoma
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_gate_orders_owner ON gate_orders(owner_id, id DESC);
DROP TRIGGER IF EXISTS trg_gate_orders_updated ON gate_orders;
CREATE TRIGGER trg_gate_orders_updated BEFORE UPDATE ON gate_orders
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Eskiz, ovozli xabar va cheklar. Ochiq /api/media dan farqli: faqat egasiga yoki havola egasiga beriladi
CREATE TABLE IF NOT EXISTS gate_files (
  id           SERIAL PRIMARY KEY,
  order_id     INTEGER     REFERENCES gate_orders(id),      -- eskizda NULL (zakazdan oldin yuklanadi)
  kind         VARCHAR(8)  NOT NULL CHECK (kind IN ('drawing','voice','receipt')),
  mime         VARCHAR(32) NOT NULL,
  data         BYTEA       NOT NULL,
  size_bytes   INTEGER     NOT NULL,
  sha256       CHAR(64)    NOT NULL,
  uploaded_by  INTEGER     NOT NULL REFERENCES users(id),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_gate_files_order ON gate_files(order_id);

-- Shartnoma versiyasi. snapshot — xesh hisoblangan matnning o'zi (JSONB emas: JSONB kalitlar tartibini o'zgartiradi)
CREATE TABLE IF NOT EXISTS gate_versions (
  id          SERIAL PRIMARY KEY,
  order_id    INTEGER     NOT NULL REFERENCES gate_orders(id),
  version_no  INTEGER     NOT NULL,
  snapshot    TEXT        NOT NULL,
  sha256      CHAR(64)    NOT NULL,
  drawing_id  INTEGER     REFERENCES gate_files(id),
  created_by  INTEGER     NOT NULL REFERENCES users(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (order_id, version_no)
);

-- Havola: bazada token emas, faqat uning SHA-256 xeshi (utils/token.js)
CREATE TABLE IF NOT EXISTS gate_links (
  id          SERIAL PRIMARY KEY,
  order_id    INTEGER     NOT NULL REFERENCES gate_orders(id),
  version_id  INTEGER     NOT NULL REFERENCES gate_versions(id),
  nonce       VARCHAR(48) NOT NULL,
  token_hash  CHAR(64)    NOT NULL UNIQUE,
  expires_at  TIMESTAMPTZ NOT NULL,
  viewed_at   TIMESTAMPTZ,
  revoked_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- Bitta zakazda bir vaqtda faqat bitta ishlaydigan havola
CREATE UNIQUE INDEX IF NOT EXISTS uq_gate_links_active ON gate_links(order_id) WHERE revoked_at IS NULL;

-- Tasdiq dalili. UNIQUE (version_id) — ikki marta bosilsa ham bitta yozuv
CREATE TABLE IF NOT EXISTS gate_approvals (
  id             SERIAL PRIMARY KEY,
  order_id       INTEGER      NOT NULL REFERENCES gate_orders(id),
  version_id     INTEGER      NOT NULL UNIQUE REFERENCES gate_versions(id),
  link_id        INTEGER      NOT NULL REFERENCES gate_links(id),
  code           VARCHAR(12)  NOT NULL UNIQUE,
  customer_name  VARCHAR(160) NOT NULL,
  phone          VARCHAR(20)  NOT NULL,
  sha256         CHAR(64)     NOT NULL,
  ip             VARCHAR(64),
  user_agent     TEXT,
  approved_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_gate_approvals_order ON gate_approvals(order_id);

-- Versiya, tasdiq va fayllar o'zgarmas: UPDATE / DELETE / TRUNCATE bazaning o'zida rad etiladi
CREATE OR REPLACE FUNCTION gate_immutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION '% yozuvi o''zgarmas', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;
DO $$ DECLARE tbl TEXT; BEGIN
  FOREACH tbl IN ARRAY ARRAY['gate_versions','gate_approvals','gate_files'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_immutable_row ON %I', tbl);
    EXECUTE format('CREATE TRIGGER trg_immutable_row BEFORE UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION gate_immutable()', tbl);
    EXECUTE format('DROP TRIGGER IF EXISTS trg_immutable_all ON %I', tbl);
    EXECUTE format('CREATE TRIGGER trg_immutable_all BEFORE TRUNCATE ON %I FOR EACH STATEMENT EXECUTE FUNCTION gate_immutable()', tbl);
  END LOOP;
END $$;

-- Zaklat qo'shilishidan oldin to'langan buyurtmalar: to'liq to'langan hisoblanadi
UPDATE orders SET paid_amount = total WHERE payment_status = 'paid' AND paid_amount < total;
UPDATE orders o SET paid_amount = d.paid_amount FROM debts d
 WHERE d.order_id = o.id AND o.payment_status = 'debt' AND d.paid_amount > 0 AND o.paid_amount = 0;

-- =====================================================================
--  BOSHLANG'ICH MA'LUMOTLAR (faqat bo'sh jadvalga). Narxlar — KGS (сом).
--  Asosiy ustunlar rus tilida; i18n JSONB — ru / ky / uz (kirill) tarjimalari.
-- =====================================================================

INSERT INTO patterns_colors (kind, name, ral_code, hex, price_delta, sort_order, i18n) VALUES
  ('color', 'Чёрный матовый', 'RAL 9005', '#1C1C1E', 0, 1, '{"ru": {"name": "Чёрный матовый"}, "ky": {"name": "Кара күңүрт"}, "uz": {"name": "Қора мат"}}'::jsonb),
  ('color', 'Шоколад', 'RAL 8017', '#45322E', 0, 2, '{"ru": {"name": "Шоколад"}, "ky": {"name": "Шоколад"}, "uz": {"name": "Шоколад"}}'::jsonb),
  ('color', 'Бронза', 'RAL 8019', '#6B4F2A', 1700, 3, '{"ru": {"name": "Бронза"}, "ky": {"name": "Коло"}, "uz": {"name": "Бронза"}}'::jsonb),
  ('color', 'Тёмно-зелёный', 'RAL 6005', '#114232', 0, 4, '{"ru": {"name": "Тёмно-зелёный"}, "ky": {"name": "Кочкул жашыл"}, "uz": {"name": "Тўқ яшил"}}'::jsonb),
  ('color', 'Графит', 'RAL 7024', '#474A50', 0, 5, '{"ru": {"name": "Графит"}, "ky": {"name": "Графит боз"}, "uz": {"name": "Графит кулранг"}}'::jsonb),
  ('color', 'Антрацит', 'RAL 7016', '#383E42', 0, 6, '{"ru": {"name": "Антрацит"}, "ky": {"name": "Антрацит"}, "uz": {"name": "Антрацит"}}'::jsonb),
  ('color', 'Белый', 'RAL 9016', '#F1F0EA', 0, 7, '{"ru": {"name": "Белый"}, "ky": {"name": "Ак"}, "uz": {"name": "Оқ"}}'::jsonb),
  ('color', 'Золотая патина', 'Спец.', '#B08D57', 2800, 8, '{"ru": {"name": "Золотая патина"}, "ky": {"name": "Алтын патина"}, "uz": {"name": "Олтин патина"}}'::jsonb)
ON CONFLICT (kind, name) DO NOTHING;

INSERT INTO patterns_colors (kind, name, price_delta, sort_order, i18n) VALUES
  ('pattern', 'Тюльпан', 2400, 1, '{"ru": {"name": "Тюльпан"}, "ky": {"name": "Жоогазын"}, "uz": {"name": "Лола гули"}}'::jsonb),
  ('pattern', 'Виноградный лист', 2900, 2, '{"ru": {"name": "Виноградный лист"}, "ky": {"name": "Жүзүм жалбырагы"}, "uz": {"name": "Узум барги"}}'::jsonb),
  ('pattern', 'Восточная геометрия', 4100, 3, '{"ru": {"name": "Восточная геометрия"}, "ky": {"name": "Чыгыш геометриясы"}, "uz": {"name": "Шарқона геометрия"}}'::jsonb),
  ('pattern', 'Пики', 1900, 4, '{"ru": {"name": "Пики"}, "ky": {"name": "Найза учтары"}, "uz": {"name": "Найза учлари"}}'::jsonb),
  ('pattern', 'Солнечные лучи', 3500, 5, '{"ru": {"name": "Солнечные лучи"}, "ky": {"name": "Күн нуру"}, "uz": {"name": "Қуёш нури"}}'::jsonb),
  ('pattern', 'Классическая спираль', 2100, 6, '{"ru": {"name": "Классическая спираль"}, "ky": {"name": "Классикалык спираль"}, "uz": {"name": "Классик спирал"}}'::jsonb)
ON CONFLICT (kind, name) DO NOTHING;

INSERT INTO products (category, name, description, price, unit, metal_thickness_mm, profile_size, paint_type, dimensions, warranty_years, customizable, sort_order, i18n)
SELECT * FROM (VALUES
  ('gates'::product_category, 'Классические ворота «Двор»', 'Двустворчатые, с калиткой. Каркас из профиля 60×40, полностью зашиты листом.', 54000::numeric, 'set', 1.5::numeric, '60×40, 40×20', 'Порошковая покраска', '3,5 × 2,2 м', 10::smallint, TRUE, 1, '{"ru": {"name": "Классические ворота «Двор»", "description": "Двустворчатые, с калиткой. Каркас из профиля 60×40, полностью зашиты листом.", "paint_type": "Порошковая покраска"}, "ky": {"name": "Классикалык дарбаза «Короо»", "description": "Эки канаттуу, кичи эшиги менен. Каркасы 60×40 профилден, толугу менен барак менен жабылган.", "paint_type": "Порошоктук боёк"}, "uz": {"name": "Классик дарвоза «Ҳовли»", "description": "Икки табақали, калитка билан. Ички каркас 60×40 профиль, тўлиқ лист билан ёпилган.", "paint_type": "Порошок бўёқ"}}'::jsonb),
  ('gates'::product_category, 'Современные ворота «Лофт»', 'Горизонтальные ламели, скрытые петли.', 66000::numeric, 'set', 2.0::numeric, '80×40, 40×40', 'Порошковая покраска', '4,0 × 2,2 м', 10::smallint, TRUE, 2, '{"ru": {"name": "Современные ворота «Лофт»", "description": "Горизонтальные ламели, скрытые петли.", "paint_type": "Порошковая покраска"}, "ky": {"name": "Заманбап дарбаза «Лофт»", "description": "Горизонталдык ламелдер, жашыруун илмектер.", "paint_type": "Порошоктук боёк"}, "uz": {"name": "Замонавий дарвоза «Лофт»", "description": "Горизонтал жалюзи услуби, яширин ошиқ-мошиқ.", "paint_type": "Порошок бўёқ"}}'::jsonb),
  ('gates'::product_category, 'Узорные ворота «Дворец»', 'Кованые элементы ручной работы, верх в форме арки.', 99000::numeric, 'set', 2.0::numeric, '80×80, 60×40', 'Грунт + порошковая покраска', '4,0 × 2,6 м', 10::smallint, TRUE, 3, '{"ru": {"name": "Узорные ворота «Дворец»", "description": "Кованые элементы ручной работы, верх в форме арки.", "paint_type": "Грунт + порошковая покраска"}, "ky": {"name": "Оюмдуу дарбаза «Сарай»", "description": "Колго ийилген темир гүлдөр, үстү арка формасында.", "paint_type": "Грунт + порошоктук боёк"}, "uz": {"name": "Нақшли дарвоза «Сарой»", "description": "Қўлда букилган темир гуллар, юқори қисми арка шаклида.", "paint_type": "Грунт + порошок бўёқ"}}'::jsonb),
  ('gates'::product_category, 'Откатные ворота', 'Роликовый механизм, готовы к автоматике.', 115000::numeric, 'set', 2.0::numeric, '60×60, 60×40', 'Порошковая покраска', '4,5 × 2,0 м', 10::smallint, TRUE, 4, '{"ru": {"name": "Откатные ворота", "description": "Роликовый механизм, готовы к автоматике.", "paint_type": "Порошковая покраска"}, "ky": {"name": "Сүрүлмө (откат) дарбаза", "description": "Роликтүү механизм, автоматикага даяр.", "paint_type": "Порошоктук боёк"}, "uz": {"name": "Сурилма (откатной) дарвоза", "description": "Роликли механизм, автоматикага тайёр.", "paint_type": "Порошок бўёқ"}}'::jsonb),
  ('pergolas'::product_category, 'Беседка для винограда «Сад»', 'Прочный каркас для винограда, 6 стоек.', 37000::numeric, 'set', 2.0::numeric, '60×60, 40×40', 'Антикор + эмаль', '4 × 3 м', 5::smallint, TRUE, 1, '{"ru": {"name": "Беседка для винограда «Сад»", "description": "Прочный каркас для винограда, 6 стоек.", "paint_type": "Антикор + эмаль"}, "ky": {"name": "Жүзүм үчүн беседка «Бак»", "description": "Жүзүм үчүн бекем каркас, 6 мамылуу.", "paint_type": "Антикор + эмаль"}, "uz": {"name": "Узумзор сўри «Боғ»", "description": "Узум ва ток учун мустаҳкам каркас, 6 устунли.", "paint_type": "Антикор + эмал"}}'::jsonb),
  ('pergolas'::product_category, 'Закрытая беседка «Чайхана»', 'Крыша из поликарбоната, с топчаном.', 61000::numeric, 'set', 2.0::numeric, '80×80', 'Порошковая покраска', '4 × 4 м', 5::smallint, TRUE, 2, '{"ru": {"name": "Закрытая беседка «Чайхана»", "description": "Крыша из поликарбоната, с топчаном.", "paint_type": "Порошковая покраска"}, "ky": {"name": "Жабык беседка «Чайкана»", "description": "Поликарбонат жабуу, отуруучу тапчаны менен.", "paint_type": "Порошоктук боёк"}, "uz": {"name": "Ёпиқ сўри «Чойхона»", "description": "Поликарбонат том, ўтириш супаси билан.", "paint_type": "Порошок бўёқ"}}'::jsonb),
  ('stoves'::product_category, 'Садовая печь «Казан-60»', 'Под 60-литровый казан, толстый лист, с дымоходом.', 16000::numeric, 'pcs', 4.0::numeric, '—', 'Термостойкая краска (600°C)', '70 × 70 × 80 см', 3::smallint, TRUE, 1, '{"ru": {"name": "Садовая печь «Казан-60»", "description": "Под 60-литровый казан, толстый лист, с дымоходом.", "paint_type": "Термостойкая краска (600°C)"}, "ky": {"name": "Бакча меши «Казан-60»", "description": "60 литрлик казан үчүн, калың барак, мору менен.", "paint_type": "Ысыкка чыдамдуу боёк (600°C)"}, "uz": {"name": "Боғ печкаси «Қозон-60»", "description": "60 литрли қозон учун, қалин лист, мўри билан.", "paint_type": "Иссиққа чидамли бўёқ (600°C)"}}'::jsonb),
  ('stoves'::product_category, 'Комплекс тандыр-мангал', 'Мангал, место под казан и стол в одном комплекте.', 32000::numeric, 'set', 3.0::numeric, '40×40', 'Термостойкая краска (600°C)', '180 × 60 × 90 см', 3::smallint, TRUE, 2, '{"ru": {"name": "Комплекс тандыр-мангал", "description": "Мангал, место под казан и стол в одном комплекте.", "paint_type": "Термостойкая краска (600°C)"}, "ky": {"name": "Тандыр-мангал комплекси", "description": "Мангал, казан орду жана стол бир топтомдо.", "paint_type": "Ысыкка чыдамдуу боёк (600°C)"}, "uz": {"name": "Тандир-мангал комплекси", "description": "Мангал, қозон жойи ва стол битта тўпламда.", "paint_type": "Иссиққа чидамли бўёқ (600°C)"}}'::jsonb),
  ('stoves'::product_category, 'Отопительная печь «Буржуйка»', 'Для дома и мастерской, уголь/дрова.', 11500::numeric, 'pcs', 3.0::numeric, '—', 'Термостойкая краска', '50 × 40 × 70 см', 2::smallint, FALSE, 3, '{"ru": {"name": "Отопительная печь «Буржуйка»", "description": "Для дома и мастерской, уголь/дрова.", "paint_type": "Термостойкая краска"}, "ky": {"name": "Жылытуучу меш «Буржуйка»", "description": "Үй жана устакана үчүн, көмүр/отун.", "paint_type": "Ысыкка чыдамдуу боёк"}, "uz": {"name": "Иситиш печкаси «Буржуйка»", "description": "Хона ва устахона учун, кўмир/ўтин.", "paint_type": "Иссиққа чидамли бўёқ"}}'::jsonb),
  ('swings'::product_category, 'Семейные качели', '3-местные, с навесом, на цепях.', 22000::numeric, 'set', 2.0::numeric, '40×40', 'Порошковая покраска', '2,0 × 1,4 м', 5::smallint, TRUE, 1, '{"ru": {"name": "Семейные качели", "description": "3-местные, с навесом, на цепях.", "paint_type": "Порошковая покраска"}, "ky": {"name": "Үй-бүлөлүк селкинчек", "description": "3 орундуу, күнкалкалуу, чынжырга илинген.", "paint_type": "Порошоктук боёк"}, "uz": {"name": "Оилавий ҳанчалек", "description": "3 ўринли, соябонли, занжирли осма.", "paint_type": "Порошок бўёқ"}}'::jsonb),
  ('swings'::product_category, 'Детские качели', 'Безопасное сиденье, широкая опора.', 10000::numeric, 'set', 1.5::numeric, '40×20', 'Порошковая покраска', '1,8 × 1,2 м', 5::smallint, TRUE, 2, '{"ru": {"name": "Детские качели", "description": "Безопасное сиденье, широкая опора.", "paint_type": "Порошковая покраска"}, "ky": {"name": "Балдар селкинчеги", "description": "Коопсуз отургуч, кенен таяныч.", "paint_type": "Порошоктук боёк"}, "uz": {"name": "Болалар беланчаги", "description": "Хавфсиз ўриндиқ, кенг таянч.", "paint_type": "Порошок бўёқ"}}'::jsonb),
  ('ornaments'::product_category, 'Кованый цветок «Тюльпан»', 'Литой декор для ворот, перил и лестниц.', 600::numeric, 'pcs', 3.0::numeric, '—', 'Грунт', '30 × 15 см', 5::smallint, TRUE, 1, '{"ru": {"name": "Кованый цветок «Тюльпан»", "description": "Литой декор для ворот, перил и лестниц.", "paint_type": "Грунт"}, "ky": {"name": "Темир гүл «Жоогазын»", "description": "Дарбаза, тосмо жана тепкичтер үчүн куюлган жасалга.", "paint_type": "Грунт"}, "uz": {"name": "Темир гул «Лола»", "description": "Дарвоза, панжара ва зинапоялар учун қуйма безак.", "paint_type": "Грунт"}}'::jsonb),
  ('ornaments'::product_category, 'Лестничные перила', 'С узором, цена за 1 метр.', 4500::numeric, 'm', 2.0::numeric, '20×20', 'Порошковая покраска', 'h = 0,9 м', 5::smallint, TRUE, 2, '{"ru": {"name": "Лестничные перила", "description": "С узором, цена за 1 метр.", "paint_type": "Порошковая покраска"}, "ky": {"name": "Тепкич тосмосу", "description": "Оюмдуу, 1 метрдин баасы.", "paint_type": "Порошоктук боёк"}, "uz": {"name": "Зинапоя панжараси", "description": "Нақшли, 1 метр учун нарх.", "paint_type": "Порошок бўёқ"}}'::jsonb),
  ('ornaments'::product_category, 'Решётка на окно', 'Цена за 1 м², узор на выбор.', 3600::numeric, 'm2', 1.5::numeric, '12×12', 'Порошковая покраска', '—', 5::smallint, TRUE, 3, '{"ru": {"name": "Решётка на окно", "description": "Цена за 1 м², узор на выбор.", "paint_type": "Порошковая покраска"}, "ky": {"name": "Терезе торчосу", "description": "1 м² баасы, оюмду тандаса болот.", "paint_type": "Порошоктук боёк"}, "uz": {"name": "Дераза панжараси", "description": "1 м² учун нарх, нақш танлаш мумкин.", "paint_type": "Порошок бўёқ"}}'::jsonb),
  ('materials'::product_category, 'Профильная труба 40×20 (6 м)', 'Толщина стенки 1,5 мм.', 820::numeric, 'pcs', 1.5::numeric, '40×20', '—', '6 м', 0::smallint, FALSE, 1, '{"ru": {"name": "Профильная труба 40×20 (6 м)", "description": "Толщина стенки 1,5 мм.", "paint_type": "—"}, "ky": {"name": "Профилдик түтүк 40×20 (6 м)", "description": "Дубалынын калыңдыгы 1,5 мм.", "paint_type": "—"}, "uz": {"name": "Профил труба 40×20 (6 м)", "description": "Девор қалинлиги 1,5 мм.", "paint_type": "—"}}'::jsonb),
  ('materials'::product_category, 'Профильная труба 60×40 (6 м)', 'Толщина стенки 2 мм.', 1700::numeric, 'pcs', 2.0::numeric, '60×40', '—', '6 м', 0::smallint, FALSE, 2, '{"ru": {"name": "Профильная труба 60×40 (6 м)", "description": "Толщина стенки 2 мм.", "paint_type": "—"}, "ky": {"name": "Профилдик түтүк 60×40 (6 м)", "description": "Дубалынын калыңдыгы 2 мм.", "paint_type": "—"}, "uz": {"name": "Профил труба 60×40 (6 м)", "description": "Девор қалинлиги 2 мм.", "paint_type": "—"}}'::jsonb),
  ('materials'::product_category, 'Лист стальной 1,5 мм', '1,25 × 2,5 м.', 4800::numeric, 'pcs', 1.5::numeric, '—', '—', '1,25 × 2,5 м', 0::smallint, FALSE, 3, '{"ru": {"name": "Лист стальной 1,5 мм", "description": "1,25 × 2,5 м.", "paint_type": "—"}, "ky": {"name": "Темир барак 1,5 мм", "description": "1,25 × 2,5 м.", "paint_type": "—"}, "uz": {"name": "Темир лист 1,5 мм", "description": "1,25 × 2,5 м.", "paint_type": "—"}}'::jsonb),
  ('materials'::product_category, 'Электроды МР-3 (5 кг)', 'Диаметр 3 мм.', 950::numeric, 'box', NULL::numeric, '—', '—', 'Ø3 мм', 0::smallint, FALSE, 4, '{"ru": {"name": "Электроды МР-3 (5 кг)", "description": "Диаметр 3 мм.", "paint_type": "—"}, "ky": {"name": "Электрод МР-3 (5 кг)", "description": "Диаметри 3 мм.", "paint_type": "—"}, "uz": {"name": "Электрод МР-3 (5 кг)", "description": "Диаметри 3 мм.", "paint_type": "—"}}'::jsonb),
  ('materials'::product_category, 'Арматура 12 мм (11,7 м)', 'А500С.', 680::numeric, 'pcs', NULL::numeric, 'Ø12', '—', '11,7 м', 0::smallint, FALSE, 5, '{"ru": {"name": "Арматура 12 мм (11,7 м)", "description": "А500С.", "paint_type": "—"}, "ky": {"name": "Арматура 12 мм (11,7 м)", "description": "А500С.", "paint_type": "—"}, "uz": {"name": "Арматура 12 мм (11,7 м)", "description": "А500С.", "paint_type": "—"}}'::jsonb),
  ('materials'::product_category, 'Алкидная эмаль (2,7 кг)', 'Для металла, разные цвета.', 800::numeric, 'can', NULL::numeric, '—', 'Алкидная эмаль', '2,7 кг', 0::smallint, FALSE, 6, '{"ru": {"name": "Алкидная эмаль (2,7 кг)", "description": "Для металла, разные цвета.", "paint_type": "Алкидная эмаль"}, "ky": {"name": "Алкид эмаль (2,7 кг)", "description": "Металл үчүн, ар кандай түстөр.", "paint_type": "Алкид эмаль"}, "uz": {"name": "Алкид эмал (2,7 кг)", "description": "Металл учун, турли ранглар.", "paint_type": "Алкид эмал"}}'::jsonb)
) AS seed(category, name, description, price, unit, metal_thickness_mm, profile_size, paint_type, dimensions, warranty_years, customizable, sort_order, i18n)
WHERE NOT EXISTS (SELECT 1 FROM products);

INSERT INTO order_bumps (name, description, price, sort_order, i18n) VALUES
  ('Антикоррозийная грунтовка', 'Двухслойный антикор — изделие прослужит вдвое дольше.', 3100, 1, '{"ru": {"name": "Антикоррозийная грунтовка", "description": "Двухслойный антикор — изделие прослужит вдвое дольше."}, "ky": {"name": "Датка каршы атайын грунт", "description": "Эки катмарлуу антикор — буюм эки эсе узак кызмат кылат."}, "uz": {"name": "Зангга қарши махсус грунтовка", "description": "Икки қаватли антикор грунт — маҳсулот умри 2 баробар узаяди."}}'::jsonb),
  ('Замок и петли премиум', 'Немецкий замок + петли на подшипниках.', 2600, 2, '{"ru": {"name": "Замок и петли премиум", "description": "Немецкий замок + петли на подшипниках."}, "ky": {"name": "Сапаттуу кулпу жана илмектер", "description": "Германиянын кулпусу + подшипниктүү илмектер."}, "uz": {"name": "Сифатли қулф ва ошиқ-мошиқ", "description": "Германия қулфи + подшипникли ошиқ-мошиқлар."}}'::jsonb),
  ('Монтаж и бетонирование', 'Забетонируем стойки и установим на месте.', 4100, 3, '{"ru": {"name": "Монтаж и бетонирование", "description": "Забетонируем стойки и установим на месте."}, "ky": {"name": "Орнотуу жана бетондоо", "description": "Мамыларды бетондоп, ордуна орнотуп беребиз."}, "uz": {"name": "Ўрнатиш ва бетонлаш", "description": "Устунларни бетонлаб, жойида ўрнатиб берамиз."}}'::jsonb)
ON CONFLICT (name) DO NOTHING;

INSERT INTO stories (title, caption, accent, sort_order, i18n) VALUES
  ('Процесс работы', 'Сварка и сборка — живые кадры из мастерской', '#2C2C2E', 1, '{"ru": {"title": "Процесс работы", "caption": "Сварка и сборка — живые кадры из мастерской"}, "ky": {"title": "Иш процесси", "caption": "Ширетүү жана чогултуу — устаканадан түз көрүнүштөр"}, "uz": {"title": "Иш жараёни", "caption": "Пайвандлаш ва йиғиш — устахонадан жонли лавҳалар"}}'::jsonb),
  ('Установлено', 'Ворота, установленные на этой неделе', '#6B4F2A', 2, '{"ru": {"title": "Установлено", "caption": "Ворота, установленные на этой неделе"}, "ky": {"title": "Орнотулду", "caption": "Ушул жумада орнотулган дарбазалар"}, "uz": {"title": "Ўрнатилди", "caption": "Шу ҳафта ўрнатилган дарвозалар"}}'::jsonb),
  ('Новинки', 'Пришла новая партия профиля, листа и электродов', '#474A50', 3, '{"ru": {"title": "Новинки", "caption": "Пришла новая партия профиля, листа и электродов"}, "ky": {"title": "Жаңы товарлар", "caption": "Профиль, барак жана электроддордун жаңы партиясы келди"}, "uz": {"title": "Янги моллар", "caption": "Профил, лист ва электродларнинг янги партияси келди"}}'::jsonb),
  ('Акция', 'Грунтовка к воротам — скидка 50%', '#B08D57', 4, '{"ru": {"title": "Акция", "caption": "Грунтовка к воротам — скидка 50%"}, "ky": {"title": "Акция", "caption": "Дарбазага грунт — 50% арзандатуу"}, "uz": {"title": "Аксия", "caption": "Дарвоза буюртмасига грунтовка — 50% чегирма"}}'::jsonb),
  ('Узоры', 'Новая коллекция кованых цветов', '#114232', 5, '{"ru": {"title": "Узоры", "caption": "Новая коллекция кованых цветов"}, "ky": {"title": "Оюмдар", "caption": "Темир гүлдөрдүн жаңы топтому"}, "uz": {"title": "Нақшлар", "caption": "Темир гулларнинг янги тўплами"}}'::jsonb)
ON CONFLICT (title) DO NOTHING;

INSERT INTO inventory (sku, name, category, unit, quantity, min_quantity, cost_price, sale_price) VALUES
  ('PRF-4020', 'Профильная труба 40×20×1,5 (6 м)', 'Профиль', 'pcs', 120, 30, 680, 820),
  ('PRF-6040', 'Профильная труба 60×40×2 (6 м)', 'Профиль', 'pcs', 64, 20, 1420, 1700),
  ('PRF-8080', 'Профильная труба 80×80×3 (6 м)', 'Профиль', 'pcs', 12, 10, 2850, 3300),
  ('LST-15', 'Лист стальной 1,5 мм (1,25×2,5)', 'Лист', 'pcs', 25, 10, 4100, 4800),
  ('LST-20', 'Лист стальной 2 мм (1,25×2,5)', 'Лист', 'pcs', 6, 8, 5400, 6200),
  ('ELK-MR3', 'Электроды МР-3 Ø3 (5 кг)', 'Электроды', 'box', 18, 10, 760, 950),
  ('ARM-12', 'Арматура А500С Ø12 (11,7 м)', 'Арматура', 'pcs', 200, 50, 570, 680),
  ('KRS-BLK', 'Эмаль алкидная чёрная (2,7 кг)', 'Краска', 'can', 9, 12, 640, 800),
  ('GRN-GF', 'Грунт ГФ-021 (20 кг)', 'Краска', 'bucket', 7, 4, 2150, 2550),
  ('DSK-230', 'Отрезной диск 230 мм', 'Расходники', 'pcs', 45, 20, 125, 170)
ON CONFLICT (name) DO NOTHING;

-- Profil / list / armaturaga kesish o'lchamlarini "Ўлчами" maydonidan bir marta to'ldirish
-- ("6 м" -> uzunlik, "1,25 × 2,5 м" -> list). Keyin admin har bir mahsulotda o'zi o'zgartiradi.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM app_settings WHERE key = 'migration_cut_sizes') THEN
    UPDATE products SET cut_mode = 'length',
           piece_length_m = replace(substring(dimensions FROM '^\s*(\d+(?:[.,]\d+)?)\s*м\s*$'), ',', '.')::numeric
     WHERE category = 'materials' AND unit = 'pcs' AND cut_mode IS NULL
       AND dimensions ~ '^\s*0*[1-9]\d{0,2}([.,]\d+)?\s*м\s*$';
    UPDATE products SET cut_mode = 'sheet',
           piece_length_m = GREATEST(replace((regexp_match(dimensions, '(\d+(?:[.,]\d+)?)\s*[×xх*]\s*(\d+(?:[.,]\d+)?)'))[1], ',', '.')::numeric,
                                     replace((regexp_match(dimensions, '(\d+(?:[.,]\d+)?)\s*[×xх*]\s*(\d+(?:[.,]\d+)?)'))[2], ',', '.')::numeric),
           piece_width_m  = LEAST(replace((regexp_match(dimensions, '(\d+(?:[.,]\d+)?)\s*[×xх*]\s*(\d+(?:[.,]\d+)?)'))[1], ',', '.')::numeric,
                                  replace((regexp_match(dimensions, '(\d+(?:[.,]\d+)?)\s*[×xх*]\s*(\d+(?:[.,]\d+)?)'))[2], ',', '.')::numeric)
     WHERE category = 'materials' AND unit = 'pcs' AND cut_mode IS NULL
       AND dimensions ~ '^\s*[1-9]\d{0,1}([.,]\d+)?\s*[×xх*]\s*[1-9]\d{0,1}([.,]\d+)?\s*м\s*$';
    INSERT INTO app_settings (key, value) VALUES ('migration_cut_sizes', 'done');
  END IF;
END $$;
