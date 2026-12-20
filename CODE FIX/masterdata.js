// ================================================================
// KONFIGURASI API
// ================================================================
const API_URL = "https://script.google.com/macros/s/AKfycbx9WL3Rk0Qdbn-r3Q_zPvoK3Wn6ozY2pH2cstZ99JBYebzXf07GE5o-ze2pWlJeCCU/exec"; 

let manufacturerData = [];
let productData = [];
let categoryData = []; 
let itemData = [];
let customerData = [];
let bomMasterData = [];
let bomDetailData = [];

let selectedManufacturer = null;

// DAFTAR KATEGORI SAMA DENGAN TAB ITEM
const itemCategories = ["BAHAN BAKU", "MODUL", "PART", "SPAREPART", "PACKAGING", "AKSESORIS", "MANUAL & BROSUR"];

// ================================================================
// MASTER COUNTRY
// ================================================================
const countries = [
  "INDONESIA", "JAPAN", "CHINA", "GERMANY", "USA", "SINGAPORE", "SOUTH KOREA", "TAIWAN", "UNITED KINGDOM", "VIETNAM"
];

// ================================================================
// LOADING & MESSAGE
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

// ================================================================
// TAB NAVIGASI SIDEBAR & SUB-TAB
// ================================================================
const tabHeaders = document.querySelectorAll('.tab-item');
const panelIds = ['tabDashboard', 'tabManufacturer', 'tabProduct', 'tabCategory', 'tabItem', 'tabBOM', 'tabCustomer'];

function switchTab(activeTabId) {
  panelIds.forEach(id => {
    const panel = document.getElementById(id);
    if (panel) panel.classList.remove('active-panel');
  });
  tabHeaders.forEach(t => t.classList.remove('active'));
  
  const targetPanel = document.getElementById(activeTabId);
  if (targetPanel) targetPanel.classList.add('active-panel');
  
  const header = document.querySelector(`.tab-item[data-tab="${activeTabId}"]`);
  if (header) header.classList.add('active');
}

tabHeaders.forEach(tab => {
  tab.addEventListener('click', function() {
    switchTab(this.getAttribute('data-tab'));
  });
});

function switchSubBOM(subId, btn) {
  document.querySelectorAll('.sub-tab-item').forEach(b => b.classList.remove('active-sub'));
  btn.classList.add('active-sub');
  
  document.querySelectorAll('#tabBOM .sub-panel').forEach(p => p.classList.remove('active-sub-panel'));
  document.getElementById(subId).classList.add('active-sub-panel');

  if (subId === 'subDetailBOM') {
    populateBOMDetailMasterBOMDropdown();
    populateBOMDetailComponentPartDropdown();
  }
}

// ================================================================
// API CALL HELPER & UTILITY
// ================================================================
async function callAPI(params, body = null) {
  const formData = new URLSearchParams();
  Object.keys(params).forEach(key => formData.append(key, params[key]));

  if (body) {
    Object.keys(body).forEach(key => {
      let value = body[key];
      if (typeof value === 'object') value = JSON.stringify(value);
      formData.append(key, value);
    });
  }

  const response = await fetch(API_URL, { method: 'POST', body: formData });
  
  if (!response.ok) {
    throw new Error(`HTTP Error Status: ${response.status} (Cek kembali deployment URL Apps Script)`);
  }

  const text = await response.text();

  // Validasi apakah respon berupa JSON valid
  try {
    return JSON.parse(text);
  } catch (e) {
    console.error("Respon Server Bukan JSON:", text);
    throw new Error("Respon server tidak valid. Pastikan Web App Apps Script sudah di-deploy ke 'Anyone'.");
  }
}

async function executeRequest(callback) {
  showLoading();
  try {
    return await callback();
  } catch (err) {
    console.error(err);
    showMessage(err.message || 'Terjadi kesalahan.', 'error');
  } finally {
    hideLoading();
  }
}

function loadCountryDropdown() {
  const select = document.getElementById("manufCountry");
  if (!select) return;
  select.innerHTML = '<option value="">Pilih Country</option>';
  countries.forEach(c => { select.innerHTML += `<option value="${c}">${c}</option>`; });
}

function upperCaseInput(el) {
  el.value = el.value.toUpperCase();
}

function formatDate(value) {
  if (!value) return "";
  const d = new Date(value);
  if (isNaN(d)) return value;
  const yyyy = d.getFullYear();
  const MM = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${yyyy}-${MM}-${dd} ${hh}:${mm}:${ss}`;
}

// ================================================================
// DASHBOARD STATS
// ================================================================
function refreshDashboard() {
  if (document.getElementById("totalManufacturer")) document.getElementById("totalManufacturer").textContent = manufacturerData.length;
  if (document.getElementById("totalProduct")) document.getElementById("totalProduct").textContent = productData.length;
  if (document.getElementById("totalCategory")) document.getElementById("totalCategory").textContent = categoryData.length;
  if (document.getElementById("totalItem")) document.getElementById("totalItem").textContent = itemData.length;
  if (document.getElementById("totalCustomer")) document.getElementById("totalCustomer").textContent = customerData.length;
}

// ================================================================
// 1. MANUFACTURER
// Sheet: MASTER_MANUFACTURER
// ================================================================
async function loadManufacturers() {
  await executeRequest(async () => {
    const result = await callAPI({ action: 'getManufacturers' });
    const tbody = document.getElementById("manufTableBody");

    if (!result.success || !result.data || result.data.length === 0) {
      if (tbody) tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted">Belum ada data</td></tr>`;
      manufacturerData = [];
      refreshDashboard();
      return;
    }

    manufacturerData = result.data;
    renderManufacturerTable(manufacturerData);
    populateBOMManufacturerDropdown(); 
    refreshDashboard();
  });
}

function renderManufacturerTable(data) {
  const tbody = document.getElementById("manufTableBody");
  tbody.innerHTML = "";

  data.forEach((item, index) => {
    const tr = document.createElement("tr");
    tr.onclick = () => selectManufacturerRow(index);

    tr.innerHTML = `
      <td>${item.MANUFACTURER_ID || ''}</td>
      <td><strong>${item.MANUFACTURER_NAME || ''}</strong></td>
      <td>${item.COUNTRY_TYPE || ''}</td>
      <td>${item.COUNTRY || ''}</td>
      <td><span class="badge-status">${item.STATUS || ''}</span></td>
      <td>${item.CREATED_BY || ''}</td>
      <td>${formatDate(item.CREATED_DATE)}</td>
      <td>${formatDate(item.UPDATED_DATE)}</td>
      <td>
        <button class="btn-edit" onclick="event.stopPropagation(); editManufacturer('${item.MANUFACTURER_ID}')"><i class="fas fa-edit"></i> Edit</button>
        <button class="btn-danger" onclick="event.stopPropagation(); deleteManufacturer('${item.MANUFACTURER_ID}')"><i class="fas fa-trash"></i></button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

function selectManufacturerRow(index) {
  selectedManufacturer = manufacturerData[index];
  if (!selectedManufacturer) return;

  const manufId = selectedManufacturer.MANUFACTURER_ID || "";
  const manufName = selectedManufacturer.MANUFACTURER_NAME || "";

  const prodManufField = document.getElementById("prodManufacturerName");
  if (prodManufField) prodManufField.value = manufName;

  const catManufIdField = document.getElementById("catManufacturerId");
  const catManufNameField = document.getElementById("catManufacturerName");
  if (catManufIdField) catManufIdField.value = manufId;
  if (catManufNameField) catManufNameField.value = manufName;

  const itemManufIdField = document.getElementById("ItemManufacturerId");
  const itemManufNameField = document.getElementById("ItemManufacturerName");
  if (itemManufIdField) itemManufIdField.value = manufId;
  if (itemManufNameField) itemManufNameField.value = manufName;

  showMessage(`Manufacturer "${manufName}" dipilih!`, "success");
}

function editManufacturer(id) {
  const item = manufacturerData.find(x => x.MANUFACTURER_ID === id);
  if (!item) return;

  document.getElementById('manufId').value = item.MANUFACTURER_ID || '';
  document.getElementById('manufName').value = item.MANUFACTURER_NAME || '';
  document.getElementById('manufCountryType').value = item.COUNTRY_TYPE || 'Lokal';
  document.getElementById('manufCountry').value = item.COUNTRY || '';
  document.getElementById('manufStatus').value = item.STATUS || 'Aktif';
  document.getElementById('manufCreatedBy').value = item.CREATED_BY || 'ADMIN';

  window.scrollTo({ top: 0, behavior: 'smooth' });
  showMessage(`Data Manufacturer ${id} siap diedit!`, "success");
}

async function handleSaveManufacturer(event) {
  if (event) event.preventDefault();
  const id = document.getElementById('manufId').value.trim();
  const name = document.getElementById('manufName').value.trim();
  const countryType = document.getElementById('manufCountryType').value;
  const country = document.getElementById('manufCountry').value;
  const status = document.getElementById('manufStatus').value;
  const createdBy = document.getElementById('manufCreatedBy').value;

  if (!name) {
    showMessage("Nama Manufacturer wajib diisi!", "error");
    return;
  }

  await executeRequest(async () => {
    const result = await callAPI(
      { action: "saveManufacturer" },
      { id: id, MANUFACTURER_NAME: name, COUNTRY_TYPE: countryType, COUNTRY: country, STATUS: status, CREATED_BY: createdBy }
    );

    if (result.success) {
      showMessage("Manufacturer berhasil disimpan!");
      resetManufacturerForm();
      await loadAllMasterData();
    } else {
      showMessage(result.error || "Gagal menyimpan", "error");
    }
  });
}

function resetManufacturerForm() {
  document.getElementById('manufId').value = '';
  document.getElementById('manufName').value = '';
  document.getElementById('manufCountryType').value = 'Lokal';
  document.getElementById('manufCountry').value = '';
  document.getElementById('manufStatus').value = 'Aktif';
}

async function deleteManufacturer(id) {
  if (!confirm(`Hapus Manufacturer ID ${id}?`)) return;
  await executeRequest(async () => {
    const result = await callAPI({ action: 'deleteManufacturer' }, { id });
    if (result.success) {
      showMessage('Manufacturer berhasil dihapus!');
      await loadAllMasterData();
    }
  });
}

// ================================================================
// 2. PRODUCT
// Sheet: MASTER_PRODUCT
// ================================================================
async function loadProducts() {
  await executeRequest(async () => {
    const result = await callAPI({ action: "getProducts" });
    const tbody = document.getElementById("prodTableBody");

    if (!result.success || !result.data || result.data.length === 0) {
      if (tbody) tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted">Belum ada data</td></tr>`;
      productData = [];
      refreshDashboard();
      return;
    }

    productData = result.data;
    renderProductTable(productData);
    populateItemProductDropdown();       
    populateCategoryProductDropdown(); 
    refreshDashboard();
  });
}

function renderProductTable(data) {
  const tbody = document.getElementById("prodTableBody");
  tbody.innerHTML = "";

  data.forEach(p => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${p.PRODUCT_ID || ''}</td>
      <td>${p.MANUFACTURER_ID || ''}</td>
      <td><strong>${p.PRODUCT_NAME || ''}</strong></td>
      <td>${p.MODEL || ''}</td>
      <td><span class="badge-status">${p.STATUS || ''}</span></td>
      <td>${p.CREATED_BY || ''}</td>
      <td>${formatDate(p.CREATED_DATE)}</td>
      <td>${formatDate(p.UPDATED_DATE)}</td>
      <td>
        <button class="btn-edit" onclick="editProduct('${p.PRODUCT_ID}')"><i class="fas fa-edit"></i> Edit</button>
        <button class="btn-danger" onclick="deleteProduct('${p.PRODUCT_ID}')"><i class="fas fa-trash"></i></button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

function editProduct(id) {
  const item = productData.find(x => x.PRODUCT_ID === id);
  if (!item) return;

  document.getElementById('prodId').value = item.PRODUCT_ID || '';
  document.getElementById('prodManufacturerName').value = item.MANUFACTURER_ID || '';
  document.getElementById('prodName').value = item.PRODUCT_NAME || '';
  document.getElementById('prodModel').value = item.MODEL || '';
  document.getElementById('prodStatus').value = item.STATUS || 'Aktif';
  document.getElementById('prodCreatedBy').value = item.CREATED_BY || 'ADMIN';

  window.scrollTo({ top: 0, behavior: 'smooth' });
  showMessage(`Data Product ${id} siap diedit!`, "success");
}

async function saveProduct() {
  const id = document.getElementById('prodId').value.trim();
  const manufName = document.getElementById('prodManufacturerName').value;
  const prodName = document.getElementById('prodName').value.trim();
  const model = document.getElementById('prodModel').value.trim();
  const status = document.getElementById('prodStatus').value;
  const createdBy = document.getElementById('prodCreatedBy').value;

  if (!manufName) {
    showMessage("Silahkan klik baris Manufacturer di Tab Manufacturer dahulu!", "error");
    return;
  }
  if (!prodName || !model) {
    showMessage("PRODUCT NAME dan MODEL wajib diisi!", "error");
    return;
  }

  const manufObj = manufacturerData.find(m => m.MANUFACTURER_NAME === manufName);
  const manufId = manufObj ? manufObj.MANUFACTURER_ID : manufName;

  await executeRequest(async () => {
    const result = await callAPI(
      { action: "saveProduct" },
      { id: id, MANUFACTURER_ID: manufId, PRODUCT_NAME: prodName, MODEL: model, STATUS: status, CREATED_BY: createdBy }
    );
    if (result.success) {
      showMessage("Product berhasil disimpan!");
      resetProductForm();
      await loadAllMasterData();
    } else {
      showMessage(result.error || "Gagal menyimpan", "error");
    }
  });
}

function resetProductForm() {
  document.getElementById('prodId').value = '';
  document.getElementById('prodName').value = '';
  document.getElementById('prodModel').value = '';
  document.getElementById('prodStatus').value = 'Aktif';
}

async function deleteProduct(id) {
  if (!confirm(`Hapus Product ID ${id}?`)) return;
  await executeRequest(async () => {
    const result = await callAPI({ action: 'deleteProduct' }, { id });
    if (result.success) {
      showMessage('Product berhasil dihapus!');
      await loadAllMasterData();
    }
  });
}

// ================================================================
// 3. CATEGORY
// Sheet: CATEGORY
// ================================================================
function populateCategoryProductDropdown() {
  const sel = document.getElementById('catProductName');
  if (!sel) return;
  sel.innerHTML = '<option value="">-- Pilih Product --</option>';

  const uniqueProducts = [...new Set(productData.map(p => p.PRODUCT_NAME).filter(Boolean))];
  uniqueProducts.forEach(prodName => {
    let opt = document.createElement('option');
    opt.value = prodName;
    opt.text = prodName;
    sel.appendChild(opt);
  });
}

function filterCategoryModelDropdown() {
  const selectedProdName = document.getElementById('catProductName').value;
  const modelSel = document.getElementById('catModel');
  if (!modelSel) return;
  modelSel.innerHTML = '<option value="">-- Pilih Model --</option>';

  if (!selectedProdName) return;

  const matchedProducts = productData.filter(p => p.PRODUCT_NAME === selectedProdName);
  const uniqueModels = [...new Set(matchedProducts.map(p => p.MODEL).filter(Boolean))];

  uniqueModels.forEach(model => {
    let opt = document.createElement('option');
    opt.value = model;
    opt.text = model;
    modelSel.appendChild(opt);
  });
}

async function loadCategories() {
  await executeRequest(async () => {
    const result = await callAPI({ action: 'getCategories' });
    const tbody = document.getElementById('catTableBody');

    if (!result.success || !result.data || result.data.length === 0) {
      if (tbody) tbody.innerHTML = `<tr><td colspan="12" class="text-center text-muted">Belum ada data</td></tr>`;
      categoryData = [];
      populateCategoryDropdownsInItem();
      populateBOMCategoryDropdown();
      refreshDashboard();
      return;
    }

    categoryData = result.data;
    renderCategoryTable(categoryData);
    populateCategoryDropdownsInItem(); 
    populateBOMCategoryDropdown();
    refreshDashboard();
  });
}

function renderCategoryTable(data) {
  const tbody = document.getElementById('catTableBody');
  tbody.innerHTML = "";

  data.forEach(c => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${c.CATEGORY_ID || ''}</td>
      <td>${c.MANUFACTURER_NAME || ''}</td>
      <td>${c.PRODUCT_NAME || ''}</td>
      <td>${c.MODEL || ''}</td>
      <td><strong>${c.CATEGORY || ''}</strong></td>
      <td>${c.LIST_CATEGORY || ''}</td>
      <td>${c.DESCRIPTION || ''}</td>
      <td><span class="badge-status">${c.STATUS || ''}</span></td>
      <td>${c.CREATED_BY || ''}</td>
      <td>${formatDate(c.CREATED_DATE)}</td>
      <td>${formatDate(c.UPDATED_DATE)}</td>
      <td>
        <button class="btn-edit" onclick="editCategory('${c.CATEGORY_ID}')"><i class="fas fa-edit"></i> Edit</button>
        <button class="btn-danger" onclick="deleteCategory('${c.CATEGORY_ID}')"><i class="fas fa-trash"></i></button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

function editCategory(id) {
  const item = categoryData.find(x => x.CATEGORY_ID === id);
  if (!item) return;

  document.getElementById('catId').value = item.CATEGORY_ID || '';
  document.getElementById('catManufacturerName').value = item.MANUFACTURER_NAME || '';
  document.getElementById('catProductName').value = item.PRODUCT_NAME || '';
  
  filterCategoryModelDropdown();
  document.getElementById('catModel').value = item.MODEL || '';
  
  document.getElementById('catName').value = item.CATEGORY || '';
  document.getElementById('catListCategory').value = item.LIST_CATEGORY || '';
  document.getElementById('catDescription').value = item.DESCRIPTION || '';
  document.getElementById('catStatus').value = item.STATUS || 'Aktif';
  document.getElementById('catCreatedBy').value = item.CREATED_BY || 'ADMIN';

  window.scrollTo({ top: 0, behavior: 'smooth' });
  showMessage(`Data Category ${id} siap diedit!`, "success");
}

async function saveCategory() {
  const id = document.getElementById('catId').value.trim();
  const manufName = document.getElementById('catManufacturerName').value;
  const prodName = document.getElementById('catProductName').value;
  const model = document.getElementById('catModel').value;
  const category = document.getElementById('catName').value;
  const listCategory = document.getElementById('catListCategory').value.trim();
  const description = document.getElementById('catDescription').value.trim();
  const status = document.getElementById('catStatus').value;
  const createdBy = document.getElementById('catCreatedBy').value;

  if (!category) {
    showMessage("Category wajib dipilih!", "error");
    return;
  }

  await executeRequest(async () => {
    const result = await callAPI(
      { action: "saveCategory" },
      {
        id: id,
        MANUFACTURER_NAME: manufName || "-",
        PRODUCT_NAME: prodName || "-",
        MODEL: model || "-",
        CATEGORY: category,
        LIST_CATEGORY: listCategory || "-",
        DESCRIPTION: description,
        STATUS: status,
        CREATED_BY: createdBy
      }
    );

    if (result.success) {
      showMessage("Category berhasil disimpan!");
      resetCategoryForm();
      await loadAllMasterData();
    } else {
      showMessage(result.error || "Gagal menyimpan", "error");
    }
  });
}

function resetCategoryForm() {
  document.getElementById('catId').value = '';
  document.getElementById('catProductName').value = '';
  document.getElementById('catModel').innerHTML = '<option value="">-- Pilih Model --</option>';
  document.getElementById('catName').value = '';
  document.getElementById('catListCategory').value = '';
  document.getElementById('catDescription').value = '';
  document.getElementById('catStatus').value = 'Aktif';
}

async function deleteCategory(id) {
  if (!confirm(`Hapus Category ID ${id}?`)) return;
  await executeRequest(async () => {
    const result = await callAPI({ action: 'deleteCategory' }, { id });
    if (result.success) {
      showMessage('Category berhasil dihapus!');
      await loadAllMasterData();
    }
  });
}

// ================================================================
// 4. MASTER ITEM
// Sheet: MASTER_ITEM
// ================================================================

function populateItemProductDropdown() {
  const sel = document.getElementById('ItemProduct');
  if (!sel) return;
  sel.innerHTML = '<option value="">-- Pilih Product --</option>';
  productData.forEach(p => {
    let opt = document.createElement('option');
    opt.value = p.PRODUCT_ID;
    opt.text = `${p.PRODUCT_ID} - ${p.PRODUCT_NAME}`;
    sel.appendChild(opt);
  });
}

function filterItemModelDropdown() {
  const selectedProdId = document.getElementById('ItemProduct').value;
  const modelSel = document.getElementById('ItemModel');
  if (!modelSel) return;
  modelSel.innerHTML = '<option value="">-- Pilih Model --</option>';

  if (!selectedProdId) return;

  const matchedProducts = productData.filter(p => p.PRODUCT_ID === selectedProdId);
  matchedProducts.forEach(p => {
    let opt = document.createElement('option');
    opt.value = p.MODEL;
    opt.text = p.MODEL;
    modelSel.appendChild(opt);
  });
}

function populateCategoryDropdownsInItem() {
  const catSel = document.getElementById('ItemCategory');
  if (!catSel) return;
  catSel.innerHTML = '<option value="">-- Pilih Category --</option>';

  itemCategories.forEach(c => {
    let opt = document.createElement('option');
    opt.value = c;
    opt.text = c;
    catSel.appendChild(opt);
  });

  filterItemListCategoryDropdown();
}

function filterItemListCategoryDropdown() {
  const selectedCategory = document.getElementById('ItemCategory').value;
  const listCatSel = document.getElementById('ItemListCategory');
  if (!listCatSel) return;
  listCatSel.innerHTML = '<option value="">-- Pilih List Category --</option>';

  if (!selectedCategory) return;

  const matchedCategories = categoryData.filter(c => c.CATEGORY === selectedCategory);
  matchedCategories.forEach(c => {
    if (c.LIST_CATEGORY && c.LIST_CATEGORY !== "-") {
      let opt = document.createElement('option');
      opt.value = c.LIST_CATEGORY;
      opt.text = c.LIST_CATEGORY;
      listCatSel.appendChild(opt);
    }
  });
}

async function loadItems() {
  await executeRequest(async () => {
    const result = await callAPI({ action: "getItems" });
    const tbody = document.getElementById("itemTableBody");

    if (!result.success || !result.data || result.data.length === 0) {
      if (tbody) tbody.innerHTML = `<tr><td colspan="16" class="text-center text-muted">Belum ada data</td></tr>`;
      itemData = [];
      refreshDashboard();
      return;
    }

    itemData = result.data;
    renderItemTable(itemData);
    populateBOMDetailComponentPartDropdown();
    refreshDashboard();
  });
}

function renderItemTable(data) {
  const tbody = document.getElementById("itemTableBody");
  tbody.innerHTML = "";

  data.forEach(i => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${i.ITEM_ID || ''}</td>
      <td>${i.MANUFACTURER_NAME || ''}</td>
      <td>${i.PRODUCT_NAME || ''}</td>
      <td>${i.CATEGORY || ''}</td>
      <td>${i.LIST_CATEGORY || ''}</td>
      <td><strong>${i.ITEM_CODE || ''}</strong></td>
      <td>${i.ITEM_NAME || ''}</td>
      <td>${i.DESCRIPTION || ''}</td>
      <td>${i.UNIT || ''}</td>
      <td>${i.MIN_STOCK || 0}</td>
      <td>${i.MAX_STOCK || 0}</td>
      <td><span class="badge-status">${i.STATUS || ''}</span></td>
      <td>${i.CREATED_BY || ''}</td>
      <td>${formatDate(i.CREATED_DATE)}</td>
      <td>${formatDate(i.UPDATED_DATE)}</td>
      <td>
        <button class="btn-edit" onclick="editItem('${i.ITEM_ID}')"><i class="fas fa-edit"></i> Edit</button>
        <button class="btn-danger" onclick="deleteItem('${i.ITEM_ID}')"><i class="fas fa-trash"></i></button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

function editItem(id) {
  const item = itemData.find(x => x.ITEM_ID === id);
  if (!item) return;

  document.getElementById('ItemId').value = item.ITEM_ID || '';
  document.getElementById('ItemManufacturerName').value = item.MANUFACTURER_NAME || '';

  const matchedProd = productData.find(p => p.PRODUCT_NAME === item.PRODUCT_NAME);
  if (matchedProd) {
    document.getElementById('ItemProduct').value = matchedProd.PRODUCT_ID;
    filterItemModelDropdown();
  }

  document.getElementById('ItemCategory').value = item.CATEGORY || '';
  filterItemListCategoryDropdown();
  document.getElementById('ItemListCategory').value = item.LIST_CATEGORY || '';

  document.getElementById('ItemCode').value = item.ITEM_CODE || '';
  document.getElementById('ItemName').value = item.ITEM_NAME || '';
  document.getElementById('ItemDescription').value = item.DESCRIPTION || '';
  document.getElementById('ItemUnit').value = item.UNIT || '';
  document.getElementById('ItemMinStock').value = item.MIN_STOCK || 0;
  document.getElementById('ItemMaxStock').value = item.MAX_STOCK || 0;
  document.getElementById('ItemStatus').value = item.STATUS || 'Aktif';
  document.getElementById('ItemCreatedBy').value = item.CREATED_BY || 'ADMIN';

  window.scrollTo({ top: 0, behavior: 'smooth' });
  showMessage(`Data Item ${id} siap diedit!`, "success");
}

async function saveItem() {
  const id = document.getElementById('ItemId').value.trim();
  const manufName = document.getElementById('ItemManufacturerName').value;
  const prodId = document.getElementById('ItemProduct').value;
  const category = document.getElementById('ItemCategory').value;
  const listCategory = document.getElementById('ItemListCategory').value;
  const itemCode = document.getElementById('ItemCode').value.trim();
  const itemName = document.getElementById('ItemName').value.trim();
  const desc = document.getElementById('ItemDescription').value.trim();
  const unit = document.getElementById('ItemUnit').value.trim();
  const minStock = document.getElementById('ItemMinStock').value || 0;
  const maxStock = document.getElementById('ItemMaxStock').value || 0;
  const status = document.getElementById('ItemStatus').value;
  const createdBy = document.getElementById('ItemCreatedBy').value;

  if (!itemCode || !itemName) {
    showMessage("ITEM CODE dan ITEM NAME wajib diisi!", "error");
    return;
  }

  const prodObj = productData.find(p => p.PRODUCT_ID === prodId);
  const prodName = prodObj ? prodObj.PRODUCT_NAME : "-";

  await executeRequest(async () => {
    const result = await callAPI(
      { action: "saveItem" },
      {
        id: id,
        MANUFACTURER_NAME: manufName || "-",
        PRODUCT_NAME: prodName,
        CATEGORY: category || "-",
        LIST_CATEGORY: listCategory || "-",
        ITEM_CODE: itemCode,
        ITEM_NAME: itemName,
        DESCRIPTION: desc,
        UNIT: unit,
        MIN_STOCK: minStock,
        MAX_STOCK: maxStock,
        STATUS: status,
        CREATED_BY: createdBy
      }
    );

    if (result.success) {
      showMessage("Master Item berhasil disimpan!");
      resetItemForm();
      await loadAllMasterData();
    } else {
      showMessage(result.error || "Gagal menyimpan", "error");
    }
  });
}

function resetItemForm() {
  document.getElementById('ItemId').value = '';
  document.getElementById('ItemCode').value = '';
  document.getElementById('ItemName').value = '';
  document.getElementById('ItemDescription').value = '';
  document.getElementById('ItemUnit').value = '';
  document.getElementById('ItemMinStock').value = '';
  document.getElementById('ItemMaxStock').value = '';
}

async function deleteItem(id) {
  if (!confirm(`Hapus Item ID ${id}?`)) return;
  await executeRequest(async () => {
    const result = await callAPI({ action: 'deleteItem' }, { id });
    if (result.success) {
      showMessage('Item berhasil dihapus!');
      await loadAllMasterData();
    }
  });
}

// ================================================================
// 5. BOM MANAGEMENT (MASTER & DETAIL MULTI-LEVEL)
// ================================================================

function populateBOMCategoryDropdown() {
  const catSel = document.getElementById('bomCategory');
  if (!catSel) return;
  catSel.innerHTML = '<option value="">-- Pilih Category --</option>';

  itemCategories.forEach(c => {
    let opt = document.createElement('option');
    opt.value = c;
    opt.text = c;
    catSel.appendChild(opt);
  });
}

function populateBOMManufacturerDropdown() {
  const sel = document.getElementById('bomManufacturerName');
  if (!sel) return;
  sel.innerHTML = '<option value="">-- Pilih Manufacturer --</option>';

  const uniqueManufs = [...new Set(manufacturerData.map(m => m.MANUFACTURER_NAME).filter(Boolean))];
  uniqueManufs.forEach(manufName => {
    let opt = document.createElement('option');
    opt.value = manufName;
    opt.text = manufName;
    sel.appendChild(opt);
  });
}

function filterBOMProductDropdown() {
  const selectedManuf = document.getElementById('bomManufacturerName').value;
  const prodSel = document.getElementById('bomProductName');
  const modelSel = document.getElementById('bomModel');
  
  if (!prodSel) return;
  prodSel.innerHTML = '<option value="">-- Pilih Product --</option>';
  if (modelSel) modelSel.innerHTML = '<option value="">-- Pilih Model --</option>';

  if (!selectedManuf) return;

  const manufObj = manufacturerData.find(m => m.MANUFACTURER_NAME === selectedManuf);
  const manufId = manufObj ? manufObj.MANUFACTURER_ID : selectedManuf;

  const matchedProducts = productData.filter(p => p.MANUFACTURER_ID === manufId || p.MANUFACTURER_ID === selectedManuf);
  const uniqueProducts = [...new Set(matchedProducts.map(p => p.PRODUCT_NAME).filter(Boolean))];

  uniqueProducts.forEach(prodName => {
    let opt = document.createElement('option');
    opt.value = prodName;
    opt.text = prodName;
    prodSel.appendChild(opt);
  });
}

function filterBOMModelDropdown() {
  const selectedProdName = document.getElementById('bomProductName').value;
  const modelSel = document.getElementById('bomModel');
  if (!modelSel) return;
  modelSel.innerHTML = '<option value="">-- Pilih Model --</option>';

  if (!selectedProdName) return;

  const matchedProducts = productData.filter(p => p.PRODUCT_NAME === selectedProdName);
  const uniqueModels = [...new Set(matchedProducts.map(p => p.MODEL).filter(Boolean))];

  uniqueModels.forEach(model => {
    let opt = document.createElement('option');
    opt.value = model;
    opt.text = model;
    modelSel.appendChild(opt);
  });
}

// KHUSUS FILTER: STRICT KATEGORI "PART" DI SHEET MASTER_ITEM
function populateBOMDetailComponentPartDropdown() {
  const sel = document.getElementById('bomDetailComponentCode');
  if (!sel) return;
  sel.innerHTML = '<option value="">-- Pilih Komponen (PART) --</option>';

  const partItems = itemData.filter(i => {
    const cat = String(i.CATEGORY || i.category || '').trim().toUpperCase();
    return cat === 'PART';
  });

  partItems.forEach(item => {
    const itemCode = item.ITEM_CODE || item.item_code || '';
    const itemName = item.ITEM_NAME || item.item_name || '';
    if (itemCode) {
      let opt = document.createElement('option');
      opt.value = itemCode;
      opt.text = `${itemCode} - ${itemName}`;
      sel.appendChild(opt);
    }
  });
}

function autoFillBOMDetailComponent() {
  const code = document.getElementById('bomDetailComponentCode').value;
  const matched = itemData.find(i => String(i.ITEM_CODE || i.item_code).trim() === String(code).trim());
  
  if (matched) {
    document.getElementById('bomDetailComponentName').value = matched.ITEM_NAME || matched.item_name || "";
    document.getElementById('bomDetailUnit').value = matched.UNIT || matched.unit || "";
  } else {
    document.getElementById('bomDetailComponentName').value = "";
    document.getElementById('bomDetailUnit').value = "";
  }
}

// POPULATE BOM DROPDOWN
function populateBOMDetailMasterBOMDropdown() {
  const sel = document.getElementById('bomDetailBomId');
  if (!sel) return;
  
  const currentSelectedVal = sel.value;
  sel.innerHTML = '<option value="">-- Pilih Master BOM --</option>';

  if (!bomMasterData || bomMasterData.length === 0) return;

  bomMasterData.forEach(b => {
    const bomId = b.BOM_ID || b.bom_id || '';
    const parentCode = b.PARENT_ITEM_CODE || b.parent_item_code || '';
    const parentName = b.PARENT_ITEM_NAME || b.parent_item_name || b.PRODUCT_NAME || b.product_name || '';

    if (bomId) {
      let opt = document.createElement('option');
      opt.value = bomId;
      opt.text = `${bomId} - ${parentCode} (${parentName})`;
      sel.appendChild(opt);
    }
  });

  if (currentSelectedVal) {
    sel.value = currentSelectedVal;
  }
}

function autoFillBOMDetailParent() {
  const bomId = document.getElementById('bomDetailBomId').value;
  const matched = bomMasterData.find(b => String(b.BOM_ID || b.bom_id).trim() === String(bomId).trim());
  
  if (matched) {
    document.getElementById('bomDetailParentCode').value = matched.PARENT_ITEM_CODE || matched.parent_item_code || "";
    document.getElementById('bomDetailParentName').value = matched.PARENT_ITEM_NAME || matched.parent_item_name || "";
  } else {
    document.getElementById('bomDetailParentCode').value = "";
    document.getElementById('bomDetailParentName').value = "";
  }
}

// ALUR TERPILIH SAAT KLIK BARIS MASTER BOM
function selectMasterBOMRow(index) {
  const item = bomMasterData[index];
  if (!item) return;

  const bomId = item.BOM_ID || item.bom_id;
  const parentCode = item.PARENT_ITEM_CODE || item.parent_item_code || "";
  const parentName = item.PARENT_ITEM_NAME || item.parent_item_name || "";

  // Switch ke Sub-Tab Detail BOM
  const btnDetailTab = document.getElementById('btnSubDetailBOM');
  if (btnDetailTab) switchSubBOM('subDetailBOM', btnDetailTab);

  // Set nilai dropdown & autoFill Parent
  const selBOM = document.getElementById('bomDetailBomId');
  if (selBOM) {
    selBOM.value = bomId;
    autoFillBOMDetailParent();
  }

  showMessage(`Master BOM ID "${bomId}" dipilih! Silakan tambahkan komponen.`, "success");
}

// LOAD MASTER & DETAIL BOM
async function loadBOMMaster() {
  await executeRequest(async () => {
    const result = await callAPI({ action: 'getBOMMaster' });
    const tbody = document.getElementById('bomMasterTableBody');

    if (!result.success || !result.data || result.data.length === 0) {
      if (tbody) tbody.innerHTML = `<tr><td colspan="13" class="text-center text-muted">Belum ada data</td></tr>`;
      bomMasterData = [];
      populateBOMDetailMasterBOMDropdown();
      return;
    }

    bomMasterData = result.data;
    renderBOMMasterTable(bomMasterData);
    populateBOMDetailMasterBOMDropdown();
  });
}

function renderBOMMasterTable(data) {
  const tbody = document.getElementById('bomMasterTableBody');
  tbody.innerHTML = "";

  data.forEach((b, index) => {
    const tr = document.createElement('tr');
    tr.onclick = () => selectMasterBOMRow(index);

    tr.innerHTML = `
      <td><strong>${b.BOM_ID || ''}</strong></td>
      <td>${b.MANUFACTURER_NAME || ''}</td>
      <td>${b.PRODUCT_NAME || ''}</td>
      <td>${b.MODEL || ''}</td>
      <td>${b.CATEGORY || ''}</td>
      <td><strong>${b.PARENT_ITEM_CODE || ''}</strong></td>
      <td>${b.PARENT_ITEM_NAME || ''}</td>
      <td>${b.REVISION || ''}</td>
      <td><span class="badge-status">${b.STATUS || ''}</span></td>
      <td>${b.CREATED_BY || ''}</td>
      <td>${formatDate(b.CREATED_DATE)}</td>
      <td>${formatDate(b.UPDATED_DATE)}</td>
      <td>
        <button class="btn-edit" onclick="event.stopPropagation(); editMasterBOM('${b.BOM_ID}')"><i class="fas fa-edit"></i> Edit</button>
        <button class="btn-danger" onclick="event.stopPropagation(); deleteMasterBOM('${b.BOM_ID}')"><i class="fas fa-trash"></i></button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

async function saveMasterBOM() {
  const id = document.getElementById('bomId').value.trim();
  const manufName = document.getElementById('bomManufacturerName').value;
  const prodName = document.getElementById('bomProductName').value;
  const model = document.getElementById('bomModel').value;
  const category = document.getElementById('bomCategory').value;
  const parentCode = document.getElementById('bomParentItemCode').value.trim();
  const parentName = document.getElementById('bomParentItemName').value.trim();
  const revision = document.getElementById('bomRevision').value.trim();
  const status = document.getElementById('bomStatus').value;
  const description = document.getElementById('bomDescription').value.trim();
  const createdBy = document.getElementById('bomCreatedBy').value;

  if (!prodName || !category || !parentCode || !parentName) {
    showMessage("PRODUCT NAME, CATEGORY, PARENT ITEM CODE, dan PARENT ITEM NAME wajib diisi!", "error");
    return;
  }

  await executeRequest(async () => {
    const result = await callAPI(
      { action: "saveBOMMaster" },
      {
        id: id,
        MANUFACTURER_NAME: manufName || "-",
        PRODUCT_NAME: prodName,
        MODEL: model || "-",
        CATEGORY: category,
        PARENT_ITEM_CODE: parentCode,
        PARENT_ITEM_NAME: parentName,
        REVISION: revision || "REV-1.0",
        STATUS: status,
        DESCRIPTION: description,
        CREATED_BY: createdBy
      }
    );

    if (result.success) {
      showMessage("Master BOM berhasil disimpan!");
      resetMasterBOMForm();
      await loadAllMasterData();
    } else {
      showMessage(result.error || "Gagal menyimpan", "error");
    }
  });
}

function editMasterBOM(id) {
  const item = bomMasterData.find(x => x.BOM_ID === id);
  if (!item) return;

  document.getElementById('bomId').value = item.BOM_ID || '';
  document.getElementById('bomManufacturerName').value = item.MANUFACTURER_NAME || '';
  filterBOMProductDropdown();
  document.getElementById('bomProductName').value = item.PRODUCT_NAME || '';
  filterBOMModelDropdown();
  document.getElementById('bomModel').value = item.MODEL || '';
  document.getElementById('bomCategory').value = item.CATEGORY || '';
  document.getElementById('bomParentItemCode').value = item.PARENT_ITEM_CODE || '';
  document.getElementById('bomParentItemName').value = item.PARENT_ITEM_NAME || '';
  document.getElementById('bomRevision').value = item.REVISION || '';
  document.getElementById('bomStatus').value = item.STATUS || 'Aktif';
  document.getElementById('bomDescription').value = item.DESCRIPTION || '';
  document.getElementById('bomCreatedBy').value = item.CREATED_BY || 'ADMIN';

  window.scrollTo({ top: 0, behavior: 'smooth' });
  showMessage(`Master BOM ${id} siap diedit!`, "success");
}

function resetMasterBOMForm() {
  document.getElementById('bomId').value = '';
  document.getElementById('bomManufacturerName').value = '';
  document.getElementById('bomProductName').innerHTML = '<option value="">-- Pilih Product --</option>';
  document.getElementById('bomModel').innerHTML = '<option value="">-- Pilih Model --</option>';
  document.getElementById('bomCategory').value = '';
  document.getElementById('bomParentItemCode').value = '';
  document.getElementById('bomParentItemName').value = '';
  document.getElementById('bomRevision').value = '';
  document.getElementById('bomDescription').value = '';
}

async function deleteMasterBOM(id) {
  if (!confirm(`Hapus Master BOM ID ${id}?`)) return;
  await executeRequest(async () => {
    const result = await callAPI({ action: 'deleteBOMMaster' }, { id });
    if (result.success) {
      showMessage('Master BOM berhasil dihapus!');
      await loadAllMasterData();
    }
  });
}

// SAVE & LOAD DETAIL BOM
async function loadBOMDetail() {
  await executeRequest(async () => {
    const result = await callAPI({ action: 'getBOMDetail' });
    const tbody = document.getElementById('bomDetailTableBody');

    if (!result.success || !result.data || result.data.length === 0) {
      if (tbody) tbody.innerHTML = `<tr><td colspan="12" class="text-center text-muted">Belum ada komponen ditambahkan</td></tr>`;
      bomDetailData = [];
      return;
    }

    bomDetailData = result.data;
    renderBOMDetailTable(bomDetailData);
  });
}

function renderBOMDetailTable(data) {
  const tbody = document.getElementById('bomDetailTableBody');
  tbody.innerHTML = "";

  data.forEach(d => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${d.BOM_DETAIL_ID || ''}</td>
      <td>${d.BOM_ID || ''}</td>
      <td>${d.PARENT_ITEM_CODE || ''}</td>
      <td>${d.PARENT_ITEM_NAME || ''}</td>
      <td><span class="badge-status">${d.BOM_LEVEL || 'Level 1'}</span></td>
      <td><strong>${d.COMPONENT_ITEM_CODE || ''}</strong></td>
      <td>${d.COMPONENT_ITEM_NAME || ''}</td>
      <td>${d.QTY || 1}</td>
      <td>${d.UNIT || ''}</td>
      <td><span class="badge-status">${d.STATUS || ''}</span></td>
      <td>${d.CREATED_BY || ''}</td>
      <td>
        <button class="btn-edit" onclick="editBOMDetail('${d.BOM_DETAIL_ID}')"><i class="fas fa-edit"></i> Edit</button>
        <button class="btn-danger" onclick="deleteBOMDetail('${d.BOM_DETAIL_ID}')"><i class="fas fa-trash"></i></button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

async function saveBOMDetail() {
  const id = document.getElementById('bomDetailId').value.trim();
  const bomId = document.getElementById('bomDetailBomId').value;
  const parentCode = document.getElementById('bomDetailParentCode').value;
  const parentName = document.getElementById('bomDetailParentName').value;
  const level = document.getElementById('bomDetailLevel').value;
  const compCode = document.getElementById('bomDetailComponentCode').value;
  const compName = document.getElementById('bomDetailComponentName').value;
  const qty = document.getElementById('bomDetailQty').value || 1;
  const unit = document.getElementById('bomDetailUnit').value;
  const status = document.getElementById('bomDetailStatus').value;
  const createdBy = document.getElementById('bomDetailCreatedBy').value;

  if (!bomId || !compCode) {
    showMessage("MASTER BOM dan COMPONENT ITEM CODE wajib dipilih!", "error");
    return;
  }

  await executeRequest(async () => {
    const result = await callAPI(
      { action: "saveBOMDetail" },
      {
        id: id,
        BOM_ID: bomId,
        PARENT_ITEM_CODE: parentCode,
        PARENT_ITEM_NAME: parentName,
        BOM_LEVEL: level,
        COMPONENT_ITEM_CODE: compCode,
        COMPONENT_ITEM_NAME: compName,
        QTY: qty,
        UNIT: unit,
        STATUS: status,
        CREATED_BY: createdBy
      }
    );

    if (result.success) {
      showMessage("Komponen Detail BOM berhasil disimpan!");
      resetBOMDetailForm();
      await loadAllMasterData();
    } else {
      showMessage(result.error || "Gagal menyimpan", "error");
    }
  });
}

function editBOMDetail(id) {
  const item = bomDetailData.find(x => x.BOM_DETAIL_ID === id);
  if (!item) return;

  document.getElementById('bomDetailId').value = item.BOM_DETAIL_ID || '';
  document.getElementById('bomDetailBomId').value = item.BOM_ID || '';
  autoFillBOMDetailParent();
  document.getElementById('bomDetailLevel').value = item.BOM_LEVEL || 'Level 1';
  document.getElementById('bomDetailComponentCode').value = item.COMPONENT_ITEM_CODE || '';
  autoFillBOMDetailComponent();
  document.getElementById('bomDetailQty').value = item.QTY || 1;
  document.getElementById('bomDetailStatus').value = item.STATUS || 'Aktif';

  window.scrollTo({ top: 0, behavior: 'smooth' });
  showMessage(`Detail BOM Komponen ${id} siap diedit!`, "success");
}

function resetBOMDetailForm() {
  document.getElementById('bomDetailId').value = '';
  document.getElementById('bomDetailComponentCode').value = '';
  document.getElementById('bomDetailComponentName').value = '';
  document.getElementById('bomDetailQty').value = '1';
  document.getElementById('bomDetailUnit').value = '';
}

async function deleteBOMDetail(id) {
  if (!confirm(`Hapus Component Detail BOM ID ${id}?`)) return;
  await executeRequest(async () => {
    const result = await callAPI({ action: 'deleteBOMDetail' }, { id });
    if (result.success) {
      showMessage('Component Detail BOM berhasil dihapus!');
      await loadAllMasterData();
    }
  });
}

// ================================================================
// INIT LOAD & OPTIMIZED FETCH ALL
// ================================================================
async function loadAllMasterData() {
  await executeRequest(async () => {
    const result = await callAPI({ action: 'getAllMasterData' });
    if (result && result.success) {
      const d = result.data;

      // Assign ke variabel global
      manufacturerData = d.manufacturers || [];
      productData = d.products || [];
      categoryData = d.categories || [];
      itemData = d.items || [];
      bomMasterData = d.bomMaster || [];
      bomDetailData = d.bomDetail || [];

      // Render semua tabel
      renderManufacturerTable(manufacturerData);
      renderProductTable(productData);
      renderCategoryTable(categoryData);
      renderItemTable(itemData);
      renderBOMMasterTable(bomMasterData);
      renderBOMDetailTable(bomDetailData);

      // Populate semua dropdown
      populateBOMManufacturerDropdown();
      populateItemProductDropdown();
      populateCategoryProductDropdown();
      populateCategoryDropdownsInItem();
      populateBOMCategoryDropdown();
      populateBOMDetailComponentPartDropdown();
      populateBOMDetailMasterBOMDropdown();

      refreshDashboard();
    }
  });
}

window.onload = async function () {
  loadCountryDropdown();
  populateBOMCategoryDropdown();
  await loadAllMasterData();
};