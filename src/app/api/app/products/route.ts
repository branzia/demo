import { db } from "@/lib/db";
import { like } from "@/lib/search";
import { publicOrigin } from "@/modules/ai/oauth";
import { appRoute } from "@/modules/mobile/api";
import { product } from "@/modules/mobile/present";

/** The catalog by category, with prices and availability. ?search= */
export const GET = appRoute("catalog.view", async ({ request }) => {
  const search = new URL(request.url).searchParams.get("search")?.trim();
  const rows = await db.product.findMany({
    where: search ? { name: like(search) } : {},
    include: { category: { select: { name: true } }, variants: { orderBy: { sortOrder: "asc" } } },
    orderBy: [{ categoryId: "asc" }, { name: "asc" }],
  });
  const origin = publicOrigin(request.headers);
  return { data: rows.map((p) => product(p, origin)) };
});
