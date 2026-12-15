import assert from "node:assert/strict";
import test from "node:test";
import { describeAudit, isEventAction, isReportAction, type Audit } from "../src/lib/moderation-history.ts";

const row: Audit = {
  id: "audit", actor_id: "actor", target_id: "target", action: "event_cover_review",
  reason: "", created_at: "2026-12-14T20:00:00Z",
};

test("cover reviews translate recorded decisions without displaying version identifiers", () => {
  assert.match(describeAudit({ ...row, reason: "public · version" }).detail, /Visible to everyone/);
  assert.match(describeAudit({ ...row, reason: "signed_in · version" }).detail, /Signed-in users only/);
  assert.equal(describeAudit({ ...row, reason: "rejected · version" }).label, "Event image rejected");
  assert.equal(describeAudit({ ...row, reason: "unknown · version" }).detail, "");
});

test("event and report actions resolve different target types and keep human notes", () => {
  const report = describeAudit({ ...row, action: "report_removed", reason: "Duplicate listing" });
  assert.equal(report.label, "Reported event removed");
  assert.equal(report.detail, "Duplicate listing");
  assert.equal(isReportAction("report_removed"), true);
  assert.equal(isEventAction("report_removed"), false);
  assert.equal(isEventAction("event_cover_review"), true);
  assert.equal(isEventAction("organizer_granted"), false);
  assert.equal(describeAudit({ ...row, action: "organizer_review", reason: "Rejected" }).label, "Organizer request rejected");
});
