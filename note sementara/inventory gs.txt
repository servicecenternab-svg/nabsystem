// ================================================================
// KONFIGURASI DATABASE SPREADSHEET INVENTORY
// ================================================================
const INVENTORY_SPREADSHEET_ID = "1TQFN6wjqw_PTLy9WtraxsCPZMtkgqDhrDftlO5LeKYE";
const ss = SpreadsheetApp.openById(INVENTORY_SPREADSHEET_ID);

const SHEET = {
  IN   : "INVENTORY_IN",
  OUT  : "INVENTORY_OUT",
  STOK : "TOTAL_STOK"
};

// ================================================================
// HELPER UTILITIES
// ================================================================
function json(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

function getSheet(name) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) sheet = ss.insertSheet(name);
  return sheet;
}

function now() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm:ss");
}

function sheetToObjects(sheet) {
  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];
  const headers = values[0].map(h => String(h).trim());
  let data = [];
  for (let i = 1; i < values.length; i++) {
    let obj = {};
    headers.forEach((h, index) => {
      let val = values[i][index];
      if (val instanceof Date) val = Utilities.formatDate(val, Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm:ss");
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

function generateNextID(sheetName, prefix) {
  const sheet = getSheet(sheetName);
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return prefix + "-0001";
  
  const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues().flat().filter(String);
  let maxNum = 0;
  ids.forEach(id => {
    const num = parseInt(String(id).replace(/[^0-9]/g, ""), 10);
    if (!isNaN(num) && num > maxNum) maxNum = num;
  });
  return prefix + "-" + String(maxNum + 1).padStart(4, "0");
}

// ================================================================
// LOGIKA KALKULASI RECALCULATE TOTAL_STOK
// ================================================================
function recalculateTotalStock() {
  const sheetIn = getSheet(SHEET.IN);
  const sheetOut = getSheet(SHEET.OUT);
  const sheetStock = getSheet(SHEET.STOK);

  const dataIn = sheetToObjects(sheetIn);
  const dataOut = sheetToObjects(sheetOut);

  let mapStock = {};

  // 1. Akumulasi Transaksi Masuk
  dataIn.forEach(i => {
    const code = String(i.ITEM_CODE || '').trim();
    if (!code || code === '-') return;
    
    let qtyIn = parseFloat(i.QTY_IN);
    if (isNaN(qtyIn)) qtyIn = 0;

    if (!mapStock[code]) {
      mapStock[code] = {
        ITEM_CODE: code,
        ITEM_NAME: i.ITEM_NAME || code,
        MANUFACTURER_NAME: i.MANUFACTURER_NAME || '-',
        CATEGORY: i.CATEGORY || '-',
        LIST_CATEGORY: i.LIST_CATEGORY || '-',
        UNIT: i.UNIT || 'PCS',
        TOTAL_IN: 0,
        TOTAL_OUT: 0,
        MIN_STOCK: 5
      };
    }
    mapStock[code].TOTAL_IN += qtyIn;
  });

  // 2. Akumulasi Transaksi Keluar
  dataOut.forEach(o => {
    const code = String(o.ITEM_CODE || '').trim();
    if (!code || code === '-') return;
    
    let qtyOut = parseFloat(o.QTY_OUT);
    if (isNaN(qtyOut)) qtyOut = 0;

    if (!mapStock[code]) {
      mapStock[code] = {
        ITEM_CODE: code,
        ITEM_NAME: o.ITEM_NAME || code,
        MANUFACTURER_NAME: o.MANUFACTURER_NAME || '-',
        CATEGORY: o.CATEGORY || '-',
        LIST_CATEGORY: o.LIST_CATEGORY || '-',
        UNIT: o.UNIT || 'PCS',
        TOTAL_IN: 0,
        TOTAL_OUT: 0,
        MIN_STOCK: 5
      };
    }
    mapStock[code].TOTAL_OUT += qtyOut;
  });

  // 3. Rebuild Sheet TOTAL_STOK
  sheetStock.clear();
  sheetStock.appendRow([
    "ITEM_CODE", 
    "ITEM_NAME", 
    "MANUFACTURER_NAME", 
    "CATEGORY", 
    "LIST_CATEGORY", 
    "UNIT", 
    "TOTAL_IN", 
    "TOTAL_OUT", 
    "CURRENT_STOCK", 
    "MIN_STOCK", 
    "STOCK_STATUS", 
    "LAST_UPDATED"
  ]);

  Object.keys(mapStock).forEach(code => {
    const item = mapStock[code];
    const totalIn = Number(item.TOTAL_IN) || 0;
    const totalOut = Number(item.TOTAL_OUT) || 0;
    const currentStock = totalIn - totalOut;
    
    let status = "Aman";
    if (currentStock <= 0) status = "Stok Habis";
    else if (currentStock <= item.MIN_STOCK) status = "Warning: Reorder";

    sheetStock.appendRow([
      item.ITEM_CODE,
      item.ITEM_NAME,
      item.MANUFACTURER_NAME,
      item.CATEGORY,
      item.LIST_CATEGORY,
      item.UNIT,
      totalIn,
      totalOut,
      currentStock,
      item.MIN_STOCK,
      status,
      now()
    ]);
  });
}

// ================================================================
// ROUTER & CONTROLLER (FIXED 15 KOLOM DISAMAKAN SAMA HEADERS)
// ================================================================
function handleRequest(e) {
  try {
    const params = e.parameter || {};
    let postData = {};

    if (e.postData && e.postData.contents) {
      try {
        postData = JSON.parse(e.postData.contents);
      } catch (errJson) {
        const rawParams = e.postData.contents.split("&");
        rawParams.forEach(pair => {
          const parts = pair.split("=");
          if (parts.length === 2) {
            postData[decodeURIComponent(parts[0])] = decodeURIComponent(parts[1].replace(/\+/g, " "));
          }
        });
      }
    }

    const action = params.action || postData.action;

    switch (action) {
      case "getInventoryIn":
        return json({ success: true, data: sheetToObjects(getSheet(SHEET.IN)) });

      case "getInventoryOut":
        return json({ success: true, data: sheetToObjects(getSheet(SHEET.OUT)) });

      case "getTotalStock":
        recalculateTotalStock();
        return json({ success: true, data: sheetToObjects(getSheet(SHEET.STOK)) });

      case "saveInventoryIn":
        const idIn = generateNextID(SHEET.IN, "IN");
        const sheetIn = getSheet(SHEET.IN);
        if (sheetIn.getLastRow() === 0) {
          // URUTAN 15 HEADER DIPERBAIKI SAMA PERSIS DENGAN DATABASE
          sheetIn.appendRow([
            "TRANSACTION_ID", "TRANSACTION_DATE", "MANUFACTURER_ID", "MANUFACTURER_NAME", 
            "CATEGORY", "LIST_CATEGORY", "ITEM_CODE", "ITEM_NAME", 
            "QTY_IN", "UNIT", "SOURCE_TYPE", "REFERENCE_NO", "NOTES", "CREATED_BY", "CREATED_DATE"
          ]);
        }
        sheetIn.appendRow([
          idIn, 
          now(), 
          postData.MANUFACTURER_ID || '-', 
          postData.MANUFACTURER_NAME || '-', 
          postData.CATEGORY || '-', 
          postData.LIST_CATEGORY || '-', 
          postData.ITEM_CODE, 
          postData.ITEM_NAME, 
          Number(postData.QTY_IN || 0), 
          postData.UNIT || 'PCS', 
          postData.SOURCE_TYPE, 
          postData.REFERENCE_NO, 
          postData.NOTES, 
          postData.CREATED_BY, 
          now()
        ]);
        recalculateTotalStock();
        return json({ success: true, message: "Barang Masuk tersimpan" });

      case "saveInventoryOut":
        const idOut = generateNextID(SHEET.OUT, "OUT");
        const sheetOut = getSheet(SHEET.OUT);
        if (sheetOut.getLastRow() === 0) {
          // URUTAN 15 HEADER DIPERBAIKI SAMA PERSIS DENGAN DATABASE
          sheetOut.appendRow([
            "TRANSACTION_ID", "TRANSACTION_DATE", "MANUFACTURER_ID", "MANUFACTURER_NAME", 
            "CATEGORY", "LIST_CATEGORY", "ITEM_CODE", "ITEM_NAME", 
            "QTY_OUT", "UNIT", "DESTINATION_TYPE", "REFERENCE_NO", "NOTES", "CREATED_BY", "CREATED_DATE"
          ]);
        }
        sheetOut.appendRow([
          idOut, 
          now(), 
          postData.MANUFACTURER_ID || '-', 
          postData.MANUFACTURER_NAME || '-', 
          postData.CATEGORY || '-', 
          postData.LIST_CATEGORY || '-', 
          postData.ITEM_CODE, 
          postData.ITEM_NAME, 
          Number(postData.QTY_OUT || 0), 
          postData.UNIT || 'PCS', 
          postData.DESTINATION_TYPE, 
          postData.REFERENCE_NO, 
          postData.NOTES, 
          postData.CREATED_BY, 
          now()
        ]);
        recalculateTotalStock();
        return json({ success: true, message: "Barang Keluar tersimpan" });

      case "deleteInventoryIn":
        const rowIn = findRow(getSheet(SHEET.IN), "TRANSACTION_ID", postData.id);
        if (rowIn !== -1) {
          getSheet(SHEET.IN).deleteRow(rowIn);
          recalculateTotalStock();
          return json({ success: true, message: "Transaksi Masuk berhasil dihapus" });
        }
        return json({ success: false, message: "Data tidak ditemukan" });

      case "deleteInventoryOut":
        const rowOut = findRow(getSheet(SHEET.OUT), "TRANSACTION_ID", postData.id);
        if (rowOut !== -1) {
          getSheet(SHEET.OUT).deleteRow(rowOut);
          recalculateTotalStock();
          return json({ success: true, message: "Transaksi Keluar berhasil dihapus" });
        }
        return json({ success: false, message: "Data tidak ditemukan" });

      default:
        return json({ success: true, message: "Inventory API Online" });
    }
  } catch (err) {
    return json({ success: false, error: err.toString() });
  }
}

function doGet(e) { return handleRequest(e); }
function doPost(e) { return handleRequest(e); }