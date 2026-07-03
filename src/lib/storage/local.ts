import * as fs from "fs";
import * as path from "path";
import type {
  StorageDriver,
  PutObjectOptions,
  RangeRequest,
  ObjectStreamResult,
} from "./types";

/**
 * Local filesystem driver for development.
 *
 * Audio is written to a private, gitignored `.storage/` directory (NOT
 * `public/`), so even in dev it is only reachable through the tier-checked
 * stream endpoint. Legacy committed samples under `public/audio/...` are still
 * resolved as a fallback so existing fixtures keep playing.
 *
 * This driver cannot sign URLs, so getSignedUrl returns null and the stream
 * endpoint proxies bytes via getObject (with Range support).
 */
const PRIVATE_DIR = path.join(process.cwd(), ".storage");
const PUBLIC_DIR = path.join(process.cwd(), "public");

function contentTypeFor(key: string): string {
  if (key.endsWith(".mp3")) return "audio/mpeg";
  if (key.endsWith(".wav")) return "audio/wav";
  if (key.endsWith(".m4a")) return "audio/mp4";
  return "application/octet-stream";
}

/** Resolve a key to an on-disk path, preferring private storage, then the
 *  legacy public fixtures. Returns null if neither exists. */
function resolveExistingPath(key: string): string | null {
  const priv = path.join(PRIVATE_DIR, key);
  if (fs.existsSync(priv)) return priv;
  const pub = path.join(PUBLIC_DIR, key);
  if (fs.existsSync(pub)) return pub;
  return null;
}

export class LocalStorageDriver implements StorageDriver {
  readonly name = "local";

  async putObject(key: string, data: Buffer, _opts?: PutObjectOptions): Promise<void> {
    const abs = path.join(PRIVATE_DIR, key);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, data);
  }

  async getSignedUrl(): Promise<string | null> {
    return null; // local cannot sign — caller proxies via getObject
  }

  async getObject(key: string, range?: RangeRequest): Promise<ObjectStreamResult | null> {
    const abs = resolveExistingPath(key);
    if (!abs) return null;

    const totalSize = fs.statSync(abs).size;
    const contentType = contentTypeFor(key);

    if (!range) {
      return {
        body: fs.readFileSync(abs),
        contentType,
        contentLength: totalSize,
        totalSize,
        status: 200,
      };
    }

    const start = Math.max(0, range.start);
    const end = Math.min(range.end ?? totalSize - 1, totalSize - 1);
    if (start > end) {
      // Unsatisfiable range — signal with a zero-length 206 the caller can 416 on.
      return {
        body: Buffer.alloc(0),
        contentType,
        contentLength: 0,
        totalSize,
        contentRange: `bytes */${totalSize}`,
        status: 206,
      };
    }

    const fd = fs.openSync(abs, "r");
    try {
      const length = end - start + 1;
      const body = Buffer.alloc(length);
      fs.readSync(fd, body, 0, length, start);
      return {
        body,
        contentType,
        contentLength: length,
        totalSize,
        contentRange: `bytes ${start}-${end}/${totalSize}`,
        status: 206,
      };
    } finally {
      fs.closeSync(fd);
    }
  }

  async deleteObject(key: string): Promise<void> {
    const abs = path.join(PRIVATE_DIR, key);
    try {
      fs.unlinkSync(abs);
    } catch {
      // best-effort
    }
  }
}
