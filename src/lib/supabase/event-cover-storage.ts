import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseConfig } from "./config";

export function eventCoverStorage() {
  const key = process.env.SUPABASE_EVENT_COVER_SERVICE_KEY;
  if (!key) throw new Error("Event cover storage is not configured.");
  return createClient(supabaseConfig().url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
