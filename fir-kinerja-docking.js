// ================================================================
// FIR KINERJA — SMW DOCKING STATION (DS100)
// ----------------------------------------------------------------
// Karakteristik khusus Docking Station (beda dari IP/SP/ECG):
//   • TIDAK ada tabel "Kinerja Unit" (tidak ada volumetric / occlusion test)
//   • Semua pemeriksaan ada di section "Pemeriksaan Fungsi Unit"
//     (7 item) + Keselamatan Listrik (10 item) — sesuai dokumen C.13
//   • Print: 2 halaman (evidence | conclusion + ttd), konsisten dengan
//     handler IP/SP/ECG.
//
// Changelog:
//   [DOCK-1] File baru — handler untuk SMW DOCKING STATION
//   [DOCK-2] Auto-inject 7 FUNCTION_CHECKS default (sesuai C.13)
//            via patch window.renderFirModal — supaya section
//            "Pemeriksaan Fungsi Unit" langsung terisi saat CREATE.
//   [DOCK-3] [V92] aliases untuk deterministic matching di FIR.find():
//            'IP SP DOCKING STATION', 'DOCKING STATION', 'DOCKING', dsb.
//            (DB pakai "IP SP DOCKING STATION", dokumen pakai
//             "SMW DOCKING STATION")
//   [DOCK-4] renderKinerjaForm return kosong → tidak render section
//            "Kinerja Unit" (memang tidak ada di dokumen C.13).
// ================================================================
console.log('%c[FIR KINERJA] Docking Station handler loaded', 'background:#0EA5E9; color:#fff; padding:2px 6px; border-radius:3px;');

(function () {

  const DEFAULT_DOCK_TEST_INSTRUMENTS = [
    { no: 1, nama: 'ESA 612', sn: '6452018' }
  ];

  const DEFAULT_DOCK_ELECTRICAL_ITEMS = [
    { no: 1, parameter: 'Main Voltage',
             spesifikasi: '220 ± 10% V' },
    { no: 2, parameter: 'Current Amp',
             spesifikasi: '-' },
    { no: 3, parameter: 'Protective Earth Resistance',
             spesifikasi: '≤ 0.2 Ω' },
    { no: 4, parameter: 'Insulation Resistance',
             spesifikasi: '≥ 20 MΩ' },
    { no: 5, parameter: 'Earth Leakage Current Normal Polarity',
             spesifikasi: '≤ 500 µA' },
    { no: 6, parameter: 'Earth Leakage Current Reverse Polarity',
             spesifikasi: '≤ 500 µA' },
    { no: 7, parameter: 'Enclosure Leakage Current Normal Polarity Open Earth',
             spesifikasi: '≤ 100 µA' },
    { no: 8, parameter: 'Enclosure Leakage Current Normal Polarity Close Earth',
             spesifikasi: '≤ 100 µA' },
    { no: 9, parameter: 'Enclosure Leakage Current Reverse Polarity Open Earth',
             spesifikasi: '≤ 100 µA' },
    { no: 10, parameter: 'Enclosure Leakage Current Reverse Polarity Close Earth',
             spesifikasi: '≤ 100 µA' }
  ];

  // ==============================================================
  // [DOCK-2] DEFAULT FUNGSI UNIT untuk SMW DOCKING STATION
  // Sesuai dokumen C.13 FIR Docking Station (7 item)
  // ==============================================================
  const DEFAULT_DOCK_FUNCTION_ITEMS = [
    { no: 1, parameter: 'Fungsi Power On/Off unit',
             spesifikasi: 'Unit dapat dinyalakan dan dinon-aktifkan' },
    { no: 2, parameter: 'Kondisi Fisik & Slot Docking',
             spesifikasi: 'Bersih, tidak rusak, pogo pin bagus' },
    { no: 3, parameter: 'Indikator LED / Display',
             spesifikasi: 'Menyala normal' },
    { no: 4, parameter: 'Kondisi Fisik Baterai',
             spesifikasi: 'Tidak Bocor atau Menggembung' },
    { no: 5, parameter: 'Fungsi Charging',
             spesifikasi: 'Berfungsi saat Charging dan Baterai terisi saat Power Cord tersambung' },
    { no: 6, parameter: 'Koneksi Data / Deteksi Alat',
             spesifikasi: 'Pump mendeteksi koneksi dengan docking (dan sebaliknya)' },
    { no: 7, parameter: 'Brosur + SOP + Kartu Garansi Docking Station tersedia dalam packaging unit',
             spesifikasi: 'Tersedia' }
  ];

  // ==============================================================
  // REGISTER HANDLER
  // [DOCK-3] aliases — cover DB ("IP SP DOCKING STATION")
  //          dan dokumen ("SMW DOCKING STATION")
  // ==============================================================
  window.FIR.register('SMW DOCKING STATION', {
    key: 'SMW DOCKING STATION',
    aliases: [
      'IP SP DOCKING STATION',   // ← dari DB production_fir
      'DOCKING STATION',
      'DOCKING',
      'SMW DS100',
      'DS100',
      'SMW DOCK',
      'IP SP DOCKING'
    ],
    models: ['SMW DS100', 'DS100', 'IP SP DOCKING STATION'],

    // ============================================================
    // [DOCK-4] Tidak ada Kinerja Unit khusus untuk Docking Station
    //          → return html kosong agar section tidak dirender
    // ============================================================
    renderKinerjaForm(data, mode, sectionNum) {
      return { html: '', nextNum: sectionNum };
    },

    // ============================================================
    // PRINT: 2 halaman A4 — konsisten dengan IP/SP/ECG
    //   Page 1: Header + Alat Uji + Kondisi + Keselamatan Listrik + Fungsi Unit
    //   Page 2: Header + Kesimpulan + TTD
    // (Dokumen C.13 bisa muat 1 halaman karena visual saja; di HTML
    //  dengan 10 electrical + 7 function rows, 2 halaman lebih aman)
    // ============================================================
    printDocument(f, template) {
      const h = window.FIR.printHelpers;
      const snCustomer = f.SN_CUSTOMER || f.sn_customer || '';
      const snProduk = f.SN_PRODUK || f.sn_produk || f.SN_PRODUKSI || f.sn_produksi || snCustomer;
      let dockingHeader = h.header(f).replace('SN CUSTOMER', 'SN PRODUK');
      if (typeof escapeHtml === 'function') {
        dockingHeader = dockingHeader.replace(escapeHtml(snCustomer || '-'), escapeHtml(snProduk || '-'));
      }

      const page1 = h.wrapPage(
        h.alatUji(f) +
        h.kondisi(f) +
        h.electrical(f, template) +
        h.functionUnit(f)
      );

      const page2 = h.wrapPage(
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
            content: "Halaman " counter(page) " dari " counter(pages);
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
          <thead><tr><td>${dockingHeader}</td></tr></thead>
          <tbody><tr><td>${page1}${page2}</td></tr></tbody>
        </table>`,
        printHeaderFooter
      );
    }
  });

  // ==============================================================
  // [DOCK-2] AUTO-INJECT: Patch window.renderFirModal
  // Pastikan section "Pemeriksaan Fungsi Unit" selalu terisi
  // 7 default item untuk produk Docking Station saat CREATE/EDIT.
  // ==============================================================
  (function patchRenderFirModalForDocking() {
    function install() {
      if (typeof window.renderFirModal !== 'function') {
        return setTimeout(install, 50);
      }
      if (window.renderFirModal._docking_patched) return;

      const origRenderFirModal = window.renderFirModal;

      const patched = function (snRow) {
        try {
          if (typeof currentFirData !== 'undefined' && currentFirData && currentFirData.PRODUCT_NAME) {
            const prod = String(currentFirData.PRODUCT_NAME).toUpperCase();
            const isDocking = prod.includes('DOCKING');

            // Jangan modifikasi saat VIEW (data submitted lama)
            const isView = (typeof currentFirMode !== 'undefined' && currentFirMode === 'VIEW');

            if (isDocking && !isView) {
              if (currentFirMode === 'CREATE' && !currentFirData.__dockingTemplateDefaultsApplied) {
                if (!Array.isArray(currentFirData.TEST_INSTRUMENTS) || currentFirData.TEST_INSTRUMENTS.length === 0) {
                  currentFirData.TEST_INSTRUMENTS = JSON.parse(JSON.stringify(DEFAULT_DOCK_TEST_INSTRUMENTS));
                }
                currentFirData.__dockingTemplateDefaultsApplied = true;
              }

              if (!Array.isArray(currentFirData.TEST_INSTRUMENTS) || currentFirData.TEST_INSTRUMENTS.length === 0) {
                currentFirData.TEST_INSTRUMENTS = JSON.parse(JSON.stringify(DEFAULT_DOCK_TEST_INSTRUMENTS));
              }
              currentFirData.ENV_CONDITIONS = {
                ...(currentFirData.ENV_CONDITIONS || {}),
                suhu_awal: currentFirData.ENV_CONDITIONS?.suhu_awal || '25',
                suhu_akhir: currentFirData.ENV_CONDITIONS?.suhu_akhir || '25',
                hum_awal: currentFirData.ENV_CONDITIONS?.hum_awal || '50 % RH',
                hum_akhir: currentFirData.ENV_CONDITIONS?.hum_akhir || '50 % RH'
              };

              const fc = currentFirData.FUNCTION_CHECKS;
              if (!Array.isArray(fc) || fc.length === 0) {
                // Inject 7 item default Docking
                currentFirData.FUNCTION_CHECKS = DEFAULT_DOCK_FUNCTION_ITEMS.map(x => ({
                  ...x,
                  hasil: ''
                }));
                console.log('[Docking] Auto-inject FUNCTION_CHECKS defaults (7 item)');
              }

              const es = currentFirData.ELECTRICAL_SAFETY;
              const needsElectricalDefaults = !Array.isArray(es)
                || es.length !== DEFAULT_DOCK_ELECTRICAL_ITEMS.length
                || es.some((row, i) => {
                  const expected = DEFAULT_DOCK_ELECTRICAL_ITEMS[i];
                  return !row || row.no !== expected.no
                    || String(row.parameter || '').trim() !== expected.parameter
                    || String(row.spesifikasi || '').trim() !== expected.spesifikasi;
                });
              if (needsElectricalDefaults) {
                currentFirData.ELECTRICAL_SAFETY = DEFAULT_DOCK_ELECTRICAL_ITEMS.map(x => ({
                  ...x,
                  hasil: ''
                }));
                console.log('[Docking] Auto-inject ELECTRICAL_SAFETY defaults (10 item)');
              }
            }
          }
        } catch (e) {
          console.warn('[Docking] auto-inject FUNCTION_CHECKS error:', e.message);
        }

        return origRenderFirModal.call(this, snRow);
      };

      patched._docking_patched = true;
      window.renderFirModal = patched;
      console.log('[Docking] renderFirModal patched — auto-inject FUNCTION_CHECKS enabled');
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', install);
    } else {
      install();
    }
  })();

})();