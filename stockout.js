// ================================================================
// STOCK OUT MODULE
// NAB INVENTORY SYSTEM
// ================================================================


let historyOutData = [];



// ================================================================
// LOAD HISTORY STOCK OUT
// ================================================================


async function loadHistoryOut(){


    await executeRequest(async()=>{


        const result =
        await callAPI({
            action:"getHistoryOut"
        });



        const tbody =
        document.getElementById(
            "hoTableBody"
        );



        if(
            !result.success ||
            !result.data ||
            result.data.length===0
        ){


            historyOutData=[];


            tbody.innerHTML=
            `
            <tr>
                <td colspan="13"
                class="text-center text-muted">
                Belum ada data
                </td>
            </tr>
            `;


            refreshDashboard();


            return;

        }



        historyOutData =
        result.data;



        let html="";



        result.data.forEach(row=>{


            html +=
            `

            <tr>


            <td>
            ${row.HISTORY_ID || ""}
            </td>


            <td>
            ${formatDate(row.TRANSACTION_DATE)}
            </td>


            <td>
            ${row.ITEM_CODE || ""}
            </td>


            <td>
            ${row.ITEM_NAME || ""}
            </td>


            <td>
            ${row.UNIT || ""}
            </td>


            <td>
            ${row.QTY_OUT || 0}
            </td>


            <td>
            ${row.PURPOSE || ""}
            </td>


            <td>
            ${row.REFERENCE || ""}
            </td>


            <td>
            ${row.REMARK || ""}
            </td>


            <td>
            ${row.CREATED_BY || ""}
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
            onclick="
            editHistoryOut('${row.HISTORY_ID}')
            ">
            <i class="fas fa-edit"></i>
            </button>



            <button
            class="btn-danger"
            onclick="
            deleteHistoryOut('${row.HISTORY_ID}')
            ">
            <i class="fas fa-trash"></i>
            </button>



            </td>


            </tr>

            `;


        });



        tbody.innerHTML =
        html;



        refreshDashboard();



    });


}




// ================================================================
// SAVE STOCK OUT
// ================================================================


async function saveHistoryOut(){



const payload={



id:
document.getElementById(
"hoId"
).value,



transactionDate:
document.getElementById(
"hoTransactionDate"
).value,



itemCode:
document.getElementById(
"hoItemCode"
).value
.toUpperCase(),



itemName:
document.getElementById(
"hoItemName"
).value
.toUpperCase(),



unit:
document.getElementById(
"hoUnit"
).value
.toUpperCase(),



qtyOut:
document.getElementById(
"hoQtyOut"
).value,



purpose:
document.getElementById(
"hoPurpose"
).value,



reference:
document.getElementById(
"hoReference"
).value
.toUpperCase(),



remark:
document.getElementById(
"hoRemark"
).value,



createdBy:
document.getElementById(
"hoCreatedBy"
).value




};





if(
!payload.itemCode ||
!payload.itemName ||
!payload.qtyOut
){


showMessage(
"ITEM_CODE, ITEM_NAME dan QTY_OUT wajib diisi",
"error"
);


return;


}






await executeRequest(async()=>{



const result =
await callAPI(

{
action:"saveHistoryOut"
},

payload

);





if(result.success){



showMessage(
"Stock Out berhasil disimpan"
);



resetHistoryOutForm();



loadHistoryOut();



}
else{


showMessage(
result.error ||
"Gagal menyimpan Stock Out",
"error"
);



}



});



}

// ================================================================
// EDIT HISTORY STOCK OUT
// ================================================================

function editHistoryOut(id){


    const item =
    historyOutData.find(
        x => x.HISTORY_ID === id
    );


    if(!item){

        showMessage(
            "Data Stock Out tidak ditemukan",
            "error"
        );

        return;
    }



    document.getElementById("hoId").value =
    item.HISTORY_ID || "";



    document.getElementById("hoTransactionDate").value =
    normalizeDateInput(
        item.TRANSACTION_DATE
    );



    document.getElementById("hoItemCode").value =
    item.ITEM_CODE || "";



    document.getElementById("hoItemName").value =
    item.ITEM_NAME || "";



    document.getElementById("hoUnit").value =
    item.UNIT || "";



    document.getElementById("hoQtyOut").value =
    item.QTY_OUT || "";



    document.getElementById("hoPurpose").value =
    item.PURPOSE || "PRODUCTION";



    document.getElementById("hoReference").value =
    item.REFERENCE || "";



    document.getElementById("hoRemark").value =
    item.REMARK || "";



    document.getElementById("hoCreatedBy").value =
    item.CREATED_BY || "SYSTEM";



    document.getElementById("hoCreatedDate").value =
    formatDate(
        item.CREATED_DATE
    );



    document.getElementById("hoUpdatedDate").value =
    formatDate(
        item.UPDATED_DATE
    );



    switchTab(
        "tabHistoryOut"
    );


}



// ================================================================
// DELETE HISTORY STOCK OUT
// ================================================================

async function deleteHistoryOut(id){



    if(
        !confirm(
        "Hapus Stock Out : "+id+" ?"
        )
    ){

        return;

    }



    await executeRequest(async()=>{


        const result =
        await callAPI(
        {
            action:"deleteHistoryOut"
        },
        {
            id:id
        });



        if(result.success){


            showMessage(
            "Stock Out berhasil dihapus"
            );



            loadHistoryOut();


            resetHistoryOutForm();



        }
        else{


            showMessage(
            result.error ||
            "Gagal menghapus Stock Out",
            "error"
            );


        }



    });



}





// ================================================================
// RESET FORM STOCK OUT
// ================================================================


function resetHistoryOutForm(){



    document.getElementById(
    "hoId"
    ).value="";



    document.getElementById(
    "hoTransactionDate"
    ).value=
    getTodayDate();



    document.getElementById(
    "hoItemCode"
    ).value="";



    document.getElementById(
    "hoItemName"
    ).value="";



    document.getElementById(
    "hoUnit"
    ).value="";



    document.getElementById(
    "hoQtyOut"
    ).value="";



    document.getElementById(
    "hoPurpose"
    ).value=
    "PRODUCTION";



    document.getElementById(
    "hoReference"
    ).value="";



    document.getElementById(
    "hoRemark"
    ).value="";



    document.getElementById(
    "hoCreatedBy"
    ).value=
    "SYSTEM";



    document.getElementById(
    "hoCreatedDate"
    ).value="";



    document.getElementById(
    "hoUpdatedDate"
    ).value="";


}



// ================================================================
// INIT STOCK OUT
// ================================================================


function initStockOut(){



    const date =
    getTodayDate();



    const el =
    document.getElementById(
        "hoTransactionDate"
    );



    if(el){

        el.value=date;

    }



    loadHistoryOut();



}



// ================================================================
// EXPORT GLOBAL
// ================================================================


window.loadHistoryOut =
loadHistoryOut;



window.saveHistoryOut =
saveHistoryOut;



window.editHistoryOut =
editHistoryOut;



window.deleteHistoryOut =
deleteHistoryOut;



window.resetHistoryOutForm =
resetHistoryOutForm;



window.initStockOut =
initStockOut;