export type Role = 'client' | 'staff' | 'admin';

export interface User {
  id: number;
  telegram_id: number;
  first_name: string | null;
  last_name: string | null;
  username: string | null;
  phone: string | null;
  photo_url: string | null;
  role: Role;
  lang: 'ru' | 'ky' | 'uz' | null;
  language_code?: string | null;
  is_active: boolean;
  onboarded: boolean;
  last_seen_at: string;
  created_at: string;
}

export type Category = 'gates' | 'pergolas' | 'stoves' | 'swings' | 'ornaments' | 'materials';

/** Bazadagi tarjimalar: {"ru":{"name":..}, "ky":{..}, "uz":{..}} */
export type I18nMap = Partial<Record<'ru' | 'ky' | 'uz', Record<string, string>>>;

export interface Product {
  id: number;
  category: Category;
  name: string;
  description: string | null;
  price: number;
  unit: string;
  image_url: string | null;
  gallery: string[];
  video_url: string | null;
  metal_thickness_mm: number | null;
  profile_size: string | null;
  paint_type: string | null;
  dimensions: string | null;
  /** Kesib sotish: uzunlik bo'yicha (profil) yoki list; null — faqat butun */
  cut_mode: 'length' | 'sheet' | null;
  piece_length_m: number | null;
  piece_width_m: number | null;
  customizable: boolean;
  is_active: boolean;
  sort_order: number;
  i18n: I18nMap;
}

export interface OptionItem {
  id: number;
  kind: 'color' | 'pattern';
  name: string;
  ral_code: string | null;
  hex: string | null;
  image_url: string | null;
  price_delta: number;
  is_active: boolean;
  i18n?: I18nMap;
}

export interface Bump {
  id: number;
  name: string;
  description: string | null;
  price: number;
  is_active: boolean;
  i18n?: I18nMap;
}

export interface Story {
  id: number;
  title: string;
  caption: string | null;
  media_url: string | null;
  media_type: 'image' | 'video';
  accent: string;
  i18n?: I18nMap;
}

export interface Catalog {
  products: Product[];
  colors: OptionItem[];
  patterns: OptionItem[];
  bumps: Bump[];
  stories: Story[];
}

export interface CartItem {
  key: string;
  product_id: number;
  quantity: number;
  color_id: number | null;
  pattern_ids: number[];
  /** Bitta bo'lakning kesim o'lchami (metr); bo'lmasa — butun */
  cut_length_m?: number | null;
  cut_width_m?: number | null;
}

/** Qirg'iziston: naqd, bank kartasi (Элкарт/Visa/Mastercard), MBank, О!Деньги, nasiya */
export type PaymentMethod = 'cash' | 'card' | 'mbank' | 'odengi' | 'debt';

/** Admin kiritadigan to'lov rekvizitlari (Boshqaruv → To'lov) */
export interface PaymentSettings {
  mbank_phone: string;
  mbank_holder: string;
  /** MBank QR rasmi: "/api/media/12" yoki '' */
  mbank_qr: string;
  odengi_phone: string;
  card_number: string;
  card_holder: string;
  card_bank: string;
}

/** Do'kon rekvizitlari — faqat sozlanganlari keladi */
export interface PaymentRequisites {
  mbank?: TransferTarget;
  odengi?: TransferTarget;
  /** Karta: karta raqami va/yoki MBank QR, telefon raqami */
  card?: TransferTarget;
}

/** Pul o'tkaziladigan manzil */
export interface TransferTarget {
  phone?: string | null;
  /** Telefon egasi, agar karta egasidan alohida bo'lsa */
  phone_holder?: string | null;
  number?: string | null;
  holder?: string | null;
  bank?: string | null;
  qr?: string | null;
}

/** Buyurtmadan keyin mijozga ko'rsatiladigan to'lov ma'lumoti */
export interface PaymentInfo extends TransferTarget {
  method: 'card' | 'mbank' | 'odengi';
  amount: number;
  currency: string;
  reference: string;
  /** amount — zaklat (umumiy summaning bir qismi) */
  is_deposit?: boolean;
}

export interface Shop {
  name: string;
  phone: string;
  currency: { code: string; symbol: string };
  payments: PaymentRequisites;
}

export type OrderStatus = 'new' | 'confirmed' | 'measuring' | 'in_production' | 'installing' | 'completed' | 'cancelled';

export interface OrderItemRow {
  product_name: string;
  quantity: number;
  color_name: string | null;
  pattern_names: string[];
  line_total: number;
  unit?: string | null;
  cut_length_m?: number | null;
  cut_width_m?: number | null;
}

export interface Order {
  id: number;
  user_id: number | null;
  customer_name: string;
  customer_phone: string;
  address: string | null;
  note: string | null;
  status: OrderStatus;
  payment_method: PaymentMethod;
  payment_status: 'unpaid' | 'pending' | 'paid' | 'debt';
  subtotal: number;
  bumps_total: number;
  total: number;
  /** Kelishilgan (mijoz yozgan) zaklat */
  deposit: number;
  /** Haqiqatda olingan pul. Ostatok = total − paid_amount */
  paid_amount: number;
  debt_due_date: string | null;
  lang?: string | null;
  created_at: string;
  items: OrderItemRow[];
  bumps: { name: string; price: number }[];
}

export type ServiceType = 'welding' | 'cutting' | 'repair' | 'fabrication' | 'shop_sale' | 'other';

export interface ServiceLog {
  id: number;
  staff_id: number;
  staff_name: string | null;
  service_type: ServiceType;
  description: string;
  amount: number;
  payment_method: PaymentMethod;
  customer_name: string | null;
  created_at: string;
}

export interface Totals {
  income: number;
  expense: number;
  profit: number;
  count?: number;
}

export interface FinanceReport {
  period: 'day' | 'month' | 'year';
  anchor: string;
  totals: Totals;
  previous: Totals;
  series: { bucket: string; income: number; expense: number; profit: number }[];
  byCategory: { type: 'income' | 'expense'; category: string; amount: number; count: number }[];
}

export interface Transaction {
  id: number;
  type: 'income' | 'expense';
  category: string;
  amount: number;
  description: string | null;
  ref_type: string | null;
  user_name: string | null;
  occurred_at: string;
}

export interface InventoryItem {
  id: number;
  sku: string | null;
  name: string;
  category: string;
  unit: string;
  quantity: number;
  min_quantity: number;
  cost_price: number;
  sale_price: number;
  is_low: boolean;
  stock_value: number;
}

export interface InventorySummary {
  items: number;
  low_count: number;
  stock_value: number;
  retail_value: number;
}

export interface Debt {
  id: number;
  customer_name: string;
  whatsapp_phone: string;
  amount: number;
  paid_amount: number;
  remaining: number;
  due_date: string;
  days_left: number;
  description: string | null;
  status: 'open' | 'paid' | 'cancelled';
  reminders_enabled: boolean;
  lang: 'ru' | 'ky' | 'uz';
  last_reminder_at: string | null;
  reminders_sent: number;
  created_at: string;
}

export interface DebtSummary {
  open_count: number;
  total_remaining: number;
  overdue_count: number;
  overdue_amount: number;
  due_soon_count: number;
}
