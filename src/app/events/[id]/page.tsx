import { notFound, redirect } from "next/navigation";
import { getEvent } from "@/lib/events";
import { serverClient } from "@/lib/supabase/server";
import { eventLoginHref, isEventId } from "@/lib/auth";
import { EventDetail } from "@/components/event-detail";
export const dynamic = "force-dynamic";
export async function generateMetadata() {
  return { title: "Event Details" };
}
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!isEventId(id)) notFound();
  const db = await serverClient();
  const { data: { user }, error: authError } = await db.auth.getUser();
  if (authError || !user) redirect(eventLoginHref(id));
  const { event, error } = await getEvent(id, db);
  if (error)
    return (
      <div className="page">
        <h1>Event unavailable</h1>
        <p className="error-note" role="alert">
          {error}
        </p>
      </div>
    );
  if (!event) notFound();
  return <EventDetail key={event.id} event={event} />;
}
