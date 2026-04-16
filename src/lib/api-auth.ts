import { NextResponse } from "next/server";
import { getSession, type SessionPayload } from "@/lib/auth";

export type AuthResult =
  | { session: SessionPayload; response: null }
  | { session: null; response: NextResponse };

/** Require an authenticated session. Returns the session or a 401 response. */
export async function requireAuth(): Promise<AuthResult> {
  const session = await getSession();
  if (!session) {
    return {
      session: null,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  return { session, response: null };
}

/** Require an authenticated Pro session. Returns the session or a 401/403 response. */
export async function requirePro(
  proErrorMessage = "Pro subscription required"
): Promise<AuthResult> {
  const session = await getSession();
  if (!session) {
    return {
      session: null,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  if (session.tier !== "pro") {
    return {
      session: null,
      response: NextResponse.json(
        { error: proErrorMessage },
        { status: 403 }
      ),
    };
  }
  return { session, response: null };
}

/** Require an authenticated admin session. Returns the session or a 401 response. */
export async function requireAdmin(): Promise<AuthResult> {
  const session = await getSession();
  if (!session?.isAdmin) {
    return {
      session: null,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  return { session, response: null };
}
