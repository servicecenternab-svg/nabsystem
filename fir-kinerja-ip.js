// ================================================================
// FIR KINERJA — INFUSION PUMP
// Layout Kinerja Unit: tabel Volumetric (VTBI/Rate) + Occlusion Test
//
// Changelog:
//   [IP-1] Kinerja Unit — tambah tombol "Tambah Baris Kinerja Unit"
//   [IP-2] Kinerja Unit — tambah tombol hapus (trash) per baris
//   [IP-3] Occlusion Test — tambah tombol "Tambah Baris Occlusion"
//   [IP-4] Occlusion Test — tambah tombol hapus (trash) per baris
//   [IP-5] Semua input pakai handler global window.firOnPerfItemChange
//          & window.firOnOcclusionChange (konsisten antar produk)
//   [IP-6] [V92] Tambah `aliases` — daftarkan nama alternatif:
//          IP, INFUSION, INFUSION PUMP S500
//          Agar FIR.find() deterministik dapat match walau product_name
//          di DB bervariasi (mis. "IP", "INFUSION", singkatan lain).
// ================================================================
console.log('%c[FIR KINERJA] Infusion Pump handler loaded', 'background:#0EA5E9; color:#fff; padding:2px 6px; border-radius:3px;');

(function () {

  const RESULT_OPTIONS = [
    { value: '', label: '-- Pilih --' },
    { value: 'Lulus', label: 'Lulus' },
    { value: 'Gagal', label: 'Gagal' }
  ];

  const inputStyle = 'width:100%; padding:6px 10px; font-size:0.8rem; background:#020617; border:1px solid #1E293B; border-radius:6px; color:#F1F5F9;';

  // ==============================================================
  // FORM: Kinerja Unit (Volumetric)
  // [IP-1] tombol Tambah Baris
  // [IP-2] tombol hapus per baris
  // ==============================================================
  function renderKinerjaTable(data) {
    const pd = data.PERFORMANCE_DATA || { items: [] };
    const items = pd.items || [];
    const isView = (typeof currentFirMode !== 'undefined' && currentFirMode === 'VIEW');

    const rowsHtml = items.map((it, idx) => {
      // Support both top-level (merk/vtbi/rate) & nested (cells.merk) formats
      const cells = it.cells || {};
      const merk  = it.merk  || cells.merk  || '';
      const vtbi  = it.vtbi  || cells.vtbi  || '';
      const rate  = it.rate  || cells.rate  || '100';

      return `
      <tr>
        <td style="text-align:center;">${it.no || (idx + 1)}</td>
        <td><input type="text" value="${escapeHtml(merk)}" placeholder="Merk IV Set..."
              oninput="window.firOnPerfItemChange(${idx}, 'merk', this.value)"
              style="${inputStyle}" /></td>
        <td><input type="text" value="${escapeHtml(vtbi)}" placeholder="10"
              oninput="window.firOnPerfItemChange(${idx}, 'vtbi', this.value)"
              style="${inputStyle}" /></td>
        <td><input type="text" value="${escapeHtml(rate)}" placeholder="100"
              oninput="window.firOnPerfItemChange(${idx}, 'rate', this.value)"
              style="${inputStyle}" /></td>
        <td><input type="text" value="${escapeHtml(it.hasil_ukur || '')}" placeholder="Hasil..."
              oninput="window.firOnPerfItemChange(${idx}, 'hasil_ukur', this.value)"
              style="${inputStyle}" /></td>
        <td style="text-align:center; color:#FCD34D;">± 5%</td>
        <td>
          <select onchange="window.firOnPerfItemChange(${idx}, 'hasil_pengujian', this.value)"
            style="${inputStyle}">
            ${RESULT_OPTIONS.map(o => `<option value="${escapeHtml(o.value)}" ${String(o.value) === String(it.hasil_pengujian || 'Lulus') ? 'selected' : ''}>${escapeHtml(o.label)}</option>`).join('')}
          </select>
        </td>
        <td style="text-align:center;">
          ${isView ? '' : `<button class="btn-danger" style="padding:3px 8px; font-size:0.7rem;" onclick="firRemoveIpKinerjaRow(${idx})" title="Hapus baris"><i class="fas fa-trash"></i></button>`}
        </td>
      </tr>
    `}).join('');

    return `
      <div class="table-scroll-wrap">
        <table class="service-table" style="width:100%; min-width:940px;">
          <thead>
            <tr>
              <th style="width:40px;">NO</th>
              <th>MERK IV SET</th>
              <th style="width:100px;">VTBI (mL)</th>
              <th style="width:110px;">Rate (mL/h)</th>
              <th style="width:140px;">Hasil Ukur VTBI (mL)</th>
              <th style="width:110px;">Toleransi ± 5%</th>
              <th style="width:130px;">Hasil Pengujian</th>
              <th style="width:50px;">—</th>
            </tr>
          </thead>
          <tbody>${rowsHtml || '<tr><td colspan="8" class="c" style="color:#64748B;">Belum ada baris. Klik "Tambah Baris".</td></tr>'}</tbody>
        </table>
      </div>
      ${isView ? '' : `
        <div style="margin-top:8px;">
          <button class="btn-success" style="padding:5px 12px; font-size:0.78rem;" onclick="firAddIpKinerjaRow()">
            <i class="fas fa-plus"></i> Tambah Baris Kinerja Unit
          </button>
        </div>`}
    `;
  }

  // ==============================================================
  // FORM: Occlusion Test
  // [IP-3] tombol Tambah Baris
  // [IP-4] tombol hapus per baris
  // ==============================================================
  function renderOcclusionTable(data) {
    const rows = data.OCCLUSION_TEST || [];
    if (!rows.length) {
      data.OCCLUSION_TEST = [{ no:5, parameter:'Occlusion Test', spesifikasi:'< 20 Psi', hasil:'', hasil_pengujian:'Lulus' }];
    }
    const list = data.OCCLUSION_TEST;
    const isView = (typeof currentFirMode !== 'undefined' && currentFirMode === 'VIEW');

    const rowsHtml = list.map((r, i) => `
      <tr>
        <td style="text-align:center;">${r.no || (i + 1)}</td>
        <td><input type="text" value="${escapeHtml(r.parameter || 'Occlusion Test')}"
              oninput="window.firOnOcclusionChange(${i}, 'parameter', this.value)"
              style="${inputStyle}" /></td>
        <td><input type="text" value="${escapeHtml(r.spesifikasi || '< 20 Psi')}"
              oninput="window.firOnOcclusionChange(${i}, 'spesifikasi', this.value)"
              style="${inputStyle} color:#FCD34D;" /></td>
        <td><input type="text" value="${escapeHtml(r.hasil || '')}" placeholder="Hasil pengukuran..."
              oninput="window.firOnOcclusionChange(${i}, 'hasil', this.value)"
              style="${inputStyle}" /></td>
        <td>
          <select onchange="window.firOnOcclusionChange(${i}, 'hasil_pengujian', this.value)"
            style="${inputStyle}">
            ${RESULT_OPTIONS.map(o => `<option value="${escapeHtml(o.value)}" ${String(o.value) === String(r.hasil_pengujian || 'Lulus') ? 'selected' : ''}>${escapeHtml(o.label)}</option>`).join('')}
          </select>
        </td>
        <td style="text-align:center;">
          ${isView ? '' : `<button class="btn-danger" style="padding:3px 8px; font-size:0.7rem;" onclick="firRemoveIpOcclusionRow(${i})" title="Hapus baris"><i class="fas fa-trash"></i></button>`}
        </td>
      </tr>
    `).join('');

    return `
      <div class="table-scroll-wrap">
        <table class="service-table" style="width:100%; min-width:820px;">
          <thead>
            <tr>
              <th style="width:40px;">NO</th>
              <th>UJI KINERJA</th>
              <th style="width:160px;">SPESIFIKASI</th>
              <th style="width:200px;">HASIL PENGUKURAN</th>
              <th style="width:160px;">HASIL PENGUJIAN</th>
              <th style="width:50px;">—</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
      ${isView ? '' : `
        <div style="margin-top:8px;">
          <button class="btn-success" style="padding:5px 12px; font-size:0.78rem;" onclick="firAddIpOcclusionRow()">
            <i class="fas fa-plus"></i> Tambah Baris Occlusion
          </button>
        </div>`}
    `;
  }

  // ==============================================================
  // PRINT: Kinerja Unit (Volumetric + Occlusion)
  // ==============================================================
  function printKinerjaTable(f) {
    const perf = f.PERFORMANCE_DATA || f.PERFORMANCE_TESTS || f.performance_data || {};
    const items = perf.items || perf.ITEMS || [];
    let rowsHtml = '';
    items.forEach((it, idx) => {
      const cells = it.cells || {};
      const merk  = it.merk || cells.merk || '';
      const vtbi  = it.vtbi || cells.vtbi || '';
      const rate  = it.rate || cells.rate || '100';
      const hasil = it.hasil_ukur || '';
      const res   = it.hasil_pengujian || 'Lulus';
      rowsHtml += `<tr>
        <td class="c w35">${it.no || (idx + 1)}</td>
        <td class="c">${escapeHtml(merk)}</td>
        <td class="c w70">${escapeHtml(vtbi)}</td>
        <td class="c w70">${escapeHtml(rate)}</td>
        <td class="c w110">${escapeHtml(hasil)}</td>
        <td class="c w90">± 5%</td>
        <td class="c w90">${escapeHtml(res)}</td>
      </tr>`;
    });

    const occlList = f.OCCLUSION_TEST || f.occlusion_test || [];
    const occl = occlList[0] || { parameter:'Occlusion Test', spesifikasi:'< 20 Psi', hasil:'', hasil_pengujian:'Lulus' };

    return `
      <table class="data-table">
        <thead>
          <tr><th colspan="7" class="section-row">KINERJA UNIT</th></tr>
          <tr>
            <th class="w35">NO</th>
            <th>MERK IV SET</th>
            <th class="w70">VTBI (mL)</th>
            <th class="w70">Rate (mL/h)</th>
            <th class="w110">Hasil Ukur VTBI (mL)</th>
            <th class="w90">Toleransi ± 5%</th>
            <th class="w90">Hasil Pengujian</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml || '<tr><td colspan="7" class="c">-</td></tr>'}
          <tr style="background:#f9f9f9; font-weight:bold;">
            <td class="c">5</td>
            <td><strong>Uji Kinerja:</strong> ${escapeHtml(occl.parameter || 'Occlusion Test')}</td>
            <td><strong>Spesifikasi:</strong> ${escapeHtml(occl.spesifikasi || '< 20 Psi')}</td>
            <td colspan="2"><strong>Hasil Pengukuran:</strong> ${escapeHtml(occl.hasil || '-')}</td>
            <td colspan="2" class="c"><strong>Hasil Pengujian:</strong> ${escapeHtml(occl.hasil_pengujian || 'Lulus')}</td>
          </tr>
        </tbody>
      </table>`;
  }

  // ============================================================
  // REGISTER HANDLER
  // [IP-6] aliases — untuk deterministic matching di FIR.find()
  // ============================================================
  window.FIR.register('INFUSION PUMP', {
    key: 'INFUSION PUMP',
    aliases: ['IP', 'INFUSION', 'INFUSION PUMP S500', 'IP S500', 'SP S500'],
    models: ['IP S500', 'SP S500'],

    renderKinerjaForm(data, mode, sectionNum) {
      let html = '';
      let n = sectionNum;

      // Section 6 — Kinerja Unit
      if (data.PERFORMANCE_DATA && (data.PERFORMANCE_DATA.items || []).length === 0) {
        // Fallback default items kalau kosong
        data.PERFORMANCE_DATA.items = [
          { no:1, merk:'', vtbi:'10',  rate:'100', hasil_ukur:'', toleransi:'5', hasil_pengujian:'Lulus' },
          { no:2, merk:'', vtbi:'50',  rate:'100', hasil_ukur:'', toleransi:'5', hasil_pengujian:'Lulus' },
          { no:3, merk:'', vtbi:'100', rate:'100', hasil_ukur:'', toleransi:'5', hasil_pengujian:'Lulus' },
          { no:4, merk:'', vtbi:'150', rate:'100', hasil_ukur:'', toleransi:'5', hasil_pengujian:'Lulus' }
        ];
      }
      html += firSection('Kinerja Unit', renderKinerjaTable(data), n++);

      // Section 7 — Occlusion Test
      html += firSection('Occlusion Test', renderOcclusionTable(data), n++);

      return { html, nextNum: n };
    },

    printDocument(f, template) {
      const h = window.FIR.printHelpers;

      const page1 = h.wrapPage(
        h.alatUji(f) +
        h.kondisi(f) +
        h.electrical(f, template) +
        h.functionUnit(f, 0, 10)
      );

      const page2 = h.wrapPage(
        h.functionUnit(f, 10) +
        printKinerjaTable(f) +
        h.conclusion(f, template) +
        h.ttd(f, template)
      );

      const printHeaderFooter = `
        @page {
          size: A4 portrait;
          margin: 8mm 10mm 16mm;
          @bottom-left {
            content: "NAB/QCT/FR/FIR.01";
            font: 7pt Arial, Helvetica, sans-serif;
          }
          @bottom-right {
            content: counter(page) "/" counter(pages);
            font: 7pt Arial, Helvetica, sans-serif;
          }
        }
        .fir-print-shell {
          width: 100%;
          border-collapse: collapse;
        }
        .fir-print-shell thead {
          display: table-header-group;
        }
        .fir-print-shell td {
          padding: 0;
          border: 0;
          vertical-align: top;
        }
        .fir-print-shell tbody tr {
          page-break-inside: auto;
          break-inside: auto;
        }`;

      return h.wrapDoc(
        `FIR — ${f.FIR_NUMBER || f.fir_number || ''}`,
        `<table class="fir-print-shell">
          <thead><tr><td>${h.header(f)}</td></tr></thead>
          <tbody><tr><td>${page1}${page2}</td></tr></tbody>
        </table>`,
        printHeaderFooter
      );
    }
  });

})();

// ================================================================
// EVENT HANDLERS KHUSUS IP (perf + occlusion)
// ================================================================
window.firOnPerfItemChange = function (idx, key, val) {
  if (!currentFirData || !currentFirData.PERFORMANCE_DATA || !currentFirData.PERFORMANCE_DATA.items[idx]) return;
  const item = currentFirData.PERFORMANCE_DATA.items[idx];
  // Simpan merk/vtbi/rate di top-level (bukan di cells) agar konsisten
  // dengan printKinerjaTable() IP yang baca it.merk / it.vtbi / it.rate.
  item[key] = val;
  // Sinkronkan ke cells juga (untuk kompatibilitas data lama)
  if (key === 'merk' || key === 'vtbi' || key === 'rate') {
    if (!item.cells) item.cells = {};
    item.cells[key] = val;
  }
};

window.firOnOcclusionChange = function (idx, key, val) {
  if (!currentFirData || !currentFirData.OCCLUSION_TEST[idx]) return;
  currentFirData.OCCLUSION_TEST[idx][key] = val;
};

// ================================================================
// [IP-1] Tambah baris Kinerja Unit
// ================================================================
window.firAddIpKinerjaRow = function () {
  if (!currentFirData.PERFORMANCE_DATA) currentFirData.PERFORMANCE_DATA = { layout: 'simple', columns: [], items: [] };
  if (!Array.isArray(currentFirData.PERFORMANCE_DATA.items)) currentFirData.PERFORMANCE_DATA.items = [];

  const idx = currentFirData.PERFORMANCE_DATA.items.length;
  currentFirData.PERFORMANCE_DATA.items.push({
    no: idx + 1,
    merk: '',
    vtbi: '',
    rate: '100',
    hasil_ukur: '',
    toleransi: '5',
    hasil_pengujian: 'Lulus'
  });

  renderFirModal({ SN_PRODUKSI: currentFirData.SN_PRODUKSI });
};

// ================================================================
// [IP-2] Hapus baris Kinerja Unit
// ================================================================
window.firRemoveIpKinerjaRow = function (idx) {
  if (!currentFirData.PERFORMANCE_DATA || !Array.isArray(currentFirData.PERFORMANCE_DATA.items)) return;
  if (!confirm('Hapus baris ini?')) return;

  currentFirData.PERFORMANCE_DATA.items.splice(idx, 1);
  currentFirData.PERFORMANCE_DATA.items.forEach((r, i) => { r.no = i + 1; });

  renderFirModal({ SN_PRODUKSI: currentFirData.SN_PRODUKSI });
};

// ================================================================
// [IP-3] Tambah baris Occlusion Test
// ================================================================
window.firAddIpOcclusionRow = function () {
  if (!currentFirData.OCCLUSION_TEST || !Array.isArray(currentFirData.OCCLUSION_TEST)) {
    currentFirData.OCCLUSION_TEST = [];
  }

  const idx = currentFirData.OCCLUSION_TEST.length;
  currentFirData.OCCLUSION_TEST.push({
    no: idx + 5,
    parameter: 'Occlusion Test',
    spesifikasi: '< 20 Psi',
    hasil: '',
    hasil_pengujian: 'Lulus'
  });

  renderFirModal({ SN_PRODUKSI: currentFirData.SN_PRODUKSI });
};

// ================================================================
// [IP-4] Hapus baris Occlusion Test
// ================================================================
window.firRemoveIpOcclusionRow = function (idx) {
  if (!currentFirData.OCCLUSION_TEST || !Array.isArray(currentFirData.OCCLUSION_TEST)) return;
  if (!confirm('Hapus baris ini?')) return;

  currentFirData.OCCLUSION_TEST.splice(idx, 1);
  // Re-number mulai dari 5 (mengikuti konvensi IP: row occlusion = no.5)
  currentFirData.OCCLUSION_TEST.forEach((r, i) => { r.no = i + 5; });

  renderFirModal({ SN_PRODUKSI: currentFirData.SN_PRODUKSI });
};