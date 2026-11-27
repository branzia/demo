import { NextResponse, type NextRequest } from "next/server";
import { LANG_COOKIE } from "@/modules/storefront/i18n";

/** Switch the storefront language, then go back to the page the visitor was on. */
export async function GET(request: NextRequest, ctx: RouteContext<"/lang/[code]">) {
  const { code } = await ctx.params;
  const referer = request.headers.get("referer");
  let back = new URL("/", request.url);
  if (referer) {
    const r = new URL(referer);
    if (r.host === request.nextUrl.host && !r.pathname.startsWith("/admin")) back = new URL(r.pathname + r.search, request.url);
  }

  const res = NextResponse.redirect(back);
  res.cookies.set(LANG_COOKIE, /^[a-z]{2,3}$/.test(code) ? code : "en", { path: "/", sameSite: "lax", maxAge: 365 * 86_400 });
  return res;
}
