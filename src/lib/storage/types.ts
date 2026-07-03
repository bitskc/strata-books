/**
 * Storage abstraction for durable audio (and other binary assets).
 *
 * The app is storage-agnostic: a driver is selected at runtime via the
 * STORAGE_DRIVER env var. Audio is written by the pipeline and read back
 * through the tier-checked stream endpoint — never served as a public
 * static file — so the paywall is enforced on every byte.
 */

export interface PutObjectOptions {
  contentType?: string;
  /** Overwrite an existing object at the same key. Default true. */
  upsert?: boolean;
}

export interface RangeRequest {
  /** Inclusive start byte. */
  start: number;
  /** Inclusive end byte. Omit for "to end of object". */
  end?: number;
}

export interface ObjectStreamResult {
  /** Raw bytes for the (possibly ranged) response. */
  body: Buffer;
  contentType: string;
  /** Size of this response body (the ranged slice, if a range was given). */
  contentLength: number;
  /** Size of the full object. */
  totalSize: number;
  /** Set for a 206 response, e.g. "bytes 0-1023/4096". */
  contentRange?: string;
  status: 200 | 206;
}

export interface StorageDriver {
  /** Stable driver name, for logging/diagnostics. */
  readonly name: string;

  /** Write an object at `key`. */
  putObject(key: string, data: Buffer, opts?: PutObjectOptions): Promise<void>;

  /**
   * Return a short-lived signed URL for `key`, or null if this driver cannot
   * sign (in which case the caller must proxy the bytes via getObject).
   */
  getSignedUrl(key: string, expiresInSec: number): Promise<string | null>;

  /**
   * Read object bytes for proxying. Honors an optional byte range. Returns
   * null if the object does not exist. Only needed for non-signing drivers.
   */
  getObject(key: string, range?: RangeRequest): Promise<ObjectStreamResult | null>;

  /** Best-effort delete; optional. */
  deleteObject?(key: string): Promise<void>;
}
