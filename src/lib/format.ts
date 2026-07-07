/**
 * Format a duration in seconds as a concise human-readable string.
 * Examples: 0s → "0m", 90s → "1m", 3662s → "1h 1m"
 */
export function formatTime(positionSeconds: number): string {
  const hours = Math.floor(positionSeconds / 3600);
  const minutes = Math.floor((positionSeconds % 3600) / 60);

  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }

  return `${minutes}m`;
}

/**
 * Format a position (in seconds) as a clock-style timestamp.
 * Examples: 90s → "1:30", 3662s → "1:01:02"
 */
export function formatTimeClock(positionSeconds: number): string {
  const total = Math.floor(positionSeconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }

  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}
