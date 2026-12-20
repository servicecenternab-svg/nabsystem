// ================================================================
// KONFIGURASI
// ================================================================
const API_URL = "https://script.google.com/macros/s/AKfycbyOEMEZJ-kszfCRJ9gYx1NfWuRkVB9MvqP3WbtCcYCGFbHFPHaNUz-SVncHYKcEcSYGqg/exec";

// ================================================================
// LOADING UTILITY
// ================================================================
function showLoading() {
  document.getElementById('loadingOverlay').style.display = 'flex';
}
function hideLoading() {
  document.getElementById('loadingOverlay').style.display = 'none';
}

// ================================================================
// TAB SYSTEM
// ================================================================
const tabHeaders = document.querySelectorAll('.tab-item');
const panels = {
  tabMasterFIR: document.getElementById('tabMasterFIR'),
  tabVisual: document.getElementById('tabVisual'),
  tabElectrical: document.getElementById('tabElectrical'),
  tabPerformance: document.getElementById('tabPerformance'),
  tabFinalQC: document.getElementById('tabFinalQC')
};

function switchTab(activeTabId) {
  Object.values(panels).forEach(p => p.classList.remove('active-panel'));
  tabHeaders.forEach(t => t.classList.remove('active'));
  if (panels[activeTabId]) panels[activeTabId].classList.add('active-panel');
  const header = document.querySelector(`.tab-item[data-tab="${activeTabId}"]`);
  if (header) header.classList.add('active');
}

tabHeaders.forEach(tab => {
  tab.addEventListener('click', function() {
    switchTab(this.getAttribute('data-tab'));
  });
});

// ================================================================
// FORMAT TANGGAL & MESSAGE
// ================================================================
function formatTanggal(dateString) {
  if (!dateString) return '';
  const d = new Date(dateString);
  if (isNaN(d.getTime())) return dateString;
  return d.toLocaleDateString('id-ID', {
    day: '2-digit', month: '2-digit', year: 'numeric'
  });
}

function showMessage(text, type = 'success') {
  const container = document.getElementById('msgContainer');
  const cls = type === 'success' ? 'msg-success' : 'msg-error';
  container.innerHTML = `<div class="${cls}">${text}</div>`;
  setTimeout(() => { container.innerHTML = ''; }, 6000);
}

// ================================================================
// API CALL
// ================================================================
async function callAPI(params, body=null){

  const formData = new URLSearchParams();


  Object.keys(params).forEach(key=>{
    formData.append(key, params[key]);
  });


  if(body){

    Object.keys(body).forEach(key=>{

      let value = body[key];

      if(typeof value === "object"){
        value = JSON.stringify(value);
      }

      formData.append(key,value);

    });

  }


  const response = await fetch(API_URL,{

    method:"POST",

    body:formData

  });


  const result = await response.json();

  return result;

}

// ================================================================
// MASTER FIR
// ================================================================
async function saveMasterFIR() {
  const data = {
    action:'saveMasterFIR',
    firNo: document.getElementById('firId').value.trim(),
    firName: document.getElementById('firName').value.trim(),
    product: document.getElementById('firProduct').value.trim(),
    model: document.getElementById('firModel').value.trim(),
    revision: document.getElementById('firRevision').value,
    status: document.getElementById('firStatus').value,
    createdBy: document.getElementById('firCreatedBy').value.trim(),
    createdDate: document.getElementById('firCreatedDate').value,
    notes: document.getElementById('firNotes').value.trim()
  };

  if (!data.firNo) { showMessage('FIR ID wajib diisi!', 'error'); return; }
  if (!data.product || !data.model) { showMessage('Product dan Model wajib diisi!', 'error'); return; }
  showLoading();
  try {
    const result = await callAPI({ action: 'saveMasterFIR' }, data);
    if (result.success !== false) {
      showMessage('Data FIR berhasil disimpan!', 'success');
      loadMasterFIR();
      ['firId','firName','firProduct','firModel','firCreatedBy','firCreatedDate','firNotes']
        .forEach(id => document.getElementById(id).value = '');
    } else {
      showMessage(result.error || 'Gagal menyimpan FIR', 'error');
    }
  } catch (err) {
    showMessage('Terjadi kesalahan: ' + err.message, 'error');
  }
  hideLoading();
}


async function loadMasterFIR() {
  showLoading();
  try {
    const result = await callAPI({ action: 'getMasterFIR' });
    console.log("MASTER FIR RESULT:", result);
    const tbody = document.getElementById('masterFIRTableBody');
    if (!result.success || !result.data || result.data.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" class="text-center text-muted">Belum ada data FIR</td></tr>`;
      return;
    }
    let html = '';
    result.data.forEach(row => {
      html += `<tr onclick="selectFIR('${row.FIR_ID}')" style="cursor:pointer">       
        <td>${row.FIR_ID || ''}</td>
        <td>${row.FIR_NAME || ''}</td>
        <td>${row.PRODUCT || ''}</td>
        <td>${row.MODEL || ''}</td>
        <td>${row.REVISION || ''}</td>
        <td>
         <span class="badge-status-table pass">
           ${row.STATUS || ''}
         </span>
        </td>
        <td>${row.CREATED_BY || ''}</td>
        <td>${formatTanggal(row.CREATED_DATE)}</td>
      </tr>`;
    });
    tbody.innerHTML = html;
  } catch (err) {
    showMessage('Gagal memuat FIR: ' + err.message, 'error');
  }
  hideLoading();
}

async function selectFIR(firId){

  showLoading();

  try {

    // isi FIR ke semua modul
    document.getElementById("visFIRNo").value = firId;
    document.getElementById("elecFIRNo").value = firId;
    document.getElementById("perfFIRNo").value = firId;
    document.getElementById("finalFIRNo").value = firId;


    // ambil data FIR
    const fir = await callAPI({
      action:"getFIRByNo",
      firNo:firId
    });


    console.log("FIR DETAIL =", fir);


    if(fir.success){


      const data = fir.data;


      // =========================
      // ISI MASTER FIR
      // =========================

      document.getElementById("firId").value =
        data.FIR_ID || "";


      document.getElementById("firName").value =
        data.FIR_NAME || "";


      document.getElementById("firProduct").value =
        data.PRODUCT || "";


      document.getElementById("firModel").value =
        data.MODEL || "";


      document.getElementById("firRevision").value =
        data.REVISION || "1";


      document.getElementById("firStatus").value =
        data.STATUS || "ACTIVE";


      document.getElementById("firCreatedBy").value =
        data.CREATED_BY || "";


      document.getElementById("firCreatedDate").value =
        data.CREATED_DATE
        ? data.CREATED_DATE.substring(0,10)
        : "";


      document.getElementById("firNotes").value =
        data.NOTES || "";



      // simpan untuk performance
      currentProduct = data.PRODUCT;
      currentModel = data.MODEL;

      console.log("PERFORMANCE CONTEXT");
      console.log("currentProduct =", currentProduct);
      console.log("currentModel =", currentModel);
      console.log("perfFIRNo =", document.getElementById("perfFIRNo").value);



      // load template
      loadVisualTemplate();
      loadElectricalTemplate();

      await loadPerformanceTestGroups(firId);
      await loadPerformanceParameter(firId);

      loadPerformanceTemplateBuilder(
        data.PRODUCT,
        data.MODEL
      );


      showMessage(
        "FIR terpilih : " + firId,
        "success"
      );


      switchTab("tabPerformance");


    }else{

      showMessage(
        fir.error,
        "error"
      );

    }


  }catch(err){

    showMessage(
      err.message,
      "error"
    );

  }


  hideLoading();

}

// ================================================================
// VISUAL INSPECTION
// ================================================================
function addVisualRow(parameter = '', spesifikasi = '') {

  const tbody =
    document.getElementById('visTableBody');

  const rowCount =
    tbody.children.length + 1;

  const tr =
    document.createElement('tr');

  tr.innerHTML = `
    <td>${rowCount}</td>

    <td>
      <input
        type="text"
        class="vis-param"
        value="${parameter}">
    </td>

    <td>
      <input
        type="text"
        class="vis-spec"
        value="${spesifikasi}">
    </td>

    <td>
      <button
        type="button"
        class="btn-danger"
        onclick="this.closest('tr').remove();renumberVisual();">
        Hapus
      </button>
    </td>
  `;

  tbody.appendChild(tr);

}

function renumberVisual() {
  document.querySelectorAll('#visTableBody tr').forEach((row, idx) => row.children[0].textContent = idx + 1);
}

async function saveVisualInspection(){

  const firId =
    document.getElementById("visFIRNo").value.trim();


  if(!firId){

    showMessage(
      "Pilih FIR terlebih dahulu",
      "error"
    );

    return;
  }


  const rows =
    document.querySelectorAll("#visTableBody tr");


  const items=[];


  rows.forEach(row=>{


    const parameter =
      row.querySelector(".vis-param")?.value.trim();


    const spesifikasi =
      row.querySelector(".vis-spec")?.value.trim();


    if(parameter){

      items.push({

        parameter:parameter,
        spesifikasi:spesifikasi

      });

    }

  });



  if(items.length===0){

    showMessage(
      "Tambahkan parameter visual",
      "error"
    );

    return;

  }



  showLoading();


  try{


    const result =
      await callAPI(

        {
          action:"saveVisualTemplate"
        },

        {
          firId:firId,
          items:JSON.stringify(items)
        }

      );



    if(result.success){


      showMessage(
        "Visual Inspection berhasil disimpan",
        "success"
      );


      loadVisualTemplate();


    }else{


      showMessage(
        result.error,
        "error"
      );


    }



  }catch(e){

    showMessage(
      e.message,
      "error"
    );

  }



  hideLoading();

}

async function loadVisualInspection() {
  showLoading();
  try {
    const result = await callAPI({ action: 'getVisualInspection' });
    const tbody = document.getElementById('visualTableBody');
    if (!result.success || !result.data || result.data.length === 0) {
      tbody.innerHTML = `<tr><td colspan="3" class="text-center text-muted">Belum ada data</td></tr>`;
      return;
    }
    const grouped = {};
    result.data.forEach(row => {
      const key = row.FIR_NO;
      if (!grouped[key]) grouped[key] = { tanggal: row.TANGGAL, count: 0 };
      grouped[key].count++;
    });
    let html = '';
    for (const [fir, info] of Object.entries(grouped)) {
      html += `<tr>
        <td>${formatTanggal(info.tanggal)}</td>
        <td>${fir}</td>
        <td>${info.count} item</td>
      </tr>`;
    }
    tbody.innerHTML = html;
  } catch (err) { showMessage('Gagal memuat: ' + err.message, 'error'); }
  hideLoading();
}

// ================================================================
// ELECTRICAL SAFETY TEST
// ================================================================
function addElecRow(parameter = '', spesifikasi = '') {
  const tbody = document.getElementById('elecTableBody');
  const rowCount = tbody.children.length + 1;
  const tr = document.createElement('tr');
  tr.innerHTML = `
   <td>${rowCount}</td>
   <td>
     <input type="text" class="elec-param" value="${parameter}">
   </td>
   <td>
     <input type="text" class="elec-spec" value="${spesifikasi}">
   </td>

   <td>
     <button type="button" class="btn-danger" onclick="this.closest('tr').remove();renumberElec();">
       Hapus
     </button>
   </td>      
  `;

  tbody.appendChild(tr);

}
function renumberElec() {
  document.querySelectorAll('#elecTableBody tr').forEach((row, idx) => row.children[0].textContent = idx + 1);
}

async function saveElectricalSafetyTest() {

  const firId =
    document.getElementById("elecFIRNo").value.trim();

  if (!firId) {
    showMessage("Pilih FIR terlebih dahulu", "error");
    return;
  }

  const rows =
    document.querySelectorAll("#elecTableBody tr");

  const items = [];

  rows.forEach(row => {

    const parameter =
      row.querySelector(".elec-param")?.value.trim();

    const spesifikasi =
      row.querySelector(".elec-spec")?.value.trim();

    if (parameter) {

      items.push({
        parameter,
        spesifikasi
      });

    }

  });

  if (items.length === 0) {
    showMessage("Tambahkan parameter electrical", "error");
    return;
  }

  showLoading();

  try {

    const result =
      await callAPI(
        {
          action: "saveElectricalTemplate"
        },
        {
          firId,
          items: JSON.stringify(items)
        }
      );

    if (result.success) {

      showMessage(
        "Electrical Safety Test berhasil disimpan",
        "success"
      );

      loadElectricalTemplate();

    } else {

      showMessage(
        result.error || "Gagal menyimpan",
        "error"
      );

    }

  } catch (err) {

    showMessage(
      err.message,
      "error"
    );

  }

  hideLoading();

}

async function loadElectricalTemplate() {

  const firId =
    document.getElementById("elecFIRNo").value;

  if (!firId) return;

  try {

    const result =
      await callAPI({
        action: "getElectricalTemplate",
        firId
      });

    const tbody =
      document.getElementById("elecTableBody");

    tbody.innerHTML = "";

    if (result.success) {

      result.data.forEach(row => {

        addElecRow(
          row.PARAMETER,
          row.SPESIFIKASI
        );

      });

    }

  } catch (err) {

    showMessage(
      err.message,
      "error"
    );

  }

}

// ================================================================
// PERFORMANCE TEST - DINAMIS
// ================================================================
let currentPerfTemplate = null;
let currentProduct = "";
let currentModel = "";
let performanceHeaders = [];

// Saat FIR ID diisi, muat template



async function loadPerformanceTemplate(product, model){

    if(!product || !model) return;

    try{

        const result = await callAPI({
            action:"getPerformanceTemplate",
            product:product,
            model:model
        });

        console.log("HASIL API =", result);

        if(!result.success){
            showMessage(result.error,"error");
            return;
        }

        renderPerformanceTable(result.data);

    }catch(err){

        console.log(err);

    }

}

async function loadPerformanceTemplateBuilder(product, model){

    if(!product || !model) return;

    try{

        const result = await callAPI({

            action:"getPerformanceTemplateBuilder",
            product:product,
            model:model

        });

        if(!result.success){
            return;
        }

        // sementara hanya tampilkan hasil
        console.log(result.data);

    }catch(err){

        console.log(err);

    }

}



function renderPerformanceTable(template) {

    const thead = document.querySelector("#perfParameterTable thead");
    const tbody = document.getElementById("perfTableBody");

    thead.innerHTML = "";
    tbody.innerHTML = "";

    if (!template || template.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="20" style="text-align:center">
                    Tidak ada template
                </td>
            </tr>`;
        return;
    }

    //-------------------------------------------------
    // HEADER
    //-------------------------------------------------

    const header = template[0];

    let headerHtml = "<tr>";

    const activeCols = [];

    for (let i = 1; i <= 15; i++) {

        const value = header["COL" + i];

        if (value && value.toString().trim() !== "") {

            activeCols.push(i);

            headerHtml += `<th>${value}</th>`;
        }

    }

    headerHtml += "</tr>";

    thead.innerHTML = headerHtml;

    //-------------------------------------------------
    // BODY
    //-------------------------------------------------

    for (let r = 1; r < template.length; r++) {

        const row = template[r];

        let tr = "<tr>";

        activeCols.forEach(col => {

            const value = row["COL" + col] || "";

            const headerName = (header["COL" + col] || "").toUpperCase();

            //-------------------------------------------------
            // Kolom hasil ukur dibuat input
            //-------------------------------------------------

            if (
                headerName.includes("HASIL") ||
                headerName.includes("RESULT") ||
                headerName.includes("ACTUAL") ||
                headerName.includes("DATA") ||
                headerName.includes("NILAI")
            ) {

                tr += `
                    <td>
                        <input
                            type="text"
                            class="perf-col-${col}"
                            value="${value}"
                            style="width:100%">
                    </td>`;

            } else {

                tr += `<td>${value}</td>`;

            }

        });

        tr += "</tr>";

        tbody.innerHTML += tr;

    }

}

// Tambah baris manual
function addPerformanceRow() {

    if (performanceHeaders.length === 0) {

        showMessage(
            "Header Performance belum tersedia.",
            "error"
        );

        return;

    }

    const tbody =
        document.getElementById("perfTableBody");

    const rowNo =
        tbody.rows.length + 1;

    const tr =
        document.createElement("tr");

    let html = `<td>${rowNo}</td>`;

    // Membuat input sesuai jumlah header
    performanceHeaders.forEach(() => {

        html += `
            <td>
                <input
                    type="text"
                    style="width:100%;">
            </td>
        `;

    });

    html += `
        <td>
            <button
                class="btn-danger"
                onclick="deletePerformanceRow(this)">
                Hapus
            </button>
        </td>
    `;

    tr.innerHTML = html;

    tbody.appendChild(tr);

}

function deletePerformanceRow(btn) {

    btn.closest("tr").remove();

    renumberPerformanceRows();

}

function renumberPerformanceRows() {

    document
        .querySelectorAll("#perfTableBody tr")
        .forEach((row, index) => {

            row.cells[0].innerHTML = index + 1;

        });

}

async function savePerformanceTest() {
  const firNo = document.getElementById('perfFIRNo').value.trim();
  const tanggal = document.getElementById('perfTanggal').value;
  if (!firNo) { showMessage('FIR ID wajib diisi!', 'error'); return; }
  if (!tanggal) { showMessage('Tanggal wajib diisi!', 'error'); return; }
  if (!currentPerfTemplate) {
    showMessage('Template Performance belum dimuat. Masukkan FIR ID terlebih dahulu.', 'error');
    return;
  }

  const rows = document.querySelectorAll('#perfTableBody tr');
  const items = [];
  for(let i = 1; i <= total; i++){
     headers.push(
       document.getElementById("header"+i).value.trim()
     );
  }
  
  rows.forEach(row => {
    const inputs = row.querySelectorAll('input');
    const rowData = {};
    inputs.forEach((input) => {
      const classList = input.className.split(' ');
      const colClass = classList.find(c => c.startsWith('perf-col-'));
      if (colClass) {
        const colIndex = colClass.split('-')[2];
        rowData[`COL${colIndex}_VALUE`] = input.value.trim();
      }
    });
    // Ambil nomor dari baris
    const noTd = row.querySelector('td:first-child');
    rowData.NO = noTd ? noTd.textContent.trim() : '';
    const parameterTd =row.querySelector('td:nth-child(2)');
    const specTd =row.querySelector('td:nth-child(3)');
    rowData.PARAMETER =parameterTd ?parameterTd.innerText.trim():'';
    rowData.SPESIFIKASI =specTd ?specTd.innerText.trim():'';
    items.push(rowData);
  });

  if (items.length === 0) { showMessage('Tidak ada data untuk disimpan.', 'error'); return; }

  const data = {
    action:'savePerformanceTest',
    firNo:firNo,
    tanggal:tanggal,
    product:currentPerfTemplate.product || '',
    model:currentPerfTemplate.model || '',
    hasil:'PASS',
    catatan:'',
    items:JSON.stringify(items)
  };
  showLoading();
  try {
    const result = await callAPI({ action: 'savePerformanceTest' }, data);
    if (result.success !== false) {
      showMessage('Data Performance berhasil disimpan!', 'success');
     
      document.getElementById('perfTanggal').value = '';
      // Biarkan tabel terisi untuk edit berikutnya
    } else {
      showMessage(result.error || 'Gagal menyimpan', 'error');
    }
  } catch (err) {
    showMessage('Kesalahan: ' + err.message, 'error');
  }
  hideLoading();
}



// ================================================================
// INISIALISASI
// ================================================================


// EXPOSE ke global
window.saveMasterFIR = saveMasterFIR;
window.loadMasterFIR = loadMasterFIR;
window.selectFIR = selectFIR;
window.addVisualRow = addVisualRow;
window.saveVisualInspection = saveVisualInspection;
window.loadVisualInspection = loadVisualInspection;
window.addElecRow = addElecRow;
window.saveElectricalSafetyTest = saveElectricalSafetyTest;
window.loadElectricalTemplate = loadElectricalTemplate;
window.addPerformanceRow = addPerformanceRow;
window.savePerformanceTest = savePerformanceTest;
window.loadVisualTemplate = loadVisualTemplate;
window.loadPerformanceTemplate = loadPerformanceTemplate;
window.switchTab = switchTab;
window.savePerformanceHeader = savePerformanceHeader;
window.loadPerformanceParameter = loadPerformanceParameter;
window.addPerformanceParameterRow = addPerformanceParameterRow;
window.renumberPerformanceRows = renumberPerformanceRows;



window.onload = function(){
  loadMasterFIR();
};

document.addEventListener("DOMContentLoaded",()=>{


  loadMasterFIR();
});

async function loadVisualTemplate(){

 const firId =
 document.getElementById("visFIRNo").value;


 if(!firId)return;


 const result =
 await callAPI({
 action:"getVisualTemplate",
 firId
 });


 const tbody =
 document.getElementById("visTableBody");


 tbody.innerHTML="";


 if(result.success){

   result.data.forEach(row=>{

     addVisualRow(
       row.PARAMETER,
       row.SPESIFIKASI
     );

   });

 }

}

function buildHeaderForm() {

    const total =
        parseInt(document.getElementById("jumlahKolom").value);

    const area =
        document.getElementById("headerBuilderArea");

    let html = "";

    html += `
        <table class="service-table">
            <thead>
                <tr>
                    <th style="width:70px">No</th>
                    <th>Nama Header</th>
                </tr>
            </thead>
            <tbody>
    `;

    for (let i = 1; i <= total; i++) {

        html += `
            <tr>

                <td>${i}</td>

                <td>

                    <input
                        type="text"
                        id="header${i}"
                        placeholder="Header ${i}">

                </td>

            </tr>
        `;

    }

    html += `
            </tbody>
        </table>

        <div style="margin-top:20px;display:flex;gap:10px;flex-wrap:wrap;">

            <button
                type="button"
                class="btn-secondary"
                onclick="savePerformanceHeader()">

                <i class="fas fa-save"></i>

                Simpan Header

            </button>

        </div>
    `;

    area.innerHTML = html;

}

function createTemplateTable() {

    const total =
        parseInt(document.getElementById("jumlahKolom").value);

    const testGroup =
        document.getElementById("testGroupName").value.trim();

    if(testGroup==""){

        showMessage("Isi Test Group terlebih dahulu","error");
        return;

    }

    let html=`

        <h3 style="margin-top:20px;">
            ${testGroup}
        </h3>

        <table
            class="service-table">

            <thead>

                <tr>

                    <th>NO</th>

    `;

    // Membuat Header
    for(let i=1;i<=total;i++){

        const header=
            document.getElementById("header"+i).value.trim();

        html+=`

            <th>${header}</th>

        `;

    }

    html+=`

                    <th>Aksi</th>

                </tr>

            </thead>

            <tbody id="builderBody">

            </tbody>

        </table>

        <br>

        <button
            class="btn-secondary"
            onclick="addBuilderRow()">

            Tambah Baris

        </button>

    `;

    document.getElementById("templatePreview").innerHTML=html;

    addBuilderRow();

}

function addBuilderRow(){

    const tbody =
        document.getElementById("builderBody");

    const total =
        parseInt(document.getElementById("jumlahKolom").value);

    const rowNo =
        tbody.rows.length + 1;

    const tr =
        document.createElement("tr");

    let html=`<td>${rowNo}</td>`;

    for(let i=1;i<=total;i++){

        html+=`

            <td>

                <input
                    type="text"
                    style="width:100%;">

            </td>

        `;

    }

    html+=`

        <td>

            <button
                class="btn-danger"
                onclick="this.closest('tr').remove();renumberBuilder();">

                Hapus

            </button>

        </td>

    `;

    tr.innerHTML=html;

    tbody.appendChild(tr);

}

function renumberBuilder(){

    document.querySelectorAll("#builderBody tr")
    .forEach((row,index)=>{

        row.cells[0].innerHTML=index+1;

    });

}

async function savePerformanceHeader() {

    console.log("===== SAVE PERFORMANCE HEADER =====");

    const firId = document.getElementById("perfFIRNo").value.trim();
    const product = currentProduct;
    const model = currentModel;
    const testGroup = document.getElementById("testGroupName").value.trim();

    console.log("FIR ID :", firId);
    console.log("Product :", product);
    console.log("Model :", model);
    console.log("Test Group :", testGroup);

    if (!firId) {
        showMessage("Silakan pilih FIR terlebih dahulu.", "error");
        return;
    }

    if (!product || !model) {
        showMessage("Product atau Model belum terbaca.", "error");
        return;
    }

    if (!testGroup) {
        showMessage("Test Group wajib diisi.", "error");
        return;
    }

    const total = parseInt(document.getElementById("jumlahKolom").value);

    if (!total || total < 1) {
        showMessage("Jumlah kolom tidak valid.", "error");
        return;
    }

    const headers = [];

    for (let i = 1; i <= total; i++) {

        const value = document.getElementById("header" + i).value.trim();

        if (value === "") {
            showMessage("Header ke-" + i + " masih kosong.", "error");
            return;
        }

        headers.push(value);

    }

    console.log("Headers :", headers);

    showLoading();

    try {

        const result = await callAPI(

            {
                action: "savePerformanceHeader"
            },

            {
                firId: firId,
                product: product,
                model: model,
                testGroup: testGroup,
                headers: headers
            }

        );

        console.log(result);

        if (result.success) {

            showMessage("Header berhasil disimpan.", "success");

            createTemplateTable();

        } else {

            showMessage(result.error || "Gagal menyimpan header.", "error");

        }

    } catch (err) {

        console.error(err);

        showMessage(err.message, "error");

    } finally {

        hideLoading();

    }

}

async function loadPerformanceHeader(firId, testGroup) {

    try {

        const result = await callAPI({

            action: "getPerformanceHeader",

            firId: firId,

            testGroup: testGroup

        });

        console.log("HEADER :", result);

        if (!result.success) {

            performanceHeaders = [];

            document.getElementById("perfTableHead").innerHTML = "";

            return;

        }

        performanceHeaders = result.headers;

        renderPerformanceHeader();

    } catch (err) {

        console.log(err);

    }

}

async function loadPerformanceTestGroups(firId) {

    try {

        const result = await callAPI({
            action: "getPerformanceTestGroups",
            firId: firId
        });

        console.log(result);

        const combo =
            document.getElementById("perfTestGroup");

        combo.innerHTML =
            `<option value="">-- Pilih Test Group --</option>`;

        if (!result.success) return;

        result.data.forEach(group => {

            combo.innerHTML += `
                <option value="${group}">
                    ${group}
                </option>
            `;

        });

    } catch(err){

        console.log(err);

    }

}

async function loadPerformanceParameter(firId, testGroup) {

    try {

        const result = await callAPI({

            action: "getPerformanceParameter",
            firId: firId,
            testGroup: testGroup

        });

        console.log("RESULT =", result);

        console.log("PARAMETER :", result);

        if (!result.success) {

            return;

        }

        const tbody =
            document.getElementById("perfTableBody");

        tbody.innerHTML = "";

        result.data.forEach(row => {

            console.log("ROW =", row);

            addPerformanceParameterRow(row);

        });

    } catch (err) {

        console.log(err);

    }

}

function addPerformanceParameterRow(data = {}) {

    const tbody =
        document.getElementById("perfTableBody");

    const tr =
        document.createElement("tr");

    let html = `

        <td>${data.ROW_NO || (tbody.rows.length + 1)}</td>

    `;

    performanceHeaders.forEach((header, index) => {

        const value =
            data["COL" + (index + 1)] || "";

        html += `

            <td>

                <input
                    type="text"
                    value="${value}"
                    style="width:100%;">

            </td>

        `;

    });

    html += `

        <td>

            <button
                type="button"
                class="btn-danger"
                onclick="this.closest('tr').remove();renumberPerformanceRows();">

                Hapus

            </button>

        </td>

    `;

    tr.innerHTML = html;

    tbody.appendChild(tr);

}

function renumberPerformanceRows() {

    document
        .querySelectorAll("#perfTableBody tr")
        .forEach((row, index) => {

            row.cells[0].innerHTML = index + 1;

        });

}




function renderPerformanceHeader() {

    const thead =
        document.getElementById("perfTableHead");

    let html = `
        <tr>
            <th style="width:60px">NO</th>
    `;

    performanceHeaders.forEach(header => {

        html += `<th>${header}</th>`;

    });

    html += `
            <th style="width:100px">Aksi</th>
        </tr>
    `;

    thead.innerHTML = html;

}

async function savePerformanceTemplate() {

    const firId =
        document.getElementById("perfFIRNo").value.trim();

    const testGroup =
        document.getElementById("testGroupName").value.trim();

    if (!firId) {

        showMessage("Pilih FIR terlebih dahulu.", "error");
        return;

    }

    if (performanceHeaders.length === 0) {

        showMessage("Header belum tersedia.", "error");
        return;

    }

    const tbody =
        document.getElementById("perfTableBody");

    const rows =
        tbody.querySelectorAll("tr");

    if (rows.length === 0) {

        showMessage("Belum ada parameter.", "error");
        return;

    }

    const items = [];

    rows.forEach((tr, index) => {

        const row = {
            ROW_NO: index + 1
        };

        const inputs = tr.querySelectorAll("input");

        inputs.forEach((input, i) => {

            row["COL" + (i + 1)] = input.value.trim();

        });

        items.push(row);

    });

    console.log("PARAMETER YANG AKAN DISIMPAN");
    console.log(items);

    showLoading();

    try {

        const result = await callAPI(

            {
                action: "savePerformanceTemplate"
            },

            {
                firId: firId,
                product: currentProduct,
                model: currentModel,
                testGroup: testGroup,
                items: items
            }

        );

        console.log("HASIL SAVE =", result);
        alert(JSON.stringify(result));

        if (result.success) {

            showMessage(
                "Parameter berhasil disimpan.",
                "success"
            );

        } else {

            showMessage(
                result.error,
                "error"
            );

        }

    } catch (err) {

        showMessage(
            err.message,
            "error"
        );

    } finally {

        hideLoading();

    }

}

async function changePerformanceGroup() {

    const firId =
        document.getElementById("perfFIRNo").value.trim();

    const testGroup =
        document.getElementById("perfTestGroup").value;

    if (!firId || !testGroup) return;

    await loadPerformanceHeader(
        firId,
        testGroup
    );

    await loadPerformanceParameter(
        firId,
        testGroup
    );

}



