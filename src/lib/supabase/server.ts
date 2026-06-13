/**
 * Supabase server client — STUB.
 * @supabase/ssr cannot be installed in this environment (blocked dependency).
 * All callers check isSupabaseConfigured() first and skip Supabase logic when it
 * returns false, so this stub is never meaningfully invoked.
 */

export function createClient() {
  return {
    auth: {
      getUser: async () => ({ data: { user: null }, error: null }),
      signOut: async () => ({ error: null }),
      signInWithPassword: async () => ({
        data: null,
        error: { message: "Supabase is not configured in this environment." },
      }),
      signUp: async () => ({
        data: null,
        error: { message: "Supabase is not configured in this environment." },
      }),
      onAuthStateChange: () => ({
        data: { subscription: { unsubscribe: () => {} } },
      }),
    },
    storage: {
      from: () => ({
        upload: async () => ({ error: { message: "Storage not available" } }),
        getPublicUrl: () => ({ data: { publicUrl: "" } }),
      }),
    },
  };
}
