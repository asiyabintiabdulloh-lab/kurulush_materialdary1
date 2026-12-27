'use strict';

/**
 * A4 PDF, 2 xil:
 *   customer — shartnoma nusxasi (narx, shartlar, imzolar yoki masofadan tasdiq)
 *   workshop — yasovchi usta varaqasi: narx, zaklad va qoldiq chizuvchi funksiyaga umuman uzatilmaydi
 */

const path = require('path');
const config = require('../config/default');
const { STRINGS, money, meters, fill } = require('./gateContract');
const { formatDate } = require('../utils/time');

const FONT = path.join(__dirname, '../assets/fonts/DejaVuSansCondensed.ttf');
const BOLD = path.join(__dirname, '../assets/fonts/DejaVuSansCondensed-Bold.ttf');
const SIZE = 10; // eng kichik shrift
const M = 34;
const W = 595.28 - M * 2;
const BOTTOM = 841.89 - M;
const GREY = '#555555';

// Shriftda emoji yo'q — o'rniga bo'sh kvadrat chiqmasin
const EMOJI = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\u200d\ufe0f\r]/gu;
const clean = (s) => String(s ?? '').replace(EMOJI, '').trim();
const phone = (d) => (d ? `+${d}` : '');
const dateTime = (d) =>
  new Intl.DateTimeFormat('ru-RU', {
    timeZone: config.timezone, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(new Date(d));

const sizeLabel = (c, L) => (c.height_cm && c.width_cm ? `${meters(c.height_cm)} × ${meters(c.width_cm)} ${L.pdf.m}` : '');
const wicketLabel = (c, L) => [L.side[c.wicket_side], c.wicket_width_cm && `${meters(c.wicket_width_cm)} ${L.pdf.m}`].filter(Boolean).join(', ');

const WORKSHOP_FIELDS = [
  'lang', 'order_id', 'version_no', 'created_at', 'shop', 'gate_type', 'height_cm', 'width_cm', 'wicket_side', 'wicket_width_cm',
  'color', 'note', 'accepted_date', 'ready_date', 'receiver_name', 'receiver_phone', 'receiver_relation',
];
/** Ishlab chiqarish varaqasiga faqat shu maydonlar o'tadi (pul maydonlari yo'q) */
const workshopView = (c) => Object.fromEntries(WORKSHOP_FIELDS.map((k) => [k, c[k]]));

// pdfkit'ning fontkit moduli faqat ESM: Vercel'da require() butun API ni yiqitadi, import() esa ishlaydi
const loadPdfkit = () => import('pdfkit').then((m) => m.default);

function draw(PDFDocument, kind, { contract: c, drawing, approval, craftsman }, imgH) {
  const L = STRINGS[c.lang];
  const T = L.pdf;
  const title = fill(kind === 'customer' ? T.contract : T.workshop, { id: c.order_id });
  const doc = new PDFDocument({ size: 'A4', margin: M, bufferPages: true, font: FONT, info: { Title: title } });
  doc.registerFont('r', FONT).registerFont('b', BOLD);
  let y = M;

  const height = (s, w, f = 'r', sz = SIZE) => doc.font(f).fontSize(sz).heightOfString(s || ' ', { width: w });
  const text = (s, x, at, w, { f = 'r', sz = SIZE, color = '#000', align = 'left' } = {}) => {
    doc.font(f).fontSize(sz).fillColor(color).text(s, x, at, { width: w, align });
    return doc.y;
  };
  const room = (h) => {
    if (y + h <= BOTTOM) return;
    doc.addPage();
    y = M;
  };
  /** To'liq kenglikdagi matn; uzuni keyingi sahifaga pdfkit'ning o'zi bilan o'tadi */
  const paragraph = (s, opts) => {
    room(16);
    y = text(s, M, y, W, opts);
  };
  /** "Yorliq  qiymat" qatorlari; tugagan joyini (y) qaytaradi */
  const rows = (list, x, at, w, labelW, sz = SIZE) => {
    let end = at;
    for (const [label, raw] of list) {
      const value = clean(raw);
      if (!value) continue;
      text(label, x, end, labelW - 6, { color: GREY });
      text(value, x + labelW, end, w - labelW, { f: 'b', sz });
      end += Math.max(height(label, labelW - 6), height(value, w - labelW, 'b', sz)) + 3;
    }
    return end;
  };
  const image = (w, h) => {
    doc.rect(M, y, w, h).lineWidth(0.7).strokeColor('#999').stroke();
    let ok = false;
    if (drawing) {
      try {
        doc.image(drawing, M + 3, y + 3, { fit: [w - 6, h - 6], align: 'center', valign: 'center' });
        ok = true;
      } catch (err) {
        console.warn('[pdf] eskiz ochilmadi:', err.message);
      }
    }
    if (!ok) text(T.no_drawing, M, y + h / 2 - 6, w, { align: 'center', color: GREY });
  };

  // ---- Sarlavha
  const half = W * 0.42;
  let left = text(clean(c.shop.name), M, y, half, { f: 'b', sz: 13 });
  if (c.shop.phone) left = text(`+${String(c.shop.phone).replace(/^\+/, '')}`, M, left, half, { color: GREY });
  const under = text(title, M + half, y, W - half, { f: 'b', sz: 13, align: 'right' });
  const stamp = [dateTime(c.created_at), c.version_no ? fill(T.version, { n: c.version_no }) : T.draft].join(' · ');
  y = Math.max(left, text(stamp, M + half, under, W - half, { color: GREY, align: 'right' })) + 4;
  doc.moveTo(M, y).lineTo(M + W, y).lineWidth(1.2).strokeColor('#000').stroke();
  y += 7;

  const receiver = [c.receiver_name, c.receiver_relation && `(${c.receiver_relation})`, phone(c.receiver_phone)].filter(Boolean).join(' ');

  if (kind === 'workshop') {
    image(W, imgH);
    y = rows(
      [
        [T.size, sizeLabel(c, L)],
        [T.wicket, wicketLabel(c, L)],
        [T.gate_type, c.gate_type],
        [T.color, c.color],
        [T.accepted, formatDate(c.accepted_date)],
        [T.ready, formatDate(c.ready_date)],
        [T.craftsman, craftsman],
        [T.receiver, receiver],
      ],
      M, y + imgH + 8, W, 150, 13
    );
    if (c.note) {
      paragraph(T.note, { color: GREY });
      paragraph(clean(c.note), { sz: 11 });
    }
    return doc;
  }

  // ---- Chapda rasm, o'ngda narx va o'lchamlar
  const imgW = W * 0.5;
  image(imgW, imgH);
  const x2 = M + imgW + 12;
  const w2 = W - imgW - 12;
  let right = text(T.price, x2, y, w2, { color: GREY });
  right = text(money(c.price || 0, c.currency, c.lang), x2, right, w2, { f: 'b', sz: 19 }) + 3;
  right = rows([[T.deposit, money(c.deposit, c.currency, c.lang)], [T.rest, money(c.rest, c.currency, c.lang)]], x2, right, w2, 100, 11) + 3;
  right = rows(
    [
      [T.gate_type, c.gate_type],
      [T.size, sizeLabel(c, L)],
      [T.wicket, wicketLabel(c, L)],
      [T.color, c.color],
      [T.accepted, formatDate(c.accepted_date)],
      [T.ready, formatDate(c.ready_date)],
    ],
    x2, right, w2, 100
  );
  y = Math.max(y + imgH, right) + 7;

  y = rows(
    [
      [T.customer, c.customer_name],
      ['WhatsApp', phone(c.whatsapp)],
      [T.phone, phone(c.phone)],
      [T.address, c.address],
      [T.master, [c.master_name, phone(c.master_phone)].filter(Boolean).join(' ')],
      [T.receiver, receiver],
    ],
    M, y, W, 150
  ) + 2;

  if (c.note) {
    paragraph(T.note, { color: GREY });
    paragraph(clean(c.note));
    y += 5;
  }

  paragraph(T.terms, { f: 'b' });
  c.clauses.forEach((s, i) => {
    paragraph(`${i + 1}. ${clean(s)}`);
    y += 1.5;
  });
  y += 6;

  // ---- Imzolar
  const signLine = (label, name, extra) => {
    const w = 250;
    const head = `${label}: ${clean(name)}`;
    room(height(head, w, 'b') + (extra ? height(extra, w) : 0) + 32);
    let end = text(head, M, y, w, { f: 'b' });
    if (extra) end = text(extra, M, end, w);
    const at = Math.max(end, y + 16);
    const segment = (x, len, caption) => {
      doc.moveTo(x, at).lineTo(x + len, at).lineWidth(0.7).strokeColor('#000').stroke();
      text(caption, x, at + 1, len, { color: GREY, align: 'center' });
    };
    segment(M + w + 12, 150, T.sign);
    segment(M + w + 174, W - w - 174, T.date);
    y = at + 18;
  };
  signLine(T.master, c.master_name);
  if (approval) {
    const s = `${T.customer}. ${fill(T.remote, {
      name: clean(approval.customer_name), phone: phone(approval.phone), date: dateTime(approval.approved_at), code: approval.code,
    })}`;
    const h = height(s, W - 14, 'b') + 10;
    room(h + 8);
    doc.rect(M, y, W, h).lineWidth(1).strokeColor('#1f7a3f').stroke();
    text(s, M + 7, y + 5, W - 14, { f: 'b' });
    y += h + 8;
  } else {
    signLine(T.customer, c.customer_name);
  }
  signLine(T.receiver, c.receiver_name, T.received);
  return doc;
}

/** Bitta sahifaga sig'guncha rasmni kichraytiradi; shrift esa 10pt dan kichraymaydi */
async function renderPdf(kind, { contract, drawing, approval, craftsman }) {
  const args = kind === 'workshop' ? { contract: workshopView(contract), drawing, craftsman } : { contract, drawing, approval };
  const PDFDocument = await loadPdfkit();
  let doc;
  for (const h of kind === 'workshop' ? [430, 360, 290, 220] : [235, 195, 155]) {
    doc = draw(PDFDocument, kind, args, h);
    if (doc.bufferedPageRange().count === 1) break;
  }
  return new Promise((resolve, reject) => {
    const chunks = [];
    doc.on('data', (d) => chunks.push(d));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.end();
  });
}

module.exports = { renderPdf };
