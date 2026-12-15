import { coverBase, coverBucket, coverThumbnailSizes, coverVariants } from "@/lib/event-covers";
import { resizeLegacyCoverThumbnail } from "@/lib/event-cover-image";
import { eventCoverStorage } from "@/lib/supabase/event-cover-storage";
import { serverClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
const miss = () => new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });

export async function GET(request: Request, context: {
  params: Promise<{ id: string; version: string; variant: string }>;
}) {
  const { id, version, variant } = await context.params;
  if (!coverBase(id, version) || !coverVariants.some(value => value === variant)) return miss();
  const preview = new URL(request.url).searchParams.get("review") === "1";
  try {
    const db = await serverClient();
    const result = await db.rpc("event_cover_access", { p_event_id: id, p_version: version, p_review: preview });
    if (result.error || !result.data) return miss();
    const cacheable = !preview && result.data === "public";
    const etag = `"${version}-${variant}"`;
    const headers = new Headers({
      "Content-Type": "image/webp",
      "Cache-Control": cacheable ? "private, no-cache" : "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Vary": "Cookie",
    });
    if (cacheable) {
      headers.set("ETag", etag);
      if (request.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers });
    }
    const bucket = eventCoverStorage().storage.from(coverBucket);
    const stored = await bucket.download(`${version}/${variant}.webp`);
    if (!stored.error) return new Response(stored.data, { headers });

    // Earlier uploads already have an uncropped detail variant. Resize it only
    // after checking access, without rewriting stored images or database rows.
    const legacySize = coverThumbnailSizes[variant as keyof typeof coverThumbnailSizes];
    if (typeof legacySize !== "number") return miss();
    const detail = await bucket.download(`${version}/detail.webp`);
    if (detail.error) return miss();
    const resized = await resizeLegacyCoverThumbnail(detail.data, legacySize);
    return new Response(new Uint8Array(resized), { headers });
  } catch {
    return miss();
  }
}
