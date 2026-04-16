import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { getSupabaseEnv } from "@/lib/supabase/config";

const PUBLIC_APP_PATHS = ["/signin", "/signup"];

// Routes that require a pro subscription
const PRO_ONLY_APP_PATHS = ["/chat", "/notes", "/highlights"];

function getEnvironment(req: NextRequest): "dev" | "app-subdomain" | "www" {
  const host = req.headers.get("host") || "";
  const hostname = host.split(":")[0];

  if (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname.startsWith("100.") ||       // Tailscale IPs (CGNAT range)
    hostname.endsWith(".ts.net")          // Tailscale MagicDNS
  ) return "dev";
  if (hostname.startsWith("app.")) return "app-subdomain";
  return "www";
}

function isProOnly(appPath: string): boolean {
  return PRO_ONLY_APP_PATHS.some(
    (p) => appPath === p || appPath.startsWith(p + "/")
  );
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Always skip Next.js internals and API routes
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api") ||
    pathname.startsWith("/favicon")
  ) {
    return NextResponse.next();
  }

  // Build a response object that Supabase SSR can attach refreshed cookies to
  let response = NextResponse.next({ request: req });

  const supabaseEnv = getSupabaseEnv();
  let user: { id: string } | null = null;
  let tier: "free" | "pro" = "free";
  let isAdmin = false;

  if (supabaseEnv) {
    const supabase = createServerClient(supabaseEnv.url, supabaseEnv.anonKey, {
      cookies: {
        getAll() {
          return req.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            req.cookies.set(name, value)
          );
          response = NextResponse.next({ request: req });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    });

    const {
      data: { user: authUser },
    } = await supabase.auth.getUser();

    user = authUser ? { id: authUser.id } : null;

    if (authUser) {
      // Middleware runs in Edge runtime; avoid direct DB access here.
      // Read tier from app_metadata (server-set by Stripe webhook), not user_metadata.
      if (authUser.app_metadata?.tier === "pro") {
        tier = "pro";
      }

      // Only trust app_metadata (server-set) — never user_metadata (user-writable)
      isAdmin = authUser.app_metadata?.isAdmin === true;
    }
  }

  const env = getEnvironment(req);

  // --- Development: path-based routing (/app/*) ---
  if (env === "dev") {
    if (pathname.startsWith("/admin")) {
      if (!isAdmin) {
        return NextResponse.redirect(new URL("/app/signin", req.url));
      }
      return response;
    }

    if (pathname.startsWith("/app")) {
      const appPath = pathname.slice(4) || "/";
      const isPublic = PUBLIC_APP_PATHS.some(
        (p) => appPath === p || appPath.startsWith(p + "/")
      );

      if (!user && !isPublic) {
        return NextResponse.redirect(new URL("/app/signin", req.url));
      }

      if (user && tier !== "pro" && isProOnly(appPath)) {
        return NextResponse.redirect(new URL("/app/library?upgrade=1", req.url));
      }
    }
    return response;
  }

  // --- Production: app. subdomain ---
  if (env === "app-subdomain") {
    const isPublic = PUBLIC_APP_PATHS.some(
      (p) => pathname === p || pathname.startsWith(p + "/")
    );

    if (!user && !isPublic) {
      const signInUrl = new URL(req.url);
      signInUrl.pathname = "/signin";
      return NextResponse.redirect(signInUrl);
    }

    if (user && tier !== "pro" && isProOnly(pathname)) {
      const upgradeUrl = new URL(req.url);
      upgradeUrl.pathname = "/library";
      upgradeUrl.searchParams.set("upgrade", "1");
      return NextResponse.redirect(upgradeUrl);
    }

    // Rewrite app. subdomain paths to /app/* internally
    if (!pathname.startsWith("/app")) {
      const rewriteUrl = req.nextUrl.clone();
      rewriteUrl.pathname = `/app${pathname === "/" ? "/library" : pathname}`;
      return NextResponse.rewrite(rewriteUrl);
    }

    return response;
  }

  // --- Production: www. subdomain (marketing site) ---
  if (env === "www" && pathname === "/" && user) {
    const rootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN;
    if (rootDomain) {
      return NextResponse.redirect(`https://app.${rootDomain}/library`);
    }
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};

