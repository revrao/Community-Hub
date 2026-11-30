import type { Event } from "./data.ts";

export function safeEventWebsite(value: string | null | undefined): string | null {
  const website = value?.trim();
  if (!website || !/^https:\/\/[^\s\\/]/i.test(website) || /[\s\\]/.test(website)) return null;
  try {
    const url = new URL(website);
    return url.hostname && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export type RegistrationStatus = "registered" | "cancelled" | null;
export function eventActions(
  event: Pick<Event, "status" | "startsAt" | "endsAt" | "registrationMode">,
  registration: RegistrationStatus,
  spots: number | null,
  now = new Date(),
) {
  const ended = Date.parse(event.endsAt) <= now.getTime();
  const open =
    event.registrationMode !== "view_only" && event.status === "approved" && Date.parse(event.startsAt) > now.getTime();
  return {
    open,
    ended,
    cancel: open && registration === "registered",
    register: open && registration !== "registered" && spots !== 0,
    save: event.status === "approved" && !ended && registration !== "cancelled",
    label: registration === "cancelled" ? "Register Again" : "Sign Up",
  };
}
