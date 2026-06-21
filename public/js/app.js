/* ══════════════════════════════════════════════
   app.js  —  Shared logic (API version)
   بيتكلم مع السيرفر عوضاً عن localStorage
══════════════════════════════════════════════ */

const TAX_RATE     = 0.14;
const AVATAR_COLORS = ['#e94560','#6c63ff','#0f9b8e','#f5a623','#10b981','#3b82f6'];

// ── LANGUAGE ──────────────────────────────────
function getLang() { return localStorage.getItem('lang') || 'ar'; }

function applyLang() {
  const lang = getLang();
  document.body.dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.body.classList.toggle('en', lang === 'en');
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-ar][data-en]').forEach(el => {
    el.innerHTML = lang === 'en' ? el.dataset.en : el.dataset.ar;
  });
}

function toggleLang() {
  localStorage.setItem('lang', getLang() === 'ar' ? 'en' : 'ar');
  applyLang();
  if (typeof onLangChange === 'function') onLangChange();
}

document.addEventListener('DOMContentLoaded', applyLang);

// ── API HELPER ────────────────────────────────
async function api(method, url, body = null) {
  const opts = {
    method,
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin'
  };
  if (body) opts.body = JSON.stringify(body);
  const res  = await fetch(url, opts);
  if (res.status === 401) { window.location.href = '/login.html'; return null; }
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Server error');
  return data;
}

// ── TOAST ──────────────────────────────────────
function toast(msg) {
  let t = document.getElementById('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2400);
}

// ── AUTH CHECK ─────────────────────────────────
async function checkAuth() {
  try {
    const me = await api('GET', '/api/me');
    if (!me) return;
    // شو اسم المحل في التوب بار
    const nameEl = document.getElementById('shop-name-display');
    if (nameEl) nameEl.textContent = me.shopName;
  } catch {
    window.location.href = '/login.html';
  }
}

// ── LOGOUT ─────────────────────────────────────
async function logout() {
  await api('POST', '/api/logout');
  window.location.href = '/login.html';
}

// ══════════════════════════════════════════════
// 🔔 STOCK ALERT SYSTEM
// بيفحص المخزون ويعرض تحذير في كل الصفحات
// ══════════════════════════════════════════════

const STOCK_ALERT_THRESHOLD = 20;  // حد التحذير
const STOCK_DISMISSED_KEY   = 'stock_alert_dismissed'; // localStorage key

async function checkStockAlerts() {
  // مش في صفحة login
  if (window.location.pathname.includes('login')) return;

  try {
    const products = await api('GET', '/api/products');
    if (!products) return;

    const outOfStock = products.filter(p => p.qty === 0);
    const lowStock   = products.filter(p => p.qty > 0 && p.qty <= STOCK_ALERT_THRESHOLD);

    if (outOfStock.length === 0 && lowStock.length === 0) {
      removeAlertBanner();
      return;
    }

    // هل الـ user عمل dismiss من أقل من 60 دقيقة؟
    const dismissed = localStorage.getItem(STOCK_DISMISSED_KEY);
    if (dismissed && Date.now() - parseInt(dismissed) < 1 * 60 * 1000) return;

    showAlertBanner(outOfStock, lowStock);
  } catch(e) { /* silent */ }
}

function showAlertBanner(outOfStock, lowStock) {
  removeAlertBanner(); // امسح القديم لو موجود

  const lang    = getLang();
  const isAr    = lang === 'ar';
  const total   = outOfStock.length + lowStock.length;

  const banner  = document.createElement('div');
  banner.id     = 'stock-alert-banner';

  // بناء قائمة المنتجات
  let itemsHTML = '';
  outOfStock.slice(0, 5).forEach(p => {
    itemsHTML += `<span class="alert-item alert-out">${isAr ? p.name : (p.name_en||p.name)} — ${isAr?'نفذ':'Out of Stock'}</span>`;
  });
  lowStock.slice(0, 5).forEach(p => {
    itemsHTML += `<span class="alert-item alert-low">${isAr ? p.name : (p.name_en||p.name)} — ${p.qty} ${isAr?'متبقي':'left'}</span>`;
  });
  const moreCount = total - Math.min(total, 5);
  if (moreCount > 0) itemsHTML += `<span class="alert-item alert-more">+${moreCount} ${isAr?'أخرى':'more'}</span>`;

  banner.innerHTML = `
    <div class="alert-inner">
      <div class="alert-icon">⚠️</div>
      <div class="alert-content">
        <div class="alert-title">
          ${isAr
            ? `تحذير: ${total} منتج يحتاج تعبئة`
            : `Warning: ${total} product(s) need restocking`}
        </div>
        <div class="alert-items">${itemsHTML}</div>
      </div>
      <div class="alert-actions">
        <a href="/inventory.html" class="alert-btn-primary">
          ${isAr ? '📦 عرض المخزون' : '📦 View Inventory'}
        </a>
        <button class="alert-btn-dismiss" onclick="dismissAlert()">
          ${isAr ? 'تجاهل' : 'Dismiss'}
        </button>
      </div>
    </div>`;

  // أضفه بعد الـ topbar مباشرة
  const topbar = document.querySelector('.topbar');
  if (topbar) topbar.insertAdjacentElement('afterend', banner);
  else document.body.insertAdjacentElement('afterbegin', banner);

  injectAlertStyles();
}

function removeAlertBanner() {
  const b = document.getElementById('stock-alert-banner');
  if (b) b.remove();
}

function dismissAlert() {
  localStorage.setItem(STOCK_DISMISSED_KEY, Date.now().toString());
  const b = document.getElementById('stock-alert-banner');
  if (b) {
    b.style.animation = 'slideUp .3s ease forwards';
    setTimeout(() => b.remove(), 300);
  }
}

function injectAlertStyles() {
  if (document.getElementById('alert-styles')) return;
  const s = document.createElement('style');
  s.id = 'alert-styles';
  s.textContent = `
    #stock-alert-banner {
      background: linear-gradient(135deg, #7f1d1d, #991b1b);
      color: #fff;
      padding: 12px 20px;
      animation: slideDown .4s ease;
      z-index: 99;
      border-bottom: 2px solid #dc2626;
    }
    @keyframes slideDown { from { transform:translateY(-100%); opacity:0; } to { transform:translateY(0); opacity:1; } }
    @keyframes slideUp   { from { transform:translateY(0);    opacity:1; } to { transform:translateY(-100%); opacity:0; } }

    .alert-inner {
      max-width: 1100px;
      margin: 0 auto;
      display: flex;
      align-items: center;
      gap: 14px;
      flex-wrap: wrap;
    }
    .alert-icon  { font-size: 1.5rem; flex-shrink: 0; }
    .alert-content { flex: 1; min-width: 200px; }
    .alert-title {
      font-weight: 800;
      font-size: .95rem;
      margin-bottom: 6px;
    }
    .alert-items { display: flex; flex-wrap: wrap; gap: 6px; }
    .alert-item  {
      padding: 3px 10px;
      border-radius: 20px;
      font-size: .78rem;
      font-weight: 700;
    }
    .alert-out  { background: rgba(220,38,38,.4);  border: 1px solid #dc2626; }
    .alert-low  { background: rgba(245,166,35,.25); border: 1px solid #f5a623; color: #fef3c7; }
    .alert-more { background: rgba(255,255,255,.1); border: 1px solid rgba(255,255,255,.3); }

    .alert-actions { display: flex; gap: 8px; flex-shrink: 0; }
    .alert-btn-primary {
      background: #fff;
      color: #991b1b;
      padding: 7px 16px;
      border-radius: 8px;
      font-weight: 800;
      font-size: .85rem;
      text-decoration: none;
      transition: opacity .2s;
      font-family: 'Cairo', sans-serif;
    }
    .alert-btn-primary:hover { opacity: .85; }
    .alert-btn-dismiss {
      background: transparent;
      border: 1px solid rgba(255,255,255,.4);
      color: rgba(255,255,255,.8);
      padding: 7px 14px;
      border-radius: 8px;
      cursor: pointer;
      font-size: .82rem;
      font-family: 'Cairo', sans-serif;
      transition: all .2s;
    }
    .alert-btn-dismiss:hover { background: rgba(255,255,255,.15); }
  `;
  document.head.appendChild(s);
}

// ── شغّل فحص المخزون بعد تحميل الصفحة ──────
document.addEventListener('DOMContentLoaded', () => {
  setTimeout(checkStockAlerts, 1500); // انتظر الـ auth يخلص أول
});

// ══════════════════════════════════════════════
// 🖨️ PRINT HELPERS (مشترك بين كل الصفحات)
// ══════════════════════════════════════════════

/**
 * printContent(htmlString)
 * بيفتح نافذة طباعة حقيقية بتتوصّل بالـ printer
 * شغّالة مع:
 *   - USB Printers
 *   - Network / WiFi Printers
 *   - Thermal Printers (80mm)
 *   - PDF Printers (Save as PDF)
 */
function printContent(htmlString) {
  const win = window.open('', '_blank', 'width=500,height=700,scrollbars=yes');
  if (!win) {
    toast('⚠️ السماح بالنوافذ المنبثقة في المتصفح أولاً');
    return;
  }
  win.document.open();
  win.document.write(htmlString);
  win.document.close();

  // انتظر تحميل الخطوط والصور ثم اطبع
  win.onload = () => {
    setTimeout(() => {
      win.focus();
      win.print();
      // أغلق النافذة بعد الطباعة أو الإلغاء
      win.onafterprint = () => win.close();
    }, 600);
  };
}

/**
 * buildInvoiceHTML(invoiceData)
 * بيبني HTML الفاتورة بتنسيق Thermal 80mm
 * invoiceData: { items[], subtotal, tax, total, customer, date, invNum, shopName }
 */
function buildInvoiceHTML(d) {
  const itemsRows = d.items.map(i => `
    <tr>
      <td class="name">${i.name}</td>
      <td class="center">${i.qty}</td>
      <td class="num">${parseFloat(i.price).toFixed(2)}</td>
      <td class="num">${(i.price * i.qty).toFixed(2)}</td>
    </tr>`).join('');

  return `<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
<meta charset="UTF-8"/>
<title>فاتورة ${d.invNum || ''}</title>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&display=swap" rel="stylesheet"/>
<style>
  /* ── Reset ── */
  * { margin:0; padding:0; box-sizing:border-box; }

  /* ── Page size: 80mm thermal ── */
  @page {
    size: 80mm auto;
    margin: 4mm 3mm;
  }
  @media print {
    html, body { width: 80mm; }
    .no-print  { display: none !important; }
  }

  body {
    font-family: 'Cairo', Arial, sans-serif;
    font-size: 11px;
    color: #000;
    width: 80mm;
    margin: 0 auto;
    padding: 6px;
    background: #fff;
  }

  /* ── Header ── */
  .header       { text-align: center; padding-bottom: 8px; border-bottom: 1px dashed #555; margin-bottom: 8px; }
  .header h1    { font-size: 17px; font-weight: 900; letter-spacing: -0.5px; }
  .header h1 span { color: #e94560; }
  .header .shop { font-size: 12px; font-weight: 700; margin: 3px 0; }
  .header small { font-size: 9px; color: #555; }

  /* ── Info rows ── */
  .info         { margin-bottom: 8px; border-bottom: 1px dashed #555; padding-bottom: 6px; }
  .info-row     { display: flex; justify-content: space-between; font-size: 10px; padding: 1px 0; }
  .info-row b   { font-weight: 700; }

  /* ── Items table ── */
  table         { width: 100%; border-collapse: collapse; margin-bottom: 6px; }
  thead tr      { background: #1a1a2e; color: #fff; }
  thead th      { padding: 4px 3px; font-size: 9px; font-weight: 700; }
  thead th.num  { text-align: left; }
  thead th.center { text-align: center; }
  tbody td      { padding: 4px 3px; font-size: 10px; border-bottom: 1px solid #eee; }
  td.center     { text-align: center; }
  td.num        { text-align: left; direction: ltr; }
  td.name       { max-width: 28mm; word-break: break-word; }

  /* ── Totals ── */
  .totals       { border-top: 1px dashed #555; padding-top: 6px; margin-top: 4px; }
  .total-row    { display: flex; justify-content: space-between; font-size: 10px; padding: 2px 0; }
  .total-row.grand { font-size: 13px; font-weight: 900; border-top: 1px solid #000; padding-top: 5px; margin-top: 3px; }

  /* ── Footer ── */
  .footer       { text-align: center; margin-top: 10px; border-top: 1px dashed #555; padding-top: 8px; font-size: 9px; color: #555; line-height: 1.6; }

  /* ── Preview btn (hidden on print) ── */
  .no-print     { text-align: center; margin: 12px 0; }
  .print-btn    {
    background: #e94560; color: #fff; border: none;
    padding: 10px 28px; border-radius: 8px;
    font-size: 14px; font-weight: 700; font-family: 'Cairo', sans-serif;
    cursor: pointer;
  }
  .print-btn:hover { background: #c73652; }
</style>
</head>
<body>

  <div class="header">
    <h1><span>Micro</span>Shop ERP</h1>
    <div class="shop">${d.shopName || 'المحل'}</div>
    <small>${d.date || new Date().toLocaleDateString('ar-EG', { dateStyle: 'full' })}</small>
  </div>

  <div class="info">
    <div class="info-row"><b>رقم الفاتورة</b><span>${d.invNum || '—'}</span></div>
    ${d.customer ? `<div class="info-row"><b>العميل</b><span>${d.customer}</span></div>` : ''}
  </div>

  <table>
    <thead>
      <tr>
        <th>المنتج</th>
        <th class="center">الكمية</th>
        <th class="num">السعر</th>
        <th class="num">الإجمالي</th>
      </tr>
    </thead>
    <tbody>${itemsRows}</tbody>
  </table>

  <div class="totals">
    <div class="total-row"><span>المجموع</span><span>${parseFloat(d.subtotal).toFixed(2)} ج.م</span></div>
    <div class="total-row"><span>ضريبة 14%</span><span>${parseFloat(d.tax).toFixed(2)} ج.م</span></div>
    <div class="total-row grand"><span>الإجمالي</span><span>${parseFloat(d.total).toFixed(2)} ج.م</span></div>
  </div>

  <div class="footer">
    شكراً لتعاملكم معنا 🙏<br/>
    Thank you for your business<br/>
    MicroShop ERP
  </div>

  <!-- زرار الطباعة — بيختفي عند الطباعة الفعلية -->
  <div class="no-print">
    <br/>
    <button class="print-btn" onclick="window.print()">🖨️ طباعة الفاتورة</button>
  </div>

</body>
</html>`;
}