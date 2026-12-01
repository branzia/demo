import * as z from "zod";
import { db } from "@/lib/db";
import { QuoteStatus } from "@/generated/prisma/enums";
import { ApiError, appRoute, body, intParam, refreshAdmin } from "@/modules/mobile/api";
import { quote } from "@/modules/mobile/present";

/** Update a quote request's status, quoted amount or notes (only the fields sent change). */
export const PATCH = appRoute<{ id: string }>("quotes.edit", async ({ request }, { id }) => {
  const quoteId = intParam(id);
  const data = await body(
    request,
    z.object({
      status: z.enum(QuoteStatus).optional(),
      quoted_amount: z.coerce.number().min(0, "Amount can't be negative").max(99_999_999).nullish(),
      admin_notes: z.string().trim().max(3000).nullish(),
    }),
  );
  const exists = await db.quoteRequest.findUnique({ where: { id: quoteId }, select: { id: true } });
  if (!exists) throw new ApiError(404, "Quote request not found.");

  const row = await db.quoteRequest.update({
    where: { id: quoteId },
    data: {
      ...(data.status && { status: data.status }),
      ...(data.quoted_amount !== undefined && { quotedAmount: data.quoted_amount }),
      ...(data.admin_notes !== undefined && { adminNotes: data.admin_notes || null }),
    },
    include: { product: { select: { name: true } }, category: { select: { name: true } } },
  });
  refreshAdmin();
  return { data: quote(row) };
});
