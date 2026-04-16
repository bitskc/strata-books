import { describe, it, expect } from "vitest";
import { calculateStreak, computeBadges } from "@/lib/streaks";

describe("calculateStreak", () => {
  it("returns 1 when no prior activity", () => {
    expect(calculateStreak(0, null)).toBe(1);
  });

  it("keeps streak on same day", () => {
    const now = new Date("2026-04-15T14:00:00");
    const lastActive = new Date("2026-04-15T08:00:00");
    expect(calculateStreak(5, lastActive, now)).toBe(5);
  });

  it("returns at least 1 on same day even if streak was 0", () => {
    const now = new Date("2026-04-15T14:00:00");
    const lastActive = new Date("2026-04-15T08:00:00");
    expect(calculateStreak(0, lastActive, now)).toBe(1);
  });

  it("increments streak on consecutive day", () => {
    const now = new Date("2026-04-15T10:00:00");
    const lastActive = new Date("2026-04-14T22:00:00");
    expect(calculateStreak(3, lastActive, now)).toBe(4);
  });

  it("increments from 0 to 1 on consecutive day", () => {
    const now = new Date("2026-04-15T10:00:00");
    const lastActive = new Date("2026-04-14T10:00:00");
    expect(calculateStreak(0, lastActive, now)).toBe(1);
  });

  it("resets streak after 2-day gap", () => {
    const now = new Date("2026-04-15T10:00:00");
    const lastActive = new Date("2026-04-12T10:00:00");
    expect(calculateStreak(10, lastActive, now)).toBe(1);
  });

  it("resets streak after week gap", () => {
    const now = new Date("2026-04-15T10:00:00");
    const lastActive = new Date("2026-04-07T10:00:00");
    expect(calculateStreak(30, lastActive, now)).toBe(1);
  });

  it("handles month boundary correctly (consecutive)", () => {
    const now = new Date("2026-05-01T10:00:00");
    const lastActive = new Date("2026-04-30T23:00:00");
    expect(calculateStreak(7, lastActive, now)).toBe(8);
  });

  it("handles year boundary correctly (consecutive)", () => {
    const now = new Date("2027-01-01T10:00:00");
    const lastActive = new Date("2026-12-31T23:00:00");
    expect(calculateStreak(14, lastActive, now)).toBe(15);
  });
});

describe("computeBadges", () => {
  it("returns all badges unearned for brand new user", () => {
    const badges = computeBadges(false, 0, 0, 0);
    expect(badges).toHaveLength(7);
    expect(badges.every((b) => !b.earned)).toBe(true);
  });

  it("earns first_listen when user has listened", () => {
    const badges = computeBadges(true, 0, 0, 0);
    const firstListen = badges.find((b) => b.id === "first_listen");
    expect(firstListen?.earned).toBe(true);
  });

  it("earns five_complete at exactly 5 episodes", () => {
    const badges = computeBadges(true, 5, 0, 0);
    expect(badges.find((b) => b.id === "five_complete")?.earned).toBe(true);
    expect(badges.find((b) => b.id === "bookworm")?.earned).toBe(false);
  });

  it("earns bookworm at 10 episodes", () => {
    const badges = computeBadges(true, 10, 0, 0);
    expect(badges.find((b) => b.id === "bookworm")?.earned).toBe(true);
  });

  it("earns note_taker at 5 notes", () => {
    const badges = computeBadges(true, 0, 5, 0);
    expect(badges.find((b) => b.id === "note_taker")?.earned).toBe(true);
    expect(badges.find((b) => b.id === "prolific")?.earned).toBe(false);
  });

  it("earns prolific at 20 notes", () => {
    const badges = computeBadges(true, 0, 20, 0);
    expect(badges.find((b) => b.id === "prolific")?.earned).toBe(true);
  });

  it("earns week_streak at 7 days", () => {
    const badges = computeBadges(true, 0, 0, 7);
    expect(badges.find((b) => b.id === "week_streak")?.earned).toBe(true);
    expect(badges.find((b) => b.id === "month_streak")?.earned).toBe(false);
  });

  it("earns month_streak at 30 days", () => {
    const badges = computeBadges(true, 0, 0, 30);
    expect(badges.find((b) => b.id === "month_streak")?.earned).toBe(true);
    expect(badges.find((b) => b.id === "week_streak")?.earned).toBe(true);
  });

  it("handles negative streak defensively", () => {
    const badges = computeBadges(true, 0, 0, -5);
    expect(badges.find((b) => b.id === "week_streak")?.earned).toBe(false);
  });

  it("earns all badges for power user", () => {
    const badges = computeBadges(true, 15, 25, 45);
    expect(badges.every((b) => b.earned)).toBe(true);
  });
});
