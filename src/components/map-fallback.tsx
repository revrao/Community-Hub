"use client";
import { useState } from "react";
import type { Coordinates, Event } from "@/lib/data";
import { validLocation } from "@/lib/event-location";
import { type MapFailure, mapFailureMessage } from "@/lib/map-runtime";
export function MapFallback({
  code,
  events,
  origin,
  onSelect,
  onPick,
  retry,
}: {
  code: MapFailure;
  events: Event[];
  origin?: Coordinates | null;
  onSelect?: (id: string) => void;
  onPick?: (point: Coordinates) => void;
  retry: () => void;
}) {
  const [invalid, setInvalid] = useState(false);
  return (
    <section className="map-fallback" aria-label="Map fallback">
      <h3>Event locations</h3>
      <p role="status">{mapFailureMessage(code)}</p>
      <p className="small muted">Map diagnostic: {code}</p>
      <button type="button" className="btn outline" onClick={retry}>
        Try map again
      </button>
      {events.length > 0 && (
        <ul className="map-fallback-events">
          {events.map((event) => (
            <li key={event.id}>
              {onSelect ? (
                <button
                  type="button"
                  className="linkbutton"
                  onClick={() => onSelect(event.id)}
                >
                  {event.title}
                </button>
              ) : (
                <b>{event.title}</b>
              )}
              <p className="small muted">
                {event.place}{event.address && event.address !== event.place ? ` · ${event.address}` : ""}{(event.locationZip || event.approximateLocation) ? " · Approximate location" : ""}
              </p>
            </li>
          ))}
        </ul>
      )}
      {onPick && (
        <div className="map-coordinate-fallback">
          <p className="small">
            You can enter coordinates manually while the map is unavailable. No
            address lookup is performed.
          </p>
          <label>
            Location latitude
            <input
              name="fallback-latitude"
              aria-label="Location latitude"
              type="number"
              step="any"
              min="-90"
              max="90"
              defaultValue={origin?.latitude}
            />
          </label>
          <label>
            Location longitude
            <input
              name="fallback-longitude"
              aria-label="Location longitude"
              type="number"
              step="any"
              min="-180"
              max="180"
              defaultValue={origin?.longitude}
            />
          </label>
          <button
            type="button"
            className="btn outline"
            onClick={(e) => {
              const root = e.currentTarget.closest(".map-coordinate-fallback");
              const lat =
                root?.querySelector<HTMLInputElement>(
                  '[name="fallback-latitude"]',
                )?.value ?? "";
              const lng =
                root?.querySelector<HTMLInputElement>(
                  '[name="fallback-longitude"]',
                )?.value ?? "";
              const point = { latitude: Number(lat), longitude: Number(lng) };
              if (!lat.trim() || !lng.trim() || !validLocation(point)) {
                setInvalid(true);
                return;
              }
              setInvalid(false);
              onPick(point);
            }}
          >
            Use these coordinates
          </button>
          {invalid && (
            <p className="error-note" role="alert">
              Enter valid latitude and longitude values.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
