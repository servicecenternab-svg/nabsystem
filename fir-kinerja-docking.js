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
              const fc = currentFirData.FUNCTION_CHECKS;
              if (!Array.isArray(fc) || fc.length === 0) {
                // Inject 7 item default Docking
                currentFirData.FUNCTION_CHECKS = DEFAULT_DOCK_FUNCTION_ITEMS.map(x => ({
                  ...x,
                  hasil: ''
                }));
                console.log('[Docking] Auto-inject FUNCTION_CHECKS defaults (7 item)');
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