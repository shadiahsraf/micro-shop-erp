/* ══════════════════════════════════════════════
   customers.js  —  API version
══════════════════════════════════════════════ */

let allCustomers = [];
let allInvoices  = [];

async function loadCustomers() {
  [allCustomers, allInvoices] = await Promise.all([
    api('GET', '/api/customers'),
    api('GET', '/api/invoices')
  ]);
  allCustomers = allCustomers || [];
  allInvoices  = allInvoices  || [];
  renderCustomers();
}

function renderCustomers() {
  const lang   = getLang();
  const search = (document.getElementById('cust-search')?.value||'').toLowerCase();
  let   list   = allCustomers.filter(c=>
    !search || c.name.toLowerCase().includes(search) || c.phone.includes(search)
  );

  document.getElementById('cust-counter').textContent =
    lang==='ar' ? `إجمالي العملاء: ${allCustomers.length} عميل` : `Total: ${allCustomers.length} customers`;

  const grid  = document.getElementById('customer-grid');
  const empty = document.getElementById('cust-empty');
  if(!list.length){ grid.innerHTML=''; empty.style.display='block'; return; }
  empty.style.display='none';

  grid.innerHTML = list.map((c,i)=>{
    const color = AVATAR_COLORS[i % AVATAR_COLORS.length];
    const invs  = allInvoices.filter(inv=>inv.customer_id==c.id);
    const spent = invs.reduce((s,inv)=>s+parseFloat(inv.total),0);
    const invLabel = lang==='ar'
      ? `${invs.length} فاتورة · ${spent.toFixed(0)} ج.م`
      : `${invs.length} invoices · ${spent.toFixed(0)} EGP`;
    return `
      <div class="customer-card" style="cursor:pointer" onclick="openDetail(${c.id})">
        <div class="cust-avatar" style="background:${color}">${c.name.charAt(0)}</div>
        <div style="flex:1;min-width:0">
          <div class="cust-name">${c.name}</div>
          <div class="cust-phone">${c.phone}</div>
          <div style="font-size:.75rem;color:var(--teal);margin-top:3px;font-weight:600">${invLabel}</div>
          ${c.notes?`<div style="font-size:.75rem;color:var(--muted);margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${c.notes}</div>`:''}
        </div>
        <div style="display:flex;flex-direction:column;gap:4px">
          <button class="btn btn-sm btn-outline" onclick="event.stopPropagation();openEdit(${c.id})">✏️</button>
          <button class="btn btn-sm btn-danger"  onclick="event.stopPropagation();deleteCustomer(${c.id})">🗑</button>
        </div>
      </div>`;
  }).join('');
}

async function addCustomer() {
  const lang  = getLang();
  const name  = document.getElementById('cust-name').value.trim();
  const phone = document.getElementById('cust-phone').value.trim();
  const notes = document.getElementById('cust-notes').value.trim();
  if(!name||!phone){ toast(lang==='ar'?'⚠️ أكمل البيانات':'⚠️ Fill fields'); return; }
  try {
    const c = await api('POST','/api/customers',{name,phone,notes});
    allCustomers.unshift(c);
    document.getElementById('cust-name').value ='';
    document.getElementById('cust-phone').value='';
    document.getElementById('cust-notes').value='';
    renderCustomers();
    toast(lang==='ar'?'✅ تم تسجيل العميل':'✅ Customer added');
  } catch(e){ toast('⚠️ '+e.message); }
}

async function deleteCustomer(id) {
  const lang=getLang();
  if(!confirm(lang==='ar'?'حذف هذا العميل؟':'Delete customer?')) return;
  try {
    await api('DELETE',`/api/customers/${id}`);
    allCustomers=allCustomers.filter(c=>c.id!==id);
    renderCustomers();
    toast(lang==='ar'?'🗑 تم الحذف':'🗑 Deleted');
  } catch(e){ toast('⚠️ '+e.message); }
}

function openEdit(id){
  const c=allCustomers.find(x=>x.id===id); if(!c) return;
  document.getElementById('edit-id').value   =c.id;
  document.getElementById('edit-name').value =c.name;
  document.getElementById('edit-phone').value=c.phone;
  document.getElementById('edit-notes').value=c.notes||'';
  document.getElementById('edit-overlay').classList.add('open');
}
function closeEdit(){ document.getElementById('edit-overlay').classList.remove('open'); }

async function saveEdit(){
  const lang =getLang();
  const id   =document.getElementById('edit-id').value;
  const name =document.getElementById('edit-name').value.trim();
  const phone=document.getElementById('edit-phone').value.trim();
  const notes=document.getElementById('edit-notes').value.trim();
  if(!name||!phone){ toast('⚠️ أكمل البيانات'); return; }
  try {
    await api('PUT',`/api/customers/${id}`,{name,phone,notes});
    const c=allCustomers.find(x=>x.id==id);
    if(c){c.name=name;c.phone=phone;c.notes=notes;}
    closeEdit(); renderCustomers();
    toast(lang==='ar'?'✅ تم التعديل':'✅ Updated');
  } catch(e){ toast('⚠️ '+e.message); }
}

function openDetail(id){
  const lang=getLang();
  const c=allCustomers.find(x=>x.id===id); if(!c) return;
  const i=allCustomers.indexOf(c);
  document.getElementById('detail-avatar').textContent        =c.name.charAt(0);
  document.getElementById('detail-avatar').style.background   =AVATAR_COLORS[i%AVATAR_COLORS.length];
  document.getElementById('detail-name').textContent          =c.name;
  document.getElementById('detail-phone').textContent         =c.phone;
  document.getElementById('detail-notes-text').textContent    =c.notes||'';

  const invs  =allInvoices.filter(inv=>inv.customer_id==id);
  const spent =invs.reduce((s,inv)=>s+parseFloat(inv.total),0);
  document.getElementById('detail-invoices').innerHTML = invs.length===0
    ? `<p style="color:var(--muted);text-align:center;padding:14px 0">${lang==='ar'?'لا توجد فواتير':'No invoices'}</p>`
    : invs.map(inv=>`
        <div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border);font-size:.88rem">
          <span><strong>${inv.invoice_num}</strong> · ${inv.created_at?inv.created_at.slice(0,10):''}</span>
          <span style="font-weight:700;color:var(--accent)">${parseFloat(inv.total).toFixed(2)} ج.م</span>
        </div>`).join('')+
      `<div style="display:flex;justify-content:space-between;padding:10px 0;font-weight:900">
         <span>${lang==='ar'?'الإجمالي':'Total'}</span>
         <span style="color:var(--teal)">${spent.toFixed(2)} ج.م</span>
       </div>`;

  document.getElementById('detail-overlay').classList.add('open');
}
function closeDetail(){ document.getElementById('detail-overlay').classList.remove('open'); }

document.addEventListener('DOMContentLoaded',()=>{ checkAuth(); loadCustomers(); });
function onLangChange(){ renderCustomers(); }