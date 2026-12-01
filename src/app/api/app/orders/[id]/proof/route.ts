import { isFile, UploadError } from "@/lib/storage";
import { publicOrigin } from "@/modules/ai/oauth";
import { addOrderProof } from "@/modules/orders/service";
import { ApiError, appRoute, refreshAdmin } from "@/modules/mobile/api";
import { findOrder, loadOrder } from "@/modules/mobile/orders";

/** multipart/form-data: file (jpg, png, webp, gif or pdf, up to 20 MB), note? */
export const POST = appRoute<{ id: string }>("orders.edit", async ({ admin, request }, { id }) => {
  const order = await findOrder(id);
  const form = await request.formData().catch(() => null);
  const file = form?.get("file") ?? null;
  if (!isFile(file)) throw new ApiError(422, "Choose the proof image or PDF.", { file: ["Choose the proof image or PDF."] });
  const note = String(form?.get("note") ?? "").trim().slice(0, 500) || null;
  try {
    await addOrderProof(order, file, note, admin.name);
  } catch (e) {
    if (e instanceof UploadError) throw new ApiError(422, e.message, { file: [e.message] });
    throw e;
  }
  refreshAdmin(order.id);
  return { data: await loadOrder(id, publicOrigin(request.headers)) };
});
