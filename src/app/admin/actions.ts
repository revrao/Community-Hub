"use server";
import { roleAccess } from "@/lib/access";
import { serverClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import type { OrganizerDirectory } from "@/lib/organizer-management";
export async function adminMembers(search: string, adminsOnly: boolean) {
  const { allowed } = await roleAccess("/admin", true);
  if (!allowed) return { data: [], error: "Administrator access required." };
  const db = await serverClient();
  const result = await db.rpc("admin_members", {
    p_search: search.slice(0, 100),
    p_admins_only: adminsOnly,
  });
  return { data: result.data ?? [], error: result.error?.message ?? "" };
}
export async function changeAdministrator(userId: string, grant: boolean) {
  const { allowed } = await roleAccess("/admin", true);
  if (!allowed) return { error: "Administrator access required." };
  const db = await serverClient();
  const { error } = await db.rpc("set_administrator", {
    p_user_id: userId,
    p_grant: grant,
  });
  if (!error) revalidatePath("/", "layout");
  return { error: error?.message ?? "" };
}

export async function organizerMembers(
  search: string,
  organizersOnly: boolean,
  offset = 0,
): Promise<{ data: OrganizerDirectory | null; error: string }> {
  const { allowed } = await roleAccess("/admin", true);
  if (!allowed) return { data: null, error: "Administrator access required." };
  if (
    typeof search !== "string" ||
    search.length > 100 ||
    typeof organizersOnly !== "boolean" ||
    !Number.isSafeInteger(offset) ||
    offset < 0
  )
    return { data: null, error: "Invalid directory query." };
  const db = await serverClient();
  const result = await db.rpc("admin_organizer_members", {
    p_search: search,
    p_organizers_only: organizersOnly,
    p_offset: offset,
  });
  return {
    data: result.data as OrganizerDirectory | null,
    error: result.error?.message ?? "",
  };
}
export async function changeOrganizer(userId: string, grant: boolean) {
  const { allowed } = await roleAccess("/admin", true);
  if (!allowed) return { error: "Administrator access required." };
  if (
    typeof userId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      userId,
    ) ||
    typeof grant !== "boolean"
  )
    return { error: "Choose a member and action." };
  const db = await serverClient();
  const { error } = await db.rpc("set_organizer", {
    p_user_id: userId,
    p_grant: grant,
  });
  if (!error) revalidatePath("/", "layout");
  return { error: error?.message ?? "" };
}
