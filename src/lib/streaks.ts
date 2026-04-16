/**
 * Pure streak calculation logic — extracted for testability.
 */

/**
 * Calculate the new streak value given current streak state and today's date.
 *
 * Rules:
 * - Same day as last active: keep current streak (minimum 1)
 * - Consecutive day (yesterday): increment streak
 * - Gap > 1 day or no prior activity: reset to 1
 */
export function calculateStreak(
  currentStreakDays: number,
  lastActiveDate: Date | null,
  now: Date = new Date(),
): number {
  if (!lastActiveDate) return 1;

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const lastDay = new Date(
    lastActiveDate.getFullYear(),
    lastActiveDate.getMonth(),
    lastActiveDate.getDate(),
  );
  const diffDays = Math.round(
    (today.getTime() - lastDay.getTime()) / 86_400_000,
  );

  if (diffDays === 0) {
    return Math.max(currentStreakDays, 1);
  }
  if (diffDays === 1) {
    return (currentStreakDays || 0) + 1;
  }
  // Gap > 1 day: reset
  return 1;
}

/**
 * Compute which badges a user has earned.
 */
export interface Badge {
  id: string;
  label: string;
  description: string;
  icon: string;
  earned: boolean;
}

export function computeBadges(
  hasListened: boolean,
  completedEpisodes: number,
  noteCount: number,
  streakDays: number,
): Badge[] {
  const streak = Math.max(0, streakDays ?? 0);
  return [
    { id: "first_listen", label: "First Listen", description: "Started your first episode", icon: "🎧", earned: hasListened },
    { id: "five_complete", label: "Dedicated Listener", description: "Completed 5 episodes", icon: "📚", earned: completedEpisodes >= 5 },
    { id: "bookworm", label: "Bookworm", description: "Completed 10 episodes", icon: "🐛", earned: completedEpisodes >= 10 },
    { id: "note_taker", label: "Note Taker", description: "Saved 5 notes", icon: "✍️", earned: noteCount >= 5 },
    { id: "prolific", label: "Prolific Scholar", description: "Saved 20 notes", icon: "📝", earned: noteCount >= 20 },
    { id: "week_streak", label: "Week Streak", description: "7-day listening streak", icon: "🔥", earned: streak >= 7 },
    { id: "month_streak", label: "Month Streak", description: "30-day listening streak", icon: "⭐", earned: streak >= 30 },
  ];
}
