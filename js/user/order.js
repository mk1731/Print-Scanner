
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

const studentApp = initializeApp(app.options, "studentApp");
const studentAuth = getAuth(studentApp);
const studentDB = getFirestore(studentApp);

const supabase = createSupabaseClient(studentAuth);

const PRICE_PER_PAGE = 2;
const BUCKET_NAME = "xerox-pdfs";
const MAX_FILE_SIZE = 50 * 1024 * 1024;

const placeOrderButton = document.getElementById("placeOrder");

function safeFileName(name) {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_");
}

async function uploadPDF(file, uid, batchId, index) {
  const fileName =
    `${String(index + 1).padStart(2, "0")}_${safeFileName(file.name)}`;

  const storagePath = `${uid}/${batchId}/${fileName}`;

  const { error } = await supabase.storage
    .from(BUCKET_NAME)
    .upload(storagePath, file, {
      contentType: "application/pdf",
      upsert: false
    });

  if (error) throw error;

  return storagePath;
}

// Generate a unique daily token using Supabase PostgreSQL
async function generateDailyToken() {
  const { data, error } = await supabase.rpc("generate_daily_token");

  if (error) {
    console.error("SUPABASE TOKEN ERROR:", {
      message: error.message,
      code: error.code,
      details: error.details,
      hint: error.hint
    });

    throw new Error(
      `Token error: ${error.message} | Code: ${error.code || "N/A"}`
    );
  }

  console.log("Generated token:", data);

  if (typeof data !== "string" || !data.includes("/")) {
    throw new Error("Invalid token received: " + JSON.stringify(data));
  }

  return data;
}

async function createOrder() {
  const studentName =
    document.getElementById("studentName")?.value.trim();

  const files = window.selectedPDFs || [];

  const printType = document.querySelector(
    'input[name="printType"]:checked'
  )?.value;

  if (!studentName) return alert("Please enter your name.");
  if (!files.length) return alert("Please upload a PDF.");
  if (!printType) return alert("Select a print type.");

  for (const item of files) {
    if (!item.file || item.file.type !== "application/pdf") {
      return alert("Only PDF files are allowed.");
    }

    if (item.file.size > MAX_FILE_SIZE) {
      return alert(`${item.file.name} exceeds 50 MB.`);
    }

    if (!Number.isInteger(item.sets) || item.sets < 1 || item.sets > 50) {
      return alert("Sets must be between 1 and 50.");
    }
  }

  const totalPages = files.reduce(
    (sum, item) => sum + item.pages * item.sets, 0
  );

  const totalSets = files.reduce(
    (sum, item) => sum + item.sets, 0
  );

  const totalAmount = totalPages * PRICE_PER_PAGE;
  const originalText = placeOrderButton.textContent;
  const uploadedPaths = [];

  placeOrderButton.disabled = true;

  try {
    placeOrderButton.textContent = "Connecting...";

    let user = studentAuth.currentUser;

    if (!user || !user.isAnonymous) {
      const result = await signInAnonymously(studentAuth);
      user = result.user;
    }

    await user.getIdToken(true);

    const batchId = crypto.randomUUID();
    const documents = [];

    // Upload PDFs
    for (let i = 0; i < files.length; i++) {
      const item = files[i];

      placeOrderButton.textContent =
        `Uploading PDF ${i + 1}/${files.length}...`;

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

    // Generate token after successful uploads
    placeOrderButton.textContent = "Generating token...";

    const token = await generateDailyToken();

    // Save order in Firestore
    placeOrderButton.textContent = "Saving order...";

    const orderData = {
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
    };

    const orderRef = await addDoc(
      collection(studentDB, "orders"),
      orderData
    );

    alert(
      `Order placed successfully! 🎉\n\n` +
      `Your Token: ${token}\n` +
      `Order ID: ${orderRef.id}\n` +
      `Total pages: ${totalPages}\n` +
      `Amount: ₹${totalAmount}`
    );

  } catch (error) {
    console.error("Order creation failed:", error);

    if (uploadedPaths.length) {
      const { error: cleanupError } = await supabase.storage
        .from(BUCKET_NAME)
        .remove(uploadedPaths);

      if (cleanupError) {
        console.error("Cleanup failed:", cleanupError);
      }
    }

    alert("Order failed: " + (error.message || error));

  } finally {
    placeOrderButton.disabled = false;
    placeOrderButton.textContent = originalText;
  }
}

if (placeOrderButton) {
  placeOrderButton.addEventListener("click", createOrder);
}
