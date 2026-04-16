import { describe, it, expect } from "vitest";
import { formatTime, formatTimeClock } from "@/lib/format";

describe("formatTime", () => {
  it("formats 0 seconds as 0m", () => {
    expect(formatTime(0)).toBe("0m");
  });

  it("formats seconds under a minute as 0m", () => {
    expect(formatTime(30)).toBe("0m");
    expect(formatTime(59)).toBe("0m");
  });

  it("formats exactly 1 minute", () => {
    expect(formatTime(60)).toBe("1m");
  });

  it("formats 90 seconds as 1m", () => {
    expect(formatTime(90)).toBe("1m");
  });

  it("formats minutes without hours", () => {
    expect(formatTime(600)).toBe("10m");
    expect(formatTime(3599)).toBe("59m");
  });

  it("formats hours and minutes", () => {
    expect(formatTime(3600)).toBe("1h 0m");
    expect(formatTime(3662)).toBe("1h 1m");
    expect(formatTime(7200)).toBe("2h 0m");
    expect(formatTime(7380)).toBe("2h 3m");
  });
});

describe("formatTimeClock", () => {
  it("formats 0 as 0:00", () => {
    expect(formatTimeClock(0)).toBe("0:00");
  });

  it("formats seconds only", () => {
    expect(formatTimeClock(5)).toBe("0:05");
    expect(formatTimeClock(30)).toBe("0:30");
  });

  it("formats minutes and seconds", () => {
    expect(formatTimeClock(90)).toBe("1:30");
    expect(formatTimeClock(605)).toBe("10:05");
  });

  it("formats hours:minutes:seconds with zero padding", () => {
    expect(formatTimeClock(3600)).toBe("1:00:00");
    expect(formatTimeClock(3662)).toBe("1:01:02");
    expect(formatTimeClock(36000)).toBe("10:00:00");
  });
});
