import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import {
  getAllSettings,
  setSetting,
  deleteSetting,
  SETTING_KEYS,
} from "@/lib/settings";

/**
 * GET /api/admin/settings
 * Returns all admin-configurable settings with masked values.
 */
export async function GET() {
  const { response } = await requireAdmin();
  if (response) return response;

  const stored = await getAllSettings();

  // Build response: for each known key, show whether it's set (DB or env)
  // and mask the actual value for secret keys
  const settings = SETTING_KEYS.map((s) => {
    const dbValue = stored[s.key];
    const envValue = process.env[s.key];
    const hasValue = !!(dbValue || envValue);
    const source = dbValue ? "database" : envValue ? "env" : "none";
    const rawValue = dbValue || envValue || "";

    return {
      key: s.key,
      label: s.label,
      description: s.description,
      category: s.category,
      isSecret: s.isSecret,
      hasValue,
      source,
      // Mask secrets (show last 4 chars); show plaintext for non-secrets
      maskedValue: hasValue
        ? s.isSecret
          ? "••••" + rawValue.slice(-4)
          : rawValue
        : "",
    };
  });

  return NextResponse.json({ settings });
}

/**
 * PUT /api/admin/settings
 * Set or clear a setting value.
 * Body: { key: string, value: string } or { key: string, value: null } to clear
 */
export async function PUT(req: NextRequest) {
  const { response } = await requireAdmin();
  if (response) return response;

  const body = await req.json();
  const { key, value } = body as { key: string; value: string | null };

  // Validate key is in the allowed list
  const validKeys = new Set<string>(SETTING_KEYS.map((s) => s.key));
  if (!key || !validKeys.has(key)) {
    return NextResponse.json(
      { error: "Invalid setting key" },
      { status: 400 }
    );
  }

  if (value === null || value === "") {
    await deleteSetting(key);
    return NextResponse.json({ ok: true, action: "cleared" });
  }

  await setSetting(key, value);
  return NextResponse.json({ ok: true, action: "saved" });
}
