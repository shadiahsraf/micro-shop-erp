/* ══════════════════════════════════════════════
   database.js  —  lowdb (JSON file database)
   بتشتغل على Windows بدون أي compilation
   البيانات بتتحفظ في ملف shop.json
══════════════════════════════════════════════ */
const low    = require('lowdb');
const FileSync = require('lowdb/adapters/FileSync');
const bcrypt = require('bcryptjs');
const path   = require('path');

const DATA_DIR = process.env.DATA_DIR || __dirname;
const adapter = new FileSync(path.join(DATA_DIR, 'shop.json'));
const db      = low(adapter);

// ── إعداد الهيكل الأساسي للداتابيز ──────────
db.defaults({
  shops:         [],
  products:      [],
  customers:     [],
  invoices:      [],
  invoice_items: [],
  _counters: {
    shops:    1,
    products: 1,
    customers:1,
    invoices: 1,
    items:    1
  }
}).write();

// ── Helper: next auto-increment ID ───────────
function nextId(table) {
  const id = db.get(`_counters.${table}`).value();
  db.set(`_counters.${table}`, id + 1).write();
  return id;
}

// ── Seed demo data once ───────────────────────
function seedDemo() {
  const exists = db.get('shops').find({ username: 'demo' }).value();
  if (exists) return;

  const hash   = bcrypt.hashSync('demo123', 10);
  const shopId = nextId('shops');
  db.get('shops').push({
    id: shopId, username: 'demo', password: hash,
    shop_name: 'محل العرض التجريبي',
    created_at: new Date().toISOString()
  }).write();

  const prods = [
    { name:'شاي أخضر',   name_en:'Green Tea',     category:'مشروبات', price:15, qty:50  },
    { name:'بسكويت',      name_en:'Biscuits',      category:'أغذية',   price:8,  qty:30  },
    { name:'صابون',        name_en:'Soap',          category:'منظفات',  price:12, qty:20  },
    { name:'قهوة',         name_en:'Coffee',        category:'مشروبات', price:25, qty:15  },
    { name:'مياه معدنية', name_en:'Mineral Water', category:'مشروبات', price:5,  qty:100 },
  ];
  prods.forEach(p => {
    db.get('products').push({
      id: nextId('products'), shop_id: shopId, ...p,
      created_at: new Date().toISOString()
    }).write();
  });

  db.get('customers').push({ id: nextId('customers'), shop_id: shopId, name:'أحمد محمد',    phone:'01012345678', notes:'عميل دائم', created_at: new Date().toISOString() }).write();
  db.get('customers').push({ id: nextId('customers'), shop_id: shopId, name:'سارة عبدالله', phone:'01198765432', notes:'',          created_at: new Date().toISOString() }).write();

  console.log('✅ Demo shop created  →  username: demo  |  password: demo123');
}

seedDemo();

module.exports = { db, nextId };