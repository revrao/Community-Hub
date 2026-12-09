import { test } from "node:test";
import assert from "node:assert/strict";
import { authLoginHref, eventLoginHref, isEventDestination, safeNext } from "../src/lib/auth.ts";
import { filterEvents } from "../src/lib/data.ts";
import { eventFromPreview } from "../src/lib/event-previews.ts";

const id = "10000000-0000-4000-8000-000000000001";

test("event sign-in links preserve a validated event destination through auth retries", () => {
  const path = `/events/${id}`;
  for (const href of [eventLoginHref(id), authLoginHref(path, "oauth"), authLoginHref(path, "confirmation")]) {
    const url = new URL(href, "https://communityhub.example");
    assert.equal(url.pathname, "/login");
    assert.equal(safeNext(url.searchParams.get("next")), path);
    assert.equal(isEventDestination(path), true);
  }
  for (const next of ["//other.example", "/\\other.example", "https://other.example", "/\n/other.example"]) {
    assert.equal(safeNext(next), "/profile");
  }
  assert.equal(isEventDestination("/events/not-a-uuid"), false);
});

test("event preview conversion only uses public fields and supports discovery filters", () => {
  const row = {
    id, title: "Park cleanup", category: "volunteering" as const,
    starts_at: "2030-01-15T18:00:00Z", ends_at: "2030-01-15T20:00:00Z",
    timezone: "UTC", latitude: 37.3, longitude: -121.9,
    description: "private description", address: "private street", location_name: "private venue",
    external_contact: "private contact", external_website: "https://private.example",
  };
  const event = eventFromPreview(row);
  assert.equal(event.requiresSignIn, true);
  assert.equal(event.approximateLocation, true);
  assert.match(event.place, /^Near /);
  assert.doesNotMatch(JSON.stringify(event), /private/);
  assert.equal(filterEvents([event], "cleanup", ["volunteer"], "any", "5",
    {latitude:37.3,longitude:-121.9}, new Date("2030-01-15")).length, 1);
  assert.equal(filterEvents([event], "private", [], "any", "any", null, new Date("2030-01-15")).length, 0);
});
