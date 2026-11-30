"use client";

import { useEffect, useId, useRef, useState } from "react";
import { EventMap } from "./event-map";
import { validLocation, type EventLocation } from "@/lib/event-location";
import type { Coordinates } from "@/lib/data";
import { parseAddress, type AddressInput } from "@/lib/census-geocoder";

const emptyEvents: never[] = [];
const fields = [
  { key: "street", label: "Street number and street", maxLength: 180 },
  { key: "city", label: "City", maxLength: 80 },
  { key: "state", label: "State (two letters)", maxLength: 2 },
  { key: "zip", label: "ZIP code", maxLength: 10 },
] as const;

export function EventLocationPicker({ initial, onChange }: {
  initial: EventLocation | null;
  onChange: (location: EventLocation | null) => void;
}) {
  const id = useId();
  const [address, setAddress] = useState(initial?.address ?? "");
  const [parts, setParts] = useState<AddressInput>({ street: "", city: "", state: "", zip: "" });
  const [point, setPoint] = useState<Coordinates | null>(initial);
  const [showMap, setShowMap] = useState(false);
  const [message, setMessage] = useState(initial
    ? "Saved location loaded. Open the map if you need to check or adjust it."
    : "Find a US street address or enter a public address and place its pin manually.");
  const [busy, setBusy] = useState(false);
  const [matches, setMatches] = useState<EventLocation[]>([]);
  const request = useRef<AbortController | null>(null);
  const cached = useRef<{ key: string; matches: EventLocation[] } | null>(null);

  useEffect(() => () => request.current?.abort(), []);

  function abortLookup() {
    request.current?.abort();
    request.current = null;
    setBusy(false);
  }

  function choosePoint(value: Coordinates) {
    abortLookup();
    setMatches([]);
    setPoint(value);
    onChange(address.trim() ? { ...value, address: address.trim() } : null);
    setMessage(address.trim()
      ? "Pin confirmed for the displayed address."
      : "Pin placed. Enter its public address, then confirm the pin.");
  }

  function previewMatch(match: EventLocation) {
    setPoint(match);
    setAddress(match.address);
    setMatches([]);
    setShowMap(true);
    onChange(null);
    setMessage("Check the suggested address and approximate pin, then confirm or adjust it.");
  }

  async function findLocation() {
    if (request.current) return;
    const input = parseAddress(parts);
    if (!input) {
      setMessage("Enter a US street number and street, city, two-letter state and ZIP, or use manual selection.");
      return;
    }
    const key = JSON.stringify(input);
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setMatches([]);
    setMessage("Finding address…");
    try {
      let locations: EventLocation[];
      if (cached.current?.key === key) {
        locations = cached.current.matches;
      } else {
        const response = await fetch("/api/locations/find", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: key,
          signal: controller.signal,
        });
        const result = await response.json();
        if (controller.signal.aborted) return;
        if (!response.ok) {
          setMessage(result.error || "Address lookup is unavailable. Select the pin manually.");
          return;
        }
        locations = result.matches;
        if (locations.length) cached.current = { key, matches: locations };
      }
      if (locations.length === 1) {
        previewMatch(locations[0]);
      } else if (locations.length > 1) {
        setMatches(locations);
        setMessage("Choose a matching address to preview its pin.");
      } else {
        setMessage("No matching US street address found. Check the address or enter it below and place the pin manually.");
      }
    } catch {
      if (!controller.signal.aborted) {
        setMessage("Address lookup is unavailable. Try again or select the pin manually.");
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  }

  return (
    <div className="event-location-picker">
      <p className="small muted">Find a US venue by public street address. For locations outside the US, use manual selection.</p>
      {fields.map(({ key, label, maxLength }) => (
        <div key={key}>
          <label className="field-label" htmlFor={`${id}-${key}`}>{label}</label>
          <input id={`${id}-${key}`} name={`location-search-${key}`} value={parts[key]}
            maxLength={maxLength} autoComplete="off"
            onChange={event => {
              abortLookup();
              setMatches([]);
              setParts(previous => ({ ...previous, [key]: event.target.value }));
              onChange(null);
              setMessage("Select Find Location, or confirm the public address and pin below.");
            }}
          />
        </div>
      ))}
      <button type="button" className="btn outline" disabled={busy} onClick={() => void findLocation()}>
        {busy ? "Finding…" : "Find Location"}
      </button>
      <p className="small muted">Address lookup: US Census Bureau. This product uses the Census Bureau Data API but is not endorsed or certified by the Census Bureau.</p>
      {matches.length > 0 && (
        <div className="stack" aria-label="Matching addresses">
          {matches.map(match => (
            <button type="button" className="btn outline"
              key={`${match.address}-${match.latitude},${match.longitude}`}
              onClick={() => previewMatch(match)}>{match.address}</button>
          ))}
        </div>
      )}
      <label className="field-label" htmlFor={id}>Public event address</label>
      <input id={id} name="address" required maxLength={300} value={address}
        onChange={event => {
          abortLookup();
          setMatches([]);
          setAddress(event.target.value);
          onChange(null);
          setMessage("Confirm the map pin for this address.");
        }}
        aria-describedby={`${id}-status`} autoComplete="off"
      />
      {showMap ? (
        <div className="location-map">
          <EventMap events={emptyEvents} origin={point} onPick={choosePoint} />
        </div>
      ) : (
        <button type="button" className="btn outline" onClick={() => setShowMap(true)}>
          {point ? "Review pin on map" : "Select pin manually"}
        </button>
      )}
      {showMap && point && (
        <button type="button" className="btn outline" disabled={!address.trim() || busy}
          onClick={() => choosePoint(point)}>Confirm current pin</button>
      )}
      <p className="small muted" role="status" id={`${id}-status`}>{message}</p>
    </div>
  );
}
