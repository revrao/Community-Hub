import { readPhotoForm } from "@/lib/avatar-image";
import { normalizeEventCover } from "@/lib/event-cover-image";
import { coverBase, coverBucket, maxCoverBytes, parseCoverProvenance } from "@/lib/event-covers";
import { sameOrigin } from "@/lib/request-origin";
import { eventCoverStorage } from "@/lib/supabase/event-cover-storage";
import { serverClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
const reply = (message: string, status: number) =>
  Response.json(message ? { error: message } : { ok: true }, {
    status, headers: { "Cache-Control": "private, no-store" },
  });

async function change(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!sameOrigin(request) || !coverBase(id, id)) return reply("Event cover access denied.", 403);
  try {
    const db = await serverClient();
    const user = (await db.auth.getUser()).data.user;
    if (!user) return reply("Sign in to change the cover.", 401);
    const permission = await db.rpc("can_manage_event_cover", { p_event_id: id });
    if (permission.error || permission.data !== true) return reply("Event cover access denied.", 403);

    const storage = eventCoverStorage();
    let version: string | null = null;
    let source: string | null = null;
    if (request.method === "POST") {
      let variants;
      try {
        const form = await readPhotoForm(request, maxCoverBytes);
        const file = form.get("photo");
        let details: unknown;
        try { details = JSON.parse(String(form.get("source") ?? "")); } catch { details = null; }
        const provenance = parseCoverProvenance(details);
        if (!(file instanceof File) || !provenance || form.get("attestation") !== "yes") {
          return reply("Choose an image, complete its source information, and confirm the image policy.", 400);
        }
        const profile = await db.from("profiles").select("display_name").eq("id", user.id).single();
        if (profile.error || !profile.data) return reply("Unable to verify the submitting organizer. Try again.", 503);
        source = JSON.stringify({ format: 1, ...provenance, submitter: profile.data.display_name, attested: true });
        if (source.length > 1000) return reply("Shorten the image source, credit, or permission details.", 400);
        variants = await normalizeEventCover(new Uint8Array(await file.arrayBuffer()), file.type);
      } catch (error) {
        return reply(error instanceof Error ? error.message : "Unable to process the cover.", 400);
      }
      version = crypto.randomUUID();
      const bucket = storage.storage.from(coverBucket);
      const written: string[] = [];
      for (const [variant, bytes] of Object.entries(variants)) {
        const path = `${version}/${variant}.webp`;
        const result = await bucket.upload(path, bytes, { contentType: "image/webp", upsert: false });
        if (result.error) {
          if (written.length) await bucket.remove(written);
          return reply("Unable to store the cover. Try again.", 503);
        }
        written.push(path);
      }
    }
    const saved = await storage.rpc("save_event_cover", {
      p_event_id: id, p_actor: user.id, p_version: version, p_source_note: source,
    });
    if (saved.error) return reply("Unable to save the cover. Try again.", 503);
    return reply("", 200);
  } catch {
    return reply("Unable to change the cover. Check the event cover configuration and try again.", 503);
  }
}
export const POST = change;
export const DELETE = change;
