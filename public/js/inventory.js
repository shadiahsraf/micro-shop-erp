/* ══════════════════════════════════════════════
   inventory.js  —  + Barcode / QR Scanner
══════════════════════════════════════════════ */

let allProducts   = [];
let invScanActive = false;
let editScanMode  = false;   // true لما scanner مفتوح من edit modal

// ── LOAD ──────────────────────────────────────
async function loadProducts() {
  allProducts = await api('GET', '/api/products') || [];
  renderInventory();
}

// ── RENDER TABLE ──────────────────────────────
function renderInventory() {
  const lang   = getLang();
  const search = (document.getElementById('search-input')?.value || '').toLowerCase();
  let   list   = allProducts.filter(p =>
    !search ||
    p.name.toLowerCase().includes(search) ||
    (p.name_en||'').toLowerCase().includes(search) ||
    (p.barcode||'').toLowerCase().includes(search) ||
    p.category.toLowerCase().includes(search)
  );

  const tbody = document.getElementById('inv-table-body');
  const empty = document.getElementById('inv-empty');
  if (!list.length) { tbody.innerHTML = ''; empty.style.display = 'block'; return; }
  empty.style.display = 'none';

  tbody.innerHTML = list.map(p => {
    const name  = lang === 'en' ? (p.name_en||p.name) : p.name;
    const badge = p.qty > 20
      ? `<span class="badge badge-green">${lang==='ar'?'متوفر':'In Stock'}</span>`
      : p.qty > 0
        ? `<span class="badge badge-yellow">${lang==='ar'?'منخفض':'Low'}</span>`
        : `<span class="badge badge-red">${lang==='ar'?'نفذ':'Out'}</span>`;
    const barcode = p.barcode
      ? `<span style="font-family:monospace;font-size:.82rem;background:#f0f2f5;padding:2px 7px;border-radius:6px">${p.barcode}</span>`
      : `<span style="color:var(--muted);font-size:.8rem">—</span>`;
    return `
      <tr>
        <td><strong>${name}</strong></td>
        <td>${p.category}</td>
        <td>${parseFloat(p.price).toFixed(2)} ج.م</td>
        <td>
          <div style="display:flex;align-items:center;gap:8px">
            <button class="qty-btn" onclick="adjustQty(${p.id},-1)">−</button>
            <span>${p.qty}</span>
            <button class="qty-btn" onclick="adjustQty(${p.id},1)">+</button>
          </div>
        </td>
        <td>${barcode}</td>
        <td>${badge}</td>
        <td>
          <div style="display:flex;gap:6px">
            <button class="btn btn-sm btn-outline" onclick="openEdit(${p.id})">✏️</button>
            <button class="btn btn-sm btn-danger"  onclick="deleteProduct(${p.id})">🗑</button>
          </div>
        </td>
      </tr>`;
  }).join('');
}

// ── ADD PRODUCT ───────────────────────────────
async function addProduct() {
  const lang    = getLang();
  const name    = document.getElementById('inv-name').value.trim();
  const price   = document.getElementById('inv-price').value;
  const qty     = document.getElementById('inv-qty').value;
  const cat     = document.getElementById('inv-cat').value;
  const barcode = document.getElementById('inv-barcode').value.trim();

  if (!name) { toast(lang==='ar'?'⚠️ أدخل اسم المنتج':'⚠️ Enter product name'); return; }
  try {
    const p = await api('POST', '/api/products', { name, name_en:name, category:cat, price, qty, barcode });
    allProducts.unshift(p);
    document.getElementById('inv-name').value    = '';
    document.getElementById('inv-price').value   = '';
    document.getElementById('inv-qty').value     = '';
    document.getElementById('inv-barcode').value = '';
    document.getElementById('inv-barcode-display').style.display = 'none';
    renderInventory();
    toast(lang==='ar'?'✅ تم إضافة المنتج':'✅ Product added');
  } catch(e) { toast('⚠️ '+e.message); }
}

function clearBarcode() {
  document.getElementById('inv-barcode').value = '';
  document.getElementById('inv-barcode-display').style.display = 'none';
}

// ── ADJUST QTY ────────────────────────────────
async function adjustQty(id, delta) {
  try {
    const res = await api('PATCH', `/api/products/${id}/qty`, { delta });
    const p   = allProducts.find(x=>x.id===id);
    if (p && res) p.qty = res.qty;
    renderInventory();
    checkStockAlerts();
  } catch(e) { toast('⚠️ '+e.message); }
}

// ── DELETE ────────────────────────────────────
async function deleteProduct(id) {
  const lang = getLang();
  if (!confirm(lang==='ar'?'حذف هذا المنتج؟':'Delete product?')) return;
  try {
    await api('DELETE', `/api/products/${id}`);
    allProducts = allProducts.filter(p=>p.id!==id);
    renderInventory();
    toast(lang==='ar'?'🗑 تم الحذف':'🗑 Deleted');
  } catch(e) { toast('⚠️ '+e.message); }
}

// ── EDIT MODAL ────────────────────────────────
function openEdit(id) {
  const p = allProducts.find(x=>x.id===id);
  if (!p) return;
  document.getElementById('edit-id').value      = p.id;
  document.getElementById('edit-name').value    = p.name;
  document.getElementById('edit-price').value   = p.price;
  document.getElementById('edit-qty').value     = p.qty;
  document.getElementById('edit-cat').value     = p.category;
  document.getElementById('edit-barcode').value = p.barcode||'';
  document.getElementById('edit-overlay').classList.add('open');
}
function closeEdit() {
  document.getElementById('edit-overlay').classList.remove('open');
}

async function saveEdit() {
  const lang    = getLang();
  const id      = document.getElementById('edit-id').value;
  const name    = document.getElementById('edit-name').value.trim();
  const price   = document.getElementById('edit-price').value;
  const qty     = document.getElementById('edit-qty').value;
  const cat     = document.getElementById('edit-cat').value;
  const barcode = document.getElementById('edit-barcode').value.trim();
  if (!name) { toast('⚠️ أدخل الاسم'); return; }
  try {
    await api('PUT', `/api/products/${id}`, { name, name_en:name, category:cat, price, qty, barcode });
    const p = allProducts.find(x=>x.id==id);
    if (p) { p.name=name; p.name_en=name; p.price=parseFloat(price); p.qty=parseInt(qty); p.category=cat; p.barcode=barcode; }
    closeEdit();
    renderInventory();
    toast(lang==='ar'?'✅ تم التعديل':'✅ Updated');
  } catch(e) { toast('⚠️ '+e.message); }
}

// open scanner from edit modal
function openEditScanner() {
  editScanMode = true;
  closeEdit();
  openInvScanner();
}

// ══════════════════════════════════════════════
// 📷 SCANNER ENGINE (مشترك)
// ══════════════════════════════════════════════
let activeScanner = null;   // 'inv' | 'pos'
let quaggaRunning = false;
let availableCameras = [];

async function getCameras() {
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    availableCameras = devices.filter(d => d.kind === 'videoinput');
    return availableCameras;
  } catch(e) { return []; }
}

function populateCameraSelect(mode) {
  const sel = document.getElementById(`${mode}-camera-select`);
  if (!sel) return;
  sel.innerHTML = availableCameras.map((cam, i) =>
    `<option value="${cam.deviceId}">${cam.label || `كاميرا ${i+1}`}</option>`
  ).join('');
  // اختار آخر كاميرا (غالباً الخلفية أو USB)
  if (availableCameras.length > 0)
    sel.value = availableCameras[availableCameras.length - 1].deviceId;
}

// ── فتح Scanner للـ Inventory ────────────────
async function openInvScanner() {
  activeScanner = 'inv';
  document.getElementById('inv-scanner-overlay').classList.add('open');
  document.getElementById('inv-scan-result').style.display = 'none';
  document.getElementById('inv-manual-barcode').value = '';

  // طلب الإذن أولاً
  try {
    await navigator.mediaDevices.getUserMedia({ video: true });
  } catch(e) {
    toast('⚠️ لم يتم السماح بالكاميرا — تأكد من الإذن في المتصفح');
    return;
  }

  const cameras = await getCameras();
  if (cameras.length === 0) {
    toast('⚠️ لم يتم اكتشاف أي كاميرا');
    return;
  }
  populateCameraSelect('inv');
  startQuagga('inv');
}

function closeInvScanner() {
  stopQuagga();
  document.getElementById('inv-scanner-overlay').classList.remove('open');
  activeScanner = null;
  editScanMode  = false;
}

// ── فتح Scanner للـ POS ──────────────────────
async function openPosScanner() {
  activeScanner = 'pos';
  document.getElementById('pos-scanner-overlay').classList.add('open');
  document.getElementById('pos-scan-result').style.display = 'none';
  document.getElementById('pos-manual-barcode').value = '';

  try {
    await navigator.mediaDevices.getUserMedia({ video: true });
  } catch(e) {
    toast('⚠️ لم يتم السماح بالكاميرا — تأكد من الإذن في المتصفح');
    return;
  }

  const cameras = await getCameras();
  if (cameras.length === 0) { toast('⚠️ لم يتم اكتشاف أي كاميرا'); return; }
  populateCameraSelect('pos');
  startQuagga('pos');
}

function closePosScanner() {
  stopQuagga();
  document.getElementById('pos-scanner-overlay').classList.remove('open');
  activeScanner = null;
}

// ── تغيير الكاميرا ───────────────────────────
function switchCamera(mode) {
  stopQuagga();
  setTimeout(() => startQuagga(mode), 300);
}

// ── تشغيل Quagga ─────────────────────────────
function startQuagga(mode) {
  if (quaggaRunning) stopQuagga();

  const viewportId = `${mode}-scanner-viewport`;
  const camSel     = document.getElementById(`${mode}-camera-select`);
  const deviceId   = camSel ? camSel.value : undefined;
  const hintEl     = document.getElementById(`${mode}-scanner-hint`);
  const lineEl     = document.getElementById(`${mode}-scan-line`);

  const constraints = deviceId
    ? { deviceId: { exact: deviceId } }
    : { facingMode: 'environment' };

  Quagga.init({
    inputStream: {
      name:   'Live',
      type:   'LiveStream',
      target: document.getElementById(viewportId),
      constraints: { ...constraints, width: { ideal: 1280 }, height: { ideal: 720 } }
    },
    locator:  { patchSize: 'medium', halfSample: true },
    numOfWorkers: navigator.hardwareConcurrency || 2,
    frequency: 10,
    decoder: {
      readers: [
        'ean_reader',
        'ean_8_reader',
        'code_128_reader',
        'code_39_reader',
        'code_39_vin_reader',
        'upc_reader',
        'upc_e_reader',
        'i2of5_reader'
      ]
    },
    locate: true
  }, (err) => {
    if (err) {
      if (hintEl) hintEl.innerHTML = `<div style="font-size:1.5rem">❌</div><span>${err.message||'تعذّر فتح الكاميرا'}</span>`;
      console.error('Quagga init error:', err);
      return;
    }
    Quagga.start();
    quaggaRunning = true;
    if (hintEl) hintEl.style.display = 'none';
    if (lineEl) lineEl.style.display = 'block';
  });

  // منع التكرار السريع
  let lastCode = '', lastTime = 0;

  Quagga.onDetected((result) => {
    const code = result.codeResult.code;
    const now  = Date.now();
    if (!code || code === lastCode && now - lastTime < 2500) return;
    lastCode = code; lastTime = now;

    // صوت بيب
    playBeep();

    if (mode === 'inv') handleInvScan(code);
    else                handlePosScan(code);
  });
}

function stopQuagga() {
  if (!quaggaRunning) return;
  try {
    Quagga.offDetected();
    Quagga.stop();
  } catch(e) {}
  quaggaRunning = false;

  // إخفاء خط المسح
  ['inv','pos'].forEach(m => {
    const l = document.getElementById(`${m}-scan-line`);
    if (l) l.style.display = 'none';
    const h = document.getElementById(`${m}-scanner-hint`);
    if (h) h.style.display = 'flex';
  });
}

// ── معالجة نتيجة Inventory ───────────────────
function handleInvScan(code) {
  const resEl = document.getElementById('inv-scan-result');
  resEl.textContent = `✅ تم مسح: ${code}`;
  resEl.style.display = 'block';

  if (editScanMode) {
    // ضع الباركود في edit modal وارجع له
    stopQuagga();
    document.getElementById('inv-scanner-overlay').classList.remove('open');
    document.getElementById('edit-barcode').value = code;
    document.getElementById('edit-overlay').classList.add('open');
    editScanMode  = false;
    activeScanner = null;
  } else {
    // ضع الباركود في حقل الإضافة
    document.getElementById('inv-barcode').value = code;
    const displayEl = document.getElementById('inv-barcode-display');
    displayEl.innerHTML = `<span style="background:#d1fae5;color:#059669;padding:4px 12px;border-radius:20px;font-size:.85rem;font-weight:700">🔖 ${code}</span>`;
    displayEl.style.display = 'block';

    // إغلاق بعد ثانية
    setTimeout(() => {
      stopQuagga();
      document.getElementById('inv-scanner-overlay').classList.remove('open');
      activeScanner = null;
      toast(`✅ باركود جاهز: ${code}`);
    }, 1000);
  }
}

// ── معالجة نتيجة POS ─────────────────────────
function handlePosScan(code) {
  const p = allProducts.find(x => x.barcode === code && x.qty > 0);
  const resEl = document.getElementById('pos-scan-result');

  if (p) {
    const name = getLang()==='en' ? (p.name_en||p.name) : p.name;
    resEl.style.background = '#d1fae5';
    resEl.style.color      = '#059669';
    resEl.textContent      = `✅ أُضيف: ${name}`;
    resEl.style.display    = 'block';
    addToCart(p.id);
    playBeep();

    // إغلاق بعد ثانية
    setTimeout(() => {
      stopQuagga();
      document.getElementById('pos-scanner-overlay').classList.remove('open');
      activeScanner = null;
    }, 1000);
  } else {
    resEl.style.background = '#fee2e2';
    resEl.style.color      = '#dc2626';
    resEl.textContent      = `⚠️ باركود غير موجود: ${code}`;
    resEl.style.display    = 'block';
    playBeep(true);
  }
}

// ── Manual barcode input ──────────────────────
function confirmManualBarcode(mode) {
  const inputId = `${mode}-manual-barcode`;
  const code    = document.getElementById(inputId).value.trim();
  if (!code) return;
  document.getElementById(inputId).value = '';
  if (mode === 'inv') handleInvScan(code);
  else                handlePosScan(code);
}

// ── USB / Keyboard Scanner support ───────────
// USB scanners بتشتغل زي keyboard — بتكتب الباركود وتضغط Enter
document.addEventListener('DOMContentLoaded', () => {
  let buffer = '', timer = null;

  document.addEventListener('keydown', (e) => {
    if (['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)) return;
    if (e.key === 'Enter') {
      if (buffer.length > 3) {
        // لو صفحة POS
        if (typeof addToCartByBarcode === 'function') {
          addToCartByBarcode(buffer.trim());
        }
        // لو صفحة Inventory
        else if (document.getElementById('inv-barcode')) {
          document.getElementById('inv-barcode').value = buffer.trim();
          const d = document.getElementById('inv-barcode-display');
          d.innerHTML = `<span style="background:#d1fae5;color:#059669;padding:4px 12px;border-radius:20px;font-size:.85rem;font-weight:700">🔖 ${buffer.trim()}</span>`;
          d.style.display = 'block';
          toast(`🔖 باركود: ${buffer.trim()}`);
        }
      }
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

// ── Beep Sound ────────────────────────────────
function playBeep(error = false) {
  try {
    const ctx  = new (window.AudioContext || window.webkitAudioContext)();
    const osc  = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = error ? 300 : 880;
    osc.type = 'square';
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (error ? 0.4 : 0.15));
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + (error ? 0.4 : 0.15));
  } catch(e) {}
}

// ── INIT ──────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  checkAuth();
  loadProducts();
});
function onLangChange() { renderInventory(); }