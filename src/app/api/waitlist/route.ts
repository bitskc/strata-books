import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { waitlist } from "../../../../shared/schema";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

// 10 signups per IP per hour — stops junk-mail floods of the waitlist table.
const WAITLIST_LIMIT = 10;
const WAITLIST_WINDOW_MS = 60 * 60 * 1000;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * POST /api/waitlist
 * Stores a waitlist signup email. Idempotent — duplicate emails are OK
 * (upsert via onConflictDoNothing).
 */
export async function POST(req: NextRequest) {
  const rl = checkRateLimit(`waitlist:${getClientIp(req)}`, WAITLIST_LIMIT, WAITLIST_WINDOW_MS);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(Math.ceil((rl.resetAt - Date.now()) / 1000)) } }
    );
  }

  let body: { email?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";

  if (!EMAIL_RE.test(email)) {
    return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
  }

  try {
    await db
      .insert(waitlist)
      .values({ email })
      .onConflictDoNothing({ target: waitlist.email });
  } catch {
    // onConflictDoNothing handles duplicates; any other error is a server issue
    return NextResponse.json({ error: "Could not save your email. Please try again." }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
