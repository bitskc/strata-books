import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { users } from "../../../../../shared/schema";
import { eq } from "drizzle-orm";
import { verifyPassword, createToken, getSessionCookieOptions } from "@/lib/auth";
import { DEFAULT_PREFERRED_VOICE, type PreferredVoice } from "@/lib/voice-options";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

// 10 sign-in attempts per IP per 5 minutes — throttles credential stuffing.
const SIGNIN_LIMIT = 10;
const SIGNIN_WINDOW_MS = 5 * 60 * 1000;

export async function POST(req: NextRequest) {
  try {
    const rl = checkRateLimit(`signin:${getClientIp(req)}`, SIGNIN_LIMIT, SIGNIN_WINDOW_MS);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many attempts. Please try again in a few minutes." },
        { status: 429, headers: { "Retry-After": String(Math.ceil((rl.resetAt - Date.now()) / 1000)) } }
      );
    }

    const { email, password } = await req.json();

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required" },
        { status: 400 }
      );
    }

    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.email, email.toLowerCase()))
      .limit(1);

    if (!user || !user.passwordHash) {
      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 401 }
      );
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 401 }
      );
    }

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
    console.error("Signin error:", err);
    return NextResponse.json(
      { error: "Something went wrong. Please try again." },
      { status: 500 }
    );
  }
}
