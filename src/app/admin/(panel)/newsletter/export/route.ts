import { db } from "@/lib/db";
import { requireAdmin } from "@/modules/team/access";
import { createNewsletterUnsubscribeToken } from "@/modules/newsletter/unsubscribe-token";

export const dynamic = "force-dynamic";

function csvCell(value: string) {
  const safe = /^[\s]*[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function GET(request: Request) {
  await requireAdmin("website.view");
  const subscribers = await db.newsletterSubscriber.findMany({
    where: { status: "SUBSCRIBED" },
    orderBy: { id: "asc" },
    select: { id: true, email: true, consentAt: true, source: true },
  });
  const baseUrl = process.env.APP_URL?.replace(/\/+$/, "") || new URL(request.url).origin;
  const lines = [
    ["email", "consent_at", "source", "unsubscribe_url"].map(csvCell).join(","),
    ...subscribers.map((subscriber) => {
      const token = createNewsletterUnsubscribeToken(subscriber.id, subscriber.email);
      const unsubscribeUrl = `${baseUrl}/newsletter/unsubscribe/${token}`;
      return [
        subscriber.email,
        subscriber.consentAt.toISOString(),
        subscriber.source,
        unsubscribeUrl,
      ].map(csvCell).join(",");
    }),
  ];

  return new Response(lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="newsletter-subscribers.csv"',
      "Cache-Control": "private, no-store",
    },
  });
}
