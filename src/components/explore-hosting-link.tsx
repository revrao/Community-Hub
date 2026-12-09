"use client";
import Link from "next/link";
import { useSession } from "./session-provider";

export function ExploreHostingLink() {
  const { role } = useSession();
  const canHost = role === "organizer" || role === "admin";
  return canHost ? (
    <Link href="/organizer">Post an event</Link>
  ) : (
    <Link href="/profile?tab=settings">Learn how to host an event</Link>
  );
}
