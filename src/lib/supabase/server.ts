import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { requireSupabaseEnv } from "@/lib/supabase/config";

/**
 * Returns a Supabase client suitable for use in Server Components,
 * Route Handlers, and Server Actions.
 *
 * Cookie read/write is wired through next/headers so the auth session
 * is automatically refreshed on each request.
 */
export function createClient() {
  const env = requireSupabaseEnv();
  const cookieStore = cookies();

  return createServerClient(
    env.url,
    env.anonKey,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          } catch {
            // setAll called from a Server Component — cookies are read-only;
            // the middleware will handle refreshing the session cookie.
          }
        },
      },
    }
  );
}
