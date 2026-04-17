/**
 * Gutenberg ingest: fetch and parse raw text from a Project Gutenberg URL.
 * Strips the standard header/footer boilerplate.
 */

export interface GutenbergMeta {
  gutenbergId: string;
  title: string;
  author: string;
  rawText: string;
  cleanText: string;
}

/**
 * Extract the Gutenberg book ID from various URL formats:
 *   https://www.gutenberg.org/ebooks/28054
 *   https://www.gutenberg.org/files/28054/28054-0.txt
 *   28054
 */
export function extractGutenbergId(input: string): string {
  const clean = input.trim();
  // Bare numeric ID
  if (/^\d+$/.test(clean)) return clean;
  // .../pg28054.txt style fallback (prefer explicit file id when present)
  const fileMatch = clean.match(/\/pg(\d+)\.txt(?:\.[^/?#]+)?(?:$|[?#])/i);
  if (fileMatch) return fileMatch[1];
  // /ebooks/28054, /files/28054/..., /cache/epub/28054/pg28054.txt
  const pathMatch = clean.match(/gutenberg\.org\/(?:ebooks|files|cache\/epub)\/(\d+)/i);
  if (pathMatch) return pathMatch[1];
  throw new Error(`Cannot extract Gutenberg ID from: ${input}`);
}

/**
 * Build the plain-text download URL for a given Gutenberg ID.
 * Tries the -0.txt (UTF-8) variant first.
 */
function buildTextUrl(id: string): string {
  return `https://www.gutenberg.org/cache/epub/${id}/pg${id}.txt`;
}

/**
 * Fetch and return the raw text of a Project Gutenberg book.
 */
export async function fetchGutenbergText(gutenbergId: string): Promise<string> {
  const url = buildTextUrl(gutenbergId);
  const res = await fetch(url, {
    headers: { "User-Agent": "Strata-Pipeline/1.0 (educational use)" },
  });

  if (!res.ok) {
    // Fallback: try the files directory
    const fallback = `https://www.gutenberg.org/files/${gutenbergId}/${gutenbergId}-0.txt`;
    const res2 = await fetch(fallback, {
      headers: { "User-Agent": "Strata-Pipeline/1.0 (educational use)" },
    });
    if (!res2.ok) {
      throw new Error(
        `Failed to fetch Gutenberg text for ID ${gutenbergId}: ${res.status}`
      );
    }
    return res2.text();
  }

  return res.text();
}

/**
 * Strip Project Gutenberg header and footer boilerplate.
 * Headers end at "*** START OF" and footers begin at "*** END OF".
 */
export function stripBoilerplate(raw: string): string {
  const startMarkers = [
    /\*\*\*\s*START OF (?:THIS |THE )?PROJECT GUTENBERG/i,
    /\*\*\*\s*START OF THE PROJECT/i,
  ];
  const endMarkers = [
    /\*\*\*\s*END OF (?:THIS |THE )?PROJECT GUTENBERG/i,
    /\*\*\*\s*END OF THE PROJECT/i,
  ];

  let start = 0;
  for (const marker of startMarkers) {
    const m = raw.search(marker);
    if (m !== -1) {
      // Skip to end of the marker line
      const lineEnd = raw.indexOf("\n", m);
      start = lineEnd !== -1 ? lineEnd + 1 : m;
      break;
    }
  }

  let end = raw.length;
  for (const marker of endMarkers) {
    const m = raw.search(marker);
    if (m !== -1) {
      end = m;
      break;
    }
  }

  return raw.slice(start, end).trim();
}

/**
 * Parse basic metadata (title, author) from Gutenberg header text.
 */
export function parseMetadata(raw: string): { title: string; author: string } {
  const titleMatch = raw.match(/^Title:\s*(.+)$/m);
  const authorMatch = raw.match(/^Author:\s*(.+)$/m);

  return {
    title: titleMatch ? titleMatch[1].trim() : "Unknown Title",
    author: authorMatch ? authorMatch[1].trim() : "Unknown Author",
  };
}

/**
 * Full ingest: fetch, parse metadata, strip boilerplate.
 */
export async function ingestGutenbergBook(
  input: string
): Promise<GutenbergMeta> {
  const gutenbergId = extractGutenbergId(input);
  const raw = await fetchGutenbergText(gutenbergId);
  const { title, author } = parseMetadata(raw);
  const cleanText = stripBoilerplate(raw);

  return { gutenbergId, title, author, rawText: raw, cleanText };
}
