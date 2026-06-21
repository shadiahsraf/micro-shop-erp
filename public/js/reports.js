/* ══════════════════════════════════════════════
   reports.js  —  API version + invoice detail modal
══════════════════════════════════════════════ */

let allInvoices = [];
let allProducts = [];

async function loadReports() {
  const [summary, invoices, products] = await Promise.all([
    api('GET', '/api/reports'),
    api('GET', '/api/invoices'),
    api('GET', '/api/products')
  ]);
  allInvoices = invoices || [];
  allProducts = products || [];
  renderStats(summary || {});
  renderChart();
  renderInvoicesTab();
}

// ── STATS ─────────────────────────────────────
function renderStats(s) {
  const lang = getLang();
  const stats = [
    { label: lang==='ar'?'إجمالي المبيعات':'Total Sales',     value:(s.totalSales||0).toFixed(0)+' ج.م', sub:`${s.invoiceCount||0} ${lang==='ar'?'فاتورة':'invoices'}`,       color:'var(--accent)' },
    { label: lang==='ar'?'إجمالي الضريبة':'Total Tax',        value:(s.totalTax||0).toFixed(0)+' ج.م',   sub:'14%',                                                              color:'var(--gold)'   },
    { label: lang==='ar'?'قيمة المخزون':'Stock Value',        value:(s.stockValue||0).toFixed(0)+' ج.م', sub:`${s.productCount||0} ${lang==='ar'?'منتج':'products'}`,           color:'var(--teal)'   },
    { label: lang==='ar'?'العملاء':'Customers',                value: s.customerCount||0,                  sub: lang==='ar'?'مسجل':'registered',                                  color:'var(--purple)' },
    { label: lang==='ar'?'مخزون منخفض':'Low Stock',           value: s.lowStockCount||0,                  sub: lang==='ar'?'يحتاج تعبئة':'need restock',                         color: (s.lowStockCount>0)?'#dc2626':'var(--success)' },
  ];
  document.getElementById('stats-grid').innerHTML = stats.map(s=>`
    <div class="stat-card" style="border-top:3px solid ${s.color}">
      <div class="stat-label">${s.label}</div>
      <div class="stat-value" style="color:${s.color}">${s.value}</div>
      <div class="stat-sub">${s.sub}</div>
    </div>`).join('');
}

// ── BAR CHART ─────────────────────────────────
function renderChart() {
  const invs  = [...allInvoices].slice(0,7).reverse();
  const chart = document.getElementById('bar-chart');
  if (!invs.length){ chart.innerHTML=''; return; }
  const max = Math.max(...invs.map(i=>i.total));
  chart.innerHTML = invs.map(inv=>{
    const h = max>0?(inv.total/max)*100:0;
    return `
      <div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;height:100%">
        <div style="font-size:.68rem;color:var(--muted);font-weight:600">${inv.total.toFixed(0)}</div>
        <div style="width:100%;height:${h}%;background:linear-gradient(180deg,var(--accent),#ff8fa3);
             border-radius:6px 6px 0 0;min-height:4px"></div>
        <div style="font-size:.62rem;color:var(--muted);text-align:center">${inv.invoice_num}</div>
      </div>`;
  }).join('');
}

// ── TABS ──────────────────────────────────────
function switchTab(name) {
  ['invoices','products','lowstock'].forEach(t=>{
    document.getElementById('tab-'+t).style.display = t===name?'block':'none';
  });
  document.querySelectorAll('.tab-btn').forEach((btn,i)=>{
    btn.classList.toggle('active', i===['invoices','products','lowstock'].indexOf(name));
  });
  if(name==='invoices') renderInvoicesTab();
  if(name==='products') renderProductsTab();
  if(name==='lowstock') renderLowStockTab();
}

// ── INVOICES TAB (clickable rows) ─────────────
function renderInvoicesTab() {
  const lang  = getLang();
  const tbody = document.getElementById('invoices-table');
  const empty = document.getElementById('inv-empty');
  if(!allInvoices.length){ tbody.innerHTML=''; empty.style.display='block'; return; }
  empty.style.display='none';
  tbody.innerHTML = allInvoices.map(inv=>`
    <tr onclick="openInvoiceDetail(${inv.id})" style="cursor:pointer" title="${lang==='ar'?'اضغط لعرض التفاصيل':'Click for details'}">
      <td><strong style="color:var(--accent)">${inv.invoice_num}</strong></td>
      <td>${inv.created_at ? inv.created_at.slice(0,10) : ''}</td>
      <td>${inv.items ? inv.items.length : 0} ${lang==='ar'?'منتجات':'items'}</td>
      <td><strong>${parseFloat(inv.total).toFixed(2)} ج.م</strong></td>
      <td>${inv.customer_name ? `👤 ${inv.customer_name}` : `<span style="color:var(--muted)">—</span>`}</td>
      <td><span class="badge badge-green">${lang==='ar'?'مكتمل':'Done'}</span></td>
    </tr>`).join('');
}

// ── INVOICE DETAIL MODAL ──────────────────────
function openInvoiceDetail(id) {
  const lang = getLang();
  const inv  = allInvoices.find(x=>x.id===id);
  if(!inv) return;

  document.getElementById('detail-inv-num').textContent  = inv.invoice_num;
  document.getElementById('detail-inv-date').textContent = inv.created_at ? inv.created_at.slice(0,16).replace('T',' ') : '';
  document.getElementById('detail-inv-cust').textContent = inv.customer_name ? `👤 ${inv.customer_name}` : (lang==='ar'?'بدون عميل':'No customer');

  const items = inv.items || [];
  document.getElementById('detail-inv-items').innerHTML = items.length===0
    ? `<p style="color:var(--muted);text-align:center;padding:10px 0">${lang==='ar'?'لا توجد تفاصيل':'No details'}</p>`
    : items.map(i=>`
        <div class="invoice-row">
          <span>${i.name} × ${i.qty}</span>
          <span>${parseFloat(i.subtotal).toFixed(2)} ج.م</span>
        </div>`).join('');

  document.getElementById('detail-inv-sub').textContent   = parseFloat(inv.subtotal).toFixed(2)+' ج.م';
  document.getElementById('detail-inv-tax').textContent   = parseFloat(inv.tax).toFixed(2)+' ج.م';
  document.getElementById('detail-inv-total').textContent = parseFloat(inv.total).toFixed(2)+' ج.م';

  document.getElementById('invoice-detail-overlay').classList.add('open');
}
function closeInvoiceDetail(){ document.getElementById('invoice-detail-overlay').classList.remove('open'); }

// ── PRODUCTS TAB ──────────────────────────────
function renderProductsTab() {
  const lang = getLang();
  document.getElementById('products-table').innerHTML = allProducts.map(p=>{
    const name = lang==='en'?(p.name_en||p.name):p.name;
    return `<tr>
      <td><strong>${name}</strong></td>
      <td>${p.category}</td>
      <td>${parseFloat(p.price).toFixed(2)} ج.م</td>
      <td>${p.qty}</td>
      <td><strong>${(p.price*p.qty).toFixed(2)} ج.م</strong></td>
    </tr>`;
  }).join('');
}

// ── LOW STOCK TAB ─────────────────────────────
function renderLowStockTab() {
  const lang = getLang();
  const low  = allProducts.filter(p=>p.qty<=20);
  const empty= document.getElementById('low-empty');
  const tbody= document.getElementById('lowstock-table');
  if(!low.length){ tbody.innerHTML=''; empty.style.display='block'; return; }
  empty.style.display='none';
  tbody.innerHTML = low.map(p=>{
    const name  = lang==='en'?(p.name_en||p.name):p.name;
    const badge = p.qty===0
      ? `<span class="badge badge-red">${lang==='ar'?'نفذ':'Out'}</span>`
      : `<span class="badge badge-yellow">${lang==='ar'?'منخفض':'Low'}</span>`;
    return `<tr><td><strong>${name}</strong></td><td>${p.qty}</td><td>${badge}</td></tr>`;
  }).join('');
}

// tab btn styles
const s=document.createElement('style');
s.textContent=`
  .tab-btn{padding:9px 18px;border-radius:10px;border:2px solid var(--border);background:var(--card);
    font-family:'Cairo',sans-serif;font-size:.88rem;font-weight:700;cursor:pointer;color:var(--muted);transition:all .2s}
  .tab-btn:hover{border-color:var(--accent);color:var(--accent)}
  .tab-btn.active{background:var(--accent);color:#fff;border-color:var(--accent)}
  #invoices-table tr:hover td{background:#fff5f7}
`;
document.head.appendChild(s);

document.addEventListener('DOMContentLoaded',()=>{ checkAuth(); loadReports(); });
function onLangChange(){ loadReports(); }