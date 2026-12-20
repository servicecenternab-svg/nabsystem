// ==================== KONFIGURASI ====================
const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbxMlpzVNua-qL6e9LZN0lnzt2YjjJYEdlU9XF8DmM2aozgrcAJGNNMoLf-7f0iDPU10/exec';

const REQUEST_API_URL = 'https://script.google.com/macros/s/AKfycbwnrhwG63EP2469cS98DWXuft_Z7_mNvyS5IY3IG1I1IdaZsFmYX87UnnDt91OLzYem/exec';

document.getElementById('formNAB').action = APPS_SCRIPT_URL;

// Data storage
let actionsArray = [];
let isSubmitting = false;
let serviceRecords = [];
let sparepartInputArray = [];
let sparepartHistoryArray = [];

function loadLocalData() {
  const storedActions = localStorage.getItem('nabActions');
  if (storedActions) {
    try {
      actionsArray = JSON.parse(storedActions);
      if (!Array.isArray(actionsArray)) actionsArray = [];
    } catch(e) { actionsArray = []; }
  } else { actionsArray = []; }
  updateHiddenField();
  renderHistory();
}

function saveServiceRecord(serviceData) {
  const record = { id: Date.now(), timestamp: new Date().toISOString(), ...serviceData, action_history: actionsArray };
  serviceRecords.unshift(record);
  if (serviceRecords.length > 50) serviceRecords.pop();
  localStorage.setItem('serviceRecords', JSON.stringify(serviceRecords));
}

async function fetchActiveServices(monthStart = "", monthEnd = "", status = "", noService = "") {
  try {
    document.getElementById("loadingOverlay").style.display = "flex";
    const response = await fetch(`${APPS_SCRIPT_URL}?action=getActiveServices&monthStart=${monthStart}&monthEnd=${monthEnd}&status=${status}&noService=${noService}`);
    const result = await response.json();
    if (!result.success) {
      showMessage("❌ Gagal mengambil data service", "error");
      return;
    }
    let services = result.data || [];
    if (monthStart) {
      services = services.filter(s => {
        const d = new Date(s.tanggal);
        const ym = d.getFullYear() + "-" + ("0"+(d.getMonth()+1)).slice(-2);
        return ym >= monthStart;
      });
    }
    if (monthEnd) {
      services = services.filter(s => {
        const d = new Date(s.tanggal);
        const ym = d.getFullYear() + "-" + ("0"+(d.getMonth()+1)).slice(-2);
        return ym <= monthEnd;
      });
    }
    if (status) services = services.filter(s => s.status === status);
    if (noService) services = services.filter(s => String(s.noService).toLowerCase().includes(noService.toLowerCase()));
    renderActiveServicesTable(services);
  } catch (err) {
    console.error(err);
    showMessage("❌ Error mengambil data service", "error");
  } finally {
    document.getElementById("loadingOverlay").style.display = "none";
  }
}

function renderActiveServicesTable(services) {

  const container =
    document.getElementById(
      'activeServicesContainer'
    );

  if (!services || services.length === 0) {

    container.innerHTML =
      '<div style="text-align:center;padding:2rem;">Tidak ada service aktif.</div>';

    return;

  }

  let html = `
  <table class="service-table">

    <thead>

      <tr>

        <th>Tanggal</th>

        <th>Request ID</th>

        <th>No Service</th>

        <th>Customer</th>

        <th>Alat</th>

        <th>SN</th>

        <th>Garansi</th>

        <th>Keluhan</th>

        <th>Teknisi</th>

        <th>Estimasi</th>

        <th>Status</th>

        <th>Indikator</th>

      </tr>

    </thead>

    <tbody>
  `;

  services.forEach(s => {

    let formattedDate = '';

    try {

      formattedDate =
        new Date(s.tanggal)
        .toLocaleDateString('id-ID');

    }

    catch {

      formattedDate = s.tanggal;

    }

    const estimasi =
      s.estimasi || '';

    const indicatorColor =
      getIndicatorColor(estimasi, s.tanggal);

    html += `
    <tr
      class="service-row"
      data-noservice="${escapeHtml(s.noService)}"
    >

      <td>${formattedDate}</td>

      <td>
        ${
          s.request_id
          ? `
            <span class="request-badge">
              ${escapeHtml(s.request_id)}
            </span>
            `
          : '-'
        }
      </td>

      <td>
        <strong>
          ${escapeHtml(s.noService)}
        </strong>
      </td>

      <td>${escapeHtml(s.customer)}</td>

      <td>${escapeHtml(s.alat)}</td>

      <td>${escapeHtml(s.sn)}</td>

      <td>${escapeHtml(s.garansi)}</td>

      <td>${escapeHtml(s.keluhan)}</td>

      <td>${escapeHtml(s.teknisi)}</td>

      <td>${escapeHtml(estimasi)}</td>

      <td>${escapeHtml(s.status)}</td>

      <td>
        <span class="indicator ${indicatorColor} ${indicatorColor !== 'indicator-green' ? 'blink' : ''}"></span>
      </td>

    </tr>
    `;

  });

  html += `
    </tbody>
  </table>
  `;

  container.innerHTML = html;

  document
    .querySelectorAll(".service-row")
    .forEach(row => {

      row.addEventListener(
        "click",
        () =>
          handleServiceClick(
            row.getAttribute(
              "data-noservice"
            )
          )
      );

    });

}

function getIndicatorColor(estimasiText, tanggalService) {
  if (!estimasiText || !tanggalService) return "indicator-red";

  const deadline = getDeadlineDate(tanggalService, estimasiText);
  if (!deadline) return "indicator-red";

  const today = new Date();

  // reset jam biar fair
  today.setHours(0,0,0,0);
  deadline.setHours(0,0,0,0);

  const diff = Math.ceil((deadline - today) / (1000 * 60 * 60 * 24));

  // 🔴 terlambat
  if (diff < 0) return "indicator-red";

  // 🟡 hampir deadline (0–1 hari)
  if (diff <= 1) return "indicator-yellow";

  // 🟢 aman
  return "indicator-green";
}

function renderHistory() {
  const tbody = document.getElementById("historyActionTableBody");
  if (!tbody) return;
  if (actionsArray.length === 0) {
    tbody.innerHTML = `<tr><td colspan="4" style="text-align:center;padding:1rem;">Belum ada action.</td></tr>`;
    return;
  }
  const noService = document.getElementById("noServiceField").value || "-";
  let html = "";
  actionsArray.forEach(action => {
    html += `<tr>
      <td>${escapeHtml(noService)}</td>
      <td>${escapeHtml(action.date)}</td>
      <td>${escapeHtml(action.description)}</td>
      <td>${escapeHtml(action.result)}</td>
    </tr>`;
  });
  tbody.innerHTML = html;
}

function updateHiddenField() {
  document.getElementById('actionHistoryField').value = JSON.stringify(actionsArray);
  localStorage.setItem('nabActions', JSON.stringify(actionsArray));
}

function addAction() {
  const date = document.getElementById('actionDate').value;
  const description = document.getElementById('actionDesc').value.trim();
  const result = document.getElementById('actionResult').value.trim();
  if (!date) { showMessage('Harap isi tanggal action.', 'error'); return; }
  if (!description) { showMessage('Harap isi deskripsi action.', 'error'); return; }
  if (!result) { showMessage('Harap isi hasil action.', 'error'); return; }
  actionsArray.push({ date, description, result });
  updateHiddenField();
  renderHistory();
  document.getElementById('actionDate').value = new Date().toISOString().split('T')[0];
  document.getElementById('actionDesc').value = '';
  document.getElementById('actionResult').value = '';
  showMessage('Action berhasil ditambahkan ke history.', 'success');
}

// Tab switching
const tabHeaders = document.querySelectorAll('.tab-item');
const panels = {
  tabDashboard: document.getElementById('tabDashboard'),
  tabCustomer: document.getElementById('tabCustomer'),
  tabRepair: document.getElementById('tabRepair'),
  tabQC: document.getElementById('tabQC'),
  tabSparepart: document.getElementById('tabSparepart'),
  tabAction: document.getElementById('tabAction')
};

function switchTab(activeTabId) {
  Object.values(panels).forEach(panel => { if(panel) panel.classList.remove('active-panel'); });
  tabHeaders.forEach(tab => tab.classList.remove('active'));
  if (panels[activeTabId]) panels[activeTabId].classList.add('active-panel');
  const activeHeader = document.querySelector(`.tab-item[data-tab="${activeTabId}"]`);
  if (activeHeader) activeHeader.classList.add('active');
  if (activeTabId === 'tabDashboard') {
    fetchActiveServices();
    loadRequestService();
  }
}

tabHeaders.forEach(tab => {
  tab.addEventListener('click', function() {
    const tabId = this.getAttribute('data-tab');
    if (tabId && panels[tabId]) switchTab(tabId);
  });
});

// Handle submit
async function handleSubmit(event) {

  event.preventDefault();

  if (isSubmitting) {
    return false;
  }

  isSubmitting = true;

  try {

    const form =
      document.getElementById("formNAB");

    const customer =
      form.customer?.value?.trim();

    const tanggal =
      form.tanggal?.value;

    if (!customer || !tanggal) {

      showMessage(
        '⚠️ Customer dan tanggal wajib diisi',
        'error'
      );

      return false;
    }

    // =========================
    // UPDATE ACTION HISTORY
    // =========================

    updateHiddenField();

    // =========================
    // BUILD DATA
    // =========================

    const formData =
      new FormData(form);

    const data = {};

    formData.forEach((value, key) => {
      data[key] = value;
    });

    // =========================
    // WAJIB
    // =========================

    data.action = "saveService";

    // =========================
    // KIRIM ACTION HISTORY
    // =========================

    data.action_history =
      JSON.stringify(actionsArray);

    // =========================
    // KIRIM SPAREPART SEKALIGUS
    // =========================

    data.spareparts =
      JSON.stringify(sparepartInputArray);

    showMessage(
      '<i class="fas fa-spinner fa-pulse"></i> Menyimpan data...',
      'loading'
    );

    // =========================
    // FETCH
    // =========================

    const response =
      await fetch(APPS_SCRIPT_URL, {

        method: "POST",

        headers: {
          "Content-Type":
          "text/plain;charset=utf-8"
        },

        body:
          JSON.stringify(data)

      });

    // =========================
    // VALIDASI RESPONSE
    // =========================

    if (!response.ok) {

      throw new Error(
        "HTTP Error " + response.status
      );

    }

    const text =
      await response.text();

    console.log("RAW:", text);

    let result = {};

    try {

      result =
        JSON.parse(text);

    }

    catch(err) {

      console.error(err);

      throw new Error(
        "Response bukan JSON valid"
      );

    }

    console.log(result);

    // =========================
    // SUCCESS
    // =========================

    if (result.success) {

      const noService =
        result.noService ||
        data.noService ||
        "";

      // SIMPAN NO SERVICE
      document.getElementById(
        "noServiceField"
      ).value = noService;

      showMessage(
        `✅ Service berhasil disimpan (${noService})`,
        "success"
      );

      // =========================
      // RESET ACTION
      // =========================

      actionsArray = [];

      updateHiddenField();

      renderHistory();

      // =========================
      // RESET SPAREPART INPUT
      // =========================

      sparepartInputArray = [];

      renderInputSparepart();

      // =========================
      // RESET FORM
      // =========================

      form.reset();

      // SET TANGGAL HARI INI
      form.tanggal.value =
        new Date()
        .toISOString()
        .split("T")[0];

      // NO SERVICE TETAP
      document.getElementById(
        "noServiceField"
      ).value = noService;

      // REFRESH DASHBOARD
      fetchActiveServices();

    }

    else {

      throw new Error(
        result.error ||
        "Gagal simpan"
      );

    }

  }

  catch(err) {

    console.error(err);

    showMessage(
      "❌ " + err.message,
      "error"
    );

  }

  finally {

    isSubmitting = false;

  }

  return false;

}

function showMessage(html, type) {
  const container = document.getElementById("msgContainer");
  if (!container) return;
  const msgDiv = document.createElement("div");
  msgDiv.className = `toast-message ${type}`;
  msgDiv.innerHTML = html;
  container.innerHTML = "";
  container.appendChild(msgDiv);
  if (type !== 'loading') {
    setTimeout(() => {
      if (container.firstChild === msgDiv) {
        msgDiv.style.opacity = "0";
        setTimeout(() => { if (container.firstChild === msgDiv) container.innerHTML = ""; }, 800);
      }
    }, 8000);
  }
}

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  str = String(str);
  return str.replace(/[&<>]/g, function(m) {
    if (m === '&') return '&amp;';
    if (m === '<') return '&lt;';
    if (m === '>') return '&gt;';
    return m;
  });
}

function formatDateForInput(dateValue) {
  if (!dateValue) return "";
  try {
    const d = new Date(dateValue);
    const yyyy = d.getFullYear();
    const mm = ("0" + (d.getMonth() + 1)).slice(-2);
    const dd = ("0" + d.getDate()).slice(-2);
    return `${yyyy}-${mm}-${dd}`;
  } catch { return ""; }
}

function formatJam(jamValue) {

  if (!jamValue)
    return "";

  try {

    const date =
      new Date(jamValue);

    return date.toLocaleTimeString(
      "id-ID",
      {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
      }
    );

  }

  catch(err) {

    return jamValue;

  }

}

window.addEventListener("DOMContentLoaded", () => {
  const todayInput = document.querySelector("input[name='tanggal']");
  if (todayInput && !todayInput.value) todayInput.value = new Date().toISOString().split('T')[0];
  const actionDate = document.getElementById('actionDate');
  if (actionDate) actionDate.value = new Date().toISOString().split('T')[0];
  loadLocalData();
  window.addEventListener("DOMContentLoaded", () => {
    const todayInput = document.querySelector("input[name='tanggal']");
    if (todayInput && !todayInput.value)
      todayInput.value = new Date().toISOString().split('T')[0];
    const actionDate = document.getElementById('actionDate');
    if (actionDate)
      actionDate.value = new Date().toISOString().split('T')[0];
    const user = getLoginUser();
    if (user) {
      const teknisiField = document.querySelector('[name="teknisi"]');
      if (teknisiField) {
        teknisiField.value = user.namaLengkap || "";
      }
      const requestByField = document.querySelector('[name="request_by"]');
      if (requestByField) {
        requestByField.value = user.namaLengkap || "";

      }
    }
  
  });
  const addBtn = document.getElementById('addActionBtn');
  if (addBtn) addBtn.addEventListener('click', addAction);
  fetchActiveServices();
  loadRequestService();
  showMessage('<i class="fas fa-info-circle"></i> Dashboard menampilkan service aktif dari Data Center.', 'success');
  setTimeout(() => { const c = document.getElementById("msgContainer"); if(c) c.innerHTML = ""; }, 3500);
});

async function handleServiceClick(noService) {
  try {
    document.getElementById("noServiceField").value = noService;
    document.getElementById("loadingOverlay").style.display = "flex";
    showMessage(`<i class="fas fa-spinner fa-pulse"></i> Memuat data service ${noService}...`, "loading");
    const detailResponse = await fetch(`${APPS_SCRIPT_URL}?action=getServiceDetail&noService=${encodeURIComponent(noService)}`);
    const detailResult = await detailResponse.json();
    if (!detailResult.success) {
      showMessage("❌ Gagal memuat detail service", "error");
      return;
    }
    const d = detailResult.data;
    const form = document.getElementById("formNAB");
    form.tanggal.value = formatDateForInput(d.tanggal);
    form.customer.value = d.customer || "";
    form.contact.value = d.contact || "";
    form.phone.value = d.phone || "";
    form.email.value = d.email || "";
    form.alat.value = d.alat || "";
    form.tipe_alat.value = d.tipe || "";
    form.sn.value = d.sn || "";
    form.garansi.value = d.garansi || "Garansi";
    form.keluhan.value = d.keluhan || "";
    form.teknisi.value = d.teknisi || "";
    form.analisa.value = d.analisa || "";
    form.estimasi.value = d.estimasi || "";
    form.status.value = d.status || "Dalam Perbaikan";
    form.hasil_perbaikan.value = d.hasil_perbaikan || "";
    form.tgl_selesai_perbaikan.value = formatDateForInput(d.tgl_selesai_perbaikan);
    const actionResponse = await fetch(`${APPS_SCRIPT_URL}?action=getServiceActions&noService=${encodeURIComponent(noService)}`);
    const actionResult = await actionResponse.json();
    if (actionResult.success) {
      actionsArray = actionResult.data || [];
      updateHiddenField();
      renderHistory();
    }
    await loadSparepartByService(noService);
    await loadQCHistory(noService);
    switchTab("tabCustomer");
    showMessage(`<i class="fas fa-check-circle"></i> Service <b>${noService}</b> berhasil dimuat`, "success");
  } catch (err) {
    console.error(err);
    showMessage("❌ Error memuat data service", "error");
  } finally {
    document.getElementById("loadingOverlay").style.display = "none";
  }
}

function applyFilter() {
  const monthStart = document.getElementById("filterMonthStart").value;
  const monthEnd = document.getElementById("filterMonthEnd").value;
  const status = document.getElementById("filterStatus").value;
  const noService = document.getElementById("filterNoService").value;
  fetchActiveServices(monthStart, monthEnd, status, noService);
}

function printServiceReport() {
  const noService = document.getElementById("noServiceField").value;
  if (!noService) { showMessage("⚠️ Pilih service terlebih dahulu.", "error"); return; }
  window.open(`servicereport.html?noService=${encodeURIComponent(noService)}`, "_blank");
}

function printActionHistory() {
  const noService = document.getElementById("noServiceField").value;
  if (!noService) { showMessage("⚠️ Pilih service terlebih dahulu.", "error"); return; }
  window.open(`actionhistory.html?noService=${encodeURIComponent(noService)}`, "_blank");
}

async function requestQC() {

  try {

    // ==========================
    // AMBIL NO SERVICE
    // ==========================

    const noService =
      document.getElementById(
        "noServiceField"
      ).value;

    if (!noService) {

      alert(
        "No Service belum dipilih"
      );

      return;

    }

    // ==========================
    // SHOW LOADING
    // ==========================

    document.getElementById(
      "loadingOverlay"
    ).style.display = "flex";

    // ==========================
    // PAYLOAD
    // ==========================

    const payload = {

      action: "requestQC",

      noService: noService,

      request_by:
        document.querySelector(
          '[name="request_by"]'
        ).value || "",

      technician_note:
        document.querySelector(
          '[name="request_note"]'
        ).value || ""

    };

    console.log(
      "REQUEST QC:",
      payload
    );

    // ==========================
    // FETCH
    // ==========================

    await fetch(
      APPS_SCRIPT_URL,
      {
        method: "POST",   
        mode: "no-cors",      
         headers: {
           "Content-Type":
           "text/plain"
          },

        body: JSON.stringify(payload)              

      }
    );



    
    // ==========================
    // HIDE LOADING
    // ==========================

    document.getElementById(
      "loadingOverlay"
    ).style.display = "none";

    // ==========================
    // SUCCESS
    // ==========================

    alert("Permintaan QC berhasil dikirim");

    loadQCHistory(noService);





  }

  catch(err) {

    document.getElementById(
      "loadingOverlay"
    ).style.display = "none";

    console.error(err);

    alert(
      "Terjadi Error:\n" + err
    );

  }

}


function submitQCResult() {
  const form = document.getElementById("formNAB");
  const noService = document.getElementById("noServiceField").value;
  if (!noService) {
    showMessage("⚠️ Pilih service terlebih dahulu.", "error");
    return;
  }
  if (!form.tanggal_qc.value) {
    showMessage("⚠️ Isi Tanggal QC.", "error");
    return;
  }
  if (!form.petugasqc.value) {
    showMessage("⚠️ Isi Petugas QC.", "error");
    return;
  }
  let statusQC = "Pending";
  if (form.qc.value === "OK") statusQC = "OK";
  if (form.qc.value === "REWORK") statusQC = "REWORK";
  const data = {
    action: "submitQCResult",
    noService: noService,
    tanggal: form.tanggal.value,
    customer: form.customer.value,
    alat: form.alat.value,
    sn: form.sn.value,
    teknisi: form.teknisi.value,
    tanggal_qc_request: form.tanggal_qc_request.value,
    catatan_service_qc: form.catatan_service_qc.value,
    tanggal_qc: form.tanggal_qc.value,
    petugasqc: form.petugasqc.value,
    catatan_qc: form.catatan_qc.value,
    status_qc: statusQC
  };
  fetch(APPS_SCRIPT_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(data)
  })
  .then(res => res.text())
  .then(res => {
    if (res.includes("success")) {
      showMessage("✅ Hasil QC berhasil disimpan", "success");
    } else {
      showMessage("❌ Gagal simpan hasil QC", "error");
    }
  })
  .catch(err => {
    console.error(err);
    showMessage("❌ Error kirim hasil QC", "error");
  });
}

async function loadQCHistory(noService) {

  try {

    const res =
      await fetch(

        APPS_SCRIPT_URL +

        "?action=getQCHistory" +

        "&noService=" +

        encodeURIComponent(noService)

      );

    const result =
      await res.json();

    console.log(
      "QC HISTORY:",
      result
    );

    // =========================
    // RENDER TABLE
    // =========================

    if (result.success) {

      renderQCHistory(
        result.data || []
      );

    }

  }

  catch(err) {

    console.error(err);

  }

}

function renderQCHistory(data) {

  const tbody =
    document.getElementById(
      "historyQCTableBody"
    );

  if (!tbody) return;

  // =========================
  // KOSONG
  // =========================

  if (!data || data.length === 0) {

    tbody.innerHTML = `
      <tr>
        <td colspan="8"
          style="
            text-align:center;
            padding:1rem;
          ">
          Belum ada history QC.
        </td>
      </tr>
    `;

    return;

  }

  // =========================
  // RENDER DATA
  // =========================

  let html = "";

  data.forEach(row => {

    html += `
      <tr>

        <td>
          ${row.qc_count || ""}
        </td>

        <td>
          ${row.request_date || ""}
        </td>

        <td>
          ${row.qc_status || ""}
        </td>

        <td>
          ${row.qc_schedule || ""}
        </td>

        <td>
          ${row.qc_technician || ""}
        </td>

        <td>
          ${row.qc_result || ""}
        </td>

        <td>
          ${row.qc_note || ""}
        </td>

        <td>
          ${row.qc_date || ""}
        </td>

      </tr>
    `;

  });

  tbody.innerHTML = html;

}


function clearAllData() {
  if (!confirm("Yakin ingin menghapus semua data pada form?")) return;
  const form = document.getElementById("formNAB");
  form.reset();
  document.getElementById("noServiceField").value = "";
  actionsArray = [];
  updateHiddenField();
  renderHistory();
  sparepartInputArray = [];
  sparepartHistoryArray = [];
  renderInputSparepart();
  const historyBody = document.getElementById("historySparepartBody");
  if (historyBody) {
    historyBody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:1rem; color:#6B7280;">Belum ada history sparepart.</td></tr>`;
  }
  const todayInput = document.querySelector("input[name='tanggal']");
  if (todayInput) todayInput.value = new Date().toISOString().split('T')[0];
  const actionDate = document.getElementById('actionDate');
  if (actionDate) actionDate.value = new Date().toISOString().split('T')[0];
  localStorage.removeItem('nabActions');
  switchTab("tabDashboard");
  showMessage('<i class="fas fa-eraser"></i> Semua data berhasil dibersihkan.', 'success');
}

function addSparepart() {
  let tanggal = document.getElementById("spTanggal").value;
  if (!tanggal) {
    tanggal = new Date().toISOString().split("T")[0];
  }
  const partNo = document.getElementById("spPartNo").value.trim();
  const deskripsi = document.getElementById("spDeskripsi").value.trim();
  const sn = document.getElementById("spSN").value.trim();
  const qty = parseInt(document.getElementById("spQty").value || 1);
  if (!partNo) {
    showMessage("⚠️ Part No wajib diisi", "error");
    return;
  }
  sparepartInputArray.push({
    tanggal_transaksi: tanggal,
    part_no: partNo,
    deskripsi: deskripsi,
    sn_sparepart: sn,
    qty: qty
  });
  renderInputSparepart();
  document.getElementById("spTanggal").value = "";
  document.getElementById("spPartNo").value = "";
  document.getElementById("spDeskripsi").value = "";
  document.getElementById("spSN").value = "";
  document.getElementById("spQty").value = 1;
  showMessage("✅ Sparepart berhasil ditambahkan ke input list", "success");
}

function deleteInputSparepart(index) {
  if (index >= 0 && index < sparepartInputArray.length) {
    sparepartInputArray.splice(index, 1);
    renderInputSparepart();
    showMessage("✅ Sparepart dihapus dari daftar input", "success");
  }
}

function renderInputSparepart() {
  const tbody = document.getElementById("inputSparepartBody");
  tbody.innerHTML = "";
  if (!Array.isArray(sparepartInputArray) || sparepartInputArray.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:1rem;">Belum ada input sparepart.</td></tr>`;
    return;
  }
  let html = "";
  sparepartInputArray.forEach((sp, index) => {
    html += `<tr>
      <td>${sp.tanggal_transaksi || ""}</td>
      <td>${sp.part_no || ""}</td>
      <td>${sp.deskripsi || ""}</td>
      <td>${sp.sn_sparepart || ""}</td>
      <td>${sp.qty || 1}</td>
      <td><button type="button" onclick="deleteInputSparepart(${index})" class="delete-action"><i class="fas fa-trash-alt"></i></button></td>
    </tr>`;
  });
  tbody.innerHTML = html;
}

async function deleteSparepart(index) {
  if (!confirm("Hapus sparepart ini?")) return;
  const sp = sparepartHistoryArray[index];
  try {
    const response = await fetch(APPS_SCRIPT_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        action: "deleteSparepart",
        noService: document.getElementById("noServiceField").value,
        part_no: sp.part_no
      })
    });
    const result = await response.json();
    if (!result.success) throw new Error(result.error);
    sparepartHistoryArray.splice(index, 1);
    renderHistorySparepart();
    showMessage("🗑️ Sparepart berhasil dihapus", "success");
  } catch (err) {
    showMessage("❌ " + err.message, "error");
  }
}

async function loadSparepartByService(noService) {
  try {
    const response = await fetch(`${APPS_SCRIPT_URL}?action=getSparepartByService&noService=${encodeURIComponent(noService)}`);
    const result = await response.json();
    if (!result.success) {
      showMessage("❌ Gagal load sparepart", "error");
      return;
    }
    sparepartHistoryArray = [];
    result.data.forEach(sp => {
      sparepartHistoryArray.push({
        tanggal_transaksi: sp.tanggal_transaksi,
        noService: noService,
        part_no: sp.part_no,
        deskripsi: sp.deskripsi,
        sn_sparepart: sp.sn_sparepart,
        qty: sp.qty || 1
      });
    });
    renderHistorySparepart();
  } catch (err) {
    console.error(err);
    showMessage("❌ Error load sparepart", "error");
  }
}

async function kirimSparepart() {
  const noService = document.getElementById("noServiceField").value;
  if (!noService) {
    showMessage("⚠️ Pilih service terlebih dahulu.", "error");
    return;
  }
  if (!Array.isArray(sparepartInputArray) || sparepartInputArray.length === 0) {
    showMessage("⚠️ Belum ada sparepart input.", "error");
    return;
  }
  try {
    showMessage('<i class="fas fa-spinner fa-pulse"></i> Mengirim sparepart...', 'loading');
    const response = await fetch(APPS_SCRIPT_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        action: "saveSparepart",
        noService: noService,
        spareparts: JSON.stringify(sparepartInputArray)
      })
    });
    const result = await response.json();
    if (result.success) {
      showMessage("✅ Sparepart berhasil disimpan", "success");
      sparepartInputArray = [];
      renderInputSparepart();
      sparepartHistoryArray = [];
      renderHistorySparepart();
      await loadSparepartByService(noService);
    } else {
      showMessage("❌ " + result.error, "error");
    }
  } catch (err) {
    console.error(err);
    showMessage("❌ Gagal kirim sparepart", "error");
  }
}

function renderHistorySparepart() {
  const tbody = document.getElementById("historySparepartBody");
  if (!tbody) return;
  if (!Array.isArray(sparepartHistoryArray) || sparepartHistoryArray.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:1rem;">Belum ada history sparepart.</td></tr>`;
    return;
  }
  let html = "";
  sparepartHistoryArray.forEach((sp, index) => {
    html += `<tr>
      <td>${sp.tanggal_transaksi || ""}</td>
      <td>${sp.noService || ""}</td>
      <td>${sp.part_no || ""}</td>
      <td>${sp.deskripsi || ""}</td>
      <td>${sp.sn_sparepart || ""}</td>
      <td>${sp.qty || 1}</td>
      <td><button type="button" onclick="deleteSparepart(${index})" class="delete-action"><i class="fas fa-trash-alt"></i></button></td>
    </tr>`;
  });
  tbody.innerHTML = html;
}

async function loadRequestService() {

  try {

    const container =
      document.getElementById(
        "requestServiceContainer"
      );

    container.innerHTML =
      `<div style="padding:1rem;">
        Memuat request service...
      </div>`;

    const response =
      await fetch(
        `${REQUEST_API_URL}?action=getRequestService`,
        {
          method: "GET",
          mode: "cors"
        }
      );

    const text =
      await response.text();

    console.log(
      "RAW REQUEST RESPONSE:",
      text
    );

    const result =
      JSON.parse(text);

    console.log(
      "REQUEST RESULT:",
      result
    );

    if (!result.success) {

      container.innerHTML =
        `<div style="color:red;padding:1rem;">
          ${result.error || "Gagal load request"}
        </div>`;

      return;

    }

    renderRequestService(
      result.data || []
    );

  }

  catch(err) {

    console.error(
      "REQUEST ERROR:",
      err
    );

    document.getElementById(
      "requestServiceContainer"
    ).innerHTML =
      `<div style="color:red;padding:1rem;">
        Error load request service
      </div>`;

  }

}

function renderRequestService(data) {
  const container = document.getElementById("requestServiceContainer");

  if (!data || data.length === 0) {
    container.innerHTML =
      `<div style="text-align:center;padding:2rem;">
        Tidak ada request service.
      </div>`;
    return;
  }

  let html = `
  <table class="service-table">
    <thead>
      <tr>
        <th>Request ID</th>
        <th>Tanggal</th>
        <th>Jam</th>
        <th>Nama Alat</th>
        <th>Tipe</th>
        <th>Serial Number</th>
        <th>Kerusakan</th>
        <th>Instansi</th>
        <th>Divisi</th>
        <th>Pemohon</th>
        <th>TLP</th>
        <th>Prioritas</th>
        <th>Status</th>
        <th>Aksi</th>
      </tr>
    </thead>
    <tbody>
  `;

  data.forEach((row, index) => {

    const status = (row.STATUS || "").trim().toUpperCase();

    const statusClass = status === "SELESAI" || status === "ACCEPTED"
      ? "indicator-green"
      : status === "PROSES"
      ? "indicator-yellow"
      : "indicator-red";

    html += `
      <tr>
        <td><strong>${row.REQUEST_ID || ""}</strong></td>
        <td>${row.TANGGAL_REQUEST || ""}</td>
        <td>${formatJam(row.JAM_REQUEST)}</td>
        <td>${row.NAMA_ALAT || ""}</td>
        <td>${row.TIPE || ""}</td>
        <td>${row.SERIAL_NUMBER || ""}</td>
        <td>${row.KERUSAKAN || ""}</td>
        <td>${row.INSTANSI || ""}</td>
        <td>${row.DIVISI || ""}</td>
        <td>${row.NAMA_PEMOHON || ""}</td>
        <td>${row.TLP || ""}</td>
        <td>${row.PRIORITAS || ""}</td>

        <td>
          
          ${row.STATUS === "TERKONFIRMASI" ? "ACCEPTED" : (row.STATUS || "PENDING")}
        </td>

        <td>
           ${
             row.STATUS === "REQUEST"
             ? `
                  <button type="button" class="btn-danger" onclick="konfirmasiRequest('${row.REQUEST_ID}')">
                   <i class="fas fa-check"></i>
                   CONFIRM
                 </button>
               `
              : `
                 <button
                   type="button" class="btn-confirm" disabled>
                   <i class="fas fa-lock"></i>
                   ACCEPTED
                 </button>
               `
            }       
         </td>
      </tr>
    `;
  });

  html += `
    </tbody>
  </table>
  `;

  container.innerHTML = html;
}

async function konfirmasiRequest(requestId) {

  try {

    showMessage(
      '<i class="fas fa-spinner fa-pulse"></i> Memuat data request...',
      'loading'
    );

     // =========================
    // LOCK REQUEST
    // =========================

    const lockResponse = await fetch(
      REQUEST_API_URL,
      {
        method: "POST",
        headers: {
          "Content-Type":
          "application/x-www-form-urlencoded"
        },
        body: new URLSearchParams({
          action: "lockRequest",
          request_id: requestId
        })
      }
    );

    const lockResult = await lockResponse.json();
    if (!lockResult.success) {
      showMessage(
        "❌ Request sedang diproses teknisi lain",
        "error"
      );

      return;
    }
    
    // =========================
    // AMBIL DATA REQUEST
    // =========================

    const response = await fetch(
      `${REQUEST_API_URL}?action=getRequestService`
    );

    const result = await response.json();

    if (!result.success) {

      showMessage(
        "❌ Gagal mengambil data request",
        "error"
      );



      return;

    }

    // =========================
    // CARI REQUEST ID
    // =========================

    const requestData = result.data.find(
      r => r.REQUEST_ID === requestId
    );

    if (!requestData) {

      showMessage(
        "❌ Data request tidak ditemukan",
        "error"
      );

      return;

    }

    // =========================
    // ISI FORM SERVICE
    // =========================

    const form =
      document.getElementById("formNAB");

    // TAB CUSTOMER

    form.tanggal.value =
      convertDate(requestData.TANGGAL_REQUEST);

    form.customer.value =
      requestData.INSTANSI || "";

    form.contact.value =
      requestData.NAMA_PEMOHON || "";

    form.phone.value =
      requestData.TLP || "";

    form.alat.value =
      requestData.NAMA_ALAT || "";

    form.tipe_alat.value =
      requestData.TIPE || "";

    form.sn.value =
      requestData.SERIAL_NUMBER || "";

    form.keluhan.value =
      requestData.KERUSAKAN || "";

    // TAB PERBAIKAN

    form.status.value =
      "Dalam Perbaikan";

    form.analisa.value =
      "";

    form.estimasi.value =
      "";

    form.teknisi.value =
      "";

    // =========================
    // SIMPAN REQUEST ID
    // =========================

    document.getElementById(
      "noServiceField"
    ).value = "";

    // SIMPAN REQUEST ID KE FORM

    document.getElementById(
      "requestIdField"
    ).value = requestId;

    // =========================
    // PINDAH TAB
    // =========================

    switchTab("tabCustomer");

    // =========================
    // NOTIFIKASI
    // =========================
    await loadRequestService();
    
    showMessage(
      `✅ Request ${requestId} berhasil dimuat`,
      "success"
    );

  }

  catch(err) {

    console.error(err);

    showMessage(
      "❌ Gagal memuat request",
      "error"
    );

  }

}

function convertDate(dateStr) {

  if (!dateStr) return "";

  // format: 21-05-2026
  const parts = dateStr.split("-");

  if (parts.length !== 3)
    return "";

  return `${parts[2]}-${parts[1]}-${parts[0]}`;

}

// Fungsi kirimPeminjamanUnit (belum didefinisikan di script asli, ditambahkan agar tidak error)
async function kirimPeminjamanUnit() {
  const noService = document.getElementById("noServiceField").value;
  if (!noService) {
    showMessage("⚠️ Pilih service terlebih dahulu.", "error");
    return;
  }
  const tanggalPinjam = document.querySelector("input[name='tanggal_pinjam_unit']").value;
  if (!tanggalPinjam) {
    showMessage("⚠️ Isi tanggal peminjaman.", "error");
    return;
  }
  try {
    showMessage('<i class="fas fa-spinner fa-pulse"></i> Mengirim peminjaman unit...', 'loading');
    const response = await fetch(APPS_SCRIPT_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        action: "kirimPeminjamanUnit",
        noService: noService,
        tanggal_pinjam_unit: tanggalPinjam
      })
    });
    const result = await response.json();
    if (result.success) {
      showMessage("✅ Peminjaman unit berhasil dikirim", "success");
    } else {
      showMessage("❌ " + (result.error || "Gagal kirim"), "error");
    }
  } catch(err) {
    console.error(err);
    showMessage("❌ Error kirim peminjaman unit", "error");
  }
}

function addWorkDays(startDate, workDays) {
  const date = new Date(startDate);
  let addedDays = 0;

  while (addedDays < workDays) {
    date.setDate(date.getDate() + 1);

    const day = date.getDay(); // 0 = Minggu, 6 = Sabtu
    if (day !== 0 && day !== 6) {
      addedDays++;
    }
  }

  return date;
}

function getDeadlineDate(tanggalService, estimasiText) {
  if (!tanggalService || !estimasiText) return null;

  let days = parseInt(estimasiText);
  if (isNaN(days)) days = 0;

  const start = new Date(tanggalService);
  return addWorkDays(start, days);
}

function addWorkDays(startDate, workDays) {
  let date = new Date(startDate);
  let added = 0;

  while (added < workDays) {
    date.setDate(date.getDate() + 1);

    const day = date.getDay(); 
    // 0 = Minggu, 6 = Sabtu
    if (day !== 0 && day !== 6) {
      added++;
    }
  }

  return date;
}

function getDeadlineDate(tanggalService, estimasiText) {
  if (!tanggalService || !estimasiText) return null;

  const start = new Date(tanggalService);

  let text = String(estimasiText).toLowerCase();

  let workDays = 0;

  const match = text.match(/\d+/);
  if (match) workDays = parseInt(match[0]);

  // konversi minggu → hari kerja
  if (text.includes("minggu")) {
    workDays = workDays * 5;
  }

  return addWorkDays(start, workDays);
}

document.addEventListener("DOMContentLoaded", () => {
  const user = getLoginUser();

  if (!user) return;

  document.getElementById("welcomeUser").innerHTML =
  `<i class="fas fa-user"></i> Selamat datang, ${user.nama}(${user.role})`;

});

