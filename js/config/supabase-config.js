
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL =
    "https://pgvvwryjzhefgrrmhaiz.supabase.co";

const SUPABASE_PUBLISHABLE_KEY =
    "sb_publishable_JH37kCre3lHzpcF7pvP2_A_6XNPGTcL";

// Decode JWT claims without exposing the token.
function decodeJWT(token) {
    try {
        const payload = token.split(".")[1];

        if (!payload) {
            throw new Error("Invalid JWT format.");
        }

        const base64 = payload
            .replace(/-/g, "+")
            .replace(/_/g, "/");

        const padded = base64.padEnd(
            Math.ceil(base64.length / 4) * 4,
            "="
        );

        return JSON.parse(atob(padded));
    } catch (error) {
        console.error("JWT decode failed:", error);
        return null;
    }
}

export function createSupabaseClient(firebaseAuth) {
    return createClient(
        SUPABASE_URL,
        SUPABASE_PUBLISHABLE_KEY,
        {
            accessToken: async () => {
                const user = firebaseAuth.currentUser;

                if (!user) {
                    throw new Error(
                        "Firebase user is not authenticated."
                    );
                }

                const token = await user.getIdToken();

                if (!token) {
                    throw new Error(
                        "Firebase ID token is missing."
                    );
                }

                const claims = decodeJWT(token);

                console.log("SUPABASE FIREBASE JWT CHECK:", {
                    uid: user.uid,
                    tokenAvailable: true,
                    issuer: claims?.iss || "MISSING",
                    audience: claims?.aud || "MISSING",
                    role: claims?.role || "MISSING",
                    provider:
                        claims?.firebase?.sign_in_provider || "MISSING"
                });

                return token;
            },

            auth: {
                persistSession: false,
                autoRefreshToken: false,
                detectSessionInUrl: false
            }
        }
    );
}

console.log("Supabase client configuration loaded.");
