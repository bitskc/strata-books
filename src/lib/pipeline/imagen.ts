/**
 * Episode artwork generation via Google Gemini + Imagen.
 *
 * Uses the Gemini REST API to generate images for each episode based on
 * the scene mood, atmosphere, and book context.
 *
 * Model default: imagen-4.0-generate-001.
 * Requires GEMINI_API_KEY (shared with the LLM provider).
 */

import { getSetting } from "@/lib/settings";
import { uploadImageBuffer } from "@/lib/storage";

const DEFAULT_MODEL = "imagen-4.0-generate-001";

/**
 * Build a cinematic image prompt from episode metadata.
 * The `artStyle` directive (from books.art_style) is prepended to enforce
 * a consistent house style across all episodes in a book — same palette,
 * texture, and medium — so shelves cohere visually.
 */
export function buildImagePrompt(params: {
  bookTitle: string;
  author: string;
  episodeTitle: string;
  sceneMood: string | null;
  atmospherePrompt: string | null;
  segmentType: string | null;
  characters: string | null;
  mostQuotedPassages: string | null;
  artStyle?: string | null;
}): string {
  const mood = params.sceneMood ?? "dramatic";
  const atmosphere = params.atmospherePrompt ?? "";
  const characters = params.characters
    ? `Characters present: ${params.characters}.`
    : "";
  const passage = params.mostQuotedPassages
    ? `Key moment: "${params.mostQuotedPassages.split("\n---\n")[0].slice(0, 120)}"`
    : "";

  // House style directive — if the book has a custom art_style, use it;
  // otherwise fall back to the default painterly cinematic style.
  const houseStyle = params.artStyle?.trim()
    ? params.artStyle.trim()
    : "Painterly cinematic illustration. Rich lighting, atmospheric depth.";

  return [
    `Cinematic scene from "${params.bookTitle}" by ${params.author}.`,
    `Episode: "${params.episodeTitle}".`,
    `Mood: ${mood}. ${atmosphere}.`,
    characters,
    passage,
    `Art style: ${houseStyle}`,
    "No text, no watermark, no UI elements.",
  ]
    .filter(Boolean)
    .join(" ");
}

/**
 * Generate episode artwork using Google Imagen via the Gemini API.
 *
 * Returns the public URL of the uploaded image and the prompt used.
 * Returns null if the API key is missing or generation fails.
 */
export async function generateEpisodeImage(
  prompt: string,
  bookId: number,
  episodeId: number,
  aspectRatio: "1:1" | "16:9" | "9:16" = "1:1"
): Promise<{ imageUrl: string; prompt: string } | null> {
  const apiKey = await getSetting("GEMINI_API_KEY");
  if (!apiKey) return null;

  const model = (await getSetting("GEMINI_IMAGE_MODEL")) || DEFAULT_MODEL;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:predict?key=${apiKey}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      instances: [{ prompt }],
      parameters: {
        sampleCount: 1,
        aspectRatio,
      },
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    console.error(`[Imagen] API error ${res.status}: ${text}`);
    return null;
  }

  const data = (await res.json()) as {
    predictions?: Array<{ bytesBase64Encoded: string; mimeType?: string }>;
  };

  const prediction = data.predictions?.[0];
  if (!prediction?.bytesBase64Encoded) {
    console.error("[Imagen] No image data in response");
    return null;
  }

  const buffer = Buffer.from(prediction.bytesBase64Encoded, "base64");
  const mimeType = prediction.mimeType ?? "image/png";
  const ext = mimeType.includes("jpeg") || mimeType.includes("jpg") ? "jpg" : "png";

  const imageUrl = await uploadImageBuffer(
    buffer,
    bookId,
    episodeId,
    `scene.${ext}`,
    mimeType
  );

  return { imageUrl, prompt };
}

/**
 * Generate a 9:16 vertical image suitable for video short backgrounds.
 */
export async function generateVideoBackgroundImage(
  prompt: string,
  bookId: number,
  episodeId: number
): Promise<{ imageUrl: string } | null> {
  const result = await generateEpisodeImage(
    prompt + " Vertical composition, dramatic framing for mobile video.",
    bookId,
    episodeId,
    "9:16"
  );
  if (!result) return null;
  return { imageUrl: result.imageUrl };
}
