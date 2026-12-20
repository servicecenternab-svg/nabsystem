// ============================================================
// qc-request-tools.js v2.0
// Phase 1 + Phase 2 (Unified Purchasing Integration)
//
// Changelog v2.0:
//   [V20-1] REFACTOR BESAR: Submit QC Request → purchase_requests
//           + purchase_request_items (unified schema).
//           Tabel lama qc_tool_requests/qc_tool_request_items
//           TIDAK DIPAKAI LAGI (arsip only).
//   [V20-2] Form Request: 16 kolom standar (po_type, manufacture,
//           country, item_name, brand, model, size, specification,
//           qty, unit, estimated_price, link_vendor, vendor_contact,
//           purpose, notes, usage_estimate).
//   [V20-3] Header form: tambah Priority + Jenis Request (QC-specific).
//   [V20-4] List Request: kolom Status / PO No / Approval / Progress.
//   [V20-5] RPC next_pr_no('QC') untuk nomor PR.
//   [V20-6] showPRProgress(): modal timeline progress PR (6 tahap).
//   [V20-7] openInputFromReq/saveInputFromReq → baca dari
//           purchase_request_items (field baru brand/model/etc).
//   [V20-8] Realtime subscribe ke purchase_requests (bukan legacy).
//   [V20-9] cancelReq() → update purchase_requests (hanya DRAFT/SUBMITTED).
//   [V20-10] printReq() → sesuai field standar baru.
//   [V20-11] Double-submit guard untuk saveReqDraft & submitReq.
//
// Changelog v1.4 → tetap dipertahankan (V14-1..V14-3).
// ============================================================
(function () {
  'use strict';

  const SUPABASE_URL = "https://vwhqesnfmbkstivudyne.supabase.co";
  const SUPABASE_KEY = "sb_publishable_bt6cOCXJPNB0tzdIM9V9PQ_1S2VospR";
  const sb = (window.supabase && window.supabase.createClient)
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY)
    : null;

  if (!sb) {
    console.error('[QCTools] Supabase client tidak tersedia.');
    window.QCTools = {
      renderRequestTab: () => showFatal('Supabase belum dimuat.'),
      renderToolsTab:   () => showFatal('Supabase belum dimuat.'),
      openConsumableUsageModal: () => showFatal('Supabase belum dimuat.')
    };
    return;
  }

  // ---------- Helpers ----------
  const esc = s => (window.escapeHtml ? window.escapeHtml(s) : String(s ?? '')
    .replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])));
  const show = (t, k) => (window.showMessage ? window.showMessage(t, k) : console.log('[QCTools]', t));
  const LOAD = on => { if (window.showLoading) on ? window.showLoading() : window.hideLoading(); };
  const fmtDate = d => d ? new Date(d).toLocaleDateString('id-ID', { day:'2-digit', month:'short', year:'numeric' }) : '-';
  const fmtDT   = d => d ? new Date(d).toLocaleString('id-ID', { day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' }) : '-';
  const fmtRp   = n => n ? 'Rp ' + Number(n).toLocaleString('id-ID') : '-';
  const todayIso = () => new Date().toISOString().slice(0, 10);
  const isIsoDate = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
  const fmtMaybeDate = v => isIsoDate(v) ? fmtDate(v) : (v || '-');

  function buildRequestDateIso() {
    const val = (document.getElementById('reqDate') || {}).value;
    if (!val) return new Date().toISOString();
    const now = new Date();
    const [y, m, d] = val.split('-').map(Number);
    if (!y || !m || !d) return now.toISOString();
    now.setFullYear(y, m - 1, d);
    return now.toISOString();
  }

  // ---------- Access ----------
  const acc = k => {
    if (typeof window.getUserAccess !== 'function') return 'WRITE';
    const direct = window.getUserAccess(k);
    if (direct && direct !== 'NONE') return direct;
    const fallback = window.getUserAccess('calibration');
    return fallback || 'NONE';
  };
  const guard = k => {
    const a = acc(k);
    if (a === 'NONE') { show('🚫 Akses ditolak untuk menu ini.', 'error'); return false; }
    if (a === 'READ') { show('🚫 Mode Read-Only — tidak bisa input.', 'warning'); return false; }
    return true;
  };
  function showFatal(msg) { show(msg, 'error'); }

  // ---------- State ----------
  let reqDraftItems = [];
  let cachedReqList = [];
  let cachedTools = [];
  let cachedStats = {};
  let toolsFilterJenis = 'ALL';
  let usageCtx = null;
  let usageRows = [];
  let savingFlag = false;

  // ============================================================
  // TAB REQUEST PEMBELIAN — v2.0 (unified schema)
  // ============================================================
  function renderRequestTab() {
    const el = document.getElementById('tabPembelian');
    if (!el) { console.error('[QCTools] #tabPembelian tidak ditemukan'); return; }

    el.innerHTML = `
      <style>
        #tabPembelian .req-table-wrap {
          width:100%; overflow-x:auto; overflow-y:visible;
          border-radius:12px; background:rgba(15,23,42,0.5); padding:4px 0;
          -webkit-overflow-scrolling:touch;
        }
        #tabPembelian .req-form-table {
          width:100%; min-width:2600px; border-collapse:collapse;
          table-layout:fixed; font-size:0.78rem;
        }
        #tabPembelian .req-form-table thead th {
          padding:10px 6px; font-size:0.72rem; white-space:nowrap;
          text-align:left; vertical-align:middle;
        }
        #tabPembelian .req-form-table td { padding:6px 4px; vertical-align:middle; }
        #tabPembelian .req-form-table input,
        #tabPembelian .req-form-table select {
          width:100%; font-size:0.78rem !important; min-height:36px !important;
          padding:6px 8px !important; border-radius:8px;
        }
        #tabPembelian .col-no          { width:36px;  min-width:36px;  text-align:center; }
        #tabPembelian .col-po-type     { width:120px; min-width:120px; }
        #tabPembelian .col-manufacture { width:140px; min-width:140px; }
        #tabPembelian .col-country     { width:120px; min-width:120px; }
        #tabPembelian .col-nama        { width:180px; min-width:180px; }
        #tabPembelian .col-merk        { width:120px; min-width:120px; }
        #tabPembelian .col-tipe        { width:120px; min-width:120px; }
        #tabPembelian .col-ukuran      { width:100px; min-width:100px; }
        #tabPembelian .col-spek        { width:180px; min-width:180px; }
        #tabPembelian .col-jumlah      { width:80px;  min-width:80px;  }
        #tabPembelian .col-unit        { width:90px;  min-width:90px;  }
        #tabPembelian .col-harga       { width:130px; min-width:130px; }
        #tabPembelian .col-link        { width:180px; min-width:180px; }
        #tabPembelian .col-telp        { width:140px; min-width:140px; }
        #tabPembelian .col-keperluan   { width:160px; min-width:160px; }
        #tabPembelian .col-notes       { width:160px; min-width:160px; }
        #tabPembelian .col-estimasi    { width:150px; min-width:150px; }
        #tabPembelian .col-aksi        { width:50px;  min-width:50px;  text-align:center; }
        #tabPembelian #reqDate, #tabPembelian .date-input { color-scheme: dark; }
        @media (max-width: 768px) {
          #tabPembelian .req-form-table { min-width:2400px; }
          #tabPembelian .req-form-table input,
          #tabPembelian .req-form-table select { font-size:14px !important; }
        }
      </style>

      <h3 class="section-title"><i class="fas fa-shopping-cart"></i> Request Alat Ukur &amp; Consumable</h3>

      <div class="filter-card">
        <div class="grid-pro">
          <div class="input-group">
            <label><i class="fas fa-tag"></i> Jenis Request</label>
            <select id="reqJenis">
              <option value="ALAT_UKUR">Alat Ukur</option>
              <option value="CONSUMABLE">Consumable</option>
            </select>
          </div>
          <div class="input-group">
            <label><i class="fas fa-exclamation-circle"></i> Priority</label>
            <select id="reqPriority">
              <option value="NORMAL">Normal</option>
              <option value="URGENT">Urgent</option>
              <option value="HIGH">High</option>
              <option value="LOW">Low</option>
            </select>
          </div>
          <div class="input-group">
            <label><i class="fas fa-user"></i> Requested By</label>
            <input id="reqBy" readonly />
          </div>
          <div class="input-group">
            <label><i class="fas fa-calendar-alt"></i> Tanggal</label>
            <input type="date" id="reqDate" />
          </div>
        </div>

        <div style="margin-top:1rem;">
          <div class="req-table-wrap">
            <table class="req-form-table service-table">
              <thead>
                <tr>
                  <th class="col-no">#</th>
                  <th class="col-po-type">PO Type</th>
                  <th class="col-manufacture">Manufacture</th>
                  <th class="col-country">Negara</th>
                  <th class="col-nama">Nama Alat *</th>
                  <th class="col-merk">Merk</th>
                  <th class="col-tipe">Tipe</th>
                  <th class="col-ukuran">Ukuran</th>
                  <th class="col-spek">Spesifikasi</th>
                  <th class="col-jumlah">Qty *</th>
                  <th class="col-unit">Unit</th>
                  <th class="col-harga">Est. Harga (Rp)</th>
                  <th class="col-link">Link Vendor</th>
                  <th class="col-telp">Contact</th>
                  <th class="col-keperluan">Keperluan</th>
                  <th class="col-notes">Keterangan</th>
                  <th class="col-estimasi">Est. Pemakaian</th>
                  <th class="col-aksi">×</th>
                </tr>
              </thead>
              <tbody id="reqItemsBody"></tbody>
            </table>
          </div>
        </div>

        <div style="margin-top:0.85rem; display:flex; gap:8px; flex-wrap:wrap;">
          <button class="btn-secondary" onclick="QCTools.addReqItemRow()"><i class="fas fa-plus"></i> Tambah Baris</button>
          <button class="btn-warning" onclick="QCTools.saveReqDraft()"><i class="fas fa-save"></i> Simpan Draft</button>
          <button class="btn-success" onclick="QCTools.submitReq()"><i class="fas fa-paper-plane"></i> Ajukan ke Purchasing</button>
          <button class="btn-secondary" onclick="QCTools.resetReqForm()"><i class="fas fa-redo"></i> Reset</button>
        </div>
      </div>

      <h3 class="section-title"><i class="fas fa-list"></i> List Request Saya</h3>
      <div id="reqListContainer" class="service-table-container">Memuat...</div>`;

    const u = window.currentUserRef || {};
    document.getElementById('reqBy').value = u.full_name || u.username || '-';
    document.getElementById('reqDate').value = todayIso();
    reqDraftItems = [];
    addReqItemRow();
    loadReqList();
  }

  function addReqItemRow() { reqDraftItems.push({}); renderReqItems(); }
  function removeReqItemRow(i) { reqDraftItems.splice(i, 1); renderReqItems(); }

  function renderReqItems() {
    const tbody = document.getElementById('reqItemsBody');
    if (!tbody) return;

    tbody.innerHTML = reqDraftItems.map((it, i) => {
      const usageVal = isIsoDate(it.usage_estimate) ? it.usage_estimate : '';
      const poTypeVal = it.po_type || 'LOKAL';
      return `
      <tr data-idx="${i}">
        <td class="col-no" style="color:#94A3B8; font-weight:600;">${i + 1}</td>
        <td class="col-po-type">
          <select data-f="po_type">
            <option value="LOKAL" ${poTypeVal === 'LOKAL' ? 'selected' : ''}>Lokal</option>
            <option value="INTERNASIONAL" ${poTypeVal === 'INTERNASIONAL' ? 'selected' : ''}>Internasional</option>
          </select>
        </td>
        <td class="col-manufacture"><input data-f="manufacture" value="${esc(it.manufacture || '')}" placeholder="cth: Braun" /></td>
        <td class="col-country"><input data-f="country" value="${esc(it.country || '')}" placeholder="cth: Germany" /></td>
        <td class="col-nama"><input data-f="item_name" value="${esc(it.item_name || '')}" placeholder="cth: Infusion Pump" /></td>
        <td class="col-merk"><input data-f="brand" value="${esc(it.brand || '')}" placeholder="cth: B.Braun" /></td>
        <td class="col-tipe"><input data-f="model" value="${esc(it.model || '')}" placeholder="cth: S500" /></td>
        <td class="col-ukuran"><input data-f="size" value="${esc(it.size || '')}" placeholder="Opsional" /></td>
        <td class="col-spek"><input data-f="specification" value="${esc(it.specification || '')}" placeholder="Spesifikasi" /></td>
        <td class="col-jumlah"><input data-f="qty" type="number" min="1" value="${it.qty || 1}" /></td>
        <td class="col-unit"><input data-f="unit" value="${esc(it.unit || '')}" placeholder="Pcs/IP" /></td>
        <td class="col-harga"><input data-f="estimated_price" type="number" value="${it.estimated_price || ''}" placeholder="0" /></td>
        <td class="col-link"><input data-f="link_vendor" value="${esc(it.link_vendor || '')}" placeholder="https://..." /></td>
        <td class="col-telp"><input data-f="vendor_contact" value="${esc(it.vendor_contact || '')}" placeholder="0812..." /></td>
        <td class="col-keperluan"><input data-f="purpose" value="${esc(it.purpose || '')}" placeholder="cth: Ganti alat rusak" /></td>
        <td class="col-notes"><input data-f="notes" value="${esc(it.notes || '')}" placeholder="Catatan" /></td>
        <td class="col-estimasi"><input data-f="usage_estimate" type="date" class="date-input" value="${usageVal}" /></td>
        <td class="col-aksi">
          <button class="btn-danger" onclick="QCTools.removeReqItemRow(${i})"
                  style="padding:6px 8px;min-height:34px;border-radius:8px;" title="Hapus baris">
            <i class="fas fa-times"></i>
          </button>
        </td>
      </tr>`;
    }).join('');

    tbody.querySelectorAll('input, select').forEach(inp => {
      const handler = e => {
        const idx = Number(e.target.closest('tr').dataset.idx);
        reqDraftItems[idx][e.target.dataset.f] = e.target.value;
      };
      inp.addEventListener('input', handler);
      inp.addEventListener('change', handler);
    });
  }

  function resetReqForm() {
    reqDraftItems = [];
    const d = document.getElementById('reqDate');
    if (d) d.value = todayIso();
    const p = document.getElementById('reqPriority');
    if (p) p.value = 'NORMAL';
    const j = document.getElementById('reqJenis');
    if (j) j.value = 'ALAT_UKUR';
    addReqItemRow();
  }

  const collectItems = () => reqDraftItems.filter(it => it.item_name && Number(it.qty) > 0);

  const buildItemPayload = (reqId, items) => items.map((it, i) => {
    const qty = Number(it.qty) || 0;
    const price = Number(it.estimated_price) || 0;
    return {
      request_id: reqId,
      line_no: i + 1,
      po_type: it.po_type || 'LOKAL',
      manufacture: it.manufacture || null,
      country: it.country || null,
      item_name: it.item_name,
      brand: it.brand || null,
      model: it.model || null,
      size: it.size || null,
      specification: it.specification || null,
      link_vendor: it.link_vendor || null,
      vendor_contact: it.vendor_contact || null,
      purpose: it.purpose || null,
      notes: it.notes || null,
      qty,
      unit: it.unit || null,
      estimated_price: price,
      total_estimate: qty * price,
      usage_estimate: it.usage_estimate || null
    };
  });

  async function saveReqDraft() {
    if (!guard('qc_request')) return;
    if (savingFlag) return;
    const items = collectItems();
    if (!items.length) return show('Minimal 1 item valid (nama + qty).', 'error');

    savingFlag = true;
    LOAD(true);
    try {
      const jenis = document.getElementById('reqJenis').value;
      const priority = document.getElementById('reqPriority').value || 'NORMAL';

      const { data: no, error: rnErr } = await sb.rpc('next_pr_no', { p_division: 'QC' });
      if (rnErr) throw new Error('Gagal generate nomor PR: ' + rnErr.message);

      const u = window.currentUserRef || {};
      const totalEstimate = items.reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.estimated_price) || 0), 0);

      const { data: req, error: e1 } = await sb.from('purchase_requests').insert([{
        request_no: no,
        source_division: 'QC',
        requester_name: u.full_name || u.username || 'QC Team',
        request_date: buildRequestDateIso(),
        priority,
        jenis_request: jenis,
        status: 'DRAFT',
        progress_label: 'Draft — belum diajukan',
        total_estimate: totalEstimate,
        created_by: u.username || 'QC'
      }]).select().single();
      if (e1) throw new Error('Insert header gagal: ' + e1.message);

      const { error: e2 } = await sb.from('purchase_request_items').insert(buildItemPayload(req.id, items));
      if (e2) throw new Error('Insert items gagal: ' + e2.message);

      show(`Draft ${no} tersimpan.`, 'success');
      resetReqForm();
      loadReqList();
    } catch (e) {
      show('Gagal simpan draft: ' + e.message, 'error');
      console.error('[QCTools] saveReqDraft:', e);
    } finally {
      savingFlag = false;
      LOAD(false);
    }
  }

  async function submitReq() {
    if (!guard('qc_request')) return;
    if (savingFlag) return;
    const items = collectItems();
    if (!items.length) return show('Minimal 1 item valid (nama + qty).', 'error');
    if (!confirm('Ajukan request ke Purchasing? Tidak bisa edit setelah diajukan.')) return;

    savingFlag = true;
    LOAD(true);
    try {
      const jenis = document.getElementById('reqJenis').value;
      const priority = document.getElementById('reqPriority').value || 'NORMAL';

      const { data: no, error: rnErr } = await sb.rpc('next_pr_no', { p_division: 'QC' });
      if (rnErr) throw new Error('Gagal generate nomor PR: ' + rnErr.message);

      const u = window.currentUserRef || {};
      const totalEstimate = items.reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.estimated_price) || 0), 0);

      const { data: req, error: e1 } = await sb.from('purchase_requests').insert([{
        request_no: no,
        source_division: 'QC',
        requester_name: u.full_name || u.username || 'QC Team',
        request_date: buildRequestDateIso(),
        priority,
        jenis_request: jenis,
        status: 'SUBMITTED',
        progress_label: 'Menunggu Konfirmasi Purchasing',
        total_estimate: totalEstimate,
        created_by: u.username || 'QC'
      }]).select().single();
      if (e1) throw new Error('Insert header gagal: ' + e1.message);

      const { error: e2 } = await sb.from('purchase_request_items').insert(buildItemPayload(req.id, items));
      if (e2) throw new Error('Insert items gagal: ' + e2.message);

      show(`Request ${no} diajukan ke Purchasing.`, 'success');
      resetReqForm();
      loadReqList();
    } catch (e) {
      show('Gagal ajukan: ' + e.message, 'error');
      console.error('[QCTools] submitReq:', e);
    } finally {
      savingFlag = false;
      LOAD(false);
    }
  }

  async function loadReqList() {
    const el = document.getElementById('reqListContainer');
    if (!el) return;
    try {
      const { data, error } = await sb.from('purchase_requests')
        .select('*, items:purchase_request_items(*)')
        .eq('source_division', 'QC')
        .order('created_at', { ascending: false });
      if (error) throw error;
      cachedReqList = data || [];
      renderReqList();
    } catch (e) {
      el.innerHTML = `<div class="text-center" style="padding:15px;color:#FCA5A5;">
        Error: ${esc(e.message)}<br><span style="font-size:0.75rem;">
        Pastikan tabel <code>purchase_requests</code> &amp; <code>purchase_request_items</code> sudah dibuat.</span></div>`;
    }
  }

  function renderReqList() {
    const el = document.getElementById('reqListContainer');
    if (!el) return;
    if (!cachedReqList.length) {
      el.innerHTML = `<div class="text-center text-muted" style="padding:15px;">Belum ada request.</div>`;
      return;
    }

    const statusColor = {
      DRAFT: '#94A3B8',
      SUBMITTED: '#93C5FD',
      PO_CREATED: '#FCD34D',
      ORDERED: '#C4B5FD',
      RECEIVED: '#6EE7B7',
      CANCELLED: '#64748B',
      REJECTED: '#FCA5A5'
    };

    const approvalBadge = (s) => {
      if (!s) return '<span style="color:#475569;">—</span>';
      const map = {
        PENDING_OWNER: { label: '⏳ WAITING OWNER', color: '#FCD34D' },
        APPROVED:      { label: '✅ APPROVED',       color: '#6EE7B7' },
        REJECTED:      { label: '❌ REJECTED',       color: '#FCA5A5' },
        DRAFT:         { label: '🟢 DRAFT',          color: '#94A3B8' }
      };
      const x = map[s] || { label: s, color: '#93C5FD' };
      return `<span style="color:${x.color};font-weight:600;font-size:0.72rem;">${x.label}</span>`;
    };

    let html = `<table class="service-table"><thead><tr>
      <th>PR No</th><th>Tanggal</th><th>Priority</th><th>Item</th>
      <th>Total Est.</th><th>Status PR</th><th>PO No</th><th>Approval</th><th>Aksi</th>
    </tr></thead><tbody>`;

    cachedReqList.forEach(r => {
      const items = r.items || [];
      const summary = items.map(i => `${esc(i.item_name)} (${i.qty})`).join(', ');
      const col = statusColor[r.status] || '#94A3B8';

      let act = '';
      if (r.status === 'DRAFT' || r.status === 'SUBMITTED') {
        act += `<button class="btn-danger" onclick="QCTools.cancelReq('${r.id}')"
                  style="padding:5px 9px;min-height:30px;font-size:0.72rem;">
                  <i class="fas fa-ban"></i> Cancel</button> `;
      }
      if (r.status === 'RECEIVED') {
        const allDone = items.length > 0 && items.every(i => i.input_to_inventory_at);
        if (!allDone) {
          act += `<button class="btn-success" onclick="QCTools.openInputFromReq('${r.id}')"
                    style="padding:5px 9px;min-height:30px;font-size:0.72rem;">
                    <i class="fas fa-box"></i> Input Inventory</button> `;
        }
      }
      act += `<button class="btn-secondary" onclick="QCTools.showPRProgress('${r.id}')"
                style="padding:5px 9px;min-height:30px;font-size:0.72rem;" title="Timeline Progress">
                <i class="fas fa-stream"></i></button> `;
      act += `<button class="btn-secondary" onclick="QCTools.printReq('${r.id}')"
                style="padding:5px 9px;min-height:30px;font-size:0.72rem;">
                <i class="fas fa-print"></i></button>`;

      html += `<tr>
        <td><strong style="color:#FCD34D;">${esc(r.request_no)}</strong></td>
        <td style="font-size:0.75rem;">${fmtDT(r.request_date)}</td>
        <td style="font-size:0.72rem;">${esc(r.priority || 'NORMAL')}</td>
        <td style="max-width:240px;font-size:0.72rem;">${summary}</td>
        <td>${fmtRp(r.total_estimate)}</td>
        <td><span style="color:${col};font-weight:600;">${esc(r.status)}</span>
            ${r.progress_label ? `<div style="color:#94A3B8;font-size:0.7rem;margin-top:2px;">${esc(r.progress_label)}</div>` : ''}</td>
        <td>${r.po_number ? `<strong style="color:#FCD34D;">${esc(r.po_number)}</strong>` : '<span style="color:#475569;">—</span>'}</td>
        <td>${approvalBadge(r.approval_status)}</td>
        <td style="white-space:nowrap;">${act}</td></tr>`;
    });
    el.innerHTML = html + `</tbody></table>`;
  }

  async function cancelReq(id) {
    if (!guard('qc_request')) return;
    if (!confirm('Cancel request ini?')) return;
    LOAD(true);
    try {
      const { error } = await sb.from('purchase_requests')
        .update({ status: 'CANCELLED', progress_label: 'Dibatalkan oleh QC' })
        .eq('id', id).in('status', ['DRAFT', 'SUBMITTED']);
      if (error) throw error;
      show('Request dibatalkan.', 'success');
      loadReqList();
    } catch (e) { show('Gagal cancel: ' + e.message, 'error'); }
    finally { LOAD(false); }
  }

  // ============================================================
  // MODAL: PROGRESS PR (timeline 6 tahap)
  // ============================================================
  function showPRProgress(id) {
    const r = cachedReqList.find(x => x.id === id);
    if (!r) return show('Request tidak ditemukan.', 'error');

    const isSubmitted = ['SUBMITTED','PO_CREATED','ORDERED','RECEIVED'].includes(r.status);
    const isPoCreated = ['PO_CREATED','ORDERED','RECEIVED'].includes(r.status);
    const isOrdered   = ['ORDERED','RECEIVED'].includes(r.status);
    const isReceived  = r.status === 'RECEIVED';
    const isCancelled = r.status === 'CANCELLED';

    const steps = [
      { label: 'Draft dibuat', done: true, time: r.created_at, icon: 'fa-file-alt', color: '#94A3B8' },
      { label: 'Diajukan ke Purchasing', done: isSubmitted, time: isSubmitted ? r.request_date : null, icon: 'fa-paper-plane', color: '#93C5FD' },
      { label: `PO dibuat${r.po_number ? ': ' + r.po_number : ''}`,
        done: isPoCreated,
        time: isPoCreated ? r.updated_at : null,
        icon: 'fa-file-contract', color: '#FCD34D' },
      { label: r.approval_status === 'REJECTED'
                ? '❌ Approval Ditolak oleh Owner'
                : (r.approval_status === 'APPROVED' ? '✅ Approval Owner (Disetujui)' : '⏳ Menunggu Approval Owner'),
        done: !!r.approval_status,
        time: r.approval_status ? r.updated_at : null,
        icon: 'fa-user-check',
        color: r.approval_status === 'REJECTED' ? '#FCA5A5' : '#6EE7B7' },
      { label: 'Order ke Vendor', done: isOrdered, time: isOrdered ? r.updated_at : null, icon: 'fa-shopping-cart', color: '#C4B5FD' },
      { label: 'Barang Diterima', done: isReceived, time: isReceived ? r.updated_at : null, icon: 'fa-truck-loading', color: '#6EE7B7' }
    ];

    const currentIdx = (() => {
      if (isReceived) return 5;
      if (isOrdered) return 4;
      if (r.approval_status) return 3;
      if (isPoCreated) return 2;
      if (isSubmitted) return 1;
      return 0;
    })();

    const cancelNote = isCancelled
      ? `<div style="padding:10px 14px;background:rgba(100,116,139,0.15);border:1px solid rgba(100,116,139,0.4);border-radius:10px;font-size:0.85rem;color:#94A3B8;margin-bottom:1rem;">
          🚫 <strong>Request dibatalkan oleh QC.</strong>
        </div>`
      : '';

    const html = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;">
        <h3 style="color:#8B5CF6;font-size:1.05rem;margin:0;">
          <i class="fas fa-stream"></i> Progress — ${esc(r.request_no)}
        </h3>
        <button onclick="QCTools.closeModal()" style="background:transparent;border:none;color:#94A3B8;font-size:1.5rem;cursor:pointer;">&times;</button>
      </div>

      <div style="background:rgba(30,58,138,0.25);border:1px solid #3B82F6;padding:0.8rem 1rem;border-radius:10px;margin-bottom:1rem;font-size:0.82rem;">
        <div><strong>Status:</strong> <span style="color:#FCD34D;">${esc(r.status)}</span>
             · <strong>Priority:</strong> ${esc(r.priority || 'NORMAL')}
             · <strong>Total Est:</strong> ${fmtRp(r.total_estimate)}</div>
        ${r.po_number ? `<div><strong>No PO:</strong> <span style="color:#FCD34D;">${esc(r.po_number)}</span></div>` : ''}
      </div>

      ${cancelNote}

      <div style="position:relative;padding-left:24px;margin:1rem 0;">
        ${steps.map((t, i) => {
          const active = i === currentIdx;
          return `
            <div style="position:relative;padding-bottom:1rem;${active ? 'background:rgba(59,130,246,0.08);padding:8px 8px 12px 8px;border-radius:8px;' : ''}">
              <div style="position:absolute;left:-22px;top:6px;width:12px;height:12px;border-radius:50%;
                          background:${t.done ? t.color : '#334155'};border:2px solid #0F172A;"></div>
              <div style="font-size:0.72rem;color:#94A3B8;">${t.time ? fmtDT(t.time) : '—'}</div>
              <div style="font-size:0.85rem;font-weight:700;color:${t.done ? t.color : '#64748B'};margin-top:2px;">
                <i class="fas ${t.icon}"></i> ${esc(t.label)}
              </div>
            </div>`;
        }).join('')}
      </div>

      <div style="margin-top:1rem;display:flex;gap:8px;justify-content:flex-end;">
        <button class="btn-secondary" onclick="QCTools.closeModal()">Tutup</button>
      </div>`;
    openModal(html);
  }

  // ============================================================
  // TAB TOOLS (INVENTORY) — tidak berubah dari v1.4
  // ============================================================
  function renderToolsTab() {
    const el = document.getElementById('tabTools');
    if (!el) { console.error('[QCTools] #tabTools tidak ditemukan'); return; }

    el.innerHTML = `
      <h3 class="section-title"><i class="fas fa-boxes"></i> List Alat Ukur &amp; Consumable</h3>
      <div class="kpi-grid" id="toolsSummary"></div>

      <div style="margin-bottom:1rem; display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
        <select id="toolsFilterJenis" onchange="QCTools.setToolsFilter(this.value)" style="min-width:180px;">
          <option value="ALL">Semua Jenis</option>
          <option value="ALAT_UKUR">Alat Ukur</option>
          <option value="CONSUMABLE">Consumable</option>
        </select>
        <button class="btn-secondary" onclick="QCTools.openTotalStockModal()">
          <i class="fas fa-calculator"></i> Total Stok
        </button>
        <button class="btn-success" onclick="QCTools.openManualInput()">
          <i class="fas fa-plus"></i> Input Manual
        </button>
        <button class="btn-report" onclick="QCTools.printToolsReport()" style="width:auto; padding:10px 16px;">
          <i class="fas fa-print"></i> Cetak Laporan
        </button>
        <button class="btn-secondary" onclick="QCTools.loadTools()">
          <i class="fas fa-sync"></i> Refresh
        </button>
      </div>

      <div id="toolsListContainer" class="service-table-container">Memuat...</div>`;

    const sel = document.getElementById('toolsFilterJenis');
    if (sel) sel.value = toolsFilterJenis;

    loadTools();
  }

  function setToolsFilter(val) {
    toolsFilterJenis = val;
    renderToolsList();
    renderToolsSummary();
  }

  async function loadTools() {
    LOAD(true);
    try {
      const { data, error } = await sb.from('qc_tools')
        .select('*').eq('status', 'ACTIVE')
        .order('jenis', { ascending: true })
        .order('nama_alat', { ascending: true });
      if (error) throw error;
      cachedTools = data || [];

      const oneYearAgo = new Date(Date.now() - 365 * 864e5).toISOString();
      const { data: movs, error: movErr } = await sb.from('qc_tool_movements')
        .select('tool_id, quantity')
        .eq('movement_type', 'OUT')
        .gte('movement_date', oneYearAgo);
      if (movErr) {
        console.warn('[QCTools] movements query error (mungkin tabel belum ada):', movErr.message);
      }

      cachedStats = {};
      (movs || []).forEach(m => {
        cachedStats[m.tool_id] = (cachedStats[m.tool_id] || 0) + Number(m.quantity);
      });

      renderToolsList();
      renderToolsSummary();
    } catch (e) {
      const el = document.getElementById('toolsListContainer');
      if (el) el.innerHTML = `<div class="text-center" style="padding:15px;color:#FCA5A5;">
        Error: ${esc(e.message)}</div>`;
    } finally { LOAD(false); }
  }

  function calibState(nextDate) {
    if (!nextDate) return { state: 'NONE', label: '-', color: '#64748B' };
    const d = new Date(nextDate); d.setHours(0, 0, 0, 0);
    const t = new Date(); t.setHours(0, 0, 0, 0);
    const diff = Math.round((d - t) / 864e5);
    if (diff < 0)   return { state: 'EXPIRED',  label: `Lewat ${Math.abs(diff)}h`, color: '#FCA5A5' };
    if (diff === 0) return { state: 'DUE',      label: 'Hari ini',           color: '#F59E0B' };
    if (diff <= 30) return { state: 'DUE_SOON', label: `${diff} hari lagi`,   color: '#FCD34D' };
    return { state: 'OK', label: fmtDate(nextDate), color: '#6EE7B7' };
  }

  function expiryState(expDate) {
    if (!expDate) return { state: 'NONE', label: '-', color: '#64748B' };
    const d = new Date(expDate); d.setHours(0, 0, 0, 0);
    const t = new Date(); t.setHours(0, 0, 0, 0);
    const diff = Math.round((d - t) / 864e5);
    if (diff < 0)   return { state: 'EXPIRED',  label: `Expired ${Math.abs(diff)}h lalu`, color: '#FCA5A5' };
    if (diff <= 30) return { state: 'DUE_SOON', label: `${diff} hari lagi`,              color: '#FCD34D' };
    return { state: 'OK', label: fmtDate(expDate), color: '#6EE7B7' };
  }

  function renderToolsSummary() {
    const el = document.getElementById('toolsSummary');
    if (!el) return;

    let list = cachedTools;
    if (toolsFilterJenis !== 'ALL') list = list.filter(t => t.jenis === toolsFilterJenis);

    const totalAlat = cachedTools.filter(t => t.jenis === 'ALAT_UKUR').length;
    const totalCons = cachedTools.filter(t => t.jenis === 'CONSUMABLE').length;
    const totalQty  = list.reduce((s, t) => s + Number(t.jumlah || 0), 0);
    const low       = list.filter(t => Number(t.jumlah) < 5).length;
    const expiredCal = cachedTools.filter(t =>
      t.jenis === 'ALAT_UKUR' && calibState(t.next_calibration_date).state === 'EXPIRED').length;
    const expiredCons = cachedTools.filter(t =>
      t.jenis === 'CONSUMABLE' && expiryState(t.expired_date).state === 'EXPIRED').length;

    el.innerHTML = `
      <div class="kpi-card"><i class="fas fa-ruler kpi-icon" style="color:#3B82F6;"></i>
        <div class="kpi-title">Alat Ukur</div><div class="kpi-value">${totalAlat}</div></div>
      <div class="kpi-card"><i class="fas fa-pills kpi-icon" style="color:#8B5CF6;"></i>
        <div class="kpi-title">Consumable</div><div class="kpi-value">${totalCons}</div></div>
      <div class="kpi-card"><i class="fas fa-cubes kpi-icon" style="color:#06B6D4;"></i>
        <div class="kpi-title">Total Qty (filter)</div><div class="kpi-value">${totalQty}</div>
        <div class="kpi-target">${list.length} baris</div></div>
      <div class="kpi-card"><i class="fas fa-exclamation-triangle kpi-icon" style="color:#F59E0B;"></i>
        <div class="kpi-title">Low Stock (&lt;5)</div><div class="kpi-value">${low}</div></div>
      <div class="kpi-card"><i class="fas fa-clock kpi-icon" style="color:#EF4444;"></i>
        <div class="kpi-title">Expired / Kalibrasi</div>
        <div class="kpi-value">${expiredCal + expiredCons}</div>
        <div class="kpi-target">${expiredCal} kalibrasi · ${expiredCons} kadaluarsa</div></div>`;
  }

  function renderToolsList() {
    const el = document.getElementById('toolsListContainer');
    if (!el) return;

    let list = cachedTools;
    if (toolsFilterJenis !== 'ALL') list = list.filter(t => t.jenis === toolsFilterJenis);

    if (!list.length) {
      el.innerHTML = `<div class="text-center text-muted" style="padding:15px;">
        Belum ada alat/consumable${toolsFilterJenis !== 'ALL' ? ' untuk filter ini' : ''}.<br>
        Klik "Input Manual" atau input dari request RECEIVED.</div>`;
      return;
    }

    let html = `<table class="service-table"><thead><tr>
      <th>No Alat</th><th>Jenis</th><th>Nama</th><th>Merk</th><th>Tipe</th>
      <th>Qty</th><th>Pemakaian 1 thn</th><th>Kalibrasi / Expired</th><th>Status</th><th>Aksi</th>
    </tr></thead><tbody>`;

    list.forEach(t => {
      const isAlat = t.jenis === 'ALAT_UKUR';
      const cs = isAlat ? calibState(t.next_calibration_date) : null;
      const es = !isAlat ? expiryState(t.expired_date) : null;
      const usedYear = cachedStats[t.id] || 0;
      const lowStock = Number(t.jumlah) < 5;
      const rowBg = (cs?.state === 'EXPIRED' || es?.state === 'EXPIRED')
        ? 'background:rgba(239,68,68,0.08);' : '';

      const dateCell = isAlat
        ? `<span style="color:${cs.color};font-weight:600;">${cs.label}</span>`
        : `<span style="color:${es.color};font-weight:600;">${es.label}</span>`;

      html += `<tr style="${rowBg}">
        <td><strong style="color:#FCD34D;font-family:monospace;">${esc(t.tool_no)}</strong></td>
        <td style="font-size:0.75rem;">${esc(t.jenis)}</td>
        <td>${esc(t.nama_alat)}</td>
        <td>${esc(t.merk || '-')}</td>
        <td>${esc(t.tipe || '-')}</td>
        <td style="font-weight:600;color:${lowStock ? '#FCA5A5' : '#F8FAFC'};">${t.jumlah}</td>
        <td style="font-size:0.75rem;">${t.jenis === 'CONSUMABLE' ? usedYear + ' pcs' : '—'}</td>
        <td style="font-size:0.75rem;">${dateCell}</td>
        <td>${lowStock ? '<span class="badge b-rework">LOW</span>' : '<span class="badge b-pass">OK</span>'}</td>
        <td style="white-space:nowrap;">
          <button class="btn-secondary" onclick="QCTools.openToolHistoryModal('${t.id}')"
                  style="padding:5px 9px;min-height:30px;font-size:0.72rem;" title="History pemakaian">
            <i class="fas fa-history"></i>
          </button>
          <button class="btn-secondary" onclick="QCTools.openOutputFor('${t.id}')"
                  style="padding:5px 9px;min-height:30px;font-size:0.72rem;">
            <i class="fas fa-minus"></i> Out
          </button>
        </td></tr>`;
    });
    el.innerHTML = html + `</tbody></table>`;
  }

  // ============================================================
  // MODAL: TOTAL STOK
  // ============================================================
  function openTotalStockModal() {
    let list = cachedTools;
    if (toolsFilterJenis !== 'ALL') list = list.filter(t => t.jenis === toolsFilterJenis);

    const grouped = {};
    list.forEach(t => {
      const key = `${t.nama_alat}|${t.merk || '-'}|${t.tipe || '-'}`;
      if (!grouped[key]) grouped[key] = {
        nama_alat: t.nama_alat, merk: t.merk, tipe: t.tipe, jenis: t.jenis,
        jumlah: 0, rows: 0
      };
      grouped[key].jumlah += Number(t.jumlah || 0);
      grouped[key].rows++;
    });

    const items = Object.values(grouped).sort((a, b) => b.jumlah - a.jumlah);
    const totalQty = items.reduce((s, g) => s + g.jumlah, 0);
    const totalRows = items.length;
    const filterLabel = toolsFilterJenis === 'ALL' ? 'Semua Jenis'
      : (toolsFilterJenis === 'ALAT_UKUR' ? 'Alat Ukur' : 'Consumable');

    const rows = items.map((g, i) => {
      const low = g.jumlah < 5;
      return `<tr>
        <td style="text-align:center;">${i + 1}</td>
        <td>${esc(g.nama_alat)}</td>
        <td>${esc(g.merk || '-')}</td>
        <td>${esc(g.tipe || '-')}</td>
        <td style="font-size:0.72rem;">${esc(g.jenis)}</td>
        <td style="font-weight:700; color:${low ? '#FCA5A5' : '#6EE7B7'}; text-align:right;">${g.jumlah}</td>
        <td style="text-align:center;">${g.rows}</td>
        <td>${low ? '<span class="badge b-rework">LOW</span>' : '<span class="badge b-pass">OK</span>'}</td>
      </tr>`;
    }).join('');

    openModal(`
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;">
        <h3 style="color:#06B6D4;font-size:1.05rem;margin:0;">
          <i class="fas fa-calculator"></i> Total Stok — ${filterLabel}
        </h3>
        <button onclick="QCTools.closeModal()" style="background:transparent;border:none;color:#94A3B8;font-size:1.5rem;cursor:pointer;">&times;</button>
      </div>

      <div class="kpi-grid" style="grid-template-columns:repeat(auto-fit,minmax(140px,1fr)); margin-bottom:1rem;">
        <div class="kpi-card" style="padding:0.9rem;">
          <div class="kpi-title">Jenis Barang</div>
          <div class="kpi-value" style="font-size:1.4rem;">${totalRows}</div>
        </div>
        <div class="kpi-card" style="padding:0.9rem;">
          <div class="kpi-title">Total Qty</div>
          <div class="kpi-value" style="font-size:1.4rem; color:#06B6D4;">${totalQty}</div>
        </div>
        <div class="kpi-card" style="padding:0.9rem;">
          <div class="kpi-title">Low Stock</div>
          <div class="kpi-value" style="font-size:1.4rem; color:#FCA5A5;">${items.filter(g => g.jumlah < 5).length}</div>
        </div>
      </div>

      <div style="overflow-x:auto;">
        <table class="service-table" style="font-size:0.78rem;">
          <thead><tr>
            <th style="width:40px;">#</th><th>Nama</th><th>Merk</th><th>Tipe</th>
            <th>Jenis</th><th style="text-align:right;">Total Qty</th>
            <th style="text-align:center;">Baris</th><th>Status</th>
          </tr></thead>
          <tbody>${rows || '<tr><td colspan="8" class="text-center text-muted" style="padding:1rem;">Tidak ada data.</td></tr>'}</tbody>
        </table>
      </div>

      <div style="margin-top:1rem;display:flex;gap:8px;justify-content:flex-end;">
        <button class="btn-secondary" onclick="QCTools.closeModal()">Tutup</button>
      </div>`);
  }

  // ============================================================
  // MODAL: HISTORY PEMAKAIAN PER ALAT
  // ============================================================
  async function openToolHistoryModal(toolId) {
    const t = cachedTools.find(x => x.id === toolId);
    if (!t) return;

    LOAD(true);
    try {
      const { data: movs, error } = await sb.from('qc_tool_movements')
        .select('*')
        .eq('tool_id', toolId)
        .order('movement_date', { ascending: false })
        .limit(200);
      if (error) throw error;

      const totalIn = (movs || []).filter(m => m.movement_type === 'IN').reduce((s, m) => s + Number(m.quantity), 0);
      const totalOut = (movs || []).filter(m => m.movement_type === 'OUT').reduce((s, m) => s + Number(m.quantity), 0);
      const usedYear = cachedStats[t.id] || 0;

      const rows = (movs || []).map(m => {
        const isOut = m.movement_type === 'OUT';
        const color = isOut ? '#FCA5A5' : '#6EE7B7';
        const snCust = m.sn_customer_snapshot || m.sn_customer || null;
        const snProd = m.sn_produksi_snapshot || m.sn_produksi || null;
        return `<tr>
          <td style="font-size:0.72rem;">${fmtDT(m.movement_date)}</td>
          <td><span class="badge" style="background:${isOut ? 'rgba(239,68,68,0.15)' : 'rgba(16,185,129,0.15)'};color:${color};">${m.movement_type}</span></td>
          <td style="font-weight:700; color:${color}; text-align:right;">${isOut ? '-' : '+'}${m.quantity}</td>
          <td>${esc(m.used_by || '-')}</td>
          <td style="font-size:0.72rem;">${esc(m.purpose || '-')}</td>
          <td style="font-size:0.72rem;">${esc(m.reason || '-')}</td>
          <td style="font-size:0.7rem;">${esc(snCust || '-')}</td>
          <td style="font-size:0.7rem;">${esc(snProd || '-')}</td>
          <td style="font-size:0.7rem;">${esc(m.handled_by || '-')}</td>
        </tr>`;
      }).join('');

      openModal(`
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;">
          <h3 style="color:#8B5CF6;font-size:1.05rem;margin:0;">
            <i class="fas fa-history"></i> History Pemakaian — ${esc(t.tool_no)}
          </h3>
          <button onclick="QCTools.closeModal()" style="background:transparent;border:none;color:#94A3B8;font-size:1.5rem;cursor:pointer;">&times;</button>
        </div>

        <div style="background:rgba(30,58,138,0.2);border:1px solid #3B82F6;padding:0.8rem;border-radius:10px;margin-bottom:1rem;font-size:0.82rem;">
          <div><strong>${esc(t.nama_alat)}</strong> · ${esc(t.merk || '-')} · ${esc(t.tipe || '-')}</div>
          <div>Stok saat ini: <strong style="color:#FCD34D;">${t.jumlah} pcs</strong></div>
        </div>

        <div class="kpi-grid" style="grid-template-columns:repeat(auto-fit,minmax(120px,1fr)); margin-bottom:1rem;">
          <div class="kpi-card" style="padding:0.7rem;">
            <div class="kpi-title">Total IN</div>
            <div class="kpi-value" style="font-size:1.2rem; color:#6EE7B7;">${totalIn}</div>
          </div>
          <div class="kpi-card" style="padding:0.7rem;">
            <div class="kpi-title">Total OUT</div>
            <div class="kpi-value" style="font-size:1.2rem; color:#FCA5A5;">${totalOut}</div>
          </div>
          <div class="kpi-card" style="padding:0.7rem;">
            <div class="kpi-title">Pemakaian 1 thn</div>
            <div class="kpi-value" style="font-size:1.2rem; color:#FCD34D;">${usedYear}</div>
          </div>
        </div>

        <div style="overflow-x:auto; max-height:420px;">
          <table class="service-table" style="font-size:0.75rem;">
            <thead><tr>
              <th>Tanggal</th><th>Type</th><th style="text-align:right;">Qty</th>
              <th>Digunakan Oleh</th><th>Keperluan</th><th>Alasan</th>
              <th>SN Customer</th><th>SN Produksi</th><th>Handled By</th>
            </tr></thead>
            <tbody>${rows || '<tr><td colspan="9" class="text-center text-muted" style="padding:1rem;">Belum ada riwayat.</td></tr>'}</tbody>
          </table>
        </div>

        <div style="margin-top:1rem;display:flex;gap:8px;justify-content:flex-end;">
          <button class="btn-secondary" onclick="QCTools.closeModal()">Tutup</button>
        </div>`);
    } catch (e) {
      show('Gagal muat history: ' + e.message, 'error');
    } finally { LOAD(false); }
  }

  // ============================================================
  // PRINT LAPORAN
  // ============================================================
  function printToolsReport() {
    const jenis = toolsFilterJenis || 'ALL';
    const url = `laporan-tools.html?jenis=${encodeURIComponent(jenis)}`;
    const w = window.open(url, '_blank');
    if (!w) show('Popup diblokir — izinkan popup untuk cetak laporan.', 'warning');
  }

  // ============================================================
  // MODAL CONTAINER
  // ============================================================
  function openModal(innerHtml) {
    let el = document.getElementById('qcToolsModal');
    if (!el) {
      el = document.createElement('div');
      el.id = 'qcToolsModal';
      el.className = 'modal-bg';
      el.innerHTML = `<div class="modal-box wide" id="modalContainer" style="max-width:1100px;"></div>`;
      document.body.appendChild(el);
    }
    const c = document.getElementById('modalContainer');
    if (c) c.innerHTML = innerHtml;
    el.classList.add('show');
  }
  function closeModal() {
    const el = document.getElementById('qcToolsModal');
    if (el) el.classList.remove('show');
    usageCtx = null;
    usageRows = [];
  }

  // ============================================================
  // MODAL: INPUT MANUAL
  // ============================================================
  function openManualInput() {
    if (!guard('qc_tools')) return;
    openModal(`
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;">
        <h3 style="color:#6EE7B7;font-size:1.05rem;margin:0;">
          <i class="fas fa-plus"></i> Input Alat/Consumable Manual
        </h3>
        <button onclick="QCTools.closeModal()" style="background:transparent;border:none;color:#94A3B8;font-size:1.5rem;cursor:pointer;">&times;</button>
      </div>
      <div class="grid-pro">
        <div class="input-group"><label>Jenis</label>
          <select id="mi_jenis" onchange="QCTools.toggleCalibFields()">
            <option value="ALAT_UKUR">Alat Ukur</option>
            <option value="CONSUMABLE">Consumable</option>
          </select></div>
        <div class="input-group"><label>Nama Alat *</label><input id="mi_nama" /></div>
        <div class="input-group"><label>Merk</label><input id="mi_merk" /></div>
        <div class="input-group"><label>Tipe</label><input id="mi_tipe" /></div>
        <div class="input-group"><label>Jumlah *</label><input id="mi_jumlah" type="number" min="1" value="1" /></div>
        <div class="input-group"><label>Unit</label><input id="mi_unit" placeholder="IP/SP/ECG" /></div>
        <div class="input-group"><label>Tanggal Pembelian</label><input id="mi_purchase" type="date" value="${todayIso()}" /></div>
        <div class="input-group"><label>Expired Date</label><input id="mi_expired" type="date" /></div>
        <div class="input-group calib-only"><label>Tgl Kalibrasi Terakhir</label><input id="mi_last_cal" type="date" /></div>
        <div class="input-group calib-only"><label>Tgl Kalibrasi Berikut</label><input id="mi_next_cal" type="date" /></div>
        <div class="input-group calib-only"><label>Interval (bulan)</label><input id="mi_interval" type="number" placeholder="12" /></div>
      </div>
      <div style="margin-top:1rem;display:flex;gap:8px;justify-content:flex-end;">
        <button class="btn-secondary" onclick="QCTools.closeModal()">Batal</button>
        <button class="btn-success" onclick="QCTools.saveManualInput()"><i class="fas fa-save"></i> Simpan</button>
      </div>`);
    toggleCalibFields();
  }

  function toggleCalibFields() {
    const j = document.getElementById('mi_jenis')?.value;
    document.querySelectorAll('.calib-only').forEach(el => el.style.display = j === 'ALAT_UKUR' ? '' : 'none');
  }

  async function saveManualInput() {
    if (!guard('qc_tools')) return;
    if (savingFlag) return;
    const jenis = document.getElementById('mi_jenis').value;
    const nama = document.getElementById('mi_nama').value.trim();
    const jumlah = Number(document.getElementById('mi_jumlah').value);
    if (!nama || jumlah <= 0) return show('Nama & jumlah wajib.', 'error');

    savingFlag = true;
    LOAD(true);
    try {
      const { data: no, error: nErr } = await sb.rpc('next_tool_no', { p_jenis: jenis });
      if (nErr) throw new Error('Gagal generate tool_no: ' + nErr.message);

      const payload = {
        tool_no: no, jenis, nama_alat: nama,
        merk: document.getElementById('mi_merk').value || null,
        tipe: document.getElementById('mi_tipe').value || null,
        jumlah: 0,
        unit: document.getElementById('mi_unit').value || null,
        purchase_date: document.getElementById('mi_purchase').value || null,
        expired_date: document.getElementById('mi_expired').value || null,
        status: 'ACTIVE'
      };
      if (jenis === 'ALAT_UKUR') {
        payload.last_calibration_date = document.getElementById('mi_last_cal').value || null;
        payload.next_calibration_date = document.getElementById('mi_next_cal').value || null;
        const iv = Number(document.getElementById('mi_interval').value);
        payload.calibration_interval_months = iv > 0 ? iv : null;
      }

      const { data: tool, error: e1 } = await sb.from('qc_tools').insert([payload]).select().single();
      if (e1) {
        if (String(e1.message).includes('expired_date')) {
          throw new Error('Kolom expired_date belum ada di DB. Jalankan: ALTER TABLE qc_tools ADD COLUMN IF NOT EXISTS expired_date date;');
        }
        throw new Error('Insert tool gagal: ' + e1.message);
      }

      const u = window.currentUserRef || {};
      const { error: e2 } = await sb.rpc('apply_tool_movement', {
        p_tool_id: tool.id, p_movement_type: 'IN', p_quantity: jumlah,
        p_reason: 'Input manual', p_used_by: null, p_purpose: null,
        p_handled_by: u.username || 'QC', p_movement_date: new Date().toISOString(),
        p_qc_request_id: null, p_sn_customer: null, p_sn_produksi: null, p_product: null, p_notes: null
      });
      if (e2) throw new Error('Movement IN gagal: ' + e2.message);

      show(`Tersimpan: ${no}`, 'success');
      closeModal();
      loadTools();
    } catch (e) { show('Gagal: ' + e.message, 'error'); }
    finally {
      savingFlag = false;
      LOAD(false);
    }
  }

  // ============================================================
  // MODAL: INPUT DARI REQUEST RECEIVED — v2.0 (unified schema)
  // ============================================================
  async function openInputFromReq(reqId) {
    if (!guard('qc_tools')) return;
    LOAD(true);
    try {
      const { data: req, error } = await sb.from('purchase_requests')
        .select('*, items:purchase_request_items(*)')
        .eq('id', reqId).maybeSingle();
      if (error || !req) throw new Error('Request tidak ditemukan');

      const pending = (req.items || []).filter(i => !i.input_to_inventory_at);
      if (!pending.length) { show('Semua item sudah di-input ke inventory.', 'info'); return; }

      const jenis = req.jenis_request || 'ALAT_UKUR';
      const isAlat = jenis === 'ALAT_UKUR';

      const rows = pending.map(it => `
        <tr data-itemid="${it.id}">
          <td>${esc(it.item_name)}</td>
          <td>${esc(it.brand || '-')}</td>
          <td>${esc(it.model || '-')}</td>
          <td>${it.qty}</td>
          <td><input class="ip_qty" type="number" min="0" value="${it.qty}" style="width:80px;" /></td>
          <td><input class="ip_purchase" type="date" value="${todayIso()}" /></td>
          <td><input class="ip_expired" type="date" value="${isIsoDate(it.usage_estimate) ? it.usage_estimate : ''}" /></td>
          ${isAlat ? `<td><input class="ip_next" type="date" /></td>
                      <td><input class="ip_interval" type="number" placeholder="12" style="width:70px;" /></td>` : ''}
        </tr>`).join('');

      openModal(`
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;">
          <h3 style="color:#6EE7B7;font-size:1.05rem;margin:0;">
            <i class="fas fa-box"></i> Input ke Inventory — ${esc(req.request_no)}
          </h3>
          <button onclick="QCTools.closeModal()" style="background:transparent;border:none;color:#94A3B8;font-size:1.5rem;cursor:pointer;">&times;</button>
        </div>
        <div style="background:rgba(30,58,138,0.2);border:1px solid #3B82F6;padding:0.8rem;border-radius:10px;margin-bottom:1rem;font-size:0.82rem;">
          <div><strong>Jenis:</strong> ${esc(jenis)} · <strong>Priority:</strong> ${esc(req.priority || 'NORMAL')}</div>
          <div><strong>Requested By:</strong> ${esc(req.requester_name || '-')} · <strong>Tanggal:</strong> ${fmtDate(req.request_date)}</div>
        </div>
        <div style="overflow-x:auto;">
          <table class="service-table" style="font-size:0.78rem;">
            <thead><tr>
              <th>Nama</th><th>Merk</th><th>Tipe</th><th>Qty Req</th>
              <th>Qty Diterima</th><th>Tgl Beli</th><th>Expired</th>
              ${isAlat ? '<th>Kalibrasi Berikut</th><th>Interval</th>' : ''}
            </tr></thead><tbody>${rows}</tbody>
          </table>
        </div>
        <div style="margin-top:1rem;display:flex;gap:8px;justify-content:flex-end;">
          <button class="btn-secondary" onclick="QCTools.closeModal()">Batal</button>
          <button class="btn-success" onclick="QCTools.saveInputFromReq('${reqId}')">
            <i class="fas fa-save"></i> Simpan ke Inventory
          </button>
        </div>`);
    } catch (e) { show('Gagal: ' + e.message, 'error'); }
    finally { LOAD(false); }
  }

  async function saveInputFromReq(reqId) {
    if (!guard('qc_tools')) return;
    if (savingFlag) return;
    const rows = [...document.querySelectorAll('#qcToolsModal tbody tr[data-itemid]')];
    if (!rows.length) return;

    savingFlag = true;
    LOAD(true);
    try {
      const { data: req } = await sb.from('purchase_requests')
        .select('jenis_request,request_no').eq('id', reqId).maybeSingle();
      const jenis = req?.jenis_request || 'ALAT_UKUR';
      const reqNo = req?.request_no || reqId;
      const u = window.currentUserRef || {};

      for (const tr of rows) {
        const itemId = tr.dataset.itemid;
        const qty = Number(tr.querySelector('.ip_qty').value);
        if (!qty || qty <= 0) continue;
        const purchase = tr.querySelector('.ip_purchase').value || null;
        const expired = tr.querySelector('.ip_expired')?.value || null;
        const nextCal = tr.querySelector('.ip_next')?.value || null;
        const interval = Number(tr.querySelector('.ip_interval')?.value) || null;

        const { data: item } = await sb.from('purchase_request_items')
          .select('*').eq('id', itemId).maybeSingle();
        if (!item) continue;

        const { data: existing } = await sb.from('qc_tools')
          .select('id').eq('jenis', jenis).eq('status', 'ACTIVE')
          .eq('nama_alat', item.item_name)
          .eq('merk', item.brand || '')
          .eq('tipe', item.model || '')
          .maybeSingle();

        let toolId;
        if (existing) {
          toolId = existing.id;
          const patch = {
            purchase_date: purchase,
            expired_date: expired,
            updated_at: new Date().toISOString()
          };
          if (jenis === 'ALAT_UKUR' && nextCal) {
            patch.next_calibration_date = nextCal;
            if (interval) patch.calibration_interval_months = interval;
          }
          await sb.from('qc_tools').update(patch).eq('id', toolId);
        } else {
          const { data: no } = await sb.rpc('next_tool_no', { p_jenis: jenis });
          const newTool = {
            tool_no: no, jenis,
            nama_alat: item.item_name,
            merk: item.brand || null,
            tipe: item.model || null,
            jumlah: 0, unit: item.unit || null,
            purchase_date: purchase, expired_date: expired,
            status: 'ACTIVE',
            source_request_id: reqId, source_item_id: itemId
          };
          if (jenis === 'ALAT_UKUR' && nextCal) {
            newTool.next_calibration_date = nextCal;
            if (interval) newTool.calibration_interval_months = interval;
          }
          const { data: created, error: ce } = await sb.from('qc_tools').insert([newTool]).select().single();
          if (ce) throw new Error('Insert tool gagal: ' + ce.message);
          toolId = created.id;
        }

        await sb.rpc('apply_tool_movement', {
          p_tool_id: toolId, p_movement_type: 'IN', p_quantity: qty,
          p_reason: `Pembelian ${reqNo}`, p_used_by: null, p_purpose: null,
          p_handled_by: u.username || 'QC', p_movement_date: new Date().toISOString(),
          p_qc_request_id: null, p_sn_customer: null, p_sn_produksi: null, p_product: null, p_notes: null
        });

        await sb.from('purchase_request_items').update({
          received_qty: qty, input_to_inventory_at: new Date().toISOString()
        }).eq('id', itemId);
      }

      const { data: remaining } = await sb.from('purchase_request_items')
        .select('id').eq('request_id', reqId).is('input_to_inventory_at', null);

      if ((remaining || []).length === 0) {
        await sb.from('purchase_requests').update({
          status: 'RECEIVED',
          progress_label: 'Selesai — Sudah di Inventory',
          updated_at: new Date().toISOString()
        }).eq('id', reqId);
      }

      show('Input inventory berhasil.', 'success');
      closeModal();
      loadReqList();
      loadTools();
    } catch (e) { show('Gagal: ' + e.message, 'error'); }
    finally {
      savingFlag = false;
      LOAD(false);
    }
  }

  // ============================================================
  // MODAL: OUTPUT
  // ============================================================
  function openOutputFor(toolId) {
    const t = cachedTools.find(x => x.id === toolId);
    if (!t) return;
    openOutputModal(t);
  }

  function openOutputModal(tool) {
    if (!guard('qc_tools')) return;
    openModal(`
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;">
        <h3 style="color:#FCD34D;font-size:1.05rem;margin:0;">
          <i class="fas fa-minus"></i> Output — ${esc(tool.tool_no)}
        </h3>
        <button onclick="QCTools.closeModal()" style="background:transparent;border:none;color:#94A3B8;font-size:1.5rem;cursor:pointer;">&times;</button>
      </div>
      <div style="background:rgba(30,58,138,0.2);border:1px solid #3B82F6;padding:0.8rem;border-radius:10px;margin-bottom:1rem;font-size:0.82rem;">
        <div><strong>${esc(tool.nama_alat)}</strong> · ${esc(tool.merk || '-')} · ${esc(tool.tipe || '-')}</div>
        <div>Stok saat ini: <strong style="color:#FCD34D;">${tool.jumlah} pcs</strong></div>
      </div>
      <div class="grid-pro">
        <div class="input-group"><label>Jumlah Keluar *</label>
          <input id="out_qty" type="number" min="1" max="${tool.jumlah}" /></div>
        <div class="input-group"><label>Tanggal</label>
          <input id="out_date" type="date" value="${todayIso()}" /></div>
        <div class="input-group full-width"><label>Digunakan Oleh</label>
          <input id="out_usedby" placeholder="Nama operator" /></div>
        <div class="input-group full-width"><label>Keperluan / Tujuan</label>
          <input id="out_purpose" placeholder="mis. QC Infusion Pump REQ-..." /></div>
        <div class="input-group full-width"><label>Catatan</label>
          <textarea id="out_notes" rows="2"></textarea></div>
      </div>
      <div style="margin-top:1rem;display:flex;gap:8px;justify-content:flex-end;">
        <button class="btn-secondary" onclick="QCTools.closeModal()">Batal</button>
        <button class="btn-danger" onclick="QCTools.saveOutput('${tool.id}')"><i class="fas fa-save"></i> Simpan Output</button>
      </div>`);
  }

  async function saveOutput(toolId) {
    if (!guard('qc_tools')) return;
    if (savingFlag) return;
    const qty = Number(document.getElementById('out_qty').value);
    const date = document.getElementById('out_date').value;
    const usedBy = document.getElementById('out_usedby').value || null;
    const purpose = document.getElementById('out_purpose').value || null;
    const notes = document.getElementById('out_notes').value || null;
    if (!qty || qty <= 0) return show('Qty wajib > 0.', 'error');

    savingFlag = true;
    LOAD(true);
    try {
      const u = window.currentUserRef || {};
      const { data: newStock, error } = await sb.rpc('apply_tool_movement', {
        p_tool_id: toolId, p_movement_type: 'OUT', p_quantity: qty,
        p_reason: 'Pemakaian manual', p_used_by: usedBy, p_purpose: purpose,
        p_handled_by: u.username || 'QC',
        p_movement_date: date ? new Date(date).toISOString() : new Date().toISOString(),
        p_qc_request_id: null, p_sn_customer: null, p_sn_produksi: null, p_product: null, p_notes: notes
      });
      if (error) throw error;

      const warn = newStock < 5 ? ` ⚠️ Stok tersisa ${newStock} (<5).` : '';
      show(`Output tersimpan. Stok baru: ${newStock} pcs.${warn}`, newStock < 5 ? 'warning' : 'success');
      closeModal(); loadTools();
    } catch (e) { show('Gagal: ' + e.message, 'error'); }
    finally {
      savingFlag = false;
      LOAD(false);
    }
  }

  // ============================================================
  // MODAL: CONSUMABLE USAGE (dari QC Aktif)
  // ============================================================
  async function openConsumableUsageModal(qcRequestId) {
    if (!guard('qc_tools')) return;
    const req = (window.globalActiveQCData || []).find(r => r.id === qcRequestId);
    if (!req) { show('Request tidak ditemukan.', 'error'); return; }

    usageCtx = {
      qcRequestId,
      requestNo: req.request_no,
      product: req.product,
      sn_customer: req.sn_customer,
      sn_produksi: req.sn_produksi,
      existingMovs: []
    };
    usageRows = [{ toolId: '', qty: '', date: todayIso() }];

    LOAD(true);
    try {
      const hasConsumable = cachedTools.some(t => t.jenis === 'CONSUMABLE');
      if (!hasConsumable) {
        const { data } = await sb.from('qc_tools')
          .select('*').eq('status', 'ACTIVE').eq('jenis', 'CONSUMABLE');
        cachedTools = cachedTools.concat(data || []);
      }

      const consumableIds = cachedTools
        .filter(t => t.jenis === 'CONSUMABLE' && t.status === 'ACTIVE')
        .map(t => t.id);
      const needsStats = consumableIds.some(id => !(id in cachedStats));
      if (needsStats && consumableIds.length > 0) {
        const oneYearAgo = new Date(Date.now() - 365 * 864e5).toISOString();
        const { data: movs, error: statsErr } = await sb.from('qc_tool_movements')
          .select('tool_id, quantity')
          .eq('movement_type', 'OUT')
          .gte('movement_date', oneYearAgo)
          .in('tool_id', consumableIds);
        if (statsErr) {
          console.warn('[QCTools] Stats preload error:', statsErr.message);
        }
        (movs || []).forEach(m => {
          cachedStats[m.tool_id] = (cachedStats[m.tool_id] || 0) + Number(m.quantity);
        });
      }

      const { data: existingMovs } = await sb.from('qc_tool_movements')
        .select('*').eq('qc_request_id', qcRequestId).eq('movement_type', 'OUT')
        .order('movement_date', { ascending: false });
      usageCtx.existingMovs = existingMovs || [];

      renderUsageModal();
    } finally { LOAD(false); }
  }

  function computeInfoBoxesHtml() {
    const consumables = cachedTools.filter(t => t.jenis === 'CONSUMABLE' && t.status === 'ACTIVE');
    return usageRows.map(r => {
      const t = consumables.find(x => x.id === r.toolId);
      if (!t) return '';
      const usedYear = cachedStats[t.id] || 0;
      const sisa = Number(t.jumlah) - Number(r.qty || 0);
      const warnColor = sisa < 5 ? '#FCD34D' : '#6EE7B7';
      return `<div style="background:rgba(30,41,59,0.5);padding:8px 12px;border-radius:8px;font-size:0.78rem;border-left:3px solid #3B82F6;margin-top:6px;">
        <strong>${esc(t.nama_alat)} ${esc(t.merk || '')}</strong>
        — Stok ${t.jumlah} pcs · Pemakaian 1 thn <strong>${usedYear} pcs</strong>
        · Sisa setelah input: <strong style="color:${warnColor};">${sisa} pcs${sisa < 5 ? ' ⚠️ low' : ''}</strong>
      </div>`;
    }).join('');
  }

  function updateUsageInfoBoxes() {
    const el = document.getElementById('usageInfoBoxes');
    if (!el) return;
    el.innerHTML = computeInfoBoxesHtml();
  }

  function setUsageTool(i, v) {
    if (!usageRows[i]) return;
    usageRows[i].toolId = v;
    updateUsageInfoBoxes();
  }
  function setUsageQty(i, v) {
    if (!usageRows[i]) return;
    usageRows[i].qty = v;
    updateUsageInfoBoxes();
  }
  function setUsageDate(i, v) {
    if (!usageRows[i]) return;
    usageRows[i].date = v;
  }

  function renderUsageModal() {
    if (!usageCtx) return;
    const consumables = cachedTools.filter(t => t.jenis === 'CONSUMABLE' && t.status === 'ACTIVE');
    if (!consumables.length) {
      return show('Belum ada consumable di inventory. Tambah dulu di tab List Alat & Consumable.', 'warning');
    }

    const opts = consumables.map(t =>
      `<option value="${t.id}">${esc(t.nama_alat)} — ${esc(t.merk || '-')} / ${esc(t.tipe || '-')} (stok ${t.jumlah})</option>`
    ).join('');

    const rows = usageRows.map((r, i) => `
      <tr data-idx="${i}">
        <td><select class="u_tool" onchange="QCTools.setUsageTool(${i},this.value)" style="min-width:240px;">
          <option value="">-- Pilih --</option>${opts}
        </select></td>
        <td><input class="u_qty" type="number" min="1" value="${r.qty || ''}"
             oninput="QCTools.setUsageQty(${i},this.value)" style="width:80px;" /></td>
        <td><input class="u_date" type="date" value="${r.date || todayIso()}"
             oninput="QCTools.setUsageDate(${i},this.value)" /></td>
        <td style="font-size:0.75rem;">${esc(usageCtx.requestNo)}</td>
        <td style="text-align:center;">
          <button class="btn-danger" onclick="QCTools.removeUsageRow(${i})"
                  style="padding:5px 9px;min-height:30px;"><i class="fas fa-times"></i></button>
        </td>
      </tr>`).join('');

    const infoBoxes = computeInfoBoxesHtml();

    const existingMovs = usageCtx.existingMovs || [];
    let existingHtml = '';
    if (existingMovs.length) {
      const existingRows = existingMovs.map(m => {
        const tool = consumables.find(t => t.id === m.tool_id);
        const name = tool ? `${tool.nama_alat} ${tool.merk || ''}` : m.tool_id;
        return `<tr>
          <td style="font-size:0.72rem;">${fmtDate(m.movement_date)}</td>
          <td>${esc(name)}</td>
          <td style="text-align:right;color:#FCA5A5;font-weight:700;">${m.quantity}</td>
          <td style="font-size:0.72rem;">${esc(m.used_by || '-')}</td>
          <td style="font-size:0.72rem;">${esc(m.handled_by || '-')}</td>
        </tr>`;
      }).join('');
      existingHtml = `
        <div style="margin-top:1rem;padding:0.8rem;background:rgba(139,92,246,0.08);border:1px solid rgba(139,92,246,0.3);border-radius:10px;">
          <div style="font-weight:700;font-size:0.85rem;color:#C4B5FD;margin-bottom:6px;">
            <i class="fas fa-history"></i> Riwayat Pemakaian untuk QC ini (${existingMovs.length} entri)
          </div>
          <table class="service-table" style="font-size:0.75rem;">
            <thead><tr>
              <th>Tanggal</th><th>Consumable</th><th style="text-align:right;">Qty</th>
              <th>Digunakan Oleh</th><th>Handled By</th>
            </tr></thead>
            <tbody>${existingRows}</tbody>
          </table>
        </div>`;
    }

    openModal(`
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;">
        <h3 style="color:#8B5CF6;font-size:1.05rem;margin:0;">
          <i class="fas fa-pills"></i> Pemakaian Consumable
        </h3>
        <button onclick="QCTools.closeModal()" style="background:transparent;border:none;color:#94A3B8;font-size:1.5rem;cursor:pointer;">&times;</button>
      </div>
      <div style="background:rgba(30,58,138,0.25);border:1px solid #3B82F6;padding:0.8rem;border-radius:10px;margin-bottom:1rem;font-size:0.8rem;">
        <div><strong>${esc(usageCtx.requestNo)}</strong> · ${esc(usageCtx.product || '-')}</div>
        <div>SN Customer: <span style="color:#FCD34D;">${esc(usageCtx.sn_customer || '-')}</span>
             · SN Produksi: <span style="color:#6EE7B7;">${esc(usageCtx.sn_produksi || '-')}</span></div>
      </div>
      <div style="overflow-x:auto;">
        <table class="service-table" style="font-size:0.78rem;">
          <thead><tr><th>Consumable</th><th>Qty</th><th>Tgl Pakai</th><th>Request QC</th><th>×</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <button class="btn-secondary" style="margin-top:0.75rem;" onclick="QCTools.addUsageRow()">
        <i class="fas fa-plus"></i> Tambah Baris
      </button>
      <div id="usageInfoBoxes" style="margin-top:1rem;">${infoBoxes}</div>
      ${existingHtml}
      <div style="margin-top:1rem;display:flex;gap:8px;justify-content:flex-end;">
        <button class="btn-secondary" onclick="QCTools.closeModal()">Batal</button>
        <button class="btn-success" onclick="QCTools.saveConsumableUsage()">
          <i class="fas fa-save"></i> Simpan Pemakaian
        </button>
      </div>`);

    document.querySelectorAll('#qcToolsModal tr[data-idx]').forEach((tr, i) => {
      const sel = tr.querySelector('.u_tool');
      if (sel && usageRows[i]?.toolId) sel.value = usageRows[i].toolId;
    });
  }

  function addUsageRow() {
    usageRows.push({ toolId: '', qty: '', date: todayIso() });
    renderUsageModal();
  }
  function removeUsageRow(i) {
    usageRows.splice(i, 1);
    renderUsageModal();
  }

  async function saveConsumableUsage() {
    if (!guard('qc_tools')) return;
    if (savingFlag) return;
    if (!usageCtx) return;
    const valid = usageRows.filter(r => r.toolId && Number(r.qty) > 0);
    if (!valid.length) return show('Minimal 1 baris valid.', 'error');

    savingFlag = true;
    LOAD(true);
    try {
      const u = window.currentUserRef || {};
      for (const r of valid) {
        const { error } = await sb.rpc('apply_tool_movement', {
          p_tool_id: r.toolId, p_movement_type: 'OUT', p_quantity: Number(r.qty),
          p_reason: `Pemakaian QC ${usageCtx.requestNo}`,
          p_used_by: u.full_name || u.username || 'QC',
          p_purpose: `QC ${usageCtx.product || ''}`,
          p_handled_by: u.username || 'QC',
          p_movement_date: r.date ? new Date(r.date).toISOString() : new Date().toISOString(),
          p_qc_request_id: usageCtx.qcRequestId,
          p_sn_customer: usageCtx.sn_customer,
          p_sn_produksi: usageCtx.sn_produksi,
          p_product: usageCtx.product,
          p_notes: null
        });
        if (error) throw error;
      }
      show('Pemakaian consumable tersimpan.', 'success');
      closeModal();
      if (window.loadActiveQC) window.loadActiveQC();
      loadTools();
    } catch (e) { show('Gagal: ' + e.message, 'error'); }
    finally {
      savingFlag = false;
      LOAD(false);
    }
  }

  // ============================================================
  // PRINT REQUEST — v2.0 (field standar baru)
  // ============================================================
  function printReq(reqId) {
    const r = cachedReqList.find(x => x.id === reqId);
    if (!r) return;
    const items = r.items || [];
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(r.request_no)}</title>
      <style>
        body{font-family:Arial,sans-serif;padding:20px;font-size:11px;}
        h1{font-size:16px;margin:0 0 4px;} table{width:100%;border-collapse:collapse;margin-top:12px;}
        th,td{border:1px solid #333;padding:6px;font-size:9px;vertical-align:top;}
        th{background:#e5e7eb;} .hdr{text-align:center;margin-bottom:10px;}
        .info{margin-top:8px;font-size:11px;}
      </style></head><body>
      <div class="hdr"><h1>NAB ERP — REQUEST PEMBELIAN (QC)</h1>
        <div style="font-size:12px;font-weight:bold;">${esc(r.request_no)}</div>
      </div>
      <div class="info">
        <div><strong>Tanggal:</strong> ${fmtDT(r.request_date)} · <strong>Jenis:</strong> ${esc(r.jenis_request || '-')}</div>
        <div><strong>Priority:</strong> ${esc(r.priority || 'NORMAL')} · <strong>Requested By:</strong> ${esc(r.requester_name || '-')}</div>
        <div><strong>Status:</strong> ${esc(r.status)}${r.po_number ? ' · PO: ' + esc(r.po_number) : ''}</div>
      </div>
      <table><thead><tr>
        <th>#</th><th>PO Type</th><th>Manufacture</th><th>Negara</th>
        <th>Nama Alat</th><th>Merk</th><th>Tipe</th><th>Ukuran</th><th>Spesifikasi</th>
        <th>Qty</th><th>Unit</th><th>Est. Harga</th><th>Link Vendor</th><th>Contact</th>
        <th>Keperluan</th><th>Keterangan</th><th>Est. Pemakaian</th>
      </tr></thead><tbody>
        ${items.map((it, i) => `<tr>
          <td>${i + 1}</td>
          <td>${esc(it.po_type || 'LOKAL')}</td>
          <td>${esc(it.manufacture || '')}</td>
          <td>${esc(it.country || '')}</td>
          <td>${esc(it.item_name)}</td>
          <td>${esc(it.brand || '')}</td>
          <td>${esc(it.model || '')}</td>
          <td>${esc(it.size || '')}</td>
          <td>${esc(it.specification || '')}</td>
          <td>${it.qty}</td>
          <td>${esc(it.unit || '')}</td>
          <td>${fmtRp(it.estimated_price)}</td>
          <td>${esc(it.link_vendor || '')}</td>
          <td>${esc(it.vendor_contact || '')}</td>
          <td>${esc(it.purpose || '')}</td>
          <td>${esc(it.notes || '')}</td>
          <td>${fmtMaybeDate(it.usage_estimate)}</td>
        </tr>`).join('')}
      </tbody></table>
      <div style="margin-top:30px;display:flex;justify-content:space-between;">
        <div style="text-align:center;"><div>Requested by QC</div><div style="height:50px;"></div><div>( ${esc(r.requester_name || '')} )</div></div>
        <div style="text-align:center;"><div>Approved Purchasing</div><div style="height:50px;"></div><div>( _____________ )</div></div>
        <div style="text-align:center;"><div>Approved Owner</div><div style="height:50px;"></div><div>( _____________ )</div></div>
        <div style="text-align:center;"><div>Approved Finance</div><div style="height:50px;"></div><div>( _____________ )</div></div>
      </div></body></html>`;
    const w = window.open('', '_blank');
    if (!w) return show('Popup diblokir.', 'warning');
    w.document.write(html); w.document.close(); w.print();
  }

  // ============================================================
  // REALTIME — v2.0 (subscribe ke purchase_requests)
  // ============================================================
  function subscribeRealtime() {
    try {
      sb.channel('qc-tools-realtime')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'purchase_requests' }, p => {
          if (p.eventType === 'INSERT' && p.new?.source_division === 'QC') {
            show(`📩 Request baru: ${p.new?.request_no || '-'}`, 'info');
          }
          if (document.getElementById('tabPembelian')?.classList.contains('active-panel')) loadReqList();
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'qc_tools' }, () => {
          if (document.getElementById('tabTools')?.classList.contains('active-panel')) loadTools();
        })
        .subscribe(s => console.log('[QCTools Realtime]', s));
    } catch (e) { console.warn('[QCTools] Realtime error:', e.message); }
  }

  // ============================================================
  // EXPORT
  // ============================================================
  window.QCTools = {
    renderRequestTab, renderToolsTab,
    addReqItemRow, removeReqItemRow, saveReqDraft, submitReq, resetReqForm,
    cancelReq, printReq, showPRProgress,
    loadTools, loadReqList, setToolsFilter,
    openManualInput, saveManualInput, toggleCalibFields,
    openInputFromReq, saveInputFromReq,
    openOutputFor, saveOutput,
    openTotalStockModal, openToolHistoryModal, printToolsReport,
    openConsumableUsageModal,
    setUsageTool, setUsageQty, setUsageDate,
    setUsageRow: (i, f, v) => {
      if (f === 'toolId') setUsageTool(i, v);
      else if (f === 'qty') setUsageQty(i, v);
      else if (f === 'date') setUsageDate(i, v);
      else if (usageRows[i]) { usageRows[i][f] = v; }
    },
    addUsageRow, removeUsageRow, saveConsumableUsage,
    closeModal
  };

  console.log('[QCTools] qc-request-tools.js v2.0 loaded — unified schema ready');

  document.addEventListener('DOMContentLoaded', () => setTimeout(() => subscribeRealtime(), 1000));
})();