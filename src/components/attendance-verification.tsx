"use client";
import { useState } from "react";
import { verifiedMinutes } from "@/lib/attendance-review";
export function AttendanceVerification({ name, volunteer, maximum, points, disabled, busy = false, onConfirm }: {
  name: string; volunteer: boolean; maximum: number; points: number; disabled: boolean; busy?: boolean;
  onConfirm: (minutes: number) => Promise<boolean> | boolean;
}) {
  const [raw, setRaw] = useState("");
  const [review, setReview] = useState<number | null>(null);
  const [zeroConfirmed, setZeroConfirmed] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  return <form className="row wrap" onSubmit={async e => {
    e.preventDefault();
    if (disabled || busy || saving) return;
    setError("");
    if (review === null) {
      try { setReview(verifiedMinutes(raw, volunteer, maximum)); setZeroConfirmed(false); }
      catch (e) { setError((e as Error).message); }
      return;
    }
    if (volunteer && review === 0 && !zeroConfirmed) { setError("Explicitly confirm zero volunteer minutes before verifying."); return; }
    setSaving(true);
    try { if (await onConfirm(review)) { setReview(null); setRaw(""); } }
    catch { setError("Verification could not be completed. Please retry."); }
    finally { setSaving(false); }
  }}>
    {volunteer && review === null && <label className="small">Volunteer minutes
      <input className="minutes-input" aria-label={`Volunteer minutes for ${name}`} name="minutes" type="number" min={0} max={maximum} step={1} required value={raw} disabled={disabled || busy || saving} onChange={e => setRaw(e.target.value)} />
    </label>}
    {review !== null && <div className="attendance-confirmation" role="region" aria-label={`Confirm attendance for ${name}`}>
      <p>Verify {name}: <strong>{review} volunteer minutes</strong> · <strong>{points} points</strong> after confirmed attendance.</p>
      {volunteer && review === 0 && <label><input type="checkbox" checked={zeroConfirmed} onChange={e => setZeroConfirmed(e.target.checked)} disabled={busy || saving} />I explicitly confirm attendance with zero volunteer minutes. This awards points but adds no volunteer hours.</label>}
      <button type="button" className="btn ghost" disabled={busy || saving} onClick={() => setReview(null)}>Edit verification</button>
    </div>}
    {error && <p role="alert" className="error-note">{error}</p>}
    <button className="btn outline" disabled={disabled || busy || saving || (review === 0 && volunteer && !zeroConfirmed)}>{saving ? "Verifying…" : review === null ? "Review verification" : "Confirm attendance"}</button>
  </form>;
}
