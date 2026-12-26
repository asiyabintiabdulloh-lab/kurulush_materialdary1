'use client';

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { cutFits, cutPrice, lineTotal } from '@/lib/quantity';
import { clearKept } from '@/lib/useKept';
import type { CartItem, Catalog, Category, PaymentMethod, PaymentRequisites, Product, Shop, User } from '@/lib/types';
import type { Lang } from '@/lib/i18n';

export type Tab = 'home' | 'history' | 'catalog' | 'cart' | 'profile';

export interface Toast {
  id: number;
  text: string;
  tone: 'ok' | 'error' | 'info';
}

interface AppState {
  // --- sessiya ---
  user: User | null;
  shop: Shop;
  /** Ilova tili; langChosen=false bo'lsa — hali tanlanmagan (Telegram tilidan aniqlanadi) */
  lang: Lang;
  langChosen: boolean;
  booting: boolean;
  bootError: string | null;
  onboardedLocal: boolean;
  /** Telegramdan tashqarida va sessiya yo'q — bot orqali kirish kerak */
  needLogin: boolean;

  // --- katalog ---
  catalog: Catalog | null;
  category: Category | 'all';
  sheetProductId: number | null;

  // --- savatcha ---
  cart: CartItem[];
  bumpIds: number[];
  paymentMethod: PaymentMethod;

  // --- UI ---
  tab: Tab;
  toasts: Toast[];

  setSession: (user: User, shop: Shop) => void;
  setLang: (lang: Lang) => void;
  setUser: (user: User) => void;
  setPayments: (payments: PaymentRequisites) => void;
  signOut: () => void;
  setBootError: (msg: string | null) => void;
  setBooting: (v: boolean) => void;
  completeOnboarding: () => void;

  setCatalog: (c: Catalog) => void;
  patchProduct: (p: Product) => void;
  setCategory: (c: Category | 'all') => void;
  openProduct: (id: number | null) => void;

  addToCart: (item: Omit<CartItem, 'key'>) => void;
  setQuantity: (key: string, quantity: number) => void;
  removeFromCart: (key: string) => void;
  toggleBump: (id: number) => void;
  setPaymentMethod: (m: PaymentMethod) => void;
  clearCart: () => void;

  setTab: (t: Tab) => void;
  toast: (text: string, tone?: Toast['tone']) => void;
  dismissToast: (id: number) => void;
}

const cartKey = (i: Omit<CartItem, 'key'>) =>
  `${i.product_id}:${i.color_id ?? 0}:${[...i.pattern_ids].sort((a, b) => a - b).join('-')}:${i.cut_length_m ?? 0}x${i.cut_width_m ?? 0}`;

let toastSeq = 1;

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      user: null,
      shop: { name: 'Темир Уста', phone: '', currency: { code: 'KGS', symbol: 'сом' }, payments: {} },
      lang: 'ru',
      langChosen: false,
      booting: true,
      bootError: null,
      onboardedLocal: false,
      needLogin: false,

      catalog: null,
      category: 'all',
      sheetProductId: null,

      cart: [],
      bumpIds: [],
      paymentMethod: 'cash',

      tab: 'home',
      toasts: [],

      setSession: (user, shop) => set({ user, shop, bootError: null, needLogin: false }),
      setLang: (lang) => set({ lang, langChosen: true }),
      setUser: (user) => set({ user }),
      setPayments: (payments) => set((s) => ({ shop: { ...s.shop, payments } })),
      signOut: () => {
        clearKept();
        set({ user: null, tab: 'home', needLogin: true });
      },
      setBootError: (bootError) => set({ bootError }),
      setBooting: (booting) => set({ booting }),
      completeOnboarding: () => set({ onboardedLocal: true }),

      setCatalog: (catalog) => {
        // Katalogdan olib tashlangan mahsulotlarni savatchadan ham tozalaymiz
        // (yoki admin kesim o'lchamini o'zgartirgan va endi sig'maydigan bo'laklarni)
        const byId = new Map(catalog.products.filter((p) => p.is_active).map((p) => [p.id, p]));
        const ok = (c: CartItem) => {
          const p = byId.get(c.product_id);
          return !!p && (!c.cut_length_m || cutFits(p, c.cut_length_m, c.cut_width_m ?? null));
        };
        const bumpIds = new Set(catalog.bumps.map((b) => b.id));
        set((s) => ({
          catalog,
          cart: s.cart.filter(ok),
          bumpIds: s.bumpIds.filter((b) => bumpIds.has(b)),
        }));
      },
      patchProduct: (p) =>
        set((s) =>
          s.catalog ? { catalog: { ...s.catalog, products: s.catalog.products.map((x) => (x.id === p.id ? p : x)) } } : {}
        ),
      setCategory: (category) => set({ category }),
      openProduct: (sheetProductId) => set({ sheetProductId }),

      addToCart: (item) => {
        const key = cartKey(item);
        const existing = get().cart.find((c) => c.key === key);
        set({
          cart: existing
            ? get().cart.map((c) => (c.key === key ? { ...c, quantity: Math.min(c.quantity + item.quantity, 1000) } : c))
            : [...get().cart, { ...item, key }],
        });
      },
      setQuantity: (key, quantity) =>
        set((s) => ({
          cart:
            quantity <= 0
              ? s.cart.filter((c) => c.key !== key)
              : s.cart.map((c) => (c.key === key ? { ...c, quantity: Math.min(quantity, 1000) } : c)),
        })),
      removeFromCart: (key) => set((s) => ({ cart: s.cart.filter((c) => c.key !== key) })),
      toggleBump: (id) =>
        set((s) => ({ bumpIds: s.bumpIds.includes(id) ? s.bumpIds.filter((b) => b !== id) : [...s.bumpIds, id] })),
      setPaymentMethod: (paymentMethod) => set({ paymentMethod }),
      clearCart: () => set({ cart: [], bumpIds: [], paymentMethod: 'cash' }),

      setTab: (tab) => set({ tab }),
      toast: (text, tone = 'info') => {
        const id = toastSeq++;
        set((s) => ({ toasts: [...s.toasts.slice(-2), { id, text, tone }] }));
        setTimeout(() => get().dismissToast(id), 3200);
      },
      dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
    }),
    {
      name: 'temirchi-app',
      version: 2,
      storage: createJSONStorage(() => localStorage),
      // Savatcha, onboarding va til saqlanadi. v1 savatchasi (so'mdagi eski narxlar) tozalanadi
      partialize: (s) => ({ cart: s.cart, bumpIds: s.bumpIds, onboardedLocal: s.onboardedLocal, lang: s.lang, langChosen: s.langChosen }),
      migrate: (persisted, version) => {
        const p = (persisted || {}) as Partial<AppState>;
        if (version < 2) return { onboardedLocal: p.onboardedLocal ?? false, cart: [], bumpIds: [] } as unknown as AppState;
        return p as AppState;
      },
    }
  )
);

// ---------------- Hisoblangan qiymatlar ----------------

export interface PricedLine {
  item: CartItem;
  product: Product;
  colorName: string | null;
  colorHex: string | null;
  patternNames: string[];
  unitPrice: number;
  lineTotal: number;
}

/** Savatchadagi qatorlar narxi (yakuniy narx baribir serverda qayta hisoblanadi) */
export function priceCart(cart: CartItem[], catalog: Catalog | null): PricedLine[] {
  if (!catalog) return [];
  const products = new Map(catalog.products.map((p) => [p.id, p]));
  const colors = new Map(catalog.colors.map((c) => [c.id, c]));
  const patterns = new Map(catalog.patterns.map((p) => [p.id, p]));
  return cart.flatMap((item) => {
    const product = products.get(item.product_id);
    if (!product) return [];
    const color = item.color_id ? colors.get(item.color_id) : undefined;
    const pats = item.pattern_ids.map((id) => patterns.get(id)).filter(Boolean) as NonNullable<ReturnType<typeof patterns.get>>[];
    const base = item.cut_length_m ? cutPrice(product, item.cut_length_m, item.cut_width_m ?? null) : product.price;
    const unitPrice = unitPriceFor(product, color?.price_delta ?? 0, pats.map((p) => p.price_delta), base);
    return [
      {
        item,
        product,
        colorName: color ? color.name : null,
        colorHex: color?.hex ?? null,
        patternNames: pats.map((p) => p.name),
        unitPrice,
        lineTotal: lineTotal(unitPrice, item.quantity),
      },
    ];
  });
}

export function unitPriceFor(product: Product, colorDelta: number, patternDeltas: number[], base = product.price) {
  if (!product.customizable) return base;
  return base + colorDelta + patternDeltas.reduce((s, d) => s + d, 0);
}

export const isStaffRole = (u: User | null) => !!u && (u.role === 'staff' || u.role === 'admin');
export const isAdminRole = (u: User | null) => !!u && u.role === 'admin';
