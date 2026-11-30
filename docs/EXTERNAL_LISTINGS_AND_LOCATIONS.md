# External listings, view-only events, and address-first location selection

Implemented locally November 30, 2026. Not deployed. No hosted migration or production data changes were performed.

## Required migration and compatibility

`supabase/migrations/202611300008_external_event_listings.sql` is a single transaction with a five-second lock timeout. It adds public event metadata and two private tables for publication-permission confirmations and lookup quotas. Existing event rows default to `communityhub` registration, and the migration preserves existing accounts, profiles, roles, events, and registrations. Apply it once after migrations 001–007.

The revision removes the original `DROP FUNCTION`. The new organizer form uses `save_event_with_details`, and `CREATE OR REPLACE FUNCTION` keeps the original `save_event` signature, object identity, and grants for deployed clients. Legacy edits preserve the event's registration mode and website. External edits require the updated form and its permission confirmation.

The remaining changes to existing definitions are intentional. Registration, availability, and attendance functions enforce view-only behavior. Cancellation, attendee lookup, and attendance verification protect external listings after an administrator loses that role. The attendance policy retains participant and admin access and blocks demoted listing creators from reading attendance through organizer ownership. The security-invoker event view keeps its existing columns and grants and appends the new public metadata. Withdrawal and other data changes inside functions run only when an authorized caller invokes the function later.

Both new tables explicitly enable RLS and have restrictive client-denial policies, in addition to revoked client privileges. Authorized security-definer functions write through the table owner's privileges after checking the caller's role. An application admin cannot read either table directly.

This migration is transactional and one-time. A second execution fails at the duplicate event column and rolls back the attempted run. The first successful application remains in place. A lock timeout or unexpected schema conflict also aborts the transaction. Tests exercised these changes in disposable Postgres via PGlite. Hosted schema compatibility still depends on the earlier migrations and the absence of conflicting manual schema changes. The updated form and lookup quota require this migration.

Apply `202611300009_external_listing_review_fixes.sql` after 008. If 008 has already been applied, apply only 009. The follow-up changes function definitions without rewriting records. It closes anonymous availability reads for unpublished events and lets an active admin review a permission-confirmed external listing after its creator loses their role.

## Organizer workflow

Open `/organizer` as an approved organizer or admin. CommunityHub Registration remains the default. View Only listings still participate in public discovery, filtering, saving and map display, but have no registration action, capacity display, or attendance points. An optional HTTPS event website is displayed on the details page. An event with any registration history cannot be switched to View Only; this prevents stranded registrations or participation records.

Admins can also use Admin Dashboard → Create or manage external listings. Select “List on behalf of an external organizer.” This defaults to View Only. Enter the actual organizer and organization names, optional public contact and website, and explicitly confirm publication permission. Never publish private contact information. `organizer_id` remains the CommunityHub listing creator; the external fields identify the actual host. Each successful external-listing save records who confirmed permission and when in the private table. This is an administrative attestation, not a document-upload or legal consent management system.

All new/edited listings still require the existing approval workflow. Admins see their own events plus external listings by other admins. They can edit future external listings, cancel upcoming external events, or “Remove Listing” to withdraw one from discovery. Removal is non-destructive: status becomes cancelled; existing records remain. Historical edits retain existing time safeguards. An admin who loses that role cannot manage external listings through older organizer RPCs. No organization accounts, fake profiles, attendees or registrations are created.

## Address lookup and confirmation

Venue name is optional. Enter street number and street, city, two-letter state and ZIP, then press **Find Location**. The server sends one structured address request to the US Census Geocoder. Venue-name-only search is unsupported. Multiple matches are presented for selection; a single match prepositions the map, but does not verify the location automatically. Check the address and press **Confirm current pin** or adjust the map pin explicitly. Submission stays blocked until address and pin are confirmed.

Existing addresses and coordinates load without a lookup or map load. The editor opens a map when an organizer previews a match or chooses to review or place a pin. Subsequent pin changes reuse that map. Editing address inputs aborts stale browser requests and requires a new confirmation. Lookup failures, no matches, unsupported international addresses and network errors retain the manual address/map path. Manual adjustments use the coordinates selected by the organizer. Coordinates are saved in the existing latitude/longitude fields.

Endpoint: `POST /api/locations/find`. Requires the same origin, a validated Supabase user and approved organizer/admin role, a body at most 2 KiB, and valid address components. A private, database-backed atomic quota permits ten lookups per account per five-minute window across serverless instances. Exhaustion returns 429 with Retry-After. Quota failures fail closed (manual selection remains usable). Requests target a fixed HTTPS Census endpoint, reject redirects, use an eight-second timeout and no response cache. Repeated successful lookups for the same address are reused within the mounted form. No address search happens on typing, rendering, or viewing saved events. No new credentials, packages, billing plans or environment variables are required.

## Provider terms and accuracy review

Reviewed official sources on November 30, 2026:

- [Geocoding Services API](https://geocoding.geo.census.gov/geocoder/Geocoding_Services_API.html): structured street addresses; US, Puerto Rico and US Island Areas; coordinates are calculated from address ranges. The application deliberately supports the simple street/city/state/ZIP path, not Puerto Rico urbanization or venue-name search.
- [Census presentation describing its free public services](https://www2.census.gov/2025/2025-01-14-simple-steps-to-better-data-access-presentation.pdf): distinguishes the Geocoder from the Census Data API. The Geocoder endpoint used here takes no API key.
- [TIGER/Line legal and citation information, chapter 1](https://www2.census.gov/geo/pdfs/maps-data/data/tiger/tgrshp2023/TGRSHP2023_TechDoc.pdf): government materials may be reproduced; attribution requested; positional accuracy is not warranted.
- [Census API terms](https://www.census.gov/data/developers/about/terms-of-service.html): attribution/no endorsement, fair usage and service availability limitations. The lookup UI displays the non-endorsement notice. The reviewed documents impose no temporary-only retention restriction on returned public-address coordinates. Saving user-confirmed public venue coordinates is consistent with the documented public-data use; do not use Census data to identify confidential survey respondents.

Census locations are approximate, not proof of a venue's entrance or accessibility. Only public event addresses should be submitted. There is no service-level guarantee; manual selection is essential. Mapbox is still used exclusively for normal GL JS map loads/resources, which remain subject to its account allowances. No Mapbox Geocoding, Search Box, Autofill or Directions APIs are introduced. Ordinary Netlify/Supabase usage remains subject to account limits; there is no promise of zero overall hosting cost.

## Verification and local review

Automated tests use mocked provider responses; database tests run in isolated PGlite. Coverage includes standard create/register/cancel, admin-only external creation and permission checks, view-only registration rejection including direct writes, public visibility/attribution, edit/withdrawal, demoted-admin denial, registration-history preservation and quota exhaustion/reset. Existing demo isolation and paid-Mapbox-service scans remain active.

One live free Census request to its public address (4600 Silver Hill Rd, Suitland, MD 20746) returned coordinates successfully. No result was stored. Local production-server HTTP checks verified invalid/oversized input and origin/authentication denials. Full authenticated browser workflows and visual mobile review remain manual checks; browser automation was unavailable in this session.

After the migration is applied to an approved test database, run `npm run dev` and review:

1. Approved organizer: create a standard future event, approve using an admin, then register/cancel with a separate participant account.
2. Admin: create an external View Only listing with permission confirmed. Approve it and verify host/contact/website, “Listed by CommunityHub,” discovery filters and map position. Confirm no RSVP/capacity controls appear. Edit and reapprove; test cancellation/removal using clearly labeled disposable listings only.
3. Regular signed-in user: confirm external controls are absent. Direct external-save/withdrawal and view-only RSVP attempts must fail (covered in database tests).
4. Find a public US address, check the candidate pin, confirm it, then move it manually. Edit an address and verify submission is blocked until reconfirmed. Try a nonexistent address or disconnect networking; the manual path must remain available.
5. Reopen an existing event: its location should preload without a Census request. Review desktop/mobile form labels and public details. Verify Demo Mode remains isolated and unchanged.

## Production release

Before merging to the Netlify production branch, check which migrations are already present. In the Supabase SQL Editor, check the live definitions with this read-only query:

```sql
select
  to_regclass('communityhub_private.event_listing_permissions') as permission_table,
  to_regclass('communityhub_private.location_lookup_limits') as lookup_quota_table,
  pg_get_functiondef('public.event_availability(uuid)'::regprocedure) as availability_definition,
  pg_get_functiondef('public.review_event(uuid,boolean,text)'::regprocedure) as review_definition;
```

The two private tables and the view-only return in `event_availability` are markers for 008. Compare the function definitions with 009, which checks visibility using `IS NOT TRUE` and verifies permission for external listings inside `review_event`. These markers help establish which version is live. If a migration appears partly applied or edited manually, compare the full schema and function definitions before proceeding.

Use `supabase migration list --linked` on a CLI project linked to the correct Supabase project to check migration history. SQL Editor runs can leave the schema and history out of sync. Only after confirming a migration is fully applied, record a missing history entry with `supabase migration repair --status applied <version> --linked`. Apply only pending SQL files, in order, and reconcile any manually applied version before using automated database push. See the [Supabase migration guide](https://supabase.com/docs/guides/deployment/database-migrations).

The existing Netlify configuration uses Node 24, `npm run build`, and the `.next` publish directory. This release requires no new environment variables. Confirm the current production build and Functions settings before merging. After merging, check that the published deploy reports the merge commit and smoke-test auth, Explore, standard event registration, view-only details, and the organizer's Census lookup and manual pin workflow.

For an application rollback, publish the previous successful production deploy from the Netlify Deploys page. The older application still uses the compatible `save_event` database function. Leave the additive migrations in place to preserve records created with the new app. If any new view-only listings are already public, older UI may show registration controls for them, while Supabase still refuses registrations. Coordinate a forward fix before resuming deploys.
