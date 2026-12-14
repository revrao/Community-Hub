"use client";
import { useMemo, useState, useEffect, useRef, type ReactNode } from "react";
import Link from "next/link";
import { eventLoginHref } from "@/lib/auth";
import { useRouter } from "next/navigation";
import { type Event, type Coordinates, filterEvents } from "@/lib/data";
import { Category, EventCard, Icon } from "./ui";
import { EventMap } from "./event-map";
import { locateOnce } from "@/lib/browser-location";
import { categoryStyle, categories, type EventType } from "@/lib/categories";
import { dateFilters, distanceFilters } from "@/lib/discovery-dates";
export function Explore({
  events,
  error,
  initialQuery = "",
  basePath = "",
  now,
  optInMap = false,
  hostingAction,
  onDateChange,
  loadingEvents = false,
}: {
  events: Event[];
  error: string;
  initialQuery?: string;
  basePath?: "" | "/demo";
  now?: string;
  optInMap?: boolean;
  hostingAction?: ReactNode;
  onDateChange?: (value: string) => void;
  loadingEvents?: boolean;
}) {
  const router = useRouter();
  const [mapLoaded, setMapLoaded] = useState(false);
  const [query, setQuery] = useState(initialQuery);
  useEffect(() => {
    setQuery(initialQuery);
    setSelected(null);
  }, [initialQuery]);
  useEffect(() => {
    const sync = () =>
      setQuery(new URL(window.location.href).searchParams.get("q") ?? "");
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);
  const changeQuery = (value: string) => {
    setQuery(value);
    setSelected(null);
    const url = new URL(window.location.href);
    if (value.trim()) url.searchParams.set("q", value);
    else url.searchParams.delete("q");
    window.history.replaceState(null, "", url.pathname + url.search);
  };
  const [types, setTypes] = useState<EventType[]>([]);
  const [date, setDate] = useState("any");
  const [distance, setDistance] = useState("any");
  const legendRef = useRef<HTMLDetailsElement>(null);
  const resultsRef = useRef<HTMLElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [mobileMap, setMobileMap] = useState(false);
  const [highlighted, setHighlighted] = useState<string | null>(null);
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 901px)");
    const enableDesktopMap = () => {
      if (wide.matches && !optInMap) setMapLoaded(true);
    };
    enableDesktopMap();
    if (!wide.matches && legendRef.current) legendRef.current.open = false;
    wide.addEventListener("change", enableDesktopMap);
    return () => wide.removeEventListener("change", enableDesktopMap);
  }, [optInMap]);
  const [selected, setSelected] = useState<string | null>(null);
  const [origin, setOrigin] = useState<Coordinates | null>(null);
  const [locationMessage, setLocationMessage] = useState("");
  const list = useMemo(
    () =>
      filterEvents(
        events,
        query,
        types,
        date,
        distance,
        origin,
        now ? new Date(now) : undefined,
      ),
    [events, query, types, date, distance, origin, now],
  );
  const filterCount = types.length + Number(date !== "any") + Number(distance !== "any");
  const event = list.find((e) => e.id === selected);
  const reset = () => {
    changeQuery("");
    setTypes([]);
    setDate("any"); onDateChange?.("any");
    setDistance("any");
    setOrigin(null);
    setLocationMessage("");
    setSelected(null);
  };
  const locate = () => {
    setLocationMessage("Finding your location…");
    locateOnce(
      navigator.geolocation,
      (point) => {
        setOrigin(point);
        setDistance((current) => (current === "any" ? "10" : current));
        setLocationMessage(
          "Showing events near your current location. Your position is not saved.",
        );
      },
      setLocationMessage,
    );
  };
  const focusListing = (id: string | null) => {
    setSelected(id);
    const pane = resultsRef.current;
    if (!id || !pane?.clientHeight) return;
    const card = document.getElementById("explore-event-" + id);
    if (!card) return;
    const item = card.getBoundingClientRect();
    const bounds = pane.getBoundingClientRect();
    if (item.top < bounds.top || item.bottom > bounds.bottom) {
      pane.scrollBy({ top: item.top - bounds.top - 12 });
    }
  };
  return (
    <div className={`explore explore-discovery${expanded ? " map-expanded" : ""}${mobileMap ? " mobile-map-visible" : ""}`}>
      <header className="discovery-toolbar">
        <h1 className="sr-only">Explore your community</h1>
        <div className="discovery-search-row">
          <div className="search-field">
            <label className="sr-only" htmlFor="search">Find an opportunity</label>
            <Icon name="search" />
            <input id="search" placeholder="Search events or places…" value={query}
              maxLength={200} onChange={(e) => changeQuery(e.target.value)} />
          </div>
          <label className="sr-only" htmlFor="date">Date</label>
          <select id="date" value={date} onChange={(e) => {
            setDate(e.target.value);
            onDateChange?.(e.target.value);
            setSelected(null);
          }}>
            {dateFilters.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <details className="discovery-more">
            <summary className="btn outline">Filters{distance !== "any" ? " (1)" : ""}</summary>
            <div className="discovery-more-panel">
              <label className="field-label" htmlFor="distance">Distance</label>
              <select id="distance" value={distance} onChange={e => setDistance(e.target.value)}>
                <option value="any">Any distance</option>
                {distanceFilters.map(miles => <option key={miles} value={miles}>Within {miles} {miles === "1" ? "mile" : "miles"}</option>)}
              </select>
              <div className="row wrap">
                <button className="btn outline" onClick={locate}><Icon name="pin" />Use my location</button>
                <button className="btn ghost" onClick={reset}>Reset filters</button>
              </div>
            </div>
          </details>
          <button className="btn outline discovery-desktop-toggle" aria-controls="explore-results" aria-expanded={!expanded}
            onClick={() => {
              setExpanded(!expanded);
              if (expanded) requestAnimationFrame(() => focusListing(selected));
            }}>
            <Icon name={expanded ? "list" : "map"} />{expanded ? "Show events" : "Expand map"}
          </button>
          <button className="btn discovery-mobile-toggle" onClick={() => {
            if (!mobileMap && !optInMap) setMapLoaded(true);
            setMobileMap(!mobileMap);
            if (mobileMap) requestAnimationFrame(() => focusListing(selected));
          }}>
            <Icon name={mobileMap ? "list" : "map"} />{mobileMap ? "Show list" : "Show map"}
          </button>
        </div>
        <div className="discovery-categories" role="group" aria-label="Filter by category">
          <button className="discovery-category" aria-pressed={!types.length} onClick={() => setTypes([])}>All</button>
          {categories.map(category => (
            <button key={category.type} className="discovery-category" style={categoryStyle(category)}
              aria-label={category.label} aria-pressed={types.includes(category.type)}
              onClick={() => setTypes(current => current.includes(category.type)
                ? current.filter(type => type !== category.type) : [...current, category.type])}>
              <Icon name={category.icon} />{category.shortLabel}
            </button>
          ))}
        </div>
        {(locationMessage || (distance !== "any" && !origin)) && <p className="small muted discovery-location" role="status">
          {distance !== "any" && !origin
            ? "Set your location or choose a map point to apply distance filtering."
            : locationMessage}
          {origin && events.some(item => item.approximateLocation) && " Distances use approximate event locations."}
        </p>}
      </header>
      <aside id="explore-results" className="results-pane" ref={resultsRef} aria-label="Event results" tabIndex={0}>
        <div className="results-heading">
          <h2>{origin ? "Nearby Opportunities" : "Upcoming Opportunities"}</h2>
          <span className="small muted" aria-live="polite">
            {list.length} {list.length === 1 ? "result" : "results"}
          </span>
        </div>
        <p className="results-sort small muted" aria-live="polite">
          {origin ? "Location-based browsing · Sorted by nearest" : "Sorted by soonest · No reference location selected"}
        </p>
        {list.some((item) => item.requiresSignIn) && (
          <p className="results-access small"><Icon name="lock" /> Sign in to view full event details.</p>
        )}
        {loadingEvents && <p role="status">Loading opportunities for this date range…</p>}
        <div className="results-list">
          {error ? (
            <div className="error-note" role="alert">
              <p>{error}</p>
              <button className="btn outline" onClick={() => router.refresh()}>
                Try again
              </button>
            </div>
          ) : (
            list.map((e) => (
              <div key={e.id} id={"explore-event-" + e.id} className="discovery-listing"
                data-selected={selected === e.id}
                onMouseEnter={() => setHighlighted(e.id)}
                onMouseLeave={() => setHighlighted(current => current === e.id ? null : current)}
                onFocus={() => setHighlighted(e.id)}
                onBlur={() => setHighlighted(current => current === e.id ? null : current)}>
              <EventCard
                event={e}
                href={`${basePath}/events/${e.id}`}
              /></div>
            ))
          )}
          {!loadingEvents && !error && !list.length && (
            <div className="empty">
              <p>
                {events.length
                  ? query.trim()
                    ? `No upcoming opportunities match “${query.trim()}” with your current filters. Try another title, organizer, category, or location, or reset your filters.`
                    : "No upcoming opportunities match these filters. Try a wider date range or distance, or reset your filters."
                  : "No public upcoming opportunities are available yet. Events appear here after administrator approval. Check back soon or explore how to host an activity."}
              </p>
              {!events.length && (
                <Link className="backlink" href={basePath ? "/demo/organizer" : "/profile?tab=settings"}>
                  {basePath ? "Explore demo organizer tools" : "View community hosting options"}
                </Link>
              )}
              {events.length > 0 && (
                <button className="btn outline" onClick={reset}>
                  Reset filters
                </button>
              )}
            </div>
          )}
        </div>
        <div className="explore-host">
          {basePath ? <Link href="/demo/organizer">Demo Organizer</Link> : hostingAction}
        </div>
      </aside>
      <section className="map-pane" aria-label="Local opportunities map">
        {mapLoaded ? (
          <EventMap
            events={list}
            origin={origin}
            onSelect={focusListing}
            highlightedId={highlighted}
            selectedId={selected}
            onPick={(area) => {
              setOrigin(area);
              setLocationMessage(
                "Distance is measured from your selected map point. Your position is not saved.",
              );
            }}
            onArea={(area) => {
              setOrigin(area);
              setDistance((current) => (current === "any" ? "10" : current));
              setLocationMessage(
                "Showing events near the selected map center.",
              );
            }}
          />
        ) : (
          <div className="demo-map-start">
            <Icon name="map" />
            <h2>Explore Los Angeles</h2>
            <p>{list.length} fictional activities across the city.</p>
            <button className="btn" onClick={() => setMapLoaded(true)}>
              Load interactive map
            </button>
            <p className="small muted">
              Uses one standard Mapbox map load. No location-search services.
            </p>
          </div>
        )}
        {event && (
          <div className="map-popover">
            <div className="row between">
              <Category event={event} />
              <button
                className="close"
                aria-label="Close preview"
                onClick={() => setSelected(null)}
              >
                ×
              </button>
            </div>
            <h3>{event.title}</h3>
            <p className="muted small">
              {event.date} · {event.place}{(event.locationZip || event.approximateLocation) ? " · Approximate location" : ""}
            </p>
            <Link className="btn" prefetch={false} href={event.requiresSignIn ? eventLoginHref(event.id) : `${basePath}/events/${event.id}`}>
              {event.requiresSignIn ? "Sign in for details" : "View Details"} <Icon name={event.requiresSignIn ? "lock" : "arrow"} />
            </Link>
          </div>
        )}
        <details className="category-legend" ref={legendRef} open>
          <summary>Map legend</summary>
          <ul>
            {categories.map((category) => (
              <li key={category.value} style={categoryStyle(category)} title={category.label}>
                <span className="legend-dot" aria-hidden="true" />
                <span>{category.shortLabel}</span>
              </li>
            ))}
          </ul>
        </details>
      </section>
    </div>
  );
}
