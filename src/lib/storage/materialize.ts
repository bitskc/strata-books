import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { getStorage } from "./index";
import { normalizeAudioKey, isExternalUrl } from "./keys";

export interface MaterializedFile {
  /** Local absolute path FFmpeg/ffprobe can read. */
  path: string;
  /** Remove the temp file (and its temp dir). No-op for pass-through URLs. */
  cleanup: () => void;
}

/**
 * Resolve a stored audio reference to something FFmpeg can read locally.
 *
 * - External http(s) URL  → passed through unchanged (FFmpeg reads URLs).
 * - Storage key / path     → downloaded via the storage driver into a temp
 *   file so the pipeline can process it regardless of which driver (local,
 *   Supabase, R2) or which instance produced it.
 *
 * Callers MUST invoke cleanup() when done.
 */
export async function materializeToTempFile(stored: string): Promise<MaterializedFile> {
  if (isExternalUrl(stored)) {
    return { path: stored, cleanup: () => {} };
  }

  const key = normalizeAudioKey(stored);
  if (!key) {
    throw new Error(`Cannot materialize empty/invalid audio reference: "${stored}"`);
  }

  const obj = await getStorage().getObject(key);
  if (!obj) {
    throw new Error(`Audio object not found in storage: "${key}"`);
  }

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "strata-mat-"));
  const filePath = path.join(dir, path.basename(key));
  fs.writeFileSync(filePath, obj.body);

  return {
    path: filePath,
    cleanup: () => {
      try {
        fs.rmSync(dir, { recursive: true, force: true });
      } catch {
        // best-effort
      }
    },
  };
}
