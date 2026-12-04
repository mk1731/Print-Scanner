
const pdfInput = document.getElementById("pdfInput");
const fileList = document.getElementById("fileList");
const uploadBox = document.getElementById("uploadBox");

window.selectedPDFs = window.selectedPDFs || [];

const MAX_FILE_SIZE = 50 * 1024 * 1024;

if (window.pdfjsLib) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc =
        "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
}

function isPDF(file) {
    return (
        file.type === "application/pdf" ||
        file.name.toLowerCase().endsWith(".pdf")
    );
}

async function addPDFs(fileArray) {
    if (!window.pdfjsLib) {
        alert("PDF reader could not load. Please refresh the page.");
        return;
    }

    for (const file of fileArray) {
        if (!isPDF(file)) {
            alert(`${file.name} is not a PDF file.`);
            continue;
        }

        if (file.size > MAX_FILE_SIZE) {
            alert(`${file.name} exceeds the 50 MB limit.`);
            continue;
        }

        const duplicate = window.selectedPDFs.some(item =>
            item.file.name === file.name &&
            item.file.size === file.size
        );

        if (duplicate) continue;

        try {
            const buffer = await file.arrayBuffer();

            const pdf = await window.pdfjsLib.getDocument({
                data: new Uint8Array(buffer)
            }).promise;

            window.selectedPDFs.push({
                id: crypto.randomUUID
                    ? crypto.randomUUID()
                    : `${Date.now()}_${Math.random()}`,
                file: file,
                pages: pdf.numPages,
                sets: 1
            });

        } catch (error) {
            console.error("PDF reading error:", error);
            alert(`Could not read ${file.name}. Please check the PDF.`);
        }
    }

    renderFiles();

    if (typeof updateSummary === "function") {
        updateSummary();
    }
}

function renderFiles() {
    if (!fileList) return;

    fileList.innerHTML = "";

    window.selectedPDFs.forEach(item => {
        const fileSize = (item.file.size / 1024).toFixed(1);

        const element = document.createElement("div");
        element.className = "file-item";

        const info = document.createElement("div");
        info.className = "file-info";

        const icon = document.createElement("div");
        icon.className = "pdf-icon";
        icon.textContent = "PDF";

        const details = document.createElement("div");
        details.className = "file-details";

        const name = document.createElement("strong");
        name.textContent = item.file.name;

        const meta = document.createElement("small");
        meta.textContent = `${item.pages} pages · ${fileSize} KB`;

        details.append(name, meta);
        info.append(icon, details);

        const controls = document.createElement("div");
        controls.className = "individual-sets";

        const label = document.createElement("small");
        label.textContent = "SETS";

        const counter = document.createElement("div");
        counter.className = "individual-counter";

        const minus = document.createElement("button");
        minus.type = "button";
        minus.textContent = "−";

        const value = document.createElement("strong");
        value.textContent = item.sets;

        const plus = document.createElement("button");
        plus.type = "button";
        plus.textContent = "+";

        minus.addEventListener("click", () => {
            item.sets = Math.max(1, item.sets - 1);
            renderFiles();
            updateSummary();
        });

        plus.addEventListener("click", () => {
            item.sets = Math.min(50, item.sets + 1);
            renderFiles();
            updateSummary();
        });

        counter.append(minus, value, plus);
        controls.append(label, counter);

        const remove = document.createElement("button");
        remove.className = "remove-file";
        remove.type = "button";
        remove.textContent = "×";
        remove.setAttribute("aria-label", "Remove PDF");

        remove.addEventListener("click", () => {
            window.selectedPDFs =
                window.selectedPDFs.filter(pdf => pdf.id !== item.id);

            renderFiles();
            updateSummary();
        });

        element.append(info, controls, remove);
        fileList.append(element);
    });
}

if (pdfInput) {
    pdfInput.addEventListener("change", async event => {
        await addPDFs(Array.from(event.target.files || []));
        pdfInput.value = "";
    });
}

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

const testMergeButton = document.getElementById("testMerge");

if (testMergeButton) {
    testMergeButton.addEventListener("click", async () => {
        if (!window.selectedPDFs.length) {
            alert("Please upload PDFs first.");
            return;
        }

        testMergeButton.disabled = true;
        testMergeButton.textContent = "Preparing your PDF...";

        try {
            await downloadMergedPDF();

            alert(
                "PDF successfully merged!\n\n" +
                "All documents have been combined according to their individual sets."
            );
        } catch (error) {
            console.error("PDF Merge Error:", error);
            alert("PDF merging failed: " + error.message);
        } finally {
            testMergeButton.disabled = false;
            testMergeButton.innerHTML = "<span>↓</span> Test PDF Merging";
        }
    });
}

console.log("Xerox Scanner PDF upload system loaded.");
