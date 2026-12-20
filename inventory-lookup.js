// ================================================================
// NAB INVENTORY MANAGEMENT SYSTEM
// inventory-lookup.js
// MASTER DATA LOOKUP
// ================================================================

"use strict";

// ================================================================
// MASTER LOOKUP LOADER
// ================================================================

async function loadInventoryLookup() {

    await executeRequest(async () => {

        await Promise.all([

            loadManufacturer(),
            loadProduct(),
            loadMasterItem()

        ]);

        console.log(
            "MASTER LOOKUP LOADED",
            inventoryState
        );

        populateManufacturer();
        populateProduct();
        populateItem();

    });

}

// ================================================================
// RELOAD LOOKUP
// ================================================================

async function reloadLookup() {

    await loadInventoryLookup();

}

// ================================================================
// LOAD MANUFACTURER
// ================================================================

async function loadManufacturer() {

    const result = await callAPI({

        action: "getManufacturer"

    });

    if (
        result &&
        result.success &&
        Array.isArray(result.data)
    ) {

        inventoryState.manufacturer = result.data;

    } else {

        inventoryState.manufacturer = [];

    }

}

// ================================================================
// LOAD PRODUCT
// ================================================================

async function loadProduct() {

    const result = await callAPI({

        action: "getProduct"

    });

    if (
        result &&
        result.success &&
        Array.isArray(result.data)
    ) {

        inventoryState.product = result.data;

    } else {

        inventoryState.product = [];

    }

}

// ================================================================
// LOAD MASTER ITEM
// ================================================================

async function loadMasterItem() {

    const result = await callAPI({

        action: "getMasterItem"

    });

    if (
        result &&
        result.success &&
        Array.isArray(result.data)
    ) {

        inventoryState.masterItem = result.data;

    } else {

        inventoryState.masterItem = [];

    }

}

// ================================================================
// CREATE OPTION
// ================================================================

function createOption(value, text) {

    const option = document.createElement("option");

    option.value = value;
    option.textContent = text;

    return option;

}

// ================================================================
// GET MASTER ITEM
// ================================================================

function getMasterItem(itemCode) {

    if (!itemCode) return null;

    return inventoryState.masterItem.find(item =>
        String(item.ITEM_CODE || "").trim() === String(itemCode).trim()
    ) || null;

}

// ================================================================
// GET MANUFACTURER
// ================================================================

function getManufacturer(manufacturerId) {

    if (!manufacturerId) return null;

    return inventoryState.manufacturer.find(item =>
        String(item.MANUFACTURER_ID || "").trim() === String(manufacturerId).trim()
    ) || null;

}

// ================================================================
// GET PRODUCT
// ================================================================

function getProduct(productId) {

    if (!productId) return null;

    return inventoryState.product.find(item =>
        String(item.PRODUCT_ID || "").trim() === String(productId).trim()
    ) || null;

}

// ================================================================
// POPULATE MANUFACTURER
// ================================================================

function populateManufacturer() {

    const select = document.getElementById("siManufacturer");

    if (!select) return;

    select.innerHTML = "";

    select.appendChild(
        createOption("", "-- Select Manufacturer --")
    );

    inventoryState.manufacturer.forEach(item => {

        select.appendChild(

            createOption(

                item.MANUFACTURER_ID,

                `${item.MANUFACTURER_ID} - ${item.MANUFACTURER_NAME}`

            )

        );

    });

}

// ================================================================
// POPULATE PRODUCT
// ================================================================

function populateProduct() {

    const select = document.getElementById("siProduct");

    if (!select) return;

    select.innerHTML = "";

    select.appendChild(

        createOption("", "-- Select Product --")

    );

    inventoryState.product.forEach(item => {

        select.appendChild(

            createOption(

                item.PRODUCT_ID,

                `${item.PRODUCT_ID} - ${item.PRODUCT_NAME}`

            )

        );

    });

}

// ================================================================
// POPULATE MASTER ITEM
// ================================================================

function populateItem() {

    const select = document.getElementById("siItemCode");

    if (!select) return;

    select.innerHTML = "";

    select.appendChild(

        createOption("", "-- Select Item --")

    );

    inventoryState.masterItem.forEach(item => {

        const option = createOption(

            item.ITEM_CODE,

            `${item.ITEM_CODE} - ${item.ITEM_NAME}`

        );

        // Simpan hanya ITEM_CODE
        option.dataset.code = item.ITEM_CODE;

        select.appendChild(option);

    });

    // Hindari duplicate event listener
    select.onchange = fillItemDetail;

}

// ================================================================
// AUTO FILL ITEM DETAIL
// ================================================================

function fillItemDetail() {

    const select = document.getElementById("siItemCode");

    if (!select) return;

    const code = select.value;

    if (!code) {

        document.getElementById("siItemId").value = "";
        document.getElementById("siItemName").value = "";
        document.getElementById("siUnit").value = "";

        return;

    }

    const item = getMasterItem(code);

    if (!item) return;

    // Master Item
    document.getElementById("siItemId").value =
        item.ITEM_ID || "";

    document.getElementById("siItemName").value =
        item.ITEM_NAME || "";

    document.getElementById("siUnit").value =
        item.UNIT || "";

    // Otomatis mengikuti Master Database
    document.getElementById("siCategory").value =
        item.CATEGORY || "";

    document.getElementById("siManufacturer").value =
        item.MANUFACTURER_ID || "";

    document.getElementById("siProduct").value =
        item.PRODUCT_ID || "";

}

