import { eventLoginHref } from "@/lib/auth";
import { EventPhoto } from "./event-photo";
import Link from "next/link";
import { categoryForType, categoryStyle } from "@/lib/categories";
import { eventDuration, type Event } from "@/lib/data";
export function Icon({
  name,
  className = "",
}: {
  name: string;
  className?: string;
}) {
  const paths: Record<string, string> = {
    network:
      "M8 8h8M8 16h8M6 10v4m12-4v4M3 3h6v6H3V3Zm12 0h6v6h-6V3ZM3 15h6v6H3v-6Zm12 0h6v6h-6v-6Z",
    book: "M12 5C8 2 3 3 3 3v16s5-1 9 2c4-3 9-2 9-2V3s-5-1-9 2Zm0 0v16",
    ball: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM5 5l14 14M5 19 19 5M3 12h18M12 3v18",
    palette:
      "M12 3a9 9 0 0 0 0 18h2a2 2 0 0 0 1-4c-1-1 0-2 1-2h2c5 0 4-12-6-12ZM7 9h.01M10 6h.01M15 6h.01M18 10h.01",
    heart: "M20 5c-3-3-7-1-8 1-1-2-5-4-8-1-5 5 8 15 8 15S25 10 20 5Z",
    settings:
      "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM9 3h6l1 3 3 1 2 5-2 5-3 1-1 3H9l-1-3-3-1-2-5 2-5 3-1 1-3",
    shield: "M12 3 3 7v5c0 5 9 9 9 9s9-4 9-9V7l-9-4Zm-4 9 3 3 5-6",
    logout: "M9 3H3v18h6m5-15 6 6-6 6m-7-6h13",
    more: "M5 12h.01M12 12h.01M19 12h.01",
    map: "m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2V5Zm6-2v16m6-14v16",
    trophy:
      "M8 3h8v5a4 4 0 0 1-8 0V3Zm0 2H4v2a4 4 0 0 0 4 4m8-6h4v2a4 4 0 0 1-4 4m-4 1v7m-4 2h8",
    user: "M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a8 8 0 0 1 16 0v2",
    leaf: "M20 3C6 2 2 9 6 16s15 1 14-13ZM5 21l10-12",
    calendar: "M4 5h16v16H4V5Zm3-3v6m10-6v6M4 10h16",
    pin: "M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 0 1 14 0ZM9 10a3 3 0 1 0 6 0 3 3 0 0 0-6 0",
    clock: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-5v5l3 2",
    search: "M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6",
    lock: "M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5z",
    arrow: "m9 5 7 7-7 7",
    bookmark: "M6 3h12v18l-6-4-6 4V3",
    check: "m5 12 4 4L19 6",
    list: "M8 6h13M8 12h13M8 18h13M3 6h1M3 12h1M3 18h1",
  };
  return (
    <svg
      className={`icon ${className}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name] || paths.calendar} />
    </svg>
  );
}
export function Category({ event }: { event: Event }) {
  const category = categoryForType(event.type);
  return (
    <span className="tag category-tag" style={categoryStyle(category)}>
      <Icon name={category.icon} />
      {category.label}
    </span>
  );
}
export function EventCard({
  event,
  href = `/events/${event.id}`,
}: {
  event: Event;
  href?: string;
}) {
  const duration = eventDuration(event);
  return (
    <Link href={event.requiresSignIn ? eventLoginHref(event.id) : href} prefetch={false} className="event-tile"
      title={event.requiresSignIn ? "Sign in to view full event details" : undefined}>
      <EventPhoto event={event} decorative thumbnail />
      <div className="grow">
        <h3>{event.title}</h3>
        <Category event={event} />
        {event.recurrenceSummary && <p className="small muted">{event.recurrenceSummary}</p>}
        {event.status !== "approved" && (
          <span className="tag purple">
            {event.status === "cancelled"
              ? "Event cancelled"
              : "Awaiting approval"}
          </span>
        )}
        <p className="event-tile-schedule">
          <span>{event.date}</span>
          <time dateTime={event.startsAt}>{event.time.split(" – ")[0]}</time>
          {duration && <span>{duration}</span>}
        </p>
        <p className="meta">
          <Icon name="pin" />
          {event.place}{event.locationZip ? " · Approximate" : ""}
          {event.distance !== undefined
            ? ` · ${event.approximateLocation ? "~" : ""}${event.distance.toFixed(event.approximateLocation ? 0 : 1)} mi`
            : ""}
        </p>
        {(event.externalOrganizer || event.registrationMode === "view_only") && (
          <p className="event-tile-notes">
            {event.externalOrganizer && "Listed by CommunityHub"}
            {event.externalOrganizer && event.registrationMode === "view_only" && " · "}
            {event.registrationMode === "view_only" && <span>View only<span className="sr-only"> · no CommunityHub registration</span></span>}
          </p>
        )}
        {event.requiresSignIn && <span className="sr-only">Sign in to view full event details</span>}
      </div>
      <Icon name={event.requiresSignIn ? "lock" : "arrow"} />
    </Link>
  );
}
export function Stats({
  values = { points: 0, events: 0, hours: 0 },
}: {
  values?: { points: number; events: number; hours: number };
}) {
  return (
    <div className="stats">
      {[
        [String(values.points), "Points"],
        [String(values.events), "Events"],
        [String(values.hours), "Volunteer hours"],
      ].map(([n, label]) => (
        <div key={label}>
          <b>{n}</b>
          <span>{label}</span>
        </div>
      ))}
    </div>
  );
}
