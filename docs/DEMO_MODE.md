# CommunityHub demonstration mode

## Access and release

Run `npm run dev`, sign in locally with an existing administrator account, and open http://127.0.0.1:3000/demo. Admins also have a **Demo Mode** account-menu link. Ordinary users and signed-out visitors cannot enter the demo. Every demo page and its layout use the existing server-side `roleAccess(..., true)` check. No demo passwords, public access tokens or new authorization system are introduced.

This release is local only. Do not push or deploy until approved. The owner corrected `APP_ORIGIN` in Netlify separately; the corrected environment and this demo can be released together in one later deployment. Application origin handling still reads the exact variable name `APP_ORIGIN`. Local development leaves it unset so the browser's localhost origin is used. Production must use exactly `https://communityhub-pilot.netlify.app` with no trailing slash, whitespace or extra text. Existing Supabase callback allowlists remain necessary; no migration is needed for demo mode.

## Presentation walkthrough

1. Start in Participant perspective as Maya Chen. Load the interactive map if desired and open Echo Park Lakeside Cleanup.
2. Save the event, sign up, and visit Profile. Cancellation preserves the saved event; Register Again restores the registration. Refresh retains demo state in this tab.
3. Open Organizer tools and switch to Organizer (Jordan Ellis). This is a fictional actor change, not a Supabase role change.
4. Select the cleanup and choose **Advance Demo Time Past This Event**. Only the simulated clock advances. Early events then close for registration just as real past events do.
5. Verify Maya's attendance for 120 minutes. Her simulated totals rise from 50 points / 1 event / 1.5 hours to 100 points / 2 events / 3.5 hours. Profile and Leaderboard update from the same records.
6. Use **Reset Demo → Confirm Reset** to restore all original fictional histories and registrations, clear saved activity, reset the clock/perspective, and generate fresh future dates.
7. Use **Exit Demo Mode** in the banner or demo profile dropdown to return to real Explore. The regular admin profile dropdown provides **Demo Mode** to enter again without signing out. No demo totals appear there.

## Architecture and isolation

- `/demo/[[...screen]]` supports Explore, event details, Profile, Leaderboard and Organizer.
- `src/lib/demo/model.ts` supplies 29 upcoming fictional activities across all seven categories (8 volunteering, 6 community events, and 3 each networking, education, sports, arts, and wellness), nine fictional people and three historical activities that back their participation histories. All event IDs are namespaced `demo-...`, not real database UUIDs.
- `src/components/demo/provider.tsx` holds tab-local React state. Only the version, fixture anchor and demo actions are stored in the dedicated `communityhub-demo-v1` session-storage key. Restoring replays validated actions against the fixture rather than accepting arbitrary serialized profiles/points. No cookies, authentication tokens or real profile information are stored there. Sessions from an earlier Los Angeles calendar day rebuild with fresh future dates; same-day simulated actions remain intact. Closing the tab clears its session; storage-disabled browsers fall back to in-memory state and show a notice.
- Demo clients have no Supabase dependency, fetch/write calls, server actions or API handlers. Their mutations are pure local reducer operations. Calling the reducer directly can only change the supplied local object. Production endpoints, actions and RLS are unchanged. Namespace IDs cannot serve as valid UUIDs in production RPCs.
- The normal Shell's live SessionProvider, HeaderSearch and AccountMenu are not mounted in demo mode. The demo uses its own clearly labelled navigation and fictional identities. The existing server auth/proxy reads still validate the administrator's access; no production event/profile/points data is used to populate the simulation.
- Explore, Mapbox markers, cards, category tags, icons, filters, stats, stock images and existing CSS are reused. `Explore` and `EventCard` retain their production defaults; demo links explicitly stay under `/demo`.
- Every point transaction references one verified attendance record, which references one active registration. Volunteering awards 50 points and community activities award 10, matching the existing application. Only verified volunteer minutes contribute hours; RSVP alone awards nothing. Verification is idempotent and requires organizer perspective, a registered non-organizer participant, an approved ended event and valid duration. Capacity and unique registrations are enforced locally.
- Reset replaces only the demo state and dedicated browser-storage payload. There are no database cleanup calls or schema changes.

## Cost and imagery

Map loading is opt-in. The existing Mapbox GL JS component uses standard Map Loads for Web, which can count toward the existing account allowance/billing; it is not a new free-unlimited mapping service. Returning to Explore and loading a new map can consume another map load. Reuse the current map while filtering; reset does not require a Netlify deployment. No Mapbox Geocoding, Search Box, Address Autofill, directions, or location-search services are called. Browsing and the entire registration/attendance presentation work with the map left unloaded.

Only the two previously approved local stock photographs are used, with category fallback imagery rather than event-specific documentary photos. Licenses and photographers remain in `docs/IMAGE_CREDITS.md`. No generated images, remote stock APIs or uploaded photos are introduced. Fictional participants use initials.

## Venue references

Addresses were checked against public facility information; coordinates are approximate manually chosen public gathering points, not geocoding results or promises of an actual meeting location. All schedules and organizer identities are fictional. No venue endorsement or affiliation is implied. Locations may be reused by several sample events.

- Echo Park Lake: https://culture.lacity.gov/venue/echo-park-lake
- Gloria Molina Grand Park: https://www.lacountyarts.org/venue/grand-park
- Los Angeles State Historic Park: https://www.parks.ca.gov/?page_id=22272
- Crystal Springs / Griffith Park: https://www2.laparks.org/parks
- Pan Pacific Park: https://www2.laparks.org/park/pan-pacific
- Tongva Park: https://locator.lacounty.gov/lac/Location/3186030/tongva-park
- Exposition Park: https://ceqanet.lci.ca.gov/1990011065/9

## Verification and limits

`tests/demo.test.ts` checks fixtures, search/category/distance filters, capacity, save/cancel/re-register behavior, post-event verification, no self-verification, 50/10-point scoring, duration validation, idempotency, linked totals, rankings, session replay and reset. A transitive dependency check prevents production clients/write APIs from entering the demo presentation graph. Existing SQL/RLS and authentication tests remain in `npm test` and run against isolated PGlite, never by applying migrations to the hosted database.

Demo is a presentation of discovery, registration, profile, attendance and rankings. It does not simulate event creation, approval/moderation, Google identities, avatar uploads or messaging. These remain real protected features outside `/demo`; no fake buttons are added. Demo state is per tab, not shared across viewers/devices, and the clock is intentionally simulated. No real reminder, booking or volunteer credit is created.

Local browser verification completed on October 28, 2026: desktop map loading and event-marker navigation, matching/empty searches, mobile category filtering and registration, save/cancel/re-register, cancellation across refresh, profile upcoming activity, organizer time advancement and verification, derived leaderboard changes, fictional-participant switching and Reset Demo. At a 390px viewport, the document had no horizontal overflow (the rankings table scrolls within its card). The temporary viewport override was cleared afterward. A signed-out deep demo URL returned a 307 login redirect; an existing admin accessed all demo views. A separate regular-user browser login was not used; the route uses the same trusted admin gate exercised by the existing role/RLS tests.

Normal local Profile and Leaderboard continued to show the real account's original zero totals, with no fictional participants. Local Google initiation reached Google's account chooser for the correct Supabase project without the origin error or email/password validation. Full Google sign-in/callback was not repeated: no account was selected and no new Auth account or profile was created. Complete a normal Google login manually before the eventual combined release. `APP_ORIGIN` handling and auth routes are unchanged.
