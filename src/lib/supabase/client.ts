/**
 * Supabase browser client — STUB.
 * @supabase/ssr cannot be installed in this environment (blocked dependency).
 * isSupabaseConfigured() returns false, so callers skip Supabase logic.
 */

type Unsubscribe = () => void;

export function createClient() {
  return {
    auth: {
      getUser: async () => ({ data: { user: null }, error: null }),
      signOut: async () => ({ error: null }),
      onAuthStateChange: (
        _event: unknown,
        _callback: unknown
      ): { data: { subscription: { unsubscribe: Unsubscribe } } } => ({
        data: { subscription: { unsubscribe: () => {} } },
      }),
    },
  };
}
