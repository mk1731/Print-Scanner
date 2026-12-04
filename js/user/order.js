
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

import { createSupabaseClient } from "../config/supabase-config.js";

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

const PRICE_PER_PAGE = {
    bw: 2,
    color: 5
};

const MAX_FILE_SIZE = 50 * 1024 * 1024;

let isProcessing = false;


// ---------------- HELPERS ----------------

function safeFileName(name) {
    return name.replace(/[^a-zA-Z0-9._-]/g, "_");
}

// Identify supported file types
function getFileMimeType(file) {
    if (!file) return null;

    const extension = file.name.split(".").pop().toLowerCase();

    if (
        extension === "pdf" &&
        (!file.type || file.type === "application/pdf")
    ) {
        return {
            fileType: "pdf",
            mimeType: "application/pdf"
        };
    }

    if (
        ["jpg", "jpeg"].includes(extension) &&
        (!file.type || file.type === "image/jpeg")
    ) {
        return {
            fileType: "jpg",
            mimeType: "image/jpeg"
        };
    }

    if (
        extension === "png" &&
        (!file.type || file.type === "image/png")
    ) {
        return {
            fileType: "png",
            mimeType: "image/png"
        };
    }

    return null;
}

function validateOrder(name, files, printType) {

    if (!name) {
        throw new Error("Please enter your name.");
    }

    if (!files.length) {
        throw new Error("Please upload a PDF or image file.");
    }

    if (!PRICE_PER_PAGE[printType]) {
        throw new Error("Please select a valid print type.");
    }

    for (const item of files) {

        const file = item.file;
        const fileInfo = getFileMimeType(file);

        if (!fileInfo) {
            throw new Error(
                `${file?.name || "File"} is not supported. Only PDF, JPG, JPEG and PNG files are allowed.`
            );
        }

        if (file.size > MAX_FILE_SIZE) {
            throw new Error(
                `${file.name} exceeds the 50 MB limit.`
            );
        }

        if (file.size === 0) {
            throw new Error(
                `${file.name} is empty.`
            );
        }

        if (!Number.isInteger(item.pages) || item.pages < 1) {
            throw new Error(
                `Invalid page count: ${file.name}`
            );
        }

        if (
            !Number.isInteger(item.sets) ||
            item.sets < 1 ||
            item.sets > 50
        ) {
            throw new Error(
                "Sets must be between 1 and 50."
            );
        }

        // An image must count as exactly one page
        if (
            fileInfo.fileType !== "pdf" &&
            item.pages !== 1
        ) {
            throw new Error(
                `${file.name} must count as one printable page.`
            );
        }
    }
}


// ---------------- DIRECT REST DOCUMENT UPLOAD ----------------

async function uploadDocument(file, uid, batchId, index) {

    const fileInfo = getFileMimeType(file);

    if (!fileInfo) {
        throw new Error(
            `Unsupported file format: ${file.name}`
        );
    }

    const fileName =
        `${String(index + 1).padStart(2, "0")}_${safeFileName(file.name)}`;

    const storagePath =
        `${uid}/${batchId}/${fileName}`;

    const user = studentAuth.currentUser;

    if (!user) {
        throw new Error("Firebase user is not authenticated.");
    }

    // Get fresh Firebase ID token
    const token = await user.getIdToken(true);

    if (!token) {
        throw new Error("Firebase ID token is missing.");
    }

    // Encode individual path segments, preserving folder structure
    const encodedPath = storagePath
        .split("/")
        .map(segment => encodeURIComponent(segment))
        .join("/");

    const uploadURL =
        `${SUPABASE_URL}/storage/v1/object/${BUCKET_NAME}/${encodedPath}`;

    console.log("Starting direct REST document upload:", {
        fileName,
        fileSize: file.size,
        fileType: fileInfo.fileType,
        mimeType: fileInfo.mimeType,
        storagePath,
        tokenAvailable: Boolean(token),
        online: navigator.onLine
    });

    let response;

    try {

        response = await fetch(uploadURL, {
            method: "POST",

            headers: {
                "apikey": SUPABASE_KEY,
                "Authorization": `Bearer ${token}`,
                "Content-Type": fileInfo.mimeType,
                "Cache-Control": "3600",
                "x-upsert": "false"
            },

            body: file
        });

    } catch (error) {

        console.error("Supabase network request failed:", {
            name: error.name,
            message: error.message,
            fileName,
            online: navigator.onLine
        });

        throw new Error(
            `Could not connect to Supabase while uploading ${file.name}. ${error.message}`
        );
    }

    const responseText = await response.text();

    let responseData;

    try {
        responseData = responseText
            ? JSON.parse(responseText)
            : {};
    } catch {
        responseData = {
            rawResponse: responseText
        };
    }

    console.log("Supabase upload HTTP response:", {
        status: response.status,
        ok: response.ok,
        response: responseData
    });

    if (!response.ok) {

        const message =
            responseData.message ||
            responseData.error ||
            responseData.rawResponse ||
            "Unknown Supabase upload error";

        throw new Error(
            `Supabase upload failed (${response.status}): ${message}`
        );
    }

    console.log("Document upload successful:", storagePath);

    return {
        storagePath,
        fileType: fileInfo.fileType,
        mimeType: fileInfo.mimeType
    };
}


// ---------------- DIRECT REST CLEANUP ----------------

async function cleanupUploadedPDFs(paths) {

    if (!paths.length) return;

    try {

        const user = studentAuth.currentUser;

        if (!user) return;

        const token = await user.getIdToken(true);

        const response = await fetch(
            `${SUPABASE_URL}/storage/v1/object/${BUCKET_NAME}`,
            {
                method: "DELETE",

                headers: {
                    "apikey": SUPABASE_KEY,
                    "Authorization": `Bearer ${token}`,
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({
                    prefixes: paths
                })
            }
        );

        const result = await response.text();

        console.log("Document cleanup response:", {
            status: response.status,
            response: result
        });

        if (!response.ok) {
            console.error(
                "Uploaded document cleanup failed:",
                response.status,
                result
            );
        }

    } catch (error) {
        console.error("Document cleanup network error:", error);
    }
}


// ---------------- DAILY TOKEN ----------------

async function generateDailyToken() {

    const { data, error } = await supabase.rpc(
        "generate_daily_token"
    );

    if (error) {

        console.error("Daily token error:", error);

        throw new Error(
            "Token generation failed: " + error.message
        );
    }

    if (
        typeof data !== "string" ||
        !data.includes("/")
    ) {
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

        // Read form data

        const studentName =
            document.getElementById("studentName")?.value.trim();

        const files = window.selectedPDFs || [];

        const printType = document.querySelector(
            'input[name="printType"]:checked'
        )?.value;

        validateOrder(studentName, files, printType);


        // Calculate amount

        const totalPages = files.reduce(
            (sum, item) =>
                sum + item.pages * item.sets,
            0
        );

        const totalSets = files.reduce(
            (sum, item) => sum + item.sets,
            0
        );

        const totalAmount =
            totalPages * PRICE_PER_PAGE[printType];


        // Firebase authentication

        button.textContent = "Connecting to Firebase...";

        let user = studentAuth.currentUser;

        if (!user || !user.isAnonymous) {

            const result = await signInAnonymously(
                studentAuth
            );

            user = result.user;
        }

        await user.getIdToken(true);

        console.log(
            "Firebase authentication successful:",
            user.uid
        );


        // Upload original PDF and image files directly through REST

        const batchId = crypto.randomUUID();

        const documents = [];

        for (let i = 0; i < files.length; i++) {

            const item = files[i];

            const fileInfo = getFileMimeType(item.file);

            const displayType =
                fileInfo.fileType === "pdf"
                    ? "PDF"
                    : fileInfo.fileType.toUpperCase();

            button.textContent =
                `Uploading ${displayType} ${i + 1}/${files.length}...`;

            const uploadResult = await uploadDocument(
                item.file,
                user.uid,
                batchId,
                i
            );

            uploadedPaths.push(uploadResult.storagePath);

            documents.push({
                fileName: item.file.name,
                fileType: uploadResult.fileType,
                mimeType: uploadResult.mimeType,
                pages: item.pages,
                sets: item.sets,
                printablePages: item.pages * item.sets,
                storagePath: uploadResult.storagePath
            });
        }


        // Generate daily token

        button.textContent = "Generating token...";

        const token = await generateDailyToken();


        // Save order in Firestore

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

                // Payment is NOT automatically verified
                paymentStatus: "pending",
                status: "pending",

                createdAt: serverTimestamp()
            }
        );

        orderSaved = true;

        console.log(
            "Order saved successfully:",
            orderRef.id
        );


        // Payment details

        const payment = getPaymentDetails({
            amount: totalAmount,
            orderId: orderRef.id,
            token
        });


        // Show order confirmation

        alert(
            "YOUR ORDER IS READY!\n\n" +
            "Hello " + studentName + "!\n\n" +
            "Token: " + token + "\n" +
            "Documents: " + documents.length + "\n" +
            "Printable pages: " + totalPages + "\n" +
            "Print type: " + printType.toUpperCase() + "\n" +
            "Rate per page: ₹" + PRICE_PER_PAGE[printType] + "\n" +
            "Amount: ₹" + totalAmount + "\n\n" +
            "UPI ID: " + payment.upiId + "\n" +
            "Order ID: " + orderRef.id + "\n\n" +
            "After returning from payment, click DONE."
        );


        // Change button to Done before opening UPI

        button.dataset.orderReady = "true";
        button.disabled = false;
        button.textContent = "Done";


        // Launch UPI payment

        launchUPIPayment({
            amount: totalAmount,
            orderId: orderRef.id,
            token
        });

    } catch (error) {

        console.error("ORDER FAILURE:", error);

        // Delete uploaded files if order was not saved
        if (!orderSaved) {
            await cleanupUploadedPDFs(uploadedPaths);
        }

        alert(
            "Order failed:\n\n" +
            (error.message || "Unknown error")
        );

    } finally {

        isProcessing = false;

        // Do not reset the button after a successful order
        if (button.dataset.orderReady !== "true") {
            button.disabled = false;
            button.textContent = originalText;
        }
    }
}


// ---------------- PLACE ORDER BUTTON ----------------

const placeOrderButton =
    document.getElementById("placeOrder");

if (placeOrderButton) {

    placeOrderButton.addEventListener("click", event => {

        event.preventDefault();

        // Done means reload to place another order.
        // It does NOT verify payment.
        if (placeOrderButton.dataset.orderReady === "true") {
            window.location.reload();
            return;
        }

        createOrder(placeOrderButton);

    });
}

console.log(
    "Print Scanner PDF and image order system loaded with direct REST uploads."
);
