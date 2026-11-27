import type { Settings } from "@/modules/settings/defaults";
import { formatInr } from "@/modules/catalog/pricing";

type CodSettings = Pick<Settings, "cod_enabled" | "cod_methods" | "cod_min" | "cod_max" | "cod_pincodes" | "cod_fee">;
type T = (key: "cod_unavailable" | "cod_pickup" | "cod_not_for_method" | "cod_min" | "cod_max" | "cod_pincode", vars?: Record<string, string | number>) => string;

export type CodCheck = { ok: boolean; reason: string; fee: number };

/**
 * Can this order be paid by Cash on Delivery? Rules from Settings → Payments:
 * on/off, which delivery methods, min / max order value, allowed pincodes.
 */
export function checkCod(s: CodSettings, t: T, deliveryMethod: string, total: number, pincode: string | null): CodCheck {
  const no = (reason: string): CodCheck => ({ ok: false, reason, fee: 0 });

  if (!s.cod_enabled) return no(t("cod_unavailable"));
  if (!(s.cod_methods ?? []).includes(deliveryMethod)) return no(deliveryMethod === "pickup" ? t("cod_pickup") : t("cod_not_for_method"));
  const min = Number(s.cod_min || 0);
  const max = Number(s.cod_max || 0);
  if (min && total < min) return no(t("cod_min", { amount: formatInr(min) }));
  if (max && total > max) return no(t("cod_max", { amount: formatInr(max) }));
  const pins = String(s.cod_pincodes ?? "")
    .split(/[\s,]+/)
    .filter(Boolean);
  if (pins.length && pincode && !pins.includes(pincode.trim())) return no(t("cod_pincode", { pin: pincode }));

  return { ok: true, reason: "", fee: Number(s.cod_fee || 0) };
}
