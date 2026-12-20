// ================================================================
// NAB ERP SYSTEM v5.3 — Survey TKDN Internal + Master Vendor Lokal
// + Gating antar tahap (anti-bypass)
// + Product Pipeline (master monitor multi-proyek)
// + PIC R&D (bedakan dengan PIC Product)
// + Detail BOM Lokal (part, vendor, harga, kontribusi TKDN)
// + Survey TKDN Layer 1 & Layer 2 dengan history attempt
// + Gate Tahap 8 terkunci sampai semua survey Passed
// ================================================================

const SUPABASE_URL = 'https://vwhqesnfmbkstivudyne.supabase.co';
const SUPABASE_KEY = 'sb_publishable_bt6cOCXJPNB0tzdIM9V9PQ_1S2VospR';
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const APP = {
  projectRequests: [], products: [], vendorSourcing: [], approvedVendors: [],
  dualBOM: [], labTests: [], riskDossiers: [], nieRegistrations: [],
  assemblyLines: [], postMarket: [], productTimeline: [],
  projectRequirements: [], vendorSpecs: [], analysisResults: [],
  prototypeCAD: [], cpbakbCertifications: [],
  localVendors: [], tkdnSurveys: [],
  selectedProductId: null, searchQuery: '',
  pipelineFilterStage: 'ALL', pipelineFilterPic: 'ALL'
};

let selectedCPBScenario = 'missing';
let selectedCPBTrial = 'yes';

const BENCHMARK_SLA = {
  'Kelas I':   { minSLA: 90,  typical: 120, maxSLA: 150 },
  'Kelas IIa': { minSLA: 130, typical: 175, maxSLA: 220 },
  'Kelas IIb': { minSLA: 170, typical: 225, maxSLA: 280 },
  'Kelas III': { minSLA: 210, typical: 280, maxSLA: 360 }
};

const PHASES_MASTER = [
  { order: 0, name: 'Tahap 0: Sourcing Vendor Impor & Analisis AI', typicalRatio: 0.10 },
  { order: 1, name: 'Tahap 1: Prototipe, CAD Drawing & Design Freeze', typicalRatio: 0.10 },
  { order: 2, name: 'Tahap 2: Uji Lab BPFK/LUK (IEC 60601)', typicalRatio: 0.18 },
  { order: 3, name: 'Tahap 3: Risk Management (ISO 14971) & Technical Dossier', typicalRatio: 0.10 },
  { order: 4, name: 'Tahap 4: Sertifikasi Pabrikan CPBAKB Kemenkes', typicalRatio: 0.14 },
  { order: 5, name: 'Tahap 5: Registrasi NIE Kemenkes (e-Regalkes)', typicalRatio: 0.15 },
  { order: 6, name: 'Tahap 6: Assembly Line PMB & Finalisasi Dual BOM', typicalRatio: 0.10 },
  { order: 7, name: 'Tahap 7: Survey TKDN Internal (Layer 1 & 2)', typicalRatio: 0.08 },
  { order: 8, name: 'Tahap 8: Post-Market Surveillance & Handover', typicalRatio: 0.05 }
];

const STAGE_TO_VIEW = {
  0: 'sourcing-vendor',
  1: 'prototype-cad',
  2: 'testing-lab',
  3: 'dossier-risk',
  4: 'cpbakb-cert',
  5: 'nie-kemenkes',
  6: 'assembly-pmb',
  7: 'tkdn-survey',
  8: 'handover-project'
};

const STAGE_LABELS = {
  0: 'Tahap 0: Sourcing Vendor Impor',
  1: 'Tahap 1: Prototipe & CAD Drawing',
  2: 'Tahap 2: Uji Lab BPFK/LUK',
  3: 'Tahap 3: Risk & Dossier ISO 14971',
  4: 'Tahap 4: Sertifikasi CPBAKB Kemenkes',
  5: 'Tahap 5: Registrasi NIE Kemenkes',
  6: 'Tahap 6: Assembly Line PMB',
  7: 'Tahap 7: Survey TKDN Internal',
  8: 'Tahap 8: Post-Market & Handover'
};

const MAX_STAGE = 8;

let uploadedSpecFileName = '';

// ================================================================
// UTILS
// ================================================================
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function fmtIDR(v) {
  return new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(v||0);
}
function todayStr() { return new Date().toISOString().split('T')[0]; }

function formatNumber(n) {
  if (n === null || n === undefined || n === '') return '';
  const num = String(n).replace(/\D/g, '');
  if (!num) return '';
  return num.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
function parseFormattedNumber(str) {
  if (!str) return 0;
  return parseInt(String(str).replace(/\./g, '')) || 0;
}
function handleNumberInput(e) {
  const raw = e.target.value;
  const formatted = formatNumber(raw);
  e.target.value = formatted;
  e.target.dataset.rawValue = formatted.replace(/\./g, '');
}

function statusBadge(s) {
  const map = {
    'REALISTIS':'pass','Disetujui':'pass','Approved Gate 1':'pass','Verified':'pass','Recommended':'pass',
    'Approved':'pass','Pass':'pass','Passed':'pass','Closed':'pass','Done':'pass','MATCH':'pass','LOLOS':'pass',
    'Certified':'pass','Selesai':'pass',
    'BERISIKO (OVER-OPTIMISTIS)':'fail','Ditolak':'fail','TIDAK EFISIEN':'fail','Fail':'fail','Failed':'fail','Rejected':'fail',
    'MISMATCH':'fail','CRITICAL':'fail','TIDAK LOLOS':'fail',
    'Pending':'pending','Pending Gate 1':'pending','Draft':'pending','In Progress':'pending','Open':'pending',
    'Menunggu':'pending','PARTIAL':'pending','Submitted':'pending','Onsite Audit':'pending','CAPA':'pending',
    'Scheduled':'pending','Rescheduled':'pending',
    'Alternative':'conditional','Partial':'conditional','Planning':'conditional','CONDITIONAL':'conditional',
    'Cancelled':'unknown',
    'NOT_OFFERED':'unknown','IGNORE':'unknown','PENDING':'unknown'
  };
  const cls = map[s] || 'unknown';
  return `<span class="status-badge ${cls}"><span class="dot"></span>${esc(s||'-')}</span>`;
}

function classifBadge(c) {
  const map = {
    'LOLOS': { cls: 'classif-lolos', icon: '✅' },
    'TIDAK LOLOS': { cls: 'classif-tidak', icon: '❌' },
    'CONDITIONAL': { cls: 'classif-conditional', icon: '⚠️' },
    'PENDING': { cls: 'classif-pending', icon: '⏳' }
  };
  const x = map[c] || map['PENDING'];
  return `<span class="status-badge ${x.cls}" style="border-radius:20px;padding:3px 12px;font-size:11px;font-weight:600;text-transform:uppercase;"><span class="dot" style="background:currentColor;"></span>${x.icon} ${esc(c)}</span>`;
}

function cpbakbBadge(status) {
  const map = {
    'Pre-Audit':  'pre-audit',
    'Submitted':  'submitted',
    'Onsite Audit':'onsite',
    'CAPA':       'capa',
    'Certified':  'certified'
  };
  const cls = map[status] || 'pre-audit';
  const icons = {
    'Pre-Audit': '📝', 'Submitted': '📤', 'Onsite Audit': '🔍',
    'CAPA': '🛠️', 'Certified': '📜'
  };
  return `<span class="cpbakb-badge ${cls}">${icons[status]||'📝'} ${esc(status||'Pre-Audit')}</span>`;
}

function tkdnLevelBadge(level) {
  if (level === 'L1_DONE') return `<span class="tkdn-level-badge l1"><i class="fas fa-industry"></i> L1 DONE</span>`;
  if (level === 'L2_DONE') return `<span class="tkdn-level-badge l2"><i class="fas fa-link"></i> L2 DONE</span>`;
  return `<span class="tkdn-level-badge pending">⏳ PENDING</span>`;
}

function riskClassBadge(rc) {
  const map = {
    'Kelas I': 'k1', 'Kelas IIa': 'k2a', 'Kelas IIb': 'k2b', 'Kelas III': 'k3'
  };
  const cls = map[rc] || 'k2a';
  return `<span class="risk-class-badge ${cls}">${esc(rc||'Kelas IIa')}</span>`;
}

// ================================================================
// v5.2/v5.3 — PIPELINE HELPERS
// ================================================================
function getStageShortInfo(stageNum) {
  const map = {
    0: { label: 'Cari Vendor',        color: 'var(--accent-orange)', icon: 'fa-magnifying-glass' },
    1: { label: 'Prototype & CAD',    color: 'var(--accent-orange)', icon: 'fa-drafting-compass' },
    2: { label: 'Uji Lab BPFK',       color: 'var(--accent-cyan)',   icon: 'fa-vial-virus' },
    3: { label: 'Risk & Dossier',     color: 'var(--accent-cyan)',   icon: 'fa-shield-halved' },
    4: { label: 'Sertifikasi CPBAKB', color: 'var(--accent-blue)',   icon: 'fa-industry' },
    5: { label: 'Registrasi NIE',     color: 'var(--accent-blue)',   icon: 'fa-certificate' },
    6: { label: 'Assembly PMB',       color: 'var(--accent-purple)', icon: 'fa-gears' },
    7: { label: 'Survey TKDN',        color: 'var(--accent-purple)', icon: 'fa-clipboard-question' },
    8: { label: 'Surveillance',       color: 'var(--accent-green)',  icon: 'fa-handshake-angle' }
  };
  return map[stageNum] || map[0];
}

function getRiskInfo(riskClass) {
  const map = {
    'Kelas I':   { label: 'Rendah', color: '#34d399' },
    'Kelas IIa': { label: 'Sedang', color: '#fbbf24' },
    'Kelas IIb': { label: 'Tinggi', color: '#f87171' },
    'Kelas III': { label: 'Tinggi', color: '#f87171' }
  };
  return map[riskClass] || { label: 'Sedang', color: '#fbbf24' };
}

function renderStagePill(stageNum) {
  const info = getStageShortInfo(stageNum);
  return `
    <span class="stage-pill" style="background:${info.color}22;color:${info.color};border:1px solid ${info.color}55;">
      <i class="fas ${info.icon}" style="font-size:10px;"></i>
      ${esc(info.label)}
    </span>`;
}

function renderProgressBar(pct) {
  const p = Math.max(0, Math.min(100, Math.round(pct)));
  const barColor = p >= 70 ? 'var(--accent-green)' : p >= 30 ? 'var(--accent-yellow)' : 'var(--accent-red)';
  return `
    <div class="progress-bar-mini">
      <div class="bar">
        <div style="width:${p}%;background:${barColor};"></div>
      </div>
      <span class="pct">${p}%</span>
    </div>`;
}

function renderRiskDot(riskClass) {
  const info = getRiskInfo(riskClass);
  return `
    <span class="risk-indicator">
      <span class="risk-dot" style="background:${info.color};box-shadow:0 0 6px ${info.color}88;"></span>
      <span class="risk-label">${esc(info.label)}</span>
    </span>`;
}

// v5.3 — PIC R&D (ungu) vs PIC Product (oranye) terpisah
function renderPICCell(product, req) {
  const rndName = product.rnd_pic || '—';
  const rndRole = product.rnd_pic_role || 'PIC R&D';
  const prodName = product.product_pic || req?.requester_name || '—';
  const prodRole = product.product_pic_role || (req?.requester_type ? 'PIC ' + req.requester_type : 'PIC PJT');

  return `
    <div style="display:flex;flex-direction:column;gap:6px;">
      <div class="pic-cell" title="PIC R&D">
        <span class="pic-avatar" style="background:linear-gradient(135deg,#a78bfa,#3b82f6);">${esc(rndName.charAt(0).toUpperCase())}</span>
        <div class="pic-info">
          <span class="pic-name">${esc(rndName)}</span>
          <span class="pic-role">🔬 ${esc(rndRole)}</span>
        </div>
      </div>
      ${prodName !== '—' ? `
      <div class="pic-cell" title="PIC Product" style="opacity:0.8;">
        <span class="pic-avatar" style="background:linear-gradient(135deg,#fb923c,#fbbf24);">${esc(prodName.charAt(0).toUpperCase())}</span>
        <div class="pic-info">
          <span class="pic-name">${esc(prodName)}</span>
          <span class="pic-role">📦 ${esc(prodRole)}</span>
        </div>
      </div>` : ''}
    </div>`;
}

// ================================================================
// v5.3 — TKDN HELPERS
// ================================================================
function calcBOMTotals(productId) {
  const items = APP.dualBOM.filter(b => b.product_id === productId);
  const localItems = items.filter(b => b.origin === 'LOCAL');
  const importItems = items.filter(b => b.origin === 'IMPORT');

  const itemCost = (b) => {
    const qty = +(b.qty || 1);
    const unit = +(b.unit_cost || b.price || 0);
    return qty * unit;
  };

  const totalLocal = localItems.reduce((s, i) => s + itemCost(i), 0);
  const totalImport = importItems.reduce((s, i) => s + itemCost(i), 0);
  const totalCost = totalLocal + totalImport;
  const tkdn = totalCost > 0 ? (totalLocal / totalCost) * 100 : 0;

  return { localItems, importItems, totalLocal, totalImport, totalCost, tkdn, itemCost };
}

function getLocalVendorsInBOM(productId) {
  const names = new Set();
  APP.dualBOM
    .filter(b => b.product_id === productId && b.origin === 'LOCAL' && b.local_vendor_name)
    .forEach(b => names.add(b.local_vendor_name));
  return Array.from(names);
}

function getLatestSurvey(productId, layer, targetName) {
  return APP.tkdnSurveys
    .filter(s => s.product_id === productId && s.layer === layer
                 && (layer === 1 || s.target_name === targetName))
    .sort((a,b) => new Date(b.created_at) - new Date(a.created_at))[0] || null;
}

function getSurveyHistory(productId, layer, targetName) {
  return APP.tkdnSurveys
    .filter(s => s.product_id === productId && s.layer === layer
                 && (layer === 1 || s.target_name === targetName))
    .sort((a,b) => new Date(b.created_at) - new Date(a.created_at));
}

function isTKDNSurveyGatePassed(productId) {
  const l1 = getLatestSurvey(productId, 1);
  const l1Passed = l1?.status === 'Passed';

  const vendors = getLocalVendorsInBOM(productId);
  const allL2Passed = vendors.length > 0 && vendors.every(v => {
    const latest = getLatestSurvey(productId, 2, v);
    return latest?.status === 'Passed';
  });

  return { l1Passed, allL2Passed, vendors, gateOpen: l1Passed && allL2Passed };
}

// ================================================================
// UI HELPERS
// ================================================================
function toast(msg, type='info') {
  const icons = { success:'fa-check-circle', error:'fa-exclamation-circle', info:'fa-info-circle', warning:'fa-exclamation-triangle' };
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<i class="fas ${icons[type]||icons.info}"></i><span class="toast-msg">${esc(msg)}</span>`;
  document.getElementById('toastContainer').appendChild(el);
  setTimeout(() => { el.style.opacity='0'; setTimeout(()=>el.remove(),300); }, 4000);
}
function openModal(title, html, opts={}) {
  const modal = document.getElementById('modalContent');
  if (modal) modal.classList.toggle('modal-wide', !!opts.wide);
  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalBody').innerHTML = html;
  document.getElementById('modalOverlay').classList.add('open');
}
function closeModal() {
  document.getElementById('modalOverlay').classList.remove('open');
  const modal = document.getElementById('modalContent');
  if (modal) modal.classList.remove('modal-wide');
  uploadedSpecFileName = '';
  window._tempRequirements = [];
  window._tempVendorSpecs = [];
  window._reuploadFile = null;
}
function showLoading(show=true, text='Memuat data dari Supabase...') {
  const overlay = document.getElementById('loadingOverlay');
  const txt = document.getElementById('loadingText');
  if (txt) txt.textContent = text;
  overlay.classList.toggle('open', show);
}
function emptyState(msg, icon='fa-inbox') {
  return `<div class="empty-state"><i class="fas ${icon}"></i>${esc(msg)}</div>`;
}
function handleSpecFileUpload(e) {
  const f = e.target.files[0];
  if (f) {
    uploadedSpecFileName = f.name;
    document.getElementById('uploadStatusText').innerHTML =
      `<span style="color:var(--accent-green);font-weight:600;"><i class="fas fa-file-check"></i> ${esc(f.name)} (${(f.size/1024).toFixed(0)} KB)</span>`;
  }
}
function handleSearch(v) {
  APP.searchQuery = v.toLowerCase().trim();
  navigate(currentView, false);
}
function refreshData() { toast('Memuat ulang dari Supabase...','info'); navigate(currentView, true); }

function vendorExists(vendorId) {
  return APP.vendorSourcing.some(v => v.id === vendorId);
}
function getActiveCriticalVendors() {
  return (APP.analysisResults || []).filter(a => 
    (a.critical_count || 0) > 0 && vendorExists(a.sourcing_id)
  );
}

function updateNotifIndicator() {
  const pending = APP.projectRequests.filter(r => r.status.includes('Pending')).length;
  const critical = getActiveCriticalVendors().length;
  const total = pending + critical;
  const indicator = document.querySelector('.icon-btn .indicator');
  if (indicator) indicator.style.display = total > 0 ? 'block' : 'none';
}
function showNotifications() {
  const pending = APP.projectRequests.filter(r => r.status.includes('Pending')).length;
  const criticalCount = getActiveCriticalVendors().length;
  const pendingSurveys = APP.tkdnSurveys.filter(s => s.status === 'Scheduled' || s.status === 'In Progress').length;
  openModal('Notifikasi', `
    <div style="font-size:13px;line-height:1.8;">
      <div style="padding:10px;border-bottom:1px solid var(--border-color);">
        <i class="fas fa-file-signature" style="color:var(--accent-yellow);"></i>
        <strong>${pending}</strong> permohonan menunggu Gate Lock 1
      </div>
      ${criticalCount > 0 ? `
      <div style="padding:10px;border-bottom:1px solid var(--border-color);">
        <i class="fas fa-exclamation-triangle" style="color:var(--accent-red);"></i>
        <strong>${criticalCount}</strong> vendor dengan requirement CRITICAL tidak terpenuhi
      </div>` : ''}
      ${pendingSurveys > 0 ? `
      <div style="padding:10px;border-bottom:1px solid var(--border-color);">
        <i class="fas fa-clipboard-question" style="color:var(--accent-purple);"></i>
        <strong>${pendingSurveys}</strong> survey TKDN menunggu tindak lanjut
      </div>` : ''}
      <div style="padding:10px;border-bottom:1px solid var(--border-color);">
        <i class="fas fa-cubes" style="color:var(--accent-blue);"></i>
        <strong>${APP.products.length}</strong> proyek R&D aktif
      </div>
      <div style="padding:10px;border-bottom:1px solid var(--border-color);">
        <i class="fas fa-truck-field" style="color:var(--accent-cyan);"></i>
        <strong>${APP.vendorSourcing.length}</strong> kandidat vendor terdaftar
      </div>
      <div style="padding:10px;">
        <i class="fas fa-warehouse" style="color:var(--accent-green);"></i>
        <strong>${APP.localVendors.length}</strong> vendor lokal (Layer 2)
      </div>
    </div>
  `);
}
function showUserMenu() {
  openModal('Profil Pengguna', `
    <div style="display:flex;gap:16px;align-items:center;margin-bottom:16px;">
      <div style="width:64px;height:64px;border-radius:50%;background:linear-gradient(135deg,var(--accent-purple),var(--accent-blue));display:flex;align-items:center;justify-content:center;font-size:26px;font-weight:700;">F</div>
      <div>
        <div style="font-size:16px;font-weight:600;">Pak Fery</div>
        <div class="text-muted" style="font-size:12px;">R&D Manager · NAB ERP</div>
      </div>
    </div>
    <div style="font-size:12px;color:var(--text-secondary);line-height:1.8;">
      <div><strong>Role:</strong> PJT / Direktur R&D</div>
      <div><strong>Sistem:</strong> NAB ERP v5.3 (Survey TKDN · PIC R&D · Vendor Lokal)</div>
      <div><strong>Analyzer:</strong> ${window.RuleAnalyzer ? '✅ Active' : '❌ Not loaded'}</div>
    </div>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:20px;">
      <button class="btn btn-ghost" onclick="closeModal()">Tutup</button>
    </div>
  `);
}

function calculateVendorClassification(vendor, analysisResult) {
  if (!vendor) return { checklistScore: 0, priceScore: 0, specScore: 0, overallScore: 0, classification: 'PENDING' };
  
  const checklistItems = [
    vendor.company_profile, vendor.regulatory_docs, vendor.is_manufacturer,
    vendor.has_price_per_part, vendor.has_bom, vendor.can_skd, vendor.has_ce
  ];
  const checkedCount = checklistItems.filter(v => v === 'YES').length;
  const checklistScore = Math.round((checkedCount / 7) * 100);

  let priceScore = 50;
  if (vendor.variance_cost !== null && vendor.variance_cost !== undefined && vendor.estimated_request_price) {
    const variancePct = (vendor.variance_cost / vendor.estimated_request_price) * 100;
    if (variancePct <= -10) priceScore = 100;
    else if (variancePct <= 0) priceScore = 80;
    else if (variancePct <= 10) priceScore = 60;
    else if (variancePct <= 20) priceScore = 40;
    else priceScore = 20;
  }

  let specScore = 0;
  if (analysisResult) {
    specScore = Math.round((analysisResult.match_rate || 0) * 100);
  }

  const overallScore = Math.round(
    (checklistScore * 0.30) + (priceScore * 0.25) + (specScore * 0.45)
  );

  let classification = 'PENDING';
  if (!analysisResult) {
    classification = 'PENDING';
  } else if ((analysisResult.critical_count || 0) > 0) {
    classification = 'TIDAK LOLOS';
  } else if (overallScore >= 75) {
    classification = 'LOLOS';
  } else if (overallScore >= 55) {
    classification = 'CONDITIONAL';
  } else {
    classification = 'TIDAK LOLOS';
  }

  return { checklistScore, priceScore, specScore, overallScore, classification };
}

function buildClassificationNotes(vendor, analysis, scores) {
  const notes = [];
  if (scores.checklistScore >= 80) notes.push('✅ Checklist lengkap');
  else if (scores.checklistScore < 50) notes.push('❌ Checklist tidak lengkap');

  if (scores.priceScore >= 80) notes.push('✅ Harga kompetitif');
  else if (scores.priceScore < 40) notes.push('❌ Harga terlalu tinggi');

  if (analysis) {
    if (analysis.critical_count > 0) notes.push(`🔴 ${analysis.critical_count} critical missing`);
    else if (scores.specScore >= 80) notes.push('✅ Spek sesuai');
    else if (scores.specScore < 50) notes.push('❌ Spek banyak gap');
  } else {
    notes.push('⏳ Analisa spec belum dijalankan');
  }

  return notes.join(' · ');
}

// ================================================================
// SUPABASE CRUD
// ================================================================
async function fetchAll(table, orderBy='created_at') {
  const { data, error } = await sb.from(table).select('*').order(orderBy, { ascending: false });
  if (error) { console.error(table, error); toast(`Gagal memuat ${table}: ${error.message}`, 'error'); return []; }
  return data || [];
}
async function sbInsert(table, row) {
  const { data, error } = await sb.from(table).insert(row).select().single();
  if (error) { console.error(error); toast(`Gagal simpan: ${error.message}`, 'error'); return null; }
  return data;
}
async function sbUpdate(table, id, row) {
  const { data, error } = await sb.from(table).update(row).eq('id', id).select().single();
  if (error) { console.error(error); toast(`Gagal update: ${error.message}`, 'error'); return null; }
  return data;
}
async function sbDelete(table, id) {
  const { error } = await sb.from(table).delete().eq('id', id);
  if (error) { console.error(error); toast(`Gagal hapus: ${error.message}`, 'error'); return false; }
  return true;
}

async function loadAll() {
  const [pr, pd, vs, av, bom, lt, rd, nie, al, pm, pt, req, spec, analysis, pcad, cpbakb, lv, surv] = await Promise.all([
    fetchAll('project_requests','submission_date'),
    fetchAll('products'),
    fetchAll('vendor_sourcing'),
    fetchAll('approved_vendors','approval_date'),
    fetchAll('dual_bom'),
    fetchAll('lab_tests'),
    fetchAll('risk_dossiers'),
    fetchAll('nie_registrations'),
    fetchAll('assembly_lines'),
    fetchAll('post_market','report_date'),
    fetchAll('product_timeline','phase_order'),
    fetchAll('project_requirements','no'),
    fetchAll('vendor_specs','no'),
    fetchAll('analysis_results'),
    fetchAll('prototype_cad'),
    fetchAll('cpbakb_certifications'),
    fetchAll('local_vendors'),
    fetchAll('tkdn_surveys','created_at')
  ]);
  Object.assign(APP, {
    projectRequests:pr, products:pd, vendorSourcing:vs, approvedVendors:av,
    dualBOM:bom, labTests:lt, riskDossiers:rd, nieRegistrations:nie,
    assemblyLines:al, postMarket:pm, productTimeline:pt,
    projectRequirements: req,
    vendorSpecs: spec,
    analysisResults: analysis,
    prototypeCAD: pcad,
    cpbakbCertifications: cpbakb,
    localVendors: lv,
    tkdnSurveys: surv
  });
  if (!APP.selectedProductId && APP.products.length) APP.selectedProductId = APP.products[0].id;
  if (APP.selectedProductId && !APP.products.find(p=>p.id===APP.selectedProductId)) {
    APP.selectedProductId = APP.products[0]?.id || null;
  }
  updateNotifIndicator();
  renderStageStepper();
}

function productSelector() {
  if (!APP.products.length) return '<span class="chip" style="color:var(--accent-yellow);">Belum ada proyek aktif</span>';
  return `<select onchange="APP.selectedProductId=this.value;navigate(currentView,false)" style="background:var(--bg-input);border:1px solid var(--border-color);border-radius:8px;padding:6px 12px;color:var(--text-primary);font-family:var(--font);font-size:12px;outline:none;">
    ${APP.products.map(p => `<option value="${p.id}" ${p.id===APP.selectedProductId?'selected':''}>${esc(p.product_code)} — ${esc(p.name)}</option>`).join('')}
  </select>`;
}
function getSelectedProduct() {
  return APP.products.find(p => p.id === APP.selectedProductId) || APP.products[0] || null;
}
function genCode(prefix, arr, key='request_code') {
  const year = new Date().getFullYear();
  const nums = arr.map(a => parseInt(String(a[key]||'').split('-').pop())||0);
  const next = (Math.max(0,...nums)+1).toString().padStart(3,'0');
  return `${prefix}-${year}-${next}`;
}

// ================================================================
// STAGE STEPPER — tanpa chevron arrow
// ================================================================
function renderStageStepper() {
  const el = document.getElementById('stageStepper');
  if (!el) return;
  const p = getSelectedProduct();
  const currentStage = p ? (p.current_stage ?? 0) : 0;
  el.dataset.rendered = '1';

  el.innerHTML = PHASES_MASTER.map((phase) => {
    const n = phase.order;
    const isDone = n < currentStage;
    const isActive = n === currentStage;
    const cls = isDone ? 'done' : isActive ? 'active' : '';
    const shortLabel = STAGE_LABELS[n].replace(/^Tahap \d+:\s*/, '');
    return `
      <div class="stage-step ${cls}" data-stage="${n}" onclick="jumpToStage(${n})" title="${esc(STAGE_LABELS[n])}">
        <span class="step-num">${isDone ? '✓' : n}</span>
        <span>${esc(shortLabel)}</span>
      </div>
    `;
  }).join('');
}

function jumpToStage(n) {
  const view = STAGE_TO_VIEW[n];
  if (!view) return;
  navigate(view, false);
}

// ================================================================
// advanceStage DENGAN GATING (termasuk gate Tahap 7 → 8)
// ================================================================
async function advanceStage(completedStage, nextView) {
  const p = getSelectedProduct();
  if (!p) { toast('Tidak ada produk terpilih', 'error'); return; }

  const actualStage = p.current_stage ?? 0;
  if (actualStage !== completedStage) {
    if (actualStage < completedStage) {
      toast(`❌ Produk masih di Tahap ${actualStage}. Selesaikan tahap tersebut terlebih dahulu sebelum maju ke Tahap ${completedStage}.`, 'error');
    } else {
      toast(`ℹ️ Produk sudah melewati Tahap ${completedStage} (sekarang di Tahap ${actualStage}).`, 'info');
    }
    return;
  }

  // v5.3 — Gate Tahap 7 → 8 (Survey TKDN)
  if (completedStage === 7) {
    const gate = isTKDNSurveyGatePassed(p.id);
    if (!gate.gateOpen) {
      toast('❌ Tidak bisa lanjut. Selesaikan Survey TKDN Layer 1 & semua Layer 2 (Passed) terlebih dahulu.', 'error');
      return;
    }
  }

  const nextStage = Math.min(completedStage + 1, MAX_STAGE);
  const targetView = nextView || STAGE_TO_VIEW[nextStage];
  const isFinal = completedStage >= MAX_STAGE;

  if (!confirm(`Konfirmasi: ${STAGE_LABELS[completedStage]} selesai.\n\nLanjut ke: ${isFinal ? 'PROYEK SELESAI' : STAGE_LABELS[nextStage]}?`)) return;

  showLoading(true, 'Memajukan pipeline...');
  try {
    const completionPct = isFinal ? 100 : Math.round((nextStage / MAX_STAGE) * 100);
    await sbUpdate('products', p.id, {
      current_stage: nextStage,
      completion: completionPct,
      status: isFinal ? 'Completed' : 'Active'
    });

    const phaseRows = APP.productTimeline.filter(
      t => t.product_id === p.id && t.phase_order === completedStage
    );
    for (const row of phaseRows) {
      await sbUpdate('product_timeline', row.id, {
        status: 'Done',
        end_date: row.end_date || todayStr()
      });
    }

    if (!isFinal) {
      const nextPhaseRows = APP.productTimeline.filter(
        t => t.product_id === p.id && t.phase_order === nextStage
      );
      for (const row of nextPhaseRows) {
        await sbUpdate('product_timeline', row.id, {
          status: 'In Progress',
          start_date: row.start_date || todayStr()
        });
      }
    }

    toast(isFinal
      ? `🎉 Proyek ${p.product_code} SELESAI!`
      : `✅ ${STAGE_LABELS[completedStage]} selesai → ${STAGE_LABELS[nextStage]}`,
      'success');

    navigate(isFinal ? 'dashboard' : targetView, true);
  } catch (err) {
    console.error(err);
    toast('Gagal memajukan pipeline: ' + err.message, 'error');
    showLoading(false);
  }
}

// ================================================================
// nextStageButton DENGAN GATING (termasuk gate Tahap 7)
// ================================================================
function nextStageButton(currentStage, customLabel) {
  const p = getSelectedProduct();
  if (!p) return '';

  const actualStage = p.current_stage ?? 0;

  if (actualStage < currentStage) {
    return `<span class="chip" style="color:var(--text-muted);border-color:var(--border-color);">
      <i class="fas fa-lock"></i> Terkunci — produk masih di Tahap ${actualStage}
    </span>`;
  }
  if (actualStage > currentStage) {
    return `<span class="chip" style="color:var(--accent-green);border-color:var(--accent-green);">
      <i class="fas fa-check-circle"></i> Tahap sudah selesai
    </span>`;
  }

  // v5.3 — Gate khusus Tahap 7 (Survey TKDN)
  if (currentStage === 7 && actualStage === 7) {
    const gate = isTKDNSurveyGatePassed(p.id);
    if (!gate.gateOpen) {
      return `<span class="chip" style="color:var(--accent-yellow);border-color:var(--accent-yellow);">
        <i class="fas fa-lock"></i> Selesaikan Survey TKDN L1 & L2 dulu
      </span>`;
    }
  }

  const isFinal = currentStage >= MAX_STAGE;
  const label = customLabel || (isFinal ? '🎉 Selesaikan Proyek' : `Lanjut ke Tahap ${currentStage + 1}`);
  const cls = isFinal ? 'btn-success' : 'btn-primary';
  return `<button class="btn ${cls} btn-sm" onclick="advanceStage(${currentStage})">
    <i class="fas ${isFinal ? 'fa-flag-checkered' : 'fa-arrow-right'}"></i> ${label}
  </button>`;
}

function stageProgressBar() {
  const p = getSelectedProduct();
  if (!p) return '';
  const stage = p.current_stage || 0;
  const pct = Math.round((stage / MAX_STAGE) * 100);
  return `<div style="display:flex;align-items:center;gap:12px;padding:12px 16px;background:var(--bg-input);border-radius:8px;margin-bottom:16px;">
    <span class="chip" style="background:rgba(59,130,246,0.15);color:var(--accent-blue);">
      <i class="fas fa-circle-nodes"></i> Tahap ${stage} / ${MAX_STAGE}
    </span>
    <div style="flex:1;height:8px;background:var(--bg-card);border-radius:4px;overflow:hidden;">
      <div style="width:${pct}%;height:100%;background:linear-gradient(90deg,var(--accent-blue),var(--accent-cyan));transition:width 0.4s;"></div>
    </div>
    <strong style="font-size:12px;color:var(--accent-cyan);min-width:40px;text-align:right;">${pct}%</strong>
    <span class="chip">${esc(STAGE_LABELS[stage]||'-')}</span>
  </div>`;
}

async function markPhaseInProgress(productId, phaseOrder) {
  const row = APP.productTimeline.find(t => t.product_id === productId && t.phase_order === phaseOrder);
  if (row && row.status === 'Menunggu') {
    await sbUpdate('product_timeline', row.id, {
      status: 'In Progress',
      start_date: todayStr()
    });
  }
}

function calculateAIRationalTimeline(riskClass, inputDays) {
  const bench = BENCHMARK_SLA[riskClass] || BENCHMARK_SLA['Kelas IIa'];
  let aiDays = inputDays, feasibility = 'REALISTIS';
  let riskNote = 'Durasi R&D rasional dan sesuai SLA standar industri alkes Indonesia.';
  if (inputDays < bench.minSLA) {
    aiDays = Math.round(bench.minSLA * 1.1);
    feasibility = 'BERISIKO (OVER-OPTIMISTIS)';
    riskNote = `Durasi masukan (${inputDays} hr) di bawah SLA resmi BPFK & Kemenkes (${bench.minSLA} hr). AI menyesuaikan ke durasi aman SLA.`;
  } else if (inputDays > bench.maxSLA) {
    aiDays = bench.typical;
    feasibility = 'TIDAK EFISIEN';
    riskNote = `Durasi (${inputDays} hr) melebihi batas efisiensi industri (${bench.maxSLA} hr). Potensi keterlambatan masuk pasar.`;
  } else {
    aiDays = Math.round(inputDays * 1.05);
  }
  const breakdown = PHASES_MASTER.map(p => ({
    phaseName: p.name, durationDays: Math.round(aiDays * p.typicalRatio)
  }));
  return { aiDays, feasibility, riskNote, breakdown };
}

function calculatePJTDays(req) {
  if (!req || !req.deadline) return null;
  const deadline = new Date(req.deadline);
  const today = new Date();
  const diffDays = Math.ceil((deadline - today) / (1000 * 60 * 60 * 24));
  return Math.max(0, diffDays);
}

// ================================================================
// NAVIGATION
// ================================================================
let currentView = 'dashboard';

const MENU = [
  { label: 'ALUR KERJA TERPADU', items: [
    { id: 'rnd-workflow', icon: 'fa-route', label: 'Alur Kerja Terpadu', sub: 'Market Analyst · CPB · TKDN/NIE' }
  ]},
  { label: 'RINGKASAN & MONITORING', items: [
    { id: 'dashboard', icon: 'fa-gauge-high', label: 'Dashboard R&D', sub: 'Ikhtisar Sistem' },
    { id: 'product-pipeline', icon: 'fa-diagram-project', label: 'Product Pipeline', sub: 'Monitor Semua Proyek' },
    { id: 'timeline-control', icon: 'fa-timeline', label: 'Timeline Control', sub: 'Progress Fase Internal' }
  ]},
  { label: 'FASE 1 · MARKET ANALYST', items: [
    { id: 'project-request', icon: 'fa-file-signature', label: 'Ide & Permohonan Produk', sub: 'Intake Marketing / PJT' },
    { id: 'gate-approval', icon: 'fa-lock', label: 'Kelayakan & Approval', sub: 'Harga, standar, persetujuan' },
    { id: 'sourcing-vendor', icon: 'fa-truck-field', label: 'Seleksi Principal', sub: 'Kandidat & dokumen impor' },
    { id: 'approved-vendors', icon: 'fa-clipboard-check', label: 'Principal Disetujui', sub: 'Approved Vendor List' }
  ]},
  { label: 'FASE 2 · DOKUMEN CPB & PRODUKSI', items: [
    { id: 'prototype-cad', icon: 'fa-drafting-compass', label: 'BOM & Perakitan Produk', sub: 'Prototype, CAD, design freeze' },
    { id: 'testing-lab', icon: 'fa-vial-virus', label: 'Pengujian & QC', sub: 'Uji lab dan mutu produk' },
    { id: 'dossier-risk', icon: 'fa-shield-halved', label: 'Dokumen Teknis & Risiko', sub: 'Technical dossier · ISO 14971' },
    { id: 'assembly-pmb', icon: 'fa-gears', label: 'Trial & Produksi Massal', sub: 'Assembly, IPC QC, dokumen trial' },
    { id: 'cpbakb-cert', icon: 'fa-industry', label: 'Dokumen CPBAKB', sub: 'Sertifikasi pabrikan pendukung' }
  ]},
  { label: 'FASE 3 · TKDN & DATA NIE', items: [
    { id: 'dual-bom-tkdn', icon: 'fa-boxes-stacked', label: 'BOM & Estimasi TKDN', sub: 'Validasi komponen lokal' },
    { id: 'local-vendors', icon: 'fa-warehouse', label: 'Supplier Lokal', sub: 'Database pemasok Layer 2' },
    { id: 'tkdn-survey', icon: 'fa-clipboard-question', label: 'Koordinasi LVI & Layer', sub: 'Survey Layer 1 dan Layer 2' },
    { id: 'nie-kemenkes', icon: 'fa-certificate', label: 'Suplai Data NIE', sub: 'Data teknis CPB dan TKDN' }
  ]},
  { label: 'PENDUKUNG & PASCA-PRODUKSI', items: [
    { id: 'handover-project', icon: 'fa-handshake-angle', label: 'Post-Market & Handover', sub: 'Pemantauan dan serah terima' }
  ]}
];

function renderSidebar() {
  let html = '';
  MENU.forEach(g => {
    html += `<div class="nav-label">${g.label}</div>`;
    g.items.forEach(it => {
      const active = it.id === currentView ? 'active' : '';
      html += `<div class="nav-item ${active}" onclick="navigate('${it.id}')">
        <i class="fas ${it.icon}"></i> ${it.label}
      </div>`;
    });
  });
  document.getElementById('sidebarNav').innerHTML = html;
}

function setPageTitle(view) {
  const all = MENU.flatMap(g => g.items);
  const it = all.find(i => i.id === view);
  document.getElementById('pageTitle').innerHTML = it
    ? `${it.label} <span>${it.sub || ''}</span>`
    : 'NAB ERP';
}

async function navigate(view, reload=true) {
  currentView = view;
  renderSidebar();
  setPageTitle(view);
  const container = document.getElementById('appContainer');
  if (reload) {
    showLoading(true);
    await loadAll();
    showLoading(false);
  }
  renderStageStepper();

  const q = APP.searchQuery;
  const filtered = {
    projectRequests: q ? APP.projectRequests.filter(r => (r.title+r.request_code+r.requester_name+r.target_market).toLowerCase().includes(q)) : APP.projectRequests,
    vendorSourcing: q ? APP.vendorSourcing.filter(v => (v.vendor_name+v.country+v.sourcing_code).toLowerCase().includes(q)) : APP.vendorSourcing
  };

  switch (view) {
    case 'rnd-workflow': await renderRNDWorkflow(container); break;
    case 'dashboard': await renderDashboard(container); break;
    case 'project-request': await renderProjectRequest(container, filtered.projectRequests); break;
    case 'gate-approval': await renderGateApproval(container); break;
    case 'sourcing-vendor': await renderSourcingVendor(container, filtered.vendorSourcing); break;
    case 'approved-vendors': await renderApprovedVendors(container); break;
    case 'prototype-cad': await renderPrototypeCAD(container); break;
    case 'testing-lab': await renderTestingLab(container); break;
    case 'dossier-risk': await renderDossierRisk(container); break;
    case 'cpbakb-cert': await renderCPBAKB(container); break;
    case 'nie-kemenkes': await renderNIEKemenkes(container); break;
    case 'assembly-pmb': await renderAssemblyPMB(container); break;
    case 'dual-bom-tkdn': await renderDualBOMTKDN(container); break;   // sub-view from assembly
    case 'tkdn-survey': await renderSurveyTKDN(container); break;      // v5.3 NEW
    case 'handover-project': await renderHandover(container); break;
    case 'local-vendors': await renderLocalVendors(container); break;  // v5.3 NEW
    case 'product-pipeline': await renderProductPipeline(container); break;
    case 'timeline-control': await renderTimelineControl(container); break;
    default: container.innerHTML = emptyState('Modul tidak ditemukan');
  }
}

// ================================================================
// VIEW 1: DASHBOARD
// ================================================================
async function renderDashboard(el) {
  const totalProj = APP.products.length;
  const reqPending = APP.projectRequests.filter(r => r.status.includes('Pending')).length;
  const totalVendor = APP.vendorSourcing.length;
  const totalBOM = APP.dualBOM.length;
  const totalLocalVendors = APP.localVendors.length;
  const completed = APP.products.filter(p => (p.current_stage||0) >= MAX_STAGE).length;
  const criticalVendors = getActiveCriticalVendors();
  const totalCpBakb = APP.cpbakbCertifications.filter(c => c.status === 'Certified').length;
  const pendingSurveys = APP.tkdnSurveys.filter(s => s.status === 'Scheduled' || s.status === 'In Progress').length;

  el.innerHTML = `
    <div class="card" style="margin-bottom:20px;border-left:4px solid var(--accent-cyan);">
      <div class="card-header" style="margin-bottom:8px;">
        <h3><i class="fas fa-route" style="color:var(--accent-cyan);"></i> Alur Kerja Terpadu Divisi R&D</h3>
        <button class="btn btn-primary btn-sm" onclick="navigate('rnd-workflow')">
          <i class="fas fa-arrow-right"></i> Buka Panduan Alur
        </button>
      </div>
      <div class="text-muted">Market Analyst → Dokumen CPB & produksi → Sertifikasi TKDN dan suplai data NIE.</div>
    </div>

    <div class="grid-4" style="margin-bottom:20px;">
      <div class="stat-card">
        <div class="stat-icon"><i class="fas fa-cubes"></i></div>
        <div class="stat-label">Proyek R&D Aktif</div>
        <div class="stat-value">${totalProj}</div>
        <div class="stat-sub">${completed} selesai · ${totalProj - completed} berjalan</div>
      </div>
      <div class="stat-card">
        <div class="stat-icon"><i class="fas fa-file-signature" style="color:var(--accent-orange);"></i></div>
        <div class="stat-label">Permohonan Intake</div>
        <div class="stat-value">${APP.projectRequests.length}</div>
        <div class="stat-sub" style="color:var(--accent-yellow);">${reqPending} Menunggu Approval</div>
      </div>
      <div class="stat-card">
        <div class="stat-icon"><i class="fas fa-truck-field" style="color:var(--accent-cyan);"></i></div>
        <div class="stat-label">Candidate Vendor (T0)</div>
        <div class="stat-value">${totalVendor}</div>
        <div class="stat-sub">Filter Min. 2 Vendor Impor</div>
      </div>
      <div class="stat-card">
        <div class="stat-icon"><i class="fas fa-warehouse" style="color:var(--accent-green);"></i></div>
        <div class="stat-label">Vendor Lokal (L2)</div>
        <div class="stat-value">${totalLocalVendors}</div>
        <div class="stat-sub">${pendingSurveys} survey TKDN pending</div>
      </div>
    </div>

    ${criticalVendors.length > 0 ? `
    <div class="card" style="border-color:var(--accent-red);margin-bottom:20px;">
      <div class="card-header">
        <h3><i class="fas fa-exclamation-triangle" style="color:var(--accent-red);"></i> Perhatian: Requirement Critical Tidak Terpenuhi</h3>
        <span class="chip" style="color:var(--accent-red);border-color:var(--accent-red);">${criticalVendors.length} Vendor</span>
      </div>
      ${criticalVendors.slice(0,5).map(a => {
        const v = APP.vendorSourcing.find(x => x.id === a.sourcing_id);
        return `
          <div style="padding:10px;border-bottom:1px solid var(--border-color);display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <div>
              <div style="font-size:13px;font-weight:600;">${esc(v?.vendor_name || 'Unknown Vendor')}</div>
              <div class="text-muted" style="font-size:11px;">${a.critical_count} requirement CRITICAL tidak terpenuhi · Match rate ${Math.round((a.match_rate||0)*100)}%</div>
            </div>
            <button class="btn btn-sm btn-ghost" onclick="showAnalysisResult('${a.id}')"><i class="fas fa-eye"></i> Detail</button>
          </div>
        `;
      }).join('')}
    </div>` : ''}

    <div class="card" style="margin-bottom:20px;">
      <div class="card-header">
        <h3><i class="fas fa-diagram-project" style="color:var(--accent-blue);"></i> Monitor Proyek R&amp;D</h3>
        <button class="btn btn-ghost btn-sm" onclick="navigate('product-pipeline')">
          <i class="fas fa-list-check"></i> Buka Monitor
        </button>
      </div>
      ${totalProj === 0 ? emptyState('Belum ada proyek R&D. Setujui permohonan di menu Intake terlebih dahulu.') : `
      <div class="table-wrap">
        <table>
          <thead><tr>
            <th>ID</th><th>Nama Alkes</th><th>Kelas</th><th>Progress</th>
            <th>Target TKDN</th><th>Estimasi Final</th><th>Feasibility</th><th>Aksi</th>
          </tr></thead>
          <tbody>
            ${APP.products.map(p => `
              <tr>
                <td><strong>${esc(p.product_code)}</strong></td>
                <td>${esc(p.name)}</td>
                <td>${riskClassBadge(p.risk_class)}</td>
                <td>
                  <div style="display:flex;align-items:center;gap:8px;">
                    <div style="width:80px;height:6px;background:var(--bg-input);border-radius:3px;overflow:hidden;">
                      <div style="width:${Math.round(((p.current_stage||0)/MAX_STAGE)*100)}%;height:100%;background:linear-gradient(90deg,var(--accent-blue),var(--accent-cyan));"></div>
                    </div>
                    <span class="chip" style="background:rgba(59,130,246,0.15);color:var(--accent-blue);">Tahap ${p.current_stage||0}/${MAX_STAGE}</span>
                  </div>
                </td>
                <td><strong>${p.rnd_target_tkdn}%</strong></td>
                <td>${p.final_estimation_days || p.ai_calculated_days} Hari</td>
                <td>${statusBadge(p.feasibility_status)}</td>
                <td>
                  <button class="btn btn-sm btn-ghost" onclick="selectProduct('${p.id}','${STAGE_TO_VIEW[p.current_stage||0]}')">
                    <i class="fas fa-eye"></i> Buka
                  </button>
                </td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>`}
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header"><h3><i class="fas fa-file-signature" style="color:var(--accent-yellow);"></i> Permohonan Terbaru</h3></div>
        ${APP.projectRequests.slice(0,5).length === 0 ? emptyState('Belum ada permohonan','fa-inbox') : `
          ${APP.projectRequests.slice(0,5).map(r => `
            <div style="padding:10px;border-bottom:1px solid var(--border-color);display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <div>
                <div style="font-size:13px;font-weight:600;">${esc(r.title)}</div>
                <div class="text-muted" style="font-size:11px;">${esc(r.request_code)} · ${esc(r.requester_name)} · ${esc(r.submission_date||'')}</div>
              </div>
              ${statusBadge(r.status)}
            </div>`).join('')}`}
      </div>
      <div class="card">
        <div class="card-header"><h3><i class="fas fa-truck-field" style="color:var(--accent-cyan);"></i> Vendor Terbaru</h3></div>
        ${APP.vendorSourcing.slice(0,5).length === 0 ? emptyState('Belum ada vendor','fa-truck') : `
          ${APP.vendorSourcing.slice(0,5).map(v => `
            <div style="padding:10px;border-bottom:1px solid var(--border-color);display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <div>
                <div style="font-size:13px;font-weight:600;">${esc(v.vendor_name)}</div>
                <div class="text-muted" style="font-size:11px;">${esc(v.country)} · ${esc(v.sourcing_code||'')}</div>
              </div>
              ${statusBadge(v.ai_status)}
            </div>`).join('')}`}
      </div>
    </div>
  `;
}

async function renderRNDWorkflow(el) {
  const cpbScenario = selectedCPBScenario;
  const cpbTrial = selectedCPBTrial;
  const workflowStep = (number, title, description, tone='') => `
    <article class="workflow-step ${tone}">
      <span class="workflow-step-number">${number}</span>
      <div><h4>${title}</h4><p>${description}</p></div>
    </article>`;
  const cpbSteps = [
    ['Inisiasi & BOM', 'Usulan produk baru, estimasi biaya dan alasan disahkan direktur; susun BOM perakitan CPB serta tetapkan kode stok untuk Warehouse.'],
    ['Pengadaan & QC bahan baku', 'Permintaan pembelian → PO → penerimaan dan tanda terima gudang. R&D menetapkan spesifikasi dan instruksi kerja QC; QC menyiapkan form serah-terima/checklist untuk disahkan R&D.'],
    ['Perakitan & uji awal', 'Rakit purwarupa dan lakukan pengujian internal (sketsa kerja internal/nonformal), lalu catat hasil uji pertama secara resmi.'],
    ['Standarisasi produk', 'Tetapkan Production Code, marking plate, logo, ukuran/bahan kardus, instruksi kerja finished good, serta pengesahan Internal Test dan VIR dari QC.'],
    ['Trial & produksi massal', 'Susun Manufacturing Flowchart; jalankan trial production, line clearance, instruksi produksi, dan IPC QC. Setelah dokumen lengkap, terbitkan Pernyataan Siap Produksi Massal.'],
    ['Dokumen pendukung', 'Lengkapi brosur, manual book Bahasa Indonesia, draf pengembangan, invoice pembelian/kedatangan, manajemen risiko, summary produk, dan audit sesuai penanggung jawab.']
  ];
  el.innerHTML = `
    <div class="workflow-page">
      <section class="workflow-hero">
        <div>
          <span class="workflow-eyebrow">DOKUMENTASI OPERASIONAL & ALUR KERJA</span>
          <h2>Ringkasan Ruang Lingkup & Alur Kerja Divisi R&amp;D</h2>
          <p>Struktur tugas pokok, koordinasi lintas divisi, dan tahapan pengembangan produk.</p>
        </div>
        ${productSelector()}
      </section>

      <section class="workflow-intro">
        <i class="fas fa-circle-info"></i>
        <p><strong>Pola eksekusi:</strong> urutan standar adalah <strong>Market Analyst → Dokumen CPB → TKDN</strong>. Jika sumber daya manusia mencukupi, ketiga pilar dapat dijalankan secara paralel.</p>
      </section>

      <section class="workflow-pillar-grid" aria-label="Tiga pilar utama R&D">
        <article class="workflow-pillar market">
          <span class="workflow-pillar-index">PILAR 01</span><h3>Market Analyst</h3>
          <p>Menganalisis peluang pasar dan government specification, serta menyeleksi principal berdasarkan kelayakan bisnis dan teknis.</p>
          <strong>Tujuan: principal dan spesifikasi terbaik untuk persetujuan pimpinan.</strong>
        </article>
        <article class="workflow-pillar cpb">
          <span class="workflow-pillar-index">PILAR 02</span><h3>Dokumen CPB</h3>
          <p>Mengelola dokumen perakitan, pengujian mutu, trial produksi, dan validasi kesiapan produksi massal.</p>
          <strong>Tujuan: pernyataan siap produksi massal beserta dokumentasi teknis.</strong>
        </article>
        <article class="workflow-pillar tkdn">
          <span class="workflow-pillar-index">PILAR 03</span><h3>TKDN & NIE</h3>
          <p>Mengurus lokalisasi, penghitungan BOM komponen dalam negeri, dan suplai data teknis pendukung perizinan edar.</p>
          <strong>Tujuan: sertifikat TKDN dan data siap jual/pemasaran.</strong>
        </article>
      </section>

      <section class="workflow-phase market-phase">
        <header class="workflow-phase-header"><span>FASE 1</span><div><h3>Market Analyst & Seleksi Principal</h3><p>Penjaringan ide produk dan seleksi pemasok utama sesuai regulasi dan kebutuhan pasar.</p></div></header>
        <div class="workflow-steps" style="--step-count:4">
          ${workflowStep('1','Sumber masukan & acuan','Tampung ide, termasuk dari product specialist distributor; cocokkan dengan government specification.')}
          ${workflowStep('2','Evaluasi & seleksi principal','Periksa spesifikasi unit, checklist dokumen, serta dukungan teknis/bahasa bersama tim Impor.')}
          ${workflowStep('3','Penilaian kelayakan ganda','Marketing menilai harga dan prioritas pasar; R&D memastikan standar dan dokumen teknis.')}
          ${workflowStep('4','Approval pimpinan','Ajukan principal terpilih dengan alasan teknis dan komersial untuk persetujuan direktur.')}
        </div>
        <div class="workflow-actions">
          <button class="btn btn-ghost btn-sm" onclick="navigate('project-request')"><i class="fas fa-file-signature"></i> Intake ide produk</button>
          <button class="btn btn-ghost btn-sm" onclick="navigate('sourcing-vendor')"><i class="fas fa-magnifying-glass"></i> Evaluasi principal</button>
          <button class="btn btn-ghost btn-sm" onclick="navigate('gate-approval')"><i class="fas fa-stamp"></i> Approval direktur</button>
        </div>
      </section>

      <section class="workflow-phase cpb-phase">
        <header class="workflow-phase-header"><span>FASE 2</span><div><h3>Pengelolaan Dokumen CPB & Produksi</h3><p>Koordinasi lintas divisi: Impor, Purchasing, Warehouse, QC, dan Produksi.</p></div></header>
        <div class="workflow-decision">
          <label for="rndCpbScenario"><i class="fas fa-code-branch"></i> Pilih kondisi dokumen CPB</label>
          <select id="rndCpbScenario" onchange="updateCPBScenario(this.value, selectedCPBTrial)">
            <option value="missing" ${cpbScenario === 'missing' ? 'selected' : ''}>CPB belum tersedia — jalankan alur penuh</option>
            <option value="available" ${cpbScenario === 'available' ? 'selected' : ''}>CPB sudah tersedia — gunakan jalur eksisting</option>
          </select>
        </div>
        ${cpbScenario === 'available' ? `
          <div class="workflow-branch existing">
            <div class="workflow-branch-title"><i class="fas fa-code-branch"></i> Jalur CPB eksisting</div>
            <label for="rndCpbTrial">Apakah diperlukan trial?</label>
            <select id="rndCpbTrial" onchange="updateCPBScenario(selectedCPBScenario, this.value)">
              <option value="yes" ${cpbTrial === 'yes' ? 'selected' : ''}>Ya — R&D mengendalikan trial bersama unit terkait</option>
              <option value="no" ${cpbTrial === 'no' ? 'selected' : ''}>Tidak — Produksi menyesuaikan template; R&D fokus ke TKDN</option>
            </select>
            <div class="workflow-steps workflow-steps-branch" style="--step-count:2">
              ${cpbTrial === 'yes'
                ? `${workflowStep('1','Trial alur produksi','R&D memimpin uji coba bersama unit terkait dan melengkapi hasil serta dokumen trial.')}
                   ${workflowStep('2','Beralih ke TKDN','Setelah trial CPB yang diperlukan selesai, R&D melanjutkan validasi BOM dan proses TKDN.')}`
                : `${workflowStep('1','Penyesuaian template','Tim Produksi menyesuaikan template dokumen untuk alat baru; tidak menyusun CPB dari awal.')}
                   ${workflowStep('2','Beralih ke TKDN','R&D langsung berfokus pada lokalisasi dan proses sertifikasi TKDN.')}`}
            </div>
          </div>
        ` : `
          <div class="workflow-branch full">
            <div class="workflow-branch-title"><i class="fas fa-list-ol"></i> Alur CPB baru · enam fase</div>
            <div class="workflow-steps workflow-steps-cpb" style="--step-count:3">
              ${cpbSteps.map((step,index) => workflowStep(index+1,step[0],step[1])).join('')}
            </div>
          </div>
        `}
        <div class="workflow-actions">
          <button class="btn btn-ghost btn-sm" onclick="window.location.href='import.html'"><i class="fas fa-ship"></i> Koordinasi Impor</button>
          <button class="btn btn-ghost btn-sm" onclick="navigate('assembly-pmb')"><i class="fas fa-gears"></i> Produksi & Assembly</button>
          <button class="btn btn-ghost btn-sm" onclick="navigate('dossier-risk')"><i class="fas fa-shield-halved"></i> Dokumen risiko</button>
        </div>
        <p class="workflow-note"><i class="fas fa-circle-info"></i> Rincian ini merupakan panduan alur kerja. Status dokumen per fase belum dicatat sebagai checklist di sistem.</p>
      </section>

      <section class="workflow-phase tkdn-phase">
        <header class="workflow-phase-header"><span>FASE 3</span><div><h3>Sertifikasi TKDN & Suplai Data NIE</h3><p>Lokalisasi komponen untuk meningkatkan nilai dalam negeri dan menyiapkan data produk.</p></div></header>
        <div class="workflow-steps" style="--step-count:4">
          ${workflowStep('1','Validasi BOM & sampel','Susun BOM khusus TKDN, validasi perhitungan nilai komponen dengan supplier, dan siapkan sampel unit.')}
          ${workflowStep('2','Koordinasi LVI & verifikasi layer','Koordinasikan kesesuaian BOM dan persetujuan pengembangan dengan LVI; lengkapi kunjungan serta dokumen Layer 1 dan Layer 2.')}
          ${workflowStep('3','QC LVI & sertifikat TKDN','Siapkan dokumen pengembangan, penuhi permintaan QC LVI dan data tambahan hingga sertifikat TKDN terbit.')}
          ${workflowStep('4','Suplai data NIE','R&D menyuplai data teknis hasil CPB dan TKDN kepada pihak pengurus NIE; tidak membuat dokumen baru.')}
        </div>
        <div class="workflow-actions">
          <button class="btn btn-ghost btn-sm" onclick="navigate('dual-bom-tkdn')"><i class="fas fa-boxes-stacked"></i> BOM & estimasi TKDN</button>
          <button class="btn btn-ghost btn-sm" onclick="navigate('local-vendors')"><i class="fas fa-warehouse"></i> Supplier lokal</button>
          <button class="btn btn-ghost btn-sm" onclick="navigate('tkdn-survey')"><i class="fas fa-clipboard-check"></i> Survey LVI / Layer</button>
          <button class="btn btn-ghost btn-sm" onclick="navigate('nie-kemenkes')"><i class="fas fa-certificate"></i> Data NIE</button>
        </div>
      </section>

      <footer class="workflow-footer">Alur kerja terpadu Divisi R&amp;D · Market Analyst → CPB & Produksi → TKDN & NIE</footer>
    </div>
  `;
}

function updateCPBScenario(scenario, trial) {
  selectedCPBScenario = scenario === 'available' ? 'available' : 'missing';
  selectedCPBTrial = trial === 'no' ? 'no' : 'yes';
  const view = document.getElementById('appContainer');
  if (view && currentView === 'rnd-workflow') renderRNDWorkflow(view);
}

function selectProduct(id, view) {
  APP.selectedProductId = id;
  navigate(view, false);
}

// ================================================================
// VIEW 2: PROJECT REQUEST
// ================================================================
async function renderProjectRequest(el, list) {
  const data = list || APP.projectRequests;
  const pendingCount = data.filter(r => r.status.includes('Pending')).length;

  el.innerHTML = `
    <div class="section-toolbar">
      <div class="left">
        <span class="chip"><i class="fas fa-file-signature"></i> Intake Permohonan (Marketing / PJT)</span>
        <span class="chip">${data.length} Total</span>
        <span class="chip" style="color:var(--accent-yellow);">${pendingCount} Pending Gate 1</span>
      </div>
      <div class="right">
        <button class="btn btn-primary" onclick="showAddProjectRequestModal()"><i class="fas fa-plus"></i> Buat Permohonan Baru</button>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <h3>📋 Daftar Permohonan Proyek & Dokumen Spesifikasi</h3>
      </div>
      ${data.length === 0 ? emptyState('Belum ada permohonan. Klik tombol di atas untuk membuat.') : `
      <div class="table-wrap">
        <table>
          <thead><tr>
            <th>ID</th><th>Judul Proyek</th><th>Pengaju</th><th>Target Pasar</th>
            <th>Dokumen</th><th>Target Harga</th><th>TKDN</th><th>Deadline</th>
            <th>Status</th><th>Aksi</th>
          </tr></thead>
          <tbody>
            ${data.map(r => `
              <tr>
                <td><strong>${esc(r.request_code)}</strong></td>
                <td><strong>${esc(r.title)}</strong></td>
                <td><span class="chip">${esc(r.requester_type)}</span> ${esc(r.requester_name)}</td>
                <td>${esc(r.target_market)}</td>
                <td>${r.spec_file_name ? `<span class="chip" style="color:var(--accent-cyan);border-color:var(--accent-cyan);"><i class="fas fa-file-pdf"></i> ${esc(r.spec_file_name)}</span>` : '<span class="text-muted">—</span>'}</td>
                <td>${fmtIDR(r.target_price)}</td>
                <td><strong>${r.target_tkdn}%</strong></td>
                <td>${esc(r.deadline||'—')}</td>
                <td>${statusBadge(r.status)}</td>
                <td style="white-space:nowrap;">
                  <button class="btn btn-sm btn-ghost" onclick="viewProjectRequestDetail('${r.id}')" title="Detail"><i class="fas fa-eye"></i></button>
                  <button class="btn btn-sm btn-ghost" onclick="showEditProjectRequestModal('${r.id}')" title="Edit"><i class="fas fa-pen"></i></button>
                  <button class="btn btn-sm btn-danger" onclick="deleteProjectRequest('${r.id}')" title="Hapus"><i class="fas fa-trash"></i></button>
                  ${r.status.includes('Pending') ? `<button class="btn btn-sm btn-success" onclick="approveRequestToGate1('${r.id}')"><i class="fas fa-check"></i> Gate 1</button>` : ''}
                </td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>`}
    </div>
  `;
}

function showAddProjectRequestModal() {
  uploadedSpecFileName = '';
  openModal('Form Permohonan Proyek Baru', `
    <form onsubmit="saveProjectRequest(event)">
      <div class="form-row">
        <div class="form-group"><label>Tipe Pengaju *</label>
          <select id="req_type" required><option value="Marketing">Marketing</option><option value="PJT">PJT</option></select>
        </div>
        <div class="form-group"><label>Nama Pengaju (PIC) *</label><input type="text" id="req_name" required /></div>
      </div>
      <div class="form-group"><label>Judul Proyek / Nama Alkes *</label><input type="text" id="req_title" required /></div>
      <div class="form-row">
        <div class="form-group"><label>Target Pasar *</label><input type="text" id="req_market" required /></div>
        <div class="form-group"><label>Estimasi Kuantitas *</label><input type="text" id="req_qty" placeholder="150 Unit" required /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Target Harga Jual (IDR) *</label>
          <input type="text" id="req_price" class="formatted-number" placeholder="100.000.000" 
                 oninput="handleNumberInput(event)" inputmode="numeric" required />
        </div>
        <div class="form-group"><label>Target TKDN (%) *</label><input type="number" id="req_tkdn" value="40" min="0" max="100" required /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Deadline Target *</label><input type="date" id="req_deadline" required /></div>
        <div class="form-group"><label>Prioritas *</label>
          <select id="req_priority"><option>Tinggi</option><option selected>Sedang</option><option>Rendah</option></select>
        </div>
      </div>
      <div class="form-group"><label>Upload Dokumen Spesifikasi Teknis</label>
        <div class="upload-area" onclick="document.getElementById('spec_file_input').click()">
          <i class="fas fa-file-arrow-up" style="font-size:32px;color:var(--accent-blue);margin-bottom:8px;"></i>
          <div id="uploadStatusText" style="font-size:13px;color:var(--text-secondary);">Klik untuk mengunggah berkas</div>
          <small class="text-muted">PDF, DOCX, XLSX (Maks. 15MB)</small>
          <input type="file" id="spec_file_input" accept=".pdf,.docx,.xlsx" style="display:none;" onchange="handleSpecFileUpload(event)" />
        </div>
      </div>
      <div class="form-group"><label>Deskripsi Spesifikasi Teknis *</label><textarea id="req_desc" required></textarea></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px;">
        <button type="button" class="btn btn-ghost" onclick="closeModal()">Batal</button>
        <button type="submit" class="btn btn-primary"><i class="fas fa-paper-plane"></i> Submit</button>
      </div>
    </form>
  `);
}

async function saveProjectRequest(e) {
  e.preventDefault();
  const code = genCode('REQ', APP.projectRequests, 'request_code');
  const payload = {
    request_code: code,
    requester_type: document.getElementById('req_type').value,
    requester_name: document.getElementById('req_name').value,
    title: document.getElementById('req_title').value,
    target_market: document.getElementById('req_market').value,
    estimated_quantity: document.getElementById('req_qty').value,
    target_price: parseFormattedNumber(document.getElementById('req_price').value),
    target_tkdn: parseInt(document.getElementById('req_tkdn').value)||0,
    deadline: document.getElementById('req_deadline').value || null,
    priority: document.getElementById('req_priority').value,
    description: document.getElementById('req_desc').value,
    spec_file_name: uploadedSpecFileName || null,
    spec_uploaded_at: uploadedSpecFileName ? new Date().toISOString() : null,
    status: 'Pending Gate 1'
  };
  showLoading(true);
  const res = await sbInsert('project_requests', payload);
  showLoading(false);
  if (res) {
    toast(`Permohonan "${payload.title}" berhasil dikirim!`, 'success');
    closeModal();
    navigate('project-request');
  }
}

function showEditProjectRequestModal(id) {
  const r = APP.projectRequests.find(x => x.id === id);
  if (!r) return;
  openModal(`Edit Permohonan: ${r.request_code}`, `
    <form onsubmit="updateProjectRequest(event,'${id}')">
      <div class="form-group"><label>Judul Proyek *</label><input type="text" id="e_title" value="${esc(r.title)}" required /></div>
      <div class="form-row">
        <div class="form-group"><label>Target Harga</label>
          <input type="text" id="e_price" class="formatted-number" value="${formatNumber(r.target_price)}" 
                 oninput="handleNumberInput(event)" inputmode="numeric" />
        </div>
        <div class="form-group"><label>Target TKDN (%)</label><input type="number" id="e_tkdn" value="${r.target_tkdn}" /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Deadline</label><input type="date" id="e_deadline" value="${esc(r.deadline||'')}" /></div>
        <div class="form-group"><label>Prioritas</label>
          <select id="e_priority">
            ${['Tinggi','Sedang','Rendah'].map(p=>`<option ${r.priority===p?'selected':''}>${p}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="form-group"><label>Status</label>
        <select id="e_status" ${r.status==='Approved Gate 1'?'disabled':''}>
          <option ${r.status==='Pending Gate 1'?'selected':''}>Pending Gate 1</option>
          <option ${r.status==='Ditolak'?'selected':''}>Ditolak</option>
          ${r.status==='Approved Gate 1' ? '<option selected>Approved Gate 1</option>' : ''}
        </select>
        <small class="text-muted" style="font-size:11px;display:block;margin-top:4px;">
          ℹ️ Untuk approve ke Gate 1, gunakan tombol "Gate 1" di tabel.
        </small>
      </div>
      <div class="form-group"><label>Deskripsi</label><textarea id="e_desc">${esc(r.description||'')}</textarea></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px;">
        <button type="button" class="btn btn-ghost" onclick="closeModal()">Batal</button>
        <button type="submit" class="btn btn-primary"><i class="fas fa-save"></i> Update</button>
      </div>
    </form>
  `);
}

async function updateProjectRequest(e, id) {
  e.preventDefault();
  const payload = {
    title: document.getElementById('e_title').value,
    target_price: parseFormattedNumber(document.getElementById('e_price').value),
    target_tkdn: parseInt(document.getElementById('e_tkdn').value)||0,
    deadline: document.getElementById('e_deadline').value || null,
    priority: document.getElementById('e_priority').value,
    status: document.getElementById('e_status').value,
    description: document.getElementById('e_desc').value
  };
  showLoading(true);
  const res = await sbUpdate('project_requests', id, payload);
  showLoading(false);
  if (res) { toast('Permohonan diperbarui!', 'success'); closeModal(); navigate('project-request'); }
}

async function deleteProjectRequest(id) {
  const r = APP.projectRequests.find(x => x.id === id);
  if (!r) return;
  
  const relatedProducts = APP.products.filter(p => p.request_id === id);
  const productIds = relatedProducts.map(p => p.id);
  const relatedVendors = APP.vendorSourcing.filter(v => productIds.includes(v.product_id));
  const vendorIds = relatedVendors.map(v => v.id);
  
  let confirmMsg = `Hapus permohonan "${r.title}"?`;
  if (relatedProducts.length > 0 || relatedVendors.length > 0) {
    confirmMsg += `\n\n⚠️ Data terkait yang akan ikut terhapus:`;
    if (relatedProducts.length > 0) confirmMsg += `\n• ${relatedProducts.length} produk R&D`;
    if (relatedVendors.length > 0) confirmMsg += `\n• ${relatedVendors.length} vendor + spec + analisa`;
    confirmMsg += `\n\nData tidak bisa dikembalikan.`;
  }
  
  if (!confirm(confirmMsg)) return;

  showLoading(true);
  
  try {
    if (vendorIds.length > 0) {
      await sb.from('requirement_gaps').delete().in('sourcing_id', vendorIds);
      await sb.from('vendor_specs').delete().in('sourcing_id', vendorIds);
      await sb.from('analysis_results').delete().in('sourcing_id', vendorIds);
      await sb.from('approved_vendors').delete().in('sourcing_id', vendorIds);
      await sb.from('vendor_sourcing').delete().in('id', vendorIds);
    }
    
    if (productIds.length > 0) {
      await sb.from('project_requirements').delete().in('product_id', productIds);
      await sb.from('product_timeline').delete().in('product_id', productIds);
      await sb.from('dual_bom').delete().in('product_id', productIds);
      await sb.from('lab_tests').delete().in('product_id', productIds);
      await sb.from('risk_dossiers').delete().in('product_id', productIds);
      await sb.from('nie_registrations').delete().in('product_id', productIds);
      await sb.from('assembly_lines').delete().in('product_id', productIds);
      await sb.from('post_market').delete().in('product_id', productIds);
      await sb.from('prototype_cad').delete().in('product_id', productIds);
      await sb.from('cpbakb_certifications').delete().in('product_id', productIds);
      await sb.from('tkdn_surveys').delete().in('product_id', productIds);
      await sb.from('products').delete().in('id', productIds);
    }
    
    const ok = await sbDelete('project_requests', id);
    
    if (ok && productIds.includes(APP.selectedProductId)) {
      APP.selectedProductId = null;
    }
    
    showLoading(false);
    
    if (ok) {
      const summary = [];
      if (relatedProducts.length > 0) summary.push(`${relatedProducts.length} produk`);
      if (relatedVendors.length > 0) summary.push(`${relatedVendors.length} vendor`);
      const extra = summary.length > 0 ? ` + ${summary.join(' + ')}` : '';
      toast(`✅ Permohonan${extra} berhasil dihapus`, 'success');
      navigate('project-request');
    }
  } catch (err) {
    showLoading(false);
    console.error('Delete cascade error:', err);
    toast('Gagal hapus: ' + err.message, 'error');
  }
}

function viewProjectRequestDetail(reqId) {
  const r = APP.projectRequests.find(x => x.id === reqId);
  if (!r) return;
  openModal(`Detail: ${r.request_code}`, `
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:16px;font-size:13px;">
      <div><span class="text-muted">Judul:</span><br/><strong>${esc(r.title)}</strong></div>
      <div><span class="text-muted">Status:</span><br/>${statusBadge(r.status)}</div>
      <div><span class="text-muted">Pengaju:</span><br/><strong>${esc(r.requester_name)} (${esc(r.requester_type)})</strong></div>
      <div><span class="text-muted">Target Pasar:</span><br/><strong>${esc(r.target_market)}</strong></div>
      <div><span class="text-muted">Estimasi Qty:</span><br/><strong>${esc(r.estimated_quantity||'-')}</strong></div>
      <div><span class="text-muted">Target Harga:</span><br/><strong>${fmtIDR(r.target_price)}</strong></div>
      <div><span class="text-muted">Target TKDN:</span><br/><strong>${r.target_tkdn}%</strong></div>
      <div><span class="text-muted">Deadline:</span><br/><strong>${esc(r.deadline||'-')}</strong></div>
    </div>

    <div style="border-top:1px solid var(--border-color);padding-top:12px;margin-bottom:16px;">
      <div style="font-weight:600;font-size:13px;margin-bottom:8px;">📎 Dokumen Spesifikasi:</div>
      ${r.spec_file_name ? `
        <div class="file-card">
          <i class="fas fa-file-pdf file-icon"></i>
          <div class="file-info">
            <div class="file-name">${esc(r.spec_file_name)}</div>
            <div class="file-meta">
              ${r.spec_file_size ? (r.spec_file_size/1024).toFixed(0)+' KB' : ''}
              ${r.spec_uploaded_at ? ' · Uploaded: '+new Date(r.spec_uploaded_at).toLocaleDateString('id-ID') : ''}
            </div>
          </div>
          <button class="btn btn-sm btn-danger" onclick="deleteSpecFile('${r.id}')" title="Hapus file">
            <i class="fas fa-trash"></i>
          </button>
          <button class="btn btn-sm btn-ghost" onclick="closeModal();showReuploadSpecModal('${r.id}')" title="Re-upload">
            <i class="fas fa-sync-alt"></i>
          </button>
        </div>
      ` : `
        <div style="padding:10px;background:var(--bg-input);border-radius:8px;text-align:center;">
          <span class="text-muted" style="font-size:12px;">Belum ada dokumen</span>
          <br/>
          <button class="btn btn-sm btn-primary" style="margin-top:8px;" 
                  onclick="closeModal();showReuploadSpecModal('${r.id}')">
            <i class="fas fa-upload"></i> Upload Sekarang
          </button>
        </div>
      `}
    </div>

    <div style="border-top:1px solid var(--border-color);padding-top:12px;">
      <span class="text-muted">Deskripsi:</span>
      <p style="background:var(--bg-input);padding:10px;border-radius:8px;margin-top:4px;font-size:12px;">${esc(r.description||'-')}</p>
    </div>
    <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:16px;">
      <button class="btn btn-ghost" onclick="closeModal()">Tutup</button>
      ${r.status.includes('Pending') ? `<button class="btn btn-success" onclick="closeModal();approveRequestToGate1('${r.id}');"><i class="fas fa-check"></i> Proses Gate 1</button>` : ''}
    </div>
  `);
}

async function deleteSpecFile(requestId) {
  if (!confirm('Hapus dokumen spesifikasi ini?\n\nFile tidak bisa dikembalikan.')) return;
  showLoading(true);
  await sbUpdate('project_requests', requestId, {
    spec_file_name: null,
    spec_file_url: null,
    spec_file_size: null,
    spec_file_type: null,
    spec_uploaded_at: null
  });
  showLoading(false);
  toast('Dokumen spesifikasi dihapus', 'success');
  closeModal();
  navigate('project-request');
}

function showReuploadSpecModal(requestId) {
  const r = APP.projectRequests.find(x => x.id === requestId);
  if (!r) return;

  openModal(`📥 Re-upload Dokumen Spesifikasi`, `
    <div style="font-size:12px;color:var(--text-secondary);margin-bottom:12px;
                padding:10px;background:var(--bg-input);border-radius:8px;">
      <strong>Request:</strong> ${esc(r.request_code)} — ${esc(r.title)}
    </div>

    <div class="upload-area" onclick="document.getElementById('reupload_input').click()">
      <i class="fas fa-file-arrow-up" style="font-size:32px;color:var(--accent-blue);margin-bottom:8px;"></i>
      <div id="reupload_status" style="font-size:13px;">Klik untuk memilih file baru</div>
      <small class="text-muted">PDF, DOCX, XLSX (Maks. 15MB)</small>
      <input type="file" id="reupload_input" accept=".pdf,.docx,.xlsx" style="display:none;"
             onchange="handleReuploadFile(event,'${requestId}')" />
    </div>

    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px;">
      <button class="btn btn-ghost" onclick="closeModal()">Batal</button>
      <button class="btn btn-primary" id="btn_reupload" disabled onclick="confirmReupload('${requestId}')">
        <i class="fas fa-save"></i> Simpan File Baru
      </button>
    </div>
  `);
  window._reuploadFile = null;
}

function handleReuploadFile(e, requestId) {
  const f = e.target.files[0];
  if (!f) return;
  window._reuploadFile = f;
  document.getElementById('reupload_status').innerHTML =
    `<span style="color:var(--accent-green);font-weight:600;">
      <i class="fas fa-file-check"></i> ${esc(f.name)} (${(f.size/1024).toFixed(0)} KB)
    </span>`;
  document.getElementById('btn_reupload').disabled = false;
}

async function confirmReupload(requestId) {
  const f = window._reuploadFile;
  if (!f) return toast('Tidak ada file', 'error');

  showLoading(true);
  const res = await sbUpdate('project_requests', requestId, {
    spec_file_name: f.name,
    spec_file_size: f.size,
    spec_file_type: f.type || 'application/pdf',
    spec_uploaded_at: new Date().toISOString()
  });
  showLoading(false);

  if (res) {
    toast(`✅ Dokumen "${f.name}" berhasil di-upload`, 'success');
    closeModal();
    navigate('project-request');
  }
}

async function approveRequestToGate1(reqId) {
  const r = APP.projectRequests.find(x => x.id === reqId);
  if (!r) return;
  if (!confirm(`Approve permohonan "${r.title}" ke Gate 1?\n\nProduk R&D baru akan dibuat otomatis dengan 9 fase (Tahap 0–8).`)) return;

  showLoading(true);
  await sbUpdate('project_requests', reqId, { status: 'Approved Gate 1' });

  const productCode = genCode('RND', APP.products, 'product_code');
  const prod = await sbInsert('products', {
    product_code: productCode, request_id: r.id, name: r.title,
    risk_class: 'Kelas IIa', current_stage: 0, completion: 0,
    rnd_target_tkdn: r.target_tkdn, user_rnd_days: 175,
    ai_calculated_days: 175, feasibility_status: 'REALISTIS',
    // v5.3 — auto-fill PIC Product dari requester
    product_pic: r.requester_name,
    product_pic_role: 'PIC ' + (r.requester_type || 'PJT')
  });
  if (prod) {
    const timelineRows = PHASES_MASTER.map(p => ({
      product_id: prod.id, phase_order: p.order, phase_name: p.name,
      status: p.order === 0 ? 'In Progress' : 'Menunggu',
      start_date: p.order === 0 ? todayStr() : null
    }));
    await sb.from('product_timeline').insert(timelineRows);
    APP.selectedProductId = prod.id;
    toast(`✅ Request disetujui. Produk ${productCode} dibuat (9 fase)!`, 'success');
  }
  showLoading(false);
  navigate('gate-approval');
}

// ================================================================
// VIEW 3: GATE APPROVAL
// ================================================================
async function renderGateApproval(el) {
  const product = getSelectedProduct();
  if (!product) {
    el.innerHTML = `<div class="card">${emptyState('Belum ada produk R&D. Approve permohonan terlebih dahulu.','fa-lock')}</div>`;
    return;
  }

  const req = APP.projectRequests.find(r => r.id === product.request_id);
  const pjtEstimate = req ? calculatePJTDays(req) : null;
  const picOptions = ['Fery','Andi','Budi','Citra','Dewi','Eko','Fajar'];

  el.innerHTML = `
    ${stageProgressBar()}
    <div class="section-toolbar">
      <div class="left">
        <span class="chip"><i class="fas fa-lock"></i> Gate Lock 1 Approval</span>
        ${productSelector()}
      </div>
    </div>

    <div class="card" style="margin-bottom:20px;">
      <div class="card-header">
        <h3><i class="fas fa-lock" style="color:var(--accent-yellow);"></i> Gate Lock 1 — 3 Sumber Estimasi</h3>
      </div>

      <div class="grid-3" style="margin-bottom:20px;">
        <div class="estimation-card pjt">
          <div class="est-label" style="color:var(--accent-orange);">📥 Estimasi PJT Request</div>
          <div class="est-value" style="color:var(--accent-orange);">${pjtEstimate || '—'}</div>
          <div class="est-unit">hari</div>
          <div class="est-sub">${req ? 'Deadline: '+(req.deadline||'-') : 'Belum ada request'}</div>
        </div>
        <div class="estimation-card rnd">
          <div class="est-label" style="color:var(--accent-blue);">🔧 Estimasi RND</div>
          <div class="est-value" style="color:var(--accent-blue);">${product.user_rnd_days || '—'}</div>
          <div class="est-unit">hari</div>
          <div class="est-sub">Input manual tim R&D</div>
        </div>
        <div class="estimation-card system">
          <div class="est-label" style="color:var(--accent-cyan);">🤖 Analisa System</div>
          <div class="est-value" style="color:var(--accent-cyan);">${product.ai_calculated_days || '—'}</div>
          <div class="est-unit">hari</div>
          <div class="est-sub">SLA benchmark regulasi BPFK</div>
        </div>
      </div>

      <form onsubmit="updateGateLock1(event)">
        <div class="form-row">
          <div class="form-group"><label>Kelas Risiko Alkes *</label>
            <select id="g_risk_class" onchange="recalculateAIBenchmark()">
              ${Object.keys(BENCHMARK_SLA).map(k => `<option ${product.risk_class===k?'selected':''}>${k}</option>`).join('')}
            </select>
          </div>
          <div class="form-group"><label>Estimasi RND (Hari) *</label>
            <input type="number" id="g_input_days" value="${product.user_rnd_days || 175}" oninput="recalculateAIBenchmark()" required />
          </div>
        </div>

        <div class="form-group">
          <label>Estimasi PJT dari Deadline (Hari)</label>
          <input type="number" id="g_pjt_days" value="${pjtEstimate || ''}" readonly style="opacity:0.7;" />
        </div>

        <div id="aiBenchmarkResult" style="background:var(--bg-input);padding:16px;border-radius:8px;margin-bottom:16px;"></div>

        <!-- PIC R&D ASSIGNMENT -->
        <div style="padding:14px;background:var(--bg-input);border-radius:8px;margin-bottom:16px;border-left:3px solid var(--accent-purple);">
          <div style="font-weight:600;font-size:13px;margin-bottom:10px;">
            <i class="fas fa-user-tie" style="color:var(--accent-purple);"></i> Assignment PIC R&D
          </div>
          <div class="form-row">
            <div class="form-group" style="margin-bottom:0;">
              <label>PIC R&D (Penanggung Jawab) *</label>
              <select id="g_rnd_pic" required>
                <option value="">— Pilih PIC R&D —</option>
                ${picOptions.map(n => `<option ${product.rnd_pic === n ? 'selected' : ''}>${n}</option>`).join('')}
              </select>
              <small class="text-muted" style="font-size:11px;display:block;margin-top:4px;">
                👤 Bertanggung jawab menjalankan pipeline 0–8 (termasuk Survey TKDN)
              </small>
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label>Peran / Role</label>
              <select id="g_rnd_role">
                ${['R&D Engineer','Senior R&D Engineer','R&D Manager','Product Manager','Teknisi R&D']
                  .map(r => `<option ${product.rnd_pic_role === r ? 'selected' : ''}>${r}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="form-group" style="margin-top:12px;margin-bottom:0;">
            <label>Email PIC R&D (opsional)</label>
            <input type="email" id="g_rnd_email" 
                   value="${esc(product.rnd_pic_email || '')}" 
                   placeholder="nama@nab-erp.com" />
          </div>
        </div>

        <!-- PIC PRODUCT INFO (read-only dari request) -->
        <div style="padding:14px;background:var(--bg-input);border-radius:8px;margin-bottom:16px;border-left:3px solid var(--accent-orange);">
          <div style="font-weight:600;font-size:13px;margin-bottom:8px;">
            <i class="fas fa-user-tag" style="color:var(--accent-orange);"></i> PIC Product (Otomatis dari PJT/Marketing)
          </div>
          <div style="font-size:12px;color:var(--text-secondary);">
            <strong>${esc(req?.requester_name || '-')}</strong>
            <span class="chip" style="margin-left:6px;">${esc(req?.requester_type || 'PJT')}</span>
          </div>
          <small class="text-muted" style="font-size:11px;display:block;margin-top:6px;">
            ℹ️ PIC Product berbeda dengan PIC R&D. PIC Product adalah penanggung jawab komersial dari sisi Marketing/PJT.
          </small>
        </div>

        <div class="form-group">
          <label>Pilih Estimasi Final untuk Pipeline *</label>
          <select id="g_final_choice" required>
            <option value="rnd">🔧 Gunakan Estimasi RND (${product.user_rnd_days || 175} hari)</option>
            <option value="system">🤖 Gunakan Analisa System (${product.ai_calculated_days || 175} hari)</option>
            <option value="pjt">📥 Gunakan Estimasi PJT (${pjtEstimate || '—'} hari)</option>
            <option value="average">⚖️ Rata-rata Ketiganya</option>
          </select>
        </div>

        <div style="display:flex;justify-content:flex-end;">
          <button type="submit" class="btn btn-primary"><i class="fas fa-save"></i> Kunci Gate 1 & Mulai Tahap 0</button>
        </div>
      </form>
    </div>
  `;
  recalculateAIBenchmark();
}

function recalculateAIBenchmark() {
  const rc = document.getElementById('g_risk_class').value;
  const days = parseInt(document.getElementById('g_input_days').value) || 120;
  const res = calculateAIRationalTimeline(rc, days);
  document.getElementById('aiBenchmarkResult').innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:10px;">
      <div><span class="text-muted">Hasil Evaluasi AI:</span><br/>${statusBadge(res.feasibility)}</div>
      <div style="text-align:right;"><span class="text-muted">Rekomendasi Durasi AI:</span><br/>
        <strong style="font-size:18px;color:var(--accent-cyan);">${res.aiDays} Hari</strong>
      </div>
    </div>
    <p style="font-size:12px;color:var(--text-secondary);margin-bottom:12px;">Catatan AI: ${esc(res.riskNote)}</p>
    <div style="font-weight:600;font-size:12px;margin-bottom:6px;">Rincian Durasi Per Fase (9 Tahap):</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:11px;">
      ${res.breakdown.map(b => `<div style="background:var(--bg-card);padding:6px 10px;border-radius:4px;">${esc(b.phaseName)}: <strong>${b.durationDays} hr</strong></div>`).join('')}
    </div>
  `;
}

async function updateGateLock1(e) {
  e.preventDefault();
  const p = getSelectedProduct();
  if (!p) return;

  const rc = document.getElementById('g_risk_class').value;
  const rndDays = parseInt(document.getElementById('g_input_days').value) || 0;
  const pjtDays = parseInt(document.getElementById('g_pjt_days').value) || 0;
  const res = calculateAIRationalTimeline(rc, rndDays);
  const choice = document.getElementById('g_final_choice').value;
  const rndPic = document.getElementById('g_rnd_pic').value;

  if (!rndPic) {
    toast('❌ PIC R&D wajib diisi!', 'error');
    return;
  }

  let finalDays;
  switch (choice) {
    case 'rnd': finalDays = rndDays; break;
    case 'system': finalDays = res.aiDays; break;
    case 'pjt': finalDays = pjtDays || rndDays; break;
    case 'average':
      const values = [rndDays, res.aiDays, pjtDays].filter(v => v > 0);
      finalDays = Math.round(values.reduce((s,v)=>s+v, 0) / values.length);
      break;
    default: finalDays = rndDays;
  }

  const req = APP.projectRequests.find(r => r.id === p.request_id);

  showLoading(true);
  await sbUpdate('products', p.id, {
    risk_class: rc,
    user_rnd_days: rndDays,
    pjt_estimation_days: pjtDays || null,
    ai_calculated_days: res.aiDays,
    system_estimation_days: res.aiDays,
    final_estimation_days: finalDays,
    feasibility_status: res.feasibility,
    // PIC R&D
    rnd_pic: rndPic,
    rnd_pic_role: document.getElementById('g_rnd_role').value || 'R&D Engineer',
    rnd_pic_email: document.getElementById('g_rnd_email').value || null,
    // PIC Product (dari request, immutable)
    product_pic: req?.requester_name || null,
    product_pic_role: req?.requester_type ? 'PIC ' + req.requester_type : 'PIC PJT'
  });
  showLoading(false);
  toast(`✅ Gate Lock 1 disimpan. PIC R&D: ${rndPic} · Estimasi: ${finalDays} hari.`, 'success');
  navigate('sourcing-vendor');
}

// ================================================================
// VIEW 4: SOURCING VENDOR (Tahap 0)
// ================================================================
async function renderSourcingVendor(el, list) {
  const product = getSelectedProduct();
  if (!product) { el.innerHTML = `<div class="card">${emptyState('Belum ada produk','fa-truck')}</div>`; return; }
  const vendors = (list || APP.vendorSourcing).filter(v => v.product_id === product.id);
  const reqCount = APP.projectRequirements.filter(r => r.product_id === product.id).length;

  el.innerHTML = `
    ${stageProgressBar()}
    <div class="section-toolbar">
      <div class="left">
        <span class="chip"><i class="fas fa-truck-field"></i> Tahap 0: Sourcing Impor</span>
        ${productSelector()}
        <span class="chip" style="color:${reqCount > 0 ? 'var(--accent-green)' : 'var(--accent-yellow)'};border-color:${reqCount > 0 ? 'var(--accent-green)' : 'var(--accent-yellow)'};">
          <i class="fas fa-list-check"></i> ${reqCount} Requirement Marketing
        </span>
      </div>
      <div class="right">
        <button class="btn btn-ghost btn-sm" onclick="showUploadReqModal('${product.id}')">
          <i class="fas fa-upload"></i> Upload Requirement
        </button>
        <button class="btn btn-primary btn-sm" onclick="showAddVendorModal()"><i class="fas fa-plus"></i> Tambah Vendor</button>
        ${vendors.length >= 2
          ? nextStageButton(0, 'Lanjut ke Tahap 1 (Prototype & CAD)')
          : '<span class="chip" style="color:var(--accent-yellow);"><i class="fas fa-info-circle"></i> Butuh min. 2 vendor</span>'}
      </div>
    </div>

    <div class="card" style="margin-bottom:20px;">
      <div class="card-header"><h3>🔍 Evaluasi Candidate Vendor (Min. 2)</h3>
        <span class="chip">${vendors.length} Vendor</span>
      </div>
      ${vendors.length === 0 ? emptyState('Belum ada vendor. Tambah minimal 2 kandidat impor.') : `
      <div class="table-wrap">
        <table>
          <thead><tr>
            <th>Kode</th>
            <th>Vendor / Negara</th>
            <th>Checklist</th>
            <th>Harga</th>
            <th>Analisa Spec</th>
            <th>Skor Total</th>
            <th>Klasifikasi</th>
            <th>Aksi</th>
          </tr></thead>
          <tbody>
            ${vendors.map(v => {
              const specCount = APP.vendorSpecs.filter(s => s.sourcing_id === v.id).length;
              const analysis = APP.analysisResults.find(a => a.sourcing_id === v.id);
              const scores = calculateVendorClassification(v, analysis);
              
              return `
              <tr>
                <td><strong>${esc(v.sourcing_code||'-')}</strong></td>
                <td>
                  <strong>${esc(v.vendor_name)}</strong><br/>
                  <small class="text-muted">${esc(v.country)}</small>
                </td>
                <td>
                  <div class="score-bar">
                    <span style="font-size:10px;font-weight:600;min-width:32px;">${scores.checklistScore}%</span>
                    <div class="bar"><div style="width:${scores.checklistScore}%;"></div></div>
                  </div>
                </td>
                <td>
                  ${fmtIDR(v.offered_total_price)}
                  <br/>
                  <small class="${v.variance_cost<=0?'text-secondary':'text-muted'}">
                    Δ ${fmtIDR(v.variance_cost)}
                  </small>
                  <div class="score-bar" style="margin-top:4px;">
                    <span style="font-size:10px;font-weight:600;min-width:32px;">${scores.priceScore}%</span>
                    <div class="bar"><div style="width:${scores.priceScore}%;"></div></div>
                  </div>
                </td>
                <td>
                  ${analysis 
                    ? `<span class="chip" style="background:${scores.specScore>=75?'rgba(52,211,153,0.15)':'rgba(251,191,36,0.15)'};color:${scores.specScore>=75?'var(--accent-green)':'var(--accent-yellow)'};">
                        ${scores.specScore}% Match
                      </span>
                      ${analysis.critical_count > 0 ? `<br/><small style="color:var(--accent-red);font-size:10px;">⚠️ ${analysis.critical_count} critical</small>` : ''}`
                    : `<span class="text-muted" style="font-size:11px;">Belum dianalisa ${specCount > 0 ? `(${specCount} spec)` : ''}</span>`}
                </td>
                <td>
                  <div style="text-align:center;">
                    <div style="font-size:22px;font-weight:800;color:${scores.overallScore>=75?'var(--accent-green)':scores.overallScore>=55?'var(--accent-yellow)':'var(--accent-red)'};">
                      ${scores.overallScore}
                    </div>
                    <div style="font-size:9px;color:var(--text-muted);">/ 100</div>
                  </div>
                </td>
                <td>${classifBadge(scores.classification)}</td>
                <td style="white-space:nowrap;">
                  <button class="btn btn-sm btn-ghost" onclick="showEditVendorModal('${v.id}')" title="Lihat & Edit Klasifikasi">
                    <i class="fas fa-clipboard-list"></i>
                  </button>
                  <button class="btn btn-sm btn-primary" onclick="showAnalysisModal('${v.id}')" title="Analisa Spec">
                    <i class="fas fa-microscope"></i>
                  </button>
                  ${!v.is_approved_avl
                    ? `<button class="btn btn-sm btn-success" onclick="approveVendorToAVL('${v.id}')" title="Approve AVL"><i class="fas fa-check"></i></button>`
                    : '<span class="chip" style="color:var(--accent-green);"><i class="fas fa-check-circle"></i></span>'}
                  <button class="btn btn-sm btn-danger" onclick="deleteVendor('${v.id}')"><i class="fas fa-trash"></i></button>
                </td>
              </tr>
            `}).join('')}
          </tbody>
        </table>
      </div>`}
    </div>
    ${vendors.length >= 2 ? `
      <div class="card" style="border-color:var(--accent-blue);">
        <div class="card-header"><h3><i class="fas fa-gemini-custom gemini-gradient"></i> Panduan Analisa Vendor</h3></div>
        <p style="font-size:13px;line-height:1.6;color:var(--text-secondary);">
          Klik <strong>🔬 Analisa</strong> untuk upload spec (CSV) dan jalankan rule-based analyzer. Klik <strong>📋</strong> untuk lihat & edit checklist. Minimal 2 vendor harus di-approve ke AVL sebelum lanjut ke <strong>Tahap 1 (Prototype & CAD)</strong>.
        </p>
      </div>` : ''}
  `;
}

function showAddVendorModal() {
  const p = getSelectedProduct();
  if (!p) return toast('Pilih produk dulu','error');

  const req = APP.projectRequests.find(r => r.id === p.request_id);
  const targetPrice = req?.target_price || 0;

  openModal('Input Candidate Vendor Impor (Tahap 0)', `
    <form onsubmit="saveVendor(event)">
      <div class="form-row">
        <div class="form-group"><label>Nama Vendor *</label><input type="text" id="v_name" required /></div>
        <div class="form-group"><label>Negara *</label><input type="text" id="v_country" required /></div>
      </div>

      <div class="form-group">
        <label style="margin-bottom:8px;">📋 Checklist Kelengkapan Vendor (Required)</label>
        <div class="checklist-grid">
          <label class="checklist-item">
            <input type="checkbox" id="chk_company" checked />
            <span style="flex:1;">Company Profile</span>
            <span class="required-tag">REQ</span>
          </label>
          <label class="checklist-item">
            <input type="checkbox" id="chk_regulatory" checked />
            <span style="flex:1;">Dokumen Regulasi</span>
            <span class="required-tag">REQ</span>
          </label>
          <label class="checklist-item">
            <input type="checkbox" id="chk_mfg" checked />
            <span style="flex:1;">Pabrikan Asli</span>
            <span class="required-tag">REQ</span>
          </label>
          <label class="checklist-item">
            <input type="checkbox" id="chk_part" checked />
            <span style="flex:1;">Ada Harga per Part</span>
            <span class="required-tag">REQ</span>
          </label>
          <label class="checklist-item">
            <input type="checkbox" id="chk_bom" checked />
            <span style="flex:1;">Ada BOM</span>
            <span class="required-tag">REQ</span>
          </label>
          <label class="checklist-item">
            <input type="checkbox" id="chk_skd" />
            <span style="flex:1;">Bisa SKD</span>
            <span class="required-tag">REQ</span>
          </label>
          <label class="checklist-item">
            <input type="checkbox" id="chk_ce" />
            <span style="flex:1;">CE Certified</span>
            <span class="required-tag">REQ</span>
          </label>
        </div>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>Total Harga Penawaran (IDR) *</label>
          <input type="text" id="v_total" class="formatted-number" 
                 placeholder="100.000.000" required 
                 oninput="handleNumberInput(event)" 
                 inputmode="numeric" />
        </div>
        <div class="form-group">
          <label>Estimasi Anggaran Request (Auto dari Target Harga)</label>
          <input type="text" id="v_est" class="formatted-number" 
                 value="${formatNumber(targetPrice)}" 
                 oninput="handleNumberInput(event)" 
                 inputmode="numeric" />
        </div>
      </div>

      <div class="form-group">
        <label>Ringkasan Spek (AI Summary)</label>
        <textarea id="v_sum">Vendor kandidat dengan kelengkapan dokumen sesuai checklist.</textarea>
      </div>

      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px;">
        <button type="button" class="btn btn-ghost" onclick="closeModal()">Batal</button>
        <button type="submit" class="btn btn-primary"><i class="fas fa-save"></i> Simpan Vendor</button>
      </div>
    </form>
  `);
}

async function saveVendor(e) {
  e.preventDefault();
  const p = getSelectedProduct();
  const code = genCode('VSRC', APP.vendorSourcing, 'sourcing_code');
  const total = parseFormattedNumber(document.getElementById('v_total').value);
  const est = parseFormattedNumber(document.getElementById('v_est').value);

  const payload = {
    sourcing_code: code,
    product_id: p.id,
    vendor_name: document.getElementById('v_name').value,
    country: document.getElementById('v_country').value,
    company_profile: document.getElementById('chk_company').checked ? 'YES' : 'NO',
    regulatory_docs: document.getElementById('chk_regulatory').checked ? 'YES' : 'NO',
    is_manufacturer: document.getElementById('chk_mfg').checked ? 'YES' : 'NO',
    has_price_per_part: document.getElementById('chk_part').checked ? 'YES' : 'NO',
    has_bom: document.getElementById('chk_bom').checked ? 'YES' : 'NO',
    can_skd: document.getElementById('chk_skd').checked ? 'YES' : 'NO',
    has_ce: document.getElementById('chk_ce').checked ? 'YES' : 'NO',
    offered_total_price: total,
    estimated_request_price: est,
    variance_cost: total - est,
    estimated_bom_cost: total * 0.85,
    ai_extracted_summary: document.getElementById('v_sum').value,
    ai_match_result: 'Pending Analysis',
    ai_status: 'Pending',
    classification: 'PENDING'
  };

  showLoading(true);
  const res = await sbInsert('vendor_sourcing', payload);
  showLoading(false);
  if (res) {
    toast('Vendor ditambahkan! Klik 🔬 Analisa untuk verifikasi spec.', 'success');
    closeModal();
    navigate('sourcing-vendor');
  }
}

async function deleteVendor(id) {
  const v = APP.vendorSourcing.find(x => x.id === id);
  if (!v) return;
  
  if (!confirm(`Hapus vendor "${v.vendor_name}"?\n\n⚠️ Semua spec, analisa, dan requirement gap terkait akan dihapus juga.`)) return;

  showLoading(true);
  
  try {
    await sb.from('requirement_gaps').delete().eq('sourcing_id', id);
    await sb.from('vendor_specs').delete().eq('sourcing_id', id);
    await sb.from('analysis_results').delete().eq('sourcing_id', id);
    await sb.from('approved_vendors').delete().eq('sourcing_id', id);
    await sbDelete('vendor_sourcing', id);
    
    showLoading(false);
    toast('✅ Vendor + semua data terkait dihapus', 'success');
    navigate('sourcing-vendor');
  } catch (err) {
    showLoading(false);
    console.error('Delete vendor error:', err);
    toast('Gagal hapus: ' + err.message, 'error');
  }
}

async function showEditVendorModal(id) {
  const v = APP.vendorSourcing.find(x => x.id === id);
  if (!v) return toast('Vendor tidak ditemukan', 'error');
  
  const analysis = APP.analysisResults.find(a => a.sourcing_id === id);
  const scores = calculateVendorClassification(v, analysis);
  const notes = buildClassificationNotes(v, analysis, scores);

  openModal(`📋 Klasifikasi & Edit Vendor — ${v.vendor_name}`, `
    <div class="grid-4" style="margin-bottom:20px;">
      <div class="stat-card" style="padding:12px;text-align:center;">
        <div class="stat-label">📋 Checklist</div>
        <div class="stat-value" style="font-size:22px;color:var(--accent-cyan);">${scores.checklistScore}%</div>
      </div>
      <div class="stat-card" style="padding:12px;text-align:center;">
        <div class="stat-label">💰 Harga</div>
        <div class="stat-value" style="font-size:22px;color:var(--accent-orange);">${scores.priceScore}%</div>
      </div>
      <div class="stat-card" style="padding:12px;text-align:center;">
        <div class="stat-label">🔬 Spec</div>
        <div class="stat-value" style="font-size:22px;color:var(--accent-blue);">${scores.specScore}%</div>
      </div>
      <div class="stat-card" style="padding:12px;text-align:center;border-color:${scores.overallScore>=75?'var(--accent-green)':scores.overallScore>=55?'var(--accent-yellow)':'var(--accent-red)'};">
        <div class="stat-label">🎯 Total</div>
        <div class="stat-value" style="font-size:22px;color:${scores.overallScore>=75?'var(--accent-green)':scores.overallScore>=55?'var(--accent-yellow)':'var(--accent-red)'};">${scores.overallScore}</div>
      </div>
    </div>

    <div style="padding:14px;background:var(--bg-input);border-radius:8px;margin-bottom:20px;text-align:center;">
      <div style="font-size:11px;color:var(--text-muted);margin-bottom:8px;">STATUS KLASIFIKASI</div>
      <div style="font-size:20px;">${classifBadge(scores.classification)}</div>
      <div style="font-size:11px;color:var(--text-secondary);margin-top:10px;line-height:1.6;">
        ${esc(notes)}
      </div>
    </div>

    <form onsubmit="updateVendorChecklist(event,'${id}')">
      <div style="font-weight:600;font-size:13px;margin-bottom:10px;">📋 Edit Checklist</div>
      <div class="checklist-grid">
        <label class="checklist-item">
          <input type="checkbox" id="e_company" ${v.company_profile === 'YES' ? 'checked' : ''} />
          <span style="flex:1;">Company Profile</span>
        </label>
        <label class="checklist-item">
          <input type="checkbox" id="e_regulatory" ${v.regulatory_docs === 'YES' ? 'checked' : ''} />
          <span style="flex:1;">Dokumen Regulasi</span>
        </label>
        <label class="checklist-item">
          <input type="checkbox" id="e_mfg" ${v.is_manufacturer === 'YES' ? 'checked' : ''} />
          <span style="flex:1;">Pabrikan Asli</span>
        </label>
        <label class="checklist-item">
          <input type="checkbox" id="e_part" ${v.has_price_per_part === 'YES' ? 'checked' : ''} />
          <span style="flex:1;">Ada Harga per Part</span>
        </label>
        <label class="checklist-item">
          <input type="checkbox" id="e_bom" ${v.has_bom === 'YES' ? 'checked' : ''} />
          <span style="flex:1;">Ada BOM</span>
        </label>
        <label class="checklist-item">
          <input type="checkbox" id="e_skd" ${v.can_skd === 'YES' ? 'checked' : ''} />
          <span style="flex:1;">Bisa SKD</span>
        </label>
        <label class="checklist-item">
          <input type="checkbox" id="e_ce" ${v.has_ce === 'YES' ? 'checked' : ''} />
          <span style="flex:1;">CE Certified</span>
        </label>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>Total Harga Penawaran (IDR)</label>
          <input type="text" id="e_total" class="formatted-number" 
                 value="${formatNumber(v.offered_total_price)}" 
                 oninput="handleNumberInput(event)" inputmode="numeric" />
        </div>
        <div class="form-group">
          <label>Estimasi Anggaran Request</label>
          <input type="text" id="e_est" class="formatted-number" 
                 value="${formatNumber(v.estimated_request_price)}" 
                 oninput="handleNumberInput(event)" inputmode="numeric" />
        </div>
      </div>

      <div class="form-group">
        <label>Catatan Klasifikasi</label>
        <textarea id="e_notes" placeholder="Catatan tambahan...">${esc(v.classification_notes || '')}</textarea>
      </div>

      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px;">
        <button type="button" class="btn btn-ghost" onclick="closeModal()">Tutup</button>
        <button type="submit" class="btn btn-primary">
          <i class="fas fa-save"></i> Simpan & Hitung Ulang
        </button>
      </div>
    </form>
  `);
}

async function updateVendorChecklist(e, id) {
  e.preventDefault();
  const payload = {
    company_profile: document.getElementById('e_company').checked ? 'YES' : 'NO',
    regulatory_docs: document.getElementById('e_regulatory').checked ? 'YES' : 'NO',
    is_manufacturer: document.getElementById('e_mfg').checked ? 'YES' : 'NO',
    has_price_per_part: document.getElementById('e_part').checked ? 'YES' : 'NO',
    has_bom: document.getElementById('e_bom').checked ? 'YES' : 'NO',
    can_skd: document.getElementById('e_skd').checked ? 'YES' : 'NO',
    has_ce: document.getElementById('e_ce').checked ? 'YES' : 'NO',
    offered_total_price: parseFormattedNumber(document.getElementById('e_total').value),
    estimated_request_price: parseFormattedNumber(document.getElementById('e_est').value),
    classification_notes: document.getElementById('e_notes').value
  };
  payload.variance_cost = payload.offered_total_price - payload.estimated_request_price;
  payload.estimated_bom_cost = payload.offered_total_price * 0.85;

  showLoading(true);
  const res = await sbUpdate('vendor_sourcing', id, payload);
  showLoading(false);
  if (res) {
    toast('Vendor diperbarui & skor dihitung ulang', 'success');
    closeModal();
    navigate('sourcing-vendor');
  }
}

async function approveVendorToAVL(id) {
  const v = APP.vendorSourcing.find(x => x.id === id);
  if (!v) return;

  const analysis = (APP.analysisResults || []).find(a => a.sourcing_id === id);
  const criticalCount = analysis?.critical_count || 0;
  if (criticalCount > 0) {
    const msg = `⚠️ VENDOR INI PUNYA ${criticalCount} REQUIREMENT CRITICAL YANG TIDAK TERPENUHI!\n\n` +
      `Apakah Anda yakin ingin tetap approve ke AVL?\n\n` +
      `Disarankan untuk meminta klarifikasi vendor terlebih dahulu.`;
    if (!confirm(msg)) return;
  } else {
    if (!confirm(`Setujui "${v.vendor_name}" masuk ke Approved Vendor List (AVL)?`)) return;
  }

  const code = genCode('AVL', APP.approvedVendors, 'avl_code');
  showLoading(true);
  const ok = await sbInsert('approved_vendors', {
    avl_code: code,
    sourcing_id: v.id,
    product_id: v.product_id,
    vendor_name: v.vendor_name,
    country: v.country,
    approved_by: 'Pak Fery',
    approval_date: todayStr()
  });
  if (ok) await sbUpdate('vendor_sourcing', id, { is_approved_avl: true });
  showLoading(false);
  if (ok) {
    toast(`✅ ${v.vendor_name} berhasil masuk AVL!`, 'success');
    navigate('sourcing-vendor');
  }
}

// ================================================================
// VIEW 5: AVL
// ================================================================
async function renderApprovedVendors(el) {
  el.innerHTML = `
    ${stageProgressBar()}
    <div class="section-toolbar">
      <div class="left">
        <span class="chip"><i class="fas fa-clipboard-check"></i> Approved Vendor List</span>
        ${productSelector()}
      </div>
      <div class="right">
        <button class="btn btn-ghost btn-sm" onclick="navigate('sourcing-vendor')"><i class="fas fa-arrow-left"></i> Kembali ke Sourcing</button>
      </div>
    </div>
    <div class="card">
      <div class="card-header"><h3>✅ Approved Vendor List (AVL)</h3>
        <span class="chip">${APP.approvedVendors.length} Vendor</span>
      </div>
      ${APP.approvedVendors.length === 0 ? emptyState('Belum ada vendor disetujui','fa-clipboard-check') : `
      <div class="table-wrap">
        <table>
          <thead><tr><th>AVL Code</th><th>Vendor</th><th>Negara</th><th>Tanggal</th><th>Penyetujui</th><th>Aksi</th></tr></thead>
          <tbody>
            ${APP.approvedVendors.map(a => `
              <tr>
                <td><strong>${esc(a.avl_code)}</strong></td>
                <td>${esc(a.vendor_name)}</td>
                <td>${esc(a.country)}</td>
                <td>${esc(a.approval_date || '-')}</td>
                <td><span class="chip">${esc(a.approved_by || '-')}</span></td>
                <td><button class="btn btn-sm btn-danger" onclick="deleteAVL('${a.id}')"><i class="fas fa-trash"></i></button></td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>`}
    </div>
  `;
}
async function deleteAVL(id) {
  if (!confirm('Hapus AVL ini?')) return;
  showLoading(true);
  const ok = await sbDelete('approved_vendors', id);
  showLoading(false);
  if (ok) { toast('AVL dihapus','success'); navigate('approved-vendors'); }
}

// ================================================================
// VIEW 5b: PROTOTYPE & CAD (Tahap 1)
// ================================================================
async function renderPrototypeCAD(el) {
  const p = getSelectedProduct();
  if (!p) { el.innerHTML = `<div class="card">${emptyState('Pilih produk dulu','fa-drafting-compass')}</div>`; return; }

  const data = APP.prototypeCAD.filter(d => d.product_id === p.id);
  const totalLocal = data.filter(d => d.component_origin === 'LOCAL').length;
  const totalImport = data.filter(d => d.component_origin === 'IMPORT').length;
  const frozen = data.some(d => d.design_frozen === true);

  el.innerHTML = `
    ${stageProgressBar()}
    <div class="section-toolbar">
      <div class="left">
        <span class="chip"><i class="fas fa-drafting-compass"></i> Tahap 1: Prototype & CAD</span>
        ${productSelector()}
        <span class="chip" style="color:${frozen ? 'var(--accent-green)' : 'var(--accent-yellow)'};border-color:${frozen ? 'var(--accent-green)' : 'var(--accent-yellow)'};">
          <i class="fas fa-${frozen ? 'lock' : 'lock-open'}"></i> ${frozen ? 'Design Frozen' : 'Belum Freeze'}
        </span>
      </div>
      <div class="right">
        <button class="btn btn-primary btn-sm" onclick="showAddPrototypeModal()"><i class="fas fa-plus"></i> Tambah Item</button>
        ${frozen && data.length > 0 ? nextStageButton(1, 'Lanjut ke Tahap 2 (Lab BPFK)') : ''}
      </div>
    </div>

    <div class="grid-4" style="margin-bottom:20px;">
      <div class="stat-card" style="padding:14px;">
        <div class="stat-label">Total Item BOM</div>
        <div class="stat-value" style="font-size:22px;">${data.length}</div>
      </div>
      <div class="stat-card" style="padding:14px;">
        <div class="stat-label">Komponen Lokal</div>
        <div class="stat-value" style="font-size:22px;color:var(--accent-green);">${totalLocal}</div>
      </div>
      <div class="stat-card" style="padding:14px;">
        <div class="stat-label">Komponen Impor</div>
        <div class="stat-value" style="font-size:22px;color:var(--accent-orange);">${totalImport}</div>
      </div>
      <div class="stat-card" style="padding:14px;">
        <div class="stat-label">Design Freeze</div>
        <div class="stat-value" style="font-size:22px;color:${frozen ? 'var(--accent-green)' : 'var(--text-muted)'};">${frozen ? '✓' : '—'}</div>
      </div>
    </div>

    <div class="card" style="margin-bottom:20px;">
      <div class="card-header">
        <h3>🔧 Teardown, CAD & Komponen Prototype</h3>
        <span class="chip">${data.length} Item</span>
      </div>
      ${data.length === 0 ? emptyState('Belum ada data prototype. Tambah teardown, CAD, atau komponen lokal.','fa-drafting-compass') : `
      <div class="table-wrap"><table>
        <thead><tr>
          <th>Kode</th><th>Jenis</th><th>Nama Komponen</th><th>Asal</th>
          <th>CAD/Rev</th><th>Vendor/PO</th><th>Design Freeze</th><th>Aksi</th>
        </tr></thead>
        <tbody>${data.map(d => `
          <tr>
            <td><strong>${esc(d.proto_code)}</strong></td>
            <td><span class="chip">${esc(d.item_type)}</span></td>
            <td>${esc(d.component_name)}</td>
            <td>
              <span class="chip" style="color:${d.component_origin === 'LOCAL' ? 'var(--accent-green)' : 'var(--accent-orange)'};">
                ${esc(d.component_origin)}
              </span>
            </td>
            <td>${esc(d.cad_revision || '-')}</td>
            <td style="font-size:11px;">${esc(d.vendor_po_number || '-')}</td>
            <td>${d.design_frozen ? '<span class="chip" style="color:var(--accent-green);">✓ Frozen</span>' : '<span class="text-muted">—</span>'}</td>
            <td>
              <button class="btn btn-sm btn-ghost" onclick="showEditPrototypeModal('${d.id}')"><i class="fas fa-pen"></i></button>
              <button class="btn btn-sm btn-danger" onclick="deletePrototype('${d.id}')"><i class="fas fa-trash"></i></button>
            </td>
          </tr>
        `).join('')}</tbody>
      </table></div>`}
    </div>

    <div class="card" style="border-color:${frozen ? 'var(--accent-green)' : 'var(--accent-yellow)'};">
      <div class="card-header"><h3><i class="fas fa-lock"></i> Design Freeze & Change Control</h3></div>
      <p style="font-size:12px;color:var(--text-secondary);margin-bottom:12px;">
        Design Freeze mengunci versi Unit BOM v1.0 untuk sampel pengujian BPFK. Setelah freeze, perubahan harus melalui Change Control.
      </p>
      ${frozen ? `
        <div style="padding:12px;background:rgba(52,211,153,0.1);border-radius:8px;border-left:3px solid var(--accent-green);">
          <strong style="color:var(--accent-green);"><i class="fas fa-check-circle"></i> Design Frozen</strong>
          <div style="font-size:11px;color:var(--text-secondary);margin-top:4px;">
            Unit BOM v1.0 terkunci. Siap lanjut ke Tahap 2 (Uji Lab BPFK).
          </div>
        </div>
      ` : `
        <button class="btn btn-warning btn-sm" onclick="freezeDesign('${p.id}')">
          <i class="fas fa-lock"></i> Freeze Design Sekarang (Unit BOM v1.0)
        </button>
      `}
    </div>
  `;
}

function showAddPrototypeModal() {
  const p = getSelectedProduct();
  if (!p) return toast('Pilih produk dulu','error');
  openModal('Tambah Item Prototype / CAD (Tahap 1)', `
    <form onsubmit="savePrototype(event)">
      <div class="form-row">
        <div class="form-group"><label>Jenis Item *</label>
          <select id="pc_type" required>
            <option value="Teardown">Teardown Report</option>
            <option value="CAD Drawing">CAD Drawing</option>
            <option value="Komponen Lokal">Komponen Lokal</option>
            <option value="Moulding">Moulding/Tooling</option>
            <option value="Firmware">Firmware/Software</option>
          </select>
        </div>
        <div class="form-group"><label>Asal Komponen *</label>
          <select id="pc_origin">
            <option value="LOCAL">LOCAL (Lokal)</option>
            <option value="IMPORT">IMPORT (Impor)</option>
            <option value="INTERNAL">INTERNAL (R&D)</option>
          </select>
        </div>
      </div>
      <div class="form-group"><label>Nama Komponen / Deliverable *</label><input type="text" id="pc_name" required /></div>
      <div class="form-row">
        <div class="form-group"><label>CAD Revision</label><input type="text" id="pc_rev" placeholder="Rev.A / v1.0" /></div>
        <div class="form-group"><label>Vendor / Supplier</label><input type="text" id="pc_vendor" /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>No. PO</label><input type="text" id="pc_po" placeholder="PO-2026-xxx" /></div>
        <div class="form-group"><label>Harga (IDR)</label>
          <input type="text" id="pc_price" class="formatted-number" 
                 oninput="handleNumberInput(event)" inputmode="numeric" />
        </div>
      </div>
      <div class="form-group">
        <label>Catatan Teardown / Iterasi</label>
        <textarea id="pc_notes" placeholder="Temuan teardown, hasil reverse engineering, penyesuaian..."></textarea>
      </div>
      <div style="font-size:11px;color:var(--text-muted);padding:8px;background:var(--bg-input);border-radius:6px;margin-bottom:12px;">
        💡 <strong>Audit Note:</strong> Simpan PO, Invoice, Faktur Pajak atas nama perusahaan untuk bukti TKDN Level 2.
      </div>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button type="button" class="btn btn-ghost" onclick="closeModal()">Batal</button>
        <button type="submit" class="btn btn-primary"><i class="fas fa-save"></i> Simpan</button>
      </div>
    </form>
  `);
}

async function savePrototype(e) {
  e.preventDefault();
  const p = getSelectedProduct();
  const code = genCode('PROTO', APP.prototypeCAD, 'proto_code');
  showLoading(true);
  const res = await sbInsert('prototype_cad', {
    proto_code: code,
    product_id: p.id,
    item_type: document.getElementById('pc_type').value,
    component_name: document.getElementById('pc_name').value,
    component_origin: document.getElementById('pc_origin').value,
    cad_revision: document.getElementById('pc_rev').value || null,
    vendor_name: document.getElementById('pc_vendor').value || null,
    vendor_po_number: document.getElementById('pc_po').value || null,
    unit_cost: parseFormattedNumber(document.getElementById('pc_price').value),
    iteration_notes: document.getElementById('pc_notes').value,
    design_frozen: false
  });
  if (res) await markPhaseInProgress(p.id, 1);
  showLoading(false);
  if (res) { toast('Item prototype disimpan','success'); closeModal(); navigate('prototype-cad'); }
}

async function showEditPrototypeModal(id) {
  const d = APP.prototypeCAD.find(x => x.id === id);
  if (!d) return;
  openModal(`Edit: ${d.proto_code}`, `
    <form onsubmit="updatePrototype(event,'${id}')">
      <div class="form-group"><label>Nama Komponen</label><input type="text" id="ep_name" value="${esc(d.component_name)}" required /></div>
      <div class="form-row">
        <div class="form-group"><label>CAD Rev</label><input type="text" id="ep_rev" value="${esc(d.cad_revision||'')}" /></div>
        <div class="form-group"><label>No. PO</label><input type="text" id="ep_po" value="${esc(d.vendor_po_number||'')}" /></div>
      </div>
      <div class="form-group"><label>Catatan</label><textarea id="ep_notes">${esc(d.iteration_notes||'')}</textarea></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button type="button" class="btn btn-ghost" onclick="closeModal()">Batal</button>
        <button type="submit" class="btn btn-primary"><i class="fas fa-save"></i> Update</button>
      </div>
    </form>
  `);
}

async function updatePrototype(e, id) {
  e.preventDefault();
  showLoading(true);
  const res = await sbUpdate('prototype_cad', id, {
    component_name: document.getElementById('ep_name').value,
    cad_revision: document.getElementById('ep_rev').value || null,
    vendor_po_number: document.getElementById('ep_po').value || null,
    iteration_notes: document.getElementById('ep_notes').value
  });
  showLoading(false);
  if (res) { toast('Item diperbarui','success'); closeModal(); navigate('prototype-cad'); }
}

async function deletePrototype(id) {
  if (!confirm('Hapus item prototype ini?')) return;
  showLoading(true);
  if (await sbDelete('prototype_cad', id)) { toast('Dihapus','success'); navigate('prototype-cad'); }
  showLoading(false);
}

async function freezeDesign(productId) {
  const p = getSelectedProduct();
  if (!p) return;
  if (!confirm(`Freeze Design untuk produk "${p.name}"?\n\nSemua item akan dikunci sebagai Unit BOM v1.0.\nPerubahan setelah freeze harus melalui Change Control.`)) return;
  
  showLoading(true);
  const { error } = await sb.from('prototype_cad').update({
    design_frozen: true,
    frozen_at: new Date().toISOString()
  }).eq('product_id', productId);
  
  if (error) {
    showLoading(false);
    return toast('Gagal freeze: ' + error.message, 'error');
  }
  
  await markPhaseInProgress(productId, 1);
  showLoading(false);
  toast('✅ Design Frozen (Unit BOM v1.0). Siap ke Tahap 2.', 'success');
  navigate('prototype-cad');
}

// ================================================================
// VIEW 6: TESTING LAB (Tahap 2)
// ================================================================
async function renderTestingLab(el) {
  const p = getSelectedProduct();
  const data = APP.labTests.filter(t => !p || t.product_id === p.id);
  el.innerHTML = `
    ${stageProgressBar()}
    <div class="section-toolbar">
      <div class="left">
        <span class="chip"><i class="fas fa-vial-virus"></i> Tahap 2: Lab BPFK / LUK</span>
        ${productSelector()}
      </div>
      <div class="right">
        <button class="btn btn-primary btn-sm" onclick="showAddLabModal()"><i class="fas fa-plus"></i> Tambah Uji Lab</button>
        ${data.length > 0 ? nextStageButton(2, 'Lanjut ke Tahap 3 (Dossier)') : ''}
      </div>
    </div>
    <div class="card">
      <div class="card-header"><h3>🧪 Hasil Uji Lab BPFK / LUK (IEC 60601)</h3>
        <span class="chip">${data.length} Uji</span>
      </div>
      ${data.length === 0 ? emptyState('Belum ada uji lab.','fa-vial') : `
      <div class="table-wrap"><table>
        <thead><tr><th>Kode</th><th>Lab</th><th>Jenis Uji</th><th>Standar IEC</th><th>Tanggal</th><th>Hasil</th><th>Sertifikat</th><th>Aksi</th></tr></thead>
        <tbody>${data.map(t => `
          <tr><td><strong>${esc(t.test_code)}</strong></td><td>${esc(t.lab_name)}</td><td>${esc(t.test_type)}</td>
          <td><span class="chip">${esc(t.iec_standard)}</span></td><td>${esc(t.submission_date||'-')}</td>
          <td>${statusBadge(t.result)}</td><td>${esc(t.certificate_no||'-')}</td>
          <td><button class="btn btn-sm btn-danger" onclick="deleteLab('${t.id}')"><i class="fas fa-trash"></i></button></td>
          </tr>`).join('')}</tbody>
      </table></div>`}
    </div>
  `;
}
function showAddLabModal() {
  const p = getSelectedProduct();
  if (!p) return toast('Pilih produk dulu','error');
  openModal('Tambah Uji Lab (Tahap 2)', `
    <form onsubmit="saveLab(event)">
      <div class="form-row">
        <div class="form-group"><label>Nama Lab *</label><input type="text" id="l_lab" value="BPFK Jakarta" required /></div>
        <div class="form-group"><label>Jenis Uji *</label><input type="text" id="l_type" required /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Standar IEC</label><input type="text" id="l_iec" value="IEC 60601-1" /></div>
        <div class="form-group"><label>Tanggal Submisi</label><input type="date" id="l_date" /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Hasil</label>
          <select id="l_result"><option>Pending</option><option>Pass</option><option>Fail</option></select>
        </div>
        <div class="form-group"><label>No. Sertifikat / LHU</label><input type="text" id="l_cert" /></div>
      </div>
      <div class="form-group"><label>Catatan</label><textarea id="l_notes"></textarea></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button type="button" class="btn btn-ghost" onclick="closeModal()">Batal</button>
        <button type="submit" class="btn btn-primary"><i class="fas fa-save"></i> Simpan</button>
      </div>
    </form>
  `);
}
async function saveLab(e) {
  e.preventDefault();
  const p = getSelectedProduct();
  const code = genCode('LAB', APP.labTests, 'test_code');
  showLoading(true);
  const res = await sbInsert('lab_tests', {
    test_code: code, product_id: p.id,
    lab_name: document.getElementById('l_lab').value,
    test_type: document.getElementById('l_type').value,
    iec_standard: document.getElementById('l_iec').value,
    submission_date: document.getElementById('l_date').value || null,
    result: document.getElementById('l_result').value,
    certificate_no: document.getElementById('l_cert').value,
    notes: document.getElementById('l_notes').value
  });
  if (res) await markPhaseInProgress(p.id, 2);
  showLoading(false);
  if (res) { toast('Uji lab dicatat','success'); closeModal(); navigate('testing-lab'); }
}
async function deleteLab(id) {
  if (!confirm('Hapus?')) return;
  showLoading(true);
  if (await sbDelete('lab_tests', id)) { toast('Dihapus','success'); navigate('testing-lab'); }
  showLoading(false);
}

// ================================================================
// VIEW 7: DOSSIER RISK (Tahap 3)
// ================================================================
async function renderDossierRisk(el) {
  const p = getSelectedProduct();
  const data = APP.riskDossiers.filter(d => !p || d.product_id === p.id);
  el.innerHTML = `
    ${stageProgressBar()}
    <div class="section-toolbar">
      <div class="left"><span class="chip"><i class="fas fa-shield-halved"></i> Tahap 3: Risk & Dossier ISO 14971</span>${productSelector()}</div>
      <div class="right">
        <button class="btn btn-primary btn-sm" onclick="showAddDossierModal()"><i class="fas fa-plus"></i> Tambah</button>
        ${data.length > 0 ? nextStageButton(3, 'Lanjut ke Tahap 4 (CPBAKB)') : ''}
      </div>
    </div>
    <div class="card">
      <div class="card-header"><h3>🛡️ Risk Management & Technical Dossier</h3><span class="chip">${data.length} Dossier</span></div>
      ${data.length === 0 ? emptyState('Belum ada dossier','fa-shield') : `
      <div class="table-wrap"><table>
        <thead><tr><th>Kode</th><th>Standar</th><th>Risk Level</th><th>Hazard</th><th>Mitigasi</th><th>Status</th><th>Aksi</th></tr></thead>
        <tbody>${data.map(d => `
          <tr><td><strong>${esc(d.dossier_code)}</strong></td><td><span class="chip">${esc(d.iso_standard)}</span></td>
          <td>${statusBadge(d.risk_level === 'High' ? 'Ditolak' : d.risk_level === 'Medium' ? 'Pending' : 'Approved')}</td>
          <td style="max-width:200px;font-size:11px;">${esc(d.hazard_identification||'-')}</td>
          <td style="max-width:200px;font-size:11px;">${esc(d.mitigation||'-')}</td>
          <td>${statusBadge(d.dossier_status)}</td>
          <td><button class="btn btn-sm btn-danger" onclick="deleteDossier('${d.id}')"><i class="fas fa-trash"></i></button></td>
          </tr>`).join('')}</tbody>
      </table></div>`}
    </div>
  `;
}
function showAddDossierModal() {
  const p = getSelectedProduct();
  if (!p) return toast('Pilih produk dulu','error');
  openModal('Tambah Risk & Dossier (Tahap 3)', `
    <form onsubmit="saveDossier(event)">
      <div class="form-row">
        <div class="form-group"><label>Standar ISO</label><input type="text" id="d_iso" value="ISO 14971" /></div>
        <div class="form-group"><label>Risk Level</label>
          <select id="d_level"><option>Low</option><option>Medium</option><option>High</option></select>
        </div>
      </div>
      <div class="form-group"><label>Identifikasi Hazard</label><textarea id="d_hazard" required></textarea></div>
      <div class="form-group"><label>Mitigasi</label><textarea id="d_mit"></textarea></div>
      <div class="form-row">
        <div class="form-group"><label>Status</label>
          <select id="d_status"><option>Draft</option><option>Pending</option><option>Approved</option></select>
        </div>
        <div class="form-group"><label>Tanggal Submisi</label><input type="date" id="d_date" /></div>
      </div>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button type="button" class="btn btn-ghost" onclick="closeModal()">Batal</button>
        <button type="submit" class="btn btn-primary"><i class="fas fa-save"></i> Simpan</button>
      </div>
    </form>
  `);
}
async function saveDossier(e) {
  e.preventDefault();
  const p = getSelectedProduct();
  const code = genCode('DSR', APP.riskDossiers, 'dossier_code');
  showLoading(true);
  const res = await sbInsert('risk_dossiers', {
    dossier_code: code, product_id: p.id,
    iso_standard: document.getElementById('d_iso').value,
    risk_level: document.getElementById('d_level').value,
    hazard_identification: document.getElementById('d_hazard').value,
    mitigation: document.getElementById('d_mit').value,
    dossier_status: document.getElementById('d_status').value,
    submission_date: document.getElementById('d_date').value || null
  });
  if (res) await markPhaseInProgress(p.id, 3);
  showLoading(false);
  if (res) { toast('Dossier disimpan','success'); closeModal(); navigate('dossier-risk'); }
}
async function deleteDossier(id) {
  if (!confirm('Hapus?')) return;
  showLoading(true);
  if (await sbDelete('risk_dossiers', id)) { toast('Dihapus','success'); navigate('dossier-risk'); }
  showLoading(false);
}

// ================================================================
// VIEW 8: CPBAKB (Tahap 4)
// ================================================================
async function renderCPBAKB(el) {
  const p = getSelectedProduct();
  if (!p) { el.innerHTML = `<div class="card">${emptyState('Pilih produk dulu','fa-industry')}</div>`; return; }

  const data = APP.cpbakbCertifications.filter(c => c.product_id === p.id);
  const latest = data[0] || null;
  const isCertified = latest?.status === 'Certified';

  const auditSteps = [
    { key: 'Pre-Audit', label: '1. Preparasi & Registrasi OSS RBA', icon: 'fa-file-signature' },
    { key: 'Submitted', label: '2. Submisi & Verifikasi Berkas', icon: 'fa-paper-plane' },
    { key: 'Onsite Audit', label: '3. Audit Onsite Fasilitas Produksi', icon: 'fa-search' },
    { key: 'CAPA', label: '4. CAPA (Corrective & Preventive Action)', icon: 'fa-screwdriver-wrench' },
    { key: 'Certified', label: '5. Penerbitan Sertifikat CPBAKB', icon: 'fa-award' }
  ];

  let currentIdx = latest
    ? auditSteps.findIndex(s => s.key === latest.status)
    : 0;
  if (currentIdx < 0) currentIdx = 0;

  el.innerHTML = `
    ${stageProgressBar()}
    <div class="section-toolbar">
      <div class="left">
        <span class="chip"><i class="fas fa-industry"></i> Tahap 4: CPBAKB Kemenkes</span>
        ${productSelector()}
        ${latest ? cpbakbBadge(latest.status) : '<span class="chip" style="color:var(--accent-yellow);">Belum Dimulai</span>'}
      </div>
      <div class="right">
        <button class="btn btn-primary btn-sm" onclick="showAddCPBAKBModal()"><i class="fas fa-plus"></i> ${data.length ? 'Catat Update' : 'Mulai CPBAKB'}</button>
        ${isCertified ? nextStageButton(4, 'Lanjut ke Tahap 5 (NIE)') : ''}
      </div>
    </div>

    ${!latest ? `
      <div class="missing-tahap-banner" style="margin-bottom:16px;">
        <strong>ℹ️ Tahap 4 baru dimulai.</strong> Klik <strong>"Mulai CPBAKB"</strong> di kanan atas untuk mendaftarkan proses sertifikasi pabrikan CPBAKB Kemenkes — dimulai dari Pre-Audit OSS RBA.
      </div>
    ` : ''}

    <div class="card" style="margin-bottom:20px;">
      <div class="card-header"><h3>📋 Alur Sertifikasi CPBAKB (Cara Pembuatan Alkes yang Baik)</h3></div>
      <div class="audit-timeline">
        ${auditSteps.map((s, i) => {
          const isDone = i < currentIdx || (isCertified && i <= currentIdx);
          const isActive = i === currentIdx && !isCertified;
          const cls = isDone ? 'done' : isActive ? 'active' : '';
          const rec = data.find(d => d.status === s.key);
          return `
            <div class="audit-node ${cls}">
              <div class="node-title">
                <i class="fas ${s.icon}" style="margin-right:6px;"></i>${s.label}
              </div>
              <div class="node-meta">
                ${rec?.registration_number ? `No. Reg: <strong>${esc(rec.registration_number)}</strong> · ` : ''}
                ${rec?.audit_date ? `Tanggal: ${esc(rec.audit_date)} · ` : ''}
                ${rec?.certificate_number ? `Sertifikat: <strong>${esc(rec.certificate_number)}</strong>` : (isDone ? '✓ Selesai' : (isActive ? '🔄 In Progress' : '—'))}
              </div>
              ${rec?.capa_notes ? `<div style="font-size:11px;color:var(--text-muted);margin-top:4px;">${esc(rec.capa_notes)}</div>` : ''}
            </div>
          `;
        }).join('')}
      </div>
    </div>

    <div class="card">
      <div class="card-header"><h3>📜 Riwayat Sertifikasi CPBAKB</h3>
        <span class="chip">${data.length} Record</span>
      </div>
      ${data.length === 0 ? emptyState('Belum ada record CPBAKB.','fa-industry') : `
      <div class="table-wrap"><table>
        <thead><tr>
          <th>Kode</th><th>No. Registrasi OSS RBA</th><th>Audit Date</th>
          <th>Auditor</th><th>Sertifikat</th><th>Valid Until</th><th>Status</th><th>Aksi</th>
        </tr></thead>
        <tbody>${data.map(c => `
          <tr>
            <td><strong>${esc(c.cpbakb_code)}</strong></td>
            <td>${esc(c.registration_number || '-')}</td>
            <td>${esc(c.audit_date || '-')}</td>
            <td>${esc(c.auditor_name || '-')}</td>
            <td>${esc(c.certificate_number || '-')}</td>
            <td>${esc(c.valid_until || '-')}</td>
            <td>${cpbakbBadge(c.status)}</td>
            <td>
              <button class="btn btn-sm btn-ghost" onclick="showEditCPBAKBModal('${c.id}')"><i class="fas fa-pen"></i></button>
              <button class="btn btn-sm btn-danger" onclick="deleteCPBAKB('${c.id}')"><i class="fas fa-trash"></i></button>
            </td>
          </tr>
        `).join('')}</tbody>
      </table></div>`}
    </div>
  `;
}

function showAddCPBAKBModal() {
  const p = getSelectedProduct();
  if (!p) return toast('Pilih produk dulu','error');
  openModal('Catat Progress CPBAKB Kemenkes (Tahap 4)', `
    <form onsubmit="saveCPBAKB(event)">
      <div class="form-group"><label>Status Tahapan *</label>
        <select id="c_status" required>
          <option value="Pre-Audit">1. Pre-Audit & Registrasi OSS RBA</option>
          <option value="Submitted">2. Submisi & Verifikasi Berkas</option>
          <option value="Onsite Audit">3. Audit Onsite Fasilitas Produksi</option>
          <option value="CAPA">4. CAPA — Tindakan Perbaikan</option>
          <option value="Certified">5. Sertifikat CPBAKB Terbit</option>
        </select>
      </div>
      <div class="form-row">
        <div class="form-group"><label>No. Registrasi OSS RBA</label><input type="text" id="c_reg" placeholder="OSS-RBA-xxx" /></div>
        <div class="form-group"><label>Tanggal Audit</label><input type="date" id="c_audit" /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Nama Auditor</label><input type="text" id="c_auditor" placeholder="Tim Kemenkes" /></div>
        <div class="form-group"><label>No. Sertifikat CPBAKB</label><input type="text" id="c_cert" /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Submisi</label><input type="date" id="c_submit" /></div>
        <div class="form-group"><label>Valid Until</label><input type="date" id="c_valid" /></div>
      </div>
      <div class="form-group"><label>Catatan / CAPA</label><textarea id="c_notes" placeholder="Temuan audit, CAPA, tindakan perbaikan..."></textarea></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button type="button" class="btn btn-ghost" onclick="closeModal()">Batal</button>
        <button type="submit" class="btn btn-primary"><i class="fas fa-save"></i> Simpan</button>
      </div>
    </form>
  `);
}

async function saveCPBAKB(e) {
  e.preventDefault();
  const p = getSelectedProduct();
  const code = genCode('CPBAKB', APP.cpbakbCertifications, 'cpbakb_code');
  const status = document.getElementById('c_status').value;
  showLoading(true);
  const res = await sbInsert('cpbakb_certifications', {
    cpbakb_code: code,
    product_id: p.id,
    status: status,
    registration_number: document.getElementById('c_reg').value || null,
    audit_date: document.getElementById('c_audit').value || null,
    auditor_name: document.getElementById('c_auditor').value || null,
    certificate_number: document.getElementById('c_cert').value || null,
    submission_date: document.getElementById('c_submit').value || null,
    valid_until: document.getElementById('c_valid').value || null,
    capa_notes: document.getElementById('c_notes').value || null
  });
  if (res) await markPhaseInProgress(p.id, 4);
  showLoading(false);
  if (res) { toast(`CPBAKB ${status} dicatat`, 'success'); closeModal(); navigate('cpbakb-cert'); }
}

async function showEditCPBAKBModal(id) {
  const c = APP.cpbakbCertifications.find(x => x.id === id);
  if (!c) return;
  openModal(`Edit CPBAKB: ${c.cpbakb_code}`, `
    <form onsubmit="updateCPBAKB(event,'${id}')">
      <div class="form-group"><label>Status</label>
        <select id="ec_status">
          ${['Pre-Audit','Submitted','Onsite Audit','CAPA','Certified'].map(s => 
            `<option ${c.status===s?'selected':''}>${s}</option>`
          ).join('')}
        </select>
      </div>
      <div class="form-row">
        <div class="form-group"><label>No. Reg OSS</label><input type="text" id="ec_reg" value="${esc(c.registration_number||'')}" /></div>
        <div class="form-group"><label>No. Sertifikat</label><input type="text" id="ec_cert" value="${esc(c.certificate_number||'')}" /></div>
      </div>
      <div class="form-group"><label>Catatan CAPA</label><textarea id="ec_notes">${esc(c.capa_notes||'')}</textarea></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button type="button" class="btn btn-ghost" onclick="closeModal()">Batal</button>
        <button type="submit" class="btn btn-primary"><i class="fas fa-save"></i> Update</button>
      </div>
    </form>
  `);
}

async function updateCPBAKB(e, id) {
  e.preventDefault();
  showLoading(true);
  const res = await sbUpdate('cpbakb_certifications', id, {
    status: document.getElementById('ec_status').value,
    registration_number: document.getElementById('ec_reg').value || null,
    certificate_number: document.getElementById('ec_cert').value || null,
    capa_notes: document.getElementById('ec_notes').value
  });
  showLoading(false);
  if (res) { toast('CPBAKB diperbarui','success'); closeModal(); navigate('cpbakb-cert'); }
}

async function deleteCPBAKB(id) {
  if (!confirm('Hapus record CPBAKB ini?')) return;
  showLoading(true);
  if (await sbDelete('cpbakb_certifications', id)) { toast('Dihapus','success'); navigate('cpbakb-cert'); }
  showLoading(false);
}

// ================================================================
// VIEW 9: NIE KEMENKES (Tahap 5)
// ================================================================
async function renderNIEKemenkes(el) {
  const p = getSelectedProduct();
  const data = APP.nieRegistrations.filter(n => !p || n.product_id === p.id);
  el.innerHTML = `
    ${stageProgressBar()}
    <div class="section-toolbar">
      <div class="left"><span class="chip"><i class="fas fa-certificate"></i> Tahap 5: Registrasi NIE Kemenkes (e-Regalkes)</span>${productSelector()}</div>
      <div class="right">
        <button class="btn btn-primary btn-sm" onclick="showAddNIEModal()"><i class="fas fa-plus"></i> Tambah</button>
        ${data.length > 0 ? nextStageButton(5, 'Lanjut ke Tahap 6 (Assembly)') : ''}
      </div>
    </div>
    <div class="card">
      <div class="card-header"><h3>📜 Registrasi NIE (Nomor Izin Edar)</h3><span class="chip">${data.length} Registrasi</span></div>
      ${data.length === 0 ? emptyState('Belum ada NIE','fa-certificate') : `
      <div class="table-wrap"><table>
        <thead><tr><th>Kode</th><th>Regalkes</th><th>Submisi</th><th>Approval</th><th>NIE</th><th>Valid</th><th>Status</th><th>Aksi</th></tr></thead>
        <tbody>${data.map(n => `
          <tr><td><strong>${esc(n.nie_code)}</strong></td><td>${esc(n.regalkes_number||'-')}</td>
          <td>${esc(n.submission_date||'-')}</td><td>${esc(n.approval_date||'-')}</td>
          <td>${esc(n.nie_number||'-')}</td><td>${esc(n.valid_until||'-')}</td>
          <td>${statusBadge(n.status)}</td>
          <td><button class="btn btn-sm btn-danger" onclick="deleteNIE('${n.id}')"><i class="fas fa-trash"></i></button></td>
          </tr>`).join('')}</tbody>
      </table></div>`}
    </div>
  `;
}
function showAddNIEModal() {
  const p = getSelectedProduct();
  if (!p) return toast('Pilih produk dulu','error');
  openModal('Tambah NIE (Tahap 5)', `
    <form onsubmit="saveNIE(event)">
      <div class="form-row">
        <div class="form-group"><label>No. Regalkes</label><input type="text" id="n_reg" /></div>
        <div class="form-group"><label>Status</label>
          <select id="n_status"><option>Draft</option><option>Pending</option><option>Approved</option></select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Tgl Submisi</label><input type="date" id="n_sub" /></div>
        <div class="form-group"><label>Tgl Approval</label><input type="date" id="n_app" /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>NIE Number</label><input type="text" id="n_num" /></div>
        <div class="form-group"><label>Valid Until</label><input type="date" id="n_valid" /></div>
      </div>
      <div class="form-group"><label>Catatan</label><textarea id="n_notes"></textarea></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button type="button" class="btn btn-ghost" onclick="closeModal()">Batal</button>
        <button type="submit" class="btn btn-primary"><i class="fas fa-save"></i> Simpan</button>
      </div>
    </form>
  `);
}
async function saveNIE(e) {
  e.preventDefault();
  const p = getSelectedProduct();
  const code = genCode('NIE', APP.nieRegistrations, 'nie_code');
  showLoading(true);
  const res = await sbInsert('nie_registrations', {
    nie_code: code, product_id: p.id,
    regalkes_number: document.getElementById('n_reg').value,
    submission_date: document.getElementById('n_sub').value || null,
    approval_date: document.getElementById('n_app').value || null,
    nie_number: document.getElementById('n_num').value,
    valid_until: document.getElementById('n_valid').value || null,
    status: document.getElementById('n_status').value,
    notes: document.getElementById('n_notes').value
  });
  if (res) await markPhaseInProgress(p.id, 5);
  showLoading(false);
  if (res) { toast('NIE disimpan','success'); closeModal(); navigate('nie-kemenkes'); }
}
async function deleteNIE(id) {
  if (!confirm('Hapus?')) return;
  showLoading(true);
  if (await sbDelete('nie_registrations', id)) { toast('Dihapus','success'); navigate('nie-kemenkes'); }
  showLoading(false);
}

// ================================================================
// VIEW 10: ASSEMBLY PMB (Tahap 6) — dengan pintasan ke Dual BOM
// ================================================================
async function renderAssemblyPMB(el) {
  const p = getSelectedProduct();
  const data = APP.assemblyLines.filter(a => !p || a.product_id === p.id);
  const bomTotals = p ? calcBOMTotals(p.id) : { localItems: [], totalLocal: 0, tkdn: 0 };

  el.innerHTML = `
    ${stageProgressBar()}
    <div class="section-toolbar">
      <div class="left"><span class="chip"><i class="fas fa-gears"></i> Tahap 6: Assembly Line PMB & Finalisasi Dual BOM</span>${productSelector()}</div>
      <div class="right">
        <button class="btn btn-ghost btn-sm" onclick="navigate('dual-bom-tkdn')">
          <i class="fas fa-boxes-stacked"></i> Buka Dual BOM (${bomTotals.localItems.length} part lokal)
        </button>
        <button class="btn btn-primary btn-sm" onclick="showAddAssemblyModal()"><i class="fas fa-plus"></i> Tambah Line</button>
        ${data.length > 0 ? nextStageButton(6, 'Lanjut ke Tahap 7 (Survey TKDN)') : ''}
      </div>
    </div>

    <!-- Ringkasan Dual BOM -->
    ${p && bomTotals.localItems.length > 0 ? `
    <div class="card" style="margin-bottom:20px;border-left:4px solid var(--accent-green);">
      <div class="card-header">
        <h3><i class="fas fa-boxes-stacked" style="color:var(--accent-green);"></i> Ringkasan Dual BOM</h3>
        <button class="btn btn-sm btn-ghost" onclick="navigate('dual-bom-tkdn')">
          <i class="fas fa-arrow-right"></i> Kelola
        </button>
      </div>
      <div class="grid-3">
        <div>
          <div class="stat-label" style="color:var(--accent-green);">🇮🇩 BOM Lokal</div>
          <div class="stat-value" style="font-size:22px;color:var(--accent-green);">${fmtIDR(bomTotals.totalLocal)}</div>
          <div class="stat-sub">${bomTotals.localItems.length} part</div>
        </div>
        <div>
          <div class="stat-label" style="color:var(--accent-orange);">🌏 BOM Impor</div>
          <div class="stat-value" style="font-size:22px;color:var(--accent-orange);">${fmtIDR(bomTotals.totalImport)}</div>
          <div class="stat-sub">${bomTotals.importItems.length} part</div>
        </div>
        <div>
          <div class="stat-label">📊 Estimasi TKDN</div>
          <div class="stat-value" style="font-size:26px;color:${bomTotals.tkdn >= (p.rnd_target_tkdn||0) ? 'var(--accent-green)' : 'var(--accent-yellow)'};">
            ${bomTotals.tkdn.toFixed(1)}%
          </div>
          <div class="stat-sub">Target: ${p.rnd_target_tkdn||0}%</div>
        </div>
      </div>
    </div>` : ''}

    <div class="card">
      <div class="card-header"><h3>🏭 Assembly Line PMB</h3><span class="chip">${data.length} Line</span></div>
      ${data.length === 0 ? emptyState('Belum ada line','fa-industry') : `
      <div class="table-wrap"><table>
        <thead><tr><th>Kode</th><th>Nama</th><th>Kapasitas</th><th>Sertifikat</th><th>Lokasi</th><th>Status</th><th>Aksi</th></tr></thead>
        <tbody>${data.map(a => `
          <tr><td><strong>${esc(a.line_code)}</strong></td><td>${esc(a.line_name)}</td>
          <td>${a.capacity_per_month} unit</td><td>${esc(a.pmb_certificate||'-')}</td>
          <td>${esc(a.location||'-')}</td><td>${statusBadge(a.status)}</td>
          <td><button class="btn btn-sm btn-danger" onclick="deleteAssembly('${a.id}')"><i class="fas fa-trash"></i></button></td>
          </tr>`).join('')}</tbody>
      </table></div>`}
    </div>
  `;
}
function showAddAssemblyModal() {
  const p = getSelectedProduct();
  if (!p) return toast('Pilih produk dulu','error');
  openModal('Tambah Line PMB (Tahap 6)', `
    <form onsubmit="saveAssembly(event)">
      <div class="form-row">
        <div class="form-group"><label>Nama Line *</label><input type="text" id="a_name" required /></div>
        <div class="form-group"><label>Kapasitas/bulan</label><input type="number" id="a_cap" value="100" /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Sertifikat PMB</label><input type="text" id="a_cert" /></div>
        <div class="form-group"><label>Lokasi</label><input type="text" id="a_loc" /></div>
      </div>
      <div class="form-group"><label>Status</label>
        <select id="a_status"><option>Planning</option><option>In Progress</option><option>Approved</option></select>
      </div>
      <div class="form-group"><label>Catatan</label><textarea id="a_notes"></textarea></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button type="button" class="btn btn-ghost" onclick="closeModal()">Batal</button>
        <button type="submit" class="btn btn-primary"><i class="fas fa-save"></i> Simpan</button>
      </div>
    </form>
  `);
}
async function saveAssembly(e) {
  e.preventDefault();
  const p = getSelectedProduct();
  const code = genCode('PMB', APP.assemblyLines, 'line_code');
  showLoading(true);
  const res = await sbInsert('assembly_lines', {
    line_code: code, product_id: p.id,
    line_name: document.getElementById('a_name').value,
    capacity_per_month: parseInt(document.getElementById('a_cap').value)||0,
    pmb_certificate: document.getElementById('a_cert').value,
    location: document.getElementById('a_loc').value,
    status: document.getElementById('a_status').value,
    notes: document.getElementById('a_notes').value
  });
  if (res) await markPhaseInProgress(p.id, 6);
  showLoading(false);
  if (res) { toast('Line disimpan','success'); closeModal(); navigate('assembly-pmb'); }
}
async function deleteAssembly(id) {
  if (!confirm('Hapus?')) return;
  showLoading(true);
  if (await sbDelete('assembly_lines', id)) { toast('Dihapus','success'); navigate('assembly-pmb'); }
  showLoading(false);
}

// ================================================================
// VIEW 11: DUAL BOM DETAIL (sub-view dari Tahap 6)
// ================================================================
async function renderDualBOMTKDN(el) {
  const p = getSelectedProduct();
  if (!p) { el.innerHTML = `<div class="card">${emptyState('Pilih produk dulu','fa-boxes-stacked')}</div>`; return; }

  const totals = calcBOMTotals(p.id);
  const targetTkdn = p.rnd_target_tkdn || 0;
  const tkdnOk = totals.tkdn >= targetTkdn;

  el.innerHTML = `
    ${stageProgressBar()}
    <div class="section-toolbar">
      <div class="left">
        <span class="chip"><i class="fas fa-boxes-stacked"></i> Dual BOM & Estimasi TKDN</span>
        ${productSelector()}
        <button class="btn btn-ghost btn-sm" onclick="navigate('assembly-pmb')">
          <i class="fas fa-arrow-left"></i> Kembali ke Assembly
        </button>
      </div>
      <div class="right">
        <button class="btn btn-primary btn-sm" onclick="showAddBOMModal()">
          <i class="fas fa-plus"></i> Tambah Part BOM
        </button>
        <button class="btn btn-ghost btn-sm" onclick="navigate('local-vendors')">
          <i class="fas fa-warehouse"></i> Master Vendor Lokal
        </button>
      </div>
    </div>

    <!-- RINGKASAN TKDN -->
    <div class="card" style="border-color:${tkdnOk?'var(--accent-green)':'var(--accent-yellow)'};margin-bottom:20px;">
      <div class="card-header">
        <h3><i class="fas fa-calculator"></i> Estimasi TKDN dari BOM Lokal</h3>
        ${tkdnOk ? '<span class="chip" style="color:var(--accent-green);">✅ Target Tercapai</span>'
                 : `<span class="chip" style="color:var(--accent-yellow);">⚠️ Kurang ${Math.max(0, targetTkdn - totals.tkdn).toFixed(1)}% dari target ${targetTkdn}%</span>`}
      </div>
      <div class="grid-4">
        <div>
          <div class="stat-label" style="color:var(--accent-green);">🇮🇩 BOM Lokal</div>
          <div class="stat-value" style="font-size:20px;color:var(--accent-green);">${fmtIDR(totals.totalLocal)}</div>
          <div class="stat-sub">${totals.localItems.length} part</div>
        </div>
        <div>
          <div class="stat-label" style="color:var(--accent-orange);">🌏 BOM Impor</div>
          <div class="stat-value" style="font-size:20px;color:var(--accent-orange);">${fmtIDR(totals.totalImport)}</div>
          <div class="stat-sub">${totals.importItems.length} part</div>
        </div>
        <div>
          <div class="stat-label">💰 Total BOM</div>
          <div class="stat-value" style="font-size:20px;">${fmtIDR(totals.totalCost)}</div>
          <div class="stat-sub">${totals.localItems.length + totals.importItems.length} part</div>
        </div>
        <div>
          <div class="stat-label">📊 Estimasi TKDN</div>
          <div class="stat-value" style="font-size:24px;color:${tkdnOk?'var(--accent-green)':'var(--accent-yellow)'};">
            ${totals.tkdn.toFixed(1)}%
          </div>
          <div class="stat-sub">Target: ${targetTkdn}%</div>
        </div>
      </div>
    </div>

    <!-- DETAIL BOM LOKAL -->
    <div class="card" style="margin-bottom:20px;border-left:4px solid var(--accent-green);">
      <div class="card-header">
        <h3><i class="fas fa-industry" style="color:var(--accent-green);"></i> 🇮🇩 Detail BOM Lokal — Part yang Dibuat Lokal</h3>
        <span class="chip">${totals.localItems.length} Part</span>
      </div>
      ${totals.localItems.length === 0 
        ? emptyState('Belum ada part lokal. Klik "Tambah Part BOM" dengan Asal = LOCAL.','fa-industry') 
        : `
      <div class="table-wrap"><table>
        <thead><tr>
          <th>Part No</th>
          <th>Nama Komponen</th>
          <th>Spesifikasi</th>
          <th>Qty</th>
          <th>Harga Satuan</th>
          <th>Subtotal</th>
          <th>Vendor Lokal</th>
          <th>Kontribusi TKDN</th>
          <th>Aksi</th>
        </tr></thead>
        <tbody>${totals.localItems.map(b => {
          const qty = +(b.qty || 1);
          const unit = +(b.unit_cost || b.price || 0);
          const subtotal = totals.itemCost(b);
          const kontribusi = totals.totalCost > 0 ? ((subtotal / totals.totalCost) * 100).toFixed(2) : '0.00';
          return `
            <tr>
              <td><strong style="font-family:'Courier New',monospace;font-size:11px;">${esc(b.part_number||'-')}</strong></td>
              <td><strong>${esc(b.component_name)}</strong></td>
              <td style="font-size:11px;max-width:180px;">${esc(b.specification||'-')}</td>
              <td>${qty} <small class="text-muted">${esc(b.unit||'pcs')}</small></td>
              <td>${fmtIDR(unit)}</td>
              <td><strong>${fmtIDR(subtotal)}</strong></td>
              <td>
                ${b.local_vendor_name 
                  ? `<span class="chip" style="color:var(--accent-cyan);border-color:var(--accent-cyan);">
                       <i class="fas fa-warehouse"></i> ${esc(b.local_vendor_name)}
                     </span>`
                  : '<span class="chip" style="color:var(--accent-red);border-color:var(--accent-red);"><i class="fas fa-exclamation-triangle"></i> Belum di-set</span>'}
              </td>
              <td>
                <div class="score-bar">
                  <span style="font-size:10px;font-weight:700;min-width:45px;">${kontribusi}%</span>
                  <div class="bar"><div style="width:${Math.min(100, parseFloat(kontribusi))}%;"></div></div>
                </div>
              </td>
              <td style="white-space:nowrap;">
                <button class="btn btn-sm btn-ghost" onclick="showEditBOMModal('${b.id}')"><i class="fas fa-pen"></i></button>
                <button class="btn btn-sm btn-danger" onclick="deleteBOM('${b.id}')"><i class="fas fa-trash"></i></button>
              </td>
            </tr>`;
        }).join('')}</tbody>
      </table></div>`}
    </div>

    <!-- DETAIL BOM IMPOR -->
    <div class="card" style="border-left:4px solid var(--accent-orange);">
      <div class="card-header">
        <h3><i class="fas fa-ship" style="color:var(--accent-orange);"></i> 🌏 BOM Impor</h3>
        <span class="chip">${totals.importItems.length} Part</span>
      </div>
      ${totals.importItems.length === 0 ? emptyState('Tidak ada part impor.','fa-ship') : `
      <div class="table-wrap"><table>
        <thead><tr>
          <th>Part No</th><th>Nama</th><th>Qty</th><th>Harga Satuan</th><th>Subtotal</th><th>Aksi</th>
        </tr></thead>
        <tbody>${totals.importItems.map(b => `
          <tr>
            <td style="font-family:'Courier New',monospace;font-size:11px;">${esc(b.part_number||'-')}</td>
            <td>${esc(b.component_name)}</td>
            <td>${+(b.qty||1)} ${esc(b.unit||'pcs')}</td>
            <td>${fmtIDR(b.unit_cost||b.price)}</td>
            <td><strong>${fmtIDR(totals.itemCost(b))}</strong></td>
            <td style="white-space:nowrap;">
              <button class="btn btn-sm btn-ghost" onclick="showEditBOMModal('${b.id}')"><i class="fas fa-pen"></i></button>
              <button class="btn btn-sm btn-danger" onclick="deleteBOM('${b.id}')"><i class="fas fa-trash"></i></button>
            </td>
          </tr>`).join('')}</tbody>
      </table></div>`}
    </div>

    <div class="card" style="margin-top:20px;border-color:var(--accent-blue);">
      <div class="card-header"><h3><i class="fas fa-info-circle" style="color:var(--accent-blue);"></i> Catatan TKDN</h3></div>
      <ul style="font-size:12px;color:var(--text-secondary);line-height:1.8;padding-left:20px;">
        <li><strong>Estimasi TKDN</strong> dihitung dari formula: <code>Σ subtotal BOM Lokal ÷ Σ subtotal semua BOM × 100%</code>.</li>
        <li>Setelah BOM Lokal terisi lengkap dengan vendor, lanjut ke <strong>Tahap 7: Survey TKDN Internal</strong> untuk verifikasi lapangan.</li>
        <li>Simpan <strong>PO, Invoice, Faktur Pajak</strong> untuk masing-masing vendor lokal sebagai bukti TKDN.</li>
      </ul>
    </div>
  `;
}

function showAddBOMModal() {
  const p = getSelectedProduct();
  if (!p) return toast('Pilih produk dulu','error');
  const vendorOptions = APP.localVendors.filter(v => v.is_active);

  openModal('Tambah Part BOM', `
    <form onsubmit="saveBOM(event)">
      <div class="form-row">
        <div class="form-group"><label>Kategori *</label>
          <select id="b_cat">
            <option value="UNIT">UNIT (Komponen Utama)</option>
            <option value="PACKAGING">PACKAGING</option>
          </select>
        </div>
        <div class="form-group"><label>Asal *</label>
          <select id="b_origin" onchange="toggleLocalVendorField()">
            <option value="LOCAL">🇮🇩 LOCAL</option>
            <option value="IMPORT">🌏 IMPORT</option>
          </select>
        </div>
      </div>

      <div class="form-row">
        <div class="form-group"><label>Part Number</label>
          <input type="text" id="b_partno" placeholder="ASM-CHS-001" />
        </div>
        <div class="form-group"><label>Nama Komponen *</label>
          <input type="text" id="b_name" required placeholder="Casing Aluminium Outer" />
        </div>
      </div>

      <div class="form-group"><label>Spesifikasi</label>
        <textarea id="b_spec" placeholder="Material, ukuran, standar..."></textarea>
      </div>

      <div class="form-row">
        <div class="form-group"><label>Qty *</label>
          <input type="number" id="b_qty" value="1" min="1" required oninput="recalcBOMSubtotal()" />
        </div>
        <div class="form-group"><label>Unit</label>
          <input type="text" id="b_unit" value="pcs" />
        </div>
      </div>

      <div class="form-row">
        <div class="form-group"><label>Harga Satuan (IDR) *</label>
          <input type="text" id="b_unitcost" class="formatted-number" placeholder="250.000"
                 oninput="handleNumberInput(event);recalcBOMSubtotal()" inputmode="numeric" required />
        </div>
        <div class="form-group"><label>Subtotal (auto)</label>
          <input type="text" id="b_subtotal" class="formatted-number" readonly style="opacity:0.7;" />
        </div>
      </div>

      <div class="form-group" id="localVendorField">
        <label>Vendor Lokal (dari Master) *</label>
        <select id="b_local_vendor">
          <option value="">— Pilih Vendor Lokal —</option>
          ${vendorOptions.map(v => `<option value="${v.id}" data-name="${esc(v.vendor_name)}">
            ${esc(v.vendor_code)} — ${esc(v.vendor_name)} (${esc(v.city||'-')})
          </option>`).join('')}
        </select>
        <small class="text-muted" style="display:block;margin-top:4px;">
          Vendor belum terdaftar? <a href="#" onclick="event.preventDefault();closeModal();navigate('local-vendors');" style="color:var(--accent-blue);">Tambah di Master Vendor Lokal →</a>
        </small>
      </div>

      <div style="font-size:11px;color:var(--text-muted);padding:8px;background:var(--bg-input);border-radius:6px;margin-bottom:12px;">
        💡 <strong>Bukti TKDN:</strong> Simpan PO, Invoice, Faktur Pajak atas nama perusahaan untuk audit.
      </div>

      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button type="button" class="btn btn-ghost" onclick="closeModal()">Batal</button>
        <button type="submit" class="btn btn-primary"><i class="fas fa-save"></i> Simpan</button>
      </div>
    </form>
  `);
  toggleLocalVendorField();
}

function toggleLocalVendorField() {
  const origin = document.getElementById('b_origin').value;
  const field = document.getElementById('localVendorField');
  if (field) field.style.display = origin === 'LOCAL' ? 'block' : 'none';
}

function recalcBOMSubtotal() {
  const qty = parseInt(document.getElementById('b_qty').value) || 0;
  const unit = parseFormattedNumber(document.getElementById('b_unitcost').value);
  const sub = qty * unit;
  document.getElementById('b_subtotal').value = formatNumber(sub);
}

async function saveBOM(e) {
  e.preventDefault();
  const p = getSelectedProduct();
  const code = genCode('BOM', APP.dualBOM, 'bom_code');
  const origin = document.getElementById('b_origin').value;

  const qty = parseInt(document.getElementById('b_qty').value) || 1;
  const unitCost = parseFormattedNumber(document.getElementById('b_unitcost').value);
  const subtotal = qty * unitCost;

  let localVendorId = null, localVendorName = null;
  if (origin === 'LOCAL') {
    const sel = document.getElementById('b_local_vendor');
    if (!sel.value) return toast('❌ Pilih vendor lokal terlebih dahulu!', 'error');
    localVendorId = sel.value;
    localVendorName = sel.options[sel.selectedIndex].dataset.name;
  }

  showLoading(true);
  const res = await sbInsert('dual_bom', {
    bom_code: code,
    product_id: p.id,
    category: document.getElementById('b_cat').value,
    origin: origin,
    part_number: document.getElementById('b_partno').value || null,
    component_name: document.getElementById('b_name').value,
    specification: document.getElementById('b_spec').value || null,
    qty: qty,
    unit: document.getElementById('b_unit').value || 'pcs',
    unit_cost: unitCost,
    subtotal: subtotal,
    price: subtotal,
    local_vendor_id: localVendorId,
    local_vendor_name: localVendorName
  });
  if (res) await markPhaseInProgress(p.id, 6);
  showLoading(false);
  if (res) { toast('✅ Part BOM ditambahkan','success'); closeModal(); navigate('dual-bom-tkdn'); }
}

function showEditBOMModal(id) {
  const b = APP.dualBOM.find(x => x.id === id);
  if (!b) return toast('Part tidak ditemukan','error');
  const vendorOptions = APP.localVendors.filter(v => v.is_active);

  openModal(`Edit Part BOM: ${b.component_name}`, `
    <form onsubmit="updateBOM(event,'${id}')">
      <div class="form-row">
        <div class="form-group"><label>Kategori</label>
          <select id="eb_cat">
            <option value="UNIT" ${b.category==='UNIT'?'selected':''}>UNIT</option>
            <option value="PACKAGING" ${b.category==='PACKAGING'?'selected':''}>PACKAGING</option>
          </select>
        </div>
        <div class="form-group"><label>Asal</label>
          <select id="eb_origin" onchange="toggleEditLocalVendorField()">
            <option value="LOCAL" ${b.origin==='LOCAL'?'selected':''}>🇮🇩 LOCAL</option>
            <option value="IMPORT" ${b.origin==='IMPORT'?'selected':''}>🌏 IMPORT</option>
          </select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Part Number</label><input type="text" id="eb_partno" value="${esc(b.part_number||'')}" /></div>
        <div class="form-group"><label>Nama *</label><input type="text" id="eb_name" value="${esc(b.component_name)}" required /></div>
      </div>
      <div class="form-group"><label>Spesifikasi</label><textarea id="eb_spec">${esc(b.specification||'')}</textarea></div>
      <div class="form-row">
        <div class="form-group"><label>Qty</label>
          <input type="number" id="eb_qty" value="${b.qty||1}" min="1" oninput="recalcEditBOMSubtotal()" />
        </div>
        <div class="form-group"><label>Unit</label><input type="text" id="eb_unit" value="${esc(b.unit||'pcs')}" /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Harga Satuan</label>
          <input type="text" id="eb_unitcost" class="formatted-number" 
                 value="${formatNumber(b.unit_cost||b.price||0)}"
                 oninput="handleNumberInput(event);recalcEditBOMSubtotal()" inputmode="numeric" />
        </div>
        <div class="form-group"><label>Subtotal (auto)</label>
          <input type="text" id="eb_subtotal" class="formatted-number" readonly 
                 value="${formatNumber((+(b.qty||1))*(+(b.unit_cost||b.price||0)))}" style="opacity:0.7;" />
        </div>
      </div>
      <div class="form-group" id="editLocalVendorField" style="${b.origin==='LOCAL'?'':'display:none;'}">
        <label>Vendor Lokal</label>
        <select id="eb_local_vendor">
          <option value="">— Pilih Vendor Lokal —</option>
          ${vendorOptions.map(v => `<option value="${v.id}" data-name="${esc(v.vendor_name)}" 
            ${b.local_vendor_id===v.id?'selected':''}>
            ${esc(v.vendor_code)} — ${esc(v.vendor_name)}
          </option>`).join('')}
        </select>
      </div>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button type="button" class="btn btn-ghost" onclick="closeModal()">Batal</button>
        <button type="submit" class="btn btn-primary"><i class="fas fa-save"></i> Update</button>
      </div>
    </form>
  `);
}

function toggleEditLocalVendorField() {
  const origin = document.getElementById('eb_origin').value;
  document.getElementById('editLocalVendorField').style.display = origin === 'LOCAL' ? 'block' : 'none';
}

function recalcEditBOMSubtotal() {
  const qty = parseInt(document.getElementById('eb_qty').value) || 0;
  const unit = parseFormattedNumber(document.getElementById('eb_unitcost').value);
  document.getElementById('eb_subtotal').value = formatNumber(qty * unit);
}

async function updateBOM(e, id) {
  e.preventDefault();
  const origin = document.getElementById('eb_origin').value;
  const qty = parseInt(document.getElementById('eb_qty').value) || 1;
  const unitCost = parseFormattedNumber(document.getElementById('eb_unitcost').value);
  const subtotal = qty * unitCost;

  let localVendorId = null, localVendorName = null;
  if (origin === 'LOCAL') {
    const sel = document.getElementById('eb_local_vendor');
    if (sel.value) {
      localVendorId = sel.value;
      localVendorName = sel.options[sel.selectedIndex].dataset.name;
    }
  }

  showLoading(true);
  const res = await sbUpdate('dual_bom', id, {
    category: document.getElementById('eb_cat').value,
    origin: origin,
    part_number: document.getElementById('eb_partno').value || null,
    component_name: document.getElementById('eb_name').value,
    specification: document.getElementById('eb_spec').value || null,
    qty: qty,
    unit: document.getElementById('eb_unit').value || 'pcs',
    unit_cost: unitCost,
    subtotal: subtotal,
    price: subtotal,
    local_vendor_id: localVendorId,
    local_vendor_name: localVendorName
  });
  showLoading(false);
  if (res) { toast('Part BOM diperbarui','success'); closeModal(); navigate('dual-bom-tkdn'); }
}

async function deleteBOM(id) {
  if (!confirm('Hapus part BOM ini?')) return;
  showLoading(true);
  if (await sbDelete('dual_bom', id)) { toast('Dihapus','success'); navigate('dual-bom-tkdn'); }
  showLoading(false);
}

// ================================================================
// VIEW 12: SURVEY TKDN (Tahap 7) — v5.3 NEW
// ================================================================
async function renderSurveyTKDN(el) {
  const p = getSelectedProduct();
  if (!p) { el.innerHTML = `<div class="card">${emptyState('Pilih produk dulu','fa-clipboard-question')}</div>`; return; }

  const gate = isTKDNSurveyGatePassed(p.id);
  const l1History = getSurveyHistory(p.id, 1);
  const l1Latest = l1History[0] || null;
  const picRndName = p.rnd_pic || '—';

  const l2Data = gate.vendors.map(vendorName => ({
    vendorName,
    history: getSurveyHistory(p.id, 2, vendorName),
    latest: getLatestSurvey(p.id, 2, vendorName)
  }));

  el.innerHTML = `
    ${stageProgressBar()}
    <div class="section-toolbar">
      <div class="left">
        <span class="chip"><i class="fas fa-clipboard-question"></i> Tahap 7: Survey TKDN Internal</span>
        ${productSelector()}
        <span class="chip" style="color:${gate.gateOpen?'var(--accent-green)':'var(--accent-yellow)'};border-color:${gate.gateOpen?'var(--accent-green)':'var(--accent-yellow)'};">
          <i class="fas fa-${gate.gateOpen?'lock-open':'lock'}"></i>
          ${gate.gateOpen ? 'Gate Tahap 8 Terbuka' : 'Gate Tahap 8 Terkunci'}
        </span>
        <span class="chip"><i class="fas fa-user-tie"></i> PIC R&D: <strong>${esc(picRndName)}</strong></span>
      </div>
      <div class="right">
        ${gate.gateOpen ? nextStageButton(7, 'Lanjut ke Tahap 8 (Handover)') : ''}
      </div>
    </div>

    ${!gate.gateOpen ? `
      <div class="missing-tahap-banner">
        <strong>ℹ️ Gate Terkunci.</strong> Tahap 8 (Handover) hanya bisa dimulai setelah:
        <ul style="margin-left:18px;margin-top:6px;">
          <li>Layer 1 (Pabrik Sendiri) = <strong>Passed</strong> ${gate.l1Passed?'✅':'⏳'}</li>
          <li>Semua Layer 2 (Vendor Lokal) = <strong>Passed</strong>
            ${gate.vendors.length===0 ? '⏳ (belum ada vendor di BOM)' 
              : gate.allL2Passed ? '✅'
              : `⏳ (${l2Data.filter(x=>x.latest?.status==='Passed').length}/${gate.vendors.length})`}
          </li>
        </ul>
      </div>
    ` : ''}

    <!-- LAYER 1 -->
    <div class="card" style="margin-bottom:20px;border-left:4px solid var(--accent-purple);">
      <div class="card-header">
        <h3><i class="fas fa-industry" style="color:var(--accent-purple);"></i> Layer 1 — Survey Pabrik Internal (Pabrikan Kita)</h3>
        ${l1Latest ? statusBadge(l1Latest.status) : '<span class="chip" style="color:var(--text-muted);">Belum ada survey</span>'}
      </div>

      <div class="grid-3" style="margin-bottom:14px;">
        <div class="estimation-card" style="border-color:var(--accent-purple);">
          <div class="est-label" style="color:var(--accent-purple);">Total Attempt</div>
          <div class="est-value" style="color:var(--accent-purple);">${l1History.length}</div>
          <div class="est-unit">kali</div>
        </div>
        <div class="estimation-card" style="border-color:${gate.l1Passed?'var(--accent-green)':'var(--border-color)'};">
          <div class="est-label" style="color:${gate.l1Passed?'var(--accent-green)':'var(--text-muted)'};">Status Terakhir</div>
          <div class="est-value" style="color:${gate.l1Passed?'var(--accent-green)':'var(--text-muted)'};font-size:16px;">
            ${l1Latest?.status || '—'}
          </div>
          <div class="est-sub">${l1Latest?.score ? `Score: ${l1Latest.score}` : ''}</div>
        </div>
        <div class="estimation-card">
          <div class="est-label">Jadwal Terakhir</div>
          <div class="est-value" style="font-size:13px;">
            ${l1Latest?.scheduled_date ? esc(l1Latest.scheduled_date) : '—'}
          </div>
          <div class="est-sub">${l1Latest?.scheduled_time ? esc((l1Latest.scheduled_time||'').substring(0,5)) : ''}</div>
        </div>
      </div>

      <div style="display:flex;gap:8px;justify-content:flex-end;margin-bottom:14px;">
        <button class="btn btn-primary btn-sm" onclick="showSurveyModal(1,'MANUFACTURER',null,'${esc(p.name).replace(/'/g,"\\'")}')">
          <i class="fas fa-plus"></i> Catat Survey Layer 1
        </button>
      </div>

      ${l1History.length === 0 ? emptyState('Belum ada survey Layer 1. Klik tombol di atas untuk mencatat kunjungan pertama.','fa-calendar-check') : `
        <div class="audit-timeline">
          ${l1History.map(s => {
            const cls = s.status === 'Passed' ? 'done'
                      : s.status === 'Failed' ? 'warning'
                      : s.status === 'In Progress' ? 'active' : '';
            return `
              <div class="audit-node ${cls}">
                <div class="node-title">
                  <i class="fas fa-clipboard-check" style="margin-right:6px;"></i>
                  ${esc(s.survey_code)} — ${statusBadge(s.status)}
                </div>
                <div class="node-meta">
                  📅 Jadwal: <strong>${esc(s.scheduled_date||'-')} ${esc((s.scheduled_time||'').substring(0,5))}</strong>
                  ${s.actual_date ? ` · ✅ Aktual: <strong>${esc(s.actual_date)} ${esc((s.actual_time||'').substring(0,5))}</strong>` : ''}
                  · 👤 ${esc(s.pic_rnd||'-')}
                  ${s.score ? ` · 🎯 Score: <strong>${s.score}</strong>` : ''}
                </div>
                ${s.failure_reason ? `<div style="font-size:11px;color:var(--accent-red);margin-top:6px;padding:8px 12px;background:rgba(248,113,113,0.1);border-left:3px solid var(--accent-red);border-radius:6px;">
                  <strong>❌ Alasan Tidak Lolos:</strong> ${esc(s.failure_reason)}
                </div>` : ''}
                ${s.notes ? `<div style="font-size:11px;color:var(--text-muted);margin-top:6px;">📝 ${esc(s.notes)}</div>` : ''}
                <div style="margin-top:8px;display:flex;gap:6px;">
                  <button class="btn btn-sm btn-ghost" onclick="showEditSurveyModal('${s.id}')"><i class="fas fa-pen"></i> Update</button>
                  <button class="btn btn-sm btn-danger" onclick="deleteSurvey('${s.id}')"><i class="fas fa-trash"></i></button>
                </div>
              </div>`;
          }).join('')}
        </div>
      `}
    </div>

    <!-- LAYER 2 -->
    <div class="card" style="border-left:4px solid var(--accent-cyan);">
      <div class="card-header">
        <h3><i class="fas fa-link" style="color:var(--accent-cyan);"></i> Layer 2 — Survey Vendor Lokal (Supply Chain)</h3>
        <span class="chip">${gate.vendors.length} Vendor dari BOM</span>
      </div>

      ${gate.vendors.length === 0 ? `
        <div class="missing-tahap-banner">
          <strong>⚠️ Belum ada vendor lokal di BOM produk ini.</strong><br/>
          Isi dulu part lokal di <a href="#" onclick="event.preventDefault();navigate('dual-bom-tkdn');" style="color:var(--accent-blue);font-weight:600;">Dual BOM</a>
          — pastikan setiap part lokal punya <strong>vendor lokal</strong> yang dipilih.
        </div>
      ` : `
        <div style="display:flex;flex-direction:column;gap:12px;">
          ${l2Data.map(({vendorName, latest, history}) => {
            const status = latest?.status || 'Not Started';
            const cls = status === 'Passed' ? 'var(--accent-green)'
                      : status === 'Failed' ? 'var(--accent-red)'
                      : 'var(--text-muted)';
            const vendorMaster = APP.localVendors.find(v => v.vendor_name === vendorName);
            return `
              <div style="padding:14px;background:var(--bg-input);border-radius:10px;border-left:3px solid ${cls};">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                  <div>
                    <div style="font-weight:700;font-size:13px;">
                      🏭 ${esc(vendorName)}
                      ${vendorMaster ? `<span class="chip" style="font-size:9px;margin-left:6px;">${esc(vendorMaster.vendor_code)}</span>` : ''}
                    </div>
                    <div style="font-size:11px;color:var(--text-muted);margin-top:2px;">
                      ${history.length} attempt
                      ${latest?.scheduled_date ? ` · Jadwal terakhir: ${esc(latest.scheduled_date)} ${esc((latest.scheduled_time||'').substring(0,5))}` : ''}
                    </div>
                  </div>
                  <div style="display:flex;gap:6px;align-items:center;">
                    ${latest ? statusBadge(latest.status) : '<span class="chip">Belum disurvey</span>'}
                    <button class="btn btn-sm btn-primary" 
                            onclick="showSurveyModal(2,'LOCAL_VENDOR',null,'${esc(vendorName).replace(/'/g,"\\'")}')">
                      <i class="fas fa-plus"></i> Catat
                    </button>
                  </div>
                </div>

                ${history.length > 0 ? `
                  <details style="margin-top:10px;">
                    <summary style="cursor:pointer;font-size:11px;color:var(--text-secondary);font-weight:600;">
                      📜 Lihat history (${history.length} attempt)
                    </summary>
                    <div class="audit-timeline" style="margin-top:10px;">
                      ${history.map(s => {
                        const c = s.status === 'Passed' ? 'done'
                                : s.status === 'Failed' ? 'warning'
                                : s.status === 'In Progress' ? 'active' : '';
                        return `
                          <div class="audit-node ${c}">
                            <div class="node-title">${esc(s.survey_code)} — ${statusBadge(s.status)}</div>
                            <div class="node-meta">
                              📅 ${esc(s.scheduled_date||'-')} ${esc((s.scheduled_time||'').substring(0,5))}
                              ${s.actual_date ? ` · ✅ ${esc(s.actual_date)}` : ''}
                              · 👤 ${esc(s.pic_rnd||'-')}
                            </div>
                            ${s.failure_reason ? `<div style="font-size:11px;color:var(--accent-red);margin-top:4px;padding:6px 10px;background:rgba(248,113,113,0.1);border-radius:6px;">
                              ❌ ${esc(s.failure_reason)}
                            </div>` : ''}
                            <div style="margin-top:6px;display:flex;gap:6px;">
                              <button class="btn btn-sm btn-ghost" onclick="showEditSurveyModal('${s.id}')"><i class="fas fa-pen"></i></button>
                              <button class="btn btn-sm btn-danger" onclick="deleteSurvey('${s.id}')"><i class="fas fa-trash"></i></button>
                            </div>
                          </div>
                        `;
                      }).join('')}
                    </div>
                  </details>
                ` : ''}
              </div>
            `;
          }).join('')}
        </div>
      `}
    </div>
  `;
}

function showSurveyModal(layer, targetType, targetId, targetName) {
  const p = getSelectedProduct();
  if (!p) return toast('Pilih produk dulu','error');
  const now = new Date();
  const today = now.toISOString().split('T')[0];
  const nowTime = now.toTimeString().substring(0,5);

  openModal(`📋 Catat Survey TKDN — Layer ${layer}`, `
    <form onsubmit="saveSurvey(event)">
      <input type="hidden" id="sv_layer" value="${layer}" />
      <input type="hidden" id="sv_target_type" value="${targetType}" />
      <input type="hidden" id="sv_target_id" value="${targetId||''}" />
      <input type="hidden" id="sv_target_name" value="${esc(targetName)}" />

      <div style="font-size:12px;padding:10px;background:var(--bg-input);border-radius:8px;margin-bottom:14px;">
        <strong>Produk:</strong> ${esc(p.name)}<br/>
        <strong>Layer:</strong> ${layer === 1 ? '1 — Pabrik Internal' : '2 — Vendor Lokal'}<br/>
        <strong>Target:</strong> ${esc(targetName)}
      </div>

      <div class="form-row">
        <div class="form-group"><label>Tanggal Jadwal Kunjungan *</label>
          <input type="date" id="sv_sched_date" value="${today}" required />
        </div>
        <div class="form-group"><label>Jam Jadwal Kunjungan *</label>
          <input type="time" id="sv_sched_time" value="${nowTime}" required />
        </div>
      </div>

      <div class="form-row">
        <div class="form-group"><label>Tanggal Aktual Kunjungan</label>
          <input type="date" id="sv_actual_date" />
        </div>
        <div class="form-group"><label>Jam Aktual Kunjungan</label>
          <input type="time" id="sv_actual_time" />
        </div>
      </div>

      <div class="form-row">
        <div class="form-group"><label>PIC R&D Surveyor *</label>
          <input type="text" id="sv_pic" value="${esc(p.rnd_pic || 'Fery')}" required />
        </div>
        <div class="form-group"><label>Status *</label>
          <select id="sv_status" onchange="toggleFailureReason(this.value)">
            <option value="Scheduled">📅 Scheduled (Terjadwal)</option>
            <option value="In Progress">🔄 In Progress</option>
            <option value="Passed">✅ Passed (Lolos)</option>
            <option value="Failed">❌ Failed (Tidak Lolos)</option>
            <option value="Rescheduled">🔁 Rescheduled</option>
            <option value="Cancelled">🚫 Cancelled</option>
          </select>
        </div>
      </div>

      <div class="form-row">
        <div class="form-group"><label>Score Evaluasi (0–100)</label>
          <input type="number" id="sv_score" min="0" max="100" placeholder="85" />
        </div>
        <div class="form-group"><label>Evidence URL (opsional)</label>
          <input type="text" id="sv_evidence" placeholder="https://..." />
        </div>
      </div>

      <div class="form-group" id="failureReasonWrap" style="display:none;">
        <label style="color:var(--accent-red);">❌ Alasan Tidak Lolos *</label>
        <textarea id="sv_failure" placeholder="Contoh: Dokumen NIB belum lengkap, layout produksi tidak sesuai standar, mesin kalibrasi belum tersertifikasi, dsb."></textarea>
      </div>

      <div class="form-group"><label>Catatan Tambahan</label>
        <textarea id="sv_notes" placeholder="Hasil temuan, observasi lapangan, rekomendasi perbaikan..."></textarea>
      </div>

      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button type="button" class="btn btn-ghost" onclick="closeModal()">Batal</button>
        <button type="submit" class="btn btn-primary"><i class="fas fa-save"></i> Simpan Survey</button>
      </div>
    </form>
  `);
}

function toggleFailureReason(status) {
  const w = document.getElementById('failureReasonWrap');
  if (w) w.style.display = (status === 'Failed') ? 'block' : 'none';
}

async function saveSurvey(e) {
  e.preventDefault();
  const p = getSelectedProduct();
  const layer = parseInt(document.getElementById('sv_layer').value);
  const status = document.getElementById('sv_status').value;
  const failure = document.getElementById('sv_failure')?.value?.trim() || null;

  if (status === 'Failed' && !failure) {
    return toast('❌ Alasan tidak lolos wajib diisi!', 'error');
  }

  const code = genCode('SVTKDN', APP.tkdnSurveys, 'survey_code');
  showLoading(true);
  const res = await sbInsert('tkdn_surveys', {
    survey_code: code,
    product_id: p.id,
    layer: layer,
    target_type: document.getElementById('sv_target_type').value,
    target_id: document.getElementById('sv_target_id').value || null,
    target_name: document.getElementById('sv_target_name').value,
    pic_rnd: document.getElementById('sv_pic').value,
    scheduled_date: document.getElementById('sv_sched_date').value || null,
    scheduled_time: document.getElementById('sv_sched_time').value || null,
    actual_date: document.getElementById('sv_actual_date').value || null,
    actual_time: document.getElementById('sv_actual_time').value || null,
    status: status,
    score: parseInt(document.getElementById('sv_score').value) || null,
    failure_reason: failure,
    evidence_url: document.getElementById('sv_evidence').value || null,
    notes: document.getElementById('sv_notes').value || null
  });
  if (res) await markPhaseInProgress(p.id, 7);
  showLoading(false);
  if (res) { toast(`✅ Survey Layer ${layer} tercatat`, 'success'); closeModal(); navigate('tkdn-survey'); }
}

function showEditSurveyModal(id) {
  const s = APP.tkdnSurveys.find(x => x.id === id);
  if (!s) return;
  openModal(`Update Survey: ${s.survey_code}`, `
    <form onsubmit="updateSurvey(event,'${id}')">
      <div style="font-size:12px;padding:10px;background:var(--bg-input);border-radius:8px;margin-bottom:14px;">
        <strong>Layer:</strong> ${s.layer} · <strong>Target:</strong> ${esc(s.target_name||'-')}
      </div>

      <div class="form-row">
        <div class="form-group"><label>Tanggal Jadwal</label><input type="date" id="es_sched_date" value="${esc(s.scheduled_date||'')}" /></div>
        <div class="form-group"><label>Jam Jadwal</label><input type="time" id="es_sched_time" value="${esc(s.scheduled_time||'')}" /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Tanggal Aktual</label><input type="date" id="es_actual_date" value="${esc(s.actual_date||'')}" /></div>
        <div class="form-group"><label>Jam Aktual</label><input type="time" id="es_actual_time" value="${esc(s.actual_time||'')}" /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>PIC R&D</label><input type="text" id="es_pic" value="${esc(s.pic_rnd||'')}" /></div>
        <div class="form-group"><label>Status</label>
          <select id="es_status" onchange="toggleEditFailureReason(this.value)">
            ${['Scheduled','In Progress','Passed','Failed','Rescheduled','Cancelled'].map(x => 
              `<option ${s.status===x?'selected':''}>${x}</option>`
            ).join('')}
          </select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Score</label><input type="number" id="es_score" min="0" max="100" value="${s.score||''}" /></div>
        <div class="form-group"><label>Evidence URL</label><input type="text" id="es_evidence" value="${esc(s.evidence_url||'')}" /></div>
      </div>
      <div class="form-group" id="editFailureWrap" style="${s.status==='Failed'?'':'display:none;'}">
        <label style="color:var(--accent-red);">❌ Alasan Tidak Lolos</label>
        <textarea id="es_failure">${esc(s.failure_reason||'')}</textarea>
      </div>
      <div class="form-group"><label>Catatan</label><textarea id="es_notes">${esc(s.notes||'')}</textarea></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button type="button" class="btn btn-ghost" onclick="closeModal()">Batal</button>
        <button type="submit" class="btn btn-primary"><i class="fas fa-save"></i> Update</button>
      </div>
    </form>
  `);
}

function toggleEditFailureReason(status) {
  const w = document.getElementById('editFailureWrap');
  if (w) w.style.display = (status === 'Failed') ? 'block' : 'none';
}

async function updateSurvey(e, id) {
  e.preventDefault();
  const status = document.getElementById('es_status').value;
  const failure = document.getElementById('es_failure')?.value?.trim() || null;
  if (status === 'Failed' && !failure) return toast('❌ Alasan tidak lolos wajib diisi!','error');

  showLoading(true);
  const res = await sbUpdate('tkdn_surveys', id, {
    scheduled_date: document.getElementById('es_sched_date').value || null,
    scheduled_time: document.getElementById('es_sched_time').value || null,
    actual_date: document.getElementById('es_actual_date').value || null,
    actual_time: document.getElementById('es_actual_time').value || null,
    pic_rnd: document.getElementById('es_pic').value,
    status: status,
    score: parseInt(document.getElementById('es_score').value) || null,
    failure_reason: failure,
    evidence_url: document.getElementById('es_evidence').value || null,
    notes: document.getElementById('es_notes').value || null,
    updated_at: new Date().toISOString()
  });
  showLoading(false);
  if (res) { toast('Survey diperbarui','success'); closeModal(); navigate('tkdn-survey'); }
}

async function deleteSurvey(id) {
  if (!confirm('Hapus record survey ini? History akan hilang.')) return;
  showLoading(true);
  if (await sbDelete('tkdn_surveys', id)) { toast('Survey dihapus','success'); navigate('tkdn-survey'); }
  showLoading(false);
}

// ================================================================
// VIEW 13: HANDOVER & POST-MARKET (Tahap 8)
// ================================================================
async function renderHandover(el) {
  const p = getSelectedProduct();
  const data = APP.postMarket.filter(s => !p || s.product_id === p.id);
  const actualStage = p ? (p.current_stage ?? 0) : 0;

  el.innerHTML = `
    ${stageProgressBar()}
    <div class="section-toolbar">
      <div class="left"><span class="chip"><i class="fas fa-handshake-angle"></i> Tahap 8: Post-Market Surveillance & Handover</span>${productSelector()}</div>
      <div class="right">
        <button class="btn btn-primary btn-sm" onclick="showAddSurveillanceModal()"><i class="fas fa-plus"></i> Tambah</button>
        ${actualStage === MAX_STAGE ? nextStageButton(8, '🎉 Selesaikan Proyek') : ''}
      </div>
    </div>
    <div class="card" style="margin-bottom:20px;">
      <div class="card-header"><h3>🔍 Post-Market Surveillance</h3><span class="chip">${data.length} Aktivitas</span></div>
      ${data.length === 0 ? emptyState('Belum ada','fa-magnifying-glass') : `
      <div class="table-wrap"><table>
        <thead><tr><th>Kode</th><th>Aktivitas</th><th>Temuan</th><th>Tindakan</th><th>Tanggal</th><th>Status</th><th>Aksi</th></tr></thead>
        <tbody>${data.map(s => `
          <tr><td><strong>${esc(s.surveillance_code)}</strong></td><td>${esc(s.activity_type)}</td>
          <td style="max-width:200px;font-size:11px;">${esc(s.findings||'-')}</td>
          <td style="max-width:200px;font-size:11px;">${esc(s.action_taken||'-')}</td>
          <td>${esc(s.report_date||'-')}</td><td>${statusBadge(s.status)}</td>
          <td><button class="btn btn-sm btn-danger" onclick="deleteSurveillance('${s.id}')"><i class="fas fa-trash"></i></button></td>
          </tr>`).join('')}</tbody>
      </table></div>`}
    </div>

    <div class="card" style="border-color:var(--accent-blue);">
      <div class="card-header"><h3>📦 Handover Proyek ke Produksi & PJT</h3></div>
      <p style="font-size:12px;color:var(--text-secondary);line-height:1.6;">
        Serah terima penuh seluruh dokumentasi R&D, master file BOM, dan berkas sertifikasi dari Tim R&D ke Tim Produksi & Tim PJT Operasional.
      </p>
      ${actualStage < MAX_STAGE ? `
        <div class="missing-tahap-banner" style="margin-top:12px;">
          <strong>⚠️ Terkunci.</strong> Produk masih di <strong>Tahap ${actualStage}/${MAX_STAGE}</strong>. Handover hanya bisa dilakukan setelah produk mencapai Tahap 8.
        </div>
      ` : ''}
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px;">
        <button class="btn btn-success btn-sm" onclick="confirmHandover('${p?.id||''}')" ${actualStage < MAX_STAGE ? 'disabled' : ''}>
          <i class="fas fa-handshake"></i> Konfirmasi Serah Terima
        </button>
      </div>
    </div>
  `;
}
function showAddSurveillanceModal() {
  const p = getSelectedProduct();
  if (!p) return toast('Pilih produk dulu','error');
  openModal('Tambah Aktivitas (Tahap 8)', `
    <form onsubmit="saveSurveillance(event)">
      <div class="form-group"><label>Jenis *</label>
        <select id="s_type"><option>Complaint Handling</option><option>Periodic Report</option><option>Field Safety Corrective Action</option><option>Audit Post-Market</option></select>
      </div>
      <div class="form-group"><label>Temuan</label><textarea id="s_find"></textarea></div>
      <div class="form-group"><label>Tindakan</label><textarea id="s_act"></textarea></div>
      <div class="form-row">
        <div class="form-group"><label>Tanggal</label><input type="date" id="s_date" /></div>
        <div class="form-group"><label>Status</label>
          <select id="s_status"><option>Open</option><option>In Progress</option><option>Closed</option></select>
        </div>
      </div>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button type="button" class="btn btn-ghost" onclick="closeModal()">Batal</button>
        <button type="submit" class="btn btn-primary"><i class="fas fa-save"></i> Simpan</button>
      </div>
    </form>
  `);
}
async function saveSurveillance(e) {
  e.preventDefault();
  const p = getSelectedProduct();
  const code = genCode('SURV', APP.postMarket, 'surveillance_code');
  showLoading(true);
  const res = await sbInsert('post_market', {
    surveillance_code: code, product_id: p.id,
    activity_type: document.getElementById('s_type').value,
    findings: document.getElementById('s_find').value,
    action_taken: document.getElementById('s_act').value,
    report_date: document.getElementById('s_date').value || null,
    status: document.getElementById('s_status').value
  });
  if (res) await markPhaseInProgress(p.id, 8);
  showLoading(false);
  if (res) { toast('Disimpan','success'); closeModal(); navigate('handover-project'); }
}
async function deleteSurveillance(id) {
  if (!confirm('Hapus?')) return;
  showLoading(true);
  if (await sbDelete('post_market', id)) { toast('Dihapus','success'); navigate('handover-project'); }
  showLoading(false);
}

async function confirmHandover(productId) {
  if (!productId) return;
  const p = APP.products.find(x => x.id === productId);
  if (!p) {
    toast('Produk tidak ditemukan', 'error');
    return;
  }
  
  const actualStage = p.current_stage ?? 0;
  if (actualStage < MAX_STAGE) {
    toast(`❌ Tidak bisa handover. Produk masih di Tahap ${actualStage}/${MAX_STAGE}. Selesaikan semua tahap terlebih dahulu.`, 'error');
    return;
  }

  if (!confirm('Konfirmasi serah terima dokumentasi ke Tim Produksi & PJT?')) return;
  showLoading(true);
  await sbUpdate('products', productId, {
    status: 'Completed',
    completion: 100
  });
  showLoading(false);
  toast('✅ Handover selesai! Proyek selesai.', 'success');
  navigate('dashboard');
}

// ================================================================
// VIEW 14: MASTER VENDOR LOKAL (v5.3 NEW)
// ================================================================
async function renderLocalVendors(el) {
  const q = APP.searchQuery;
  const data = q
    ? APP.localVendors.filter(v =>
        (v.vendor_name + (v.city||'') + (v.province||'') + (v.vendor_code||'')).toLowerCase().includes(q))
    : APP.localVendors;

  el.innerHTML = `
    <div class="section-toolbar">
      <div class="left">
        <span class="chip"><i class="fas fa-warehouse"></i> Master Vendor Lokal</span>
        <span class="chip">${data.length} Vendor</span>
        <span class="chip" style="color:var(--accent-green);">
          <i class="fas fa-check-circle"></i> ${data.filter(v=>v.is_active).length} Aktif
        </span>
      </div>
      <div class="right">
        <button class="btn btn-primary" onclick="showAddLocalVendorModal()">
          <i class="fas fa-plus"></i> Tambah Vendor Lokal
        </button>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <h3>🏭 Database Pemasok Lokal (Layer 2 TKDN)</h3>
        <span class="chip">Digunakan untuk Survey TKDN Layer 2</span>
      </div>
      ${data.length === 0 ? emptyState('Belum ada vendor lokal. Klik tombol di atas untuk menambah.','fa-warehouse') : `
      <div class="table-wrap"><table>
        <thead><tr>
          <th>Kode</th><th>Nama Vendor</th><th>Tipe</th><th>NIB / NPWP</th>
          <th>Kontak</th><th>Kota / Provinsi</th><th>Dipakai di BOM</th><th>Status</th><th>Aksi</th>
        </tr></thead>
        <tbody>${data.map(v => {
          const usedCount = APP.dualBOM.filter(b => b.local_vendor_id === v.id).length;
          return `
            <tr>
              <td><strong>${esc(v.vendor_code||'-')}</strong></td>
              <td><strong>${esc(v.vendor_name)}</strong></td>
              <td><span class="chip">${esc(v.business_type||'PT')}</span></td>
              <td style="font-size:11px;">
                ${v.nib ? 'NIB: '+esc(v.nib) : ''}<br/>
                ${v.npwp ? 'NPWP: '+esc(v.npwp) : ''}
              </td>
              <td style="font-size:11px;">
                ${esc(v.contact_person||'-')}<br/>
                <span class="text-muted">${esc(v.phone||'')}</span>
              </td>
              <td>${esc(v.city||'-')}<br/><small class="text-muted">${esc(v.province||'')}</small></td>
              <td><span class="chip">${usedCount} part</span></td>
              <td>${v.is_active ? statusBadge('Approved') : statusBadge('Ditolak')}</td>
              <td style="white-space:nowrap;">
                <button class="btn btn-sm btn-ghost" onclick="showEditLocalVendorModal('${v.id}')" title="Edit"><i class="fas fa-pen"></i></button>
                <button class="btn btn-sm btn-danger" onclick="deleteLocalVendor('${v.id}')" title="Hapus"><i class="fas fa-trash"></i></button>
              </td>
            </tr>`;
        }).join('')}</tbody>
      </table></div>`}
    </div>
  `;
}

function showAddLocalVendorModal() {
  openModal('Tambah Vendor Lokal', `
    <form onsubmit="saveLocalVendor(event)">
      <div class="form-row">
        <div class="form-group"><label>Nama Vendor *</label><input type="text" id="lv_name" required /></div>
        <div class="form-group"><label>Tipe Badan Usaha</label>
          <select id="lv_type"><option>PT</option><option>CV</option><option>UMKM</option><option>Koperasi</option></select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>NIB (Nomor Induk Berusaha)</label><input type="text" id="lv_nib" /></div>
        <div class="form-group"><label>NPWP</label><input type="text" id="lv_npwp" /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Contact Person</label><input type="text" id="lv_cp" /></div>
        <div class="form-group"><label>Telepon</label><input type="text" id="lv_phone" /></div>
      </div>
      <div class="form-group"><label>Email</label><input type="email" id="lv_email" /></div>
      <div class="form-group"><label>Alamat</label><textarea id="lv_addr"></textarea></div>
      <div class="form-row">
        <div class="form-group"><label>Kota</label><input type="text" id="lv_city" /></div>
        <div class="form-group"><label>Provinsi</label><input type="text" id="lv_prov" /></div>
      </div>
      <div class="form-group"><label>Catatan</label><textarea id="lv_notes"></textarea></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button type="button" class="btn btn-ghost" onclick="closeModal()">Batal</button>
        <button type="submit" class="btn btn-primary"><i class="fas fa-save"></i> Simpan</button>
      </div>
    </form>
  `);
}

async function saveLocalVendor(e) {
  e.preventDefault();
  const code = genCode('LV', APP.localVendors, 'vendor_code');
  showLoading(true);
  const res = await sbInsert('local_vendors', {
    vendor_code: code,
    vendor_name: document.getElementById('lv_name').value,
    business_type: document.getElementById('lv_type').value,
    nib: document.getElementById('lv_nib').value || null,
    npwp: document.getElementById('lv_npwp').value || null,
    contact_person: document.getElementById('lv_cp').value || null,
    phone: document.getElementById('lv_phone').value || null,
    email: document.getElementById('lv_email').value || null,
    address: document.getElementById('lv_addr').value || null,
    city: document.getElementById('lv_city').value || null,
    province: document.getElementById('lv_prov').value || null,
    is_active: true,
    notes: document.getElementById('lv_notes').value || null
  });
  showLoading(false);
  if (res) { toast('✅ Vendor lokal tersimpan', 'success'); closeModal(); navigate('local-vendors'); }
}

function showEditLocalVendorModal(id) {
  const v = APP.localVendors.find(x => x.id === id);
  if (!v) return;
  openModal(`Edit Vendor: ${v.vendor_name}`, `
    <form onsubmit="updateLocalVendor(event,'${id}')">
      <div class="form-row">
        <div class="form-group"><label>Nama Vendor *</label><input type="text" id="elv_name" value="${esc(v.vendor_name)}" required /></div>
        <div class="form-group"><label>Tipe</label>
          <select id="elv_type">
            ${['PT','CV','UMKM','Koperasi'].map(t => `<option ${v.business_type===t?'selected':''}>${t}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>NIB</label><input type="text" id="elv_nib" value="${esc(v.nib||'')}" /></div>
        <div class="form-group"><label>NPWP</label><input type="text" id="elv_npwp" value="${esc(v.npwp||'')}" /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Contact Person</label><input type="text" id="elv_cp" value="${esc(v.contact_person||'')}" /></div>
        <div class="form-group"><label>Telepon</label><input type="text" id="elv_phone" value="${esc(v.phone||'')}" /></div>
      </div>
      <div class="form-group"><label>Email</label><input type="email" id="elv_email" value="${esc(v.email||'')}" /></div>
      <div class="form-group"><label>Alamat</label><textarea id="elv_addr">${esc(v.address||'')}</textarea></div>
      <div class="form-row">
        <div class="form-group"><label>Kota</label><input type="text" id="elv_city" value="${esc(v.city||'')}" /></div>
        <div class="form-group"><label>Provinsi</label><input type="text" id="elv_prov" value="${esc(v.province||'')}" /></div>
      </div>
      <div class="form-group"><label>Status</label>
        <select id="elv_active">
          <option value="true" ${v.is_active?'selected':''}>Aktif</option>
          <option value="false" ${!v.is_active?'selected':''}>Nonaktif</option>
        </select>
      </div>
      <div class="form-group"><label>Catatan</label><textarea id="elv_notes">${esc(v.notes||'')}</textarea></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button type="button" class="btn btn-ghost" onclick="closeModal()">Batal</button>
        <button type="submit" class="btn btn-primary"><i class="fas fa-save"></i> Update</button>
      </div>
    </form>
  `);
}

async function updateLocalVendor(e, id) {
  e.preventDefault();
  showLoading(true);
  const res = await sbUpdate('local_vendors', id, {
    vendor_name: document.getElementById('elv_name').value,
    business_type: document.getElementById('elv_type').value,
    nib: document.getElementById('elv_nib').value || null,
    npwp: document.getElementById('elv_npwp').value || null,
    contact_person: document.getElementById('elv_cp').value || null,
    phone: document.getElementById('elv_phone').value || null,
    email: document.getElementById('elv_email').value || null,
    address: document.getElementById('elv_addr').value || null,
    city: document.getElementById('elv_city').value || null,
    province: document.getElementById('elv_prov').value || null,
    is_active: document.getElementById('elv_active').value === 'true',
    notes: document.getElementById('elv_notes').value || null
  });
  showLoading(false);
  if (res) { toast('Vendor diperbarui','success'); closeModal(); navigate('local-vendors'); }
}

async function deleteLocalVendor(id) {
  const v = APP.localVendors.find(x => x.id === id);
  const usedCount = APP.dualBOM.filter(b => b.local_vendor_id === id).length;
  let msg = `Hapus vendor "${v?.vendor_name}"?`;
  if (usedCount > 0) msg += `\n\n⚠️ Vendor ini dipakai di ${usedCount} part BOM. Referensi akan jadi null.`;
  if (!confirm(msg)) return;
  showLoading(true);
  if (await sbDelete('local_vendors', id)) { toast('Vendor dihapus','success'); navigate('local-vendors'); }
  showLoading(false);
}

// ================================================================
// VIEW 15: PRODUCT PIPELINE (Master Monitor)
// ================================================================
async function renderProductPipeline(el) {
  const products = APP.products;

  const total = products.length;
  const completed = products.filter(p => (p.current_stage||0) >= MAX_STAGE).length;
  const inProgress = products.filter(p => {
    const s = p.current_stage || 0;
    return s > 0 && s < MAX_STAGE;
  }).length;
  const notStarted = products.filter(p => (p.current_stage||0) === 0).length;

  const stageFilter = APP.pipelineFilterStage;
  const picFilter = APP.pipelineFilterPic;

  let filtered = products;
  if (stageFilter !== 'ALL') {
    filtered = filtered.filter(p => (p.current_stage||0) === parseInt(stageFilter));
  }
  if (picFilter !== 'ALL') {
    filtered = filtered.filter(p => {
      const req = APP.projectRequests.find(r => r.id === p.request_id);
      const pic = p.rnd_pic || req?.requester_name || 'Fery';
      return pic === picFilter;
    });
  }

  const allPics = new Set();
  products.forEach(p => {
    const req = APP.projectRequests.find(r => r.id === p.request_id);
    const pic = p.rnd_pic || req?.requester_name;
    if (pic) allPics.add(pic);
  });

  el.innerHTML = `
    <div class="section-toolbar">
      <div class="left">
        <span class="chip"><i class="fas fa-diagram-project"></i> Product Pipeline</span>
        <span class="chip">${filtered.length} / ${total} Proyek</span>
      </div>
      <div class="right">
        <select onchange="APP.pipelineFilterStage=this.value;navigate('product-pipeline',false)" 
                style="background:var(--bg-input);border:1px solid var(--border-color);border-radius:8px;padding:6px 12px;color:var(--text-primary);font-family:var(--font);font-size:12px;outline:none;">
          <option value="ALL" ${stageFilter==='ALL'?'selected':''}>🎯 Semua Stage</option>
          ${PHASES_MASTER.map(ph => `<option value="${ph.order}" ${stageFilter==String(ph.order)?'selected':''}>${esc(STAGE_LABELS[ph.order])}</option>`).join('')}
        </select>
        <select onchange="APP.pipelineFilterPic=this.value;navigate('product-pipeline',false)" 
                style="background:var(--bg-input);border:1px solid var(--border-color);border-radius:8px;padding:6px 12px;color:var(--text-primary);font-family:var(--font);font-size:12px;outline:none;">
          <option value="ALL" ${picFilter==='ALL'?'selected':''}>👥 Semua PIC</option>
          ${Array.from(allPics).map(n => `<option value="${esc(n)}" ${picFilter===n?'selected':''}>${esc(n)}</option>`).join('')}
        </select>
        <button class="btn btn-primary btn-sm" onclick="navigate('project-request')">
          <i class="fas fa-plus"></i> Proyek Baru
        </button>
      </div>
    </div>

    <div class="grid-4" style="margin-bottom:20px;">
      <div class="stat-card" style="padding:14px;">
        <div class="stat-label">Total Proyek</div>
        <div class="stat-value" style="font-size:24px;">${total}</div>
      </div>
      <div class="stat-card" style="padding:14px;">
        <div class="stat-label">Selesai</div>
        <div class="stat-value" style="font-size:24px;color:var(--accent-green);">${completed}</div>
      </div>
      <div class="stat-card" style="padding:14px;">
        <div class="stat-label">Berjalan</div>
        <div class="stat-value" style="font-size:24px;color:var(--accent-blue);">${inProgress}</div>
      </div>
      <div class="stat-card" style="padding:14px;">
        <div class="stat-label">Baru Dimulai</div>
        <div class="stat-value" style="font-size:24px;color:var(--accent-yellow);">${notStarted}</div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <h3><i class="fas fa-list-check" style="color:var(--accent-blue);"></i> Monitor Status Proyek</h3>
        <span class="chip"><i class="fas fa-circle" style="color:var(--accent-green);font-size:8px;"></i> Live</span>
      </div>

      ${total === 0 ? emptyState('Belum ada proyek. Approve permohonan di menu Intake terlebih dahulu.','fa-diagram-project') : 
        filtered.length === 0 ? emptyState('Tidak ada proyek yang cocok dengan filter.','fa-filter') : `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th style="width:120px;">ID</th>
              <th>Nama</th>
              <th style="width:170px;">Stage</th>
              <th style="width:180px;">Progress</th>
              <th style="width:130px;">Risk</th>
              <th style="width:120px;">Target</th>
              <th style="width:180px;">PIC</th>
              <th style="width:100px;text-align:center;">Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${filtered.map(p => {
              const stage = p.current_stage || 0;
              const req = APP.projectRequests.find(r => r.id === p.request_id);
              const targetDate = req?.deadline || p.target_date || '-';
              const progress = p.completion ?? Math.round((stage / MAX_STAGE) * 100);
              const isCompleted = stage >= MAX_STAGE;

              return `
                <tr ${isCompleted ? 'style="opacity:0.85;"' : ''}>
                  <td><span class="pipeline-id">${esc(p.product_code)}</span></td>
                  <td>
                    <div style="font-size:13px;font-weight:600;">${esc(p.name)}</div>
                    ${isCompleted ? '<div style="font-size:10px;color:var(--accent-green);margin-top:2px;"><i class="fas fa-check-circle"></i> Selesai</div>' : ''}
                  </td>
                  <td>${renderStagePill(stage)}</td>
                  <td>${renderProgressBar(progress)}</td>
                  <td>${renderRiskDot(p.risk_class)}</td>
                  <td>
                    <span style="font-size:12px;color:var(--text-primary);font-family:'Courier New',monospace;">
                      <i class="fas fa-calendar-alt" style="color:var(--text-muted);margin-right:4px;"></i>${esc(targetDate)}
                    </span>
                  </td>
                  <td>${renderPICCell(p, req)}</td>
                  <td class="pipeline-actions">
                    <button class="btn btn-sm btn-ghost" onclick="openPipelineDetail('${p.id}')" title="Lihat detail 9 tahap">
                      <i class="fas fa-eye"></i>
                    </button>
                    <button class="btn btn-sm btn-ghost" onclick="openPICModal('${p.id}')" title="Ganti PIC R&D">
                      <i class="fas fa-user-edit"></i>
                    </button>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>`}
    </div>

    <div class="card" style="margin-top:20px;border-color:var(--accent-cyan);">
      <div class="card-header"><h3><i class="fas fa-info-circle" style="color:var(--accent-cyan);"></i> Keterangan</h3></div>
      <ul style="font-size:12px;color:var(--text-secondary);line-height:1.8;padding-left:20px;">
        <li><strong>Stage</strong> — Tahap pipeline produk saat ini (0–8). Warna pill berbeda per tahap.</li>
        <li><strong>Progress</strong> — Persentase penyelesaian berdasarkan <code>completion</code> atau kalkulasi dari stage.</li>
        <li><strong>Risk</strong> — Kelas risiko alkes: 🟢 Rendah (Kelas I) · 🟡 Sedang (Kelas IIa) · 🔴 Tinggi (Kelas IIb/III).</li>
        <li><strong>PIC R&D</strong> (🔬 ungu-biru) — penanggung jawab teknis pipeline 0–8.</li>
        <li><strong>PIC Product</strong> (📦 oranye-kuning) — penanggung jawab komersial dari Marketing/PJT.</li>
        <li>Klik <i class="fas fa-eye"></i> untuk melihat detail 9 tahap & langsung lompat ke view tahap tersebut.</li>
      </ul>
    </div>
  `;
}

// ================================================================
// MODAL DETAIL PIPELINE
// ================================================================
function openPipelineDetail(productId) {
  const p = APP.products.find(x => x.id === productId);
  if (!p) return toast('Produk tidak ditemukan', 'error');

  const req = APP.projectRequests.find(r => r.id === p.request_id);
  const stage = p.current_stage || 0;
  const progress = p.completion ?? Math.round((stage / MAX_STAGE) * 100);
  const timelineMap = {};
  APP.productTimeline
    .filter(t => t.product_id === productId)
    .forEach(t => { timelineMap[t.phase_order] = t; });

  const rndName = p.rnd_pic || '—';
  const rndRole = p.rnd_pic_role || 'PIC R&D';
  const prodName = p.product_pic || req?.requester_name || '—';
  const prodRole = p.product_pic_role || (req?.requester_type ? 'PIC ' + req.requester_type : 'PIC PJT');

  openModal(`📊 Detail Pipeline — ${p.product_code}`, `
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:18px;font-size:13px;">
      <div><span class="text-muted">Nama Proyek:</span><br/><strong>${esc(p.name)}</strong></div>
      <div><span class="text-muted">Kelas Risiko:</span><br/>${riskClassBadge(p.risk_class)}</div>
      <div><span class="text-muted">Stage Saat Ini:</span><br/>${renderStagePill(stage)}</div>
      <div><span class="text-muted">Progress:</span><br/>${renderProgressBar(progress)}</div>
      <div>
        <span class="text-muted">PIC R&D:</span><br/>
        <div class="pic-cell" style="margin-top:4px;">
          <span class="pic-avatar" style="background:linear-gradient(135deg,#a78bfa,#3b82f6);">${esc(rndName.charAt(0).toUpperCase())}</span>
          <div class="pic-info">
            <span class="pic-name">${esc(rndName)}</span>
            <span class="pic-role">🔬 ${esc(rndRole)}</span>
          </div>
        </div>
      </div>
      <div>
        <span class="text-muted">PIC Product:</span><br/>
        <div class="pic-cell" style="margin-top:4px;">
          <span class="pic-avatar" style="background:linear-gradient(135deg,#fb923c,#fbbf24);">${esc(prodName.charAt(0).toUpperCase())}</span>
          <div class="pic-info">
            <span class="pic-name">${esc(prodName)}</span>
            <span class="pic-role">📦 ${esc(prodRole)}</span>
          </div>
        </div>
      </div>
      <div><span class="text-muted">Target Selesai:</span><br/><strong>${esc(req?.deadline || '-')}</strong></div>
      <div><span class="text-muted">Estimasi Total:</span><br/><strong>${p.final_estimation_days || p.ai_calculated_days || '-'} hari</strong></div>
    </div>

    <div style="font-weight:600;font-size:13px;margin-bottom:10px;border-top:1px solid var(--border-color);padding-top:14px;">
      📋 Progress 9 Tahap
    </div>

    <div style="display:flex;flex-direction:column;gap:6px;">
      ${PHASES_MASTER.map(ph => {
        const t = timelineMap[ph.order];
        const isDone = ph.order < stage;
        const isActive = ph.order === stage && stage < MAX_STAGE;
        const status = t?.status || (isDone ? 'Done' : isActive ? 'In Progress' : 'Menunggu');
        const statusCls = status === 'Done' ? 'pass' : status === 'In Progress' ? 'pending' : 'unknown';
        const dotColor = status === 'Done' ? 'var(--accent-green)'
                       : status === 'In Progress' ? 'var(--accent-yellow)'
                       : 'var(--text-muted)';
        return `
          <div class="pipeline-phase-row ${isActive ? 'active' : ''}">
            <span class="phase-dot" style="background:${dotColor};"></span>
            <span class="phase-num">Tahap ${ph.order}</span>
            <span class="phase-name">${esc(ph.name.replace(/^Tahap \d+:\s*/, ''))}</span>
            <span class="status-badge ${statusCls}" style="font-size:10px;padding:2px 8px;">
              <span class="dot" style="background:currentColor;"></span>${esc(status)}
            </span>
          </div>
        `;
      }).join('')}
    </div>

    <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:20px;flex-wrap:wrap;">
      <button class="btn btn-ghost" onclick="closeModal()">Tutup</button>
      <button class="btn btn-warning" onclick="closeModal();openPICModal('${p.id}');">
        <i class="fas fa-user-edit"></i> Ganti PIC
      </button>
      <button class="btn btn-primary" onclick="closeModal();selectProduct('${p.id}','${STAGE_TO_VIEW[stage]}');">
        <i class="fas fa-arrow-right"></i> Buka View Tahap ${stage}
      </button>
    </div>
  `, { wide: true });
}

// ================================================================
// MODAL QUICK EDIT PIC R&D
// ================================================================
function openPICModal(productId) {
  const p = APP.products.find(x => x.id === productId);
  if (!p) return toast('Produk tidak ditemukan', 'error');

  const req = APP.projectRequests.find(r => r.id === p.request_id);
  const currentPic = p.rnd_pic || req?.requester_name || 'Fery';
  const picOptions = ['Fery','Andi','Budi','Citra','Dewi','Eko','Fajar','Hendra','Indra','Joko'];

  openModal(`👤 Ganti PIC R&D — ${p.product_code}`, `
    <div style="font-size:12px;color:var(--text-secondary);margin-bottom:14px;padding:10px;background:var(--bg-input);border-radius:8px;">
      <strong>Proyek:</strong> ${esc(p.name)}<br/>
      <strong>PIC PJT (pengaju):</strong> ${esc(req?.requester_name || '-')}
    </div>

    <form onsubmit="savePIC(event, '${productId}')">
      <div class="form-row">
        <div class="form-group">
          <label>PIC R&D (Penanggung Jawab) *</label>
          <input type="text" id="pic_name" required 
                 value="${esc(currentPic)}"
                 placeholder="Fery / Andi / Budi" 
                 list="pic_suggestions" />
          <datalist id="pic_suggestions">
            ${picOptions.map(n => `<option value="${n}">`).join('')}
          </datalist>
        </div>
        <div class="form-group">
          <label>Peran PIC</label>
          <select id="pic_role">
            ${['R&D Engineer','Senior R&D Engineer','R&D Manager','Product Manager','Teknisi R&D']
              .map(r => `<option ${p.rnd_pic_role === r ? 'selected' : ''}>${r}</option>`).join('')}
          </select>
        </div>
      </div>

      <div class="form-group">
        <label>Email PIC (opsional)</label>
        <input type="email" id="pic_email" 
               value="${esc(p.rnd_pic_email || '')}" 
               placeholder="nama@nab-erp.com" />
      </div>

      <div class="form-group">
        <label>Catatan Assignment (opsional)</label>
        <textarea id="pic_notes" placeholder="Contoh: Fokus pada penyelesaian uji BPFK Q1 2027...">${esc(p.rnd_pic_notes || '')}</textarea>
      </div>

      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button type="button" class="btn btn-ghost" onclick="closeModal()">Batal</button>
        <button type="submit" class="btn btn-primary">
          <i class="fas fa-save"></i> Simpan PIC
        </button>
      </div>
    </form>
  `);
}

async function savePIC(e, productId) {
  e.preventDefault();

  const payload = {
    rnd_pic: document.getElementById('pic_name').value,
    rnd_pic_role: document.getElementById('pic_role').value,
    rnd_pic_email: document.getElementById('pic_email').value || null,
    rnd_pic_notes: document.getElementById('pic_notes').value || null
  };

  if (!payload.rnd_pic) {
    toast('❌ Nama PIC wajib diisi', 'error');
    return;
  }

  showLoading(true);
  const res = await sbUpdate('products', productId, payload);
  showLoading(false);

  if (res) {
    toast(`✅ PIC R&D berhasil diperbarui → ${payload.rnd_pic}`, 'success');
    closeModal();
    navigate(currentView, true);
  }
}

// ================================================================
// VIEW 16: TIMELINE CONTROL 0–8
// ================================================================
async function renderTimelineControl(el) {
  const p = getSelectedProduct();
  const timeline = APP.productTimeline.filter(t => !p || t.product_id === p.id)
    .sort((a,b) => a.phase_order - b.phase_order);

  el.innerHTML = `
    ${stageProgressBar()}
    <div class="section-toolbar">
      <div class="left"><span class="chip"><i class="fas fa-timeline"></i> Timeline Control 0–${MAX_STAGE}</span>${productSelector()}</div>
    </div>
    <div class="card">
      <div class="card-header"><h3>⏱️ Progress Fase (9 Tahap)</h3>
        <span class="chip">${timeline.filter(t=>t.status==='Done').length}/${timeline.length} Selesai</span>
      </div>
      ${timeline.length === 0 ? emptyState('Belum ada timeline','fa-timeline') : `
      <div class="table-wrap"><table>
        <thead><tr><th>Fase</th><th>Nama Tahap</th><th>Status</th><th>Mulai</th><th>Selesai</th><th>Catatan</th><th>Aksi</th></tr></thead>
        <tbody>${timeline.map(t => `
          <tr><td><strong>Tahap ${t.phase_order}</strong></td><td>${esc(t.phase_name)}</td>
          <td>${statusBadge(t.status)}</td><td>${esc(t.start_date||'-')}</td>
          <td>${esc(t.end_date||'-')}</td><td style="max-width:180px;font-size:11px;">${esc(t.notes||'-')}</td>
          <td><button class="btn btn-sm btn-ghost" onclick="updateTimelineStatus('${t.id}')"><i class="fas fa-pen"></i> Update</button></td>
          </tr>`).join('')}</tbody>
      </table></div>`}
    </div>
  `;
}
function updateTimelineStatus(id) {
  const row = APP.productTimeline.find(t => t.id === id);
  if (!row) return;
  const statuses = ['Menunggu','In Progress','Done'];
  openModal('Update Status Fase', `
    <form onsubmit="saveTimelineStatus(event,'${id}')">
      <div class="form-group"><label>Nama Fase</label>
        <input type="text" value="${esc(row.phase_name)}" disabled style="opacity:0.6;" />
      </div>
      <div class="form-group"><label>Status</label>
        <select id="t_status">${statuses.map(s=>`<option ${row.status===s?'selected':''}>${s}</option>`).join('')}</select>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Mulai</label><input type="date" id="t_start" value="${esc(row.start_date||'')}" /></div>
        <div class="form-group"><label>Selesai</label><input type="date" id="t_end" value="${esc(row.end_date||'')}" /></div>
      </div>
      <div class="form-group"><label>Catatan</label><textarea id="t_notes">${esc(row.notes||'')}</textarea></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button type="button" class="btn btn-ghost" onclick="closeModal()">Batal</button>
        <button type="submit" class="btn btn-primary"><i class="fas fa-save"></i> Update</button>
      </div>
    </form>
  `);
}
async function saveTimelineStatus(e, id) {
  e.preventDefault();
  showLoading(true);
  await sbUpdate('product_timeline', id, {
    status: document.getElementById('t_status').value,
    start_date: document.getElementById('t_start').value || null,
    end_date: document.getElementById('t_end').value || null,
    notes: document.getElementById('t_notes').value,
    updated_at: new Date().toISOString()
  });
  showLoading(false);
  toast('Diupdate','success');
  closeModal();
  navigate('timeline-control');
}

// ================================================================
// RULE-BASED ANALYSIS UI
// ================================================================
async function showAnalysisModal(sourcingId) {
  const vendor = APP.vendorSourcing.find(v => v.id === sourcingId);
  if (!vendor) return toast('Vendor tidak ditemukan', 'error');

  const product = APP.products.find(p => p.id === vendor.product_id);
  if (!product) return toast('Produk tidak ditemukan', 'error');

  if (!window.RuleAnalyzer) {
    return openModal('⚠️ Analyzer Tidak Aktif', `
      <div style="text-align:center;padding:20px;">
        <i class="fas fa-exclamation-triangle" style="font-size:48px;color:var(--accent-red);margin-bottom:16px;"></i>
        <p>File <code>analyzer.js</code> belum di-load.</p>
      </div>
    `);
  }

  const reqs = APP.projectRequirements.filter(r => r.product_id === product.id);
  const specs = APP.vendorSpecs.filter(s => s.sourcing_id === sourcingId);

  if (reqs.length === 0) {
    return openModal('📥 Upload Requirement Marketing', `
      <div style="text-align:center;padding:20px 0;">
        <i class="fas fa-file-import" style="font-size:48px;color:var(--accent-yellow);margin-bottom:16px;"></i>
        <p>Produk <strong>${esc(product.name)}</strong> belum punya requirement.</p>
        <button class="btn btn-primary" style="margin-top:16px;" onclick="closeModal();showUploadReqModal('${product.id}');">
          <i class="fas fa-upload"></i> Upload Requirement
        </button>
      </div>
    `);
  }

  if (specs.length === 0) {
    return showUploadVendorSpecModal(sourcingId, vendor);
  }

  showLoading(true);
  let result;
  try {
    result = window.RuleAnalyzer.analyzeMatching(
      reqs.map(r => ({ no: r.no, specification: r.specification, require_status: r.require_status })),
      specs.map(s => ({ no: s.no, description: s.description, value: s.value }))
    );
  } catch (err) {
    showLoading(false);
    console.error(err);
    return toast('Analisa gagal: ' + err.message, 'error');
  }

  const saved = await saveAnalysisResult(product.id, sourcingId, result);
  await loadAll();
  showLoading(false);

  if (!saved) {
    return toast('Analisa berjalan tapi gagal simpan ke database. Cek Console (F12).', 'error');
  }

  openModal(`🔬 Analisa Sistem — ${vendor.vendor_name}`,
    renderAnalysisModal(result, vendor, sourcingId),
    { wide: true });
  setTimeout(() => switchAnalysisTab('tab-match'), 50);
}

async function saveAnalysisResult(productId, sourcingId, result) {
  try {
    const { error: delErr } = await sb.from('analysis_results').delete().eq('sourcing_id', sourcingId);
    if (delErr) {
      console.error('Delete old analysis failed:', delErr);
      toast('Gagal hapus analisa lama: ' + delErr.message, 'error');
      return false;
    }

    const { data: insData, error: insErr } = await sb.from('analysis_results').insert({
      product_id: productId, sourcing_id: sourcingId,
      match_rate: result.matching.match_rate,
      overall_score: result.strategic_summary.overall_score,
      recommendation: result.strategic_summary.recommendation,
      critical_count: result.strategic_summary.critical_count,
      total_required: result.matching.total_required,
      matched: result.matching.matched,
      partial: result.matching.partial,
      failed: result.matching.failed,
      not_offered: result.matching.not_offered,
      details: result.matching.details,
      bonus_features: result.bonus_features,
      strategic_summary: result.strategic_summary,
      analyzer_engine: 'rule-based',
      analyzer_version: 'v2.0'
    }).select().single();

    if (insErr) {
      console.error('Insert analysis failed:', insErr);
      toast('Gagal simpan analisa: ' + insErr.message, 'error');
      return false;
    }
    console.log('✅ Analysis saved:', insData?.id);

    const vendor = APP.vendorSourcing.find(v => v.id === sourcingId);
    const scoreData = calculateVendorClassification(vendor, {
      match_rate: result.matching.match_rate,
      critical_count: result.strategic_summary.critical_count
    });

    const { error: updErr } = await sb.from('vendor_sourcing').update({
      ai_status: result.strategic_summary.recommendation === 'RECOMMENDED' ? 'Recommended'
                : result.strategic_summary.recommendation === 'ALTERNATIVE' ? 'Alternative'
                : 'Ditolak',
      ai_match_result: `MATCH (${Math.round(result.matching.match_rate * 100)}%)`,
      ai_extracted_summary: (result.strategic_summary.competitive_advantages || []).slice(0,3).join(' · ')
                            || 'Analisa selesai',
      checklist_score: scoreData.checklistScore,
      price_score: scoreData.priceScore,
      spec_score: scoreData.specScore,
      overall_score: scoreData.overallScore,
      classification: scoreData.classification
    }).eq('id', sourcingId);

    if (updErr) console.error('Update vendor failed:', updErr);

    await sb.from('requirement_gaps').delete().eq('sourcing_id', sourcingId);
    const gaps = result.matching.details
      .filter(d => ['MISMATCH','PARTIAL','NOT_OFFERED','UNIT_MISMATCH'].includes(d.status))
      .map(d => ({
        product_id: productId, sourcing_id: sourcingId,
        gap_type: d.status === 'NOT_OFFERED' && d.severity === 'CRITICAL' ? 'CRITICAL_MISSING' : d.status,
        severity: d.severity || 'MEDIUM',
        requirement_text: d.requirement,
        vendor_value: d.vendor_value,
        gap_description: d.gap,
        confidence: d.confidence,
        reasoning: d.reasoning
      }));
    if (gaps.length > 0) {
      const { error: gapErr } = await sb.from('requirement_gaps').insert(gaps);
      if (gapErr) console.error('Insert gaps failed:', gapErr);
    }

    return true;

  } catch (err) {
    console.error('Save analysis error:', err);
    toast('Error: ' + err.message, 'error');
    return false;
  }
}

function switchAnalysisTab(tabId) {
  document.querySelectorAll('.analysis-tab-content').forEach(el => el.style.display = 'none');
  document.querySelectorAll('.analysis-tab-btn').forEach(el => el.classList.remove('active'));
  const target = document.getElementById(tabId);
  if (target) target.style.display = 'block';
  const btn = document.querySelector(`.analysis-tab-btn[data-tab="${tabId}"]`);
  if (btn) btn.classList.add('active');
}

function renderAnalysisModal(r, vendor, sourcingId) {
  const m = r.matching;
  const s = r.strategic_summary;
  const criticals = m.details.filter(d => d.severity === 'CRITICAL');
  const hasCriticals = criticals.length > 0;

  return `
    ${hasCriticals ? `
      <div class="critical-banner">
        <i class="fas fa-exclamation-triangle banner-icon"></i>
        <div>
          <div class="banner-title">⚠️ ${criticals.length} REQUIREMENT CRITICAL TIDAK TERPENUHI</div>
          <div class="banner-body">
            ${criticals.map(c => `❌ <strong>${esc(c.requirement)}</strong> — ${esc(c.gap)}`).join('<br/>')}
          </div>
        </div>
      </div>
    ` : ''}

    <div style="display:flex;gap:0;border-bottom:1px solid var(--border-color);margin-bottom:16px;flex-wrap:wrap;">
      <button class="analysis-tab-btn active" data-tab="tab-match" onclick="switchAnalysisTab('tab-match')">
        📋 Matching (${m.matched}/${m.total_required})
      </button>
      <button class="analysis-tab-btn" data-tab="tab-bonus" onclick="switchAnalysisTab('tab-bonus')">
        🎁 Kelebihan (${r.bonus_features.length})
      </button>
      <button class="analysis-tab-btn" data-tab="tab-strategic" onclick="switchAnalysisTab('tab-strategic')">
        🎯 Strategis
      </button>
    </div>

    <div id="tab-match" class="analysis-tab-content">
      <div class="grid-4" style="margin-bottom:16px;">
        <div class="stat-card" style="padding:12px;">
          <div class="stat-label">✅ Match</div>
          <div class="stat-value" style="color:var(--accent-green);font-size:22px;">${m.matched}</div>
        </div>
        <div class="stat-card" style="padding:12px;">
          <div class="stat-label">🟠 Partial</div>
          <div class="stat-value" style="color:var(--accent-yellow);font-size:22px;">${m.partial}</div>
        </div>
        <div class="stat-card" style="padding:12px;">
          <div class="stat-label">❌ Failed</div>
          <div class="stat-value" style="color:var(--accent-red);font-size:22px;">${m.failed}</div>
        </div>
        <div class="stat-card" style="padding:12px;">
          <div class="stat-label">⚪ Not Found</div>
          <div class="stat-value" style="color:var(--text-muted);font-size:22px;">${m.not_offered}</div>
        </div>
      </div>

      <div style="padding:10px 14px;background:var(--bg-input);border-radius:8px;margin-bottom:14px;
                  display:flex;justify-content:space-between;align-items:center;">
        <span>Match Rate</span>
        <strong style="font-size:20px;color:${m.match_rate >= 0.8 ? 'var(--accent-green)' : m.match_rate >= 0.5 ? 'var(--accent-yellow)' : 'var(--accent-red)'};">
          ${Math.round(m.match_rate * 100)}%
        </strong>
      </div>

      <div class="table-wrap"><table>
        <thead><tr><th>No</th><th>Requirement</th><th>Vendor Value</th><th>Gap</th><th>Status</th><th>Conf.</th></tr></thead>
        <tbody>
          ${m.details.map(d => `
            <tr>
              <td><strong>${d.no_req}</strong></td>
              <td style="font-size:12px;">${esc(d.requirement)}</td>
              <td style="font-size:11px;">${d.vendor_value ? esc(d.vendor_value) : '—'}</td>
              <td style="font-size:11px;">${d.gap ? esc(d.gap) : '—'}</td>
              <td>${analysisStatusBadge(d.status, d.severity)}</td>
              <td><small>${Math.round(d.confidence * 100)}%</small></td>
            </tr>
          `).join('')}
        </tbody>
      </table></div>
    </div>

    <div id="tab-bonus" class="analysis-tab-content" style="display:none;">
      ${r.bonus_features.length === 0 ? emptyState('Tidak ada bonus features','fa-gift') : `
        ${['Selling Point', 'Value Add', 'Standard'].map(cat => {
          const items = r.bonus_features.filter(b => b.category === cat);
          if (!items.length) return '';
          const icon = cat === 'Selling Point' ? '🔥' : cat === 'Value Add' ? '⚙️' : '⬜';
          const color = cat === 'Selling Point' ? 'var(--accent-orange)' : cat === 'Value Add' ? 'var(--accent-cyan)' : 'var(--text-muted)';
          return `
            <div style="margin-bottom:18px;">
              <h4 style="color:${color};margin-bottom:10px;font-size:13px;">${icon} ${cat} (${items.length})</h4>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                ${items.map(b => `
                  <div class="bonus-card ${cat === 'Selling Point' ? 'selling-point' : cat === 'Value Add' ? 'value-add' : 'standard'}">
                    <div style="font-weight:600;font-size:12px;">${esc(b.description)}</div>
                    <div style="font-size:11px;color:var(--text-muted);">${esc(b.value || '')}</div>
                    <div style="font-size:10px;margin-top:5px;"><span class="chip" style="font-size:9px;">${esc(b.domain)}</span></div>
                    <div style="font-size:10px;color:var(--text-secondary);margin-top:4px;">${esc(b.reason)}</div>
                  </div>
                `).join('')}
              </div>
            </div>
          `;
        }).join('')}
      `}
    </div>

    <div id="tab-strategic" class="analysis-tab-content" style="display:none;">
      <div class="score-display">
        <div class="score-value" style="color:${s.overall_score >= 7.5 ? 'var(--accent-green)' : s.overall_score >= 5 ? 'var(--accent-yellow)' : 'var(--accent-red)'};">
          ${s.overall_score}
        </div>
        <div class="score-label">Skor Akhir / 10</div>
        <div style="margin-top:10px;">${statusBadge(s.recommendation)}</div>
      </div>

      ${s.competitive_advantages && s.competitive_advantages.length ? `
        <div class="card" style="margin-bottom:12px;padding:14px;">
          <h4 style="margin-bottom:10px;font-size:13px;">✅ Competitive Advantages</h4>
          <ol style="padding-left:20px;line-height:1.7;font-size:12px;">
            ${s.competitive_advantages.map(a => `<li>${esc(a)}</li>`).join('')}
          </ol>
        </div>
      ` : ''}

      ${s.marketing_tips ? `
        <div class="card" style="margin-bottom:12px;padding:14px;border-color:var(--accent-green);">
          <h4 style="margin-bottom:8px;font-size:13px;">💡 Tips</h4>
          <p style="font-size:12px;line-height:1.6;">${esc(s.marketing_tips)}</p>
        </div>
      ` : ''}

      ${s.risks && s.risks.length ? `
        <div class="card" style="padding:14px;border-color:var(--accent-yellow);">
          <h4 style="margin-bottom:8px;font-size:13px;">⚠️ Risks</h4>
          <ul style="padding-left:20px;line-height:1.7;font-size:12px;">
            ${s.risks.map(r => `<li>${esc(r)}</li>`).join('')}
          </ul>
        </div>
      ` : ''}
    </div>

    <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:20px;flex-wrap:wrap;">
      <button class="btn btn-ghost" onclick="closeModal()">Tutup</button>
      <button class="btn btn-ghost" onclick="closeModal();showUploadVendorSpecModal('${sourcingId}');">
        <i class="fas fa-edit"></i> Edit Spec
      </button>
      ${hasCriticals ? `
        <button class="btn btn-danger" onclick="rejectFromAnalysis('${sourcingId}');">
          <i class="fas fa-times"></i> Tolak Vendor
        </button>
      ` : `
        <button class="btn btn-success" onclick="closeModal();approveVendorToAVL('${sourcingId}');">
          <i class="fas fa-check"></i> Setujui ke AVL
        </button>
      `}
    </div>
  `;
}

function analysisStatusBadge(status, severity) {
  const map = {
    'MATCH': { cls: 'pass', icon: '✅', label: 'MATCH' },
    'PARTIAL': { cls: 'pending', icon: '🟠', label: 'PARTIAL' },
    'MISMATCH': { cls: 'fail', icon: '❌', label: 'FAIL' },
    'NOT_OFFERED': { cls: severity === 'CRITICAL' ? 'fail' : 'unknown', icon: '⚪', label: 'NOT FOUND' },
    'UNIT_MISMATCH': { cls: 'conditional', icon: '⚠️', label: 'UNIT?' },
    'UNKNOWN': { cls: 'unknown', icon: '❔', label: 'UNKNOWN' }
  };
  const x = map[status] || map['UNKNOWN'];
  return `<span class="status-badge ${x.cls}"><span class="dot"></span>${x.icon} ${x.label}</span>`;
}

async function rejectFromAnalysis(sourcingId) {
  const v = APP.vendorSourcing.find(x => x.id === sourcingId);
  if (!v) return;
  if (!confirm(`Tolak vendor "${v.vendor_name}"?`)) return;

  showLoading(true);
  await sbUpdate('vendor_sourcing', sourcingId, {
    ai_status: 'Ditolak',
    ai_match_result: 'REJECTED'
  });
  showLoading(false);
  toast(`Vendor ${v.vendor_name} ditolak`, 'warning');
  closeModal();
  navigate('sourcing-vendor');
}

function showAnalysisResult(analysisId) {
  const a = APP.analysisResults.find(x => x.id === analysisId);
  if (!a) return toast('Data analisa tidak ditemukan', 'error');
  const v = APP.vendorSourcing.find(x => x.id === a.sourcing_id);
  if (!v) return toast('Vendor tidak ditemukan', 'error');

  const result = {
    matching: {
      total_required: a.total_required,
      matched: a.matched, partial: a.partial, failed: a.failed,
      not_offered: a.not_offered, match_rate: a.match_rate,
      details: a.details || []
    },
    bonus_features: a.bonus_features || [],
    strategic_summary: a.strategic_summary || {}
  };

  openModal(`🔬 Analisa Sistem — ${v.vendor_name}`,
    renderAnalysisModal(result, v, a.sourcing_id),
    { wide: true });
  setTimeout(() => switchAnalysisTab('tab-match'), 50);
}

// ---------- UPLOAD MODAL ----------
function showUploadReqModal(productId) {
  const product = APP.products.find(p => p.id === productId);
  const existing = APP.projectRequirements.filter(r => r.product_id === productId);

  openModal(`📥 Upload Requirement Marketing`, `
    <div style="font-size:12px;color:var(--text-secondary);margin-bottom:12px;padding:10px;background:var(--bg-input);border-radius:8px;">
      <strong>Produk:</strong> ${esc(product?.name || '-')}<br/>
      <strong>Format CSV:</strong> <code>NO,SPECIFICATION,REQUIRE/NOT</code>
      ${existing.length > 0 ? `<div style="margin-top:8px;color:var(--accent-yellow);"><i class="fas fa-info-circle"></i> Sudah ada ${existing.length} requirement. Upload baru akan <strong>menggantikan</strong>.</div>` : ''}
    </div>
    <div class="upload-area" onclick="document.getElementById('req_csv_input').click()">
      <i class="fas fa-file-csv" style="font-size:32px;color:var(--accent-blue);margin-bottom:8px;"></i>
      <div id="req_csv_status" style="font-size:13px;">Klik untuk upload CSV</div>
      <input type="file" id="req_csv_input" accept=".csv,.txt" style="display:none;" onchange="handleReqCSVUpload(event,'${productId}')" />
    </div>
    <div id="req_csv_preview" style="margin-top:14px;"></div>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px;">
      <button class="btn btn-ghost" onclick="closeModal()">Batal</button>
      <button class="btn btn-primary" id="btn_save_req" disabled onclick="saveRequirements('${productId}')">
        <i class="fas fa-save"></i> Simpan
      </button>
    </div>
  `);
  window._tempRequirements = [];
}

function handleReqCSVUpload(e, productId) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (evt) => {
    try {
      if (!window.RuleAnalyzer) throw new Error('analyzer.js tidak ter-load');
      const parsed = window.RuleAnalyzer.parseMarketingCSV(evt.target.result);
      if (!parsed.length) throw new Error('CSV kosong');
      window._tempRequirements = parsed;
      document.getElementById('req_csv_status').innerHTML =
        `<span style="color:var(--accent-green);font-weight:600;"><i class="fas fa-check-circle"></i> ${esc(file.name)} — ${parsed.length} baris</span>`;
      document.getElementById('req_csv_preview').innerHTML = `
        <div style="max-height:220px;overflow-y:auto;border:1px solid var(--border-color);border-radius:6px;">
          <table style="font-size:11px;">
            <thead><tr><th>NO</th><th>SPEC</th><th>REQ</th></tr></thead>
            <tbody>${parsed.map(r => `<tr><td>${r.no}</td><td>${esc(r.specification)}</td><td>${r.require_status}</td></tr>`).join('')}</tbody>
          </table>
        </div>`;
      document.getElementById('btn_save_req').disabled = false;
    } catch (err) { toast('CSV error: ' + err.message, 'error'); }
  };
  reader.readAsText(file);
}

async function saveRequirements(productId) {
  const reqs = window._tempRequirements;
  if (!reqs?.length) return toast('Tidak ada requirement', 'error');
  showLoading(true);
  await sb.from('project_requirements').delete().eq('product_id', productId);
  const rows = reqs.map(r => ({
    product_id: productId, no: r.no,
    specification: r.specification, require_status: r.require_status
  }));
  const { error } = await sb.from('project_requirements').insert(rows);
  showLoading(false);
  if (error) { toast('Gagal: ' + error.message, 'error'); }
  else { toast(`✅ ${rows.length} requirement tersimpan`, 'success'); closeModal(); navigate(currentView, true); }
}

function showUploadVendorSpecModal(sourcingId, vendor) {
  const v = vendor || APP.vendorSourcing.find(x => x.id === sourcingId);
  if (!v) return toast('Vendor tidak ditemukan', 'error');
  const existing = APP.vendorSpecs.filter(s => s.sourcing_id === sourcingId);

  openModal(`📥 Upload Spec Vendor — ${v.vendor_name}`, `
    <div style="font-size:12px;color:var(--text-secondary);margin-bottom:12px;padding:10px;background:var(--bg-input);border-radius:8px;">
      <strong>Format:</strong> <code>NO,DESCRIPTION,VALUE</code>
      ${existing.length > 0 ? `<div style="margin-top:8px;color:var(--accent-yellow);"><i class="fas fa-info-circle"></i> Sudah ada ${existing.length} spec. Upload baru akan <strong>menggantikan</strong>.</div>` : ''}
    </div>
    <div class="upload-area" onclick="document.getElementById('vend_csv_input').click()">
      <i class="fas fa-file-csv" style="font-size:32px;color:var(--accent-cyan);margin-bottom:8px;"></i>
      <div id="vend_csv_status" style="font-size:13px;">Klik untuk upload CSV</div>
      <input type="file" id="vend_csv_input" accept=".csv,.txt" style="display:none;" onchange="handleVendorCSVUpload(event,'${sourcingId}')" />
    </div>
    <div id="vend_csv_preview" style="margin-top:14px;"></div>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px;">
      <button class="btn btn-ghost" onclick="closeModal()">Batal</button>
      <button class="btn btn-primary" id="btn_save_spec" disabled onclick="saveVendorSpecs('${sourcingId}')">
        <i class="fas fa-save"></i> Simpan & Analisa
      </button>
    </div>
  `);
  window._tempVendorSpecs = [];
}

function handleVendorCSVUpload(e, sourcingId) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (evt) => {
    try {
      if (!window.RuleAnalyzer) throw new Error('analyzer.js tidak ter-load');
      const parsed = window.RuleAnalyzer.parseVendorCSV(evt.target.result);
      if (!parsed.length) throw new Error('CSV kosong');
      window._tempVendorSpecs = parsed;
      document.getElementById('vend_csv_status').innerHTML =
        `<span style="color:var(--accent-green);font-weight:600;"><i class="fas fa-check-circle"></i> ${esc(file.name)} — ${parsed.length} baris</span>`;
      document.getElementById('vend_csv_preview').innerHTML = `
        <div style="max-height:220px;overflow-y:auto;border:1px solid var(--border-color);border-radius:6px;">
          <table style="font-size:11px;">
            <thead><tr><th>NO</th><th>DESC</th><th>VALUE</th></tr></thead>
            <tbody>${parsed.map(r => `<tr><td>${r.no}</td><td>${esc(r.description)}</td><td>${esc(r.value)}</td></tr>`).join('')}</tbody>
          </table>
        </div>`;
      document.getElementById('btn_save_spec').disabled = false;
    } catch (err) { toast('CSV error: ' + err.message, 'error'); }
  };
  reader.readAsText(file);
}

async function saveVendorSpecs(sourcingId) {
  const specs = window._tempVendorSpecs;
  if (!specs?.length) return toast('Tidak ada spec', 'error');
  
  showLoading(true);
  await sb.from('vendor_specs').delete().eq('sourcing_id', sourcingId);
  const rows = specs.map(s => ({
    sourcing_id: sourcingId, no: s.no,
    description: s.description, value: s.value
  }));
  const { error } = await sb.from('vendor_specs').insert(rows);
  
  if (error) {
    showLoading(false);
    toast('Gagal simpan spec: ' + error.message, 'error');
    return;
  }
  
  toast(`✅ ${rows.length} spec tersimpan. Menjalankan analisa...`, 'success');
  closeModal();
  
  await loadAll();
  showLoading(false);
  
  setTimeout(() => showAnalysisModal(sourcingId), 300);
}

// ================================================================
// BOOT
// ================================================================
window.addEventListener('DOMContentLoaded', async () => {
  document.getElementById('mobileToggle')?.addEventListener('click', () => {
    document.getElementById('sidebar').classList.toggle('open');
  });
  document.getElementById('modalOverlay')?.addEventListener('click', (e) => {
    if (e.target.id === 'modalOverlay') closeModal();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

  showLoading(true);
  await loadAll();
  showLoading(false);
  navigate('rnd-workflow', false);

  console.log('✅ NAB ERP v5.3 (Survey TKDN + Master Vendor Lokal + PIC R&D) booted');
  console.log(`   📊 ${APP.products.length} produk · ${APP.projectRequests.length} permohonan · ${APP.vendorSourcing.length} vendor`);
  console.log(`   🏭 ${APP.cpbakbCertifications.length} CPBAKB · ${APP.prototypeCAD.length} Prototype/CAD`);
  console.log(`   🇮🇩 ${APP.localVendors.length} vendor lokal · ${APP.tkdnSurveys.length} survey TKDN`);
  console.log(`   🔬 RuleAnalyzer: ${window.RuleAnalyzer ? '✅ Active' : '❌ Not loaded'}`);
});