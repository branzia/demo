import { db } from "@/lib/db";
import { QuoteStatus } from "@/generated/prisma/enums";
import { appRoute, meta, paging } from "@/modules/mobile/api";
import { quote } from "@/modules/mobile/present";

const PER_PAGE = 20;

/** Quote requests, newest first. ?status=new|contacted|quoted|won|lost, ?page= */
export const GET = appRoute("quotes.view", async ({ request }) => {
  const url = new URL(request.url);
  const s = url.searchParams.get("status");
  const where = s && (Object.values(QuoteStatus) as string[]).includes(s) ? { status: s as QuoteStatus } : {};
  const { page, skip, take } = paging(url, PER_PAGE);
  const [rows, total] = await Promise.all([
    db.quoteRequest.findMany({
      where,
      include: { product: { select: { name: true } }, category: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      skip,
      take,
    }),
    db.quoteRequest.count({ where }),
  ]);
  return { data: rows.map(quote), meta: meta(page, PER_PAGE, total) };
});
