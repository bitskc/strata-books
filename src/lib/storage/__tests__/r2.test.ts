import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Mock @aws-sdk/client-s3
const mockSend = vi.fn();
vi.mock("@aws-sdk/client-s3", () => ({
  S3Client: class MockS3Client {
    send = mockSend;
  },
  PutObjectCommand: class MockPutObjectCommand {
    constructor(public input: any) {}
    __type = "PutObject";
  },
  GetObjectCommand: class MockGetObjectCommand {
    constructor(public input: any) {}
    __type = "GetObject";
  },
  DeleteObjectCommand: class MockDeleteObjectCommand {
    constructor(public input: any) {}
    __type = "DeleteObject";
  },
}));

// Mock @aws-sdk/s3-request-presigner
vi.mock("@aws-sdk/s3-request-presigner", () => ({
  getSignedUrl: vi.fn().mockResolvedValue("https://r2.example.com/signed-url"),
}));

import { R2StorageDriver } from "@/lib/storage/r2";

const R2_ENV = {
  R2_ACCOUNT_ID: "test-account",
  R2_ACCESS_KEY_ID: "test-key",
  R2_SECRET_ACCESS_KEY: "test-secret",
  R2_BUCKET: "test-bucket",
};

describe("R2StorageDriver", () => {
  beforeEach(() => {
    vi.resetModules();
    mockSend.mockReset();
    Object.entries(R2_ENV).forEach(([k, v]) => (process.env[k] = v));
  });

  afterEach(() => {
    Object.keys(R2_ENV).forEach((k) => delete process.env[k]);
  });

  describe("constructor", () => {
    it("throws if any required env var is missing", () => {
      delete process.env.R2_BUCKET;
      expect(() => new R2StorageDriver()).toThrow("R2_BUCKET");
    });

    it("constructs with all env vars set", () => {
      expect(() => new R2StorageDriver()).not.toThrow();
    });
  });

  describe("putObject", () => {
    it("sends a PutObjectCommand with correct key, bucket, and content type", async () => {
      mockSend.mockResolvedValue({});
      const driver = new R2StorageDriver();
      const data = Buffer.from("audio-bytes");
      await driver.putObject("audio/book-1/episode-1/full.mp3", data);

      expect(mockSend).toHaveBeenCalledTimes(1);
      const cmd = mockSend.mock.calls[0][0];
      expect(cmd.__type).toBe("PutObject");
      expect(cmd.input.Bucket).toBe("test-bucket");
      expect(cmd.input.Key).toBe("audio/book-1/episode-1/full.mp3");
      expect(cmd.input.Body).toBe(data);
      expect(cmd.input.ContentType).toBe("audio/mpeg");
    });

    it("uses custom contentType when provided", async () => {
      mockSend.mockResolvedValue({});
      const driver = new R2StorageDriver();
      await driver.putObject("test.bin", Buffer.from("x"), { contentType: "custom/type" });

      const cmd = mockSend.mock.calls[0][0];
      expect(cmd.input.ContentType).toBe("custom/type");
    });
  });

  describe("getSignedUrl", () => {
    it("returns a signed URL from the presigner", async () => {
      const driver = new R2StorageDriver();
      const url = await driver.getSignedUrl("audio/test.mp3", 300);

      expect(url).toBe("https://r2.example.com/signed-url");
    });

    it("returns null if presigner throws", async () => {
      const { getSignedUrl } = await import("@aws-sdk/s3-request-presigner");
      vi.mocked(getSignedUrl).mockRejectedValueOnce(new Error("sign failed"));
      const driver = new R2StorageDriver();
      const url = await driver.getSignedUrl("audio/test.mp3", 300);

      expect(url).toBeNull();
    });
  });

  describe("getObject", () => {
    it("returns body and metadata for a full object", async () => {
      const bodyBytes = Buffer.from("audio-data");
      mockSend.mockResolvedValue({
        Body: { transformToByteArray: async () => new Uint8Array(bodyBytes) },
        ContentType: "audio/mpeg",
        ContentLength: bodyBytes.length,
        $metadata: { httpStatusCode: 200 },
      });

      const driver = new R2StorageDriver();
      const result = await driver.getObject("audio/test.mp3");

      expect(result).not.toBeNull();
      expect(result!.body).toEqual(bodyBytes);
      expect(result!.contentType).toBe("audio/mpeg");
      expect(result!.contentLength).toBe(bodyBytes.length);
      expect(result!.totalSize).toBe(bodyBytes.length);
      expect(result!.status).toBe(200);
    });

    it("handles range requests with 206 status", async () => {
      const bodyBytes = Buffer.from("partial-audio");
      mockSend.mockResolvedValue({
        Body: { transformToByteArray: async () => new Uint8Array(bodyBytes) },
        ContentType: "audio/mpeg",
        ContentLength: bodyBytes.length,
        ContentRange: `bytes 0-${bodyBytes.length - 1}/1024`,
        $metadata: { httpStatusCode: 206 },
      });

      const driver = new R2StorageDriver();
      const result = await driver.getObject("audio/test.mp3", { start: 0, end: 12 });

      expect(result).not.toBeNull();
      expect(result!.status).toBe(206);
      expect(result!.contentRange).toBe(`bytes 0-${bodyBytes.length - 1}/1024`);
      expect(result!.totalSize).toBe(1024);
    });

    it("returns null when object does not exist", async () => {
      mockSend.mockRejectedValue(new Error("NoSuchKey"));
      const driver = new R2StorageDriver();
      const result = await driver.getObject("audio/missing.mp3");

      expect(result).toBeNull();
    });

    it("passes Range header for ranged requests", async () => {
      mockSend.mockResolvedValue({
        Body: { transformToByteArray: async () => new Uint8Array(Buffer.from("x")) },
        ContentType: "audio/mpeg",
        ContentLength: 1,
        $metadata: { httpStatusCode: 206 },
      });

      const driver = new R2StorageDriver();
      await driver.getObject("audio/test.mp3", { start: 100, end: 200 });

      const cmd = mockSend.mock.calls[0][0];
      expect(cmd.input.Range).toBe("bytes=100-200");
    });

    it("passes open-ended range when end is omitted", async () => {
      mockSend.mockResolvedValue({
        Body: { transformToByteArray: async () => new Uint8Array(Buffer.from("x")) },
        ContentType: "audio/mpeg",
        ContentLength: 1,
        $metadata: { httpStatusCode: 206 },
      });

      const driver = new R2StorageDriver();
      await driver.getObject("audio/test.mp3", { start: 100 });

      const cmd = mockSend.mock.calls[0][0];
      expect(cmd.input.Range).toBe("bytes=100-");
    });
  });

  describe("deleteObject", () => {
    it("sends a DeleteObjectCommand with correct key and bucket", async () => {
      mockSend.mockResolvedValue({});
      const driver = new R2StorageDriver();
      await driver.deleteObject("audio/test.mp3");

      const cmd = mockSend.mock.calls[0][0];
      expect(cmd.__type).toBe("DeleteObject");
      expect(cmd.input.Bucket).toBe("test-bucket");
      expect(cmd.input.Key).toBe("audio/test.mp3");
    });
  });
});
