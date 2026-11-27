import "server-only";
import { esc } from "@/lib/mail";
import type { Settings } from "@/modules/settings/defaults";
import { themeColors, type ThemeColors } from "@/modules/settings/theme-colors";

/**
 * The branded email frame and its building blocks (button, details table, order items),
 * the same layout as the original shop's emails. Emails can't use CSS variables, so the
 * colours are read from the theme (src/app/theme.css) plus the shop's overrides in Settings.
 */

export const appUrl = () => (process.env.APP_URL || "http://localhost:3000").replace(/\/+$/, "");
export const absUrl = (path: string) => (/^https?:\/\//i.test(path) ? path : `${appUrl()}${path.startsWith("/") ? "" : "/"}${path}`);

/** Mix a #rrggbb colour with white: amount 0 = the colour, 1 = white. */
export function tint(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.round(c + (255 - c) * amount);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(mix);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

export type MailTheme = ThemeColors & { soft: string; divider: string };

export function mailTheme(s: Settings): MailTheme {
  const c = themeColors(s);
  return { ...c, soft: tint(c.secondary, 0.94), divider: tint(c.line, 0.4) };
}

/** Multi-line text → escaped HTML with <br>. */
export const html = (text: string) => esc(text).replace(/\r?\n/g, "<br>");

export function button(t: MailTheme, url: string, label: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 6px;"><tr><td style="border-radius:10px;background:${t.primary};"><a href="${esc(url)}" style="display:inline-block;padding:12px 22px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:10px;">${esc(label)}</a></td></tr></table>`;
}

/** Label / value rows; empty values are skipped. */
export function details(t: MailTheme, rows: Record<string, string | number | null | undefined>): string {
  const filled = Object.entries(rows).filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== "");
  if (!filled.length) return "";
  const tr = filled
    .map(([label, value], i) => {
      const top = i ? `border-top:1px solid ${t.divider};` : "";
      return `<tr><td valign="top" style="padding:9px 14px;width:34%;font-size:13px;color:${t.muted};${top}">${esc(label)}</td><td valign="top" style="padding:9px 14px;font-size:14px;color:${t.ink};${top}">${html(String(value))}</td></tr>`;
    })
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0;border:1px solid ${t.line};border-radius:12px;border-collapse:separate;">${tr}</table>`;
}

/** A tinted note box (how to pay, designer's note…). */
export function note(t: MailTheme, inner: string, tone: "soft" | "warm" = "soft"): string {
  const [bg, border] = tone === "warm" ? [tint(t.accent, 0.9), tint(t.accent, 0.65)] : [t.soft, t.line];
  return `<div style="margin:18px 0;padding:14px 16px;border-radius:12px;background:${bg};border:1px solid ${border};font-size:14px;">${inner}</div>`;
}

export const h1 = (t: MailTheme, text: string, size = 22) => `<h1 style="margin:0 0 10px;font-size:${size}px;color:${t.secondary};">${esc(text)}</h1>`;
export const p = (inner: string, extra = "") => `<p style="margin:0;${extra}">${inner}</p>`;
export const small = (t: MailTheme, inner: string) => `<p style="margin:14px 0 0;font-size:13px;color:${t.muted};">${inner}</p>`;

export type OrderForMail = {
  items: { name: string; summary: string | null; notes: string | null; quantity: number; price: unknown }[];
  subtotal: unknown;
  discount: unknown;
  couponCode: string | null;
  deliveryFee: unknown;
  codFee: unknown;
  designFee: unknown;
  total: unknown;
  hasQuote: boolean;
};

/** Items and totals of an order. */
export function orderItems(t: MailTheme, order: OrderForMail, deliveryLabel: string, inr: (n: unknown) => string): string {
  const rows = order.items
    .map((item, i) => {
      const top = i ? `border-top:1px solid ${t.divider};` : "";
      const name = item.quantity > 1 ? `${item.name} × ${item.quantity}` : item.name;
      return `<tr><td valign="top" style="padding:12px 14px;${top}"><div style="font-size:14px;font-weight:600;color:${t.ink};">${esc(name)}</div>${
        item.summary ? `<div style="font-size:13px;color:${t.muted};">${esc(item.summary)}</div>` : ""
      }${item.notes ? `<div style="font-size:13px;color:${t.muted};">Notes: ${esc(item.notes)}</div>` : ""}</td><td valign="top" align="right" style="padding:12px 14px;white-space:nowrap;font-size:14px;color:${t.ink};${top}">${
        item.price === null ? "Quote" : esc(inr(item.price))
      }</td></tr>`;
    })
    .join("");

  const totals: [string, string][] = [["Subtotal", inr(order.subtotal)]];
  if (Number(order.discount) > 0) totals.push([`Coupon ${order.couponCode ?? ""}`.trim(), `−${inr(order.discount)}`]);
  if (Number(order.designFee) > 0) totals.push(["Design fee", inr(order.designFee)]);
  totals.push([`Delivery · ${deliveryLabel}`, Number(order.deliveryFee) > 0 ? inr(order.deliveryFee) : "Free"]);
  if (Number(order.codFee) > 0) totals.push(["Cash on delivery fee", inr(order.codFee)]);

  const totalRows = totals
    .map(([label, value], i) => {
      const first = i === 0 ? `border-top:1px solid ${t.line};padding-top:12px;` : "";
      return `<tr><td style="padding:6px 14px;font-size:13px;color:${t.muted};${first}">${esc(label)}</td><td align="right" style="padding:6px 14px;font-size:13px;color:${t.ink};${first}">${esc(value)}</td></tr>`;
    })
    .join("");

  const quote = order.hasQuote ? ` <span style="font-weight:400;font-size:13px;color:${t.muted};">+ quote items</span>` : "";
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0;border:1px solid ${t.line};border-radius:12px;border-collapse:separate;">${rows}${totalRows}<tr><td style="padding:8px 14px 14px;font-size:15px;font-weight:700;color:${t.secondary};">Total</td><td align="right" style="padding:8px 14px 14px;font-size:15px;font-weight:700;color:${t.secondary};white-space:nowrap;">${esc(inr(order.total))}${quote}</td></tr></table>`;
}

/** The whole email: brand header, body, "Questions?" strip and footer. */
export function layout(s: Settings, t: MailTheme, opts: { preheader?: string; content: string; helpStrip?: boolean }): string {
  const home = appUrl();
  const logo = s.logo
    ? `<td width="52" valign="middle"><img src="${esc(absUrl(s.logo))}" width="44" height="44" alt="" style="display:block;border-radius:10px;background:#fff;object-fit:contain;"></td>`
    : "";
  const help: string[] = [];
  if (s.whatsapp) help.push(`<a href="https://wa.me/${esc(s.whatsapp.replace(/\D/g, ""))}" style="color:${t.secondary};">WhatsApp us</a>`);
  if (s.mobile) help.push(`Call <a href="tel:${esc(s.mobile.replace(/\s+/g, ""))}" style="color:${t.secondary};">${esc(s.mobile)}</a>`);
  if (s.email) help.push("or just reply to this email");
  const strip =
    opts.helpStrip !== false && help.length
      ? `<tr><td style="background:${t.soft};padding:18px 28px;border:1px solid ${t.line};border-top:0;font-size:14px;line-height:1.6;color:${t.secondary};"><strong>Questions?</strong> ${help.join("&nbsp;·&nbsp; ")}</td></tr>`
      : "";

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(s.store_name)}</title></head>
<body style="margin:0;padding:0;background:${t.surface};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:${t.ink};-webkit-font-smoothing:antialiased;">
${opts.preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(opts.preheader)}</div>` : ""}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${t.surface};"><tr><td align="center" style="padding:28px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;">
<tr><td style="background:${t.secondary};border-radius:18px 18px 0 0;padding:22px 28px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${logo}<td valign="middle" style="${logo ? "padding-left:12px;" : ""}">
<a href="${esc(home)}" style="color:#ffffff;text-decoration:none;font-size:19px;font-weight:700;letter-spacing:.2px;">${esc(s.store_name)}</a>
${s.tagline ? `<div style="color:${t.accent};font-size:12px;margin-top:2px;">${esc(s.tagline)}</div>` : ""}
</td></tr></table></td></tr>
<tr><td style="background:${t.card};padding:30px 28px;border-left:1px solid ${t.line};border-right:1px solid ${t.line};${strip ? "" : `border-bottom:1px solid ${t.line};border-radius:0 0 18px 18px;`}font-size:15px;line-height:1.6;">${opts.content}</td></tr>
${strip}
<tr><td style="padding:18px 28px 0;font-size:12px;line-height:1.6;color:${t.muted};text-align:center;">${esc(s.store_name)}${s.address ? ` · ${esc(s.address)}` : ""}<br><a href="${esc(home)}" style="color:${t.muted};">${esc(home.replace(/^https?:\/\//, ""))}</a></td></tr>
</table></td></tr></table>
</body>
</html>`;
}

/** Plain-text version for mail clients that don't show HTML. */
export function plain(s: Settings, lines: (string | null | undefined | false)[]): string {
  const help = [s.whatsapp && `WhatsApp: https://wa.me/${s.whatsapp.replace(/\D/g, "")}`, s.mobile && `Call: ${s.mobile}`].filter(Boolean).join(" · ");
  const body = lines.filter((l): l is string => typeof l === "string");
  return [...body, "", "--", help ? `Questions? ${help}` : null, `${s.store_name}${s.address ? ` · ${s.address}` : ""}`, appUrl()]
    .filter((l) => l !== null)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");
}
