import { roleAccess } from "@/lib/access";
import { Organizer } from "@/components/organizer";

export const metadata = { title: "External listings" };

export default async function Page() {
  const { allowed } = await roleAccess("/admin/events", true);
  if (!allowed) return <div className="page"><h1>Administrator access required</h1></div>;
  return <Organizer administrative />;
}
