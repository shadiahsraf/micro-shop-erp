/* ══════════════════════════════════════════════
   pos.js  —  POS + Barcode Scanner + Print
══════════════════════════════════════════════ */

let allProducts  = [];
let allCustomers = [];
let cart         = [];
let scannerActive = false;

// ── LOAD DATA ─────────────────────────────────
async function loadData() {
  [allProducts, allCustomers] = await Promise.all([
    api('GET', '/api/products'),
    api('GET', '/api/customers')
  ]);
  allProducts  = allProducts  || [];
  allCustomers = allCustomers || [];
  renderProducts();
  renderCart();
  loadCustomerSelect();
}

// ── PRODUCTS GRID ─────────────────────────────
function renderProducts() {
  const lang   = getLang();
  const search = (document.getElementById('pos-search')?.value || '').toLowerCase();
  let   list   = allProducts.filter(p => p.qty > 0 && (
    !search ||
    p.name.toLowerCase().includes(search) ||
    (p.name_en||'').toLowerCase().includes(search) ||
    (p.barcode||'').includes(search)
  ));

  const grid  = document.getElementById('pos-products');
  const empty = document.getElementById('pos-empty');
  if (!list.length) { grid.innerHTML = ''; empty.style.display = 'block'; return; }
  empty.style.display = 'none';

  grid.innerHTML = list.map(p => {
    const name   = lang === 'en' ? (p.name_en || p.name) : p.name;
    const inCart = cart.find(c => c.id === p.id);
    return `
      <div class="pos-product-card ${inCart ? 'in-cart' : ''}" onclick="addToCart(${p.id})">
        <div class="p-name">${name}</div>
        <div class="p-cat">${p.category}</div>
        <div class="p-price">${parseFloat(p.price).toFixed(2)} ج.م</div>
        <div class="p-stock">${lang==='ar'?'متوفر':'Stock'}: ${p.qty}</div>
        ${p.barcode ? `<div class="p-barcode-tag">🔖 ${p.barcode}</div>` : ''}
        ${inCart ? `<div class="p-badge">${inCart.qty}</div>` : ''}
      </div>`;
  }).join('');
}

// ── CART ──────────────────────────────────────
function addToCart(id) {
  const p = allProducts.find(x => x.id === id);
  if (!p || p.qty <= 0) return;
  const ex = cart.find(x => x.id === id);
  if (ex) ex.qty++;
  else cart.push({ id: p.id, name: p.name, name_en: p.name_en, price: parseFloat(p.price), qty: 1 });
  renderProducts();
  renderCart();
}

function addToCartByBarcode(barcode) {
  const p = allProducts.find(x => x.barcode === barcode && x.qty > 0);
  if (!p) { toast(`⚠️ باركود غير موجود: ${barcode}`); return; }
  addToCart(p.id);
  toast(`✅ ${p.name} أُضيف للسلة`);
}

function changeQty(id, delta) {
  const item = cart.find(x => x.id === id);
  if (!item) return;
  item.qty += delta;
  if (item.qty <= 0) cart = cart.filter(x => x.id !== id);
  renderProducts();
  renderCart();
}

function clearCart() { cart = []; renderProducts(); renderCart(); }

function renderCart() {
  const lang = getLang();
  const cont = document.getElementById('cart-items');
  if (!cart.length) {
    cont.innerHTML = `<p class="cart-empty">${lang==='ar'?'السلة فارغة 🛒':'Cart is empty 🛒'}</p>`;
  } else {
    cont.innerHTML = cart.map(item => {
      const name = lang==='en' ? (item.name_en||item.name) : item.name;
      return `
        <div class="cart-item">
          <div>
            <div class="cart-item-name">${name}</div>
            <div class="cart-item-price">${item.price.toFixed(2)} × ${item.qty} = ${(item.price*item.qty).toFixed(2)} ج.م</div>
          </div>
          <div class="cart-qty">
            <button class="qty-btn" onclick="changeQty(${item.id},-1)">−</button>
            <span>${item.qty}</span>
            <button class="qty-btn" onclick="changeQty(${item.id},1)">+</button>
          </div>
        </div>`;
    }).join('');
  }
  const sub=cart.reduce((s,i)=>s+i.price*i.qty,0), tax=sub*TAX_RATE, grand=sub+tax;
  const fmt=n=>n.toFixed(2)+' ج.م';
  document.getElementById('subtotal').textContent    = fmt(sub);
  document.getElementById('tax-val').textContent     = fmt(tax);
  document.getElementById('grand-total').textContent = fmt(grand);
}

function loadCustomerSelect() {
  const lang = getLang();
  const sel  = document.getElementById('cart-customer');
  sel.innerHTML = `<option value="">${lang==='ar'?'-- بدون عميل --':'-- No customer --'}</option>` +
    allCustomers.map(c=>`<option value="${c.id}">${c.name} — ${c.phone}</option>`).join('');
}

// ── INVOICE MODAL ─────────────────────────────
function openInvoice() {
  const lang = getLang();
  if (!cart.length) { toast(lang==='ar'?'🛒 السلة فارغة':'Cart is empty'); return; }
  const sub=cart.reduce((s,i)=>s+i.price*i.qty,0), tax=sub*TAX_RATE, grand=sub+tax;
  const custId = document.getElementById('cart-customer').value;
  const cust   = allCustomers.find(c=>c.id==custId);

  document.getElementById('inv-date').textContent     = new Date().toLocaleDateString('ar-EG',{dateStyle:'full'});
  document.getElementById('inv-customer').textContent = cust ? `👤 ${cust.name}` : '';
  document.getElementById('inv-items').innerHTML = cart.map(i=>
    `<div class="invoice-row"><span>${i.name} × ${i.qty}</span><span>${(i.price*i.qty).toFixed(2)} ج.م</span></div>`
  ).join('');
  document.getElementById('inv-sub').textContent   = sub.toFixed(2)+' ج.م';
  document.getElementById('inv-tax').textContent   = tax.toFixed(2)+' ج.م';
  document.getElementById('inv-total').textContent = grand.toFixed(2)+' ج.م';
  document.getElementById('invoice-overlay').classList.add('open');
}

function closeInvoice() { document.getElementById('invoice-overlay').classList.remove('open'); }

async function confirmInvoice() {
  const lang   = getLang();
  const custId = document.getElementById('cart-customer').value;
  try {
    const res = await api('POST', '/api/invoices', {
      cart: cart.map(i=>({ id:i.id, name:i.name, price:i.price, qty:i.qty })),
      customer_id: custId || null
    });

    // ── طباعة تلقائية بعد التأكيد ──
    const sub   = cart.reduce((s,i)=>s+i.price*i.qty, 0);
    const tax   = sub * TAX_RATE;
    const cust  = allCustomers.find(c=>c.id==custId);
    const me    = await api('GET','/api/me');

    printContent(buildInvoiceHTML({
      items:    cart,
      subtotal: sub,
      tax:      tax,
      total:    sub + tax,
      customer: cust ? `${cust.name} — ${cust.phone}` : '',
      date:     new Date().toLocaleDateString('ar-EG',{dateStyle:'full'}),
      invNum:   res.invoice_num,
      shopName: me ? me.shopName : 'MicroShop'
    }));

    toast(`✅ ${res.invoice_num} — ${res.total.toFixed(2)} ج.م`);
    clearCart();
    closeInvoice();
    allProducts = await api('GET', '/api/products') || [];
    renderProducts();
    // إعادة فحص المخزون بعد البيع
    checkStockAlerts();
  } catch(e) { toast('⚠️ '+e.message); }
}

// ══════════════════════════════════════════════
// 🖨️ PRINT INVOICE (يدوي — قبل التأكيد)
// ══════════════════════════════════════════════
async function printInvoice() {
  const lang = getLang();
  if (!cart.length) { toast(lang==='ar'?'🛒 السلة فارغة':'Cart is empty'); return; }
  const sub    = cart.reduce((s,i)=>s+i.price*i.qty, 0);
  const tax    = sub * TAX_RATE;
  const custId = document.getElementById('cart-customer').value;
  const cust   = allCustomers.find(c=>c.id==custId);
  const me     = await api('GET','/api/me');

  printContent(buildInvoiceHTML({
    items:    cart,
    subtotal: sub,
    tax:      tax,
    total:    sub + tax,
    customer: cust ? `${cust.name} — ${cust.phone}` : '',
    date:     new Date().toLocaleDateString('ar-EG',{dateStyle:'full'}),
    invNum:   'معاينة',
    shopName: me ? me.shopName : 'MicroShop'
  }));
}

// ══════════════════════════════════════════════
// 📷 POS SCANNER — يستخدم نفس engine الـ inventory
// ══════════════════════════════════════════════

function openPosScanner() {
  // openPosScanner معرّفة في inventory.js
  // لو pos.js بيشتغل لوحده نعمل fallback
  if (typeof openPosScanner_engine === 'function') {
    openPosScanner_engine();
  }
}

function closePosScanner() {
  if (typeof stopQuagga === 'function') stopQuagga();
  const ov = document.getElementById('pos-scanner-overlay');
  if (ov) ov.classList.remove('open');
}

function addToCartByBarcode(code) {
  const p = allProducts.find(x => x.barcode === code && x.qty > 0);
  if (!p) { toast(`⚠️ باركود غير موجود: ${code}`); return; }
  addToCart(p.id);
  toast(`✅ ${getLang()==='ar'?p.name:(p.name_en||p.name)} أُضيف للسلة`);
}

// ── USB / Keyboard Scanner ────────────────────
document.addEventListener('DOMContentLoaded', () => {
  let buffer = '', timer = null;
  document.addEventListener('keydown', (e) => {
    if (['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)) return;
    if (e.key === 'Enter') {
      if (buffer.length > 3) addToCartByBarcode(buffer.trim());
      buffer = ''; clearTimeout(timer);
      return;
    }
    if (e.key.length === 1) {
      buffer += e.key;
      clearTimeout(timer);
      timer = setTimeout(() => { buffer = ''; }, 100);
    }
  });
});

// ── STYLES ────────────────────────────────────
const s = document.createElement('style');
s.textContent = `
  .pos-product-card.in-cart { border-color:var(--accent); background:#fff5f7; position:relative; }
  .p-badge {
    position:absolute; top:8px;
    background:var(--accent); color:#fff; border-radius:50%;
    width:22px; height:22px; font-size:.75rem; font-weight:900;
    display:flex; align-items:center; justify-content:center;
  }
  body.en  .p-badge { left:8px; }
  body:not(.en) .p-badge { right:8px; }
  .pos-product-card { position:relative; }
  .p-barcode-tag { font-size:.68rem; color:var(--muted); margin-top:2px; font-family:monospace; }
`;
document.head.appendChild(s);

document.addEventListener('DOMContentLoaded', () => { checkAuth(); loadData(); });
function onLangChange() { renderProducts(); renderCart(); loadCustomerSelect(); }