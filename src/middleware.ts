import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "@/lib/auth";

const PUBLIC_APP_PATHS = ["/signin", "/signup"];
const APP_SUBDOMAIN = "app";

function isAppSubdomain(req: NextRequest): boolean {
  const host = req.headers.get("host") || "";
  const hostname = host.split(":")[0];
  return (
    hostname.startsWith(`${APP_SUBDOMAIN}.`) ||
    hostname === "app" ||
    req.nextUrl.pathname.startsWith("/app/")
  );
}

function isDevEnvironment(req: NextRequest): boolean {
  const host = req.headers.get("host") || "";
  return host.includes("localhost") || host.includes(".replit.dev") || host.includes(".repl.co");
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

  const token = req.cookies.get("strata_session")?.value;
  const session = token ? await verifyToken(token) : null;

  if (isDevEnvironment(req)) {
    if (pathname.startsWith("/app")) {
      if (!session && !PUBLIC_APP_PATHS.some((p) => pathname === `/app${p}`)) {
        return NextResponse.redirect(new URL("/app/signin", req.url));
      }
      return NextResponse.next();
    }
    return NextResponse.next();
  }

  if (isAppSubdomain(req)) {
    if (!session && !PUBLIC_APP_PATHS.includes(pathname)) {
      const signInUrl = new URL(req.url);
      signInUrl.pathname = "/signin";
      return NextResponse.redirect(signInUrl);
    }
    return NextResponse.next();
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
