import records from "../data/us-zip-locations.json" with { type: "json" };
import { eventFromRow, type EventRow } from "./data.ts";

export type EventPreviewRow = Pick<EventRow,
  "series_id" | "recurrence_summary" | "id" | "title" | "category" | "starts_at" | "ends_at" | "timezone" | "latitude" | "longitude"
>;

type Place = { name: string; latitude: number; longitude: number };
let placesByCell: Map<string, Place[]> | undefined;

function areaLabel(latitude: number, longitude: number): string {
  if (!placesByCell) {
    placesByCell = new Map();
    for (const [city, state, lat, lon] of Object.values(records)) {
      if (!city || !state || typeof lat !== "number" || typeof lon !== "number") continue;
      const key = `${Math.floor(lat * 10)},${Math.floor(lon * 10)}`;
      const cell = placesByCell.get(key) ?? [];
      cell.push({ name: `${city}, ${state}`, latitude: lat, longitude: lon });
      placesByCell.set(key, cell);
    }
  }
  // This only receives already-coarsened coordinates. Use a nearby reference
  // place for orientation, with a generic label outside the dataset coverage.
  let nearest = "";
  let maxDistanceSquared = 0.15 ** 2;
  const x = Math.floor(latitude * 10), y = Math.floor(longitude * 10);
  const longitudeScale = Math.cos(latitude * Math.PI / 180);
  for (let i = x - 2; i <= x + 2; i++) {
    for (let j = y - 3; j <= y + 3; j++) {
      for (const point of placesByCell.get(`${i},${j}`) ?? []) {
        const distance = (point.latitude - latitude) ** 2 + ((point.longitude - longitude) * longitudeScale) ** 2;
        if (distance < maxDistanceSquared) {
          nearest = point.name;
          maxDistanceSquared = distance;
        }
      }
    }
  }
  return nearest ? `Near ${nearest}` : "Approximate map area";
}

export function eventFromPreview(row: EventPreviewRow) {
  return {
    ...eventFromRow({
      id: row.id,
      series_id: row.series_id,
      recurrence_summary: row.recurrence_summary,
      title: row.title,
      category: row.category,
      starts_at: row.starts_at,
      ends_at: row.ends_at,
      timezone: row.timezone,
      latitude: row.latitude,
      longitude: row.longitude,
      location_name: areaLabel(row.latitude, row.longitude),
      address: "",
      description: "",
      organizer_id: "",
      capacity: 0,
      status: "approved",
    }),
    organizer: "",
    approximateLocation: true,
    requiresSignIn: true,
  };
}
