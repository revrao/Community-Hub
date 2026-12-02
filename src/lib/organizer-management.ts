export type OrganizerMember = {
  user_id: string;
  display_name: string;
  email: string | null;
  status: "user" | "pending" | "organizer" | "admin";
  approved_at: string | null;
};
export type OrganizerDirectory = {
  members: OrganizerMember[];
  organizer_count: number;
  pending_count: number;
  total_matches: number;
};
export const organizerStatusLabel = {
  user: "Regular user",
  pending: "Pending applicant",
  organizer: "Approved organizer",
  admin: "Admin · protected",
} as const;
