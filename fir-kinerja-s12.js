// ================================================================
// FIR KINERJA — PATIENT MONITOR (PM P15 & PM S12) v9.3.1
// ----------------------------------------------------------------
// File ini UNIFIED — menggantikan fir-kinerja-p15.js.
// Menangani DUA model sekaligus, deteksi via currentFirData.MODEL:
//   • PM P15 → Kinerja ECG + 5 baris default; uji tambahan ditambahkan manual
//   • PM S12 → Kinerja sesuai tabel C.13, Fungsi Unit 19 item
// Keduanya: Keselamatan Listrik 20 item (sama). Cetak P15 mengikuti 4 halaman C.13.
//
// Changelog:
//   [S12-1] File baru — unified P15 + S12 (ganti fir-kinerja-p15.js)
//   [S12-2] Deteksi model via isS12Model() di renderKinerjaTable & auto-inject
//   [S12-3] S12 Kinerja Unit defaults follow C.13; optional modules are added on demand.
//   [S12-4] S12 Fungsi Unit: 19 item (tanpa ICG/AG/BIS/EEG/RM/rSO2/NMT)
//   [S12-5] CSS override v9.2.4 tetap diterapkan untuk table-layout:fixed
//   [S12-6] Template cetak P15 diperbarui sesuai dokumen FIR C.13 terbaru.
//   [S12-7] P15: uji tambahan ditambahkan dari dropdown, bukan ditampilkan default.
//   [S12-8] S12: uji IBP/CO2/C.O/DM ditambahkan melalui dropdown.
// ================================================================
console.log('%c[FIR KINERJA] Patient Monitor (P15+S12) handler loaded (v9.3.1)', 'background:#0EA5E9; color:#fff; padding:2px 6px; border-radius:3px;');

// ================================================================
// [S12-5] CSS OVERRIDE — dari P15 v9.2.4 (table-layout:fixed + 260px)
// ================================================================
(function injectPmCss() {
  if (document.getElementById('pmCssOverride')) return;
  const style = document.createElement('style');
  style.id = 'pmCssOverride';
  style.textContent = `
    #firModalBody .service-table.pm-kinerja-table {
      table-layout: fixed !important;
      width: 100% !important;
      min-width: 1500px !important;
    }
    #firModalBody .service-table.pm-kinerja-table thead th {
      white-space: normal !important;
      word-wrap: break-word !important;
      padding: 6px 8px !important;
    }
    #firModalBody .service-table.pm-kinerja-table th.pm-col-param,
    #firModalBody .service-table.pm-kinerja-table th.pm-col-hasil {
      width: 260px !important; min-width: 260px !important; max-width: 260px !important;
    }
    #firModalBody .service-table.pm-kinerja-table td.pm-cell-param,
    #firModalBody .service-table.pm-kinerja-table td.pm-cell-hasil {
      width: 260px !important; min-width: 260px !important; max-width: 260px !important;
    }
    #firModalBody .service-table.pm-kinerja-table td textarea {
      font-family: "Consolas", "Courier New", monospace !important;
      white-space: pre-wrap !important;
      line-height: 1.4 !important;
      overflow-wrap: break-word !important;
    }
    #firModalBody .service-table.pm-s12-kinerja-table {
      table-layout: fixed !important;
      width: 100% !important;
      min-width: 1080px !important;
    }
    #firModalBody .service-table.pm-s12-kinerja-table th {
      background: #D9D9D9 !important;
      color: #111827 !important;
      white-space: normal !important;
    }
    #firModalBody .service-table.pm-s12-kinerja-table .pm-s12-section-row td {
      background: rgba(148, 163, 184, 0.16) !important;
      font-weight: 700 !important;
    }
    #firModalBody .service-table.pm-s12-kinerja-table td {
      vertical-align: middle;
    }
  `;
  document.head.appendChild(style);
  console.log('[PM] CSS override injected');
})();

(function () {

  const RESULT_OPTIONS = [
    { value: '', label: '-- Pilih --' },
    { value: 'Lulus', label: 'Lulus' },
    { value: 'Gagal', label: 'Gagal' },
    { value: 'N/A', label: 'N/A' }
  ];

  // ==============================================================
  // COMMON — Keselamatan Listrik 20 item (sama untuk P15 & S12)
  // ==============================================================
  const DEFAULT_ELECTRICAL_ITEMS = [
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
  // P15 — Fungsi Unit 26 item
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
  // [S12-4] S12 — Fungsi Unit 19 item (tanpa ICG/AG/BIS/EEG/RM/rSO2/NMT)
  // ==============================================================
  const DEFAULT_S12_FUNCTION_ITEMS = [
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
    { no: 13, parameter: 'Fungsi Parameter DM',                                                   spesifikasi: 'Berfungsi dengan baik' },
    { no: 14, parameter: 'Fungsi Recorder/Printer',                                               spesifikasi: 'Berfungsi dengan baik' },
    { no: 15, parameter: 'Fungsi Indikator LED AC Power berfungsi dengan baik',                   spesifikasi: 'Berfungsi dengan baik (menyala ketika terdapat AC Power)' },
    { no: 16, parameter: 'Fungsi Indikator LED Battery berfungsi dengan baik',                    spesifikasi: 'Berfungsi dengan baik (menyala ketika AC Power off dan Runing on Battery)' },
    { no: 17, parameter: 'Kondisi Fisik Baterai',                                                 spesifikasi: 'Tidak bocor atau menggembung' },
    { no: 18, parameter: 'Fungsi Charging',                                                       spesifikasi: 'Berfungsi saat charging dan Baterai terisi saat adaptor tersambung' },
    { no: 19, parameter: 'Tegangan Baterai Saat Penuh',                                           spesifikasi: 'Sesuai spesifikasi pabrik' }
  ];

  // ==============================================================
  // P15 — Template kinerja: 5 default + template pilihan untuk baris tambahan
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
    { no: 2,  cells: { test_name: 'Kinerja SpO2',        parameter: '90% ± 1%',           hasil: '', parameter_2: '99% ± 1%',           hasil_2: '', keterangan: '' }, keterangan: 'Lulus' },
    { no: 3,  cells: { test_name: 'Kinerja Temperatur',  parameter: '36 °C ± 0.5 °C',     hasil: '', parameter_2: '38 °C ± 0.5 °C',     hasil_2: '', keterangan: '' }, keterangan: 'Lulus' },
    { no: 4,  cells: { test_name: 'Kinerja NIBP',        parameter: '120/80 ± 5%',        hasil: '', parameter_2: '140/90 ± 5%',        hasil_2: '', keterangan: '' }, keterangan: 'Lulus' },
    { no: 5,  cells: { test_name: 'Kinerja BPM',         parameter: '80 bpm ±1 bpm',      hasil: '', parameter_2: '90 bpm ±1 bpm',      hasil_2: '', keterangan: '' }, keterangan: 'Lulus' },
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
    { no: 7,  cells: { test_name: 'Kinerja CO2',         parameter: '5% CO2 ± 0.3%',      hasil: '', parameter_2: '38 mmHg ± 2mmHg',      hasil_2: '', keterangan: '' }, keterangan: 'Lulus' },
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
    { no: 10, cells: { test_name: 'Kinerja CO2',         parameter: '5% CO2 ± 0.3%',      hasil: '', parameter_2: '38 mmHg ± 2mmHg',      hasil_2: '', keterangan: '' }, keterangan: 'Lulus' },
    { no: 11, cells: { test_name: 'Kinerja AG',          parameter: 'Active',             hasil: '', parameter_2: '5% CO2 ± 0.3%+4%',      hasil_2: '', keterangan: '' }, keterangan: 'Lulus' },
    { no: 12, cells: { test_name: 'Kinerja DM',          parameter: 'Drop/min error ± 2%',hasil: '', parameter_2: 'Flow error ± 2%',        hasil_2: '', keterangan: '' }, keterangan: 'Lulus' },
    { no: 13, cells: { test_name: 'Kinerja BIS',         parameter: 'Active',             hasil: '', parameter_2: 'Tidak Ada Noise',         hasil_2: '', keterangan: '' }, keterangan: 'Lulus' },
    { no: 14, cells: { test_name: 'Kinerja EEG',         parameter: 'Active',             hasil: '', parameter_2: 'Tidak Ada Noise',         hasil_2: '', keterangan: '' }, keterangan: 'Lulus' },
    { no: 15, cells: { test_name: 'Kinerja RM',          parameter: 'PAW ± 10%',          hasil: '', parameter_2: 'TVe/TVi ± 10%',          hasil_2: '', keterangan: '' }, keterangan: 'Lulus' },
    { no: 16, cells: { test_name: 'Kinerja rSO2',        parameter: 'Active',             hasil: '', parameter_2: 'rSO2 ± 3%',              hasil_2: '', keterangan: '' }, keterangan: 'Lulus' },
    { no: 17, cells: { test_name: 'Kinerja NMT',         parameter: 'Active',             hasil: '', parameter_2: 'Tidak Ada Noise',         hasil_2: '', keterangan: '' }, keterangan: 'Lulus' }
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

  function removeUnusedP15OptionalRows(items) {
    return items.filter((item, index) => {
      if (index < 6) return true;

      const cells = (item && item.cells) || {};
      const hasData = [cells.test_name, cells.parameter, cells.parameter_2, cells.hasil, cells.hasil_2]
        .some(value => String(value || '').trim());
      if (!hasData && !String(cells.keterangan || '').trim()) return false;

      const isUnusedOptionalTest = P15_SELECTABLE_KINERJA_NAMES.includes(cells.test_name)
        && !String(cells.hasil || '').trim()
        && !String(cells.hasil_2 || '').trim()
        && !String(cells.keterangan || '').trim();
      return !isUnusedOptionalTest;
    });
  }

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

  function getP15KinerjaItems(f) {
    const perf = f.PERFORMANCE_DATA || f.PERFORMANCE_TESTS || f.performance_data || {};
    const sourceItems = perf.items || perf.ITEMS;
    const items = Array.isArray(sourceItems) ? sourceItems.slice() : [];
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
    return removeUnusedP15OptionalRows(items);
  }

  // ==============================================================
  // S12 — Performance rows follow the C.13 report table structure.
  // ==============================================================
  function s12KinerjaRow(no, rowType, testName, parameter, parameter2, showStatus) {
    return {
      no,
      cells: {
        row_type: rowType,
        test_name: testName || '',
        parameter: parameter || '',
        hasil: '',
        parameter_2: parameter2 || '',
        hasil_2: '',
        keterangan: '',
        show_status: Boolean(showStatus)
      }
    };
  }

  const S12_OPTIONAL_KINERJA_NAMES = [
    'Kinerja IBP x2',
    'Kinerja CO2',
    'Kinerja C.O',
    'Kinerja DM'
  ];

  const S12_OPTIONAL_KINERJA_TEMPLATES = {
    'Kinerja IBP x2': [
      s12KinerjaRow(6, 'section', 'Kinerja IBP x2', 'Tekanan Statik', 'Tekanan Dinamik'),
      s12KinerjaRow(6, 'detail', '', '-10mmHg ± 0.2mmHg', '255/195mmHg ± 5.1/3.9mmHg', true),
      s12KinerjaRow(6, 'detail', '', '100mmHg ± 2mmHg', '120/80mmHg ± 2.4/1.6mmHg', true),
      s12KinerjaRow(6, 'detail', '', '300mmHg ± 6mmHg', '25/10mmHg ± 0.5/0.2mmHg', true)
    ],
    'Kinerja CO2': [
      s12KinerjaRow(6, 'normal', 'Kinerja CO2', '5% CO2 ± 0.3%', '38 mmHg ± 2mmHg', true)
    ],
    'Kinerja C.O': [
      s12KinerjaRow(6, 'section', 'Kinerja C.O', 'C.O.', 'TB'),
      s12KinerjaRow(6, 'detail', '', '2.5L/min ± 0.125L/min', '23.05°C ± 0.1 °C', true),
      s12KinerjaRow(6, 'detail', '', '5.0L/min ± 0.25L/min', '37.00°C ± 0.1 °C', true),
      s12KinerjaRow(6, 'detail', '', '10.0 L/min ± 0.5L/min', '43.00°C ± 0.1 °C', true)
    ],
    'Kinerja DM': [
      s12KinerjaRow(6, 'normal', 'Kinerja DM', 'Drop/min error ± 2%', 'Flow error ± 2%', true)
    ]
  };

  function makeS12OptionalPlaceholder(no) {
    const row = s12KinerjaRow(no, 'section', '');
    row.cells.selectable_test = true;
    return row;
  }

  function removeUnusedS12OptionalGroups(items) {
    const kept = [];
    for (let index = 0; index < items.length;) {
      const item = items[index];
      const cells = (item && item.cells) || {};
      const isOptionalGroup = S12_OPTIONAL_KINERJA_NAMES.includes(cells.test_name)
        && (cells.row_type === 'section' || cells.row_type === 'normal');

      if (!isOptionalGroup || cells.selectable_test) {
        kept.push(item);
        index++;
        continue;
      }

      let end = index + 1;
      while (end < items.length && String(items[end].no) === String(item.no)) end++;
      const group = items.slice(index, end);
      const hasResultsOrStatus = group.some(row => {
        const rowCells = (row && row.cells) || {};
        return Boolean(
          String(rowCells.hasil || '').trim()
          || String(rowCells.hasil_2 || '').trim()
          || String(rowCells.keterangan || '').trim()
        );
      });
      if (hasResultsOrStatus) kept.push(...group);
      index = end;
    }
    return kept;
  }

  const DEFAULT_S12_KINERJA_ITEMS = [
    s12KinerjaRow(1, 'section', 'Kinerja ECG'),
    ...['Lead 1', 'Lead 2', 'Lead 3', 'Lead V1', 'aVR', 'aVL', 'aVF'].map(
      name => s12KinerjaRow(1, 'detail', name, 'Active', 'Tidak Ada Noise')
    ),
    s12KinerjaRow(1, 'detail', 'RR', 'Active', '12-60 resp/min'),
    s12KinerjaRow(1, 'section', 'Kinerja Alarm Aritmia', '', '', true),
    ...[
      ['Normal 60 BPM', 'V TACH'],
      ['Bradycardia 30 BPM', 'VPB 1'],
      ['Tachycardia 120 BPM', 'R ON T'],
      ['Asystole', 'VPB 2'],
      ['Pace', 'Fusion Beats'],
      ['Bigeminy', 'Miss Beat'],
      ['Heart Block', 'Couplets'],
      ['A FIB', 'Multi Foci PVC'],
      ['V FIB', 'RUN']
    ].map(([left, right]) => s12KinerjaRow(1, 'detail', '', left, right)),
    s12KinerjaRow(2, 'normal', 'Kinerja SpO2', '90% ± 1%', '99% ± 1%', true),
    s12KinerjaRow(3, 'normal', 'Kinerja Temperatur', '37 °C ± 0.5 °C', '40 °C ± 0.5 °C', true),
    s12KinerjaRow(4, 'normal', 'Kinerja NIBP', '120/80 ± 5%', '140/90 ± 5%', true),
    s12KinerjaRow(5, 'normal', 'Kinerja BPM', '80 bpm ±1 bpm', '100 bpm ±1 bpm', true)
  ];

  function normalizeS12KinerjaItems(items) {
    if (items.some(item => item.cells && item.cells.row_type)) return items;

    const migrated = JSON.parse(JSON.stringify(DEFAULT_S12_KINERJA_ITEMS));
    const legacyByName = new Map(items.map(item => [
      String(item.cells?.test_name || '').trim().toLowerCase(),
      item
    ]));
    const getLegacy = name => legacyByName.get(name.toLowerCase());
    const copyStatus = (target, source) => {
      if (source) target.cells.keterangan = source.cells?.keterangan || source.keterangan || '';
    };
    const lines = value => String(value || '').split(/\r?\n/);
    const alarm = getLegacy('Kinerja Alarm Aritmia');
    const alarmLeft = lines(alarm?.cells?.hasil);
    const alarmRight = lines(alarm?.cells?.hasil_2);
    let activeGroup = '';
    let alarmIndex = 0;

    migrated.forEach(item => {
      const cells = item.cells;
      if (cells.row_type === 'normal') activeGroup = '';
      else if (cells.row_type === 'section') activeGroup = cells.test_name;

      if (activeGroup === 'Kinerja Alarm Aritmia') {
        if (cells.row_type === 'section') copyStatus(item, alarm);
        else {
          cells.hasil = alarmLeft[alarmIndex] || '';
          cells.hasil_2 = alarmRight[alarmIndex] || '';
          alarmIndex++;
        }
        return;
      }
      if (cells.row_type === 'normal') {
        const source = getLegacy(cells.test_name);
        if (source) {
          cells.hasil = source.cells?.hasil || '';
          cells.hasil_2 = source.cells?.hasil_2 || '';
          copyStatus(item, source);
        }
      }
    });

    S12_OPTIONAL_KINERJA_NAMES.forEach(name => {
      const source = getLegacy(name);
      if (!source) return;
      const sourceCells = source.cells || {};
      if (!String(sourceCells.hasil || '').trim()
          && !String(sourceCells.hasil_2 || '').trim()
          && !String(sourceCells.keterangan || '').trim()) return;

      const group = S12_OPTIONAL_KINERJA_TEMPLATES[name]
        .map(row => ({ ...row, cells: { ...row.cells } }));
      const groupNo = migrated.reduce((max, row) => Math.max(max, Number(row.no) || 0), 0) + 1;
      group.forEach(row => { row.no = groupNo; });
      group[0].cells.selectable_test = true;

      if (group.length > 1) {
        const leftResults = lines(sourceCells.hasil);
        const rightResults = lines(sourceCells.hasil_2);
        group.slice(1).forEach((row, index) => {
          row.cells.hasil = leftResults[index] || '';
          row.cells.hasil_2 = rightResults[index] || '';
          row.cells.keterangan = sourceCells.keterangan || '';
        });
      } else {
        group[0].cells.hasil = sourceCells.hasil || '';
        group[0].cells.hasil_2 = sourceCells.hasil_2 || '';
        group[0].cells.keterangan = sourceCells.keterangan || '';
      }
      migrated.push(...group);
    });

    return migrated;
  }

  function ensureS12RrParameter(items) {
    items.forEach(item => {
      const cells = item.cells;
      if (cells && cells.row_type === 'detail'
          && String(cells.test_name || '').trim().toUpperCase() === 'RR'
          && !String(cells.parameter_2 || '').trim()) {
        cells.parameter_2 = '12-60 resp/min';
      }
    });
    return items;
  }

  const inputStyle = 'width:100%; padding:6px 10px; font-size:0.78rem; background:#020617; border:1px solid #1E293B; border-radius:6px; color:#F1F5F9;';

  const textareaStyle = inputStyle +
    ' resize:vertical; min-height:60px;' +
    ' line-height:1.4;' +
    ' font-family:"Consolas","Courier New",monospace;' +
    ' white-space:pre-wrap;' +
    ' overflow-wrap:break-word;' +
    ' overflow-x:hidden;';

  function calcRows(str) {
    const lines = String(str || '').split('\n').length;
    return Math.max(3, lines);
  }

  // ==============================================================
  // [S12-2] Deteksi model S12
  // ==============================================================
  function isS12Model(data) {
    if (!data) return false;
    const mdl = String(data.MODEL || '').toUpperCase();
    return mdl.includes('S12');
  }

  function getS12NumberRowSpans(items) {
    return items.map((item, index) => {
      if (index > 0 && String(items[index - 1].no) === String(item.no)) return 0;
      let span = 1;
      while (index + span < items.length
          && String(items[index + span].no) === String(item.no)) span++;
      return span;
    });
  }

  function renderS12KinerjaTable(items, isView) {
    const rowSpans = getS12NumberRowSpans(items);
    const resultInput = (index, key, value) => `
      <input type="text" value="${escapeHtml(value || '')}" ${isView ? 'disabled' : ''}
        oninput="firOnPMChange(${index}, '${key}', this.value)"
        style="width:100%; min-width:70px; padding:5px 6px; border:1px solid #475569; border-radius:4px; background:#020617; color:#F1F5F9;" />`;

    const rowsHtml = items.map((item, index) => {
      const cells = item.cells || {};
      const isSection = cells.row_type === 'section';
      const isDataRow = !isSection;
      const testName = cells.selectable_test
        ? `<select ${isView ? 'disabled' : ''} onchange="firOnPMChange(${index}, 'test_name', this.value)"
              style="width:100%; padding:5px 4px; border:1px solid #475569; border-radius:4px; background:#020617; color:#F1F5F9;">
             <option value="" ${cells.test_name ? '' : 'selected'}>-- Pilih --</option>
             ${S12_OPTIONAL_KINERJA_NAMES.map(name => `<option value="${escapeHtml(name)}" ${name === cells.test_name ? 'selected' : ''}>${escapeHtml(name)}</option>`).join('')}
           </select>`
        : escapeHtml(cells.test_name || '');
      const status = cells.show_status
        ? `<select ${isView ? 'disabled' : ''} onchange="firOnPMChange(${index}, 'keterangan', this.value)"
              style="width:100%; padding:5px 4px; border:1px solid #475569; border-radius:4px; background:#020617; color:#F1F5F9;">
             ${RESULT_OPTIONS.map(option => `<option value="${escapeHtml(option.value)}" ${String(option.value) === String(cells.keterangan || '') ? 'selected' : ''}>${escapeHtml(option.label)}</option>`).join('')}
           </select>`
        : '';

      return `<tr class="${isSection ? 'pm-s12-section-row' : ''}">
        ${rowSpans[index] ? `<td rowspan="${rowSpans[index]}" style="text-align:center;">${escapeHtml(item.no)}</td>` : ''}
        <td>${testName}</td>
        <td>${escapeHtml(cells.parameter || '')}</td>
        <td>${isDataRow ? resultInput(index, 'hasil', cells.hasil) : ''}</td>
        <td>${escapeHtml(cells.parameter_2 || '')}</td>
        <td>${isDataRow ? resultInput(index, 'hasil_2', cells.hasil_2) : ''}</td>
        <td>${status}</td>
      </tr>`;
    }).join('');

    return `
      <div class="table-scroll-wrap">
        <table class="service-table pm-s12-kinerja-table">
          <colgroup>
            <col style="width:45px;"><col style="width:180px;">
            <col style="width:190px;"><col style="width:145px;">
            <col style="width:190px;"><col style="width:145px;">
            <col style="width:95px;">
          </colgroup>
          <thead><tr>
            <th>NO</th><th>UJI KINERJA UNIT</th><th>PARAMETER</th><th>HASIL UJI</th>
            <th>PARAMETER</th><th>HASIL UJI</th><th>KETERANGAN</th>
          </tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
      ${isView ? '' : `
        <div style="margin-top:8px;">
          <button class="btn-success" style="padding:5px 12px; font-size:0.78rem;" onclick="firAddPMKinerjaRow()">
            <i class="fas fa-plus"></i> Tambah Baris Kinerja Unit
          </button>
        </div>`}`;
  }

  // ==============================================================
  // FORM: Kinerja Table (model-aware)
  // ==============================================================
  function renderKinerjaTable(data) {
    const pd = data.PERFORMANCE_DATA || {};
    const isS12 = isS12Model(data);
    const defaults = isS12 ? DEFAULT_S12_KINERJA_ITEMS : DEFAULT_P15_KINERJA_ITEMS;
    const modelTag = isS12 ? 'S12' : 'P15';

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
      console.log(`[PM] Kinerja Unit kosong/placeholder (${modelTag}) — apply defaults`);
      pd.items = isS12
        ? JSON.parse(JSON.stringify(defaults))
        : [
            JSON.parse(JSON.stringify(DEFAULT_P15_ECG_ITEM)),
            ...JSON.parse(JSON.stringify(DEFAULT_P15_KINERJA_ITEMS))
          ];
    } else if (isS12) {
      pd.items = normalizeS12KinerjaItems(pd.items);
    } else if (!pd.items.some(item =>
      String((item.cells || {}).test_name || '').trim().toUpperCase() === 'KINERJA ECG'
    )) {
      pd.items.unshift(JSON.parse(JSON.stringify(DEFAULT_P15_ECG_ITEM)));
    }

    if (isS12) {
      pd.items = removeUnusedS12OptionalGroups(ensureS12RrParameter(pd.items));
      data.PERFORMANCE_DATA = pd;
      const isView = (typeof currentFirMode !== 'undefined' && currentFirMode === 'VIEW');
      return renderS12KinerjaTable(pd.items, isView);
    }

    pd.items = removeUnusedP15OptionalRows(pd.items);
    data.PERFORMANCE_DATA = pd;
    const isView = (typeof currentFirMode !== 'undefined' && currentFirMode === 'VIEW');

    const rowsHtml = pd.items.map((it, idx) => {
      const c = it.cells || {};
      const rowsL  = calcRows(c.parameter   || '');
      const rowsR  = calcRows(c.parameter_2 || '');
      const rowsHL = rowsL;
      const rowsHR = rowsR;
      return `
      <tr>
        <td style="text-align:center;">${idx + 1}</td>
        <td>${idx >= 6 || P15_SELECTABLE_KINERJA_NAMES.includes(c.test_name)
          ? `<select onchange="firOnPMChange(${idx}, 'test_name', this.value)" style="${inputStyle}">
              <option value="" ${c.test_name ? '' : 'selected'}>-- Pilih --</option>
              ${P15_SELECTABLE_KINERJA_NAMES.map(name => `<option value="${escapeHtml(name)}" ${name === c.test_name ? 'selected' : ''}>${escapeHtml(name)}</option>`).join('')}
            </select>`
          : `<input type="text" value="${escapeHtml(c.test_name || '')}" placeholder="Nama uji kinerja..."
              oninput="firOnPMChange(${idx}, 'test_name', this.value)"
              style="${inputStyle}" />`}</td>
        <td class="pm-cell-param"><textarea rows="${rowsL}"
              oninput="firOnPMChange(${idx}, 'parameter', this.value)"
              placeholder="Parameter kiri..."
              style="${textareaStyle}">${escapeHtml(c.parameter || '')}</textarea></td>
        <td class="pm-cell-hasil"><textarea rows="${rowsHL}"
              oninput="firOnPMChange(${idx}, 'hasil', this.value)"
              placeholder="Hasil uji kiri (1 baris per parameter)..."
              style="${textareaStyle}">${escapeHtml(c.hasil || '')}</textarea></td>
        <td class="pm-cell-param"><textarea rows="${rowsR}"
              oninput="firOnPMChange(${idx}, 'parameter_2', this.value)"
              placeholder="Parameter kanan..."
              style="${textareaStyle}">${escapeHtml(c.parameter_2 || '')}</textarea></td>
        <td class="pm-cell-hasil"><textarea rows="${rowsHR}"
              oninput="firOnPMChange(${idx}, 'hasil_2', this.value)"
              placeholder="Hasil uji kanan (1 baris per parameter)..."
              style="${textareaStyle}">${escapeHtml(c.hasil_2 || '')}</textarea></td>
        <td>
          <select onchange="firOnPMChange(${idx}, 'keterangan', this.value)" style="${inputStyle}">
            ${RESULT_OPTIONS.map(o => `<option value="${escapeHtml(o.value)}" ${String(o.value) === String(c.keterangan || it.keterangan || 'Lulus') ? 'selected' : ''}>${escapeHtml(o.label)}</option>`).join('')}
          </select>
        </td>
        <td style="text-align:center;">
          ${isView ? '' : `<button class="btn-danger" style="padding:3px 8px; font-size:0.7rem;" onclick="firRemovePMKinerjaRow(${idx})" title="Hapus baris"><i class="fas fa-trash"></i></button>`}
        </td>
      </tr>`;
    }).join('');

    return `
      <div class="table-scroll-wrap">
        <table class="service-table pm-kinerja-table">
          <thead>
            <tr>
              <th style="width:45px;">NO</th>
              <th style="width:170px;">UJI KINERJA UNIT</th>
              <th class="pm-col-param">PARAMETER</th>
              <th class="pm-col-hasil">HASIL UJI</th>
              <th class="pm-col-param">PARAMETER</th>
              <th class="pm-col-hasil">HASIL UJI</th>
              <th style="width:120px;">KETERANGAN</th>
              <th style="width:50px;">—</th>
            </tr>
          </thead>
          <tbody>${rowsHtml || '<tr><td colspan="8" class="c" style="color:#64748B;">Belum ada baris.</td></tr>'}</tbody>
        </table>
      </div>
      ${isView ? '' : `
        <div style="margin-top:8px;">
          <button class="btn-success" style="padding:5px 12px; font-size:0.78rem;" onclick="firAddPMKinerjaRow()">
            <i class="fas fa-plus"></i> Tambah Baris Kinerja Unit
          </button>
        </div>`}
    `;
  }

  window.firOnPMChange = function (idx, key, val) {
    if (!currentFirData || !currentFirData.PERFORMANCE_DATA || !currentFirData.PERFORMANCE_DATA.items[idx]) return;
    const item = currentFirData.PERFORMANCE_DATA.items[idx];
    if (!item.cells) item.cells = {};
    item.cells[key] = val;

    if (key === 'test_name' && isS12Model(currentFirData) && item.cells.selectable_test) {
      const items = currentFirData.PERFORMANCE_DATA.items;
      const groupNo = item.no;
      let end = idx + 1;
      while (end < items.length && String(items[end].no) === String(groupNo)) end++;

      const selectedTemplate = S12_OPTIONAL_KINERJA_TEMPLATES[val];
      const replacement = selectedTemplate
        ? selectedTemplate.map(row => ({ ...row, no: groupNo, cells: { ...row.cells } }))
        : [makeS12OptionalPlaceholder(groupNo)];
      if (selectedTemplate) replacement[0].cells.selectable_test = true;
      items.splice(idx, end - idx, ...replacement);
      renderFirModal({ SN_PRODUKSI: currentFirData.SN_PRODUKSI });
      return;
    }

    if (key === 'test_name' && P15_SELECTABLE_KINERJA_NAMES.includes(val) && !isS12Model(currentFirData)) {
      const template = P15_KINERJA_TEMPLATES.find(candidate =>
        candidate.cells.test_name === val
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

  window.firAddPMKinerjaRow = function () {
    if (!currentFirData.PERFORMANCE_DATA) {
      currentFirData.PERFORMANCE_DATA = { layout: 'simple', columns: [], items: [] };
    }
    if (!Array.isArray(currentFirData.PERFORMANCE_DATA.items)) {
      currentFirData.PERFORMANCE_DATA.items = [];
    }

    const items = currentFirData.PERFORMANCE_DATA.items;
    if (isS12Model(currentFirData)) {
      const maxNo = items.reduce((max, row) => Math.max(max, Number(row.no) || 0), 0);
      items.push(makeS12OptionalPlaceholder(maxNo + 1));
    } else {
      const idx = items.length;
      items.push({
        no: idx + 1,
        cells: { test_name: '', parameter: '', hasil: '', parameter_2: '', hasil_2: '', keterangan: 'Lulus' },
        keterangan: 'Lulus'
      });
    }
    renderFirModal({ SN_PRODUKSI: currentFirData.SN_PRODUKSI });
  };

  // ==============================================================
  // PRINT: Kinerja Table (model-agnostic)
  // ==============================================================
  function printKinerjaTable(f, selectedItems) {
    const perf = f.PERFORMANCE_DATA || f.PERFORMANCE_TESTS || f.performance_data || {};
    let items = perf.items || perf.ITEMS || [];

    const renderMultiline = (str) => {
      if (!str) return '';
      return String(str).split('\n').map(line => escapeHtml(line)).join('<br/>');
    };

    if (isS12Model(f)) {
      items = removeUnusedS12OptionalGroups(
        ensureS12RrParameter(normalizeS12KinerjaItems(items))
      );
      const rowSpans = getS12NumberRowSpans(items);
      const rowsHtml = items.map((item, index) => {
        const cells = item.cells || {};
        const status = cells.show_status
          ? (cells.keterangan || item.keterangan || '')
          : '';
        return `<tr>
          ${rowSpans[index] ? `<td class="c" rowspan="${rowSpans[index]}">${escapeHtml(item.no)}</td>` : ''}
          <td>${escapeHtml(cells.test_name || '')}</td>
          <td>${renderMultiline(cells.parameter || '')}</td>
          <td class="c">${renderMultiline(cells.hasil || '')}</td>
          <td>${renderMultiline(cells.parameter_2 || '')}</td>
          <td class="c">${renderMultiline(cells.hasil_2 || '')}</td>
          <td class="c">${escapeHtml(status)}</td>
        </tr>`;
      }).join('');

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

    items = selectedItems || getP15KinerjaItems(f);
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
  // REGISTER — unified P15 + S12
  // ==============================================================
  window.FIR.register('PATIENT MONITOR', {
    key: 'PATIENT MONITOR',
    aliases: [
      'PM P15', 'P15', 'PATIENT MONITOR P15', 'PM-P15', 'MONITOR P15',
      'PM S12', 'S12', 'PATIENT MONITOR S12', 'PM-S12', 'MONITOR S12'
    ],
    models: ['PM P15', 'P15', 'PM S12', 'S12'],

    renderKinerjaForm(data, mode, sectionNum) {
      let html = '';
      let n = sectionNum;
      html += firSection('Kinerja Unit', renderKinerjaTable(data), n++);
      return { html, nextNum: n };
    },

    printDocument(f, template) {
      const h = window.FIR.printHelpers;
      const page1 = h.wrapPage(
        h.alatUji(f) + h.kondisi(f) + h.electrical(f, template)
      );
      let reportPages;
      if (isS12Model(f)) {
        reportPages = h.wrapPage(
          h.functionUnit(f) + printKinerjaTable(f) + h.conclusion(f, template) + h.ttd(f, template)
        );
      } else {
        const performanceItems = getP15KinerjaItems(f);
        const ecgItems = performanceItems.filter(it =>
          String((it.cells || {}).test_name || '').trim().toUpperCase() === 'KINERJA ECG'
        );
        const otherPerformanceItems = performanceItems.filter(it =>
          String((it.cells || {}).test_name || '').trim().toUpperCase() !== 'KINERJA ECG'
        );
        reportPages =
          h.wrapPage(h.functionUnit(f) + printKinerjaTable(f, ecgItems)) +
          h.wrapPage(printKinerjaTable(f, otherPerformanceItems)) +
          h.wrapPage(h.conclusion(f, template) + h.ttd(f, template));
      }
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
          <tbody><tr><td>${page1}${reportPages}</td></tr></tbody>
        </table>`,
        printHeaderFooter
      );
    }
  });

  // ==============================================================
  // AUTO-INJECT PATCH — model-aware
  // ==============================================================
  (function patchRenderFirModalForPM() {
    function install() {
      if (typeof window.renderFirModal !== 'function') {
        return setTimeout(install, 50);
      }
      if (window.renderFirModal._pm_patched) return;

      const origRenderFirModal = window.renderFirModal;

      const patched = function (snRow) {
        try {
          if (typeof currentFirData !== 'undefined' && currentFirData && currentFirData.PRODUCT_NAME) {
            const prod = String(currentFirData.PRODUCT_NAME).toUpperCase();
            const mdl  = String(currentFirData.MODEL || '').toUpperCase();
            const isPM = prod.includes('PATIENT MONITOR');
            const isView = (typeof currentFirMode !== 'undefined' && currentFirMode === 'VIEW');

            if (isPM && !isView) {
              const isS12 = mdl.includes('S12');
              const funcDefaults = isS12 ? DEFAULT_S12_FUNCTION_ITEMS : DEFAULT_P15_FUNCTION_ITEMS;
              const targetLen = funcDefaults.length;
              const modelTag = isS12 ? 'S12' : 'P15';

              if (!isS12 && currentFirMode === 'CREATE' && !currentFirData.__p15TemplateDefaultsApplied) {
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
                currentFirData.FUNCTION_CHECKS = funcDefaults.map(x => ({ ...x, hasil: '' }));
                console.log(`[PM] Auto-inject FUNCTION_CHECKS defaults (${targetLen} item, ${modelTag})`);
              }

              const es = currentFirData.ELECTRICAL_SAFETY;
              if (!Array.isArray(es) || es.length < 20) {
                currentFirData.ELECTRICAL_SAFETY = DEFAULT_ELECTRICAL_ITEMS.map(x => ({ ...x, hasil: '' }));
                console.log('[PM] Auto-inject ELECTRICAL_SAFETY defaults (20 item)');
              }
            }
          }
        } catch (e) {
          console.warn('[PM] auto-inject error:', e.message);
        }

        return origRenderFirModal.call(this, snRow);
      };

      patched._pm_patched = true;
      window.renderFirModal = patched;
      console.log('[PM] renderFirModal patched — auto-inject enabled (P15 + S12)');
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', install);
    } else {
      install();
    }
  })();

})();

// ================================================================
// EVENT HANDLERS
// ================================================================
window.firRemovePMKinerjaRow = function (idx) {
  if (!currentFirData.PERFORMANCE_DATA || !Array.isArray(currentFirData.PERFORMANCE_DATA.items)) return;
  if (!confirm('Hapus baris ini?')) return;
  currentFirData.PERFORMANCE_DATA.items.splice(idx, 1);
  currentFirData.PERFORMANCE_DATA.items.forEach((r, i) => { r.no = i + 1; });
  renderFirModal({ SN_PRODUKSI: currentFirData.SN_PRODUKSI });
};