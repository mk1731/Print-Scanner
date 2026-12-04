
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

    const printType = selectedPrintType
        ? selectedPrintType.value
        : "bw";

    const pricePerPage = PRICE_PER_PAGE[printType] || PRICE_PER_PAGE.bw;

    const totalPrice = printablePages * pricePerPage;

    document.getElementById("documentCount").textContent =
        `${files.length} files`;

    document.getElementById("totalPages").textContent =
        printablePages;

    document.getElementById("summarySets").textContent =
        totalSets;

    document.getElementById("summaryType").textContent =
        printType === "bw" ? "B&W" : "Colour";

    document.getElementById("totalPrice").textContent =
        `₹${totalPrice.toFixed(2)}`;
}

// Print type selection
document.querySelectorAll('input[name="printType"]').forEach(input => {

    input.addEventListener("change", () => {

        document.querySelectorAll(".print-option").forEach(option => {
            const optionInput = option.querySelector("input");

            option.classList.toggle(
                "selected",
                optionInput && optionInput.checked
            );
        });

        updateSummary();
    });
});

updateSummary();
