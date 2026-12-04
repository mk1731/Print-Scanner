
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL =
    "https://pgvvwryjzhefgrrmhaiz.supabase.co";

const SUPABASE_PUBLISHABLE_KEY =
    "sb_publishable_JH37kCre3lHzpcF7pvP2_A_6XNPGTcL";

export function createSupabaseClient(firebaseAuth) {
    return createClient(
        SUPABASE_URL,
        SUPABASE_PUBLISHABLE_KEY,
        {
            accessToken: async () => {
                const user = firebaseAuth.currentUser;

                if (!user) {
                    throw new Error("Firebase user is not authenticated.");
                }

                const token = await user.getIdToken();

                if (!token) {
                    throw new Error("Firebase ID token is missing.");
                }

                console.log("Supabase: Firebase access token obtained.");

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
