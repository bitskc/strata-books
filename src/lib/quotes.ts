export function parseMostQuotedPassages(value: string | null | undefined): string[] {
  if (!value) return [];

  return value
    .split("\n---\n")
    .map((passage) => passage.trim())
    .filter(Boolean);
}