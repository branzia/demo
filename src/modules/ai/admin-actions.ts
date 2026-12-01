"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireAdmin } from "@/modules/team/access";
import type { FormState } from "@/modules/team/schemas";
import { AI_PERMISSION } from "./oauth";
import { visibleTokens } from "./connections";

/** Remove one app's access for one admin: every token it holds stops working at once. */
export async function disconnectApp(adminId: number, clientId: string): Promise<FormState> {
  const viewer = await requireAdmin(AI_PERMISSION);
  const { count } = await db.oAuthToken.updateMany({
    where: { ...visibleTokens(viewer), adminId, clientId },
    data: { revokedAt: new Date() },
  });
  if (!count) return { error: "That connection was already removed." };
  revalidatePath("/admin/settings/ai-assistant");
  return { ok: "App disconnected" };
}
