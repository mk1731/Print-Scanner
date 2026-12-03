
const pdfInput = document.getElementById("pdfInput");
const fileList = document.getElementById("fileList");
const uploadBox = document.getElementById("uploadBox");

if (window.pdfjsLib) {
    pdfjsLib.GlobalWorkerOptions.workerSrc =
        "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
}

const MAX_FILE_SIZE = 20 * 1024 * 1024;

async function addPDFs(fileArray) {
    for (const file of fileArray) {

        if (file.type !== "application/pdf" &&
            !file.name.toLowerCase().endsWith(".pdf")) {
            alert(`${file.name} is not a PDF file.`);
            continue;
        }

        if (file.size > MAX_FILE_SIZE) {
            alert(`${file.name} exceeds the 20 MB limit.`);
            continue;
        }

        if (window.selectedPDFs.some(item =>
            item.file.name === file.name &&
            item.file.size === file.size
        )) {
            continue;
        }

        if (!window.pdfjsLib) {
            alert("PDF reader could not load. Check your internet.");
            return;
        }

        try {
            const buffer = await file.arrayBuffer();

            const pdf = await pdfjsLib.getDocument({
                data: new Uint8Array(buffer)
            }).promise;

            window.selectedPDFs.push({
    id: crypto.randomUUID(),
    file: file,
    pages: pdf.numPages,
    sets: 1
});

        } catch (error) {
            console.error("PDF Error:", error);
            alert(`Could not read ${file.name}. Please check the PDF.`);
        }
    }

    renderFiles();
    updateSummary();
}


function renderFiles() {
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

        // Individual set selector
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

        // Remove button
        const remove = document.createElement("button");
        remove.className = "remove-file";
        remove.type = "button";
        remove.textContent = "×";
        remove.setAttribute("aria-label", "Remove PDF");

        remove.addEventListener("click", () => {
            window.selectedPDFs = window.selectedPDFs.filter(
                pdf => pdf.id !== item.id
            );

            renderFiles();
            updateSummary();
        });

        element.append(info, controls, remove);
        fileList.append(element);
    });
}


pdfInput.addEventListener("change", async event => {
    await addPDFs(Array.from(event.target.files));
    pdfInput.value = "";
});

// Drag and drop support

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
    await addPDFs(Array.from(event.dataTransfer.files));
});

// Temporary frontend order validation

document.getElementById("placeOrder").addEventListener("click", () => {

    const name = document.getElementById("studentName").value.trim();

    if (!name) {
        alert("Please enter your name.");
        document.getElementById("studentName").focus();
        return;
    }

    if (window.selectedPDFs.length === 0) {
        alert("Please upload at least one PDF.");
        return;
    }

    alert(
        `Hello ${name}!\n\nYour documents are ready.\nPayment integration will be added in the next phase.`
    );
});

const testMergeButton = document.getElementById("testMerge");

testMergeButton.addEventListener("click", async () => {

    if (window.selectedPDFs.length === 0) {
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
