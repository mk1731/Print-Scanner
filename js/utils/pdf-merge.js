
async function mergeSelectedPDFs() {

    if (!window.PDFLib) {
        throw new Error("PDF processing library could not load.");
    }

    if (!window.selectedPDFs || window.selectedPDFs.length === 0) {
        throw new Error("Please upload at least one PDF or image.");
    }

    const { PDFDocument } = window.PDFLib;

    const mergedPDF = await PDFDocument.create();

    mergedPDF.setTitle("Print Scanner Print Order");
    mergedPDF.setCreator("Print Scanner");

    let completedPages = 0;

    // A4 dimensions in PDF points
    const A4_WIDTH = 595.28;
    const A4_HEIGHT = 841.89;

    for (const item of window.selectedPDFs) {

        if (!item.file) {
            throw new Error("An uploaded file is missing.");
        }

        const extension = item.file.name
            .split(".")
            .pop()
            .toLowerCase();

        const fileType = item.fileType ||
            (
                extension === "pdf" ? "pdf" :
                extension === "png" ? "png" :
                ["jpg", "jpeg"].includes(extension) ? "jpg" :
                null
            );

        if (!fileType) {
            throw new Error(
                `Unsupported file format: ${item.file.name}`
            );
        }

        const fileBytes = await item.file.arrayBuffer();

        const sets = Math.max(
            1,
            Math.min(50, Number(item.sets) || 1)
        );

        // ---------------- PDF FILES ----------------

        if (fileType === "pdf") {

            const originalPDF = await PDFDocument.load(fileBytes);

            const pageIndexes = originalPDF.getPageIndices();

            if (pageIndexes.length === 0) {
                throw new Error(
                    `${item.file.name} contains no pages.`
                );
            }

            // Repeat PDF according to individual sets
            for (let set = 0; set < sets; set++) {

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

        // ---------------- IMAGE FILES ----------------

        else if (fileType === "jpg" || fileType === "png") {

            let embeddedImage;

            try {

                if (fileType === "png") {
                    embeddedImage = await mergedPDF.embedPng(fileBytes);
                } else {
                    embeddedImage = await mergedPDF.embedJpg(fileBytes);
                }

            } catch (error) {

                throw new Error(
                    `Could not process image ${item.file.name}. ` +
                    "Please upload a valid JPG or PNG image."
                );
            }

            const imageWidth = embeddedImage.width;
            const imageHeight = embeddedImage.height;

            if (!imageWidth || !imageHeight) {
                throw new Error(
                    `Invalid image dimensions: ${item.file.name}`
                );
            }

            // Calculate dimensions without stretching or cropping
            const scale = Math.min(
                A4_WIDTH / imageWidth,
                A4_HEIGHT / imageHeight
            );

            const displayWidth = imageWidth * scale;
            const displayHeight = imageHeight * scale;

            // Center image on A4 page
            const x = (A4_WIDTH - displayWidth) / 2;
            const y = (A4_HEIGHT - displayHeight) / 2;

            // Repeat image according to individual sets
            for (let set = 0; set < sets; set++) {

                const page = mergedPDF.addPage([
                    A4_WIDTH,
                    A4_HEIGHT
                ]);

                page.drawImage(embeddedImage, {
                    x,
                    y,
                    width: displayWidth,
                    height: displayHeight
                });

                completedPages++;
            }
        }

        else {
            throw new Error(
                `Unsupported file type: ${item.file.name}`
            );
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
    link.download = "Print-Scanner-Print-Order.pdf";

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);

    return blob;
}

console.log("Print Scanner PDF and image merging system loaded.");
