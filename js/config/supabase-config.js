
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL =
    "https://pgvvwryjzhefgrrmhaiz.supabase.co";

const SUPABASE_PUBLISHABLE_KEY =
    "sb_publishable_JH37kCre3lHzpcF7pvP2_A_6XNPGTcL";

export function createSupabaseClient(firebaseAuth) {

    const supabase = createClient(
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
                        "Firebase authentication token is missing."
                    );
                }

                return token;
            },

            global: {
                fetch: async (input, init = {}) => {
                    const user = firebaseAuth.currentUser;

                    if (!user) {
                        throw new Error(
                            "Firebase user not logged in."
                        );
                    }

                    const token = await user.getIdToken();

                    const headers = new Headers(init.headers || {});

                    headers.set(
                        "Authorization",
                        `Bearer ${token}`
                    );

                    headers.set(
                        "apikey",
                        SUPABASE_PUBLISHABLE_KEY
                    );

                    return fetch(input, {
                        ...init,
                        headers
                    });
                }
            }
        }
    );

    return supabase;
}
