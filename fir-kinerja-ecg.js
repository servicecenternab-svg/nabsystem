// ================================================================
// FIR KINERJA — NAB ELECTROCARDIOGRAPH (ECG E65)
// Kinerja Unit: 7 kolom dengan 2 pasang PARAMETER/HASIL UJI
// Layout: NO | UJI KINERJA UNIT | PARAMETER | HASIL UJI | PARAMETER | HASIL UJI | KETERANGAN
//
// Changelog:
//   [ECG-1] Tambah tombol "Tambah Baris Kinerja Unit" (add row)
//   [ECG-2] Tambah tombol hapus (trash) per baris
//   [ECG-3] Konsisten dengan pola fir-kinerja-ip.js & fir-kinerja-sp.js
//   [ECG-4] [V92] Tambah `aliases` — daftarkan nama alternatif:
//           ELECTROCARDIOGRAPH, ECG, EKG
//   [ECG-5] HASIL UJI jadi <textarea> multi-line (form + print) — karena
//           parameter bisa banyak baris (I/II/III/aVR/aVL/aVF atau V1–V6),
//           user perlu isi hasil per-baris.
//   [ECG-6] Dynamic rows — tinggi textarea otomatis mengikuti jumlah baris
//           parameter (supaya jelas kelihatan multi-line).
//   [ECG-7] Default Kinerja Unit diselaraskan dengan C.13 KLB 005.
// ================================================================
console.log('%c[FIR KINERJA] ECG handler loaded', 'background:#0EA5E9; color:#fff; padding:2px 6px; border-radius:3px;');

(function () {

  const RESULT_OPTIONS = [
    { value: '', label: '-- Pilih --' },
    { value: 'Lulus', label: 'Lulus' },
    { value: 'Gagal', label: 'Gagal' }
  ];

  // Fallback default items kalau template kosong
  const DEFAULT_ECG_ITEMS = [
    {
      no: 1,
      cells: {
        test_name:   'Kinerja Printing/Recorder',
        parameter:   'Active',
        hasil:       '',
        parameter_2: '25 mm/s\n(60 bpm)\n50 mm/s',
        hasil_2:     ''
      },
      keterangan: ''
    },
    {
      no: 2,
      cells: {
        test_name:   'Fungsi Kinerja ECG',
        parameter:   'Output (Active)\nI\nII\nIII\naVR\naVL\naVF',
        hasil:       '',
        parameter_2: 'Output (Active)\nV1\nV2\nV3\nV4\nV5\nV6',
        hasil_2:     '',
        keterangan:  ''
      },
      keterangan: ''
    },
    {
      no: 3,
      cells: {
        test_name:   'Heart Rate (BPM)',
        parameter:   '30 bpm\n60 bpm\n80 bpm\n± 1 bpm',
        hasil:       '',
        parameter_2: '120 bpm\n240 bpm\n± 1 bpm',
        hasil_2:     '',
        keterangan:  ''
      },
      keterangan: ''
    }
  ];

  const inputStyle    = 'width:100%; padding:6px 10px; font-size:0.78rem; background:#020617; border:1px solid #1E293B; border-radius:6px; color:#F1F5F9;';
  const textareaStyle = inputStyle + ' resize:vertical; min-height:60px; line-height:1.4; font-family:inherit;';

  // Helper: hitung baris untuk textarea (min 3, ikut jumlah \n di parameter)
  function calcRows(paramStr) {
    const lines = String(paramStr || '').split('\n').length;
    return Math.max(3, lines + 1);
  }

  // ==============================================================
  // FORM: Kinerja Unit (7 kolom + kolom aksi)
  // [ECG-1] [ECG-2] Tambah Baris + Hapus per baris
  // [ECG-5] HASIL UJI = textarea multi-line
  // [ECG-6] Dynamic rows — textarea menyesuaikan tinggi parameter
  // ==============================================================
  function renderKinerjaTable(data) {
    const pd = data.PERFORMANCE_DATA || {};
    if (!pd.items || pd.items.length === 0) {
      pd.items = JSON.parse(JSON.stringify(DEFAULT_ECG_ITEMS));
      data.PERFORMANCE_DATA = pd;
    }

    const isView = (typeof currentFirMode !== 'undefined' && currentFirMode === 'VIEW');

    const rowsHtml = pd.items.map((it, idx) => {
      const c = it.cells || {};
      const rowsLeft  = calcRows(c.parameter  || '');
      const rowsRight = calcRows(c.parameter_2 || '');
      return `
      <tr>
        <td style="text-align:center;">${it.no || (idx + 1)}</td>
        <td><input type="text" value="${escapeHtml(c.test_name || '')}" placeholder="Nama uji kinerja..."
              oninput="firOnEcgPerfChange(${idx}, 'test_name', this.value)"
              style="${inputStyle}" /></td>
        <td><textarea rows="${rowsLeft}"
              oninput="firOnEcgPerfChange(${idx}, 'parameter', this.value)"
              placeholder="Parameter kiri (bisa multi-baris)..."
              style="${textareaStyle}">${escapeHtml(c.parameter || '')}</textarea></td>
        <td><textarea rows="${rowsLeft}"
              oninput="firOnEcgPerfChange(${idx}, 'hasil', this.value)"
              placeholder="Hasil uji kiri (1 baris per parameter)..."
              style="${textareaStyle}">${escapeHtml(c.hasil || '')}</textarea></td>
        <td><textarea rows="${rowsRight}"
              oninput="firOnEcgPerfChange(${idx}, 'parameter_2', this.value)"
              placeholder="Parameter kanan (opsional, multi-baris)..."
              style="${textareaStyle}">${escapeHtml(c.parameter_2 || '')}</textarea></td>
        <td><textarea rows="${rowsRight}"
              oninput="firOnEcgPerfChange(${idx}, 'hasil_2', this.value)"
              placeholder="Hasil uji kanan (1 baris per parameter)..."
              style="${textareaStyle}">${escapeHtml(c.hasil_2 || '')}</textarea></td>
        <td>
          <select onchange="firOnEcgPerfChange(${idx}, 'keterangan', this.value)" style="${inputStyle}">
            ${RESULT_OPTIONS.map(o => `<option value="${escapeHtml(o.value)}" ${String(o.value) === String(c.keterangan ?? it.keterangan ?? '') ? 'selected' : ''}>${escapeHtml(o.label)}</option>`).join('')}
          </select>
        </td>
        <td style="text-align:center;">
          ${isView ? '' : `<button class="btn-danger" style="padding:3px 8px; font-size:0.7rem;" onclick="firRemoveEcgKinerjaRow(${idx})" title="Hapus baris"><i class="fas fa-trash"></i></button>`}
        </td>
      </tr>`;
    }).join('');

    return `
      <div class="table-scroll-wrap">
        <table class="service-table" style="width:100%; min-width:1160px;">
          <thead>
            <tr>
              <th style="width:40px;">NO</th>
              <th style="width:160px;">UJI KINERJA UNIT</th>
              <th>PARAMETER</th>
              <th style="width:160px;">HASIL UJI</th>
              <th>PARAMETER</th>
              <th style="width:160px;">HASIL UJI</th>
              <th style="width:120px;">KETERANGAN</th>
              <th style="width:50px;">—</th>
            </tr>
          </thead>
          <tbody>${rowsHtml || '<tr><td colspan="8" class="c" style="color:#64748B;">Belum ada baris. Klik "Tambah Baris".</td></tr>'}</tbody>
        </table>
      </div>
      ${isView ? '' : `
        <div style="margin-top:8px;">
          <button class="btn-success" style="padding:5px 12px; font-size:0.78rem;" onclick="firAddEcgKinerjaRow()">
            <i class="fas fa-plus"></i> Tambah Baris Kinerja Unit
          </button>
        </div>`}
    `;
  }

  // ==============================================================
  // PRINT: 7 kolom, format C.13 ECG
  // [ECG-5] HASIL UJI = renderMultiline (pertahankan newline)
  // ==============================================================
  function printKinerjaTable(f) {
    const perf = f.PERFORMANCE_DATA || f.PERFORMANCE_TESTS || f.performance_data || {};
    const items = perf.items || perf.ITEMS || [];

    const renderMultiline = (str) => {
      if (!str) return '';
      return String(str).split('\n').map(line => escapeHtml(line)).join('<br/>');
    };

    let rowsHtml = '';
    items.forEach((it, idx) => {
      const c = it.cells || {};
      const keterangan = c.keterangan ?? it.keterangan ?? '';
      rowsHtml += `<tr>
        <td class="c w35">${it.no || (idx + 1)}</td>
        <td>${escapeHtml(c.test_name || '')}</td>
        <td>${renderMultiline(c.parameter || '')}</td>
        <td class="c" style="vertical-align:top;">${renderMultiline(c.hasil || '')}</td>
        <td>${renderMultiline(c.parameter_2 || '')}</td>
        <td class="c" style="vertical-align:top;">${renderMultiline(c.hasil_2 || '')}</td>
        <td class="c">${escapeHtml(keterangan)}</td>
      </tr>`;
    });

    return `
      <table class="data-table">
        <thead>
          <tr><th colspan="7" class="section-row">KINERJA UNIT</th></tr>
          <tr>
            <th class="w35">NO</th>
            <th>UJI KINERJA UNIT</th>
            <th>PARAMETER</th>
            <th class="w110">HASIL UJI</th>
            <th>PARAMETER</th>
            <th class="w110">HASIL UJI</th>
            <th class="w90">KETERANGAN</th>
          </tr>
        </thead>
        <tbody>${rowsHtml || '<tr><td colspan="7" class="c">-</td></tr>'}</tbody>
      </table>`;
  }

  // ==============================================================
  // REGISTER HANDLER
  // [ECG-4] aliases — untuk deterministic matching di FIR.find()
  // ==============================================================
  window.FIR.register('NAB ELECTROCARDIOGRAPH', {
    key: 'NAB ELECTROCARDIOGRAPH',
    aliases: ['ELECTROCARDIOGRAPH', 'ECG', 'EKG', 'NAB ECG', 'ELECTRO CARDIOGRAPH'],
    models: ['NAB ECG E65', 'ECG E65', 'E65'],

    renderKinerjaForm(data, mode, sectionNum) {
      let html = '';
      let n = sectionNum;

      html += firSection('Kinerja Unit', renderKinerjaTable(data), n++);

      return { html, nextNum: n };
    },

    printDocument(f, template) {
      const h = window.FIR.printHelpers;

      // Page 1: Alat Uji + Kondisi + Keselamatan Listrik
      const page1 = h.wrapPage(
        h.alatUji(f) +
        h.kondisi(f) +
        h.electrical(f, template)
      );

      // Page 2: Fungsi Unit + Kinerja + Kesimpulan + TTD
      const page2 = h.wrapPage(
        h.functionUnit(f) +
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
// EVENT HANDLER khusus ECG
// ================================================================
window.firOnEcgPerfChange = function (idx, key, val) {
  if (!currentFirData || !currentFirData.PERFORMANCE_DATA || !currentFirData.PERFORMANCE_DATA.items[idx]) return;
  const item = currentFirData.PERFORMANCE_DATA.items[idx];
  if (!item.cells) item.cells = {};
  item.cells[key] = val;
};

// ================================================================
// [ECG-1] Tambah baris Kinerja Unit
// ================================================================
window.firAddEcgKinerjaRow = function () {
  if (!currentFirData.PERFORMANCE_DATA) currentFirData.PERFORMANCE_DATA = { layout: 'simple', columns: [], items: [] };
  if (!Array.isArray(currentFirData.PERFORMANCE_DATA.items)) currentFirData.PERFORMANCE_DATA.items = [];

  const idx = currentFirData.PERFORMANCE_DATA.items.length;
  currentFirData.PERFORMANCE_DATA.items.push({
    no: idx + 1,
    cells: {
      test_name:   '',
      parameter:   '',
      hasil:       '',
      parameter_2: '',
      hasil_2:     '',
      keterangan:  ''
    },
    keterangan: ''
  });

  renderFirModal({ SN_PRODUKSI: currentFirData.SN_PRODUKSI });
};

// ================================================================
// [ECG-2] Hapus baris Kinerja Unit
// ================================================================
window.firRemoveEcgKinerjaRow = function (idx) {
  if (!currentFirData.PERFORMANCE_DATA || !Array.isArray(currentFirData.PERFORMANCE_DATA.items)) return;
  if (!confirm('Hapus baris ini?')) return;

  currentFirData.PERFORMANCE_DATA.items.splice(idx, 1);
  currentFirData.PERFORMANCE_DATA.items.forEach((r, i) => { r.no = i + 1; });

  renderFirModal({ SN_PRODUKSI: currentFirData.SN_PRODUKSI });
};