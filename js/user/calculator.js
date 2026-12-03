
const PRICE_PER_PAGE = 2;

window.selectedPDFs = window.selectedPDFs || [];

function updateSummary() {

    const files = window.selectedPDFs;

    // Original uploaded pages
    const originalPages = files.reduce(
        (total, item) => total + item.pages, 0
    );

    // Pages multiplied by individual sets
    const printablePages = files.reduce(
        (total, item) => total + (item.pages * item.sets), 0
    );

    // Sum of all requested sets
    const totalSets = files.reduce(
        (total, item) => total + item.sets, 0
    );

    const printType = document.querySelector(
        'input[name="printType"]:checked'
    ).value;

    const totalPrice = printablePages * PRICE_PER_PAGE;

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
            option.classList.toggle(
                "selected",
                option.querySelector("input").checked
            );
        });

        updateSummary();
    });
});

updateSummary();
