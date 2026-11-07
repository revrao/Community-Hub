# Explore map and discovery update

## Map diagnosis and behavior

The previous EventMap wrapped map construction, navigation controls, and ResizeObserver setup in one catch and described every exception as browser incompatibility. It did not blacklist browsers. That misleading diagnosis is confirmed; the teammate's actual exception is not available, so a device-specific root cause is not confirmed.

The client-only, dynamically imported Mapbox GL JS integration now checks `Mapbox.supported()` (WebGL 2), distinguishes configuration, authorization, network, library, initialization, and context-loss failures, and logs only safe diagnostic codes. Missing or failing ResizeObserver uses a window-resize listener. Optional control failures do not disable the map. Software rendering is allowed. There is a loading timeout, context-restoration handling, and explicit retry.

Fallback displays current matching event addresses and selectable events. Location pickers additionally accept validated manual coordinates. It uses no external map provider. Invalid event coordinates are omitted from markers. Filters update DOM markers without constructing another map or repeatedly fitting bounds. Choosing a reference location can pan the existing map.

Mapbox GL JS v3 requires WebGL 2: https://docs.mapbox.com/mapbox-gl-js/guides/migrate/ . Feature detection: https://docs.mapbox.com/mapbox-gl-js/example/check-for-support/ . No browser-name or private-mode blacklist is used. Real Chrome/Safari/Firefox/Edge/private-mode graphics compatibility still needs device testing; content blocking, disabled acceleration, token restrictions, and network failures remain environmental possibilities.

## Categories and migration

Seven shared categories drive organizer creation, admin review, header search, cards, map markers, and Explore multi-selection. Empty selection means all categories; selections combine with OR. Counts cover approved upcoming/ongoing opportunities, independently of the other filters. Original `volunteering` and `community_event` database values remain unchanged. New values are `networking`, `education`, `sports`, `arts`, and `wellness`.

Before deploying this application update, apply `supabase/migrations/202611060007_opportunity_categories.sql` once through the Supabase SQL Editor after review. It transactionally expands and validates only the category check constraint, with a five-second lock timeout. No records, accounts, roles, RLS policies, or existing values are changed. It has been tested in isolated PGlite, not applied to hosted Supabase. New-category saves require this migration; existing categories remain compatible.

## Filter semantics

Text, categories, date, and distance share one filter result for map markers, listings, and result counts. Dates use scheduled event intervals and each event's timezone (Los Angeles fallback), exclude ended events, and include ongoing overlaps. Calendar boundaries are DST-aware; event end is exclusive. Next 7 days includes today plus six calendar days; next 30 includes today plus 29. Weekend includes the current Saturday/Sunday when applicable, otherwise the next Saturday/Sunday. Month windows support year rollover.

Distance uses local Haversine calculations for 1/5/10/25/50 miles. Without a reference point, results remain visible with a prompt rather than pretending the radius is applied. The explicit location button requests one native browser position with timeout; no tracking or persistence. Map clicks or Search this area supply a reference. Permission denial offers the map alternative. Reset clears query, category/date/distance choices and location state.

## Remaining Mapbox operations and costs

- `new Mapbox.Map` on Explore, event details, organizer location picker, or opt-in demo map performs normal Mapbox GL JS map loading. Explicit retry can initialize another map. These map loads can incur usage charges beyond the account allowance.
- SDK style, tile, glyph, sprite, and telemetry traffic is part of the maps integration. Panning, zooming, initial bounds fitting, resizing, and reference-location centering can fetch map resources. Do not interpret this change as eliminating map usage charges.
- DOM markers, category/date/distance/text filtering, result counts, and Haversine calculations are local. Filters do not reinitialize the map. Event text search reads Supabase; it does not call Mapbox search.
- Typed event addresses, manual coordinate entry, map clicks, event creation, and native device location do not perform forward or reverse geocoding. Saved event coordinates come from the existing Supabase records/manual selection.
- No active Permanent or Temporary Geocoding, Search Box, Address Autofill, Directions, Matrix, optimized-trips, or Isochrone requests exist. Regression tests scan active application sources for these endpoints and permanent flags.

## Verification and release

Automated checks cover calendar boundaries/DST, ongoing intervals, seven-category combinations, distance radii, native-location success/denial, invalid coordinates, safe map failure classification, missing/broken ResizeObserver, cleanup, and stable initialization dependencies. Isolated SQL tests cover all seven categories through creation, editing, approval, registration, attendance, and points, plus existing authorization/RLS workflows. These tests do not write hosted data or call Mapbox.

Local browser checks used process-only blank Mapbox tokens: zero Mapbox network requests, useful configuration fallback, combined filters, manual reference coordinates, reset, organizer form options, and 390px mobile layout. A pre-existing demo map flex-width issue was corrected. Google OAuth initiation reached the Google chooser for the configured Supabase project; no account selection or complete callback/session round-trip was performed. No real events were saved. Live supported-browser map rendering and the teammate's failing device were not retested to avoid repeated billable map loads.

Before release: apply the category migration, verify existing Netlify `NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN` (or supported alias `NEXT_PUBLIC_MAPBOX_TOKEN`) and allowed production origin without exposing values, then rebuild after separately authorized deployment. Existing Supabase and APP_ORIGIN settings are unchanged. Check one normal map load and the teammate's device diagnostic code, and complete a Google sign-in round-trip. No production environment/settings changes, push, deployment, billing change, or hosted migration was performed in this task. There is no configured lint script; run tests, TypeScript, production build, and diff whitespace checks.
