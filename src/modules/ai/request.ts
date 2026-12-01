/** The caller's IP for rate limits (first x-forwarded-for hop behind a proxy). */
export function clientIp(request: Request): string {
  return (request.headers.get("x-forwarded-for")?.split(",")[0] ?? request.headers.get("x-real-ip") ?? "local").trim();
}
