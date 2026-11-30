"use client";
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
export function Organizer() {
  const { user,role } = useSession();
  const isAdmin=role==='admin';
  const [external,setExternal]=useState(false);
  const [mode,setMode]=useState<'communityhub'|'view_only'>('communityhub');
  const [events, setEvents] = useState<EventRow[]>([]);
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
  const confirmDiscard = useUnsavedChanges(dirty);
  const fingerprint = () => JSON.stringify({fields: formRef.current ? Array.from(new FormData(formRef.current).entries()).filter(([name]) => !name.startsWith("fallback-")).sort(([a],[b]) => a.localeCompare(b)) : [], location});
  useEffect(() => { baseline.current = fingerprint(); setDirty(false); }, [editing]);
  useEffect(() => { if (editing !== undefined) setDirty(fingerprint() !== baseline.current); }, [location,external,mode]);
  const load = useCallback(async () => {
    if (!user) return;
    try {
      let query=browserClient().from('events').select('*');
      query = isAdmin
        ? query.or(`organizer_id.eq.${user.id},external_organizer.not.is.null`)
        : query.eq("organizer_id", user.id).is("external_organizer", null);
      const result=await query.order('starts_at',{ascending:false});
      if (result.error) setError(databaseMessage(result.error.message));
      else setEvents(result.data ?? []);
    } catch {
      setError("Unable to load your events.");
    } finally {
      setLoading(false);
    }
  }, [user,isAdmin]);
  useEffect(() => {
    void load();
  }, [load]);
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
  return (
    <div className="page">
      <div className="row between heading-row">
        <div>
          <h1>Organizer Portal</h1>
          <p className="muted about">
            Create opportunities and manage participation.
          </p>
        </div>
        <button className="btn" onClick={() => startEdit(null)}>
          Create Event
        </button>
      </div>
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
            const f = new FormData(e.currentTarget);

            const start = new Date(String(f.get("start"))),
              end = new Date(String(f.get("end")));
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
            const rawWebsite = String(f.get("external_website") ?? "").trim();
            const website = safeEventWebsite(rawWebsite);
            if (rawWebsite && !website) {
              setError("Enter a public HTTPS event website without login credentials.");
              return;
            }
            const ok = await action(
              () =>
                browserClient().rpc("save_event_with_location", {
                  p_event_id: editing?.id ?? null,
                  p_title: String(f.get("title")),
                  p_description: String(f.get("description")),
                  p_category: String(f.get("category")),
                  p_starts_at: new Date(String(f.get("start"))).toISOString(),
                  p_ends_at: new Date(String(f.get("end"))).toISOString(),
                  p_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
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
                }),
              "Event submitted for administrator approval. It will be public after approval.",
            );
            if (ok) { setDirty(false); setEditing(undefined); }
          }}
        >
          <h2>{editing ? "Edit Event" : "Create a New Event"}</h2>
          {isAdmin&&<label className="listing-checkbox small"><input type="checkbox" name="external_listing" checked={external} disabled={Boolean(editing?.external_organizer)} onChange={e=>{setExternal(e.target.checked);setMode(e.target.checked?'view_only':'communityhub');setDirty(true);}}/> List on behalf of an external organizer</label>}
          {isAdmin&&external&&<fieldset className="external-organizer-fields stack"><legend>External organizer · public information</legend>
            <label>Organizer name<input name="external_organizer" required maxLength={160} defaultValue={editing?.external_organizer??''}/></label>
            <label>Organization name<input name="external_organization" required maxLength={160} defaultValue={editing?.external_organization??''}/></label>
            <label>Public contact (optional)<input name="external_contact" maxLength={500} defaultValue={editing?.external_contact??''}/></label>
            <p className="small muted">Only enter contact details the organizer has agreed to publish. Your account remains the listing creator, not the event host.</p>
            <label className="listing-checkbox small"><input type="checkbox" name="permission" required/> The organizer has granted permission to publish this listing and these public details.</label>
          </fieldset>}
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
          <div className="two-inputs">
            <div>
              <label className="field-label" htmlFor="start">
                Start
              </label>
              <input
                id="start"
                name="start"
                type="datetime-local"
                required
                defaultValue={
                  editing ? localDate(editing.starts_at) : undefined
                }
              />
            </div>
            <div>
              <label className="field-label" htmlFor="end">
                End
              </label>
              <input
                id="end"
                name="end"
                type="datetime-local"
                required
                defaultValue={editing ? localDate(editing.ends_at) : undefined}
              />
            </div>
          </div>
          <p className="small muted">
            Times use your device timezone:{" "}
            {Intl.DateTimeFormat().resolvedOptions().timeZone}.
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
          {dirty && <p className="small muted" role="status">Unsaved changes</p>}
          {editing?.status === "approved" && <p className="soft-note">Submitting these changes sends this approved event back for administrator approval. It will be hidden from public discovery until approved again; existing registrations are retained.</p>}
          <div className="row wrap">
            <button
              type="button"
              className="btn ghost"
              onClick={() => { if (confirmDiscard()) { setDirty(false); setEditing(undefined); } }}
            >
              Cancel
            </button>
            <button className="btn" disabled={busy}>
              {busy ? "Submitting…" : "Submit for Approval"}
            </button>
          </div>
          <p className="small muted about">
            Editing an approved event sends it back for review. Current
            registrations are retained.
          </p>
        </form>
      )}
      <section className="card card-pad">
        <h2>My Events</h2>
        {loading ? (
          <p className="empty" role="status">
            Loading events…
          </p>
        ) : !events.length ? (
          <p className="empty">No events yet. Create your first opportunity.</p>
        ) : (
          events.filter(event => isAdmin || !event.external_organizer).map((event) => (
            <div className="manage-row" key={event.id}>
              <div className="grow">
                <h3>{event.title}</h3>
                <p className="small muted">
                  {new Date(event.starts_at).toLocaleString()} ·{" "}
                  {event.location_name}
                </p>
                <span
                  className={`tag ${event.status === "approved" ? "" : "purple"}`}
                >
                  {event.status}
                </span>
              </div>
              <div className="row wrap">
                {isAdmin&&event.external_organizer&&event.status!=='cancelled'&&<button className="btn ghost" disabled={busy} onClick={()=>{if(window.confirm('Remove this external listing from public discovery? Its records will be retained.'))void action(()=>browserClient().rpc('withdraw_external_event',{p_event_id:event.id}),'External listing removed from public discovery.');}}>Remove Listing</button>}
                <Link className="btn ghost" href={`/events/${event.id}`}>
                  View
                </Link>
                {event.registration_mode!=="view_only"&&<button
                  className="btn outline"
                  onClick={() => void loadAttendees(event)}
                >
                  Participants
                </button>}
                {event.status !== "cancelled" &&
                  new Date(event.starts_at) > new Date() && (
                    <button
                      className="btn outline"
                      onClick={() => startEdit(event)}
                    >
                      Edit
                    </button>
                  )}
                {event.status !== "cancelled" &&
                  new Date(event.ends_at) > new Date() && (
                    <button
                      className="btn ghost"
                      disabled={busy}
                      onClick={() => {
                        if (
                          window.confirm(
                            "Cancel this event? Participants will see it as cancelled.",
                          )
                        )
                          void action(
                            () =>
                              browserClient().rpc("cancel_event", {
                                p_event_id: event.id,
                              }),
                            "Event cancelled.",
                          );
                      }}
                    >
                      Cancel Event
                    </button>
                  )}
              </div>
            </div>
          ))
        )}
      </section>
      {selected && (
        <section className="card card-pad participants">
          <div className="row between">
            <h2>Participants · {selected.title}</h2>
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
