import { NextResponse } from "next/server";
import { getClearCookieOptions } from "@/lib/auth";

export async function POST() {
  const response = NextResponse.json({ success: true });
  response.cookies.set("strata_session", "", getClearCookieOptions());
  return response;
}
