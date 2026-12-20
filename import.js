// ================================================================
// KONFIGURASI SUPABASE - MODUL IMPORT NAB ERP
// PT Nusantara Alkesindo Berdikari
// ================================================================
const SUPABASE_URL = "https://vwhqesnfmbkstivudyne.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_bt6cOCXJPNB0tzdIM9V9PQ_1S2VospR";

const _supabase = (
  typeof window !== "undefined" &&
  window.supabase &&
  typeof window.supabase.createClient === "function"
)
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

const TABLES = {
  sourcing: "import_rnd_vendor_sourcing",
  intlPo: "import_international_po_followup",
  customsDocs: "import_customs_documents",
  operations: "import_operations_monitoring",
  pibDuties: "import_pib_and_duties",
  riskAlerts: "import_risk_alerts"
};

let listRndSourcing = [];
let listIntlPO = [];
let listCustomsDocs = [];
let listOperations = [];
let listPibDuties = [];
let listRiskAlerts = [];

// ================================================================
// UTILITIES, FORMATTER & UI NAVIGATION
// ================================================================
function showLoading() {
  const overlay = document.getElementById("loadingOverlay");
  if (overlay) overlay.style.display = "flex";
}

function hideLoading() {
  const overlay = document.getElementById("loadingOverlay");
  if (overlay) overlay.style.display = "none";
}

function showMessage(text, type = "success") {
  const container = document.getElementById("msgContainer");
  if (!container) return;
  const cls = type === "success" ? "msg-success" : "msg-error";
  container.innerHTML = `<div class="${cls}">${escapeHtml(text)}</div>`;
  setTimeout(() => {
    if (container) container.innerHTML = "";
  }, 5000);
}

function upperCaseInput(el) {
  if (el && typeof el.value === "string") {
    el.value = el.value.toUpperCase();
  }
}

// Perbaikan Error #1: gunakan entity eksplisit (hindari typo seperti `"""`)
function escapeHtml(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Perbaikan Error #3: safeNum tidak pernah mengembalikan NaN / Infinity
function safeNum(val, fallback = 0) {
  const n = parseFloat(String(val ?? "").replace(/,/g, ""));
  return Number.isFinite(n) ? n : fallback;
}

function formatDate(value) {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toISOString().split("T")[0];
}

function formatNumber(val, decimals = 0) {
  const num = safeNum(val, 0);
  return num.toLocaleString("id-ID", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
}

function setTextIfExists(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

function getVal(id, fallback = "") {
  const el = document.getElementById(id);
  return el ? el.value : fallback;
}

function setVal(id, value) {
  const el = document.getElementById(id);
  if (el) el.value = value ?? "";
}

// ================================================================
// TAB NAVIGATION - diperkuat agar tetap jalan meski ada error lain
// ================================================================
function activateTabById(targetId) {
  if (!targetId) return;
  const cleanId = targetId.startsWith("#") ? targetId.slice(1) : targetId;
  const panel = document.getElementById(cleanId);
  if (!panel) {
    console.warn("[TabNav] Panel tidak ditemukan untuk id:", cleanId);
    return;
  }

  document.querySelectorAll(".tab-panel").forEach(p => p.classList.remove("active-panel"));
  document.querySelectorAll(".tab-item").forEach(t => t.classList.remove("active"));

  panel.classList.add("active-panel");
  document.querySelectorAll(".tab-item").forEach(tab => {
    const tabTarget = tab.getAttribute("data-tab") || tab.getAttribute("href");
    if (tabTarget === cleanId || tabTarget === `#${cleanId}`) {
      tab.classList.add("active");
    }
  });
}

function initTabNavigation() {
  if (window.__importTabDelegationBound) return;
  window.__importTabDelegationBound = true;

  document.addEventListener("click", event => {
    const tab = event.target.closest(".tab-item");
    if (!tab) return;
    const targetId = tab.getAttribute("data-tab") || tab.getAttribute("href");
    if (targetId) {
      event.preventDefault();
      try {
        activateTabById(targetId);
      } catch (err) {
        console.error("[TabNav] Gagal aktifkan tab:", targetId, err);
      }
    }
  });

  // Fallback: aktifkan tab default jika tidak ada yang aktif
  const hasActive = document.querySelector(".tab-panel.active-panel");
  if (!hasActive) {
    const first = document.querySelector(".tab-item");
    if (first) {
      const firstTarget = first.getAttribute("data-tab") || first.getAttribute("href");
      if (firstTarget) activateTabById(firstTarget);
    }
  }
}

function generateCode(prefix) {
  const now = new Date();
  const yymm = `${String(now.getFullYear()).slice(-2)}${String(now.getMonth() + 1).padStart(2, "0")}`;
  const rand = Math.floor(100 + Math.random() * 900);
  return `${prefix}-${yymm}-${rand}`;
}

function ensureSupabaseClient() {
  if (!_supabase) {
    throw new Error("Supabase client belum terinisialisasi. Pastikan SDK @supabase/supabase-js sudah dimuat.");
  }
}

// ================================================================
// LOAD ALL DATA DARI SUPABASE
// ================================================================
async function loadAllImportData() {
  showLoading();
  try {
    ensureSupabaseClient();

    const [
      resSourcing,
      resPO,
      resDocs,
      resOps,
      resPib,
      resAlerts
    ] = await Promise.all([
      _supabase.from(TABLES.sourcing).select("*").order("created_at", { ascending: false }),
      _supabase.from(TABLES.intlPo).select("*").in("po_type", ["INTERNASIONAL", "IMPOR", "internasional", "impor"]).order("eta_date", { ascending: true }),
      _supabase.from(TABLES.customsDocs).select("*").order("created_at", { ascending: false }),
      _supabase.from(TABLES.operations).select("*").order("eta_port_date", { ascending: true }),
      _supabase.from(TABLES.pibDuties).select("*").order("pib_date", { ascending: false }),
      _supabase.from(TABLES.riskAlerts).select("*").order("created_at", { ascending: false })
    ]);

    if (resSourcing.error) throw new Error(`Sourcing R&D: ${resSourcing.error.message}`);
    if (resPO.error) throw new Error(`PO Internasional: ${resPO.error.message}`);
    if (resDocs.error) throw new Error(`Dokumen Bea Cukai: ${resDocs.error.message}`);
    if (resOps.error) throw new Error(`Operations Monitoring: ${resOps.error.message}`);
    if (resPib.error) throw new Error(`PIB & Biaya Pabean: ${resPib.error.message}`);
    if (resAlerts.error) throw new Error(`Alert Risiko: ${resAlerts.error.message}`);

    listRndSourcing = resSourcing.data || [];
    listIntlPO = (resPO.data || []).filter(p =>
      ["INTERNASIONAL", "IMPOR"].includes(String(p.po_type || "").toUpperCase())
    );
    listCustomsDocs = resDocs.data || [];
    listOperations = resOps.data || [];
    listPibDuties = resPib.data || [];
    listRiskAlerts = resAlerts.data || [];

    renderTableSourcing(listRndSourcing);
    renderTableIntlPO(listIntlPO);
    renderTableCustomsDocs(listCustomsDocs);
    renderTableOperations(listOperations);
    renderTablePibDuties(listPibDuties);
    renderTableRiskAlerts(listRiskAlerts);

    populatePoDropdowns();
    populateShipmentDropdowns();
    calculateKPI();
  } catch (err) {
    console.error("Load Import Data Error:", err);
    showMessage(err.message || "Gagal memuat data Impor dari Supabase", "error");
  } finally {
    hideLoading();
  }
}

// ================================================================
// 1. SOURCING VENDOR BARU (TERHUBUNG R&D)
// ================================================================
async function saveRndVendorSourcing() {
  const sourcingCode = getVal("srcCode").trim() || generateCode("SRC-RND");
  const rndRequestRef = getVal("srcRndRef").trim();
  const itemName = getVal("srcItemName").trim();
  const itemSpec = getVal("srcItemSpec").trim();
  const regulatoryRuleRef = getVal("srcRuleRef").trim();
  const candidateVendorName = getVal("srcVendorName").trim();
  const manufacture = getVal("srcManufacture").trim();
  const country = getVal("srcCountry").trim();
  const vendorContact = getVal("srcVendorContact").trim();
  const linkVendor = getVal("srcVendorLink").trim();
  const sourcingStatus = getVal("srcStatus", "SEARCHING");
  const notes = getVal("srcNotes").trim();

  if (!itemName || !candidateVendorName) {
    showMessage("Nama Item/Komponen dan Nama Kandidat Vendor wajib diisi!", "error");
    return;
  }

  showLoading();
  try {
    ensureSupabaseClient();

    const payload = {
      sourcing_code: sourcingCode,
      rnd_request_ref: rndRequestRef || null,
      item_name: itemName,
      item_spec: itemSpec || null,
      regulatory_rule_ref: regulatoryRuleRef || null,
      candidate_vendor_name: candidateVendorName,
      manufacture: manufacture || null,
      country: country || null,
      vendor_contact: vendorContact || null,
      link_vendor: linkVendor || null,
      sourcing_status: sourcingStatus,
      notes: notes || null
    };

    const { error } = await _supabase
      .from(TABLES.sourcing)
      .upsert(payload, { onConflict: "sourcing_code" });

    if (error) throw new Error(error.message);

    showMessage("Data sourcing vendor baru R&D berhasil disimpan!");
    await loadAllImportData();
  } catch (err) {
    showMessage(err.message || "Gagal menyimpan data sourcing vendor", "error");
  } finally {
    hideLoading();
  }
}

function renderTableSourcing(data) {
  const tbody = document.getElementById("tableBodySourcing");
  if (!tbody) return;
  tbody.innerHTML = "";

  if (!data || data.length === 0) {
    tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted">Belum ada data sourcing vendor baru dari R&D</td></tr>`;
    return;
  }

  data.forEach(d => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><strong>${escapeHtml(d.sourcing_code)}</strong></td>
      <td>${escapeHtml(d.rnd_request_ref || "-")}</td>
      <td>
        <strong>${escapeHtml(d.item_name)}</strong><br>
        <small class="text-muted">${escapeHtml(d.item_spec || "")}</small>
      </td>
      <td>${escapeHtml(d.regulatory_rule_ref || "-")}</td>
      <td><strong>${escapeHtml(d.candidate_vendor_name)}</strong></td>
      <td>${escapeHtml(d.manufacture || "-")} (${escapeHtml(d.country || "-")})</td>
      <td>${escapeHtml(d.vendor_contact || "-")}</td>
      <td><span class="badge-status">${escapeHtml(d.sourcing_status)}</span></td>
      <td>${escapeHtml(d.notes || "-")}</td>
    `;
    tbody.appendChild(tr);
  });
}

// ================================================================
// 2. FOLLOW-UP PO INTERNASIONAL (TERHUBUNG PURCHASING)
// ================================================================
async function saveInternationalPoFollowup() {
  const poNumber = getVal("poIntlNumber").trim();
  const poType = "INTERNASIONAL";
  const vendorName = getVal("poIntlVendor").trim();
  const manufacture = getVal("poIntlManufacture").trim();
  const country = getVal("poIntlCountry").trim();
  const vendorContact = getVal("poIntlContact").trim();
  const linkVendor = getVal("poIntlLink").trim();
  const itemsSummary = getVal("poIntlItems").trim();
  const currency = getVal("poIntlCurrency", "USD");
  const poTotalAmount = safeNum(getVal("poIntlAmount", "0"), 0);
  const paymentStatus = getVal("poIntlPaymentStatus", "UNPAID");
  const poStatus = getVal("poIntlStatus", "OPEN");
  const etdDate = getVal("poIntlEtd") || null;
  const etaDate = getVal("poIntlEta") || null;
  const revisedEtaDate = getVal("poIntlRevisedEta") || null;
  const followupNotes = getVal("poIntlNotes").trim();

  if (!poNumber || !vendorName) {
    showMessage("Nomor PO Internasional dan Nama Vendor wajib diisi!", "error");
    return;
  }

  showLoading();
  try {
    ensureSupabaseClient();

    const payload = {
      po_number: poNumber,
      po_type: poType,
      vendor_name: vendorName,
      manufacture: manufacture || null,
      country: country || null,
      vendor_contact: vendorContact || null,
      link_vendor: linkVendor || null,
      items_summary: itemsSummary || null,
      currency: currency,
      po_total_amount: poTotalAmount,
      payment_status: paymentStatus,
      po_status: poStatus,
      etd_date: etdDate,
      eta_date: etaDate,
      revised_eta_date: revisedEtaDate,
      followup_notes: followupNotes || null,
      last_followup_at: new Date().toISOString()
    };

    const { error } = await _supabase
      .from(TABLES.intlPo)
      .upsert(payload, { onConflict: "po_number" });

    if (error) throw new Error(error.message);

    showMessage("Follow-up PO Internasional berhasil disimpan!");
    await loadAllImportData();
  } catch (err) {
    showMessage(err.message || "Gagal menyimpan follow-up PO Internasional", "error");
  } finally {
    hideLoading();
  }
}

function getEffectiveEta(po) {
  return po.revised_eta_date || po.eta_date || null;
}

function renderTableIntlPO(data) {
  const tbody = document.getElementById("tableBodyIntlPO");
  if (!tbody) return;
  tbody.innerHTML = "";

  if (!data || data.length === 0) {
    tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted">Belum ada data PO Internasional untuk di-follow up</td></tr>`;
    return;
  }

  data.forEach(d => {
    const effEta = getEffectiveEta(d);
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><strong>${escapeHtml(d.po_number)}</strong></td>
      <td>
        <strong>${escapeHtml(d.vendor_name)}</strong><br>
        <small class="text-muted">${escapeHtml(d.manufacture || "-")} | ${escapeHtml(d.country || "-")}</small>
      </td>
      <td>${escapeHtml(d.items_summary || "-")}</td>
      <td>${escapeHtml(d.currency || "USD")} ${formatNumber(d.po_total_amount, 2)}</td>
      <td><span class="badge-status">${escapeHtml(d.payment_status)}</span></td>
      <td>${formatDate(d.etd_date)}</td>
      <td>
        <strong>${formatDate(effEta)}</strong>
        ${d.revised_eta_date ? `<br><small class="text-muted">ETA Awal: ${formatDate(d.eta_date)}</small>` : ""}
      </td>
      <td><span class="badge-status">${escapeHtml(d.po_status)}</span></td>
      <td>${escapeHtml(d.followup_notes || "-")}</td>
    `;
    tbody.appendChild(tr);
  });
}

function populatePoDropdowns() {
  const targets = ["docPoNumber", "opsPoNumber", "pibPoNumber"];
  targets.forEach(id => {
    const sel = document.getElementById(id);
    if (!sel) return;
    const currentVal = sel.value;
    sel.innerHTML = `<option value="">-- Pilih PO Internasional --</option>`;
    listIntlPO.forEach(p => {
      if (p.po_number) {
        const label = `${p.po_number} - ${p.vendor_name} (ETA: ${formatDate(getEffectiveEta(p))})`;
        sel.appendChild(new Option(label, p.po_number));
      }
    });
    if (currentVal) sel.value = currentVal;
  });
}

// ================================================================
// 3. DOKUMEN BEA CUKAI (ALKES & PURNA JUAL)
// ================================================================
async function saveCustomsDocument() {
  const shipmentRef = getVal("docShipmentRef").trim();
  const poNumber = getVal("docPoNumber").trim();
  const importCategory = getVal("docCategory", "MEDICAL_DEVICE");
  const documentType = getVal("docType").trim();
  const documentNumber = getVal("docNumber").trim();
  const documentDate = getVal("docDate") || null;
  const expiryDate = getVal("docExpiryDate") || null;
  const docStatus = getVal("docStatus", "PENDING");
  const fileUrl = getVal("docFileUrl").trim();
  const remarks = getVal("docRemarks").trim();

  if (!shipmentRef || !documentType) {
    showMessage("Referensi Shipment dan Jenis Dokumen Bea Cukai wajib diisi!", "error");
    return;
  }

  const matchedPo = listIntlPO.find(p => p.po_number === poNumber);
  const matchedOps = listOperations.find(o => o.shipment_code === shipmentRef || o.po_number === poNumber);

  showLoading();
  try {
    ensureSupabaseClient();

    const payload = {
      shipment_ref: shipmentRef,
      po_id: matchedPo ? matchedPo.id : (matchedOps ? matchedOps.po_id : null),
      po_number: poNumber || (matchedOps ? matchedOps.po_number : null),
      import_category: importCategory,
      document_type: documentType,
      document_number: documentNumber || null,
      document_date: documentDate,
      expiry_date: expiryDate,
      doc_status: docStatus,
      file_url: fileUrl || null,
      remarks: remarks || null
    };

    const { error } = await _supabase
      .from(TABLES.customsDocs)
      .insert(payload);

    if (error) throw new Error(error.message);

    showMessage("Dokumen Bea Cukai berhasil disimpan!");
    await loadAllImportData();
  } catch (err) {
    showMessage(err.message || "Gagal menyimpan dokumen Bea Cukai", "error");
  } finally {
    hideLoading();
  }
}

async function updateCustomsDocStatus(docId, newStatus) {
  if (!docId || !newStatus) return;
  showLoading();
  try {
    ensureSupabaseClient();
    const { error } = await _supabase
      .from(TABLES.customsDocs)
      .update({ doc_status: newStatus })
      .eq("id", docId);

    if (error) throw new Error(error.message);
    showMessage(`Status dokumen diperbarui menjadi ${newStatus}`);
    await loadAllImportData();
  } catch (err) {
    showMessage(err.message || "Gagal memperbarui status dokumen", "error");
  } finally {
    hideLoading();
  }
}

// Perbaikan Error #2: hindari inline JS di atribut; pakai data-doc-id + listener
function renderTableCustomsDocs(data) {
  const tbody = document.getElementById("tableBodyCustomsDocs");
  if (!tbody) return;
  tbody.innerHTML = "";

  if (!data || data.length === 0) {
    tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted">Belum ada dokumen Bea Cukai untuk Alkes maupun Purna Jual</td></tr>`;
    return;
  }

  data.forEach(d => {
    const categoryLabel = d.import_category === "AFTER_SALES"
      ? "Purna Jual (After Sales)"
      : "Peralatan Medis / Alkes";
    const fileLink = d.file_url
      ? `<a href="${escapeHtml(d.file_url)}" target="_blank" rel="noopener noreferrer">Lihat File</a>`
      : "-";

    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><strong>${escapeHtml(d.shipment_ref)}</strong><br><small class="text-muted">${escapeHtml(d.po_number || "-")}</small></td>
      <td><span class="badge-status">${escapeHtml(categoryLabel)}</span></td>
      <td><strong>${escapeHtml(d.document_type)}</strong></td>
      <td>${escapeHtml(d.document_number || "-")}</td>
      <td>${formatDate(d.document_date)}</td>
      <td>${formatDate(d.expiry_date)}</td>
      <td><span class="badge-status">${escapeHtml(d.doc_status)}</span></td>
      <td>${fileLink}</td>
      <td>
        <select class="doc-status-select" data-doc-id="${escapeHtml(d.id)}">
          <option value="PENDING" ${d.doc_status === "PENDING" ? "selected" : ""}>PENDING</option>
          <option value="SUBMITTED" ${d.doc_status === "SUBMITTED" ? "selected" : ""}>SUBMITTED</option>
          <option value="VERIFIED" ${d.doc_status === "VERIFIED" ? "selected" : ""}>VERIFIED</option>
          <option value="REJECTED" ${d.doc_status === "REJECTED" ? "selected" : ""}>REJECTED</option>
        </select>
      </td>
    `;

    const selectEl = tr.querySelector(".doc-status-select");
    if (selectEl) {
      selectEl.addEventListener("change", () => {
        updateCustomsDocStatus(d.id, selectEl.value);
      });
    }

    tbody.appendChild(tr);
  });
}

// ================================================================
// 4. OPERATIONS MONITORING IMPOR & PENGELUARAN BARANG
// ================================================================
function autoFillOperationFromPO() {
  const poNum = getVal("opsPoNumber");
  const matched = listIntlPO.find(p => p.po_number === poNum);
  if (!matched) return;

  const effEta = getEffectiveEta(matched);
  if (effEta && !getVal("opsEtaPort")) {
    setVal("opsEtaPort", formatDate(effEta));
  }
}

async function saveImportOperation() {
  const shipmentCode = getVal("opsShipmentCode").trim() || generateCode("SHP-IMP");
  const poNumber = getVal("opsPoNumber").trim();
  const importPurpose = getVal("opsPurpose", "MEDICAL_DEVICE");
  const portOfLoading = getVal("opsPortLoading").trim();
  const portOfDischarge = getVal("opsPortDischarge").trim();
  const blAwbNumber = getVal("opsBlAwb").trim();
  const containerInfo = getVal("opsContainer").trim();
  const customsLane = getVal("opsCustomsLane", "PENDING");
  const operationStage = getVal("opsStage", "BOOKING");
  const etaPortDate = getVal("opsEtaPort") || null;
  const actualArrivalDate = getVal("opsActualArrival") || null;
  const sppbNumber = getVal("opsSppbNumber").trim();
  const sppbReleaseDate = getVal("opsSppbReleaseDate") || null;
  const freeTimeDeadline = getVal("opsFreeTime") || null;
  const operationalNotes = getVal("opsNotes").trim();

  if (!shipmentCode) {
    showMessage("Kode Shipment wajib diisi!", "error");
    return;
  }

  const matchedPo = listIntlPO.find(p => p.po_number === poNumber);

  showLoading();
  try {
    ensureSupabaseClient();

    const payload = {
      shipment_code: shipmentCode,
      po_id: matchedPo ? matchedPo.id : null,
      po_number: poNumber || null,
      import_purpose: importPurpose,
      port_of_loading: portOfLoading || null,
      port_of_discharge: portOfDischarge || null,
      bl_awb_number: blAwbNumber || null,
      container_info: containerInfo || null,
      customs_lane: customsLane,
      operation_stage: operationStage,
      eta_port_date: etaPortDate,
      actual_arrival_date: actualArrivalDate,
      sppb_number: sppbNumber || null,
      sppb_release_date: sppbReleaseDate,
      free_time_deadline: freeTimeDeadline,
      operational_notes: operationalNotes || null
    };

    const { error } = await _supabase
      .from(TABLES.operations)
      .upsert(payload, { onConflict: "shipment_code" });

    if (error) throw new Error(error.message);

    showMessage("Operations monitoring impor & pengeluaran barang berhasil disimpan!");
    await loadAllImportData();
  } catch (err) {
    showMessage(err.message || "Gagal menyimpan data operations monitoring", "error");
  } finally {
    hideLoading();
  }
}

function renderTableOperations(data) {
  const tbody = document.getElementById("tableBodyOperations");
  if (!tbody) return;
  tbody.innerHTML = "";

  if (!data || data.length === 0) {
    tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted">Belum ada data monitoring impor & pengeluaran barang</td></tr>`;
    return;
  }

  data.forEach(d => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><strong>${escapeHtml(d.shipment_code)}</strong><br><small class="text-muted">${escapeHtml(d.po_number || "-")}</small></td>
      <td>${escapeHtml(d.import_purpose || "-")}</td>
      <td>${escapeHtml(d.port_of_loading || "-")} → ${escapeHtml(d.port_of_discharge || "-")}</td>
      <td>${escapeHtml(d.bl_awb_number || "-")}<br><small class="text-muted">${escapeHtml(d.container_info || "-")}</small></td>
      <td><span class="badge-status">${escapeHtml(d.customs_lane || "PENDING")}</span></td>
      <td><span class="badge-status">${escapeHtml(d.operation_stage)}</span></td>
      <td>ETA: ${formatDate(d.eta_port_date)}<br>ATA: ${formatDate(d.actual_arrival_date)}</td>
      <td>
        SPPB: <strong>${escapeHtml(d.sppb_number || "-")}</strong><br>
        Keluar: ${formatDate(d.sppb_release_date)}
      </td>
      <td>${formatDate(d.free_time_deadline)}</td>
    `;
    tbody.appendChild(tr);
  });
}

function populateShipmentDropdowns() {
  const targets = ["docShipmentRef", "pibShipmentCode"];
  targets.forEach(id => {
    const sel = document.getElementById(id);
    if (!sel) return;
    const currentVal = sel.value;
    sel.innerHTML = `<option value="">-- Pilih Shipment --</option>`;
    listOperations.forEach(o => {
      if (o.shipment_code) {
        const label = `${o.shipment_code} (${o.po_number || "No PO"} - ${o.operation_stage})`;
        sel.appendChild(new Option(label, o.shipment_code));
      }
    });
    if (currentVal) sel.value = currentVal;
  });
}

// ================================================================
// 5. PENCATATAN PIB & BIAYA PABEAN
// ================================================================
// Perbaikan Error #3: kalkulasi aman & konsisten terhadap input kosong/NaN
function calcTotalCustomsCost() {
  const beaMasuk = safeNum(getVal("pibBeaMasuk", "0"), 0);
  const ppnImport = safeNum(getVal("pibPpn", "0"), 0);
  const pph22Import = safeNum(getVal("pibPph22", "0"), 0);
  const ppjkHandling = safeNum(getVal("pibPpjk", "0"), 0);
  const demurrageStorage = safeNum(getVal("pibDemurrage", "0"), 0);
  const otherCost = safeNum(getVal("pibOtherCost", "0"), 0);

  let total = beaMasuk + ppnImport + pph22Import + ppjkHandling + demurrageStorage + otherCost;
  if (!Number.isFinite(total)) total = 0;

  setVal("pibTotalCost", total.toFixed(2));
  return total;
}

function calcCifIdr() {
  const cifForeign = safeNum(getVal("pibCifForeign", "0"), 0);
  const rawRate = safeNum(getVal("pibExchangeRate", "1"), 1);
  const rate = rawRate > 0 && Number.isFinite(rawRate) ? rawRate : 1;

  let cifIdr = cifForeign * rate;
  if (!Number.isFinite(cifIdr)) cifIdr = 0;

  setVal("pibCifIdr", cifIdr.toFixed(2));
  return cifIdr;
}

function bindPibCalcListeners() {
  if (window.__pibCalcListenersBound) return;
  window.__pibCalcListenersBound = true;

  const cifIds = ["pibCifForeign", "pibExchangeRate"];
  cifIds.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener("input", calcCifIdr);
  });

  const costIds = ["pibBeaMasuk", "pibPpn", "pibPph22", "pibPpjk", "pibDemurrage", "pibOtherCost"];
  costIds.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener("input", calcTotalCustomsCost);
  });
}

async function savePibAndDuties() {
  const pibNumber = getVal("pibNumber").trim();
  const pibDate = getVal("pibDate");
  const shipmentCode = getVal("pibShipmentCode").trim();
  const poNumber = getVal("pibPoNumber").trim();
  const hsCodeNote = getVal("pibHsCodeNote").trim();
  const currency = getVal("pibCurrency", "USD");
  const rawRate = safeNum(getVal("pibExchangeRate", "1"), 1);
  const exchangeRateIdr = rawRate > 0 && Number.isFinite(rawRate) ? rawRate : 1;
  const cifForeignAmount = safeNum(getVal("pibCifForeign", "0"), 0);
  const cifIdrAmount = calcCifIdr();

  const beaMasukIdr = safeNum(getVal("pibBeaMasuk", "0"), 0);
  const ppnImportIdr = safeNum(getVal("pibPpn", "0"), 0);
  const pph22ImportIdr = safeNum(getVal("pibPph22", "0"), 0);
  const ppjkHandlingIdr = safeNum(getVal("pibPpjk", "0"), 0);
  const demurrageStorageIdr = safeNum(getVal("pibDemurrage", "0"), 0);
  const otherCustomsCostIdr = safeNum(getVal("pibOtherCost", "0"), 0);
  const paymentStatus = getVal("pibPaymentStatus", "UNPAID");
  const notes = getVal("pibNotes").trim();

  calcTotalCustomsCost();

  if (!pibNumber || !pibDate) {
    showMessage("Nomor PIB dan Tanggal PIB wajib diisi!", "error");
    return;
  }

  const matchedOps = listOperations.find(o => o.shipment_code === shipmentCode);

  showLoading();
  try {
    ensureSupabaseClient();

    const payload = {
      pib_number: pibNumber,
      pib_date: pibDate,
      operation_id: matchedOps ? matchedOps.id : null,
      shipment_code: shipmentCode || null,
      po_number: poNumber || (matchedOps ? matchedOps.po_number : null),
      hs_code_note: hsCodeNote || null,
      currency: currency,
      exchange_rate_idr: exchangeRateIdr,
      cif_foreign_amount: cifForeignAmount,
      cif_idr_amount: cifIdrAmount,
      bea_masuk_idr: beaMasukIdr,
      ppn_import_idr: ppnImportIdr,
      pph22_import_idr: pph22ImportIdr,
      ppjk_handling_idr: ppjkHandlingIdr,
      demurrage_storage_idr: demurrageStorageIdr,
      other_customs_cost_idr: otherCustomsCostIdr,
      payment_status: paymentStatus,
      notes: notes || null
    };

    const { error } = await _supabase
      .from(TABLES.pibDuties)
      .upsert(payload, { onConflict: "pib_number" });

    if (error) throw new Error(error.message);

    showMessage("Pencatatan PIB & Biaya Pabean berhasil disimpan!");
    await loadAllImportData();
  } catch (err) {
    showMessage(err.message || "Gagal menyimpan PIB & Biaya Pabean", "error");
  } finally {
    hideLoading();
  }
}

function getRowCustomsTotal(d) {
  if (d && d.total_customs_cost_idr !== undefined && d.total_customs_cost_idr !== null) {
    return safeNum(d.total_customs_cost_idr, 0);
  }
  return (
    safeNum(d.bea_masuk_idr, 0) +
    safeNum(d.ppn_import_idr, 0) +
    safeNum(d.pph22_import_idr, 0) +
    safeNum(d.ppjk_handling_idr, 0) +
    safeNum(d.demurrage_storage_idr, 0) +
    safeNum(d.other_customs_cost_idr, 0)
  );
}

function renderTablePibDuties(data) {
  const tbody = document.getElementById("tableBodyPibDuties");
  if (!tbody) return;
  tbody.innerHTML = "";

  if (!data || data.length === 0) {
    tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted">Belum ada pencatatan PIB & biaya pabean</td></tr>`;
    return;
  }

  data.forEach(d => {
    const computedTotal = getRowCustomsTotal(d);
    const demurrageVal = safeNum(d.demurrage_storage_idr, 0);

    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><strong>${escapeHtml(d.pib_number)}</strong><br><small class="text-muted">${formatDate(d.pib_date)}</small></td>
      <td>${escapeHtml(d.shipment_code || "-")}<br><small class="text-muted">${escapeHtml(d.po_number || "-")}</small></td>
      <td>${escapeHtml(d.currency || "USD")} ${formatNumber(d.cif_foreign_amount, 2)}<br><small class="text-muted">IDR ${formatNumber(d.cif_idr_amount, 0)}</small></td>
      <td>IDR ${formatNumber(d.bea_masuk_idr, 0)}</td>
      <td>IDR ${formatNumber(d.ppn_import_idr, 0)}</td>
      <td>IDR ${formatNumber(d.pph22_import_idr, 0)}</td>
      <td style="color:${demurrageVal > 0 ? "#EF4444" : "#6EE7B7"}">IDR ${formatNumber(demurrageVal, 0)}</td>
      <td><strong>IDR ${formatNumber(computedTotal, 0)}</strong></td>
      <td><span class="badge-status">${escapeHtml(d.payment_status)}</span></td>
    `;
    tbody.appendChild(tr);
  });
}

// ================================================================
// 6. ALERT KETERLAMBATAN & DEMURRAGE RISK
// ================================================================
async function saveRiskAlert() {
  const alertCode = getVal("alertCode").trim() || generateCode("ALRT-IMP");
  const sourceModule = getVal("alertSource", "OPERATIONS");
  const referenceCode = getVal("alertRefCode").trim();
  const riskType = getVal("alertRiskType", "DEMURRAGE_RISK");
  const severity = getVal("alertSeverity", "HIGH");
  const dueDate = getVal("alertDueDate") || null;
  const description = getVal("alertDescription").trim();
  const mitigationAction = getVal("alertMitigation").trim();

  if (!referenceCode || !description) {
    showMessage("Kode Referensi dan Deskripsi Risiko wajib diisi!", "error");
    return;
  }

  showLoading();
  try {
    ensureSupabaseClient();

    const payload = {
      alert_code: alertCode,
      source_module: sourceModule,
      reference_code: referenceCode,
      risk_type: riskType,
      severity: severity,
      due_date: dueDate,
      description: description,
      mitigation_action: mitigationAction || null,
      is_resolved: false
    };

    const { error } = await _supabase
      .from(TABLES.riskAlerts)
      .upsert(payload, { onConflict: "alert_code" });

    if (error) throw new Error(error.message);

    showMessage("Alert keterlambatan / risiko demurrage berhasil disimpan!");
    await loadAllImportData();
  } catch (err) {
    showMessage(err.message || "Gagal menyimpan alert risiko", "error");
  } finally {
    hideLoading();
  }
}

async function resolveRiskAlert(alertId) {
  if (!alertId) return;
  showLoading();
  try {
    ensureSupabaseClient();
    const { error } = await _supabase
      .from(TABLES.riskAlerts)
      .update({
        is_resolved: true,
        resolved_at: new Date().toISOString()
      })
      .eq("id", alertId);

    if (error) throw new Error(error.message);

    showMessage("Alert risiko telah ditandai selesai (Resolved)!");
    await loadAllImportData();
  } catch (err) {
    showMessage(err.message || "Gagal memperbarui status alert", "error");
  } finally {
    hideLoading();
  }
}

function renderTableRiskAlerts(data) {
  const tbody = document.getElementById("tableBodyRiskAlerts");
  if (!tbody) return;
  tbody.innerHTML = "";

  if (!data || data.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" class="text-center text-muted">Tidak ada alert keterlambatan atau risiko demurrage tercatat</td></tr>`;
    return;
  }

  data.forEach(d => {
    const isCriticalOrHigh = ["HIGH", "CRITICAL"].includes(String(d.severity || "").toUpperCase());
    const statusText = d.is_resolved ? "RESOLVED" : "ACTIVE";

    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><strong>${escapeHtml(d.alert_code)}</strong></td>
      <td>${escapeHtml(d.source_module)}<br><small class="text-muted">${escapeHtml(d.reference_code)}</small></td>
      <td><strong>${escapeHtml(d.risk_type)}</strong></td>
      <td style="color:${isCriticalOrHigh ? "#EF4444" : "#F59E0B"}"><strong>${escapeHtml(d.severity)}</strong></td>
      <td>${formatDate(d.due_date)}</td>
      <td>${escapeHtml(d.description)}<br><small class="text-muted">Mitigasi: ${escapeHtml(d.mitigation_action || "-")}</small></td>
      <td><span class="badge-status">${escapeHtml(statusText)}</span></td>
      <td class="alert-action-cell"></td>
    `;

    const actionCell = tr.querySelector(".alert-action-cell");
    if (actionCell) {
      if (d.is_resolved) {
        actionCell.innerHTML = `<span class="text-muted">Selesai</span>`;
      } else {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = "Tandai Selesai";
        btn.addEventListener("click", () => resolveRiskAlert(d.id));
        actionCell.appendChild(btn);
      }
    }

    tbody.appendChild(tr);
  });
}

// ================================================================
// KPI SUMMARY MODUL IMPORT
// ================================================================
function calculateKPI() {
  const activeIntlPo = listIntlPO.filter(p =>
    !["ARRIVED", "CLOSED"].includes(String(p.po_status || "").toUpperCase())
  ).length;
  setTextIfExists("kpiActiveIntlPO", activeIntlPo);

  const activeShipments = listOperations.filter(o =>
    !["SPPB_RELEASED", "DELIVERED"].includes(String(o.operation_stage || "").toUpperCase())
  ).length;
  setTextIfExists("kpiActiveShipments", activeShipments);

  const totalDutiesIdr = listPibDuties.reduce((acc, row) => acc + getRowCustomsTotal(row), 0);
  setTextIfExists("kpiTotalCustomsCost", `IDR ${formatNumber(totalDutiesIdr, 0)}`);

  const activeAlerts = listRiskAlerts.filter(a => !a.is_resolved).length;
  setTextIfExists("kpiActiveAlerts", activeAlerts);
}

// ================================================================
// INISIALISASI HALAMAN - dibuat defensif agar satu error
// tidak menghentikan seluruh proses
// ================================================================
function safeRun(name, fn) {
  try {
    fn();
  } catch (err) {
    console.error(`[Init] ${name} gagal:`, err);
  }
}

async function initImportPage() {
  // 1) Selalu inisialisasi tab terlebih dahulu (prioritas utama)
  safeRun("initTabNavigation", initTabNavigation);

  // 2) Inisialisasi listener & kalkulasi PIB
  safeRun("bindPibCalcListeners", bindPibCalcListeners);
  safeRun("calcCifIdr", calcCifIdr);
  safeRun("calcTotalCustomsCost", calcTotalCustomsCost);

  // 3) Load data Supabase (async)
  try {
    await loadAllImportData();
  } catch (err) {
    console.error("[Init] loadAllImportData gagal:", err);
  }
}

if (document.readyState === "loading") {
  window.addEventListener("DOMContentLoaded", initImportPage);
} else {
  initImportPage();
}


function openKpiReportImport(mode = 'team', poNumber = '') {
  const today = new Date();
  const firstOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  const fmt = (d) => d.toISOString().split('T')[0];

  const params = new URLSearchParams({
    mode: mode,
    start: fmt(firstOfMonth),
    end:   fmt(today)
  });
  if (mode === 'single' && poNumber) params.set('po', poNumber);

  window.open(`kpireport-import.html?${params.toString()}`, '_blank');
}

// ================================================================
// EKSPOR KE WINDOW (untuk onclick di HTML)
// ================================================================
window.loadAllImportData = loadAllImportData;
window.saveRndVendorSourcing = saveRndVendorSourcing;
window.saveInternationalPoFollowup = saveInternationalPoFollowup;
window.saveCustomsDocument = saveCustomsDocument;
window.saveImportOperation = saveImportOperation;
window.autoFillOperationFromPO = autoFillOperationFromPO;
window.savePibAndDuties = savePibAndDuties;
window.saveRiskAlert = saveRiskAlert;
window.upperCaseInput = upperCaseInput;