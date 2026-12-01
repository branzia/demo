import * as z from "zod";
import { rateLimit } from "@/lib/rate-limit";
import { publicOrigin } from "@/modules/ai/oauth";
import { clientIp } from "@/modules/ai/request";
import { ApiError, body, json } from "@/modules/mobile/api";
import { consumePairingCode, issueAppToken } from "@/modules/mobile/pairing";
import { userPayload } from "@/modules/mobile/user";

/** Sign the app in with the QR code from Settings → Mobile app: POST {code, device?} → {token, user}. */
export async function POST(request: Request) {
  const limit = rateLimit(`app-pair:${clientIp(request)}`, 10, 60);
  if (!limit.ok) return json({ message: "Too many tries. Wait a minute and scan a new code." }, 429);
  try {
    const data = await body(request, z.object({ code: z.string().min(1, "Scan the QR code first.").max(64), device: z.string().trim().max(80).optional() }));
    const admin = await consumePairingCode(data.code);
    if (!admin) return json({ message: "This code has expired or was already used. Show a new QR code in the admin panel." }, 422);
    if (!admin.isActive) return json({ message: "This account cannot use the shop app." }, 403);
    const token = await issueAppToken(admin.id, data.device || "phone");
    return json({ token, user: await userPayload(admin, publicOrigin(request.headers)) });
  } catch (e) {
    if (e instanceof ApiError) return json({ message: e.message, errors: e.errors }, e.status);
    throw e;
  }
}
