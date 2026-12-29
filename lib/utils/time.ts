/**
 * Converts a 24-hour time string (e.g. "13:30:00", "13:30", "09:05")
 * into a clean 12-hour AM/PM string (e.g. "1:30 PM", "9:05 AM").
 */
export function formatTime12h(timeStr?: string | null): string {
  if (!timeStr) return "";
  const trimmed = String(timeStr).trim();
  // Already contains AM/PM
  if (/\b(am|pm)\b/i.test(trimmed)) return trimmed;

  const match = trimmed.match(/^(\d{1,2}):(\d{2})(?::\d{2})?/);
  if (!match) return trimmed;

  const rawHour = Number.parseInt(match[1], 10);
  const minutes = match[2];
  if (Number.isNaN(rawHour) || rawHour < 0 || rawHour > 23) return trimmed;

  const period = rawHour >= 12 ? "PM" : "AM";
  const hour12 = rawHour % 12 === 0 ? 12 : rawHour % 12;
  return `${hour12}:${minutes} ${period}`;
}

/**
 * Formats a start & end 24-hour time pair into a 12-hour range
 * (e.g. "1:30 PM – 2:30 PM").
 */
export function formatTimeRange12h(
  startTime?: string | null,
  endTime?: string | null
): string {
  const start = formatTime12h(startTime);
  const end = formatTime12h(endTime);
  if (start && end) return `${start} – ${end}`;
  return start || end || "";
}
