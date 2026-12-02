# Manage Organizers — local implementation, December 1, 2026

Status: prepared for the owner-authorized `feature/organizer-management` pull request targeting `main`. No merge, deployment or hosted Supabase migration is authorized by this handoff. Production data, permissions and environment files remain unchanged. Existing unrelated untracked photo-review and cleanup work is excluded from the feature commit.

## Behavior

Admin Dashboard now has **Manage Organizers** alongside the unchanged Organizer Requests and Manage Admins tabs. The default list shows current users with the dedicated organizer role, names, private emails and their current role assignment date as the available approval date. Admins have organizer capabilities implicitly but are labeled separately and excluded from the dedicated-organizer count. Counts show approved organizers and pending applicants without an existing privileged role. Search by name/email searches all registered members, with literal substring matching, including single characters; clear search to restore the selected list. All registered users can also be browsed. Lists are ordered and paginated, 50 members at a time; counts cover all matches.

Regular users, pending applicants, organizers and protected admins have distinct labels. Grants/revocations require an accessible native confirmation dialog, initially focused on Cancel, with Escape cancellation and focus restoration. The UI shows loading, empty, success and error states and refreshes members, counts and the parent review queues after mutations. Explicit refresh and window-focus refresh are available. Permission updates are revalidated server-side; the affected member should refresh their page or refocus their tab to update menu/portal presentation. Backend checks do not wait for UI refresh.

Grants do not require or invent an application. If one already exists, it becomes approved; revocation changes an existing request to rejected, the schema's existing reapplication state. The moderation log retains the approval/revocation history. Direct grants without requests still have role/audit evidence. Request approval uses the same grant function, and rejection/reapplication keep their existing RPC contracts. A stale already-reviewed request is rejected with an actionable refresh message. No duplicate role record can exist because user_roles.user_id remains the primary key.

Revocation removes only the organizer role and updates any request. It does **not** delete/unpublish events, cancel registrations, remove attendance/points, transfer ownership or erase audit history. Public approved events remain available. Admins should handle any orphaned event's moderation separately; bulk reassignment is outside this change. All admin targets, including the caller, are rejected by organizer grant/revoke RPCs; use the existing separately governed Manage Admins flow for administrator permissions.

## Database and security

New migration: `supabase/migrations/202612010011_organizer_management.sql`. Apply once after migrations 0001–0010 in a reviewed environment. Previously applied files are unchanged. The migration adds:

- `admin_organizer_members(text, boolean, integer)`: admin-only private paginated directory and counts. Emails come from auth.users inside the authorized function; no public profile, view or general member search gains email access.
- `set_organizer(uuid, boolean)`: admin-only grant/revoke, with protected admin targets, argument/member validation, idempotence and actor/target/timestamp moderation records (`organizer_granted`, `organizer_revoked`). Repeated grants reconcile stale pending requests without reassigning dates or duplicating grant audit entries.
- Replacement bodies for existing `request_organizer()` and `review_organizer(uuid, boolean)`: retain signatures and share role mutation locking/consistency. Approval records both the actual grant and the existing review decision.

All functions have a fixed empty search_path and explicit EXECUTE grants only to authenticated users; authorization inside them denies ordinary users/organizers even through direct PostgREST RPC calls. Anonymous calls are denied. Mutation functions use the existing set_administrator role-table lock order and recheck admin authority after acquiring it. No service-role key, dependency, RLS relaxation, new table or existing-account migration is needed. Server actions separately enforce the current authenticated admin role; UI visibility is supplemental. Existing event, attendee, attendance and location RPCs check the live role, so revoked organizers cannot create/edit/cancel events, list participants, verify attendance or consume organizer lookup quota, even from a stale tab. Self-service profile/request/role writes cannot escalate privileges.

## Files

- `src/components/admin.tsx`: tab and parent-queue refresh integration.
- `src/components/manage-organizers.tsx`: directory, controls, statuses and confirmations.
- `src/lib/organizer-management.ts`: shared directory types/status labels.
- `src/app/admin/actions.ts`: authenticated directory and permission server actions.
- `src/app/globals.css`: scoped list/dialog styling using existing tokens.
- New numbered migration described above.
- `scripts/test-organizers.mjs`: isolated migration/security/workflow assertions.
- `scripts/test-database.mjs`: Auth email column in the existing test stub only.
- `package.json`: include organizer database tests in the existing test command; no dependency changes.
- `scripts/test-organizers-ui.mjs`, `tests/organizer-management.fixture.tsx`: repeatable isolated browser fixture.
- This guide, `docs/ADMIN_MANAGEMENT.md` and README: workflow/release handoff.

## Local automated testing

From the repository, using Node 24 and existing installed dependencies:

```sh
npm test
npm run build
npm run typecheck
git diff --check
```

`npm test` uses PGlite and applies the real SQL migrations to an isolated in-memory database with fictional accounts. It never reads environment files or calls hosted Supabase. It exercises both admin interfaces, anonymous/member/organizer denial, protected admin targets, private email access, direct-write denial, request approval/rejection/reapplication, repeat actions, audit privacy, pagination, and preserved events/registrations/attendance/points. The existing regression suite still runs. There is no configured lint script; no lint dependency was introduced.

Optional browser fixture uses an **existing** Playwright installation, without adding dependencies:

```sh
node scripts/test-organizers-ui.mjs /path/to/project-with-playwright
```

Use the path to an already installed `@playwright/test` project (or omit it if available in this repo). On this workstation the existing NextStep installation supplies the read-only test tooling; no NextStep files are modified. The script copies tracked app files and the new component/types to a temporary app, excludes all environment files and the auth proxy, replaces only the temporary layout, and mounts the actual component with fictional actions. It serves only on localhost:3117, blocks non-local browser requests, tests desktop/mobile, saves fictional screenshots under `/tmp/communityhub-organizers-*.png`, and cleans up the fixture/server. It does not exercise real Supabase Auth cookies or HTTP RPC integration. Next.js may stop once for its existing dependency security advisory; the harness retries the identical local command once in the same temp directory, reports the warning and does not upgrade or suppress production protections.

## Manual integrated local testing

Use a separate throwaway checkout/copy with **no production environment files** and a local Supabase instance (Docker/Supabase CLI) or a separate staging project. Do not run hosted/service test scripts against production or reset a populated database for this task.

1. Start local Supabase (`supabase start`) in that isolated copy and apply missing migrations in order (`supabase migration up --local`); confirm all through 0011 are applied. Do not reset any shared database. Configure only that isolated copy's `.env.local` with its local URL/public key and local auth redirect settings following docs/SUPABASE_SETUP.md. No service-role key is needed by the app.
2. Register fictional admin, member, applicant and organizer accounts there. Bootstrap the first test admin with the existing `supabase/admin/bootstrap_admin.sql` **against that local/test database only**. Run `npm run dev` in the isolated copy and open the printed localhost URL.
3. Sign in as admin: open Manage Organizers, confirm list/totals/search/status/date, cancel a grant once, then grant the regular member. In a separate member session refresh/refocus and open Organizer Portal; create an event and approve it through the normal admin workflow.
4. Register a second fictional member for that event. Revoke its organizer, refresh their session, and confirm portal access and create/edit/cancel/attendance/participant operations fail. Confirm approved event, registration and historical participation records remain. Do not interpret a stale visible button as authorization; the RPC must deny it.
5. Submit a request from the applicant; approve/reject through Organizer Requests, and repeat using a direct grant while a request is pending. Verify queue/count/list consistency, reapplication after revocation, and moderation history. Confirm neither your own nor another admin account has a role-change control here and direct RPC attempts fail.
6. Check signed-out/member access to /admin and direct directory/mutation RPC denial. Test mobile width, keyboard/Escape/Cancel, empty search, failure/retry, and existing Explore/Profile/RSVP/attendance journeys.

## Validation and remaining issues

Final local checks completed December 1, 2026:

- `npm test`: passed image provenance validation, the entire existing isolated database regression suite, **70 new organizer database/security assertions**, and **62 existing logic tests**.
- `npm run build`: passed production webpack build in the credential-free temporary validation copy (Next.js 16.4.3).
- `npm run typecheck`: passed against that final production build, including the new fixture types.
- Browser harness: **50 desktop/mobile assertions passed** at 1280×900 and 390×844, covering default organizer listing, counts, email search, grant/revoke, pending/admin statuses, confirmation/Cancel/Escape/focus, backend error presentation, directory loading/error/retry UI, pagination, and no horizontal overflow. The actual component was exercised with fictional actions; this does not claim browser-to-Supabase integration coverage.
- Desktop/mobile list and revocation-dialog screenshots were visually reviewed. Fictional screenshots remain under `/tmp`, not application assets or committed evidence.
- Formatting check passed for new/updated organizer TypeScript and test scripts using an existing local Prettier installation; `git diff --check` passed. No configured lint command exists.

During test development, a multi-statement prepared query and two browser harness compatibility/locator issues were corrected; the final checks above passed. The first fixture startups also stopped for the pre-existing dependency advisory; the final harness reported it and performed one same-directory retry. No acceptance condition was weakened and no dependency upgrade was performed.
 Browser results use fixtures, and database results use PGlite; no live Supabase Auth/session/HTTP end-to-end test or production test is claimed. Concurrent transactions were not stress-tested; all role mutation paths use the existing shared table-lock convention.

The installed Next.js 16.4.3 startup emitted a dependency security advisory. Dependencies were deliberately left unchanged. Review that advisory and validate an appropriate patched release in a separate focused change **before production release**; do not treat passing feature tests as a dependency security clearance. Provider/hosting settings were not inspected or changed.

## Eventual production release — not performed

1. Review this local diff and the isolated browser screenshots; complete the integrated local/staging checklist above. Resolve the pre-existing Next.js dependency security warning in a separately reviewed/tested update before production. No new environment variable or service is required for this feature.
2. Review the `feature/organizer-management` pull request and its final checks; only the feature files belong in it. Existing untracked photo-review and test-cleanup work is excluded. The owner has authorized the feature branch push and PR, but **not merging or deploying**. Obtain separate release approval before proceeding.
3. Confirm the intended Community Hub Supabase project, take a backup under the existing operational process, check its applied migration history, and verify predecessors 0001–0010. Do not rerun previously applied migrations. Test the migration on staging first.
4. In a planned release window, apply **only** `202612010011_organizer_management.sql` to the intended production database using your established reviewed migration process (or the Supabase SQL Editor, preserving its BEGIN/COMMIT). If using migration tooling, inspect its dry run first and proceed only if it lists the approved unapplied migration(s). Account, event and registration data are not rewritten. Record the applied version in your migration tracking process.
5. After successful migration, deploy the reviewed frontend/server-action commit to the existing Community Hub hosting project through its normal approved pipeline. Do not touch NextStep, Procurement Audit Planner, credentials or unrelated hosting settings. Migrate before deploying this UI because the new RPCs must exist. Production role changes are not necessary just to release.
6. Verify with the existing admin that the directory/requests/history load; verify signed-out/member denial. Use dedicated staging accounts for grant/revoke tests rather than changing real production permissions without authorization. Record actual hosted outcomes separately from the isolated results here.
7. If the UI must roll back, redeploy the prior known-good app commit through the approved pipeline. Leave this backward-compatible migration in place; do not rewrite an applied migration or mass-restore roles. Any database correction needs a new numbered, reviewed forward migration. Permission changes made after release remain in the audit log and must be reversed individually only when explicitly authorized.


## Feature PR preparation
The owner authorized the final local checks, feature-only commit/push and a PR to main. The branch is based on updated origin/main, which already contains the merged ZIP-location work. No previous migration is changed and only 0011 is added. Tests/build are run in a credential-free temporary copy; browser tests remain isolated fixtures, not production integration tests. Production migration and main merge remain separate, unexecuted release steps.

Final pre-push rerun: all existing isolated database regressions, 70 organizer database/security assertions, 62 logic tests, 50 desktop/mobile fixture checks, production build, TypeScript, focused formatting and whitespace checks passed. No configured lint command exists. The known Next.js 16.4.3 advisory was reported during the browser fixture startup; dependency remediation remains a separate pre-release requirement. The 14-file feature allowlist passed private-value/credential-pattern checks; old migrations, the dependency lockfile and environment template are unchanged from origin/main. No hosted database operations or production deployment were performed.
