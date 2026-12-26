'use strict';

const express = require('express');
const { authenticate, requireStaff, requireAdmin } = require('../middlewares/auth.middleware');
const { asyncHandler: h } = require('../utils/http');

const start = require('../controllers/startController');
const catalog = require('../controllers/catalogController');
const orders = require('../controllers/orderController');
const finance = require('../controllers/financeController');
const inventory = require('../controllers/inventoryController');
const debts = require('../controllers/debtController');
const users = require('../controllers/userController');
const media = require('../controllers/mediaController');
const print = require('../controllers/printController');
const settings = require('../controllers/settingsController');
const auth = require('../controllers/authController');
const gate = require('../controllers/gateController');
const approval = require('../controllers/approvalController');
const { rateLimit } = require('../middlewares/rateLimit.middleware');
const Media = require('../models/Media');

const router = express.Router();

router.get('/health', (_req, res) => res.json({ ok: true, time: new Date().toISOString() }));

// Rasmlar ochiq beriladi (<img src> Telegram initData sarlavhasini yubora olmaydi)
router.get('/media/:id', h(media.serve));

// A4 buyurtma varag'i — tashqi brauzerda ochiladi, kirish imzolangan vaqtinchalik havola orqali (?t=)
router.get('/print/orders/:id', h(print.orderSheet));

// Darvoza zakazining A4 PDF nusxalari (xuddi shunday imzolangan havola)
router.get('/print/gate/:id/:kind', h(gate.printPdf));

// Mijozning masofadan tasdiqlashi — loginsiz, faqat havoladagi token bilan
router.use('/approve', approval.privateHeaders, rateLimit({ max: 60 }));
router.get('/approve/:token', h(approval.show));
router.post('/approve/:token/viewed', h(approval.viewed));
router.post('/approve/:token/confirm', h(approval.confirm));
router.get('/approve/:token/drawing', h(approval.drawing));
router.get('/approve/:token/pdf', h(approval.pdf));

// Telefon ekranidagi ilova (PWA): bot orqali kirish
router.post('/auth/request', h(auth.requestLogin));
router.post('/auth/claim', h(auth.claimLogin));

// Quyidagi barcha yo'llar Telegram initData yoki PWA sessiyasi orqali avtorizatsiya talab qiladi
router.use(h(authenticate));
router.post('/auth/logout', h(auth.logout));

// ---------------- Profil ----------------
router.get('/me', h(start.me));
router.patch('/me', h(start.updateMe));
router.post('/me/onboarded', h(start.markOnboarded));

// ---------------- Katalog (hamma uchun) ----------------
router.get('/catalog', h(catalog.getCatalog));
router.get('/products', h(catalog.listProducts));
router.get('/products/:id', h(catalog.getProduct));

// Katalog boshqaruvi (admin)
router.post('/products', requireAdmin, h(catalog.createProduct));
router.patch('/products/:id', requireAdmin, h(catalog.updateProduct));
router.patch('/products/:id/price', requireAdmin, h(catalog.updatePrice));
router.delete('/products/:id', requireAdmin, h(catalog.deleteProduct));
router.post('/options', requireAdmin, h(catalog.createOption));
router.patch('/options/:id', requireAdmin, h(catalog.updateOption));
router.post('/bumps', requireAdmin, h(catalog.createBump));
router.patch('/bumps/:id', requireAdmin, h(catalog.updateBump));
router.post('/stories', requireAdmin, h(catalog.createStory));
router.patch('/stories/:id', requireAdmin, h(catalog.updateStory));
router.delete('/stories/:id', requireAdmin, h(catalog.deleteStory));

// Rasm yuklash (admin): xom baytlar, 4 MB gacha
router.post(
  '/media',
  requireAdmin,
  express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: Media.MAX_BYTES }),
  h(media.upload)
);
router.delete('/media/:id', requireAdmin, h(media.remove));

// ---------------- Buyurtmalar ----------------
router.post('/orders', h(orders.createOrder));
router.get('/orders/my', h(orders.myOrders));
router.get('/orders', requireStaff, h(orders.listOrders));
router.get('/orders/:id', h(orders.getOrder));
router.patch('/orders/:id/status', requireStaff, h(orders.updateStatus));
router.patch('/orders/:id/total', requireStaff, h(orders.setTotal));
router.post('/orders/:id/payments', requireStaff, h(orders.addPayment));
router.post('/orders/:id/paid', requireStaff, h(orders.markPaid));
router.post('/orders/:id/print-link', requireStaff, h(print.createLink));

// ---------------- Darvoza zakazlari (usta faqat o'zinikini, admin hammasini ko'radi) ----------------
const rawFile = express.raw({ type: () => true, limit: Media.MAX_BYTES });
router.get('/gate-orders', requireStaff, h(gate.list));
router.get('/gate-orders/meta', requireStaff, h(gate.formMeta));
router.get('/gate-orders/unseen', requireStaff, h(gate.unseen));
router.post('/gate-orders', requireStaff, h(gate.create));
router.get('/gate-orders/:id', requireStaff, h(gate.get));
router.patch('/gate-orders/:id', requireStaff, h(gate.update));
router.post('/gate-orders/:id/send', requireStaff, h(gate.send));
router.post('/gate-orders/:id/revoke', requireStaff, h(gate.revokeLink));
router.post('/gate-orders/:id/cancel', requireStaff, h(gate.cancel));
router.post('/gate-orders/:id/print-link', requireStaff, h(gate.printLink));
router.post('/gate-orders/:id/files', requireStaff, rawFile, h(gate.uploadProof));
router.post('/gate-files', requireStaff, rawFile, h(gate.uploadDrawing));
router.get('/gate-files/:id', requireStaff, h(gate.serveFile));
router.post('/gate-craftsmen', requireStaff, h(gate.addCraftsman));
router.delete('/gate-craftsmen/:id', requireStaff, h(gate.removeCraftsman));

// ---------------- Tezkor xizmat kiritish (ishchi + admin) ----------------
router.post('/services', requireStaff, h(finance.logService));
router.get('/services', requireStaff, h(finance.listServices));
router.delete('/services/:id', requireStaff, h(finance.deleteService));

// ---------------- Moliya (admin) ----------------
router.get('/finance/dashboard', requireAdmin, h(finance.dashboard));
router.get('/finance/report', requireAdmin, h(finance.report));
router.get('/finance/transactions', requireAdmin, h(finance.listTransactions));
router.post('/finance/transactions', requireAdmin, h(finance.createTransaction));
router.delete('/finance/transactions/:id', requireAdmin, h(finance.deleteTransaction));

// ---------------- Ombor (ishchi ko'radi va harakat kiritadi, admin boshqaradi) ----------------
router.get('/inventory', requireStaff, h(inventory.list));
router.get('/inventory/low', requireStaff, h(inventory.lowStock));
router.post('/inventory', requireAdmin, h(inventory.create));
router.patch('/inventory/:id', requireAdmin, h(inventory.update));
router.delete('/inventory/:id', requireAdmin, h(inventory.remove));
router.post('/inventory/:id/move', requireStaff, h(inventory.move));
router.get('/inventory/:id/movements', requireStaff, h(inventory.movements));

// ---------------- Nasiyalar ----------------
router.get('/debts', requireStaff, h(debts.list));
router.post('/debts', requireStaff, h(debts.create));
router.post('/debts/cron/run', requireAdmin, h(debts.runCron));
router.get('/debts/:id', requireStaff, h(debts.get));
router.patch('/debts/:id', requireAdmin, h(debts.update));
router.post('/debts/:id/payments', requireStaff, h(debts.addPayment));
router.post('/debts/:id/cancel', requireAdmin, h(debts.cancel));
router.post('/debts/:id/remind', requireStaff, h(debts.remindNow));

// ---------------- Sozlamalar (admin): MBank raqami va boshqa rekvizitlar ----------------
router.get('/settings/payments', requireAdmin, h(settings.getPayments));
router.patch('/settings/payments', requireAdmin, h(settings.updatePayments));

// ---------------- Xodimlar (admin) ----------------
router.get('/users', requireAdmin, h(users.list));
router.patch('/users/:id/role', requireAdmin, h(users.setRole));
router.patch('/users/:id/active', requireAdmin, h(users.setActive));

module.exports = router;
