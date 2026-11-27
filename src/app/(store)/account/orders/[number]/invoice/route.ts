import { currentCustomer } from "@/lib/auth/session";
import { ownOrder } from "@/modules/customers/session";
import { renderInvoice } from "@/modules/invoices/invoice-pdf";

/** Download the GST invoice PDF of one of the signed-in customer's orders. */
export async function GET(req: Request, ctx: RouteContext<"/account/orders/[number]/invoice">) {
  const { number } = await ctx.params;
  const me = await currentCustomer();
  if (!me) return Response.redirect(new URL(`/login?next=${encodeURIComponent(`/account/orders/${number}`)}`, req.url), 302);
  const order = await ownOrder(me.id, number);
  if (!order) return new Response("Not found", { status: 404 });

  const pdf = await renderInvoice(order.id);
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="Invoice-${order.number}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
