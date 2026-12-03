
async function mergeSelectedPDFs() {

    if (!window.PDFLib) {
        throw new Error("PDF processing library could not load.");
    }

    if (!window.selectedPDFs || window.selectedPDFs.length === 0) {
        throw new Error("Please upload at least one PDF.");
    }

    const { PDFDocument } = window.PDFLib;

    const mergedPDF = await PDFDocument.create();

    mergedPDF.setTitle("Xerox Scanner Print Order");
    mergedPDF.setCreator("Xerox Scanner");

    let completedPages = 0;

    for (const item of window.selectedPDFs) {

        const originalPDF = await PDFDocument.load(
            await item.file.arrayBuffer()
        );

        const pageIndexes = originalPDF.getPageIndices();

        // Repeat each PDF according to its individual sets
        for (let set = 0; set < item.sets; set++) {

            const copiedPages = await mergedPDF.copyPages(
                originalPDF,
                pageIndexes
            );

            copiedPages.forEach(page => {
                mergedPDF.addPage(page);
            });

            completedPages += copiedPages.length;
        }
    }

    if (completedPages === 0) {
        throw new Error("No pages found in uploaded documents.");
    }

    const pdfBytes = await mergedPDF.save();

    return new Blob([pdfBytes], {
        type: "application/pdf"
    });
}


// Download helper for development testing
async function downloadMergedPDF() {

    const blob = await mergeSelectedPDFs();

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;
    link.download = "Xerox-Scanner-Print-Order.pdf";

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);

    return blob;
}
