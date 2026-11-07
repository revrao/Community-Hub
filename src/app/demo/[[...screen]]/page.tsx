import { roleAccess } from "@/lib/access";
import { DemoApp } from "@/components/demo/app";
import { notFound } from "next/navigation";
export default async function DemoPage({
  params,
}: {
  params: Promise<{ screen?: string[] }>;
}) {
  const { screen = [] } = await params;
  if (!(
    screen.length === 0 ||
    (screen.length === 1 &&
      ["profile", "leaderboard", "organizer"].includes(screen[0])) ||
    (screen.length === 2 &&
      screen[0] === "events" &&
      /^demo-(event|history)-\d+$/.test(screen[1]))
  ))
    notFound();
  const { allowed } = await roleAccess(
    "/demo" + (screen.length ? "/" + screen.join("/") : ""),
    true,
  );
  if (!allowed)
    return (
      <div className="page">
        <h1>Administrator access required</h1>
      </div>
    );
  return <DemoApp screen={screen} />;
}
