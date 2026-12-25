'use client';

import { useMemo, useState } from 'react';
import { Eye, EyeOff, ImageIcon, Plus, Search, Trash2 } from 'lucide-react';
import clsx from 'clsx';
import { api, mediaSrc } from '@/lib/api';
import { haptic, confirmDialog } from '@/lib/telegram';
import { CATEGORIES, catLabel, money, unitLabel, UNITS } from '@/lib/format';
import { getLang, LANGS, translate, useT, type Lang } from '@/lib/i18n';
import type { Bump, Category, OptionItem, Product, Story } from '@/lib/types';
import { decimal, parseDecimal } from '@/lib/quantity';
import { useAppStore } from '@/store/useAppStore';
import { GlassModal } from '../ui/GlassModal';
import { BottomSheet } from '../ui/BottomSheet';
import { Button } from '../ui/Button';
import { Field, MoneyInput, Segmented } from '../ui/Field';
import { GalleryUploader, SingleImageUploader } from '../ui/ImageUploader';
import { ProductArt } from '../catalog/ProductArt';

/** Katalogning o'zida narxni tezkor o'zgartirish oynasi */
export function PriceEditModal({ product, onClose }: { product: Product; onClose: () => void }) {
  const t = useT();
  const patchProduct = useAppStore((s) => s.patchProduct);
  const toast = useAppStore((s) => s.toast);
  const [price, setPrice] = useState<number | ''>(product.price);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (price === '' || price === product.price) return onClose();
    setSaving(true);
    try {
      const { product: updated } = await api.patch<{ product: Product }>(`/products/${product.id}/price`, { price });
      patchProduct(updated);
      haptic.success();
      toast(t('adm.priceUpdated'), 'ok');
      onClose();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const diff = typeof price === 'number' ? price - product.price : 0;

  return (
    <GlassModal
      open
      onClose={onClose}
      title={t('adm.changePrice')}
      actions={
        <>
          <Button variant="glass" block onClick={onClose}>
            {t('btn.cancel')}
          </Button>
          <Button block loading={saving} onClick={save} disabled={price === ''}>
            {t('btn.save')}
          </Button>
        </>
      }
    >
      <div className="mb-3 text-[14px] text-graphite/70">{product.name}</div>
      <MoneyInput value={price} onChange={setPrice} autoFocus />
      {diff !== 0 && (
        <div className={clsx('tabular mt-2 text-[13px] font-medium', diff > 0 ? 'text-ok' : 'text-danger')}>
          {diff > 0 ? '+' : ''}
          {money(diff)} ({((diff / (product.price || 1)) * 100).toFixed(1)}%)
        </div>
      )}
    </GlassModal>
  );
}

type Mode = 'products' | 'colors' | 'patterns' | 'bumps' | 'stories' | 'new';

/** Admin: mahsulotlar (rasm, 3 tilda nom), rang/naqsh narxlari, takliflar, stories */
export function AdminPriceEditor() {
  const t = useT();
  const catalog = useAppStore((s) => s.catalog);
  const setCatalog = useAppStore((s) => s.setCatalog);
  const toast = useAppStore((s) => s.toast);
  const [mode, setMode] = useState<Mode>('products');
  const [q, setQ] = useState('');
  const [pricing, setPricing] = useState<Product | null>(null);
  const [editing, setEditing] = useState<Product | null>(null);

  const reload = async () => {
    const c = await api.get<NonNullable<typeof catalog>>('/catalog', { all: 1 });
    setCatalog(c);
  };

  const products = useMemo(() => {
    const needle = q.toLowerCase();
    return (catalog?.products ?? []).filter((p) => !needle || p.name.toLowerCase().includes(needle));
  }, [catalog, q]);

  const toggleActive = async (p: Product) => {
    try {
      await api.patch(`/products/${p.id}`, { is_active: !p.is_active });
      await reload();
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="no-scrollbar -mx-5 overflow-x-auto px-5">
        <Segmented<Mode>
          value={mode}
          onChange={setMode}
          size="sm"
          className="min-w-[540px]"
          options={[
            { value: 'products', label: t('adm.products') },
            { value: 'colors', label: t('adm.colors') },
            { value: 'patterns', label: t('adm.patterns') },
            { value: 'bumps', label: t('adm.bumps') },
            { value: 'stories', label: t('adm.stories') },
            { value: 'new', label: t('adm.new') },
          ]}
        />
      </div>

      {mode === 'products' && (
        <>
          <div className="glass flex items-center gap-2 rounded-2xl px-3.5">
            <Search className="h-4 w-4 text-steel" />
            <input className="h-11 flex-1 bg-transparent text-[15px] outline-none" placeholder={t('adm.search')} value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="space-y-2">
            {products.map((p) => {
              const photos = [p.image_url, ...(p.gallery || [])].filter(Boolean).length;
              return (
                <div key={p.id} className={clsx('glass flex items-center gap-3 rounded-2xl p-2.5', !p.is_active && 'opacity-55')}>
                  <button onClick={() => setEditing(p)} className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl" aria-label={t('adm.edit')}>
                    <ProductArt category={p.category} imageUrl={p.image_url} />
                  </button>
                  <button className="min-w-0 flex-1 text-left" onClick={() => setEditing(p)}>
                    <div className="truncate text-[14px] font-semibold">{p.name}</div>
                    <div className="flex items-center gap-1.5 whitespace-nowrap text-[12px] text-steel">
                      <span className="truncate">{catLabel(p.category)}</span>
                      <span className={clsx('inline-flex shrink-0 items-center gap-0.5', !photos && 'text-warn')}>
                        <ImageIcon className="h-3 w-3" /> {photos ? t('adm.photos', { n: photos }) : t('adm.noPhoto')}
                      </span>
                    </div>
                  </button>
                  <button onClick={() => setPricing(p)} className="tabular rounded-xl bg-bronze-100 px-2.5 py-1.5 text-[13px] font-bold text-bronze-700">
                    {money(p.price, false)}
                  </button>
                  <button aria-label={p.is_active ? t('adm.hide') : t('adm.show')} onClick={() => toggleActive(p)} className="p-1.5 text-steel">
                    {p.is_active ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                  </button>
                </div>
              );
            })}
          </div>
        </>
      )}

      {(mode === 'colors' || mode === 'patterns') && catalog && (
        <OptionsEditor key={mode} kind={mode === 'colors' ? 'color' : 'pattern'} items={mode === 'colors' ? catalog.colors : catalog.patterns} onChanged={reload} />
      )}

      {mode === 'bumps' && catalog && <BumpsEditor items={catalog.bumps} onChanged={reload} />}

      {mode === 'stories' && catalog && <StoriesEditor items={catalog.stories} onChanged={reload} />}

      {mode === 'new' && (
        <div className="glass rounded-3xl p-4">
          <ProductForm
            onDone={async () => {
              await reload();
              setMode('products');
            }}
          />
        </div>
      )}

      {pricing && <PriceEditModal product={pricing} onClose={() => setPricing(null)} />}

      <BottomSheet open={!!editing} onClose={() => setEditing(null)} title={t('adm.editProduct')}>
        {editing && (
          <div className="pt-3">
            <ProductForm
              key={editing.id}
              product={editing}
              onDone={async () => {
                setEditing(null);
                await reload();
              }}
            />
          </div>
        )}
      </BottomSheet>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Mahsulot formasi: yangi qo'shish va tahrirlash uchun bitta forma
// ---------------------------------------------------------------------------

type Texts = Record<Lang, { name: string; description: string }>;

function initialTexts(p?: Product): Texts {
  const cur = getLang();
  const out = {} as Texts;
  for (const { code } of LANGS) {
    const tr = p?.i18n?.[code];
    out[code] = {
      // Joriy til uchun lokalizatsiya qilingan qiymat ham to'g'ri keladi
      name: tr?.name ?? (p && code === cur ? p.name : ''),
      description: tr?.description ?? (p && code === cur ? p.description ?? '' : ''),
    };
  }
  return out;
}

function ProductForm({ product, onDone }: { product?: Product; onDone: () => Promise<void> }) {
  const t = useT();
  const toast = useAppStore((s) => s.toast);
  const [texts, setTexts] = useState<Texts>(() => initialTexts(product));
  const [lang, setLang] = useState<Lang>('ru');
  const [images, setImages] = useState({ cover: product?.image_url ?? null, gallery: product?.gallery ?? [] });
  const [f, setF] = useState({
    category: (product?.category ?? 'gates') as Category,
    unit: product?.unit ?? 'set',
    metal_thickness_mm: product?.metal_thickness_mm != null ? String(product.metal_thickness_mm) : '',
    profile_size: product?.profile_size ?? '',
    paint_type: product?.paint_type ?? translate(getLang(), 'adm.paintDefault'),
    dimensions: product?.dimensions ?? '',
    cut_mode: (product?.cut_mode ?? 'none') as 'none' | 'length' | 'sheet',
    piece_length_m: product?.piece_length_m ? decimal(product.piece_length_m) : '',
    piece_width_m: product?.piece_width_m ? decimal(product.piece_width_m) : '',
    customizable: product?.customizable ?? true,
  });
  const [price, setPrice] = useState<number | ''>(product?.price ?? '');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF((s) => ({ ...s, [k]: e.target.value }));
  const setText = (k: 'name' | 'description') => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setTexts((s) => ({ ...s, [lang]: { ...s[lang], [k]: e.target.value } }));

  const pieceL = parseDecimal(f.piece_length_m);
  const pieceW = parseDecimal(f.piece_width_m);
  const cutValid = f.cut_mode === 'none' || (!!pieceL && (f.cut_mode === 'length' || !!pieceW));
  const valid = texts.ru.name.trim().length >= 2 && price !== '' && cutValid;

  const submit = async () => {
    if (!valid) {
      setLang('ru');
      return;
    }
    setBusy(true);
    // Nom va tavsif faqat i18n orqali yuboriladi (oddiy "name" joriy interfeys tiliga yozilib qolardi)
    const i18n = Object.fromEntries(LANGS.map(({ code }) => [code, { name: texts[code].name.trim(), description: texts[code].description.trim() }]));
    const body = {
      ...f,
      price,
      i18n,
      image_url: images.cover,
      gallery: images.gallery,
      metal_thickness_mm: f.metal_thickness_mm === '' ? null : Number(f.metal_thickness_mm.replace(',', '.')),
      cut_mode: f.cut_mode === 'none' ? null : f.cut_mode,
      piece_length_m: pieceL,
      piece_width_m: pieceW,
      profile_size: f.profile_size || null,
      dimensions: f.dimensions || null,
    };
    try {
      if (product) await api.patch(`/products/${product.id}`, body);
      else await api.post('/products', body);
      haptic.success();
      toast(t(product ? 'adm.productSaved' : 'adm.productAdded'), 'ok');
      await onDone();
    } catch (e) {
      haptic.error();
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3.5">
      <Field label={t('adm.photosLabel')}>
        <GalleryUploader cover={images.cover} gallery={images.gallery} onChange={setImages} />
      </Field>

      <Field label={t('adm.category')}>
        <select className="field" value={f.category} onChange={set('category')}>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {catLabel(c)}
            </option>
          ))}
        </select>
      </Field>

      <div className="space-y-2 rounded-2xl bg-white/50 p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="text-[14px] font-semibold">{t('adm.nameDesc')}</div>
          <Segmented<Lang>
            value={lang}
            onChange={setLang}
            size="sm"
            className="w-[150px]"
            options={LANGS.map((l) => ({
              value: l.code,
              label: (
                <span className="relative">
                  {l.short}
                  {texts[l.code].name.trim() === '' && <span className="absolute -right-1.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-warn" />}
                </span>
              ),
            }))}
          />
        </div>
        <input
          className="field"
          value={texts[lang].name}
          onChange={setText('name')}
          placeholder={`${t('adm.name')} · ${LANGS.find((l) => l.code === lang)!.label}`}
          maxLength={160}
        />
        <textarea
          className="field min-h-[80px]"
          value={texts[lang].description}
          onChange={setText('description')}
          placeholder={`${t('adm.desc')} · ${LANGS.find((l) => l.code === lang)!.label}`}
          maxLength={4000}
        />
        <p className="text-[11.5px] leading-snug text-steel">{t('adm.nameDescHint')}</p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Field label={t('adm.price')}>
          <MoneyInput value={price} onChange={setPrice} />
        </Field>
        <Field label={t('adm.unit')}>
          <select className="field" value={f.unit} onChange={set('unit')}>
            {UNITS.map((u) => (
              <option key={u} value={u}>
                {unitLabel(u)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('adm.thickness')}>
          <input className="field" inputMode="decimal" value={f.metal_thickness_mm} onChange={set('metal_thickness_mm')} />
        </Field>
        <Field label={t('adm.profile')}>
          <input className="field" value={f.profile_size} onChange={set('profile_size')} placeholder="60×40" />
        </Field>
        <Field label={t('adm.size')}>
          <input className="field" value={f.dimensions} onChange={set('dimensions')} placeholder="4,0 × 2,2 м" />
        </Field>
      </div>
      <div className="space-y-2.5 rounded-2xl bg-white/50 p-3">
        <div className="text-[14px] font-semibold">{t('adm.cut')}</div>
        <Segmented<'none' | 'length' | 'sheet'>
          value={f.cut_mode}
          onChange={(cut_mode) => setF((s) => ({ ...s, cut_mode }))}
          size="sm"
          options={[
            { value: 'none', label: t('adm.cutNone') },
            { value: 'length', label: t('adm.cutLength') },
            { value: 'sheet', label: t('adm.cutSheet') },
          ]}
        />
        {f.cut_mode !== 'none' && (
          <div className="grid grid-cols-2 items-end gap-2">
            <Field label={t('adm.pieceLength')}>
              <input className="field" inputMode="decimal" value={f.piece_length_m} onChange={set('piece_length_m')} placeholder={f.cut_mode === 'sheet' ? '2,5' : '6'} />
            </Field>
            {f.cut_mode === 'sheet' && (
              <Field label={t('adm.pieceWidth')}>
                <input className="field" inputMode="decimal" value={f.piece_width_m} onChange={set('piece_width_m')} placeholder="1,25" />
              </Field>
            )}
          </div>
        )}
        <p className="text-[11.5px] leading-snug text-steel">{t('adm.cutHint')}</p>
      </div>
      <Field label={t('adm.paint')}>
        <input className="field" value={f.paint_type} onChange={set('paint_type')} />
      </Field>
      <label className="flex items-center justify-between rounded-2xl bg-white/60 px-4 py-3 text-[14px] font-medium">
        {t('adm.customizable')}
        <input type="checkbox" className="h-5 w-5 accent-graphite" checked={f.customizable} onChange={(e) => setF((s) => ({ ...s, customizable: e.target.checked }))} />
      </label>
      <Button block size="lg" loading={busy} onClick={submit} disabled={!valid}>
        {product ? t('btn.save') : t('adm.addProduct')}
      </Button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Ranglar va naqshlar
// ---------------------------------------------------------------------------

function OptionsEditor({ kind, items, onChanged }: { kind: 'color' | 'pattern'; items: OptionItem[]; onChanged: () => Promise<void> }) {
  const t = useT();
  const toast = useAppStore((s) => s.toast);
  const [name, setName] = useState('');
  const [hex, setHex] = useState('#2C2C2E');
  const [ral, setRal] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [delta, setDelta] = useState<number | ''>(0);
  const [busy, setBusy] = useState(false);
  const [photoFor, setPhotoFor] = useState<OptionItem | null>(null);

  const add = async () => {
    if (name.trim().length < 2) return;
    setBusy(true);
    try {
      await api.post('/options', {
        kind,
        name: name.trim(),
        hex: kind === 'color' ? hex : undefined,
        ral_code: ral || undefined,
        image_url: kind === 'pattern' ? image : undefined,
        price_delta: delta || 0,
      });
      setName('');
      setRal('');
      setImage(null);
      setDelta(0);
      await onChanged();
      toast(t('adm.added'), 'ok');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const patch = async (o: OptionItem, body: Record<string, unknown>) => {
    try {
      await api.patch(`/options/${o.id}`, body);
      await onChanged();
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };

  const updateDelta = (o: OptionItem) => {
    const raw = window.prompt(t('adm.deltaPrompt', { name: o.name }), String(o.price_delta));
    if (raw !== null) patch(o, { price_delta: Number(raw.replace(/\D/g, '')) });
  };

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        {items.map((o) => (
          <div key={o.id} className="glass flex items-center gap-3 rounded-2xl p-3">
            {kind === 'color' ? (
              <span className="h-8 w-8 rounded-full ring-1 ring-black/10" style={{ background: o.hex ?? '#888' }} />
            ) : (
              <button
                onClick={() => setPhotoFor(o)}
                aria-label={t('adm.patternPhoto')}
                className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-graphite/[0.06] text-steel"
              >
                {o.image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={mediaSrc(o.image_url)!} alt="" className="h-full w-full object-cover" />
                ) : (
                  <ImageIcon className="h-4 w-4" />
                )}
              </button>
            )}
            <div className="min-w-0 flex-1">
              <div className="truncate text-[14px] font-semibold">{o.name}</div>
              {o.ral_code && <div className="text-[12px] text-steel">{o.ral_code}</div>}
            </div>
            <button onClick={() => updateDelta(o)} className="tabular rounded-xl bg-bronze-100 px-2.5 py-1.5 text-[13px] font-bold text-bronze-700">
              +{money(o.price_delta, false)}
            </button>
            <button aria-label={t('adm.hide')} onClick={() => patch(o, { is_active: false })} className="p-1.5 text-steel">
              <EyeOff className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
      <div className="glass space-y-2.5 rounded-3xl p-4">
        <div className="text-[14px] font-semibold">{kind === 'color' ? t('adm.newColor') : t('adm.newPattern')}</div>
        {kind === 'pattern' && <SingleImageUploader value={image} onChange={setImage} aspect="aspect-[2/1]" />}
        <input className="field" placeholder={t('adm.name')} value={name} onChange={(e) => setName(e.target.value)} />
        {kind === 'color' && (
          <div className="flex gap-2">
            <input type="color" value={hex} onChange={(e) => setHex(e.target.value)} className="h-12 w-14 shrink-0 cursor-pointer rounded-2xl border border-black/10 bg-white" />
            <input className="field" placeholder={t('adm.ralPh')} value={ral} onChange={(e) => setRal(e.target.value)} />
          </div>
        )}
        <Field label={t('adm.extra')}>
          <MoneyInput value={delta} onChange={setDelta} />
        </Field>
        <Button block loading={busy} onClick={add} disabled={name.trim().length < 2}>
          {t('btn.add')}
        </Button>
      </div>

      <GlassModal
        open={!!photoFor}
        onClose={() => setPhotoFor(null)}
        title={photoFor?.name}
        actions={
          <Button block variant="glass" onClick={() => setPhotoFor(null)}>
            {t('btn.close')}
          </Button>
        }
      >
        {photoFor && (
          <SingleImageUploader
            value={photoFor.image_url}
            aspect="aspect-[2/1]"
            onChange={async (url) => {
              await patch(photoFor, { image_url: url });
              setPhotoFor((p) => (p ? { ...p, image_url: url } : p));
            }}
          />
        )}
      </GlassModal>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Kassa oldi takliflari
// ---------------------------------------------------------------------------

function BumpsEditor({ items, onChanged }: { items: Bump[]; onChanged: () => Promise<void> }) {
  const t = useT();
  const toast = useAppStore((s) => s.toast);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [price, setPrice] = useState<number | ''>('');
  const [busy, setBusy] = useState(false);

  const add = async () => {
    setBusy(true);
    try {
      await api.post('/bumps', { name, description: desc || undefined, price });
      setName('');
      setDesc('');
      setPrice('');
      await onChanged();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const patch = async (b: Bump, body: Partial<Bump>) => {
    try {
      await api.patch(`/bumps/${b.id}`, body);
      await onChanged();
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };

  return (
    <div className="space-y-3">
      {items.map((b) => (
        <div key={b.id} className="glass flex items-center gap-3 rounded-2xl p-3">
          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-semibold leading-tight">{b.name}</div>
          </div>
          <button
            onClick={() => {
              const raw = window.prompt(t('adm.pricePrompt'), String(b.price));
              if (raw !== null) patch(b, { price: Number(raw.replace(/\D/g, '')) });
            }}
            className="tabular rounded-xl bg-bronze-100 px-2.5 py-1.5 text-[13px] font-bold text-bronze-700"
          >
            {money(b.price, false)}
          </button>
          <button aria-label={t('adm.hide')} onClick={() => patch(b, { is_active: false })} className="p-1.5 text-steel">
            <EyeOff className="h-4 w-4" />
          </button>
        </div>
      ))}
      <div className="glass space-y-2.5 rounded-3xl p-4">
        <div className="text-[14px] font-semibold">{t('adm.newBump')}</div>
        <input className="field" placeholder={t('adm.name')} value={name} onChange={(e) => setName(e.target.value)} />
        <input className="field" placeholder={t('adm.shortDesc')} value={desc} onChange={(e) => setDesc(e.target.value)} />
        <MoneyInput value={price} onChange={setPrice} placeholder={t('adm.price')} />
        <Button block loading={busy} onClick={add} disabled={name.trim().length < 2 || price === ''}>
          {t('btn.add')}
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Stories: bosh sahifadagi doiralar (haqiqiy ish rasmlari)
// ---------------------------------------------------------------------------

function StoriesEditor({ items, onChanged }: { items: Story[]; onChanged: () => Promise<void> }) {
  const t = useT();
  const toast = useAppStore((s) => s.toast);
  const [titles, setTitles] = useState<Record<Lang, string>>({ ru: '', ky: '', uz: '' });
  const [lang, setLang] = useState<Lang>('ru');
  const [image, setImage] = useState<string | null>(null);
  const [accent, setAccent] = useState('#8E8E93');
  const [busy, setBusy] = useState(false);

  const valid = titles.ru.trim().length >= 2 && !!image;

  const add = async () => {
    if (!valid) return;
    setBusy(true);
    try {
      const i18n = Object.fromEntries(LANGS.map(({ code }) => [code, { title: titles[code].trim() }]));
      await api.post('/stories', { i18n, media_url: image, media_type: 'image', accent });
      haptic.success();
      setTitles({ ru: '', ky: '', uz: '' });
      setImage(null);
      await onChanged();
      toast(t('adm.added'), 'ok');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (s: Story) => {
    if (!(await confirmDialog(t('adm.confirmDeleteStory', { name: s.title })))) return;
    try {
      await api.del(`/stories/${s.id}`);
      await onChanged();
      toast(t('adm.deleted'), 'ok');
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2">
        {items.map((s) => (
          <div key={s.id} className="relative aspect-[3/4] overflow-hidden rounded-2xl" style={{ background: s.accent }}>
            {s.media_url && s.media_type === 'image' && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={mediaSrc(s.media_url)!} alt="" className="absolute inset-0 h-full w-full object-cover" />
            )}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-2 pt-6 text-[11.5px] font-semibold leading-tight text-white">
              {s.title}
            </div>
            <button
              aria-label={t('btn.delete')}
              onClick={() => remove(s)}
              className="glass absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full text-danger"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>

      <div className="glass space-y-2.5 rounded-3xl p-4">
        <div className="text-[14px] font-semibold">{t('adm.newStory')}</div>
        <Field label={t('adm.storyPhoto')}>
          <SingleImageUploader value={image} onChange={setImage} aspect="aspect-[3/4] max-w-[180px]" />
        </Field>
        <div className="flex items-center gap-2">
          <input
            className="field flex-1"
            placeholder={`${t('adm.storyTitle')} · ${LANGS.find((l) => l.code === lang)!.short}`}
            value={titles[lang]}
            maxLength={96}
            onChange={(e) => setTitles((s) => ({ ...s, [lang]: e.target.value }))}
          />
          <Segmented<Lang> value={lang} onChange={setLang} size="sm" className="w-[140px]" options={LANGS.map((l) => ({ value: l.code, label: l.short }))} />
        </div>
        <label className="flex items-center justify-between rounded-2xl bg-white/60 px-4 py-2.5 text-[14px] font-medium">
          {t('adm.accent')}
          <input type="color" value={accent} onChange={(e) => setAccent(e.target.value)} className="h-8 w-12 cursor-pointer rounded-lg border border-black/10 bg-white" />
        </label>
        <Button block loading={busy} onClick={add} disabled={!valid} icon={<Plus className="h-4 w-4" />}>
          {t('btn.add')}
        </Button>
      </div>
    </div>
  );
}
