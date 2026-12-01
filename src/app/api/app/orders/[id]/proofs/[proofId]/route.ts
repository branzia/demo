import { readFile } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { resolveUpload } from "@/lib/storage";
import { can } from "@/modules/team/access";
import { bearerAdmin, json, validSignature } from "@/modules/mobile/api";

const TYPES: Record<string, string> = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif", ".pdf": "application/pdf" };

/** A proof file (private storage). Opens with the app's token or the signed proof url. */
export async function GET(request: Request, ctx: RouteContext<"/api/app/orders/[id]/proofs/[proofId]">) {
  if (!validSignature(new URL(request.url))) {
    const auth = await bearerAdmin(request);
    if (!auth) return json({ message: "Sign in again." }, 401);
    if (!can(auth.admin, "orders.view")) return json({ message: "Your role doesn't allow this." }, 403);
  }
  const { id, proofId } = await ctx.params;
  const proof = await db.orderProof.findFirst({ where: { id: Number(proofId) || 0, orderId: Number(id) || 0 } });
  if (!proof) return json({ message: "Not found." }, 404);

  const file = resolveUpload(proof.filePath);
  if (!file) return /^https?:\/\//.test(proof.filePath) ? Response.redirect(proof.filePath, 302) : json({ message: "Not found." }, 404);
  const type = TYPES[path.extname(file).toLowerCase()];
  if (!type) return json({ message: "Not found." }, 404);
  try {
    return new Response(new Uint8Array(await readFile(file)), {
      headers: { "Content-Type": type, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Disposition": "inline" },
    });
  } catch {
    return json({ message: "Not found." }, 404);
  }
}
