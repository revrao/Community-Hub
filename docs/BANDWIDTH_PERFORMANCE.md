# Bandwidth and performance audit

## What the browser measured

Compared two local Next.js production builds in Chrome on December 8, 2026. Both runs used the same seven approved, future test events backed by a localhost Supabase mock, one event per category. The desktop viewport was 1440 × 900 at 1× density and mobile was 390 × 844 at 2×. The warm run repeated navigation in the same browser context, with browser caching enabled. Chrome DevTools Protocol reported encoded response bytes, including HTTP response overhead where counted, for same-origin traffic. Mapbox network access was blocked while the normal lazy map bundle remained eligible to load. This avoids billable map requests and isolates app traffic. The map fallback was exercised; live tiles and geography were outside this benchmark.

Cold Explore transferred about 2.57 MB before the changes, of which about 1.78 MB was stock photography and 0.76 MB was JavaScript. Seven distinct originals supplied the cards; the benchmark did not show a separate full-image download for every event when categories reuse a URL. The largest original is 522 KB at 1440 × 2160. The others are 65–414 KB at 1440 pixels wide. Card images display at roughly 60–80 × 72–83 CSS pixels. The originals are appropriate for details and downloads, which retain the same files and image quality.

Cold Explore now transfers about 0.82 MB on desktop and 0.89 MB on mobile in the fixture. Repeat visits in the same browser reused every thumbnail without a network transfer. Scrolling through all cards, filtering, and following the sign-in link were exercised on both viewport sizes. HTML and CSS were small by contrast. The large dynamically loaded Mapbox JavaScript chunk is about 1.87 MB minified and 517 KB gzip, a much larger opportunity than CSS. Deferring it further would change map-first behavior. The benchmark did not time live Mapbox or Supabase traffic, so it cannot establish a production LCP or latency improvement.

## What changed

- Card images use content-fingerprinted static WebP derivatives at 1×, 2× and 3×, with the same framing, CSS dimensions and lazy loading. Detail and credit pages retain the approved originals. A missing derivative falls back to the original before the existing category fallback.
- The image validator checks every derivative against its pinned hash and an active, approved parent hash. Generation uses only proportional resize and WebP compression at quality 86. Existing attribution, licenses, and human approval records apply to the same photographs. The resized arts image retains its source attribution and CC BY-SA terms.
- The browser can cache the fingerprinted thumbnails for a year. The cache header is scoped to the static thumbnail directory in Netlify and Next.js. Thumbnail requests bypass session middleware; authenticated pages, search responses and event details retain their existing private/no-store behavior.
- Event card and map detail links skip speculative route prefetch. Actual navigation, including signed-out auth redirects, is unchanged.
- No server-side image resizing endpoint was introduced. Netlify serves the derivatives as normal static files. Existing user and Google profile photos, map style, fonts and signed-in search behavior retain their existing paths.

## What stays separate

HTML/RSC payloads, JavaScript (including the Mapbox GL JS package), CSS, bundled images and CommunityHub API responses are served by the app and count toward Netlify web transfer. Mapbox styles, tiles, glyphs and sprites load from Mapbox in ordinary browser sessions. Direct browser authentication, data and avatar requests to Supabase count at Supabase. Supabase responses fetched by the server become Netlify web transfer only to the extent they are serialized and sent to the browser by the app.

The anonymous preview query already selects eight allowlisted columns and never asks for full event records. Explore filters and map movement use the loaded event list. Header search already debounces for 250 ms and aborts superseded requests. The seven-event initial document, including preview data, was about 6 KB on both builds. No public caching was added to any auth-dependent endpoint. Opening new events, editing or cancelling therefore retains existing freshness. There are no downloaded webfonts. The ZIP directory is server data, and archived prototypes, photo-review copies and tests are outside public assets.

Production billing totals do not identify which paths account for the reported 2.69 GB. At 20 credits per GB, if 25% or 50% of current bandwidth followed the measured cold Explore mix, the observed 65–68% reduction on that fraction would save approximately 9 or 18 bandwidth credits over a comparable period. Actual impact depends on event mix, traffic, device density and cache reuse. The reported deployment charges are separate and these changes do not reduce their per-deploy rate.

## Local review

Run `npm test`, `npm run typecheck`, and `npm run build`. Use an isolated Supabase project with approved upcoming events, then run `npm run start`. Compare a desktop and mobile Explore visit with the browser Network panel open. At 1× or 2×, event cards should request the relevant `/images/event-thumbs/` files. Navigate away and back with the cache enabled and check that thumbnails are reused. An authenticated detail page will still use the original image. Verify filtering and view-only behavior as before. To regenerate derivatives after an approved source update, run `node --experimental-strip-types scripts/generate-event-thumbnails.mjs`, remove superseded files, then run image validation. No production migration or environment change is needed.

## Changed files

- Rendering and link behavior: `src/components/event-photo.tsx`, `src/components/ui.tsx`, `src/components/explore.tsx`.
- Scoped caching and static delivery: `next.config.ts`, `netlify.toml`, `src/proxy.ts`.
- Image maintenance and integrity: `scripts/generate-event-thumbnails.mjs`, `scripts/check-images.mjs`, `src/lib/event-thumbnails.json`, and 21 derivatives under `public/images/event-thumbs/`.
- Audit and local review: `docs/BANDWIDTH_PERFORMANCE.md`.
