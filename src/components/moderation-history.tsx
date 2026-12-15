"use client";
import { useEffect, useState } from "react";
import { browserClient } from "@/lib/supabase/browser";
import { describeAudit, isEventAction, isReportAction, type Audit } from "@/lib/moderation-history";
import { Icon } from "./ui";

type Entry = Audit & { eventName?: string; actorName?: string };
const dateLabel = new Intl.DateTimeFormat(undefined, { dateStyle: "long" });
const timeLabel = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });

export function ModerationHistory() {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [error, setError] = useState(false);
  const [filter, setFilter] = useState("");
  const [search, setSearch] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      const db = browserClient();
      const { data, error } = await db.from("moderation_actions").select("*")
        .order("created_at", { ascending: false }).limit(50);
      if (error) throw error;
      if (!active) return;
      const rows: Audit[] = data ?? [];
      if (!rows.length) { setEntries([]); return; }

      const eventIds = [...new Set(rows.filter(row => isEventAction(row.action)).map(row => row.target_id))];
      const reportIds = [...new Set(rows.filter(row => isReportAction(row.action)).map(row => row.target_id))];
      const [admins, events, reports] = await Promise.all([
        db.rpc("admin_members", { p_admins_only: true }),
        eventIds.length ? db.from("events").select("id,title").in("id", eventIds) : null,
        reportIds.length ? db.from("reports").select("id,events(title)").in("id", reportIds) : null,
      ]);
      const names = new Map<string, string>((admins.data ?? []).map(
        (admin: { user_id: string; display_name: string }) => [admin.user_id, admin.display_name],
      ));
      const titles = new Map<string, string>(events?.data?.map(
        (event: { id: string; title: string }) => [event.id, event.title],
      ));
      const reportedTitles = new Map<string, string | undefined>(reports?.data?.map(
        (report: { id: string; events: { title: string } | null }) => [report.id, report.events?.title],
      ));
      if (active) setEntries(rows.map(row => ({
        ...row,
        actorName: names.get(row.actor_id)?.trim(),
        eventName: (isReportAction(row.action) ? reportedTitles : titles).get(row.target_id)?.trim(),
      })));
    }
    void load().catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, []);

  if (error) return <p className="error-note" role="alert">Unable to load moderation history.</p>;
  if (!entries) return <p className="empty" role="status">Loading moderation history…</p>;
  if (!entries.length) return <p className="empty">No moderation actions yet.</p>;

  const groups = new Map<string, { entry: Entry; action: ReturnType<typeof describeAudit> }[]>();
  const types = new Set<string>();
  const query = search.trim().toLowerCase();
  for (const entry of entries) {
    const action = describeAudit(entry);
    types.add(action.type);
    if (filter && action.type !== filter) continue;
    if (![action.label, action.detail, entry.eventName, entry.actorName].some(
      value => value?.toLowerCase().includes(query),
    )) continue;
    const day = dateLabel.format(new Date(entry.created_at));
    const group = groups.get(day) ?? [];
    group.push({ entry, action });
    groups.set(day, group);
  }

  return <div className="moderation-history">
    <div className="moderation-history-filters">
      <select aria-label="Action type" value={filter} onChange={e => setFilter(e.target.value)}>
        <option value="">All actions</option>
        {[...types].sort().map(type => <option key={type}>{type}</option>)}
      </select>
      <input type="search" aria-label="Search recent moderation history" placeholder="Search recent history"
        value={search} onChange={e => setSearch(e.target.value)} />
    </div>
    {!groups.size && <p className="empty" role="status">No matching moderation actions.</p>}
    {[...groups].map(([day, group]) => <div className="moderation-history-day" key={day}>
      <h3>{day}</h3>
      <ul>
        {group.map(({ entry, action }) => <li key={entry.id}>
          <span className="moderation-history-icon"><Icon name={action.icon} /></span>
          <div>
            <strong>{action.label}</strong>
            {(isEventAction(entry.action) || isReportAction(entry.action)) &&
              <p>{entry.eventName || "Event name unavailable"}</p>}
            <p className="small muted">
              {action.detail && <><span className="preserve-lines">{action.detail}</span>{" · "}</>}
              {entry.actorName ? `By ${entry.actorName}` : "Administrator name unavailable"}
            </p>
          </div>
          <time className="small muted" dateTime={entry.created_at}>{timeLabel.format(new Date(entry.created_at))}</time>
        </li>)}
      </ul>
    </div>)}
  </div>;
}
