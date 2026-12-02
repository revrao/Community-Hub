"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { organizerMembers, changeOrganizer } from "@/app/admin/actions";
import {
  organizerStatusLabel,
  type OrganizerMember,
  type OrganizerDirectory,
} from "@/lib/organizer-management";

type Props = {
  onChanged?: () => Promise<void>;
  // Injectable for isolated UI tests; backend authorization never relies on these props.
  directory?: typeof organizerMembers;
  change?: typeof changeOrganizer;
};
const empty: OrganizerDirectory = {
  members: [],
  organizer_count: 0,
  pending_count: 0,
  total_matches: 0,
};
export function ManageOrganizers({
  onChanged,
  directory = organizerMembers,
  change = changeOrganizer,
}: Props) {
  const router = useRouter();
  const [data, setData] = useState<OrganizerDirectory>(empty);
  const [search, setSearch] = useState("");
  const [allUsers, setAllUsers] = useState(false);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState<{
    member: OrganizerMember;
    grant: boolean;
  } | null>(null);
  const [revision, setRevision] = useState(0);
  const request = useRef(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      request.current++;
    };
  }, []);
  const reload = useCallback(() => setRevision((value) => value + 1), []);
  useEffect(() => {
    const generation = ++request.current;
    setLoading(true);
    setError("");
    setData((value) => ({ ...value, members: [] }));
    const timer = setTimeout(
      () => {
        void directory(search.trim(), !(allUsers || search.trim()), offset)
          .then((result) => {
            if (generation !== request.current) return;
            if (result.error || !result.data) {
              setError(result.error || "Unable to load organizers.");
              return;
            }
            if (offset > 0 && offset >= result.data.total_matches) {
              setOffset(
                Math.max(
                  0,
                  Math.floor((result.data.total_matches - 1) / 50) * 50,
                ),
              );
              return;
            }
            setData(result.data);
            setLoaded(true);
          })
          .catch(() => {
            if (generation === request.current)
              setError("Unable to load organizers. Please retry.");
          })
          .finally(() => {
            if (generation === request.current) setLoading(false);
          });
      },
      search.trim() ? 300 : 0,
    );
    return () => {
      clearTimeout(timer);
      request.current++;
    };
  }, [search, allUsers, offset, revision, directory]);
  useEffect(() => {
    const onFocus = () => reload();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [reload]);
  useEffect(() => {
    if (pending) {
      dialog.current?.showModal();
      cancel.current?.focus();
    } else if (dialog.current?.open) {
      dialog.current.close();
      trigger.current?.focus();
    }
  }, [pending]);
  function choose(member: OrganizerMember) {
    trigger.current = document.activeElement as HTMLElement | null;
    setMessage("");
    setError("");
    setPending({ member, grant: member.status !== "organizer" });
  }
  async function confirm() {
    if (!pending || busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await change(pending.member.user_id, pending.grant);
      if (!active.current) return;
      if (result.error) {
        setError(result.error);
        return;
      }
      setMessage(
        pending.grant
          ? "Organizer access granted. The member can open the Organizer Portal after refreshing their page."
          : "Organizer access revoked. Existing events and participation records have been preserved.",
      );
      setPending(null);
      setOffset(0);
      reload();
      router.refresh();
      try {
        await onChanged?.();
      } catch {
        if (active.current)
          setError(
            "Access updated, but the other review queues could not refresh. Please reload.",
          );
      }
    } catch {
      if (active.current)
        setError("Unable to update organizer access. Please retry.");
    } finally {
      if (active.current) setBusy(false);
    }
  }
  return (
    <div className="organizer-management">
      <p className="muted about">
        View approved organizers or find a registered member to grant access.
        Admin accounts are protected. Private email addresses are visible only
        to administrators.
      </p>
      <div className="stats" aria-label="Organizer totals">
        <div>
          <b>{loaded ? data.organizer_count : "—"}</b>
          <span>Approved organizers</span>
        </div>
        <div>
          <b>{loaded ? data.pending_count : "—"}</b>
          <span>Pending requests</span>
        </div>
      </div>
      {message && (
        <p className="soft-note" role="status">
          {message}
        </p>
      )}
      {error && !pending && (
        <p className="error-note" role="alert">
          {error}{" "}
          <button className="btn outline" onClick={reload}>
            Retry list
          </button>
        </p>
      )}
      <label className="field-label" htmlFor="organizer-member-search">
        Find users by name or email
      </label>
      <input
        id="organizer-member-search"
        type="search"
        value={search}
        maxLength={100}
        disabled={busy}
        placeholder="Search registered users"
        onChange={(event) => {
          setSearch(event.target.value);
          setOffset(0);
        }}
      />
      <div className="row wrap organizer-list-controls">
        <button
          className="btn outline"
          disabled={busy}
          aria-pressed={!allUsers}
          onClick={() => {
            setAllUsers(false);
            setOffset(0);
          }}
        >
          Approved organizers
        </button>
        <button
          className="btn outline"
          disabled={busy}
          aria-pressed={allUsers}
          onClick={() => {
            setAllUsers(true);
            setOffset(0);
          }}
        >
          All registered users
        </button>
        <button
          className="btn outline"
          disabled={busy || loading}
          onClick={reload}
        >
          Refresh list
        </button>
      </div>
      {search.trim() && (
        <p className="muted small">Searching all registered users.</p>
      )}
      <div aria-busy={loading}>
        {loading ? (
          <p role="status">Loading members…</p>
        ) : !error && !data.members.length ? (
          <p className="empty">
            {search.trim()
              ? "No matching registered users."
              : allUsers
                ? "No registered users found."
                : "No approved organizers yet. Search for a member to grant access."}
          </p>
        ) : (
          data.members.map((member) => (
            <div className="manage-row" key={member.user_id}>
              <div className="organizer-member-details">
                <h3>{member.display_name}</h3>
                <p className="small muted">
                  {member.email || "No email available"}
                </p>
                <span
                  className={
                    member.status === "organizer" ? "tag green" : "tag"
                  }
                >
                  {organizerStatusLabel[member.status]}
                </span>
                {member.status === "organizer" && (
                  <p className="small muted">
                    Approved:{" "}
                    {member.approved_at
                      ? new Date(member.approved_at).toLocaleDateString()
                      : "Date unavailable"}
                  </p>
                )}
              </div>
              {member.status === "admin" ? (
                <span className="muted small">
                  Admin access cannot be changed here
                </span>
              ) : (
                <button
                  className={
                    member.status === "organizer" ? "btn outline" : "btn"
                  }
                  disabled={busy || loading}
                  onClick={() => choose(member)}
                >
                  {member.status === "organizer"
                    ? "Revoke organizer access"
                    : "Grant organizer access"}
                </button>
              )}
            </div>
          ))
        )}
      </div>
      {!loading && !error && data.total_matches > 50 && (
        <div
          className="row wrap organizer-list-controls"
          aria-label="Member pages"
        >
          <button
            className="btn outline"
            disabled={busy || offset === 0}
            onClick={() => setOffset(Math.max(0, offset - 50))}
          >
            Previous
          </button>
          <span className="small muted">
            {offset + 1}–{Math.min(offset + 50, data.total_matches)} of{" "}
            {data.total_matches}
          </span>
          <button
            className="btn outline"
            disabled={busy || offset + 50 >= data.total_matches}
            onClick={() => setOffset(offset + 50)}
          >
            Next
          </button>
        </div>
      )}
      <dialog
        ref={dialog}
        className="organizer-confirm"
        aria-labelledby="organizer-confirm-title"
        aria-describedby="organizer-confirm-description"
        onCancel={(event) => {
          event.preventDefault();
          if (!busy) setPending(null);
        }}
      >
        {pending && (
          <>
            <h2 id="organizer-confirm-title">
              {pending.grant
                ? "Grant organizer access?"
                : "Revoke organizer access?"}
            </h2>
            <p>
              {pending.member.display_name} ·{" "}
              {pending.member.email || "No email available"}
            </p>
            <p id="organizer-confirm-description" className="about">
              {pending.grant
                ? "This member will be able to create events, manage their events and verify attendance. Events still require the existing approval process."
                : "This member will return to regular user status and can no longer create or manage events or verify attendance. Existing events, registrations and history will remain intact. Published events stay published; handle any needed event moderation separately."}
            </p>
            {error && (
              <p className="error-note" role="alert">
                {error}
              </p>
            )}
            <div className="row wrap">
              <button
                ref={cancel}
                className="btn outline"
                disabled={busy}
                onClick={() => setPending(null)}
              >
                Cancel
              </button>
              <button
                className="btn"
                disabled={busy}
                onClick={() => void confirm()}
              >
                {busy
                  ? "Saving…"
                  : pending.grant
                    ? "Confirm grant"
                    : "Confirm revoke"}
              </button>
            </div>
          </>
        )}
      </dialog>
    </div>
  );
}
