/**
 * Split text into chunks of at most `maxChars`, preferring sentence
 * boundaries and never breaking mid-word. Chunks joined with a space
 * reproduce the input (modulo whitespace at the cut points).
 */
export function chunkText(text: string, maxChars: number): string[] {
  if (text.length <= maxChars) return [text];

  const chunks: string[] = [];
  let remaining = text;

  while (remaining.length > maxChars) {
    let cutAt = maxChars;
    const slice = remaining.slice(0, maxChars);
    // Last sentence-end punctuation within the limit
    const sentenceEnd = slice.search(/[.!?][^.!?]*$/);
    if (sentenceEnd > 0) {
      cutAt = sentenceEnd + 1; // include the punctuation
    } else {
      // No sentence boundary — fall back to the last space before the limit
      const lastSpace = slice.lastIndexOf(" ");
      if (lastSpace > 0) cutAt = lastSpace;
    }
    chunks.push(remaining.slice(0, cutAt).trim());
    remaining = remaining.slice(cutAt).trim();
  }

  if (remaining.length > 0) chunks.push(remaining);
  return chunks;
}
