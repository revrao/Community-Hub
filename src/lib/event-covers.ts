export const coverBucket = "event-covers";
export const maxCoverBytes = 4 * 1024 * 1024;
export const coverTypes = ["image/jpeg", "image/png", "image/webp"];
export const coverThumbnailSizes = { "thumb-fit-1": 88, "thumb-fit-2": 176, "thumb-fit-3": 264 } as const;
export const coverVariants = ["detail", "thumb-1", "thumb-2", "thumb-3", ...Object.keys(coverThumbnailSizes)];
const uuidPattern = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const uuid = new RegExp("^" + uuidPattern + "$");
const coverPath = new RegExp("^/api/event-covers/" + uuidPattern + "/" + uuidPattern + "$");

export function coverBase(eventId: string, version: string) {
  return uuid.test(eventId) && uuid.test(version) ? `/api/event-covers/${eventId}/${version}` : null;
}
export function isCoverBase(path: string) { return coverPath.test(path); }

export const coverSources = {
  original: "I created or took this image.",
  organizer: "Provided by the event organizer.",
  authorized: "Another authorized source.",
} as const;

export type CoverProvenance = {
  kind: "" | keyof typeof coverSources;
  source: string;
  credit: string;
  permission: string;
};

export function parseCoverProvenance(value: unknown): CoverProvenance | null {
  if (!value || typeof value !== "object") return null;
  const { kind, source, credit, permission } = value as Record<string, unknown>;
  if (kind !== "original" && kind !== "organizer" && kind !== "authorized") return null;
  if (typeof source !== "string" || typeof credit !== "string" || typeof permission !== "string") return null;
  const normalized: CoverProvenance = { kind, source: source.trim(), credit: credit.trim(), permission: permission.trim() };
  if (normalized.source.length > 180 || normalized.credit.length > 100 || normalized.permission.length > 180) return null;
  if (kind === "original") return { ...normalized, source: "", permission: "" };
  if (!normalized.source || !normalized.permission || (kind === "authorized" && !normalized.credit)) return null;
  return normalized;
}

// Keep structured provenance in the existing private source_note field.
export function readCoverReviewNote(note: string) {
  try {
    const value = JSON.parse(note);
    const provenance = parseCoverProvenance(value);
    if (value.format === 1 && provenance && typeof value.submitter === "string" && value.attested === true) {
      return { provenance, submitter: value.submitter as string, attested: true };
    }
  } catch {
    // Earlier submissions used a plain text note.
  }
  return null;
}
