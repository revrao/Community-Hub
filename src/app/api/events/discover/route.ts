import { NextResponse } from "next/server";
import { getEvents } from "@/lib/events";
import { dateFilters } from "@/lib/discovery-dates";
export async function GET(request: Request) {
  const date = new URL(request.url).searchParams.get("date") ?? "any";
  if (!dateFilters.some(([value])=>value===date)) return NextResponse.json({error:"Invalid date filter."},{status:400});
  const data = await getEvents(date);
  return NextResponse.json(data,{status:data.error?503:200,headers:{"Cache-Control":"private, no-store"}});
}
