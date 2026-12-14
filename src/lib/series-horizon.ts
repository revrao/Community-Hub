import type { EventRow } from './data.ts';
export type SeriesHorizon = {
  id: string;
  status: string;
  generated_through: string | null;
  local_start: string;
  cancelled_from: string | null;
  rule: { ending: string; count?: number; until?: string };
};
const dayMs = 86400000;
const day = (value: string) => Date.parse(value.slice(0,10)+'T00:00:00Z');
// Pure calendar calculation; the optional clock makes expiry tests deterministic.
export function horizonReminder(series: SeriesHorizon | null | undefined, events: Pick<EventRow,'series_id'>[], now = new Date()): number | null {
  if (!series || !['approved','pending'].includes(series.status) || !series.generated_through) return null;
  const horizon = day(series.generated_through);
  const today = day(now.toISOString());
  const start = new Date(day(series.local_start));
  // Match PostgreSQL's calendar-year addition, including February 29.
  const maxYear = start.getUTCFullYear()+5;
  const lastDay = new Date(Date.UTC(maxYear,start.getUTCMonth()+1,0)).getUTCDate();
  const maximum = Date.UTC(maxYear,start.getUTCMonth(),Math.min(start.getUTCDate(),lastDay));
  if (![horizon,today,maximum].every(Number.isFinite) || Math.max(today,day(series.local_start))+180*dayMs>maximum || horizon>=maximum) return null;
  if (series.cancelled_from && day(series.cancelled_from)<=horizon) return null;
  if (series.rule.ending==='count') {
    const count = series.rule.count;
    if (count === undefined || !Number.isInteger(count) || count < 1) return null;
    if (events.filter(event => event.series_id === series.id).length >= count) return null;
  } else if (series.rule.ending==='until') {
    if (!series.rule.until || !Number.isFinite(day(series.rule.until)) || day(series.rule.until)<=Math.max(today,horizon)) return null;
  } else if (series.rule.ending!=='open') return null;
  const remaining = Math.round((horizon-today)/dayMs);
  return remaining<=30 ? remaining : null;
}
