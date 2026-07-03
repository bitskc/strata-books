import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { users } from "../../../../../shared/schema";
import { eq } from "drizzle-orm";
import { hashPassword, createToken, getSessionCookieOptions } from "@/lib/auth";
import { DEFAULT_PREFERRED_VOICE, type PreferredVoice } from "@/lib/voice-options";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

// 5 sign-ups per IP per hour — throttles automated account creation.
const SIGNUP_LIMIT = 5;
const SIGNUP_WINDOW_MS = 60 * 60 * 1000;

export async function POST(req: NextRequest) {
  try {
    const rl = checkRateLimit(`signup:${getClientIp(req)}`, SIGNUP_LIMIT, SIGNUP_WINDOW_MS);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many attempts. Please try again later." },
        { status: 429, headers: { "Retry-After": String(Math.ceil((rl.resetAt - Date.now()) / 1000)) } }
      );
    }

    const { email, password, name } = await req.json();

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required" },
        { status: 400 }
      );
    }

    if (password.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters" },
        { status: 400 }
      );
    }

    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email.toLowerCase()))
      .limit(1);

    if (existing.length > 0) {
      return NextResponse.json(
        { error: "An account with this email already exists" },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(password);

    const [user] = await db
      .insert(users)
      .values({
        email: email.toLowerCase(),
        passwordHash,
        name: name?.trim() || null,
        tier: "free",
        isAdmin: false,
      })
      .returning();

    const token = await createToken({
      userId: String(user.id),
      email: user.email,
      tier: user.tier,
      isAdmin: user.isAdmin,
      preferredVoice: (user.preferredVoice as PreferredVoice) ?? DEFAULT_PREFERRED_VOICE,
    });

    const response = NextResponse.json({ success: true });
    response.cookies.set("strata_session", token, getSessionCookieOptions());
    return response;
  } catch (err) {
    console.error("Signup error:", err);
    return NextResponse.json(
      { error: "Something went wrong. Please try again." },
      { status: 500 }
    );
  }
}
