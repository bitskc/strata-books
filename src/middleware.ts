import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "@/lib/auth";

const PUBLIC_APP_PATHS = ["/signin", "/signup"];

// Routes that require a pro subscription
const PRO_ONLY_APP_PATHS = ["/chat", "/notes", "/highlights"];

// Routes that require admin
const ADMIN_PATHS = ["/admin"];

function getEnvironment(req: NextRequest): "dev" | "app-subdomain" | "www" {
  const host = req.headers.get("host") || "";
  const hostname = host.split(":")[0];
  const isDevHost =
    hostname === "localhost" ||
    hostname.includes(".replit.dev") ||
    hostname.includes(".repl.co");

  if (isDevHost) return "dev";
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

  const env = getEnvironment(req);
  const token = req.cookies.get("strata_session")?.value;
  const session = token ? await verifyToken(token) : null;

  // --- Development: path-based routing (/app/*) ---
  if (env === "dev") {
    // Admin routes: require admin
    if (pathname.startsWith("/admin")) {
      if (!session?.isAdmin) {
        return NextResponse.redirect(new URL("/app/signin", req.url));
      }
      return NextResponse.next();
    }

    if (pathname.startsWith("/app")) {
      const appPath = pathname.slice(4) || "/";
      const isPublic = PUBLIC_APP_PATHS.some(
        (p) => appPath === p || appPath.startsWith(p + "/")
      );

      // Redirect unauthenticated users to sign in
      if (!session && !isPublic) {
        return NextResponse.redirect(new URL("/app/signin", req.url));
      }

      // Redirect free users away from pro-only routes
      if (session && session.tier !== "pro" && isProOnly(appPath)) {
        return NextResponse.redirect(new URL("/app/library?upgrade=1", req.url));
      }
    }
    return NextResponse.next();
  }

  // --- Production: app. subdomain ---
  if (env === "app-subdomain") {
    const isPublic = PUBLIC_APP_PATHS.some(
      (p) => pathname === p || pathname.startsWith(p + "/")
    );

    if (!session && !isPublic) {
      const signInUrl = new URL(req.url);
      signInUrl.pathname = "/signin";
      return NextResponse.redirect(signInUrl);
    }

    // Redirect free users away from pro-only routes
    if (session && session.tier !== "pro" && isProOnly(pathname)) {
      const upgradeUrl = new URL(req.url);
      upgradeUrl.pathname = "/library";
      upgradeUrl.searchParams.set("upgrade", "1");
      return NextResponse.redirect(upgradeUrl);
    }

    // Rewrite app. subdomain paths to /app/* internally
    // e.g. app.strata.com/library → served by /app/library page
    if (!pathname.startsWith("/app")) {
      const rewriteUrl = req.nextUrl.clone();
      rewriteUrl.pathname = `/app${pathname === "/" ? "/library" : pathname}`;
      return NextResponse.rewrite(rewriteUrl);
    }

    return NextResponse.next();
  }

  // --- Production: www. subdomain (marketing site) ---
  // Redirect signed-in users from www root to the app
  if (env === "www" && pathname === "/" && session) {
    const rootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN;
    if (rootDomain) {
      return NextResponse.redirect(`https://app.${rootDomain}/library`);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
