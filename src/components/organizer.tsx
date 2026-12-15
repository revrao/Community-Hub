"use client";
import { managedEvents as loadManagedEvents } from "@/app/organizer/actions";
import { horizonReminder } from "@/lib/series-horizon";
import { scheduleDayOffset, scheduleEndDate } from "@/lib/recurrence-ui";
import { RecurrenceControls, defaultRecurrence, type RecurrenceRule } from "./recurrence-controls";
import { parseCoverProvenance } from "@/lib/event-covers";
import { EventCoverEditor, saveCover, type CoverChange } from "./event-cover-editor";
import { Icon } from "./ui";
import { AttendanceVerification } from "./attendance-verification";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes";
import { categories, categoryForValue } from "@/lib/categories";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSession } from "./session-provider";
import { browserClient } from "@/lib/supabase/browser";
import { type EventRow } from "@/lib/data";
import { databaseMessage } from "@/lib/auth";
import { EventLocationPicker } from "./event-location-picker";
import { validLocation, type EventLocation } from "@/lib/event-location";
import { safeEventWebsite } from "@/lib/event-actions";
type Registrant = {
  registration_id: string;
  user_id: string;
  display_name: string;
  status: string;
};
const localDate = (value: string) => {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
};
const eventViews = [
  ["upcoming", "Upcoming"],
  ["review", "Pending review"],
  ["past", "Past"],
  ["cancelled", "Cancelled"],
] as const;

type EventView = (typeof eventViews)[number][0];

const statusLabels: Record<EventRow["status"], string> = {
  approved: "Approved",
  pending: "Pending review",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

function organizerDate(event: EventRow) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: event.timezone,
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(event.starts_at));
}

export function Organizer({ administrative = false }: { administrative?: boolean }) {
  const { user,role } = useSession();
  const isAdmin=role==='admin';
  const [external,setExternal]=useState(false);
  const [mode,setMode]=useState<'communityhub'|'view_only'>('communityhub');
  const [view, setView] = useState<EventView>("upcoming");
  const eventList = useRef<HTMLUListElement>(null);
  const editorHeading = useRef<HTMLHeadingElement>(null);
  const participantHeading = useRef<HTMLHeadingElement>(null);
  const [recurrence, setRecurrence] = useState<RecurrenceRule | null>(null);
  const recurrenceBaseline = useRef("");
  const [scheduleStart, setScheduleStart] = useState("");
  const [scheduleEnd, setScheduleEnd] = useState("");
  const [daysLater, setDaysLater] = useState("0");
  const [editScope, setEditScope] = useState("one");
  const [expandedSeries, setExpandedSeries] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<EventRow | null>(null);
  const [cancelScope, setCancelScope] = useState("one");
  const cancelDialog = useRef<HTMLDialogElement>(null);
  const cancelTrigger = useRef<HTMLElement | null>(null);
  const cancelling = useRef(false);
  useEffect(() => {
    const dialog = cancelDialog.current;
    if (!cancelTarget || !dialog || dialog.open) return;
    dialog.showModal();
    dialog.querySelector<HTMLButtonElement>("[data-keep-events]")?.focus({ preventScroll: true });
  }, [cancelTarget]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [coverChange, setCoverChange] = useState<CoverChange>(null);
  const [coverRetryId, setCoverRetryId] = useState<string | null>(null);
  const savingEvent = useRef(false);
  const [editing, setEditing] = useState<EventRow | null | undefined>(
    undefined,
  );
  const [selected, setSelected] = useState<EventRow | null>(null);
  const [registrants, setRegistrants] = useState<Registrant[]>([]);
  const [verified, setVerified] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [attendeesLoading, setAttendeesLoading] = useState(false);
  const [location, setLocation] = useState<EventLocation | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const baseline = useRef("");
  const [dirty, setDirty] = useState(false);
  const recurrenceChanged = editing?.series_id
    ? recurrence !== null && JSON.stringify(recurrence) !== recurrenceBaseline.current
    : recurrence !== null;
  const confirmDiscard = useUnsavedChanges(dirty || recurrenceChanged || coverChange !== null);
  const fingerprint = () => JSON.stringify({fields: formRef.current ? Array.from(new FormData(formRef.current).entries()).filter(([name]) => !name.startsWith("fallback-")).sort(([a],[b]) => a.localeCompare(b)) : [], location, scheduleStart, scheduleEnd});
  useEffect(() => { baseline.current = fingerprint(); setDirty(false); }, [editing]);
  useEffect(() => { if (editing !== undefined) setDirty(fingerprint() !== baseline.current); }, [location,external,mode,scheduleStart,scheduleEnd]);
  const load = useCallback(async () => {
    if (!user) return;
    try {
      const result = await loadManagedEvents(administrative);
      if (result.error) setError(databaseMessage(result.error));
      else setEvents(result.data ?? []);
    } catch {
      setError("Unable to load your events.");
    } finally {
      setLoading(false);
    }
  }, [user,administrative]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    editorHeading.current?.focus();
  }, [editing]);
  useEffect(() => {
    participantHeading.current?.focus();
  }, [selected]);
  useEffect(() => {
    const dismiss = (event: PointerEvent) => {
      const menu = eventList.current?.querySelector<HTMLDetailsElement>(".organizer-more[open]");
      if (menu && event.target instanceof Node && !menu.contains(event.target)) menu.open = false;
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, []);
  const loadAttendees = async (event: EventRow) => {
    setSelected(event);
    setError("");
    setAttendeesLoading(true);
    setRegistrants([]);
    setVerified([]);
    try {
      const db = browserClient();
      const [r, a] = await Promise.all([
        db.rpc("event_registrants", { p_event_id: event.id }),
        db.from("attendance").select("user_id").eq("event_id", event.id),
      ]);
      if (r.error || a.error) setError((r.error || a.error)!.message);
      else {
        setRegistrants(r.data ?? []);
        setVerified(
          (a.data ?? []).map((row: { user_id: string }) => row.user_id),
        );
      }
    } catch {
      setError("Unable to load participants.");
    } finally {
      setAttendeesLoading(false);
    }
  };
  const action = async (
    call: () => PromiseLike<{ error: { message: string } | null }>,
    success: string,
  ) => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await call();
      if (result.error) {
        setError(result.error.message);
        return false;
      }
      setMessage(success);
      await load();
      return true;
    } catch {
      setError("Unable to connect. Please try again.");
      return false;
    } finally {
      setBusy(false);
    }
  };
  const startEdit = (event: EventRow | null) => {
    if (editing === event) return;
    if (!confirmDiscard()) return;
    setCoverChange(null); setCoverRetryId(null);
    setRecurrence(null); setEditScope("one"); setScheduleStart(event ? localDate(event.starts_at) : "");
    setScheduleEnd(event ? localDate(event.ends_at) : "");
    setDaysLater(event ? String(scheduleDayOffset(localDate(event.starts_at), localDate(event.ends_at))) : "0");
    setExternal(Boolean(event?.external_organizer));
    setMode(event?.registration_mode??'communityhub');
    setEditing(event);
    setSelected(null);
    setError("");
    setMessage("");
    setLocation(
      event
        ? {
            latitude: event.latitude,
            longitude: event.longitude,
            address: event.address,
            zip: event.location_zip,
          }
        : null,
    );
  };
  useEffect(() => {
    if (!editing?.series_id) return;
    let active=true;
    void browserClient().from("event_series").select("rule").eq("id",editing.series_id).single().then(({data,error}: {data: {rule: Partial<RecurrenceRule>} | null; error: unknown})=>{
      if(!active)return;
      if(error){setError("Series schedule could not be loaded.");return;}
      const rule={...defaultRecurrence,...data?.rule};
      recurrenceBaseline.current=JSON.stringify(rule);setRecurrence(rule);
    });
    return ()=>{active=false;};
  },[editing]);
  const now = Date.now();
  const managedEvents = events.filter((event) => administrative
    ? isAdmin && Boolean(event.external_organizer)
    : event.organizer_id === user?.id && (isAdmin || !event.external_organizer));
  const ongoing = managedEvents.filter((event) => event.status !== "cancelled");
  const groups = {
    upcoming: ongoing.filter((event) => Date.parse(event.ends_at) > now).sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at)),
    review: ongoing.filter((event) => event.status === "pending"),
    past: ongoing.filter((event) => Date.parse(event.ends_at) <= now),
    cancelled: managedEvents.filter((event) => event.status === "cancelled"),
  };
  return (
    <div className="page management-page organizer-page">
      <header className="row between heading-row organizer-heading">
        <div>
          <h1>{administrative ? "External listings" : "Organizer Portal"}</h1>
          <p className="muted about">
            Publish opportunities, track approvals, and manage participants.
          </p>
        </div>
        <button className="btn" onClick={() => startEdit(null)}>
          Create Event
        </button>
      </header>
      {error && (
        <p className="error-note" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="soft-note" role="status">
          {message}
        </p>
      )}
      {editing !== undefined && (
        <form
          ref={formRef}
          onChange={() => setDirty(fingerprint() !== baseline.current)}
          key={editing?.id ?? "new"}
          className="card card-pad editor event-editor"
          onSubmit={async (e) => {
            e.preventDefault();
            if (savingEvent.current) return;
            if (coverRetryId) {
              const change = coverChange;
              savingEvent.current = true;
              try {
                const ok = await action(async () => {
                  if (change) await saveCover(coverRetryId, change);
                  return { error: null };
                }, "Event saved.");
                if (ok) { setDirty(false); setRecurrence(null); setCoverChange(null); setCoverRetryId(null); setEditing(undefined); }
              } finally {
                savingEvent.current = false;
              }
              return;
            }
            if (coverChange && coverChange !== "remove" && !parseCoverProvenance(coverChange.provenance)) {
              setError("Complete the cover image’s source and permission before submitting.");
              return;
            }
            const f = new FormData(e.currentTarget);

            const start = new Date(scheduleStart),
              end = new Date(scheduleEnd);
            if (
              !Number.isFinite(start.getTime()) ||
              !Number.isFinite(end.getTime()) ||
              end <= start
            ) {
              setError("Choose an end time after the start time.");
              return;
            }
            if (!validLocation(location) || !location.address.trim()) {
              setError(
                "Enter the public address and confirm its map pin before submitting.",
              );
              return;
            }
            if (recurrence?.frequency === "weekly" && !recurrence.weekdays.includes(start.getDay())) {
              setError("Include the start date’s weekday in the recurrence schedule.");
              return;
            }
            const rawWebsite = String(f.get("external_website") ?? "").trim();
            const website = safeEventWebsite(rawWebsite);
            if (rawWebsite && !website) {
              setError("Enter a public HTTPS event website without login credentials.");
              return;
            }
            const values = {
                  p_event_id: editing?.id ?? null,
                  p_title: String(f.get("title")),
                  p_description: String(f.get("description")),
                  p_category: String(f.get("category")),
                  p_starts_at: new Date(scheduleStart).toISOString(),
                  p_ends_at: new Date(scheduleEnd).toISOString(),
                  p_timezone: editing?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
                  p_location_name: String(f.get("place")).trim() || location.address.slice(0,160),
                  p_address: location.address,
                  p_location_zip: location.zip ?? null,
                  p_latitude: location.latitude,
                  p_longitude: location.longitude,
                  p_capacity: mode==='view_only'?1:Number(f.get("capacity")),
                  p_registration_mode: mode,
                  p_external_organizer: external?String(f.get('external_organizer')):null,
                  p_external_organization: external?String(f.get('external_organization')):null,
                  p_external_website: website,
                  p_external_contact: external?(String(f.get('external_contact')??'').trim()||null):null,
                  p_permission_confirmed: external&&f.get('permission')==='on',
                };
            const call = () => editing?.series_id
              ? browserClient().rpc("manage_event_series", { p_event_id: editing.id, p_scope: editScope, p_cancel: false, p_values: values, p_rule: recurrence && JSON.stringify(recurrence)!==recurrenceBaseline.current ? recurrence : null })
              : recurrence
                ? browserClient().rpc("save_recurring_event", { p_values: { ...values, p_local_start: scheduleStart, p_local_end: scheduleEnd }, p_rule: recurrence })
                : browserClient().rpc("save_event_with_location", values);
            if (editing?.series_id && editScope !== "one" && !window.confirm("Update future occurrences in this scope? Completed events and participation history are preserved. Approval will be required again.")) return;
            savingEvent.current = true;
            try {
              const ok = await action(async () => {
                const saved = await call();
                if (saved.error || !coverChange) return saved;
                const id = editing?.id ?? (typeof saved.data === "string" ? saved.data : null);
                if (!id) return { error: { message: "Event saved, but the cover could not be attached. Open the saved event to add it." } };
                try {
                  await saveCover(id, coverChange);
                } catch (error) {
                  setCoverRetryId(id);
                  return { error: { message: "Event saved. " + (error instanceof Error ? error.message : "Cover upload failed.") } };
                }
                return saved;
              }, "Event submitted for administrator approval. It will be public after approval.");
              if (ok) { setDirty(false); setCoverChange(null); setRecurrence(null); setEditing(undefined); }
            } finally {
              savingEvent.current = false;
            }
          }}
        >
          {coverRetryId ? <>
            <h2>Finish saving the cover</h2>
            <EventCoverEditor id={coverRetryId} series={Boolean(recurrence || editing?.series_id)}
              disabled={busy} change={coverChange} onChange={setCoverChange} />
            <button className="btn" disabled={busy}>{coverChange ? "Retry cover change" : "Done"}</button>
          </> : <>
          <h2 ref={editorHeading} tabIndex={-1}>{editing ? "Edit Event" : "Create a New Event"}</h2>
          <EventCoverEditor id={editing?.id} series={Boolean(recurrence || editing?.series_id)}
            disabled={busy} change={coverChange} onChange={setCoverChange} />
          <fieldset className="external-organizer-fields stack">
            <legend>Schedule</legend>
            {(!editing || editing.series_id) && (
              <RecurrenceControls
                defaultWeekday={!editing}
                start={scheduleStart}
                rule={recurrence}
                onChange={value => {
                  if (editing?.series_id && !value) {
                    setError("Choose a repeating schedule for this series.");
                    return;
                  }
                  if (!recurrence && value && !editing) {
                    setDaysLater("0");
                    setScheduleEnd(scheduleStart.split("T")[0] + "T" + (scheduleEnd.split("T")[1] ?? ""));
                  }
                  setRecurrence(value);
                  setDirty(true);
                }}
                startDate={<label>Start date
                  <input required type="date" value={scheduleStart.split("T")[0]} onChange={e => {
                    const date = e.target.value;
                    setScheduleStart(date + "T" + (scheduleStart.split("T")[1] ?? ""));
                    setScheduleEnd(scheduleEndDate(date, Number(daysLater)) + "T" + (scheduleEnd.split("T")[1] ?? ""));
                  }} />
                </label>}
                times={<>
                  <div className="two-inputs">
                    <label>Start time
                      <input required type="time" value={(scheduleStart.split("T")[1] ?? "")} onChange={e => setScheduleStart(scheduleStart.split("T")[0] + "T" + e.target.value)} />
                    </label>
                    <label>End time
                      <input required type="time" value={(scheduleEnd.split("T")[1] ?? "")} onChange={e => setScheduleEnd(scheduleEnd.split("T")[0] + "T" + e.target.value)} />
                    </label>
                  </div>
                  <label className="listing-checkbox small">
                    <input type="checkbox" checked={daysLater !== "0"} onChange={e => {
                      const days = e.target.checked ? 1 : 0;
                      setDaysLater(String(days));
                      setScheduleEnd(scheduleEndDate(scheduleStart, days) + "T" + (scheduleEnd.split("T")[1] ?? ""));
                    }} />
                    Event continues into the next day or longer
                  </label>
                  {daysLater !== "0" && <label>Days later the event ends
                    <input required type="number" min={1} step={1} value={daysLater} onChange={e => {
                      const days = e.target.value;
                      setDaysLater(days);
                      setScheduleEnd(scheduleEndDate(scheduleStart, Number(days)) + "T" + (scheduleEnd.split("T")[1] ?? ""));
                    }} />
                  </label>}
                </>}
              />
            )}
            {!recurrence && !editing?.series_id && <div className="two-inputs">
              <label>Start date and time<input id="start" required type="datetime-local" value={scheduleStart} onChange={e => setScheduleStart(e.target.value)} /></label>
              <label>End date and time<input id="end" required type="datetime-local" value={scheduleEnd} onChange={e => setScheduleEnd(e.target.value)} /></label>
            </div>}
            <p className="small muted">Times use your device timezone ({Intl.DateTimeFormat().resolvedOptions().timeZone}).</p>
          </fieldset>
          {isAdmin&&<label className="listing-checkbox small"><input type="checkbox" name="external_listing" checked={external} disabled={Boolean(editing?.external_organizer)} onChange={e=>{setExternal(e.target.checked);setMode(e.target.checked?'view_only':'communityhub');setDirty(true);}}/> List on behalf of an external organizer</label>}
          {isAdmin&&external&&<fieldset className="external-organizer-fields stack"><legend>External organizer · public information</legend>
            <label>Organizer name<input name="external_organizer" required maxLength={160} defaultValue={editing?.external_organizer??''}/></label>
            <label>Organization name<input name="external_organization" required maxLength={160} defaultValue={editing?.external_organization??''}/></label>
            <label>Public contact (optional)<input name="external_contact" maxLength={500} defaultValue={editing?.external_contact??''}/></label>
            <p className="small muted">Only enter contact details the organizer has agreed to publish. Your account remains the listing creator, not the event host.</p>
            <label className="listing-checkbox small"><input type="checkbox" name="permission" required/> The organizer has granted permission to publish this listing and these public details.</label>
          </fieldset>}

          {editing?.series_id && <p className="small muted">Changing the recurrence pattern creates a replacement series for the selected scope. Existing future dates are cancelled and retained; historical participation is preserved.</p>}
          {editing?.series_id && <label>Apply changes to<select value={editScope} onChange={e=>setEditScope(e.target.value)}><option value="one">Selected date only</option><option value="following">Selected date onward</option><option value="all">All upcoming dates</option></select></label>}
          <label className="field-label" htmlFor="registration-mode">Registration</label>
          <select id="registration-mode" name="registration_mode" value={mode} onChange={e=>setMode(e.target.value as 'communityhub'|'view_only')}>
            <option value="communityhub">CommunityHub Registration</option><option value="view_only">View Only · no CommunityHub registration</option>
          </select>
          <p className="small muted">View-only listings remain discoverable, but have no CommunityHub attendees, capacity display or participation points. Events with registration history cannot switch to view only.</p>
          {(external||mode==='view_only')&&<label>Event website (optional, HTTPS)<input name="external_website" type="url" pattern="https://.*" maxLength={500} defaultValue={editing?.external_website??''}/></label>}
          <label className="field-label" htmlFor="title">
            Event Title
          </label>
          <input
            id="title"
            name="title"
            required
            maxLength={120}
            defaultValue={editing?.title}
          />
          <label className="field-label" htmlFor="category">
            Category
          </label>
          <select
            id="category"
            name="category"
            defaultValue={editing?.category ?? "volunteering"}
          >
            {categories.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
          <label className="field-label" htmlFor="description">
            Description
          </label>
          <textarea
            id="description"
            aria-describedby="description-help"
            name="description"
            required
            maxLength={10000}
            defaultValue={editing?.description}
          />
          <p id="description-help" className="small muted">
            Help people prepare: include the exact meeting point, what to bring,
            accessibility information, and any age, experience or other participation requirements.
            If accessibility details are not yet confirmed, say so clearly.
          </p>
          {mode!=="view_only"&&<><label className="field-label" htmlFor="capacity">
            Participant limit
          </label>
          <input
            id="capacity"
            name="capacity"
            type="number"
            min={1}
            max={10000}
            required
            defaultValue={editing?.capacity ?? 20}
          /></>}
          <label className="field-label" htmlFor="place">
            Venue name (optional)
          </label>
          <input
            id="place"
            name="place"
            maxLength={160}
            defaultValue={editing?.location_name}
          />
          <EventLocationPicker
            initial={
              editing
                ? {
                    address: editing.address,
                    zip: editing.location_zip,
                    latitude: editing.latitude,
                    longitude: editing.longitude,
                  }
                : null
            }
            onChange={setLocation}
          />
          {(dirty || recurrenceChanged || coverChange !== null) && <p className="small muted" role="status">Unsaved changes</p>}
          {editing?.status === "approved" && <p className="soft-note">Submitting these changes sends this approved event back for administrator approval. It will be hidden from public discovery until approved again; existing registrations are retained.</p>}
          <div className="row wrap">
            <button
              type="button"
              className="btn ghost"
              onClick={() => { if (confirmDiscard()) { setDirty(false); setRecurrence(null); setCoverChange(null); setCoverRetryId(null); setEditing(undefined); } }}
            >
              Cancel
            </button>
            <button className="btn" disabled={busy}>
              {busy ? "Submitting…" : "Submit for Approval"}
            </button>
          </div>
          </>}
        </form>
      )}
      <section className="organizer-events" aria-labelledby="my-events">
        <div className="organizer-list-heading">
          <h2 id="my-events" tabIndex={-1}>{administrative ? "External listings" : "My events"}</h2>
          <div className="organizer-filters" role="group" aria-label="Filter your events">
            {eventViews.map(([key, label]) => (
              <button key={key} type="button" aria-pressed={view === key} onClick={() => setView(key)}>
                {label}{!loading && <span>{groups[key].length}</span>}
              </button>
            ))}
          </div>
        </div>
        {!loading && managedEvents.filter((event,index,rows)=>event.series_id && rows.findIndex(row=>row.series_id===event.series_id)===index).map(event=>{
          const remaining=horizonReminder(event.event_series,managedEvents,new Date(now));
          return remaining===null ? null : <p className="small muted" key={event.series_id} style={{marginBlock:"10px"}}>
            <strong>{event.title}</strong>{" · "}{remaining<0 ? `Generated schedule expired ${Math.abs(remaining)} ${remaining===-1 ? "day" : "days"} ago.` : remaining===0 ? "Generated schedule ends today." : `${remaining} ${remaining===1 ? "day remains" : "days remain"} in the generated schedule.`}{" "}
            <button className="linkbutton" disabled={busy} onClick={()=>void action(()=>browserClient().rpc("extend_event_series",{p_series_id:event.series_id}),"Scheduling horizon extended.")}>Extend schedule</button>
          </p>;
        })}
        {loading ? (
          <p className="empty" role="status">Loading events…</p>
        ) : !groups[view].length ? (
          <p className="empty">{managedEvents.length ? "No events in this view." : "No events yet. Create your first opportunity."}</p>
        ) : (
          <ul className="organizer-event-list" ref={eventList}>
            {groups[view].filter((event,index,rows) => !event.series_id || expandedSeries===event.series_id || rows.findIndex(row=>row.series_id===event.series_id)===index).map((event) => {
              const active = event.status !== "cancelled";
              const canEdit = active && Date.parse(event.starts_at) > now;
              const canCancel = active && Date.parse(event.ends_at) > now;
              const canWithdraw = isAdmin && Boolean(event.external_organizer) && active;
              const hasParticipants = event.registration_mode !== "view_only";
              return (
                <li className="organizer-event" key={event.id}>
                  <div className="organizer-event-info">
                    <h3>{event.title}</h3>
                    {event.series_id && <div><p className="small muted">{event.recurrence_summary} · {events.filter(row=>row.series_id===event.series_id && Date.parse(row.ends_at)>now).length} scheduled upcoming</p><button className="linkbutton" aria-expanded={expandedSeries===event.series_id} onClick={()=>setExpandedSeries(expandedSeries===event.series_id ? null : event.series_id!)}>{expandedSeries===event.series_id ? "Hide event dates" : "Show event dates"}</button></div>}
                    <time dateTime={event.starts_at}>{organizerDate(event)}</time>
                    <p>{event.location_name}{event.location_zip && " · Approximate location"}</p>
                    {(event.external_organizer || !hasParticipants) && (
                      <p className="organizer-event-notes">
                        {[event.external_organizer && "External listing", !hasParticipants && "View only"].filter(Boolean).join(" · ")}
                      </p>
                    )}
                  </div>
                  <span className="organizer-status" data-status={event.status}>{statusLabels[event.status]}</span>
                  <div className="organizer-event-actions">
                    <Link className="btn ghost" prefetch={false} href={`/events/${event.id}`}>View</Link>
                    {canEdit && <button className="btn outline" onClick={() => startEdit(event)}>Edit</button>}
                    {(hasParticipants || canWithdraw || canCancel) && (
                      <details className="organizer-more" name="organizer-event-actions" onKeyDown={(e) => {
                        if (e.key !== "Escape" || !e.currentTarget.open) return;
                        e.currentTarget.open = false;
                        e.currentTarget.querySelector("summary")?.focus();
                        e.preventDefault();
                      }} onClick={(e) => {
                        if (e.target instanceof Element && e.target.closest("button")) {
                          e.currentTarget.open = false;
                          e.currentTarget.querySelector("summary")?.focus();
                        }
                      }}>
                        <summary className="btn ghost" aria-label={`More actions for ${event.title}`}>
                          <Icon name="more" />
                        </summary>
                        <div className="organizer-more-panel">
                          {hasParticipants && <button onClick={() => {
                            if (editing !== undefined && !confirmDiscard()) return;
                            if (editing !== undefined) { setDirty(false); setRecurrence(null); setCoverChange(null); setCoverRetryId(null); setEditing(undefined); }
                            void loadAttendees(event);
                          }}>Participants</button>}
                          {canWithdraw && <button disabled={busy} onClick={() => {
                            if (window.confirm("Remove this external listing from public discovery? Its records will be retained.")) {
                              void action(() => browserClient().rpc("withdraw_external_event", { p_event_id: event.id }), "External listing removed from public discovery.");
                            }
                          }}>Remove Listing</button>}
                          {event.series_id && <button disabled={busy} onClick={()=>void action(()=>browserClient().rpc("extend_event_series",{p_series_id:event.series_id}),"Scheduling horizon extended.")}>Extend scheduling horizon</button>}
                          {canCancel && <button disabled={busy} onClick={e => {
                            if (event.series_id) {
                              cancelTrigger.current = e.currentTarget.closest("details")?.querySelector("summary") ?? null;
                              setError("");
                              setCancelScope("one");
                              setCancelTarget(event);
                              return;
                            }
                            if (window.confirm("Cancel this event? Participants will see it as cancelled.")) {
                              void action(() => browserClient().rpc("cancel_event", { p_event_id: event.id }), "Event cancelled.");
                            }
                          }}>Cancel Event</button>}
                        </div>
                      </details>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      {cancelTarget && (() => {
        const date = new Date(cancelTarget.starts_at).toLocaleDateString("en-US", {
          timeZone: cancelTarget.timezone, dateStyle: "medium",
        });
        const options = [
          { scope: "one", label: `Cancel ${date} only`, summary: "All other scheduled dates remain unchanged." },
          { scope: "following", label: `Cancel from ${date} onward`, summary: "Earlier schedule slots remain unchanged. The series stops repeating from this slot. Rescheduled occurrences follow their original slots." },
          { scope: "all", label: "End recurring event", summary: "Cancel all remaining dates, including any before the selected date, and stop the series from repeating." },
        ];
        return <dialog ref={cancelDialog} className="organizer-confirm event-editor" aria-labelledby="cancel-series-heading"
          onCancel={e => { if (cancelling.current) e.preventDefault(); }}
          onClose={() => {
            setCancelTarget(null);
            const trigger = cancelTrigger.current;
            (trigger?.isConnected ? trigger : document.getElementById("my-events"))?.focus({ preventScroll: true });
          }}>
          <h2 id="cancel-series-heading">Cancel {cancelTarget.title}</h2>
          <p>{date}</p>
          <fieldset disabled={busy}>
            <legend>Choose which dates to cancel</legend>
            {options.map(option => <label className="listing-checkbox" key={option.scope}>
              <input type="radio" name="cancel-scope" checked={cancelScope === option.scope} onChange={() => setCancelScope(option.scope)} />
              {option.label}
            </label>)}
          </fieldset>
          <p className="small muted" aria-live="polite">
            {options.find(option => option.scope === cancelScope)?.summary} Completed events and participation records are kept.
          </p>
          {error && <p role="alert">{error}</p>}
          <div className="row wrap">
            <button data-keep-events className="btn outline" disabled={busy} onClick={() => cancelDialog.current?.close()}>Keep events</button>
            <button className="btn" disabled={busy} onClick={async () => {
              if (cancelling.current || busy) return;
              cancelling.current = true;
              const ok = await action(() => browserClient().rpc("manage_event_series", {
                p_event_id: cancelTarget.id, p_scope: cancelScope, p_cancel: true,
              }), "Cancellation recorded.");
              cancelling.current = false;
              if (ok) cancelDialog.current?.close();
            }}>Confirm cancellation</button>
          </div>
        </dialog>;
      })()}
      {selected && (
        <section className="card card-pad participants">
          <div className="row between">
            <h2 ref={participantHeading} tabIndex={-1}>Participants · {selected.title}</h2>
            <button className="btn ghost" onClick={() => setSelected(null)}>
              Close
            </button>
          </div>
          <p className="small muted about">
            Attendance verification is available after the event ends. Each
            person can earn points only once per event.
          </p>
          {attendeesLoading ? (
            <p role="status">Loading participants…</p>
          ) : !registrants.length ? (
            <p className="empty">No registrations yet.</p>
          ) : (
            registrants.map((r) => (
              <div className="manage-row" key={r.registration_id}>
                <div>
                  <h3>{r.display_name}</h3>
                  <p className="small muted">
                    {r.status}
                    {verified.includes(r.user_id)
                      ? " · Attendance verified"
                      : ""}
                  </p>
                </div>
                {r.status === "registered" && !verified.includes(r.user_id) && (
                  <AttendanceVerification key={`${selected.id}-${r.user_id}`} name={r.display_name}
                    volunteer={selected.category === "volunteering"}
                    maximum={Math.floor((Date.parse(selected.ends_at)-Date.parse(selected.starts_at))/60000)}
                    points={selected.category === "volunteering" ? 50 : 10} busy={busy}
                    disabled={r.user_id === user?.id || selected.status !== "approved" || new Date(selected.ends_at) > new Date()}
                    onConfirm={async minutes => {
                      const ok = await action(() => browserClient().rpc("verify_attendance", {p_event_id:selected.id,p_user_id:r.user_id,p_volunteer_minutes:minutes}), "Attendance verified. Participation points awarded.");
                      if (ok) await loadAttendees(selected);
                      return ok;
                    }} />
                )}
              </div>
            ))
          )}
        </section>
      )}
    </div>
  );
}
