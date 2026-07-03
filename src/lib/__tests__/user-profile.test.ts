import { describe, it, expect } from "vitest";
import { parseSessionUserId } from "@/lib/user-profile";

describe("parseSessionUserId", () => {
  it("parses a normal serial id string", () => {
    expect(parseSessionUserId("1")).toBe(1);
    expect(parseSessionUserId("42")).toBe(42);
    expect(parseSessionUserId("999999")).toBe(999999);
  });

  it("rejects non-numeric strings (e.g. a stray Supabase uuid)", () => {
    expect(parseSessionUserId("a1b2c3d4-0000-0000-0000-000000000000")).toBeNull();
    expect(parseSessionUserId("abc")).toBeNull();
    expect(parseSessionUserId("")).toBeNull();
  });

  it("rejects zero, negatives and non-integers", () => {
    expect(parseSessionUserId("0")).toBeNull();
    expect(parseSessionUserId("-5")).toBeNull();
    expect(parseSessionUserId("1.5")).toBeNull();
    expect(parseSessionUserId("1e3")).toBeNull();
  });

  it("rejects values that would overflow a safe integer", () => {
    expect(parseSessionUserId("99999999999999999999")).toBeNull();
  });

  it("rejects whitespace-padded and injection-y input", () => {
    expect(parseSessionUserId(" 1 ")).toBeNull();
    expect(parseSessionUserId("1; DROP TABLE users")).toBeNull();
  });
});
