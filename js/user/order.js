
import { app } from "../config/firebase-config.js";

import {
    initializeApp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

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

import {
    createSupabaseClient
} from "../config/supabase-config.js";

import {
    launchUPIPayment,
    getPaymentDetails
} from "./payment.js";

// ---------------- CONFIGURATION ----------------

const studentApp = initializeApp(app.options, "studentApp");

const studentAuth = getAuth(studentApp);
const studentDB = getFirestore(studentApp);

const supabase = createSupabaseClient(studentAuth);

const SUPABASE_URL =
    "https://pgvvwryjzhefgrrmhaiz.supabase.co";

const SUPABASE_KEY =
    "sb_publishable_JH37kCre3lHzpcF7pvP2_A_6XNPGTcL";

const BUCKET_NAME = "xerox-pdfs";
const PRICE_PER_PAGE = 2;
const MAX_FILE_SIZE = 50 * 1024 * 1024;

let isProcessing = false;

// ---------------- HELPERS ----------------

function safeFileName(name) {
    return name.replace(/[^a-zA-Z0-9._-]/g, "_");
}

function isPDF(file) {
    return file && (
        file.type === "application/pdf" ||
        file.name.toLowerCase().endsWith(".pdf")
    );
}

function validateOrder(name, files, printType) {
    if (!name) {
        throw new Error("Please enter your name.");
    }

    if (!files.length) {
        throw new Error("Please upload a PDF.");
    }

    if (!printType) {
        throw new Error("Please select print type.");
    }

    for (const item of files) {
        if (!isPDF(item.file)) {
            throw new Error("Only PDF files are allowed.");
        }

        if (item.file.size > MAX_FILE_SIZE) {
            throw new Error(
                `${item.file.name} exceeds the 50 MB limit.`
            );
        }

        if (!Number.isInteger(item.pages) || item.pages < 1) {
            throw new Error(
                `Invalid PDF page count: ${item.file.name}`
            );
        }

        if (!Number.isInteger(item.sets) ||
            item.sets < 1 ||
            item.sets > 50) {
            throw new Error("Sets must be between 1 and 50.");
        }
    }
}

// ---------------- STORAGE DIAGNOSTIC ----------------

async function diagnoseStorageConnection() {
    const user = studentAuth.currentUser;

    if (!user) {
        throw new Error("Firebase user is not authenticated.");
    }

    const token = await user.getIdToken(true);

    console.log("========== STORAGE DIAGNOSTIC ==========");
    console.log("Online:", navigator.onLine);
    console.log("Firebase UID:", user.uid);
    console.log("Firebase token available:", Boolean(token));
    console.log("Supabase URL:", SUPABASE_URL);
    console.log("Bucket:", BUCKET_NAME);

    try {
        const response = await fetch(
            `${SUPABASE_URL}/storage/v1/object/info/${BUCKET_NAME}/${encodeURIComponent(user.uid)}/connection-test.pdf`,
            {
                method: "GET",
                headers: {
                    "apikey": SUPABASE_KEY,
                    "Authorization": `Bearer ${token}`
                }
            }
        );

        const responseText = await response.text();

        console.log("Storage diagnostic HTTP status:", response.status);
        console.log("Storage diagnostic response:", responseText);

        console.log(
            "Storage server reachable:",
            true
        );

        return {
            reachable: true,
            status: response.status
        };

    } catch (error) {
        console.error("STORAGE NETWORK DIAGNOSTIC FAILED:", {
            name: error.name,
            message: error.message,
            online: navigator.onLine
        });

        return {
            reachable: false,
            message: error.message
        };
    }
}

// ---------------- PDF UPLOAD ----------------

async function uploadPDF(file, uid, batchId, index) {
    const fileName =
        `${String(index + 1).padStart(2, "0")}_${safeFileName(file.name)}`;

    const storagePath =
        `${uid}/${batchId}/${fileName}`;

    console.log("Starting upload:", {
        fileName,
        fileSize: file.size,
        fileType: file.type,
        storagePath
    });

    const diagnostic = await diagnoseStorageConnection();

    if (!diagnostic.reachable) {
        console.warn(
            "Storage diagnostic could not reach server. Trying actual upload anyway."
        );
    }

    try {
        const { data, error } = await supabase.storage
            .from(BUCKET_NAME)
            .upload(storagePath, file, {
                contentType: "application/pdf",
                cacheControl: "3600",
                upsert: false
            });

        if (error) {
            console.error("SUPABASE STORAGE ERROR:", {
                message: error.message,
                status: error.status,
                statusCode: error.statusCode,
                name: error.name
            });

            throw new Error(
                `Supabase: ${error.message} (Status: ${error.status || "No HTTP response"})`
            );
        }

        console.log("PDF UPLOAD SUCCESS:", data);

        return storagePath;

    } catch (error) {
        console.error("FINAL PDF UPLOAD ERROR:", error);

        if (error.message === "Failed to fetch") {
            throw new Error(
                "Browser could not reach Supabase Storage. Check the Storage diagnostic logs."
            );
        }

        throw error;
    }
}

// ---------------- DAILY TOKEN ----------------

async function generateDailyToken() {
    const { data, error } = await supabase.rpc(
        "generate_daily_token"
    );

    if (error) {
        console.error("TOKEN GENERATION ERROR:", error);

        throw new Error(
            "Token generation failed: " + error.message
        );
    }

    if (typeof data !== "string" || !data.includes("/")) {
        throw new Error("Invalid daily token.");
    }

    return data;
}

// ---------------- CREATE ORDER ----------------

async function createOrder(button) {
    if (isProcessing) return;

    isProcessing = true;

    const originalText = button.textContent;

    button.disabled = true;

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
            (sum, item) => sum + item.pages * item.sets,
            0
        );

        const totalSets = files.reduce(
            (sum, item) => sum + item.sets,
            0
        );

        const totalAmount =
            totalPages * PRICE_PER_PAGE;

        // FIREBASE AUTHENTICATION

        button.textContent = "Connecting to Firebase...";

        let user = studentAuth.currentUser;

        if (!user || !user.isAnonymous) {
            const result =
                await signInAnonymously(studentAuth);

            user = result.user;
        }

        await user.getIdToken(true);

        console.log("Firebase authentication successful:", user.uid);

        // UPLOAD PDFs

        const batchId = crypto.randomUUID();

        const documents = [];

        for (let i = 0; i < files.length; i++) {
            button.textContent =
                `Uploading PDF ${i + 1}/${files.length}...`;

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

        // GENERATE TOKEN

        button.textContent = "Generating token...";

        const token = await generateDailyToken();

        // SAVE FIRESTORE ORDER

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

        console.log("ORDER SAVED:", orderRef.id);

        // PAYMENT

        const payment = getPaymentDetails({
            amount: totalAmount,
            orderId: orderRef.id,
            token
        });

        alert(
            "YOUR ORDER IS READY!\n\n" +
            "Hello " + studentName + "!\n\n" +
            "Token: " + token + "\n" +
            "Documents: " + documents.length + "\n" +
            "Printable pages: " + totalPages + "\n" +
            "Print type: " + printType.toUpperCase() + "\n" +
            "Amount: ₹" + totalAmount + "\n\n" +
            "UPI ID: " + payment.upiId + "\n" +
            "Order ID: " + orderRef.id
        );

        button.textContent = "Opening UPI...";

        launchUPIPayment({
            amount: totalAmount,
            orderId: orderRef.id,
            token
        });

    } catch (error) {
        console.error("ORDER FAILURE:", error);

        if (!orderSaved && uploadedPaths.length > 0) {
            try {
                const { error: cleanupError } =
                    await supabase.storage
                        .from(BUCKET_NAME)
                        .remove(uploadedPaths);

                if (cleanupError) {
                    console.error(
                        "CLEANUP ERROR:",
                        cleanupError
                    );
                }
            } catch (cleanupError) {
                console.error(
                    "CLEANUP EXCEPTION:",
                    cleanupError
                );
            }
        }

        alert(
            "Order failed:\n\n" +
            (error.message || "Unknown error")
        );

    } finally {
        isProcessing = false;

        button.disabled = false;
        button.textContent = originalText;
    }
}

// ---------------- BUTTON EVENT ----------------

const placeOrderButton =
    document.getElementById("placeOrder");

if (placeOrderButton) {
    placeOrderButton.addEventListener("click", event => {
        event.preventDefault();

        createOrder(placeOrderButton);
    });
}

console.log("Xerox Scanner order system loaded.");
