// ================================================================
// FINANCE & TREASURY CENTER — v2.8 (Complete with Master Akun & Account Integration)
// NAB ERP System — PT Nusantara Alkesindo Berdikari
// ================================================================

const SUPABASE_URL = "https://vwhqesnfmbkstivudyne.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_bt6cOCXJPNB0tzdIM9V9PQ_1S2VospR";

let _supabase = null;
try {
  if (typeof window.supabase !== 'undefined' && typeof window.supabase.createClient === 'function') {
    _supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    console.log('[Finance & Treasury] ✓ Supabase siap');
  } else {
    console.error('[Finance & Treasury] ✗ Supabase SDK gagal load');
  }
} catch (e) { console.error('[Finance & Treasury] Init error:', e); }

// ================================================================
// STATE MANAGEMENT
// ================================================================
let currentSession = {};
let userAccessLevel = 'NONE';

let globalPOs = [];             // purchase_orders (APPROVED Owner)
let globalPayments = [];        // payment_records
let globalARInvoices = [];      // ar_invoices
let globalCollections = [];     // collection_logs
let globalPettyCash = [];       // petty_cash_transactions
let globalTreasuryAccs = [];    // treasury_accounts
let globalBankMutasi = [];      // bank_mutasi_staging
let globalFinDocs = [];         // finance_documents
let globalBankAdmin = [];       // bank_administrations
let globalUtilities = [];       // utility_bills
let globalMasterAkuns = [];     // master_accounts (Chart of Accounts)

let currentPayPO = null;

const FINANCE_ALLOWED_ROLES = ['FINANCE', 'ADMIN', 'SUPERADMIN', 'DIRECTOR', 'OWNER', 'MANAGER', 'PIMPINAN', 'TREASURY'];

// ================================================================
// ACCESS CONTROL & SESSION
// ================================================================
function loadUserSession() {
  try {
    const saved = localStorage.getItem('currentUser');
    if (saved) currentSession = JSON.parse(saved) || {};
  } catch (e) { currentSession = {}; }

  if (!currentSession || !currentSession.user_id) {
    userAccessLevel = 'NONE';
    return;
  }

  const roles = (currentSession.roles || []).map(r => String(r).toUpperCase());
  if (currentSession.role) roles.push(String(currentSession.role).toUpperCase());
  const perms = currentSession.permissions || [];
  const finPerm = perms.find(p => String(p.menu || '').toLowerCase() === 'finance' || String(p.menu || '').toLowerCase() === 'treasury');

  if (roles.some(r => FINANCE_ALLOWED_ROLES.includes(r)) || finPerm) {
    userAccessLevel = finPerm ? String(finPerm.access).toUpperCase() : 'FULL';
    if (userAccessLevel === 'NONE') userAccessLevel = 'FULL';
  } else {
    userAccessLevel = 'NONE';
  }
}

function renderUserWidget() {
  const nameEl = document.getElementById('userNameDisplay');
  const roleEl = document.getElementById('userRoleDisplay');
  const avEl = document.getElementById('userAvatar');
  const fullName = currentSession.full_name || currentSession.username || 'GUEST';
  if (nameEl) nameEl.textContent = fullName;
  if (roleEl) {
    const roles = (currentSession.roles || []).join(', ') || currentSession.role || 'FINANCE & TREASURY';
    roleEl.textContent = roles.toUpperCase();
  }
  if (avEl) avEl.textContent = fullName.charAt(0).toUpperCase();
}

function getCurrentUserName() {
  return currentSession.username || currentSession.full_name || 'FINANCE_USER';
}

function blockEntirePage() {
  document.body.innerHTML = `
    <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;
      background:linear-gradient(145deg,#0B1120,#0F172A);font-family:'Inter',sans-serif;
      color:#E9EDF2;padding:2rem;">
      <div style="max-width:540px;width:100%;text-align:center;padding:3rem 2rem;
        background:rgba(17,24,39,0.9);border:2px solid rgba(239,68,68,0.5);
        border-radius:24px;box-shadow:0 25px 60px -15px rgba(0,0,0,0.7);">
        <div style="width:100px;height:100px;margin:0 auto 1.5rem;border-radius:50%;
          background:rgba(239,68,68,0.15);border:2px solid rgba(239,68,68,0.4);
          display:flex;align-items:center;justify-content:center;">
          <i class="fas fa-ban" style="font-size:3rem;color:#EF4444;"></i>
        </div>
        <h1 style="font-size:1.8rem;margin-bottom:0.8rem;color:#FCA5A5;">🚫 AKSES DITOLAK</h1>
        <p style="font-size:1rem;color:#94A3B8;line-height:1.6;margin-bottom:1rem;">
          Akun <strong style="color:#FCD34D;">${escapeHtml(currentSession.username || 'GUEST')}</strong>
          tidak memiliki akses ke Modul Finance & Treasury PT Nusantara Alkesindo Berdikari.
        </p>
        <p style="font-size:0.85rem;color:#64748B;">Hubungi Administrator untuk meminta akses.</p>
        <div style="margin-top:2rem;display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
          <button onclick="window.location.href='Mainmenu.html'" style="
            padding:10px 24px;border-radius:40px;background:rgba(59,130,246,0.2);
            border:1px solid #3B82F6;color:#93C5FD;font-weight:600;cursor:pointer;
            font-family:inherit;display:inline-flex;align-items:center;gap:8px;">
            <i class="fas fa-arrow-left"></i> Menu Utama
          </button>
          <button onclick="localStorage.removeItem('currentUser');window.location.href='index.html';"
            style="padding:10px 24px;border-radius:40px;background:rgba(239,68,68,0.15);
            border:1px solid #EF4444;color:#FCA5A5;font-weight:600;cursor:pointer;
            font-family:inherit;display:inline-flex;align-items:center;gap:8px;">
            <i class="fas fa-sign-out-alt"></i> Logout
          </button>
        </div>
      </div>
    </div>`;
}

// ================================================================
// HELPERS & FORMATTING
// ================================================================
function showLoading(show = true) {
  const el = document.getElementById('loadingOverlay');
  if (el) el.style.display = show ? 'flex' : 'none';
}

function showMessage(msg, isError = false) {
  const c = document.getElementById('msgContainer');
  if (!c) return;
  c.innerHTML = `<div class="${isError ? 'msg-error' : 'msg-success'}">${msg}</div>`;
  setTimeout(() => { c.innerHTML = ''; }, 6000);
}

function escapeHtml(s) {
  if (s == null) return '';
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}

function formatRupiah(n) {
  return 'Rp ' + Number(n || 0).toLocaleString('id-ID');
}

function formatDate(d) {
  if (!d) return '-';
  try { return new Date(d).toLocaleDateString('id-ID', {day:'2-digit',month:'short',year:'numeric'}); }
  catch { return d; }
}

function daysBetween(dateA, dateB) {
  if (!dateA) return 0;
  const a = new Date(dateA);
  const b = dateB ? new Date(dateB) : new Date();
  return Math.max(0, Math.ceil((b - a) / (1000*60*60*24)));
}

function getTodayISO() {
  return new Date().toISOString().slice(0, 10);
}

function normalizePOType(t) {
  const s = String(t || 'UMUM').toUpperCase().trim();
  if (s === 'IMPOR' || s === 'INTERNATIONAL') return 'INTERNASIONAL';
  return s || 'UMUM';
}

// ================================================================
// INITIALIZATION & EVENT LISTENERS
// ================================================================
function initApp() {
  console.log('[Finance & Treasury] initApp — v2.8');
  loadUserSession();

  if (userAccessLevel === 'NONE') {
    renderUserWidget();
    blockEntirePage();
    return;
  }

  renderUserWidget();

  // Handler tab tambahan
  const container = document.getElementById('tabHeaders');
  if (container && !container.dataset.bound) {
    container.dataset.bound = '1';
    container.addEventListener('click', (e) => {
      const btn = e.target.closest('.tab-item');
      if (!btn) return;
      e.preventDefault();
      const targetId = btn.getAttribute('data-tab');
      if (!targetId) return;

      document.querySelectorAll('.tab-item').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active-panel'));
      btn.classList.add('active');
      const panel = document.getElementById(targetId);
      if (panel) panel.classList.add('active-panel');

      if (targetId === 'tabFinUtility' && typeof renderUtility === 'function') renderUtility();
      if (targetId === 'tabMasterAkun' && typeof renderMasterAkun === 'function') renderMasterAkun();
    });
  }

  const histFrom = document.getElementById('histFilterFrom');
  if (histFrom && !histFrom.value) {
    const d = new Date();
    d.setDate(1);
    histFrom.value = d.toISOString().slice(0, 10);
  }

  if (_supabase) {
    loadAllData();
  } else {
    showMessage('Supabase belum siap. Periksa koneksi CDN.', true);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}

// ================================================================
// SAFE QUERY HELPER
// ================================================================
async function safeQuery(table, selectStr, orderCol, ascending = false) {
  try {
    const { data, error } = await _supabase.from(table).select(selectStr).order(orderCol, { ascending });
    if (error) throw error;
    return data || [];
  } catch (e) {
    console.warn(`[Finance] Tabel '${table}' belum ada atau kosong:`, e.message);
    return [];
  }
}

// ================================================================
// DATA SYNCHRONIZATION & FETCHING
// ================================================================
async function loadAllData() {
  if (!_supabase) return;
  showLoading(true);
  try {
    const [rPO, rPay] = await Promise.all([
      _supabase.from('purchase_orders').select('*').eq('approval_status', 'APPROVED').order('created_at', { ascending: false }),
      _supabase.from('payment_records').select('*').order('payment_date', { ascending: false })
    ]);

    globalPOs = rPO.error ? [] : (rPO.data || []);
    globalPayments = rPay.error ? [] : (rPay.data || []);

    globalARInvoices = await safeQuery('ar_invoices', '*', 'tanggal_invoice', false);
    globalCollections = await safeQuery('collection_logs', '*', 'follow_up_date', false);
    globalPettyCash = await safeQuery('petty_cash_transactions', '*', 'transaction_date', false);
    globalTreasuryAccs = await safeQuery('treasury_accounts', '*', 'bank_name', true);
    globalBankMutasi = await safeQuery('bank_mutasi_staging', '*', 'transaction_date', false);
    globalFinDocs = await safeQuery('finance_documents', '*', 'document_date', false);
    globalBankAdmin = await safeQuery('bank_administrations', '*', 'submission_date', false);
    globalUtilities = await safeQuery('utility_bills', '*', 'billing_month', false);
    globalMasterAkuns = await safeQuery('master_accounts', '*', 'no_akun', true);

    syncPaymentTotals();

    renderDashboardKPIs();
    renderPOInbox();
    renderPaymentHistory();
    renderVendorSummary();
    renderARBilling();
    renderCollection();
    renderPettyCash();
    renderTreasury();
    renderBankReconciliation();
    renderFinanceDocuments();
    renderBankAdmin();
    renderUtility();
    renderMasterAkun();
    updateSidebarBadges();

  } catch (e) {
    console.error('[Finance] Load error:', e);
    showMessage('Gagal memuat data modul: ' + e.message, true);
  } finally {
    showLoading(false);
  }
}

function syncPaymentTotals() {
  globalPOs.forEach(po => {
    const relatedPays = globalPayments.filter(p => String(p.po_number) === String(po.po_number));
    if (relatedPays.length === 0) {
      po._computedPaid = Number(po.payment_amount) || 0;
      return;
    }
    po._computedPaid = relatedPays.reduce((s, p) => s + (Number(p.payment_amount) || 0), 0);
  });
}

function getPaidAmount(po) {
  return po._computedPaid != null ? po._computedPaid : (Number(po.payment_amount) || 0);
}
function getGrandTotal(po) { return Number(po.grand_total) || 0; }
function getSisa(po) { return Math.max(0, getGrandTotal(po) - getPaidAmount(po)); }
function getPaymentStatus(po) {
  const paid = getPaidAmount(po);
  const total = getGrandTotal(po);
  if (paid <= 0) return 'UNPAID';
  if (paid >= total - 0.01) return 'LUNAS';
  return 'DP';
}
function isOverdue(po) {
  if (getPaymentStatus(po) === 'LUNAS') return false;
  const startDate = po.approved_at || po.po_date || po.created_at;
  return startDate ? daysBetween(startDate) > 30 : false;
}

// ================================================================
// MODULE 1: DASHBOARD & COMPREHENSIVE KPI
// ================================================================
function renderDashboardKPIs() {
  const unpaidPOs = globalPOs.filter(po => getGrandTotal(po) > 0 && getPaymentStatus(po) !== 'LUNAS');
  const outstandingTotal = unpaidPOs.reduce((s, po) => s + getSisa(po), 0);

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
  const paidThisMonth = globalPayments
    .filter(p => String(p.payment_date || '') >= monthStart)
    .reduce((s, p) => s + (Number(p.payment_amount) || 0), 0);

  let totalAging = 0, countAging = 0;
  unpaidPOs.forEach(po => {
    const startDate = po.approved_at || po.po_date || po.created_at;
    if (startDate) { totalAging += daysBetween(startDate); countAging++; }
  });
  const avgAging = countAging > 0 ? (totalAging / countAging).toFixed(1) : 0;

  const arTotal = globalARInvoices.reduce((s, inv) => s + Math.max(0, (Number(inv.invoice_value) || 0) - (Number(inv.nilai_dibayar) || 0)), 0);

  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('kpiOutstandingCount', unpaidPOs.length);
  setTxt('kpiOutstandingTotal', formatRupiah(outstandingTotal));
  setTxt('kpiPaidThisMonth', formatRupiah(paidThisMonth));
  setTxt('kpiAvgAging', avgAging + ' Hari');
  setTxt('kpiAROutstanding', formatRupiah(arTotal));

  renderAgingChart(unpaidPOs);
}

function renderAgingChart(unpaidPOs) {
  const buckets = { '0-7': 0, '8-30': 0, '31-60': 0, '60+': 0 };
  unpaidPOs.forEach(po => {
    const startDate = po.approved_at || po.po_date || po.created_at;
    if (!startDate) return;
    const aging = daysBetween(startDate);
    if (aging <= 7) buckets['0-7']++;
    else if (aging <= 30) buckets['8-30']++;
    else if (aging <= 60) buckets['31-60']++;
    else buckets['60+']++;
  });

  const vals = [buckets['0-7'], buckets['8-30'], buckets['31-60'], buckets['60+']];
  const max = Math.max(...vals, 1);
  const container = document.getElementById('agingChart');
  if (!container) return;

  container.innerHTML = vals.map((v, i) => {
    const pct = Math.round((v / max) * 100);
    const labels = ['0-7 hari', '8-30 hari', '31-60 hari', '60+ hari'];
    return `
      <div class="chart-bar">
        <div class="val">${v}</div>
        <div class="bar" style="height:${Math.max(pct, 4)}%;"></div>
        <div class="lbl">${labels[i]}</div>
      </div>`;
  }).join('');
}

// ================================================================
// MODULE 2: AP & PAYMENT
// ================================================================
function renderPOInbox() {
  const tbody = document.getElementById('tableBodyPOInbox');
  if (!tbody) return;

  const unpaidPOs = globalPOs.filter(po => getGrandTotal(po) > 0 && getPaymentStatus(po) !== 'LUNAS');
  const countByStatus = (st) => unpaidPOs.filter(po => getPaymentStatus(po) === st).length;
  const overdueCount = unpaidPOs.filter(po => isOverdue(po)).length;
  const totalOutstanding = unpaidPOs.reduce((s, po) => s + getSisa(po), 0);

  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('inboxStatUnpaid', countByStatus('UNPAID'));
  setTxt('inboxStatDP', countByStatus('DP'));
  setTxt('inboxStatOverdue', overdueCount);
  setTxt('inboxStatTotal', formatRupiah(totalOutstanding));

  const fType = (document.getElementById('inboxFilterType')?.value || '').toUpperCase();
  const fStatus = (document.getElementById('inboxFilterStatus')?.value || '').toUpperCase();
  const search = (document.getElementById('inboxSearch')?.value || '').trim().toUpperCase();

  let list = unpaidPOs.slice();
  if (fType) list = list.filter(po => normalizePOType(po.po_type) === normalizePOType(fType));
  if (fStatus === 'OVERDUE') list = list.filter(po => isOverdue(po));
  else if (fStatus) list = list.filter(po => getPaymentStatus(po) === fStatus);
  if (search) list = list.filter(po => String(po.po_number || '').toUpperCase().includes(search) || String(po.supplier || '').toUpperCase().includes(search));

  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="11" class="text-center text-muted">Tidak ada PO menunggu pembayaran. 🎉</td></tr>`;
    return;
  }

  tbody.innerHTML = list.map(po => {
    const paid = getPaidAmount(po);
    const total = getGrandTotal(po);
    const sisa = getSisa(po);
    const status = getPaymentStatus(po);
    const startDate = po.approved_at || po.po_date || po.created_at;
    const aging = daysBetween(startDate);
    const agingColor = aging > 60 ? '#EF4444' : aging > 30 ? '#F59E0B' : '#6EE7B7';

    let statusChip = status === 'UNPAID' ? (isOverdue(po) ? `<span class="status-chip status-OVERDUE">🔴 OVERDUE</span>` : `<span class="status-chip status-UNPAID">🔴 UNPAID</span>`)
                   : (isOverdue(po) ? `<span class="status-chip status-OVERDUE">🟡 OVERDUE</span>` : `<span class="status-chip status-DP">🟡 DP</span>`);

    const poTypeNorm = normalizePOType(po.po_type);
    const approvedCell = po.approved_at ? `<strong style="font-size:0.72rem;">${escapeHtml(po.approved_by || '-')}</strong><br><small style="color:#94A3B8;">${formatDate(po.approved_at)}</small>` : '—';

    return `
      <tr>
        <td><strong style="color:#FCD34D;">${escapeHtml(po.po_number)}</strong></td>
        <td>${formatDate(po.po_date || po.created_at)}</td>
        <td>${escapeHtml(po.supplier || '-')}</td>
        <td style="color:${poTypeNorm === 'INTERNASIONAL' ? '#C4B5FD' : '#93C5FD'};">${poTypeNorm}</td>
        <td>${formatRupiah(total)}</td>
        <td style="color:#6EE7B7;">${formatRupiah(paid)}</td>
        <td style="color:#FCA5A5; font-weight:700;">${formatRupiah(sisa)}</td>
        <td style="color:${agingColor};">${aging} hr</td>
        <td>${approvedCell}</td>
        <td>${statusChip}</td>
        <td>
          <button type="button" class="btn-success btn-sm" onclick="openPaymentModal('${escapeHtml(po.po_number)}')"><i class="fas fa-money-bill-wave"></i> Bayar</button>
          <button type="button" class="btn-secondary btn-sm" onclick="viewPODetail('${escapeHtml(po.po_number)}')"><i class="fas fa-eye"></i></button>
        </td>
      </tr>`;
  }).join('');
}

function updateSidebarBadges() {
  const badge = document.getElementById('sidebarInboxBadge');
  if (!badge) return;
  const cnt = globalPOs.filter(po => getGrandTotal(po) > 0 && getPaymentStatus(po) !== 'LUNAS' && po.approval_status === 'APPROVED').length;
  if (cnt > 0) { badge.textContent = cnt; badge.style.display = 'inline-block'; }
  else { badge.style.display = 'none'; }
}

function openPaymentModal(poNumber) {
  const po = globalPOs.find(p => String(p.po_number) === String(poNumber));
  if (!po) return;
  currentPayPO = po;

  document.getElementById('payPONumberHidden').value = po.po_number;
  document.getElementById('payPONumber').textContent = po.po_number;
  document.getElementById('payInfoSupplier').textContent = po.supplier || '-';
  document.getElementById('payInfoType').textContent = normalizePOType(po.po_type);
  document.getElementById('payInfoGrandTotal').textContent = formatRupiah(getGrandTotal(po));
  document.getElementById('payInfoPaid').textContent = formatRupiah(getPaidAmount(po));
  document.getElementById('payInfoSisa').textContent = formatRupiah(getSisa(po));
  document.getElementById('payDate').value = getTodayISO();
  document.getElementById('payAmount').value = getSisa(po);
  document.getElementById('payAmount').max = getSisa(po);

  // Populate Master Akun Dropdown
  const accSelect = document.getElementById('payAccount');
  if (accSelect) {
    if (globalMasterAkuns.length === 0) {
      accSelect.innerHTML = `<option value="">-- Belum ada Master Akun --</option>`;
    } else {
      accSelect.innerHTML = `<option value="">-- Pilih Akun Pembayaran --</option>` +
        globalMasterAkuns.map(acc => `<option value="${escapeHtml(acc.no_akun)}">${escapeHtml(acc.no_akun)} — ${escapeHtml(acc.nama_akun)} (${escapeHtml(acc.tipe_akun)})</option>`).join('');
    }
  }

  document.getElementById('paymentModal').classList.add('show');
}

function closePaymentModal() {
  document.getElementById('paymentModal').classList.remove('show');
  currentPayPO = null;
}

async function savePayment() {
  if (!currentPayPO) return;
  const poNumber = currentPayPO.po_number;
  const paymentDate = document.getElementById('payDate').value;
  const paymentAmount = parseFloat(document.getElementById('payAmount').value) || 0;
  const paymentMethod = document.getElementById('payMethod').value;
  const bankName = document.getElementById('payBank').value.trim();
  const paymentReference = document.getElementById('payReference').value.trim();
  const noAkun = document.getElementById('payAccount')?.value || '';
  const notes = document.getElementById('payNotes').value.trim();

  if (!paymentDate || paymentAmount <= 0 || !paymentReference) {
    showMessage('Mohon lengkapi tanggal, nominal (>0), dan No. Referensi!', true);
    return;
  }

  if (!noAkun) {
    showMessage('Mohon pilih Akun Pembayaran (Master Akun) terlebih dahulu!', true);
    return;
  }

  const sisa = getSisa(currentPayPO);
  if (paymentAmount > sisa + 0.01) {
    showMessage('Nominal melebihi sisa tagihan!', true);
    return;
  }

  showLoading(true);
  try {
    const paymentId = `PAY-${Date.now().toString().slice(-10)}`;
    const userName = getCurrentUserName();
    const nowStr = new Date().toISOString();

    await _supabase.from('payment_records').insert([{
      payment_id: paymentId, po_number: poNumber, po_id: currentPayPO.po_id || null,
      supplier_name: currentPayPO.supplier || null, payment_date: paymentDate,
      payment_amount: paymentAmount, payment_method: paymentMethod,
      payment_reference: paymentReference, bank_name: bankName || null,
      no_akun: noAkun, notes: notes || null, paid_by: userName, created_at: nowStr
    }]);

    const { data: allPays } = await _supabase.from('payment_records').select('payment_amount').eq('po_number', poNumber);
    const newPaidTotal = (allPays || []).reduce((s, p) => s + (Number(p.payment_amount) || 0), 0);
    const newStatus = newPaidTotal >= getGrandTotal(currentPayPO) - 0.01 ? 'LUNAS' : (newPaidTotal > 0 ? 'DP' : 'UNPAID');

    await _supabase.from('purchase_orders').update({
      payment_amount: newPaidTotal, payment_status: newStatus, updated_at: nowStr,
      finance_paid_by: userName, ...(newStatus === 'LUNAS' ? { finance_paid_at: nowStr } : {})
    }).eq('po_number', poNumber);

    showMessage(`✅ Pembayaran berhasil dicatat. Status PO: ${newStatus}`, false);
    closePaymentModal();
    loadAllData();
  } catch (e) {
    showMessage('Gagal simpan pembayaran: ' + e.message, true);
  } finally {
    showLoading(false);
  }
}

function renderPaymentHistory() {
  const tbody = document.getElementById('tableBodyPaymentHistory');
  if (!tbody) return;
  const fFrom = document.getElementById('histFilterFrom')?.value || '';
  const fTo = document.getElementById('histFilterTo')?.value || '';
  const search = (document.getElementById('histSearch')?.value || '').trim().toUpperCase();

  let list = globalPayments.slice();
  if (fFrom) list = list.filter(p => String(p.payment_date || '') >= fFrom);
  if (fTo) list = list.filter(p => String(p.payment_date || '') <= fTo);
  if (search) list = list.filter(p => String(p.po_number || '').toUpperCase().includes(search) || String(p.supplier_name || '').toUpperCase().includes(search));

  const cEl = document.getElementById('histStatCount');
  const aEl = document.getElementById('histStatAmount');
  if (cEl) cEl.textContent = list.length;
  if (aEl) aEl.textContent = formatRupiah(list.reduce((s, p) => s + (Number(p.payment_amount) || 0), 0));

  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="10" class="text-center text-muted">Belum ada riwayat pembayaran.</td></tr>`;
    return;
  }

  tbody.innerHTML = list.map(p => `
    <tr>
      <td>${formatDate(p.payment_date)}</td>
      <td><strong style="color:#FCD34D;">${escapeHtml(p.po_number)}</strong></td>
      <td>${escapeHtml(p.supplier_name || '-')}</td>
      <td style="color:#6EE7B7; font-weight:700;">${formatRupiah(p.payment_amount)}</td>
      <td>${escapeHtml(p.payment_method || '-')} (${escapeHtml(p.no_akun || 'Akun Default')})</td>
      <td>${escapeHtml(p.payment_reference || '-')}</td>
      <td>${escapeHtml(p.bank_name || '-')}</td>
      <td>${escapeHtml(p.paid_by || '-')}</td>
      <td>${escapeHtml(p.notes || '-')}</td>
      <td><button type="button" class="btn-danger btn-sm" onclick="deletePayment('${escapeHtml(p.payment_id)}')"><i class="fas fa-trash"></i></button></td>
    </tr>`).join('');
}

async function deletePayment(paymentId) {
  if (!confirm('Hapus riwayat pembayaran ini? Status PO akan disesuaikan.')) return;
  showLoading(true);
  try {
    const pay = globalPayments.find(p => String(p.payment_id) === String(paymentId));
    if (!pay) return;
    await _supabase.from('payment_records').delete().eq('payment_id', paymentId);

    const { data: remain } = await _supabase.from('payment_records').select('payment_amount').eq('po_number', pay.po_number);
    const newPaid = (remain || []).reduce((s, p) => s + (Number(p.payment_amount) || 0), 0);
    const po = globalPOs.find(p => String(p.po_number) === String(pay.po_number));
    const newStatus = newPaid >= getGrandTotal(po) - 0.01 ? 'LUNAS' : (newPaid > 0 ? 'DP' : 'UNPAID');

    await _supabase.from('purchase_orders').update({ payment_amount: newPaid, payment_status: newStatus }).eq('po_number', pay.po_number);
    showMessage('✅ Pembayaran berhasil dihapus.', false);
    loadAllData();
  } catch (e) {
    showMessage('Gagal hapus: ' + e.message, true);
  } finally {
    showLoading(false);
  }
}

function clearHistoryFilter() {
  const f = document.getElementById('histFilterFrom');
  const t = document.getElementById('histFilterTo');
  const s = document.getElementById('histSearch');
  if (f) f.value = '';
  if (t) t.value = '';
  if (s) s.value = '';
  renderPaymentHistory();
}

function renderVendorSummary() {
  const tbody = document.getElementById('tableBodyVendorSummary');
  if (!tbody) return;
  const map = {};
  globalPOs.forEach(po => {
    const v = String(po.supplier || '-').trim();
    if (!map[v]) map[v] = { totalPO: 0, grandTotal: 0, paidTotal: 0 };
    map[v].totalPO++;
    map[v].grandTotal += getGrandTotal(po);
    map[v].paidTotal += getPaidAmount(po);
  });

  const list = Object.keys(map).map(v => {
    const d = map[v];
    const outstanding = Math.max(0, d.grandTotal - d.paidTotal);
    const percentPaid = d.grandTotal > 0 ? Math.round((d.paidTotal / d.grandTotal) * 100) : 100;
    return { vendor: v, ...d, outstanding, percentPaid, status: outstanding > 0 ? (percentPaid >= 50 ? 'PARTIAL' : 'UNPAID') : 'LUNAS' };
  }).sort((a, b) => b.outstanding - a.outstanding);

  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="text-center text-muted">Belum ada data vendor.</td></tr>`;
    return;
  }

  tbody.innerHTML = list.map(v => `
    <tr>
      <td><strong style="color:#93C5FD;">${escapeHtml(v.vendor)}</strong></td>
      <td class="text-center">${v.totalPO}</td>
      <td>${formatRupiah(v.grandTotal)}</td>
      <td style="color:#6EE7B7;">${formatRupiah(v.paidTotal)}</td>
      <td style="color:${v.outstanding > 0 ? '#FCA5A5' : '#6EE7B7'}; font-weight:700;">${formatRupiah(v.outstanding)}</td>
      <td class="text-center">${v.percentPaid}%</td>
      <td><span class="status-chip status-${v.status === 'PARTIAL' ? 'DP' : v.status}">${v.status}</span></td>
    </tr>`).join('');
}

function viewPODetail(poNumber) {
  const po = globalPOs.find(p => String(p.po_number) === String(poNumber));
  if (!po) return;
  const payments = globalPayments.filter(p => String(p.po_number) === poNumber);
  document.getElementById('detailPONumber').textContent = po.po_number;

  const paymentsHtml = payments.length === 0 ? `<tr><td colspan="4" class="text-center text-muted">Belum ada pembayaran</td></tr>` :
    payments.map(p => `<tr><td>${formatDate(p.payment_date)}</td><td style="color:#6EE7B7;">${formatRupiah(p.payment_amount)}</td><td>${escapeHtml(p.payment_method)} (${escapeHtml(p.no_akun || '-')})</td><td>${escapeHtml(p.payment_reference)}</td></tr>`).join('');

  document.getElementById('detailPOBody').innerHTML = `
    <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:1rem;">
      <div><span style="color:#94A3B8;font-size:0.7rem;">SUPPLIER</span><br><strong>${escapeHtml(po.supplier)}</strong></div>
      <div><span style="color:#94A3B8;font-size:0.7rem;">TIPE PO</span><br><strong>${normalizePOType(po.po_type)}</strong></div>
      <div><span style="color:#94A3B8;font-size:0.7rem;">GRAND TOTAL</span><br><strong style="color:#93C5FD;">${formatRupiah(getGrandTotal(po))}</strong></div>
      <div><span style="color:#94A3B8;font-size:0.7rem;">SISA TAGIHAN</span><br><strong style="color:#FCA5A5;">${formatRupiah(getSisa(po))}</strong></div>
    </div>
    <div style="font-size:0.85rem; font-weight:700; color:#93C5FD; margin-bottom:0.5rem;">Riwayat Pembayaran</div>
    <table class="service-table"><thead><tr><th>TANGGAL</th><th>NOMINAL</th><th>METODE & AKUN</th><th>REFERENSI</th></tr></thead><tbody>${paymentsHtml}</tbody></table>
  `;
  document.getElementById('poDetailModal').classList.add('show');
}
function closePODetailModal() { document.getElementById('poDetailModal').classList.remove('show'); }

// ================================================================
// MODULE 3: AR & BILLING
// ================================================================
function renderARBilling() {
  const tbody = document.getElementById('tableBodyARBilling');
  if (!tbody) return;
  const list = globalARInvoices;
  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="10" class="text-center text-muted">Belum ada data AR & Billing.</td></tr>`;
    return;
  }
  tbody.innerHTML = list.map(inv => {
    const sisa = Math.max(0, (Number(inv.invoice_value) || 0) - (Number(inv.nilai_dibayar) || 0));
    return `
      <tr>
        <td><strong style="color:#FCD34D;">${escapeHtml(inv.nomor_invoice)}</strong></td>
        <td>${formatDate(inv.tanggal_invoice)}</td>
        <td>${escapeHtml(inv.nama_pelanggan)}</td>
        <td>${escapeHtml(inv.nomor_so_po || '-')}</td>
        <td>${formatRupiah(inv.invoice_value)}</td>
        <td style="color:#6EE7B7;">${formatRupiah(inv.nilai_dibayar)}</td>
        <td style="color:#FCA5A5; font-weight:700;">${formatRupiah(sisa)}</td>
        <td>${formatDate(inv.tanggal_jatuh_tempo)}</td>
        <td><span class="status-chip status-${inv.status_invoice === 'LUNAS' ? 'LUNAS' : 'UNPAID'}">${inv.status_invoice || 'DRAFT'}</span></td>
        <td><button type="button" class="btn-secondary btn-sm" onclick="openARModal('${inv.id || ''}')"><i class="fas fa-edit"></i></button></td>
      </tr>`;
  }).join('');
}

function openARModal(id = '') {
  document.getElementById('arModal').classList.add('show');
  if (!id) {
    const f = document.getElementById('arForm');
    if (f) f.reset();
    document.getElementById('arId').value = '';
  }
}
function closeARModal() { document.getElementById('arModal').classList.remove('show'); }

async function saveARInvoice() {
  const id = document.getElementById('arId').value;
  const data = {
    nomor_invoice: document.getElementById('arNomorInvoice').value.trim(),
    tanggal_invoice: document.getElementById('arTanggalInvoice').value,
    nama_pelanggan: document.getElementById('arNamaPelanggan').value.trim(),
    npwp_alamat: document.getElementById('arNpwpAlamat').value.trim(),
    nomor_so_po: document.getElementById('arNomorSoPo').value.trim(),
    invoice_value: parseFloat(document.getElementById('arNilaiInvoice').value) || 0,
    tanggal_jatuh_tempo: document.getElementById('arJatuhTempo').value,
    status_invoice: document.getElementById('arStatus').value
  };

  if (!data.nomor_invoice || !data.nama_pelanggan || !data.invoice_value) {
    showMessage('Nomor Invoice, Nama Pelanggan, dan Nilai Invoice wajib diisi!', true);
    return;
  }

  showLoading(true);
  try {
    if (id) {
      await _supabase.from('ar_invoices').update(data).eq('id', id);
    } else {
      await _supabase.from('ar_invoices').insert([data]);
    }
    showMessage('✅ AR Invoice berhasil disimpan.', false);
    closeARModal();
    loadAllData();
  } catch (e) {
    showMessage('Gagal simpan AR: ' + e.message, true);
  } finally {
    showLoading(false);
  }
}

// ================================================================
// MODULE 4: COLLECTION
// ================================================================
function renderCollection() {
  const tbody = document.getElementById('tableBodyCollection');
  if (!tbody) return;
  const list = globalCollections;
  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted">Belum ada catatan aktivitas collection.</td></tr>`;
    return;
  }
  tbody.innerHTML = list.map(c => `
    <tr>
      <td>${formatDate(c.follow_up_date)}</td>
      <td><strong style="color:#FCD34D;">${escapeHtml(c.invoice_id)}</strong></td>
      <td>${escapeHtml(c.pic_collection)}</td>
      <td>${escapeHtml(c.kontak_pelanggan)}</td>
      <td>${escapeHtml(c.metode_follow_up)}</td>
      <td><span class="status-chip status-DP">${escapeHtml(c.hasil_follow_up)}</span></td>
      <td>${c.janji_pembayaran ? formatDate(c.janji_pembayaran) + '<br><strong>' + formatRupiah(c.nominal_janji || 0) + '</strong>' : '-'}</td>
      <td>${escapeHtml(c.alasan_keterlambatan || '-')}</td>
      <td>${escapeHtml(c.pic_collection)}</td>
    </tr>`).join('');
}

function openCollectionModal() { document.getElementById('collectionModal').classList.add('show'); }
function closeCollectionModal() { document.getElementById('collectionModal').classList.remove('show'); }

async function saveCollectionLog() {
  const data = {
    invoice_id: document.getElementById('collInvoiceId').value.trim(),
    pic_collection: document.getElementById('collPic').value.trim(),
    follow_up_date: document.getElementById('collDate').value,
    kontak_pelanggan: document.getElementById('collKontak').value.trim(),
    metode_follow_up: document.getElementById('collMetode').value,
    hasil_follow_up: document.getElementById('collHasil').value,
    janji_pembayaran: document.getElementById('collJanjiDate').value || null,
    nominal_janji: parseFloat(document.getElementById('collJanjiNominal').value) || 0,
    alasan_keterlambatan: document.getElementById('collAlasan').value.trim()
  };

  if (!data.invoice_id || !data.pic_collection) {
    showMessage('Invoice ID dan PIC Collection wajib diisi!', true);
    return;
  }

  showLoading(true);
  try {
    await _supabase.from('collection_logs').insert([data]);
    showMessage('✅ Log Collection berhasil dicatat.', false);
    closeCollectionModal();
    loadAllData();
  } catch (e) {
    showMessage('Gagal simpan collection: ' + e.message, true);
  } finally {
    showLoading(false);
  }
}

// ================================================================
// MODULE 5: PETTY CASH
// ================================================================
function renderPettyCash() {
  const tbody = document.getElementById('tableBodyPettyCash');
  if (!tbody) return;
  const list = globalPettyCash;

  let balance = 5000000;
  list.slice().reverse().forEach(tx => {
    if (tx.jenis === 'TOPUP') balance += Number(tx.nominal) || 0;
    else balance -= Number(tx.nominal) || 0;
  });
  const balEl = document.getElementById('pettyCashBalance');
  if (balEl) balEl.textContent = formatRupiah(balance);

  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted">Belum ada transaksi kas kecil.</td></tr>`;
    return;
  }

  tbody.innerHTML = list.map(tx => `
    <tr>
      <td>${formatDate(tx.transaction_date)}</td>
      <td><strong style="color:#FCD34D;">${escapeHtml(tx.nomor_voucher)}</strong></td>
      <td>${escapeHtml(tx.pemohon)} (${escapeHtml(tx.departemen)})</td>
      <td><span class="status-chip status-DP">${escapeHtml(tx.kategori_biaya)}</span></td>
      <td>${escapeHtml(tx.deskripsi)}</td>
      <td style="color:${tx.jenis === 'TOPUP' ? '#6EE7B7' : '#FCA5A5'}; font-weight:700;">${tx.jenis === 'TOPUP' ? '+' : '-'}${formatRupiah(tx.nominal)}</td>
      <td>${escapeHtml(tx.approval || '-')}</td>
      <td>${escapeHtml(tx.status || 'APPROVED')}</td>
      <td><button type="button" class="btn-danger btn-sm" onclick="deletePettyCash('${tx.id}')"><i class="fas fa-trash"></i></button></td>
    </tr>`).join('');
}

function openPettyCashModal() { document.getElementById('pettyCashModal').classList.add('show'); }
function closePettyCashModal() { document.getElementById('pettyCashModal').classList.remove('show'); }

async function savePettyCash() {
  const data = {
    cash_account_id: 'PC-01',
    transaction_date: document.getElementById('pcDate').value,
    nomor_voucher: document.getElementById('pcVoucher').value.trim(),
    pemohon: document.getElementById('pcPemohon').value.trim(),
    departemen: document.getElementById('pcDept').value.trim(),
    kategori_biaya: document.getElementById('pcKategori').value,
    jenis: document.getElementById('pcJenis').value,
    deskripsi: document.getElementById('pcDeskripsi').value.trim(),
    nominal: parseFloat(document.getElementById('pcNominal').value) || 0,
    approval: getCurrentUserName(),
    status: 'APPROVED'
  };

  if (!data.nomor_voucher || !data.pemohon || data.nominal <= 0) {
    showMessage('Voucher, Pemohon, dan Nominal (>0) wajib diisi!', true);
    return;
  }

  showLoading(true);
  try {
    await _supabase.from('petty_cash_transactions').insert([data]);
    showMessage('✅ Transaksi Kas Kecil berhasil dicatat.', false);
    closePettyCashModal();
    loadAllData();
  } catch (e) {
    showMessage('Gagal simpan kas kecil: ' + e.message, true);
  } finally {
    showLoading(false);
  }
}

async function deletePettyCash(id) {
  if (!confirm('Hapus transaksi kas kecil ini?')) return;
  showLoading(true);
  try {
    await _supabase.from('petty_cash_transactions').delete().eq('id', id);
    showMessage('✅ Transaksi kas kecil dihapus.', false);
    loadAllData();
  } catch (e) {
    showMessage('Gagal hapus: ' + e.message, true);
  } finally {
    showLoading(false);
  }
}

// ================================================================
// MODULE 6: TREASURY
// ================================================================
function renderTreasury() {
  const tbody = document.getElementById('tableBodyTreasury');
  if (!tbody) return;
  const list = globalTreasuryAccs;
  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="text-center text-muted">Belum ada daftar rekening bank perusahaan.</td></tr>`;
    return;
  }
  tbody.innerHTML = list.map(acc => `
    <tr>
      <td><strong style="color:#93C5FD;">${escapeHtml(acc.bank_name)}</strong></td>
      <td>${escapeHtml(acc.account_number)}</td>
      <td>${escapeHtml(acc.account_holder)}</td>
      <td>${escapeHtml(acc.currency || 'IDR')}</td>
      <td style="color:#6EE7B7; font-weight:700;">${formatRupiah(acc.current_balance)}</td>
      <td><span class="status-chip status-LUNAS">AKTIF</span></td>
    </tr>`).join('');
}

function openTreasuryModal() { document.getElementById('treasuryModal').classList.add('show'); }
function closeTreasuryModal() { document.getElementById('treasuryModal').classList.remove('show'); }

async function saveTreasuryAccount() {
  const data = {
    bank_name: document.getElementById('trBankName').value.trim(),
    account_number: document.getElementById('trAccNumber').value.trim(),
    account_holder: document.getElementById('trAccHolder').value.trim(),
    currency: document.getElementById('trCurrency').value,
    current_balance: parseFloat(document.getElementById('trBalance').value) || 0
  };
  if (!data.bank_name || !data.account_number) {
    showMessage('Nama Bank dan No. Rekening wajib diisi!', true);
    return;
  }
  showLoading(true);
  try {
    await _supabase.from('treasury_accounts').insert([data]);
    showMessage('✅ Rekening Bank berhasil ditambahkan.', false);
    closeTreasuryModal();
    loadAllData();
  } catch (e) {
    showMessage('Gagal simpan rekening: ' + e.message, true);
  } finally {
    showLoading(false);
  }
}

// ================================================================
// MODULE 7: BANK RECONCILIATION
// ================================================================
function renderBankReconciliation() {
  const tbody = document.getElementById('tableBodyRecon');
  if (!tbody) return;
  const list = globalBankMutasi;
  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="text-center text-muted">Belum ada data mutasi bank untuk direkonsiliasi.</td></tr>`;
    return;
  }
  tbody.innerHTML = list.map(m => `
    <tr>
      <td>${formatDate(m.transaction_date)}</td>
      <td>${escapeHtml(m.description)}</td>
      <td style="color:#FCA5A5;">${m.debit > 0 ? formatRupiah(m.debit) : '-'}</td>
      <td style="color:#6EE7B7;">${m.credit > 0 ? formatRupiah(m.credit) : '-'}</td>
      <td>${formatRupiah(m.balance)}</td>
      <td><span class="status-chip status-${m.match_status === 'MATCHED' ? 'LUNAS' : 'DP'}">${m.match_status || 'UNMATCHED'}</span></td>
      <td><button type="button" class="btn-success btn-sm" onclick="matchMutasi('${m.id}')">Cocokkan</button></td>
    </tr>`).join('');
}

async function matchMutasi(id) {
  showLoading(true);
  try {
    await _supabase.from('bank_mutasi_staging').update({ match_status: 'MATCHED' }).eq('id', id);
    showMessage('✅ Transaksi mutasi bank berhasil dicocokkan (Matched).', false);
    loadAllData();
  } catch (e) {
    showMessage('Gagal rekonsiliasi: ' + e.message, true);
  } finally {
    showLoading(false);
  }
}

// ================================================================
// MODULE 8: FINANCE DOCUMENT CONTROL
// ================================================================
function renderFinanceDocuments() {
  const tbody = document.getElementById('tableBodyFinDocs');
  if (!tbody) return;
  const list = globalFinDocs;
  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="text-center text-muted">Belum ada arsip dokumen keuangan.</td></tr>`;
    return;
  }
  tbody.innerHTML = list.map(doc => `
    <tr>
      <td><strong style="color:#FCD34D;">${escapeHtml(doc.document_number)}</strong></td>
      <td>${escapeHtml(doc.document_type)}</td>
      <td>${escapeHtml(doc.related_party)}</td>
      <td>${formatDate(doc.document_date)}</td>
      <td>${escapeHtml(doc.uploaded_by)}</td>
      <td><span class="status-chip status-LUNAS">${escapeHtml(doc.verification_status || 'VERIFIED')}</span></td>
      <td><a href="${doc.file_url || '#'}" target="_blank" class="btn-secondary btn-sm"><i class="fas fa-download"></i> File</a></td>
    </tr>`).join('');
}

function openDocModal() { document.getElementById('finDocModal').classList.add('show'); }
function closeDocModal() { document.getElementById('finDocModal').classList.remove('show'); }

async function saveFinDoc() {
  const data = {
    document_type: document.getElementById('docType').value,
    document_number: document.getElementById('docNumber').value.trim(),
    document_date: document.getElementById('docDate').value,
    related_party: document.getElementById('docParty').value.trim(),
    file_url: document.getElementById('docUrl').value.trim() || '#',
    uploaded_by: getCurrentUserName(),
    verification_status: 'VERIFIED'
  };
  if (!data.document_number || !data.related_party) {
    showMessage('Nomor Dokumen dan Pihak Terkait wajib diisi!', true);
    return;
  }
  showLoading(true);
  try {
    await _supabase.from('finance_documents').insert([data]);
    showMessage('✅ Dokumen keuangan berhasil diarsipkan.', false);
    closeDocModal();
    loadAllData();
  } catch (e) {
    showMessage('Gagal arsip dokumen: ' + e.message, true);
  } finally {
    showLoading(false);
  }
}

// ================================================================
// MODULE 9: MASTER AKUN (CHART OF ACCOUNTS)
// ================================================================
function renderMasterAkun() {
  const tbody = document.getElementById('tableBodyMasterAkun');
  if (!tbody) return;
  const list = globalMasterAkuns || [];

  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" class="text-center text-muted">Belum ada data Master Akun.</td></tr>`;
    return;
  }

  tbody.innerHTML = list.map(acc => `
    <tr>
      <td><strong style="color:#FCD34D;">${escapeHtml(acc.no_akun)}</strong></td>
      <td>${escapeHtml(acc.nama_akun)}</td>
      <td><span class="status-chip status-DP">${escapeHtml(acc.tipe_akun)}</span></td>
      <td>${formatDate(acc.created_at)}</td>
      <td>
        <button type="button" class="btn-secondary btn-sm" onclick="openMasterAkunModal('${acc.id}')"><i class="fas fa-edit"></i></button>
        <button type="button" class="btn-danger btn-sm" onclick="deleteMasterAkun('${acc.id}')"><i class="fas fa-trash"></i></button>
      </td>
    </tr>`).join('');
}

function openMasterAkunModal(id = '') {
  const modal = document.getElementById('masterAkunModal');
  if (modal) modal.classList.add('show');
  const form = document.getElementById('masterAkunForm');
  if (form) form.reset();
  document.getElementById('maId').value = '';

  if (id) {
    const acc = globalMasterAkuns.find(a => String(a.id) === String(id));
    if (acc) {
      document.getElementById('maId').value = acc.id;
      document.getElementById('maNoAkun').value = acc.no_akun || '';
      document.getElementById('maNamaAkun').value = acc.nama_akun || '';
      document.getElementById('maTipeAkun').value = acc.tipe_akun || '';
    }
  }
}

function closeMasterAkunModal() {
  const modal = document.getElementById('masterAkunModal');
  if (modal) modal.classList.remove('show');
}

async function saveMasterAkun() {
  const id = document.getElementById('maId').value;
  const data = {
    no_akun: document.getElementById('maNoAkun').value.trim(),
    nama_akun: document.getElementById('maNamaAkun').value.trim(),
    tipe_akun: document.getElementById('maTipeAkun').value.trim()
  };

  if (!data.no_akun || !data.nama_akun || !data.tipe_akun) {
    showMessage('No. Akun, Nama Akun, dan Tipe Akun wajib diisi!', true);
    return;
  }

  showLoading(true);
  try {
    if (id) {
      await _supabase.from('master_accounts').update(data).eq('id', id);
    } else {
      await _supabase.from('master_accounts').insert([data]);
    }
    showMessage('✅ Master Akun berhasil disimpan.', false);
    closeMasterAkunModal();
    loadAllData();
  } catch (e) {
    showMessage('Gagal simpan Master Akun: ' + e.message, true);
  } finally {
    showLoading(false);
  }
}

async function deleteMasterAkun(id) {
  if (!confirm('Hapus Master Akun ini?')) return;
  showLoading(true);
  try {
    await _supabase.from('master_accounts').delete().eq('id', id);
    showMessage('✅ Master Akun berhasil dihapus.', false);
    loadAllData();
  } catch (e) {
    showMessage('Gagal hapus Master Akun: ' + e.message, true);
  } finally {
    showLoading(false);
  }
}

// ================================================================
// MODULE 10: ADMINISTRASI PERBANKAN
// ================================================================
function renderBankAdmin() {
  const tbody = document.getElementById('tableBodyBankAdmin');
  if (!tbody) return;
  const list = globalBankAdmin;
  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" class="text-center text-muted">Belum ada pengajuan administrasi perbankan.</td></tr>`;
    return;
  }
  tbody.innerHTML = list.map(adm => `
    <tr>
      <td><strong style="color:#FCD34D;">${escapeHtml(adm.submission_number)}</strong></td>
      <td>${escapeHtml(adm.bank_name)}</td>
      <td>${escapeHtml(adm.application_type)}</td>
      <td>${formatDate(adm.submission_date)}</td>
      <td>${escapeHtml(adm.pic_submission)}</td>
      <td>${escapeHtml(adm.signatories)}</td>
      <td><span class="status-chip status-DP">${escapeHtml(adm.status || 'PROCESS')}</span></td>
      <td><button type="button" class="btn-secondary btn-sm" onclick="completeBankAdmin('${adm.id}')">Selesai</button></td>
    </tr>`).join('');
}

function openBankAdminModal() { document.getElementById('bankAdminModal').classList.add('show'); }
function closeBankAdminModal() { document.getElementById('bankAdminModal').classList.remove('show'); }

async function saveBankAdmin() {
  const data = {
    bank_name: document.getElementById('baBankName').value.trim(),
    application_type: document.getElementById('baAppType').value,
    submission_date: document.getElementById('baDate').value,
    submission_number: document.getElementById('baLetterNo').value.trim(),
    pic_submission: document.getElementById('baPic').value.trim(),
    signatories: document.getElementById('baSigners').value.trim(),
    status: 'PROCESS'
  };
  if (!data.bank_name || !data.submission_number) {
    showMessage('Nama Bank dan No. Surat Pengajuan wajib diisi!', true);
    return;
  }
  showLoading(true);
  try {
    await _supabase.from('bank_administrations').insert([data]);
    showMessage('✅ Pengajuan administrasi bank berhasil dicatat.', false);
    closeBankAdminModal();
    loadAllData();
  } catch (e) {
    showMessage('Gagal simpan administrasi bank: ' + e.message, true);
  } finally {
    showLoading(false);
  }
}

async function completeBankAdmin(id) {
  showLoading(true);
  try {
    await _supabase.from('bank_administrations').update({ status: 'COMPLETED', updated_at: new Date().toISOString() }).eq('id', id);
    showMessage('✅ Pengajuan bank ditandai Selesai (Completed).', false);
    loadAllData();
  } catch (e) {
    showMessage('Gagal update status: ' + e.message, true);
  } finally {
    showLoading(false);
  }
}

// ================================================================
// MODULE 11: UTILITY & TAGIHAN BULANAN
// ================================================================
function calcUtilTotal() {
  const startEl = document.getElementById('gaUtilMeterStart');
  const endEl = document.getElementById('gaUtilMeterEnd');
  const usageEl = document.getElementById('gaUtilUsage');
  const rateEl = document.getElementById('gaUtilRate');
  const totalEl = document.getElementById('gaUtilTotal');

  const start = parseFloat(startEl?.value) || 0;
  const end = parseFloat(endEl?.value) || 0;
  const usage = Math.max(0, end - start);
  if (usageEl) usageEl.value = usage;

  const rate = parseFloat(rateEl?.value) || 0;
  if (totalEl) totalEl.value = usage * rate;
}

function renderUtility() {
  const tbody = document.getElementById('tableBodyGaUtility');
  if (!tbody) return;
  const list = globalUtilities || [];

  let sumListrik = 0, sumAir = 0, sumInternet = 0;
  const currentMonth = new Date().toISOString().slice(0, 7);

  list.forEach(u => {
    if (String(u.billing_month || '').startsWith(currentMonth)) {
      const tot = Number(u.total_amount) || 0;
      const type = String(u.utility_type || '').toUpperCase();
      if (type === 'LISTRIK') sumListrik += tot;
      else if (type === 'AIR') sumAir += tot;
      else if (type === 'INTERNET' || type === 'TELEPON' || type === 'WIFI') sumInternet += tot;
    }
  });

  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('gaUtilStatListrik', formatRupiah(sumListrik));
  setTxt('gaUtilStatAir', formatRupiah(sumAir));
  setTxt('gaUtilStatInternet', formatRupiah(sumInternet));
  setTxt('gaUtilStatTotal', formatRupiah(sumListrik + sumAir + sumInternet));

  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="10" class="text-center text-muted">Belum ada data tagihan utility.</td></tr>`;
    return;
  }

  tbody.innerHTML = list.map(u => `
    <tr>
      <td>${escapeHtml(u.billing_month)}</td>
      <td><span class="status-chip status-DP">${escapeHtml(u.utility_type)}</span></td>
      <td>${u.meter_start ?? '-'}</td>
      <td>${u.meter_end ?? '-'}</td>
      <td>${u.usage_amount ?? '-'}</td>
      <td>${formatRupiah(u.rate_per_unit)}</td>
      <td style="color:#6EE7B7; font-weight:700;">${formatRupiah(u.total_amount)}</td>
      <td><span class="status-chip status-${u.status === 'PAID' ? 'LUNAS' : 'UNPAID'}">${u.status || 'UNPAID'}</span></td>
      <td>${formatDate(u.paid_date)}</td>
      <td><button type="button" class="btn-danger btn-sm" onclick="deleteUtility('${u.id}')"><i class="fas fa-trash"></i></button></td>
    </tr>`).join('');
}

function openUtilityModal() {
  const el = document.getElementById('utilityModal');
  if (el) el.classList.add('show');
  const m = document.getElementById('gaUtilMonth');
  if (m && !m.value) m.value = new Date().toISOString().slice(0, 7);
}
function closeUtilityModal() {
  const el = document.getElementById('utilityModal');
  if (el) el.classList.remove('show');
}

async function saveUtility() {
  const data = {
    billing_month: document.getElementById('gaUtilMonth')?.value || '',
    utility_type: document.getElementById('gaUtilType')?.value || 'LISTRIK',
    meter_start: parseFloat(document.getElementById('gaUtilMeterStart')?.value) || 0,
    meter_end: parseFloat(document.getElementById('gaUtilMeterEnd')?.value) || 0,
    usage_amount: parseFloat(document.getElementById('gaUtilUsage')?.value) || 0,
    rate_per_unit: parseFloat(document.getElementById('gaUtilRate')?.value) || 0,
    total_amount: parseFloat(document.getElementById('gaUtilTotal')?.value) || 0,
    status: document.getElementById('gaUtilStatus')?.value || 'UNPAID',
    paid_date: document.getElementById('gaUtilPaidDate')?.value || null
  };

  if (!data.billing_month || data.total_amount <= 0) {
    showMessage('Bulan dan Total Tagihan (>0) wajib diisi!', true);
    return;
  }

  showLoading(true);
  try {
    await _supabase.from('utility_bills').insert([data]);
    showMessage('✅ Tagihan utility berhasil disimpan.', false);
    closeUtilityModal();
    loadAllData();
  } catch (e) {
    showMessage('Gagal simpan utility: ' + e.message, true);
  } finally {
    showLoading(false);
  }
}

async function deleteUtility(id) {
  if (!confirm('Hapus data tagihan utility ini?')) return;
  showLoading(true);
  try {
    await _supabase.from('utility_bills').delete().eq('id', id);
    showMessage('✅ Tagihan utility berhasil dihapus.', false);
    loadAllData();
  } catch (e) {
    showMessage('Gagal hapus utility: ' + e.message, true);
  } finally {
    showLoading(false);
  }
}

// ================================================================
// EXPOSE GLOBAL FUNCTIONS (dipanggil dari HTML onclick)
// ================================================================
Object.assign(window, {
  loadAllData, renderUtility, renderMasterAkun,
  renderPOInbox, renderPaymentHistory, renderVendorSummary,
  openPaymentModal, closePaymentModal, savePayment, deletePayment,
  clearHistoryFilter, viewPODetail, closePODetailModal,
  openARModal, closeARModal, saveARInvoice,
  openCollectionModal, closeCollectionModal, saveCollectionLog,
  openPettyCashModal, closePettyCashModal, savePettyCash, deletePettyCash,
  openTreasuryModal, closeTreasuryModal, saveTreasuryAccount, matchMutasi,
  openDocModal, closeDocModal, saveFinDoc,
  openBankAdminModal, closeBankAdminModal, saveBankAdmin, completeBankAdmin,
  openMasterAkunModal, closeMasterAkunModal, saveMasterAkun, deleteMasterAkun,
  calcUtilTotal, openUtilityModal, closeUtilityModal, saveUtility, deleteUtility
});

console.log('[Finance & Treasury] ✓ finance.js loaded — v2.8 (Complete with Master Akun)');