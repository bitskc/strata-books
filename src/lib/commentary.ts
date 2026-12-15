/**
 * Commentary trust layer.
 *
 * Commentary is the product's differentiator, so it must be grounded in the
 * actual episode text, machine-checked for hallucination, human-approved
 * before users ever see it, and clearly framed as interpretation.
 */

export type CommentaryStatus = "pending_review" | "approved" | "rejected";

export const COMMENTARY_STATUSES: readonly CommentaryStatus[] = [
  "pending_review",
  "approved",
  "rejected",
];

export function isCommentaryStatus(v: string): v is CommentaryStatus {
  return (COMMENTARY_STATUSES as readonly string[]).includes(v);
}

/**
 * The PRD's interpretive disclaimer — shown wherever commentary is surfaced.
 * Commentary is one lens on the text, not authoritative fact or doctrine.
 */
export const COMMENTARY_DISCLAIMER =
  "This guided commentary is one interpretation offered to enrich your listening — " +
  "not authoritative fact or doctrine. It reflects the text of this episode; " +
  "form your own reading.";

/**
 * Gate: users only ever receive commentary that a human approved. Everything
 * else (pending review, rejected, or missing) surfaces as no commentary.
 */
export function shouldServeCommentary(
  status: string | null | undefined,
  commentary: string | null | undefined
): boolean {
  return status === "approved" && !!commentary && commentary.trim() !== "";
}

// ---------------------------------------------------------------------------
// Automated verification (grounding check)
// ---------------------------------------------------------------------------

export interface CommentaryVerification {
  grounded: boolean;
  issues: string[];
  confidence: number;
  model?: string;
  checkedAt?: string;
}

/**
 * Prompt for the automated grounding pass: does the commentary reference ONLY
 * things present in the episode transcript? The verifier must be strict and
 * default to not-grounded when unsure.
 */
export function buildVerificationPrompt(commentary: string, transcript: string): string {
  return [
    "You are a strict fact-checker for AI-generated literary commentary.",
    "",
    "Below is the TRANSCRIPT of one audiobook episode, followed by COMMENTARY written about it.",
    "Determine whether the commentary references ONLY events, characters, quotes, and",
    "details that are actually present in this transcript. Interpretation and analysis of",
    "the text are fine; inventing plot events, characters, quotes, or facts NOT in the",
    "transcript is NOT. If the commentary attributes something to the text that is not",
    "there, it is not grounded.",
    "",
    "Be strict. If you are unsure whether a claim is supported, treat it as an issue.",
    "",
    'Return ONLY valid JSON: {"grounded": boolean, "issues": string[], "confidence": number}',
    "where issues lists each specific ungrounded claim (empty if none) and confidence is 0..1.",
    "",
    "--- TRANSCRIPT ---",
    transcript,
    "",
    "--- COMMENTARY ---",
    commentary,
  ].join("\n");
}

/**
 * Parse the verifier's JSON response defensively. On any parse failure we
 * return a conservative not-grounded verdict so bad output never auto-passes.
 */
export function parseVerification(raw: string): CommentaryVerification {
  const conservative: CommentaryVerification = {
    grounded: false,
    issues: ["Verifier response could not be parsed."],
    confidence: 0,
  };
  try {
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) return conservative;
    const obj = JSON.parse(match[0]) as Record<string, unknown>;
    const grounded = obj.grounded === true;
    const issues = Array.isArray(obj.issues)
      ? obj.issues.filter((x): x is string => typeof x === "string")
      : [];
    const confidence =
      typeof obj.confidence === "number" && obj.confidence >= 0 && obj.confidence <= 1
        ? obj.confidence
        : 0;
    return { grounded, issues, confidence };
  } catch {
    return conservative;
  }
}

/**
 * Short, trust-gated commentary excerpt for surfaces like RSS show notes.
 * Returns null unless the commentary is human-approved.
 */
export function commentaryExcerpt(
  status: string | null | undefined,
  commentary: string | null | undefined,
  max = 300
): string | null {
  if (!shouldServeCommentary(status, commentary)) return null;
  const text = (commentary as string).trim();
  return text.length > max ? text.slice(0, max) + "…" : text;
}
