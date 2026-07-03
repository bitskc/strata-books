/**
 * Symmetric encryption for secrets stored at rest (e.g. API keys in
 * app_settings). AES-256-GCM with a key derived from SETTINGS_ENCRYPTION_KEY.
 *
 * Backward/forward compatible:
 * - Encrypted values are prefixed "enc:v1:"; plaintext values pass through
 *   unchanged (so existing rows and dev-without-a-key keep working).
 * - If no key is configured, encryptSecret is a no-op (values remain plaintext
 *   with a one-time warning) so local dev isn't blocked.
 */
import crypto from "crypto";

const PREFIX = "enc:v1:";
let warned = false;

function getKey(): Buffer | null {
  const secret = process.env.SETTINGS_ENCRYPTION_KEY;
  if (!secret) return null;
  // Derive a fixed 32-byte key from whatever length secret is provided.
  return crypto.createHash("sha256").update(secret).digest();
}

export function isEncryptionConfigured(): boolean {
  return getKey() !== null;
}

export function isEncrypted(value: string): boolean {
  return typeof value === "string" && value.startsWith(PREFIX);
}

export function encryptSecret(plaintext: string): string {
  const key = getKey();
  if (!key) {
    if (!warned) {
      console.warn(
        "[crypto] SETTINGS_ENCRYPTION_KEY not set — secret settings are stored " +
          "in plaintext. Set it in production to encrypt API keys at rest."
      );
      warned = true;
    }
    return plaintext;
  }
  if (isEncrypted(plaintext)) return plaintext; // already encrypted
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return (
    PREFIX +
    [iv.toString("base64"), tag.toString("base64"), enc.toString("base64")].join(":")
  );
}

export function decryptSecret(value: string): string {
  if (!isEncrypted(value)) return value; // plaintext passthrough
  const key = getKey();
  if (!key) return value; // cannot decrypt without the key
  const parts = value.split(":"); // ["enc","v1",iv,tag,data]
  if (parts.length !== 5) return value;
  try {
    const iv = Buffer.from(parts[2], "base64");
    const tag = Buffer.from(parts[3], "base64");
    const data = Buffer.from(parts[4], "base64");
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  } catch {
    return value; // tampered/undecryptable — return as-is rather than throwing
  }
}
