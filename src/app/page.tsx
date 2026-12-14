import { ExploreHostingLink } from "@/components/explore-hosting-link";
import { Discovery } from "@/components/discovery";
import { getEvents } from "@/lib/events";
export const dynamic = "force-dynamic";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const params = await searchParams;
  const data = await getEvents();
  return (
    <Discovery
      {...data}
      hostingAction={<ExploreHostingLink />}
      initialQuery={typeof params.q === "string" ? params.q.slice(0, 200) : ""}
    />
  );
}
