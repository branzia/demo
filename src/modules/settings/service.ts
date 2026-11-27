import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import { SETTING_DEFAULTS, type SettingKey, type Settings } from "./defaults";

/** All settings: defaults overlaid with the saved values. Read once per request. */
export const getSettings = cache(async (): Promise<Settings> => {
  const rows = await db.setting.findMany();
  const saved = Object.fromEntries(
    rows.filter((r) => r.key in SETTING_DEFAULTS && r.value !== null).map((r) => [r.key, r.value]),
  );
  return { ...SETTING_DEFAULTS, ...saved } as Settings;
});

export async function getSetting<K extends SettingKey>(key: K): Promise<Settings[K]> {
  return (await getSettings())[key];
}

/** Save some settings. Unknown keys are ignored. */
export async function saveSettings(values: Partial<Settings>): Promise<void> {
  const entries = Object.entries(values).filter(([k]) => k in SETTING_DEFAULTS);
  await db.$transaction(
    entries.map(([key, value]) =>
      db.setting.upsert({
        where: { key },
        create: { key, value: value as never },
        update: { value: value as never },
      }),
    ),
  );
}

/** Delivery methods that are switched on, with their fees. */
export async function deliveryOptions() {
  const s = await getSettings();
  return (["pickup", "local", "courier"] as const)
    .filter((id) => s[`delivery_${id}_enabled`])
    .map((id) => ({ id, fee: Number(s[`delivery_${id}_fee`] ?? 0), live: id === "courier" && s.delivery_courier_live }));
}
