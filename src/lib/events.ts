import "server-only";
import { serverClient } from "./supabase/server";
import { eventFromRow } from "./data";
import { databaseMessage } from "./auth";
import { eventFromPreview, type EventPreviewRow } from "./event-previews";
export async function getEvents(date = "any") {
  try {
    const db = await serverClient();
    const { data: { user }, error: authError } = await db.auth.getUser();
    const discovery = await db.rpc("discover_events", { p_date: date, p_query: "" });
    if (!discovery.error) {
      return {
        events: (discovery.data ?? []).map(user && !authError ? eventFromRow : (row: EventPreviewRow) => eventFromPreview(row)),
        error: "",
      };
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
      event: data ? eventFromRow(data) : null,
      error: error ? databaseMessage(error.message) : "",
    };
  } catch {
    return {
      event: null,
      error: "Unable to connect to the event database. Please try again.",
    };
  }
}
