import { describe, it, expect } from "vitest";
import * as fs from "fs";
import * as path from "path";
import { LocalStorageDriver } from "@/lib/storage/local";

// Exercises real file I/O + Range slicing against a committed sample MP3.
// Resolves via the public/ fallback path (legacy fixtures).
const SAMPLE_KEY = "audio/book-4/episode-1/full.mp3";
const samplePath = path.join(process.cwd(), "public", SAMPLE_KEY);
const sampleExists = fs.existsSync(samplePath);

describe.runIf(sampleExists)("LocalStorageDriver.getObject (real file)", () => {
  const driver = new LocalStorageDriver();

  it("returns the full object with an audio content type", async () => {
    const obj = await driver.getObject(SAMPLE_KEY);
    expect(obj).not.toBeNull();
    const size = fs.statSync(samplePath).size;
    expect(obj!.status).toBe(200);
    expect(obj!.contentType).toBe("audio/mpeg");
    expect(obj!.contentLength).toBe(size);
    expect(obj!.totalSize).toBe(size);
    expect(obj!.body.length).toBe(size);
  });

  it("serves a byte range as a 206 with a correct Content-Range and slice", async () => {
    const obj = await driver.getObject(SAMPLE_KEY, { start: 0, end: 1023 });
    expect(obj).not.toBeNull();
    const size = fs.statSync(samplePath).size;
    expect(obj!.status).toBe(206);
    expect(obj!.contentLength).toBe(1024);
    expect(obj!.body.length).toBe(1024);
    expect(obj!.contentRange).toBe(`bytes 0-1023/${size}`);

    // The ranged slice must equal the same bytes read directly.
    const expected = fs.readFileSync(samplePath).subarray(0, 1024);
    expect(Buffer.compare(obj!.body, expected)).toBe(0);
  });

  it("clamps an over-long range end to the object size", async () => {
    const size = fs.statSync(samplePath).size;
    const obj = await driver.getObject(SAMPLE_KEY, { start: size - 10, end: size + 5000 });
    expect(obj!.status).toBe(206);
    expect(obj!.contentLength).toBe(10);
    expect(obj!.contentRange).toBe(`bytes ${size - 10}-${size - 1}/${size}`);
  });

  it("returns null for a missing object", async () => {
    const obj = await driver.getObject("audio/book-4/episode-1/does-not-exist.mp3");
    expect(obj).toBeNull();
  });
});
