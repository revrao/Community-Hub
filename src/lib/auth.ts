const eventIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isEventId(id: string): boolean {
  return eventIdPattern.test(id);
}

export function isEventDestination(path: string): boolean {
  return path.startsWith("/events/") && isEventId(path.slice("/events/".length));
}

export function eventLoginHref(id: string): string {
  return authLoginHref(isEventId(id) ? `/events/${id}` : "/profile");
}

export function authLoginHref(next: string, error?: "oauth" | "confirmation"): string {
  const params = new URLSearchParams({ next: safeNext(next) });
  if (error) params.set("error", error);
  return `/login?${params}`;
}

export const confirmationReturnCookie = "communityhub-confirm-next";

export function safeNext(value: string | null | undefined) {
  return typeof value === "string" && value.startsWith("/") &&
    !value.startsWith("//") &&
    !value.includes("\\") &&
    !/[\u0000-\u0020\u007f]/.test(value)
    ? value
    : "/profile";
}
export function databaseMessage(message: string) {
  if (
    /schema cache|does not exist|could not find|permission denied for schema/i.test(
      message,
    )
  )
    return "Database setup is not complete. Apply the CommunityHub migrations, then try again.";
  return "Unable to load CommunityHub data. Please try again or check the database connection.";
}
