export type Audit = {
  id: string;
  actor_id: string;
  target_id: string;
  action: string;
  reason: string;
  created_at: string;
};

const actions: Record<string, [string, string, string]> = {
  event_approved: ["Event approved", "Event moderation", "check"],
  event_rejected: ["Event rejected", "Event moderation", "shield"],
  report_removed: ["Reported event removed", "Reports", "shield"],
  report_dismissed: ["Report dismissed", "Reports", "check"],
  organizer_review: ["Organizer request reviewed", "Role management", "user"],
  organizer_granted: ["Organizer access granted", "Role management", "user"],
  organizer_revoked: ["Organizer access revoked", "Role management", "user"],
  admin_granted: ["Administrator access granted", "Role management", "shield"],
  admin_removed: ["Administrator access removed", "Role management", "shield"],
};

export function describeAudit(row: Audit) {
  const [label, type, icon] = Object.hasOwn(actions, row.action)
    ? actions[row.action] : ["Moderation action recorded", "Other actions", "list"];
  if (row.action === "organizer_review" && ["Approved", "Rejected"].includes(row.reason)) {
    return { label: `Organizer request ${row.reason.toLowerCase()}`, type, icon, detail: "" };
  }
  if (row.action !== "event_cover_review") return { label, type, icon, detail: row.reason };
  const decision = row.reason.split("·", 1)[0].trim();
  const decisions: Record<string, string[]> = {
    public: ["Event image approved", "Visible to everyone once the event is approved", "check"],
    signed_in: ["Event image approved", "Signed-in users only once the event is approved", "lock"],
    rejected: ["Event image rejected", "", "shield"],
  };
  const [imageLabel, detail, imageIcon] = Object.hasOwn(decisions, decision)
    ? decisions[decision] : ["Event image reviewed", "", "list"];
  return { label: imageLabel, type: "Image moderation", icon: imageIcon, detail };
}

export function isEventAction(action: string) {
  return ["event_approved", "event_rejected", "event_cover_review"].includes(action);
}

export function isReportAction(action: string) {
  return action === "report_removed" || action === "report_dismissed";
}
