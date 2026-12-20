// ================================================================
// OWNER EXECUTIVE CENTER — owner.js v2.1
// Halaman Pimpinan/Owner untuk:
//   1. Approval PO (unified — semua divisi)
//   2. Approval Pengajuan Pembelian (legacy — Warehouse)
//   3. Dashboard KPI (PR + PO)
//   4. Monitoring Stok Gudang (read-only)
//
// Changelog v2.1 (FIX 3 ERROR):
//   [O21-1] FIX: `_item_id` normalization di `_openOwnerPOApproveModalFor()`
//   [O21-2] FIX: `data-item-id` pakai `it._item_id` (bukan `it.id`)
//   [O21-3] FIX: `onOwnerPOApproveQtyChange()` match by `_item_id`
//   [O21-4] FIX: `submitOwnerPOApprove()` update `.eq('item_id', it._item_id)`
//   [O21-5] ADD: hint "PO tanpa items" di modal approve
//   [O21-6] ADD: throw on update error (bukan silent warn)
//   [O21-7] ADD: console logging `[OwnerPOApprove]` untuk debug
// ================================================================
const SUPABASE_URL = "https://vwhqesnfmbkstivudyne.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_bt6cOCXJPNB0tzdIM9V9PQ_1S2VospR";
const _supabase = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ================================================================
// USER SESSION & ACCESS CONTROL
// ================================================================
let currentSession = {};
let userAccessLevel = 'NONE';

const OWNER_ALLOWED_ROLES = ['OWNER', 'PIMPINAN', 'DIRECTOR', 'MANAGER', 'ADMIN', 'SUPERADMIN'];

function loadUserSession() {
  try {
    const saved = localStorage.getItem('currentUser');
    if (saved) currentSession = JSON.parse(saved) || {};
  } catch (e) { currentSession = {}; }

  if (!currentSession || !currentSession.user_id) {
    userAccessLevel = 'NONE';
    console.warn('[Owner Access] Tidak ada session login — akses DITOLAK');
    return;
  }

  const roles = (currentSession.roles || []).map(r => String(r).toUpperCase());
  if (currentSession.role) roles.push(String(currentSession.role).toUpperCase());

  const perms = currentSession.permissions || [];
  const ownerPerm = perms.find(p => ['owner','inventory_owner'].includes(String(p.menu || '').toLowerCase()));
  const hasOwnerRole = roles.some(r => OWNER_ALLOWED_ROLES.includes(r));

  if (hasOwnerRole) userAccessLevel = 'FULL';
  else if (ownerPerm) userAccessLevel = String(ownerPerm.access).toUpperCase();
  else userAccessLevel = 'NONE';

  console.log('[Owner Access] User:', currentSession.username, '| Roles:', roles.join(','), '| Access:', userAccessLevel);
}

function renderUserWidget() {
  const nameEl = document.getElementById('userNameDisplay');
  const roleEl = document.getElementById('userRoleDisplay');
  const avEl   = document.getElementById('userAvatar');
  const fullName = currentSession.full_name || currentSession.username || 'GUEST';

  if (nameEl) nameEl.textContent = fullName;
  if (roleEl) {
    const roles = (currentSession.roles || []).join(', ') || currentSession.role || 'USER';
    roleEl.textContent = roles.toUpperCase();
  }
  if (avEl) avEl.textContent = fullName.charAt(0).toUpperCase();
}

function getCurrentUserName() {
  return currentSession.username || currentSession.full_name || 'OWNER';
}

// ================================================================
// BLOCK PAGE
// ================================================================
function blockEntirePage(reason) {
  document.body.innerHTML = `
    <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:linear-gradient(145deg,#0B1120,#0F172A);font-family:'Inter',sans-serif;color:#E9EDF2;padding:2rem;">
      <div style="max-width:540px;width:100%;text-align:center;padding:3rem 2rem;background:rgba(17,24,39,0.9);border:2px solid rgba(139,92,246,0.5);border-radius:24px;box-shadow:0 25px 60px -15px rgba(0,0,0,0.7);">
        <div style="width:100px;height:100px;margin:0 auto 1.5rem;border-radius:50%;background:rgba(139,92,246,0.15);border:2px solid rgba(139,92,246,0.4);display:flex;align-items:center;justify-content:center;">
          <i class="fas fa-crown" style="font-size:3rem;color:#A78BFA;"></i>
        </div>
        <h1 style="font-size:1.8rem;margin-bottom:0.8rem;color:#C4B5FD;">🔒 AKSES TERBATAS</h1>
        <p style="font-size:1rem;color:#94A3B8;line-height:1.6;margin-bottom:0.5rem;">
          Akun <strong style="color:#FCD34D;">${escapeHtml(currentSession.username || 'GUEST')}</strong>
          tidak memiliki akses ke halaman Owner Center.
        </p>
        <p style="font-size:0.85rem;color:#64748B;margin-top:1rem;">${escapeHtml(reason || 'Hubungi Administrator.')}</p>
        <div style="margin-top:2rem;display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
          <button onclick="window.location.href='Mainmenu.html'" style="padding:10px 24px;border-radius:40px;background:rgba(139,92,246,0.2);border:1px solid #8B5CF6;color:#C4B5FD;font-weight:600;cursor:pointer;font-family:inherit;display:inline-flex;align-items:center;gap:8px;">
            <i class="fas fa-arrow-left"></i> Menu Utama
          </button>
          <button onclick="localStorage.removeItem('currentUser');window.location.href='index.html';" style="padding:10px 24px;border-radius:40px;background:rgba(239,68,68,0.15);border:1px solid #EF4444;color:#FCA5A5;font-weight:600;cursor:pointer;font-family:inherit;display:inline-flex;align-items:center;gap:8px;">
            <i class="fas fa-sign-out-alt"></i> Logout
          </button>
        </div>
      </div>
    </div>`;
}

// ================================================================
// UTILITIES
// ================================================================
function showLoading(show = true) {
  const overlay = document.getElementById('loadingOverlay');
  if (overlay) overlay.style.display = show ? 'flex' : 'none';
}

function showMessage(msg, isSuccess = true) {
  const container = document.getElementById('msgContainer');
  if (!container) return;
  container.innerHTML = `<div class="${isSuccess ? 'msg-success' : 'msg-error'}">${msg}</div>`;
  setTimeout(() => { container.innerHTML = ""; }, 5000);
}

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function formatRupiah(n) {
  const num = Number(n) || 0;
  return 'Rp ' + num.toLocaleString('id-ID');
}

function formatDate(iso, withTime = true) {
  if (!iso) return '-';
  try {
    const d = new Date(iso);
    if (withTime) {
      return d.toLocaleString('id-ID', { day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' });
    }
    return d.toLocaleDateString('id-ID', { day:'2-digit', month:'short', year:'numeric' });
  } catch { return '-'; }
}

function formatTimeOnly(iso) {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleString('id-ID', { day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' });
  } catch { return '-'; }
}

// ================================================================
// STATE CACHE
// ================================================================
let cacheOwnerPR = [];
let cacheOwnerPO = [];
let cacheOwnerStok = [];

let currentOwnerPrSub = 'pending';
let currentOwnerPoSub = 'pending';

let ownerPrSelected = new Set();
let ownerPoSelected = new Set();

let currentModalItems = [];
let currentApprovalPOs = [];
let currentRejectPOIds = [];

// ================================================================
// BOOTSTRAP
// ================================================================
document.addEventListener('DOMContentLoaded', () => {
  loadUserSession();

  if (userAccessLevel === 'NONE') {
    renderUserWidget();
    blockEntirePage('Akun Anda tidak memiliki role Owner / Pimpinan.');
    console.warn('[Bootstrap Owner] Akses ditolak.');
    return;
  }

  renderUserWidget();
  setupTabNavigation();
  loadAllOwnerData();
});

// ================================================================
// TAB NAVIGATION
// ================================================================
function setupTabNavigation() {
  const tabs = document.querySelectorAll("#tabHeaders .tab-item");
  const panels = document.querySelectorAll(".tab-panel");

  tabs.forEach(tab => {
    tab.addEventListener("click", () => {
      tabs.forEach(t => t.classList.remove("active"));
      panels.forEach(p => p.classList.remove("active-panel"));
      tab.classList.add("active");
      const targetId = tab.getAttribute("data-tab");
      const targetPanel = document.getElementById(targetId);
      if (targetPanel) targetPanel.classList.add("active-panel");

      if (targetId === 'tabApprovalPO') switchOwnerPoSub(currentOwnerPoSub);
      if (targetId === 'tabPengajuanPR') switchOwnerPrSub(currentOwnerPrSub);
      if (targetId === 'tabDashboardKPI') renderKPI();
      if (targetId === 'tabStokGudang') renderOwnerStokTable();
    });
  });
}

// ================================================================
// LOAD ALL DATA
// ================================================================
async function loadAllOwnerData() {
  showLoading(true);
  try {
    await Promise.all([
      fetchOwnerPR(),
      fetchOwnerPO(),
      fetchOwnerStok()
    ]);

    populateOwnerFilterManuf();
    populateOwnerStokFilterManuf();
    populateOwnerStokFilterCategory();

    switchOwnerPoSub(currentOwnerPoSub);
    switchOwnerPrSub(currentOwnerPrSub);
    renderKPI();
    renderOwnerStokTable();
    updateOwnerBadges();
    updateOwnerPOBadges();

    showMessage("Data berhasil dimuat dari Cloud Database.", true);
  } catch (e) {
    console.error('loadAllOwnerData error:', e);
    showMessage("Gagal memuat data: " + e.message, false);
  } finally {
    showLoading(false);
  }
}

async function fetchOwnerPR() {
  try {
    const { data, error } = await _supabase
      .from('inventory_purchase_request')
      .select('*')
      .order('requested_at', { ascending: false });
    if (error) throw error;
    cacheOwnerPR = data || [];
  } catch (e) {
    console.error('fetchOwnerPR error:', e);
    cacheOwnerPR = [];
    if (String(e.message || '').includes('does not exist')) {
      showMessage("Tabel inventory_purchase_request belum dibuat.", false);
    }
  }
}

async function fetchOwnerPO() {
  try {
    console.log('[fetchOwnerPO] Starting...');
    const { data: pos, error } = await _supabase
      .from('purchase_orders')
      .select('*')
      .in('approval_status', ['DRAFT', 'PENDING_OWNER', 'APPROVED', 'REJECTED']);
    if (error) throw error;

    const poList = pos || [];
    const statusCount = {};
    poList.forEach(p => {
      const k = p.approval_status || 'NULL';
      statusCount[k] = (statusCount[k] || 0) + 1;
    });
    console.log('[fetchOwnerPO] Fetched', poList.length, 'PO. Breakdown:', statusCount);

    const prIds = [...new Set(poList.map(p => p.pr_id).filter(Boolean))];
    const prMap = {};
    if (prIds.length) {
      const { data: prs, error: prErr } = await _supabase
        .from('purchase_requests')
        .select('id, request_no, source_division, requester_name, priority, status, progress_label')
        .in('id', prIds);
      if (!prErr) (prs || []).forEach(p => prMap[p.id] = p);
    }

    cacheOwnerPO = poList.map(p => ({
      ...p,
      _pr: p.pr_id ? (prMap[p.pr_id] || null) : null,
      _source_division: p.pr_id ? (prMap[p.pr_id]?.source_division || null) : null
    }));
    window.cacheOwnerPO = cacheOwnerPO;

    cacheOwnerPO.sort((a, b) => {
      const ap = (a.approval_status === 'PENDING_OWNER') ? 0 : 1;
      const bp = (b.approval_status === 'PENDING_OWNER') ? 0 : 1;
      if (ap !== bp) return ap - bp;
      return new Date(b.approval_sent_at || b.created_at || 0) - new Date(a.approval_sent_at || a.created_at || 0);
    });
  } catch (e) {
    console.error('fetchOwnerPO error:', e);
    cacheOwnerPO = [];
    window.cacheOwnerPO = [];
    if (String(e.message || '').includes('does not exist')) {
      showMessage("Tabel purchase_orders belum dibuat. Jalankan SQL migration.", false);
    }
  }
}

async function fetchOwnerStok() {
  try {
    const { data, error } = await _supabase
      .from('total_stok')
      .select('*')
      .order('item_code', { ascending: true });
    if (error) throw error;
    cacheOwnerStok = data || [];
  } catch (e) {
    console.error('fetchOwnerStok error:', e);
    cacheOwnerStok = [];
  }
}

// ================================================================
// POPULATE FILTERS
// ================================================================
function populateOwnerFilterManuf() {
  const sel = document.getElementById('ownerPrFilterManuf');
  if (!sel) return;
  const prev = sel.value;
  const setManuf = new Set();
  cacheOwnerPR.forEach(p => {
    if (p.manufacturer_name && p.manufacturer_name !== '-') setManuf.add(p.manufacturer_name);
  });
  let html = `<option value="">-- Semua --</option>`;
  Array.from(setManuf).sort().forEach(m => {
    html += `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`;
  });
  sel.innerHTML = html;
  if (prev) sel.value = prev;
}

function populateOwnerStokFilterManuf() {
  const sel = document.getElementById('ownerStokFilterManuf');
  if (!sel) return;
  const prev = sel.value;
  const setManuf = new Set();
  cacheOwnerStok.forEach(s => {
    if (s.manufacturer_name && s.manufacturer_name !== '-') setManuf.add(s.manufacturer_name);
  });
  let html = `<option value="">-- Semua --</option>`;
  Array.from(setManuf).sort().forEach(m => {
    html += `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`;
  });
  sel.innerHTML = html;
  if (prev) sel.value = prev;
}

function populateOwnerStokFilterCategory() {
  const sel = document.getElementById('ownerStokFilterCategory');
  if (!sel) return;
  const prev = sel.value;
  const setCat = new Set();
  cacheOwnerStok.forEach(s => {
    if (s.category && s.category !== '-') setCat.add(s.category);
  });
  let html = `<option value="">-- Semua --</option>`;
  Array.from(setCat).sort().forEach(c => {
    html += `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`;
  });
  sel.innerHTML = html;
  if (prev) sel.value = prev;
}

// ================================================================
// TAB — APPROVAL PO
// ================================================================
function switchOwnerPoSub(sub) {
  currentOwnerPoSub = sub;

  document.querySelectorAll('#tabApprovalPO .pjt-subtab').forEach(b => b.classList.remove('active'));
  const btnMap = {
    pending:  'btnOwnerPoPending',
    approved: 'btnOwnerPoApproved',
    rejected: 'btnOwnerPoRejected',
    all:      'btnOwnerPoAll'
  };
  const btn = document.getElementById(btnMap[sub]);
  if (btn) btn.classList.add('active');

  const bulkBar = document.getElementById('ownerPOBulkActionBar');
  if (bulkBar) bulkBar.style.display = (sub === 'pending') ? 'flex' : 'none';

  ownerPoSelected.clear();
  renderOwnerPOTable();
  updateOwnerPOBadges();
}

function getFilteredOwnerPO() {
  const srcFilter  = document.getElementById('ownerPoFilterSource')?.value || '';
  const typeFilter = document.getElementById('ownerPoFilterType')?.value || '';
  const minTotal   = parseFloat(document.getElementById('ownerPoFilterMinTotal')?.value) || 0;
  const search     = (document.getElementById('ownerPoSearchInput')?.value || '').trim().toUpperCase();

  let list = cacheOwnerPO.slice();

  if (currentOwnerPoSub === 'pending')  list = list.filter(p => p.approval_status === 'PENDING_OWNER');
  else if (currentOwnerPoSub === 'approved') list = list.filter(p => p.approval_status === 'APPROVED');
  else if (currentOwnerPoSub === 'rejected') list = list.filter(p => p.approval_status === 'REJECTED');

  if (srcFilter) list = list.filter(p => String(p._source_division || '') === srcFilter);
  if (typeFilter) {
    if (typeFilter === 'INTERNASIONAL') list = list.filter(p => p.po_type === 'INTERNASIONAL' || p.po_type === 'IMPOR');
    else list = list.filter(p => p.po_type === typeFilter);
  }
  if (minTotal > 0) list = list.filter(p => Number(p.grand_total || 0) >= minTotal);
  if (search) {
    list = list.filter(p =>
      String(p.po_number || '').toUpperCase().includes(search) ||
      String(p.supplier || '').toUpperCase().includes(search) ||
      String(p.pr_number || '').toUpperCase().includes(search) ||
      String(p.notes || '').toUpperCase().includes(search)
    );
  }

  return list;
}

function renderSourceBadgePO(source) {
  const map = {
    QC:        { cls: 'src-QC',        label: '🧪 QC' },
    HR_GA:     { cls: 'src-HR_GA',     label: '🏢 HR-GA' },
    WAREHOUSE: { cls: 'src-WAREHOUSE', label: '📦 WH' },
    SERVICE:   { cls: 'src-SERVICE',   label: '🔧 SVC' },
    RND:       { cls: 'src-RND',       label: '🔬 RND' },
    FINANCE:   { cls: 'src-FINANCE',   label: '💰 FIN' }
  };
  const x = map[source] || { cls: 'src-HR_GA', label: source || '-' };
  return `<span class="badge-source ${x.cls}">${x.label}</span>`;
}

function renderApprovalBadgePO(status) {
  if (!status) return '<span style="color:#475569;">—</span>';
  const map = {
    DRAFT:         { cls: 'apv-draft',         label: '🟢 DRAFT' },
    PENDING_OWNER: { cls: 'apv-pending-owner', label: '⏳ WAITING' },
    APPROVED:      { cls: 'apv-approved',      label: '✅ APPROVED' },
    REJECTED:      { cls: 'apv-rejected',      label: '❌ REJECTED' }
  };
  const x = map[status] || { cls: 'apv-draft', label: status };
  return `<span class="badge-approval ${x.cls}">${x.label}</span>`;
}

function renderVendorOrderBadge(status) {
  if (status === 'ORDERED') return `<span style="color:#C4B5FD;font-weight:700;">🛒 ORDERED</span>`;
  return `<span style="color:#475569;">—</span>`;
}

function renderOwnerPOTable() {
  const tbody = document.getElementById('tableBodyOwnerPO');
  if (!tbody) return;

  const list = getFilteredOwnerPO();

  const totalEl = document.getElementById('ownerPoTotalItems');
  if (totalEl) totalEl.textContent = list.length;

  if (list.length === 0) {
    const msgMap = {
      pending:  'Tidak ada PO yang menunggu approval.',
      approved: 'Belum ada PO yang di-approve.',
      rejected: 'Belum ada PO yang di-reject.',
      all:      'Belum ada PO.'
    };
    tbody.innerHTML = `<tr><td colspan="11" class="text-center text-muted">${msgMap[currentOwnerPoSub] || 'Tidak ada data'}</td></tr>`;
    updateOwnerPoSelectedCount();
    return;
  }

  let html = '';
  list.forEach(po => {
    const apv = po.approval_status || 'DRAFT';
    const isPending = apv === 'PENDING_OWNER';
    const canSelect = isPending;
    const poId = String(po.po_id);
    const isChecked = ownerPoSelected.has(poId);

    const checkboxCell = canSelect
      ? `<input type="checkbox" data-owner-po="${escapeHtml(poId)}" ${isChecked ? 'checked' : ''} onchange="onOwnerPoCheckboxChange(this)" />`
      : `<span style="color:#475569;">—</span>`;

    let aksi = `<button class="btn-secondary btn-icon-only" onclick="viewOwnerPODetail('${escapeHtml(poId)}')" title="Detail"><i class="fas fa-eye"></i></button>`;
    if (isPending) {
      aksi += `<button class="btn-success btn-icon-only" onclick="openOwnerPOApproveSingle('${escapeHtml(poId)}')" title="Setujui"><i class="fas fa-check"></i></button>`;
      aksi += `<button class="btn-danger btn-icon-only" onclick="openOwnerPORejectSingle('${escapeHtml(poId)}')" title="Tolak"><i class="fas fa-times"></i></button>`;
    }
    aksi = `<div style="display:flex;gap:4px;flex-wrap:wrap;">${aksi}</div>`;

    html += `
      <tr>
        <td style="text-align:center;">${checkboxCell}</td>
        <td><strong style="color:#FCD34D;font-size:0.72rem;">${escapeHtml(po.po_number)}</strong></td>
        <td style="font-size:0.7rem;">${formatDate(po.po_date || po.created_at, false)}</td>
        <td>${escapeHtml(po.supplier || '-')}</td>
        <td style="font-size:0.7rem;">${escapeHtml(po.po_type || '-')}</td>
        <td>${renderSourceBadgePO(po._source_division)}</td>
        <td style="font-size:0.7rem;">${escapeHtml(po.need_type || po._pr?.source_division || '-')}</td>
        <td style="color:#6EE7B7;font-weight:700;">${formatRupiah(po.grand_total)}</td>
        <td>${renderApprovalBadgePO(apv)}</td>
        <td>${renderVendorOrderBadge(po.vendor_order_status)}</td>
        <td>${aksi}</td>
      </tr>`;
  });

  tbody.innerHTML = html;

  const selAllChk = document.getElementById('ownerPoSelectAllChk');
  if (selAllChk) {
    const eligible = list.filter(p => p.approval_status === 'PENDING_OWNER');
    const allChecked = eligible.length > 0 && eligible.every(p => ownerPoSelected.has(String(p.po_id)));
    selAllChk.checked = allChecked;
  }

  updateOwnerPoSelectedCount();
}

function onOwnerPoCheckboxChange(cb) {
  const poId = cb.getAttribute('data-owner-po');
  if (!poId) return;
  if (cb.checked) ownerPoSelected.add(poId);
  else ownerPoSelected.delete(poId);
  updateOwnerPoSelectedCount();
}

function ownerPoToggleSelectAll(checked) {
  const list = getFilteredOwnerPO();
  list.forEach(p => {
    if (p.approval_status !== 'PENDING_OWNER') return;
    const poId = String(p.po_id);
    if (checked) ownerPoSelected.add(poId);
    else ownerPoSelected.delete(poId);
  });
  renderOwnerPOTable();
}

function ownerPoSelectAllVisible(checked = true) {
  ownerPoToggleSelectAll(checked);
}

function ownerPoClearSelection() {
  ownerPoSelected.clear();
  renderOwnerPOTable();
}

function updateOwnerPoSelectedCount() {
  const cntEl = document.getElementById('ownerPoSelectedCount');
  if (cntEl) cntEl.textContent = ownerPoSelected.size;

  const btnApprove = document.getElementById('btnBulkApprovePO');
  const btnReject  = document.getElementById('btnBulkRejectPO');
  const disabled = ownerPoSelected.size === 0;
  if (btnApprove) btnApprove.disabled = disabled;
  if (btnReject)  btnReject.disabled  = disabled;
}

function updateOwnerPOBadges() {
  const cntPending  = cacheOwnerPO.filter(p => p.approval_status === 'PENDING_OWNER').length;
  const cntApproved = cacheOwnerPO.filter(p => p.approval_status === 'APPROVED').length;
  const cntRejected = cacheOwnerPO.filter(p => p.approval_status === 'REJECTED').length;
  const cntOrdered  = cacheOwnerPO.filter(p => p.vendor_order_status === 'ORDERED').length;
  const cntReceived = cacheOwnerPO.filter(p => p.item_status === 'CLOSE').length;
  const cntTotal    = cacheOwnerPO.length;

  const sidebarBadge = document.getElementById('sidebarPOBadge');
  if (sidebarBadge) {
    if (cntPending > 0) {
      sidebarBadge.textContent = cntPending;
      sidebarBadge.style.display = 'inline-block';
    } else sidebarBadge.style.display = 'none';
  }

  const subBadge = document.getElementById('badgePoPendingCount');
  if (subBadge) {
    if (cntPending > 0) {
      subBadge.textContent = cntPending;
      subBadge.style.display = 'inline-block';
    } else subBadge.style.display = 'none';
  }

  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('ownerPoStatPending',  cntPending);
  setTxt('ownerPoStatApproved', cntApproved);
  setTxt('ownerPoStatRejected', cntRejected);
  setTxt('ownerPoStatOrdered',  cntOrdered);
  setTxt('ownerPoStatReceived', cntReceived);
  setTxt('ownerPoStatTotal',    cntTotal);
}

// ================================================================
// ✅ APPROVE PO MODAL — dengan FIX item_id
// ================================================================
function openOwnerPOApproveSingle(poId) {
  _openOwnerPOApproveModalFor([poId]);
}

function openOwnerPOApproveModal() {
  if (ownerPoSelected.size === 0) { alert('Pilih minimal 1 PO!'); return; }
  _openOwnerPOApproveModalFor([...ownerPoSelected]);
}

async function _openOwnerPOApproveModalFor(poIds) {
  if (!poIds.length) return;

  showLoading(true);
  try {
    console.log('[OwnerPOApprove] Fetching items for poIds:', poIds);
    const { data: items, error } = await _supabase
      .from('purchase_order_items')
      .select('*')
      .in('po_id', poIds);
    if (error) throw error;
    console.log('[OwnerPOApprove] Fetched items:', (items || []).length, items);

    currentApprovalPOs = poIds.map(poId => {
      const po = cacheOwnerPO.find(p => String(p.po_id) === String(poId));
      if (!po) return null;
      const poItems = (items || []).filter(it => String(it.po_id) === String(poId));

      // ✅ FIX: normalize _item_id (PK purchase_order_items = item_id)
      return {
        po,
        items: poItems.map(it => ({
          ...it,
          _item_id:      it.item_id,
          _qty_original: Number(it.qty || 0),
          _qty_approved: Number(it.qty || 0),
          _unit_price:   Number(it.unit_price || 0)
        }))
      };
    }).filter(Boolean);

    if (!currentApprovalPOs.length) {
      alert('PO tidak ditemukan.');
      return;
    }

    // ✅ Hint kalau ada PO tanpa items (orphan bug)
    const emptyPOs = currentApprovalPOs.filter(c => !c.items.length);
    if (emptyPOs.length) {
      const names = emptyPOs.map(c => c.po.po_number).join(', ');
      console.warn('[OwnerPOApprove] POs with 0 items:', names);
      alert(`⚠️ PO berikut TIDAK MEMILIKI ITEM:\n${names}\n\n` +
            `Kemungkinan bug pada savePO sebelumnya (PO header tanpa items).\n\n` +
            `Solusi:\n` +
            `• Hapus PO di Purchasing & buat ulang, ATAU\n` +
            `• Edit PO di Purchasing untuk tambah items dulu.`);
    }

    _renderOwnerPOApproveModalBody();
    document.getElementById('ownerPOApproveNotes').value = '';
    document.getElementById('ownerPOApproveModal').style.display = 'flex';
  } catch (e) {
    console.error('_openOwnerPOApproveModalFor error:', e);
    alert('Gagal memuat item PO: ' + e.message);
  } finally {
    showLoading(false);
  }
}

function _renderOwnerPOApproveModalBody() {
  const tbody = document.getElementById('tableBodyOwnerPOApproveItems');
  if (!tbody) return;

  // ✅ FIX: hint kalau total items = 0
  const totalItems = currentApprovalPOs.reduce((s, c) => s + c.items.length, 0);
  if (totalItems === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="10" class="text-center" style="padding:2rem;color:#FCA5A5;">
          <i class="fas fa-exclamation-triangle" style="font-size:2rem;margin-bottom:0.75rem;display:block;"></i>
          <strong style="font-size:0.9rem;">Tidak ada item di PO ini.</strong>
          <div style="font-size:0.78rem;color:#94A3B8;margin-top:0.5rem;line-height:1.6;">
            Kemungkinan PO dibuat tanpa items (bug savePO sebelumnya).<br>
            <strong>Solusi:</strong> Hapus PO di Purchasing & buat ulang, atau edit PO untuk tambah items.
          </div>
        </td>
      </tr>`;
    recalcOwnerPOApproveSummary();
    return;
  }

  let html = '';
  currentApprovalPOs.forEach(ctx => {
    ctx.items.forEach(it => {
      html += `
        <tr data-po-id="${ctx.po.po_id}" data-item-id="${it._item_id}">
          <td style="font-size:0.7rem;"><strong>${escapeHtml(ctx.po.po_number)}</strong></td>
          <td>${escapeHtml(it.item_name || '-')}</td>
          <td>${escapeHtml(it.brand || '-')}</td>
          <td>${escapeHtml(it.model || '-')}</td>
          <td style="font-size:0.7rem;max-width:150px;white-space:normal;">${escapeHtml(it.specification || '-')}</td>
          <td style="text-align:center;color:#FCD34D;font-weight:700;">${it._qty_original}</td>
          <td>
            <input type="number" class="po-app-qty"
                   data-po-id="${ctx.po.po_id}"
                   data-item-id="${it._item_id}"
                   value="${it._qty_approved}"
                   min="0" max="${it._qty_original}"
                   oninput="onOwnerPOApproveQtyChange(this)"
                   style="width:100%;padding:6px 8px;text-align:center;font-weight:700;color:#6EE7B7;" />
          </td>
          <td>${escapeHtml(it.unit || 'Pcs')}</td>
          <td>${formatRupiah(it._unit_price)}</td>
          <td class="po-app-item-total" style="color:#6EE7B7;font-weight:700;">${formatRupiah(it._qty_approved * it._unit_price)}</td>
        </tr>`;
    });
  });
  tbody.innerHTML = html;
  recalcOwnerPOApproveSummary();
}

function onOwnerPOApproveQtyChange(inp) {
  const poId = inp.dataset.poId;
  const itemId = inp.dataset.itemId;
  let qty = parseInt(inp.value) || 0;

  const ctx = currentApprovalPOs.find(c => String(c.po.po_id) === String(poId));
  if (!ctx) return;
  // ✅ FIX: match by _item_id (bukan .id)
  const item = ctx.items.find(i => String(i._item_id) === String(itemId));
  if (!item) return;

  if (qty > item._qty_original) {
    qty = item._qty_original;
    inp.value = qty;
  }
  if (qty < 0) { qty = 0; inp.value = 0; }

  item._qty_approved = qty;

  const row = inp.closest('tr');
  const totalEl = row.querySelector('.po-app-item-total');
  if (totalEl) totalEl.textContent = formatRupiah(qty * item._unit_price);

  recalcOwnerPOApproveSummary();
}

function recalcOwnerPOApproveSummary() {
  let totalNewSubtotal = 0;
  let totalNewGrandTotal = 0;
  let totalOldGrandTotal = 0;

  currentApprovalPOs.forEach(ctx => {
    const newSubtotal = ctx.items.reduce((s, it) => s + (it._qty_approved * it._unit_price), 0);
    const newGrandTotal = newSubtotal
      + Number(ctx.po.shipping_cost || 0)
      + Number(ctx.po.service_fee || 0)
      - Number(ctx.po.discount || 0)
      + Number(ctx.po.tax_amount || 0);

    totalNewSubtotal  += newSubtotal;
    totalNewGrandTotal += newGrandTotal;
    totalOldGrandTotal += Number(ctx.po.grand_total || 0);
  });

  const diff = totalNewGrandTotal - totalOldGrandTotal;

  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('ownerPOApproveSubtotal', formatRupiah(totalNewSubtotal));
  setTxt('ownerPOApproveGrandTotal', formatRupiah(totalNewGrandTotal));
  setTxt('ownerPOApproveDiff', (diff >= 0 ? '+' : '') + formatRupiah(diff));
}

function closeOwnerPOApproveModal() {
  document.getElementById('ownerPOApproveModal').style.display = 'none';
  currentApprovalPOs = [];
}

function ownerPOApproveSetAllToRequested() {
  currentApprovalPOs.forEach(ctx => {
    ctx.items.forEach(it => { it._qty_approved = it._qty_original; });
  });
  _renderOwnerPOApproveModalBody();
}

function ownerPOApproveResetAll() {
  ownerPOApproveSetAllToRequested();
}

async function submitOwnerPOApprove() {
  if (!currentApprovalPOs.length) { alert('Tidak ada PO.'); return; }

  const notes = (document.getElementById('ownerPOApproveNotes')?.value || '').trim();
  const approver = getCurrentUserName();

  for (const ctx of currentApprovalPOs) {
    const totalQty = ctx.items.reduce((s, it) => s + it._qty_approved, 0);
    if (totalQty <= 0) {
      alert(`PO ${ctx.po.po_number} tidak boleh 0 qty semua.`);
      return;
    }
  }

  if (!confirm(`Setujui ${currentApprovalPOs.length} PO?\n\nPO akan diteruskan ke Purchasing untuk di-order ke vendor.`)) return;

  showLoading(true);
  try {
    const nowIso = new Date().toISOString();
    let okCount = 0, failCount = 0;

    for (const ctx of currentApprovalPOs) {
      try {
        // ✅ FIX: update item by `item_id`
        for (const it of ctx.items) {
          if (it._qty_approved !== it._qty_original) {
            const { error: iErr } = await _supabase.from('purchase_order_items')
              .update({
                qty: it._qty_approved,
                total_price: it._qty_approved * it._unit_price
              })
              .eq('item_id', it._item_id);
            if (iErr) {
              console.error('[OwnerPOApprove] Update item error:', iErr, 'item_id:', it._item_id);
              throw new Error('Gagal update qty item: ' + iErr.message);
            }
            console.log(`[OwnerPOApprove] Item ${it._item_id} qty → ${it._qty_approved}`);
          }
        }

        const newSubtotal = ctx.items.reduce((s, it) => s + (it._qty_approved * it._unit_price), 0);
        const newGrandTotal = newSubtotal
          + Number(ctx.po.shipping_cost || 0)
          + Number(ctx.po.service_fee || 0)
          - Number(ctx.po.discount || 0)
          + Number(ctx.po.tax_amount || 0);

        const { error: poErr } = await _supabase.from('purchase_orders').update({
          approval_status: 'APPROVED',
          approved_at: nowIso,
          approved_by: approver,
          approval_notes: notes || null,
          subtotal: newSubtotal,
          grand_total: newGrandTotal,
          updated_at: nowIso
        }).eq('po_id', ctx.po.po_id);
        if (poErr) throw poErr;

        if (ctx.po.pr_id) {
          await _supabase.from('purchase_requests').update({
            approval_status: 'APPROVED',
            progress_label: 'Approval Owner ✅ — Siap Order',
            updated_at: nowIso
          }).eq('id', ctx.po.pr_id);
        }

        okCount++;
      } catch (e) {
        console.error('[OwnerPOApprove] Failed for PO', ctx.po.po_number, e);
        failCount++;
      }
    }

    showMessage(`✅ ${okCount} PO disetujui${failCount > 0 ? `, ${failCount} gagal` : ''}.`, true);
    closeOwnerPOApproveModal();
    await fetchOwnerPO();
    ownerPoSelected.clear();
    switchOwnerPoSub(currentOwnerPoSub);
    updateOwnerPOBadges();
    renderKPI();
  } catch (e) {
    console.error('submitOwnerPOApprove error:', e);
    alert('Gagal approve: ' + e.message);
  } finally {
    showLoading(false);
  }
}

// ================================================================
// REJECT PO MODAL
// ================================================================
function openOwnerPORejectSingle(poId) {
  currentRejectPOIds = [poId];
  _openOwnerPORejectModal();
}

function openOwnerPORejectModal() {
  if (ownerPoSelected.size === 0) { alert('Pilih minimal 1 PO!'); return; }
  currentRejectPOIds = [...ownerPoSelected];
  _openOwnerPORejectModal();
}

function _openOwnerPORejectModal() {
  const items = currentRejectPOIds
    .map(poId => cacheOwnerPO.find(p => String(p.po_id) === String(poId)))
    .filter(Boolean);
  if (!items.length) { alert('PO tidak ditemukan.'); return; }

  const summaryEl = document.getElementById('ownerPORejectSummary');
  if (summaryEl) {
    if (items.length === 1) {
      summaryEl.innerHTML = `
        <div><strong>No. PO:</strong> ${escapeHtml(items[0].po_number)}</div>
        <div><strong>Supplier:</strong> ${escapeHtml(items[0].supplier || '-')}</div>
        <div><strong>Total:</strong> ${formatRupiah(items[0].grand_total)}</div>`;
    } else {
      const total = items.reduce((s, p) => s + (Number(p.grand_total) || 0), 0);
      summaryEl.innerHTML = `<div><strong>${items.length} PO</strong> akan ditolak sekaligus.<br>Total: <strong>${formatRupiah(total)}</strong></div>`;
    }
  }

  document.getElementById('ownerPORejectReason').value = '';
  document.getElementById('ownerPORejectModal').style.display = 'flex';
}

function closeOwnerPORejectModal() {
  document.getElementById('ownerPORejectModal').style.display = 'none';
  currentRejectPOIds = [];
}

async function submitOwnerPOReject() {
  if (!currentRejectPOIds.length) { alert('Tidak ada PO.'); return; }

  const reason = (document.getElementById('ownerPORejectReason')?.value || '').trim();
  if (!reason) { alert('Alasan penolakan wajib diisi!'); return; }
  if (reason.length < 5) { alert('Alasan minimal 5 karakter.'); return; }

  if (!confirm(`Tolak ${currentRejectPOIds.length} PO?\n\nAlasan: ${reason}\n\nPurchasing akan menerima notifikasi untuk revisi.`)) return;

  const rejector = getCurrentUserName();
  showLoading(true);
  try {
    const nowIso = new Date().toISOString();
    let okCount = 0, failCount = 0;

    for (const poId of currentRejectPOIds) {
      const po = cacheOwnerPO.find(p => String(p.po_id) === String(poId));
      if (!po) continue;

      try {
        const { error: poErr } = await _supabase.from('purchase_orders').update({
          approval_status: 'REJECTED',
          rejected_at: nowIso,
          rejected_by: rejector,
          rejection_reason: reason,
          updated_at: nowIso
        }).eq('po_id', po.po_id);
        if (poErr) throw poErr;

        if (po.pr_id) {
          await _supabase.from('purchase_requests').update({
            approval_status: 'REJECTED',
            progress_label: 'Approval Owner ❌ — ' + reason.slice(0, 60),
            updated_at: nowIso
          }).eq('id', po.pr_id);
        }

        okCount++;
      } catch (e) {
        console.error('Reject PO error:', po.po_number, e);
        failCount++;
      }
    }

    showMessage(`✅ ${okCount} PO ditolak${failCount > 0 ? `, ${failCount} gagal` : ''}.`, true);
    closeOwnerPORejectModal();
    await fetchOwnerPO();
    ownerPoSelected.clear();
    switchOwnerPoSub(currentOwnerPoSub);
    updateOwnerPOBadges();
    renderKPI();
  } catch (e) {
    console.error('submitOwnerPOReject error:', e);
    alert('Gagal tolak: ' + e.message);
  } finally {
    showLoading(false);
  }
}

// ================================================================
// DETAIL PO MODAL
// ================================================================
async function viewOwnerPODetail(poId) {
  const po = cacheOwnerPO.find(p => String(p.po_id) === String(poId));
  if (!po) { alert('PO tidak ditemukan.'); return; }

  showLoading(true);
  let items = [];
  try {
    const { data } = await _supabase.from('purchase_order_items')
      .select('*').eq('po_id', poId);
    items = data || [];
  } catch (e) {
    console.warn('fetch items error:', e);
  } finally {
    showLoading(false);
  }

  document.getElementById('ownerPODetailNumber').textContent = po.po_number || '-';

  const apv = po.approval_status || 'DRAFT';
  const vos = po.vendor_order_status || 'NOT_ORDERED';

  let html = `
    <div style="background:rgba(15,23,42,0.7);padding:1rem;border-radius:10px;margin-bottom:1rem;">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
        <div><span style="color:#94A3B8;font-size:0.7rem;text-transform:uppercase;">No. PO</span><br><strong>${escapeHtml(po.po_number || '-')}</strong></div>
        <div><span style="color:#94A3B8;font-size:0.7rem;text-transform:uppercase;">Tanggal</span><br><strong>${formatDate(po.po_date, false)}</strong></div>
        <div><span style="color:#94A3B8;font-size:0.7rem;text-transform:uppercase;">Supplier</span><br><strong>${escapeHtml(po.supplier || '-')}</strong></div>
        <div><span style="color:#94A3B8;font-size:0.7rem;text-transform:uppercase;">Tipe PO</span><br><strong>${escapeHtml(po.po_type || '-')}</strong></div>
        <div><span style="color:#94A3B8;font-size:0.7rem;text-transform:uppercase;">Sumber Divisi</span><br>${renderSourceBadgePO(po._source_division)}</div>
        <div><span style="color:#94A3B8;font-size:0.7rem;text-transform:uppercase;">No. PR</span><br><strong>${escapeHtml(po.pr_number || '-')}</strong></div>
        <div><span style="color:#94A3B8;font-size:0.7rem;text-transform:uppercase;">Kebutuhan</span><br><strong>${escapeHtml(po.need_type || '-')}</strong></div>
        <div><span style="color:#94A3B8;font-size:0.7rem;text-transform:uppercase;">Kategori</span><br><strong>${escapeHtml(po.category || '-')}</strong></div>
        <div><span style="color:#94A3B8;font-size:0.7rem;text-transform:uppercase;">Approval</span><br>${renderApprovalBadgePO(apv)}</div>
        <div><span style="color:#94A3B8;font-size:0.7rem;text-transform:uppercase;">Vendor Order</span><br>${renderVendorOrderBadge(vos)}</div>
      </div>
    </div>`;

  if (items.length) {
    html += `
      <div style="font-weight:700;color:#C4B5FD;font-size:0.82rem;margin-bottom:6px;"><i class="fas fa-list"></i> Item (${items.length})</div>
      <div style="overflow-x:auto;max-height:280px;">
        <table class="service-table" style="font-size:0.7rem;">
          <thead><tr>
            <th>PO TYPE</th><th>MANUFACTURE</th><th>NEGARA</th><th>NAMA</th><th>MERK</th>
            <th>TIPE</th><th>UKURAN</th><th>SPESIFIKASI</th><th>QTY</th><th>UNIT</th>
            <th>HARGA</th><th>TOTAL</th>
          </tr></thead><tbody>
            ${items.map(it => `<tr>
              <td>${escapeHtml(it.po_type || '-')}</td>
              <td>${escapeHtml(it.manufacture || '-')}</td>
              <td>${escapeHtml(it.country || '-')}</td>
              <td><strong>${escapeHtml(it.item_name || '-')}</strong></td>
              <td>${escapeHtml(it.brand || '-')}</td>
              <td>${escapeHtml(it.model || '-')}</td>
              <td>${escapeHtml(it.size || '-')}</td>
              <td style="max-width:180px;white-space:normal;">${escapeHtml(it.specification || '-')}</td>
              <td style="color:#FCD34D;font-weight:700;">${it.qty || 0}</td>
              <td>${escapeHtml(it.unit || '-')}</td>
              <td>${formatRupiah(it.unit_price)}</td>
              <td style="color:#6EE7B7;font-weight:700;">${formatRupiah(it.total_price)}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>`;
  } else {
    html += `<div style="color:#94A3B8;font-size:0.8rem;">Tidak ada item.</div>`;
  }

  html += `
    <div style="background:rgba(15,23,42,0.7);padding:1rem;border-radius:10px;margin-top:1rem;font-size:0.82rem;">
      <div style="display:grid;grid-template-columns:1fr auto;gap:6px;">
        <div>Subtotal:</div><div style="text-align:right;">${formatRupiah(po.subtotal)}</div>
        <div>Ongkir:</div><div style="text-align:right;">${formatRupiah(po.shipping_cost)}</div>
        <div>Biaya Layanan:</div><div style="text-align:right;">${formatRupiah(po.service_fee)}</div>
        <div>Diskon:</div><div style="text-align:right;color:#FCA5A5;">- ${formatRupiah(po.discount)}</div>
        <div>PPN 11%:</div><div style="text-align:right;">${formatRupiah(po.tax_amount)}</div>
        <div style="border-top:1px solid #334155;padding-top:6px;font-weight:700;">GRAND TOTAL:</div>
        <div style="border-top:1px solid #334155;padding-top:6px;font-weight:700;text-align:right;color:#6EE7B7;">${formatRupiah(po.grand_total)}</div>
      </div>
    </div>`;

  if (apv === 'PENDING_OWNER') {
    html += `<div style="margin-top:1rem;padding:10px 14px;background:rgba(245,158,11,0.08);border:1px solid rgba(245,158,11,0.3);border-radius:10px;font-size:0.8rem;">
      <strong style="color:#FCD34D;">⏳ Menunggu keputusan Anda</strong>
      ${po.approval_sent_at ? `<br><small style="color:#94A3B8;">Dikirim: ${formatDate(po.approval_sent_at)}</small>` : ''}
    </div>`;
  }
  if (apv === 'APPROVED') {
    html += `<div style="margin-top:1rem;padding:10px 14px;background:rgba(16,185,129,0.08);border:1px solid rgba(16,185,129,0.3);border-radius:10px;font-size:0.8rem;">
      <strong style="color:#6EE7B7;">✅ Approved oleh:</strong> ${escapeHtml(po.approved_by || '-')}
      ${po.approved_at ? `(${formatDate(po.approved_at)})` : ''}
      ${po.approval_notes ? `<br><em style="color:#94A3B8;">"${escapeHtml(po.approval_notes)}"</em>` : ''}
    </div>`;
  }
  if (apv === 'REJECTED') {
    html += `<div style="margin-top:1rem;padding:10px 14px;background:rgba(239,68,68,0.08);border:1px solid rgba(239,68,68,0.3);border-radius:10px;font-size:0.8rem;">
      <strong style="color:#FCA5A5;">❌ Rejected oleh:</strong> ${escapeHtml(po.rejected_by || '-')}
      ${po.rejected_at ? `(${formatDate(po.rejected_at)})` : ''}
      <br><strong>Alasan:</strong> ${escapeHtml(po.rejection_reason || '-')}
      ${Number(po.resubmit_count) > 0 ? `<br><small style="color:#FCD34D;">Resubmit: ${po.resubmit_count}×</small>` : ''}
    </div>`;
  }

  if (po.notes) {
    html += `<div style="margin-top:0.5rem;padding:10px 14px;background:rgba(139,92,246,0.08);border:1px solid rgba(139,92,246,0.3);border-radius:10px;font-size:0.8rem;">
      <strong style="color:#C4B5FD;">📝 Catatan PO:</strong> ${escapeHtml(po.notes)}
    </div>`;
  }

  document.getElementById('ownerPODetailBody').innerHTML = html;
  document.getElementById('ownerPODetailModal').style.display = 'flex';
}

function closeOwnerPODetailModal() {
  document.getElementById('ownerPODetailModal').style.display = 'none';
}

// ================================================================
// TAB — PENGAJUAN PEMBELIAN (LEGACY PR)
// ================================================================
function switchOwnerPrSub(sub) {
  currentOwnerPrSub = sub;
  document.querySelectorAll('#tabPengajuanPR .pjt-subtab').forEach(b => b.classList.remove('active'));
  const btnMap = {
    pending: 'btnOwnerPrPending',
    revisi:  'btnOwnerPrRevisi',
    all:     'btnOwnerPrAll',
    history: 'btnOwnerPrHistory'
  };
  const btn = document.getElementById(btnMap[sub]);
  if (btn) btn.classList.add('active');

  const bulkBar = document.getElementById('ownerBulkActionBar');
  if (bulkBar) bulkBar.style.display = (sub === 'history') ? 'none' : 'flex';

  ownerPrSelected.clear();
  renderOwnerPrTable();
  updateOwnerBadges();
}

function getFilteredOwnerPR() {
  const priorityFilter = document.getElementById('ownerPrFilterPriority')?.value || '';
  const manufFilter = document.getElementById('ownerPrFilterManuf')?.value || '';
  const search = (document.getElementById('ownerPrSearchInput')?.value || '').trim().toUpperCase();

  let list = cacheOwnerPR.slice();

  if (currentOwnerPrSub === 'pending') list = list.filter(p => String(p.status || '').toUpperCase() === 'SUBMITTED');
  else if (currentOwnerPrSub === 'revisi') list = list.filter(p => String(p.status || '').toUpperCase() === 'REVISI');
  else if (currentOwnerPrSub === 'history') {
    const exclude = ['SUBMITTED', 'REVISI'];
    list = list.filter(p => !exclude.includes(String(p.status || '').toUpperCase()));
  }

  if (priorityFilter) list = list.filter(p => String(p.priority || '').toUpperCase() === priorityFilter.toUpperCase());
  if (manufFilter) list = list.filter(p => String(p.manufacturer_name || '') === manufFilter);
  if (search) {
    list = list.filter(p => {
      const prNo = String(p.pr_no || '').toUpperCase();
      const grp  = String(p.group_no || '').toUpperCase();
      const code = String(p.item_code || '').toUpperCase();
      const name = String(p.item_name || '').toUpperCase();
      const by   = String(p.requested_by || '').toUpperCase();
      return prNo.includes(search) || grp.includes(search) || code.includes(search) || name.includes(search) || by.includes(search);
    });
  }

  list.sort((a, b) => {
    const pa = a.priority === 'URGENT' ? 0 : 1;
    const pb = b.priority === 'URGENT' ? 0 : 1;
    if (pa !== pb) return pa - pb;
    return new Date(b.requested_at || 0) - new Date(a.requested_at || 0);
  });

  return list;
}

function renderOwnerPrTable() {
  const tbody = document.getElementById('tableBodyOwnerPr');
  if (!tbody) return;

  const list = getFilteredOwnerPR();
  const totalEl = document.getElementById('ownerPrTotalItems');
  if (totalEl) totalEl.textContent = list.length;

  if (list.length === 0) {
    const msgMap = {
      pending: 'Tidak ada PR yang menunggu approval.',
      revisi:  'Tidak ada PR yang sedang dalam status revisi.',
      all:     'Belum ada PR.',
      history: 'Belum ada riwayat keputusan.'
    };
    tbody.innerHTML = `<tr><td colspan="13" class="text-center text-muted">${msgMap[currentOwnerPrSub] || 'Tidak ada data'}</td></tr>`;
    updateOwnerPrSelectedCount();
    return;
  }

  let html = '';
  list.forEach(pr => {
    const status = String(pr.status || '').toUpperCase();
    const prNo = String(pr.pr_no || '');
    const isSubmitted = status === 'SUBMITTED';
    const canSelect = isSubmitted;

    let statusChip;
    switch (status) {
      case 'SUBMITTED':        statusChip = `<span class="pr-status-chip pr-status-SUBMITTED">⏳ MENUNGGU</span>`; break;
      case 'APPROVED':         statusChip = `<span class="pr-status-chip pr-status-APPROVED">✅ APPROVED</span>`; break;
      case 'REJECTED':         statusChip = `<span class="pr-status-chip pr-status-REJECTED">❌ REJECTED</span>`; break;
      case 'REVISI':           statusChip = `<span class="pr-status-chip pr-status-REVISI">🔄 REVISI</span>`; break;
      case 'ORDERED':          statusChip = `<span class="pr-status-chip pr-status-ORDERED">🛒 ORDERED</span>`; break;
      case 'PARTIAL_RECEIVED': statusChip = `<span class="pr-status-chip pr-status-PARTIAL_RECEIVED">📦 PARTIAL</span>`; break;
      case 'RECEIVED':         statusChip = `<span class="pr-status-chip pr-status-RECEIVED">📦 DITERIMA</span>`; break;
      case 'CANCELLED':        statusChip = `<span class="pr-status-chip pr-status-CANCELLED">🚫 BATAL</span>`; break;
      default:                 statusChip = `<span class="badge-preview">${escapeHtml(status)}</span>`;
    }

    let prioChip;
    if (pr.priority === 'URGENT') prioChip = `<span class="pr-priority-chip pr-priority-urgent">🟥 URGENT</span>`;
    else if (pr.priority === 'LOW') prioChip = `<span class="pr-priority-chip pr-priority-low">⬜ LOW</span>`;
    else prioChip = `<span class="pr-priority-chip pr-priority-normal">🟦 NORMAL</span>`;

    const revCount = Number(pr.revision_count || 0);
    const revBadge = revCount > 0 ? `<span style="color:#FBBF24;font-weight:700;">${revCount}×</span>` : '<span style="color:#475569;">—</span>';

    let aksiHtml = '';
    if (isSubmitted) {
      aksiHtml = `
        <div style="display:flex;gap:5px;flex-wrap:wrap;">
          <button class="btn-success btn-icon-only" onclick="openOwnerApproveSingle('${escapeHtml(prNo)}')" title="Setujui"><i class="fas fa-check"></i></button>
          <button class="btn-warning btn-icon-only" onclick="openOwnerRevisiSingle('${escapeHtml(prNo)}')" title="Revisi"><i class="fas fa-undo-alt"></i></button>
          <button class="btn-danger btn-icon-only" onclick="openOwnerRejectSingle('${escapeHtml(prNo)}')" title="Tolak"><i class="fas fa-times"></i></button>
          <button class="btn-secondary btn-icon-only" onclick="openOwnerPrDetailModal('${escapeHtml(pr.group_no)}')" title="Detail"><i class="fas fa-eye"></i></button>
        </div>`;
    } else {
      aksiHtml = `<button class="btn-secondary btn-icon-only" onclick="openOwnerPrDetailModal('${escapeHtml(pr.group_no)}')" title="Detail"><i class="fas fa-eye"></i></button>`;
    }

    const rowStyle = pr.priority === 'URGENT' ? 'background:rgba(239,68,68,0.05);' : '';
    const isChecked = ownerPrSelected.has(prNo);
    const checkboxCell = canSelect
      ? `<input type="checkbox" data-owner-pr="${escapeHtml(prNo)}" ${isChecked ? 'checked' : ''} onchange="onOwnerPrCheckboxChange(this)" />`
      : `<span style="color:#475569;">—</span>`;

    html += `
      <tr style="${rowStyle}">
        <td style="text-align:center;">${checkboxCell}</td>
        <td><strong style="color:#C4B5FD;font-size:0.7rem;">${escapeHtml(pr.pr_no)}</strong></td>
        <td style="font-size:0.68rem;color:#94A3B8;">${escapeHtml(pr.group_no || '-')}</td>
        <td style="font-size:0.7rem;">${formatDate(pr.requested_at)}</td>
        <td style="font-size:0.72rem;">${escapeHtml(pr.requested_by) || '-'}</td>
        <td><strong style="color:#93C5FD;">${escapeHtml(pr.item_code)}</strong></td>
        <td>${escapeHtml(pr.item_name) || '-'}</td>
        <td style="color:#FCD34D;font-weight:bold;text-align:center;">${pr.qty_requested || 0}</td>
        <td style="text-align:center;">${pr.qty_approved ? `<strong style="color:#6EE7B7;">${pr.qty_approved}</strong>` : '<span style="color:#475569;">—</span>'}</td>
        <td>${prioChip}</td>
        <td>${statusChip}</td>
        <td style="text-align:center;">${revBadge}</td>
        <td>${aksiHtml}</td>
      </tr>`;
  });
  tbody.innerHTML = html;

  const selAllChk = document.getElementById('ownerPrSelectAllChk');
  if (selAllChk) {
    const eligible = list.filter(p => String(p.status || '').toUpperCase() === 'SUBMITTED');
    const allChecked = eligible.length > 0 && eligible.every(p => ownerPrSelected.has(String(p.pr_no)));
    selAllChk.checked = allChecked;
  }

  updateOwnerPrSelectedCount();
}

function onOwnerPrCheckboxChange(cb) {
  const prNo = cb.getAttribute('data-owner-pr');
  if (!prNo) return;
  if (cb.checked) ownerPrSelected.add(prNo);
  else ownerPrSelected.delete(prNo);
  updateOwnerPrSelectedCount();
}

function ownerPrToggleSelectAll(checked) {
  const list = getFilteredOwnerPR();
  list.forEach(p => {
    if (String(p.status || '').toUpperCase() !== 'SUBMITTED') return;
    const prNo = String(p.pr_no || '');
    if (checked) ownerPrSelected.add(prNo);
    else ownerPrSelected.delete(prNo);
  });
  renderOwnerPrTable();
}

function ownerPrSelectAllVisible(checked = true) { ownerPrToggleSelectAll(checked); }
function ownerPrClearSelection() { ownerPrSelected.clear(); renderOwnerPrTable(); }

function updateOwnerPrSelectedCount() {
  const cntEl = document.getElementById('ownerPrSelectedCount');
  if (cntEl) cntEl.textContent = ownerPrSelected.size;
  const btnApprove = document.getElementById('btnBulkApprove');
  const btnReject  = document.getElementById('btnBulkReject');
  const disabled = ownerPrSelected.size === 0;
  if (btnApprove) btnApprove.disabled = disabled;
  if (btnReject)  btnReject.disabled  = disabled;
}

function updateOwnerBadges() {
  const cntSubmitted = cacheOwnerPR.filter(p => String(p.status || '').toUpperCase() === 'SUBMITTED').length;
  const cntRevisi    = cacheOwnerPR.filter(p => String(p.status || '').toUpperCase() === 'REVISI').length;

  const sidebarBadge = document.getElementById('sidebarPrBadge');
  if (sidebarBadge) {
    if (cntSubmitted > 0) {
      sidebarBadge.textContent = cntSubmitted;
      sidebarBadge.style.display = 'inline-block';
    } else sidebarBadge.style.display = 'none';
  }

  const badgePending = document.getElementById('badgePendingCount');
  if (badgePending) {
    if (cntSubmitted > 0) {
      badgePending.textContent = cntSubmitted;
      badgePending.style.display = 'inline-block';
    } else badgePending.style.display = 'none';
  }

  const badgeRevisi = document.getElementById('badgeRevisiCount');
  if (badgeRevisi) {
    if (cntRevisi > 0) {
      badgeRevisi.textContent = cntRevisi;
      badgeRevisi.style.display = 'inline-block';
    } else badgeRevisi.style.display = 'none';
  }

  const cntApproved = cacheOwnerPR.filter(p => String(p.status || '').toUpperCase() === 'APPROVED').length;
  const cntRejected = cacheOwnerPR.filter(p => String(p.status || '').toUpperCase() === 'REJECTED').length;
  const cntOrdered  = cacheOwnerPR.filter(p => ['ORDERED','PARTIAL_RECEIVED'].includes(String(p.status || '').toUpperCase())).length;
  const cntReceived = cacheOwnerPR.filter(p => String(p.status || '').toUpperCase() === 'RECEIVED').length;

  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('ownerStatSubmitted', cntSubmitted);
  setTxt('ownerStatRevisi',    cntRevisi);
  setTxt('ownerStatApproved',  cntApproved);
  setTxt('ownerStatRejected',  cntRejected);
  setTxt('ownerStatOrdered',   cntOrdered);
  setTxt('ownerStatReceived',  cntReceived);
}

// ================================================================
// LEGACY — Approve/Reject/Revisi PR Modal
// ================================================================
function openOwnerApproveSingle(prNo) {
  currentModalItems = [prNo];
  _openOwnerApproveModal();
}

function openOwnerBulkApproveModal() {
  if (ownerPrSelected.size === 0) { alert('Pilih minimal 1 PR!'); return; }
  currentModalItems = [...ownerPrSelected];
  _openOwnerApproveModal();
}

function _openOwnerApproveModal() {
  const tbody = document.getElementById('tableBodyOwnerApproveItems');
  if (!tbody) return;

  const items = currentModalItems
    .map(prNo => cacheOwnerPR.find(p => String(p.pr_no) === String(prNo)))
    .filter(Boolean);
  if (!items.length) { alert('Data PR tidak ditemukan.'); return; }

  let html = '';
  items.forEach(pr => {
    let prioChip;
    if (pr.priority === 'URGENT') prioChip = `<span class="pr-priority-chip pr-priority-urgent">URGENT</span>`;
    else if (pr.priority === 'LOW') prioChip = `<span class="pr-priority-chip pr-priority-low">LOW</span>`;
    else prioChip = `<span class="pr-priority-chip pr-priority-normal">NORMAL</span>`;

    html += `
      <tr data-approve-pr="${escapeHtml(pr.pr_no)}">
        <td style="font-size:0.7rem;"><strong>${escapeHtml(pr.pr_no)}</strong></td>
        <td><strong style="color:#93C5FD;">${escapeHtml(pr.item_code)}</strong></td>
        <td>${escapeHtml(pr.item_name) || '-'}</td>
        <td style="text-align:center;font-weight:700;color:#FCD34D;" data-qty-req="${pr.qty_requested}">${pr.qty_requested || 0}</td>
        <td><input type="number" min="1" value="${pr.qty_requested || 1}" data-approve-qty="${escapeHtml(pr.pr_no)}" style="width:100%;padding:6px 8px;text-align:center;font-weight:700;color:#6EE7B7;" /></td>
        <td>${escapeHtml(pr.unit) || 'PCS'}</td>
        <td>${prioChip}</td>
      </tr>`;
  });
  tbody.innerHTML = html;

  document.getElementById('ownerApproveNotes').value = '';
  document.getElementById('ownerApproveModal').style.display = 'flex';
}

function closeOwnerApproveModal() {
  document.getElementById('ownerApproveModal').style.display = 'none';
  currentModalItems = [];
}

function ownerApproveSetAllToRequested() {
  document.querySelectorAll('#tableBodyOwnerApproveItems [data-approve-qty]').forEach(inp => {
    const row = inp.closest('tr');
    const qtyReqCell = row.querySelector('[data-qty-req]');
    const qtyReq = Number(qtyReqCell?.getAttribute('data-qty-req') || qtyReqCell?.textContent || 0);
    inp.value = qtyReq;
  });
}

function ownerApproveResetAll() {
  document.querySelectorAll('#tableBodyOwnerApproveItems [data-approve-qty]').forEach(inp => {
    const prNo = inp.getAttribute('data-approve-qty');
    const pr = cacheOwnerPR.find(p => String(p.pr_no) === String(prNo));
    if (pr) inp.value = pr.qty_requested || 1;
  });
}

async function submitOwnerApprove() {
  if (currentModalItems.length === 0) { alert('Tidak ada PR.'); return; }
  const notes = (document.getElementById('ownerApproveNotes')?.value || '').trim();
  const approver = getCurrentUserName();

  const approvals = [];
  let validationError = '';
  currentModalItems.forEach(prNo => {
    const pr = cacheOwnerPR.find(p => String(p.pr_no) === String(prNo));
    if (!pr) return;
    const inp = document.querySelector(`[data-approve-qty="${CSS.escape(prNo)}"]`);
    const qtyApproved = parseInt(inp?.value) || 0;
    if (qtyApproved <= 0) { validationError = `Qty Approved untuk ${prNo} harus > 0`; return; }
    if (qtyApproved > pr.qty_requested) { validationError = `Qty Approved untuk ${prNo} (${qtyApproved}) > Qty Request (${pr.qty_requested})`; return; }
    approvals.push({ pr, qtyApproved });
  });

  if (validationError) { alert(validationError); return; }
  if (approvals.length === 0) { alert('Tidak ada data valid.'); return; }
  if (!confirm(`Setujui ${approvals.length} PR?`)) return;

  showLoading(true);
  try {
    const nowStr = new Date().toISOString();
    let okCount = 0, failCount = 0;

    for (const { pr, qtyApproved } of approvals) {
      const upd = await _supabase.from('inventory_purchase_request').update({
        status: 'APPROVED',
        qty_approved: qtyApproved,
        approved_by: approver,
        approved_at: nowStr,
        approval_notes: notes || '-',
        updated_date: nowStr
      }).eq('pr_no', pr.pr_no);
      if (upd.error) { failCount++; continue; }

      const history = Array.isArray(pr.revision_history) ? pr.revision_history : [];
      history.push({
        action: 'OWNER_APPROVED', at: nowStr, by: approver,
        notes: notes || '-', qty_approved: qtyApproved, qty_requested: pr.qty_requested
      });
      await _supabase.from('inventory_purchase_request').update({ revision_history: history }).eq('pr_no', pr.pr_no);
      okCount++;
    }

    showMessage(`✅ ${okCount} PR disetujui${failCount > 0 ? `, ${failCount} gagal` : ''}.`, true);
    closeOwnerApproveModal();
    await fetchOwnerPR();
    ownerPrSelected.clear();
    renderOwnerPrTable();
    updateOwnerBadges();
    renderKPI();
  } catch (e) {
    console.error('submitOwnerApprove error:', e);
    alert('Gagal approve: ' + e.message);
  } finally { showLoading(false); }
}

// --- REJECT PR ---
function openOwnerRejectSingle(prNo) { currentModalItems = [prNo]; _openOwnerRejectModal(); }
function openOwnerBulkRejectModal() {
  if (ownerPrSelected.size === 0) { alert('Pilih minimal 1 PR!'); return; }
  currentModalItems = [...ownerPrSelected];
  _openOwnerRejectModal();
}

function _openOwnerRejectModal() {
  const items = currentModalItems
    .map(prNo => cacheOwnerPR.find(p => String(p.pr_no) === String(prNo)))
    .filter(Boolean);
  if (!items.length) { alert('Data PR tidak ditemukan.'); return; }

  const summaryEl = document.getElementById('ownerRejectSummary');
  if (summaryEl) {
    if (items.length === 1) {
      summaryEl.innerHTML = `
        <div><strong>PR No:</strong> ${escapeHtml(items[0].pr_no)}</div>
        <div><strong>Item:</strong> ${escapeHtml(items[0].item_code)} — ${escapeHtml(items[0].item_name || '-')}</div>
        <div><strong>Qty:</strong> ${items[0].qty_requested || 0} ${escapeHtml(items[0].unit || '')}</div>`;
    } else {
      summaryEl.innerHTML = `<div><strong>${items.length} PR</strong> akan ditolak sekaligus.</div>`;
    }
  }
  document.getElementById('ownerRejectReason').value = '';
  document.getElementById('ownerRejectModal').style.display = 'flex';
}

function closeOwnerRejectModal() {
  document.getElementById('ownerRejectModal').style.display = 'none';
  currentModalItems = [];
}

async function submitOwnerReject() {
  if (currentModalItems.length === 0) { alert('Tidak ada PR.'); return; }
  const reason = (document.getElementById('ownerRejectReason')?.value || '').trim();
  if (!reason) { alert('Alasan penolakan wajib diisi!'); return; }
  if (reason.length < 5) { alert('Alasan minimal 5 karakter.'); return; }
  if (!confirm(`Tolak ${currentModalItems.length} PR?\n\nAlasan: ${reason}`)) return;

  const rejector = getCurrentUserName();
  showLoading(true);
  try {
    const nowStr = new Date().toISOString();
    let okCount = 0, failCount = 0;

    for (const prNo of currentModalItems) {
      const pr = cacheOwnerPR.find(p => String(p.pr_no) === String(prNo));
      if (!pr) continue;

      const upd = await _supabase.from('inventory_purchase_request').update({
        status: 'REJECTED',
        rejection_reason: reason,
        rejected_by: rejector,
        rejected_at: nowStr,
        updated_date: nowStr
      }).eq('pr_no', pr.pr_no);
      if (upd.error) { failCount++; continue; }

      const history = Array.isArray(pr.revision_history) ? pr.revision_history : [];
      history.push({ action: 'OWNER_REJECTED', at: nowStr, by: rejector, reason: reason });
      await _supabase.from('inventory_purchase_request').update({ revision_history: history }).eq('pr_no', pr.pr_no);
      okCount++;
    }

    showMessage(`✅ ${okCount} PR ditolak${failCount > 0 ? `, ${failCount} gagal` : ''}.`, true);
    closeOwnerRejectModal();
    await fetchOwnerPR();
    ownerPrSelected.clear();
    renderOwnerPrTable();
    updateOwnerBadges();
    renderKPI();
  } catch (e) {
    console.error('submitOwnerReject error:', e);
    alert('Gagal tolak: ' + e.message);
  } finally { showLoading(false); }
}

// --- REVISI PR ---
function openOwnerRevisiSingle(prNo) { currentModalItems = [prNo]; _openOwnerRevisiModal(); }
function openOwnerBulkRevisiModal() {
  if (ownerPrSelected.size === 0) { alert('Pilih minimal 1 PR!'); return; }
  currentModalItems = [...ownerPrSelected];
  _openOwnerRevisiModal();
}

function _openOwnerRevisiModal() {
  const tbody = document.getElementById('tableBodyOwnerRevisiItems');
  if (!tbody) return;
  const items = currentModalItems
    .map(prNo => cacheOwnerPR.find(p => String(p.pr_no) === String(prNo)))
    .filter(Boolean);
  if (!items.length) { alert('Data PR tidak ditemukan.'); return; }

  let html = '';
  items.forEach(pr => {
    let prioChip;
    if (pr.priority === 'URGENT') prioChip = `<span class="pr-priority-chip pr-priority-urgent">URGENT</span>`;
    else if (pr.priority === 'LOW') prioChip = `<span class="pr-priority-chip pr-priority-low">LOW</span>`;
    else prioChip = `<span class="pr-priority-chip pr-priority-normal">NORMAL</span>`;
    const qtyReq = Number(pr.qty_requested || 1);

    html += `
      <tr data-revisi-pr="${escapeHtml(pr.pr_no)}">
        <td style="font-size:0.7rem;"><strong>${escapeHtml(pr.pr_no)}</strong></td>
        <td><strong style="color:#93C5FD;">${escapeHtml(pr.item_code)}</strong></td>
        <td>${escapeHtml(pr.item_name) || '-'}</td>
        <td style="text-align:center;font-weight:700;color:#FCD34D;" data-qty-req="${qtyReq}">${qtyReq}</td>
        <td><input type="number" min="1" value="${qtyReq}" data-revisi-qty="${escapeHtml(pr.pr_no)}" style="width:100%;padding:6px 8px;text-align:center;font-weight:700;color:#FBBF24;background:#1a1408;" /></td>
        <td>${escapeHtml(pr.unit) || 'PCS'}</td>
        <td>${prioChip}</td>
      </tr>`;
  });
  tbody.innerHTML = html;
  document.getElementById('ownerRevisiNotes').value = '';
  document.getElementById('ownerRevisiModal').style.display = 'flex';
}

function closeOwnerRevisiModal() {
  document.getElementById('ownerRevisiModal').style.display = 'none';
  currentModalItems = [];
}

function ownerRevisiSetAllToHalf() {
  document.querySelectorAll('#tableBodyOwnerRevisiItems [data-revisi-qty]').forEach(inp => {
    const row = inp.closest('tr');
    const qtyReqCell = row.querySelector('[data-qty-req]');
    const qtyReq = Number(qtyReqCell?.getAttribute('data-qty-req') || qtyReqCell?.textContent || 0);
    inp.value = Math.max(1, Math.ceil(qtyReq / 2));
  });
}

function ownerRevisiSetAllToRequested() {
  document.querySelectorAll('#tableBodyOwnerRevisiItems [data-revisi-qty]').forEach(inp => {
    const row = inp.closest('tr');
    const qtyReqCell = row.querySelector('[data-qty-req]');
    const qtyReq = Number(qtyReqCell?.getAttribute('data-qty-req') || qtyReqCell?.textContent || 0);
    inp.value = qtyReq;
  });
}

function ownerRevisiResetAll() { ownerRevisiSetAllToRequested(); }

async function submitOwnerRevisi() {
  if (currentModalItems.length === 0) { alert('Tidak ada PR.'); return; }
  const notes = (document.getElementById('ownerRevisiNotes')?.value || '').trim();
  if (!notes) { alert('Catatan revisi wajib diisi!'); return; }
  if (notes.length < 5) { alert('Catatan revisi minimal 5 karakter.'); return; }

  const reviser = getCurrentUserName();
  const revisions = [];
  let validationError = '';

  currentModalItems.forEach(prNo => {
    const pr = cacheOwnerPR.find(p => String(p.pr_no) === String(prNo));
    if (!pr) return;
    const inp = document.querySelector(`[data-revisi-qty="${CSS.escape(prNo)}"]`);
    const qtyRevisi = parseInt(inp?.value) || 0;
    if (qtyRevisi <= 0) { validationError = `Qty Revisi untuk ${prNo} harus > 0`; return; }
    revisions.push({ pr, qtyRevisi });
  });
  if (validationError) { alert(validationError); return; }
  if (revisions.length === 0) { alert('Tidak ada data valid.'); return; }
  if (!confirm(`Kirim revisi untuk ${revisions.length} PR ke Warehouse?`)) return;

  showLoading(true);
  try {
    const nowStr = new Date().toISOString();
    let okCount = 0, failCount = 0;

    for (const { pr, qtyRevisi } of revisions) {
      const prevCount = Number(pr.revision_count || 0);
      const upd = await _supabase.from('inventory_purchase_request').update({
        status: 'REVISI',
        revision_notes: notes,
        revision_count: prevCount + 1,
        revised_by: reviser,
        revised_at: nowStr,
        updated_date: nowStr
      }).eq('pr_no', pr.pr_no);
      if (upd.error) { failCount++; continue; }

      const history = Array.isArray(pr.revision_history) ? pr.revision_history : [];
      history.push({
        action: 'OWNER_REQUEST_REVISION', at: nowStr, by: reviser,
        notes: notes, revision_no: prevCount + 1,
        qty_requested_before: pr.qty_requested, qty_suggested: qtyRevisi,
        item_code: pr.item_code, pr_no: pr.pr_no
      });
      await _supabase.from('inventory_purchase_request').update({ revision_history: history }).eq('pr_no', pr.pr_no);
      okCount++;
    }

    showMessage(`✅ ${okCount} PR dikirim ke Warehouse untuk revisi${failCount > 0 ? `, ${failCount} gagal` : ''}.`, true);
    closeOwnerRevisiModal();
    await fetchOwnerPR();
    ownerPrSelected.clear();
    renderOwnerPrTable();
    updateOwnerBadges();
    renderKPI();
  } catch (e) {
    console.error('submitOwnerRevisi error:', e);
    alert('Gagal kirim revisi: ' + e.message);
  } finally { showLoading(false); }
}

// --- DETAIL PR (Legacy) ---
function openOwnerPrDetailModal(groupNo) {
  if (!groupNo) { alert('Group No tidak valid.'); return; }
  const items = cacheOwnerPR.filter(pr => String(pr.group_no || '') === String(groupNo));
  if (items.length === 0) { alert('Detail PR tidak ditemukan.'); return; }

  document.getElementById('ownerPrDetailGroupNo').textContent = groupNo;
  const first = items[0];

  let detailHtml = `
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:1rem;">
      <div><span style="color:#94A3B8;font-size:0.7rem;text-transform:uppercase;font-weight:600;">Diajukan Oleh</span><br><strong>${escapeHtml(first.requested_by) || '-'}</strong></div>
      <div><span style="color:#94A3B8;font-size:0.7rem;text-transform:uppercase;font-weight:600;">Tanggal Ajuan</span><br><strong>${formatDate(first.requested_at)}</strong></div>
      <div><span style="color:#94A3B8;font-size:0.7rem;text-transform:uppercase;font-weight:600;">Total Item</span><br><strong style="color:#6EE7B7;">${items.length}</strong></div>
      <div><span style="color:#94A3B8;font-size:0.7rem;text-transform:uppercase;font-weight:600;">Total Revisi</span><br><strong style="color:#FBBF24;">${Number(first.revision_count || 0)}×</strong></div>
    </div>`;

  let rowsHtml = '';
  items.forEach(pr => {
    const status = String(pr.status || '').toUpperCase();
    let statusChip;
    switch (status) {
      case 'SUBMITTED':        statusChip = `<span class="pr-status-chip pr-status-SUBMITTED">⏳ MENUNGGU</span>`; break;
      case 'APPROVED':         statusChip = `<span class="pr-status-chip pr-status-APPROVED">✅ APPROVED</span>`; break;
      case 'REJECTED':         statusChip = `<span class="pr-status-chip pr-status-REJECTED">❌ REJECTED</span>`; break;
      case 'REVISI':           statusChip = `<span class="pr-status-chip pr-status-REVISI">🔄 REVISI</span>`; break;
      case 'ORDERED':          statusChip = `<span class="pr-status-chip pr-status-ORDERED">🛒 ORDERED</span>`; break;
      case 'PARTIAL_RECEIVED': statusChip = `<span class="pr-status-chip pr-status-PARTIAL_RECEIVED">📦 PARTIAL</span>`; break;
      case 'RECEIVED':         statusChip = `<span class="pr-status-chip pr-status-RECEIVED">📦 DITERIMA</span>`; break;
      case 'CANCELLED':        statusChip = `<span class="pr-status-chip pr-status-CANCELLED">🚫 BATAL</span>`; break;
      default:                 statusChip = `<span class="badge-preview">${escapeHtml(status)}</span>`;
    }
    let prioChip;
    if (pr.priority === 'URGENT') prioChip = `<span class="pr-priority-chip pr-priority-urgent">URGENT</span>`;
    else if (pr.priority === 'LOW') prioChip = `<span class="pr-priority-chip pr-priority-low">LOW</span>`;
    else prioChip = `<span class="pr-priority-chip pr-priority-normal">NORMAL</span>`;

    rowsHtml += `
      <tr>
        <td style="font-size:0.68rem;"><strong>${escapeHtml(pr.pr_no)}</strong></td>
        <td><strong style="color:#93C5FD;">${escapeHtml(pr.item_code)}</strong></td>
        <td>${escapeHtml(pr.item_name) || '-'}</td>
        <td style="text-align:center;font-weight:700;color:#FCD34D;">${pr.qty_requested || 0}</td>
        <td style="text-align:center;color:#6EE7B7;font-weight:700;">${pr.qty_approved || '—'}</td>
        <td>${prioChip}</td>
        <td>${statusChip}</td>
      </tr>`;
  });

  detailHtml += `
    <div style="font-size:0.8rem;font-weight:700;color:#C4B5FD;margin-bottom:0.5rem;"><i class="fas fa-list-check"></i> Rincian Item</div>
    <div class="service-table-container" style="max-height:240px;">
      <table class="service-table">
        <thead><tr>
          <th>PR NO</th><th>ITEM CODE</th><th>ITEM NAME</th>
          <th style="text-align:center;">QTY REQ</th><th style="text-align:center;">QTY APP</th>
          <th>PRIORITY</th><th>STATUS</th>
        </tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>`;

  if (first.notes && first.notes !== '-') {
    detailHtml += `<div style="margin-top:1rem;padding:10px 14px;background:rgba(139,92,246,0.08);border:1px solid rgba(139,92,246,0.3);border-radius:10px;font-size:0.8rem;">
      <strong style="color:#C4B5FD;">📝 Catatan Warehouse:</strong> ${escapeHtml(first.notes)}
    </div>`;
  }

  const history = Array.isArray(first.revision_history) ? first.revision_history : [];
  if (history.length > 0) {
    detailHtml += `<div style="font-size:0.8rem;font-weight:700;color:#C4B5FD;margin-top:1.2rem;margin-bottom:0.5rem;">
      <i class="fas fa-history"></i> Timeline Keputusan
    </div><div class="rev-timeline">`;
    const sortedHistory = [...history].reverse();
    sortedHistory.forEach(h => {
      let actionLabel = '📌 ' + (h.action || 'Action');
      let actionColor = '#A78BFA';
      if (h.action === 'OWNER_APPROVED') { actionLabel = '✅ Disetujui Owner'; actionColor = '#6EE7B7'; }
      else if (h.action === 'OWNER_REJECTED') { actionLabel = '❌ Ditolak Owner'; actionColor = '#FCA5A5'; }
      else if (h.action === 'OWNER_REQUEST_REVISION') { actionLabel = `🔄 Revisi #${h.revision_no || '?'}`; actionColor = '#FBBF24'; }
      else if (h.action === 'WAREHOUSE_REVISED') { actionLabel = '📝 Direvisi Warehouse'; actionColor = '#93C5FD'; }

      let desc = '';
      if (h.action === 'OWNER_APPROVED') desc = `Qty disetujui: <strong>${h.qty_approved}</strong> (dari ${h.qty_requested})`;
      else if (h.action === 'OWNER_REJECTED') desc = `Alasan: ${escapeHtml(h.reason || '-')}`;
      else if (h.action === 'OWNER_REQUEST_REVISION') desc = `Saran qty: <strong>${h.qty_suggested}</strong> (dari ${h.qty_requested_before})`;
      else if (h.action === 'WAREHOUSE_REVISED') desc = `Qty baru: <strong>${h.qty_new || '-'}</strong>`;
      if (h.notes && h.notes !== '-') desc += `<br><em style="color:#94A3B8;">"${escapeHtml(h.notes)}"</em>`;

      detailHtml += `<div class="rev-timeline-item">
        <div class="rev-time">${formatTimeOnly(h.at)}</div>
        <div class="rev-title" style="color:${actionColor};">${actionLabel}</div>
        <div class="rev-desc">${desc}<br><small style="color:#64748B;">oleh: ${escapeHtml(h.by || '-')}</small></div>
      </div>`;
    });
    detailHtml += `</div>`;
  }

  document.getElementById('ownerPrDetailBody').innerHTML = detailHtml;
  document.getElementById('ownerPrDetailModal').style.display = 'flex';
}

function closeOwnerPrDetailModal() {
  document.getElementById('ownerPrDetailModal').style.display = 'none';
}

// ================================================================
// TAB — DASHBOARD KPI
// ================================================================
function renderKPI() {
  const poWaiting  = cacheOwnerPO.filter(p => (p.approval_status || 'DRAFT') === 'PENDING_OWNER').length;
  const poApproved = cacheOwnerPO.filter(p => p.approval_status === 'APPROVED').length;
  const poRejected = cacheOwnerPO.filter(p => p.approval_status === 'REJECTED').length;
  const poOrdered  = cacheOwnerPO.filter(p => p.vendor_order_status === 'ORDERED').length;

  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('kpiPoWaiting',  poWaiting);
  setTxt('kpiPoApproved', poApproved);
  setTxt('kpiPoRejected', poRejected);
  setTxt('kpiPoOrdered',  poOrdered);

  const totalPr = cacheOwnerPR.length;
  const pending = cacheOwnerPR.filter(p => String(p.status || '').toUpperCase() === 'SUBMITTED').length;
  const approved = cacheOwnerPR.filter(p => String(p.status || '').toUpperCase() === 'APPROVED').length;
  const rejected = cacheOwnerPR.filter(p => String(p.status || '').toUpperCase() === 'REJECTED').length;
  const ordered = cacheOwnerPR.filter(p => ['ORDERED', 'PARTIAL_RECEIVED'].includes(String(p.status || '').toUpperCase())).length;

  const decided = approved + rejected;
  const approvalRate = decided > 0 ? Math.round((approved / decided) * 100) : 0;

  setTxt('kpiTotalPr', totalPr);
  setTxt('kpiPendingPr', pending);
  setTxt('kpiApprovalRate', approvalRate + '%');
  setTxt('kpiTotalNilai', formatRupiah(0));
  setTxt('kpiOrderedPr', ordered);

  const stockWarning = cacheOwnerStok.filter(s => String(s.stock_status || '').toLowerCase().includes('warning')).length;
  const stockHabis   = cacheOwnerStok.filter(s => String(s.stock_status || '').toLowerCase().includes('habis')).length;

  setTxt('kpiStockWarning', stockWarning);
  setTxt('kpiStockHabis', stockHabis);
  setTxt('kpiTotalItems', cacheOwnerStok.length);

  renderKpiTop5Chart();
  renderKpiStatusSummary();
  renderKpiManufSummary();
}

function renderKpiTop5Chart() {
  const container = document.getElementById('kpiBarsChart');
  if (!container) return;

  const items = cacheOwnerStok
    .map(s => {
      const curr = Number(s.current_stock || 0);
      const min = Number(s.min_stock || 5);
      const deficit = Math.max(0, min - curr);
      return { ...s, deficit };
    })
    .filter(s => s.deficit > 0)
    .sort((a, b) => b.deficit - a.deficit)
    .slice(0, 5);

  if (items.length === 0) {
    container.innerHTML = `<div style="width:100%;text-align:center;color:#64748B;font-size:0.85rem;padding:3rem 0;">
      <i class="fas fa-check-circle" style="font-size:2rem;color:#10B981;display:block;margin-bottom:0.5rem;"></i>
      Semua item dalam kondisi aman 🎉
    </div>`;
    return;
  }

  const maxDeficit = Math.max(...items.map(i => i.deficit));
  let html = '';
  items.forEach(it => {
    const pct = maxDeficit > 0 ? Math.round((it.deficit / maxDeficit) * 100) : 0;
    const codeShort = String(it.item_code || '').slice(0, 14);
    html += `<div class="kpi-bar">
      <div class="val">${it.deficit}</div>
      <div class="bar" style="height:${Math.max(pct, 4)}%;"></div>
      <div class="lbl">${escapeHtml(codeShort)}</div>
    </div>`;
  });
  container.innerHTML = html;
}

function renderKpiStatusSummary() {
  const tbody = document.getElementById('tableBodyKpiStatusSummary');
  if (!tbody) return;

  const statuses = ['SUBMITTED', 'APPROVED', 'REJECTED', 'REVISI', 'ORDERED', 'PARTIAL_RECEIVED', 'RECEIVED', 'CANCELLED'];
  const total = cacheOwnerPR.length || 1;

  let html = '';
  statuses.forEach(st => {
    const list = cacheOwnerPR.filter(p => String(p.status || '').toUpperCase() === st);
    if (list.length === 0) return;

    const totalQtyReq = list.reduce((sum, p) => sum + (Number(p.qty_requested) || 0), 0);
    const totalQtyApp = list.reduce((sum, p) => sum + (Number(p.qty_approved) || 0), 0);
    const pct = Math.round((list.length / total) * 100);

    let chip;
    switch (st) {
      case 'SUBMITTED': chip = `<span class="pr-status-chip pr-status-SUBMITTED">⏳ MENUNGGU</span>`; break;
      case 'APPROVED': chip = `<span class="pr-status-chip pr-status-APPROVED">✅ APPROVED</span>`; break;
      case 'REJECTED': chip = `<span class="pr-status-chip pr-status-REJECTED">❌ REJECTED</span>`; break;
      case 'REVISI': chip = `<span class="pr-status-chip pr-status-REVISI">🔄 REVISI</span>`; break;
      case 'ORDERED': chip = `<span class="pr-status-chip pr-status-ORDERED">🛒 ORDERED</span>`; break;
      case 'PARTIAL_RECEIVED': chip = `<span class="pr-status-chip pr-status-PARTIAL_RECEIVED">📦 PARTIAL</span>`; break;
      case 'RECEIVED': chip = `<span class="pr-status-chip pr-status-RECEIVED">📦 DITERIMA</span>`; break;
      case 'CANCELLED': chip = `<span class="pr-status-chip pr-status-CANCELLED">🚫 BATAL</span>`; break;
      default: chip = `<span class="badge-preview">${escapeHtml(st)}</span>`;
    }

    html += `<tr>
      <td>${chip}</td>
      <td style="text-align:center;font-weight:700;color:#C4B5FD;">${list.length}</td>
      <td style="text-align:center;color:#FCD34D;">${totalQtyReq}</td>
      <td style="text-align:center;color:#6EE7B7;">${totalQtyApp || '—'}</td>
      <td style="text-align:center;">${pct}%</td>
    </tr>`;
  });

  tbody.innerHTML = html || `<tr><td colspan="5" class="text-center text-muted">Belum ada data.</td></tr>`;
}

function renderKpiManufSummary() {
  const tbody = document.getElementById('tableBodyKpiManufSummary');
  if (!tbody) return;

  const mapManuf = {};
  cacheOwnerStok.forEach(s => {
    const m = s.manufacturer_name || '-';
    if (!mapManuf[m]) mapManuf[m] = { total: 0, warning: 0, habis: 0 };
    mapManuf[m].total++;
    const st = String(s.stock_status || '').toLowerCase();
    if (st.includes('habis')) mapManuf[m].habis++;
    else if (st.includes('warning')) mapManuf[m].warning++;
  });

  const arr = Object.keys(mapManuf).map(m => ({ manuf: m, ...mapManuf[m] }))
    .sort((a, b) => (b.warning + b.habis) - (a.warning + a.habis));

  if (arr.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" class="text-center text-muted">Belum ada data.</td></tr>`;
    return;
  }

  let html = '';
  arr.forEach(it => {
    const pct = it.total > 0 ? Math.round((it.warning / it.total) * 100) : 0;
    html += `<tr>
      <td><strong>${escapeHtml(it.manuf)}</strong></td>
      <td style="text-align:center;">${it.total}</td>
      <td style="text-align:center;color:#F59E0B;font-weight:700;">${it.warning}</td>
      <td style="text-align:center;color:#EF4444;font-weight:700;">${it.habis}</td>
      <td style="text-align:center;">${pct}%</td>
    </tr>`;
  });
  tbody.innerHTML = html;
}

// ================================================================
// TAB — STOK GUDANG (READ-ONLY)
// ================================================================
async function loadOwnerStok() {
  showLoading(true);
  try {
    await fetchOwnerStok();
    populateOwnerStokFilterManuf();
    populateOwnerStokFilterCategory();
    renderOwnerStokTable();
  } catch (e) {
    console.error('loadOwnerStok error:', e);
  } finally { showLoading(false); }
}

function renderOwnerStokTable() {
  const tbody = document.getElementById('tableBodyOwnerStok');
  if (!tbody) return;

  const manufFilter  = document.getElementById('ownerStokFilterManuf')?.value || '';
  const catFilter    = document.getElementById('ownerStokFilterCategory')?.value || '';
  const statusFilter = document.getElementById('ownerStokFilterStatus')?.value || '';
  const search       = (document.getElementById('ownerStokSearchInput')?.value || '').trim().toUpperCase();

  let list = cacheOwnerStok.slice();
  if (manufFilter) list = list.filter(s => String(s.manufacturer_name || '') === manufFilter);
  if (catFilter)   list = list.filter(s => String(s.category || '') === catFilter);
  if (statusFilter) {
    const sLower = statusFilter.toLowerCase();
    list = list.filter(s => {
      const st = String(s.stock_status || '').toLowerCase();
      if (sLower === 'aman') return !st.includes('warning') && !st.includes('habis');
      if (sLower === 'warning') return st.includes('warning');
      if (sLower === 'habis') return st.includes('habis');
      return true;
    });
  }
  if (search) {
    list = list.filter(s =>
      String(s.item_code || '').toUpperCase().includes(search) ||
      String(s.item_name || '').toUpperCase().includes(search));
  }

  const cntTotal   = list.length;
  const cntAman    = list.filter(s => { const st = String(s.stock_status || '').toLowerCase(); return !st.includes('warning') && !st.includes('habis'); }).length;
  const cntWarning = list.filter(s => String(s.stock_status || '').toLowerCase().includes('warning')).length;
  const cntHabis   = list.filter(s => String(s.stock_status || '').toLowerCase().includes('habis')).length;

  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('stokTotalItems', cntTotal);
  setTxt('stokAman', cntAman);
  setTxt('stokWarning', cntWarning);
  setTxt('stokHabis', cntHabis);

  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="15" class="text-center text-muted">Tidak ada item sesuai filter.</td></tr>`;
    return;
  }

  let html = '';
  list.forEach(row => {
    const curr = Number(row.current_stock || 0);
    const min  = Number(row.min_stock || 5);
    const isHabis = curr <= 0;
    const isWarning = !isHabis && curr <= min;

    let statusBadge;
    if (isHabis) statusBadge = `<span style="color:#EF4444;font-weight:700;">🔴 HABIS</span>`;
    else if (isWarning) statusBadge = `<span style="color:#F59E0B;font-weight:700;">🟡 WARNING</span>`;
    else statusBadge = `<span style="color:#10B981;font-weight:600;">✅ AMAN</span>`;

    const isL1 = String(row.category || '').toUpperCase() === 'BAHAN BAKU';
    const demoCell = isL1 ? `<strong style="color:#A855F7;">${row.demo_qty || 0}</strong>` : `<span style="color:#475569;">—</span>`;
    const fgCell   = isL1 ? `<strong style="color:#10B981;">${row.fg_qty || 0}</strong>`   : `<span style="color:#475569;">—</span>`;
    const rawCell  = isL1 ? `<strong style="color:#FCD34D;">${row.raw_qty || 0}</strong>`  : `<span style="color:#475569;">—</span>`;

    html += `<tr>
      <td><strong>${escapeHtml(row.item_code)}</strong></td>
      <td>${escapeHtml(row.item_name) || '-'}</td>
      <td>${escapeHtml(row.manufacturer_name) || '-'}</td>
      <td>${escapeHtml(row.category) || '-'}</td>
      <td>${escapeHtml(row.list_category) || '-'}</td>
      <td>${escapeHtml(row.unit) || 'PCS'}</td>
      <td style="color:#10B981;">${row.total_in || 0}</td>
      <td style="color:#EF4444;">${row.total_out || 0}</td>
      <td style="font-weight:bold;font-size:0.85rem;color:${isHabis ? '#EF4444' : (isWarning ? '#F59E0B' : '#10B981')};">${curr}</td>
      <td>${demoCell}</td>
      <td>${fgCell}</td>
      <td>${rawCell}</td>
      <td>${min}</td>
      <td>${statusBadge}</td>
      <td style="font-size:0.7rem;color:#94A3B8;">${formatDate(row.last_updated)}</td>
    </tr>`;
  });
  tbody.innerHTML = html;
}

// ================================================================
// DEBUG — expose cache
// ================================================================
window.debugOwner = {
  getCachePO:    () => cacheOwnerPO,
  getCachePR:    () => cacheOwnerPR,
  getCurrentPOs: () => currentApprovalPOs,
  refresh:       () => loadAllOwnerData()
};

// ================================================================
// EXPOSE TO WINDOW
// ================================================================
Object.assign(window, {
  loadAllOwnerData, loadOwnerPR: loadAllOwnerData, loadOwnerStok, loadOwnerPO: loadAllOwnerData,
  renderKPI,

  switchOwnerPoSub, renderOwnerPOTable,
  switchOwnerPrSub, renderOwnerPrTable,

  onOwnerPoCheckboxChange, ownerPoToggleSelectAll, ownerPoSelectAllVisible,
  ownerPoClearSelection, updateOwnerPoSelectedCount,

  onOwnerPrCheckboxChange, ownerPrToggleSelectAll, ownerPrSelectAllVisible,
  ownerPrClearSelection, updateOwnerPrSelectedCount,

  openOwnerPOApproveSingle, openOwnerPOApproveModal, closeOwnerPOApproveModal,
  ownerPOApproveSetAllToRequested, ownerPOApproveResetAll, submitOwnerPOApprove,
  onOwnerPOApproveQtyChange,

  openOwnerPORejectSingle, openOwnerPORejectModal, closeOwnerPORejectModal, submitOwnerPOReject,

  viewOwnerPODetail, closeOwnerPODetailModal,

  openOwnerApproveSingle, openOwnerBulkApproveModal, closeOwnerApproveModal,
  ownerApproveSetAllToRequested, ownerApproveResetAll, submitOwnerApprove,
  openOwnerRejectSingle, openOwnerBulkRejectModal, closeOwnerRejectModal, submitOwnerReject,
  openOwnerRevisiSingle, openOwnerBulkRevisiModal, closeOwnerRevisiModal,
  ownerRevisiSetAllToHalf, ownerRevisiSetAllToRequested, ownerRevisiResetAll, submitOwnerRevisi,
  openOwnerPrDetailModal, closeOwnerPrDetailModal,

  renderOwnerStokTable
});