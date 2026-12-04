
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
let activeFilter = "current";
let unsubscribeOrders = null;

const ordersList = document.getElementById("ordersList");
const emptyState = document.getElementById("emptyState");

const totalOrdersEl = document.getElementById("totalOrders");
const pendingOrdersEl = document.getElementById("pendingOrders");
const printingOrdersEl = document.getElementById("printingOrders");
const completedOrdersEl = document.getElementById("completedOrders");

const todayDate = document.getElementById("todayDate");
const refreshButton = document.getElementById("refreshOrders");


// ==========================================
// UTILITY FUNCTIONS
// ==========================================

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


// Check whether all uploaded documents are available in storage
function hasAllPDFs(order) {
    return Array.isArray(order.documents)
        && order.documents.length > 0
        && order.documents.every(file => Boolean(file.storagePath));
}


// ==========================================
// DASHBOARD STATISTICS
// ==========================================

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


// ==========================================
// ORDER STATUS
// ==========================================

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


// ==========================================
// RENDER DOCUMENTS
// ==========================================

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


// ==========================================
// DAILY TOKEN DISPLAY
// ==========================================

function renderToken(order) {
    return `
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
}


// ==========================================
// RENDER ORDER CARDS
// ==========================================

function renderOrders() {
    if (!ordersList) return;

    let filteredOrders = [...allOrders];

    // CURRENT ORDERS:
    // Show every order until operator marks it completed.
    // Payment status does not affect this filter.
    if (activeFilter === "current") {
        filteredOrders = filteredOrders.filter(order =>
            order.status !== "completed"
        );

    } else if (activeFilter === "pending") {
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

        // Payment pending
        if (order.paymentStatus === "pending") {
            actionHTML = `
                <button
                    class="refresh-button"
                    data-action="verify"
                    data-id="${escapeHTML(order.id)}">

                    Verify Payment
                </button>
            `;

        // Payment verified
        } else if (order.status === "verified") {
            actionHTML = `
                <button
                    class="refresh-button"
                    data-action="print"
                    data-id="${escapeHTML(order.id)}">

                    Start Printing
                </button>
            `;

        // Printing
        } else if (order.status === "printing") {
            actionHTML = `
                <button
                    class="refresh-button"
                    data-action="complete"
                    data-id="${escapeHTML(order.id)}">

                    Mark Completed
                </button>
            `;

        // Completed
        } else if (order.status === "completed") {

            if (order.pdfsDeleted) {
                actionHTML = `
                    <div style="
                        color:#168653;
                        font-weight:600">

                        ✓ Completed
                        <br>
                        <small style="
                            font-weight:400;
                            color:#718078">

                            ✓ Original files deleted
                        </small>
                    </div>
                `;

            } else if (hasAllPDFs(order)) {
                actionHTML = `
                    <div>
                        <span style="
                            color:#168653;
                            font-weight:600">

                            ✓ Completed
                        </span>

                        <br><br>

                        <button
                            class="refresh-button"
                            data-action="cleanup"
                            data-id="${escapeHTML(order.id)}">

                            Retry File Cleanup
                        </button>
                    </div>
                `;

            } else {
                actionHTML = `
                    <span style="color:#168653;font-weight:600">
                        ✓ Completed
                    </span>
                `;
            }

        } else {
            actionHTML = `
                <span style="color:#718078;font-weight:600">
                    Order Received
                </span>
            `;
        }


        // Print-ready PDF download
        const printReadyButton =
            order.paymentStatus === "verified" &&
            order.status !== "completed" &&
            !order.pdfsDeleted &&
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


        // Missing document warning
        const missingPDFMessage =
            order.paymentStatus === "verified" &&
            order.status !== "completed" &&
            !hasAllPDFs(order)
            ? `
                <p style="
                    color:#c77b20;
                    font-size:13px">

                    One or more documents are missing from storage.
                    This order cannot be prepared yet.

                </p>
            `
            : "";


        // Cleanup failure message
        const cleanupErrorMessage =
            order.status === "completed" &&
            !order.pdfsDeleted &&
            order.pdfCleanupError
            ? `
                <p style="
                    color:#c77b20;
                    font-size:13px">

                    File cleanup failed:
                    ${escapeHTML(order.pdfCleanupError)}

                </p>
            `
            : "";


        card.innerHTML = `
            <div style="
                display:flex;
                justify-content:space-between;
                align-items:flex-start;
                gap:15px;
                flex-wrap:wrap">

                <div>
                    ${renderToken(order)}

                    <br>

                    <span style="
                        font-size:13px;
                        color:#718078">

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

                    <span style="
                        font-size:13px;
                        color:#718078">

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

            ${cleanupErrorMessage}
        `;

        ordersList.appendChild(card);
    });
}


// ==========================================
// LIVE FIRESTORE LISTENER
// ==========================================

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


// ==========================================
// VERIFY PAYMENT
// ==========================================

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


// ==========================================
// DOWNLOAD PRINT-READY MERGED PDF
// ==========================================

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

    if (order.status === "completed" || order.pdfsDeleted) {
        alert("This order has already been completed.");
        return;
    }

    const documents = Array.isArray(order.documents)
        ? order.documents
        : [];

    if (!documents.length || !hasAllPDFs(order)) {
        alert("One or more original documents are missing.");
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

        mergedPDF.setTitle(`Print Scanner Order ${order.id}`);
        mergedPDF.setCreator("Print Scanner");

        let totalGeneratedPages = 0;

        // A4 dimensions in PDF points. Images are fitted without distortion.
        const A4_WIDTH = 595.28;
        const A4_HEIGHT = 841.89;

        // Process documents in upload order
        for (let fileIndex = 0; fileIndex < documents.length; fileIndex++) {
            const file = documents[fileIndex];

            if (
                !Number.isInteger(file.sets) ||
                file.sets < 1 ||
                file.sets > 50
            ) {
                throw new Error(
                    `Invalid set count for ${file.fileName}`
                );
            }

            if (button) {
                button.textContent =
                    `Downloading ${fileIndex + 1}/${documents.length}...`;
            }

            // Download original PDF or image from Supabase Storage
            const { data, error } = await supabase.storage
                .from(BUCKET_NAME)
                .download(file.storagePath);

            if (error) throw error;

            if (!data) {
                throw new Error(`Could not retrieve ${file.fileName}`);
            }

            const originalBytes = await data.arrayBuffer();

            const extension = String(file.fileName || "")
                .split(".")
                .pop()
                .toLowerCase();

            // New orders store fileType; extension/MIME fallbacks support
            // older order records and existing PDF orders.
            const fileType = file.fileType ||
                (
                    file.mimeType === "application/pdf" || extension === "pdf"
                        ? "pdf"
                        : file.mimeType === "image/png" || extension === "png"
                            ? "png"
                            : file.mimeType === "image/jpeg" ||
                              ["jpg", "jpeg"].includes(extension)
                                ? "jpg"
                                : null
                );

            if (!fileType) {
                throw new Error(
                    `Unsupported file type for ${file.fileName}. Only PDF, JPG, JPEG and PNG are supported.`
                );
            }

            // ---------------- PDF DOCUMENT ----------------

            if (fileType === "pdf") {
                const sourcePDF = await PDFDocument.load(originalBytes);

                const sourcePageIndices = sourcePDF.getPageIndices();

                if (!sourcePageIndices.length) {
                    throw new Error(
                        `${file.fileName} contains no pages.`
                    );
                }

                // Duplicate complete PDF for every requested set
                for (
                    let setNumber = 0;
                    setNumber < file.sets;
                    setNumber++
                ) {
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

            // ---------------- JPG / PNG IMAGE ----------------

            else if (fileType === "jpg" || fileType === "png") {
                let embeddedImage;

                try {
                    embeddedImage = fileType === "png"
                        ? await mergedPDF.embedPng(originalBytes)
                        : await mergedPDF.embedJpg(originalBytes);

                } catch (imageError) {
                    throw new Error(
                        `Could not process image ${file.fileName}. Please check that it is a valid JPG or PNG image.`
                    );
                }

                const imageWidth = embeddedImage.width;
                const imageHeight = embeddedImage.height;

                if (!imageWidth || !imageHeight) {
                    throw new Error(
                        `Invalid image dimensions: ${file.fileName}`
                    );
                }

                // Fit image inside A4 without stretching or cropping
                const scale = Math.min(
                    A4_WIDTH / imageWidth,
                    A4_HEIGHT / imageHeight
                );

                const displayWidth = imageWidth * scale;
                const displayHeight = imageHeight * scale;

                // Center image on the A4 page
                const x = (A4_WIDTH - displayWidth) / 2;
                const y = (A4_HEIGHT - displayHeight) / 2;

                // Each image is one A4 PDF page per requested set.
                for (
                    let setNumber = 0;
                    setNumber < file.sets;
                    setNumber++
                ) {
                    if (button) {
                        button.textContent =
                            `Preparing ${file.fileName} — Set ${setNumber + 1}/${file.sets}`;
                    }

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

                    totalGeneratedPages++;
                }
            }

            else {
                throw new Error(
                    `Unsupported file type: ${file.fileName}`
                );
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
        link.download = `Print_Scanner_Order_${order.id}.pdf`;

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


// ==========================================
// AUTOMATIC FILE CLEANUP
// ==========================================

async function cleanupOrderPDFs(orderId, button = null) {
    const order = allOrders.find(item => item.id === orderId);

    if (!order) {
        alert("Order not found.");
        return;
    }

    if (order.status !== "completed") {
        alert("Only completed orders can be cleaned up.");
        return;
    }

    if (order.pdfsDeleted) {
        alert("Original files have already been deleted.");
        return;
    }

    const paths = (order.documents || [])
        .map(file => file.storagePath)
        .filter(Boolean);

    if (!paths.length) {
        alert("No stored documents found for this order.");
        return;
    }

    const originalText = button?.textContent || "Retry File Cleanup";

    if (button) {
        button.disabled = true;
        button.textContent = "Deleting original files...";
    }

    try {
        // Delete original documents from Supabase Storage
        const { data, error } = await supabase.storage
            .from(BUCKET_NAME)
            .remove(paths);

        if (error) throw error;

        // Preserve order history in Firestore
        await updateDoc(doc(db, "orders", orderId), {
            pdfsDeleted: true,
            pdfsDeletedAt: serverTimestamp(),
            pdfCleanupError: null
        });

        alert(
            "File cleanup successful! ✓\n\n" +
            "Token: " + (order.token || "N/A") + "\n" +
            "Deleted files: " + paths.length + "\n\n" +
            "Order history is safely preserved."
        );

    } catch (error) {
        console.error("File cleanup failed:", error);

        // Save cleanup failure for retry
        try {
            await updateDoc(doc(db, "orders", orderId), {
                pdfCleanupError: error.message
            });

        } catch (updateError) {
            console.error("Could not save cleanup error:", updateError);
        }

        alert(
            "Order is completed, but original file deletion failed.\n\n" +
            error.message +
            "\n\nYou can retry cleanup from the dashboard."
        );

    } finally {
        if (button) {
            button.disabled = false;
            button.textContent = originalText;
        }
    }
}


// ==========================================
// START PRINTING
// ==========================================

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


// ==========================================
// COMPLETE ORDER + AUTOMATIC CLEANUP
// ==========================================

async function completeOrder(orderId) {
    const order = allOrders.find(item => item.id === orderId);

    if (!order) return;

    const confirmed = confirm(
        "Mark this order as completed?\n\n" +
        "Token: " + (order.token || "Not assigned") + "\n" +
        "Student: " + order.studentName + "\n" +
        "Amount: ₹" + order.amount + "\n\n" +
        "After completion, original uploaded files will be deleted from storage."
    );

    if (!confirmed) return;

    try {
        // First save completed status in Firestore
        await updateDoc(doc(db, "orders", orderId), {
            status: "completed",
            updatedAt: serverTimestamp()
        });

        // Update local order immediately so cleanup can proceed
        order.status = "completed";

        updateStats();
        renderOrders();

        alert("Order completed! Starting original file cleanup...");

        // Then delete original uploaded files
        await cleanupOrderPDFs(orderId);

    } catch (error) {
        console.error("Completion error:", error);

        alert("Unable to complete order: " + error.message);
    }
}


// ==========================================
// ORDER CARD ACTION HANDLER
// ==========================================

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

        if (action === "cleanup") {
            cleanupOrderPDFs(orderId, button);
        }
    });
}


// ==========================================
// FILTERS
// ==========================================

document.querySelectorAll(".filter-btn").forEach(button => {

    // Set Current Orders as selected by default
    button.classList.toggle(
        "active",
        button.dataset.filter === activeFilter
    );

    button.addEventListener("click", () => {

        document.querySelectorAll(".filter-btn").forEach(item => {
            item.classList.remove("active");
        });

        button.classList.add("active");

        activeFilter = button.dataset.filter;

        renderOrders();
    });
});


// ==========================================
// REFRESH DASHBOARD
// ==========================================

refreshButton?.addEventListener("click", () => {
    updateStats();
    renderOrders();
});


// ==========================================
// OPERATOR AUTHENTICATION GUARD
// ==========================================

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
