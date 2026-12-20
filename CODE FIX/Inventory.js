// ================================================================
// KONFIGURASI API (SEPARATE INVENTORY API & MASTER API)
// ================================================================
const INVENTORY_API_URL = "https://script.google.com/macros/s/AKfycbxQn6bl0Jnf2qovfFEfOLXzSKEKDc41QOcueqfE_vqCYe2JhpfTpkWJJXO45D2p0oSR/exec"; 
const MASTER_DATA_API_URL = "https://script.google.com/macros/s/AKfycbx0roUpFcP2DOItL9NsDEQwdhQCsKKA7U3Nzrl-GYJeQ_ctCQrGOYWOahTizoVaFor3/exec"; 

let masterItems = [];
let masterManufacturers = [];

let inventoryInList = [];
let inventoryOutList = [];
let totalStockList = [];

// ================================================================
// UTILITIES & UI NAVIGATION
// ================================================================
function showLoading() {
  const overlay = document.getElementById('loadingOverlay');
  if (overlay) overlay.style.display = 'flex';
}
function hideLoading() {
  const overlay = document.getElementById('loadingOverlay');
  if (overlay) overlay.style.display = 'none';
}
function showMessage(text, type = 'success') {
  const container = document.getElementById('msgContainer');
  if (!container) return;
  const cls = type === 'success' ? 'msg-success' : 'msg-error';
  container.innerHTML = `<div class="${cls}">${text}</div>`;
  setTimeout(() => { container.innerHTML = ''; }, 5000);
}
function upperCaseInput(el) { el.value = el.value.toUpperCase(); }

function formatDate(value) {
  if (!value) return "";
  const d = new Date(value);
  if (isNaN(d)) return value;
  const yyyy = d.getFullYear();
  const MM = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${yyyy}-${MM}-${dd} ${hh}:${mm}`;
}

// TAB NAVIGASI SIDEBAR
const tabHeaders = document.querySelectorAll('.tab-item');
tabHeaders.forEach(tab => {
  tab.addEventListener('click', function() {
    const targetId = this.getAttribute('data-tab');
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active-panel'));
    document.querySelectorAll('.tab-item').forEach(t => t.classList.remove('active'));

    document.getElementById(targetId).classList.add('active-panel');
    this.classList.add('active');
  });
});

// ================================================================
// API CALL HELPER
// ================================================================
async function callAPI(url, params, body = null) {
  try {
    const formData = new URLSearchParams();
    const payload = { ...params, ...(body || {}) };
    Object.keys(payload).forEach(key => {
      let value = payload[key];
      if (typeof value === 'object' && value !== null) {
        value = JSON.stringify(value);
      }
      formData.append(key, value);
    });

    const response = await fetch(url, {
      method: 'POST',
      body: formData
    });

    if (!response.ok) {
      throw new Error(`HTTP Error Status: ${response.status}`);
    }

    const text = await response.text();
    return JSON.parse(text);
  } catch (err) {
    console.error("Fetch Error:", err);
    throw err;
  }
}

// ================================================================
// LOAD CROSS-FETCH MASTER DATA & POPULATE MANUFACTURER DROPDOWNS
// ================================================================
async function fetchMasterData() {
  try {
    const resItems = await callAPI(MASTER_DATA_API_URL, { action: 'getItems' });
    if (resItems && resItems.success) {
      masterItems = resItems.data || [];
    }

    const resManuf = await callAPI(MASTER_DATA_API_URL, { action: 'getManufacturers' });
    if (resManuf && resManuf.success && Array.isArray(resManuf.data) && resManuf.data.length > 0) {
      masterManufacturers = resManuf.data;
      populateManufacturerDropdowns(masterManufacturers);
    } else {
      // FIX ERROR 2: Pengecekan aman untuk fallback data masterItems
      populateManufacturerDropdowns(masterItems || []);
    }
  } catch (err) {
    console.error("Gagal mengambil Master Data:", err);
    populateManufacturerDropdowns(masterItems || []);
  }
}

function populateManufacturerDropdowns(data) {
  const selIn = document.getElementById('inManufacturerName');
  const selOut = document.getElementById('outManufacturerName');

  if (selIn) selIn.innerHTML = '<option value="">-- Pilih Manufacturer --</option>';
  if (selOut) selOut.innerHTML = '<option value="">-- Pilih Manufacturer --</option>';

  // FIX ERROR 2: Proteksi array agar tidak crash
  if (!data || !Array.isArray(data) || data.length === 0) return;

  const uniqueManufacturers = new Set();

  data.forEach(m => {
    if (!m) return;
    const manufName = (
      m.MANUFACTURER_NAME || 
      m.manufacturer_name || 
      m.MANUFACTURER || 
      m.manufacturer || 
      m.NAME || 
      ''
    ).toString().trim();

    if (manufName && manufName !== '-' && !uniqueManufacturers.has(manufName)) {
      uniqueManufacturers.add(manufName);

      if (selIn) {
        let opt = document.createElement('option');
        opt.value = manufName;
        opt.textContent = manufName;
        selIn.appendChild(opt);
      }
      if (selOut) {
        let opt = document.createElement('option');
        opt.value = manufName;
        opt.textContent = manufName;
        selOut.appendChild(opt);
      }
    }
  });
}

// ================================================================
// FILTER PILIH ITEM/BARANG BERDASARKAN SHEET MASTER_ITEM (CATEGORY)
// ================================================================
function filterItemOptions(type) {
  const categoryEl = document.getElementById(type === 'IN' ? 'inCategory' : 'outCategory');
  const itemSelect = document.getElementById(type === 'IN' ? 'inItemCode' : 'outItemCode');
  
  if (!categoryEl || !itemSelect) return;

  const selectedCategory = categoryEl.value.trim().toUpperCase();

  itemSelect.innerHTML = '<option value="">-- Pilih Item --</option>';

  if (!selectedCategory) {
    itemSelect.innerHTML = '<option value="">-- Pilih Category Terlebih Dahulu --</option>';
    return;
  }

  if (!masterItems || masterItems.length === 0) {
    itemSelect.innerHTML = '<option value="">-- Master Item Kosong / Gagal Memuat --</option>';
    return;
  }

  const filtered = masterItems.filter(i => {
    const itemCat = String(
      i.CATEGORY || 
      i.category || 
      i.KATEGORI || 
      i.kategori || 
      ''
    ).trim().toUpperCase();

    return itemCat === selectedCategory;
  });

  if (filtered.length === 0) {
    itemSelect.innerHTML = '<option value="">-- Data Item Tidak Ditemukan --</option>';
    return;
  }

  filtered.forEach(item => {
    const itemCode = String(item.ITEM_CODE || item.item_code || item.CODE || item.code || '').trim();
    const itemName = String(item.ITEM_NAME || item.item_name || item.NAME || item.name || '').trim();
    
    if (itemCode) {
      let opt = document.createElement('option');
      opt.value = itemCode;
      opt.textContent = `${itemCode} - ${itemName}`;
      itemSelect.appendChild(opt);
    }
  });
}

function autoFillItemDetails(type) {
  const itemCode = document.getElementById(type === 'IN' ? 'inItemCode' : 'outItemCode').value;
  const matched = masterItems.find(i => {
    const code = String(i.ITEM_CODE || i.item_code || i.CODE || i.code || '').trim();
    return code === String(itemCode).trim();
  });

  if (type === 'IN') {
    document.getElementById('inListCategory').value = matched ? (matched.LIST_CATEGORY || matched.list_category || '-') : '';
    if (matched && (matched.MANUFACTURER_NAME || matched.manufacturer_name || matched.MANUFACTURER)) {
      const manuf = matched.MANUFACTURER_NAME || matched.manufacturer_name || matched.MANUFACTURER;
      const el = document.getElementById('inManufacturerName');
      if (el) el.value = manuf;
    }
    document.getElementById('inUnit').value = matched ? (matched.UNIT || matched.unit || 'PCS') : '';
  } else {
    document.getElementById('outListCategory').value = matched ? (matched.LIST_CATEGORY || matched.list_category || '-') : '';
    if (matched && (matched.MANUFACTURER_NAME || matched.manufacturer_name || matched.MANUFACTURER)) {
      const manuf = matched.MANUFACTURER_NAME || matched.manufacturer_name || matched.MANUFACTURER;
      const el = document.getElementById('outManufacturerName');
      if (el) el.value = manuf;
    }
    document.getElementById('outUnit').value = matched ? (matched.UNIT || matched.unit || 'PCS') : '';

    const stockObj = totalStockList.find(s => String(s.ITEM_CODE || s.item_code).trim() === String(itemCode).trim());
    document.getElementById('outCurrentStock').value = stockObj ? (stockObj.CURRENT_STOCK || stockObj.current_stock || 0) : 0;
  }
}

// ================================================================
// LOAD & RENDER ALL INVENTORY DATA
// ================================================================
async function loadAllInventoryData() {
  showLoading();
  try {
    await fetchMasterData();

    const resIn = await callAPI(INVENTORY_API_URL, { action: 'getInventoryIn' });
    if (resIn && resIn.success) {
      inventoryInList = resIn.data || [];
      renderTableIn(inventoryInList);
    }

    const resOut = await callAPI(INVENTORY_API_URL, { action: 'getInventoryOut' });
    if (resOut && resOut.success) {
      inventoryOutList = resOut.data || [];
      renderTableOut(inventoryOutList);
    }

    const resStock = await callAPI(INVENTORY_API_URL, { action: 'getTotalStock' });
    if (resStock && resStock.success) {
      totalStockList = resStock.data || [];
      renderTableStock(totalStockList);
    }

    refreshDashboardStats();
  } catch (err) {
    showMessage(err.message || "Gagal memuat data", "error");
  } finally {
    hideLoading();
  }
}

function renderTableIn(data) {
  const tbody = document.getElementById('tableBodyIn');
  tbody.innerHTML = "";
  if (!data || data.length === 0) {
    tbody.innerHTML = `<tr><td colspan="12" class="text-center text-muted">Belum ada data transaksi masuk</td></tr>`;
    return;
  }

  data.forEach(d => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${d.TRANSACTION_ID || ''}</strong></td>
      <td>${formatDate(d.TRANSACTION_DATE)}</td>
      <td>${d.MANUFACTURER_NAME || ''}</td>
      <td>${d.CATEGORY || ''}</td>
      <td>${d.LIST_CATEGORY || ''}</td>
      <td><strong>${d.ITEM_CODE || ''}</strong></td>
      <td>${d.ITEM_NAME || ''}</td>
      <td style="color:#6EE7B7;font-weight:bold;">+${d.QTY_IN || 0}</td>
      <td>${d.UNIT || ''}</td>
      <td>${d.SOURCE_TYPE || ''}</td>
      <td>${d.REFERENCE_NO || ''}</td>
      <td><button class="btn-danger" onclick="deleteTransIn('${d.TRANSACTION_ID}')"><i class="fas fa-trash"></i></button></td>
    `;
    tbody.appendChild(tr);
  });
}

function renderTableOut(data) {
  const tbody = document.getElementById('tableBodyOut');
  tbody.innerHTML = "";
  if (!data || data.length === 0) {
    tbody.innerHTML = `<tr><td colspan="12" class="text-center text-muted">Belum ada data transaksi keluar</td></tr>`;
    return;
  }

  data.forEach(d => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${d.TRANSACTION_ID || ''}</strong></td>
      <td>${formatDate(d.TRANSACTION_DATE)}</td>
      <td>${d.MANUFACTURER_NAME || ''}</td>
      <td>${d.CATEGORY || ''}</td>
      <td>${d.LIST_CATEGORY || ''}</td>
      <td><strong>${d.ITEM_CODE || ''}</strong></td>
      <td>${d.ITEM_NAME || ''}</td>
      <td style="color:#FCA5A5;font-weight:bold;">-${d.QTY_OUT || 0}</td>
      <td>${d.UNIT || ''}</td>
      <td>${d.DESTINATION_TYPE || ''}</td>
      <td>${d.REFERENCE_NO || ''}</td>
      <td><button class="btn-danger" onclick="deleteTransOut('${d.TRANSACTION_ID}')"><i class="fas fa-trash"></i></button></td>
    `;
    tbody.appendChild(tr);
  });
}

function renderTableStock(data) {
  const tbody = document.getElementById('tableBodyStock');
  tbody.innerHTML = "";
  if (!data || data.length === 0) {
    tbody.innerHTML = `<tr><td colspan="12" class="text-center text-muted">Belum ada data stok kalkulasi</td></tr>`;
    return;
  }

  data.forEach(s => {
    const tr = document.createElement('tr');
    const statusClass = s.STOCK_STATUS === 'Aman' ? 'badge-status' : 'btn-danger';
    
    tr.innerHTML = `
      <td><strong>${s.ITEM_CODE || ''}</strong></td>
      <td>${s.ITEM_NAME || ''}</td>
      <td>${s.MANUFACTURER_NAME || ''}</td>
      <td>${s.CATEGORY || ''}</td>
      <td>${s.LIST_CATEGORY || ''}</td>
      <td>${s.UNIT || ''}</td>
      <td>${s.TOTAL_IN || 0}</td>
      <td>${s.TOTAL_OUT || 0}</td>
      <td style="font-size:0.9rem;font-weight:bold;color:#3B82F6;">${s.CURRENT_STOCK || 0}</td>
      <td>${s.MIN_STOCK || 0}</td>
      <td><span class="${statusClass}">${s.STOCK_STATUS || 'Aman'}</span></td>
      <td>${formatDate(s.LAST_UPDATED)}</td>
    `;
    tbody.appendChild(tr);
  });
}

function refreshDashboardStats() {
  document.getElementById('totalTransIn').textContent = inventoryInList.length;
  document.getElementById('totalTransOut').textContent = inventoryOutList.length;
  document.getElementById('totalUniqueItems').textContent = totalStockList.length;

  const warningCount = totalStockList.filter(s => s.STOCK_STATUS !== 'Aman').length;
  document.getElementById('totalWarningStock').textContent = warningCount;
}

// ================================================================
// SAVE TRANSAKSI INBOUND
// ================================================================
async function saveInventoryIn() {
  const manufEl = document.getElementById('inManufacturerName');
  const manufName = manufEl ? manufEl.value : '-';
  const itemCode = document.getElementById('inItemCode').value;
  const qty = document.getElementById('inQty').value;
  const category = document.getElementById('inCategory').value;
  const sourceType = document.getElementById('inSourceType').value;
  const refNo = document.getElementById('inRefNo').value.trim();
  const notes = document.getElementById('inNotes').value.trim();

  if (!category || !itemCode || !qty || qty <= 0) {
    showMessage("Kategori, Item Barang, dan QTY wajib diisi!", "error");
    return;
  }

  const matched = masterItems.find(i => {
    const code = String(i.ITEM_CODE || i.item_code || i.CODE || i.code || '').trim();
    return code === String(itemCode).trim();
  });

  showLoading();
  try {
    const result = await callAPI(
      INVENTORY_API_URL,
      { action: 'saveInventoryIn' },
      {
        CATEGORY: category,
        LIST_CATEGORY: matched ? (matched.LIST_CATEGORY || matched.list_category || '-') : '-',
        ITEM_CODE: itemCode,
        ITEM_NAME: matched ? (matched.ITEM_NAME || matched.item_name || matched.NAME || matched.name) : '-',
        MANUFACTURER_NAME: manufName || '-',
        QTY_IN: qty,
        UNIT: matched ? (matched.UNIT || matched.unit) : 'PCS',
        SOURCE_TYPE: sourceType,
        REFERENCE_NO: refNo,
        NOTES: notes,
        CREATED_BY: 'ADMIN'
      }
    );

    if (result && result.success) {
      showMessage("Transaksi Barang Masuk berhasil disimpan!");
      resetInForm();
      await loadAllInventoryData();
    } else {
      showMessage(result.error || "Gagal menyimpan", "error");
    }
  } catch (e) {
    showMessage(e.message, "error");
  } finally {
    hideLoading();
  }
}

function resetInForm() {
  const manufEl = document.getElementById('inManufacturerName');
  if (manufEl) manufEl.value = '';
  document.getElementById('inCategory').value = '';
  document.getElementById('inItemCode').innerHTML = '<option value="">-- Pilih Category Terlebih Dahulu --</option>';
  document.getElementById('inListCategory').value = '';
  document.getElementById('inQty').value = '1';
  document.getElementById('inRefNo').value = '';
  document.getElementById('inNotes').value = '';
}

// ================================================================
// SAVE TRANSAKSI OUTBOUND (DENGAN VALIDASI STOK)
// ================================================================
async function saveInventoryOut() {
  // FIX ERROR 1: Penanganan pembacaan elemen outManufacturerName yang aman
  const manufEl = document.getElementById('outManufacturerName');
  const manufName = manufEl ? manufEl.value : '-';
  const itemCode = document.getElementById('outItemCode').value;
  const qty = parseFloat(document.getElementById('outQty').value || 0);
  const currentStock = parseFloat(document.getElementById('outCurrentStock').value || 0);
  const category = document.getElementById('outCategory').value;
  const destType = document.getElementById('outDestType').value;
  const refNo = document.getElementById('outRefNo').value.trim();
  const notes = document.getElementById('outNotes').value.trim();

  if (!category || !itemCode || !qty || qty <= 0) {
    showMessage("Kategori, Item Barang, dan QTY wajib diisi!", "error");
    return;
  }

  if (qty > currentStock) {
    showMessage(`Stok tidak mencukupi! Stok saat ini: ${currentStock}, QTY diminta: ${qty}`, "error");
    return;
  }

  const matched = masterItems.find(i => {
    const code = String(i.ITEM_CODE || i.item_code || i.CODE || i.code || '').trim();
    return code === String(itemCode).trim();
  });

  showLoading();
  try {
    const result = await callAPI(
      INVENTORY_API_URL,
      { action: 'saveInventoryOut' },
      {
        CATEGORY: category,
        LIST_CATEGORY: matched ? (matched.LIST_CATEGORY || matched.list_category || '-') : '-',
        ITEM_CODE: itemCode,
        ITEM_NAME: matched ? (matched.ITEM_NAME || matched.item_name || matched.NAME || matched.name) : '-',
        MANUFACTURER_NAME: manufName || (matched ? (matched.MANUFACTURER_NAME || matched.manufacturer_name || '-') : '-'),
        QTY_OUT: qty,
        UNIT: matched ? (matched.UNIT || matched.unit) : 'PCS',
        DESTINATION_TYPE: destType,
        REFERENCE_NO: refNo,
        NOTES: notes,
        CREATED_BY: 'ADMIN'
      }
    );

    if (result && result.success) {
      showMessage("Transaksi Barang Keluar berhasil disimpan!");
      resetOutForm();
      await loadAllInventoryData();
    } else {
      showMessage(result.error || "Gagal menyimpan", "error");
    }
  } catch (e) {
    showMessage(e.message, "error");
  } finally {
    hideLoading();
  }
}

function resetOutForm() {
  const manufEl = document.getElementById('outManufacturerName');
  if (manufEl) manufEl.value = '';
  document.getElementById('outCategory').value = '';
  document.getElementById('outItemCode').innerHTML = '<option value="">-- Pilih Category Terlebih Dahulu --</option>';
  document.getElementById('outCurrentStock').value = '0';
  document.getElementById('outListCategory').value = '';
  document.getElementById('outQty').value = '1';
  document.getElementById('outRefNo').value = '';
  document.getElementById('outNotes').value = '';
}

async function deleteTransIn(id) {
  if (!confirm(`Hapus Transaksi Masuk ${id}?`)) return;
  showLoading();
  try {
    const res = await callAPI(INVENTORY_API_URL, { action: 'deleteInventoryIn' }, { id });
    if (res && res.success) {
      showMessage("Transaksi berhasil dihapus!");
      await loadAllInventoryData();
    }
  } catch (e) {
    showMessage(e.message, "error");
  } finally {
    hideLoading();
  }
}

async function deleteTransOut(id) {
  if (!confirm(`Hapus Transaksi Keluar ${id}?`)) return;
  showLoading();
  try {
    const res = await callAPI(INVENTORY_API_URL, { action: 'deleteInventoryOut' }, { id });
    if (res && res.success) {
      showMessage("Transaksi berhasil dihapus!");
      await loadAllInventoryData();
    }
  } catch (e) {
    showMessage(e.message, "error");
  } finally {
    hideLoading();
  }
}

// ================================================================
// INIT LOAD
// ================================================================
window.onload = async function () {
  await loadAllInventoryData();
};