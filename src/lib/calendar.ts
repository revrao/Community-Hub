import type { Event } from "./data.ts";
const text = (value: string) => value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").replace(/\\/g, "\\\\").replace(/\r\n|\r|\n/g, "\\n").replace(/;/g, "\\;").replace(/,/g, "\\,");
function utc(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(+date) || date.getUTCFullYear() < 1 || date.getUTCFullYear() > 9999) throw Error("Invalid calendar date");
  return date.toISOString().slice(0,19).replace(/[-:]/g, "") + "Z";
}
export function calendarAvailable(event: Pick<Event,"startsAt" | "endsAt">) {
  return Number.isFinite(Date.parse(event.startsAt)) && Number.isFinite(Date.parse(event.endsAt)) && Date.parse(event.endsAt) > Date.parse(event.startsAt);
}
// RFC 5545 folds content lines at 75 UTF-8 octets, never splitting a code point.
export function foldCalendarLine(value: string) {
  const encoder = new TextEncoder(); let line = "", output = "", bytes = 0;
  for (const char of value) {
    const length = encoder.encode(char).length;
    if (bytes + length > 75) { output += line + "\r\n"; line = " "; bytes = 1; }
    line += char; bytes += length;
  }
  return output + line;
}
export function createCalendar(event: Pick<Event,"id" | "title" | "startsAt" | "endsAt" | "place" | "address" | "description">, demo = false, now = new Date()) {
  if (!calendarAvailable(event)) throw Error("A valid event start and end time are required.");
  const notice = "DEMO ONLY — fictional activity. Do not attend based on this calendar entry.";
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//CommunityHub//Event Calendar//EN", "CALSCALE:GREGORIAN", "BEGIN:VEVENT",
    `UID:${encodeURIComponent(event.id)}@communityhub`, `DTSTAMP:${utc(now.toISOString())}`, `DTSTART:${utc(event.startsAt)}`, `DTEND:${utc(event.endsAt)}`,
    `SUMMARY:${text((demo ? "[DEMO] " : "") + event.title)}`, `LOCATION:${text([event.place,event.address].filter(Boolean).join(", "))}`,
    `DESCRIPTION:${text((demo ? notice + "\n\n" : "") + (event.description || ""))}`, `STATUS:${demo ? "TENTATIVE" : "CONFIRMED"}`, `TRANSP:${demo ? "TRANSPARENT" : "OPAQUE"}`, "END:VEVENT", "END:VCALENDAR"].map(foldCalendarLine).join("\r\n") + "\r\n";
}
