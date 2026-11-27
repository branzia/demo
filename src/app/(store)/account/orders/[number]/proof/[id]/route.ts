import { readFile } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { currentCustomer } from "@/lib/auth/session";
import { resolveUpload } from "@/lib/storage";

const TYPES: Record<string, string> = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif", ".pdf": "application/pdf" };

/** A proof file, for the customer who owns the order only (proofs live in private storage). */
export async function GET(_req: Request, ctx: RouteContext<"/account/orders/[number]/proof/[id]">) {
  const { number, id } = await ctx.params;
  const me = await currentCustomer();
  if (!me) return new Response("Not found", { status: 404 });

  const proof = await db.orderProof.findFirst({ where: { id: Number(id) || 0, order: { number, customerId: me.id } } });
  // Demo data and older installs may point at a public URL outside our storage.
  const file = proof && resolveUpload(proof.filePath);
  if (!proof) return new Response("Not found", { status: 404 });
  if (!file) return /^https?:\/\//.test(proof.filePath) ? Response.redirect(proof.filePath, 302) : new Response("Not found", { status: 404 });

  const type = TYPES[path.extname(file).toLowerCase()];
  if (!type) return new Response("Not found", { status: 404 });
  try {
    const body = await readFile(file);
    return new Response(new Uint8Array(body), {
      headers: { "Content-Type": type, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Disposition": "inline" },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
