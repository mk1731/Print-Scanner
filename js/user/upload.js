
const pdfInput = document.getElementById("pdfInput");
const fileList = document.getElementById("fileList");
const uploadBox = document.getElementById("uploadBox");

// Store selected documents
window.selectedPDFs = window.selectedPDFs || [];

const MAX_FILE_SIZE = 50 * 1024 * 1024;

// Configure PDF.js worker
if (window.pdfjsLib) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc =
        "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
}

// Supported file types
function getFileType(file) {
    const extension = file.name.split(".").pop().toLowerCase();

    if (
        file.type === "application/pdf" ||
        extension === "pdf"
    ) {
        return "pdf";
    }

    if (
        ["jpg", "jpeg"].includes(extension) &&
        (!file.type || file.type === "image/jpeg")
    ) {
        return "jpg";
    }

    if (
        extension === "png" &&
        (!file.type || file.type === "image/png")
    ) {
        return "png";
    }

    return null;
}

// Check image validity
function validateImage(file, type) {
    if (type === "jpg" || type === "png") {
        return new Promise((resolve, reject) => {
            const image = new Image();
            const objectURL = URL.createObjectURL(file);

            image.onload = () => {
                URL.revokeObjectURL(objectURL);

                if (image.naturalWidth > 0 && image.naturalHeight > 0) {
                    resolve(true);
                } else {
                    reject(new Error("Invalid image dimensions."));
                }
            };

            image.onerror = () => {
                URL.revokeObjectURL(objectURL);
                reject(new Error("Invalid or corrupted image."));
            };

            image.src = objectURL;
        });
    }

    return Promise.resolve(true);
}

// Add uploaded documents
async function addPDFs(fileArray) {
    for (const file of fileArray) {

        const fileType = getFileType(file);

        // Validate file type
        if (!fileType) {
            alert(
                `${file.name} is not supported.\n\n` +
                "Only PDF, JPG, JPEG and PNG files are allowed."
            );
            continue;
        }

        // Validate file size
        if (file.size > MAX_FILE_SIZE) {
            alert(`${file.name} exceeds the 50 MB limit.`);
            continue;
        }

        if (file.size === 0) {
            alert(`${file.name} is empty.`);
            continue;
        }

        // Prevent duplicate uploads
        const duplicate = window.selectedPDFs.some(item =>
            item.file.name === file.name &&
            item.file.size === file.size &&
            item.file.lastModified === file.lastModified
        );

        if (duplicate) {
            continue;
        }

        try {
            let pageCount = 1;

            // Read PDF and count actual pages
            if (fileType === "pdf") {

                if (!window.pdfjsLib) {
                    alert(
                        "PDF reader could not load. Please refresh the page."
                    );
                    continue;
                }

                const buffer = await file.arrayBuffer();

                const pdf = await window.pdfjsLib.getDocument({
                    data: new Uint8Array(buffer)
                }).promise;

                pageCount = pdf.numPages;

                if (!pageCount || pageCount < 1) {
                    throw new Error("PDF contains no pages.");
                }

            } else {
                // Every valid image counts as one printable page
                await validateImage(file, fileType);
                pageCount = 1;
            }

            window.selectedPDFs.push({
                id: window.crypto?.randomUUID
                    ? window.crypto.randomUUID()
                    : `${Date.now()}_${Math.random()}`,

                file: file,
                fileType: fileType,
                mimeType: fileType === "pdf"
                    ? "application/pdf"
                    : fileType === "png"
                        ? "image/png"
                        : "image/jpeg",

                pages: pageCount,
                sets: 1
            });

        } catch (error) {
            console.error("File reading error:", error);

            alert(
                `Could not read ${file.name}.\n\n` +
                "Please check whether the file is valid and try again."
            );
        }
    }

    renderFiles();

    if (typeof updateSummary === "function") {
        updateSummary();
    }
}

// Render uploaded documents
function renderFiles() {
    if (!fileList) return;

    fileList.innerHTML = "";

    window.selectedPDFs.forEach(item => {

        const fileSize = (item.file.size / 1024).toFixed(1);

        const element = document.createElement("div");
        element.className = "file-item";

        // File information
        const info = document.createElement("div");
        info.className = "file-info";

        const icon = document.createElement("div");
        icon.className = "pdf-icon";

        icon.textContent =
            item.fileType === "pdf"
                ? "PDF"
                : item.fileType === "png"
                    ? "PNG"
                    : "JPG";

        const details = document.createElement("div");
        details.className = "file-details";

        const name = document.createElement("strong");
        name.textContent = item.file.name;

        const meta = document.createElement("small");
        meta.textContent =
            `${item.pages} ${item.pages === 1 ? "page" : "pages"} · ${fileSize} KB`;

        details.append(name, meta);
        info.append(icon, details);

        // Individual sets controls
        const controls = document.createElement("div");
        controls.className = "individual-sets";

        const label = document.createElement("small");
        label.textContent = "SETS";

        const counter = document.createElement("div");
        counter.className = "individual-counter";

        const minus = document.createElement("button");
        minus.type = "button";
        minus.textContent = "−";
        minus.setAttribute("aria-label", "Decrease sets");

        const value = document.createElement("strong");
        value.textContent = item.sets;

        const plus = document.createElement("button");
        plus.type = "button";
        plus.textContent = "+";
        plus.setAttribute("aria-label", "Increase sets");

        // Decrease sets
        minus.addEventListener("click", () => {
            item.sets = Math.max(1, item.sets - 1);

            renderFiles();

            if (typeof updateSummary === "function") {
                updateSummary();
            }
        });

        // Increase sets
        plus.addEventListener("click", () => {
            item.sets = Math.min(50, item.sets + 1);

            renderFiles();

            if (typeof updateSummary === "function") {
                updateSummary();
            }
        });

        counter.append(minus, value, plus);
        controls.append(label, counter);

        // Remove document
        const remove = document.createElement("button");

        remove.className = "remove-file";
        remove.type = "button";
        remove.textContent = "×";

        remove.setAttribute("aria-label", "Remove file");

        remove.addEventListener("click", () => {

            window.selectedPDFs =
                window.selectedPDFs.filter(
                    document => document.id !== item.id
                );

            renderFiles();

            if (typeof updateSummary === "function") {
                updateSummary();
            }
        });

        element.append(info, controls, remove);

        fileList.append(element);
    });
}

// File input upload
if (pdfInput) {
    pdfInput.addEventListener("change", async event => {

        await addPDFs(
            Array.from(event.target.files || [])
        );

        // Allow selecting the same file again
        pdfInput.value = "";
    });
}

// Drag and drop upload
if (uploadBox) {

    ["dragenter", "dragover"].forEach(eventName => {

        uploadBox.addEventListener(eventName, event => {

            event.preventDefault();

            uploadBox.classList.add("dragging");
        });
    });

    ["dragleave", "drop"].forEach(eventName => {

        uploadBox.addEventListener(eventName, event => {

            event.preventDefault();

            uploadBox.classList.remove("dragging");
        });
    });

    uploadBox.addEventListener("drop", async event => {

        await addPDFs(
            Array.from(event.dataTransfer?.files || [])
        );
    });
}

console.log("Print Scanner PDF and Image upload system loaded.");
