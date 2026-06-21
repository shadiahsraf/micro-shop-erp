/* ══════════════════════════════════════════════
   server.js  —  MicroShop ERP
   Express + lowdb (JSON) + Sessions
   يشتغل على Windows بدون أي compilation
══════════════════════════════════════════════ */
const express = require('express');
const session = require('express-session');
const bcrypt  = require('bcryptjs');
const path    = require('path');
const fs      = require('fs');
const { db, nextId } = require('./database');

const app  = express();
const PORT = process.env.PORT || 3000;

// ── MIDDLEWARE ────────────────────────────────
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
app.use(session({
  secret: 'microshop-secret-key-2024',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 24 * 60 * 60 * 1000 }
}));

function requireAuth(req, res, next) {
  if (req.session && req.session.shopId) return next();
  res.status(401).json({ error: 'Unauthorized' });
}

// ══════════════════════════════════════════════
// AUTH
// ══════════════════════════════════════════════

app.post('/api/register', (req, res) => {
  const { username, password, shop_name } = req.body;
  if (!username || !password || !shop_name)
    return res.status(400).json({ error: 'أكمل جميع البيانات' });

  const exists = db.get('shops').find({ username }).value();
  if (exists) return res.status(400).json({ error: 'اسم المستخدم موجود مسبقاً' });

  const id   = nextId('shops');
  const hash = bcrypt.hashSync(password, 10);
  db.get('shops').push({ id, username, password: hash, shop_name, created_at: new Date().toISOString() }).write();

  req.session.shopId   = id;
  req.session.shopName = shop_name;
  req.session.username = username;
  res.json({ ok: true, shop_name });
});

app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  const shop = db.get('shops').find({ username }).value();
  if (!shop || !bcrypt.compareSync(password, shop.password))
    return res.status(401).json({ error: 'اسم المستخدم أو كلمة المرور غلط' });

  req.session.shopId   = shop.id;
  req.session.shopName = shop.shop_name;
  req.session.username = shop.username;
  res.json({ ok: true, shop_name: shop.shop_name });
});

app.post('/api/logout', (req, res) => {
  req.session.destroy();
  res.json({ ok: true });
});

app.get('/api/me', requireAuth, (req, res) => {
  res.json({ shopId: req.session.shopId, shopName: req.session.shopName, username: req.session.username });
});

// ══════════════════════════════════════════════
// PRODUCTS
// ══════════════════════════════════════════════

app.get('/api/products', requireAuth, (req, res) => {
  const rows = db.get('products')
    .filter({ shop_id: req.session.shopId })
    .orderBy(['id'], ['desc'])
    .value();
  res.json(rows);
});

app.post('/api/products', requireAuth, (req, res) => {
  const { name, name_en, category, price, qty, barcode } = req.body;
  if (!name) return res.status(400).json({ error: 'أدخل اسم المنتج' });
  const p = {
    id: nextId('products'), shop_id: req.session.shopId,
    name, name_en: name_en||name, category: category||'أخرى',
    price: parseFloat(price)||0, qty: parseInt(qty)||0,
    barcode: barcode||'',
    created_at: new Date().toISOString()
  };
  db.get('products').push(p).write();
  res.json(p);
});

app.put('/api/products/:id', requireAuth, (req, res) => {
  const { name, name_en, category, price, qty, barcode } = req.body;
  const id = parseInt(req.params.id);
  db.get('products')
    .find({ id, shop_id: req.session.shopId })
    .assign({ name, name_en: name_en||name, category, price: parseFloat(price), qty: parseInt(qty), barcode: barcode||'' })
    .write();
  res.json({ ok: true });
});

app.delete('/api/products/:id', requireAuth, (req, res) => {
  const id = parseInt(req.params.id);
  db.get('products').remove({ id, shop_id: req.session.shopId }).write();
  res.json({ ok: true });
});

app.patch('/api/products/:id/qty', requireAuth, (req, res) => {
  const id   = parseInt(req.params.id);
  const prod = db.get('products').find({ id, shop_id: req.session.shopId }).value();
  if (!prod) return res.status(404).json({ error: 'مش موجود' });
  const newQty = Math.max(0, prod.qty + parseInt(req.body.delta));
  db.get('products').find({ id }).assign({ qty: newQty }).write();
  res.json({ qty: newQty });
});

// ══════════════════════════════════════════════
// CUSTOMERS
// ══════════════════════════════════════════════

app.get('/api/customers', requireAuth, (req, res) => {
  const rows = db.get('customers')
    .filter({ shop_id: req.session.shopId })
    .orderBy(['id'], ['desc'])
    .value();
  res.json(rows);
});

app.post('/api/customers', requireAuth, (req, res) => {
  const { name, phone, notes } = req.body;
  if (!name || !phone) return res.status(400).json({ error: 'أكمل البيانات' });
  const dup = db.get('customers').find({ phone, shop_id: req.session.shopId }).value();
  if (dup) return res.status(400).json({ error: 'رقم الهاتف مسجل مسبقاً' });
  const c = {
    id: nextId('customers'), shop_id: req.session.shopId,
    name, phone, notes: notes||'',
    created_at: new Date().toISOString()
  };
  db.get('customers').push(c).write();
  res.json(c);
});

app.put('/api/customers/:id', requireAuth, (req, res) => {
  const id = parseInt(req.params.id);
  const { name, phone, notes } = req.body;
  db.get('customers').find({ id, shop_id: req.session.shopId }).assign({ name, phone, notes: notes||'' }).write();
  res.json({ ok: true });
});

app.delete('/api/customers/:id', requireAuth, (req, res) => {
  const id = parseInt(req.params.id);
  db.get('customers').remove({ id, shop_id: req.session.shopId }).write();
  res.json({ ok: true });
});

// ══════════════════════════════════════════════
// INVOICES
// ══════════════════════════════════════════════

app.get('/api/invoices', requireAuth, (req, res) => {
  const shopId   = req.session.shopId;
  const invoices = db.get('invoices').filter({ shop_id: shopId }).orderBy(['id'],['desc']).value();
  const customers= db.get('customers').value();

  const result = invoices.map(inv => {
    const items = db.get('invoice_items').filter({ invoice_id: inv.id }).value();
    const cust  = customers.find(c => c.id === inv.customer_id);
    return { ...inv, items, customer_name: cust ? cust.name : null };
  });
  res.json(result);
});

app.post('/api/invoices', requireAuth, (req, res) => {
  const { cart, customer_id } = req.body;
  if (!cart || cart.length === 0) return res.status(400).json({ error: 'السلة فارغة' });

  const shopId   = req.session.shopId;
  const subtotal = cart.reduce((s,i) => s + i.price * i.qty, 0);
  const tax      = subtotal * 0.14;
  const total    = subtotal + tax;

  const count  = db.get('invoices').filter({ shop_id: shopId }).size().value();
  const invNum = 'INV-' + String(count + 1).padStart(3, '0');
  const invId  = nextId('invoices');

  db.get('invoices').push({
    id: invId, shop_id: shopId, invoice_num: invNum,
    customer_id: customer_id ? parseInt(customer_id) : null,
    subtotal, tax, total,
    created_at: new Date().toISOString()
  }).write();

  cart.forEach(item => {
    db.get('invoice_items').push({
      id: nextId('items'), invoice_id: invId,
      product_id: item.id, name: item.name,
      price: item.price, qty: item.qty,
      subtotal: item.price * item.qty
    }).write();

    const prod = db.get('products').find({ id: item.id, shop_id: shopId }).value();
    if (prod) {
      db.get('products').find({ id: item.id })
        .assign({ qty: Math.max(0, prod.qty - item.qty) }).write();
    }
  });

  res.json({ ok: true, invoice_num: invNum, total });
});

// ══════════════════════════════════════════════
// REPORTS
// ══════════════════════════════════════════════

app.get('/api/reports', requireAuth, (req, res) => {
  const shopId   = req.session.shopId;
  const invoices = db.get('invoices').filter({ shop_id: shopId }).value();
  const products = db.get('products').filter({ shop_id: shopId }).value();
  const custCount= db.get('customers').filter({ shop_id: shopId }).size().value();

  res.json({
    totalSales:    invoices.reduce((s,i)=>s+i.total, 0),
    totalTax:      invoices.reduce((s,i)=>s+i.tax,   0),
    stockValue:    products.reduce((s,p)=>s+p.price*p.qty, 0),
    invoiceCount:  invoices.length,
    productCount:  products.length,
    customerCount: custCount,
    lowStockCount: products.filter(p=>p.qty<=20).length
  });
});

// ══════════════════════════════════════════════
// PAGE ROUTING
// ══════════════════════════════════════════════

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

app.get('/login.html', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

app.get('*.html', (req, res) => {
  const filePath = path.join(__dirname, 'public', req.path);
  if (fs.existsSync(filePath)) res.sendFile(filePath);
  else res.redirect('/');
});

// ── START ─────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n🚀 MicroShop ERP → http://localhost:${PORT}`);
  console.log(`   Demo: username=demo  password=demo123\n`);
});