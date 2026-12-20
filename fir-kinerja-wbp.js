// ================================================================
// FIR KINERJA — BLOOD PRESSURE MONITOR (WBP)
// ----------------------------------------------------------------
// Karakteristik WBP (beda dari IP/SP/ECG/Docking):
//   • Kinerja Unit = tabel "Fungsi Blood Pressure" dengan
//     3 parameter (Sys / MAP / Dia), masing-masing 4 test points
//     (Sys: 60/80/100/120 | MAP: 40/60/76/93 | Dia: 30/50/65/80)
//     dan 5 kolom hasil uji (I–V) dengan toleransi ± 8 mmHg.
//   • Pemeriksaan Fungsi Unit = 9 item (Power, Cuff, Pump, LCD,
//     Charging, Baterai, Brosur/SOP) — sesuai C.13.
//   • Tidak ada Occlusion Test.
//
// Changelog:
//   [WBP-1] File baru — handler untuk BLOOD PRESSURE MONITOR (WBP)
//   [WBP-2] Auto-inject 9 FUNCTION_CHECKS default (C.13 WBP)
//   [WBP-3] Kinerja Unit — tabel 3 baris (Sys/MAP/Dia) dengan
//           5 kolom hasil uji (I–V) per baris
//   [WBP-4] [V92] aliases untuk deterministic matching di FIR.find():
//           WBP, BPM, BP MONITOR, BLOOD PRESSURE, dll.
// ================================================================
console.log('%c[FIR KINERJA] Blood Pressure Monitor (WBP) handler loaded', 'background:#0EA5E9; color:#fff; padding:2px 6px; border-radius:3px;');

(function () {

  const RESULT_OPTIONS = [
    { value: '', label: '-- Pilih --' },
    { value: 'Lulus', label: 'Lulus' },
    { value: 'Gagal', label: 'Gagal' }
  ];

  const inputStyle = 'width:100%; padding:6px 8px; font-size:0.78rem; background:#020617; border:1px solid #1E293B; border-radius:6px; color:#F1F5F9;';
  const inputNumStyle = 'width:100%; padding:6px 6px; font-size:0.78rem; background:#020617; border:1px solid #1E293B; border-radius:6px; color:#F1F5F9; text-align:center;';

  // ==============================================================
  // [WBP-2] DEFAULT FUNGSI UNIT — 9 item (C.13 WBP)
  // ==============================================================
  const DEFAULT_WBP_FUNCTION_ITEMS = [
    { no: 1, parameter: 'Fungsi Power On/Off unit',
             spesifikasi: 'Unit dapat dinyalakan dan dinon-aktifkan' },
    { no: 2, parameter: 'Selang Cuff dalam keadaan baik',
             spesifikasi: 'Terpasang dengan baik' },
    { no: 3, parameter: 'Pump berfungsi dengan baik',
             spesifikasi: 'Berfungsi dengan baik' },
    { no: 4, parameter: 'LCD Screen berfungsi dengan baik',
             spesifikasi: 'Berfungsi dengan baik' },
    { no: 5, parameter: 'Cuff berfungsi dengan baik dan terpasang dengan baik',
             spesifikasi: 'Berfungsi dengan baik / terpasang dengan baik' },
    { no: 6, parameter: 'Kondisi Fisik Baterai',
             spesifikasi: 'Tidak Bocor atau Menggembung' },
    { no: 7, parameter: 'Fungsi Charging',
             spesifikasi: 'Berfungsi saat Charging dan Baterai terisi saat adaptor tersambung' },
    { no: 8, parameter: 'Tegangan Baterai Saat Penuh',
             spesifikasi: 'Sesuai Speksifikasi Pabrik' },
    { no: 9, parameter: 'Brosur + SOP + Kartu Garansi NAB BLOOD PRESSURE MONITOR tersedia dalam packaging unit',
             spesifikasi: 'Tersedia' }
  ];

  // ==============================================================
  // [WBP-3] DEFAULT KINERJA UNIT — 3 baris (Sys / MAP / Dia)
  // Test points diambil dari dokumen C.13
  // ==============================================================
  const DEFAULT_WBP_KINERJA_ITEMS = [
    { no: 1, uji: 'Fungsi Blood Pressure', parameter: 'Sys', test_points: '60 / 80 / 100 / 120',
      toleransi: '± 8mmHg', hasil_1: '', hasil_2: '', hasil_3: '', hasil_4: '', hasil_5: '', keterangan: 'Lulus' },
    { no: 1, uji: 'Fungsi Blood Pressure', parameter: 'MAP', test_points: '40 / 60 / 76 / 93',
      toleransi: '± 8mmHg', hasil_1: '', hasil_2: '', hasil_3: '', hasil_4: '', hasil_5: '', keterangan: 'Lulus' },
    { no: 1, uji: 'Fungsi Blood Pressure', parameter: 'Dia', test_points: '30 / 50 / 65 / 80',
      toleransi: '± 8mmHg', hasil_1: '', hasil_2: '', hasil_3: '', hasil_4: '', hasil_5: '', keterangan: 'Lulus' }
  ];

  // ==============================================================
  // FORM: Kinerja Unit — Fungsi Blood Pressure (Sys/MAP/Dia)
  // ==============================================================
  function renderKinerjaTable(data) {
    const pd = data.PERFORMANCE_DATA || {};
    if (!pd.items || pd.items.length === 0) {
      pd.items = JSON.parse(JSON.stringify(DEFAULT_WBP_KINERJA_ITEMS));
      data.PERFORMANCE_DATA = pd;
    }

    const isView = (typeof currentFirMode !== 'undefined' && currentFirMode === 'VIEW');

    const rowsHtml = pd.items.map((it, idx) => `
      <tr>
        <td style="text-align:center;">${it.no || (idx + 1)}</td>
        <td><input type="text" value="${escapeHtml(it.uji || '')}" placeholder="Nama uji kinerja..."
              oninput="firOnWbpPerfChange(${idx}, 'uji', this.value)"
              style="${inputStyle}" /></td>
        <td style="text-align:center; color:#FCD34D; font-weight:600;">${escapeHtml(it.parameter || '')}</td>
        <td><input type="text" value="${escapeHtml(it.test_points || '')}" placeholder="60 / 80 / 100 / 120"
              oninput="firOnWbpPerfChange(${idx}, 'test_points', this.value)"
              style="${inputStyle}" /></td>
        <td><input type="text" value="${escapeHtml(it.toleransi || '')}" placeholder="± 8mmHg"
              oninput="firOnWbpPerfChange(${idx}, 'toleransi', this.value)"
              style="${inputStyle} color:#FCD34D;" /></td>
        <td><input type="text" value="${escapeHtml(it.hasil_1 || '')}" placeholder="I"
              oninput="firOnWbpPerfChange(${idx}, 'hasil_1', this.value)"
              style="${inputNumStyle}" /></td>
        <td><input type="text" value="${escapeHtml(it.hasil_2 || '')}" placeholder="II"
              oninput="firOnWbpPerfChange(${idx}, 'hasil_2', this.value)"
              style="${inputNumStyle}" /></td>
        <td><input type="text" value="${escapeHtml(it.hasil_3 || '')}" placeholder="III"
              oninput="firOnWbpPerfChange(${idx}, 'hasil_3', this.value)"
              style="${inputNumStyle}" /></td>
        <td><input type="text" value="${escapeHtml(it.hasil_4 || '')}" placeholder="IV"
              oninput="firOnWbpPerfChange(${idx}, 'hasil_4', this.value)"
              style="${inputNumStyle}" /></td>
        <td><input type="text" value="${escapeHtml(it.hasil_5 || '')}" placeholder="V"
              oninput="firOnWbpPerfChange(${idx}, 'hasil_5', this.value)"
              style="${inputNumStyle}" /></td>
        <td>
          <select onchange="firOnWbpPerfChange(${idx}, 'keterangan', this.value)" style="${inputStyle}">
            ${RESULT_OPTIONS.map(o => `<option value="${escapeHtml(o.value)}" ${String(o.value) === String(it.keterangan || 'Lulus') ? 'selected' : ''}>${escapeHtml(o.label)}</option>`).join('')}
          </select>
        </td>
        <td style="text-align:center;">
          ${isView ? '' : `<button class="btn-danger" style="padding:3px 8px; font-size:0.7rem;" onclick="firRemoveWbpKinerjaRow(${idx})" title="Hapus baris"><i class="fas fa-trash"></i></button>`}
        </td>
      </tr>
    `).join('');

    return `
      <div class="table-scroll-wrap">
        <div style="font-weight:600; color:#FCD34D; font-size:0.8rem; margin-bottom:6px;">KINERJA UNIT — FUNGSI BLOOD PRESSURE</div>
        <table class="service-table" style="width:100%; min-width:1280px;">
          <thead>
            <tr>
              <th style="width:40px;">NO</th>
              <th style="width:160px;">UJI KINERJA UNIT</th>
              <th style="width:80px;">PARAMETER</th>
              <th style="width:180px;">TEST POINTS</th>
              <th style="width:110px;">TOLERANSI</th>
              <th style="width:70px;">I</th>
              <th style="width:70px;">II</th>
              <th style="width:70px;">III</th>
              <th style="width:70px;">IV</th>
              <th style="width:70px;">V</th>
              <th style="width:120px;">KETERANGAN</th>
              <th style="width:50px;">—</th>
            </tr>
          </thead>
          <tbody>${rowsHtml || '<tr><td colspan="12" class="c" style="color:#64748B;">Belum ada baris. Klik "Tambah Baris Kinerja".</td></tr>'}</tbody>
        </table>
      </div>
      ${isView ? '' : `
        <div style="margin-top:8px;">
          <button class="btn-success" style="padding:5px 12px; font-size:0.78rem;" onclick="firAddWbpKinerjaRow()">
            <i class="fas fa-plus"></i> Tambah Baris Kinerja
          </button>
        </div>`}
    `;
  }

  // ==============================================================
  // PRINT: Kinerja Unit — format C.13 WBP
  // ==============================================================
  function printKinerjaTable(f) {
    const perf = f.PERFORMANCE_DATA || f.PERFORMANCE_TESTS || f.performance_data || {};
    const items = perf.items || perf.ITEMS || [];

    let rowsHtml = '';
    items.forEach((it, idx) => {
      rowsHtml += `<tr>
        <td class="c w35">${it.no || (idx + 1)}</td>
        <td>${escapeHtml(it.uji || '')}</td>
        <td class="c"><strong>${escapeHtml(it.parameter || '')}</strong></td>
        <td class="c">${escapeHtml(it.test_points || '')}</td>
        <td class="c w90">${escapeHtml(it.toleransi || '')}</td>
        <td class="c">${escapeHtml(it.hasil_1 || '')}</td>
        <td class="c">${escapeHtml(it.hasil_2 || '')}</td>
        <td class="c">${escapeHtml(it.hasil_3 || '')}</td>
        <td class="c">${escapeHtml(it.hasil_4 || '')}</td>
        <td class="c">${escapeHtml(it.hasil_5 || '')}</td>
        <td class="c w90">${escapeHtml(it.keterangan || '')}</td>
      </tr>`;
    });

    return `
      <table class="data-table">
        <thead>
          <tr><th colspan="11" class="section-row">KINERJA UNIT</th></tr>
          <tr>
            <th class="w35" rowspan="2">NO</th>
            <th rowspan="2">UJI KINERJA UNIT</th>
            <th rowspan="2">PARAMETER</th>
            <th rowspan="2">TEST POINTS</th>
            <th rowspan="2" class="w90">TOLERANSI</th>
            <th colspan="5">HASIL UJI</th>
            <th rowspan="2" class="w90">KETERANGAN</th>
          </tr>
          <tr>
            <th>I</th>
            <th>II</th>
            <th>III</th>
            <th>IV</th>
            <th>V</th>
          </tr>
        </thead>
        <tbody>${rowsHtml || '<tr><td colspan="11" class="c">-</td></tr>'}</tbody>
      </table>`;
  }

  // ==============================================================
  // REGISTER HANDLER
  // [WBP-4] aliases untuk deterministic matching
  // ==============================================================
  window.FIR.register('BLOOD PRESSURE MONITOR', {
    key: 'BLOOD PRESSURE MONITOR',
    aliases: [
      'WBP',                          // ← singkatan klasik
      'BPM',                          // ← Blood Pressure Monitor
      'BP MONITOR',
      'BLOOD PRESSURE',
      'SMW WBP',
      'NAB WBP',
      'NAB BPM',
      'SMW BLOOD PRESSURE MONITOR'
    ],
    models: ['SMW WBP', 'NAB WBP', 'BPM', 'WBP', 'DS-WBP'],

    renderKinerjaForm(data, mode, sectionNum) {
      let html = '';
      let n = sectionNum;

      html += firSection('Kinerja Unit', renderKinerjaTable(data), n++);

      return { html, nextNum: n };
    },

    printDocument(f, template) {
      const h = window.FIR.printHelpers;

      // Page 1: Alat Uji + Kondisi + Keselamatan Listrik + Fungsi Unit
      const page1 = h.wrapPage(
        h.alatUji(f) +
        h.kondisi(f) +
        h.electrical(f, template) +
        h.functionUnit(f)
      );

      // Page 2: Kinerja + Kesimpulan + TTD
      const page2 = h.wrapPage(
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

  // ==============================================================
  // [WBP-2] AUTO-INJECT FUNCTION_CHECKS default
  // ==============================================================
  (function patchRenderFirModalForWbp() {
    function install() {
      if (typeof window.renderFirModal !== 'function') {
        return setTimeout(install, 50);
      }
      if (window.renderFirModal._wbp_patched) return;

      const origRenderFirModal = window.renderFirModal;

      const patched = function (snRow) {
        try {
          if (typeof currentFirData !== 'undefined' && currentFirData && currentFirData.PRODUCT_NAME) {
            const prod = String(currentFirData.PRODUCT_NAME).toUpperCase();
            const isWbp = prod.includes('BLOOD PRESSURE') || prod === 'WBP' || prod === 'BPM'
                       || prod.includes('BP MONITOR');

            const isView = (typeof currentFirMode !== 'undefined' && currentFirMode === 'VIEW');

            if (isWbp && !isView) {
              const fc = currentFirData.FUNCTION_CHECKS;
              if (!Array.isArray(fc) || fc.length === 0) {
                currentFirData.FUNCTION_CHECKS = DEFAULT_WBP_FUNCTION_ITEMS.map(x => ({
                  ...x,
                  hasil: ''
                }));
                console.log('[WBP] Auto-inject FUNCTION_CHECKS defaults (9 item)');
              }
            }
          }
        } catch (e) {
          console.warn('[WBP] auto-inject FUNCTION_CHECKS error:', e.message);
        }

        return origRenderFirModal.call(this, snRow);
      };

      patched._wbp_patched = true;
      window.renderFirModal = patched;
      console.log('[WBP] renderFirModal patched — auto-inject FUNCTION_CHECKS enabled');
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', install);
    } else {
      install();
    }
  })();

})();

// ================================================================
// EVENT HANDLERS khusus WBP
// ================================================================
window.firOnWbpPerfChange = function (idx, key, val) {
  if (!currentFirData || !currentFirData.PERFORMANCE_DATA || !currentFirData.PERFORMANCE_DATA.items[idx]) return;
  const item = currentFirData.PERFORMANCE_DATA.items[idx];
  item[key] = val;
};

// ================================================================
// [WBP-3] Tambah baris Kinerja Unit
// ================================================================
window.firAddWbpKinerjaRow = function () {
  if (!currentFirData.PERFORMANCE_DATA) currentFirData.PERFORMANCE_DATA = { layout: 'simple', columns: [], items: [] };
  if (!Array.isArray(currentFirData.PERFORMANCE_DATA.items)) currentFirData.PERFORMANCE_DATA.items = [];

  const idx = currentFirData.PERFORMANCE_DATA.items.length;
  currentFirData.PERFORMANCE_DATA.items.push({
    no: idx + 1,
    uji: 'Fungsi Blood Pressure',
    parameter: '',
    test_points: '',
    toleransi: '± 8mmHg',
    hasil_1: '', hasil_2: '', hasil_3: '', hasil_4: '', hasil_5: '',
    keterangan: 'Lulus'
  });

  renderFirModal({ SN_PRODUKSI: currentFirData.SN_PRODUKSI });
};

// ================================================================
// Hapus baris Kinerja Unit
// ================================================================
window.firRemoveWbpKinerjaRow = function (idx) {
  if (!currentFirData.PERFORMANCE_DATA || !Array.isArray(currentFirData.PERFORMANCE_DATA.items)) return;
  if (!confirm('Hapus baris ini?')) return;

  currentFirData.PERFORMANCE_DATA.items.splice(idx, 1);
  currentFirData.PERFORMANCE_DATA.items.forEach((r, i) => { r.no = i + 1; });

  renderFirModal({ SN_PRODUKSI: currentFirData.SN_PRODUKSI });
};