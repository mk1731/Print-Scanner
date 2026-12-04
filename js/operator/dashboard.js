
import { auth, db } from "../config/firebase-config.js";
import { createSupabaseClient } from "../config/supabase-config.js";

import { PDFDocument } from "https://esm.sh/pdf-lib@1.17.1";

import {
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import {
    collection,
    onSnapshot,
    updateDoc,
    doc,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const supabase = createSupabaseClient(auth);

const OPERATOR_UID = "IrbnxMTJuqh1OxBfZJeVXx6tSOu2";
const BUCKET_NAME = "xerox-pdfs";

let allOrders = [];
let activeFilter = "all";
let unsubscribeOrders = null;

const ordersList = document.getElementById("ordersList");
const emptyState = document.getElementById("emptyState");

const totalOrdersEl = document.getElementById("totalOrders");
const pendingOrdersEl = document.getElementById("pendingOrders");
const printingOrdersEl = document.getElementById("printingOrders");
const completedOrdersEl = document.getElementById("completedOrders");

const todayDate = document.getElementById("todayDate");
const refreshButton = document.getElementById("refreshOrders");

// Escape HTML
function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

// Today's date
if (todayDate) {
    todayDate.textContent = new Date().toLocaleDateString("en-IN", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric"
    });
}

// Check today's orders
function isToday(timestamp) {
    if (!timestamp?.toDate) return false;

    const orderDate = timestamp.toDate();
    const now = new Date();

    return orderDate.getDate() === now.getDate()
        && orderDate.getMonth() === now.getMonth()
        && orderDate.getFullYear() === now.getFullYear();
}

// Dashboard statistics
function updateStats() {
    const todaysOrders = allOrders.filter(order =>
        isToday(order.createdAt)
    );

    if (totalOrdersEl) {
        totalOrdersEl.textContent = todaysOrders.length;
    }

    if (pendingOrdersEl) {
        pendingOrdersEl.textContent = todaysOrders.filter(order =>
            order.paymentStatus === "pending"
        ).length;
    }

    if (printingOrdersEl) {
        printingOrdersEl.textContent = todaysOrders.filter(order =>
            order.status === "printing"
        ).length;
    }

    if (completedOrdersEl) {
        completedOrdersEl.textContent = todaysOrders.filter(order =>
            order.status === "completed"
        ).length;
    }
}

// Status labels
function getStatusLabel(order) {
    if (order.paymentStatus === "pending") {
        return "Payment Pending";
    }

    const labels = {
        verified: "Payment Verified",
        printing: "Printing",
        completed: "Completed"
    };

    return labels[order.status] || "Order Received";
}

// Check whether all documents have uploaded PDFs
function hasAllPDFs(order) {
    return Array.isArray(order.documents)
        && order.documents.length > 0
        && order.documents.every(file => Boolean(file.storagePath));
}

// Render document information
function renderDocuments(order) {
    const documents = Array.isArray(order.documents)
        ? order.documents
        : [];

    if (!documents.length) {
        return "<p>No documents found.</p>";
    }

    return documents.map(file => `
        <div style="
            padding:12px 0;
            border-bottom:1px solid #e5ece7">

            <strong>${escapeHTML(file.fileName)}</strong>

            <div style="
                color:#718078;
                font-size:13px;
                margin-top:5px">

                ${escapeHTML(file.pages)} pages ×
                ${escapeHTML(file.sets)} sets
                (${escapeHTML(file.printablePages)} print pages)

            </div>
        </div>
    `).join("");
}

// Render order cards
function renderOrders() {
    if (!ordersList) return;

    let filteredOrders = [...allOrders];

    if (activeFilter === "pending") {
        filteredOrders = filteredOrders.filter(order =>
            order.paymentStatus === "pending"
        );

    } else if (activeFilter === "verified") {
        filteredOrders = filteredOrders.filter(order =>
            order.paymentStatus === "verified" &&
            order.status === "verified"
        );

    } else if (activeFilter !== "all") {
        filteredOrders = filteredOrders.filter(order =>
            order.status === activeFilter
        );
    }

    ordersList.innerHTML = "";

    if (emptyState) {
        emptyState.hidden = filteredOrders.length !== 0;
    }

    filteredOrders.forEach(order => {
        const card = document.createElement("article");

        card.className = "stat-card";
        card.style.marginBottom = "16px";
        card.style.padding = "24px";

        const documentHTML = renderDocuments(order);

        const dateText = order.createdAt?.toDate
            ? order.createdAt.toDate().toLocaleString("en-IN")
            : "Just received";

        const printType =
            order.printType === "bw" ? "B&W" :
            order.printType === "color" ? "Colour" :
            order.printType || "Not specified";

        let actionHTML = "";

        if (order.paymentStatus === "pending") {
            actionHTML = `
                <button
                    class="refresh-button"
                    data-action="verify"
                    data-id="${escapeHTML(order.id)}">

                    Verify Payment
                </button>
            `;

        } else if (order.status === "verified") {
            actionHTML = `
                <button
                    class="refresh-button"
                    data-action="print"
                    data-id="${escapeHTML(order.id)}">

                    Start Printing
                </button>
            `;

        } else if (order.status === "printing") {
            actionHTML = `
                <button
                    class="refresh-button"
                    data-action="complete"
                    data-id="${escapeHTML(order.id)}">

                    Mark Completed
                </button>
            `;

        } else {
            actionHTML = `
                <span style="color:#168653;font-weight:600">
                    ✓ Completed
                </span>
            `;
        }

        // Combined print-ready PDF download
        const printReadyButton =
            order.paymentStatus === "verified" &&
            hasAllPDFs(order)
            ? `
                <button
                    class="refresh-button"
                    data-action="download-merged"
                    data-id="${escapeHTML(order.id)}"
                    style="
                        margin-top:12px;
                        background:#168653;
                        color:white;
                        padding:12px 18px">

                    ↓ Download Print-Ready PDF
                </button>
            `
            : "";

        const missingPDFMessage =
            order.paymentStatus === "verified" &&
            !hasAllPDFs(order)
            ? `
                <p style="color:#c77b20;font-size:13px">
                    One or more PDFs are missing from storage.
                    This order cannot be merged yet.
                </p>
            `
            : "";

        // Daily token display
        const tokenHTML = `
            <div style="
                display:inline-block;
                min-width:110px;
                padding:10px 16px;
                margin-bottom:12px;
                border:1px solid #b9dfca;
                border-radius:12px;
                background:#effaf3">

                <span style="
                    display:block;
                    color:#168653;
                    font-size:10px;
                    font-weight:800;
                    letter-spacing:1.5px">
                    DAILY TOKEN
                </span>

                <strong style="
                    display:block;
                    margin-top:3px;
                    color:#126b42;
                    font-size:28px;
                    line-height:1.2;
                    letter-spacing:1px">
                    ${escapeHTML(order.token || "—")}
                </strong>
            </div>
        `;

        card.innerHTML = `
            <div style="
                display:flex;
                justify-content:space-between;
                align-items:flex-start;
                gap:15px;
                flex-wrap:wrap">

                <div>
                    ${tokenHTML}

                    <br>

                    <span style="font-size:13px;color:#718078">
                        ORDER ID
                    </span>

                    <h2 style="margin:5px 0">
                        ${escapeHTML(order.id)}
                    </h2>

                    <h3 style="margin:8px 0">
                        ${escapeHTML(order.studentName)}
                    </h3>

                    <small style="color:#718078">
                        ${escapeHTML(dateText)}
                    </small>
                </div>

                <div style="text-align:right">
                    <h2 style="color:#168653">
                        ₹${escapeHTML(order.amount)}
                    </h2>

                    <span style="font-size:13px;color:#718078">
                        ${escapeHTML(getStatusLabel(order))}
                    </span>
                </div>
            </div>

            <div style="margin:20px 0">
                ${documentHTML}
            </div>

            <div style="
                display:flex;
                gap:20px;
                flex-wrap:wrap;
                margin-bottom:18px;
                color:#718078;
                font-size:14px">

                <span>
                    Pages:
                    <strong>${escapeHTML(order.totalPages)}</strong>
                </span>

                <span>
                    Sets:
                    <strong>${escapeHTML(order.totalSets)}</strong>
                </span>

                <span>
                    Type:
                    <strong>${escapeHTML(printType)}</strong>
                </span>
            </div>

            ${actionHTML}

            ${printReadyButton}

            ${missingPDFMessage}
        `;

        ordersList.appendChild(card);
    });
}

// Live Firestore listener
function listenToOrders() {
    if (unsubscribeOrders) {
        unsubscribeOrders();
    }

    if (!ordersList) return;

    ordersList.innerHTML = "<p>Loading orders...</p>";

    unsubscribeOrders = onSnapshot(
        collection(db, "orders"),

        snapshot => {
            allOrders = snapshot.docs.map(document => ({
                id: document.id,
                ...document.data()
            }));

            // FIFO: oldest orders first
            allOrders.sort((a, b) => {
                const timeA = a.createdAt?.toMillis?.() || 0;
                const timeB = b.createdAt?.toMillis?.() || 0;

                return timeA - timeB;
            });

            updateStats();
            renderOrders();
        },

        error => {
            console.error("Firestore listener error:", error);

            ordersList.innerHTML = `
                <p>
                    Unable to load orders.
                    Check Firestore permissions.
                </p>
            `;
        }
    );
}

// Verify payment manually
async function verifyPayment(orderId) {
    const order = allOrders.find(item => item.id === orderId);

    if (!order || order.paymentStatus !== "pending") return;

    const confirmed = confirm(
        "PAYMENT VERIFICATION\n\n" +
        "Token: " + (order.token || "Not assigned") + "\n" +
        "Order: " + order.id + "\n" +
        "Student: " + order.studentName + "\n" +
        "Expected amount: ₹" + order.amount + "\n\n" +
        "Have you independently checked your actual UPI/bank account " +
        "and confirmed that the payment was received?"
    );

    if (!confirmed) return;

    try {
        await updateDoc(doc(db, "orders", orderId), {
            paymentStatus: "verified",
            status: "verified",
            updatedAt: serverTimestamp()
        });

        alert("Payment marked as verified.");

    } catch (error) {
        console.error("Payment verification error:", error);

        alert("Unable to verify payment: " + error.message);
    }
}

// Download individual source PDF and duplicate its pages by sets
async function downloadPrintReadyPDF(orderId, button) {
    const order = allOrders.find(item => item.id === orderId);

    if (!order) {
        alert("Order not found.");
        return;
    }

    if (order.paymentStatus !== "verified") {
        alert("Please verify payment before downloading.");
        return;
    }

    const documents = Array.isArray(order.documents)
        ? order.documents
        : [];

    if (!documents.length || !hasAllPDFs(order)) {
        alert("One or more original PDFs are missing.");
        return;
    }

    const originalText = button?.textContent ||
        "Download Print-Ready PDF";

    if (button) {
        button.disabled = true;
        button.textContent = "Preparing print-ready PDF...";
    }

    try {
        const mergedPDF = await PDFDocument.create();

        let totalGeneratedPages = 0;

        // Process documents in upload order
        for (let fileIndex = 0; fileIndex < documents.length; fileIndex++) {
            const file = documents[fileIndex];

            if (!Number.isInteger(file.sets) || file.sets < 1) {
                throw new Error(
                    `Invalid set count for ${file.fileName}`
                );
            }

            if (button) {
                button.textContent =
                    `Downloading ${fileIndex + 1}/${documents.length}...`;
            }

            // Download original PDF from private Supabase Storage
            const { data, error } = await supabase.storage
                .from(BUCKET_NAME)
                .download(file.storagePath);

            if (error) throw error;

            if (!data) {
                throw new Error(`Could not retrieve ${file.fileName}`);
            }

            const originalBytes = await data.arrayBuffer();

            const sourcePDF = await PDFDocument.load(originalBytes);

            const sourcePageIndices = sourcePDF.getPageIndices();

            // Duplicate complete document for every requested set
            for (let setNumber = 0; setNumber < file.sets; setNumber++) {
                if (button) {
                    button.textContent =
                        `Preparing ${file.fileName} — Set ${setNumber + 1}/${file.sets}`;
                }

                const copiedPages = await mergedPDF.copyPages(
                    sourcePDF,
                    sourcePageIndices
                );

                copiedPages.forEach(page => {
                    mergedPDF.addPage(page);
                });

                totalGeneratedPages += copiedPages.length;
            }
        }

        if (totalGeneratedPages === 0) {
            throw new Error("The final PDF contains no pages.");
        }

        if (
            Number.isFinite(order.totalPages) &&
            totalGeneratedPages !== order.totalPages
        ) {
            console.warn(
                "Generated page count differs from the order's stored count.",
                {
                    generated: totalGeneratedPages,
                    expected: order.totalPages
                }
            );
        }

        if (button) {
            button.textContent = "Creating final PDF...";
        }

        const finalPDFBytes = await mergedPDF.save();

        const finalBlob = new Blob(
            [finalPDFBytes],
            { type: "application/pdf" }
        );

        const downloadURL = URL.createObjectURL(finalBlob);

        const link = document.createElement("a");

        link.href = downloadURL;
        link.download = `Xerox_Order_${order.id}.pdf`;

        document.body.appendChild(link);
        link.click();
        link.remove();

        setTimeout(() => {
            URL.revokeObjectURL(downloadURL);
        }, 30000);

        alert(
            "Print-ready PDF created successfully!\n\n" +
            "Token: " + (order.token || "Not assigned") + "\n" +
            "Order: " + order.id + "\n" +
            "Total pages: " + totalGeneratedPages + "\n" +
            "Documents: " + documents.length + "\n\n" +
            "You can now send this PDF directly to print."
        );

    } catch (error) {
        console.error("Print-ready PDF error:", error);

        alert(
            "Could not generate print-ready PDF.\n\n" +
            error.message
        );

    } finally {
        if (button) {
            button.disabled = false;
            button.textContent = originalText;
        }
    }
}

// Start printing
async function startPrinting(orderId) {
    const order = allOrders.find(item => item.id === orderId);

    if (!order) return;

    const confirmed = confirm(
        "Start printing this order?\n\n" +
        "Token: " + (order.token || "Not assigned") + "\n" +
        "Student: " + order.studentName + "\n" +
        "Amount: ₹" + order.amount + "\n" +
        "Documents: " + (order.documentCount || 0)
    );

    if (!confirmed) return;

    try {
        await updateDoc(doc(db, "orders", orderId), {
            status: "printing",
            updatedAt: serverTimestamp()
        });

    } catch (error) {
        console.error("Printing update error:", error);

        alert("Unable to start printing: " + error.message);
    }
}

// Complete order
async function completeOrder(orderId) {
    const order = allOrders.find(item => item.id === orderId);

    const confirmed = confirm(
        "Mark this order as completed and ready for pickup?\n\n" +
        "Token: " + (order?.token || "Not assigned")
    );

    if (!confirmed) return;

    try {
        await updateDoc(doc(db, "orders", orderId), {
            status: "completed",
            updatedAt: serverTimestamp()
        });

        alert("Order marked as completed.");

    } catch (error) {
        console.error("Completion error:", error);

        alert("Unable to complete order: " + error.message);
    }
}

// Handle order card actions
if (ordersList) {
    ordersList.addEventListener("click", event => {
        const button = event.target.closest("button[data-action]");

        if (!button || button.disabled) return;

        const orderId = button.dataset.id;
        const action = button.dataset.action;

        if (action === "verify") {
            verifyPayment(orderId);
        }

        if (action === "print") {
            startPrinting(orderId);
        }

        if (action === "complete") {
            completeOrder(orderId);
        }

        if (action === "download-merged") {
            downloadPrintReadyPDF(orderId, button);
        }
    });
}

// Filters
document.querySelectorAll(".filter-btn").forEach(button => {
    button.addEventListener("click", () => {
        document.querySelectorAll(".filter-btn").forEach(item => {
            item.classList.remove("active");
        });

        button.classList.add("active");

        activeFilter = button.dataset.filter;

        renderOrders();
    });
});

// Refresh dashboard
refreshButton?.addEventListener("click", () => {
    updateStats();
    renderOrders();
});

// Operator authentication guard
onAuthStateChanged(auth, user => {
    if (user && user.uid === OPERATOR_UID && !user.isAnonymous) {
        listenToOrders();

    } else {
        if (unsubscribeOrders) {
            unsubscribeOrders();
            unsubscribeOrders = null;
        }

        allOrders = [];

        updateStats();

        if (ordersList) {
            ordersList.innerHTML = "";
        }

        if (emptyState) {
            emptyState.hidden = false;
        }
    }
});
