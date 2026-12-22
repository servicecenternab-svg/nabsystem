// ================================================================
// MASTERDATA.js — NAB ERP SYSTEM
// Supabase Version (Product & Item Management with Automatic Dropdowns & Auto-fill Manufacturer)
// ================================================================
const SUPABASE_URL = "https://vwhqesnfmbkstivudyne.supabase.co";
const SUPABASE_KEY = "sb_publishable_bt6cOCXJPNB0tzdIM9V9PQ_1S2VospR";
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// ================================================================
// STATE
// ================================================================
let manufacturerData = [];
let productData = [];
let categoryData = [];
let itemData = [];
let customerData = [];
let bomMasterData = [];
let bomDetailData = [];

let selectedManufacturer = null;
let selectedCustomer = null;

const itemCategories = ["BAHAN BAKU", "MODUL", "PART", "SPAREPART", "PACKAGING", "AKSESORIS", "MANUAL & BROSUR"];

const countries = [
  "INDONESIA", "JAPAN", "CHINA", "GERMANY", "USA", "SINGAPORE",
  "SOUTH KOREA", "TAIWAN", "UNITED KINGDOM", "VIETNAM"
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
  container.innerHTML = `<div class="${cls}">${escapeHtml(text)}</div>`;
  setTimeout(() => { container.innerHTML = ''; }, 5000);
}
function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}

// ================================================================
// TAB NAVIGASI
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
  if (btn) btn.classList.add('active-sub');

  document.querySelectorAll('#tabBOM .sub-panel').forEach(p => p.classList.remove('active-sub-panel'));
  const panel = document.getElementById(subId);
  if (!panel) return;
  panel.classList.add('active-sub-panel');

  if (subId === 'subDetailBOM') {
    populateBOMDetailMasterBOMDropdown();
    populateBOMDetailComponentPartDropdown();
  }
}

// ================================================================
// UTILITIES
// ================================================================
function loadCountryDropdown() {
  const select = document.getElementById("manufCountry");
  if (!select) return;
  select.innerHTML = '<option value="">Pilih Country</option>';
  countries.forEach(c => { select.innerHTML += `<option value="${c}">${c}</option>`; });
}

function upperCaseInput(el) {
  if (el) el.value = el.value.toUpperCase();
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

function truncate(str, len = 60) {
  const s = String(str || '');
  if (!s) return '';
  return s.length > len ? s.slice(0, len) + '…' : s;
}

// ================================================================
// DASHBOARD STATS
// ================================================================
function refreshDashboard() {
  const set = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
  set("totalManufacturer", manufacturerData.length);
  set("totalProduct", productData.length);
  set("totalCategory", categoryData.length);
  set("totalItem", itemData.length);
  set("totalCustomer", customerData.length);
}

// ================================================================
// 1. MANUFACTURER
// ================================================================
async function loadManufacturers() {
  showLoading();
  try {
    const { data, error } = await sb.from('master_manufacturer')
      .select('*').order('manufacturer_id', { ascending: true });
    if (error) throw error;

    manufacturerData = data || [];
    renderManufacturerTable(manufacturerData);
    populateProductManufacturerDropdown();
    populateBOMManufacturerDropdown();
    refreshDashboard();
  } catch (e) {
    console.error('[Manufacturer] load error:', e);
    const tbody = document.getElementById("manufTableBody");
    if (tbody) tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted">Error: ${escapeHtml(e.message)}</td></tr>`;
  } finally { hideLoading(); }
}

function renderManufacturerTable(data) {
  const tbody = document.getElementById("manufTableBody");
  if (!tbody) return;
  tbody.innerHTML = "";

  if (!data || data.length === 0) {
    tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted">Belum ada data</td></tr>`;
    return;
  }

  data.forEach((item, index) => {
    const tr = document.createElement("tr");
    tr.onclick = () => selectManufacturerRow(index);

    tr.innerHTML = `
      <td>${escapeHtml(item.manufacturer_id) || ''}</td>
      <td><strong>${escapeHtml(item.manufacturer_name) || ''}</strong></td>
      <td>${escapeHtml(item.country_type) || ''}</td>
      <td>${escapeHtml(item.country) || ''}</td>
      <td><span class="badge-status">${escapeHtml(item.status) || ''}</span></td>
      <td>${escapeHtml(item.created_by) || ''}</td>
      <td>${formatDate(item.created_date)}</td>
      <td>${formatDate(item.updated_date)}</td>
      <td>
        <button class="btn-edit" onclick="event.stopPropagation(); editManufacturer('${escapeHtml(item.manufacturer_id)}')"><i class="fas fa-edit"></i> Edit</button>
        <button class="btn-danger" onclick="event.stopPropagation(); deleteManufacturer('${escapeHtml(item.manufacturer_id)}')"><i class="fas fa-trash"></i></button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

function selectManufacturerRow(index) {
  selectedManufacturer = manufacturerData[index];
  if (!selectedManufacturer) return;
  showMessage(`Manufacturer "${selectedManufacturer.manufacturer_name}" dipilih!`, "success");
}

function editManufacturer(id) {
  const item = manufacturerData.find(x => x.manufacturer_id === id);
  if (!item) return;

  document.getElementById('manufId').value = item.manufacturer_id || '';
  document.getElementById('manufName').value = item.manufacturer_name || '';
  document.getElementById('manufCountryType').value = item.country_type || 'Lokal';
  document.getElementById('manufCountry').value = item.country || '';
  document.getElementById('manufStatus').value = item.status || 'ACTIVE';
  document.getElementById('manufCreatedBy').value = item.created_by || 'ADMIN';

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
  const createdBy = document.getElementById('manufCreatedBy').value || 'ADMIN';

  if (!name) { showMessage("Nama Manufacturer wajib diisi!", "error"); return; }

  showLoading();
  try {
    const payload = {
      manufacturer_name: name,
      country_type: countryType,
      country,
      status,
      created_by: createdBy
    };

    if (id) {
      const { error } = await sb.from('master_manufacturer').update(payload).eq('manufacturer_id', id);
      if (error) throw error;
      showMessage("Manufacturer berhasil diperbarui!");
    } else {
      const { error } = await sb.from('master_manufacturer').insert(payload);
      if (error) throw error;
      showMessage("Manufacturer berhasil disimpan!");
    }

    resetManufacturerForm();
    await loadManufacturers();
  } catch (e) {
    console.error('[Manufacturer] save error:', e);
    showMessage("Gagal menyimpan: " + e.message, "error");
  } finally { hideLoading(); }
}

function resetManufacturerForm() {
  document.getElementById('manufId').value = '';
  document.getElementById('manufName').value = '';
  document.getElementById('manufCountryType').value = 'Lokal';
  document.getElementById('manufCountry').value = '';
  document.getElementById('manufStatus').value = 'ACTIVE';
}

async function deleteManufacturer(id) {
  if (!confirm(`Hapus Manufacturer ID ${id}?`)) return;
  showLoading();
  try {
    const { error } = await sb.from('master_manufacturer').delete().eq('manufacturer_id', id);
    if (error) throw error;
    showMessage('Manufacturer berhasil dihapus!');
    await loadAllMasterData();
  } catch (e) { showMessage('Gagal: ' + e.message, 'error'); }
  finally { hideLoading(); }
}

// ================================================================
// 2. PRODUCT MANAGEMENT (AUTOMATIC DROPDOWNS)
// ================================================================
function populateProductManufacturerDropdown() {
  const sel = document.getElementById('prodManufacturerId');
  if (!sel) return;
  sel.innerHTML = '<option value="">-- Pilih Manufacturer --</option>';
  if (!manufacturerData || manufacturerData.length === 0) return;
  manufacturerData.forEach(m => {
    const opt = document.createElement('option');
    opt.value = m.manufacturer_id;
    opt.text = `${m.manufacturer_id} - ${m.manufacturer_name}`;
    sel.appendChild(opt);
  });
}

function populateProductDropdown() {
  const sel = document.getElementById('prodName');
  if (!sel) return;
  sel.innerHTML = '<option value="">-- Pilih Product Name --</option>';
  const uniqueProductNames = [...new Set(productData.map(p => p.product_name).filter(Boolean))];
  uniqueProductNames.forEach(prodName => {
    const opt = document.createElement('option');
    opt.value = prodName;
    opt.text = prodName;
    sel.appendChild(opt);
  });
}

function filterProductModelDropdown() {
  const selectedProdName = document.getElementById('prodName').value;
  const modelSel = document.getElementById('prodModel');
  if (!modelSel) return;
  modelSel.innerHTML = '<option value="">-- Pilih / Model Otomatis --</option>';
  if (!selectedProdName) return;

  const matched = productData.filter(p => p.product_name === selectedProdName);
  const uniqueModels = [...new Set(matched.map(p => p.model).filter(Boolean))];
  uniqueModels.forEach(model => {
    const opt = document.createElement('option');
    opt.value = model;
    opt.text = model;
    modelSel.appendChild(opt);
  });
}

async function loadProducts() {
  showLoading();
  try {
    const { data, error } = await sb.from('master_product')
      .select('*').order('product_id', { ascending: true });
    if (error) throw error;

    productData = data || [];
    renderProductTable(productData);
    populateProductManufacturerDropdown();
    populateProductDropdown();
    populateItemProductDropdown();
    populateCategoryProductDropdown();
    refreshDashboard();
  } catch (e) {
    console.error('[Product] load error:', e);
    const tbody = document.getElementById("prodTableBody");
    if (tbody) tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted">Error: ${escapeHtml(e.message)}</td></tr>`;
  } finally { hideLoading(); }
}

function renderProductTable(data) {
  const tbody = document.getElementById("prodTableBody");
  if (!tbody) return;
  tbody.innerHTML = "";

  if (!data || data.length === 0) {
    tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted">Belum ada data</td></tr>`;
    return;
  }

  data.forEach(p => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${escapeHtml(p.product_id) || ''}</td>
      <td>${escapeHtml(p.manufacturer_id) || ''}</td>
      <td><strong>${escapeHtml(p.product_name) || ''}</strong></td>
      <td>${escapeHtml(p.model) || ''}</td>
      <td><span class="badge-status">${escapeHtml(p.status) || ''}</span></td>
      <td>${escapeHtml(p.created_by) || ''}</td>
      <td>${formatDate(p.created_date)}</td>
      <td>${formatDate(p.updated_date)}</td>
      <td>
        <button class="btn-edit" onclick="editProduct('${escapeHtml(p.product_id)}')"><i class="fas fa-edit"></i> Edit</button>
        <button class="btn-danger" onclick="deleteProduct('${escapeHtml(p.product_id)}')"><i class="fas fa-trash"></i></button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

function editProduct(id) {
  const item = productData.find(x => x.product_id === id);
  if (!item) return;

  document.getElementById('prodId').value = item.product_id || '';
  document.getElementById('prodManufacturerId').value = item.manufacturer_id || '';
  document.getElementById('prodName').value = item.product_name || '';
  filterProductModelDropdown();
  document.getElementById('prodModel').value = item.model || '';
  document.getElementById('prodStatus').value = item.status || 'ACTIVE';
  document.getElementById('prodCreatedBy').value = item.created_by || 'ADMIN';

  window.scrollTo({ top: 0, behavior: 'smooth' });
  showMessage(`Data Product ${id} siap diedit!`, "success");
}

async function saveProduct() {
  const id = document.getElementById('prodId').value.trim();
  const manufacturerId = document.getElementById('prodManufacturerId').value;
  const prodName = document.getElementById('prodName').value.trim();
  const model = document.getElementById('prodModel').value.trim();
  const status = document.getElementById('prodStatus').value;
  const createdBy = document.getElementById('prodCreatedBy').value || 'ADMIN';

  if (!manufacturerId) { showMessage("Manufacturer wajib dipilih dari dropdown!", "error"); return; }
  if (!prodName || !model) { showMessage("PRODUCT NAME dan MODEL wajib diisi!", "error"); return; }

  showLoading();
  try {
    const payload = {
      manufacturer_id: manufacturerId,
      product_name: prodName,
      model,
      status,
      created_by: createdBy
    };

    if (id) {
      const { error } = await sb.from('master_product').update(payload).eq('product_id', id);
      if (error) throw error;
      showMessage("Product berhasil diperbarui!");
    } else {
      const { error } = await sb.from('master_product').insert(payload);
      if (error) throw error;
      showMessage("Product berhasil disimpan!");
    }

    resetProductForm();
    await loadProducts();
  } catch (e) {
    console.error('[Product] save error:', e);
    showMessage("Gagal: " + e.message, "error");
  } finally { hideLoading(); }
}

function resetProductForm() {
  document.getElementById('prodId').value = '';
  document.getElementById('prodManufacturerId').value = '';
  document.getElementById('prodName').value = '';
  document.getElementById('prodModel').innerHTML = '<option value="">-- Pilih / Model Otomatis --</option>';
  document.getElementById('prodStatus').value = 'ACTIVE';
}

async function deleteProduct(id) {
  if (!confirm(`Hapus Product ID ${id}?`)) return;
  showLoading();
  try {
    const { error } = await sb.from('master_product').delete().eq('product_id', id);
    if (error) throw error;
    showMessage('Product berhasil dihapus!');
    await loadAllMasterData();
  } catch (e) { showMessage('Gagal: ' + e.message, 'error'); }
  finally { hideLoading(); }
}

// ================================================================
// 3. CATEGORY
// ================================================================
function populateCategoryProductDropdown() {
  const sel = document.getElementById('catProductName');
  if (!sel) return;
  sel.innerHTML = '<option value="">-- Pilih Product --</option>';
  const uniqueProducts = [...new Set(productData.map(p => p.product_name).filter(Boolean))];
  uniqueProducts.forEach(prodName => {
    const opt = document.createElement('option');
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

  const matched = productData.filter(p => p.product_name === selectedProdName);
  const uniqueModels = [...new Set(matched.map(p => p.model).filter(Boolean))];
  uniqueModels.forEach(model => {
    const opt = document.createElement('option');
    opt.value = model;
    opt.text = model;
    modelSel.appendChild(opt);
  });
}

async function loadCategories() {
  showLoading();
  try {
    const { data, error } = await sb.from('master_category')
      .select('*').order('category_id', { ascending: true });
    if (error) throw error;

    categoryData = data || [];
    renderCategoryTable(categoryData);
    populateBOMCategoryDropdown();
    refreshDashboard();
  } catch (e) {
    console.error('[Category] load error:', e);
    showMessage(`Gagal memuat kategori: ${e.message}`, 'error');
  } finally { hideLoading(); }
}

function renderCategoryTable(data) {
  const tbody = document.getElementById('catTableBody');
  if (!tbody) return;
  tbody.innerHTML = "";
  if (!data || data.length === 0) {
    tbody.innerHTML = `<tr><td colspan="12" class="text-center text-muted">Belum ada data</td></tr>`;
    return;
  }
  data.forEach((c) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${escapeHtml(c.category_id) || ''}</td>
      <td>${escapeHtml(c.manufacturer_name) || '-'}</td>
      <td>${escapeHtml(c.product_name) || '-'}</td>
      <td>${escapeHtml(c.model) || '-'}</td>
      <td><strong>${escapeHtml(c.category) || '-'}</strong></td>
      <td>${escapeHtml(c.list_category) || '-'}</td>
      <td>${escapeHtml(c.description) || '-'}</td>
      <td><span class="badge-status">${escapeHtml(c.status) || 'ACTIVE'}</span></td>
      <td>${escapeHtml(c.created_by) || 'ADMIN'}</td>
      <td>${formatDate(c.created_date)}</td>
      <td>${formatDate(c.updated_date)}</td>
      <td>
        <button class="btn-edit" onclick="editCategory('${escapeHtml(c.category_id)}')"><i class="fas fa-edit"></i> Edit</button>
        <button class="btn-danger" onclick="deleteCategory('${escapeHtml(c.category_id)}')"><i class="fas fa-trash"></i></button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

function editCategory(id) {
  const item = categoryData.find(x => x.category_id === id);
  if (!item) return;
  document.getElementById('catId').value = item.category_id || '';
  document.getElementById('catManufacturerName').value = item.manufacturer_name || '';
  document.getElementById('catProductName').value = item.product_name || '';
  filterCategoryModelDropdown();
  document.getElementById('catModel').value = item.model || '';
  document.getElementById('catName').value = item.category || '';
  document.getElementById('catListCategory').value = item.list_category || '';
  document.getElementById('catDescription').value = item.description || '';
  document.getElementById('catStatus').value = item.status || 'ACTIVE';
  window.scrollTo({ top: 0, behavior: 'smooth' });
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
  const createdBy = document.getElementById('catCreatedBy').value || 'ADMIN';

  if (!category) { showMessage("Category wajib dipilih!", "error"); return; }
  showLoading();
  try {
    const payload = {
      manufacturer_name: manufName || "-",
      product_name: prodName || "-",
      model: model || "-",
      category,
      list_category: listCategory || "-",
      description: description || "-",
      status,
      created_by: createdBy
    };
    if (id) {
      await sb.from('master_category').update(payload).eq('category_id', id);
    } else {
      await sb.from('master_category').insert(payload);
    }
    resetCategoryForm();
    await loadCategories();
    showMessage("Category berhasil disimpan!");
  } catch (e) {
    showMessage("Gagal: " + e.message, "error");
  } finally { hideLoading(); }
}

function resetCategoryForm() {
  document.getElementById('catId').value = '';
  document.getElementById('catProductName').value = '';
  document.getElementById('catModel').innerHTML = '<option value="">-- Pilih Model --</option>';
  document.getElementById('catName').value = '';
  document.getElementById('catListCategory').value = '';
  document.getElementById('catDescription').value = '';
}

async function deleteCategory(id) {
  if (!confirm(`Hapus Category ID ${id}?`)) return;
  showLoading();
  try {
    await sb.from('master_category').delete().eq('category_id', id);
    await loadCategories();
    showMessage('Category berhasil dihapus!');
  } catch (e) { showMessage('Gagal: ' + e.message, 'error'); }
  finally { hideLoading(); }
}

// ================================================================
// 4. MASTER ITEM (WITH AUTOMATIC MANUFACTURER ID & MANUFACTURER NAME FILL)
// ================================================================
function populateItemProductDropdown() {
  const sel = document.getElementById('ItemProduct');
  if (!sel) return;
  sel.innerHTML = '<option value="">-- Pilih Product --</option>';
  productData.forEach(p => {
    const opt = document.createElement('option');
    opt.value = p.product_id;
    opt.text = `${p.product_id} - ${p.product_name} (${p.model || '-'})`;
    sel.appendChild(opt);
  });
}

function filterItemModelDropdown() {
  const selectedProdId = document.getElementById('ItemProduct').value;
  const modelSel = document.getElementById('ItemModel');
  if (!modelSel) return;
  modelSel.innerHTML = '<option value="">-- Pilih Model --</option>';
  if (!selectedProdId) return;
  const matched = productData.filter(p => p.product_id === selectedProdId);
  matched.forEach(p => {
    const opt = document.createElement('option');
    opt.value = p.model;
    opt.text = p.model;
    modelSel.appendChild(opt);
  });
}

function autoFillItemManufacturer() {
  const selectedProdId = document.getElementById('ItemProduct').value;
  const manufIdInput = document.getElementById('ItemManufacturerId');
  const manufNameInput = document.getElementById('ItemManufacturerName');

  if (!selectedProdId) {
    if (manufIdInput) manufIdInput.value = '';
    if (manufNameInput) manufNameInput.value = '';
    return;
  }

  const product = productData.find(p => p.product_id === selectedProdId);
  if (product && product.manufacturer_id) {
    if (manufIdInput) manufIdInput.value = product.manufacturer_id;
    const manufacturer = manufacturerData.find(m => m.manufacturer_id === product.manufacturer_id);
    if (manufacturer && manufNameInput) {
      manufNameInput.value = manufacturer.manufacturer_name || '';
    } else if (manufNameInput) {
      manufNameInput.value = product.manufacturer_id;
    }
  } else {
    if (manufIdInput) manufIdInput.value = '';
    if (manufNameInput) manufNameInput.value = '';
  }
}

function populateCategoryDropdownsInItem() {
  const catSel = document.getElementById('ItemCategory');
  if (!catSel) return;
  catSel.innerHTML = '<option value="">-- Pilih Category --</option>';
  itemCategories.forEach(c => {
    const opt = document.createElement('option');
    opt.value = c;
    opt.text = c;
    catSel.appendChild(opt);
  });
}

function filterItemListCategoryDropdown() {
  const selectedCategory = document.getElementById('ItemCategory').value;
  const listCatSel = document.getElementById('ItemListCategory');
  if (!listCatSel) return;
  listCatSel.innerHTML = '<option value="">-- Pilih List Category --</option>';
  const addedList = new Set();
  categoryData.forEach(c => {
    const catVal = String(c.category || '').trim().toUpperCase();
    const listCatVal = String(c.list_category || '').trim();
    if (!selectedCategory || catVal === String(selectedCategory).trim().toUpperCase()) {
      if (listCatVal && listCatVal !== "-" && !addedList.has(listCatVal)) {
        addedList.add(listCatVal);
        const opt = document.createElement('option');
        opt.value = listCatVal;
        opt.text = listCatVal;
        listCatSel.appendChild(opt);
      }
    }
  });
}

async function loadItems() {
  showLoading();
  try {
    const { data, error } = await sb.from('master_item')
      .select('*')
      .order('created_date', { ascending: false, nullsFirst: false })
      .order('item_code', { ascending: true });
    if (error) throw error;
    itemData = data || [];
    populateItemTableFilters();
    populateBOMDetailComponentPartDropdown();
    refreshDashboard();
    return true;
  } catch (e) {
    console.error('[Item] load error:', e);
    const tbody = document.getElementById('itemTableBody');
    if (tbody) tbody.innerHTML = `<tr><td colspan="17" class="text-center text-muted">Gagal memuat item: ${escapeHtml(e.message)}</td></tr>`;
    showMessage(`Gagal memuat Master Item: ${e.message}`, 'error');
    return false;
  } finally { hideLoading(); }
}

function populateItemTableFilters() {
  const productSelect = document.getElementById('itemFilterProduct');
  if (!productSelect) return;

  const previousProduct = productSelect.value;
  const products = new Set([
    ...itemData.map(item => String(item.product_name || '').trim()),
    ...productData.map(product => String(product.product_name || '').trim())
  ].filter(Boolean));
  productSelect.innerHTML = '<option value="">-- Semua Nama Unit --</option>' +
    [...products].sort().map(name => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join('');
  if (products.has(previousProduct)) productSelect.value = previousProduct;

  populateItemTableModelFilter(true);
}

function populateItemTableModelFilter(preserveSelection = true) {
  const modelSelect = document.getElementById('itemFilterModel');
  if (!modelSelect) return;

  const productName = document.getElementById('itemFilterProduct')?.value || '';
  const previousModel = modelSelect.value;
  const models = new Set();
  productData.forEach(product => {
    if ((!productName || product.product_name === productName) && product.model) {
      models.add(String(product.model).trim());
    }
  });
  itemData.forEach(item => {
    if ((!productName || item.product_name === productName) && item.model) {
      models.add(String(item.model).trim());
    }
  });
  const hasUnassignedItems = itemData.some(item =>
    (!productName || item.product_name === productName) && !String(item.model || '').trim()
  );

  modelSelect.innerHTML = '<option value="">-- Semua Tipe Unit --</option>' +
    [...models].filter(Boolean).sort().map(model =>
      `<option value="${escapeHtml(model)}">${escapeHtml(model)}</option>`
    ).join('') +
    (hasUnassignedItems ? '<option value="__UNASSIGNED__">Tipe belum diatur</option>' : '');
  if (preserveSelection && (models.has(previousModel) || (previousModel === '__UNASSIGNED__' && hasUnassignedItems))) {
    modelSelect.value = previousModel;
  }
  filterItemTable();
}

function onItemTableProductFilterChange() {
  populateItemTableModelFilter(false);
}

function filterItemTable() {
  const productName = document.getElementById('itemFilterProduct')?.value || '';
  const model = document.getElementById('itemFilterModel')?.value || '';
  const normalize = value => String(value || '').trim().toUpperCase();
  const filteredItems = itemData.filter(item =>
    (!productName || normalize(item.product_name) === normalize(productName)) &&
    (!model || (model === '__UNASSIGNED__'
      ? !String(item.model || '').trim()
      : normalize(item.model) === normalize(model)))
  );
  renderItemTable(filteredItems);
}

function renderItemTable(data) {
  const tbody = document.getElementById("itemTableBody");
  if (!tbody) return;
  tbody.innerHTML = "";
  if (!data || data.length === 0) {
    const message = itemData.length === 0 ? 'Belum ada data' : 'Tidak ada Master Item sesuai filter';
    tbody.innerHTML = `<tr><td colspan="17" class="text-center text-muted">${message}</td></tr>`;
    return;
  }
  data.forEach(i => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${escapeHtml(i.item_id) || ''}</td>
      <td>${escapeHtml(i.manufacturer_name) || ''}</td>
      <td>${escapeHtml(i.product_name) || ''}</td>
      <td>${escapeHtml(i.model) || ''}</td>
      <td>${escapeHtml(i.category) || ''}</td>
      <td>${escapeHtml(i.list_category) || ''}</td>
      <td><strong>${escapeHtml(i.item_code) || ''}</strong></td>
      <td>${escapeHtml(i.item_name) || ''}</td>
      <td>${escapeHtml(i.description) || ''}</td>
      <td>${escapeHtml(i.unit) || ''}</td>
      <td>${i.min_stock || 0}</td>
      <td>${i.max_stock || 0}</td>
      <td><span class="badge-status">${escapeHtml(i.status) || 'ACTIVE'}</span></td>
      <td>${escapeHtml(i.created_by) || ''}</td>
      <td>${formatDate(i.created_date)}</td>
      <td>${formatDate(i.updated_date)}</td>
      <td>
        <button class="btn-edit" onclick="editItem('${escapeHtml(i.item_code)}')"><i class="fas fa-edit"></i> Edit</button>
        <button class="btn-danger" onclick="deleteItem('${escapeHtml(i.item_code)}')"><i class="fas fa-trash"></i></button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

function editItem(id) {
  const item = itemData.find(x => x.item_code === id);
  if (!item) return;

  const matchingProducts = productData.filter(p => p.product_name === item.product_name);
  const selectedProduct = item.model
    ? matchingProducts.find(p => p.model === item.model)
    : (matchingProducts.length === 1 ? matchingProducts[0] : null);
  document.getElementById('ItemId').value = item.item_id || '';
  document.getElementById('ItemProduct').value = selectedProduct?.product_id || '';
  filterItemModelDropdown();
  document.getElementById('ItemModel').value = selectedProduct?.model || item.model || '';
  document.getElementById('ItemCategory').value = item.category || '';
  filterItemListCategoryDropdown();
  document.getElementById('ItemListCategory').value = item.list_category || '';
  if (selectedProduct) {
    autoFillItemManufacturer();
  } else {
    const manufacturer = manufacturerData.find(m => m.manufacturer_name === item.manufacturer_name);
    document.getElementById('ItemManufacturerId').value = manufacturer?.manufacturer_id || '';
    document.getElementById('ItemManufacturerName').value = item.manufacturer_name || '';
  }
  document.getElementById('ItemCode').value = item.item_code || '';
  document.getElementById('ItemName').value = item.item_name || '';
  document.getElementById('ItemDescription').value = item.description || '';
  document.getElementById('ItemUnit').value = String(item.unit || '').trim().toUpperCase();
  document.getElementById('ItemMinStock').value = item.min_stock ?? 0;
  document.getElementById('ItemMaxStock').value = item.max_stock ?? 0;
  document.getElementById('ItemStatus').value = item.status || 'ACTIVE';
  document.getElementById('ItemCreatedBy').value = item.created_by || 'ADMIN';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function saveItem() {
  const itemId = document.getElementById('ItemId').value.trim();
  const itemCode = document.getElementById('ItemCode').value.trim();
  const itemName = document.getElementById('ItemName').value.trim();
  const productId = document.getElementById('ItemProduct').value;
  const product = productData.find(p => String(p.product_id) === String(productId));
  const minStockValue = document.getElementById('ItemMinStock').value;
  const maxStockValue = document.getElementById('ItemMaxStock').value;
  const minStock = minStockValue === '' ? 0 : Number(minStockValue);
  const maxStock = maxStockValue === '' ? 0 : Number(maxStockValue);

  if (!itemCode || !itemName) { showMessage("ITEM CODE dan ITEM NAME wajib diisi!", "error"); return; }
  if (!Number.isFinite(minStock) || minStock < 0 || !Number.isFinite(maxStock) || maxStock < 0) {
    showMessage("MIN_STOCK dan MAX_STOCK harus berupa angka nol atau lebih.", "error");
    return;
  }
  if (productId && !product) {
    showMessage("Product yang dipilih tidak ditemukan. Muat ulang data lalu coba lagi.", "error");
    return;
  }

  showLoading();
  try {
    const payload = {
      manufacturer_name: document.getElementById('ItemManufacturerName').value.trim() || null,
      product_name: product?.product_name || null,
      model: product?.model || null,
      category: document.getElementById('ItemCategory').value || null,
      list_category: document.getElementById('ItemListCategory').value || null,
      item_code: itemCode.toUpperCase(),
      item_name: itemName.toUpperCase(),
      description: document.getElementById('ItemDescription').value.trim() || null,
      unit: document.getElementById('ItemUnit').value.trim() || null,
      min_stock: minStock,
      max_stock: maxStock,
      status: document.getElementById('ItemStatus').value || 'ACTIVE',
      created_by: document.getElementById('ItemCreatedBy').value.trim() || 'ADMIN',
      updated_date: new Date().toISOString()
    };

    if (itemId) {
      const { data, error } = await sb.from('master_item').update(payload)
        .eq('item_id', itemId).select('item_id').maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('Item tidak ditemukan atau tidak dapat diperbarui.');
    } else {
      const { data, error } = await sb.from('master_item').insert(payload)
        .select('item_id').single();
      if (error) {
        if (error.code === '23505' && String(error.message || '').includes('master_item_pkey')) {
          const duplicate = error.details || error.message;
          throw new Error(`Generator item_id database masih menghasilkan nomor duplikat: ${duplicate}. Jalankan master_item_id_sequence.sql di Supabase SQL Editor untuk memperbaiki sequence ITM.`);
        }
        throw error;
      }
      if (!data?.item_id) throw new Error('Database tidak mengembalikan item_id hasil trigger.');
    }

    const listLoaded = await loadItems();
    resetItemForm();
    if (!listLoaded) {
      showMessage('Item tersimpan, tetapi daftar Master Item gagal dimuat ulang.', 'error');
      return;
    }
    showMessage("Master Item berhasil disimpan!");
  } catch (e) {
    console.error('[Item] save error:', e);
    const detail = String(e.message || e);
    const isDuplicateItemCode = e?.code === '23505'
      && (String(e.constraint || '').includes('master_item_item_code_key')
        || /master_item_item_code_key/i.test(detail));
    const message = isDuplicateItemCode
      ? `ITEM CODE ${itemCode.toUpperCase()} sudah digunakan. Edit item yang sudah ada atau gunakan ITEM CODE yang berbeda.`
      : (/model.*column|column.*model/i.test(detail)
        ? `Kolom MODEL belum tersedia. Jalankan master_item_model_migration.sql di Supabase SQL Editor. Detail: ${detail}`
        : detail);
    showMessage(`Gagal menyimpan Master Item: ${message}`, 'error');
  }
  finally { hideLoading(); }
}

function resetItemForm() {
  document.getElementById('ItemId').value = '';
  document.getElementById('ItemManufacturerId').value = '';
  document.getElementById('ItemManufacturerName').value = '';
  document.getElementById('ItemProduct').value = '';
  document.getElementById('ItemModel').innerHTML = '<option value="">-- Pilih Model --</option>';
  document.getElementById('ItemCategory').value = '';
  document.getElementById('ItemListCategory').innerHTML = '<option value="">-- Pilih List Category --</option>';
  document.getElementById('ItemCode').value = '';
  document.getElementById('ItemName').value = '';
  document.getElementById('ItemDescription').value = '';
  document.getElementById('ItemUnit').value = '';
  document.getElementById('ItemMinStock').value = '';
  document.getElementById('ItemMaxStock').value = '';
  document.getElementById('ItemStatus').value = 'ACTIVE';
  document.getElementById('ItemCreatedBy').value = 'ADMIN';
}

async function deleteItem(itemCode) {
  if (!confirm(`Hapus Item Code ${itemCode}?`)) return;
  showLoading();
  try {
    const { data: bomReferences, error: referenceError } = await sb.from('master_bom_detail')
      .select('bom_id')
      .eq('component_item_code', itemCode);
    if (referenceError) throw referenceError;
    if (bomReferences?.length) {
      const bomIds = [...new Set(bomReferences.map(row => String(row.bom_id || '').trim()).filter(Boolean))];
      showMessage(
        `Item ${itemCode} tidak dapat dihapus karena digunakan sebagai komponen BOM${bomIds.length ? `: ${bomIds.join(', ')}` : ''}. Ganti/hapus referensi di Detail BOM terlebih dahulu, atau ubah status item menjadi INACTIVE.`,
        'error'
      );
      return;
    }

    const { error } = await sb.from('master_item').delete().eq('item_code', itemCode);
    if (error) throw error;
    const listLoaded = await loadItems();
    if (!listLoaded) return;
    showMessage('Item berhasil dihapus!');
  } catch (e) {
    console.error('[Item] delete error:', e);
    const isBomReferenceError = e?.code === '23503'
      && /master_bom_detail_component_item_code_fkey/i.test(String(e.message || e));
    showMessage(isBomReferenceError
      ? `Item ${itemCode} tidak dapat dihapus karena masih digunakan sebagai komponen BOM. Ganti/hapus referensi di Detail BOM terlebih dahulu, atau ubah status item menjadi INACTIVE.`
      : 'Gagal menghapus item: ' + e.message, 'error');
  }
  finally { hideLoading(); }
}

// ================================================================
// 5. BOM & CUSTOMER & BOOTSTRAP
// ================================================================
async function generateNextBOMId() {
  const { data, error } = await sb.from('master_bom').select('bom_id');
  if (error) throw error;

  const highestId = (data || []).reduce((highest, row) => {
    const match = String(row.bom_id || '').match(/^BOM-(\d+)$/i);
    return match ? Math.max(highest, Number(match[1])) : highest;
  }, 0);

  return `BOM-${String(highestId + 1).padStart(4, '0')}`;
}

async function generateNextBOMDetailId() {
  const { data, error } = await sb.from('master_bom_detail').select('bom_detail_id');
  if (error) throw error;

  const highestId = (data || []).reduce((highest, row) => {
    const match = String(row.bom_detail_id || '').match(/^BMD-(\d+)$/i);
    return match ? Math.max(highest, Number(match[1])) : highest;
  }, 0);

  return `BMD-${String(highestId + 1).padStart(4, '0')}`;
}

async function saveMasterBOM() {
  const bomId = document.getElementById('bomId').value.trim();
  const productName = document.getElementById('bomProductName').value;
  const category = document.getElementById('bomCategory').value;
  const parentItemCode = document.getElementById('bomParentItemCode').value.trim();
  const parentItemName = document.getElementById('bomParentItemName').value.trim();

  if (!productName || !category || !parentItemCode || !parentItemName) {
    showMessage('PRODUCT NAME, CATEGORY, PARENT ITEM CODE, dan PARENT ITEM NAME wajib diisi!', 'error');
    return;
  }

  showLoading();
  try {
    const now = new Date().toISOString();
    const payload = {
      manufacturer_name: document.getElementById('bomManufacturerName').value || null,
      product_name: productName,
      model: document.getElementById('bomModel').value || null,
      category,
      parent_item_code: parentItemCode,
      parent_item_name: parentItemName,
      revision: document.getElementById('bomRevision').value.trim() || 'REV-1.0',
      status: document.getElementById('bomStatus').value || 'ACTIVE',
      description: document.getElementById('bomDescription').value.trim() || null,
      created_by: document.getElementById('bomCreatedBy').value.trim() || 'ADMIN',
      updated_date: now
    };

    if (bomId) {
      const { error } = await sb.from('master_bom')
        .update(payload).eq('bom_id', bomId);
      if (error) throw error;
    } else {
      payload.created_date = now;
      let saved = false;
      for (let attempt = 0; attempt < 3; attempt++) {
        payload.bom_id = await generateNextBOMId();
        const { error } = await sb.from('master_bom').insert(payload);
        if (!error) {
          saved = true;
          break;
        }

        const isDuplicateId = error.code === '23505' &&
          (error.constraint === 'master_bom_pkey' ||
            String(error.message || '').includes('master_bom_pkey'));
        if (!isDuplicateId) throw error;
      }
      if (!saved) {
        throw new Error('BOM_ID masih bentrok setelah beberapa kali mencoba. Muat ulang data lalu coba lagi.');
      }
    }

    resetMasterBOMForm();
    await loadBOMMaster();
    showMessage(`Master BOM ${payload.bom_id || bomId} berhasil disimpan!`);
  } catch (e) {
    console.error('[BOM Master] save error:', e);
    showMessage(`Gagal menyimpan Master BOM: ${e.message}`, 'error');
  } finally {
    hideLoading();
  }
}

function resetMasterBOMForm() {
  const bomId = document.getElementById('bomId');
  const manufacturer = document.getElementById('bomManufacturerName');
  const product = document.getElementById('bomProductName');
  const model = document.getElementById('bomModel');
  if (bomId) bomId.value = '';
  if (manufacturer) manufacturer.value = '';
  if (product) product.innerHTML = '<option value="">-- Pilih Product --</option>';
  if (model) model.innerHTML = '<option value="">-- Pilih Model --</option>';
  const category = document.getElementById('bomCategory');
  const parentCode = document.getElementById('bomParentItemCode');
  const parentName = document.getElementById('bomParentItemName');
  const revision = document.getElementById('bomRevision');
  const description = document.getElementById('bomDescription');
  const status = document.getElementById('bomStatus');
  const createdBy = document.getElementById('bomCreatedBy');
  if (category) category.value = '';
  if (parentCode) parentCode.value = '';
  if (parentName) parentName.value = '';
  if (revision) revision.value = '';
  if (description) description.value = '';
  if (status) status.value = 'ACTIVE';
  if (createdBy) createdBy.value = 'ADMIN';
}

function editMasterBOM(index) {
  const bom = bomMasterData[index];
  if (!bom) return;

  document.getElementById('bomId').value = bom.bom_id || '';
  document.getElementById('bomManufacturerName').value = bom.manufacturer_name || '';
  filterBOMProductDropdown();
  document.getElementById('bomProductName').value = bom.product_name || '';
  filterBOMModelDropdown();
  document.getElementById('bomModel').value = bom.model || '';
  document.getElementById('bomCategory').value = bom.category || '';
  document.getElementById('bomParentItemCode').value = bom.parent_item_code || '';
  document.getElementById('bomParentItemName').value = bom.parent_item_name || '';
  document.getElementById('bomRevision').value = bom.revision || '';
  document.getElementById('bomStatus').value = bom.status || 'ACTIVE';
  document.getElementById('bomDescription').value = bom.description || '';
  document.getElementById('bomCreatedBy').value = bom.created_by || 'ADMIN';
  window.scrollTo({ top: 0, behavior: 'smooth' });
  showMessage(`Master BOM ${bom.bom_id} siap diedit.`);
}

async function deleteMasterBOM(index) {
  const bom = bomMasterData[index];
  if (!bom || !confirm(`Hapus Master BOM ${bom.bom_id || ''}?`)) return;

  const detailBomSelect = document.getElementById('bomDetailBomId');
  const wasSelectedForDetail = detailBomSelect?.value === bom.bom_id;
  showLoading();
  try {
    const { error } = await sb.from('master_bom').delete().eq('bom_id', bom.bom_id);
    if (error) throw error;

    showMessage(`Master BOM ${bom.bom_id} berhasil dihapus.`);
    await loadBOMMaster();
    await loadBOMDetail();
    if (wasSelectedForDetail) {
      detailBomSelect.value = '';
      autoFillBOMDetailParent();
    }
  } catch (e) {
    console.error('[BOM Master] delete error:', e);
    showMessage(`Gagal menghapus Master BOM: ${e.message}`, 'error');
  } finally {
    hideLoading();
  }
}

async function saveBOMDetail() {
  const bomDetailId = document.getElementById('bomDetailId').value.trim();
  const bomId = document.getElementById('bomDetailBomId').value;
  const componentCode = document.getElementById('bomDetailComponentCode').value;
  const quantity = Number(document.getElementById('bomDetailQty').value);
  const bomLevel = Number(document.getElementById('bomDetailLevel').value);

  if (!bomId || !componentCode || ![1, 2, 3].includes(bomLevel) || !Number.isFinite(quantity) || quantity <= 0) {
    showMessage('MASTER BOM, BOM LEVEL, COMPONENT ITEM CODE, dan QTY lebih dari 0 wajib diisi!', 'error');
    return;
  }

  showLoading();
  try {
    const now = new Date().toISOString();
    const payload = {
      bom_id: bomId,
      parent_item_code: document.getElementById('bomDetailParentCode').value || null,
      parent_item_name: document.getElementById('bomDetailParentName').value || null,
      bom_level: bomLevel,
      component_item_code: componentCode,
      component_item_name: document.getElementById('bomDetailComponentName').value || null,
      qty: quantity,
      unit: document.getElementById('bomDetailUnit').value || null,
      status: document.getElementById('bomDetailStatus').value || 'ACTIVE',
      created_by: document.getElementById('bomDetailCreatedBy').value.trim() || 'ADMIN',
      updated_date: now
    };

    if (bomDetailId) {
      const { error } = await sb.from('master_bom_detail')
        .update(payload).eq('bom_detail_id', bomDetailId);
      if (error) throw error;
    } else {
      payload.bom_detail_id = await generateNextBOMDetailId();
      payload.created_date = now;
      const { error } = await sb.from('master_bom_detail').insert(payload);
      if (error) throw error;
    }

    resetBOMDetailForm();
    showMessage(`Component Detail ${payload.bom_detail_id || bomDetailId} berhasil disimpan!`);
    await loadBOMDetail();
  } catch (e) {
    console.error('[BOM Detail] save error:', e);
    showMessage(`Gagal menyimpan Component Detail: ${e.message}`, 'error');
  } finally {
    hideLoading();
  }
}

function editBOMDetail(index) {
  const detail = bomDetailData[index];
  if (!detail) return;

  document.getElementById('bomDetailId').value = detail.bom_detail_id || '';
  document.getElementById('bomDetailBomId').value = detail.bom_id || '';
  autoFillBOMDetailParent();
  document.getElementById('bomDetailLevel').value = String(detail.bom_level || 1);

  const componentSelect = document.getElementById('bomDetailComponentCode');
  const componentCode = detail.component_item_code || '';
  if (componentCode && !Array.from(componentSelect.options).some(option => option.value === componentCode)) {
    const option = document.createElement('option');
    option.value = componentCode;
    option.text = `${componentCode} - ${detail.component_item_name || ''}`;
    componentSelect.appendChild(option);
  }
  componentSelect.value = componentCode;
  autoFillBOMDetailComponent();
  document.getElementById('bomDetailComponentName').value =
    detail.component_item_name || document.getElementById('bomDetailComponentName').value;
  document.getElementById('bomDetailQty').value = detail.qty ?? 1;
  document.getElementById('bomDetailUnit').value =
    detail.unit || document.getElementById('bomDetailUnit').value;
  document.getElementById('bomDetailStatus').value = detail.status || 'ACTIVE';
  document.getElementById('bomDetailCreatedBy').value = detail.created_by || 'ADMIN';

  window.scrollTo({ top: 0, behavior: 'smooth' });
  showMessage(`Component Detail ${detail.bom_detail_id} siap diedit.`);
}

async function deleteBOMDetail(index) {
  const detail = bomDetailData[index];
  if (!detail || !confirm(`Hapus Component Detail ${detail.bom_detail_id || ''}?`)) return;

  const isEditing = document.getElementById('bomDetailId').value === detail.bom_detail_id;
  showLoading();
  try {
    const { error } = await sb.from('master_bom_detail')
      .delete().eq('bom_detail_id', detail.bom_detail_id);
    if (error) throw error;

    if (isEditing) resetBOMDetailForm();
    showMessage(`Component Detail ${detail.bom_detail_id} berhasil dihapus.`);
    await loadBOMDetail();
  } catch (e) {
    console.error('[BOM Detail] delete error:', e);
    showMessage(`Gagal menghapus Component Detail: ${e.message}`, 'error');
  } finally {
    hideLoading();
  }
}

function resetBOMDetailForm() {
  const fields = {
    bomDetailId: '',
    bomDetailBomId: '',
    bomDetailParentCode: '',
    bomDetailParentName: '',
    bomDetailLevel: '1',
    bomDetailComponentCode: '',
    bomDetailComponentName: '',
    bomDetailQty: '1',
    bomDetailUnit: '',
    bomDetailStatus: 'ACTIVE',
    bomDetailCreatedBy: 'ADMIN'
  };
  Object.entries(fields).forEach(([id, value]) => {
    const element = document.getElementById(id);
    if (element) element.value = value;
  });
}

async function loadBOMMaster() {
  try {
    const { data, error } = await sb.from('master_bom')
      .select('*').order('created_date', { ascending: false, nullsFirst: false });
    if (error) throw error;
    bomMasterData = data || [];
    updateBOMMasterFilterOptions();
    populateBOMDetailMasterBOMDropdown();
  } catch (e) {
    console.error('[BOM Master] load error:', e);
    const tbody = document.getElementById('bomMasterTableBody');
    if (tbody) tbody.innerHTML = `<tr><td colspan="13" class="text-center text-muted">Gagal memuat Master BOM: ${escapeHtml(e.message)}</td></tr>`;
    showMessage(`Gagal memuat Master BOM: ${e.message}`, 'error');
  }
}

async function loadBOMDetail() {
  try {
    const { data, error } = await sb.from('master_bom_detail')
      .select('*').order('bom_id', { ascending: true });
    if (error) throw error;
    bomDetailData = data || [];
    renderBOMDetailTable(bomDetailData);
  } catch (e) {
    console.error('[BOM Detail] load error:', e);
    const tbody = document.getElementById('bomDetailTableBody');
    if (tbody) tbody.innerHTML = `<tr><td colspan="12" class="text-center text-muted">Gagal memuat Detail BOM: ${escapeHtml(e.message)}</td></tr>`;
    showMessage(`Gagal memuat Detail BOM: ${e.message}`, 'error');
  }
}

function renderBOMMasterTable(data) {
  const tbody = document.getElementById('bomMasterTableBody');
  if (!tbody) return;
  if (!data || data.length === 0) {
    tbody.innerHTML = '<tr><td colspan="13" class="text-center text-muted">Belum ada data Master BOM</td></tr>';
    return;
  }

  const manufacturer = document.getElementById('bomMasterFilterManufacturer')?.value || '';
  const product = document.getElementById('bomMasterFilterProduct')?.value || '';
  const model = document.getElementById('bomMasterFilterModel')?.value || '';
  const filteredData = data.filter(bom =>
    (!manufacturer || bom.manufacturer_name === manufacturer) &&
    (!product || bom.product_name === product) &&
    (!model || bom.model === model)
  );
  if (filteredData.length === 0) {
    tbody.innerHTML = '<tr><td colspan="13" class="text-center text-muted">Tidak ada Master BOM sesuai filter</td></tr>';
    return;
  }

  tbody.innerHTML = filteredData.map(bom => {
    const index = data.indexOf(bom);
    return `
    <tr data-bom-index="${index}" onclick="selectMasterBOMRow(${index})">
      <td><strong>${escapeHtml(bom.bom_id || '')}</strong></td>
      <td>${escapeHtml(bom.manufacturer_name || '')}</td>
      <td>${escapeHtml(bom.product_name || '')}</td>
      <td>${escapeHtml(bom.model || '')}</td>
      <td>${escapeHtml(bom.category || '')}</td>
      <td><strong>${escapeHtml(bom.parent_item_code || '')}</strong></td>
      <td>${escapeHtml(bom.parent_item_name || '')}</td>
      <td>${escapeHtml(bom.revision || '')}</td>
      <td><span class="badge-status">${escapeHtml(bom.status || '')}</span></td>
      <td>${escapeHtml(bom.created_by || '')}</td>
      <td>${formatDate(bom.created_date)}</td>
      <td>${formatDate(bom.updated_date)}</td>
      <td class="text-center">
        <button type="button" class="btn-edit" onclick="event.stopPropagation(); editMasterBOM(${index})"><i class="fas fa-edit"></i> Edit</button>
        <button type="button" class="btn-danger" onclick="event.stopPropagation(); deleteMasterBOM(${index})"><i class="fas fa-trash"></i></button>
      </td>
    </tr>
  `;
  }).join('');
}

function updateBOMMasterFilterOptions() {
  const manufacturerSelect = document.getElementById('bomMasterFilterManufacturer');
  const productSelect = document.getElementById('bomMasterFilterProduct');
  const modelSelect = document.getElementById('bomMasterFilterModel');
  if (!manufacturerSelect || !productSelect || !modelSelect) return;

  const previousManufacturer = manufacturerSelect.value;
  const previousProduct = productSelect.value;
  const previousModel = modelSelect.value;
  const manufacturers = [...new Set(bomMasterData.map(bom => bom.manufacturer_name).filter(Boolean))].sort();
  setBOMMasterFilterOptions(manufacturerSelect, 'Semua Manufacturer', manufacturers, previousManufacturer);

  const products = [...new Set(bomMasterData
    .filter(bom => !manufacturerSelect.value || bom.manufacturer_name === manufacturerSelect.value)
    .map(bom => bom.product_name)
    .filter(Boolean))].sort();
  setBOMMasterFilterOptions(productSelect, 'Semua Product', products, previousProduct);

  const models = [...new Set(bomMasterData
    .filter(bom =>
      (!manufacturerSelect.value || bom.manufacturer_name === manufacturerSelect.value) &&
      (!productSelect.value || bom.product_name === productSelect.value)
    )
    .map(bom => bom.model)
    .filter(Boolean))].sort();
  setBOMMasterFilterOptions(modelSelect, 'Semua Model', models, previousModel);

  renderBOMMasterTable(bomMasterData);
}

function setBOMMasterFilterOptions(select, placeholder, values, previousValue) {
  select.innerHTML = '';
  const placeholderOption = document.createElement('option');
  placeholderOption.value = '';
  placeholderOption.text = placeholder;
  select.appendChild(placeholderOption);

  values.forEach(value => {
    const option = document.createElement('option');
    option.value = value;
    option.text = value;
    select.appendChild(option);
  });

  select.value = values.includes(previousValue) ? previousValue : '';
}

function renderBOMDetailTable(data) {
  const tbody = document.getElementById('bomDetailTableBody');
  if (!tbody) return;
  if (!data || data.length === 0) {
    tbody.innerHTML = '<tr><td colspan="12" class="text-center text-muted">Belum ada komponen ditambahkan</td></tr>';
    return;
  }

  tbody.innerHTML = data.map((detail, index) => `
    <tr>
      <td>${escapeHtml(detail.bom_detail_id || '')}</td>
      <td>${escapeHtml(detail.bom_id || '')}</td>
      <td>${escapeHtml(detail.parent_item_code || '')}</td>
      <td>${escapeHtml(detail.parent_item_name || '')}</td>
      <td><span class="badge-status">${escapeHtml(/^\d+$/.test(String(detail.bom_level)) ? `Level ${detail.bom_level}` : detail.bom_level || '')}</span></td>
      <td><strong>${escapeHtml(detail.component_item_code || '')}</strong></td>
      <td>${escapeHtml(detail.component_item_name || '')}</td>
      <td>${escapeHtml(detail.qty ?? '')}</td>
      <td>${escapeHtml(detail.unit || '')}</td>
      <td><span class="badge-status">${escapeHtml(detail.status || '')}</span></td>
      <td>${escapeHtml(detail.created_by || '')}</td>
      <td class="text-center">
        <button type="button" class="btn-edit" onclick="editBOMDetail(${index})"><i class="fas fa-edit"></i> Edit</button>
        <button type="button" class="btn-danger" onclick="deleteBOMDetail(${index})"><i class="fas fa-trash"></i></button>
      </td>
    </tr>
  `).join('');
}

function filterBOMProductDropdown() {
  const manufacturerName = document.getElementById('bomManufacturerName')?.value || '';
  const productSelect = document.getElementById('bomProductName');
  const modelSelect = document.getElementById('bomModel');
  if (!productSelect) return;

  const previousProduct = productSelect.value;
  productSelect.innerHTML = '<option value="">-- Pilih Product --</option>';
  if (modelSelect) modelSelect.innerHTML = '<option value="">-- Pilih Model --</option>';

  const manufacturer = manufacturerData.find(m => m.manufacturer_name === manufacturerName);
  const products = productData.filter(p =>
    !manufacturerName || !manufacturer ||
    String(p.manufacturer_id || '') === String(manufacturer.manufacturer_id)
  );
  const names = [...new Set(products.map(p => p.product_name).filter(Boolean))].sort();
  names.forEach(name => {
    const option = document.createElement('option');
    option.value = name;
    option.text = name;
    productSelect.appendChild(option);
  });
  if (names.includes(previousProduct)) productSelect.value = previousProduct;
}

function filterBOMModelDropdown() {
  const productName = document.getElementById('bomProductName')?.value || '';
  const modelSelect = document.getElementById('bomModel');
  if (!modelSelect) return;

  const models = [...new Set(productData
    .filter(p => !productName || p.product_name === productName)
    .map(p => p.model)
    .filter(Boolean))].sort();
  modelSelect.innerHTML = '<option value="">-- Pilih Model --</option>';
  models.forEach(model => {
    const option = document.createElement('option');
    option.value = model;
    option.text = model;
    modelSelect.appendChild(option);
  });
}

function populateBOMCategoryDropdown() {
  const select = document.getElementById('bomCategory');
  if (!select) return;
  const previous = select.value;
  const categories = itemCategories;
  select.innerHTML = '<option value="">-- Pilih Category --</option>';
  categories.forEach(category => {
    const option = document.createElement('option');
    option.value = category;
    option.text = category;
    select.appendChild(option);
  });
  if (categories.includes(previous)) select.value = previous;
}

function populateBOMDetailMasterBOMDropdown() {
  const select = document.getElementById('bomDetailBomId');
  if (!select) return;
  const previous = select.value;
  select.innerHTML = '<option value="">-- Pilih Master BOM --</option>';
  bomMasterData.forEach(bom => {
    if (!bom.bom_id) return;
    const option = document.createElement('option');
    option.value = bom.bom_id;
    option.text = `${bom.bom_id} - ${bom.parent_item_code || ''} (${bom.parent_item_name || bom.product_name || ''})`;
    select.appendChild(option);
  });
  if (bomMasterData.some(bom => String(bom.bom_id) === String(previous))) select.value = previous;
}

function populateBOMDetailComponentPartDropdown() {
  const select = document.getElementById('bomDetailComponentCode');
  if (!select) return;
  const previous = select.value;
  const normalize = value => String(value || '').trim().toUpperCase();
  const bomId = document.getElementById('bomDetailBomId')?.value || '';
  const bom = bomMasterData.find(row => String(row.bom_id) === String(bomId));
  const parentCode = bom?.parent_item_code || '';
  const parentItem = itemData.find(item => normalize(item.item_code) === normalize(parentCode));
  const itemManufacturer = normalize(parentItem?.manufacturer_name);
  const itemProduct = normalize(parentItem?.product_name);
  const parentManufacturer = itemManufacturer && itemManufacturer !== '-'
    ? itemManufacturer
    : normalize(bom?.manufacturer_name);
  const parentProduct = itemProduct && itemProduct !== '-'
    ? itemProduct
    : normalize(bom?.product_name);
  const hasParentContext = parentManufacturer && parentProduct &&
    parentManufacturer !== '-' && parentProduct !== '-';
  const parts = hasParentContext
    ? itemData.filter(item =>
      normalize(item.category) === 'PART' &&
      normalize(item.manufacturer_name) === parentManufacturer &&
      normalize(item.product_name) === parentProduct
    )
    : [];

  let placeholder = '-- Pilih Komponen (PART) --';
  if (!bomId) placeholder = 'Pilih Master BOM terlebih dahulu';
  else if (!hasParentContext) placeholder = 'Data Manufacturer/Product Master BOM belum lengkap';
  else if (parts.length === 0) placeholder = 'Tidak ada PART untuk item parent ini';
  else if (!parentItem) placeholder = '-- Pilih Komponen (filter dari Master BOM) --';

  select.innerHTML = '';
  const placeholderOption = document.createElement('option');
  placeholderOption.value = '';
  placeholderOption.text = placeholder;
  select.appendChild(placeholderOption);
  parts.forEach(item => {
    if (!item.item_code) return;
    const option = document.createElement('option');
    option.value = item.item_code;
    option.text = `${item.item_code} - ${item.item_name || ''}`;
    select.appendChild(option);
  });
  if (parts.some(item => String(item.item_code) === String(previous))) {
    select.value = previous;
  } else {
    select.value = '';
  }
  autoFillBOMDetailComponent();
}

function autoFillBOMDetailParent() {
  const bomId = document.getElementById('bomDetailBomId')?.value || '';
  const bom = bomMasterData.find(item => String(item.bom_id) === String(bomId));
  const code = document.getElementById('bomDetailParentCode');
  const name = document.getElementById('bomDetailParentName');
  if (code) code.value = bom?.parent_item_code || '';
  if (name) name.value = bom?.parent_item_name || '';
  populateBOMDetailComponentPartDropdown();
}

function autoFillBOMDetailComponent() {
  const itemCode = document.getElementById('bomDetailComponentCode')?.value || '';
  const item = itemData.find(row => String(row.item_code) === String(itemCode));
  const name = document.getElementById('bomDetailComponentName');
  const unit = document.getElementById('bomDetailUnit');
  if (name) name.value = item?.item_name || '';
  if (unit) unit.value = item?.unit || '';
}

function selectMasterBOMRow(index) {
  const bom = bomMasterData[index];
  if (!bom) return;
  switchSubBOM('subDetailBOM', document.getElementById('btnSubDetailBOM'));
  const select = document.getElementById('bomDetailBomId');
  if (select) {
    select.value = bom.bom_id || '';
    autoFillBOMDetailParent();
  }
}

async function loadCustomers() {
  const tbody = document.getElementById("custTableBody");
  try {
    const { data, error } = await sb.from('master_customer')
      .select('*').order('customer_id', { ascending: true });
    if (error) throw error;

    customerData = data || [];
    if (!tbody) return;
    if (customerData.length === 0) {
      tbody.innerHTML = `<tr><td colspan="13" class="text-center text-muted">Belum ada data</td></tr>`;
      return;
    }

    tbody.innerHTML = customerData.map(c => `
      <tr>
        <td>${escapeHtml(c.customer_id)}</td>
        <td>${escapeHtml(c.customer_name)}</td>
        <td>${escapeHtml(c.city || '-')}</td>
        <td>${escapeHtml(c.province || '-')}</td>
        <td>${escapeHtml(c.phone || '-')}</td>
        <td>${escapeHtml(c.email || '-')}</td>
        <td>${escapeHtml(c.pic || '-')}</td>
        <td>${escapeHtml(c.address || '-')}</td>
        <td>${escapeHtml(c.status || 'ACTIVE')}</td>
        <td>${escapeHtml(c.created_by || '-')}</td>
        <td>${formatDate(c.created_date)}</td>
        <td>${formatDate(c.updated_date)}</td>
        <td>-</td>
      </tr>
    `).join('');
  } catch (e) {
    console.error('[Customer] load error:', e);
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="13" class="text-center text-muted">Gagal memuat data: ${escapeHtml(e.message)}</td></tr>`;
    }
    throw e;
  }
}

async function generateNextCustomerId() {
  const { data, error } = await sb.from('master_customer').select('customer_id');
  if (error) throw error;

  const existingIds = (data || []).map(row => String(row.customer_id || ''));
  const customerIds = existingIds
    .map(id => id.match(/^CUST-(\d+)$/i))
    .filter(Boolean);
  const highestId = customerIds.reduce((highest, match) => {
    return Math.max(highest, Number(match[1]));
  }, 0);
  const padding = Math.max(3, ...customerIds.map(match => match[1].length));

  return `CUST-${String(highestId + 1).padStart(padding, '0')}`;
}

async function handleSaveCustomer(event) {
  if (event) event.preventDefault();

  const id = document.getElementById('custId').value.trim();
  const customerName = document.getElementById('custName').value.trim();
  if (!customerName) {
    showMessage('Nama Customer wajib diisi!', 'error');
    return;
  }

  const now = new Date().toISOString();
  const payload = {
    customer_name: customerName,
    address: document.getElementById('custAddress').value.trim(),
    city: document.getElementById('custCity').value.trim(),
    province: document.getElementById('custProvince').value.trim(),
    phone: document.getElementById('custPhone').value.trim(),
    email: document.getElementById('custEmail').value.trim(),
    pic: document.getElementById('custPic').value.trim(),
    status: document.getElementById('custStatus').value,
    updated_date: now
  };

  showLoading();
  try {
    let successMessage;
    if (id) {
      const { error } = await sb.from('master_customer')
        .update(payload).eq('customer_id', id);
      if (error) throw error;
      successMessage = 'Customer berhasil diperbarui!';
    } else {
      payload.created_by = document.getElementById('custCreatedBy').value.trim() || 'ADMIN';
      payload.created_date = now;

      let saved = false;
      for (let attempt = 0; attempt < 3; attempt++) {
        payload.customer_id = await generateNextCustomerId();
        const { error } = await sb.from('master_customer').insert(payload);
        if (!error) {
          saved = true;
          break;
        }

        const isDuplicateId = error.code === '23505' &&
          (error.constraint === 'master_customer_pkey' ||
            String(error.message || '').includes('master_customer_pkey'));
        if (!isDuplicateId) throw error;
      }
      if (!saved) {
        throw new Error('ID Customer masih bentrok setelah beberapa kali mencoba. Muat ulang data lalu coba lagi.');
      }
      successMessage = 'Customer berhasil disimpan!';
    }

    document.getElementById('formCustomer').reset();
    document.getElementById('custId').value = '';
    document.getElementById('custCreatedBy').value = 'ADMIN';
    document.getElementById('custStatus').value = 'ACTIVE';
    try {
      await loadCustomers();
      showMessage(successMessage);
    } catch (e) {
      showMessage(`${successMessage} Namun daftar Customer gagal diperbarui: ${e.message}`, 'error');
    }
  } catch (e) {
    console.error('[Customer] save error:', e);
    showMessage(`Gagal menyimpan Customer: ${e.message}`, 'error');
  } finally {
    hideLoading();
  }
}

function populateBOMManufacturerDropdown() {
  const sel = document.getElementById('bomManufacturerName');
  if (!sel) return;
  sel.innerHTML = '<option value="">-- Pilih Manufacturer --</option>';
  manufacturerData.forEach(m => {
    const opt = document.createElement('option');
    opt.value = m.manufacturer_name || '';
    opt.text = m.manufacturer_name || '';
    sel.appendChild(opt);
  });
  filterBOMProductDropdown();
}

async function loadAllMasterData() {
  showLoading();
  try {
    await Promise.all([
      loadManufacturers(),
      loadProducts(),
      loadCategories(),
      loadItems(),
      loadBOMMaster(),
      loadBOMDetail(),
      loadCustomers()
    ]);
    populateProductManufacturerDropdown();
    populateProductDropdown();
    populateItemProductDropdown();
    populateCategoryProductDropdown();
    populateCategoryDropdownsInItem();
    populateBOMManufacturerDropdown();
    populateBOMCategoryDropdown();
    populateBOMDetailMasterBOMDropdown();
    populateBOMDetailComponentPartDropdown();
    populateItemTableFilters();
    refreshDashboard();
  } catch (e) {
    console.error(e);
  } finally { hideLoading(); }
}

window.addEventListener('load', async () => {
  loadCountryDropdown();
  await loadAllMasterData();
});
