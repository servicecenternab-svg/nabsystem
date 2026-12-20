// ================================================================
// FIR ENGINE v9.3.2 — Multi-product FIR
// ----------------------------------------------------------------
// File ini berisi SEMUA yang sama untuk semua produk:
//   - Form modal (header, alat uji, env, keselamatan listrik, fungsi,
//     kesimpulan, tanda tangan)
//   - Save Draft / Submit FIR
//   - Print dispatcher (memanggil handler.printDocument)
//   - Load FIR list di halaman Production
//
// Changelog v9.3.2:
//   [V94-1] Validasi tiga tahap dipindahkan dari render Informasi Unit
//           ke submitFir() agar form tampil normal pada semua produk.
//
// Changelog v9.3.1:
//   [V93-4] firResolveSignatureSlots() — merge template.signature_slots
//           dengan default. Subtitle TTD (QC Staff / QC Manager / QA)
//           TIDAK AKAN kosong meski template DB tidak lengkap.
//           Diterapkan di renderSectionSignature() (form) + ttd() (print).
//
// Changelog v9.3:
//   [V93-1] renderSectionElectrical() — HAPUS kolom PARAF PENGUJI
//   [V93-2] FIR.printHelpers.electrical() — HAPUS kolom PARAF PENGUJI
//   [V93-3] firOnElecParafChange() — no-op untuk backward compat
//
// Changelog v9.2:
//   [V92-1] FIR.register() — support handler.aliases[]
//   [V92-2] FIR.find()     — 4-priority deterministic lookup
//   [V92-3] FIR.diagnose() + FIR.check()
//   [V92-4] Error message informatif
//
// Changelog v9.1:
//   [V91-1..10] Lihat riwayat — SN CUSTOMER, FAIL_REASON, dll.
// ================================================================
console.log('%c[FIR v9.3.1] Engine loaded — multi-product FIR', 'background:#10B981; color:#fff; padding:4px 8px; border-radius:4px; font-weight:bold; font-size:14px;');

// ================================================================
// GLOBAL STATE
// ================================================================
let currentFirSnId = null;
let currentFirData = null;
let currentFirTemplate = null;
let currentFirMode = 'CREATE';
let currentFirStage = 1;
let currentFirAllowAllStages = false;
let firTimerInterval = null;

// ================================================================
// REGISTRY — handler per-produk
// ================================================================
window.FIR = window.FIR || { registry: {}, aliases: {}, printHelpers: {}, utils: {} };

window.FIR.register = function (productName, handler) {
  const key = String(productName || '').toUpperCase().trim();
  if (!key) {
    console.warn('[FIR] register() dipanggil tanpa key — diabaikan');
    return;
  }

  this.registry[key] = handler;

  const aliases = Array.isArray(handler.aliases) ? handler.aliases : [];
  aliases.forEach(alias => {
    const a = String(alias || '').toUpperCase().trim();
    if (a && a !== key) {
      this.aliases[a] = key;
      console.log(`[FIR]   ├─ alias "${a}" → "${key}"`);
    }
  });

  const models = Array.isArray(handler.models) ? handler.models.join(', ') : '(no models)';
  console.log(`[FIR] Handler registered: "${key}" · models: ${models}`);
};

window.FIR.find = function (productName, model) {
  const key = String(productName || '').toUpperCase().trim();
  const mdl = String(model || '').toUpperCase().trim();
  const validMdl = mdl && mdl !== '-' && mdl !== 'NULL';

  if (key && this.registry[key]) return this.registry[key];

  if (key && this.aliases[key]) {
    const canonical = this.aliases[key];
    if (this.registry[canonical]) {
      console.log(`[FIR] match by ALIAS: "${key}" → "${canonical}"`);
      return this.registry[canonical];
    }
  }

  if (validMdl) {
    for (const k of Object.keys(this.registry)) {
      const h = this.registry[k];
      if (!Array.isArray(h.models)) continue;
      for (const m of h.models) {
        if (String(m || '').toUpperCase().trim() === mdl) {
          console.log(`[FIR] match by MODEL (exact): "${mdl}" → handler "${k}"`);
          return h;
        }
      }
    }
  }

  if (validMdl) {
    for (const k of Object.keys(this.registry)) {
      const h = this.registry[k];
      if (!Array.isArray(h.models)) continue;
      for (const m of h.models) {
        const mm = String(m || '').toUpperCase().trim();
        if (mm.length >= 4 && (mm.includes(mdl) || mdl.includes(mm))) {
          console.log(`[FIR] match by MODEL (partial): "${mdl}" ~ "${mm}" → handler "${k}"`);
          return h;
        }
      }
    }
  }

  console.warn(
    `[FIR] NO HANDLER untuk product="${key}" model="${mdl}"\n` +
    `     Handlers terdaftar: ${Object.keys(this.registry).join(', ') || '(kosong)'}\n` +
    `     Aliases           : ${Object.keys(this.aliases).join(', ')  || '(kosong)'}`
  );
  return null;
};

window.FIR.diagnose = function () {
  console.group('%c[FIR] Registry Diagnostics', 'background:#0EA5E9; color:#fff; padding:2px 6px; border-radius:3px;');
  const keys = Object.keys(this.registry);
  if (keys.length === 0) {
    console.warn('  Tidak ada handler terdaftar.');
  } else {
    keys.forEach(k => {
      const h = this.registry[k];
      console.group(`📦 ${k}`);
      console.log('  models  :', (h.models || []).join(', ') || '(none)');
      console.log('  aliases :', (h.aliases || []).join(', ') || '(none)');
      console.log('  methods :',
        ['renderKinerjaForm', 'printDocument']
          .filter(m => typeof h[m] === 'function')
          .join(', ') || '(none)'
      );
      console.groupEnd();
    });
  }
  const aliasKeys = Object.keys(this.aliases);
  if (aliasKeys.length) {
    console.group('🔗 Aliases');
    aliasKeys.forEach(a => console.log(`  "${a}" → "${this.aliases[a]}"`));
    console.groupEnd();
  }
  console.groupEnd();
};

window.FIR.check = function (productName, model) {
  const h = this.find(productName, model);
  if (!h) {
    console.warn(`❌ NO MATCH for "${productName}" / "${model || '-'}"`);
    return null;
  }
  const matchedKey = Object.keys(this.registry).find(k => this.registry[k] === h);
  console.log(`✅ Matched: "${productName}" / "${model || '-'}" → handler "${matchedKey}"`);
  return h;
};

// ================================================================
// FALLBACK UTILS
// ================================================================
window.escapeHtml = window.escapeHtml || function (str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
};
window.toUpper = window.toUpper || function (obj) {
  if (!obj) return obj;
  const out = {};
  Object.keys(obj).forEach(k => { out[k.toUpperCase()] = obj[k]; });
  return out;
};
window.throwIf = window.throwIf || function (err) {
  if (err) throw new Error(err.message || JSON.stringify(err));
};
window.nowIso = window.nowIso || function () { return new Date().toISOString(); };
window.showLoading = window.showLoading || function () {
  const o = document.getElementById('loadingOverlay');
  if (o) o.style.display = 'flex';
};
window.hideLoading = window.hideLoading || function () {
  const o = document.getElementById('loadingOverlay');
  if (o) o.style.display = 'none';
};
window.showMessage = window.showMessage || function (text, type) {
  console.log(`[FIR][${type || 'info'}] ${text}`);
};

// ================================================================
// STANDARD NOTES
// ================================================================
const FIR_STANDARD_NOTES =
  'Nilai ketidakpastian pengukuran dinyatakan pada tingkat kepercayaan 95%, dengan faktor cakupan k=2\n' +
  'Nilai sebenarnya adalah Pembacaan Alat (PA) ditambah koreksi\n' +
  'Dokumen ini merupakan laporan hasil pengujian internal pabrik dan bukan sertifikat kalibrasi terakreditasi.\n' +
  'Pengujian dilakukan menggunakan alat ukur yang memiliki ketertelusuran ke standar melalui laboratorium terakreditasi Komite Akreditasi Nasional.';

function firResolveDefaultNotes(template) {
  if (template && typeof template.default_notes === 'string') {
    const t = template.default_notes.trim();
    if (t) return template.default_notes;
  }
  return FIR_STANDARD_NOTES;
}

function firParseTemplateJson(raw) {
  if (!raw) return null;
  if (typeof raw === 'string') {
    try { return JSON.parse(raw); } catch (e) {
      console.warn('[FIR] template_json gagal di-parse:', e.message);
      return null;
    }
  }
  return raw;
}

// ================================================================
// [V93-4] SIGNATURE SLOTS — selalu ada role + subtitle
// Merge template.signature_slots dengan default:
//   - jika template kosong/tidak lengkap → fallback terisi
//   - jika template punya custom subtitle → CUSTOM MENANG
// Tujuan: subtitle TTD tidak pernah kosong, tapi custom tetap terjaga.
// ================================================================
function firResolveSignatureSlots(template) {
  const DEFAULT_SLOTS = [
    { role: 'Disusun Oleh',   subtitle: 'QC Staff'   },
    { role: 'Diperiksa Oleh', subtitle: 'QC Manager' },
    { role: 'Disetujui Oleh', subtitle: 'QA'         }
  ];

  const tplSlots = (template && Array.isArray(template.signature_slots) && template.signature_slots.length > 0)
    ? template.signature_slots
    : [];

  return DEFAULT_SLOTS.map((def, i) => {
    const tpl = tplSlots[i] || {};
    return {
      role:     (String(tpl.role     || '')).trim() || def.role,
      subtitle: (String(tpl.subtitle || '')).trim() || def.subtitle
    };
  });
}

// ================================================================
// CSS INJECTION untuk form modal
// ================================================================
(function injectFirCss() {
  if (document.getElementById('firCssOverride')) return;
  const style = document.createElement('style');
  style.id = 'firCssOverride';
  style.textContent = `
    #firModalBody .service-table { white-space: normal !important; table-layout: auto; width: 100%; }
    #firModalBody .service-table thead th { white-space: normal !important; word-wrap: break-word; font-size: 0.7rem; padding: 6px 8px; line-height: 1.3; }
    #firModalBody .service-table td { white-space: normal !important; word-wrap: break-word; vertical-align: top; padding: 6px 8px; font-size: 0.75rem; line-height: 1.4; }
    #firModalBody .service-table input, #firModalBody .service-table textarea, #firModalBody .service-table select { min-width: 60px; }
    #firModalBody .service-table .col-wrap { white-space: normal !important; word-wrap: break-word; max-width: 280px; }
    #firModalBody .table-scroll-wrap { overflow-x: auto; -webkit-overflow-scrolling: touch; }
  `;
  document.head.appendChild(style);
})();

// ================================================================
// FORM PRIMITIVES
// ================================================================
function firSection(title, content, number) {
  return `
    <div style="margin-bottom:1.25rem; background:rgba(15,23,42,0.5); border:1px solid #334155; border-radius:12px; overflow:hidden;">
      <div style="padding:0.6rem 1rem; background:linear-gradient(135deg,#1E40AF,#1E3A8A); color:#fff; font-weight:600; font-size:0.85rem;">
        <span style="color:#FCD34D;">${number}.</span> ${title}
      </div>
      <div style="padding:1rem;">${content}</div>
    </div>
  `;
}

function firInput(id, value, opts = {}) {
  const disabled = currentFirMode === 'VIEW' ? 'disabled' : '';
  const placeholder = opts.placeholder || '';
  const type = opts.type || 'text';
  const style = opts.style || 'width:100%; padding:6px 10px; font-size:0.8rem; background:#020617; border:1px solid #1E293B; border-radius:6px; color:#F1F5F9;';
  const onInput = opts.onInput ? `oninput="${opts.onInput}"` : '';
  return `<input type="${type}" id="${id}" value="${escapeHtml(value)}" placeholder="${escapeHtml(placeholder)}" ${disabled} ${onInput} style="${style}" />`;
}

function firSelect(id, value, options, onchange, opts = {}) {
  const disabled = currentFirMode === 'VIEW' ? 'disabled' : '';
  const style = opts.style || 'width:100%; padding:6px 10px; font-size:0.8rem; background:#020617; border:1px solid #1E293B; border-radius:6px; color:#F1F5F9;';
  const optsHtml = options.map(o => {
    const selected = (String(o.value) === String(value || '')) ? 'selected' : '';
    return `<option value="${escapeHtml(o.value)}" ${selected}>${escapeHtml(o.label)}</option>`;
  }).join('');
  return `<select id="${id}" ${disabled} onchange="${onchange}" style="${style}">${optsHtml}</select>`;
}

// ================================================================
// HELPER: Normalisasi PERFORMANCE_DATA
// ================================================================
function firNormalizePerfData(perfData) {
  if (!perfData || typeof perfData !== 'object') {
    return { layout: 'simple', columns: [], items: [] };
  }
  return {
    layout: perfData.layout || 'simple',
    columns: Array.isArray(perfData.columns) ? perfData.columns : [],
    items: (Array.isArray(perfData.items) ? perfData.items : []).map((it, idx) => ({
      no: it.no || (idx + 1),
      cells: { ...(it.cells || {}) },
      spec: it.spec || it.toleransi || '',
      hasil_ukur: it.hasil_ukur || '',
      toleransi: it.toleransi || '5',
      hasil_pengujian: it.hasil_pengujian || 'Lulus',
      keterangan: it.keterangan || ''
    }))
  };
}

// ================================================================
// HELPER: Normalisasi data FIR dari DB
// ================================================================
function firNormalizeFromDb(row) {
  if (!row) return null;
  const d = toUpper(row);
  d.PREPARED_BY = 'Ummi Hanniq';

  if (d.PERFORMANCE_TESTS !== undefined && d.PERFORMANCE_DATA === undefined) {
    d.PERFORMANCE_DATA = d.PERFORMANCE_TESTS;
  }
  d.PERFORMANCE_DATA = firNormalizePerfData(d.PERFORMANCE_DATA);

  if (!Array.isArray(d.OCCLUSION_TEST))    d.OCCLUSION_TEST = [];
  if (!Array.isArray(d.TEST_INSTRUMENTS))  d.TEST_INSTRUMENTS = [];
  if (!Array.isArray(d.ELECTRICAL_SAFETY)) d.ELECTRICAL_SAFETY = [];
  if (!Array.isArray(d.FUNCTION_CHECKS))   d.FUNCTION_CHECKS = [];
  if (!d.ENV_CONDITIONS || typeof d.ENV_CONDITIONS !== 'object') d.ENV_CONDITIONS = {};

  d.SN_CUSTOMER = d.SN_CUSTOMER || '';
  d.FAIL_REASON = d.FAIL_REASON || '';
  d.STAGE_DATA = d.STAGE_DATA && typeof d.STAGE_DATA === 'object'
    ? d.STAGE_DATA
    : { active_stage: 1, stages: {} };
  if (!d.STAGE_DATA.stages || typeof d.STAGE_DATA.stages !== 'object') d.STAGE_DATA.stages = {};

  return d;
}

function firGetProductionRequests() {
  return (typeof productionRequests !== 'undefined' && Array.isArray(productionRequests))
    ? productionRequests : [];
}

// ================================================================
// FETCH TEMPLATE dari master_fir_template
// ================================================================
async function fetchFirTemplate(productName, model) {
  const baseName  = String(productName || '').replace(/\s*\(.*?\)\s*/g, '').trim();
  const baseModel = String(model || '').trim();

  if (baseModel) {
    try {
      const { data, error } = await sb.from('master_fir_template')
        .select('*')
        .ilike('product_name', baseName)
        .ilike('model', baseModel)
        .eq('status', 'Aktif')
        .limit(1);
      if (!error && data && data.length > 0) {
        console.log('[FIR] template match: product + model');
        const parsed = firParseTemplateJson(data[0].template_json);
        if (parsed) return parsed;
      }
    } catch (e) {
      console.warn('[FIR] match by model gagal:', e.message);
    }
  }

  try {
    const { data, error } = await sb.from('master_fir_template')
      .select('*')
      .ilike('product_name', baseName)
      .eq('status', 'Aktif')
      .limit(1);
    if (!error && data && data.length > 0) {
      console.log('[FIR] template match: product only');
      const parsed = firParseTemplateJson(data[0].template_json);
      if (parsed) return parsed;
    }
  } catch (e) {
    console.warn('[FIR] fetchFirTemplate:', e.message);
  }

  console.warn('[FIR] template kosong — pakai struktur minimal + standard notes');
  return {
    instruments: [],
    default_env: { suhu_awal: '25°C', suhu_akhir: '25°C', hum_awal: '60 % RH', hum_akhir: '60 % RH' },
    electrical_safety: { enabled: true, items: [] },
    function_unit: { enabled: true, items: [] },
    signature_slots: [
      { role: "Disusun Oleh", subtitle: "QC Staff" },
      { role: "Diperiksa Oleh", subtitle: "QC Manager" },
      { role: "Disetujui Oleh", subtitle: "QA" }
    ],
    default_notes: FIR_STANDARD_NOTES
  };
}

// ================================================================
// GENERIC FORM SECTIONS
// ================================================================
function renderSectionHeader(n) {
  const d = currentFirData;
  const content = `
    <div class="grid-pro">
      <div class="input-group"><label>NAMA PRODUK</label>${firInput('firProductName', d.PRODUCT_NAME, { onInput:'currentFirData.PRODUCT_NAME = this.value', style:'width:100%; padding:6px 10px; font-size:0.8rem; background:#0F172A; border:1px solid #1E293B; border-radius:6px; color:#93C5FD;' })}</div>
      <div class="input-group"><label>MODEL</label>${firInput('firModel', d.MODEL, { onInput:'currentFirData.MODEL = this.value', style:'width:100%; padding:6px 10px; font-size:0.8rem; background:#0F172A; border:1px solid #1E293B; border-radius:6px; color:#93C5FD;' })}</div>
      <div class="input-group"><label>SN PRODUKSI</label>${firInput('firSnProduksi', d.SN_PRODUKSI, { style:'width:100%; padding:6px 10px; font-size:0.8rem; background:#0F172A; border:1px solid #1E293B; border-radius:6px; color:#6EE7B7; font-weight:bold;' })}</div>
      <div class="input-group"><label>SN CUSTOMER</label>${firInput('firSnCustomer', d.SN_CUSTOMER, { style:'width:100%; padding:6px 10px; font-size:0.8rem; background:#0F172A; border:1px solid #1E293B; border-radius:6px; color:#FCD34D; font-weight:bold;', onInput:'currentFirData.SN_CUSTOMER = this.value' })}</div>
      <div class="input-group"><label>TANGGAL UJI</label>${firInput('firTestDate', d.TEST_DATE, { type:'date', onInput:"currentFirData.TEST_DATE = this.value" })}</div>
    </div>
  `;
  return firSection('Informasi Unit', content, n);
}

function renderSectionInstruments(n) {
  const rows = currentFirData.TEST_INSTRUMENTS || [];
  const isView = currentFirMode === 'VIEW';
  const displayRows = Array.from(
    { length: Math.max(3, rows.length) },
    (_, i) => rows[i] || { no: i + 1, nama: '', sn: '' }
  );
  const rowsHtml = displayRows.map((r, i) => `
    <tr>
      <td style="text-align:center;">${r.no || i + 1}</td>
      <td>${firInput(`firInstName_${i}`, r.nama, { onInput:`firSetInstrumentField(${i}, 'nama', this.value)`, placeholder:'Nama alat uji...' })}</td>
      <td>${firInput(`firInstSn_${i}`, r.sn, { onInput:`firSetInstrumentField(${i}, 'sn', this.value)`, placeholder:'SN alat uji...' })}</td>
      <td style="text-align:center;">${isView ? '' : `<button class="btn-danger" style="padding:3px 8px; font-size:0.7rem;" onclick="firRemoveInstrument(${i})"><i class="fas fa-trash"></i></button>`}</td>
    </tr>
  `).join('');

  const content = `
    <div class="table-scroll-wrap">
      <table class="service-table" style="width:100%; min-width:560px;">
        <thead><tr><th style="width:40px;">NO</th><th>NAMA ALAT UJI</th><th style="width:220px;">SN ALAT UJI</th><th style="width:50px;">—</th></tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
    ${isView ? '' : `<div style="margin-top:8px;"><button class="btn-primary" style="padding:5px 12px; font-size:0.78rem;" onclick="firAddInstrument()"><i class="fas fa-plus"></i> Tambah Alat Uji</button></div>`}
  `;
  return firSection('Alat Uji', content, n);
}

function renderSectionEnv(n) {
  const e = currentFirData.ENV_CONDITIONS || {};
  const content = `
    <div class="table-scroll-wrap">
      <table class="service-table" style="width:100%; min-width:560px;">
        <thead><tr><th style="width:40px;">NO</th><th>PARAMETER</th><th style="width:180px;">AWAL</th><th style="width:180px;">AKHIR</th></tr></thead>
        <tbody>
          <tr><td style="text-align:center;">1</td><td>Suhu</td>
            <td>${firInput('firEnvSuhuAwal', e.suhu_awal || '25°C', { onInput:`currentFirData.ENV_CONDITIONS.suhu_awal = this.value` })}</td>
            <td>${firInput('firEnvSuhuAkhir', e.suhu_akhir || '25°C', { onInput:`currentFirData.ENV_CONDITIONS.suhu_akhir = this.value` })}</td>
          </tr>
          <tr><td style="text-align:center;">2</td><td>Kelembapan</td>
            <td>${firInput('firEnvHumAwal', e.hum_awal || '60 % RH', { onInput:`currentFirData.ENV_CONDITIONS.hum_awal = this.value` })}</td>
            <td>${firInput('firEnvHumAkhir', e.hum_akhir || '60 % RH', { onInput:`currentFirData.ENV_CONDITIONS.hum_akhir = this.value` })}</td>
          </tr>
        </tbody>
      </table>
    </div>
  `;
  return firSection('Kondisi Lingkungan Uji', content, n);
}

function renderSectionElectrical(n) {
  const rows = currentFirData.ELECTRICAL_SAFETY || [];
  if (rows.length === 0) {
    currentFirData.ELECTRICAL_SAFETY = [
      { no:1, parameter:"Main Voltage", spesifikasi:"220 ± 10% V" },
      { no:2, parameter:"Current Amp", spesifikasi:"-" },
      { no:3, parameter:"Protective Earth Resistance", spesifikasi:"≤ 0.2 Ω" },
      { no:4, parameter:"Insulation Resistance", spesifikasi:"≥ 20 MΩ" },
      { no:5, parameter:"Earth Leakage Current Normal Polarity", spesifikasi:"≤ 500 µA" },
      { no:6, parameter:"Earth Leakage Current Reverse Polarity", spesifikasi:"≤ 500 µA" },
      { no:7, parameter:"Enclosure Leakage Current Normal Polarity Open Earth", spesifikasi:"≤ 100 µA" },
      { no:8, parameter:"Enclosure Leakage Current Normal Polarity Close Earth", spesifikasi:"≤ 100 µA" },
      { no:9, parameter:"Enclosure Leakage Current Reverse Polarity Open Earth", spesifikasi:"≤ 100 µA" },
      { no:10, parameter:"Enclosure Leakage Current Reverse Polarity Close Earth", spesifikasi:"≤ 100 µA" }
    ].map(p => ({ ...p, hasil: '' }));
  }

  const list = currentFirData.ELECTRICAL_SAFETY;
  const rowsHtml = list.map((r, i) => `
    <tr>
      <td style="text-align:center;">${r.no}</td>
      <td class="col-wrap">${escapeHtml(r.parameter)}</td>
      <td style="text-align:center; color:#FCD34D; font-weight:600; white-space:nowrap;">${escapeHtml(r.spesifikasi)}</td>
      <td>${firInput(`firElec_${i}`, r.hasil, { placeholder:'Hasil uji...', onInput:`firOnElecChange(${i}, this.value)` })}</td>
    </tr>
  `).join('');

  const content = `
    <div class="table-scroll-wrap">
      <table class="service-table" style="width:100%; min-width:720px;">
        <thead>
          <tr>
            <th style="width:40px;">NO</th>
            <th>PARAMETER</th>
            <th style="width:200px;">SPESIFIKASI</th>
            <th style="width:200px;">HASIL UJI</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;
  return firSection('Keselamatan Listrik Unit', content, n);
}

function renderSectionFunction(n) {
  const rows = currentFirData.FUNCTION_CHECKS || [];
  const opts = [
    { value: '', label: '-- Pilih --' },
    { value: 'Normal', label: 'Normal' },
    { value: 'Tidak Normal', label: 'Tidak Normal' },
    { value: 'Iya', label: 'Iya' },
    { value: 'Tidak', label: 'Tidak' },
    { value: 'Berfungsi dengan baik', label: 'Berfungsi dengan baik' },
    { value: 'Tidak Berfungsi', label: 'Tidak Berfungsi' },
    { value: 'Tersedia', label: 'Tersedia' },
    { value: 'Tidak Tersedia', label: 'Tidak Tersedia' }
  ];
  const rowsHtml = rows.map((r, i) => `
    <tr>
      <td style="text-align:center;">${r.no}</td>
      <td class="col-wrap">${escapeHtml(r.parameter)}</td>
      <td class="col-wrap" style="font-size:0.72rem; color:#94A3B8;">${escapeHtml(r.spesifikasi)}</td>
      <td>${firSelect(`firFunc_${i}`, r.hasil || '', opts, `firOnFuncChange(${i}, this.value)`)}</td>
    </tr>
  `).join('');
  const content = `
    <div class="table-scroll-wrap">
      <table class="service-table" style="width:100%; min-width:780px;">
        <thead>
          <tr>
            <th style="width:40px;">NO</th>
            <th>PARAMETER</th>
            <th style="width:240px;">SPESIFIKASI</th>
            <th style="width:240px;">HASIL PEMERIKSAAN</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;
  return firSection('Pemeriksaan Fungsi Unit', content, n);
}

function renderSectionConclusion(n) {
  const d = currentFirData;
  const isFail = (d.CONCLUSION === 'UNIT DINYATAKAN TIDAK LAIK PAKAI');
  const options = [
    { value: 'UNIT DINYATAKAN LAIK PAKAI', label: 'UNIT DINYATAKAN LAIK PAKAI' },
    { value: 'UNIT DINYATAKAN TIDAK LAIK PAKAI', label: 'UNIT DINYATAKAN TIDAK LAIK PAKAI' }
  ];
  const content = `
    <div style="margin-bottom:1rem;">
      <label style="font-size:0.7rem; color:#9CA3AF; text-transform:uppercase; font-weight:600;">1. KESIMPULAN</label>
      <div style="margin-top:5px;">
        ${firSelect('firConclusion', d.CONCLUSION, options, 'firOnConclusionChange(this.value)', {
          style: 'width:100%; padding:10px 12px; font-size:0.9rem; font-weight:bold; background:#020617; border:2px solid #3B82F6; border-radius:8px; color:#FCD34D;'
        })}
      </div>
    </div>

    <div id="firFailReasonWrap" style="margin-bottom:1rem; display:${isFail ? 'block' : 'none'};">
      <label style="font-size:0.7rem; color:#FCA5A5; text-transform:uppercase; font-weight:600;">
        <i class="fas fa-exclamation-triangle"></i> ALASAN FAILED (WAJIB DIISI)
      </label>
      <textarea id="firFailReason"
        ${currentFirMode === 'VIEW' ? 'disabled' : ''}
        oninput="currentFirData.FAIL_REASON = this.value"
        rows="3"
        placeholder="Tuliskan alasan unit dinyatakan TIDAK LAIK PAKAI..."
        style="width:100%; margin-top:5px; padding:8px; font-size:0.8rem; background:#020617; border:1px solid #DC2626; border-radius:8px; color:#FCA5A5; line-height:1.5;">${escapeHtml(d.FAIL_REASON || '')}</textarea>
    </div>

    <div style="margin-bottom:1rem;">
      <label style="font-size:0.7rem; color:#9CA3AF; text-transform:uppercase; font-weight:600;">2. SARAN</label>
      <div style="margin-top:5px; padding:8px; background:#020617; border:1px solid #1E293B; border-radius:8px; font-size:0.8rem; color:#E2E8F0;">
        Lakukan pengujian dan kalibrasi ulang secara berkala
      </div>
    </div>
    <div>
      <label style="font-size:0.7rem; color:#9CA3AF; text-transform:uppercase; font-weight:600;">3. CATATAN STANDAR KALIBRASI</label>
      <textarea id="firNotes" ${currentFirMode === 'VIEW' ? 'disabled' : ''}
        oninput="currentFirData.NOTES = this.value"
        rows="4"
        style="width:100%; margin-top:5px; padding:8px; font-size:0.75rem; background:#020617; border:1px solid #1E293B; border-radius:8px; color:#E2E8F0; line-height:1.5;"
      >${escapeHtml(d.NOTES || '')}</textarea>
    </div>
  `;
  return firSection('Kesimpulan & Catatan', content, n);
}

function renderGenericKinerjaForm(n) {
  const items = currentFirData.PERFORMANCE_DATA?.items || [];
  const displayRows = items.length
    ? items
    : [{ no: 1, cells: {}, spec: '', hasil_ukur: '' }];
  const rowsHtml = displayRows.map((item, i) => `
    <tr>
      <td style="text-align:center;">${item.no || i + 1}</td>
      <td>${firInput(`firGenericKinerjaParameter_${i}`, item.cells?.parameter || '', {
        placeholder:'Parameter pemeriksaan...',
        onInput:`firSetGenericKinerjaField(${i}, 'parameter', this.value)`
      })}</td>
      <td>${firInput(`firGenericKinerjaSpec_${i}`, item.spec || '', {
        placeholder:'Spesifikasi...',
        onInput:`firSetGenericKinerjaField(${i}, 'spec', this.value)`
      })}</td>
      <td>${firInput(`firGenericKinerjaResult_${i}`, item.hasil_ukur || '', {
        placeholder:'Hasil uji...',
        onInput:`firSetGenericKinerjaField(${i}, 'hasil_ukur', this.value)`
      })}</td>
    </tr>
  `).join('');
  const content = `
    <div class="table-scroll-wrap">
      <table class="service-table" style="width:100%; min-width:600px;">
        <thead><tr><th style="width:40px;">NO</th><th>PARAMETER</th><th>SPESIFIKASI</th><th>HASIL UJI</th></tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
    ${currentFirMode === 'VIEW' ? '' : `<div style="margin-top:8px;"><button class="btn-primary" style="padding:5px 12px; font-size:0.78rem;" onclick="firAddGenericKinerjaRow()"><i class="fas fa-plus"></i> Tambah Baris Kinerja Unit</button></div>`}
  `;
  return firSection('Kinerja Unit', content, n);
}

// [V93-4] Pakai firResolveSignatureSlots — subtitle selalu terisi
function renderSectionSignature(n) {
  const d = currentFirData;
  const slots = firResolveSignatureSlots(currentFirTemplate);
  const content = `
    <div class="grid-pro" style="grid-template-columns: repeat(${slots.length}, 1fr);">
      ${slots.map((s, i) => {
        const fieldName = ['PREPARED_BY','CHECKED_BY','APPROVED_BY'][i] || ('SIGN_' + i);
        const fixedValue = i === 0 ? 'Ummi Hanniq' : '';
        const inputValue = i === 0 ? fixedValue : (d[fieldName] || '');
        return `
          <div>
            <label style="font-size:0.65rem; color:#94A3B8;">${escapeHtml(s.role)}${s.subtitle ? ' (' + escapeHtml(s.subtitle) + ')' : ''}</label>
            ${i === 0
              ? `<input id="fir_${fieldName}" value="${escapeHtml(fixedValue)}" readonly style="background:#020617;color:#FCD34D;font-weight:700;">`
              : firInput('fir_' + fieldName, d[fieldName], { placeholder:'Nama...', onInput:`currentFirData.${fieldName} = this.value` })}
          </div>`;
      }).join('')}
    </div>
  `;
  return firSection('Tanda Tangan Approval', content, n);
}

// ================================================================
// EVENT HANDLERS
// ================================================================
function firOnElecChange(idx, val) {
  if (currentFirData.ELECTRICAL_SAFETY[idx]) currentFirData.ELECTRICAL_SAFETY[idx].hasil = val;
}

function firOnElecParafChange(idx, val) {
  // [V93-3] Field paraf tidak digunakan lagi. Fungsi ini no-op.
}

function firOnFuncChange(idx, val) {
  if (currentFirData.FUNCTION_CHECKS[idx]) currentFirData.FUNCTION_CHECKS[idx].hasil = val;
}

function firOnConclusionChange(val) {
  currentFirData.CONCLUSION = val;
  currentFirData.IS_ALL_PASS = (val === 'UNIT DINYATAKAN LAIK PAKAI');
  const wrap = document.getElementById('firFailReasonWrap');
  if (wrap) wrap.style.display = currentFirData.IS_ALL_PASS ? 'none' : 'block';
  firRecalcOverallStatus();
}

function firAddInstrument() {
  const arr = currentFirData.TEST_INSTRUMENTS || [];
  while (arr.length < 3) arr.push({ no: arr.length + 1, nama: '', sn: '' });
  arr.push({ no: arr.length + 1, nama: '', sn: '' });
  currentFirData.TEST_INSTRUMENTS = arr;
  renderFirModal({ SN_PRODUKSI: currentFirData.SN_PRODUKSI });
}

function firSetInstrumentField(idx, field, value) {
  const rows = currentFirData.TEST_INSTRUMENTS || (currentFirData.TEST_INSTRUMENTS = []);
  while (rows.length <= idx) rows.push({ no: rows.length + 1, nama: '', sn: '' });
  if (field !== 'nama' && field !== 'sn') return;
  rows[idx][field] = value;
}

function firSetGenericKinerjaField(idx, field, value) {
  if (field !== 'parameter' && field !== 'spec' && field !== 'hasil_ukur') return;
  const data = currentFirData.PERFORMANCE_DATA || (currentFirData.PERFORMANCE_DATA = {
    layout: 'simple', columns: [], items: []
  });
  while (data.items.length <= idx) {
    data.items.push({
      no: data.items.length + 1,
      cells: {},
      spec: '',
      hasil_ukur: '',
      toleransi: '',
      hasil_pengujian: '',
      keterangan: ''
    });
  }
  if (field === 'parameter') data.items[idx].cells.parameter = value;
  else data.items[idx][field] = value;
}

function firAddGenericKinerjaRow() {
  if (!currentFirData.PERFORMANCE_DATA) {
    currentFirData.PERFORMANCE_DATA = { layout: 'simple', columns: [], items: [] };
  }
  currentFirData.PERFORMANCE_DATA.items.push({
    no: currentFirData.PERFORMANCE_DATA.items.length + 1,
    cells: {},
    spec: '',
    hasil_ukur: '',
    toleransi: '',
    hasil_pengujian: '',
    keterangan: ''
  });
  renderFirModal({ SN_PRODUKSI: currentFirData.SN_PRODUKSI });
}

function firRemoveInstrument(idx) {
  if (!confirm('Hapus alat uji ini?')) return;
  currentFirData.TEST_INSTRUMENTS.splice(idx, 1);
  currentFirData.TEST_INSTRUMENTS.forEach((r, i) => r.no = i + 1);
  renderFirModal({ SN_PRODUKSI: currentFirData.SN_PRODUKSI });
}

function firRecalcOverallStatus() {
  const d = currentFirData;
  d.IS_ALL_PASS = (d.CONCLUSION === 'UNIT DINYATAKAN LAIK PAKAI');
  const badge = document.getElementById('firAutoConclusionBadge');
  if (badge) {
    badge.textContent = d.IS_ALL_PASS ? '✓ LAIK PAKAI' : '✗ TIDAK LAIK PAKAI';
    badge.style.color = d.IS_ALL_PASS ? '#10B981' : '#EF4444';
  }
}

// ================================================================
// OPEN MODAL
// ================================================================
async function openFirModal(snIdOrCtx) {
  let ctx;
  if (typeof snIdOrCtx === 'string') {
    ctx = { snId: snIdOrCtx };
  } else if (snIdOrCtx && typeof snIdOrCtx === 'object') {
    ctx = {
      snId:        snIdOrCtx.snId || snIdOrCtx.sn_id || null,
      product:     snIdOrCtx.product || null,
      productType: snIdOrCtx.product_type || snIdOrCtx.productType || null,
      snProduksi:  snIdOrCtx.sn_produksi || snIdOrCtx.snProduksi || null,
      snCustomer:  snIdOrCtx.sn_customer || snIdOrCtx.snCustomer || null,
      reqId:       snIdOrCtx.req_id || snIdOrCtx.reqId || null,
      firId:       snIdOrCtx.firId || snIdOrCtx.fir_id || null,
      qcRequestId: snIdOrCtx.qcRequestId || snIdOrCtx.id || null,
      allowAllStages: Boolean(snIdOrCtx.allowAllStages)
    };
  } else {
    showMessage('SN ID / konteks FIR tidak valid.', 'error');
    return;
  }

  currentFirSnId = ctx.snId || null;
  currentFirAllowAllStages = ctx.allowAllStages;
  firClearTimerDisplay();
  showLoading();

  try {
    let snUpper = null;
    if (ctx.snId) {
      const { data: sn, error: snErr } = await sb.from('production_serial_number')
        .select('*').eq('sn_id', ctx.snId).maybeSingle();
      if (snErr) console.warn('[FIR] sn lookup:', snErr.message);
      if (sn) snUpper = toUpper(sn);
    }

    let existing = null;
    if (ctx.firId) {
      const { data, error } = await sb.from('production_fir')
        .select('*').eq('fir_id', ctx.firId).maybeSingle();
      if (error) throw error;
      existing = data || null;
      if (!existing) throw new Error('FIR yang dipilih tidak ditemukan.');
      if (!['DRAFT', 'SUBMITTED'].includes(String(existing.status || '').toUpperCase())) {
        throw new Error('Hanya FIR berstatus DRAFT atau SUBMITTED yang dapat diedit.');
      }
    } else if (ctx.snId) {
      const { data } = await sb.from('production_fir')
        .select('*').eq('sn_id', ctx.snId).eq('is_active', true)
        .order('created_at', { ascending: false }).limit(1).maybeSingle();
      existing = data || null;
    }
    if (!existing && ctx.qcRequestId) {
      try {
        const { data } = await sb.from('production_fir')
          .select('*').eq('qc_request_id', ctx.qcRequestId).eq('is_active', true)
          .order('created_at', { ascending: false }).limit(1).maybeSingle();
        existing = data || null;
      } catch (e) {
        console.warn('[FIR] lookup qc_request_id dilewati:', e.message);
      }
    }

    const reqList = firGetProductionRequests();
    const reqId = ctx.reqId || (snUpper && snUpper.REQ_ID) || null;
    const request = reqList.find(r => String(r.REQ_ID) === String(reqId)) || null;
    const requestProductName = request && request.PRODUCT_NAME;
    const productName = ctx.product
                     || (snUpper && snUpper.PRODUCT_NAME)
                     || requestProductName
                     || 'UNKNOWN PRODUCT';

    let model = ctx.productType || (snUpper && snUpper.MODEL) || (request && request.MODEL) || null;
    if (!model) {
      const m = String(requestProductName || productName).match(/\(([^)]+)\)/);
      if (m) model = m[1].trim();
    }
    if (!model) model = '-';

    const snProduksi = ctx.snProduksi || (snUpper && snUpper.SN_PRODUKSI) || '';
    const snCustomer = ctx.snCustomer || (snUpper && snUpper.SN_CUSTOMER) || '';

    const template = await fetchFirTemplate(productName, model);
    currentFirTemplate = template;

    if (existing && existing.status === 'SUBMITTED') {
      currentFirMode = ctx.allowAllStages ? 'EDIT' : 'VIEW';
      currentFirData = firNormalizeFromDb(existing);
      if (!currentFirData.PRODUCT_NAME) currentFirData.PRODUCT_NAME = productName;
      if (!currentFirData.MODEL || currentFirData.MODEL === '-') currentFirData.MODEL = model;
      if (!currentFirData.SN_CUSTOMER)  currentFirData.SN_CUSTOMER = snCustomer;
      if (!currentFirData.SN_PRODUKSI)  currentFirData.SN_PRODUKSI = snProduksi;
    } else if (existing && existing.status === 'DRAFT') {
      currentFirMode = 'EDIT';
      currentFirData = firNormalizeFromDb(existing);
      if (!currentFirData.PRODUCT_NAME) currentFirData.PRODUCT_NAME = productName;
      if (!currentFirData.MODEL || currentFirData.MODEL === '-') currentFirData.MODEL = model;
      if (!currentFirData.SN_CUSTOMER)  currentFirData.SN_CUSTOMER = snCustomer;
      if (!currentFirData.SN_PRODUKSI)  currentFirData.SN_PRODUKSI = snProduksi;

      if (!currentFirData.NOTES || !String(currentFirData.NOTES).trim()) {
        currentFirData.NOTES = firResolveDefaultNotes(template);
        console.log('[FIR] NOTES DRAFT kosong — diisi dari template/default');
      }
    } else {
      currentFirMode = 'CREATE';
      const defEnv = template.default_env || {
        suhu_awal: '25°C', suhu_akhir: '25°C',
        hum_awal: '60 % RH', hum_akhir: '60 % RH'
      };
      currentFirData = {
        SN_ID:         ctx.snId,
        REQ_ID:        reqId,
        QC_REQUEST_ID: ctx.qcRequestId,
        SN_PRODUKSI:   snProduksi,
        SN_CUSTOMER:   snCustomer,
        PRODUCT_NAME:  productName,
        MODEL:         model,
        TEST_DATE:     new Date().toISOString().split('T')[0],
        TEST_INSTRUMENTS: [],
        ENV_CONDITIONS:   { ...defEnv },
        ELECTRICAL_SAFETY: (template.electrical_safety?.items || []).map(x => ({ ...x, hasil: '' })),
        FUNCTION_CHECKS:   (template.function_unit?.items   || []).map(x => ({ ...x, hasil: '' })),
        PERFORMANCE_DATA:  firNormalizePerfData(template.performance),
        OCCLUSION_TEST:    JSON.parse(JSON.stringify(template.occlusion?.items || [])),
        CONCLUSION:        'UNIT DINYATAKAN LAIK PAKAI',
        FAIL_REASON:       '',
        NOTES:             firResolveDefaultNotes(template),
        PREPARED_BY: 'Ummi Hanniq', CHECKED_BY: '', APPROVED_BY: '',
        STAGE_DATA: { active_stage: 1, stages: {} },
        IS_ALL_PASS: true,
        STATUS: 'DRAFT'
      };
      console.log('[FIR] CREATE mode — NOTES:', currentFirData.NOTES ? '✓ terisi' : '✗ kosong');
    }

    firEnsureStageData();
    currentFirStage = Number(currentFirData.STAGE_DATA.active_stage) || 1;
    if (currentFirStage < 1 || currentFirStage > 3) currentFirStage = 1;
    renderFirModal({ SN_PRODUKSI: snProduksi || currentFirData.SN_PRODUKSI });
    document.getElementById('firModal').style.display = 'flex';
    if (currentFirData.STAGE_DATA.stages[currentFirStage].timer_status === 'running') {
      firStartTimerDisplay(currentFirStage);
    }

  } catch (e) {
    console.error('openFirModal error:', e);
    showMessage(e.message || 'Gagal buka FIR', 'error');
  } finally {
    hideLoading();
  }
}

// ================================================================
// RENDER MODAL
// ================================================================
function firEnsureStageData() {
  if (!currentFirData.STAGE_DATA || typeof currentFirData.STAGE_DATA !== 'object') {
    currentFirData.STAGE_DATA = { active_stage: 1, stages: {} };
  }
  if (!currentFirData.STAGE_DATA.stages || typeof currentFirData.STAGE_DATA.stages !== 'object') {
    currentFirData.STAGE_DATA.stages = {};
  }
  [1, 2, 3].forEach(stage => {
    if (!currentFirData.STAGE_DATA.stages[stage]) {
      currentFirData.STAGE_DATA.stages[stage] = {
        operator: '',
        duration_minutes: '',
        completed: false,
        elapsed_ms: 0,
        timer_status: 'idle',
        started_at: null
      };
    }
    const meta = currentFirData.STAGE_DATA.stages[stage];
    if (!Number.isFinite(Number(meta.elapsed_ms))) {
      meta.elapsed_ms = Number(meta.duration_minutes || 0) * 60000;
    }
    if (!meta.timer_status) {
      meta.timer_status = meta.started_at
        ? 'running'
        : (Number(meta.duration_minutes) > 0 ? 'stopped' : 'idle');
    }
  });
  if (currentFirMode === 'VIEW' &&
      String(currentFirData.STATUS || '').toUpperCase() === 'SUBMITTED' &&
      ![1, 2, 3].some(stage => currentFirData.STAGE_DATA.stages[stage].completed)) {
    [1, 2, 3].forEach(stage => { currentFirData.STAGE_DATA.stages[stage].completed = true; });
  }
}

function firStageNavHtml() {
  const stages = [
    'Pemeriksaan Unit',
    'Pemeriksaan Kelistrikan (ESA)',
    'Kinerja Unit, Kesimpulan & Catatan'
  ];
  const html = stages.map((label, index) => {
    const stage = index + 1;
    const complete = currentFirData.STAGE_DATA.stages[stage].completed;
    const active = currentFirStage === stage;
    return `<button type="button"
      onclick="firSelectStage(${stage})"
      style="padding:9px 12px;border-radius:10px;border:1px solid ${active ? '#3B82F6' : '#334155'};background:${active ? 'rgba(59,130,246,.2)' : 'rgba(15,23,42,.7)'};color:${complete ? '#6EE7B7' : (active ? '#BFDBFE' : '#94A3B8')};font-weight:600;cursor:pointer;opacity:1;">
      ${complete ? '<i class="fas fa-check-circle"></i> ' : `${stage}. `}${escapeHtml(label)}
    </button>`;
  }).join('');
  return `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:1rem;">${html}</div>`;
}

function firStageMetaHtml(stage) {
  const meta = currentFirData.STAGE_DATA.stages[stage];
  const disabled = currentFirMode === 'VIEW' ? 'disabled' : '';
  const timerDisabled = currentFirMode === 'VIEW' || meta.completed;
  const elapsedMs = firStageElapsedMs(meta);
  const durationText = firFormatDuration(elapsedMs);
  const timerStatusLabel = {
    idle: 'Belum dimulai',
    running: 'Berjalan',
    paused: 'Dijeda',
    stopped: 'Selesai'
  }[meta.timer_status] || 'Belum dimulai';
  return `<div class="grid-pro" style="margin-bottom:1rem;padding:1rem;border:1px solid #334155;border-radius:12px;background:rgba(15,23,42,.5);">
    <div class="input-group">
      <label>Operator Tahap ${stage}</label>
      <input type="text" value="${escapeHtml(meta.operator || '')}" placeholder="Nama operator"
        ${disabled} oninput="firSetStageMeta(${stage}, 'operator', this.value)" />
    </div>
    <div class="input-group">
      <label>Durasi (Jam:Menit:Detik)</label>
      <input type="text" id="firDuration_${stage}" value="${elapsedMs > 0 ? durationText : ''}" placeholder="00:00:00" readonly />
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button type="button" class="btn-success" ${timerDisabled || meta.timer_status === 'running' || meta.timer_status === 'stopped' ? 'disabled' : ''}
          onclick="firStartStageTimer(${stage})"><i class="fas fa-play"></i> ${meta.timer_status === 'paused' ? 'Lanjutkan' : 'Start'}</button>
        <button type="button" class="btn-warning" ${timerDisabled || meta.timer_status !== 'running' ? 'disabled' : ''}
          onclick="firPauseStageTimer(${stage})"><i class="fas fa-pause"></i> Pause</button>
        <button type="button" class="btn-secondary" ${timerDisabled || !['running', 'paused'].includes(meta.timer_status) ? 'disabled' : ''}
          onclick="firStopStageTimer(${stage})"><i class="fas fa-stop"></i> Stop</button>
      </div>
      <small id="firTimerStatus_${stage}" style="color:#94A3B8;">Timer: ${timerStatusLabel}</small>
    </div>
    <div class="input-group" style="justify-content:flex-end;">
      <label>Status Tahap</label>
      <strong style="color:${meta.completed ? '#6EE7B7' : '#FCD34D'};">${meta.completed ? 'SELESAI' : 'BELUM SELESAI'}</strong>
    </div>
  </div>`;
}

function firStageBodyHtml(handler) {
  let html = '';
  if (currentFirStage === 1) {
    html += renderSectionHeader(1);
    html += renderSectionInstruments(2);
    html += renderSectionEnv(3);
    html += renderSectionFunction(5);
  } else if (currentFirStage === 2) {
    html += renderSectionElectrical(4);
  } else {
    let sectionNum = 5;
    const kinerjaSectionNum = sectionNum + 1;
    if (handler && typeof handler.renderKinerjaForm === 'function') {
      const result = handler.renderKinerjaForm(currentFirData, currentFirMode, kinerjaSectionNum);
      if (result && String(result.html || '').trim()) {
        html += result.html;
        sectionNum = Number(result.nextNum) || kinerjaSectionNum + 1;
      } else {
        html += renderGenericKinerjaForm(kinerjaSectionNum);
        sectionNum = kinerjaSectionNum + 1;
      }
    } else {
      console.error(`[FIR] Handler KINERJA tidak ditemukan untuk ${currentFirData.PRODUCT_NAME} (${currentFirData.MODEL}).`);
      html += renderGenericKinerjaForm(kinerjaSectionNum);
      sectionNum = kinerjaSectionNum + 1;
    }
    html += renderSectionConclusion(++sectionNum);
    html += renderSectionSignature(++sectionNum);
  }

  const isComplete = currentFirData.STAGE_DATA.stages[currentFirStage].completed;
  const button = currentFirMode === 'VIEW' ? '' : `
    <div style="display:flex;justify-content:flex-end;margin-top:1rem;">
      <button type="button" class="btn-success" onclick="firCompleteStage(${currentFirStage})">
        <i class="fas fa-check"></i> ${isComplete ? 'Simpan Tahap' : 'Selesaikan Tahap'}
      </button>
    </div>`;
  return `${firStageMetaHtml(currentFirStage)}${html}${button}`;
}

window.firSetStageMeta = function (stage, key, value) {
  if (!currentFirData || currentFirMode === 'VIEW') return;
  firEnsureStageData();
  currentFirData.STAGE_DATA.stages[stage][key] = value;
};

function firStageElapsedMs(meta, now = Date.now()) {
  const accumulated = Math.max(0, Number(meta.elapsed_ms) || 0);
  if (meta.timer_status !== 'running' || !meta.started_at) return accumulated;
  const startedAt = new Date(meta.started_at).getTime();
  return accumulated + (Number.isFinite(startedAt) ? Math.max(0, now - startedAt) : 0);
}

function firFormatDuration(elapsedMs) {
  const totalSeconds = Math.floor(Math.max(0, Number(elapsedMs) || 0) / 1000);
  const hours = String(Math.floor(totalSeconds / 3600)).padStart(2, '0');
  const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0');
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `${hours}:${minutes}:${seconds}`;
}

function firUpdateStageDuration(stage) {
  if (!currentFirData || !currentFirData.STAGE_DATA.stages[stage]) return;
  const meta = currentFirData.STAGE_DATA.stages[stage];
  const elapsed = firStageElapsedMs(meta);
  meta.duration_minutes = Number((elapsed / 60000).toFixed(2));
  const durationEl = document.getElementById(`firDuration_${stage}`);
  if (durationEl) durationEl.value = firFormatDuration(elapsed);
}

function firClearTimerDisplay() {
  if (firTimerInterval !== null) {
    clearInterval(firTimerInterval);
    firTimerInterval = null;
  }
}

function firStartTimerDisplay(stage) {
  firClearTimerDisplay();
  firUpdateStageDuration(stage);
  firTimerInterval = setInterval(() => firUpdateStageDuration(stage), 1000);
}

function firRenderCurrentStage() {
  if (currentFirData) renderFirModal({ SN_PRODUKSI: currentFirData.SN_PRODUKSI });
}

window.firStartStageTimer = async function (stage) {
  if (!currentFirData || currentFirMode === 'VIEW') return;
  firEnsureStageData();
  const meta = currentFirData.STAGE_DATA.stages[stage];
  if (meta.completed || ['running', 'stopped'].includes(meta.timer_status)) return;
  const previous = {
    timer_status: meta.timer_status,
    started_at: meta.started_at,
    duration_minutes: meta.duration_minutes
  };
  meta.timer_status = 'running';
  meta.started_at = new Date().toISOString();
  firStartTimerDisplay(stage);
  const saved = await saveFirDraft();
  if (!saved) {
    Object.assign(meta, previous);
    firClearTimerDisplay();
    if (meta.timer_status === 'running') firStartTimerDisplay(stage);
  }
  firRenderCurrentStage();
};

window.firPauseStageTimer = async function (stage) {
  if (!currentFirData || currentFirMode === 'VIEW') return;
  const meta = currentFirData.STAGE_DATA.stages[stage];
  if (!meta || meta.timer_status !== 'running') return;
  const previous = { ...meta };
  meta.elapsed_ms = firStageElapsedMs(meta);
  meta.started_at = null;
  meta.timer_status = 'paused';
  firUpdateStageDuration(stage);
  firClearTimerDisplay();
  const saved = await saveFirDraft();
  if (!saved) {
    Object.assign(meta, previous);
    firStartTimerDisplay(stage);
  }
  firRenderCurrentStage();
};

window.firStopStageTimer = async function (stage) {
  if (!currentFirData || currentFirMode === 'VIEW') return;
  const meta = currentFirData.STAGE_DATA.stages[stage];
  if (!meta || !['running', 'paused'].includes(meta.timer_status)) return;
  const previous = { ...meta };
  meta.elapsed_ms = firStageElapsedMs(meta);
  meta.started_at = null;
  meta.timer_status = 'stopped';
  firUpdateStageDuration(stage);
  firClearTimerDisplay();
  const saved = await saveFirDraft();
  if (!saved) {
    Object.assign(meta, previous);
    if (meta.timer_status === 'running') firStartTimerDisplay(stage);
  }
  firRenderCurrentStage();
};

window.firSelectStage = function (stage) {
  if (!currentFirData) return;
  firEnsureStageData();
  currentFirStage = stage;
  if (!currentFirAllowAllStages) currentFirData.STAGE_DATA.active_stage = stage;
  renderFirModal({ SN_PRODUKSI: currentFirData.SN_PRODUKSI });
};

window.firCompleteStage = async function (stage) {
  if (!currentFirData || currentFirMode === 'VIEW') return;
  firEnsureStageData();
  const meta = currentFirData.STAGE_DATA.stages[stage];
  const editingCompletedStage = currentFirAllowAllStages && meta.completed;
  if (!editingCompletedStage) {
    if (meta.timer_status !== 'stopped') {
      showMessage(`Tekan Stop pada timer tahap ${stage} sebelum menyelesaikan tahap.`, 'error');
      return;
    }
    if (!String(meta.operator || '').trim()) {
      showMessage(`Isi nama operator tahap ${stage}.`, 'error');
      return;
    }
    if (!Number.isFinite(Number(meta.duration_minutes)) || Number(meta.duration_minutes) <= 0) {
      showMessage(`Isi durasi tahap ${stage} dalam menit.`, 'error');
      return;
    }
  }
  if (stage === 1 && (currentFirData.FUNCTION_CHECKS || []).some(row => !String(row.hasil || '').trim())) {
    showMessage('Lengkapi semua hasil Pemeriksaan Unit sebelum melanjutkan.', 'error');
    return;
  }
  if (stage === 2 && (currentFirData.ELECTRICAL_SAFETY || []).some(row => !String(row.hasil || '').trim())) {
    showMessage('Lengkapi semua hasil Pemeriksaan Kelistrikan (ESA) sebelum melanjutkan.', 'error');
    return;
  }

  const previousActiveStage = currentFirStage;
  const previousWorkflowStage = Number(currentFirData.STAGE_DATA.active_stage) || 1;
  const previousCompleted = meta.completed;
  meta.completed = true;
  if (!currentFirAllowAllStages) {
    const nextStage = Math.min(stage + 1, 3);
    currentFirStage = nextStage;
    currentFirData.STAGE_DATA.active_stage = nextStage;
  }
  const saved = await saveFirDraft();
  if (!saved) {
    meta.completed = previousCompleted;
    currentFirStage = previousActiveStage;
    currentFirData.STAGE_DATA.active_stage = previousWorkflowStage;
    renderFirModal({ SN_PRODUKSI: currentFirData.SN_PRODUKSI });
    return;
  }
  if (currentFirAllowAllStages) {
    currentFirStage = stage;
    currentFirData.STAGE_DATA.active_stage = previousWorkflowStage;
  }
  renderFirModal({ SN_PRODUKSI: currentFirData.SN_PRODUKSI });
};

function renderFirModal(snRow) {
  const body = document.getElementById('firModalBody');
  const modeBadge = document.getElementById('firModalModeBadge');
  const snLabel = document.getElementById('firModalSnLabel');

  if (snLabel) snLabel.textContent = `${snRow?.SN_PRODUKSI || '-'} · ${currentFirData.PRODUCT_NAME} (${currentFirData.MODEL})`;

  const badgeMap = {
    CREATE: ['NEW',       'background:rgba(16,185,129,0.2); color:#6EE7B7;'],
    EDIT:   ['DRAFT',     'background:rgba(252,211,77,0.2); color:#FCD34D;'],
    VIEW:   ['SUBMITTED', 'background:rgba(59,130,246,0.2); color:#93C5FD;']
  };
  if (modeBadge) {
    modeBadge.textContent = badgeMap[currentFirMode][0];
    modeBadge.style.cssText = `font-size:0.7rem; padding:2px 8px; border-radius:20px; margin-left:8px; ${badgeMap[currentFirMode][1]}`;
  }

  firEnsureStageData();
  const handler = FIR.find(currentFirData.PRODUCT_NAME, currentFirData.MODEL);
  const completeAllStages = [1, 2, 3].every(stage => currentFirData.STAGE_DATA.stages[stage].completed);
  const submitButton = document.querySelector('#firModal button[onclick="submitFir()"]');
  if (submitButton) submitButton.style.display = completeAllStages && currentFirMode !== 'VIEW' ? '' : 'none';
  let html = firStageNavHtml();
  html += firStageBodyHtml(handler);
  body.innerHTML = html;
  firRecalcOverallStatus();
}

// ================================================================
// VIEW / CLOSE / NEW VERSION
// ================================================================
async function viewFirModal(snId) {
  await openFirModal(snId);
  document.querySelectorAll('#firModalBody input, #firModalBody textarea, #firModalBody select').forEach(el => el.disabled = true);
  const btnSuccess = document.querySelector('#firModal button.btn-success');
  const btnSecondary = document.querySelector('#firModal button.btn-secondary');
  if (btnSuccess) btnSuccess.style.display = 'none';
  if (btnSecondary) btnSecondary.style.display = 'none';
}

async function newFirVersion(snId) {
  if (!confirm('Buat versi FIR baru untuk unit ini? FIR lama akan diarsipkan.')) return;
  showLoading();
  try {
    await sb.from('production_fir').update({ is_active: false }).eq('sn_id', snId).eq('is_active', true);
    hideLoading();
    await openFirModal(snId);
  } catch (e) { hideLoading(); showMessage(e.message, 'error'); }
}

function closeFirModal() {
  firClearTimerDisplay();
  document.getElementById('firModal').style.display = 'none';
  currentFirSnId = null;
  currentFirData = null;
  currentFirTemplate = null;
  currentFirMode = 'CREATE';
  currentFirStage = 1;
  currentFirAllowAllStages = false;
}

// ================================================================
// SAVE / SUBMIT
// ================================================================
async function generateFirNumber() {
  const year = new Date().getFullYear();
  const { data, error } = await sb.from('production_fir')
    .select('fir_number').like('fir_number', `FIR/${year}/%`)
    .order('fir_number', { ascending: false }).limit(20);
  if (error) return `FIR/${year}/${String(Date.now()).slice(-4)}`;
  let seq = 1;
  if (data && data.length > 0) {
    let maxSeq = 0;
    for (const row of data) {
      const m = String(row.fir_number || '').match(/\/(\d+)$/);
      if (m) { const n = parseInt(m[1], 10); if (n > maxSeq) maxSeq = n; }
    }
    seq = maxSeq + 1;
  }
  return `FIR/${year}/${String(seq).padStart(4, '0')}`;
}

async function insertFirWithRetry(payload, maxRetry = 5) {
  let lastError = null;
  for (let attempt = 1; attempt <= maxRetry; attempt++) {
    try {
      payload.fir_number = await generateFirNumber();
      payload.created_at = new Date().toISOString();
      const ins = await sb.from('production_fir').insert(payload).select('fir_id').single();
      if (ins.error) throw ins.error;
      return ins.data;
    } catch (e) {
      lastError = e;
      if (e.code !== '23505') throw e;
      if (attempt >= maxRetry) break;
      await new Promise(r => setTimeout(r, 100 * attempt));
    }
  }
  throw lastError || new Error('Gagal insert FIR');
}

function firBuildPayload() {
  const d = currentFirData;
  const payload = {
    sn_id:             d.SN_ID || null,
    req_id:            d.REQ_ID || null,
    sn_produksi:       d.SN_PRODUKSI || null,
    sn_customer:       d.SN_CUSTOMER || null,
    product_name:      d.PRODUCT_NAME,
    model:             d.MODEL,
    test_date:         d.TEST_DATE || null,
    test_instruments:  d.TEST_INSTRUMENTS || [],
    env_conditions:    d.ENV_CONDITIONS || {},
    electrical_safety: d.ELECTRICAL_SAFETY || [],
    function_checks:   d.FUNCTION_CHECKS || [],
    performance_tests: d.PERFORMANCE_DATA || {},
    occlusion_test:    d.OCCLUSION_TEST || [],
    is_all_pass:       d.IS_ALL_PASS || false,
    conclusion:        d.CONCLUSION || '',
    fail_reason:       d.FAIL_REASON || '',
    notes:             d.NOTES || '',
    prepared_by:       'Ummi Hanniq',
    checked_by:        d.CHECKED_BY || '',
    approved_by:       d.APPROVED_BY || '',
    stage_data:        d.STAGE_DATA || { active_stage: 1, stages: {} },
    updated_at:        new Date().toISOString()
  };
  if (d.QC_REQUEST_ID) payload.qc_request_id = d.QC_REQUEST_ID;
  return payload;
}

function firDbErrorMessage(error) {
  const message = error && error.message ? error.message : 'Operasi database FIR gagal.';
  if (error instanceof TypeError && /failed to fetch/i.test(message)) {
    return 'Tidak dapat terhubung ke server Supabase. Periksa koneksi internet/VPN, lalu cek status FIR sebelum mencoba lagi.';
  }
  if (/stage_data.*schema cache|schema cache.*stage_data/i.test(message)) {
    return `Kolom stage_data belum tersedia di database. Jalankan qc_fir_approval.sql di Supabase SQL Editor, lalu reload halaman. Detail: ${message}`;
  }
  return message;
}

async function saveFirDraft() {
  if (!currentFirData) return false;
  showLoading();
  try {
    const payload = firBuildPayload();
    payload.status = 'DRAFT';
    payload.is_active = true;
    const reopeningSubmitted = currentFirAllowAllStages &&
      String(currentFirData.STATUS || '').toUpperCase() === 'SUBMITTED';
    if (reopeningSubmitted) {
      Object.assign(payload, {
        submitted_at: null,
        approval_status: 'NOT_SUBMITTED',
        checked_by: '',
        approved_by: '',
        manager_qc_approved_by: null,
        manager_qc_approved_at: null,
        manager_qc_signature: null,
        pjt_approved_by: null,
        pjt_approved_at: null,
        pjt_signature: null,
        production_approved_by: null,
        production_approved_at: null,
        production_signature: null,
        production_synced_at: null
      });
    }
    if (currentFirData.FIR_ID) {
      const upd = await sb.from('production_fir').update(payload).eq('fir_id', currentFirData.FIR_ID);
      if (upd.error) throw upd.error;
      showMessage(reopeningSubmitted
        ? 'FIR dikembalikan ke DRAFT; ajukan ulang untuk memulai persetujuan.'
        : '✓ Draft FIR tersimpan.');
    } else {
      const result = await insertFirWithRetry(payload);
      currentFirData.FIR_ID = result.fir_id;
      showMessage('✓ FIR baru dibuat (Draft).');
    }
    if (reopeningSubmitted) {
      currentFirData.STATUS = 'DRAFT';
      currentFirData.SUBMITTED_AT = null;
      currentFirData.APPROVAL_STATUS = 'NOT_SUBMITTED';
      currentFirData.CHECKED_BY = '';
      currentFirData.APPROVED_BY = '';
      currentFirData.MANAGER_QC_APPROVED_BY = null;
      currentFirData.MANAGER_QC_APPROVED_AT = null;
      currentFirData.MANAGER_QC_SIGNATURE = null;
      currentFirData.PJT_APPROVED_BY = null;
      currentFirData.PJT_APPROVED_AT = null;
      currentFirData.PJT_SIGNATURE = null;
      currentFirData.PRODUCTION_APPROVED_BY = null;
      currentFirData.PRODUCTION_APPROVED_AT = null;
      currentFirData.PRODUCTION_SIGNATURE = null;
      currentFirData.PRODUCTION_SYNCED_AT = null;
    }
    currentFirMode = 'EDIT';
    await loadFirList();
    return true;
  } catch (e) { showMessage(firDbErrorMessage(e), 'error'); }
  finally { hideLoading(); }
  return false;
}

async function submitFir() {
  if (!currentFirData) return false;
  const d = currentFirData;
  d.PREPARED_BY = 'Ummi Hanniq';

  firEnsureStageData();
  if (![1, 2, 3].every(stage => d.STAGE_DATA.stages[stage].completed)) {
    showMessage('Selesaikan seluruh tiga tahap FIR sebelum mengirim untuk approval.', 'error');
    return false;
  }

  if (d.CONCLUSION === 'UNIT DINYATAKAN TIDAK LAIK PAKAI') {
    if (!d.FAIL_REASON || !String(d.FAIL_REASON).trim()) {
      showMessage('Alasan Failed wajib diisi ketika unit TIDAK LAIK PAKAI.', 'error');
      return false;
    }
  }

  if (!confirm(`Kesimpulan: ${d.CONCLUSION}\n\nSubmit & kunci FIR?`)) return false;

  showLoading();
  try {
    const payload = firBuildPayload();
    payload.status = 'SUBMITTED';
    payload.is_active = true;
    payload.approval_status = 'PENDING_MANAGER_QC';
    payload.submitted_at = new Date().toISOString();

    if (currentFirData.FIR_ID) {
      const upd = await sb.from('production_fir').update(payload).eq('fir_id', currentFirData.FIR_ID);
      if (upd.error) throw upd.error;
    } else {
      const result = await insertFirWithRetry(payload);
      currentFirData.FIR_ID = result.fir_id;
    }

    showMessage('✅ FIR dikirim ke Manager QC untuk approval dan tanda tangan digital.');
    closeFirModal();
    await loadFirList();
    return true;
  } catch (e) {
    console.error('[FIR] submitFir error:', e);
    showMessage(firDbErrorMessage(e), 'error');
    return false;
  }
  finally { hideLoading(); }
}

// ================================================================
// LOAD FIR LIST
// ================================================================
async function loadFirList() {
  const reqSelect = document.getElementById('calibReqSelect');
  const tbody = document.getElementById('tableBodyFirList');
  if (!reqSelect || !tbody) return;

  const reqId = reqSelect.value;
  const filter = (document.getElementById('firFilterStatus') || {}).value || 'ALL';
  if (!reqId) {
    tbody.innerHTML = `<tr><td colspan="7" class="text-center text-muted">Pilih Request dulu untuk memuat daftar unit...</td></tr>`;
    return;
  }
  showLoading();
  try {
    const { data: snList, error: snErr } = await sb.from('production_serial_number')
      .select('*').eq('req_id', reqId).order('unit_no', { ascending: true });
    throwIf(snErr);
    if (!snList || snList.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="text-center text-muted">Belum ada Serial Number untuk request ini</td></tr>`;
      return;
    }
    const { data: firList } = await sb.from('production_fir')
      .select('fir_id, fir_number, sn_id, status, conclusion, is_active, is_all_pass, submitted_at')
      .eq('req_id', reqId).order('created_at', { ascending: false });
    const firBySn = {};
    (firList || []).forEach(f => {
      const sid = String(f.sn_id);
      if (!firBySn[sid]) firBySn[sid] = [];
      firBySn[sid].push(f);
    });
    tbody.innerHTML = '';
    let renderedCount = 0;
    (snList || []).map(toUpper).forEach(sn => {
      const sid = String(sn.SN_ID);
      const firs = firBySn[sid] || [];
      const latestFir = firs[0] || null;
      let badge, kesimpulan = '-', firNumber = '-';
      if (!latestFir) {
        badge = `<span style="color:#F59E0B; font-weight:600;">○ BELUM ISI FIR</span>`;
      } else if (latestFir.status === 'DRAFT') {
        badge = `<span style="color:#FCD34D; font-weight:600;">📝 DRAFT</span>`;
        firNumber = escapeHtml(latestFir.fir_number || '-');
      } else {
        const laik = latestFir.conclusion === 'UNIT DINYATAKAN LAIK PAKAI';
        badge = laik ? `<span style="color:#10B981; font-weight:600;">✅ SUBMITTED</span>`
                     : `<span style="color:#EF4444; font-weight:600;">❌ SUBMITTED</span>`;
        kesimpulan = laik ? `<span style="color:#10B981; font-weight:600;">LAIK PAKAI</span>`
                          : `<span style="color:#EF4444; font-weight:600;">TIDAK LAIK</span>`;
        firNumber = escapeHtml(latestFir.fir_number || '-');
      }
      if (filter === 'BELUM'     && latestFir) return;
      if (filter === 'DRAFT'     && (!latestFir || latestFir.status !== 'DRAFT')) return;
      if (filter === 'SUBMITTED' && (!latestFir || latestFir.status !== 'SUBMITTED')) return;
      renderedCount++;
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td style="text-align:center; font-weight:bold;">${sn.UNIT_NO}</td>
        <td><strong style="color:#6EE7B7;">${escapeHtml(sn.SN_PRODUKSI) || '-'}</strong></td>
        <td>${escapeHtml(sn.CURRENT_STAGE) || '-'}</td>
        <td>${badge}</td>
        <td>${kesimpulan}</td>
        <td style="font-family:monospace; color:#FCD34D;">${firNumber}</td>
        <td>
          ${!latestFir || latestFir.status === 'DRAFT'
            ? `<button class="btn-primary" onclick="openFirModal('${sn.SN_ID}')"><i class="fas fa-edit"></i> ${latestFir ? 'Lanjutkan' : 'Isi'} FIR</button>`
            : `<button class="btn-success" onclick="viewFirModal('${sn.SN_ID}')"><i class="fas fa-eye"></i> Lihat</button>
               <button class="btn-warning" onclick="printFirBySn('${sn.SN_ID}')"><i class="fas fa-print"></i> Print</button>
               <button class="btn-primary" onclick="newFirVersion('${sn.SN_ID}')"><i class="fas fa-plus"></i> FIR Baru</button>`
          }
        </td>
      `;
      tbody.appendChild(tr);
    });
    if (renderedCount === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="text-center text-muted">Tidak ada unit sesuai filter</td></tr>`;
    }
  } catch (e) {
    console.error('loadFirList error:', e);
    showMessage(e.message, 'error');
  } finally { hideLoading(); }
}

// ================================================================
// PRINT HELPERS
// ================================================================
FIR.printHelpers = {
  style() {
    return `
      @page { size: A4 portrait; margin: 8mm 10mm; }
      * { box-sizing: border-box; }
      html, body { margin:0; padding:0; font-family:Arial, Helvetica, sans-serif; font-size:8pt; color:#000; background:#fff; line-height:1.25; }
      .page { width:100%; padding:0; }
      .page + .page { page-break-before: always; break-before: page; }
      h1.doc-title { font-size:10pt; font-weight:bold; text-align:center; text-transform:uppercase; margin:0 0 6pt 0; letter-spacing:0.2px; }
      table.header-info { width:100%; border-collapse:collapse; margin-bottom:6pt; font-size:8pt; border:none; }
      table.header-info td { padding:1.5pt 2pt; border:none; vertical-align:top; }
      table.header-info td.lbl { width:75pt; font-weight:bold; text-transform:uppercase; }
      table.header-info td.sep { width:6pt; }
      table.header-info td.val { width:auto; }
      table.data-table { width:100%; border-collapse:collapse; margin-bottom:5pt; }
      table.data-table th, table.data-table td { border:0.5pt solid #000; padding:2pt 3pt; vertical-align:middle; font-size:7.5pt; line-height:1.2; }
      table.data-table th { background:#e8e8e8; font-weight:bold; text-align:center; }
      table.data-table th.section-row { background:#d0d0d0; font-size:8.5pt; text-transform:uppercase; padding:2.5pt 3pt; letter-spacing:0.3px; text-align:left; }
      table.data-table tbody tr { page-break-inside: avoid; }
      .c { text-align:center; }
      .w35 { width:25pt; } .w70 { width:50pt; } .w90 { width:65pt; }
      .w110 { width:85pt; } .w140 { width:100pt; } .w180 { width:130pt; } .w220 { width:150pt; }
      .kesimpulan-header { font-size:9pt; font-weight:bold; text-transform:uppercase; margin:6pt 0 3pt 0; letter-spacing:0.3px; }
      .kesimpulan-body { border:0.5pt solid #000; padding:4pt 6pt; font-size:7.5pt; line-height:1.35; margin-bottom:6pt; page-break-inside:avoid; }
      .kesimpulan-body .item strong { display:inline-block; min-width:60pt; }
      .choice { font-weight:bold; }
      .choice.selected { color:#000; text-decoration:underline; }
      .choice.strike { color:#888; text-decoration:line-through; }
      ol.catatan-list { margin:2pt 0 0 14pt; padding:0; }
      ol.catatan-list li { margin-bottom:1pt; }
      table.ttd { width:100%; border-collapse:collapse; margin-top:10pt; border:none; page-break-inside:avoid; }
      table.ttd td.ttd-cell { width:33.33%; text-align:center; vertical-align:top; border:none; padding:0 4pt; }
      .ttd-role { font-size:8pt; margin-bottom:2pt; }
      .ttd-space { height:35pt; }
      .ttd-name { border-top:0.5pt solid #000; padding-top:2pt; font-size:8pt; min-height:10pt; }
      .ttd-sub { font-size:8pt; font-weight:bold; margin-top:1pt; }
      .ttd-qr-box { position:relative; width:150px; height:150px; margin:2pt auto 4pt; background:#fff; }
      .ttd-qr-box svg { display:block; width:100%; height:100%; shape-rendering:crispEdges; }
      .ttd-qr-logo { position:absolute; z-index:1; top:50%; left:50%; width:20px; height:20px; padding:1px; transform:translate(-50%,-50%); background:#fff; object-fit:contain; }
      #qrPrintError { display:none; margin:8px; padding:10px; border:1px solid #b00020; color:#b00020; font: bold 12px Arial,sans-serif; }
      .header-flex { display:flex; align-items:center; gap:8pt; margin-bottom:4pt; border-bottom:1pt solid #000; padding-bottom:3pt; }
      .header-flex .header-text { flex:1; }
      .header-flex .header-logo { height:42pt; width:auto; object-fit:contain; }
      @media print {
        html, body { background:#fff; }
        .page + .page { page-break-before: always; }
        table.data-table tbody tr { page-break-inside: avoid; }
        .kesimpulan-body, table.ttd { page-break-inside: avoid; }
      }`;
  },

  header(f) {
    const prodName   = f.PRODUCT_NAME || f.product_name || '';
    const modelName  = f.MODEL || f.model || '';
    const snCustomer = f.SN_CUSTOMER || f.sn_customer || '';
    const testDate   = f.TEST_DATE || f.test_date || Date.now();
    const today = new Date(testDate).toLocaleDateString('id-ID', { day:'2-digit', month:'long', year:'numeric' });

    let logoUrl = 'logo-nab.png';
    try { logoUrl = new URL('logo-nab.png', window.location.href).href; } catch (e) {}

    return `
      <div class="header-flex">
        <div class="header-text">
          <h1 class="doc-title" style="text-align:left; margin:0;">INTERNAL QC TEST CERTIFICATE &amp; INTERNAL CALIBRATION VERIFICATION REPORT</h1>
        </div>
        <img class="header-logo" src="${logoUrl}" alt="NAB"
             onerror="this.style.display='none'" />
      </div>
      <table class="header-info">
        <tr>
          <td class="lbl">NAMA PRODUK</td><td class="sep">:</td><td class="val">${escapeHtml(prodName)}</td>
          <td class="lbl">MODEL</td><td class="sep">:</td><td class="val">${escapeHtml(modelName)}</td>
        </tr>
        <tr>
          <td class="lbl">SN CUSTOMER</td><td class="sep">:</td><td class="val"><strong>${escapeHtml(snCustomer || '-')}</strong></td>
          <td class="lbl">TANGGAL UJI</td><td class="sep">:</td><td class="val">${today}</td>
        </tr>
      </table>`;
  },

  alatUji(f) {
    const insts = f.TEST_INSTRUMENTS || f.test_instruments || [];
    let rows = '';
    insts.forEach((r, i) => {
      rows += `<tr>
        <td class="c w35">${r.no || (i + 1)}</td>
        <td>${escapeHtml(r.nama || r.NAMA || '')}</td>
        <td class="c w220">${escapeHtml(r.sn || r.SN || '')}</td>
      </tr>`;
    });
    return `
      <table class="data-table">
        <thead>
          <tr><th colspan="3" class="section-row">ALAT UJI</th></tr>
          <tr><th class="w35">NO</th><th>NAMA ALAT UJI</th><th class="w220">SN ALAT UJI</th></tr>
        </thead>
        <tbody>${rows || '<tr><td colspan="3" class="c">-</td></tr>'}</tbody>
      </table>`;
  },

  kondisi(f) {
    const e = f.ENV_CONDITIONS || f.env_conditions || {};
    return `
      <table class="data-table">
        <thead>
          <tr><th colspan="4" class="section-row">KONDISI LINGKUNGAN UJI</th></tr>
          <tr><th class="w35">NO</th><th>PARAMETER</th><th class="w140">AWAL</th><th class="w140">AKHIR</th></tr>
        </thead>
        <tbody>
          <tr><td class="c">1</td><td>Suhu</td>
            <td class="c">${escapeHtml(e.suhu_awal || e.SUHU_AWAL || '-')}</td>
            <td class="c">${escapeHtml(e.suhu_akhir || e.SUHU_AKHIR || '-')}</td></tr>
          <tr><td class="c">2</td><td>Kelembapan</td>
            <td class="c">${escapeHtml(e.hum_awal || e.HUM_AWAL || '-')}</td>
            <td class="c">${escapeHtml(e.hum_akhir || e.HUM_AKHIR || '-')}</td></tr>
        </tbody>
      </table>`;
  },

  electrical(f, template) {
    const rows = f.ELECTRICAL_SAFETY || f.electrical_safety || [];
    let rowsHtml = '';
    if (rows.length === 0) {
      rowsHtml = `<tr><td colspan="4" class="c" style="color:#666;">Belum ada data</td></tr>`;
    } else {
      rows.forEach((r, i) => {
        rowsHtml += `<tr>
          <td class="c w35">${r.no || (i + 1)}</td>
          <td>${escapeHtml(r.parameter || r.PARAMETER || '')}</td>
          <td class="c w180">${escapeHtml(r.spesifikasi || r.SPESIFIKASI || '')}</td>
          <td class="c w140">${escapeHtml(r.hasil || r.HASIL || '-')}</td>
        </tr>`;
      });
    }
    return `
      <table class="data-table">
        <thead>
          <tr><th colspan="4" class="section-row">KESELAMATAN LISTRIK UNIT</th></tr>
          <tr>
            <th class="w35">NO</th><th>PARAMETER</th><th class="w180">SPESIFIKASI</th><th class="w140">HASIL UJI</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>`;
  },

  functionUnit(f, from = 0, to) {
    const all = f.FUNCTION_CHECKS || f.function_checks || [];
    const items = all.slice(from, to);
    const showSectionHeader = (from === 0);

    if (!all.length && showSectionHeader) {
      return `
        <table class="data-table">
          <thead>
            <tr><th colspan="4" class="section-row">PEMERIKSAAN FUNGSI / FISIK UNIT</th></tr>
            <tr><th class="w35">NO</th><th>PARAMETER</th><th>SPESIFIKASI</th><th class="w140">HASIL PEMERIKSAAN</th></tr>
          </thead>
          <tbody><tr><td colspan="4" class="c" style="color:#666;">Belum ada data</td></tr></tbody>
        </table>`;
    }
    if (!items.length) return '';
    let rowsHtml = '';
    items.forEach(r => {
      rowsHtml += `<tr>
        <td class="c w35">${r.no}</td>
        <td>${escapeHtml(r.parameter || r.PARAMETER || '')}</td>
        <td>${escapeHtml(r.spesifikasi || r.SPESIFIKASI || '')}</td>
        <td class="c w140">${escapeHtml(r.hasil || r.HASIL || '-')}</td>
      </tr>`;
    });
    return `
      <table class="data-table">
        <thead>
          ${showSectionHeader ? '<tr><th colspan="4" class="section-row">PEMERIKSAAN FUNGSI / FISIK UNIT</th></tr>' : ''}
          <tr><th class="w35">NO</th><th>PARAMETER</th><th>SPESIFIKASI</th><th class="w140">HASIL PEMERIKSAAN</th></tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>`;
  },

  conclusion(f, template) {
    const conclusion = f.CONCLUSION || f.conclusion || '';
    const notes = f.NOTES || f.notes || '';
    const failReason = f.FAIL_REASON || f.fail_reason || '';
    const isLaik = conclusion.toUpperCase().includes('LAIK PAKAI') && !conclusion.toUpperCase().includes('TIDAK');
    const isTidakLaik = conclusion.toUpperCase().includes('TIDAK LAIK');
    const notesList = String(notes).split('\n').map(s => s.trim()).filter(Boolean);
    const notesHtml = notesList.length
      ? `<ol class="catatan-list">${notesList.map(n => `<li>${escapeHtml(n)}</li>`).join('')}</ol>`
      : '';
    const failReasonHtml = isTidakLaik
      ? `<div class="item" style="margin-top:4pt; color:#b00020;">
           <strong>4. Alasan Failed :</strong>
           ${failReason ? escapeHtml(failReason) : '<em style="color:#999;">(tidak diisi)</em>'}
         </div>`
      : '';
    return `
      <div class="kesimpulan-header">KESIMPULAN &amp; CATATAN</div>
      <div class="kesimpulan-body">
        <div class="item">
          <strong>1. Kesimpulan :</strong>
          <span class="choice ${isTidakLaik ? 'selected' : 'strike'}">UNIT DINYATAKAN TIDAK LAIK PAKAI</span>
          &nbsp;/&nbsp;
          <span class="choice ${isLaik ? 'selected' : 'strike'}">UNIT DINYATAKAN LAIK PAKAI</span>
        </div>
        <div class="item" style="margin-top:4pt;">
          <strong>2. Saran :</strong>
          Lakukan pengujian dan kalibrasi ulang secara berkala
        </div>
        <div class="item" style="margin-top:4pt;">
          <strong>3. Catatan :</strong>
          ${notesHtml || '<span style="color:#666;">-</span>'}
        </div>
        ${failReasonHtml}
      </div>`;
  },

  // [V93-4] Pakai firResolveSignatureSlots — subtitle selalu terisi
  ttd(f, template) {
    const firNumber = f.FIR_NUMBER || f.fir_number || '-';
    const approvalStatus = String(f.APPROVAL_STATUS || f.approval_status || '').toUpperCase();
    const conclusion = f.CONCLUSION || f.conclusion ||
      (f.IS_ALL_PASS === true ? 'UNIT DINYATAKAN LAIK PAKAI'
        : f.IS_ALL_PASS === false ? 'UNIT DINYATAKAN TIDAK LAIK PAKAI' : '-');
    const managerApprovedBy = f.MANAGER_QC_APPROVED_BY || f.manager_qc_approved_by;
    const managerApprovedAt = f.MANAGER_QC_APPROVED_AT || f.manager_qc_approved_at;
    const pjtApprovedBy = f.PJT_APPROVED_BY || f.pjt_approved_by;
    const pjtApprovedAt = f.PJT_APPROVED_AT || f.pjt_approved_at;
    const managerApproved = Boolean(managerApprovedBy || managerApprovedAt) ||
      ['PENDING_PJT', 'PENDING_PRODUCTION', 'APPROVED'].includes(approvalStatus);
    const pjtApproved = Boolean(pjtApprovedBy || pjtApprovedAt) ||
      ['PENDING_PRODUCTION', 'APPROVED'].includes(approvalStatus);
    const signers = [
      {
        name: 'Ummi Hanniq',
        role: 'QC Staff',
        approvedAt: f.SUBMITTED_AT || f.submitted_at || f.TEST_DATE || f.test_date || f.CREATED_AT || f.created_at || ''
      },
      { name: 'Fery B Mulyono', role: 'Manager QC', approved: managerApproved, approvedAt: managerApprovedAt || '' },
      { name: 'Devrat Rizkiawan Wicaksono', role: 'PJT', approved: pjtApproved, approvedAt: pjtApprovedAt || '' }
    ];
    let logoUrl = 'Aset/logo_45x45.png';
    try { logoUrl = new URL('Aset/logo_45x45.png', window.location.href).href; } catch (e) {}
    const slots  = firResolveSignatureSlots(template);
    const cells = slots.map((s, i) => {
      const signer = signers[i];
      const isVisible = i === 0 || signer.approved;
      const payload = isVisible ? [
        `FIR NUMBER: ${firNumber}`,
        `PRODUK: ${f.PRODUCT_NAME || f.product_name || '-'}`,
        `MODEL: ${f.MODEL || f.model || '-'}`,
        `TANGGAL UJI: ${f.TEST_DATE || f.test_date || '-'}`,
        `STATUS: ${f.STATUS || f.status || '-'}`,
        `STATUS APPROVAL: ${approvalStatus || '-'}`,
        `KESIMPULAN: ${conclusion}`,
        `PENANDA TANGAN: ${signer.name}`,
        `JABATAN: ${signer.role}`,
        `TANGGAL TANDA TANGAN: ${signer.approvedAt || '-'}`
      ].join('\n') : '';
      return `
        <td class="ttd-cell">
          <div class="ttd-role">${escapeHtml(s.role)}</div>
          <div class="ttd-qr-box"${payload ? ` data-qr-payload="${escapeHtml(payload)}"` : ''}>
            ${payload ? `<img class="ttd-qr-logo" src="${escapeHtml(logoUrl)}" alt="Logo NAB" />` : ''}
          </div>
          <div class="ttd-name">${escapeHtml(isVisible ? signer.name : '') || '&nbsp;'}</div>
          <div class="ttd-sub">${escapeHtml(signer.role || s.subtitle || '')}</div>
        </td>`;
    }).join('');
    return `<table class="ttd"><tr>${cells}</tr></table>`;
  },

  wrapPage(html) { return `<div class="page">${html}</div>`; },

  wrapDoc(title, pagesHtml, extraStyles = '') {
    return `<!DOCTYPE html>
<html><head><meta charset="UTF-8"><title>${escapeHtml(title)}</title>
<script src="https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js"
        integrity="sha384-lQXOAyZwHXE55JFyrOMB7nY2Wv+m5ZWNtJcHrd1rceRQXAYNLak8ukN5TjBTcIwz"
        crossorigin="anonymous"></script>
<style>${this.style()}${extraStyles}</style></head>
<body><div id="qrPrintError"></div>${pagesHtml}
<script>
window.onload=function(){
  const fail=function(message){
    const errorBox=document.getElementById('qrPrintError');
    errorBox.textContent=message;
    errorBox.style.display='block';
    console.error('[FIR print QR]',message);
  };
  const qrBoxes=Array.from(document.querySelectorAll('.ttd-qr-box[data-qr-payload]'));
  if(typeof qrcode!=='function'){
    fail('QR TTD gagal dimuat. Periksa koneksi internet lalu cetak ulang.');
    return;
  }
  if(!qrBoxes.length){
    fail('Data QR tanda tangan tidak ditemukan. Cetakan dibatalkan.');
    return;
  }
  try{
    qrBoxes.forEach(function(box){
      const qr=qrcode(0,'Q');
      qr.addData(box.getAttribute('data-qr-payload'),'Byte');
      qr.make();
      const svgHolder=document.createElement('div');
      svgHolder.innerHTML=qr.createSvgTag(6,24);
      if(!svgHolder.firstElementChild) throw new Error('QR SVG tidak terbentuk.');
      box.insertBefore(svgHolder.firstElementChild,box.firstChild);
    });
  }catch(error){
    fail('QR TTD gagal dibuat: '+error.message+'. Cetakan dibatalkan.');
    return;
  }
  const logos=Array.from(document.querySelectorAll('.ttd-qr-logo'));
  if(logos.some(function(logo){return !logo.complete||!logo.naturalWidth;})){
    fail('Logo NAB gagal dimuat. Periksa aset Aset/logo_45x45.png lalu cetak ulang.');
    return;
  }
  setTimeout(function(){window.print();},350);
};
<\/script>
</body></html>`;
  }
};

// ================================================================
// PRINT — DISPATCHER ke handler
// ================================================================
async function printFirBySn(snId) {
  showLoading();
  try {
    const { data, error } = await sb.from('production_fir')
      .select('*').eq('sn_id', snId).eq('is_active', true)
      .order('created_at', { ascending: false }).limit(1).maybeSingle();
    throwIf(error);
    if (!data) { showMessage('Tidak ada FIR aktif untuk SN ini.', 'error'); return; }
    await _printFirRow(data);
  } catch (e) { showMessage(e.message, 'error'); }
  finally { hideLoading(); }
}

async function printFirById(firId) {
  showLoading();
  try {
    const { data, error } = await sb.from('production_fir')
      .select('*').eq('fir_id', firId).maybeSingle();
    throwIf(error);
    if (!data) { showMessage('FIR tidak ditemukan.', 'error'); return; }
    await _printFirRow(data);
  } catch (e) { console.error('[printFirById]', e); showMessage(e.message, 'error'); }
  finally { hideLoading(); }
}

async function _printFirRow(data) {
  const f = firNormalizeFromDb(data) || toUpper(data);
  const template = await fetchFirTemplate(f.PRODUCT_NAME, f.MODEL);

  const handler = FIR.find(f.PRODUCT_NAME, f.MODEL);
  if (!handler || typeof handler.printDocument !== 'function') {
    showMessage(
      `Print layout belum tersedia untuk produk "${f.PRODUCT_NAME}" (model: "${f.MODEL || '-'}"). ` +
      `Hubungi IT untuk menambahkan handler.`,
      'error'
    );
    console.error(
      `[FIR] ⛔ printDocument tidak tersedia\n` +
      `  Product: "${f.PRODUCT_NAME}"\n` +
      `  Model  : "${f.MODEL || '-'}"\n` +
      `  Handlers terdaftar: ${Object.keys(FIR.registry).join(', ')}\n` +
      `  Aliases           : ${Object.keys(FIR.aliases).join(', ')}`
    );
    return;
  }

  const html = handler.printDocument(f, template);
  const w = window.open('', '_blank', 'width=1000,height=850');
  w.document.open();
  w.document.write(html);
  w.document.close();
}

// ================================================================
// EXPOSE TO GLOBAL WINDOW
// ================================================================
window.loadFirList            = loadFirList;
window.openFirModal           = openFirModal;
window.viewFirModal           = viewFirModal;
window.newFirVersion          = newFirVersion;
window.closeFirModal          = closeFirModal;
window.printFirBySn           = printFirBySn;
window.printFirById           = printFirById;
window.saveFirDraft           = saveFirDraft;
window.submitFir              = submitFir;
window.firAddInstrument       = firAddInstrument;
window.firRemoveInstrument    = firRemoveInstrument;
window.firOnElecChange        = firOnElecChange;
window.firOnElecParafChange   = firOnElecParafChange;
window.firOnFuncChange        = firOnFuncChange;
window.firOnConclusionChange  = firOnConclusionChange;
window.firRecalcOverallStatus = firRecalcOverallStatus;

window.firSection           = firSection;
window.firInput             = firInput;
window.firSelect            = firSelect;
window.firNormalizePerfData = firNormalizePerfData;
window.firResolveDefaultNotes = firResolveDefaultNotes;
window.FIR_STANDARD_NOTES   = FIR_STANDARD_NOTES;