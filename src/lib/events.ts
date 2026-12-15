import "server-only";
import { serverClient } from "./supabase/server";
import { coverBase } from "./event-covers";
import { eventFromRow, type Event } from "./data";
import { databaseMessage } from "./auth";
import { eventFromPreview, type EventPreviewRow } from "./event-previews";
async function addEventCovers(events: Event[], db: Awaited<ReturnType<typeof serverClient>>) {
  if (!events.length || !process.env.SUPABASE_EVENT_COVER_SERVICE_KEY) return events;
  const result = await db.rpc("event_cover_versions", { p_event_ids: events.map(event => event.id) });
  if (result.error) return events;
  const covers = new Map<string, string>((result.data ?? []).map(
    (row: {event_id: string; version: string}) => [row.event_id, row.version],
  ));
  return events.map(event => {
    const version = covers.get(event.id);
    const cover = version ? coverBase(event.id, version) : null;
    return cover ? { ...event, cover } : event;
  });
}
export async function getEvents(date = "any", { includeCovers = true } = {}) {
  try {
    const db = await serverClient();
    const { data: { user }, error: authError } = await db.auth.getUser();
    const discovery = await db.rpc("discover_events", { p_date: date, p_query: "" });
    if (!discovery.error) {
      const events: Event[] = (discovery.data ?? []).map(
        user && !authError ? eventFromRow : (row: EventPreviewRow) => eventFromPreview(row),
      );
      return { events: includeCovers ? await addEventCovers(events, db) : events, error: "" };
    }
    // Additive migration can be installed after the application. Only an absent
    // function allows compatibility fallback; permission/errors must fail closed.
    if (!["PGRST202", "42883"].includes(discovery.error.code)) {
      return { events: [], error: databaseMessage(discovery.error.message) };
    }
    const query = user && !authError
      ? db.from("event_list").select("*").eq("status", "approved").gt("ends_at", new Date().toISOString())
      : db.from("event_previews").select("id,title,category,starts_at,ends_at,timezone,latitude,longitude");
    const { data, error } = await query.order("starts_at");
    return {
      events: error ? [] : (data ?? []).map(user && !authError
        ? eventFromRow
        : row => eventFromPreview(row as EventPreviewRow)),
      error: error ? databaseMessage(error.message) : "",
    };
  } catch {
    return {
      events: [],
      error: "Unable to connect to the event database. Please try again.",
    };
  }
}
export async function getEvent(id: string, db: Awaited<ReturnType<typeof serverClient>>) {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  )
    return { event: null, error: "" };
  try {
    const { data, error } = await db
      .from("event_list")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    return {
      event: data ? (await addEventCovers([eventFromRow(data)], db))[0] : null,
      error: error ? databaseMessage(error.message) : "",
    };
  } catch {
    return {
      event: null,
      error: "Unable to connect to the event database. Please try again.",
    };
  }
}
