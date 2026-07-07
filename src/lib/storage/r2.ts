import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl as awsGetSignedUrl } from "@aws-sdk/s3-request-presigner";
import type {
  StorageDriver,
  PutObjectOptions,
  RangeRequest,
  ObjectStreamResult,
} from "./types";

/**
 * Cloudflare R2 storage driver — S3-compatible with zero egress fees.
 *
 * Env:
 *   R2_ACCOUNT_ID         — Cloudflare account ID
 *   R2_ACCESS_KEY_ID      — R2 access key
 *   R2_SECRET_ACCESS_KEY  — R2 secret
 *   R2_BUCKET             — bucket name
 *
 * The endpoint is https://<account>.r2.cloudflarestorage.com.
 * R2 supports presigned URLs, so getSignedUrl returns a real URL and the
 * stream endpoint 302-redirects the client (no proxying needed).
 */

function contentTypeFor(key: string): string {
  if (key.endsWith(".mp3")) return "audio/mpeg";
  if (key.endsWith(".wav")) return "audio/wav";
  if (key.endsWith(".m4a")) return "audio/mp4";
  if (key.endsWith(".png")) return "image/png";
  if (key.endsWith(".jpg") || key.endsWith(".jpeg")) return "image/jpeg";
  if (key.endsWith(".webp")) return "image/webp";
  return "application/octet-stream";
}

export class R2StorageDriver implements StorageDriver {
  readonly name = "r2";
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor() {
    const accountId = process.env.R2_ACCOUNT_ID;
    const accessKeyId = process.env.R2_ACCESS_KEY_ID;
    const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
    const bucket = process.env.R2_BUCKET;

    if (!accountId || !accessKeyId || !secretAccessKey || !bucket) {
      throw new Error(
        "R2 storage driver requires R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, " +
          "R2_SECRET_ACCESS_KEY, and R2_BUCKET env vars."
      );
    }

    this.bucket = bucket;
    this.client = new S3Client({
      region: "auto",
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId, secretAccessKey },
    });
  }

  async putObject(key: string, data: Buffer, opts?: PutObjectOptions): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: data,
        ContentType: opts?.contentType ?? contentTypeFor(key),
      })
    );
  }

  async getSignedUrl(key: string, expiresInSec: number): Promise<string | null> {
    try {
      return await awsGetSignedUrl(
        this.client,
        new GetObjectCommand({ Bucket: this.bucket, Key: key }),
        { expiresIn: expiresInSec }
      );
    } catch {
      return null;
    }
  }

  async getObject(key: string, range?: RangeRequest): Promise<ObjectStreamResult | null> {
    const rangeHeader = range
      ? `bytes=${range.start}-${range.end ?? ""}`
      : undefined;

    try {
      const res = await this.client.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Range: rangeHeader,
        })
      );

      if (!res.Body) return null;

      const body = Buffer.from(await res.Body.transformToByteArray());
      const totalSize = Number(res.ContentRange?.split("/")[1] ?? res.ContentLength ?? body.length);
      const contentLength = body.length;
      const isRanged = !!rangeHeader && res.$metadata.httpStatusCode === 206;

      return {
        body,
        contentType: res.ContentType ?? contentTypeFor(key),
        contentLength,
        totalSize,
        contentRange: res.ContentRange ?? undefined,
        status: isRanged ? 206 : 200,
      };
    } catch {
      return null;
    }
  }

  async deleteObject(key: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({ Bucket: this.bucket, Key: key })
    );
  }
}
