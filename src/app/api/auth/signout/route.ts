import { NextResponse } from "next/server";

export async function POST() {
  const response = NextResponse.json({ success: true });
  response.cookies.set("strata_session", "", {
    maxAge: 0,
    httpOnly: true,
    path: "/",
  });
  return response;
}
