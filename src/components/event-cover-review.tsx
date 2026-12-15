"use client";
import { useEffect, useRef, useState } from "react";
import { browserClient } from "@/lib/supabase/browser";
import { coverBase, coverSources, readCoverReviewNote } from "@/lib/event-covers";

type Review = { event_id: string; title: string; version: string; source_note: string };
type Visibility = "public" | "signed_in";
type Decision = Visibility | "rejected";

function ReviewImage({ cover, busy, onReview }: {
  cover: Review; busy: boolean; onReview: (cover: Review, decision: Decision) => void;
}) {
  const [visibility, setVisibility] = useState<Visibility | "">("");
  const note = readCoverReviewNote(cover.source_note);
  const provenance = note?.provenance;
  const image = coverBase(cover.event_id, cover.version);
  const preview = image && image + "/detail?review=1";
  return <article className="cover-review-item">
    <div className="cover-review-header">
      <div><p className="small muted">Event</p><h4>{cover.title}</h4></div>
      <span className="tag purple">Pending review</span>
    </div>
    <div className="cover-review-body">
      {preview && <a className="cover-review-image" href={preview} target="_blank" rel="noreferrer"
        aria-label={`Open full-size image for ${cover.title} in a new tab`}>
        <img loading="lazy" src={preview} alt={`Submitted image for ${cover.title}`} />
      </a>}
      <dl className="cover-review-details">
        <div><dt>Submitted by</dt><dd>{note?.submitter || "Name unavailable for this earlier upload"}</dd></div>
        <div><dt>Image source</dt><dd>{provenance?.kind ? coverSources[provenance.kind] : "Earlier submission"}</dd></div>
        {provenance?.source && <div><dt>Source details</dt><dd>{provenance.source}</dd></div>}
        {provenance?.credit && <div><dt>Creator credit</dt><dd>{provenance.credit}</dd></div>}
        <div><dt>Permissions</dt><dd>{provenance
          ? provenance.permission || "Uploader declares they created the image and have permission to use it."
          : cover.source_note}</dd></div>
        <div><dt>Attestations</dt><dd>{note
          ? "Rights to use, human creation or capture, and no generative edits affirmed."
          : "Rights to use, human capture, and no generative edits affirmed under the previous form."}</dd></div>
      </dl>
    </div>
    <div className="cover-review-actions">
      <label>Image visibility
        <select value={visibility} onChange={e => setVisibility(e.target.value as Visibility | "")} disabled={busy}>
          <option value="">Choose who can see this image</option>
          <option value="public">Everyone</option>
          <option value="signed_in">Signed-in users only</option>
        </select>
      </label>
      <button className="btn" disabled={busy || !visibility} onClick={() => {
        if (visibility) onReview(cover, visibility);
      }}>Approve image</button>
      <button className="btn outline" disabled={busy} onClick={() => onReview(cover, "rejected")}>Reject image</button>
    </div>
  </article>;
}

export function EventCoverReview() {
  const [covers, setCovers] = useState<Review[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const saving = useRef(false);
  useEffect(() => {
    let active = true;
    void (async () => {
      const result = await browserClient().rpc("pending_event_covers");
      if (!active) return;
      if (!result.error) setCovers(result.data ?? []);
      else if (!["PGRST202", "42883"].includes(result.error.code)) setMessage("Unable to load pending images.");
    })();
    return () => { active = false; };
  }, []);
  async function review(cover: Review, decision: Decision) {
    if (saving.current) return;
    if (decision === "public" && !window.confirm("Publish this image for everyone? Confirm it contains no restricted event details.")) return;
    saving.current = true;
    setBusy(true);
    setMessage("");
    try {
      const result = await browserClient().rpc("review_event_cover", {
        p_event_id: cover.event_id, p_version: cover.version, p_status: decision,
      });
      if (result.error) setMessage(result.error.message);
      else {
        setCovers(existing => existing.filter(item => item.version !== cover.version));
        setMessage(decision === "rejected" ? "Image rejected." : "Image approved.");
      }
    } catch {
      setMessage("Unable to save the review. Try again.");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  if (!covers.length && !message) return null;
  return <section className="cover-review" aria-label="Event image review">
    <h3>Event image review</h3>
    {covers.length > 0 && <p className="small muted">
      Verify the source and permission. Limit images showing exact locations, registration instructions, or other restricted details to signed-in users.
    </p>}
    {message && <p role="status">{message}</p>}
    {covers.map(cover => <ReviewImage key={cover.version} cover={cover} busy={busy} onReview={review} />)}
  </section>;
}
