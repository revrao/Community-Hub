"use client";
// Copied to a temporary test-only app route by scripts/test-organizers-ui.mjs.
// Never included in the shipped app or connected to Supabase.
import { useCallback, useRef } from "react";
import { ManageOrganizers } from "../src/components/manage-organizers";
import type { OrganizerMember } from "../src/lib/organizer-management";
export default function Fixture() {
  const members = useRef<OrganizerMember[]>([
    {
      user_id: "alice",
      display_name: "Alice Fixture",
      email: "alice@example.test",
      status: "user",
      approved_at: null,
    },
    {
      user_id: "bob",
      display_name: "Bob Fixture",
      email: "bob@example.test",
      status: "organizer",
      approved_at: "2026-11-01T12:00:00Z",
    },
    {
      user_id: "carol",
      display_name: "Carol Fixture",
      email: "carol@example.test",
      status: "pending",
      approved_at: null,
    },
    {
      user_id: "admin",
      display_name: "Protected Admin",
      email: "admin@example.test",
      status: "admin",
      approved_at: null,
    },
    {
      user_id: "failure",
      display_name: "Failure Fixture",
      email: "failure@example.test",
      status: "user",
      approved_at: null,
    },
    ...Array.from({ length: 51 }, (_, i) => ({
      user_id: "z" + i,
      display_name: "Z Fixture " + String(i).padStart(2, "0"),
      email: null,
      status: "user" as const,
      approved_at: null,
    })),
  ]);
  const directory = useCallback(
    async (search: string, only: boolean, offset = 0) => {
      await new Promise((resolve) => setTimeout(resolve, 100));
      if (search === "directory-error")
        return { data: null, error: "Fixture directory unavailable." };
      const matches = members.current.filter(
        (m) =>
          (!only || m.status === "organizer") &&
          (!search ||
            (m.display_name + " " + m.email)
              .toLowerCase()
              .includes(search.toLowerCase())),
      );
      return {
        data: {
          members: matches.slice(offset, offset + 50).map((m) => ({ ...m })),
          organizer_count: members.current.filter(
            (m) => m.status === "organizer",
          ).length,
          pending_count: members.current.filter((m) => m.status === "pending")
            .length,
          total_matches: matches.length,
        },
        error: "",
      };
    },
    [],
  );
  const change = useCallback(async (id: string, grant: boolean) => {
    await new Promise((resolve) => setTimeout(resolve, 80));
    if (id === "failure")
      return { error: "Fixture backend refused the change." };
    const member = members.current.find((m) => m.user_id === id)!;
    if (member.status === "admin") throw Error("Protected admin");
    member.status = grant ? "organizer" : "user";
    member.approved_at = grant ? "2026-12-01T12:00:00Z" : null;
    return { error: "" };
  }, []);
  return (
    <main className="page">
      <section className="card card-pad">
        <h1>Manage Organizers</h1>
        <ManageOrganizers directory={directory} change={change} />
      </section>
    </main>
  );
}
