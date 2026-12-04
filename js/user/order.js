
import { app } from "../config/firebase-config.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import {
    getAuth,
    signInAnonymously
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import {
    getFirestore,
    collection,
    addDoc,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

import { createSupabaseClient } from "../config/supabase-config.js";
import { launchUPIPayment, getPaymentDetails } from "./payment.js";

const studentApp = initializeApp(app.options, "studentApp");
const studentAuth = getAuth(studentApp);
const studentDB = getFirestore(studentApp);
const supabase = createSupabaseClient(studentAuth);

const PRICE_PER_PAGE = 2;
const BUCKET_NAME = "xerox-pdfs";
const MAX_FILE_SIZE = 50 * 1024 * 1024;

let isProcessing = false;

function safeFileName(name) {
    return name.replace(/[^a-zA-Z0-9._-]/g, "_");
}


async function uploadPDF(file, uid, batchId, index) {
    const fileName =
        `${String(index + 1).padStart(2, "0")}_${safeFileName(file.name)}`;

    const storagePath = `${uid}/${batchId}/${fileName}`;

    try {
        const { data, error } = await supabase.storage
            .from(BUCKET_NAME)
            .upload(storagePath, file, {
                contentType: "application/pdf",
                upsert: false
            });

        if (error) {
            console.error("Supabase upload response:", error);

            throw new Error(
                `Supabase ${error.statusCode || error.status || ""}: ${error.message}`
            );
        }

        console.log("PDF uploaded successfully:", data);

        return storagePath;

    } catch (error) {
        console.error("PDF upload network error:", error);

        throw new Error(
            "PDF upload failed: " +
            (error.message || "Unknown network error")
        );
    }
}


async function generateDailyToken() {
    const { data, error } = await supabase.rpc("generate_daily_token");

    if (error) throw new Error(error.message);

    if (typeof data !== "string" || !data.includes("/")) {
        throw new Error("Invalid daily token.");
    }

    return data;
}

function validateOrder(name, files, printType) {
    if (!name) throw new Error("Please enter your name.");
    if (!files.length) throw new Error("Please upload a PDF.");
    if (!printType) throw new Error("Please select print type.");

    for (const item of files) {
        if (!item.file || item.file.type !== "application/pdf") {
            throw new Error("Only PDF files are allowed.");
        }

        if (item.file.size > MAX_FILE_SIZE) {
            throw new Error(`${item.file.name} exceeds 50 MB.`);
        }

        if (!Number.isInteger(item.pages) || item.pages < 1) {
            throw new Error("Invalid PDF page count.");
        }

        if (!Number.isInteger(item.sets) || item.sets < 1 || item.sets > 50) {
            throw new Error("Sets must be between 1 and 50.");
        }
    }
}

async function createOrder(button) {
    if (isProcessing) return;

    isProcessing = true;
    button.disabled = true;

    const originalText = button.textContent;
    const uploadedPaths = [];
    let orderSaved = false;

    try {
        const studentName =
            document.getElementById("studentName")?.value.trim();

        const files = window.selectedPDFs || [];

        const printType = document.querySelector(
            'input[name="printType"]:checked'
        )?.value;

        validateOrder(studentName, files, printType);

        const totalPages = files.reduce(
            (sum, item) => sum + item.pages * item.sets, 0
        );

        const totalSets = files.reduce(
            (sum, item) => sum + item.sets, 0
        );

        const totalAmount = totalPages * PRICE_PER_PAGE;

        button.textContent = "Connecting...";

        let user = studentAuth.currentUser;

        if (!user || !user.isAnonymous) {
            const result = await signInAnonymously(studentAuth);
            user = result.user;
        }

        await user.getIdToken(true);

        const batchId = crypto.randomUUID();
        const documents = [];

        for (let i = 0; i < files.length; i++) {
            button.textContent = `Uploading PDF ${i + 1}/${files.length}...`;

            const item = files[i];

            const storagePath = await uploadPDF(
                item.file,
                user.uid,
                batchId,
                i
            );

            uploadedPaths.push(storagePath);

            documents.push({
                fileName: item.file.name,
                pages: item.pages,
                sets: item.sets,
                printablePages: item.pages * item.sets,
                storagePath
            });
        }

        button.textContent = "Generating token...";

        const token = await generateDailyToken();

        button.textContent = "Saving order...";

        const orderRef = await addDoc(
            collection(studentDB, "orders"),
            {
                token,
                ownerUid: user.uid,
                studentName,
                documents,
                documentCount: documents.length,
                totalPages,
                totalSets,
                printType,
                amount: totalAmount,
                paymentStatus: "pending",
                status: "pending",
                createdAt: serverTimestamp()
            }
        );

        orderSaved = true;

        console.log("Order saved:", orderRef.id);

        const payment = getPaymentDetails({
            amount: totalAmount,
            orderId: orderRef.id,
            token
        });

        // Visible confirmation and payment details
        alert(
            "YOUR ORDER IS READY!\n\n" +
            "Hello " + studentName + "!\n\n" +
            "Token: " + token + "\n" +
            "Documents: " + documents.length + "\n" +
            "Printable pages: " + totalPages + "\n" +
            "Print type: " + printType.toUpperCase() + "\n" +
            "Amount: ₹" + totalAmount + "\n\n" +
            "UPI ID: " + payment.upiId + "\n" +
            "Order ID: " + orderRef.id + "\n\n" +
            "Press OK to continue to UPI payment."
        );

        button.textContent = "Opening UPI...";

        // Attempt UPI app launch
        try {
            launchUPIPayment({
                amount: totalAmount,
                orderId: orderRef.id,
                token
            });
        } catch (paymentError) {
            console.error("UPI launch error:", paymentError);

            alert(
                "Order saved, but UPI app could not open.\n\n" +
                "UPI ID: " + payment.upiId + "\n" +
                "Amount: ₹" + payment.amount + "\n" +
                "Order ID: " + payment.orderId
            );
        }

    } catch (error) {
        console.error("Order failed:", error);

        if (!orderSaved && uploadedPaths.length) {
            const { error: cleanupError } = await supabase.storage
                .from(BUCKET_NAME)
                .remove(uploadedPaths);

            if (cleanupError) {
                console.error("PDF cleanup failed:", cleanupError);
            }
        }

        alert("Order failed: " + (error.message || error));

    } finally {
        isProcessing = false;
        button.disabled = false;
        button.textContent = originalText;
    }
}

// Capture the button click before other handlers
document.addEventListener("click", (event) => {
    const target = event.target;

    if (!(target instanceof Element)) return;

    const button = target.closest("#placeOrder");

    if (!button) return;

    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();

    createOrder(button);
}, true);

console.log("Xerox Scanner payment system loaded.");
