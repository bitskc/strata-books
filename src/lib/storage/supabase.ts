import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type {
  StorageDriver,
  PutObjectOptions,
  RangeRequest,
  ObjectStreamResult,
} from "./types";

/**
 * Supabase Storage driver (production default when configured).
 *
 * Audio lives in a PRIVATE bucket; the app mints short-lived signed URLs after
 * a server-side tier check. Signed URLs support Range natively (Supabase +
 * CDN), so the client streams/seeks directly and we never proxy bytes.
 *
 * Requires: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY.
 * Optional:  SUPABASE_AUDIO_BUCKET (default "audio").
 */
export class SupabaseStorageDriver implements StorageDriver {
  readonly name = "supabase";
  private client: SupabaseClient;
  private bucket: string;

  constructor() {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !serviceKey) {
      throw new Error(
        "SupabaseStorageDriver requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY"
      );
    }
    this.bucket = process.env.SUPABASE_AUDIO_BUCKET ?? "audio";
    this.client = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  async putObject(key: string, data: Buffer, opts?: PutObjectOptions): Promise<void> {
    const { error } = await this.client.storage.from(this.bucket).upload(key, data, {
      contentType: opts?.contentType ?? "application/octet-stream",
      upsert: opts?.upsert ?? true,
    });
    if (error) throw new Error(`Supabase upload failed for ${key}: ${error.message}`);
  }

  async getSignedUrl(key: string, expiresInSec: number): Promise<string | null> {
    const { data, error } = await this.client.storage
      .from(this.bucket)
      .createSignedUrl(key, expiresInSec);
    if (error || !data?.signedUrl) return null;
    return data.signedUrl;
  }

  // A signing driver never needs to proxy, but implement for completeness.
  async getObject(key: string, range?: RangeRequest): Promise<ObjectStreamResult | null> {
    const { data, error } = await this.client.storage.from(this.bucket).download(key);
    if (error || !data) return null;
    const full = Buffer.from(await data.arrayBuffer());
    const contentType = data.type || "audio/mpeg";
    if (!range) {
      return { body: full, contentType, contentLength: full.length, totalSize: full.length, status: 200 };
    }
    const start = Math.max(0, range.start);
    const end = Math.min(range.end ?? full.length - 1, full.length - 1);
    const slice = full.subarray(start, end + 1);
    return {
      body: slice,
      contentType,
      contentLength: slice.length,
      totalSize: full.length,
      contentRange: `bytes ${start}-${end}/${full.length}`,
      status: 206,
    };
  }

  async deleteObject(key: string): Promise<void> {
    await this.client.storage.from(this.bucket).remove([key]);
  }
}
