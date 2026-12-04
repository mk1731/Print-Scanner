
import { auth } from "../config/firebase-config.js";

const SUPABASE_URL =
    "https://pgvvwryjzhefgrrmhaiz.supabase.co";

const SUPABASE_KEY =
    "sb_publishable_JH37kCre3lHzpcF7pvP2_A_6XNPGTcL";

const BUCKET = "xerox-pdfs";

window.testDirectSupabaseUpload = async function () {
    try {
        const user = auth.currentUser;

        if (!user) {
            throw new Error("Firebase user not authenticated.");
        }

        const token = await user.getIdToken(true);

        console.log("Firebase UID:", user.uid);
        console.log("Token available:", Boolean(token));

        const testFile = new Blob(
            ["Xerox Scanner mobile upload test"],
            { type: "application/pdf" }
        );

        const fileName =
            `${user.uid}/diagnostic/mobile-test-${Date.now()}.pdf`;

        console.log("Starting direct REST upload...");

        const response = await fetch(
            `${SUPABASE_URL}/storage/v1/object/${BUCKET}/${fileName}`,
            {
                method: "POST",
                headers: {
                    "apikey": SUPABASE_KEY,
                    "Authorization": `Bearer ${token}`,
                    "Content-Type": "application/pdf",
                    "x-upsert": "false"
                },
                body: testFile
            }
        );

        const responseBody = await response.text();

        console.log("DIRECT UPLOAD STATUS:", response.status);
        console.log("DIRECT UPLOAD RESPONSE:", responseBody);

        alert(
            "Direct upload HTTP status: " + response.status +
            "\n\nResponse:\n" + responseBody
        );

    } catch (error) {
        console.error("DIRECT UPLOAD FAILED:", error);

        alert(
            "Direct upload failed:\n" +
            error.message +
            "\n\nCheck browser console for details."
        );
    }
};
