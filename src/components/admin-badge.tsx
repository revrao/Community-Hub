import { Icon } from "./ui";

export function AdminBadge({ role }: { role: string | null | undefined }) {
  return role === "admin" ? <span className="admin-badge"><Icon name="shield" />Admin</span> : null;
}
