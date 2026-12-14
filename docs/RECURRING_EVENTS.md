# Recurring events

Local implementation on development. Checkpoint before implementation is 59064cf. Migration 013 has only been exercised in isolated PGlite PostgreSQL. Production Supabase has not been changed.

## Model and scheduling

`event_series` stores the owner, recurrence JSON, timezone, local start/end, approval state, immutable template snapshot, generation horizon, and optional predecessor series. Existing `events` rows are occurrences, with nullable series ID, original local schedule slot, and a short recurrence summary. Standalone events retain NULL series fields. A unique index on series and original local slot preserves occurrence identities and prevents duplicate generation. Registrations, saves, attendance and points keep their existing event-ID relationships.

Daily, weekly with multiple weekdays, biweekly (interval 2), monthly date and ordinal weekday patterns support intervals 1–12. End conditions are a count of 1–180, a date within five years, or open-ended. Weeks start Monday. A weekly schedule must include the initial event date. Missing dates and ordinal weekdays are skipped, including the 31st and fifth Saturdays. PostgreSQL converts each local date/time separately, preserving wall time through DST. Missing and ambiguous local times are rejected transactionally. End times use the original local duration, supporting overnight and multi-day events. Elapsed duration can change across a DST transition.

Generation creates at most 180 future occurrences within a 180-day horizon. Open-ended series use **Extend scheduling horizon** in their management actions. This is an explicit organizer operation, with no cron, polling, or paid scheduler. Extension is serialized on the series, idempotent, and stops at cancelled schedule boundaries. The supported lifetime is five years, after which a new series is required. Counts and distant end dates can require later extensions.

## Management and approval

My Events remains owner-scoped on the server. Series are grouped within each existing status/date view and can be expanded to individual occurrences. Counts in the filters count occurrences. The next row displays its date and the number of scheduled upcoming occurrences.

Edit and Cancel offer one occurrence, this and following, or all future occurrences. Completed events and their activity are never rewritten. Metadata/time edits retain event IDs and return affected occurrences to pending approval. Single-occurrence exceptions leave the parent template unchanged. Changes to the recurrence rule create a linked replacement series and cancel the superseded future rows, retaining their IDs and records. Those replacement dates require approval. A time or metadata edit of an approved event is hidden until reviewed again. Already cancelled occurrences remain cancelled.

Administrator review groups pending occurrences by series and approves/rejects them together. Extension inherits the parent's publication state and template. Administrators retain existing review and management privileges. Dedicated external listing management stays in `/admin/events`; personal My Events still contains only the signed-in creator's events.

Existing legacy event RPCs retain their role and ownership checks. No new registration path was introduced. View-only events continue to reject registration and verification. Existing registration-enabled events keep their current behavior. No notifications were added.

## Discovery and privacy

`discover_events` applies the requested date window before choosing the earliest approved occurrence per series. It returns one row per series and each eligible one-time event. Date changes make an abortable, private/no-store request to `/api/events/discover`. Search/category/distance filters remain local over the returned representatives. A search for text unique to a later exception can therefore require selecting that exception's date window first. Category counts describe the current date-window representatives.

Anonymous responses have an explicit allowlist of IDs, title, category, dates, timezone, coarse coordinates and recurrence summary. They never include descriptions, exact locations, contacts or external URLs. Signed-in details continue through migration 012's route gate. `event_series_dates` returns at most 20 upcoming dates for authorized event viewing. Series management data itself is protected by RLS, with direct client writes revoked. No shared caching was added to authenticated data. Mapbox integration, thumbnail sources, fingerprinting and immutable image caches are unchanged.

## Local verification

- `npm test` includes image policy validation, existing database/security tests, 55 additional recurrence calendar/workflow/security checks and 72 logic tests.
- `npm run typecheck` and `npm run build` verify the application.
- Browser verification used Chrome with an isolated PostgreSQL fixture, mocked Auth, real application forms and real migration/RPC execution. It created view-only weekly series, previewed dates, confirmed ZIP pins, submitted six occurrences, grouped management, approved a series, verified one Explore card and opened occurrence details at desktop/mobile widths. Mapbox traffic was replaced with a local style. Live Supabase Auth and live Mapbox tiles were outside this fixture.

To review manually with persistent local data, use a separate Supabase development project or local Supabase instance. Apply migrations 001–013 there in order. Set `.env.local` to that isolated project's URL and publishable key and restart `npm run dev`. Create an account and bootstrap an administrator there using the existing bootstrap script. Do not reuse production credentials for mutation tests.

1. Open `/organizer`, Create Event, enter start/end dates, then select Recurring event in Schedule. Choose weekdays including the first date, interval, ending condition, and Preview schedule.
2. Select View Only, complete the existing address, ZIP or manual pin flow, and submit. Confirm that My Events groups the series and expands to individual dates.
3. Open `/admin`, approve the series once, and check Explore while signed out. Filter by date and confirm that the first eligible occurrence is shown once with one marker.
4. Sign in and open a detail page. Follow another occurrence date and confirm its selected indicator.
5. Test a single-occurrence edit, future edit, cancellation scopes and replacement recurrence. Approve material changes again. Verify completed activity remains unchanged.
6. Use another organizer and a regular member to check direct URL denial, private series reads, cross-owner RPC denial, and private participant data restrictions.

## Production release sequence

Migration file is `supabase/migrations/202612090013_recurring_events.sql`. It adds one RLS-protected table, nullable event columns/indexes, new RPCs and appended fields to the authenticated security-invoker view. It does not delete data or replace migration 012 permissions. It is a transaction intended to run once; rerunning fails and rolls back. Verify migration history before applying it, particularly if using SQL Editor instead of the CLI.

Safest sequence after approval is to deploy the application first, verify existing one-time discovery through its missing-function fallback, apply 013 once, then verify recurrence using an isolated/test organizer. Do not create recurring events before 013 is applied. Deploying older code after creating recurring events can display duplicate occurrences and omit series controls, although existing discovery and auth remain compatible. Roll forward for recurrence problems, or disable new recurrence use while fixing them. Do not roll back the schema or delete series containing participation data.

No new environment variables or services are required. No production migration, deployment or push has been performed.

## Files

- Migration and security/calendar tests: `supabase/migrations/202612090013_recurring_events.sql`, `scripts/test-recurrence.mjs`, `package.json`.
- Creation/management and admin review: `src/components/recurrence-controls.tsx`, `src/components/organizer.tsx`, `src/components/admin.tsx`.
- Discovery/data/privacy: `src/lib/data.ts`, `src/lib/event-previews.ts`, `src/lib/events.ts`, `src/app/page.tsx`, `src/app/api/events/discover/route.ts`, `src/components/discovery.tsx`, `src/components/explore.tsx`, `src/components/ui.tsx`.
- Detail dates: `src/components/series-dates.tsx`, `src/components/event-detail.tsx`.

Remaining limits include manual horizon extension, at most 20 displayed upcoming detail dates, no notifications, and searching text specific to a later exception through its relevant date window. Schedule replacements retain previous future rows as cancelled history rather than moving their participation records to new dates.

## Measured bandwidth

Equivalent local production builds of checkpoint 59064cf and the implementation used the same seven-event fixture, Chrome desktop 1440×900 and mobile 390×844, with provider requests blocked. These measurements cover same-origin app transfer, not Netlify billing or live provider traffic.

- Desktop cold Explore — 827,176 → 828,150 bytes, +974 bytes (+0.12%).
- Mobile cold Explore — 895,835 → 896,817 bytes, +982 bytes (+0.11%).
- Desktop warm Explore — 14,573 → 14,561 bytes. The small decrease is response/request overhead variation.
- Mobile warm Explore — 13,077 → 13,071 bytes. The small decrease is response/request overhead variation.
- Cold event images remained 35,110 desktop / 105,560 mobile bytes. Warm image, script and stylesheet transfers remained zero. Initial transfer request counts remained 36 desktop / 33 mobile.

These runs compare the same ordinary listings; recurrence summaries add a small per-series text payload in actual series results. Date changes intentionally make one compact server request and return one matching occurrence per series. No Netlify credit reduction is claimed.

## Scheduling horizon reminder

The organizer event list includes one inline reminder per eligible series when its generated horizon has 30 days or fewer remaining, even when all generated dates have moved into the Past view. The reminder sits above the filtered rows so expired series remain discoverable from Upcoming. It displays remaining days, or days since expiry, and uses the existing Extend schedule action. The normal reload after successful extension refreshes eligibility and removes the reminder if the horizon is more than 30 days away.

Cancelled/rejected series, natural date/count endings, cancellation boundaries and series that cannot extend within the five-year limit are excluded. Cancelled and individually modified rows still count toward an intended occurrence limit. Series metadata is embedded in the existing management query under its existing ownership checks and RLS. No separate metadata request or scheduler was added. Databases without migration 013 retain the legacy management query fallback.

Run `node --experimental-strip-types --test tests/series-horizon.test.ts` for deterministic approaching/expired clock scenarios. For a visual check in an **isolated local development database only**, choose an open-ended series owned by the test organizer and run the following in its SQL editor, replacing the UUID:

```sql
-- Approaching horizon, then refresh Organizer.
update public.event_series
set generated_through = current_date + 20
where id = 'YOUR-LOCAL-TEST-SERIES-UUID' and rule->>'ending' = 'open';

-- Expired horizon, then refresh Organizer.
update public.event_series
set generated_through = current_date - 2
where id = 'YOUR-LOCAL-TEST-SERIES-UUID' and rule->>'ending' = 'open';
```

These fixture changes alter horizon metadata only. Keep the series within its first five years and not cancelled. Click Extend schedule to restore the real calculated horizon and confirm the reminder disappears. Do not run these fixture updates in production.
