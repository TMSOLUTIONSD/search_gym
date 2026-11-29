import createMiddleware from "next-intl/middleware";
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "./i18n/routing";

const intl = createMiddleware(routing);
const ADMIN = /^\/(?:(?:es|en|ru)\/)?admin(?:\/|$)/;
const ADMIN_LOGIN = /^\/(?:(?:es|en|ru)\/)?admin\/login\/?$/;

export default async function proxy(request: NextRequest) {
  const response = intl(request);
  const isAdmin = ADMIN.test(request.nextUrl.pathname);

  // Keep the Supabase Auth session fresh on /admin (the only place with auth).
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (isAdmin && url && key) {
    const supabase = createServerClient(url, key, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookies) => {
          for (const { name, value, options } of cookies) response.cookies.set(name, value, options);
        },
      },
    });
    const { data } = await supabase.auth.getUser();
    // Fast path: anonymous visitors go straight to the login form (the admin
    // role itself is checked again in every page and server action).
    if (!data.user && !ADMIN_LOGIN.test(request.nextUrl.pathname)) {
      const prefix = request.nextUrl.pathname.match(/^\/(es|en|ru)\//)?.[0] ?? "/";
      const redirect = NextResponse.redirect(new URL(`${prefix}admin/login`, request.url));
      redirect.headers.set("X-Robots-Tag", "noindex, nofollow");
      return redirect;
    }
  }
  if (isAdmin) response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

export const config = {
  // Skip API routes, Next internals and static files.
  matcher: "/((?!api|_next|_vercel|.*\\..*).*)",
};
