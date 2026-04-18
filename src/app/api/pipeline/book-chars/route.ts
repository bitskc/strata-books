import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { extractGutenbergId, fetchGutenbergText, stripBoilerplate, parseMetadata } from "@/lib/pipeline/gutenberg";

export async function GET(req: NextRequest) {
  const { response } = await requireAdmin();
  if (response) return response;

  const gutenbergUrl = req.nextUrl.searchParams.get("gutenbergUrl");
  if (!gutenbergUrl) {
    return NextResponse.json({ error: "gutenbergUrl is required" }, { status: 400 });
  }

  let gutenbergId: string;
  try {
    gutenbergId = extractGutenbergId(gutenbergUrl);
  } catch {
    return NextResponse.json({ error: "Invalid Gutenberg URL or ID" }, { status: 400 });
  }

  try {
    const raw = await fetchGutenbergText(gutenbergId);
    const { title, author } = parseMetadata(raw);
    const cleanText = stripBoilerplate(raw);
    return NextResponse.json({ charCount: cleanText.length, title, author });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch book text" },
      { status: 502 }
    );
  }
}
