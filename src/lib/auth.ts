import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { DEFAULT_PREFERRED_VOICE, type PreferredVoice } from "@/lib/voice-options";

const SESSION_COOKIE = "strata_session";
const SALT_ROUNDS = 12;

export interface SessionPayload {
  userId: string;
  email: string;
  tier: "free" | "pro";
  isAdmin: boolean;
  preferredVoice: PreferredVoice;
}

function getSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is not set");
  return new TextEncoder().encode(secret);
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, SALT_ROUNDS);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function createToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(getSecret());
}

export async function verifyToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret());
    return payload as unknown as SessionPayload;
  } catch {
    return null;
  }
}

export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifyToken(token);
}

export function getSessionCookieOptions() {
  const isProd = !!process.env.NEXT_PUBLIC_ROOT_DOMAIN;
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax" as const,
    maxAge: 30 * 24 * 60 * 60,
    path: "/",
    ...(isProd && { domain: `.${process.env.NEXT_PUBLIC_ROOT_DOMAIN}` }),
  };
}

export function getClearCookieOptions() {
  return {
    httpOnly: true,
    secure: !!process.env.NEXT_PUBLIC_ROOT_DOMAIN,
    sameSite: "lax" as const,
    maxAge: 0,
    path: "/",
  };
}
