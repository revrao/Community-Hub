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
  const [mapLoaded, setMapLoaded] = useState(!optInMap);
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
  useEffect(() => {
    if (window.matchMedia("(max-width: 640px)").matches && legendRef.current) {
      legendRef.current.open = false;
    }
  }, []);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [view, setView] = useState("map");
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
  return (
    <div className={`explore ${view === "list" ? "list-only" : ""}`}>
      <aside className="filters-pane">
        <div className="explore-heading">
          <h1>Explore your community</h1>
          <p className="muted">Find local events and ways to get involved.</p>
        </div>
        <label className="field-label" htmlFor="search">
          Find an opportunity
        </label>
        <div className="search-field">
          <Icon name="search" />
          <input
            id="search"
            placeholder="Search events or places..."
            value={query}
            maxLength={200}
            onChange={(e) => changeQuery(e.target.value)}
          />
        </div>
        <div className="explore-actions">
          <button
            className="btn outline filter-disclosure"
            aria-controls="explore-filters"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen(!filtersOpen)}
          >
            Filters{filterCount > 0 && ` (${filterCount})`}
            <span aria-hidden="true">{filtersOpen ? "−" : "+"}</span>
          </button>
          <div className="view-switch">
            <button onClick={() => setView("map")} aria-pressed={view === "map"}>
              <Icon name="map" />
              Map + List
            </button>
            <button
              onClick={() => setView("list")}
              aria-pressed={view === "list"}
            >
              <Icon name="list" />
              List Only
            </button>
          </div>
        </div>
        <div id="explore-filters" className={`explore-controls${filtersOpen ? " is-open" : ""}`}>
          <h3>Categories</h3>
          <div className="categories">
            {categories.map((category) => (
              <button
                key={category.type}
                style={categoryStyle(category)}
                aria-pressed={types.includes(category.type)}
                className={`category-btn ${category.tone === "green" ? "" : category.tone} ${types.includes(category.type) ? "selected" : ""}`}
                onClick={() =>
                  setTypes((current) =>
                    current.includes(category.type)
                      ? current.filter((t) => t !== category.type)
                      : [...current, category.type],
                  )
                }
              >
                <Icon name={category.icon} />
                <span className="category-label">{category.label}</span>
                <span className="category-count">
                  {
                    events.filter(
                      (e) =>
                        e.type === category.type &&
                        e.status === "approved" &&
                        Date.parse(e.endsAt) >
                          (now ? Date.parse(now) : Date.now()),
                    ).length
                  }
                </span>
              </button>
            ))}
          </div>
          <p className="small muted">
            {types.length
              ? "Showing selected categories."
              : "All categories. Select one or more to narrow results."}
          </p>
          <div className="filter-controls">
            <h3>Filters</h3>
            <label className="field-label" htmlFor="date">
              Date
            </label>
            <select
              id="date"
              value={date}
              onChange={(e) => { setDate(e.target.value); onDateChange?.(e.target.value); setSelected(null); }}
            >
              {dateFilters.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <label className="field-label" htmlFor="distance">
              Distance
            </label>
            <select
              id="distance"
              value={distance}
              onChange={(e) => setDistance(e.target.value)}
            >
              <option value="any">Any distance</option>
              {distanceFilters.map((miles) => (
                <option key={miles} value={miles}>
                  Within {miles} {miles === "1" ? "mile" : "miles"}
                </option>
              ))}
            </select>
            <button className="btn outline" onClick={locate}>
              <Icon name="pin" />
              Use my location
            </button>
            <button className="btn ghost" onClick={reset}>
              Reset filters
            </button>
          </div>
          {distance !== "any" && !origin && (
            <p className="soft-note small" role="status">
              Choose Use my location, or click the map to choose a reference
              point, to apply this distance filter. Showing matching opportunities
              without a distance limit until then.
            </p>
          )}
          {origin && events.some(event => event.approximateLocation) && (
            <p className="muted small">Distances use approximate event locations until you sign in.</p>
          )}
          <p className="small muted" role="status">
            {locationMessage ||
              "Choose a map area or use your location to find nearby opportunities."}
          </p>
        </div>
      </aside>
      <section className="map-pane" aria-label="Local opportunities map">
        {mapLoaded ? (
          <EventMap
            events={list}
            origin={origin}
            onSelect={setSelected}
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
      <aside className="results-pane">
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
              <EventCard
                key={e.id}
                event={e}
                href={`${basePath}/events/${e.id}`}
              />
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
    </div>
  );
}
