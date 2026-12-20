(function () {
  let queueRole = '';
  let currentFir = null;
  const queueRecords = new Map();
  const FIR_SIGNER_NAMES = {
    qc_staff: 'Ummi Hanniq',
    manager_qc: 'Fery B Mulyono',
    pjt: 'Devrat Rizkiawan Wicaksono'
  };

  function userCanApprove() {
    const level = typeof userAccessLevel === 'undefined' ? 'NONE' : userAccessLevel;
    return level !== 'NONE' && level !== 'READ';
  }

  function currentSigner() {
    if (queueRole === 'manager_qc') return FIR_SIGNER_NAMES.manager_qc;
    if (queueRole === 'pjt') return FIR_SIGNER_NAMES.pjt;
    const session = typeof currentSession === 'undefined' ? {} : currentSession;
    return FIR_SIGNER_NAMES.qc_staff || session.full_name || session.username || '';
  }

  function approvalMessage(text, type) {
    if (typeof showMessage === 'function') showMessage(escape(text), type || 'success');
    else window.alert(text);
  }

  function escape(value) {
    return typeof escapeHtml === 'function'
      ? escapeHtml(value == null ? '' : String(value))
      : String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
          '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        })[ch]);
  }

  function approvalRoleConfig(role) {
    if (role === 'manager_qc') {
      return { status: 'PENDING_MANAGER_QC', label: 'Manager QC', title: 'Approval Manager QC' };
    }
    if (role === 'pjt') {
      return { status: 'PENDING_PJT', label: 'PJT', title: 'Approval Final PJT' };
    }
    return { status: 'APPROVED', label: 'Production', title: 'Sinkronisasi Production' };
  }

  function formatStageDuration(stage) {
    const elapsedMs = Number.isFinite(Number(stage.elapsed_ms))
      ? Number(stage.elapsed_ms)
      : Number(stage.duration_minutes || 0) * 60000;
    const totalSeconds = Math.floor(Math.max(0, elapsedMs) / 1000);
    const hours = String(Math.floor(totalSeconds / 3600)).padStart(2, '0');
    const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0');
    const seconds = String(totalSeconds % 60).padStart(2, '0');
    return `${hours}:${minutes}:${seconds}`;
  }

  function getStageReviewData(stageData) {
    const stages = stageData && stageData.stages ? stageData.stages : {};
    return Object.keys(stages).map(stageNumber => ({
      tahap: stageNumber,
      operator: stages[stageNumber].operator || '-',
      durasi: formatStageDuration(stages[stageNumber]),
      status: stages[stageNumber].completed ? 'SELESAI' : 'BELUM SELESAI'
    }));
  }

  async function loadQueue(role) {
    queueRole = role;
    const container = document.getElementById('qcApprovalQueue');
    if (!container) return;
    container.innerHTML = '<div style="padding:1rem;color:#94A3B8;">Memuat FIR untuk approval...</div>';
    try {
      const { data, error } = await sb.from('production_fir')
        .select('fir_id, fir_number, sn_id, sn_produksi, sn_customer, req_id, qc_request_id, product_name, model, test_date, conclusion, fail_reason, notes, test_instruments, env_conditions, electrical_safety, function_checks, performance_tests, occlusion_test, stage_data, is_all_pass, prepared_by, checked_by, approved_by, approval_status, manager_qc_approved_by, manager_qc_approved_at, manager_qc_signature, pjt_approved_by, pjt_approved_at, pjt_signature, production_synced_at')
        .in('approval_status',
          role === 'manager_qc' ? ['PENDING_MANAGER_QC']
          : role === 'pjt' ? ['PENDING_PJT']
          : ['APPROVED'])
        .eq('is_active', true)
        .order('submitted_at', { ascending: true });
      if (error) throw error;

      queueRecords.clear();
      const rows = (data || []).filter(row =>
        role !== 'production' || row.approval_status !== 'APPROVED' || !row.production_synced_at
      );
      rows.forEach(row => queueRecords.set(String(row.fir_id), row));
      if (!rows.length) {
        container.innerHTML = `<div style="padding:1.5rem;text-align:center;color:#94A3B8;">Tidak ada FIR yang menunggu ${
          role === 'manager_qc' ? 'approval Manager QC'
          : role === 'pjt' ? 'approval final PJT'
          : 'sinkronisasi Production'
        }.</div>`;
        return;
      }

      container.innerHTML = `<table class="service-table">
        <thead><tr><th>FIR</th><th>SN Produksi</th><th>Produk / Model</th><th>Kesimpulan</th><th>Status Approval</th><th>Aksi</th></tr></thead>
        <tbody>${rows.map(row => {
          const isSyncOnly = role === 'production' && row.approval_status === 'APPROVED';
          const action = !userCanApprove()
            ? '<span style="color:#64748B;">Read-only</span>'
            : isSyncOnly
              ? `<button class="btn-warning" onclick="qcApprovalSyncApprovedFir('${escape(row.fir_id)}')"><i class="fas fa-sync"></i> Coba sinkronkan ke Production</button>`
              : `<div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <button class="btn-secondary" onclick="qcApprovalOpenFirReview('${escape(row.fir_id)}')"><i class="fas fa-file-alt"></i> Buka FIR</button>
                  <button class="btn-success" onclick="qcApprovalOpenSignature('${role}','${escape(row.fir_id)}')"><i class="fas fa-check"></i> Setujui</button>
                </div>`;
          return `<tr>
            <td><strong style="color:#FCD34D;">${escape(row.fir_number || '-')}</strong><br><small>${escape(row.test_date || '-')}</small></td>
            <td><strong style="color:#6EE7B7;">${escape(row.sn_produksi || '-')}</strong><br><small>${escape(row.sn_customer || '-')}</small></td>
            <td>${escape(row.product_name || '-')}<br><small style="color:#94A3B8;">${escape(row.model || '-')}</small></td>
            <td>${escape(row.conclusion || '-')}</td>
            <td>${escape(row.approval_status || '-')}</td>
            <td>${action}</td>
          </tr>`;
        }).join('')}</tbody></table>`;
    } catch (error) {
      console.error('[QC Approval] Gagal memuat antrean:', error);
      container.innerHTML = `<div style="padding:1rem;color:#FCA5A5;">Gagal memuat antrean approval: ${escape(error.message)}<br><small>Pastikan migrasi qc_fir_approval.sql telah dijalankan.</small></div>`;
    }
  }

  function ensureModal() {
    let modal = document.getElementById('qcApprovalSignatureModal');
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = 'qcApprovalSignatureModal';
    modal.style.cssText = 'display:none;position:fixed;inset:0;background:rgba(0,0,0,.82);z-index:100000;align-items:center;justify-content:center;padding:1rem;';
    modal.innerHTML = `<div style="width:650px;max-width:100%;max-height:95vh;overflow:auto;background:#0F172A;border:1px solid #3B82F6;border-radius:16px;padding:1.25rem;">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:1rem;">
        <h3 id="qcApprovalModalTitle" style="color:#A5F3FC;font-size:1rem;margin:0;">Review FIR</h3>
        <button type="button" onclick="qcApprovalCloseSignature()" style="background:none;border:0;color:#94A3B8;font-size:1.5rem;cursor:pointer;">&times;</button>
      </div>
      <div id="qcApprovalFirSummary" style="margin-bottom:1rem;padding:1rem;border:1px solid #334155;border-radius:10px;color:#CBD5E1;font-size:.82rem;line-height:1.7;"></div>
      <button type="button" class="btn-secondary" onclick="qcApprovalOpenFirReview()" style="width:100%;margin-bottom:1rem;">
        <i class="fas fa-file-alt"></i> Lihat FIR Utuh untuk Pemeriksaan
      </button>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:.75rem;flex-wrap:wrap;">
        <button type="button" class="btn-warning" onclick="qcApprovalCloseSignature()">Batal</button>
        <button type="button" class="btn-success" onclick="qcApprovalSubmitSignature()"><i class="fas fa-check"></i> Setujui FIR</button>
      </div>
    </div>`;
    document.body.appendChild(modal);
    return modal;
  }

  function normalizeReviewRows(value) {
    if (!value) return [];
    return Array.isArray(value) ? value : [value];
  }

  function reviewKeyLabel(key) {
    return escape(String(key || '-')
      .replace(/_/g, ' ')
      .replace(/\b\w/g, letter => letter.toUpperCase()));
  }

  function reviewObjectTable(title, value) {
    if (!value || (Array.isArray(value) && value.length === 0) ||
        (typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 0)) {
      return `<section class="review-section"><h3>${escape(title)}</h3><div class="empty">Tidak ada data.</div></section>`;
    }

    const rows = normalizeReviewRows(value);
    const keys = [...new Set(rows.flatMap(row =>
      row && typeof row === 'object' ? Object.keys(row) : []
    ))];

    if (keys.length === 0) {
      const entries = typeof value === 'object' && !Array.isArray(value)
        ? Object.entries(value)
        : [['Hasil', value]];
      return `<section class="review-section"><h3>${escape(title)}</h3><table><tbody>${entries.map(([key, val]) =>
        `<tr><th>${reviewKeyLabel(key)}</th><td>${escape(val == null || val === '' ? '-' : typeof val === 'object' ? JSON.stringify(val) : String(val))}</td></tr>`
      ).join('')}</tbody></table></section>`;
    }

    return `<section class="review-section"><h3>${escape(title)}</h3><table><thead><tr>${keys.map(key =>
      `<th>${reviewKeyLabel(key)}</th>`
    ).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${keys.map(key => {
      const val = row && typeof row === 'object' ? row[key] : row;
      return `<td>${escape(val == null || val === '' ? '-' : typeof val === 'object' ? JSON.stringify(val) : String(val))}</td>`;
    }).join('')}</tr>`).join('')}</tbody></table></section>`;
  }

  function buildFullFirReviewHtml(fir) {
    const escapeText = value => escape(value == null || value === '' ? '-' : String(value));
    const valueText = value => escape(value == null || value === '' ? '-' : String(value));
    const multiline = value => valueText(value).replace(/\r?\n/g, '<br>');
    const testDate = fir.test_date
      ? new Date(fir.test_date).toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' })
      : '-';

    const instruments = Array.isArray(fir.test_instruments) ? fir.test_instruments : [];
    const instrumentRows = instruments.map((row, index) => `
      <tr>
        <td class="c">${escape(row.no || index + 1)}</td>
        <td>${escapeText(row.nama || row.name || row.NAMA || '')}</td>
        <td class="c">${escapeText(row.sn || row.SN || row.serial_number || '')}</td>
      </tr>`).join('') || '<tr><td colspan="3" class="c">-</td></tr>';

    const env = fir.env_conditions || {};
    const environmentalRows = `
      <tr><td class="c">1</td><td>Suhu</td><td class="c">${escapeText(env.suhu_awal || env.SUHU_AWAL)}</td><td class="c">${escapeText(env.suhu_akhir || env.SUHU_AKHIR)}</td></tr>
      <tr><td class="c">2</td><td>Kelembapan</td><td class="c">${escapeText(env.hum_awal || env.HUM_AWAL || env.kelembapan_awal)}</td><td class="c">${escapeText(env.hum_akhir || env.HUM_AKHIR || env.kelembapan_akhir)}</td></tr>`;

    const electricalRows = (Array.isArray(fir.electrical_safety) ? fir.electrical_safety : []).map((row, index) => `
      <tr>
        <td class="c">${escape(row.no || index + 1)}</td>
        <td>${escapeText(row.parameter || row.PARAMETER)}</td>
        <td class="c">${escapeText(row.spesifikasi || row.SPESIFIKASI)}</td>
        <td class="c">${escapeText(row.hasil || row.HASIL)}</td>
      </tr>`).join('') || '<tr><td colspan="4" class="c">Belum ada data</td></tr>';

    const functionRows = (Array.isArray(fir.function_checks) ? fir.function_checks : []).map((row, index) => `
      <tr>
        <td class="c">${escape(row.no || index + 1)}</td>
        <td>${escapeText(row.parameter || row.PARAMETER)}</td>
        <td>${escapeText(row.spesifikasi || row.SPESIFIKASI)}</td>
        <td class="c">${escapeText(row.hasil || row.HASIL)}</td>
      </tr>`).join('') || '<tr><td colspan="4" class="c">Belum ada data</td></tr>';

    const performance = fir.performance_tests && typeof fir.performance_tests === 'object'
      ? fir.performance_tests
      : {};
    const performanceItems = Array.isArray(performance.items)
      ? performance.items
      : (Array.isArray(fir.performance_tests) ? fir.performance_tests : []);
    const performanceRows = performanceItems.map((item, index) => {
      const cells = item.cells || item.CELLS || {};
      return `<tr>
        <td class="c">${escape(item.no || index + 1)}</td>
        <td>${escapeText(cells.test_name || item.test_name)}</td>
        <td>${multiline(cells.parameter || item.parameter)}</td>
        <td class="c">${multiline(cells.hasil || item.hasil)}</td>
        <td>${multiline(cells.parameter_2 || item.parameter_2)}</td>
        <td class="c">${multiline(cells.hasil_2 || item.hasil_2)}</td>
        <td class="c">${escapeText(cells.keterangan || item.keterangan || 'Lulus')}</td>
      </tr>`;
    }).join('') || '<tr><td colspan="7" class="c">-</td></tr>';

    const conclusion = String(fir.conclusion || '').toUpperCase();
    const isLaik = conclusion.includes('LAIK PAKAI') && !conclusion.includes('TIDAK');
    const isTidakLaik = conclusion.includes('TIDAK LAIK');
    const notes = String(fir.notes || '').split('\n').map(line => line.trim()).filter(Boolean);
    const notesHtml = notes.length
      ? `<ol>${notes.map(line => `<li>${escape(line)}</li>`).join('')}</ol>`
      : '<span>-</span>';

    const preparedName = fir.prepared_by || FIR_SIGNER_NAMES.qc_staff;
    const managerName = fir.manager_qc_approved_by || '';
    const pjtName = fir.pjt_approved_by || '';

    return `
      <!DOCTYPE html>
      <html lang="id">
      <head>
        <meta charset="UTF-8">
        <title>FIR ${escape(fir.fir_number || '-')}</title>
        <style>
          * { box-sizing:border-box; }
          @page { size:A4 portrait; margin:8mm 10mm; }
          body { margin:0; background:#fff; color:#000; font-family:Arial,Helvetica,sans-serif; font-size:8pt; line-height:1.25; }
          .page { width:190mm; min-height:277mm; margin:0 auto; padding:0 2mm; background:#fff; }
          .header { display:flex; align-items:center; gap:8pt; border-bottom:1pt solid #000; margin-bottom:5pt; padding-bottom:3pt; }
          .header h1 { flex:1; margin:0; font-size:10pt; text-align:left; }
          .header img { height:42pt; width:auto; object-fit:contain; }
          .meta { width:100%; border-collapse:collapse; margin-bottom:6pt; }
          .meta td { border:0; padding:1.5pt 2pt; vertical-align:top; }
          .meta .label { width:75pt; font-weight:bold; text-transform:uppercase; }
          .meta .sep { width:6pt; }
          table.data { width:100%; border-collapse:collapse; table-layout:fixed; margin-bottom:5pt; }
          table.data th, table.data td { border:.5pt solid #000; padding:2pt 3pt; vertical-align:middle; }
          table.data th { background:#e8e8e8; text-align:center; font-weight:bold; }
          table.data th.section { background:#d0d0d0; text-align:left; font-size:8.5pt; text-transform:uppercase; }
          table.data tbody tr { break-inside:avoid; }
          .c { text-align:center; }
          .no { width:25pt; }
          .env { width:100pt; }
          .spec { width:130pt; }
          .result { width:100pt; }
          .performance-name { width:105pt; }
          .performance-param { width:145pt; }
          .performance-result { width:85pt; }
          .performance-note { width:70pt; }
          .conclusion { border:.5pt solid #000; padding:4pt 6pt; margin:6pt 0; }
          .conclusion strong { display:inline-block; min-width:60pt; }
          .conclusion ol { margin:2pt 0 0 14pt; padding:0; }
          .selected { font-weight:bold; text-decoration:underline; }
          .strike { color:#888; text-decoration:line-through; }
          .signature-grid { display:grid; grid-template-columns:repeat(3,1fr); gap:18pt; margin-top:12pt; }
          .signature-box { min-height:70pt; text-align:center; }
          .signature { display:block; width:130px; max-height:42px; object-fit:contain; margin:8px auto 2px; }
          .signature-name { border-top:.5pt solid #000; padding-top:2pt; min-height:12pt; }
          .signature-role { font-weight:bold; margin-top:2pt; }
          .footer { display:flex; justify-content:space-between; margin-top:8pt; color:#334155; font-size:7pt; }
          .page-break { page-break-before:always; break-before:page; }
          @media(max-width:900px){ .page{width:100%;min-height:0}.performance-param{width:110pt}.performance-result{width:65pt}}
          @media print { body{background:#fff}.page{width:100%;min-height:277mm}}
        </style>
      </head>
      <body>
        <main class="page">
          <div class="header">
            <h1>INTERNAL QC TEST CERTIFICATE &amp; INTERNAL CALIBRATION VERIFICATION REPORT</h1>
            <img src="logo-nab.png" alt="NAB" onerror="this.style.display='none'">
          </div>
          <table class="meta">
            <tr><td class="label">Nama Produk</td><td class="sep">:</td><td>${escapeText(fir.product_name)}</td><td class="label">Model</td><td class="sep">:</td><td>${escapeText(fir.model)}</td></tr>
            <tr><td class="label">SN Produksi</td><td class="sep">:</td><td><strong>${escapeText(fir.sn_produksi)}</strong></td><td class="label">Tanggal Uji</td><td class="sep">:</td><td>${escape(testDate)}</td></tr>
            <tr><td class="label">SN Customer</td><td class="sep">:</td><td><strong>${escapeText(fir.sn_customer)}</strong></td><td></td><td></td><td></td></tr>
          </table>

          <table class="data">
            <thead><tr><th colspan="3" class="section">ALAT UJI</th></tr><tr><th class="no">NO</th><th>NAMA ALAT UJI</th><th style="width:150pt">SN ALAT UJI</th></tr></thead>
            <tbody>${instrumentRows}</tbody>
          </table>

          <table class="data">
            <thead><tr><th colspan="4" class="section">KONDISI LINGKUNGAN UJI</th></tr><tr><th class="no">NO</th><th>PARAMETER</th><th class="env">AWAL</th><th class="env">AKHIR</th></tr></thead>
            <tbody>${environmentalRows}</tbody>
          </table>

          <table class="data">
            <thead><tr><th colspan="4" class="section">KESELAMATAN LISTRIK UNIT</th></tr><tr><th class="no">NO</th><th>PARAMETER</th><th class="spec">SPESIFIKASI</th><th class="result">HASIL UJI</th></tr></thead>
            <tbody>${electricalRows}</tbody>
          </table>
          <div class="footer"><span>NAB/QCT/FR/FIR.01</span><span>1/3</span></div>
        </main>

        <main class="page page-break">
          <div class="header">
            <h1>INTERNAL QC TEST CERTIFICATE &amp; INTERNAL CALIBRATION VERIFICATION REPORT</h1>
            <img src="logo-nab.png" alt="NAB" onerror="this.style.display='none'">
          </div>
          <table class="meta">
            <tr><td class="label">Nama Produk</td><td class="sep">:</td><td>${escapeText(fir.product_name)}</td><td class="label">Model</td><td class="sep">:</td><td>${escapeText(fir.model)}</td></tr>
            <tr><td class="label">SN Produksi</td><td class="sep">:</td><td><strong>${escapeText(fir.sn_produksi)}</strong></td><td class="label">Tanggal Uji</td><td class="sep">:</td><td>${escape(testDate)}</td></tr>
            <tr><td class="label">SN Customer</td><td class="sep">:</td><td><strong>${escapeText(fir.sn_customer)}</strong></td><td></td><td></td><td></td></tr>
          </table>

          <table class="data">
            <thead><tr><th colspan="4" class="section">PEMERIKSAAN FUNGSI / FISIK UNIT</th></tr><tr><th class="no">NO</th><th>PARAMETER</th><th>SPESIFIKASI</th><th class="result">HASIL PEMERIKSAAN</th></tr></thead>
            <tbody>${functionRows}</tbody>
          </table>

          <table class="data">
            <thead><tr><th colspan="7" class="section">KINERJA UNIT</th></tr><tr><th class="no">NO</th><th class="performance-name">UJI KINERJA UNIT</th><th class="performance-param">PARAMETER</th><th class="performance-result">HASIL UJI</th><th class="performance-param">PARAMETER</th><th class="performance-result">HASIL UJI</th><th class="performance-note">KETERANGAN</th></tr></thead>
            <tbody>${performanceRows}</tbody>
          </table>
          <div class="footer"><span>NAB/QCT/FR/FIR.01</span><span>2/3</span></div>
        </main>

        <main class="page page-break">
          <div class="header">
            <h1>INTERNAL QC TEST CERTIFICATE &amp; INTERNAL CALIBRATION VERIFICATION REPORT</h1>
            <img src="logo-nab.png" alt="NAB" onerror="this.style.display='none'">
          </div>
          <table class="meta">
            <tr><td class="label">Nama Produk</td><td class="sep">:</td><td>${escapeText(fir.product_name)}</td><td class="label">Model</td><td class="sep">:</td><td>${escapeText(fir.model)}</td></tr>
            <tr><td class="label">SN Produksi</td><td class="sep">:</td><td><strong>${escapeText(fir.sn_produksi)}</strong></td><td class="label">Tanggal Uji</td><td class="sep">:</td><td>${escape(testDate)}</td></tr>
            <tr><td class="label">SN Customer</td><td class="sep">:</td><td><strong>${escapeText(fir.sn_customer)}</strong></td><td></td><td></td><td></td></tr>
          </table>
          <h3 style="margin:12pt 0 3pt;font-size:9pt">KESIMPULAN &amp; CATATAN</h3>
          <div class="conclusion">
            <div><strong>1. Kesimpulan :</strong><span class="${isTidakLaik ? 'selected' : 'strike'}">UNIT DINYATAKAN TIDAK LAIK PAKAI</span> / <span class="${isLaik ? 'selected' : 'strike'}">UNIT DINYATAKAN LAIK PAKAI</span></div>
            <div style="margin-top:4pt"><strong>2. Saran :</strong> ${escape(fir.fail_reason || '-')}</div>
            <div style="margin-top:4pt"><strong>3. Catatan :</strong></div>
            ${notesHtml}
          </div>
          <div class="signature-grid">
            <div class="signature-box">
              <div>Diperiksa Oleh</div>
              ${preparedName ? '' : ''}
              <div style="height:42pt"></div>
              <div class="signature-name">${escape(preparedName || '-')}</div>
              <div class="signature-role">QC Staff</div>
            </div>
            <div class="signature-box">
              <div>Diperiksa Oleh</div>
              <div style="height:42pt"></div>
              <div class="signature-name">${escape(managerName || '-')}</div>
              <div class="signature-role">Manager QC</div>
            </div>
            <div class="signature-box">
              <div>Disetujui Oleh</div>
              <div style="height:42pt"></div>
              <div class="signature-name">${escape(pjtName || '-')}</div>
              <div class="signature-role">PJT</div>
            </div>
          </div>
          <div class="footer"><span>NAB/QCT/FR/FIR.01</span><span>3/3</span></div>
        </main>
      </body>
      </html>`;
  }

  function ensureReviewModal() {
    let modal = document.getElementById('qcApprovalFirReviewModal');
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = 'qcApprovalFirReviewModal';
    modal.style.cssText = 'display:none;position:fixed;inset:0;background:rgba(15,23,42,.92);z-index:100005;padding:1rem;';
    modal.innerHTML = `<div style="width:min(1180px,100%);height:calc(100vh - 2rem);margin:auto;background:#fff;border-radius:12px;overflow:hidden;display:flex;flex-direction:column;">
      <div style="height:54px;flex:none;display:flex;align-items:center;justify-content:space-between;padding:0 14px;background:#0F172A;border-bottom:1px solid #334155;">
        <strong id="qcApprovalFirReviewTitle" style="color:#E2E8F0;">FIR Utuh</strong>
        <div style="display:flex;gap:8px;">
          <button type="button" id="qcApprovalFirReviewPrint" class="btn-secondary"><i class="fas fa-print"></i> Cetak</button>
          <button type="button" onclick="qcApprovalCloseFirReview()" style="width:38px;height:38px;border:0;border-radius:8px;background:#334155;color:#fff;font-size:20px;cursor:pointer;">&times;</button>
        </div>
      </div>
      <iframe id="qcApprovalFirReviewFrame" title="FIR Utuh" style="width:100%;flex:1;border:0;background:#fff;"></iframe>
    </div>`;
    document.body.appendChild(modal);
    return modal;
  }

  function openFirReview(firId) {
    const fir = firId ? queueRecords.get(String(firId)) : currentFir;
    if (!fir) {
      approvalMessage('Data FIR tidak ditemukan. Refresh antrean approval.', 'error');
      return;
    }
    const html = buildFullFirReviewHtml(fir);
    const modal = ensureReviewModal();
    document.getElementById('qcApprovalFirReviewTitle').textContent =
      `FIR Utuh · ${fir.fir_number || '-'} · ${fir.product_name || '-'}`;
    const frame = document.getElementById('qcApprovalFirReviewFrame');
    frame.srcdoc = html;
    document.getElementById('qcApprovalFirReviewPrint').onclick = () => {
      const printWindow = window.open('', '_blank');
      if (!printWindow) return;
      printWindow.document.open();
      printWindow.document.write(html);
      printWindow.document.close();
      printWindow.onload = () => printWindow.print();
    };
    modal.style.display = 'block';
  }

  function closeFirReview() {
    const modal = document.getElementById('qcApprovalFirReviewModal');
    if (modal) modal.style.display = 'none';
  }

  function openSignature(role, firId) {
    const fir = queueRecords.get(String(firId));
    if (!fir) {
      approvalMessage('Data FIR tidak ditemukan. Refresh antrean approval.', 'error');
      return;
    }
    if (!userCanApprove()) {
      approvalMessage('Akun ini tidak memiliki akses untuk menyetujui QC.', 'error');
      return;
    }
    currentFir = fir;
    queueRole = role;
    const config = approvalRoleConfig(role);
    ensureModal();
    document.getElementById('qcApprovalModalTitle').textContent = config.title;
    document.getElementById('qcApprovalFirSummary').innerHTML =
      `<strong>FIR:</strong> ${escape(fir.fir_number || '-')}<br>` +
      `<strong>SN Produksi:</strong> ${escape(fir.sn_produksi || '-')}<br>` +
      `<strong>Produk:</strong> ${escape(fir.product_name || '-')} (${escape(fir.model || '-')})<br>` +
      `<strong>Kesimpulan:</strong> ${escape(fir.conclusion || '-')}<br>` +
      `<strong>Disusun oleh:</strong> ${escape(fir.prepared_by || '-')} · <strong>Diperiksa oleh:</strong> ${escape(fir.checked_by || '-')}`;
    const modal = document.getElementById('qcApprovalSignatureModal');
    modal.style.display = 'flex';
  }

  function closeSignature() {
    const modal = document.getElementById('qcApprovalSignatureModal');
    if (modal) modal.style.display = 'none';
    currentFir = null;
  }

  async function syncApprovedFirRecord(fir) {
    if (fir.qc_request_id) {
      const { error } = await sb.from('qc_requests').update({
        status: fir.is_all_pass ? 'pass' : 'fail',
        qc_end_at: new Date().toISOString(),
        latest_fir_id: fir.fir_id
      }).eq('id', fir.qc_request_id);
      if (error) throw error;
    }
    if (fir.sn_id) {
      const { error } = await sb.from('production_serial_number').update({
        calibration_status: fir.is_all_pass ? 'PASSED' : 'REJECTED',
        current_stage: fir.is_all_pass ? 'Calibration Passed / Finished Goods' : 'REJECTED_TO_SERVICE',
        updated_date: new Date().toISOString()
      }).eq('sn_id', fir.sn_id);
      if (error) throw error;
    }
    if (fir.is_all_pass === true) {
      if (!fir.sn_id) throw new Error('FIR lulus tidak memiliki SN unit; Finish Good tidak dapat dibuat.');
      const { data: existing, error: existingError } = await sb.from('production_finish_good')
        .select('finish_good_id')
        .eq('sn_id', String(fir.sn_id))
        .maybeSingle();
      if (existingError) throw existingError;
      if (!existing) {
        const requestInfo = typeof productionRequests !== 'undefined' && Array.isArray(productionRequests)
          ? productionRequests.find(request =>
              String(request.REQ_ID || '').trim() === String(fir.req_id || '').trim())
          : null;
        const { error } = await sb.from('production_finish_good').insert([{
          req_id: fir.req_id || null,
          sn_id: String(fir.sn_id),
          sn_produksi: fir.sn_produksi || null,
          sn_customer: fir.sn_customer || null,
          product_name: fir.product_name || 'FINISH GOOD',
          model: fir.model || '-',
          manufacturer_name: requestInfo ? (requestInfo.MANUFACTURER_NAME || 'NAB') : 'NAB',
          qc_fir_id: fir.fir_id,
          qc_confirmed_by: fir.pjt_approved_by || 'PJT',
          qc_confirmed_at: fir.pjt_approved_at || new Date().toISOString(),
          status: 'READY',
          location: 'Gudang Produksi',
          notes: `Lolos QC — ${fir.conclusion || 'LAIK PAKAI'} (FIR ${fir.fir_number || '-'})`
        }]);
        if (error) throw error;
      }
    }
    const { error: syncError } = await sb.from('production_fir')
      .update({ production_synced_at: new Date().toISOString() })
      .eq('fir_id', fir.fir_id)
      .eq('approval_status', 'APPROVED');
    if (syncError) throw syncError;
  }

  async function syncApprovedFir(firId) {
    const fir = queueRecords.get(String(firId));
    if (!fir || fir.approval_status !== 'APPROVED') {
      approvalMessage('FIR belum berstatus APPROVED.', 'error');
      return;
    }
    try {
      await syncApprovedFirRecord(fir);
      approvalMessage(fir.is_all_pass
        ? 'FIR final tersinkron; unit tercatat sebagai Finish Good READY di Production.'
        : 'Hasil FIR final tersinkron ke Production.', 'success');
      await loadQueue('production');
      if (typeof loadProductionQcTab === 'function') await loadProductionQcTab();
    } catch (error) {
      console.error('[QC Approval] Gagal mengembalikan hasil FIR ke Production:', error);
      approvalMessage(`FIR sudah disetujui, tetapi sinkronisasi ke Production/Finish Good gagal: ${error.message}. Refresh antrean lalu coba lagi.`, 'error');
      await loadQueue('production');
    }
  }

  async function viewSignature(firId, role) {
    const fields = role === 'manager_qc'
      ? 'manager_qc_approved_by, manager_qc_approved_at'
      : role === 'pjt'
        ? 'pjt_approved_by, pjt_approved_at'
        : 'production_approved_by, production_approved_at, production_signature';
    try {
      const { data, error } = await sb.from('production_fir')
        .select(fields)
        .eq('fir_id', firId)
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('Data persetujuan tidak ditemukan.');

      let modal = document.getElementById('qcApprovalSignatureView');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'qcApprovalSignatureView';
        modal.style.cssText = 'display:none;position:fixed;inset:0;background:rgba(0,0,0,.82);z-index:100001;align-items:center;justify-content:center;padding:1rem;';
        document.body.appendChild(modal);
      }
      const signer = role === 'manager_qc'
        ? data.manager_qc_approved_by
        : role === 'pjt'
          ? data.pjt_approved_by
          : data.production_approved_by;
      const signedAt = role === 'manager_qc'
        ? data.manager_qc_approved_at
        : role === 'pjt'
          ? data.pjt_approved_at
          : data.production_approved_at;
      const signatureRoleLabel = role === 'manager_qc' ? 'Manager QC' : role === 'pjt' ? 'PJT' : 'Production';
      modal.innerHTML = `<div style="width:560px;max-width:100%;background:#0F172A;border:1px solid #3B82F6;border-radius:16px;padding:1.25rem;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;">
          <strong style="color:#A5F3FC;">Persetujuan ${signatureRoleLabel}</strong>
          <button type="button" onclick="qcApprovalCloseSignatureView()" style="background:none;border:0;color:#94A3B8;font-size:1.5rem;cursor:pointer;">&times;</button>
        </div>
        <div style="color:#CBD5E1;font-size:.85rem;">${escape(signer || '-')} · ${escape(signedAt ? new Date(signedAt).toLocaleString('id-ID') : '-')}</div>
        <div style="margin-top:.75rem;color:#6EE7B7;font-weight:700;">✓ FIR sudah disetujui</div>
      </div>`;
      modal.style.display = 'flex';
    } catch (error) {
      console.error('[QC Approval] Gagal memuat persetujuan:', error);
      approvalMessage(`Gagal memuat persetujuan: ${error.message}`, 'error');
    }
  }

  function closeSignatureView() {
    const modal = document.getElementById('qcApprovalSignatureView');
    if (modal) modal.style.display = 'none';
  }

  async function submitSignature() {
    if (!currentFir) {
      approvalMessage('FIR belum dipilih untuk disetujui.', 'error');
      return;
    }
    const signer = currentSigner();
    if (!signer) {
      approvalMessage('Nama akun tidak tersedia; silakan login ulang.', 'error');
      return;
    }
    const config = approvalRoleConfig(queueRole);
    const now = new Date().toISOString();
    const update = queueRole === 'manager_qc'
      ? {
          approval_status: 'PENDING_PJT',
          manager_qc_approved_by: signer,
          manager_qc_approved_at: now,
          updated_at: now
        }
      : {
          approval_status: 'APPROVED',
          pjt_approved_by: signer,
          pjt_approved_at: now,
          updated_at: now
        };
    if (!window.confirm(`Setujui FIR ${currentFir.fir_number || ''} sebagai ${config.label}?`)) return;
    const approvedFirId = currentFir.fir_id;
    try {
      const approvedFir = {
        ...currentFir,
        approval_status: queueRole === 'manager_qc' ? 'PENDING_PJT' : 'APPROVED',
        ...(queueRole === 'pjt' ? { pjt_approved_by: signer, pjt_approved_at: now } : {})
      };
      const { data, error } = await sb.from('production_fir')
        .update(update)
        .eq('fir_id', approvedFirId)
        .eq('approval_status', config.status)
        .select('fir_id')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('Status FIR telah berubah atau sudah diproses oleh pengguna lain. Refresh antrean.');
      closeSignature();
      if (queueRole === 'pjt') {
        try {
          await syncApprovedFirRecord(approvedFir);
          approvalMessage(approvedFir.is_all_pass
            ? 'FIR disetujui final oleh PJT dan unit otomatis dikembalikan ke Production sebagai Finish Good READY.'
            : 'FIR disetujui final oleh PJT dan hasilnya dikembalikan ke Production.', 'success');
        } catch (syncError) {
          console.error('[QC Approval] Approval PJT tersimpan, tetapi sinkronisasi Production gagal:', syncError);
          approvalMessage(`Approval PJT tersimpan, tetapi sinkronisasi ke Production/Finish Good gagal: ${syncError.message}. Production dapat mencoba ulang dari antrean FIR Final → Finish Good.`, 'error');
        }
      } else {
        approvalMessage('FIR disetujui Manager QC dan diteruskan ke antrean PJT.', 'success');
      }
      await loadQueue(queueRole);
    } catch (error) {
      console.error('[QC Approval] Gagal menyimpan tanda tangan:', error);
      approvalMessage(`Gagal menyimpan approval: ${error.message}`, 'error');
    }
  }

  window.loadPjtQcApprovalQueue = () => loadQueue('pjt');
  window.loadManagerQcApprovalQueue = () => loadQueue('manager_qc');
  window.loadProductionQcApprovalQueue = () => loadQueue('production');
  window.qcApprovalOpenSignature = openSignature;
  window.qcApprovalCloseSignature = closeSignature;
  window.qcApprovalSubmitSignature = submitSignature;
  window.qcApprovalSyncApprovedFir = syncApprovedFir;
  window.qcApprovalViewSignature = viewSignature;
  window.qcApprovalCloseSignatureView = closeSignatureView;
  window.qcApprovalOpenFirReview = openFirReview;
  window.qcApprovalCloseFirReview = closeFirReview;
})();
