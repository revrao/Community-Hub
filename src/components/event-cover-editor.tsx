"use client";
import { useEffect, useRef, useState } from "react";
import { coverBase, coverSources, coverTypes, maxCoverBytes, type CoverProvenance } from "@/lib/event-covers";
import { browserClient } from "@/lib/supabase/browser";

export type CoverChange = { file: File; provenance: CoverProvenance; attested: boolean } | "remove" | null;

export async function saveCover(id: string, change: Exclude<CoverChange, null>) {
  const body = new FormData();
  if (change !== "remove") {
    body.set("photo", change.file);
    body.set("source", JSON.stringify(change.provenance));
    body.set("attestation", change.attested ? "yes" : "");
  }
  const response = await fetch(`/api/event-covers/${id}`, {
    method: change === "remove" ? "DELETE" : "POST",
    body: change === "remove" ? undefined : body,
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new Error(result.error || "Unable to save the event cover.");
  }
}

export function EventCoverEditor({ id, series, change, onChange, disabled }: {
  id?: string; series: boolean; change: CoverChange;
  onChange: (change: CoverChange) => void; disabled: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [current, setCurrent] = useState<{ version: string; status: string } | null>(null);
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const file = change && change !== "remove" ? change.file : null;
  useEffect(() => {
    if (!id) return;
    let active = true;
    void (async () => {
      const result = await browserClient().rpc("event_cover_for_editor", { p_event_id: id }).maybeSingle();
      if (active && !result.error) setCurrent(result.data as { version: string; status: string } | null);
    })();
    return () => { active = false; };
  }, [id]);
  useEffect(() => {
    if (!file) {
      if (input.current) input.current.value = "";
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => { URL.revokeObjectURL(url); setPreview(""); };
  }, [file]);
  const existing = id && current ? coverBase(id, current.version) : null;
  const upload = change === "remove" ? null : change;
  const sourceKind = upload?.provenance.kind;
  const update = (fields: Partial<CoverProvenance>) => {
    if (upload) onChange({ ...upload, provenance: { ...upload.provenance, ...fields } });
  };
  return <fieldset className="external-organizer-fields cover-editor" disabled={disabled}>
    <legend>Cover image (optional)</legend>
    <div className="cover-editor-main">
      {change !== "remove" && (preview || existing) && (
        <img className="cover-editor-preview" src={preview || existing + "/detail?review=1"} alt="Cover image preview" />
      )}
      <div className="cover-editor-upload">
        <p className="muted small">
          Upload a photograph, official flyer, or authorized event graphic for review.
          {series && " This image is shared across the repeating event’s dates."}
        </p>
        {change === "remove" && <p role="status">The image will be removed when you save.</p>}
        {current && !change && <p className="small muted">
          Image status · {{ signed_in: "Signed-in only", public: "Everyone", pending: "Pending review", rejected: "Rejected" }[current.status]}
        </p>}
        <div className="row wrap cover-editor-actions">
          <label className="btn outline cover-file-picker">
            {existing ? "Replace image" : "Choose image"}
            <input ref={input} className="sr-only" type="file" accept={coverTypes.join(",")} onChange={e => {
              const selected = e.target.files?.[0];
              if (!selected) return;
              if (!coverTypes.includes(selected.type) || !selected.size || selected.size > maxCoverBytes) {
                setError("Choose a JPG, PNG, or WebP image up to 4 MB.");
                e.target.value = "";
              } else {
                setError("");
                onChange({ file: selected, provenance: { kind: "", source: "", credit: "", permission: "" }, attested: false });
              }
            }} />
          </label>
          {!change && existing && <button type="button" className="btn ghost" onClick={() => onChange("remove")}>Remove image</button>}
          {change && <button type="button" className="btn ghost" onClick={() => { setError(""); onChange(null); }}>
            {existing || change === "remove" ? "Discard changes" : "Discard image"}
          </button>}
        </div>
        {upload && <span className="sr-only">{upload.file.name}</span>}
        {error && <p role="alert">{error}</p>}
      </div>
    </div>
    {upload && <div className="cover-source-fields">
      <label className="cover-source-picker">Image source
        <select required value={upload.provenance.kind} onChange={e => onChange({
          ...upload, attested: false,
          provenance: { kind: e.target.value as CoverProvenance["kind"], source: "", credit: "", permission: "" },
        })}>
          <option value="">Choose a source</option>
          {Object.entries(coverSources).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
        </select>
      </label>
      {upload.provenance.kind && <div className="cover-source-details">
        {upload.provenance.kind !== "original" && <label>
          {sourceKind === "organizer" ? "Organization name" : "Original image source"}
          <input required maxLength={180} placeholder={sourceKind === "authorized" ? "Website URL or reference" : undefined} value={upload.provenance.source} onChange={e => update({ source: e.target.value })} />
        </label>}
        <label className={sourceKind === "original" ? "cover-source-wide" : undefined}>{sourceKind === "original" ? "Your name (optional)"
          : sourceKind === "organizer" ? "Creator name (if known)"
          : "Creator or rights holder"}
          <input required={upload.provenance.kind === "authorized"} maxLength={100} placeholder={sourceKind === "original" ? "e.g. Maya Chen" : undefined} value={upload.provenance.credit}
            onChange={e => update({ credit: e.target.value })} />
        </label>
        {upload.provenance.kind !== "original" && <label className="cover-source-wide">Permission details
          <input required maxLength={180} placeholder={sourceKind === "organizer"
            ? "e.g. The organizer gave me written permission."
            : "e.g. The license allows sharing without credit."} value={upload.provenance.permission} onChange={e => update({ permission: e.target.value })} />
        </label>}
      </div>}
      <label className="listing-checkbox">
        <input type="checkbox" required checked={upload.attested} onChange={e => onChange({ ...upload, attested: e.target.checked })} />
        {sourceKind === "original"
          ? "I confirm that I created this image, have the rights to share it, and that it contains no AI-generated content or generative edits."
          : "I have permission to use this image. It was created or photographed by a person and contains no AI-generated or generatively edited content."}
      </label>
      <p className="small muted">Only upload images you have permission to share without displaying a public credit.</p>
    </div>}
  </fieldset>;
}
