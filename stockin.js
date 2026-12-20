// ================================================================
// STOCK IN MODULE
// NAB INVENTORY SYSTEM
// ================================================================


let stockInData = [];


// ================================================================
// LOAD STOCK IN DATA
// ================================================================

async function loadStockIn(){

    await executeRequest(async()=>{


        const result =
        await callAPI({
            action:"getStockIn"
        });



        const tbody =
        document.getElementById("siTableBody");



        if(
            !result.success ||
            !result.data ||
            result.data.length===0
        ){

            stockInData=[];

            tbody.innerHTML=
            `
            <tr>
                <td colspan="21"
                class="text-center text-muted">
                Belum ada data
                </td>
            </tr>
            `;

            refreshDashboard();
            return;
        }



        stockInData=result.data;



        let html="";



        result.data.forEach(row=>{


            html+=
            `
            <tr>

            <td>${row.STOCKIN_ID||""}</td>

            <td>${row.TRANSACTION_TYPE||""}</td>

            <td>
            ${formatDate(row.TRANSACTION_DATE)}
            </td>


            <td>${row.CATEGORY||""}</td>


            <td>${row.MANUFACTURER_ID||""}</td>


            <td>${row.PRODUCT_ID||""}</td>


            <td>${row.ITEM_ID||""}</td>


            <td>${row.ITEM_CODE||""}</td>


            <td>${row.ITEM_NAME||""}</td>


            <td>${row.UNIT||""}</td>


            <td>${row.QTY_IN||0}</td>


            <td>
            ${row.UNIT_COST||0}
            </td>


            <td>
            ${row.TOTAL_COST||0}
            </td>


            <td>
            ${row.PO_NUMBER||""}
            </td>


            <td>
            ${row.LOT_NUMBER||""}
            </td>


            <td>
            ${formatDate(row.EXPIRED_DATE)}
            </td>


            <td>
            ${row.REMARK||""}
            </td>


            <td>
            ${row.CREATED_BY||""}
            </td>


            <td>
            ${formatDate(row.CREATED_DATE)}
            </td>


            <td>
            ${formatDate(row.UPDATED_DATE)}
            </td>


            <td>

            <button
            class="btn-success"
            onclick="editStockIn('${row.STOCKIN_ID}')">
            <i class="fas fa-edit"></i>
            </button>


            <button
            class="btn-danger"
            onclick="deleteStockIn('${row.STOCKIN_ID}')">
            <i class="fas fa-trash"></i>
            </button>


            </td>


            </tr>
            `;


        });



        tbody.innerHTML=html;


        refreshDashboard();



    });

}



// ================================================================
// HITUNG TOTAL COST
// ================================================================

function hitungTotalCost(){


    const qty =
    Number(
        document.getElementById("siQtyIn").value
    ) || 0;



    const cost =
    Number(
        document.getElementById("siUnitCost").value
    ) || 0;



    document.getElementById("siTotalCost")
    .value =
    (qty * cost).toFixed(2);


}



// ================================================================
// SAVE STOCK IN
// ================================================================


async function saveStockIn(){



const payload={


id:
document.getElementById("siId").value,


transactionType:
document.getElementById("siTransactionType").value,


transactionDate:
document.getElementById("siTransactionDate").value,


category:
document.getElementById("siCategory").value,


manufacturer:
document.getElementById("siManufacturer").value,


product:
document.getElementById("siProduct").value,


itemId:
document.getElementById("siItemId").value,


itemCode:
document.getElementById("siItemCode").value
.toUpperCase(),


itemName:
document.getElementById("siItemName").value
.toUpperCase(),


unit:
document.getElementById("siUnit").value
.toUpperCase(),


qtyIn:
document.getElementById("siQtyIn").value,


unitCost:
document.getElementById("siUnitCost").value,


totalCost:
document.getElementById("siTotalCost").value,


poNumber:
document.getElementById("siPoNumber").value
.toUpperCase(),


lotNumber:
document.getElementById("siLotNumber").value
.toUpperCase(),


expiredDate:
document.getElementById("siExpiredDate").value,


remark:
document.getElementById("siRemark").value,


createdBy:
document.getElementById("siCreatedBy").value



};





if(
!payload.itemCode ||
!payload.itemName ||
!payload.qtyIn
){

showMessage(
"ITEM_CODE, ITEM_NAME dan QTY_IN wajib diisi",
"error"
);

return;

}





await executeRequest(async()=>{


const result =
await callAPI(
{
action:"saveStockIn"
},
payload
);



if(result.success){


showMessage(
"Stock In berhasil disimpan"
);



resetStockInForm();


loadStockIn();



}
else{


showMessage(
result.error ||
"Gagal menyimpan Stock In",
"error"
);


}



});

}

// ================================================================
// EDIT STOCK IN
// ================================================================

function editStockIn(id){


    const item =
    stockInData.find(
        x => x.STOCKIN_ID === id
    );


    if(!item){

        showMessage(
            "Data Stock In tidak ditemukan",
            "error"
        );

        return;
    }



    document.getElementById("siId").value =
    item.STOCKIN_ID || "";



    document.getElementById("siTransactionType").value =
    item.TRANSACTION_TYPE || "PURCHASE";



    document.getElementById("siTransactionDate").value =
    normalizeDateInput(
        item.TRANSACTION_DATE
    );



    document.getElementById("siCategory").value =
    item.CATEGORY || "RAW MATERIAL";



    document.getElementById("siManufacturer").value =
    item.MANUFACTURER_ID || "";



    document.getElementById("siProduct").value =
    item.PRODUCT_ID || "";



    document.getElementById("siItemId").value =
    item.ITEM_ID || "";



    document.getElementById("siItemCode").value =
    item.ITEM_CODE || "";



    document.getElementById("siItemName").value =
    item.ITEM_NAME || "";



    document.getElementById("siUnit").value =
    item.UNIT || "";



    document.getElementById("siQtyIn").value =
    item.QTY_IN || "";



    document.getElementById("siUnitCost").value =
    item.UNIT_COST || "";



    document.getElementById("siTotalCost").value =
    item.TOTAL_COST || "";



    document.getElementById("siPoNumber").value =
    item.PO_NUMBER || "";



    document.getElementById("siLotNumber").value =
    item.LOT_NUMBER || "";



    document.getElementById("siExpiredDate").value =
    normalizeDateInput(
        item.EXPIRED_DATE
    );



    document.getElementById("siRemark").value =
    item.REMARK || "";



    document.getElementById("siCreatedBy").value =
    item.CREATED_BY || "SYSTEM";



    document.getElementById("siCreatedDate").value =
    formatDate(
        item.CREATED_DATE
    );



    document.getElementById("siUpdatedDate").value =
    formatDate(
        item.UPDATED_DATE
    );



    switchTab("tabStockIn");



}



// ================================================================
// DELETE STOCK IN
// ================================================================

async function deleteStockIn(id){



    if(
        !confirm(
        "Hapus Stock In : "+id+" ?"
        )
    ){

        return;

    }



    await executeRequest(async()=>{


        const result =
        await callAPI(
        {
            action:"deleteStockIn"
        },
        {
            id:id
        });



        if(result.success){


            showMessage(
            "Stock In berhasil dihapus"
            );



            loadStockIn();


            resetStockInForm();


        }
        else{


            showMessage(
            result.error ||
            "Gagal menghapus Stock In",
            "error"
            );


        }



    });



}



// ================================================================
// RESET FORM STOCK IN
// ================================================================


function resetStockInForm(){



    document.getElementById("siId").value="";



    document.getElementById("siTransactionType").value=
    "PURCHASE";



    document.getElementById("siTransactionDate").value=
    getTodayDate();



    document.getElementById("siCategory").value=
    "RAW MATERIAL";



    document.getElementById("siManufacturer").value=
    "";



    document.getElementById("siProduct").value=
    "";



    document.getElementById("siItemId").value=
    "";



    document.getElementById("siItemCode").value=
    "";



    document.getElementById("siItemName").value=
    "";



    document.getElementById("siUnit").value=
    "";



    document.getElementById("siQtyIn").value=
    "";



    document.getElementById("siUnitCost").value=
    "";



    document.getElementById("siTotalCost").value=
    "";



    document.getElementById("siPoNumber").value=
    "";



    document.getElementById("siLotNumber").value=
    "";



    document.getElementById("siExpiredDate").value=
    "";



    document.getElementById("siRemark").value=
    "";



    document.getElementById("siCreatedBy").value=
    "SYSTEM";



    document.getElementById("siCreatedDate").value=
    "";



    document.getElementById("siUpdatedDate").value=
    "";



}




// ================================================================
// NORMALIZE DATE INPUT
// Untuk input type=date
// ================================================================

function normalizeDateInput(value){


    if(!value)
        return "";



    if(value instanceof Date)
    {

        return value
        .toISOString()
        .split("T")[0];

    }



    if(
        typeof value==="string" &&
        value.includes("T")
    ){

        return value.split("T")[0];

    }



    return value;

}



// ================================================================
// INIT STOCK IN
// ================================================================


function initStockIn(){


    const date =
    getTodayDate();



    const el =
    document.getElementById(
        "siTransactionDate"
    );


    if(el)
    {
        el.value=date;
    }



    loadStockIn();



}




// ================================================================
// EXPORT GLOBAL
// ================================================================


window.loadStockIn =
loadStockIn;


window.saveStockIn =
saveStockIn;


window.editStockIn =
editStockIn;


window.deleteStockIn =
deleteStockIn;


window.resetStockInForm =
resetStockInForm;


window.hitungTotalCost =
hitungTotalCost;


window.initStockIn =
initStockIn;