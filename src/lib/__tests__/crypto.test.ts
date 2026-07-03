import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { encryptSecret, decryptSecret, isEncrypted } from "@/lib/crypto";

const KEY = "test-encryption-key-please-rotate";

describe("secret encryption", () => {
  const original = process.env.SETTINGS_ENCRYPTION_KEY;
  beforeEach(() => {
    process.env.SETTINGS_ENCRYPTION_KEY = KEY;
  });
  afterEach(() => {
    if (original === undefined) delete process.env.SETTINGS_ENCRYPTION_KEY;
    else process.env.SETTINGS_ENCRYPTION_KEY = original;
  });

  it("round-trips a secret", () => {
    const secret = "sk-ant-super-secret-api-key-123";
    const enc = encryptSecret(secret);
    expect(isEncrypted(enc)).toBe(true);
    expect(enc).not.toContain(secret);
    expect(decryptSecret(enc)).toBe(secret);
  });

  it("produces a different ciphertext each time (random IV)", () => {
    const a = encryptSecret("same-value");
    const b = encryptSecret("same-value");
    expect(a).not.toBe(b);
    expect(decryptSecret(a)).toBe("same-value");
    expect(decryptSecret(b)).toBe("same-value");
  });

  it("passes plaintext through decrypt unchanged (backward compat)", () => {
    expect(decryptSecret("plain-legacy-value")).toBe("plain-legacy-value");
  });

  it("returns tampered ciphertext as-is rather than throwing", () => {
    const enc = encryptSecret("value");
    const tampered = enc.slice(0, -4) + "AAAA";
    expect(() => decryptSecret(tampered)).not.toThrow();
  });

  it("no-ops when no key is configured", () => {
    delete process.env.SETTINGS_ENCRYPTION_KEY;
    const enc = encryptSecret("value");
    expect(isEncrypted(enc)).toBe(false);
    expect(enc).toBe("value");
  });
});
