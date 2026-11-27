import type { Settings } from "@/modules/settings/defaults";

const HEX = /^#[0-9a-fA-F]{6}$/;

/**
 * Colours saved in Admin → Settings → General → Brand override the theme
 * tokens (src/app/theme.css). Blank settings keep the theme's own colours.
 */
export function BrandStyle({ settings }: { settings: Pick<Settings, "brand_color" | "accent_color"> & Partial<Pick<Settings, "secondary_color">> }) {
  const vars = [
    ["--color-primary", settings.brand_color],
    ["--color-accent", settings.accent_color],
    ["--color-secondary", settings.secondary_color],
  ]
    .filter(([, v]) => v && HEX.test(v))
    .map(([k, v]) => `${k}:${v}`);
  return vars.length ? <style>{`:root{${vars.join(";")}}`}</style> : null;
}
