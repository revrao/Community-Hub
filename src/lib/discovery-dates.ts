export const dateFilters = [
  ["any", "Any date"],
  ["today", "Today"],
  ["tomorrow", "Tomorrow"],
  ["weekend", "This weekend"],
  ["week", "Next 7 days"],
  ["30days", "Next 30 days"],
  ["month", "This month"],
  ["nextmonth", "Next month"],
] as const;
export const distanceFilters = ["1", "5", "10", "25", "50"] as const;
export const discoveryTimeZone = "America/Los_Angeles";
const dayMs = 86400000;
// Calendar-day ordinals avoid assuming every local day lasts 24 hours at DST changes.
function calendarDay(instant: number, timezone: string): number {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  });
  const parts = formatter.formatToParts(new Date(instant));
  const number = (name: string) =>
    Number(parts.find((p) => p.type === name)?.value);
  return Date.UTC(number("year"), number("month") - 1, number("day")) / dayMs;
}
export function matchesDate(
  event: { startsAt: string; endsAt: string; timezone: string },
  filter: string,
  now: Date,
) {
  const start = Date.parse(event.startsAt),
    end = Date.parse(event.endsAt),
    current = now.getTime();
  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    end <= current ||
    end <= start
  )
    return false;
  if (filter === "any") return true;
  let zone = event.timezone || discoveryTimeZone;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
  } catch {
    zone = discoveryTimeZone;
  }
  const today = calendarDay(current, zone);
  const date = new Date(today * dayMs);
  const monthStart =
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1) / dayMs;
  const nextMonth =
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1) / dayMs;
  let first = today,
    last = today;
  switch (filter) {
    case "today":
      break;
    case "tomorrow":
      first = last = today + 1;
      break;
    case "weekend": {
      const weekday = date.getUTCDay();
      first = weekday === 0 ? today - 1 : today + ((6 - weekday + 7) % 7);
      last = first + 1;
      break;
    }
    case "week":
      last = today + 6;
      break;
    case "30days":
      last = today + 29;
      break;
    case "month":
      first = monthStart;
      last = nextMonth - 1;
      break;
    case "nextmonth":
      first = nextMonth;
      last =
        Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 2, 1) / dayMs - 1;
      break;
    default:
      return false;
  }
  // End is exclusive: an event ending exactly at midnight does not run into the next day.
  const visibleStart = calendarDay(Math.max(start, current), zone);
  const visibleEnd = calendarDay(end - 1, zone);
  return visibleStart <= last && visibleEnd >= first;
}
