sap.ui.define([
    "sap/m/MessageToast",
    "ztaxinv/libs/pdf-lib-wrapper"
], function (MessageToast, PDFLibPromise) {
    'use strict';
 
    return {
        Preview: async function(oEvent) {
            var that = this;
            that.getView().setBusy(true);
 
            let PDFLib;
            try {
                PDFLib = await PDFLibPromise;
            } catch (e) {
                that.getView().setBusy(false);
                sap.m.MessageBox.error("PDF-lib failed to load.");
                return;
            }            
 
            // ✅ Single select: get the selected item directly
            const oSelectedItem = oEvent.getSource().getParent().getParent().getSelectedItem();

            if (!oSelectedItem) {
                that.getView().setBusy(false);
                MessageToast.show("Please select an item.");
                return;
            }

            const obj = oSelectedItem.getBindingContext().getObject();
            const BillingDocument = obj.BillingDocument;
            const batch = obj.Batch;
       
            const encodedParams = {
                BillingDocument: encodeURIComponent(BillingDocument)
            };

            const sPath = `/ZC_TAX_INVOICE(BillingDocument='${encodedParams.BillingDocument}')`;
            const sServiceUrl = "/sap/opu/odata/sap/ZSB_TAX_INVOICE";
            const oModel = new sap.ui.model.odata.ODataModel(sServiceUrl, true);

            let oData;
            try {
                oData = await new Promise((resolve, reject) => {
                    oModel.read(sPath, {
                        success: resolve,
                        error: reject
                    });
                });
                console.log("OData Response:", JSON.stringify(oData, null, 2));
            } catch (error) {
                that.getView().setBusy(false);
                sap.m.MessageBox.error("Error fetching PDF file.");
                return;
            }

            // ✅ Push all 4 base64 values from the single selected row
            const pdfDataArray = [
                oData.base64,
                oData.base64_4,
                oData.base64_5,
                oData.base64_6
            ].filter(Boolean); // removes any null/undefined/empty values

            if (pdfDataArray.length === 0) {
                that.getView().setBusy(false);
                sap.m.MessageBox.error("No PDF data found for selected item.");
                return;
            }

            await that.mergeAndPreviewPDFs(pdfDataArray, PDFLib);
            that.getView().setBusy(false);
        },
 
        mergeAndPreviewPDFs: async function (base64Array, PDFLib) {
 
            if (!PDFLib || !PDFLib.PDFDocument) {
                sap.m.MessageBox.error("PDF-lib is not available.");
                return;
            }
            const { PDFDocument } = PDFLib;
 
            const mergedPdf = await PDFDocument.create();
 
            for (let base64 of base64Array) {
 
                if (!base64) {
                    console.error("Empty PDF received");
                    continue;
                }
 
                const byteArray = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
 
                const pdfDoc = await PDFLib.PDFDocument.load(byteArray);
                const pages = await mergedPdf.copyPages(pdfDoc, pdfDoc.getPageIndices());
                pages.forEach(page => mergedPdf.addPage(page));
            }
 
            const mergedBytes = await mergedPdf.save();
            const blob = new Blob([mergedBytes], { type: 'application/pdf' });
            const blobURL = URL.createObjectURL(blob);
 
            const printWindow = window.open(blobURL);
            if (printWindow) {
                printWindow.onload = function () {
                    printWindow.focus();
                    printWindow.print();
                };
            } else {
                sap.m.MessageBox.warning("Popup blocked. Please allow popups for PDF preview.");
            }
        }
    };
});