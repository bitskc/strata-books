import { createBrowserClient } from "@supabase/ssr";
import { requireSupabaseEnv } from "@/lib/supabase/config";

/**
 * Returns a Supabase client suitable for use in Client Components.
 * One instance is shared per browser tab via module-level memoisation.
 */
let _client: ReturnType<typeof createBrowserClient> | undefined;

export function createClient() {
  if (_client) return _client;
  const env = requireSupabaseEnv();
  _client = createBrowserClient(
    env.url,
    env.anonKey
  );
  return _client;
}
