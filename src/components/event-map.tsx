"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Event, Coordinates } from "@/lib/data";
import { categoryForType } from "@/lib/categories";
import { validLocation } from "@/lib/event-location";
import {
  classifyMapFailure,
  startMapSession,
  type MapFailure,
} from "@/lib/map-runtime";
import { MapFallback } from "./map-fallback";
import type mapboxgl from "mapbox-gl";
type MapboxModule = typeof import("mapbox-gl").default;
export function EventMap({
  events,
  onSelect,
  selectedId,
  highlightedId,
  onArea,
  origin,
  onPick,
}: {
  events: Event[];
  highlightedId?: string | null;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  onArea?: (value: Coordinates) => void;
  origin?: Coordinates | null;
  onPick?: (value: Coordinates) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<mapboxgl.Map | null>(null);
  const sdk = useRef<MapboxModule | null>(null);
  const markers = useRef<mapboxgl.Marker[]>([]);
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;
  const pickRef = useRef(onPick);
  pickRef.current = onPick;
  const initial = useRef({ events, origin });
  const fitted = useRef(false);
  const [ready, setReady] = useState(false);
  const [failure, setFailure] = useState<MapFailure | null>(null);
  const [attempt, setAttempt] = useState(0);
  const validEvents = useMemo(() => events.filter(validLocation), [events]);
  useEffect(() => {
    let disposed = false;
    let loadingTimeout: ReturnType<typeof setTimeout> | undefined;
    let session: ReturnType<typeof startMapSession<mapboxgl.Map>> | null = null;
    setReady(false);
    setFailure(null);
    fitted.current = false;
    const fail = (code: MapFailure) => {
      if (disposed) return;
      clearTimeout(loadingTimeout);
      setFailure(code);
      // Diagnostic codes only. Mapbox errors can contain a token-bearing URL.
      console.warn("CommunityHub map:", code);
    };
    const token = (
      process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN ||
      process.env.NEXT_PUBLIC_MAPBOX_TOKEN
    )?.trim();
    if (!token || !token.startsWith("pk.")) {
      fail("configuration");
      return;
    }
    loadingTimeout = setTimeout(() => fail("network"), 15000);
    void import("mapbox-gl")
      .then(({ default: Mapbox }) => {
        if (disposed || !container.current) return;
        sdk.current = Mapbox;
        const first = initial.current.events.find(validLocation);
        const center = validLocation(initial.current.origin ?? null)
          ? initial.current.origin
          : first;
        session = startMapSession({
          supported: () => Mapbox.supported(),
          create: () =>
            new Mapbox.Map({
              container: container.current!,
              accessToken: token,
              style: "mapbox://styles/mapbox/streets-v12",
              center: center ? [center.longitude, center.latitude] : [-98, 39],
              zoom: center ? 11 : 3,
              failIfMajorPerformanceCaveat: false,
            }),
          onFailure: fail,
          observe:
            typeof ResizeObserver === "undefined"
              ? undefined
              : (resize) => {
                  const observer = new ResizeObserver(resize);
                  try {
                    observer.observe(container.current!);
                  } catch (error) {
                    observer.disconnect();
                    throw error;
                  }
                  return () => observer.disconnect();
                },
          subscribeResize: (resize) => {
            window.addEventListener("resize", resize);
            return () => window.removeEventListener("resize", resize);
          },
        });
        if (!session) return;
        const instance = session.map;
        map.current = instance;
        instance.on("click", (event) => {
          const point = event.lngLat.wrap();
          pickRef.current?.({ latitude: point.lat, longitude: point.lng });
        });
        instance.on("load", () => {
          if (!disposed) {
            clearTimeout(loadingTimeout);
            setFailure(null);
            setReady(true);
            instance.resize();
          }
        });
        instance.on("error", (event) => {
          if (!disposed) fail(classifyMapFailure(event.error));
        });
        instance.on("webglcontextlost", () => {
          if (!disposed) {
            setReady(false);
            fail("context_lost");
          }
        });
        instance.on("webglcontextrestored", () => {
          if (!disposed) {
            setFailure(null);
            setReady(true);
            instance.resize();
          }
        });
        // Optional controls must not prevent a working map from loading.
        try {
          instance.addControl(new Mapbox.NavigationControl(), "top-right");
        } catch {
          console.warn("CommunityHub map: controls unavailable");
        }
      })
      .catch(() => fail("library"));
    return () => {
      disposed = true;
      clearTimeout(loadingTimeout);
      markers.current.forEach((marker) => marker.remove());
      markers.current = [];
      session?.dispose();
      map.current = null;
    };
    // Only a deliberate retry can construct another Map. Filters update markers below.
  }, [attempt]);
  useEffect(() => {
    const instance = map.current,
      Mapbox = sdk.current;
    if (!ready || !instance || !Mapbox) return;
    markers.current.forEach((marker) => marker.remove());
    markers.current = validEvents.map((event) => {
      const category = categoryForType(event.type);
      const element = document.createElement(
        selectRef.current ? "button" : "div",
      );
      element.className = "live-marker";
      element.style.backgroundColor = category.color;
      element.setAttribute(
        "aria-label",
        `${selectRef.current ? "Preview" : "Location of"} ${event.title}${(event.locationZip || event.approximateLocation) ? " (approximate location)" : ""}`,
      );
      if (event.locationZip || event.approximateLocation) element.title = "Approximate location";
      element.setAttribute("role", selectRef.current ? "button" : "img");
      if (selectRef.current) {
        element.setAttribute("type", "button");
        element.dataset.eventId = event.id;
        element.addEventListener("click", (e) => {
          e.stopPropagation();
          selectRef.current?.(event.id);
        });
      }
      element.textContent = category.marker;
      return new Mapbox.Marker({ element })
        .setLngLat([event.longitude, event.latitude])
        .addTo(instance);
    });
    if (validEvents.length && !origin && !fitted.current) {
      fitted.current = true;
      const bounds = new Mapbox.LngLatBounds();
      validEvents.forEach((e) => bounds.extend([e.longitude, e.latitude]));
      instance.fitBounds(bounds, { padding: 65, maxZoom: 13, duration: 400 });
    }
    return () => {
      markers.current.forEach((marker) => marker.remove());
      markers.current = [];
    };
  }, [validEvents, ready, origin]);
  useEffect(() => {
    for (const marker of markers.current) {
      const element = marker.getElement();
      if (element.dataset.eventId) {
        element.classList.toggle("marker-highlighted", element.dataset.eventId === highlightedId);
        element.setAttribute("aria-pressed", String(element.dataset.eventId === selectedId));
      }
    }
  }, [selectedId, highlightedId, validEvents, ready, origin]);
  useEffect(() => {
    if (ready && validLocation(origin ?? null))
      map.current?.flyTo({
        center: [origin!.longitude, origin!.latitude],
        zoom: 12,
      });
  }, [origin, ready]);
  const hasPicker = Boolean(onPick);
  useEffect(() => {
    if (
      !ready ||
      !validLocation(origin ?? null) ||
      !hasPicker ||
      !map.current ||
      !sdk.current
    )
      return;
    const marker = new sdk.current.Marker({ color: "#2367ea" })
      .setLngLat([origin!.longitude, origin!.latitude])
      .addTo(map.current);
    return () => {
      marker.remove();
    };
  }, [ready, origin, hasPicker]);
  return (
    <>
      <div
        ref={container}
        className="live-map"
        aria-label="Interactive event map"
      />
      {!ready && !failure && (
        <p className="map-loading" role="status">
          Loading interactive map…
        </p>
      )}
      {failure && (
        <MapFallback
          key={`${failure}-${origin?.latitude ?? "none"}-${origin?.longitude ?? "none"}`}
          code={failure}
          events={validEvents}
          origin={origin}
          onSelect={onSelect}
          onPick={onPick}
          retry={() => setAttempt((n) => n + 1)}
        />
      )}
      {onArea && ready && !failure && (
        <button
          className="btn map-area"
          onClick={() => {
            const center = map.current?.getCenter();
            if (center) onArea({ latitude: center.lat, longitude: center.lng });
          }}
        >
          Search this area
        </button>
      )}
    </>
  );
}
