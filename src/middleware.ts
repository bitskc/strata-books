import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";

const PUBLIC_APP_PATHS = ["/signin", "/signup"];
const PRO_ONLY_APP_PATHS = ["/chat", "/notes", "/highlights"];
const SESSION_COOKIE = "strata_session";

interface SessionPayload {
  userId: string;
  email: string;
  tier: "free" | "pro";
  isAdmin: boolean;
}

function getSecret(): Uint8Array | null {
  const secret = process.env.JWT_SECRET;
  // Fail closed: with no configured secret we cannot trust any token, so
  // treat every request as unauthenticated rather than validating against a
  // hardcoded fallback that an attacker could forge tokens for.
  if (!secret) return null;
  return new TextEncoder().encode(secret);
}

async function getSessionFromRequest(req: NextRequest): Promise<SessionPayload | null> {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const secret = getSecret();
  if (!secret) return null;
  try {
    const { payload } = await jwtVerify(token, secret);
    return payload as unknown as SessionPayload;
  } catch {
    return null;
  }
}

function getEnvironment(req: NextRequest): "dev" | "app-subdomain" | "www" {
  const host = req.headers.get("host") || "";
  const hostname = host.split(":")[0];

  if (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname.startsWith("100.") ||
    hostname.endsWith(".ts.net") ||
    // Preview / single-domain deploys (Vercel, Netlify, Cloudflare Pages) have
    // no `app.` subdomain, so serve the full app directly like local dev.
    hostname.endsWith(".vercel.app") ||
    hostname.endsWith(".netlify.app") ||
    hostname.endsWith(".pages.dev")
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

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api") ||
    pathname.startsWith("/favicon")
  ) {
    return NextResponse.next();
  }

  // Legal pages are public on every host (including app.<domain>, which would
  // otherwise require sign-in and rewrite them under /app).
  if (pathname === "/privacy" || pathname === "/terms") {
    return NextResponse.next();
  }

  const session = await getSessionFromRequest(req);
  const user = session ? { id: session.userId } : null;
  const tier = session?.tier ?? "free";
  const isAdmin = session?.isAdmin ?? false;

  const env = getEnvironment(req);

  if (env === "dev") {
    if (pathname.startsWith("/admin")) {
      if (!isAdmin) {
        return NextResponse.redirect(new URL("/app/signin", req.url));
      }
      return NextResponse.next();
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
    return NextResponse.next();
  }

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

    if (!pathname.startsWith("/app")) {
      const rewriteUrl = req.nextUrl.clone();
      rewriteUrl.pathname = `/app${pathname === "/" ? "/library" : pathname}`;
      return NextResponse.rewrite(rewriteUrl);
    }

    return NextResponse.next();
  }

  if (env === "www" && pathname === "/" && user) {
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
