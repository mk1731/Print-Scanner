
import { app } from "../config/firebase-config.js";

import {
    initializeApp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import {
    getAuth,
    signInAnonymously
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

const studentApp =
    initializeApp(app.options, "studentApp");

const studentAuth = getAuth(studentApp);

const SUPABASE_URL =
    "https://pgvvwryjzhefgrrmhaiz.supabase.co";

const SUPABASE_KEY =
    "sb_publishable_JH37kCre3lHzpcF7pvP2_A_6XNPGTcL";

const BUCKET = "xerox-pdfs";

window.testDirectSupabaseUpload = async function () {
    try {
        let user = studentAuth.currentUser;

        if (!user || !user.isAnonymous) {
            const result = await signInAnonymously(studentAuth);
            user = result.user;
        }

        const token = await user.getIdToken(true);

        const payload = JSON.parse(
            atob(
                token.split(".")[1]
                    .replace(/-/g, "+")
                    .replace(/_/g, "/")
            )
        );

        console.log("FIREBASE JWT:", {
            uid: user.uid,
            issuer: payload.iss,
            audience: payload.aud,
            role: payload.role || "MISSING",
            provider: payload.firebase?.sign_in_provider
        });

        const testFile = new Blob(
            ["Xerox Scanner storage diagnostic"],
            { type: "application/pdf" }
        );

        const path =
            `${user.uid}/diagnostic/mobile-${Date.now()}.pdf`;

        console.log("Starting direct Supabase upload...");

        const response = await fetch(
            `${SUPABASE_URL}/storage/v1/object/${BUCKET}/${path}`,
            {
                method: "POST",
                headers: {
                    apikey: SUPABASE_KEY,
                    Authorization: `Bearer ${token}`,
                    "Content-Type": "application/pdf",
                    "x-upsert": "false"
                },
                body: testFile
            }
        );

        const result = await response.text();

        console.log("HTTP STATUS:", response.status);
        console.log("RESPONSE:", result);

        alert(
            `HTTP Status: ${response.status}\n\n${result}`
        );

    } catch (error) {
        console.error("DIRECT UPLOAD TEST:", error);

        alert(
            "Direct upload failed:\n" + error.message
        );
    }
};
