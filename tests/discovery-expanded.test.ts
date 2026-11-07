import { test } from "node:test";
import assert from "node:assert/strict";
import { categories } from "../src/lib/categories.ts";
import { eventFromRow, filterEvents, milesBetween } from "../src/lib/data.ts";
import { matchesDate } from "../src/lib/discovery-dates.ts";
const zone = "America/Los_Angeles";
const dateEvent = (start: string, end: string, timezone = zone) => ({
  startsAt: start,
  endsAt: end,
  timezone,
});
test("today/tomorrow respect event timezone rather than UTC or browser timezone", () => {
  const now = new Date("2026-11-01T02:00:00Z"); // Oct 31, 7pm Pacific.
  const late = dateEvent("2026-11-01T04:00:00Z", "2026-11-01T05:00:00Z");
  assert.equal(matchesDate(late, "today", now), true);
  assert.equal(matchesDate(late, "tomorrow", now), false);
  const tomorrow = dateEvent("2026-11-01T18:00:00Z", "2026-11-01T19:00:00Z");
  assert.equal(matchesDate(tomorrow, "tomorrow", now), true);
  assert.equal(
    matchesDate(late, "today", new Date("2026-11-01T02:00:00Z")),
    true,
  );
});
test("date filters include ongoing overlap but exclude ended events and exclusive midnight endpoints", () => {
  const now = new Date("2026-10-31T18:00:00Z");
  const ongoing = dateEvent("2026-10-30T18:00:00Z", "2026-11-02T01:00:00Z");
  assert.equal(matchesDate(ongoing, "today", now), true);
  assert.equal(matchesDate(ongoing, "tomorrow", now), true);
  assert.equal(
    matchesDate(
      dateEvent("2026-10-30T18:00:00Z", now.toISOString()),
      "any",
      now,
    ),
    false,
  );
  const midnight = dateEvent("2026-11-01T05:00:00Z", "2026-11-01T07:00:00Z");
  assert.equal(matchesDate(midnight, "today", now), true);
  assert.equal(matchesDate(midnight, "tomorrow", now), false);
});
test("this weekend includes the current weekend and otherwise the upcoming Saturday/Sunday", () => {
  const saturday = dateEvent("2026-10-31T18:00:00Z", "2026-10-31T19:00:00Z");
  const sunday = dateEvent("2026-11-01T18:00:00Z", "2026-11-01T19:00:00Z");
  const monday = dateEvent("2026-11-02T18:00:00Z", "2026-11-02T19:00:00Z");
  for (const now of [
    new Date("2026-10-30T18:00:00Z"),
    new Date("2026-10-31T08:00:00Z"),
  ]) {
    assert.ok(matchesDate(saturday, "weekend", now));
    assert.ok(matchesDate(sunday, "weekend", now));
    assert.ok(!matchesDate(monday, "weekend", now));
  }
  const sundayNow = new Date("2026-11-01T17:00:00Z");
  assert.ok(matchesDate(sunday, "weekend", sundayNow));
  assert.ok(!matchesDate(saturday, "weekend", sundayNow));
  assert.ok(!matchesDate(sunday, "weekend", new Date("2026-11-02T08:00:00Z")));
});
test("calendar boundaries handle DST, month/year rollover, seven and thirty day windows", () => {
  const now = new Date("2026-10-31T18:00:00Z");
  const nov = dateEvent("2026-11-01T18:00:00Z", "2026-11-01T19:00:00Z");
  assert.ok(matchesDate(nov, "nextmonth", now));
  assert.ok(!matchesDate(nov, "month", now));
  const seventh = dateEvent("2026-11-06T20:00:00Z", "2026-11-06T21:00:00Z");
  const eighth = dateEvent("2026-11-07T20:00:00Z", "2026-11-07T21:00:00Z");
  assert.ok(matchesDate(seventh, "week", now));
  assert.ok(!matchesDate(eighth, "week", now));
  assert.ok(
    matchesDate(
      dateEvent("2026-11-29T20:00:00Z", "2026-11-29T21:00:00Z"),
      "30days",
      now,
    ),
  );
  assert.ok(
    !matchesDate(
      dateEvent("2026-11-30T20:00:00Z", "2026-11-30T21:00:00Z"),
      "30days",
      now,
    ),
  );
  assert.ok(
    matchesDate(
      dateEvent("2027-01-15T20:00:00Z", "2027-01-15T21:00:00Z"),
      "nextmonth",
      new Date("2026-12-31T20:00:00Z"),
    ),
  );
  assert.ok(
    matchesDate(
      dateEvent("2027-03-15T06:00:00Z", "2027-03-15T06:30:00Z"),
      "today",
      new Date("2027-03-14T10:00:00Z"),
    ),
  );
});
const row = {
  id: "test",
  organizer_id: "org",
  title: "Learning locally",
  description: "A hands-on community session",
  starts_at: "2026-11-07T18:00:00Z",
  ends_at: "2026-11-07T20:00:00Z",
  timezone: zone,
  location_name: "Civic park",
  address: "Public park",
  latitude: 34.05,
  longitude: -118.25,
  capacity: 25,
  status: "approved",
};
test("all seven categories map to labels, distinct icons, stable values and shared text search", () => {
  assert.equal(new Set(categories.map((c) => c.icon)).size, 7);
  for (const category of categories) {
    const event = eventFromRow({ ...row, category: category.value });
    assert.equal(event.type, category.type);
    assert.equal(
      filterEvents(
        [event],
        category.label,
        [],
        "any",
        "any",
        null,
        new Date("2026-11-06T18:00:00Z"),
      ).length,
      1,
    );
    assert.equal(event.points, category.type === "volunteer" ? 50 : 10);
  }
});
test("combined category/date/radius/text filters share one result set; deselecting all means all", () => {
  const now = new Date("2026-11-06T18:00:00Z");
  const events = categories.map((c) =>
    eventFromRow({ ...row, id: c.value, category: c.value }),
  );
  assert.equal(
    filterEvents(
      events,
      "community",
      ["volunteer", "education"],
      "week",
      "10",
      row,
      now,
    ).length,
    2,
  );
  assert.equal(filterEvents(events, "", [], "any", "any", null, now).length, 7);
  assert.equal(
    filterEvents(
      events,
      "",
      ["education"],
      "week",
      "10",
      { latitude: 0, longitude: 0 },
      now,
    ).length,
    0,
  );
  assert.equal(
    filterEvents(events, "", ["education"], "week", "10", null, now).length,
    1,
    "pending reference keeps matching results visible",
  );
  assert.equal(
    filterEvents(
      events.map((e) => ({ ...e, status: "pending" as const })),
      "",
      [],
      "any",
      "any",
      null,
      now,
    ).length,
    0,
  );
});
test("Haversine distances cover 1/5/10/25/50 mile thresholds, dateline and identical points", () => {
  assert.equal(milesBetween(row, row), 0);
  assert.ok(
    milesBetween(
      { latitude: 0, longitude: 179.99 },
      { latitude: 0, longitude: -179.99 },
    ) < 2,
  );
  const event = eventFromRow({ ...row, category: "education" });
  for (const miles of [1, 5, 10, 25, 50]) {
    const nearby = { ...event, latitude: row.latitude + (miles * 0.9) / 69.1 };
    const far = { ...event, latitude: row.latitude + (miles * 1.1) / 69.1 };
    const result = filterEvents(
      [nearby, far],
      "",
      [],
      "any",
      String(miles),
      row,
      new Date("2026-11-06T18:00:00Z"),
    );
    assert.equal(result.length, 1);
    assert.ok(result[0].distance! <= miles);
  }
});

test("native location is one-shot and permission denial preserves a graceful manual alternative", async () => {
  const { locateOnce } = await import("../src/lib/browser-location.ts");
  let calls = 0;
  let failure = "";
  let selected: { latitude: number; longitude: number } | null = null;
  const fake: Pick<Geolocation, "getCurrentPosition"> = {
    getCurrentPosition(success, error, options) {
      calls++;
      assert.equal(options?.enableHighAccuracy, false);
      assert.equal(options?.maximumAge, 60000);
      error?.({
        code: 1,
        message: "denied",
        PERMISSION_DENIED: 1,
        POSITION_UNAVAILABLE: 2,
        TIMEOUT: 3,
      });
    },
  };
  assert.equal(calls, 0);
  locateOnce(
    fake,
    (p) => {
      selected = p;
    },
    (m) => {
      failure = m;
    },
  );
  assert.equal(calls, 1);
  assert.equal(selected, null);
  assert.match(failure, /permission was denied/);
  locateOnce(
    undefined,
    () => assert.fail("No position expected"),
    (m) => {
      failure = m;
    },
  );
  assert.match(failure, /unavailable/);
  locateOnce(
    {
      getCurrentPosition(success) {
        success({
          coords: { latitude: 34, longitude: -118 },
        } as GeolocationPosition);
      },
    },
    (p) => {
      selected = p;
    },
    () => assert.fail("Expected a position"),
  );
  assert.deepEqual(selected, { latitude: 34, longitude: -118 });
});
