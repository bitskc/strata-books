import type {
  StorageDriver,
  PutObjectOptions,
  RangeRequest,
  ObjectStreamResult,
} from "./types";

/**
 * Cloudflare R2 driver — STUB.
 *
 * R2 is S3-compatible and has zero egress fees, which is attractive at
 * audiobook scale. To wire it up:
 *
 *   1. npm i @aws-sdk/client-s3 @aws-sdk/s3-request-presigner
 *   2. Set env: R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY,
 *      R2_BUCKET (endpoint: https://<account>.r2.cloudflarestorage.com).
 *   3. Implement the methods below with S3Client:
 *        putObject   -> PutObjectCommand
 *        getSignedUrl-> getSignedUrl(client, new GetObjectCommand(...), {expiresIn})
 *        getObject   -> GetObjectCommand with Range header (rarely needed, since
 *                       getSignedUrl returns a URL the client fetches directly)
 *   4. Add "r2" to the switch in ./index.ts (already present).
 *
 * Kept as a stub so the storage layer is genuinely swappable without pulling
 * the AWS SDK into the dependency tree before it's needed.
 */
function notImplemented(): never {
  throw new Error(
    "R2 storage driver is not yet implemented. Install @aws-sdk/client-s3 + " +
      "@aws-sdk/s3-request-presigner, set the R2_* env vars, and implement " +
      "src/lib/storage/r2.ts. See the file header for the exact steps."
  );
}

export class R2StorageDriver implements StorageDriver {
  readonly name = "r2";
  async putObject(_key: string, _data: Buffer, _opts?: PutObjectOptions): Promise<void> {
    notImplemented();
  }
  async getSignedUrl(_key: string, _expiresInSec: number): Promise<string | null> {
    notImplemented();
  }
  async getObject(_key: string, _range?: RangeRequest): Promise<ObjectStreamResult | null> {
    notImplemented();
  }
}
