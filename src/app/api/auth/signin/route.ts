import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { users } from "../../../../../shared/schema";
import {
  verifyPassword,
  createToken,
  getSessionCookieOptions,
} from "@/lib/auth";
import { eq } from "drizzle-orm";

export async function POST(req: NextRequest) {
  try {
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

    if (!user) {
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
      userId: user.id,
      email: user.email,
      tier: user.tier,
      isAdmin: user.isAdmin,
    });

    const { name: cookieName, domain, ...cookieOpts } = getSessionCookieOptions();
    const response = NextResponse.json({ success: true });
    response.cookies.set(cookieName, token, {
      ...cookieOpts,
      ...(domain ? { domain } : {}),
    });
    return response;
  } catch (err) {
    console.error("Signin error:", err);
    return NextResponse.json(
      { error: "Something went wrong. Please try again." },
      { status: 500 }
    );
  }
}
