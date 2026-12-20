// ================================================================
// NAB PURCHASING CENTER — purchasing.js v2.8
// UNIFIED SCHEMA + APPROVAL + FINANCE GATE + ATOMICITY + PRINT PO
// + DETAIL PENERIMAAN BARANG + 3 KPI + PRINT LAPORAN KPI
//
// Changelog v2.8:
//   [V28-1] NEW: printPurchasingTeamReport(start, end, type)
//           — buka kpireport-purchasing.html?mode=team di tab baru
//           (default: bulan berjalan)
//   [V28-2] NEW: printPurchasingTeamReportFromFilter()
//           — cetak laporan dari filter tab Reports (bulan + tipe)
//   [V28-3] NEW: printPORapor(poId) — buka
//           kpireport-purchasing.html?mode=po di tab baru
//           (rapor internal 1 PO: items, biaya, approval, receiving)
//   [V28-4] renderPOTable() — tambah tombol 📄 Rapor PO
//           di samping 🖨 Print PO
//   [V28-5] Object.assign(window) — expose 3 fungsi cetak
//
// Changelog v2.7 (dipertahankan):
//   [V27-1] calcApprovalRejectionRate() — KPI kualitas pengajuan PO
//   [V27-2] calcSpendPerCategory() — Pareto 80/20
//   [V27-3] calcProcurementSavings() — efektivitas negosiasi
//   [V27-4] renderParetoSpend() — render tabel Pareto + insight
//   [V27-5] loadDashboardKPI() — integrasi 3 KPI baru
//   [V27-6] Object.assign(window) — expose calc* + renderParetoSpend
//
// Changelog v2.6 (dipertahankan):
//   [V26-1] renderReceivingTable() — tombol Hapus → tombol Detail
//   [V26-2] viewReceivingDetail(grId) — grouped by gr_number
//   [V26-3] closeRecvDetail() — tutup modal detail penerimaan
//   [V26-4] Object.assign(window) — expose fungsi detail penerimaan
//
// Changelog v2.5 (dipertahankan):
//   [V25-1] printPO(poId) — buka laporan-po.html di tab baru
//   [V25-2] renderPOTable() — tombol 🖨 Print per baris PO
//   [V25-3] Object.assign(window) — expose printPO()
//
// Changelog v2.4 (dipertahankan):
//   [V24-1]  openConfirmPRToPO() — guard cek PR sudah punya PO
//   [V24-2]  savePO() — ATOMIC: rollback header kalau items gagal
//   [V24-3]  markPOAsOrdered() — FINANCE GATE
//   [V24-4]  savePO() edit APPROVED tanpa ubah total — jangan reset PR
//   [V24-5]  savePO() edit mode — backup + restore old items kalau gagal
//   [V24-6]  savePO() — pre-check DB pr_id (double guard duplicate)
//   [V24-7]  savePO() — payment fields hanya saat CREATE
//   [V24-8]  savePO() — re-approval otomatis jika grand_total berubah
//   [V24-9]  editPO() — izinkan APPROVED edit + lock payment fields
//   [V24-10] renderPOTable() — Order button dinamis + payment badge
//   [V24-11] Helper baru: evaluatePaymentGate()
// ================================================================

const SUPABASE_URL = "https://vwhqesnfmbkstivudyne.supabase.co";
const SUPABASE_KEY = "sb_publishable_bt6cOCXJPNB0tzdIM9V9PQ_1S2VospR";
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// ================================================================
// STATE CACHE
// ================================================================
let cachePRInbox   = [];
let cachePOList    = [];
let cachePOItems   = [];
let cacheVendors   = [];
let cacheReceiving = [];
let currentSession = {};
let poItemRowCounter = 0;
let currentConvertPRId = null;
let currentConfirmPRId = null;
let currentApprovalPOId = null;

// ================================================================
// HELPERS
// ================================================================
function showLoading(show = true) {
  const o = document.getElementById('loadingOverlay');
  if (o) o.style.display = show ? 'flex' : 'none';
}
function showMessage(msg, ok = true) {
  const c = document.getElementById('msgContainer');
  if (!c) return;
  c.innerHTML = `<div class="${ok ? 'msg-success' : 'msg-error'}">${msg}</div>`;
  setTimeout(() => c.innerHTML = '', 6000);
}
function escapeHtml(s) {
  if (s == null) return '';
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}
function formatRupiah(n) {
  if (!n && n !== 0) return 'Rp 0';
  return 'Rp ' + Number(n).toLocaleString('id-ID');
}
function fmtDate(d) {
  if (!d) return '-';
  try { return new Date(d).toLocaleDateString('id-ID', {day:'2-digit',month:'short',year:'numeric'}); }
  catch (e) { return d; }
}
function upperCaseInput(e) { if (e) e.value = e.value.toUpperCase(); }
function downloadCSV(rows, filename) {
  if (!rows.length) { alert('Tidak ada data untuk di-export'); return; }
  const headers = Object.keys(rows[0]);
  const csv = [headers.join(',')].concat(rows.map(r => headers.map(h => {
    const v = r[h] == null ? '' : String(r[h]);
    return `"${v.replace(/"/g,'""')}"`;
  }).join(','))).join('\n');
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

// ✅ FIX #3: Helper evaluasi payment gate
function evaluatePaymentGate(p) {
  const paid = Number(p.payment_amount) || 0;
  const total = Number(p.grand_total) || 0;
  const isLunas = total > 0 && paid >= total - 0.01;
  const isDP = paid > 0 && !isLunas;
  const isInternal = ['INTERNASIONAL', 'IMPOR'].includes(String(p.po_type || '').toUpperCase());
  const canOrder = (isInternal && isLunas) || (!isInternal && (isLunas || isDP));
  let blockReason = '';
  if (!canOrder) {
    if (isInternal) blockReason = 'PO Internasional wajib LUNAS dulu';
    else blockReason = 'Belum ada pembayaran dari Finance';
  }
  return { paid, total, isLunas, isDP, isInternal, canOrder, blockReason };
}

// ================================================================
// ✅ v2.7: KPI — Approval Rejection Rate
// ================================================================
function calcApprovalRejectionRate(poList = cachePOList) {
  const decided = poList.filter(p =>
    ['APPROVED', 'REJECTED'].includes(p.approval_status || '')
  );
  const rejected = decided.filter(p => (p.approval_status || '') === 'REJECTED');
  const rate = decided.length ? (rejected.length / decided.length) * 100 : 0;

  let health = 'neutral';
  if (decided.length >= 3) {
    if (rate <= 5)       health = 'excellent';
    else if (rate <= 10) health = 'good';
    else if (rate <= 20) health = 'warning';
    else                 health = 'critical';
  }

  return {
    totalDecided: decided.length,
    totalRejected: rejected.length,
    rate: Number(rate.toFixed(1)),
    label: `${rate.toFixed(1)}%`,
    health
  };
}

// ================================================================
// ✅ v2.7: KPI — Spend per Kategori (Pareto 80/20)
// ================================================================
function calcSpendPerCategory(poList = cachePOList) {
  const byCat = {};
  poList.forEach(p => {
    const cat = p.category || 'LAINNYA';
    byCat[cat] = (byCat[cat] || 0) + (Number(p.grand_total) || 0);
  });

  const total = Object.values(byCat).reduce((a, b) => a + b, 0);
  const sorted = Object.entries(byCat)
    .map(([cat, amount]) => ({
      cat, amount,
      pct: total ? (amount / total * 100) : 0
    }))
    .sort((a, b) => b.amount - a.amount);

  let cumulative = 0;
  return {
    total,
    rows: sorted.map(row => {
      cumulative += row.pct;
      return {
        ...row,
        pct: Number(row.pct.toFixed(1)),
        cumulativePct: Number(cumulative.toFixed(1))
      };
    })
  };
}

// ================================================================
// ✅ v2.7: KPI — Procurement Savings (Diskon + Ongkir)
// ================================================================
function calcProcurementSavings(poList = cachePOList) {
  let totalSubtotal = 0, totalDiskon = 0, totalOngkir = 0;
  let poWithDiskon = 0, poFreeShipping = 0, poWithShipping = 0;

  poList.forEach(p => {
    const subtotal = Number(p.subtotal) || 0;
    const diskon   = Number(p.discount) || 0;
    const ongkir   = Number(p.shipping_cost) || 0;

    totalSubtotal += subtotal;
    totalDiskon   += diskon;
    totalOngkir   += ongkir;

    if (diskon > 0) poWithDiskon++;
    if (ongkir > 0) poWithShipping++;
    else            poFreeShipping++;
  });

  const n = poList.length || 1;

  const discountRate       = totalSubtotal ? (totalDiskon / totalSubtotal * 100) : 0;
  const pctPOWithDiskon    = (poWithDiskon / n) * 100;
  const freeShippingRate   = (poFreeShipping / n) * 100;
  const shippingRatio      = totalSubtotal ? (totalOngkir / totalSubtotal * 100) : 0;
  const shippingEfficiency = Math.max(0, 100 - shippingRatio);
  const savingsScore       = (discountRate + shippingEfficiency) / 2;

  return {
    totalSubtotal, totalDiskon, totalOngkir,
    totalDiskonLabel:   formatRupiah(totalDiskon),
    totalOngkirLabel:   formatRupiah(totalOngkir),
    avgDiskonPerPO:     poWithDiskon ? Math.round(totalDiskon / poWithDiskon) : 0,
    avgOngkirPerPO:     Math.round(totalOngkir / n),
    discountRate:       Number(discountRate.toFixed(2)),
    pctPOWithDiskon:    Number(pctPOWithDiskon.toFixed(1)),
    freeShippingRate:   Number(freeShippingRate.toFixed(1)),
    shippingEfficiency: Number(shippingEfficiency.toFixed(2)),
    savingsScore:       Number(savingsScore.toFixed(2)),
    shippingRatio:      Number(shippingRatio.toFixed(2)),
    poWithDiskon, poFreeShipping, poWithShipping,
    totalPO: poList.length
  };
}

function loadUserSession() {
  try {
    const s = localStorage.getItem('currentUser');
    if (s) currentSession = JSON.parse(s) || {};
  } catch (e) { currentSession = {}; }
  const nameEl = document.getElementById('welcomeUser');
  if (nameEl) {
    const name = currentSession.full_name || currentSession.username || 'GUEST';
    nameEl.innerHTML = `<i class="fas fa-user"></i> ${escapeHtml(name)}`;
  }
}

// ================================================================
// TAB NAVIGATION
// ================================================================
const TAB_CONFIG = {
  tabDashboard: { title: 'Purchasing Center · Dashboard & KPI',   icon: 'fa-chart-line' },
  tabPRInbox:   { title: 'Purchasing Center · Inbox PR Terpadu',  icon: 'fa-inbox' },
  tabPO:        { title: 'Purchasing Center · Purchase Order',    icon: 'fa-file-contract' },
  tabReceiving: { title: 'Purchasing Center · Penerimaan Barang', icon: 'fa-truck-loading' },
  tabVendors:   { title: 'Purchasing Center · Vendor Directory',  icon: 'fa-store' },
  tabReports:   { title: 'Purchasing Center · Laporan & Rekap',   icon: 'fa-file-pdf' }
};

function switchTab(tabId) {
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active-panel'));
  document.querySelectorAll('.sidebar-item').forEach(t => t.classList.remove('active'));

  const panel = document.getElementById(tabId);
  if (panel) panel.classList.add('active-panel');
  const item = document.querySelector(`.sidebar-item[data-tab="${tabId}"]`);
  if (item) item.classList.add('active');

  const cfg = TAB_CONFIG[tabId];
  if (cfg) {
    const t = document.getElementById('headerTitle');
    const i = document.getElementById('headerIcon');
    if (t) t.textContent = cfg.title;
    if (i) i.className = `fas ${cfg.icon}`;
  }

  if (tabId === 'tabDashboard') loadDashboardKPI();
  if (tabId === 'tabPRInbox')   loadPRInbox();
  if (tabId === 'tabPO')        loadPO();
  if (tabId === 'tabReceiving') loadReceiving();
  if (tabId === 'tabVendors')   loadVendors();
  if (tabId === 'tabReports')   renderReports();
}

function initSidebarTabs() {
  document.querySelectorAll('.sidebar-item').forEach(item => {
    item.addEventListener('click', () => {
      const id = item.getAttribute('data-tab');
      if (id) switchTab(id);
    });
  });
}

// ================================================================
// NORMALIZER — 3 SUMBER
// ================================================================
function normalizePRFromUnified(r) {
  const items = r.items || [];
  const summary = items.map(i => `${i.item_name} (${i.qty})`).join(', ');
  const totalEst = Number(r.total_estimate || 0) || items.reduce(
    (s, i) => s + (Number(i.qty || 0) * Number(i.estimated_price || 0)), 0
  );
  const sourceLabelMap = {
    QC: '🧪 QC', SERVICE: '🔧 Service', RND: '🔬 RND',
    FINANCE: '💰 Finance', HR_GA: '🏢 HR-GA', WAREHOUSE: '📦 Warehouse'
  };
  return {
    ...r,
    _source: r.source_division || 'QC',
    _source_label: sourceLabelMap[r.source_division] || r.source_division,
    _unique_id: `UNI::${r.id}`,
    _unified_id: r.id,
    _date_sort: r.request_date || r.created_at,
    _pr_no: r.request_no,
    _group_no: null,
    _division: r.need_type || r.source_division,
    _requester: r.requester_name,
    _item_code: null,
    _item_name: summary || `[${items.length} item]`,
    _qty: items.reduce((s, i) => s + Number(i.qty || 0), 0),
    _unit: items[0]?.unit || null,
    _category: r.category,
    _priority: r.priority,
    _total_estimate: totalEst,
    _status: r.status,
    _approval_status: r.approval_status,
    _po_number: r.po_number || null,
    _items: items
  };
}

function normalizePRFromGA(r) {
  return {
    ...r,
    _source: 'HR_GA', _source_label: '🏢 HR-GA',
    _unique_id: `GA::${r.request_id}`,
    _date_sort: r.request_date, _pr_no: r.request_no, _group_no: null,
    _division: r.requester_division, _requester: r.requester_name,
    _item_code: null, _item_name: r.item_name, _qty: r.qty, _unit: r.unit,
    _category: r.category, _priority: r.priority,
    _total_estimate: r.total_estimate, _status: r.status,
    _po_number: r.po_number || null, _items: []
  };
}

function normalizePRFromWH(r) {
  return {
    ...r,
    _source: 'WAREHOUSE', _source_label: '📦 Warehouse',
    _unique_id: `WH::${r.pr_no}`,
    _date_sort: r.requested_at, _pr_no: r.pr_no, _group_no: r.group_no,
    _division: r.category || 'Warehouse', _requester: r.requested_by,
    _item_code: r.item_code, _item_name: r.item_name,
    _qty: r.qty_requested, _unit: r.unit, _category: r.category,
    _priority: r.priority, _total_estimate: null, _status: r.status,
    _po_number: r.po_number || null, _items: []
  };
}

// ================================================================
// FETCH FUNCTIONS
// ================================================================
async function fetchPRInbox() {
  try {
    const [uniRes, gaRes, whRes] = await Promise.all([
      sb.from('purchase_requests').select('*, items:purchase_request_items(*)')
        .in('status', ['SUBMITTED','APPROVED','PO_CREATED','ORDERED','RECEIVED','CANCELLED','REJECTED'])
        .order('request_date', { ascending: false }),
      sb.from('ga_purchase_requests').select('*')
        .in('status', ['APPROVED', 'PURCHASED', 'RECEIVED'])
        .order('request_date', { ascending: false }),
      sb.from('inventory_purchase_request').select('*')
        .in('status', ['APPROVED', 'PURCHASED', 'ORDERED', 'PARTIAL_RECEIVED', 'RECEIVED'])
        .order('requested_at', { ascending: false })
    ]);
    if (uniRes.error) console.warn('Unified fetch error:', uniRes.error.message);
    if (gaRes.error)  console.warn('GA fetch error:', gaRes.error.message);
    if (whRes.error)  console.warn('WH fetch error:', whRes.error.message);

    const uniList = (uniRes.data || []).map(r => normalizePRFromUnified(r));
    const gaList  = (gaRes.data  || []).map(r => normalizePRFromGA(r));
    const whList  = (whRes.data  || []).map(r => normalizePRFromWH(r));

    cachePRInbox = [...uniList, ...gaList, ...whList];
    cachePRInbox.sort((a, b) => new Date(b._date_sort || 0) - new Date(a._date_sort || 0));
  } catch (e) { console.error('fetchPRInbox:', e); cachePRInbox = []; }
}

async function fetchPOList() {
  try {
    const { data, error } = await sb.from('purchase_orders')
      .select('*').order('created_at', { ascending: false });
    if (error) throw error;
    cachePOList = data || [];
  } catch (e) { console.error('fetchPOList:', e); cachePOList = []; }
}

async function fetchPOItems(poId = null) {
  try {
    let q = sb.from('purchase_order_items').select('*');
    if (poId) q = q.eq('po_id', poId);
    const { data, error } = await q;
    if (error) throw error;
    cachePOItems = data || [];
  } catch (e) { console.error('fetchPOItems:', e); cachePOItems = []; }
}

async function fetchVendors() {
  try {
    const { data, error } = await sb.from('vendors').select('*').order('vendor_name');
    if (error) throw error;
    cacheVendors = data || [];
  } catch (e) { console.error('fetchVendors:', e); cacheVendors = []; }
}

async function fetchReceiving() {
  try {
    const { data, error } = await sb.from('goods_receipts')
      .select('*').order('received_date', { ascending: false }).limit(500);
    if (error) throw error;
    cacheReceiving = data || [];
  } catch (e) { console.error('fetchReceiving:', e); cacheReceiving = []; }
}

async function loadAllPurchasing() {
  showLoading(true);
  try {
    await Promise.all([
      fetchPRInbox(), fetchPOList(), fetchPOItems(), fetchVendors(), fetchReceiving()
    ]);
    updatePRInboxBadge();
    updatePOBadge();
    loadDashboardKPI();
    renderPRInbox();
    renderPOTable();
    renderVendorTable();
    renderReceivingTable();
    renderReports();
  } catch (e) { console.error('loadAllPurchasing:', e); }
  finally { showLoading(false); }
}

// ================================================================
// DASHBOARD KPI
// ================================================================
function loadDashboardKPI() {
  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  const thisMonth = new Date().toISOString().slice(0,7);
  const poThisMonth = cachePOList.filter(p => (p.po_date || p.created_at || '').startsWith(thisMonth));

  const prReadyCount = cachePRInbox.filter(p =>
    p._status === 'APPROVED' ||
    (p._status === 'SUBMITTED' && ['QC','SERVICE','RND','FINANCE'].includes(p._source))
  ).length;
  setTxt('kpiPrInbox', prReadyCount);
  setTxt('kpiPoActive', cachePOList.filter(p => p.item_status === 'ON GOING').length);
  setTxt('kpiPoOngoing', cachePOList.filter(p => p.item_status === 'ON GOING').length);
  setTxt('kpiTotalSpend', formatRupiah(poThisMonth.reduce((s, p) => s + (parseFloat(p.grand_total) || 0), 0)));
  setTxt('kpiPoUnpaid', cachePOList.filter(p => p.payment_status === 'UNPAID').length);
  setTxt('kpiPoLunas',  cachePOList.filter(p => p.payment_status === 'LUNAS').length);
  setTxt('kpiPoOverdue', cachePOList.filter(p => {
    if (p.payment_status === 'LUNAS') return false;
    if (!p.delivery_date) return false;
    return new Date(p.delivery_date) < new Date();
  }).length);
  setTxt('kpiVendorActive', cacheVendors.filter(v => (v.status || 'AKTIF') === 'AKTIF').length);

  setTxt('kpiPoWaitingApproval', cachePOList.filter(p => (p.approval_status || 'DRAFT') === 'PENDING_OWNER').length);
  setTxt('kpiPoApproved', cachePOList.filter(p => p.approval_status === 'APPROVED').length);
  setTxt('kpiPoRejected', cachePOList.filter(p => p.approval_status === 'REJECTED').length);
  setTxt('kpiPoOrdered', cachePOList.filter(p => p.vendor_order_status === 'ORDERED').length);

  // ============================================================
  // ✅ v2.7 — 3 KPI Tambahan
  // ============================================================

  // 1. Approval Rejection Rate (%)
  const rej = calcApprovalRejectionRate();
  setTxt('kpiApprovalRejectRate', rej.label);
  const rejEl = document.getElementById('kpiApprovalRejectRate');
  if (rejEl) {
    const colorMap = {
      excellent: '#6EE7B7', good: '#93C5FD',
      warning: '#FCD34D', critical: '#FCA5A5', neutral: '#CBD5E1'
    };
    rejEl.style.color = colorMap[rej.health] || '#CBD5E1';
  }
  setTxt('kpiApprovalRejectSub',
    `${rej.totalRejected} / ${rej.totalDecided} PO ditolak`);

  // 2. Spend per Kategori (Pareto)
  const pareto = calcSpendPerCategory();
  renderParetoSpend(pareto);

  // 3. Procurement Savings (Diskon + Ongkir)
  const sv = calcProcurementSavings();
  setTxt('kpiDiscountTotal', sv.totalDiskonLabel);
  setTxt('kpiDiscountRate', sv.discountRate + '%');
  setTxt('kpiFreeShippingRate', sv.freeShippingRate + '%');
  setTxt('kpiSavingsScore', sv.savingsScore.toFixed(1));
  setTxt('kpiShippingEfficiency', sv.shippingEfficiency.toFixed(1));
  setTxt('kpiProcurementSavingsSub',
    `${sv.poWithDiskon}/${sv.totalPO} PO dapat diskon · ${sv.poFreeShipping}/${sv.totalPO} PO free shipping`);

  // Charts existing
  renderChartPOByKebutuhan();
  renderChartPOStatus();
}

function renderChartPOByKebutuhan() {
  const ctx = document.getElementById('chartPOByKebutuhan');
  if (!ctx || !window.Chart) return;
  const byNeed = {};
  cachePOList.forEach(p => { const k = p.need_type || 'LAINNYA'; byNeed[k] = (byNeed[k] || 0) + 1; });
  if (ctx._chart) ctx._chart.destroy();
  ctx._chart = new Chart(ctx, {
    type: 'bar',
    data: { labels: Object.keys(byNeed), datasets: [{ label: 'Jumlah PO', data: Object.values(byNeed),
      backgroundColor: 'rgba(59,130,246,0.7)', borderColor: '#3B82F6', borderWidth: 1 }] },
    options: { responsive: true, maintainAspectRatio: false,
      plugins: { legend: { labels: { color: '#94A3B8' } }, title: { display: true, text: 'PO per Kebutuhan', color: '#94A3B8' } },
      scales: { x: { ticks: { color: '#94A3B8' }, grid: { color: 'rgba(51,65,85,0.3)' } }, y: { ticks: { color: '#94A3B8' }, grid: { color: 'rgba(51,65,85,0.3)' } } } }
  });
}

function renderChartPOStatus() {
  const ctx = document.getElementById('chartPOStatus');
  if (!ctx || !window.Chart) return;
  const byStatus = { 'ON GOING': 0, 'CLOSE': 0 };
  cachePOList.forEach(p => { if (p.item_status === 'CLOSE') byStatus['CLOSE']++; else byStatus['ON GOING']++; });
  if (ctx._chart) ctx._chart.destroy();
  ctx._chart = new Chart(ctx, {
    type: 'doughnut',
    data: { labels: ['On Going', 'Close'],
      datasets: [{ data: [byStatus['ON GOING'], byStatus['CLOSE']],
        backgroundColor: ['rgba(245,158,11,0.8)', 'rgba(16,185,129,0.8)'] }] },
    options: { responsive: true, maintainAspectRatio: false,
      plugins: { legend: { labels: { color: '#94A3B8' } }, title: { display: true, text: 'Status Barang PO', color: '#94A3B8' } } }
  });
}

// ================================================================
// ✅ v2.7: Render Pareto Spend per Kategori
// ================================================================
function renderParetoSpend(pareto) {
  const tbody = document.getElementById('tableBodyParetoSpend');
  const summaryEl = document.getElementById('paretoSummary');
  if (!tbody) return;

  if (!pareto.rows.length) {
    tbody.innerHTML = '<tr><td colspan="4" class="text-center text-muted">Belum ada data PO.</td></tr>';
    if (summaryEl) summaryEl.textContent = 'Belum ada data.';
    return;
  }

  tbody.innerHTML = pareto.rows.map((row, i) => {
    const barColor = i < 3 ? '#FCD34D' : i < 6 ? '#93C5FD' : '#94A3B8';
    const barWidth = Math.min(100, row.pct);
    const isCritical = row.cumulativePct <= 80;
    return `<tr>
      <td><strong style="color:${barColor};">${escapeHtml(row.cat)}</strong></td>
      <td style="text-align:right;color:#6EE7B7;font-weight:bold;">
        ${formatRupiah(row.amount)}
      </td>
      <td style="text-align:right;">
        <div style="display:flex;align-items:center;gap:8px;">
          <div style="flex:1;background:rgba(51,65,85,0.4);height:6px;border-radius:3px;overflow:hidden;">
            <div style="width:${barWidth}%;height:100%;background:${barColor};"></div>
          </div>
          <span style="min-width:50px;text-align:right;color:${barColor};font-weight:600;">
            ${row.pct}%
          </span>
        </div>
      </td>
      <td style="text-align:right;font-weight:${isCritical ? '700' : '500'};
                 color:${isCritical ? '#FCD34D' : '#94A3B8'};">
        ${row.cumulativePct}%
      </td>
    </tr>`;
  }).join('');

  const criticalRows = pareto.rows.filter(r => r.cumulativePct <= 80);
  const criticalCount = criticalRows.length || 1;
  const topCategories = pareto.rows.slice(0, 3).map(r => r.cat).join(', ');
  const topSpendPct = pareto.rows.slice(0, 3).reduce((s, r) => s + r.pct, 0).toFixed(1);

  if (summaryEl) {
    summaryEl.innerHTML = `
      <i class="fas fa-lightbulb" style="color:#FCD34D;"></i>
      <strong style="color:#FCD34D;">${criticalCount} kategori</strong> menyumbang
      <strong style="color:#FCD34D;">80%</strong> dari total belanja
      (${formatRupiah(pareto.total)}).
      Top 3: <strong style="color:#93C5FD;">${escapeHtml(topCategories)}</strong>
      = <strong style="color:#6EE7B7;">${topSpendPct}%</strong>.
      <em style="color:#94A3B8;">Fokus negosiasi di sini.</em>
    `;
  }
}

// ================================================================
// PR INBOX
// ================================================================
async function loadPRInbox() {
  showLoading(true);
  try { await fetchPRInbox(); updatePRInboxBadge(); renderPRInbox(); }
  finally { showLoading(false); }
}

function updatePRInboxBadge() {
  const cnt = cachePRInbox.filter(p =>
    p._status === 'APPROVED' ||
    (p._status === 'SUBMITTED' && ['QC','SERVICE','RND','FINANCE'].includes(p._source))
  ).length;
  const b = document.getElementById('badgePRInbox');
  if (b) { b.textContent = cnt; b.style.display = cnt > 0 ? 'inline-block' : 'none'; }
}

function updatePOBadge() {
  const cnt = cachePOList.filter(p => (p.approval_status || 'DRAFT') === 'PENDING_OWNER').length;
  const b = document.getElementById('badgePOApproval');
  if (b) { b.textContent = cnt; b.style.display = cnt > 0 ? 'inline-block' : 'none'; }
}

function renderSourceBadge(source) {
  const map = {
    QC: { cls: 'b-source-qc', label: '🧪 QC' },
    HR_GA: { cls: 'b-source-ga', label: '🏢 HR-GA' },
    WAREHOUSE: { cls: 'b-source-wh', label: '📦 Warehouse' },
    SERVICE: { cls: 'b-source-svc', label: '🔧 Service' },
    RND: { cls: 'b-source-rnd', label: '🔬 RND' },
    FINANCE: { cls: 'b-source-fin', label: '💰 Finance' }
  };
  const x = map[source] || { cls: 'b-source-ga', label: source || '-' };
  return `<span class="badge ${x.cls}">${x.label}</span>`;
}

function renderApprovalBadge(status) {
  if (!status) return '<span style="color:#475569;">—</span>';
  const map = {
    DRAFT: { cls: 'apv-draft', label: '🟢 DRAFT' },
    PENDING_OWNER: { cls: 'apv-pending-owner', label: '⏳ WAITING' },
    APPROVED: { cls: 'apv-approved', label: '✅ APPROVED' },
    REJECTED: { cls: 'apv-rejected', label: '❌ REJECTED' }
  };
  const x = map[status] || { cls: 'apv-draft', label: status };
  return `<span class="badge-approval ${x.cls}">${x.label}</span>`;
}

function renderPRInbox() {
  const tbody = document.getElementById('tableBodyPRInbox');
  if (!tbody) return;

  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('prInboxTotal', cachePRInbox.length);
  setTxt('prInboxReady', cachePRInbox.filter(p =>
    p._status === 'APPROVED' ||
    (p._status === 'SUBMITTED' && ['QC','SERVICE','RND','FINANCE'].includes(p._source))
  ).length);
  setTxt('prInboxPoCreated', cachePRInbox.filter(p =>
    ['PURCHASED','ORDERED','PO_CREATED','RECEIVED','PARTIAL_RECEIVED'].includes(p._status)
  ).length);
  setTxt('prInboxFromQC', cachePRInbox.filter(p => p._source === 'QC').length);
  setTxt('prInboxFromGA', cachePRInbox.filter(p => p._source === 'HR_GA').length);
  setTxt('prInboxFromWH', cachePRInbox.filter(p => p._source === 'WAREHOUSE').length);
  setTxt('prInboxFromOther', cachePRInbox.filter(p => ['SERVICE','RND','FINANCE'].includes(p._source)).length);

  const fSrc = document.getElementById('prInboxFilterSource')?.value || '';
  const fDiv = document.getElementById('prInboxFilterDiv')?.value || '';
  const fSta = document.getElementById('prInboxFilterStatus')?.value || '';
  const q = (document.getElementById('prInboxSearchBox')?.value || '').toLowerCase().trim();

  let list = cachePRInbox;
  if (fSrc) list = list.filter(p => p._source === fSrc);
  if (fDiv) list = list.filter(p => (p._division || '') === fDiv);
  if (fSta) list = list.filter(p => {
    if (fSta === 'PURCHASED') return ['PURCHASED','ORDERED','PO_CREATED'].includes(p._status);
    return p._status === fSta;
  });
  if (q) list = list.filter(p =>
    String(p._pr_no || '').toLowerCase().includes(q) ||
    String(p._item_name || '').toLowerCase().includes(q) ||
    String(p._requester || '').toLowerCase().includes(q) ||
    String(p._po_number || '').toLowerCase().includes(q));

  if (!list.length) {
    tbody.innerHTML = `<tr><td colspan="13" class="text-center text-muted">Tidak ada PR yang menunggu. 👍</td></tr>`;
    return;
  }

  tbody.innerHTML = list.map(r => {
    let statusBadge = '';
    let aksi = '';
    const isUnified = ['QC','SERVICE','RND','FINANCE'].includes(r._source);

    if (r._status === 'SUBMITTED') {
      statusBadge = `<span class="badge b-approved">🆕 Siap Konfirmasi</span>`;
    } else if (r._status === 'APPROVED' && !isUnified) {
      statusBadge = `<span class="badge b-approved">✅ Siap PO</span>`;
    } else if (['PURCHASED','ORDERED','PO_CREATED'].includes(r._status)) {
      statusBadge = `<span class="badge b-ordered">📄 Sudah PO</span>`;
    } else if (r._status === 'PARTIAL_RECEIVED') {
      statusBadge = `<span class="badge b-partial">📦 Partial</span>`;
    } else if (r._status === 'RECEIVED') {
      statusBadge = `<span class="badge b-received">🎁 Diterima</span>`;
    } else if (r._status === 'CANCELLED') {
      statusBadge = `<span class="badge b-draft">🚫 Dibatalkan</span>`;
    } else if (r._status === 'REJECTED') {
      statusBadge = `<span class="badge b-rejected">❌ Rejected</span>`;
    } else {
      statusBadge = `<span class="badge b-draft">${escapeHtml(r._status || '-')}</span>`;
    }

    if (r._status === 'SUBMITTED' && isUnified) {
      aksi = `<button class="btn-primary btn-sm" onclick="openConfirmPRToPO('${escapeHtml(r._unique_id)}')"><i class="fas fa-arrow-right"></i> Konfirmasi</button>`;
    } else if (r._status === 'APPROVED' && r._source === 'HR_GA') {
      aksi = `<button class="btn-primary btn-sm" onclick="openConvertPR('${r.request_id}')"><i class="fas fa-arrow-right"></i> Buat PO</button>`;
    } else if (r._status === 'APPROVED' && r._source === 'WAREHOUSE') {
      aksi = `<button class="btn-primary btn-sm" onclick="openConvertWHPR('${escapeHtml(r._group_no)}')"><i class="fas fa-arrow-right"></i> Buat PO</button>`;
    } else if (['PURCHASED','ORDERED','PO_CREATED','PARTIAL_RECEIVED','RECEIVED'].includes(r._status)) {
      aksi = `<button class="btn-secondary btn-sm" onclick="viewPRDetailUnified('${escapeHtml(r._unique_id)}')"><i class="fas fa-eye"></i> Detail</button>`;
      if (r._po_number) {
        aksi += `<button class="btn-secondary btn-sm" onclick="openPOByNumber('${escapeHtml(r._po_number)}')" title="Buka PO"><i class="fas fa-external-link-alt"></i></button>`;
      }
    } else {
      aksi = `<button class="btn-secondary btn-sm" onclick="viewPRDetailUnified('${escapeHtml(r._unique_id)}')"><i class="fas fa-eye"></i> Detail</button>`;
    }

    const prioBadge = r._priority === 'URGENT' ? '<span style="color:#EF4444;font-weight:600;">🔥 URGENT</span>'
                    : r._priority === 'HIGH'   ? '<span style="color:#F59E0B;font-weight:600;">⚡ HIGH</span>'
                    : r._priority === 'LOW'    ? '<span style="color:#94A3B8;">Low</span>'
                    : '<span style="color:#93C5FD;">Normal</span>';

    const totalEst = r._total_estimate != null
      ? formatRupiah(r._total_estimate)
      : (r._source === 'WAREHOUSE' ? '<span style="color:#64748B;">—</span>' : '-');

    return `<tr>
      <td><strong style="color:#FCD34D;">${escapeHtml(r._pr_no)}</strong></td>
      <td>${renderSourceBadge(r._source)}</td>
      <td>${fmtDate(r._date_sort)}</td>
      <td>${escapeHtml(r._division || '-')}</td>
      <td>${escapeHtml(r._requester || '-')}</td>
      <td style="max-width:220px;white-space:normal;font-size:0.72rem;">${escapeHtml(r._item_name)}<br><small style="color:#94A3B8;">${escapeHtml(r._category || '')}</small></td>
      <td>${r._qty} ${escapeHtml(r._unit || '')}</td>
      <td style="color:#6EE7B7;font-weight:bold;">${totalEst}</td>
      <td>${prioBadge}</td>
      <td>${statusBadge}</td>
      <td>${renderApprovalBadge(r._approval_status)}</td>
      <td>${r._po_number ? `<strong style="color:#FCD34D;font-size:0.72rem;">${escapeHtml(r._po_number)}</strong>` : '<span style="color:#475569;">—</span>'}</td>
      <td style="white-space:nowrap;">${aksi}</td>
    </tr>`;
  }).join('');
}

function viewPRDetailUnified(uniqueId) {
  const r = cachePRInbox.find(x => x._unique_id === uniqueId);
  if (!r) return;
  if (r._source === 'HR_GA') { viewPRDetailPurchasing(r.request_id); return; }

  if (r._source === 'WAREHOUSE') {
    const groupItems = cachePRInbox.filter(x => x._source === 'WAREHOUSE' && x._group_no === r._group_no);
    const html = `
      <div style="background:rgba(15,23,42,0.7); padding:1rem; border-radius:10px; margin-bottom:1rem; font-size:0.85rem;">
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
          <div><strong style="color:#94A3B8;">Group No:</strong><br>${escapeHtml(r._group_no || '-')}</div>
          <div><strong style="color:#94A3B8;">Sumber:</strong><br>📦 Warehouse</div>
          <div><strong style="color:#94A3B8;">Divisi:</strong><br>${escapeHtml(r._division || '-')}</div>
          <div><strong style="color:#94A3B8;">Pemohon:</strong><br>${escapeHtml(r._requester || '-')}</div>
          <div><strong style="color:#94A3B8;">Tanggal:</strong><br>${fmtDate(r._date_sort)}</div>
          <div><strong style="color:#94A3B8;">Status:</strong><br>${escapeHtml(r._status)}</div>
        </div>
      </div>
      <div style="background:rgba(15,23,42,0.7); padding:1rem; border-radius:10px; font-size:0.85rem;">
        <strong style="color:#94A3B8;">Item dalam Group (${groupItems.length}):</strong>
        <table class="service-table" style="margin-top:8px;">
          <thead><tr><th>PR NO</th><th>ITEM CODE</th><th>ITEM NAME</th><th>QTY REQ</th><th>QTY APP</th><th>PRIORITY</th><th>STATUS</th></tr></thead>
          <tbody>${groupItems.map(g => `<tr>
            <td><strong>${escapeHtml(g._pr_no)}</strong></td>
            <td>${escapeHtml(g._item_code || '-')}</td>
            <td>${escapeHtml(g._item_name || '-')}</td>
            <td style="color:#FCD34D;">${g._qty}</td>
            <td>${g.qty_approved || '—'}</td>
            <td>${escapeHtml(g._priority)}</td>
            <td>${escapeHtml(g._status)}</td>
          </tr>`).join('')}</tbody>
        </table>
      </div>`;
    document.getElementById('poDetailContent').innerHTML = html;
    document.getElementById('poDetailModal').classList.add('show');
    return;
  }

  const items = r._items || [];
  const itemsHtml = items.length
    ? `<table class="service-table" style="margin-top:8px;font-size:0.72rem;">
        <thead><tr>
          <th>#</th><th>PO TYPE</th><th>MANUFACTURE</th><th>NEGARA</th>
          <th>NAMA</th><th>MERK</th><th>TIPE</th><th>UKURAN</th><th>SPESIFIKASI</th>
          <th>QTY</th><th>UNIT</th><th>EST. HARGA</th><th>LINK VENDOR</th><th>CONTACT</th>
          <th>KEPERLUAN</th><th>KETERANGAN</th><th>EST. PEMAKAIAN</th>
        </tr></thead><tbody>
          ${items.map((it, i) => `<tr>
            <td>${i + 1}</td>
            <td>${escapeHtml(it.po_type || 'LOKAL')}</td>
            <td>${escapeHtml(it.manufacture || '-')}</td>
            <td>${escapeHtml(it.country || '-')}</td>
            <td><strong>${escapeHtml(it.item_name || '-')}</strong></td>
            <td>${escapeHtml(it.brand || '-')}</td>
            <td>${escapeHtml(it.model || '-')}</td>
            <td>${escapeHtml(it.size || '-')}</td>
            <td>${escapeHtml(it.specification || '-')}</td>
            <td style="color:#FCD34D;">${it.qty || 0}</td>
            <td>${escapeHtml(it.unit || '-')}</td>
            <td>${formatRupiah(it.estimated_price)}</td>
            <td>${escapeHtml(it.link_vendor || '-')}</td>
            <td>${escapeHtml(it.vendor_contact || '-')}</td>
            <td>${escapeHtml(it.purpose || '-')}</td>
            <td>${escapeHtml(it.notes || '-')}</td>
            <td>${fmtDate(it.usage_estimate)}</td>
          </tr>`).join('')}
        </tbody></table>`
    : '<div style="color:#94A3B8;font-size:0.8rem;">Tidak ada item.</div>';

  const html = `
    <div style="background:rgba(15,23,42,0.7); padding:1rem; border-radius:10px; margin-bottom:1rem; font-size:0.85rem;">
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
        <div><strong style="color:#94A3B8;">No. PR:</strong><br>${escapeHtml(r._pr_no)}</div>
        <div><strong style="color:#94A3B8;">Sumber:</strong><br>${renderSourceBadge(r._source)}</div>
        <div><strong style="color:#94A3B8;">Tanggal:</strong><br>${fmtDate(r._date_sort)}</div>
        <div><strong style="color:#94A3B8;">Divisi:</strong><br>${escapeHtml(r._division || '-')}</div>
        <div><strong style="color:#94A3B8;">Pemohon:</strong><br>${escapeHtml(r._requester || '-')}</div>
        <div><strong style="color:#94A3B8;">Prioritas:</strong><br>${escapeHtml(r._priority || 'NORMAL')}</div>
        <div><strong style="color:#94A3B8;">Status:</strong><br>${escapeHtml(r._status || '-')}</div>
        <div><strong style="color:#94A3B8;">Approval:</strong><br>${renderApprovalBadge(r._approval_status)}</div>
        ${r._po_number ? `<div style="grid-column:1/-1;"><strong style="color:#94A3B8;">No. PO:</strong> <span style="color:#FCD34D;font-weight:bold;">${escapeHtml(r._po_number)}</span></div>` : ''}
      </div>
    </div>
    <div style="background:rgba(15,23,42,0.7); padding:1rem; border-radius:10px;">
      <strong style="color:#94A3B8;">Item (${items.length}):</strong>
      ${itemsHtml}
    </div>`;
  document.getElementById('poDetailContent').innerHTML = html;
  document.getElementById('poDetailModal').classList.add('show');
}

function viewPRDetailPurchasing(id) {
  const r = cachePRInbox.find(x => String(x.request_id) === String(id) && x._source === 'HR_GA');
  if (!r) return;
  const statusLabel = { APPROVED: '✅ Siap dibuat PO', PURCHASED: '📦 Sudah dibuat PO', RECEIVED: '🎁 Barang sudah diterima' }[r.status] || r.status;

  const html = `
    <div style="background:rgba(15,23,42,0.7); padding:1rem; border-radius:10px; margin-bottom:1rem;">
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; font-size:0.85rem;">
        <div><strong style="color:#94A3B8;">No. PR:</strong><br>${escapeHtml(r.request_no)}</div>
        <div><strong style="color:#94A3B8;">Tanggal:</strong><br>${fmtDate(r.request_date)}</div>
        <div><strong style="color:#94A3B8;">Divisi:</strong><br>${escapeHtml(r.requester_division || '-')}</div>
        <div><strong style="color:#94A3B8;">Pemohon:</strong><br>${escapeHtml(r.requester_name || '-')}</div>
        <div><strong style="color:#94A3B8;">Kategori:</strong><br>${escapeHtml(r.category || '-')}</div>
        <div><strong style="color:#94A3B8;">Prioritas:</strong><br>${escapeHtml(r.priority || '-')}</div>
      </div>
    </div>
    <div style="background:rgba(15,23,42,0.7); padding:1rem; border-radius:10px; margin-bottom:1rem; font-size:0.85rem;">
      <strong style="color:#94A3B8;">Item:</strong> ${escapeHtml(r.item_name)}<br>
      <strong style="color:#94A3B8;">Spesifikasi:</strong> ${escapeHtml(r.specification || '-')}<br>
      <strong style="color:#94A3B8;">Qty:</strong> ${r.qty} ${escapeHtml(r.unit || '')}<br>
      <strong style="color:#94A3B8;">Estimasi:</strong> ${formatRupiah(r.estimated_price)} × ${r.qty} = <span style="color:#6EE7B7;font-weight:bold;">${formatRupiah(r.total_estimate)}</span>
    </div>
    <div style="background:rgba(15,23,42,0.7); padding:1rem; border-radius:10px; font-size:0.85rem;">
      <div style="margin-bottom:8px;"><strong style="color:#94A3B8;">Status:</strong> ${statusLabel}</div>
      ${r.po_number ? `<div style="margin-bottom:6px;"><strong style="color:#94A3B8;">No. PO:</strong> <span style="color:#FCD34D;font-weight:bold;">${escapeHtml(r.po_number)}</span></div>` : ''}
      ${r.purchased_at ? `<div style="margin-bottom:6px;"><strong style="color:#94A3B8;">Tanggal PO:</strong> ${fmtDate(r.purchased_at)}</div>` : ''}
      ${r.received_at ? `<div style="margin-bottom:6px;"><strong style="color:#94A3B8;">Tanggal Terima:</strong> ${fmtDate(r.received_at)}</div>` : ''}
      ${r.pimpinan_name ? `<div style="margin-bottom:6px;"><strong style="color:#94A3B8;">ACC Pimpinan:</strong> ${escapeHtml(r.pimpinan_name)} (${fmtDate(r.pimpinan_approved_at)})</div>` : ''}
      ${r.reason ? `<div><strong style="color:#94A3B8;">Alasan:</strong> ${escapeHtml(r.reason)}</div>` : ''}
    </div>`;
  document.getElementById('poDetailContent').innerHTML = html;
  document.getElementById('poDetailModal').classList.add('show');
}

function openPOByNumber(poNumber) {
  const po = cachePOList.find(p => p.po_number === poNumber);
  if (!po) { alert(`PO ${poNumber} tidak ditemukan.`); return; }
  viewPODetail(po.po_id);
}

// ================================================================
// ✅ v2.5: PRINT PO — buka laporan-po.html di tab baru
// ================================================================
function printPO(poId) {
  if (!poId) return;
  const url = `laporan-po.html?po_id=${encodeURIComponent(poId)}`;
  const w = window.open(url, '_blank');
  if (!w) {
    alert('Popup diblokir — izinkan popup untuk cetak PO.');
  }
}

// ================================================================
// ✅ v2.8 NEW: PRINT LAPORAN KPI PURCHASING
// ================================================================

/**
 * Buka laporan KPI Tim Purchasing di tab baru.
 * @param {string} start - YYYY-MM-DD (default: awal bulan ini)
 * @param {string} end   - YYYY-MM-DD (default: hari ini / akhir bulan)
 * @param {string} type  - '' | 'LOKAL' | 'INTERNASIONAL' | 'UMUM'
 */
function printPurchasingTeamReport(start, end, type = '') {
  // Default: bulan berjalan
  if (!start || !end) {
    const today = new Date();
    const y = today.getFullYear();
    const m = String(today.getMonth() + 1).padStart(2, '0');
    const firstDay = `${y}-${m}-01`;
    const lastDay  = `${y}-${m}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
    start = start || firstDay;
    end   = end   || lastDay;
  }

  const url = `kpireport-purchasing.html?mode=team&start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`
            + (type ? `&type=${encodeURIComponent(type)}` : '');

  const w = window.open(url, '_blank');
  if (!w) {
    alert('Popup diblokir — izinkan popup untuk cetak laporan.');
  }
}

/**
 * Cetak laporan KPI dari filter di tab Reports (bulan + tipe).
 * Tombol: "🖨 Cetak Laporan KPI" di tab Reports.
 */
function printPurchasingTeamReportFromFilter() {
  const month = document.getElementById('reportMonth')?.value;   // 'YYYY-MM'
  const type  = document.getElementById('reportType')?.value || '';

  if (!month) {
    alert('Pilih bulan terlebih dahulu di tab Laporan.');
    return;
  }

  const [y, m] = month.split('-');
  const firstDay = `${y}-${m}-01`;
  const lastDay  = `${y}-${m}-${String(new Date(parseInt(y), parseInt(m), 0).getDate()).padStart(2, '0')}`;

  printPurchasingTeamReport(firstDay, lastDay, type);
}

/**
 * Buka rapor internal 1 PO (detail lengkap: item, biaya, approval, receiving).
 * Berbeda dengan printPO() yang membuka laporan-po.html (dokumen formal ke vendor).
 */
function printPORapor(poId) {
  if (!poId) return;
  const url = `kpireport-purchasing.html?mode=po&po_id=${encodeURIComponent(poId)}`;
  const w = window.open(url, '_blank');
  if (!w) {
    alert('Popup diblokir — izinkan popup untuk cetak laporan.');
  }
}

// ================================================================
// KONFIRMASI PR → PO + GUARD duplikat
// ================================================================
function openConfirmPRToPO(uniqueId) {
  const r = cachePRInbox.find(x => x._unique_id === uniqueId);
  if (!r || !r._unified_id) { alert('PR tidak ditemukan atau bukan unified PR.'); return; }
  if (!['SUBMITTED', 'APPROVED'].includes(r._status)) {
    alert(`PR berstatus ${r._status} tidak bisa dikonfirmasi.`);
    return;
  }

  if (r.status === 'PO_CREATED' || r.po_id || r.po_number) {
    const confirmMsg = `⚠️ PR ini sudah memiliki PO: ${r.po_number || r.po_id}.\n\n` +
                       `Apakah Anda ingin membuat PO TAMBAHAN untuk PR yang sama?\n\n` +
                       `(Disarankan: TIDAK — buka PO yang sudah ada untuk menghindari duplikat)`;
    if (!confirm(confirmMsg)) {
      if (r.po_number) openPOByNumber(r.po_number);
      return;
    }
  }

  openPOFormFromUnifiedPR(r);
}

function openPOFormFromUnifiedPR(pr) {
  resetPOForm();
  currentConfirmPRId = pr._unified_id;
  document.getElementById('poPrId').value = pr._unified_id || '';
  document.getElementById('poPrNumber').value = pr._pr_no || '';
  document.getElementById('poDate').value = new Date().toISOString().slice(0,10);

  onPOTypeChange();
  populateSupplierDropdown();

  const infoEl = document.getElementById('poSourcePRInfo');
  if (infoEl) {
    infoEl.style.display = 'block';
    infoEl.innerHTML = `
      <strong><i class="fas fa-file-invoice"></i> Dari PR: ${escapeHtml(pr._pr_no)}</strong>
      — Sumber: ${renderSourceBadge(pr._source)}
      · Pemohon: <strong>${escapeHtml(pr._requester || '-')}</strong>
      · Priority: ${escapeHtml(pr._priority || 'NORMAL')}
      ${pr._po_number ? ` · <span style="color:#FCA5A5;">⚠️ Sebelumnya pernah dibuat PO: ${escapeHtml(pr._po_number)}</span>` : ''}`;
  }

  if (pr._division) {
    const sel = document.getElementById('poNeedType');
    for (const opt of sel.options) { if (opt.value === pr._division) { sel.value = pr._division; break; } }
  }
  if (pr._category) {
    const cat = String(pr._category).toUpperCase();
    const sel = document.getElementById('poCategory');
    for (const opt of sel.options) { if (opt.value === cat) { sel.value = cat; break; } }
  }

  const items = pr._items || [];
  if (items.length && items[0].po_type) {
    const selType = document.getElementById('poType');
    const target = items[0].po_type === 'INTERNASIONAL' ? 'INTERNASIONAL' : 'LOKAL';
    for (const opt of selType.options) { if (opt.value === target) { selType.value = target; break; } }
    onPOTypeChange();
  }

  if (items.length) {
    items.forEach(it => {
      addPOItemRow({
        stock_code: '', po_type: it.po_type || 'LOKAL',
        manufacture: it.manufacture, country: it.country,
        item_name: it.item_name, brand: it.brand, model: it.model, size: it.size,
        specification: it.specification, qty: it.qty, unit: it.unit,
        unit_price: it.estimated_price || 0,
        link_vendor: it.link_vendor, vendor_contact: it.vendor_contact
      });
    });
  } else {
    addPOItemRow();
  }

  document.getElementById('poFormTitle').textContent = `Konfirmasi PR → PO · ${pr._pr_no}`;
  const saveBtn = document.getElementById('btnSavePO');
  if (saveBtn) saveBtn.innerHTML = '<i class="fas fa-check-double"></i> Konfirmasi & Buat PO';
  document.getElementById('poFormModal').classList.add('show');
}

// ================================================================
// LEGACY: CONVERT PR → PO
// ================================================================
function openConvertPR(prId) {
  const r = cachePRInbox.find(x => x._source === 'HR_GA' && String(x.request_id) === String(prId));
  if (!r) { alert('PR tidak ditemukan!'); return; }
  if (r._status !== 'APPROVED') { alert(`PR berstatus ${r._status} — tidak bisa dibuatkan PO.`); return; }
  currentConvertPRId = prId;

  const html = `
    <div style="background:rgba(15,23,42,0.7); padding:1rem; border-radius:10px; margin-bottom:1rem;">
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
        <div><strong style="color:#94A3B8;">No. PR:</strong><br>${escapeHtml(r.request_no)}</div>
        <div><strong style="color:#94A3B8;">Tanggal:</strong><br>${fmtDate(r.request_date)}</div>
        <div><strong style="color:#94A3B8;">Divisi:</strong><br>${escapeHtml(r.requester_division || '-')}</div>
        <div><strong style="color:#94A3B8;">Pemohon:</strong><br>${escapeHtml(r.requester_name || '-')}</div>
        <div style="grid-column:1/-1;"><strong style="color:#94A3B8;">Item:</strong><br><strong>${escapeHtml(r.item_name)}</strong></div>
        <div><strong style="color:#94A3B8;">Qty:</strong><br>${r.qty} ${escapeHtml(r.unit || '')}</div>
        <div><strong style="color:#94A3B8;">Estimasi Total:</strong><br><span style="color:#6EE7B7;font-weight:bold;">${formatRupiah(r.total_estimate)}</span></div>
        <div style="grid-column:1/-1;"><strong style="color:#94A3B8;">Spesifikasi:</strong><br>${escapeHtml(r.specification || '-')}</div>
        <div style="grid-column:1/-1;"><strong style="color:#94A3B8;">Vendor Rekomendasi:</strong><br>${escapeHtml(r.vendor_suggestion || 'Belum ada')}</div>
      </div>
    </div>
    <p style="color:#94A3B8;font-size:0.8rem;"><i class="fas fa-info-circle"></i> Data PR akan otomatis terisi di form PO.</p>`;
  document.getElementById('convertPRContent').innerHTML = html;
  document.getElementById('convertPRModal').classList.add('show');
}

function closeConvertPR() {
  document.getElementById('convertPRModal').classList.remove('show');
  currentConvertPRId = null;
}

function confirmConvertPR() {
  const r = cachePRInbox.find(x => x._source === 'HR_GA' && String(x.request_id) === String(currentConvertPRId));
  if (!r) return;
  closeConvertPR();
  openPOFormFromLegacyPR(r);
}

function openConvertWHPR(groupNo) {
  if (!groupNo) { alert('Group No tidak valid'); return; }
  const groupItems = cachePRInbox.filter(x =>
    x._source === 'WAREHOUSE' && x._group_no === groupNo && x._status === 'APPROVED');
  if (!groupItems.length) { alert('Tidak ada item APPROVED dalam group ini.'); return; }

  resetPOForm();
  document.getElementById('poDate').value = new Date().toISOString().slice(0,10);
  document.getElementById('poPrNumber').value = groupNo;
  document.getElementById('poNeedType').value = 'STOK GUDANG';
  document.getElementById('poCategory').value = 'KOMPONEN';
  onPOTypeChange();
  populateSupplierDropdown();

  groupItems.forEach(it => {
    addPOItemRow({
      stock_code: it._item_code, item_name: it._item_name,
      qty: it.qty_approved || it._qty || 1, unit: it._unit || 'Pcs', unit_price: 0
    });
  });

  document.getElementById('poFormTitle').textContent = `Buat PO dari Warehouse PR — Group ${groupNo} (${groupItems.length} item)`;
  const saveBtn = document.getElementById('btnSavePO');
  if (saveBtn) saveBtn.innerHTML = '<i class="fas fa-save"></i> Simpan PO';
  document.getElementById('poFormModal').classList.add('show');
}

function openPOFormFromLegacyPR(pr) {
  resetPOForm();
  document.getElementById('poDate').value = new Date().toISOString().slice(0,10);
  document.getElementById('poPrNumber').value = pr.request_no || '';
  onPOTypeChange();
  populateSupplierDropdown();

  if (pr.vendor_suggestion) {
    document.getElementById('poSupplierManual').value = pr.vendor_suggestion;
    const found = cacheVendors.find(v => v.vendor_name === pr.vendor_suggestion);
    if (found) { document.getElementById('poSupplierSelect').value = found.vendor_name; document.getElementById('poSupplierManual').value = ''; }
  }
  if (pr.requester_division) document.getElementById('poNeedType').value = pr.requester_division;
  if (pr.category) {
    const cat = String(pr.category).toUpperCase();
    const sel = document.getElementById('poCategory');
    for (const opt of sel.options) { if (opt.value === cat) { sel.value = cat; break; } }
  }

  addPOItemRow({
    stock_code: '', item_name: pr.item_name, qty: pr.qty || 1,
    unit: pr.unit || 'Pcs', unit_price: pr.estimated_price || 0
  });

  document.getElementById('poFormTitle').textContent = `Buat PO dari PR ${pr.request_no}`;
  const saveBtn = document.getElementById('btnSavePO');
  if (saveBtn) saveBtn.innerHTML = '<i class="fas fa-save"></i> Simpan PO';
  document.getElementById('poFormModal').classList.add('show');
}

// ================================================================
// PO FORM CORE
// ================================================================
function generatePONumber(type) {
  const d = new Date();
  const yy = String(d.getFullYear()).slice(-2);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  let prefix = 'PO/FN';
  if (type === 'INTERNASIONAL' || type === 'IMPOR') prefix = 'PO/FN-LN';
  const existing = cachePOList.filter(p => p.po_number?.startsWith(`${prefix}/${yy}${mm}`)).length;
  return `${prefix}/${yy}${mm}/${String(existing + 1).padStart(3, '0')}`;
}

function onPOTypeChange() {
  const type = document.getElementById('poType').value;
  const el = document.getElementById('poNumber');
  if (el && !document.getElementById('poEditId').value) el.value = generatePONumber(type);
}

function onSupplierChange() {
  const v = document.getElementById('poSupplierSelect').value;
  if (v) document.getElementById('poSupplierManual').value = '';
}

function openPOFormFromScratch() {
  resetPOForm();
  document.getElementById('poDate').value = new Date().toISOString().slice(0,10);
  onPOTypeChange();
  populateSupplierDropdown();
  addPOItemRow();
  document.getElementById('poFormTitle').textContent = 'Buat PO Manual';
  const saveBtn = document.getElementById('btnSavePO');
  if (saveBtn) saveBtn.innerHTML = '<i class="fas fa-save"></i> Simpan PO';
  document.getElementById('poFormModal').classList.add('show');
}

function resetPOForm() {
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  set('poEditId', ''); set('poPrId', ''); set('poNumber', ''); set('poDate', '');
  set('poPrNumber', ''); set('poSupplierSelect', ''); set('poSupplierManual', '');
  set('poNeedType', ''); set('poCategory', ''); set('poItemStatus', 'ON GOING');
  set('poPaymentStatus', 'UNPAID'); set('poPaymentAmount', '0');
  set('poSubtotal', '0'); set('poShipping', '0'); set('poServiceFee', '0');
  set('poDiscount', '0'); set('poTax', '0'); set('poGrandTotal', '0');
  set('poNotes', ''); set('poType', 'UMUM');

  const payStatusEl = document.getElementById('poPaymentStatus');
  const payAmountEl = document.getElementById('poPaymentAmount');
  if (payStatusEl) { payStatusEl.disabled = false; payStatusEl.title = ''; }
  if (payAmountEl) { payAmountEl.disabled = false; payAmountEl.title = ''; }

  const infoEl = document.getElementById('poSourcePRInfo');
  if (infoEl) { infoEl.style.display = 'none'; infoEl.innerHTML = ''; }

  const itemsBody = document.getElementById('poItemsBody');
  if (itemsBody) itemsBody.innerHTML = '';
  poItemRowCounter = 0;
  currentConfirmPRId = null;
}

function closePOForm() {
  document.getElementById('poFormModal').classList.remove('show');
  currentConfirmPRId = null;
}

function populateSupplierDropdown() {
  const sel = document.getElementById('poSupplierSelect');
  if (!sel) return;
  sel.innerHTML = '<option value="">-- Pilih Vendor Terdaftar --</option>' +
    cacheVendors.map(v => `<option value="${escapeHtml(v.vendor_name)}">${escapeHtml(v.vendor_name)} (${escapeHtml(v.vendor_type || 'LOKAL')})</option>`).join('');
}

function addPOItemRow(data = null) {
  const tbody = document.getElementById('poItemsBody');
  if (!tbody) return;
  poItemRowCounter++;
  const tr = document.createElement('tr');
  tr.setAttribute('data-row', poItemRowCounter);
  tr.innerHTML = `
    <td><input type="text" class="po-it-code" placeholder="Kode" /></td>
    <td>
      <select class="po-it-pottype">
        <option value="LOKAL">Lokal</option>
        <option value="INTERNASIONAL">Internasional</option>
      </select>
    </td>
    <td><input type="text" class="po-it-manufacture" placeholder="Manufacture" /></td>
    <td><input type="text" class="po-it-country" placeholder="Negara" /></td>
    <td><input type="text" class="po-it-name" placeholder="Nama barang / jasa" required /></td>
    <td><input type="text" class="po-it-brand" placeholder="Merk" /></td>
    <td><input type="text" class="po-it-model" placeholder="Tipe" /></td>
    <td><input type="text" class="po-it-size" placeholder="Ukuran" /></td>
    <td><input type="text" class="po-it-specification" placeholder="Spesifikasi" /></td>
    <td><input type="number" class="po-it-qty" value="1" min="0.01" step="0.01" oninput="recalcPOTotal()" /></td>
    <td><input type="text" class="po-it-unit" value="Pcs" /></td>
    <td><input type="number" class="po-it-price" value="0" min="0" oninput="recalcPOTotal()" /></td>
    <td><input type="number" class="po-it-total" readonly style="color:#6EE7B7;font-weight:bold;" /></td>
    <td><input type="text" class="po-it-link" placeholder="Link vendor" /></td>
    <td><input type="text" class="po-it-contact" placeholder="Contact" /></td>
    <td><button type="button" class="btn-danger" onclick="this.closest('tr').remove(); recalcPOTotal();"><i class="fas fa-times"></i></button></td>
  `;
  tbody.appendChild(tr);

  if (data) {
    tr.querySelector('.po-it-code').value          = data.stock_code || '';
    tr.querySelector('.po-it-pottype').value       = data.po_type || 'LOKAL';
    tr.querySelector('.po-it-manufacture').value   = data.manufacture || '';
    tr.querySelector('.po-it-country').value       = data.country || '';
    tr.querySelector('.po-it-name').value          = data.item_name || '';
    tr.querySelector('.po-it-brand').value         = data.brand || '';
    tr.querySelector('.po-it-model').value         = data.model || '';
    tr.querySelector('.po-it-size').value          = data.size || '';
    tr.querySelector('.po-it-specification').value = data.specification || '';
    tr.querySelector('.po-it-qty').value           = data.qty || 1;
    tr.querySelector('.po-it-unit').value          = data.unit || 'Pcs';
    tr.querySelector('.po-it-price').value         = data.unit_price || 0;
    tr.querySelector('.po-it-link').value          = data.link_vendor || '';
    tr.querySelector('.po-it-contact').value       = data.vendor_contact || '';
  }
  recalcPOTotal();
}

function recalcPOTotal() {
  const rows = document.querySelectorAll('#poItemsBody tr');
  let subtotal = 0;
  rows.forEach(tr => {
    const qty = parseFloat(tr.querySelector('.po-it-qty')?.value) || 0;
    const price = parseFloat(tr.querySelector('.po-it-price')?.value) || 0;
    const total = qty * price;
    const el = tr.querySelector('.po-it-total');
    if (el) el.value = Math.round(total);
    subtotal += total;
  });

  document.getElementById('poSubtotal').value = Math.round(subtotal);
  const ship    = parseFloat(document.getElementById('poShipping').value)    || 0;
  const service = parseFloat(document.getElementById('poServiceFee').value)  || 0;
  const disc    = parseFloat(document.getElementById('poDiscount').value)    || 0;
  const tax     = parseFloat(document.getElementById('poTax').value)         || 0;
  const grand   = subtotal + ship + service - disc + tax;
  document.getElementById('poGrandTotal').value = Math.round(grand);
}

// ================================================================
// SAVE PO — v2.4
// ================================================================
async function savePO() {
  const poNumber = document.getElementById('poNumber').value.trim();
  const poDate   = document.getElementById('poDate').value;
  const supplier = document.getElementById('poSupplierSelect').value || document.getElementById('poSupplierManual').value.trim();
  const editId   = document.getElementById('poEditId').value;
  const prId     = document.getElementById('poPrId').value;

  if (!poNumber) { alert('No. PO wajib diisi!'); return; }
  if (!poDate)   { alert('Tanggal PO wajib diisi!'); return; }
  if (!supplier) { alert('Supplier wajib diisi!'); return; }

  const items = [];
  document.querySelectorAll('#poItemsBody tr').forEach(tr => {
    const name = tr.querySelector('.po-it-name')?.value.trim();
    if (!name) return;
    items.push({
      stock_code: tr.querySelector('.po-it-code')?.value.trim() || null,
      po_type: tr.querySelector('.po-it-pottype')?.value || 'LOKAL',
      manufacture: tr.querySelector('.po-it-manufacture')?.value.trim() || null,
      country: tr.querySelector('.po-it-country')?.value.trim() || null,
      item_name: name,
      brand: tr.querySelector('.po-it-brand')?.value.trim() || null,
      model: tr.querySelector('.po-it-model')?.value.trim() || null,
      size: tr.querySelector('.po-it-size')?.value.trim() || null,
      specification: tr.querySelector('.po-it-specification')?.value.trim() || null,
      qty: parseFloat(tr.querySelector('.po-it-qty')?.value) || 0,
      unit: tr.querySelector('.po-it-unit')?.value.trim() || 'Pcs',
      unit_price: parseFloat(tr.querySelector('.po-it-price')?.value) || 0,
      total_price: parseFloat(tr.querySelector('.po-it-total')?.value) || 0,
      link_vendor: tr.querySelector('.po-it-link')?.value.trim() || null,
      vendor_contact: tr.querySelector('.po-it-contact')?.value.trim() || null
    });
  });
  if (!items.length) { alert('Minimal 1 item barang/jasa!'); return; }

  if (prId && !editId) {
    try {
      const { data: existingPO, error: chkErr } = await sb.from('purchase_orders')
        .select('po_id, po_number').eq('pr_id', prId).maybeSingle();
      if (!chkErr && existingPO) {
        alert(`⛔ PR ini sudah memiliki PO: ${existingPO.po_number}.\n\n` +
              `Tidak bisa membuat PO baru untuk PR yang sama.`);
        return;
      }
    } catch (chkE) { console.warn('[savePO] Pre-check error:', chkE); }
  }

  let requiresReApproval = false;
  if (editId) {
    const existing = cachePOList.find(p => String(p.po_id) === String(editId));
    if (existing) {
      const oldApv = existing.approval_status || 'DRAFT';
      const oldTotal = Number(existing.grand_total) || 0;
      const paidAmount = Number(existing.payment_amount) || 0;
      const newTotal = parseFloat(document.getElementById('poGrandTotal').value) || 0;

      if (oldApv === 'APPROVED' && Math.abs(oldTotal - newTotal) > 0.01) {
        const diff = newTotal - oldTotal;
        const diffLabel = diff > 0 ? `+${formatRupiah(diff)}` : formatRupiah(diff);

        let financeNote = '';
        if (paidAmount > 0) {
          if (newTotal < paidAmount) {
            financeNote = `\n\n⚠️ Finance sudah bayar ${formatRupiah(paidAmount)}.\n` +
                          `Grand Total baru (${formatRupiah(newTotal)}) < Dibayar (${formatRupiah(paidAmount)}).\n` +
                          `→ Finance perlu REFUND: ${formatRupiah(paidAmount - newTotal)}`;
          } else if (diff > 0) {
            financeNote = `\n\n⚠️ Finance sudah bayar ${formatRupiah(paidAmount)}.\n` +
                          `Grand Total naik ${formatRupiah(diff)}.\n` +
                          `→ Finance perlu TAMBAH PEMBAYARAN (top-up): ${formatRupiah(diff)}`;
          }
        }

        if (!confirm(
          `⚠️ Grand Total PO berubah pada PO yang sudah APPROVED.\n\n` +
          `Grand Total lama: ${formatRupiah(oldTotal)}\n` +
          `Grand Total baru: ${formatRupiah(newTotal)}\n` +
          `Selisih: ${diffLabel}` + financeNote +
          `\n\nPO akan kembali ke status PENDING_OWNER untuk re-approval Owner.\n\nLanjutkan?`
        )) return;
        requiresReApproval = true;
      }
    }
  }

  const payload = {
    po_number: poNumber, po_date: poDate,
    po_type: document.getElementById('poType').value,
    supplier,
    pr_number: document.getElementById('poPrNumber').value.trim() || null,
    need_type: document.getElementById('poNeedType').value || null,
    category: document.getElementById('poCategory').value || null,
    item_status: document.getElementById('poItemStatus').value,
    subtotal: parseFloat(document.getElementById('poSubtotal').value) || 0,
    shipping_cost: parseFloat(document.getElementById('poShipping').value) || 0,
    service_fee: parseFloat(document.getElementById('poServiceFee').value) || 0,
    discount: parseFloat(document.getElementById('poDiscount').value) || 0,
    tax_amount: parseFloat(document.getElementById('poTax').value) || 0,
    grand_total: parseFloat(document.getElementById('poGrandTotal').value) || 0,
    notes: document.getElementById('poNotes').value.trim() || null,
    created_by: currentSession.full_name || currentSession.username || 'Purchasing',
    updated_at: new Date().toISOString()
  };

  if (!editId) {
    payload.payment_status = 'UNPAID';
    payload.payment_amount = 0;
  }

  if (prId && !editId) {
    payload.pr_id = prId;
    payload.approval_status = 'DRAFT';
    payload.vendor_order_status = 'NOT_ORDERED';
  }

  showLoading(true);
  let oldItemsBackup = null;

  try {
    let poId = editId;

    if (editId) {
      const { error } = await sb.from('purchase_orders').update(payload).eq('po_id', editId);
      if (error) throw error;

      const { data: oldItems } = await sb.from('purchase_order_items').select('*').eq('po_id', editId);
      oldItemsBackup = oldItems || [];

      await sb.from('purchase_order_items').delete().eq('po_id', editId);
    } else {
      const { data, error } = await sb.from('purchase_orders').insert(payload).select().single();
      if (error) throw error;
      poId = data.po_id;
    }

    const itemsPayload = items.map(it => ({ ...it, po_id: poId }));
    const { error: e2 } = await sb.from('purchase_order_items').insert(itemsPayload);

    if (e2) {
      if (!editId) {
        console.error('[savePO] Items gagal, rollback header:', e2.message);
        try { await sb.from('purchase_orders').delete().eq('po_id', poId); } catch (rbE) { console.error('Rollback:', rbE); }
      } else if (oldItemsBackup && oldItemsBackup.length) {
        console.warn('[savePO] Items baru gagal, restore old items:', e2.message);
        try {
          const restorePayload = oldItemsBackup.map(it => {
            const copy = { ...it };
            delete copy.item_id;
            return copy;
          });
          await sb.from('purchase_order_items').insert(restorePayload);
        } catch (rstE) { console.error('Restore error:', rstE); }
      }
      throw new Error('Insert items gagal: ' + e2.message);
    }

    const nowIso = new Date().toISOString();

    if (prId) {
      const prUpdate = {
        status: 'PO_CREATED',
        po_id: poId,
        po_number: poNumber,
        updated_at: nowIso
      };

      if (!editId) {
        prUpdate.approval_status = 'DRAFT';
        prUpdate.progress_label = `PO Dibuat — ${poNumber}`;
      } else if (requiresReApproval) {
        prUpdate.approval_status = 'PENDING_OWNER';
        prUpdate.progress_label = 'Grand Total berubah — butuh re-approval Owner';
      }

      const { error: ePr } = await sb.from('purchase_requests').update(prUpdate).eq('id', prId);
      if (ePr) {
        console.error('[savePO] Update PR gagal, rollback:', ePr.message);
        if (!editId) {
          try {
            await sb.from('purchase_order_items').delete().eq('po_id', poId);
            await sb.from('purchase_orders').delete().eq('po_id', poId);
          } catch (rbE) { console.error('Rollback:', rbE); }
        }
        throw new Error('Gagal update PR: ' + ePr.message + '. PO dibatalkan otomatis.');
      }
    }

    if (requiresReApproval && editId) {
      await sb.from('purchase_orders').update({
        approval_status: 'PENDING_OWNER',
        approval_sent_at: nowIso,
        approved_at: null,
        approved_by: null,
        approval_notes: 'Grand Total berubah — butuh re-approval Owner',
        updated_at: nowIso
      }).eq('po_id', editId);
    }

    const prNumber = payload.pr_number;
    if (!prId && prNumber) {
      const gaPR = cachePRInbox.find(p => p._source === 'HR_GA' && p.request_no === prNumber);
      if (gaPR && gaPR.status === 'APPROVED') {
        const { error: eGa } = await sb.from('ga_purchase_requests').update({
          status: 'PURCHASED', po_number: poNumber,
          purchased_at: nowIso, updated_at: nowIso
        }).eq('request_id', gaPR.request_id);
        if (eGa) console.warn('Update GA PR error:', eGa.message);
      }
      const whItems = cachePRInbox.filter(p =>
        p._source === 'WAREHOUSE' && p._group_no === prNumber && p._status === 'APPROVED');
      for (const item of whItems) {
        const { error: eWh } = await sb.from('inventory_purchase_request').update({
          status: 'PURCHASED', po_number: poNumber, po_id: poId,
          supplier_name: supplier, purchased_at: nowIso, updated_date: nowIso
        }).eq('pr_no', item.pr_no);
        if (eWh) console.warn(`Update WH PR ${item.pr_no} error:`, eWh.message);
      }
    }

    let msg;
    if (requiresReApproval) {
      msg = `✅ PO ${poNumber} disimpan. Grand Total berubah → PENDING_OWNER untuk re-approval.`;
    } else if (prId && !editId) {
      msg = `✅ PO ${poNumber} dibuat dari PR. PR dikonfirmasi & siap diajukan approval Owner.`;
    } else {
      msg = `✅ PO ${poNumber} berhasil disimpan.`;
    }
    showMessage(msg, true);
    closePOForm();
    await loadAllPurchasing();
  } catch (e) {
    alert('Gagal: ' + e.message);
    console.error(e);
  } finally {
    showLoading(false);
  }
}

// ================================================================
// EDIT PO
// ================================================================
async function editPO(id) {
  const p = cachePOList.find(x => String(x.po_id) === String(id));
  if (!p) return;

  const apv = p.approval_status || 'DRAFT';
  if (!['DRAFT', 'REJECTED', 'APPROVED'].includes(apv)) {
    alert(`PO berstatus ${apv} tidak bisa diedit.\n\n` +
          `PENDING_OWNER: batalkan pengajuan dulu.\nORDERED: sudah dipesan ke vendor.`);
    return;
  }

  showLoading(true);
  try {
    await fetchPOItems(id);
    resetPOForm();
    const set = (i, v) => { const el = document.getElementById(i); if (el) el.value = v ?? ''; };
    set('poEditId', p.po_id);
    set('poNumber', p.po_number);
    set('poDate', p.po_date);
    set('poType', p.po_type === 'IMPOR' ? 'INTERNASIONAL' : (p.po_type || 'UMUM'));
    set('poPrNumber', p.pr_number || '');
    populateSupplierDropdown();
    const foundVendor = cacheVendors.find(v => v.vendor_name === p.supplier);
    if (foundVendor) set('poSupplierSelect', p.supplier);
    else set('poSupplierManual', p.supplier);
    set('poNeedType', p.need_type || '');
    set('poCategory', p.category || '');
    set('poItemStatus', p.item_status || 'ON GOING');
    set('poPaymentStatus', p.payment_status || 'UNPAID');
    set('poPaymentAmount', p.payment_amount || 0);
    set('poShipping', p.shipping_cost || 0);
    set('poServiceFee', p.service_fee || 0);
    set('poDiscount', p.discount || 0);
    set('poTax', p.tax_amount || 0);
    set('poNotes', p.notes || '');

    if (p.pr_id) {
      document.getElementById('poPrId').value = p.pr_id;
      const infoEl = document.getElementById('poSourcePRInfo');
      if (infoEl) {
        infoEl.style.display = 'block';
        infoEl.innerHTML = `<strong><i class="fas fa-file-invoice"></i> PR Linked:</strong> ${escapeHtml(p.pr_number || p.pr_id)}`;
      }
    }

    const payStatusEl = document.getElementById('poPaymentStatus');
    const payAmountEl = document.getElementById('poPaymentAmount');
    const paidAmount = Number(p.payment_amount) || 0;

    if (apv === 'APPROVED' || paidAmount > 0) {
      if (payStatusEl) { payStatusEl.disabled = true; payStatusEl.title = 'Dikelola oleh Finance Center'; }
      if (payAmountEl) { payAmountEl.disabled = true; payAmountEl.title = 'Dikelola oleh Finance Center'; }
    } else {
      if (payStatusEl) { payStatusEl.disabled = false; payStatusEl.title = ''; }
      if (payAmountEl) { payAmountEl.disabled = false; payAmountEl.title = ''; }
    }

    const poItems = cachePOItems.filter(it => String(it.po_id) === String(id));
    poItems.forEach(it => addPOItemRow(it));
    recalcPOTotal();

    document.getElementById('poFormTitle').textContent =
      apv === 'APPROVED' ? `Edit PO ${p.po_number} (APPROVED — butuh re-approval jika total berubah)` : `Edit PO ${p.po_number}`;
    const saveBtn = document.getElementById('btnSavePO');
    if (saveBtn) saveBtn.innerHTML = '<i class="fas fa-save"></i> Simpan PO';
    document.getElementById('poFormModal').classList.add('show');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (e) {
    alert('Gagal load PO: ' + e.message);
  } finally {
    showLoading(false);
  }
}

// ================================================================
// DELETE PO
// ================================================================
function deletePO(id) {
  const p = cachePOList.find(x => String(x.po_id) === String(id));
  if (!p) return;
  const apv = p.approval_status || 'DRAFT';
  if (!['DRAFT', 'REJECTED'].includes(apv)) {
    alert(`PO berstatus ${apv} tidak bisa dihapus.`);
    return;
  }

  const content = document.getElementById('confirmDeleteContent');
  if (content) {
    content.innerHTML = `
      <p>Hapus PO <strong style="color:#FCD34D;">${escapeHtml(p.po_number)}</strong> — ${escapeHtml(p.supplier || '-')}?</p>
      <p style="color:#94A3B8; margin-top:8px; font-size:0.82rem;">Semua item & penerimaan terkait akan dihapus.</p>
      ${p.pr_id ? `<p style="color:#6EE7B7; margin-top:8px; font-size:0.82rem;">PR unified terkait akan dikembalikan ke status <strong>SUBMITTED</strong>.</p>` : ''}
      ${p.pr_number ? `<p style="color:#FCD34D; margin-top:8px; font-size:0.82rem;">PR legacy ${escapeHtml(p.pr_number)} akan dikembalikan ke APPROVED.</p>` : ''}`;
  }
  const confirmBtn = document.getElementById('btnConfirmDelete');
  if (confirmBtn) confirmBtn.onclick = () => confirmDeletePO(id);
  document.getElementById('confirmDeleteModal').classList.add('show');
}

function closeConfirmDelete() {
  document.getElementById('confirmDeleteModal').classList.remove('show');
}

async function confirmDeletePO(id) {
  closeConfirmDelete();
  const p = cachePOList.find(x => String(x.po_id) === String(id));
  if (!p) return;

  showLoading(true);
  try {
    await sb.from('purchase_order_items').delete().eq('po_id', id);
    await sb.from('goods_receipts').delete().eq('po_id', id);
    const { error } = await sb.from('purchase_orders').delete().eq('po_id', id);
    if (error) throw error;

    const nowIso = new Date().toISOString();
    if (p.pr_id) {
      await sb.from('purchase_requests').update({
        status: 'SUBMITTED', po_id: null, po_number: null,
        approval_status: null,
        progress_label: 'PO dihapus — Siap Konfirmasi ulang',
        updated_at: nowIso
      }).eq('id', p.pr_id);
    }
    if (p.pr_number) {
      const gaPR = cachePRInbox.find(x => x._source === 'HR_GA' && x.request_no === p.pr_number);
      if (gaPR && gaPR.status === 'PURCHASED') {
        await sb.from('ga_purchase_requests').update({
          status: 'APPROVED', po_number: null, purchased_at: null, updated_at: nowIso
        }).eq('request_id', gaPR.request_id);
      }
      const whItems = cachePRInbox.filter(x =>
        x._source === 'WAREHOUSE' && x._group_no === p.pr_number && x._status === 'PURCHASED');
      for (const item of whItems) {
        await sb.from('inventory_purchase_request').update({
          status: 'APPROVED', po_number: null, po_id: null,
          supplier_name: null, purchased_at: null, updated_date: nowIso
        }).eq('pr_no', item.pr_no);
      }
    }

    showMessage('✅ PO dihapus. PR dikembalikan ke status siap konfirmasi.', true);
    await loadAllPurchasing();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

// ================================================================
// PO TABLE
// ================================================================
async function loadPO() {
  showLoading(true);
  try {
    await Promise.all([fetchPOList(), fetchPOItems(), fetchVendors()]);
    updatePOBadge();
    renderPOTable();
  } finally { showLoading(false); }
}

function renderPOTable() {
  const tbody = document.getElementById('tableBodyPO');
  if (!tbody) return;

  const q = (document.getElementById('poSearch')?.value || '').toLowerCase().trim();
  const fItem = document.getElementById('poFilterItemStatus')?.value || '';
  const fPay = document.getElementById('poFilterPayment')?.value || '';
  const fType = document.getElementById('poFilterType')?.value || '';
  const fApv = document.getElementById('poFilterApproval')?.value || '';

  let list = cachePOList;
  if (q) list = list.filter(p =>
    String(p.po_number || '').toLowerCase().includes(q) ||
    String(p.supplier || '').toLowerCase().includes(q));
  if (fItem) list = list.filter(p => p.item_status === fItem);
  if (fPay) list = list.filter(p => p.payment_status === fPay);
  if (fType) {
    if (fType === 'INTERNASIONAL') list = list.filter(p => p.po_type === 'INTERNASIONAL' || p.po_type === 'IMPOR');
    else list = list.filter(p => p.po_type === fType);
  }
  if (fApv) list = list.filter(p => (p.approval_status || 'DRAFT') === fApv);

  if (!list.length) {
    tbody.innerHTML = `<tr><td colspan="11" class="text-center text-muted">Belum ada Purchase Order.</td></tr>`;
    return;
  }

  tbody.innerHTML = list.map(p => {
    const apv = p.approval_status || 'DRAFT';
    const vos = p.vendor_order_status || 'NOT_ORDERED';
    const itemClosed = p.item_status === 'CLOSE';
    const gate = evaluatePaymentGate(p);

    const badgeItem = itemClosed
      ? `<span class="badge b-received">✅ CLOSE</span>`
      : `<span class="badge b-partial">⏳ ON GOING</span>`;

    let badgePay;
    if (gate.isLunas) {
      badgePay = `<span class="badge b-approved">✅ LUNAS</span>`;
    } else if (gate.isDP) {
      badgePay = `<span class="badge b-pending">💵 DP ${formatRupiah(gate.paid)}</span>` +
                 `<br><small style="color:#94A3B8;font-size:0.65rem;">Sisa ${formatRupiah(Math.max(0, gate.total - gate.paid))}</small>`;
    } else {
      badgePay = `<span class="badge b-rejected">❌ UNPAID</span>`;
    }

    const badgeType = (p.po_type === 'IMPOR' || p.po_type === 'INTERNASIONAL')
      ? `<span style="color:#8B5CF6;">INTERNATIONAL</span>`
      : p.po_type === 'LOKAL' ? `<span style="color:#93C5FD;">LOKAL</span>`
      : `<span style="color:#FCD34D;">UMUM</span>`;

    // Actions
    let aksi = `<button class="btn-secondary btn-sm" onclick="viewPODetail('${p.po_id}')" title="Detail"><i class="fas fa-eye"></i></button>`;
    // ✅ v2.5: Print PO (dokumen formal ke vendor)
    aksi += `<button class="btn-secondary btn-sm" onclick="printPO('${p.po_id}')" title="Print PO (A4)"><i class="fas fa-print"></i></button>`;
    // ✅ v2.8: Rapor PO (rapor internal: items, biaya, approval, receiving)
    aksi += `<button class="btn-secondary btn-sm" onclick="printPORapor('${p.po_id}')" title="Rapor PO Internal"><i class="fas fa-file-alt"></i></button>`;

    if (apv === 'DRAFT' || apv === 'REJECTED') {
      aksi += `<button class="btn-secondary btn-sm" onclick="editPO('${p.po_id}')" title="Edit"><i class="fas fa-edit"></i></button>`;
      const apvLabel = apv === 'REJECTED' ? 'Kirim Ulang' : 'Kirim Approval';
      aksi += `<button class="btn-warning btn-sm" onclick="sendForOwnerApproval('${p.po_id}')" title="${apvLabel} Owner"><i class="fas fa-paper-plane"></i> ${apvLabel}</button>`;
      aksi += `<button class="btn-danger" onclick="deletePO('${p.po_id}')" title="Hapus"><i class="fas fa-trash"></i></button>`;
    }

    if (apv === 'APPROVED') {
      aksi += `<button class="btn-secondary btn-sm" onclick="editPO('${p.po_id}')" title="Edit (butuh re-approval jika total berubah)"><i class="fas fa-edit"></i></button>`;
    }

    if (apv === 'PENDING_OWNER') {
      aksi += `<button class="btn-secondary btn-sm" onclick="viewApprovalDetail('${p.po_id}')" title="Lihat Approval"><i class="fas fa-user-check"></i></button>`;
      aksi += `<button class="btn-warning btn-sm" onclick="cancelOwnerApproval('${p.po_id}')" title="Batalkan Pengajuan"><i class="fas fa-undo"></i> Batal</button>`;
    }

    if (apv === 'APPROVED' && vos === 'NOT_ORDERED') {
      if (gate.canOrder) {
        const orderLabel = gate.isLunas ? 'Order' : 'Order (DP)';
        aksi += `<button class="btn-success btn-sm" onclick="markPOAsOrdered('${p.po_id}')" title="Order ke Vendor"><i class="fas fa-shopping-cart"></i> ${orderLabel}</button>`;
      } else {
        aksi += `<button class="btn-warning btn-sm" disabled title="${escapeHtml(gate.blockReason)} — catat pembayaran di Finance Center" style="opacity:0.55;cursor:not-allowed;"><i class="fas fa-hourglass-half"></i> Wait Payment</button>`;
      }
    }

    if (apv === 'APPROVED' && vos === 'ORDERED' && !itemClosed) {
      aksi += `<button class="btn-success btn-sm" onclick="openReceiveModal('${p.po_id}')" title="Terima Barang"><i class="fas fa-truck-loading"></i></button>`;
    }

    return `<tr>
      <td><strong style="color:#FCD34D;">${escapeHtml(p.po_number)}</strong></td>
      <td>${fmtDate(p.po_date || p.created_at)}</td>
      <td>${escapeHtml(p.supplier || '-')}</td>
      <td>${badgeType}</td>
      <td>${escapeHtml(p.category || '-')}</td>
      <td style="color:#6EE7B7;font-weight:bold;">${formatRupiah(p.grand_total)}</td>
      <td>${renderApprovalBadge(apv)}</td>
      <td>${badgeItem}</td>
      <td>${badgePay}</td>
      <td>${escapeHtml(p.pr_number || '-')}</td>
      <td style="white-space:nowrap;">${aksi}</td>
    </tr>`;
  }).join('');
}

// ================================================================
// APPROVAL WORKFLOW
// ================================================================
async function sendForOwnerApproval(poId) {
  const p = cachePOList.find(x => String(x.po_id) === String(poId));
  if (!p) return;
  const apv = p.approval_status || 'DRAFT';
  if (!['DRAFT', 'REJECTED'].includes(apv)) { alert('PO sudah dalam proses approval.'); return; }
  if (!confirm(`Kirim PO ${p.po_number} (${formatRupiah(p.grand_total)}) ke Owner untuk approval?`)) return;

  showLoading(true);
  try {
    const nowIso = new Date().toISOString();
    const { error } = await sb.from('purchase_orders').update({
      approval_status: 'PENDING_OWNER', approval_sent_at: nowIso,
      rejected_at: null, rejected_by: null, rejection_reason: null,
      updated_at: nowIso
    }).eq('po_id', poId);
    if (error) throw error;

    if (p.pr_id) {
      await sb.from('purchase_requests').update({
        approval_status: 'PENDING_OWNER',
        progress_label: 'Menunggu Approval Owner',
        updated_at: nowIso
      }).eq('id', p.pr_id);
    }
    showMessage(`✅ PO ${p.po_number} terkirim ke Owner.`, true);
    await loadAllPurchasing();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

async function cancelOwnerApproval(poId) {
  const p = cachePOList.find(x => String(x.po_id) === String(poId));
  if (!p) return;
  if (p.approval_status !== 'PENDING_OWNER') { alert('PO bukan PENDING_OWNER.'); return; }
  if (!confirm(`Batalkan pengajuan approval PO ${p.po_number}?`)) return;

  showLoading(true);
  try {
    const nowIso = new Date().toISOString();
    const { error } = await sb.from('purchase_orders').update({
      approval_status: 'DRAFT', approval_sent_at: null, updated_at: nowIso
    }).eq('po_id', poId);
    if (error) throw error;

    if (p.pr_id) {
      await sb.from('purchase_requests').update({
        approval_status: 'DRAFT',
        progress_label: 'Draft PO — Belum diajukan approval',
        updated_at: nowIso
      }).eq('id', p.pr_id);
    }
    showMessage('✅ Pengajuan dibatalkan. PO kembali ke DRAFT.', true);
    await loadAllPurchasing();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

async function resubmitApproval() {
  const btn = document.getElementById('btnResubmitApproval');
  const poId = btn?.getAttribute('data-po-id');
  if (!poId) return;
  const p = cachePOList.find(x => String(x.po_id) === String(poId));
  if (!p) return;
  if (!confirm(`Kirim ulang PO ${p.po_number} ke Owner?`)) return;

  showLoading(true);
  try {
    const nowIso = new Date().toISOString();
    const { error } = await sb.from('purchase_orders').update({
      approval_status: 'PENDING_OWNER', approval_sent_at: nowIso,
      rejected_at: null, rejected_by: null, rejection_reason: null,
      resubmit_count: (Number(p.resubmit_count) || 0) + 1,
      updated_at: nowIso
    }).eq('po_id', poId);
    if (error) throw error;

    if (p.pr_id) {
      await sb.from('purchase_requests').update({
        approval_status: 'PENDING_OWNER',
        progress_label: 'Menunggu Approval Owner (resubmit)',
        updated_at: nowIso
      }).eq('id', p.pr_id);
    }
    showMessage('✅ PO terkirim ulang ke Owner.', true);
    closeApprovalDetail();
    await loadAllPurchasing();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

function viewApprovalDetail(poId) {
  const p = cachePOList.find(x => String(x.po_id) === String(poId));
  if (!p) return;
  currentApprovalPOId = poId;
  const a = p.approval_status || 'DRAFT';
  const map = {
    DRAFT: { label: '🟢 DRAFT', color: '#CBD5E1' },
    PENDING_OWNER: { label: '⏳ WAITING OWNER', color: '#FCD34D' },
    APPROVED: { label: '✅ APPROVED', color: '#6EE7B7' },
    REJECTED: { label: '❌ REJECTED', color: '#FCA5A5' }
  };
  const aInfo = map[a] || { label: a, color: '#94A3B8' };

  const content = document.getElementById('approvalDetailContent');
  if (!content) return;
  content.innerHTML = `
    <div style="background:rgba(15,23,42,0.7); padding:1rem; border-radius:10px; margin-bottom:1rem; font-size:0.85rem;">
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
        <div><strong style="color:#94A3B8;">No. PO:</strong><br>${escapeHtml(p.po_number)}</div>
        <div><strong style="color:#94A3B8;">Supplier:</strong><br>${escapeHtml(p.supplier || '-')}</div>
        <div><strong style="color:#94A3B8;">Total:</strong><br>${formatRupiah(p.grand_total)}</div>
        <div><strong style="color:#94A3B8;">Status:</strong><br><span style="color:${aInfo.color};font-weight:700;">${aInfo.label}</span></div>
        <div><strong style="color:#94A3B8;">Dikirim:</strong><br>${p.approval_sent_at ? fmtDate(p.approval_sent_at) : '-'}</div>
        <div><strong style="color:#94A3B8;">Diputuskan:</strong><br>${p.approved_at ? fmtDate(p.approved_at) : (p.rejected_at ? fmtDate(p.rejected_at) : '-')}</div>
        ${p.approved_by ? `<div style="grid-column:1/-1;"><strong style="color:#6EE7B7;">✅ Approved oleh:</strong> ${escapeHtml(p.approved_by)}</div>` : ''}
        ${p.rejected_by ? `<div style="grid-column:1/-1;"><strong style="color:#FCA5A5;">❌ Rejected oleh:</strong> ${escapeHtml(p.rejected_by)}</div>` : ''}
        ${p.approval_notes ? `<div style="grid-column:1/-1;"><strong style="color:#94A3B8;">Catatan:</strong><br>${escapeHtml(p.approval_notes)}</div>` : ''}
        ${p.rejection_reason ? `<div style="grid-column:1/-1;background:rgba(239,68,68,0.1);padding:8px;border-radius:6px;"><strong style="color:#FCA5A5;">Alasan Reject:</strong><br>${escapeHtml(p.rejection_reason)}</div>` : ''}
        ${Number(p.resubmit_count) > 0 ? `<div style="grid-column:1/-1;"><strong style="color:#FCD34D;">Resubmit:</strong> ${p.resubmit_count}×</div>` : ''}
      </div>
    </div>`;

  const resubBtn = document.getElementById('btnResubmitApproval');
  if (resubBtn) {
    resubBtn.style.display = (a === 'REJECTED') ? 'inline-flex' : 'none';
    resubBtn.setAttribute('data-po-id', poId);
  }
  document.getElementById('poApprovalDetailModal').classList.add('show');
}

function closeApprovalDetail() {
  document.getElementById('poApprovalDetailModal').classList.remove('show');
  currentApprovalPOId = null;
}

// ================================================================
// MARK PO AS ORDERED — FINANCE GATE
// ================================================================
async function markPOAsOrdered(poId) {
  const p = cachePOList.find(x => String(x.po_id) === String(poId));
  if (!p) return;
  if (p.approval_status !== 'APPROVED') { alert('PO belum di-approve Owner.'); return; }
  if (p.vendor_order_status === 'ORDERED') { alert('PO sudah ORDERED.'); return; }

  const gate = evaluatePaymentGate(p);

  if (gate.isInternal && !gate.isLunas) {
    alert(`❌ PO Internasional wajib LUNAS dulu sebelum order ke vendor.\n\n` +
          `Total: ${formatRupiah(gate.total)}\n` +
          `Dibayar: ${formatRupiah(gate.paid)}\n` +
          `Sisa: ${formatRupiah(Math.max(0, gate.total - gate.paid))}\n\n` +
          `Lunasi dulu di Finance Center.`);
    return;
  }

  if (!gate.canOrder) {
    alert(`❌ PO belum dibayar sama sekali.\n\n` +
          `Status: ${p.payment_status || 'UNPAID'}\n` +
          `Total: ${formatRupiah(gate.total)}\n\n` +
          `Catat pembayaran (minimal DP untuk PO LOKAL/UMUM) di Finance Center dulu.`);
    return;
  }

  const gateLabel = gate.isLunas
    ? `LUNAS (${formatRupiah(gate.paid)})`
    : `DP ${formatRupiah(gate.paid)} / ${formatRupiah(gate.total)}`;

  if (!confirm(`Tandai PO ${p.po_number} sebagai ORDERED ke vendor ${p.supplier}?\n\n` +
    `Pembayaran: ${gateLabel}\n\nSemua item akan masuk ke vendor history.`)) return;

  showLoading(true);
  try {
    const nowIso = new Date().toISOString();
    const items = cachePOItems.filter(it => String(it.po_id) === String(poId));

    const { error } = await sb.from('purchase_orders').update({
      vendor_order_status: 'ORDERED', ordered_at: nowIso, updated_at: nowIso
    }).eq('po_id', poId);
    if (error) throw error;

    if (items.length) {
      const historyRows = items.map(it => ({
        vendor_name: p.supplier, po_type: it.po_type || p.po_type,
        po_id: poId, po_number: p.po_number, po_date: p.po_date,
        manufacture: it.manufacture, country: it.country,
        item_name: it.item_name, brand: it.brand, model: it.model, size: it.size,
        specification: it.specification, qty: it.qty, unit: it.unit,
        unit_price: it.unit_price, total_price: it.total_price,
        ordered_at: nowIso
      }));
      const { error: eHist } = await sb.from('vendor_po_history').insert(historyRows);
      if (eHist) console.warn('Insert vendor_po_history error:', eHist.message);
    }

    if (p.pr_id) {
      await sb.from('purchase_requests').update({
        status: 'ORDERED',
        progress_label: `Ordered ke vendor ${p.supplier} pada ${fmtDate(nowIso)}`,
        updated_at: nowIso
      }).eq('id', p.pr_id);
    }

    showMessage(`✅ PO ${p.po_number} ditandai ORDERED. ${items.length} item masuk vendor history.`, true);
    await loadAllPurchasing();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

// ================================================================
// PO DETAIL VIEW
// ================================================================
function viewPODetail(id) {
  const p = cachePOList.find(x => String(x.po_id) === String(id));
  if (!p) return;
  const items = cachePOItems.filter(it => String(it.po_id) === String(id));
  const gate = evaluatePaymentGate(p);

  let itemsHtml = '';
  if (items.length) {
    itemsHtml = `<div style="overflow-x:auto;"><table class="service-table" style="margin-top:8px;font-size:0.72rem;">
      <thead><tr>
        <th>PO TYPE</th><th>MANUFACTURE</th><th>NEGARA</th><th>NAMA</th><th>MERK</th>
        <th>TIPE</th><th>UKURAN</th><th>SPESIFIKASI</th><th>QTY</th><th>UNIT</th>
        <th>HARGA</th><th>TOTAL</th>
      </tr></thead><tbody>
        ${items.map(it => `<tr>
          <td>${escapeHtml(it.po_type || '-')}</td>
          <td>${escapeHtml(it.manufacture || '-')}</td>
          <td>${escapeHtml(it.country || '-')}</td>
          <td><strong>${escapeHtml(it.item_name)}</strong></td>
          <td>${escapeHtml(it.brand || '-')}</td>
          <td>${escapeHtml(it.model || '-')}</td>
          <td>${escapeHtml(it.size || '-')}</td>
          <td>${escapeHtml(it.specification || '-')}</td>
          <td style="color:#FCD34D;">${it.qty}</td>
          <td>${escapeHtml(it.unit || '-')}</td>
          <td>${formatRupiah(it.unit_price)}</td>
          <td style="color:#6EE7B7;font-weight:bold;">${formatRupiah(it.total_price)}</td>
        </tr>`).join('')}
      </tbody></table></div>`;
  } else {
    itemsHtml = '<div style="color:#94A3B8;font-size:0.8rem;">Tidak ada item.</div>';
  }

  const apv = p.approval_status || 'DRAFT';
  const vos = p.vendor_order_status || 'NOT_ORDERED';

  let payInfo;
  if (gate.isLunas) payInfo = `<span style="color:#6EE7B7;font-weight:700;">✅ LUNAS</span> — ${formatRupiah(gate.paid)}`;
  else if (gate.isDP) payInfo = `<span style="color:#FCD34D;font-weight:700;">💵 DP</span> — ${formatRupiah(gate.paid)} / ${formatRupiah(gate.total)} (sisa ${formatRupiah(Math.max(0, gate.total - gate.paid))})`;
  else payInfo = `<span style="color:#FCA5A5;font-weight:700;">❌ UNPAID</span>`;

  const html = `
    <div style="background:rgba(15,23,42,0.7); padding:1rem; border-radius:10px; margin-bottom:1rem; font-size:0.85rem;">
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
        <div><strong style="color:#94A3B8;">No. PO:</strong><br>${escapeHtml(p.po_number)}</div>
        <div><strong style="color:#94A3B8;">Tanggal:</strong><br>${fmtDate(p.po_date)}</div>
        <div><strong style="color:#94A3B8;">Supplier:</strong><br>${escapeHtml(p.supplier || '-')}</div>
        <div><strong style="color:#94A3B8;">Tipe:</strong><br>${escapeHtml(p.po_type || '-')}</div>
        <div><strong style="color:#94A3B8;">Kebutuhan:</strong><br>${escapeHtml(p.need_type || '-')}</div>
        <div><strong style="color:#94A3B8;">Kategori:</strong><br>${escapeHtml(p.category || '-')}</div>
        <div><strong style="color:#94A3B8;">No. PR:</strong><br>${escapeHtml(p.pr_number || '-')}</div>
        <div><strong style="color:#94A3B8;">Approval:</strong><br>${renderApprovalBadge(apv)}</div>
        <div><strong style="color:#94A3B8;">Vendor Order:</strong><br>${vos === 'ORDERED' ? '✅ ORDERED' : '⏳ NOT_ORDERED'}</div>
        <div><strong style="color:#94A3B8;">Status Barang:</strong><br>${escapeHtml(p.item_status || '-')}</div>
      </div>
      <div style="margin-top:10px;padding-top:10px;border-top:1px solid rgba(51,65,85,0.5);">
        <strong style="color:#94A3B8;">Pembayaran (Finance):</strong> ${payInfo}
      </div>
    </div>

    <div style="background:rgba(15,23,42,0.7); padding:1rem; border-radius:10px; margin-bottom:1rem;">
      <strong style="color:#94A3B8;">Item Barang / Jasa</strong>
      ${itemsHtml}
    </div>

    <div style="background:rgba(15,23,42,0.7); padding:1rem; border-radius:10px; font-size:0.85rem;">
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
        <div>Subtotal:</div><div style="text-align:right;">${formatRupiah(p.subtotal)}</div>
        <div>Ongkir:</div><div style="text-align:right;">${formatRupiah(p.shipping_cost)}</div>
        <div>Biaya Layanan:</div><div style="text-align:right;">${formatRupiah(p.service_fee)}</div>
        <div>Diskon:</div><div style="text-align:right;color:#FCA5A5;">- ${formatRupiah(p.discount)}</div>
        <div>PPN 11%:</div><div style="text-align:right;">${formatRupiah(p.tax_amount)}</div>
        <div style="border-top:1px solid #334155;padding-top:6px;font-weight:bold;">GRAND TOTAL:</div>
        <div style="border-top:1px solid #334155;padding-top:6px;font-weight:bold;text-align:right;color:#6EE7B7;">${formatRupiah(p.grand_total)}</div>
      </div>
      ${p.notes ? `<div style="margin-top:10px;"><strong style="color:#94A3B8;">Catatan:</strong> ${escapeHtml(p.notes)}</div>` : ''}
    </div>`;
  document.getElementById('poDetailContent').innerHTML = html;
  document.getElementById('poDetailModal').classList.add('show');
}

function closePODetail() { document.getElementById('poDetailModal').classList.remove('show'); }

// ================================================================
// RECEIVING
// ================================================================
async function loadReceiving() {
  showLoading(true);
  try { await fetchReceiving(); renderReceivingTable(); }
  finally { showLoading(false); }
}

function renderReceivingTable() {
  const tbody = document.getElementById('tableBodyReceiving');
  if (!tbody) return;
  if (!cacheReceiving.length) {
    tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted">Belum ada penerimaan barang.</td></tr>`;
    return;
  }
  tbody.innerHTML = cacheReceiving.map(r => {
    const kondisi = r.condition === 'BAIK' ? '<span style="color:#10B981;">✅ Baik</span>'
      : r.condition === 'RUSAK' ? '<span style="color:#EF4444;">❌ Rusak</span>'
      : '<span style="color:#F59E0B;">⚠️ Partial</span>';
    return `<tr>
      <td><strong style="color:#FCD34D;">${escapeHtml(r.gr_number)}</strong></td>
      <td>${fmtDate(r.received_date)}</td>
      <td>${escapeHtml(r.po_number || '-')}</td>
      <td>${escapeHtml(r.supplier || '-')}</td>
      <td>${escapeHtml(r.item_name || '-')}</td>
      <td style="color:#6EE7B7;font-weight:bold;">${r.qty_received || 0}</td>
      <td>${kondisi}</td>
      <td>${escapeHtml(r.received_by || '-')}</td>
      <td style="white-space:nowrap;">
        <button class="btn-secondary btn-sm" onclick="viewReceivingDetail('${r.gr_id}')" title="Lihat Detail Penerimaan">
          <i class="fas fa-eye"></i> Detail
        </button>
      </td>
    </tr>`;
  }).join('');
}

async function openReceiveModal(poId) {
  const p = cachePOList.find(x => String(x.po_id) === String(poId));
  if (!p) { alert('PO tidak ditemukan!'); return; }
  if (p.approval_status !== 'APPROVED') { alert('PO harus APPROVED.'); return; }
  if (p.vendor_order_status !== 'ORDERED') { alert('PO harus ORDERED dulu.'); return; }

  await fetchPOItems(poId);
  const items = cachePOItems.filter(it => String(it.po_id) === String(poId));

  document.getElementById('recvPOId').value = poId;
  document.getElementById('recvPONumber').textContent = p.po_number;
  document.getElementById('recvDate').value = new Date().toISOString().slice(0,10);
  document.getElementById('recvBy').value = currentSession.full_name || currentSession.username || '';
  document.getElementById('recvNotes').value = '';

  document.getElementById('recvPOInfo').innerHTML = `
    <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
      <div><strong style="color:#94A3B8;">Supplier:</strong><br>${escapeHtml(p.supplier || '-')}</div>
      <div><strong style="color:#94A3B8;">Tipe:</strong><br>${escapeHtml(p.po_type || '-')}</div>
      <div><strong style="color:#94A3B8;">Grand Total:</strong><br><span style="color:#6EE7B7;">${formatRupiah(p.grand_total)}</span></div>
      <div><strong style="color:#94A3B8;">Status Bayar:</strong><br>${escapeHtml(p.payment_status || '-')}</div>
    </div>`;

  const tbody = document.getElementById('recvItemsBody');
  if (!items.length) tbody.innerHTML = `<tr><td colspan="5" class="text-center text-muted">Tidak ada item.</td></tr>`;
  else {
    tbody.innerHTML = items.map((it, i) => `
      <tr>
        <td>${escapeHtml(it.item_name)}</td>
        <td>${it.qty} ${escapeHtml(it.unit || '')}</td>
        <td><input type="number" class="recv-qty" data-idx="${i}" value="${it.qty}" min="0" step="0.01" /></td>
        <td>
          <select class="recv-condition">
            <option value="BAIK">Baik</option>
            <option value="RUSAK">Rusak</option>
            <option value="PARTIAL">Partial</option>
          </select>
        </td>
        <td><input type="text" class="recv-notes" placeholder="Opsional" /></td>
      </tr>`).join('');
  }
  document.getElementById('receiveModal').classList.add('show');
}

function closeReceiveModal() { document.getElementById('receiveModal').classList.remove('show'); }

async function submitReceiving() {
  const poId = document.getElementById('recvPOId').value;
  const po = cachePOList.find(x => String(x.po_id) === String(poId));
  if (!po) return;

  const date = document.getElementById('recvDate').value;
  const by = document.getElementById('recvBy').value.trim();
  const notes = document.getElementById('recvNotes').value.trim();
  if (!date) { alert('Tanggal terima wajib!'); return; }
  if (!by) { alert('Diterima oleh wajib!'); return; }

  const items = cachePOItems.filter(it => String(it.po_id) === String(poId));
  const rows = document.querySelectorAll('#recvItemsBody tr');
  const grNumber = 'GR-' + Date.now().toString().slice(-6);
  const receipts = [];

  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const tr = rows[i];
    if (!tr) continue;
    const qtyRecv = parseFloat(tr.querySelector('.recv-qty')?.value) || 0;
    const cond = tr.querySelector('.recv-condition')?.value || 'BAIK';
    const nte = tr.querySelector('.recv-notes')?.value.trim() || null;
    receipts.push({
      gr_number: grNumber, po_id: poId, po_number: po.po_number,
      supplier: po.supplier, item_name: it.item_name,
      qty_ordered: it.qty, qty_received: qtyRecv, condition: cond, notes: nte,
      received_date: date, received_by: by, general_notes: notes
    });
  }

  if (!receipts.length) { alert('Tidak ada item!'); return; }

  showLoading(true);
  try {
    const { error } = await sb.from('goods_receipts').insert(receipts);
    if (error) throw error;

    const allReceived = items.every((it, i) => {
      const tr = rows[i];
      if (!tr) return false;
      const q = parseFloat(tr.querySelector('.recv-qty')?.value) || 0;
      return q >= it.qty;
    });
    const nowIso = new Date().toISOString();

    if (allReceived) {
      await sb.from('purchase_orders').update({ item_status: 'CLOSE', updated_at: nowIso }).eq('po_id', poId);

      if (po.pr_id) {
        await sb.from('purchase_requests').update({
          status: 'RECEIVED', progress_label: `Barang diterima ${fmtDate(nowIso)}`, updated_at: nowIso
        }).eq('id', po.pr_id);
      }
      if (po.pr_number) {
        const gaPR = cachePRInbox.find(p => p._source === 'HR_GA' && p.request_no === po.pr_number);
        if (gaPR && gaPR.status === 'PURCHASED') {
          await sb.from('ga_purchase_requests').update({
            status: 'RECEIVED', delivery_status: 'RECEIVED',
            delivered_at: nowIso, received_at: nowIso, updated_at: nowIso
          }).eq('request_id', gaPR.request_id);
        }
        const whItems = cachePRInbox.filter(p =>
          p._source === 'WAREHOUSE' && p._group_no === po.pr_number && p._status === 'PURCHASED');
        for (const item of whItems) {
          await sb.from('inventory_purchase_request').update({
            status: 'RECEIVED', received_at: nowIso, received_by: by, updated_date: nowIso
          }).eq('pr_no', item.pr_no);
        }
      }
    }

    showMessage(`✅ Barang diterima. GR: ${grNumber}.`, true);
    closeReceiveModal();
    await loadAllPurchasing();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

async function deleteReceiving(id) {
  if (!confirm('Hapus catatan penerimaan ini?')) return;
  showLoading(true);
  try {
    const { error } = await sb.from('goods_receipts').delete().eq('gr_id', id);
    if (error) throw error;
    showMessage('Terhapus.', true);
    await fetchReceiving();
    renderReceivingTable();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

// ================================================================
// ✅ v2.6: Detail Penerimaan Barang
// Menampilkan semua item dalam GR yang sama (grouped by gr_number)
// ================================================================
async function viewReceivingDetail(grId) {
  const r = cacheReceiving.find(x => String(x.gr_id) === String(grId));
  if (!r) { alert('Data penerimaan tidak ditemukan.'); return; }

  const grNumber = r.gr_number;
  showLoading(true);

  try {
    const { data, error } = await sb.from('goods_receipts')
      .select('*')
      .eq('gr_number', grNumber)
      .order('created_at', { ascending: true });

    let items = [];
    if (error) {
      console.warn('[ReceivingDetail] Query error:', error.message);
      items = cacheReceiving.filter(x => String(x.gr_number) === String(grNumber));
    } else {
      items = data || cacheReceiving.filter(x => String(x.gr_number) === String(grNumber));
    }

    if (!items.length) {
      alert('Data detail tidak ditemukan.');
      return;
    }

    const first = items[0];
    const totalOrdered  = items.reduce((s, it) => s + (Number(it.qty_ordered)  || 0), 0);
    const totalReceived = items.reduce((s, it) => s + (Number(it.qty_received) || 0), 0);
    const isFullReceived = totalOrdered > 0 && totalReceived >= totalOrdered;

    document.getElementById('recvDetailGRNumber').textContent = grNumber || '-';

    let html = `
      <div style="background:rgba(15,23,42,0.7);padding:1rem;border-radius:10px;margin-bottom:1rem;font-size:0.85rem;">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          <div>
            <span style="color:#94A3B8;font-size:0.7rem;text-transform:uppercase;font-weight:600;">GR Number</span>
            <div><strong style="color:#FCD34D;font-family:monospace;">${escapeHtml(grNumber || '-')}</strong></div>
          </div>
          <div>
            <span style="color:#94A3B8;font-size:0.7rem;text-transform:uppercase;font-weight:600;">Tanggal Terima</span>
            <div><strong>${fmtDate(first.received_date)}</strong></div>
          </div>
          <div>
            <span style="color:#94A3B8;font-size:0.7rem;text-transform:uppercase;font-weight:600;">No. PO</span>
            <div><strong style="color:#93C5FD;">${escapeHtml(first.po_number || '-')}</strong></div>
          </div>
          <div>
            <span style="color:#94A3B8;font-size:0.7rem;text-transform:uppercase;font-weight:600;">Supplier</span>
            <div><strong>${escapeHtml(first.supplier || '-')}</strong></div>
          </div>
          <div>
            <span style="color:#94A3B8;font-size:0.7rem;text-transform:uppercase;font-weight:600;">Diterima Oleh</span>
            <div><strong>${escapeHtml(first.received_by || '-')}</strong></div>
          </div>
          <div>
            <span style="color:#94A3B8;font-size:0.7rem;text-transform:uppercase;font-weight:600;">Total Item</span>
            <div><strong style="color:#C4B5FD;">${items.length} baris</strong></div>
          </div>
        </div>
      </div>

      <div style="background:rgba(16,185,129,0.08);border:1px solid rgba(16,185,129,0.3);padding:0.75rem 1rem;border-radius:10px;margin-bottom:1rem;font-size:0.85rem;">
        <div style="display:flex;gap:20px;align-items:center;flex-wrap:wrap;">
          <span>Total Qty Ordered: <strong style="color:#93C5FD;">${totalOrdered}</strong></span>
          <span>Total Qty Diterima: <strong style="color:#6EE7B7;">${totalReceived}</strong></span>
          <span style="margin-left:auto;">
            ${isFullReceived
              ? '<strong style="color:#6EE7B7;">✅ Full Diterima</strong>'
              : '<strong style="color:#FCD34D;">⚠️ Partial Diterima</strong>'}
          </span>
        </div>
      </div>
    `;

    html += `
      <div style="font-weight:700;color:#C4B5FD;font-size:0.82rem;margin-bottom:6px;">
        <i class="fas fa-list"></i> Rincian Item (${items.length})
      </div>
      <div style="overflow-x:auto;max-height:320px;">
        <table class="service-table" style="font-size:0.75rem;">
          <thead><tr>
            <th style="width:30px;">#</th>
            <th>Nama Barang</th>
            <th style="text-align:right;width:80px;">Qty PO</th>
            <th style="text-align:right;width:90px;">Qty Diterima</th>
            <th style="width:90px;">Kondisi</th>
            <th>Catatan Item</th>
          </tr></thead>
          <tbody>
            ${items.map((it, i) => {
              const condLabel = it.condition === 'BAIK' ? '<span style="color:#10B981;">✅ Baik</span>'
                              : it.condition === 'RUSAK' ? '<span style="color:#EF4444;">❌ Rusak</span>'
                              : it.condition === 'PARTIAL' ? '<span style="color:#F59E0B;">⚠️ Partial</span>'
                              : escapeHtml(it.condition || '-');
              return `<tr>
                <td style="text-align:center;">${i + 1}</td>
                <td><strong>${escapeHtml(it.item_name || '-')}</strong></td>
                <td style="text-align:right;color:#93C5FD;">${it.qty_ordered || 0}</td>
                <td style="text-align:right;color:#6EE7B7;font-weight:700;">${it.qty_received || 0}</td>
                <td>${condLabel}</td>
                <td style="font-size:0.72rem;color:#94A3B8;max-width:200px;white-space:normal;">${escapeHtml(it.notes || '-')}</td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;

    if (first.general_notes) {
      html += `
        <div style="margin-top:1rem;padding:10px 14px;background:rgba(139,92,246,0.08);border:1px solid rgba(139,92,246,0.3);border-radius:10px;font-size:0.8rem;">
          <strong style="color:#C4B5FD;">📝 Catatan Penerimaan:</strong><br>
          <span style="color:#CBD5E1;">${escapeHtml(first.general_notes)}</span>
        </div>
      `;
    }

    document.getElementById('recvDetailContent').innerHTML = html;
    document.getElementById('recvDetailModal').classList.add('show');
  } catch (e) {
    console.error('[ReceivingDetail] error:', e);
    alert('Gagal memuat detail: ' + e.message);
  } finally {
    showLoading(false);
  }
}

function closeRecvDetail() {
  document.getElementById('recvDetailModal').classList.remove('show');
}

// ================================================================
// VENDORS
// ================================================================
async function loadVendors() {
  showLoading(true);
  try { await fetchVendors(); renderVendorTable(); }
  finally { showLoading(false); }
}

function renderVendorTable() {
  const tbody = document.getElementById('tableBodyVendors');
  if (!tbody) return;
  if (!cacheVendors.length) {
    tbody.innerHTML = `<tr><td colspan="8" class="text-center text-muted">Belum ada vendor.</td></tr>`;
    return;
  }
  tbody.innerHTML = cacheVendors.map(v => {
    const badge = (v.status || 'AKTIF') === 'AKTIF'
      ? `<span class="badge b-approved">AKTIF</span>`
      : `<span class="badge b-draft">NON-AKTIF</span>`;
    return `<tr>
      <td><strong style="color:#93C5FD;">${escapeHtml(v.vendor_name)}</strong></td>
      <td>${escapeHtml(v.vendor_type || 'LOKAL')}</td>
      <td>${escapeHtml(v.contact_person || '-')}</td>
      <td>${escapeHtml(v.phone || '-')}</td>
      <td>${escapeHtml(v.email || '-')}</td>
      <td style="max-width:220px;white-space:normal;font-size:0.7rem;">${escapeHtml(v.address || '-')}</td>
      <td>${badge}</td>
      <td>
        <button class="btn-secondary btn-sm" onclick="editVendor('${v.vendor_id}')"><i class="fas fa-edit"></i></button>
        <button class="btn-danger" onclick="deleteVendor('${v.vendor_id}')"><i class="fas fa-trash"></i></button>
      </td>
    </tr>`;
  }).join('');
}

function openVendorForm() {
  document.getElementById('vendorEditId').value = '';
  ['vendorName','vendorContact','vendorPhone','vendorEmail','vendorAddress'].forEach(i => document.getElementById(i).value = '');
  document.getElementById('vendorType').value = 'LOKAL';
  document.getElementById('vendorStatus').value = 'AKTIF';
  document.getElementById('vendorFormTitle').textContent = 'Tambah Vendor';
  document.getElementById('vendorFormModal').classList.add('show');
}

function closeVendorForm() { document.getElementById('vendorFormModal').classList.remove('show'); }

function editVendor(id) {
  const v = cacheVendors.find(x => String(x.vendor_id) === String(id));
  if (!v) return;
  document.getElementById('vendorEditId').value = v.vendor_id;
  document.getElementById('vendorName').value = v.vendor_name || '';
  document.getElementById('vendorType').value = v.vendor_type || 'LOKAL';
  document.getElementById('vendorContact').value = v.contact_person || '';
  document.getElementById('vendorPhone').value = v.phone || '';
  document.getElementById('vendorEmail').value = v.email || '';
  document.getElementById('vendorAddress').value = v.address || '';
  document.getElementById('vendorStatus').value = v.status || 'AKTIF';
  document.getElementById('vendorFormTitle').textContent = 'Edit Vendor';
  document.getElementById('vendorFormModal').classList.add('show');
}

async function saveVendor() {
  const name = document.getElementById('vendorName').value.trim();
  if (!name) { alert('Nama vendor wajib!'); return; }
  const id = document.getElementById('vendorEditId').value;
  const payload = {
    vendor_name: name,
    vendor_type: document.getElementById('vendorType').value,
    contact_person: document.getElementById('vendorContact').value.trim() || null,
    phone: document.getElementById('vendorPhone').value.trim() || null,
    email: document.getElementById('vendorEmail').value.trim() || null,
    address: document.getElementById('vendorAddress').value.trim() || null,
    status: document.getElementById('vendorStatus').value,
    updated_at: new Date().toISOString()
  };
  showLoading(true);
  try {
    if (id) {
      const { error } = await sb.from('vendors').update(payload).eq('vendor_id', id);
      if (error) throw error;
      showMessage('✅ Vendor diupdate.', true);
    } else {
      const { error } = await sb.from('vendors').insert(payload);
      if (error) throw error;
      showMessage('✅ Vendor ditambahkan.', true);
    }
    closeVendorForm();
    await fetchVendors();
    renderVendorTable();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

async function deleteVendor(id) {
  if (!confirm('Hapus vendor ini?')) return;
  showLoading(true);
  try {
    const { error } = await sb.from('vendors').delete().eq('vendor_id', id);
    if (error) throw error;
    showMessage('Terhapus.', true);
    await fetchVendors();
    renderVendorTable();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

// ================================================================
// REPORTS
// ================================================================
function renderReports() {
  const tbody = document.getElementById('tableBodyReports');
  if (!tbody) return;
  const month = document.getElementById('reportMonth')?.value;
  const type = document.getElementById('reportType')?.value || '';
  if (!month) {
    tbody.innerHTML = `<tr><td colspan="12" class="text-center text-muted">Pilih bulan dahulu</td></tr>`;
    return;
  }

  let list = cachePOList.filter(p => (p.po_date || p.created_at || '').startsWith(month));
  if (type) {
    if (type === 'INTERNASIONAL') list = list.filter(p => p.po_type === 'INTERNASIONAL' || p.po_type === 'IMPOR');
    else list = list.filter(p => p.po_type === type);
  }

  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('repTotalPO', list.length);
  setTxt('repTotalValue', formatRupiah(list.reduce((s, p) => s + (parseFloat(p.grand_total) || 0), 0)));
  setTxt('repLunas', formatRupiah(list.reduce((s, p) => s + (parseFloat(p.payment_amount) || 0), 0)));
  setTxt('repSisa', formatRupiah(list.reduce((s, p) => s + Math.max(0, (parseFloat(p.grand_total) || 0) - (parseFloat(p.payment_amount) || 0)), 0)));

  if (!list.length) {
    tbody.innerHTML = `<tr><td colspan="12" class="text-center text-muted">Tidak ada data</td></tr>`;
    return;
  }

  tbody.innerHTML = list.map(p => {
    const ppn = parseFloat(p.tax_amount) || 0;
    const subtotal = (parseFloat(p.grand_total) || 0);
    const dibayar = parseFloat(p.payment_amount) || 0;
    const sisa = Math.max(0, subtotal - dibayar);
    const badgePay = p.payment_status === 'LUNAS' ? `<span class="badge b-approved">LUNAS</span>`
      : p.payment_status === 'DP' ? `<span class="badge b-pending">DP</span>`
      : `<span class="badge b-rejected">UNPAID</span>`;
    const badgeItem = p.item_status === 'CLOSE' ? `<span class="badge b-received">CLOSE</span>` : `<span class="badge b-partial">ON GOING</span>`;
    return `<tr>
      <td>${fmtDate(p.po_date)}</td>
      <td><strong style="color:#FCD34D;">${escapeHtml(p.po_number)}</strong></td>
      <td>${escapeHtml(p.supplier || '-')}</td>
      <td>${escapeHtml(p.category || '-')}</td>
      <td>${escapeHtml(p.need_type || '-')}</td>
      <td>${formatRupiah(subtotal - ppn)}</td>
      <td>${formatRupiah(ppn)}</td>
      <td style="color:#93C5FD;">${formatRupiah(subtotal)}</td>
      <td style="color:#6EE7B7;">${formatRupiah(dibayar)}</td>
      <td style="color:#FCA5A5;">${formatRupiah(sisa)}</td>
      <td>${badgePay}</td>
      <td>${badgeItem}</td>
    </tr>`;
  }).join('');
}

function exportRekap() {
  const month = document.getElementById('reportMonth')?.value;
  if (!month) { alert('Pilih bulan'); return; }
  const type = document.getElementById('reportType')?.value || '';
  let list = cachePOList.filter(p => (p.po_date || p.created_at || '').startsWith(month));
  if (type) {
    if (type === 'INTERNASIONAL') list = list.filter(p => p.po_type === 'INTERNASIONAL' || p.po_type === 'IMPOR');
    else list = list.filter(p => p.po_type === type);
  }
  if (!list.length) { alert('Tidak ada data'); return; }

  const rows = list.map(p => {
    const ppn = parseFloat(p.tax_amount) || 0;
    const total = parseFloat(p.grand_total) || 0;
    const dibayar = parseFloat(p.payment_amount) || 0;
    return {
      TANGGAL: p.po_date, NO_PO: p.po_number, SUPPLIER: p.supplier,
      KATEGORI: p.category || '', KEBUTUHAN: p.need_type || '',
      TOTAL_TAGIHAN: total - ppn, PPN_11: ppn, SUB_TOTAL: total,
      DIBAYAR: dibayar, SISA: total - dibayar,
      STATUS_BAYAR: p.payment_status || '', STATUS_BARANG: p.item_status || '',
      APPROVAL: p.approval_status || 'DRAFT', VENDOR_ORDER: p.vendor_order_status || 'NOT_ORDERED',
      DISKON: parseFloat(p.discount) || 0,
      ONGKIR: parseFloat(p.shipping_cost) || 0
    };
  });
  downloadCSV(rows, `Rekap_Pembelian_${month}.csv`);
}

// ================================================================
// INIT
// ================================================================
document.addEventListener('DOMContentLoaded', () => {
  loadUserSession();
  initSidebarTabs();
  const today = new Date();
  const ym = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}`;
  const rm = document.getElementById('reportMonth'); if (rm) rm.value = ym;
  switchTab('tabDashboard');
  loadAllPurchasing();
});

// ================================================================
// EXPOSE
// ================================================================
Object.assign(window, {
  switchTab, loadAllPurchasing, loadDashboardKPI,
  loadPRInbox, renderPRInbox, viewPRDetailPurchasing, viewPRDetailUnified,
  openPOByNumber,
  printPO,   // ✅ v2.5
  openConvertPR, closeConvertPR, confirmConvertPR, openConvertWHPR,
  openConfirmPRToPO,
  loadPO, renderPOTable, openPOFormFromScratch, addPOItemRow, recalcPOTotal,
  savePO, editPO, deletePO, viewPODetail, closePODetail,
  closePOForm, onPOTypeChange, onSupplierChange,
  sendForOwnerApproval, cancelOwnerApproval, resubmitApproval,
  viewApprovalDetail, closeApprovalDetail,
  markPOAsOrdered, closeConfirmDelete, confirmDeletePO,
  loadReceiving, openReceiveModal, closeReceiveModal, submitReceiving, deleteReceiving,
  // ✅ v2.6
  viewReceivingDetail, closeRecvDetail,
  loadVendors, renderVendorTable, openVendorForm, closeVendorForm,
  saveVendor, editVendor, deleteVendor,
  renderReports, exportRekap, upperCaseInput,
  evaluatePaymentGate,
  // ✅ v2.7: 3 KPI + Pareto renderer
  calcApprovalRejectionRate,
  calcSpendPerCategory,
  calcProcurementSavings,
  renderParetoSpend,
  // ✅ v2.8 NEW: print laporan KPI
  printPurchasingTeamReport,
  printPurchasingTeamReportFromFilter,
  printPORapor
});