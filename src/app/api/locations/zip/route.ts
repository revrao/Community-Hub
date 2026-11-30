import { NextResponse } from "next/server";
import { lookupZipLocation } from "@/lib/zip-location";

export function GET(request: Request) {
  const zip = new URL(request.url).searchParams.get("zip") ?? "";
  const result = lookupZipLocation(zip);
  if (!result.location) {
    return NextResponse.json(result, { status: /^[0-9]{5}$/.test(zip) ? 404 : 400 });
  }
  return NextResponse.json(result, { headers: { "Cache-Control": "public, max-age=3600" } });
}
