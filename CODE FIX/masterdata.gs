// ================================================================
// KONFIGURASI SPREADSHEET & SHEET
// ================================================================

const SPREADSHEET_ID = "1AlGAohs3BN_2zH-U_Gi4seBDaLspA0uDzsQazIlXxkI";
const ss = SpreadsheetApp.openById(SPREADSHEET_ID);

const SHEET = {
  MANUFACTURER : "MASTER_MANUFACTURER",
  PRODUCT      : "MASTER_PRODUCT",
  CATEGORY     : "CATEGORY",
  ITEM         : "MASTER_ITEM",
  CUSTOMER     : "MASTER_CUSTOMER",
  BOM_MASTER   : "MASTER_BOM",
  BOM_DETAIL   : "MASTER_BOM_DETAIL"
};

// ================================================================
// HELPER UTILITIES
// ================================================================

function json(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

function getSheet(name) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  return sheet;
}

function now() {
  return Utilities.formatDate(
    new Date(),
    Session.getScriptTimeZone(),
    "yyyy-MM-dd HH:mm:ss"
  );
}

function getHeaders(sheet) {
  if (sheet.getLastColumn() === 0) return [];
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  return headers.map(h => String(h).trim());
}

function sheetToObjects(sheet) {
  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];
  
  const headers = values[0].map(h => String(h).trim());
  let data = [];
  
  for (let i = 1; i < values.length; i++) {
    // ABORT PHANTOM ROWS: Skip baris jika kolom pertama kosong (menghindari looping data kosong)
    if (String(values[i][0]).trim() === "") continue;

    let obj = {};
    headers.forEach((h, index) => {
      let val = values[i][index];
      if (val instanceof Date) {
        val = Utilities.formatDate(val, Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm:ss");
      }
      obj[h] = val;
    });
    data.push(obj);
  }
  return data;
}

function findRow(sheet, idColumn, id) {
  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return -1;
  const headers = values[0].map(h => String(h).trim());
  const index = headers.indexOf(String(idColumn).trim());
  if (index === -1) return -1;
  
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][index]).trim() === String(id).trim()) {
      return i + 1;
    }
  }
  return -1;
}

function saveRecord(sheetName, idColumn, id, data) {
  const sheet = getSheet(sheetName);
  const headers = getHeaders(sheet);
  let row = findRow(sheet, idColumn, id);
  let record = [];
  
  headers.forEach((h, index) => {
    const headerName = String(h).trim();
    
    if (headerName === "CREATED_DATE") {
      if (row === -1) {
        record.push(now());
      } else {
        const val = sheet.getRange(row, index + 1).getValue();
        record.push(val || now());
      }
      return;
    }
    
    if (headerName === "UPDATED_DATE") {
      record.push(now());
      return;
    }
    
    record.push(data[headerName] !== undefined ? data[headerName] : "");
  });

  if (row === -1) {
    sheet.appendRow(record);
  } else {
    sheet.getRange(row, 1, 1, record.length).setValues([record]);
  }
  return true;
}

function deleteRecord(sheetName, idColumn, id) {
  const sheet = getSheet(sheetName);
  const row = findRow(sheet, idColumn, id);
  if (row === -1) return false;
  sheet.deleteRow(row);
  return true;
}

function getData(sheetName) {
  const sheet = getSheet(sheetName);
  return sheetToObjects(sheet);
}

function parseRequestParams(e) {
  let params = {};
  if (e && e.parameter) Object.assign(params, e.parameter);
  if (e && e.postData && e.postData.contents) {
    try {
      const jsonBody = JSON.parse(e.postData.contents);
      Object.assign(params, jsonBody);
    } catch (err) {}
  }
  return params;
}

function generateNextID(sheetName, prefix) {
  const sheet = getSheet(sheetName);
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return prefix + "-0001";
  
  const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues().flat().filter(String);
  if (ids.length === 0) return prefix + "-0001";

  let maxNumber = 0;
  ids.forEach(idStr => {
    const num = parseInt(String(idStr).replace(/[^0-9]/g, ""), 10);
    if (!isNaN(num) && num > maxNumber) maxNumber = num;
  });

  return prefix + "-" + String(maxNumber + 1).padStart(4, "0");
}

// ================================================================
// ROUTER UTAMA
// ================================================================

function handleRequest(e) {
  try {
    if (!e) e = { parameter: {} };
    const params = parseRequestParams(e);
    const action = (params.action || "").trim();

    switch (action) {
      // BATCH FETCH ALL MASTER DATA (OPTIMASI)
      case "getAllMasterData":
        return json({
          success: true,
          data: {
            manufacturers: getManufacturers(),
            products: getProducts(),
            categories: getCategories(),
            items: getItems(),
            bomMaster: getBOMMaster(),
            bomDetail: getBOMDetail()
          }
        });

      // MANUFACTURER
      case "getManufacturers":
        return json({ success: true, data: getManufacturers() });
      case "saveManufacturer":
        return json(saveManufacturer(params));
      case "deleteManufacturer":
        return json(deleteManufacturer(params));

      // PRODUCT
      case "getProducts":
        return json({ success: true, data: getProducts() });
      case "saveProduct":
        return json(saveProduct(params));
      case "deleteProduct":
        return json(deleteProduct(params));

      // CATEGORY
      case "getCategories":
        return json({ success: true, data: getCategories() });
      case "saveCategory":
        return json(saveCategory(params));
      case "deleteCategory":
        return json(deleteCategory(params));

      // ITEM
      case "getItems":
        return json({ success: true, data: getItems() });
      case "saveItem":
        return json(saveItem(params));
      case "deleteItem":
        return json(deleteItem(params));

      // BOM MASTER
      case "getBOMMaster":
        return json({ success: true, data: getBOMMaster() });
      case "saveBOMMaster":
        return json(saveBOMMaster(params));
      case "deleteBOMMaster":
        return json(deleteBOMMaster(params));

      // BOM DETAIL
      case "getBOMDetail":
        return json({ success: true, data: getBOMDetail() });
      case "saveBOMDetail":
        return json(saveBOMDetail(params));
      case "deleteBOMDetail":
        return json(deleteBOMDetail(params));

      default:
        return json({ success: true, message: "API Active" });
    }
  } catch (err) {
    return json({ success: false, error: err.toString() });
  }
}

function doGet(e) { return handleRequest(e); }
function doPost(e) { return handleRequest(e); }

// ================================================================
// LOGIKA BISNIS CRUD
// ================================================================

// 1. MANUFACTURER
function getManufacturers() { return getData(SHEET.MANUFACTURER); }
function saveManufacturer(p) {
  const sheet = getSheet(SHEET.MANUFACTURER);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(["MANUFACTURER_ID", "MANUFACTURER_NAME", "COUNTRY_TYPE", "COUNTRY", "STATUS", "CREATED_BY", "CREATED_DATE", "UPDATED_DATE"]);
  }
  const id = p.id || generateNextID(SHEET.MANUFACTURER, "MNF");
  saveRecord(SHEET.MANUFACTURER, "MANUFACTURER_ID", id, {
    MANUFACTURER_ID: id,
    MANUFACTURER_NAME: p.MANUFACTURER_NAME || "",
    COUNTRY_TYPE: p.COUNTRY_TYPE || "",
    COUNTRY: p.COUNTRY || "",
    STATUS: p.STATUS || "Aktif",
    CREATED_BY: p.CREATED_BY || "ADMIN"
  });
  return { success: true, message: "Manufacturer tersimpan" };
}
function deleteManufacturer(p) { return { success: deleteRecord(SHEET.MANUFACTURER, "MANUFACTURER_ID", p.id) }; }

// 2. PRODUCT
function getProducts() { return getData(SHEET.PRODUCT); }
function saveProduct(p) {
  const sheet = getSheet(SHEET.PRODUCT);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(["PRODUCT_ID", "MANUFACTURER_ID", "PRODUCT_NAME", "MODEL", "STATUS", "CREATED_BY", "CREATED_DATE", "UPDATED_DATE"]);
  }
  const id = p.id || generateNextID(SHEET.PRODUCT, "PRD");
  saveRecord(SHEET.PRODUCT, "PRODUCT_ID", id, {
    PRODUCT_ID: id,
    MANUFACTURER_ID: p.MANUFACTURER_ID || "",
    PRODUCT_NAME: p.PRODUCT_NAME || "",
    MODEL: p.MODEL || "",
    STATUS: p.STATUS || "Aktif",
    CREATED_BY: p.CREATED_BY || "ADMIN"
  });
  return { success: true, message: "Product tersimpan" };
}
function deleteProduct(p) { return { success: deleteRecord(SHEET.PRODUCT, "PRODUCT_ID", p.id) }; }

// 3. CATEGORY
function getCategories() { return getData(SHEET.CATEGORY); }
function saveCategory(p) {
  const sheet = getSheet(SHEET.CATEGORY);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(["CATEGORY_ID", "MANUFACTURER_NAME", "PRODUCT_NAME", "MODEL", "CATEGORY", "LIST_CATEGORY", "DESCRIPTION", "STATUS", "CREATED_BY", "CREATED_DATE", "UPDATED_DATE"]);
  }
  const id = p.id || generateNextID(SHEET.CATEGORY, "CAT");
  saveRecord(SHEET.CATEGORY, "CATEGORY_ID", id, {
    CATEGORY_ID: id,
    MANUFACTURER_NAME: p.MANUFACTURER_NAME || "-",
    PRODUCT_NAME: p.PRODUCT_NAME || "-",
    MODEL: p.MODEL || "-",
    CATEGORY: p.CATEGORY || "",
    LIST_CATEGORY: p.LIST_CATEGORY || "-",
    DESCRIPTION: p.DESCRIPTION || "",
    STATUS: p.STATUS || "Aktif",
    CREATED_BY: p.CREATED_BY || "ADMIN"
  });
  return { success: true, message: "Category tersimpan" };
}
function deleteCategory(p) { return { success: deleteRecord(SHEET.CATEGORY, "CATEGORY_ID", p.id) }; }

// 4. MASTER ITEM
function getItems() { return getData(SHEET.ITEM); }
function saveItem(p) {
  const sheet = getSheet(SHEET.ITEM);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(["ITEM_ID", "MANUFACTURER_NAME", "PRODUCT_NAME", "CATEGORY", "LIST_CATEGORY", "ITEM_CODE", "ITEM_NAME", "DESCRIPTION", "UNIT", "MIN_STOCK", "MAX_STOCK", "STATUS", "CREATED_BY", "CREATED_DATE", "UPDATED_DATE"]);
  }
  const id = p.id || generateNextID(SHEET.ITEM, "ITM");
  saveRecord(SHEET.ITEM, "ITEM_ID", id, {
    ITEM_ID: id,
    MANUFACTURER_NAME: p.MANUFACTURER_NAME || "-",
    PRODUCT_NAME: p.PRODUCT_NAME || "-",
    CATEGORY: p.CATEGORY || "-",
    LIST_CATEGORY: p.LIST_CATEGORY || "-",
    ITEM_CODE: p.ITEM_CODE || "",
    ITEM_NAME: p.ITEM_NAME || "",
    DESCRIPTION: p.DESCRIPTION || "",
    UNIT: p.UNIT || "",
    MIN_STOCK: p.MIN_STOCK || 0,
    MAX_STOCK: p.MAX_STOCK || 0,
    STATUS: p.STATUS || "Aktif",
    CREATED_BY: p.CREATED_BY || "ADMIN"
  });
  return { success: true, message: "Item tersimpan" };
}
function deleteItem(p) { return { success: deleteRecord(SHEET.ITEM, "ITEM_ID", p.id) }; }

// 5. MASTER BOM
function getBOMMaster() { return getData(SHEET.BOM_MASTER); }
function saveBOMMaster(p) {
  const sheet = getSheet(SHEET.BOM_MASTER);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(["BOM_ID", "MANUFACTURER_NAME", "PRODUCT_NAME", "MODEL", "CATEGORY", "PARENT_ITEM_CODE", "PARENT_ITEM_NAME", "REVISION", "STATUS", "DESCRIPTION", "CREATED_BY", "CREATED_DATE", "UPDATED_DATE"]);
  }
  const id = p.id || generateNextID(SHEET.BOM_MASTER, "BOM");
  saveRecord(SHEET.BOM_MASTER, "BOM_ID", id, {
    BOM_ID: id,
    MANUFACTURER_NAME: p.MANUFACTURER_NAME || "-",
    PRODUCT_NAME: p.PRODUCT_NAME || "",
    MODEL: p.MODEL || "-",
    CATEGORY: p.CATEGORY || "-",
    PARENT_ITEM_CODE: p.PARENT_ITEM_CODE || "",
    PARENT_ITEM_NAME: p.PARENT_ITEM_NAME || "",
    REVISION: p.REVISION || "REV-1.0",
    STATUS: p.STATUS || "Aktif",
    DESCRIPTION: p.DESCRIPTION || "",
    CREATED_BY: p.CREATED_BY || "ADMIN"
  });
  return { success: true, message: "Master BOM tersimpan" };
}
function deleteBOMMaster(p) { return { success: deleteRecord(SHEET.BOM_MASTER, "BOM_ID", p.id) }; }

// 6. MASTER BOM DETAIL (MULTI-LEVEL COMPONENT)
function getBOMDetail() { return getData(SHEET.BOM_DETAIL); }
function saveBOMDetail(p) {
  const sheet = getSheet(SHEET.BOM_DETAIL);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(["BOM_DETAIL_ID", "BOM_ID", "PARENT_ITEM_CODE", "PARENT_ITEM_NAME", "BOM_LEVEL", "COMPONENT_ITEM_CODE", "COMPONENT_ITEM_NAME", "QTY", "UNIT", "STATUS", "CREATED_BY", "CREATED_DATE", "UPDATED_DATE"]);
  }
  const id = p.id || generateNextID(SHEET.BOM_DETAIL, "BMD");
  saveRecord(SHEET.BOM_DETAIL, "BOM_DETAIL_ID", id, {
    BOM_DETAIL_ID: id,
    BOM_ID: p.BOM_ID || "",
    PARENT_ITEM_CODE: p.PARENT_ITEM_CODE || "",
    PARENT_ITEM_NAME: p.PARENT_ITEM_NAME || "",
    BOM_LEVEL: p.BOM_LEVEL || "Level 1",
    COMPONENT_ITEM_CODE: p.COMPONENT_ITEM_CODE || "",
    COMPONENT_ITEM_NAME: p.COMPONENT_ITEM_NAME || "",
    QTY: p.QTY || 1,
    UNIT: p.UNIT || "",
    STATUS: p.STATUS || "Aktif",
    CREATED_BY: p.CREATED_BY || "ADMIN"
  });
  return { success: true, message: "Detail BOM Komponen tersimpan" };
}
function deleteBOMDetail(p) { return { success: deleteRecord(SHEET.BOM_DETAIL, "BOM_DETAIL_ID", p.id) }; }