// ================================================================
// FIR KINERJA — SMW SYRINGE PUMP (CATTLEYA SP S300)
// Layout Kinerja Unit: 2 tabel terpisah (Volumetric + Occlusion)
//
// Changelog:
//   [SP-1] Kinerja Volumetric — tambah tombol "Tambah Baris Volumetric"
//   [SP-2] Kinerja Volumetric — tambah tombol hapus (trash) per baris
//   [SP-3] Occlusion Test     — tambah tombol "Tambah Baris Occlusion"
//   [SP-4] Occlusion Test     — tambah tombol hapus (trash) per baris
//   [SP-5] Occlusion Test     — parameter & spesifikasi jadi input (editable)
//   [SP-6] Guard isView — tombol tambah/hapus disembunyikan saat VIEW
//   [SP-7] DEFAULT_SP_FUNCTION_ITEMS (15 item) sebagai fallback saat
//          master_fir_template tidak menyediakan function_unit.items.
//          Auto-inject via patch window.renderFirModal — sehingga section
//          "5. Pemeriksaan Fungsi Unit" selalu tampil & terisi.
//          Sesuai dokumen C.13 FIR SMW Syringe Pump.
//   [SP-8] [V92] Tambah `aliases` — KRITIS karena DB pakai "SYRINGE PUMP"
//          sementara key handler = "SMW SYRINGE PUMP".
//          Tanpa alias, FIR.find() v9.2 (deterministik) akan NO MATCH
//          untuk 4 FIR SP di DB.
// ================================================================
console.log('%c[FIR KINERJA] Syringe Pump handler loaded', 'background:#0EA5E9; color:#fff; padding:2px 6px; border-radius:3px;');

(function () {

  const RESULT_OPTIONS = [
    { value: '', label: '-- Pilih --' },
    { value: 'Lulus', label: 'Lulus' },
    { value: 'Gagal', label: 'Gagal' }
  ];

  // ==============================================================
  // [SP-7] DEFAULT FUNGSI UNIT untuk SMW SYRINGE PUMP
  // Sesuai dokumen C.13 FIR SMW Syringe Pump (15 item)
  // ==============================================================
  const DEFAULT_SP_FUNCTION_ITEMS = [
    { no: 1,  parameter: 'Fungsi tombol Power On/Off berfungsi dengan baik',                                    spesifikasi: 'Berfungsi dengan baik' },
    { no: 2,  parameter: 'Sensor Syringe Pump berfungsi dengan baik',                                          spesifikasi: 'Dapat mendeteksi' },
    { no: 3,  parameter: 'Tombol Clamp Spuit/ Syringe berfungsi dengan baik',                                  spesifikasi: 'Berfungsi dengan baik' },
    { no: 4,  parameter: 'Fungsi tombol Layar Sentuh berfungsi dengan baik',                                   spesifikasi: 'Berfungsi dengan baik' },
    { no: 5,  parameter: 'Fungsi Speaker Alarm berfungsi dengan baik',                                         spesifikasi: 'Berfungsi dengan baik' },
    { no: 6,  parameter: 'Fungsi Indikator General LED Alarm berfungsi dengan baik',                           spesifikasi: 'Berfungsi dengan baik (menyala ketika terdapat alarm)' },
    { no: 7,  parameter: 'Slider Lock (untuk stacking antar unit) berfungsi dengan baik',                      spesifikasi: 'Berfungsi dengan baik' },
    { no: 8,  parameter: 'Fungsi Indikator LED AC Power berfungsi dengan baik',                                spesifikasi: 'Berfungsi dengan baik (menyala ketika terdapat AC Power)' },
    { no: 9,  parameter: 'Fungsi Indikator LED Battery berfungsi dengan baik',                                 spesifikasi: 'Berfungsi dengan baik (menyala ketika AC Power off dan Runing on Battery)' },
    { no: 10, parameter: 'Kondisi Fisik Baterai',                                                              spesifikasi: 'Tidak Bocor atau Menggembung' },
    { no: 11, parameter: 'Fungsi Charging',                                                                    spesifikasi: 'Berfungsi saat Charging dan Baterai terisi saat adaptor tersambung' },
    { no: 12, parameter: 'Tegangan Baterai Saat Penuh',                                                        spesifikasi: 'Sesuai Speksifikasi Pabrik' },
    { no: 13, parameter: 'Plastik pembungkus terpasang dengan baik',                                           spesifikasi: 'Terpasang dengan baik / Tidak sobek' },
    { no: 14, parameter: 'Clamp Tiang Infus tersedia dalam packaging unit',                                    spesifikasi: 'Tersedia' },
    { no: 15, parameter: 'Brosur + SOP + Kartu Garansi NAB SP S300 tersedia dalam packaging unit',             spesifikasi: 'Tersedia' }
  ];

  // Helper: extract merk dari parameter "Occlusion Pressure (B BRAUN)"
  function extractMerk(str) {
    if (!str) return '';
    const m = String(str).match(/\(([^)]+)\)/);
    return m ? m[1].trim() : String(str).trim();
  }

  // ==============================================================
  // FORM: Kinerja Unit — Volumetric
  // ==============================================================
  function renderKinerjaVolumetricTable(data) {
    const pd = data.PERFORMANCE_DATA || {};
    if (!pd.items || pd.items.length === 0) {
      // Fallback default kalau template tidak menyediakan items
      pd.items = [
        { no:1, cells:{ merk:'NIPRO', vtbi:'5',  rate:'100' }, spec:'4.75 - 5.25 mL',  hasil_ukur:'', hasil_pengujian:'Lulus' },
        { no:2, cells:{ merk:'NIPRO', vtbi:'10', rate:'100' }, spec:'9.5 - 10.5 mL',   hasil_ukur:'', hasil_pengujian:'Lulus' },
        { no:3, cells:{ merk:'NIPRO', vtbi:'20', rate:'100' }, spec:'19 - 21 mL',      hasil_ukur:'', hasil_pengujian:'Lulus' },
        { no:4, cells:{ merk:'NIPRO', vtbi:'50', rate:'100' }, spec:'47.5 - 52.5 mL',  hasil_ukur:'', hasil_pengujian:'Lulus' }
      ];
      data.PERFORMANCE_DATA = pd;
    }

    const inputStyle = 'width:100%; padding:6px 10px; font-size:0.8rem; background:#020617; border:1px solid #1E293B; border-radius:6px; color:#F1F5F9;';
    const isView = (typeof currentFirMode !== 'undefined' && currentFirMode === 'VIEW');

    const rowsHtml = pd.items.map((it, idx) => {
      const cells = it.cells || {};
      return `
      <tr>
        <td style="text-align:center;">${it.no || (idx + 1)}</td>
        <td><input type="text" value="${escapeHtml(cells.merk || '')}" placeholder="Merk Syringe Set..."
              oninput="firOnSpPerfChange(${idx}, 'merk', this.value)"
              style="${inputStyle}" /></td>
        <td><input type="text" value="${escapeHtml(cells.vtbi || '')}" placeholder="5"
              oninput="firOnSpPerfChange(${idx}, 'vtbi', this.value)"
              style="${inputStyle}" /></td>
        <td><input type="text" value="${escapeHtml(cells.rate || '100')}" placeholder="100"
              oninput="firOnSpPerfChange(${idx}, 'rate', this.value)"
              style="${inputStyle}" /></td>
        <td><input type="text" value="${escapeHtml(it.spec || '')}" placeholder="4.75 - 5.25 mL"
              oninput="firOnSpPerfChange(${idx}, 'spec', this.value)"
              style="${inputStyle}" /></td>
        <td><input type="text" value="${escapeHtml(it.hasil_ukur || '')}" placeholder="Hasil ukur..."
              oninput="firOnSpPerfChange(${idx}, 'hasil_ukur', this.value)"
              style="${inputStyle}" /></td>
        <td>
          <select onchange="firOnSpPerfChange(${idx}, 'hasil_pengujian', this.value)"
            style="${inputStyle}">
            ${RESULT_OPTIONS.map(o => `<option value="${escapeHtml(o.value)}" ${String(o.value) === String(it.hasil_pengujian || 'Lulus') ? 'selected' : ''}>${escapeHtml(o.label)}</option>`).join('')}
          </select>
        </td>
        <td style="text-align:center;">
          ${isView ? '' : `<button class="btn-danger" style="padding:3px 8px; font-size:0.7rem;" onclick="firRemoveSpVolumetricRow(${idx})" title="Hapus baris"><i class="fas fa-trash"></i></button>`}
        </td>
      </tr>`;
    }).join('');

    return `
      <div class="table-scroll-wrap">
        <div style="font-weight:600; color:#FCD34D; font-size:0.8rem; margin-bottom:6px;">KINERJA UNIT — VOLUMETRIC &amp; RATE TEST</div>
        <table class="service-table" style="width:100%; min-width:960px;">
          <thead>
            <tr>
              <th style="width:40px;">NO</th>
              <th>MERK SYRINGE SET</th>
              <th style="width:90px;">VTBI (mL)</th>
              <th style="width:100px;">Rate (mL/h)</th>
              <th style="width:160px;">Toleransi ± 5%</th>
              <th style="width:140px;">Hasil Ukur VTBI (mL)</th>
              <th style="width:130px;">Hasil Pengujian</th>
              <th style="width:50px;">—</th>
            </tr>
          </thead>
          <tbody>${rowsHtml || '<tr><td colspan="8" class="c" style="color:#64748B;">Belum ada baris. Klik "Tambah Baris".</td></tr>'}</tbody>
        </table>
      </div>
      ${isView ? '' : `
        <div style="margin-top:8px;">
          <button class="btn-success" style="padding:5px 12px; font-size:0.78rem;" onclick="firAddSpVolumetricRow()">
            <i class="fas fa-plus"></i> Tambah Baris Volumetric
          </button>
        </div>`}
    `;
  }

  // ==============================================================
  // FORM: Occlusion Test
  // ==============================================================
  function renderKinerjaOcclusionTable(data) {
    const rows = data.OCCLUSION_TEST || [];
    if (rows.length === 0) {
      data.OCCLUSION_TEST = [{ no:5, parameter:'Occlusion Pressure (B BRAUN)', spesifikasi:'< 20 Psi', hasil:'', hasil_pengujian:'Lulus' }];
    }
    const list = data.OCCLUSION_TEST;
    const inputStyle = 'width:100%; padding:6px 10px; font-size:0.8rem; background:#020617; border:1px solid #1E293B; border-radius:6px; color:#F1F5F9;';
    const isView = (typeof currentFirMode !== 'undefined' && currentFirMode === 'VIEW');

    const rowsHtml = list.map((r, i) => `
      <tr>
        <td style="text-align:center;">${r.no || (i + 1)}</td>
        <td><input type="text" value="${escapeHtml(r.parameter || 'Occlusion Pressure (B BRAUN)')}"
              oninput="firOnOcclusionChange(${i}, 'parameter', this.value)"
              style="${inputStyle}" /></td>
        <td><input type="text" value="${escapeHtml(r.spesifikasi || '< 20 Psi')}"
              oninput="firOnOcclusionChange(${i}, 'spesifikasi', this.value)"
              style="${inputStyle} color:#FCD34D;" /></td>
        <td><input type="text" value="${escapeHtml(r.hasil || '')}" placeholder="Hasil pengukuran..."
              oninput="firOnOcclusionChange(${i}, 'hasil', this.value)"
              style="${inputStyle}" /></td>
        <td>
          <select onchange="firOnOcclusionChange(${i}, 'hasil_pengujian', this.value)"
            style="${inputStyle}">
            ${RESULT_OPTIONS.map(o => `<option value="${escapeHtml(o.value)}" ${String(o.value) === String(r.hasil_pengujian || 'Lulus') ? 'selected' : ''}>${escapeHtml(o.label)}</option>`).join('')}
          </select>
        </td>
        <td style="text-align:center;">
          ${isView ? '' : `<button class="btn-danger" style="padding:3px 8px; font-size:0.7rem;" onclick="firRemoveSpOcclusionRow(${i})" title="Hapus baris"><i class="fas fa-trash"></i></button>`}
        </td>
      </tr>`).join('');

    return `
      <div class="table-scroll-wrap">
        <div style="font-weight:600; color:#FCD34D; font-size:0.8rem; margin:10px 0 6px 0;">KINERJA UNIT — OCCLUSION TEST</div>
        <table class="service-table" style="width:100%; min-width:820px;">
          <thead>
            <tr>
              <th style="width:40px;">NO</th>
              <th>MERK SYRINGE SET</th>
              <th style="width:180px;">OCCLUSION PRESSURE</th>
              <th style="width:220px;">HASIL PENGUKURAN</th>
              <th style="width:140px;">HASIL PENGUJIAN</th>
              <th style="width:50px;">—</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
      ${isView ? '' : `
        <div style="margin-top:8px;">
          <button class="btn-success" style="padding:5px 12px; font-size:0.78rem;" onclick="firAddSpOcclusionRow()">
            <i class="fas fa-plus"></i> Tambah Baris Occlusion
          </button>
        </div>`}
    `;
  }

  // ==============================================================
  // PRINT: 2 halaman A4 sesuai C.13 FIR Syringe Pump
  // ==============================================================
  function printKinerjaVolumetric(f) {
    const perf = f.PERFORMANCE_DATA || f.PERFORMANCE_TESTS || {};
    const items = perf.items || [];

    let rowsHtml = '';
    items.forEach((it, idx) => {
      const cells = it.cells || {};
      const spec  = it.spec || it.toleransi || '-';
      rowsHtml += `<tr>
        <td class="c w35">${it.no || (idx + 1)}</td>
        <td class="c">${escapeHtml(cells.merk || '')}</td>
        <td class="c w70">${escapeHtml(cells.vtbi || '')}</td>
        <td class="c w70">${escapeHtml(cells.rate || '100')}</td>
        <td class="c w140">${escapeHtml(spec)}</td>
        <td class="c w110">${escapeHtml(it.hasil_ukur || '-')}</td>
        <td class="c w90">${escapeHtml(it.hasil_pengujian || 'Lulus')}</td>
      </tr>`;
    });

    return `
      <table class="data-table">
        <thead>
          <tr><th colspan="7" class="section-row">KINERJA UNIT — VOLUMETRIC &amp; RATE TEST</th></tr>
          <tr>
            <th class="w35">NO</th>
            <th>MERK SYRINGE SET</th>
            <th class="w70">VTBI (mL)</th>
            <th class="w70">Rate (mL/h)</th>
            <th class="w140">Toleransi ± 5%</th>
            <th class="w110">Hasil Ukur VTBI (mL)</th>
            <th class="w90">Hasil Pengujian</th>
          </tr>
        </thead>
        <tbody>${rowsHtml || '<tr><td colspan="7" class="c">-</td></tr>'}</tbody>
      </table>`;
  }

  function printKinerjaOcclusion(f) {
    const rows = f.OCCLUSION_TEST || f.occlusion_test || [];

    let rowsHtml = '';
    rows.forEach((r, i) => {
      rowsHtml += `<tr>
        <td class="c w35">${r.no || (i + 1)}</td>
        <td class="c">${escapeHtml(extractMerk(r.parameter) || '-')}</td>
        <td class="c w180">${escapeHtml(r.spesifikasi || '< 20 Psi')}</td>
        <td class="c w140">${escapeHtml(r.hasil || '-')}</td>
        <td class="c w110">${escapeHtml(r.hasil_pengujian || 'Lulus')}</td>
      </tr>`;
    });

    return `
      <table class="data-table">
        <thead>
          <tr><th colspan="5" class="section-row">KINERJA UNIT — OCCLUSION TEST</th></tr>
          <tr>
            <th class="w35">NO</th>
            <th>MERK SYRINGE SET</th>
            <th class="w180">OCCLUSION PRESSURE</th>
            <th class="w140">HASIL PENGUKURAN</th>
            <th class="w110">HASIL PENGUJIAN</th>
          </tr>
        </thead>
        <tbody>${rowsHtml || '<tr><td colspan="5" class="c">-</td></tr>'}</tbody>
      </table>`;
  }

  // ==============================================================
  // REGISTER HANDLER
  // [SP-8] aliases — KRITIS: DB pakai "SYRINGE PUMP", bukan "SMW ..."
  // ==============================================================
  window.FIR.register('SMW SYRINGE PUMP', {
    key: 'SMW SYRINGE PUMP',
    aliases: ['SYRINGE PUMP', 'SP', 'SYRINGE', 'SMW SP', 'SP S300', 'CATTLEYA SP S300', 'CATTALEYA SP S300'],
    models: ['CATTALEYA SP S300', 'CATTLEYA SP S300', 'SP S300'],

    renderKinerjaForm(data, mode, sectionNum) {
      let html = '';
      let n = sectionNum;

      // Section: Kinerja Unit (Volumetric + Occlusion digabung dalam 1 section form)
      const inner = renderKinerjaVolumetricTable(data) + renderKinerjaOcclusionTable(data);
      html += firSection('Kinerja Unit', inner, n++);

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
        printKinerjaVolumetric(f) +
        printKinerjaOcclusion(f) +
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

  // ==============================================================
  // [SP-7] AUTO-INJECT: Patch window.renderFirModal
  // Pastikan section "5. Pemeriksaan Fungsi Unit" selalu terisi
  // default item untuk produk SMW SYRINGE PUMP.
  // ==============================================================
  (function patchRenderFirModalForSP() {
    function install() {
      if (typeof window.renderFirModal !== 'function') {
        return setTimeout(install, 50);
      }
      if (window.renderFirModal._sp_patched) return;

      const origRenderFirModal = window.renderFirModal;

      const patched = function (snRow) {
        try {
          if (typeof currentFirData !== 'undefined' && currentFirData && currentFirData.PRODUCT_NAME) {
            const prod = String(currentFirData.PRODUCT_NAME).toUpperCase();
            const isSP = prod.includes('SYRINGE PUMP') || prod.includes('SMW SYRINGE');

            // Jangan modifikasi saat VIEW (data submitted lama)
            const isView = (typeof currentFirMode !== 'undefined' && currentFirMode === 'VIEW');

            if (isSP && !isView) {
              const fc = currentFirData.FUNCTION_CHECKS;
              if (!Array.isArray(fc) || fc.length === 0) {
                // Inject 15 item default SP
                currentFirData.FUNCTION_CHECKS = DEFAULT_SP_FUNCTION_ITEMS.map(x => ({
                  ...x,
                  hasil: ''
                }));
                console.log('[SP] Auto-inject FUNCTION_CHECKS defaults (15 item)');
              }
            }
          }
        } catch (e) {
          console.warn('[SP] auto-inject FUNCTION_CHECKS error:', e.message);
        }

        return origRenderFirModal.call(this, snRow);
      };

      patched._sp_patched = true;
      window.renderFirModal = patched;
      console.log('[SP] renderFirModal patched — auto-inject FUNCTION_CHECKS enabled');
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', install);
    } else {
      install();
    }
  })();

})();

// ================================================================
// EVENT HANDLERS khusus SYRINGE PUMP
// ================================================================
// Handler perf items — merk/vtbi/rate masuk ke cells, spec/hasil_ukur top-level
window.firOnSpPerfChange = function (idx, key, val) {
  if (!currentFirData || !currentFirData.PERFORMANCE_DATA || !currentFirData.PERFORMANCE_DATA.items[idx]) return;
  const item = currentFirData.PERFORMANCE_DATA.items[idx];
  if (key === 'merk' || key === 'vtbi' || key === 'rate') {
    if (!item.cells) item.cells = {};
    item.cells[key] = val;
  } else {
    item[key] = val;
  }
};

// firOnOcclusionChange: pakai yang sudah didefinisikan oleh fir-kinerja-ip.js
// (kalau belum ada, definisikan fallback generic)
window.firOnOcclusionChange = window.firOnOcclusionChange || function (idx, key, val) {
  if (!currentFirData || !currentFirData.OCCLUSION_TEST[idx]) return;
  currentFirData.OCCLUSION_TEST[idx][key] = val;
};

// ================================================================
// [SP-1] Tambah baris Volumetric
// ================================================================
window.firAddSpVolumetricRow = function () {
  if (!currentFirData.PERFORMANCE_DATA) currentFirData.PERFORMANCE_DATA = { layout: 'simple', columns: [], items: [] };
  if (!Array.isArray(currentFirData.PERFORMANCE_DATA.items)) currentFirData.PERFORMANCE_DATA.items = [];

  const idx = currentFirData.PERFORMANCE_DATA.items.length;
  currentFirData.PERFORMANCE_DATA.items.push({
    no: idx + 1,
    cells: { merk:'', vtbi:'', rate:'100' },
    spec: '',
    hasil_ukur: '',
    hasil_pengujian: 'Lulus'
  });

  renderFirModal({ SN_PRODUKSI: currentFirData.SN_PRODUKSI });
};

// ================================================================
// [SP-2] Hapus baris Volumetric
// ================================================================
window.firRemoveSpVolumetricRow = function (idx) {
  if (!currentFirData.PERFORMANCE_DATA || !Array.isArray(currentFirData.PERFORMANCE_DATA.items)) return;
  if (!confirm('Hapus baris ini?')) return;

  currentFirData.PERFORMANCE_DATA.items.splice(idx, 1);
  currentFirData.PERFORMANCE_DATA.items.forEach((r, i) => { r.no = i + 1; });

  renderFirModal({ SN_PRODUKSI: currentFirData.SN_PRODUKSI });
};

// ================================================================
// [SP-3] Tambah baris Occlusion Test
// ================================================================
window.firAddSpOcclusionRow = function () {
  if (!currentFirData.OCCLUSION_TEST || !Array.isArray(currentFirData.OCCLUSION_TEST)) {
    currentFirData.OCCLUSION_TEST = [];
  }

  const idx = currentFirData.OCCLUSION_TEST.length;
  currentFirData.OCCLUSION_TEST.push({
    no: idx + 5,
    parameter: 'Occlusion Pressure (B BRAUN)',
    spesifikasi: '< 20 Psi',
    hasil: '',
    hasil_pengujian: 'Lulus'
  });

  renderFirModal({ SN_PRODUKSI: currentFirData.SN_PRODUKSI });
};

// ================================================================
// [SP-4] Hapus baris Occlusion Test
// ================================================================
window.firRemoveSpOcclusionRow = function (idx) {
  if (!currentFirData.OCCLUSION_TEST || !Array.isArray(currentFirData.OCCLUSION_TEST)) return;
  if (!confirm('Hapus baris ini?')) return;

  currentFirData.OCCLUSION_TEST.splice(idx, 1);
  // Re-number mulai dari 5 (mengikuti konvensi SP: row occlusion = no.5)
  currentFirData.OCCLUSION_TEST.forEach((r, i) => { r.no = i + 5; });

  renderFirModal({ SN_PRODUKSI: currentFirData.SN_PRODUKSI });
};