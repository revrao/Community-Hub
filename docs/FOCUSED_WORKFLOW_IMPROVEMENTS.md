# Focused demo, attendance, form and calendar improvements

Local implementation only. No schema changes, hosted writes, permission changes, paid integrations, push or deployment.

- Demo Mode keeps the indicator, sample-data warning and exit visible. Native expandable Demo Controls contains perspective, actor, organizer tools, reset and simulated clock. Mobile closed toolbar measured 134.5px at 390px wide (previously approximately 224px).
- Real and demo organizers share AttendanceVerification. Volunteer minutes start blank, must be whole minutes within the scheduled duration, and are reviewed with the points summary before confirmation. Explicit zero-minute acknowledgment is required. Existing backend RPC authorization, uniqueness and scoring remain authoritative and unchanged.
- Organizer event forms compare current fields/location against their initial state. Reverting to initial values clears the dirty flag. Warnings apply only to dirty forms, including cancel/replacing the form, supported same-tab navigation links, and native beforeunload refresh/close. Successful saves clear the guard. Approved-event edit consequences appear beside submission. No persistent drafts.
- Add to Calendar appears for registered upcoming/ongoing approved events on details and Profile Upcoming/Overview. Real and demo use the same local ICS generator. UTC DTSTART/DTEND preserve the actual instants across timezones/DST. Text escapes backslashes, commas, semicolons and newlines, with CRLF and UTF-8-safe 75-octet folding. Downloads contain no attendee identity or external calendar integration. Demo exports are explicitly marked fictional, tentative and transparent, with a do-not-attend notice and no alarms.

## Verification

Automated tests cover UTC/DST times, stable identifiers, invalid schedules, text injection, Unicode byte folding, demo warnings and explicit duration validation. Existing isolated SQL tests retain authorization/idempotent points checks. Browser checks exercised collapsed mobile controls, actor access, zero-minute acknowledgment gating, simulated 90-minute attendance, calendar-button availability after simulated registration and on Upcoming, and dirty-form tracking/confirmation appearance. No real attendance or registrations were written. Browser automation could not reliably retrieve the native download or dismiss the unsaved confirmation; these limitations are not counted as passing end-to-end tests.

## Limits and manual checks

- Native beforeunload warnings require user interaction and are not reliable when a mobile OS terminates a browser. Browsers control the warning wording: https://developer.mozilla.org/en-US/docs/Web/API/Window/beforeunload_event .
- Same-document browser Back/Forward cancellation is progressively attempted only when the Navigation API exposes a cancelable traversal. It is not guaranteed in all browsers. Programmatic redirects or sign-out are not globally intercepted; there is no router/history monkey-patching. Supported link navigation is protected; opening a new tab is not blocked because it preserves the editing tab.
- Calendar files are snapshots, not subscriptions. Later cancellation/time changes do not update imported calendars automatically. Import into Apple Calendar, Google Calendar or Outlook should be manually checked; no external accounts were used or calendar applications modified during tests.
- A disposable organizer test form may remain open with TEST text if the browser dialog could not be dismissed. It was never submitted. Choose Cancel/Stay if a warning is visible; discard the disposable form when convenient.
