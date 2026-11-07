import { roleAccess } from "@/lib/access";
import { DemoProvider } from "@/components/demo/provider";
export const metadata = {
  title: "Demonstration",
  robots: { index: false, follow: false },
};
export default async function DemoLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { allowed } = await roleAccess("/demo", true);
  if (!allowed)
    return (
      <div className="page">
        <h1>Administrator access required</h1>
        <p>This demonstration is restricted to existing administrators.</p>
      </div>
    );
  return <DemoProvider>{children}</DemoProvider>;
}
