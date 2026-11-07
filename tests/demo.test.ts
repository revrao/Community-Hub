import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import {
  createDemoState,
  demoPeople,
  demoOrganizer,
  demoReduce,
  demoStats,
  demoLeaders,
  demoSpots,
  restoreDemo,
} from "../src/lib/demo/model.ts";
import { filterEvents } from "../src/lib/data.ts";
const anchor = new Date("2026-10-28T12:00:00Z");
test("demo fixture has 29 future LA events, nine fictional people and linked historical participation", () => {
  const state = createDemoState(anchor);
  assert.equal(
    state.events.filter((e) => Date.parse(e.startsAt) > +anchor).length,
    29,
  );
  assert.equal(demoPeople.length, 9);
  for (const e of state.events) {
    assert.match(e.id, /^demo-/);
    assert.ok(e.capacity >= 16);
    assert.ok(
      e.latitude > 33 &&
        e.latitude < 35 &&
        e.longitude > -119 &&
        e.longitude < -118,
    );
    assert.equal(e.points, e.type === "volunteer" ? 50 : 10);
    assert.ok(e.image.startsWith("/images/categories/") || e.image.startsWith("/reference/"));
  }
  for (const a of state.attendance) {
    assert.ok(
      state.registrations.some(
        (r) =>
          r.eventId === a.eventId &&
          r.userId === a.userId &&
          r.status === "registered",
      ),
    );
    assert.equal(
      state.transactions.filter((t) => t.attendanceId === a.id).length,
      1,
    );
  }
  assert.equal(
    filterEvents(
      state.events,
      "",
      ["volunteer", "event"],
      "any",
      "any",
      null,
      anchor,
    ).length,
    14,
  );
  assert.ok(
    filterEvents(
      state.events,
      "food",
      ["volunteer"],
      "any",
      "any",
      null,
      anchor,
    ).length > 0,
  );
  assert.ok(
    filterEvents(state.events, "", ["event"], "any", "any", null, anchor).every(
      (e) => e.type === "event",
    ),
  );
  assert.equal(
    filterEvents(
      state.events,
      "nothing-matches",
      ["event"],
      "any",
      "any",
      null,
      anchor,
    ).length,
    0,
  );
  assert.ok(
    filterEvents(
      state.events,
      "",
      ["volunteer", "event"],
      "week",
      "1",
      { latitude: 34.0739, longitude: -118.2608 },
      anchor,
    ).length > 0,
  );
});
test("demo registration, cancellation, saved data and re-registration stay consistent and award no points", () => {
  let s = createDemoState(anchor);
  const eventId = "demo-event-1";
  const userId = s.participantId;
  const points = demoStats(s, userId);
  const spots = demoSpots(s, eventId);
  s = demoReduce(s, { type: "save", eventId });
  s = demoReduce(s, { type: "register", eventId });
  s = demoReduce(s, { type: "register", eventId });
  assert.equal(demoSpots(s, eventId), spots - 1);
  s = demoReduce(s, { type: "cancel", eventId });
  assert.equal(demoSpots(s, eventId), spots);
  assert.equal(s.saved.length, 1);
  s = demoReduce(s, { type: "register", eventId });
  assert.equal(demoSpots(s, eventId), spots - 1);
  assert.deepEqual(demoStats(s, userId), points);
  s = demoReduce(s, { type: "save", eventId });
  assert.equal(s.saved.length, 0);
  const full = {
    ...s,
    events: s.events.map((e) => (e.id === eventId ? { ...e, capacity: 6 } : e)),
  };
  const other = demoReduce(full, { type: "participant", userId: "demo-avery" });
  assert.throws(() => demoReduce(other, { type: "register", eventId }), /full/);
  assert.throws(
    () => demoReduce(s, { type: "register", eventId: "real-database-uuid" }),
    /not found/,
  );
});
test("demo attendance enforces role, time, registration, duration and idempotent points; rankings derive from records", () => {
  let s = createDemoState(anchor);
  const eventId = "demo-event-1",
    userId = s.participantId;
  const before = demoStats(s, userId);
  const rankBefore = demoLeaders(s).findIndex((p) => p.id === userId);
  s = demoReduce(s, { type: "register", eventId });
  assert.throws(
    () => demoReduce(s, { type: "verify", eventId, userId, minutes: 120 }),
    /organizer/,
  );
  s = demoReduce(s, { type: "perspective", perspective: "organizer" });
  assert.throws(
    () => demoReduce(s, { type: "verify", eventId, userId, minutes: 120 }),
    /ends/,
  );
  assert.throws(
    () => demoReduce(s, { type: "register", eventId }),
    /participant/,
  );
  s = demoReduce(s, { type: "advance", eventId });
  assert.throws(
    () =>
      demoReduce(s, {
        type: "verify",
        eventId,
        userId: demoOrganizer,
        minutes: 120,
      }),
    /organizer/,
  );
  assert.throws(
    () =>
      demoReduce(s, {
        type: "verify",
        eventId,
        userId: "demo-avery",
        minutes: 120,
      }),
    /registered/,
  );
  assert.throws(
    () => demoReduce(s, { type: "verify", eventId, userId, minutes: 121 }),
    /duration/,
  );
  s = demoReduce(s, { type: "verify", eventId, userId, minutes: 120 });
  assert.deepEqual(demoStats(s, userId), {
    points: before.points + 50,
    events: before.events + 1,
    hours: before.hours + 2,
  });
  assert.ok(demoLeaders(s).findIndex((p) => p.id === userId) < rankBefore);
  assert.deepEqual(
    demoReduce(s, { type: "verify", eventId, userId, minutes: 120 }),
    s,
  );
  s = demoReduce(s, { type: "perspective", perspective: "participant" });
  assert.throws(() => demoReduce(s, { type: "register", eventId }), /closed/);
  assert.throws(() => demoReduce(s, { type: "cancel", eventId }), /closed/);
  assert.deepEqual(createDemoState(anchor), createDemoState(anchor));
});
test("demo session replays actions and reset restores registrations, attendance, scores, clock and actor", () => {
  const initial = createDemoState(anchor);
  const actions = [
    { type: "register", eventId: "demo-event-1" },
    { type: "perspective", perspective: "organizer" },
    { type: "advance", eventId: "demo-event-1" },
    {
      type: "verify",
      eventId: "demo-event-1",
      userId: "demo-maya",
      minutes: 120,
    },
  ] as const;
  const expected = actions.reduce((s, a) => demoReduce(s, a), initial);
  assert.deepEqual(
    restoreDemo(
      JSON.stringify({ version: 1, anchor: anchor.toISOString(), actions }),
      anchor,
    ),
    expected,
  );
  assert.deepEqual(restoreDemo(null, anchor), initial);
  assert.deepEqual(restoreDemo("corrupt", anchor), initial);
  assert.deepEqual(
    restoreDemo(
      JSON.stringify({
        version: 1,
        anchor: anchor.toISOString(),
        actions: [{ type: "register", eventId: "production-id" }],
      }),
      anchor,
    ),
    initial,
  );
});
test("demo dependency graph contains no production write clients or endpoints", async () => {
  const visited = new Set<string>();
  async function inspect(file: string) {
    if (visited.has(file)) return;
    visited.add(file);
    const source = await readFile(file, "utf8");
    assert.doesNotMatch(
      source,
      /supabase|browserClient|serverClient|\bfetch\s*\(|\.rpc\s*\(|use server|\/api\/|\/auth\//i,
      `${file} must stay a pure demo/presentation module`,
    );
    for (const match of source.matchAll(
      /(?:from\s*|import\s*)["']([^"']+)["']/g,
    )) {
      const name = match[1];
      if (!name.startsWith(".") && !name.startsWith("@/")) continue;
      const { resolve, dirname } = await import("node:path");
      const base = name.startsWith("@/")
        ? resolve("src", name.slice(2))
        : resolve(dirname(file), name);
      let found = false;
      for (const suffix of ["", ".ts", ".tsx"]) {
        try {
          await readFile(base + suffix);
          await inspect(base + suffix);
          found = true;
          break;
        } catch (e) {
          if (
            (e as NodeJS.ErrnoException).code !== "ENOENT" &&
            (e as NodeJS.ErrnoException).code !== "EISDIR"
          )
            throw e;
        }
      }
      assert.ok(found, `Unable to inspect ${name}`);
    }
  }
  await inspect("src/components/demo/app.tsx");
  await inspect("src/components/demo/provider.tsx");
  const page = await readFile("src/app/demo/[[...screen]]/page.tsx", "utf8");
  const ts = await import("typescript");
  function hasAdminGate(source: string) {
    const tree = ts.createSourceFile(
      "page.tsx",
      source,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    let found = false;
    const visit = (node: import("typescript").Node) => {
      if (
        ts.isCallExpression(node) &&
        node.expression.getText(tree) === "roleAccess" &&
        node.arguments[1]?.kind === ts.SyntaxKind.TrueKeyword
      )
        found = true;
      ts.forEachChild(node, visit);
    };
    visit(tree);
    return found;
  }
  assert.ok(
    hasAdminGate(page),
    "Each demo page must check the existing admin role",
  );
  assert.ok(
    hasAdminGate(await readFile("src/app/demo/layout.tsx", "utf8")),
    "The demo layout must also enforce admin access",
  );
  for (const entry of await readdir("src/app/demo", { recursive: true }))
    assert.ok(
      !entry.endsWith("route.ts") && !entry.endsWith("actions.ts"),
      "No server demo mutation handlers",
    );
  assert.match(
    await readFile("src/components/shell.tsx", "utf8"),
    /path === "\/demo"[\s\S]*return[\s\S]*SessionProvider/,
  );
});

test("community-event demo verification awards ten points and zero volunteer minutes", () => {
  let state = createDemoState(anchor);
  const eventId = "demo-event-9";
  const userId = state.participantId;
  const before = demoStats(state, userId);
  state = demoReduce(state, { type: "register", eventId });
  state = demoReduce(state, { type: "perspective", perspective: "organizer" });
  state = demoReduce(state, { type: "advance", eventId });
  state = demoReduce(state, { type: "verify", eventId, userId, minutes: 180 });
  assert.deepEqual(demoStats(state, userId), {
    points: before.points + 10,
    events: before.events + 1,
    hours: before.hours,
  });
  assert.equal(
    state.attendance.find((a) => a.eventId === eventId && a.userId === userId)
      ?.minutes,
    0,
  );
});

test("every demo category has at least three upcoming events with shared colors and working combined filters", async () => {
  const { categories } = await import("../src/lib/categories.ts");
  const state = createDemoState(anchor);
  const upcoming = filterEvents(state.events, "", [], "any", "any", null, anchor);
  assert.equal(upcoming.length, 29);
  assert.equal(new Set(categories.map(c => c.color)).size, 7);
  for (const category of categories) {
    const events = filterEvents(state.events, "", [category.type], "any", "any", null, anchor);
    assert.ok(events.length >= 3, category.label);
    for (const event of events) {
      assert.ok(Date.parse(event.startsAt) > +anchor);
      assert.ok(event.description.length > 40);
      assert.ok(event.address && event.place && event.date);
      assert.equal(filterEvents(state.events, event.title, [], "any", "any", null, anchor)[0]?.id, event.id);
    }
    const local = filterEvents(state.events, "", [category.type], "30days", "50", { latitude: 34.0739, longitude: -118.2608 }, anchor);
    assert.ok(local.length > 0, `${category.label} has a nearby event in the next 30 days`);
    assert.ok(local.every(e => e.type === category.type && e.distance! <= 50));
  }
});

test("old demo sessions renew future dates while same-day sessions keep simulated actions", () => {
  const raw = JSON.stringify({ version: 1, anchor: anchor.toISOString(), actions: [] });
  const later = new Date("2027-03-15T23:00:00Z");
  const refreshed = restoreDemo(raw, later);
  assert.equal(refreshed.anchor, later.toISOString());
  assert.equal(refreshed.events.filter(e => Date.parse(e.startsAt) > +later).length, 29);
});

test("mode-aware profile links keep demo navigation isolated and switch back without signing out", async () => {
  const { accountLinks } = await import("../src/lib/profile-navigation.ts");
  assert.ok(accountLinks("admin").some(l => l.label === "Demo Mode" && l.href === "/demo"));
  const demo = accountLinks("admin", true);
  assert.ok(demo.some(l => l.label === "Exit Demo Mode" && l.href === "/"));
  assert.ok(demo.filter(l => l.label !== "Exit Demo Mode").every(l => l.href.startsWith("/demo/")));
  const source = await readFile("src/components/demo/app.tsx", "utf8");
  assert.match(source, /accountLinks\("admin", true\)/);
  assert.match(source, /Exit Demo Mode/);
  assert.doesNotMatch(source, /signOut|document\.cookie/);
});
