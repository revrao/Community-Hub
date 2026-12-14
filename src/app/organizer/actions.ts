"use server";
import { roleAccess } from "@/lib/access";
import { serverClient } from "@/lib/supabase/server";
import type { EventRow } from "@/lib/data";

export async function managedEvents(administrative = false): Promise<{ data: EventRow[]; error: string }> {
  const { allowed, user } = await roleAccess(administrative ? "/admin/events" : "/organizer", administrative);
  if (!allowed) return { data: [], error: "Organizer access required." };
  const db = await serverClient();
  // Personal lists always bind ownership to the server-verified session.
  // Shared external listings belong to the dedicated administrator workspace.
  const fields = "*,event_series(id,status,generated_through,local_start,cancelled_from,rule)";
  const query = administrative
    ? db.from("events").select(fields).not("external_organizer", "is", null)
    : db.from("events").select(fields).eq("organizer_id", user.id);
  let { data, error } = await query.order("starts_at", { ascending: false });
  // Compatibility with databases where the additive recurrence migration is absent.
  if (error && ["PGRST200", "PGRST205", "42P01"].includes(error.code)) {
    const legacy = administrative
      ? db.from("events").select("*").not("external_organizer", "is", null)
      : db.from("events").select("*").eq("organizer_id", user.id);
    const result = await legacy.order("starts_at", { ascending: false });
    data = result.data; error = result.error;
  }
  return { data: data ?? [], error: error?.message ?? "" };
}
