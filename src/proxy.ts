import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseConfig } from "@/lib/supabase/config";

const coverDeliveryPath = /^\/api\/event-covers\/[^/]+\/[^/]+\/[^/]+\/?$/;

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { url, key } = supabaseConfig();
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (values) => {
        values.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        values.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
      },
    },
  });
  // Validate and refresh cookie sessions; RLS and database functions enforce authorization.
  try {
    await supabase.auth.getUser();
  } catch {
    /* Pages present connection failures without exposing credentials. */
  }
  // The cover handler authorizes cache revalidation. Keep cookie refreshes no-store.
  const delegatesCaching = (request.method === "GET" || request.method === "HEAD")
    && coverDeliveryPath.test(request.nextUrl.pathname) && !response.cookies.getAll().length;
  if (!delegatesCaching) response.headers.set("Cache-Control", "private, no-store");
  return response;
}
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|reference/|images/event-thumbs/).*)"],
};
