// ================================================================
// FIR KINERJA — PATIENT MONITOR (PM P15)
// ----------------------------------------------------------------
// Karakteristik P15:
//   • Kinerja ECG dan 5 baris Kinerja Unit default; uji tambahan ditambahkan manual
//   • Fungsi Unit: 26 item (auto-inject)
//   • Keselamatan Listrik: 20 item (auto-inject — 10 standard + 10 patient-specific)
//   • Cetak: 4 halaman sesuai susunan dokumen C.13
//
// Changelog:
//   [P15-1] File baru — handler untuk PATIENT MONITOR (PM P15)
//   [P15-2] Auto-inject 26 FUNCTION_CHECKS default (C.13 P15)
//   [P15-3] Auto-inject 20 ELECTRICAL_SAFETY default (C.13 P15)
//   [P15-4] Kinerja Unit — 7 kolom, 2 parameter, textarea multi-line
//   [P15-5] [V92] aliases untuk deterministic matching di FIR.find()
//   [P15-6] Kinerja ECG dikembalikan sesuai dokumen FIR P15 terbaru.
//   [P15-7] Kinerja Unit — deteksi placeholder kosong (semua cells kosong)
//           dan replace dengan DEFAULT.
//   [P15-8] Textarea HASIL UJI dipaksa setinggi PARAMETER (rowsHL=rowsL,
//           rowsHR=rowsR) → baris-per-baris sejajar vertikal.
//   [P15-9] Font monospace + line-height 1.4 untuk semua textarea →
//           karakter align sempurna.
//   [P15-10] Lebar kolom PARAMETER = HASIL UJI = 260px (table-layout:fixed)
//            → kotak sama lebar persis, mudah dibaca.
//   [P15-11] Baris tambahan Kinerja Unit memakai dropdown dan mengisi
//            parameter otomatis dari template saat jenis uji dipilih.
//   [P15-12] Uji Kinerja Unit opsional tidak lagi ditampilkan otomatis; baris
//            tambahan hanya dibuat melalui tombol Tambah Baris.
// ================================================================
console.log('%c[FIR KINERJA] Patient Monitor P15 handler loaded (v9.2.4)', 'background:#0EA5E9; color:#fff; padding:2px 6px; border-radius:3px;');

(function () {

  const RESULT_OPTIONS = [
    { value: '', label: '-- Pilih --' },
    { value: 'Lulus', label: 'Lulus' },
    { value: 'Gagal', label: 'Gagal' }
  ];

  // ==============================================================
  // [P15-2] DEFAULT FUNGSI UNIT — 26 item (C.13 P15)
  // ==============================================================
  const DEFAULT_P15_FUNCTION_ITEMS = [
    { no: 1,  parameter: 'Fungsi Power On/Off unit',                                              spesifikasi: 'Unit dapat dinyalakan dan dinon-aktifkan' },
    { no: 2,  parameter: 'Fungsi layar sentuh pada unit',                                         spesifikasi: 'Berfungsi dengan baik' },
    { no: 3,  parameter: 'Fungsi gesture pada layar unit',                                        spesifikasi: 'Berfungsi dengan baik' },
    { no: 4,  parameter: 'Fungsi alarm visual (light) pada unit',                                 spesifikasi: 'Berfungsi dengan baik' },
    { no: 5,  parameter: 'Fungsi Speaker Alarm berfungsi dengan baik',                            spesifikasi: 'Berfungsi dengan baik' },
    { no: 6,  parameter: 'Fungsi Parameter ECG',                                                  spesifikasi: 'Berfungsi dengan baik' },
    { no: 7,  parameter: 'Fungsi Parameter SpO₂',                                                 spesifikasi: 'Berfungsi dengan baik' },
    { no: 8,  parameter: 'Fungsi Parameter Temp (temperature) x2',                                spesifikasi: 'Berfungsi dengan baik' },
    { no: 9,  parameter: 'Fungsi Parameter NIBP',                                                 spesifikasi: 'Berfungsi dengan baik' },
    { no: 10, parameter: 'Fungsi Parameter IBP x2',                                               spesifikasi: 'Berfungsi dengan baik' },
    { no: 11, parameter: 'Fungsi Parameter CO₂',                                                  spesifikasi: 'Berfungsi dengan baik' },
    { no: 12, parameter: 'Fungsi Parameter C.O',                                                  spesifikasi: 'Berfungsi dengan baik' },
    { no: 13, parameter: 'Fungsi Parameter ICG',                                                  spesifikasi: 'Berfungsi dengan baik' },
    { no: 14, parameter: 'Fungsi Parameter AG',                                                   spesifikasi: 'Berfungsi dengan baik' },
    { no: 15, parameter: 'Fungsi Parameter DM',                                                   spesifikasi: 'Berfungsi dengan baik' },
    { no: 16, parameter: 'Fungsi Parameter BIS',                                                  spesifikasi: 'Berfungsi dengan baik' },
    { no: 17, parameter: 'Fungsi Parameter EEG',                                                  spesifikasi: 'Berfungsi dengan baik' },
    { no: 18, parameter: 'Fungsi Parameter RM',                                                   spesifikasi: 'Berfungsi dengan baik' },
    { no: 19, parameter: 'Fungsi Parameter rSO₂',                                                 spesifikasi: 'Berfungsi dengan baik' },
    { no: 20, parameter: 'Fungsi Parameter NMT',                                                  spesifikasi: 'Berfungsi dengan baik' },
    { no: 21, parameter: 'Fungsi Recorder/Printer',                                               spesifikasi: 'Berfungsi dengan baik' },
    { no: 22, parameter: 'Fungsi Indikator LED AC Power berfungsi dengan baik',                   spesifikasi: 'Berfungsi dengan baik (menyala ketika terdapat AC Power)' },
    { no: 23, parameter: 'Fungsi Indikator LED Battery berfungsi dengan baik',                    spesifikasi: 'Berfungsi dengan baik (menyala ketika AC Power off dan Runing on Battery)' },
    { no: 24, parameter: 'Kondisi Fisik Baterai',                                                 spesifikasi: 'Tidak bocor atau menggembung' },
    { no: 25, parameter: 'Fungsi Charging',                                                       spesifikasi: 'Berfungsi saat charging dan Baterai terisi saat adaptor tersambung' },
    { no: 26, parameter: 'Tegangan Baterai Saat Penuh',                                           spesifikasi: 'Sesuai spesifikasi pabrik' }
  ];

  // ==============================================================
  // [P15-3] DEFAULT KESELAMATAN LISTRIK — 20 item (C.13 P15)
  // ==============================================================
  const DEFAULT_P15_ELECTRICAL_ITEMS = [
    { no: 1,  parameter: 'Main Voltage',                                                     spesifikasi: '220 ± 10% V' },
    { no: 2,  parameter: 'Current Amp',                                                      spesifikasi: '-' },
    { no: 3,  parameter: 'Protective Earth Resistance',                                      spesifikasi: '≤ 0.2 Ω' },
    { no: 4,  parameter: 'Insulation Resistance',                                            spesifikasi: '≥ 20 MΩ' },
    { no: 5,  parameter: 'Earth Leakage Current Normal Polarity',                            spesifikasi: '≤ 500 µA' },
    { no: 6,  parameter: 'Earth Leakage Current Reverse Polarity',                           spesifikasi: '≤ 500 µA' },
    { no: 7,  parameter: 'Enclosure Leakage Current Normal Polarity Open Earth',             spesifikasi: '≤ 100 µA' },
    { no: 8,  parameter: 'Enclosure Leakage Current Normal Polarity Close Earth',            spesifikasi: '≤ 100 µA' },
    { no: 9,  parameter: 'Enclosure Leakage Current Reverse Polarity Open Earth',            spesifikasi: '≤ 100 µA' },
    { no: 10, parameter: 'Enclosure Leakage Current Reverse Polarity Close Earth',           spesifikasi: '≤ 100 µA' },
    { no: 11, parameter: 'Patient Leakage Current RA – Earth',                               spesifikasi: '≤ 10 µA' },
    { no: 12, parameter: 'Patient Leakage Current RL – Earth',                               spesifikasi: '≤ 10 µA' },
    { no: 13, parameter: 'Patient Leakage Current LA – Earth',                               spesifikasi: '≤ 10 µA' },
    { no: 14, parameter: 'Patient Leakage Current LL – Earth',                               spesifikasi: '≤ 10 µA' },
    { no: 15, parameter: 'Patient Leakage Current V1-V6 – Earth',                            spesifikasi: '≤ 10 µA' },
    { no: 16, parameter: 'Patient Aux Current Normal Polarity RA – All',                     spesifikasi: '≤ 10 µA' },
    { no: 17, parameter: 'Patient Aux Current Normal Polarity RL – All',                     spesifikasi: '≤ 10 µA' },
    { no: 18, parameter: 'Patient Aux Current Normal Polarity LA – All',                     spesifikasi: '≤ 10 µA' },
    { no: 19, parameter: 'Patient Aux Current Normal Polarity LL – All',                     spesifikasi: '≤ 10 µA' },
    { no: 20, parameter: 'Patient Aux Current Normal Polarity V1-V6 – All',                  spesifikasi: '≤ 10 µA' }
  ];

  // ==============================================================
  // [P15-6] DEFAULT KINERJA ECG
  // ==============================================================
  const DEFAULT_P15_ECG_ITEM = {
    no: 1,
    cells: {
      test_name: 'Kinerja ECG',
      parameter: 'Lead 1: Active\nLead 2: Active\nLead 3: Active\nLead V1: Active\naVR: Active\naVL: Active\naVF: Active\nRR: Active',
      hasil: '',
      parameter_2: 'Tidak Ada Noise\nTidak Ada Noise\nTidak Ada Noise\nTidak Ada Noise\nTidak Ada Noise\nTidak Ada Noise\nTidak Ada Noise\n12-60 resp/min',
      hasil_2: '',
      keterangan: ''
    },
    keterangan: 'Lulus'
  };

  const DEFAULT_P15_TEST_INSTRUMENTS = [
    { no: 1, nama: 'ESA 612', sn: '6452018' },
    { no: 2, nama: 'Thermohygrometer', sn: '2023/09/INV-NAB/RND/00045' }
  ];

  // ==============================================================
  // [P15-6] TEMPLATE KINERJA UNIT — 5 baris default + pilihan baris tambahan
  // ==============================================================
  const P15_KINERJA_TEMPLATES = [
    {
      no: 1,
      cells: {
        test_name:   'Kinerja Alarm Aritmia',
        parameter:   'Normal 60 BPM\nBradycardia 30 BPM\nTachycardia 120 BPM\nAsystole\nPace\nBigeminy\nHeart Block\nA FIB\nV FIB',
        hasil:       '',
        parameter_2: 'V TACH\nVPB 1\nR ON T\nVPB 2\nFusion Beats\nMiss Beat\nCouplets\nMulti Foci PVC\nRUN',
        hasil_2:     '',
        keterangan:  ''
      },
      keterangan: 'Lulus'
    },
    {
      no: 2,
      cells: {
        test_name:   'Kinerja SpO2',
        parameter:   '90% ± 1%',
        hasil:       '',
        parameter_2: '99% ± 1%',
        hasil_2:     '',
        keterangan:  ''
      },
      keterangan: 'Lulus'
    },
    {
      no: 3,
      cells: {
        test_name:   'Kinerja Temperatur',
        parameter:   '36 °C ± 0.5 °C',
        hasil:       '',
        parameter_2: '38 °C ± 0.5 °C',
        hasil_2:     '',
        keterangan:  ''
      },
      keterangan: 'Lulus'
    },
    {
      no: 4,
      cells: {
        test_name:   'Kinerja NIBP',
        parameter:   '120/80 ± 5%',
        hasil:       '',
        parameter_2: '140/90 ± 5%',
        hasil_2:     '',
        keterangan:  ''
      },
      keterangan: 'Lulus'
    },
    {
      no: 5,
      cells: {
        test_name:   'Kinerja BPM',
        parameter:   '80 bpm ±1 bpm',
        hasil:       '',
        parameter_2: '90 bpm ±1 bpm',
        hasil_2:     '',
        keterangan:  ''
      },
      keterangan: 'Lulus'
    },
    {
      no: 6,
      cells: {
        test_name:   'Kinerja IBP x2',
        parameter:   'Tekanan Statik\n-10mmHg ± 0.2mmHg\n100mmHg ± 2mmHg\n300mmHg ± 6mmHg',
        hasil:       '',
        parameter_2: 'Tekanan Dinamik\n255/195mmHg ± 5.1/3.9mmHg\n120/80mmHg ± 2.4/1.6mmHg\n25/10mmHg ± 0.5/0.2mmHg',
        hasil_2:     '',
        keterangan:  ''
      },
      keterangan: 'Lulus'
    },
    {
      no: 7,
      cells: {
        test_name:   'Kinerja CO2',
        parameter:   '5% CO2 ± 0.3%',
        hasil:       '',
        parameter_2: '38 mmHg ± 2mmHg',
        hasil_2:     '',
        keterangan:  ''
      },
      keterangan: 'Lulus'
    },
    {
      no: 8,
      cells: {
        test_name:   'Kinerja C.O',
        parameter:   'C.O.\n2.5L/min ± 0.125L/min\n5.0L/min ± 0.25L/min\n10.0 L/min ± 0.5L/min',
        hasil:       '',
        parameter_2: 'TB\n23.05°C ± 0.1 °C\n37.00°C ± 0.1 °C\n43.00°C ± 0.1 °C',
        hasil_2:     '',
        keterangan:  ''
      },
      keterangan: 'Lulus'
    },
    {
      no: 9,
      cells: {
        test_name:   'Kinerja ICG',
        parameter:   'HR ± 10%\nSV ± 15%',
        hasil:       '',
        parameter_2: 'C.O ± 15%',
        hasil_2:     '',
        keterangan:  ''
      },
      keterangan: 'Lulus'
    },
    {
      no: 10,
      cells: {
        test_name:   'Kinerja CO2',
        parameter:   '5% CO2 ± 0.3%',
        hasil:       '',
        parameter_2: '38 mmHg ± 2mmHg',
        hasil_2:     '',
        keterangan:  ''
      },
      keterangan: 'Lulus'
    },
    {
      no: 11,
      cells: {
        test_name:   'Kinerja AG',
        parameter:   'Active',
        hasil:       '',
        parameter_2: '5% CO2 ± 0.3%+4%',
        hasil_2:     '',
        keterangan:  ''
      },
      keterangan: 'Lulus'
    },
    {
      no: 12,
      cells: {
        test_name:   'Kinerja DM',
        parameter:   'Drop/min error ± 2%',
        hasil:       '',
        parameter_2: 'Flow error ± 2%',
        hasil_2:     '',
        keterangan:  ''
      },
      keterangan: 'Lulus'
    },
    {
      no: 13,
      cells: {
        test_name:   'Kinerja BIS',
        parameter:   'Active',
        hasil:       '',
        parameter_2: 'Tidak Ada Noise',
        hasil_2:     '',
        keterangan:  ''
      },
      keterangan: 'Lulus'
    },
    {
      no: 14,
      cells: {
        test_name:   'Kinerja EEG',
        parameter:   'Active',
        hasil:       '',
        parameter_2: 'Tidak Ada Noise',
        hasil_2:     '',
        keterangan:  ''
      },
      keterangan: 'Lulus'
    },
    {
      no: 15,
      cells: {
        test_name:   'Kinerja RM',
        parameter:   'PAW ± 10%',
        hasil:       '',
        parameter_2: 'TVe/TVi ± 10%',
        hasil_2:     '',
        keterangan:  ''
      },
      keterangan: 'Lulus'
    },
    {
      no: 16,
      cells: {
        test_name:   'Kinerja rSO2',
        parameter:   'Active',
        hasil:       '',
        parameter_2: 'rSO2 ± 3%',
        hasil_2:     '',
        keterangan:  ''
      },
      keterangan: 'Lulus'
    },
    {
      no: 17,
      cells: {
        test_name:   'Kinerja NMT',
        parameter:   'Active',
        hasil:       '',
        parameter_2: 'Tidak Ada Noise',
        hasil_2:     '',
        keterangan:  ''
      },
      keterangan: 'Lulus'
    }
  ];

  const DEFAULT_P15_KINERJA_ITEMS = P15_KINERJA_TEMPLATES.slice(0, 5);

  const P15_SELECTABLE_KINERJA_NAMES = [
    'Kinerja IBP x2',
    'Kinerja CO2',
    'Kinerja C.O',
    'Kinerja ICG',
    'Kinerja CO2',
    'Kinerja AG',
    'Kinerja DM',
    'Kinerja BIS',
    'Kinerja EEG',
    'Kinerja RM',
    'Kinerja rSO2',
    'Kinerja NMT'
  ];

  function getP15KinerjaItems(f) {
    const perf = f.PERFORMANCE_DATA || f.PERFORMANCE_TESTS || f.performance_data || {};
    const items = Array.isArray(perf.items || perf.ITEMS) ? (perf.items || perf.ITEMS).slice() : [];
    const allEmpty = items.length > 0 && items.every(item => {
      const cells = (item && item.cells) || {};
      return !String(cells.test_name || '').trim()
        && !String(cells.parameter || '').trim()
        && !String(cells.parameter_2 || '').trim()
        && !String(cells.hasil || '').trim()
        && !String(cells.hasil_2 || '').trim();
    });
    if (items.length === 0 || allEmpty) {
      return [
        JSON.parse(JSON.stringify(DEFAULT_P15_ECG_ITEM)),
        ...JSON.parse(JSON.stringify(DEFAULT_P15_KINERJA_ITEMS))
      ];
    }
    const hasEcg = items.some(item =>
      String((item.cells || {}).test_name || '').trim().toUpperCase() === 'KINERJA ECG'
    );
    if (!hasEcg) items.unshift(JSON.parse(JSON.stringify(DEFAULT_P15_ECG_ITEM)));
    return items;
  }

  const inputStyle = 'width:100%; padding:6px 10px; font-size:0.78rem; background:#020617; border:1px solid #1E293B; border-radius:6px; color:#F1F5F9;';

  // [P15-9] Font monospace + line-height seragam untuk alignment vertikal
  // [P15-10] white-space:pre-wrap → newline tetap, wrap kalau panjang
  const textareaStyle = inputStyle +
    ' resize:vertical; min-height:60px;' +
    ' line-height:1.4;' +
    ' font-family:"Consolas","Courier New",monospace;' +
    ' white-space:pre-wrap;' +
    ' overflow-wrap:break-word;' +
    ' overflow-x:hidden;';

  // Hitung baris untuk textarea (min 3)
  function calcRows(str) {
    const lines = String(str || '').split('\n').length;
    return Math.max(3, lines);
  }

  // ==============================================================
  // FORM: Kinerja Table (7 kolom + aksi)
  // ==============================================================
  function renderKinerjaTable(data) {
    const pd = data.PERFORMANCE_DATA || {};

    const isEmptyItem = (it) => {
      const c = (it && it.cells) || {};
      return !String(c.test_name  || '').trim()
          && !String(c.parameter   || '').trim()
          && !String(c.parameter_2 || '').trim()
          && !String(c.hasil       || '').trim()
          && !String(c.hasil_2     || '').trim();
    };

    const itemCount    = Array.isArray(pd.items) ? pd.items.length : 0;
    const allEmpty     = itemCount > 0 && pd.items.every(isEmptyItem);
    const needsDefault = itemCount === 0 || allEmpty;

    if (needsDefault) {
      console.log('[P15] Kinerja Unit kosong/placeholder — apply ECG + 5 performance defaults');
      pd.items = [
        JSON.parse(JSON.stringify(DEFAULT_P15_ECG_ITEM)),
        ...JSON.parse(JSON.stringify(DEFAULT_P15_KINERJA_ITEMS))
      ];
      data.PERFORMANCE_DATA = pd;
    } else if (!pd.items.some(item =>
      String((item.cells || {}).test_name || '').trim().toUpperCase() === 'KINERJA ECG'
    )) {
      pd.items.unshift(JSON.parse(JSON.stringify(DEFAULT_P15_ECG_ITEM)));
      data.PERFORMANCE_DATA = pd;
    }

    const isView = (typeof currentFirMode !== 'undefined' && currentFirMode === 'VIEW');

    const rowsHtml = pd.items.map((it, idx) => {
      const c = it.cells || {};

      // [P15-8] rows HASIL = rows PARAMETER → baris-per-baris sejajar
      const rowsL  = calcRows(c.parameter   || '');
      const rowsR  = calcRows(c.parameter_2 || '');
      const rowsHL = rowsL;
      const rowsHR = rowsR;

      return `
      <tr>
        <td style="text-align:center;">${idx + 1}</td>
        <td>${idx >= 6
          ? `<select onchange="firOnP15PerfChange(${idx}, 'test_name', this.value)" style="${inputStyle}">
              <option value="" ${c.test_name ? '' : 'selected'}>-- Pilih --</option>
              ${P15_SELECTABLE_KINERJA_NAMES.map(name => `<option value="${escapeHtml(name)}" ${name === c.test_name ? 'selected' : ''}>${escapeHtml(name)}</option>`).join('')}
            </select>`
          : `<input type="text" value="${escapeHtml(c.test_name || '')}" placeholder="Nama uji kinerja..."
              oninput="firOnP15PerfChange(${idx}, 'test_name', this.value)"
              style="${inputStyle}" />`}</td>
        <td><textarea rows="${rowsL}"
              oninput="firOnP15PerfChange(${idx}, 'parameter', this.value)"
              placeholder="Parameter kiri..."
              style="${textareaStyle}">${escapeHtml(c.parameter || '')}</textarea></td>
        <td><textarea rows="${rowsHL}"
              oninput="firOnP15PerfChange(${idx}, 'hasil', this.value)"
              placeholder="Hasil uji kiri (1 baris per parameter)..."
              style="${textareaStyle}">${escapeHtml(c.hasil || '')}</textarea></td>
        <td><textarea rows="${rowsR}"
              oninput="firOnP15PerfChange(${idx}, 'parameter_2', this.value)"
              placeholder="Parameter kanan..."
              style="${textareaStyle}">${escapeHtml(c.parameter_2 || '')}</textarea></td>
        <td><textarea rows="${rowsHR}"
              oninput="firOnP15PerfChange(${idx}, 'hasil_2', this.value)"
              placeholder="Hasil uji kanan (1 baris per parameter)..."
              style="${textareaStyle}">${escapeHtml(c.hasil_2 || '')}</textarea></td>
        <td>
          <select onchange="firOnP15PerfChange(${idx}, 'keterangan', this.value)" style="${inputStyle}">
            ${RESULT_OPTIONS.map(o => `<option value="${escapeHtml(o.value)}" ${String(o.value) === String(c.keterangan || it.keterangan || 'Lulus') ? 'selected' : ''}>${escapeHtml(o.label)}</option>`).join('')}
          </select>
        </td>
        <td style="text-align:center;">
          ${isView ? '' : `<button class="btn-danger" style="padding:3px 8px; font-size:0.7rem;" onclick="firRemoveP15KinerjaRow(${idx})" title="Hapus baris"><i class="fas fa-trash"></i></button>`}
        </td>
      </tr>`;
    }).join('');

    return `
      <div class="table-scroll-wrap">
        <table class="service-table" style="width:100%; min-width:1500px; table-layout:fixed;">
          <thead>
            <tr>
              <th style="width:45px;">NO</th>
              <th style="width:170px;">UJI KINERJA UNIT</th>
              <th style="width:260px;">PARAMETER</th>
              <th style="width:260px;">HASIL UJI</th>
              <th style="width:260px;">PARAMETER</th>
              <th style="width:260px;">HASIL UJI</th>
              <th style="width:120px;">KETERANGAN</th>
              <th style="width:50px;">—</th>
            </tr>
          </thead>
          <tbody>${rowsHtml || '<tr><td colspan="8" class="c" style="color:#64748B;">Belum ada baris.</td></tr>'}</tbody>
        </table>
      </div>
      ${isView ? '' : `
        <div style="margin-top:8px;">
          <button class="btn-success" style="padding:5px 12px; font-size:0.78rem;" onclick="firAddP15KinerjaRow()">
            <i class="fas fa-plus"></i> Tambah Baris Kinerja Unit
          </button>
        </div>`}
    `;
  }

  window.firOnP15PerfChange = function (idx, key, val) {
    if (!currentFirData || !currentFirData.PERFORMANCE_DATA || !currentFirData.PERFORMANCE_DATA.items[idx]) return;
    const item = currentFirData.PERFORMANCE_DATA.items[idx];
    if (!item.cells) item.cells = {};
    item.cells[key] = val;

    if (key === 'test_name' && P15_SELECTABLE_KINERJA_NAMES.includes(val)) {
      const template = P15_KINERJA_TEMPLATES.find(defaultItem =>
        defaultItem.cells.test_name === val
      );
      if (template) {
        item.cells.parameter = template.cells.parameter;
        item.cells.hasil = '';
        item.cells.parameter_2 = template.cells.parameter_2;
        item.cells.hasil_2 = '';
        item.cells.keterangan = 'Lulus';
        item.keterangan = 'Lulus';
        renderFirModal({ SN_PRODUKSI: currentFirData.SN_PRODUKSI });
      }
    }
  };

  // ==============================================================
  // PRINT: Kinerja Table
  // ==============================================================
  function printKinerjaTable(f, selectedItems) {
    const items = selectedItems || getP15KinerjaItems(f);

    const renderMultiline = (str) => {
      if (!str) return '';
      return String(str).split('\n').map(line => escapeHtml(line)).join('<br/>');
    };

    let rowsHtml = '';
    items.forEach((it, idx) => {
      const c = it.cells || {};
      const keterangan = c.keterangan || it.keterangan || 'Lulus';
      rowsHtml += `<tr>
        <td class="c w35">${idx + 1}</td>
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
  // ==============================================================
  window.FIR.register('PATIENT MONITOR', {
    key: 'PATIENT MONITOR',
    aliases: ['PM P15', 'P15', 'PATIENT MONITOR P15', 'PM-P15', 'MONITOR P15'],
    models: ['PM P15', 'P15'],

    renderKinerjaForm(data, mode, sectionNum) {
      let html = '';
      let n = sectionNum;

      html += firSection('Kinerja Unit', renderKinerjaTable(data), n++);

      return { html, nextNum: n };
    },

    printDocument(f, template) {
      const h = window.FIR.printHelpers;
      const performanceItems = getP15KinerjaItems(f);
      const ecgItems = performanceItems.filter(it =>
        String((it.cells || {}).test_name || '').trim().toUpperCase() === 'KINERJA ECG'
      );
      const otherPerformanceItems = performanceItems.filter(it =>
        String((it.cells || {}).test_name || '').trim().toUpperCase() !== 'KINERJA ECG'
      );

      const page1 = h.wrapPage(
        h.alatUji(f) +
        h.kondisi(f) +
        h.electrical(f, template)
      );

      const page2 = h.wrapPage(
        h.functionUnit(f) +
        printKinerjaTable(f, ecgItems)
      );

      const page3 = h.wrapPage(
        printKinerjaTable(f, otherPerformanceItems)
      );

      const page4 = h.wrapPage(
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
          <tbody><tr><td>${page1}${page2}${page3}${page4}</td></tr></tbody>
        </table>`,
        printHeaderFooter
      );
    }
  });

  // ==============================================================
  // AUTO-INJECT: Patch renderFirModal
  // ==============================================================
  (function patchRenderFirModalForP15() {
    function install() {
      if (typeof window.renderFirModal !== 'function') {
        return setTimeout(install, 50);
      }
      if (window.renderFirModal._p15_patched) return;

      const origRenderFirModal = window.renderFirModal;

      const patched = function (snRow) {
        try {
          if (typeof currentFirData !== 'undefined' && currentFirData && currentFirData.PRODUCT_NAME) {
            const prod = String(currentFirData.PRODUCT_NAME).toUpperCase();
            const mdl  = String(currentFirData.MODEL || '').toUpperCase();
            const isP15 = prod.includes('PATIENT MONITOR')
              && !mdl.includes('S12')
              && (mdl.includes('P15') || /P\s*15/.test(mdl) || !mdl || mdl === '-');
            const isView = (typeof currentFirMode !== 'undefined' && currentFirMode === 'VIEW');

            if (isP15 && !isView) {
              if (currentFirMode === 'CREATE' && !currentFirData.__p15TemplateDefaultsApplied) {
                if (!Array.isArray(currentFirData.TEST_INSTRUMENTS) || currentFirData.TEST_INSTRUMENTS.length === 0) {
                  currentFirData.TEST_INSTRUMENTS = JSON.parse(JSON.stringify(DEFAULT_P15_TEST_INSTRUMENTS));
                }
                currentFirData.ENV_CONDITIONS = {
                  ...(currentFirData.ENV_CONDITIONS || {}),
                  suhu_awal: '',
                  suhu_akhir: '',
                  hum_awal: '',
                  hum_akhir: ''
                };
                currentFirData.__p15TemplateDefaultsApplied = true;
              }

              const fc = currentFirData.FUNCTION_CHECKS;
              if (!Array.isArray(fc) || fc.length === 0) {
                currentFirData.FUNCTION_CHECKS = DEFAULT_P15_FUNCTION_ITEMS.map(x => ({ ...x, hasil: '' }));
                console.log('[P15] Auto-inject FUNCTION_CHECKS defaults (26 item)');
              }

              const es = currentFirData.ELECTRICAL_SAFETY;
              if (!Array.isArray(es) || es.length < 20) {
                currentFirData.ELECTRICAL_SAFETY = DEFAULT_P15_ELECTRICAL_ITEMS.map(x => ({ ...x, hasil: '' }));
                console.log('[P15] Auto-inject ELECTRICAL_SAFETY defaults (20 item)');
              }
            }
          }
        } catch (e) {
          console.warn('[P15] auto-inject error:', e.message);
        }

        return origRenderFirModal.call(this, snRow);
      };

      patched._p15_patched = true;
      window.renderFirModal = patched;
      console.log('[P15] renderFirModal patched — auto-inject enabled');
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', install);
    } else {
      install();
    }
  })();

})();

// ================================================================
// EVENT HANDLERS khusus P15
// ================================================================
window.firAddP15KinerjaRow = function () {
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
      keterangan:  'Lulus'
    },
    keterangan: 'Lulus'
  });

  renderFirModal({ SN_PRODUKSI: currentFirData.SN_PRODUKSI });
};

window.firRemoveP15KinerjaRow = function (idx) {
  if (!currentFirData.PERFORMANCE_DATA || !Array.isArray(currentFirData.PERFORMANCE_DATA.items)) return;
  if (!confirm('Hapus baris ini?')) return;

  currentFirData.PERFORMANCE_DATA.items.splice(idx, 1);
  currentFirData.PERFORMANCE_DATA.items.forEach((r, i) => { r.no = i + 1; });

  renderFirModal({ SN_PRODUKSI: currentFirData.SN_PRODUKSI });
};