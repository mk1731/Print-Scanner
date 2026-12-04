
const PRICE_PER_PAGE = {
    bw: 2,
    color: 5
};

window.selectedPDFs = window.selectedPDFs || [];

function updateSummary() {
    const files = window.selectedPDFs;

    // Original uploaded pages
    const originalPages = files.reduce(
        (total, item) => total + item.pages,
        0
    );

    // Pages multiplied by individual sets
    const printablePages = files.reduce(
        (total, item) => total + (item.pages * item.sets),
        0
    );

    // Sum of all requested sets
    const totalSets = files.reduce(
        (total, item) => total + item.sets,
        0
    );

    const selectedPrintType = document.querySelector(
        'input[name="printType"]:checked'
    );

    const printType = selectedPrintType?.value || "bw";

    // Automatically select price based on print type
    const pricePerPage = PRICE_PER_PAGE[printType] ?? PRICE_PER_PAGE.bw;

    // Calculate total price
    const totalPrice = printablePages * pricePerPage;

    // Update document count
    const documentCountEl = document.getElementById("documentCount");

    if (documentCountEl) {
        documentCountEl.textContent = `${files.length} files`;
    }

    // Update printable pages
    const totalPagesEl = document.getElementById("totalPages");

    if (totalPagesEl) {
        totalPagesEl.textContent = printablePages;
    }

    // Update total sets
    const summarySetsEl = document.getElementById("summarySets");

    if (summarySetsEl) {
        summarySetsEl.textContent = totalSets;
    }

    // Update print type
    const summaryTypeEl = document.getElementById("summaryType");

    if (summaryTypeEl) {
        summaryTypeEl.textContent =
            printType === "bw" ? "B&W" : "Colour";
    }

    // Update price per page
    const pricePerPageEl = document.getElementById("pricePerPage");

    if (pricePerPageEl) {
        pricePerPageEl.textContent =
            `₹${pricePerPage.toFixed(2)}`;
    }

    // Update estimated total
    const totalPriceEl = document.getElementById("totalPrice");

    if (totalPriceEl) {
        totalPriceEl.textContent =
            `₹${totalPrice.toFixed(2)}`;
    }
}


// ==========================================
// PRINT TYPE SELECTION
// ==========================================

document.querySelectorAll('input[name="printType"]').forEach(input => {

    input.addEventListener("change", () => {

        document.querySelectorAll(".print-option").forEach(option => {

            const radio = option.querySelector("input");

            option.classList.toggle(
                "selected",
                Boolean(radio?.checked)
            );
        });

        // Refresh price and estimated total
        updateSummary();
    });
});


// Initial calculation
updateSummary();
