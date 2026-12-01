import { db } from "@/lib/db";
import { renderInvoice } from "@/modules/invoices/invoice-pdf";
import { can } from "@/modules/team/access";
import { bearerAdmin, json, validSignature } from "@/modules/mobile/api";

/** GST invoice PDF. Opens with the app's token, or with the signed invoice_url (30 minutes) in a browser. */
export async function GET(request: Request, ctx: RouteContext<"/api/app/orders/[id]/invoice">) {
  if (!validSignature(new URL(request.url))) {
    const auth = await bearerAdmin(request);
    if (!auth) return json({ message: "Sign in again." }, 401);
    if (!can(auth.admin, "orders.view")) return json({ message: "Your role doesn't allow this." }, 403);
  }
  const order = await db.order.findUnique({ where: { id: Number((await ctx.params).id) || 0 }, select: { id: true, number: true } });
  if (!order) return json({ message: "Order not found." }, 404);

  const pdf = await renderInvoice(order.id);
  return new Response(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="Invoice-${order.number}.pdf"`, "Cache-Control": "private, no-store" },
  });
}
