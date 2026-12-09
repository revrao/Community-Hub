import { NextResponse, type NextRequest } from "next/server";
import { serverClient } from "@/lib/supabase/server";
import { authLoginHref, confirmationReturnCookie, safeNext } from "@/lib/auth";
import { requestOrigin } from "@/lib/request-origin";
export async function GET(request: NextRequest) {
  const token_hash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type");
  const next = safeNext(request.nextUrl.searchParams.get("next") ?? request.cookies.get(confirmationReturnCookie)?.value);
  function finish(path: string) {
    const response = NextResponse.redirect(new URL(path, requestOrigin(request)));
    response.headers.set("Cache-Control", "no-store");
    response.cookies.set(confirmationReturnCookie, "", { path: "/auth", maxAge: 0 });
    return response;
  }
  if (token_hash && type === "email") {
    const db = await serverClient();
    const { error } = await db.auth.verifyOtp({ token_hash, type: "email" });
    if (!error) return finish(next);
  }
  return finish(authLoginHref(next, "confirmation"));
}
