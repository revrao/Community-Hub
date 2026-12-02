# CommunityHub

CommunityHub helps residents find local activities, register to participate, and track their contribution to the community. It brings volunteering, neighborhood events, learning, recreation, and professional connections into one responsive website, with tools for organizers and administrators to manage participation responsibly.

**Primary navigation:** Explore · Leaderboard · Profile

**Pilot:** [communityhub-pilot.netlify.app](https://communityhub-pilot.netlify.app/)

Start with the feature and workflow overview; expand the technical sections when setting up or contributing.

This README describes the current source implementation. The deployed pilot may lag local changes until an approved release.

## Key features

- **Discovery:** Seven categories—Volunteering, Community Events, Networking & Professional Development, Education & Workshops, Sports & Recreation, Arts & Culture, and Health & Wellness. Search real events, browse map/list views, and combine date and distance filters. Sort by soonest or nearest; cards show duration.
- **Participation:** Email/password and Google sign-in, persistent sessions, registration/cancellation/re-registration, capacity checks, saved opportunities, profiles/interests/photos, upcoming/past activity, and downloadable calendars.
- **Organizer tools:** Create/edit events, manually place venue pins, submit for approval, manage registrants, and verify attendance with explicit minutes and confirmation. Forms warn about unsaved changes where supported.
- **Engagement:** Verified volunteering earns **50 points**; other categories earn **10**. Hours derive from verified volunteer minutes. RSVP alone earns nothing. Monthly (UTC) and all-time rankings respect visibility preferences.
- **Administration:** Organizer/event approvals, reports, moderation, trusted-role Admin badges, administrator management, audit history, and last-admin protection.
- **Demo Mode:** Administrator-only simulation with fictional opportunities, participants, registrations, attendance, points, profiles, and rankings—isolated from production records.

## Screenshots

<details>
<summary>Recommended screenshots to add</summary>

Application screenshots are not currently checked in. The archived HTML prototypes and photo-review contact sheets are **not** screenshots of the current product.

Recommended captures for a future `docs/screenshots/` directory:

| Capture | Suggested filename | What to show |
| --- | --- | --- |
| Explore | `explore-desktop.png` | Map, populated listings, categories, and filters |
| Event details | `event-details-mobile.png` | Photo, schedule, venue, and registration actions |
| Organizer | `organizer-dashboard.png` | Event status and attendance review |
| Profile or leaderboard | `participation.png` | Clearly labeled fictional participation totals |
| Demo Mode | `demo-controls.png` | Sample-data indicator and expanded Demo Controls |

Use the isolated demo for populated captures where possible. Remove private account information and never present fictional activities as real public events. Embed actual screenshots here only after those files exist and have been reviewed.

</details>

## Tech stack and structure

<details>
<summary>Technology roles and repository structure</summary>

| Technology | Purpose |
| --- | --- |
| Next.js 16 / React 19 | App Router pages, server rendering, route handlers, and client interactions |
| TypeScript / Tailwind CSS 4 | Typed application code and styling, alongside shared CSS |
| Supabase Auth, Postgres, Storage | Authentication, persisted data, profile pictures, RLS, and authorized database functions |
| Mapbox GL JS 3 | Client-rendered interactive maps using existing coordinates |
| Sharp | Server-side profile-photo validation, resizing, and metadata removal |
| Netlify | Next.js pilot hosting; build settings in `netlify.toml` |
| PGlite / Node test runner | Isolated database/security tests and application logic tests |

```text
src/app/             Pages, auth callbacks, API routes, admin server actions
src/components/      Shared UI and discovery/profile/organizer/admin features
src/lib/             Supabase clients, event/filter logic, calendars, image registry
src/lib/demo/        Isolated fictional fixtures and simulation logic
src/hooks/           Browser/session-related UI helpers
src/proxy.ts         Supabase session-cookie refresh
supabase/migrations/ Ordered database migrations
supabase/admin/      Explicit administrative utilities; not automatic app startup
public/              Locally served approved photos and interface graphics
docs/                Setup, verification, deployment, and policy documentation
design-reference/    Archived desktop/mobile HTML prototypes
```

Private-route checks run server-side; RLS and database functions enforce data authorization. UI visibility is not the security boundary. Regular discovery reads approved, unexpired events from Supabase; shared components render both regular and demo opportunities.

</details>

## Getting started

Prerequisites: **Node.js 24.x**, npm, a Supabase project, and a Mapbox public token for interactive maps. `.nvmrc` and `package.json` specify Node 24.

```sh
git clone https://github.com/revrao/Community-Hub.git
cd Community-Hub
npm ci
cp .env.example .env.local
```

Fill in `.env.local` using the variables below, set up Supabase, then start the app:

```sh
npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). The development command binds to `127.0.0.1`; use the same hostname consistently during authentication. There is no automatic production seed. An empty event list is expected until real events are submitted and approved. Missing/unavailable map configuration has a list/location fallback.

<details>
<summary>Supabase setup for a fresh project or teammate checkout</summary>

1. Review and apply the seven SQL files in `supabase/migrations/` in filename order: profiles → events → registration/organizers → attendance/admin → profile photos → admin management → expanded categories. The latest file is `202611060007_opportunity_categories.sql`; all seven categories require its constraint update.
2. **For an existing shared project, first confirm which migrations are already applied.** Do not rerun successful SQL, reset the database, or repair CLI migration history without coordinating with the owner. Startup and builds do not apply migrations.
3. Configure Supabase email authentication and callback allowlists for your local origin, normally `http://127.0.0.1:3000/auth/callback`. Confirm signup emails. Google sign-in additionally requires the Supabase Google provider and the corresponding Google OAuth client configuration.
4. Create and confirm the first administrator account. With owner approval, use `supabase/admin/bootstrap_admin.sql` in SQL Editor, substituting the intended account locally. Never commit real identities or execute all admin utilities as setup scripts. Later promotions use Admin Dashboard → Manage Admins.
5. Profile-picture storage and policies are created by the photo migration; there is no separate local upload directory to provision.

See [Supabase setup](docs/SUPABASE_SETUP.md), [Google/profile-photo setup](docs/PROFILE_PHOTOS_GOOGLE_SETUP.md), and [admin management](docs/ADMIN_MANAGEMENT.md). Older setup documents contain milestone-specific migration lists; the migration directory is authoritative for the full sequence.

</details>

## Environment variables

<details>
<summary>Variable names, visibility, and credential handling</summary>

Copy names from [.env.example](.env.example). These are placeholders, not working credentials.

| Variable | Example placeholder | Visibility and use |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://YOUR_PROJECT_REF.supabase.co` | Public; required by browser/server Supabase clients |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `YOUR_SUPABASE_PUBLISHABLE_KEY` | Public; required; authorization still depends on sessions, grants, and RLS |
| `NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN` | `pk.YOUR_PUBLIC_TOKEN` | Public; needed for interactive map rendering |
| `NEXT_PUBLIC_MAPBOX_TOKEN` | `pk.YOUR_PUBLIC_TOKEN` | Supported alternative to the Mapbox variable above; configure one consistently |
| `APP_ORIGIN` | `https://YOUR_SITE.netlify.app` | Server-only, not a secret; canonical production origin; leave unset locally |

`APP_ORIGIN` must be an exact HTTPS origin without a trailing slash, path, query, or extra text. It is used for production OAuth/origin handling. Public variables are embedded at build time; changing them requires rebuilding.

**Never commit `.env.local`, database passwords, private backups, service-role keys, or OAuth secrets.** The application does not require a service-role key or database password. Google OAuth client credentials belong in Supabase's provider configuration, not browser variables. `.gitignore` excludes local environment files, dependencies, build output, and private backups.

</details>

## User roles and workflows

- **Visitors/members:** Browse publicly; sign in to register or save. Edit your profile and review upcoming/past activity. Only verified participation earns points/hours.
- **Organizers:** Request access through Profile → Settings. After admin approval, use `/organizer`. Public events require approval; editing an approved event makes it pending again while retaining registrations.
- **Administrators:** Use `/admin` to approve organizers/events, moderate reports, and manage admins. Admins also have organizer access. Members cannot grant themselves roles or points; organizers cannot verify themselves. Unique attendance/point records prevent duplicate awards.

Calendars are downloadable snapshots, not automatically updated subscriptions. Unsaved-form warnings depend on browser support; there is no persistent draft storage. See [workflow limits](docs/FOCUSED_WORKFLOW_IMPROVEMENTS.md).

## Demo Mode

Admins enter through **Profile dropdown → Demo Mode** or `/demo`. The Demo indicator and exit stay visible; **Demo Controls** expands actor/perspective switching, organizer tools, reset, and the simulated clock. Exiting restores real data without signing out.

The simulation contains 29 future activities across seven categories, nine fictional people, and three historical events. Dates refresh for older-day sessions. Actions persist in tab-local session storage, with an in-memory fallback. Reset restores the fixture. Demo interactions never write production events, profiles, registrations, or points.

**Demo events are fictional: do not attend them.** Demo calendar files also carry warnings. Maps load only on request. See [Demo Mode documentation](docs/DEMO_MODE.md).

## Mapbox usage and costs

Normal Mapbox GL JS **map loads and resource traffic can incur charges** beyond the account allowance. Map rendering/retries are not universally free.

- Markers use stored or predefined coordinates. Organizers can explicitly find a US street address using the free Census Geocoder, confirm its approximate pin, or select a location manually. Existing events are never automatically geocoded. See [external listings and address lookup](docs/EXTERNAL_LISTINGS_AND_LOCATIONS.md).
- Location uses one-shot browser permission; positions stay in browser memory. Distance uses local Haversine calculations, with 1/5/10/25/50-mile filters.
- Text/category/date/distance filtering does not call Mapbox search or reconstruct maps.
- **Permanent Geocoding is prohibited.** Do not add `permanent=true`, geocoding, Search Box, Autofill, Directions, Matrix, or other paid integrations without review.

See [map/filter behavior](docs/EXPLORER_MAP_FILTERS.md) and [geocoding-removal notes](docs/EVENT_LOCATION_SEARCH.md).

## Image authenticity policy

Platform-supplied photography prohibits AI-generated or generatively altered scenes. Local category photos require provenance records, explicit human approval, and pinned checksums. The shared registry controls defaults and approved event-specific images; unavailable/unapproved imagery falls back to non-photographic graphics. Existing user uploads and Google avatars are **not certified as provenance-verified stock**.

Read the [image policy](docs/IMAGE_POLICY.md), [credits](docs/IMAGE_CREDITS.md), and [registry](src/lib/image-registry.ts). Public credits and applicable image-license obligations are available at `/image-credits`.

## Testing and quality checks

<details>
<summary>Commands, hosted-test behavior, and validation details</summary>

```sh
npm test
npm run typecheck
npm run build
```

| Script | What it does |
| --- | --- |
| `npm test` | Image validation, isolated database/security tests, and logic tests |
| `npm run test:database` | Applies migrations to disposable PGlite; tests RLS and RPC workflows without hosted writes |
| `npm run test:logic` | Node tests for discovery, demo isolation, calendars, photos, and related logic |
| `npm run check:images` | Checks local public assets against provenance approvals and checksums; not an AI detector |
| `npm run build` | Image validation and Next.js production build |
| `npm run typecheck` | TypeScript without emitting output |
| `npm run check:services` | Config/status checks and Supabase probes; does not probe Mapbox |
| `npm run test:hosted` | Explicit hosted Supabase reads and anonymous authorization-denial probes |
| `npm start` | Runs an already-built production app locally on `127.0.0.1:3000` |

There is **no configured lint script**. Hosted scripts contact the project configured in your local environment; run them deliberately, not as an automatic database setup step. They do not seed data. Browser acceptance should use dedicated test accounts and clearly identified test records. Historical results are in [MVP verification](docs/MVP_VERIFICATION.md); they do not replace current checks.

</details>

## Deployment

<details>
<summary>Netlify build settings and release checklist</summary>

The pilot uses Netlify connected to `main`. An authorized push may automatically deploy; **both pushes and deployments require owner approval**.

- Base directory: repository root.
- Build command: `npm run build`.
- Publish directory: `.next`.
- Node: `24.x`.
- Use Netlify's Next.js runtime; this is a server-rendered application, not a static export. No `npm start` process is configured on Netlify.

Configure the public Supabase variables for Builds/Functions, the Mapbox public token for Builds, and `APP_ORIGIN` for Functions. Review Supabase callback allowlists, Google provider settings, and Mapbox origin restrictions for the intended hostname. Do not place dashboard credentials in Git. Database migrations are a separate reviewed operation, never part of the build.

Follow [Netlify deployment setup](docs/NETLIFY_DEPLOYMENT.md) for detailed settings and HTTPS smoke tests. Its historical verification/migration counts describe an earlier milestone; confirm the current migration history and release commit before deployment.

</details>

## Roadmap

- **Implemented:** Discovery, seven categories, auth/profiles, registration/saving, organizer/admin workflows, verified points/hours, isolated demo, approved category photography, focused UX improvements, and calendar exports described above.
- **Proposed next:** Mobile results-first discovery, complete filter restoration, keyboard-accessible location selection, and password recovery. These are not implemented commitments.
- **Later proposals:** Recoverable organizer drafts, approved-event revision workflows, opt-in discovery preferences, and upload-provenance moderation. No delivery dates are promised.

## Contributing

Read [AGENTS.md](AGENTS.md) and [PROJECT_BRIEF.md](PROJECT_BRIEF.md). Work on a focused branch, preserve the established responsive design, and submit a pull request describing behavior, validation, and limitations. Run tests, TypeScript, and build; review new image provenance and all file changes for secrets. Coordinate migrations and hosted tests with the owner. Do not reset shared data, force-push, or deploy without approval.

## License

No project-level `LICENSE` file is currently present. This repository does not declare an open-source license; obtain the owner's permission before reusing or redistributing its application code. Stock photographs and dependencies have their own licenses—see [image credits](docs/IMAGE_CREDITS.md) and the relevant upstream packages. In particular, the approved painting-workshop photograph has CC BY-SA attribution/share-alike requirements.


## Organizer permission management (local review)
Admins can use the new **Manage Organizers** tab to search registered users by name/email, view organizer/request totals and grant/revoke organizer access with confirmation. Admin accounts are protected, existing events/participation survive revocation, and Organizer Requests stays synchronized. Requires the new additive migration `202612010011_organizer_management.sql`, not yet applied to production. See [local testing, security and release instructions](docs/ORGANIZER_MANAGEMENT.md). Prepared for feature-branch PR review; no production migration, merge or deployment is authorized or performed.
