import { db } from "@/lib/db";
import { currentAdmin } from "@/lib/auth/session";
import { can } from "@/modules/team/access";
import { renderInvoice } from "@/modules/invoices/invoice-pdf";

/** GST invoice PDF of any order, for admins who can see orders. Opens in the browser. */
export async function GET(_req: Request, ctx: RouteContext<"/admin/orders/[id]/invoice">) {
  const admin = await currentAdmin();
  if (!can(admin, "orders.view")) return new Response("Not found", { status: 404 });
  const order = await db.order.findUnique({ where: { id: Number((await ctx.params).id) || 0 }, select: { id: true, number: true } });
  if (!order) return new Response("Not found", { status: 404 });

  const pdf = await renderInvoice(order.id);
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="Invoice-${order.number}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
