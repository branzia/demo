import { readFile } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { currentAdmin } from "@/lib/auth/session";
import { resolveUpload } from "@/lib/storage";
import { can } from "@/modules/team/access";

const TYPES: Record<string, string> = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif", ".pdf": "application/pdf" };

/** A proof file for admins (proofs live in private storage, never under the public /uploads route). */
export async function GET(_req: Request, ctx: RouteContext<"/admin/orders/[id]/proof/[proofId]">) {
  const admin = await currentAdmin();
  if (!can(admin, "orders.view")) return new Response("Not found", { status: 404 });
  const { id, proofId } = await ctx.params;
  const proof = await db.orderProof.findFirst({ where: { id: Number(proofId) || 0, orderId: Number(id) || 0 } });
  if (!proof) return new Response("Not found", { status: 404 });

  const file = resolveUpload(proof.filePath);
  if (!file) return /^https?:\/\//.test(proof.filePath) ? Response.redirect(proof.filePath, 302) : new Response("Not found", { status: 404 });
  const type = TYPES[path.extname(file).toLowerCase()];
  if (!type) return new Response("Not found", { status: 404 });
  try {
    return new Response(new Uint8Array(await readFile(file)), {
      headers: { "Content-Type": type, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Disposition": "inline" },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
