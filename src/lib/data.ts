import { categoryImages } from "./event-images.ts";
import { safeEventWebsite } from "./event-actions.ts";
import {
  categoryForValue,
  categoryForType,
  type CategoryId,
  type EventType,
} from "./categories.ts";
import { matchesDate } from "./discovery-dates.ts";
export type EventRow = {
  event_series?: import("./series-horizon.ts").SeriesHorizon | null;
  series_id?: string | null;
  recurrence_summary?: string | null;
  id: string;
  organizer_id: string;
  organizer_name?: string | null;
  registration_mode?: 'communityhub' | 'view_only';
  external_organizer?: string | null;
  external_organization?: string | null;
  external_website?: string | null;
  external_contact?: string | null;
  image_url?: string | null;
  title: string;
  description: string;
  category: CategoryId;
  starts_at: string;
  ends_at: string;
  timezone: string;
  location_name: string;
  address: string;
  location_zip?: string | null;
  latitude: number;
  longitude: number;
  capacity: number;
  status: "pending" | "approved" | "rejected" | "cancelled";
};
export type Event = {
  seriesId?: string | null;
  recurrenceSummary?: string | null;
  id: string;
  title: string;
  type: EventType;
  date: string;
  time: string;
  place: string;
  address: string;
  locationZip?: string | null;
  image: string;
  cover?: string;
  capacity: number;
  points: number;
  description: string;
  organizer: string;
  organizerId: string;
  latitude: number;
  longitude: number;
  startsAt: string;
  endsAt: string;
  timezone: string;
  status: EventRow["status"];
  registrationMode?: 'communityhub' | 'view_only';
  externalOrganizer?: string | null;
  externalOrganization?: string | null;
  externalWebsite?: string | null;
  externalContact?: string | null;
  distance?: number;
  approximateLocation?: boolean;
  requiresSignIn?: boolean;
};
export function eventFromRow(value: unknown): Event {
  const row = value as EventRow;
  const zone = { timeZone: row.timezone };
  return {
    id: row.id,
    seriesId: row.series_id,
    recurrenceSummary: row.recurrence_summary,
    title: row.title,
    type: categoryForValue(row.category).type,
    date: new Intl.DateTimeFormat("en-US", {
      ...zone,
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(new Date(row.starts_at)),
    time:
      new Intl.DateTimeFormat("en-US", {
        ...zone,
        hour: "numeric",
        minute: "2-digit",
      }).format(new Date(row.starts_at)) +
      " – " +
      new Intl.DateTimeFormat("en-US", {
        ...zone,
        hour: "numeric",
        minute: "2-digit",
        timeZoneName: "short",
      }).format(new Date(row.ends_at)),
    place: row.location_name,
    address: row.address,
    locationZip: row.location_zip,
    image: row.image_url?.trim() || categoryImages[categoryForValue(row.category).type].src,
    capacity: row.capacity,
    points: row.category === "volunteering" ? 50 : 10,
    description: row.description,
    organizer: row.external_organizer || row.organizer_name || "Community organizer",
    organizerId: row.organizer_id,
    registrationMode: row.registration_mode ?? 'communityhub',
    externalOrganizer: row.external_organizer,
    externalOrganization: row.external_organization,
    externalWebsite: safeEventWebsite(row.external_website),
    externalContact: row.external_contact,
    latitude: row.latitude,
    longitude: row.longitude,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    timezone: row.timezone,
    status: row.status,
  };
}
export type Coordinates = { latitude: number; longitude: number };
export function milesBetween(a: Coordinates, b: Coordinates) {
  const rad = Math.PI / 180;
  const dlat = (b.latitude - a.latitude) * rad;
  const dlon = (b.longitude - a.longitude) * rad;
  const n =
    Math.sin(dlat / 2) ** 2 +
    Math.cos(a.latitude * rad) *
      Math.cos(b.latitude * rad) *
      Math.sin(dlon / 2) ** 2;
  return 3958.8 * 2 * Math.atan2(Math.sqrt(n), Math.sqrt(Math.max(0, 1 - n)));
}
export function filterEvents(
  events: Event[],
  query: string,
  types: string[],
  date: string,
  distance: string,
  origin: Coordinates | null,
  now = new Date(),
) {
  return events
    .map((e) => ({
      ...e,
      distance: origin ? milesBetween(origin, e) : undefined,
    }))
    .filter((e) => {
      return (
        e.status === "approved" &&
        new Date(e.endsAt) > now &&
        (!types.length || types.includes(e.type)) &&
        [
          e.title,
          e.place,
          e.description,
          e.address,
          e.organizer,
          e.externalOrganization ?? "",
          categoryForType(e.type).label,
          categoryForType(e.type).value,
          e.type,
        ]
          .join(" ")
          .toLowerCase()
          .includes(query.trim().toLowerCase()) &&
        matchesDate(e, date, now) &&
        (distance === "any" ||
          !origin ||
          (e.distance !== undefined && e.distance <= Number(distance)))
      );
    })
    .sort((a, b) =>
      origin
        ? (a.distance ?? 0) - (b.distance ?? 0)
        : Date.parse(a.startsAt) - Date.parse(b.startsAt),
    );
}

// Timestamp subtraction handles overnight events and daylight-saving transitions.
export function eventDuration(event: Pick<Event, "startsAt" | "endsAt">): string | null {
  const milliseconds = Date.parse(event.endsAt) - Date.parse(event.startsAt);
  if (!Number.isFinite(milliseconds) || milliseconds < 60000) return null;
  const minutes = Math.round(milliseconds / 60000);
  const hours = Math.floor(minutes / 60), remainder = minutes % 60;
  return hours ? `${hours} hr${remainder ? ` ${remainder} min` : ""}` : `${minutes} min`;
}
