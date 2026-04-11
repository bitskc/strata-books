import { NextResponse } from "next/server";
import { getClearCookieOptions } from "@/lib/auth";

export async function POST() {
  const { name: cookieName, domain, ...cookieOpts } = getClearCookieOptions();
  const response = NextResponse.json({ success: true });
  response.cookies.set(cookieName, "", {
    ...cookieOpts,
    ...(domain ? { domain } : {}),
  });
  return response;
}
