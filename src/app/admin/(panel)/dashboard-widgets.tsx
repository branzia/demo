"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { ArrowDownTrayIcon, ChatBubbleOvalLeftIcon, ClipboardDocumentIcon, ShareIcon } from "@heroicons/react/20/solid";
import { GlobeAltIcon } from "@heroicons/react/24/outline";
import { cx } from "@/components/ui";

const CARD = "rounded-2xl border border-black/6 bg-white/80 backdrop-blur-xl shadow-[0_1px_2px_rgba(23,33,31,0.05)]";
const inr = (v: number) => "₹" + Math.round(v).toLocaleString("en-IN");

type Point = { label: string; day: string; orders: number; revenue: number };

/** Sales bar chart with an Orders / Revenue switch (which doubles as the legend) and 7D / 14D / 30D range. */
export function SalesChart({ points, days, range }: { points: Point[]; days: number; range: string }) {
  const [metric, setMetric] = useState<"orders" | "revenue">("orders");
  const [hover, setHover] = useState<number | null>(null);

  const values = points.map((p) => p[metric]);
  const rawMax = Math.max(0, ...values);
  const max = rawMax <= 0 ? 4 : metric === "orders" ? Math.ceil(rawMax * 1.15) : rawMax * 1.15;
  const fmt = (v: number) => (metric === "revenue" ? inr(v) : String(Math.round(v)));
  const step = Math.ceil(points.length / 7);
  const totalOrders = points.reduce((s, p) => s + p.orders, 0);
  const totalRevenue = points.reduce((s, p) => s + p.revenue, 0);

  return (
    <section className={cx(CARD, "p-5")}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="text-base font-semibold text-gray-900">Sales</h3>
          <p className="text-xs text-gray-500">Last {days} days · {range}</p>
        </div>
        <div className="inline-flex self-start rounded-xl bg-gray-100 p-1" role="group" aria-label="Date range">
          {[7, 14, 30].map((d) => (
            <Link
              key={d}
              href={`/admin?days=${d}`}
              scroll={false}
              title={`Last ${d} days`}
              className={cx("rounded-lg px-3 py-1 text-xs font-semibold transition", days === d ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-800")}
            >
              {d}D
            </Link>
          ))}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 sm:max-w-md">
        {(["orders", "revenue"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMetric(m)}
            className={cx("rounded-xl border px-3 py-2.5 text-left transition", metric === m ? "border-gray-900/80 bg-white" : "border-black/6 hover:border-black/15")}
          >
            <span className="flex items-center gap-1.5 text-xs font-medium text-gray-500">
              <span className={cx("size-2 rounded-full", m === "orders" ? "bg-sky-500" : "bg-primary-500")} />
              {m === "orders" ? "Orders" : "Revenue"}
            </span>
            <span className="mt-0.5 block text-lg font-bold tabular-nums text-gray-900">{m === "orders" ? totalOrders.toLocaleString("en-IN") : inr(totalRevenue)}</span>
          </button>
        ))}
      </div>

      <div className="relative mt-6 flex gap-3">
        <div className="flex h-52 w-14 shrink-0 flex-col justify-between pb-6 text-right text-[11px] tabular-nums text-gray-400">
          {[max, max / 2, 0].map((t, i) => (
            <span key={i}>{fmt(t)}</span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1">
          <div className="pointer-events-none absolute inset-x-0 top-0 flex h-[184px] flex-col justify-between">
            <div className="border-t border-dashed border-gray-200" />
            <div className="border-t border-dashed border-gray-200" />
            <div className="border-t border-gray-200" />
          </div>
          <div className="relative flex h-[184px] items-end gap-[3px]" onMouseLeave={() => setHover(null)}>
            {values.map((v, i) => (
              <div key={`${metric}-${i}`} className="relative flex h-full flex-1 items-end" onMouseEnter={() => setHover(i)}>
                <div
                  className={cx(
                    "w-full rounded-t-[3px] transition-all duration-300",
                    metric === "orders" ? "bg-sky-500" : "bg-primary-500",
                    hover !== null && hover !== i && "opacity-40",
                  )}
                  style={{ height: `${v > 0 ? Math.max(3, (v / max) * 100) : 0}%` }}
                />
                {hover === i && (
                  <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-gray-900 px-2.5 py-1.5 text-xs text-white shadow-lg">
                    <span className="block text-[11px] text-white/60">{points[i].day}</span>
                    <span className="font-semibold">{fmt(v)}</span>
                    {metric === "orders" && <span className="text-white/60">{v === 1 ? " order" : " orders"}</span>}
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className="mt-2 flex h-4 gap-[3px] text-[11px] text-gray-400">
            {points.map((p, i) => (
              <div key={i} className="relative flex-1">
                {(i % step === 0 || i === points.length - 1) && <span className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap">{p.label}</span>}
              </div>
            ))}
          </div>
          {totalOrders === 0 && (
            <div className="absolute inset-x-0 top-0 flex h-[184px] items-center justify-center">
              <div className="rounded-xl bg-white/90 px-4 py-3 text-center shadow-sm ring-1 ring-black/5">
                <p className="text-sm font-semibold text-gray-900">No orders in this period</p>
                <p className="text-xs text-gray-500">Share the website link to bring in online orders.</p>
              </div>
            </div>
          )}
        </div>
      </div>
      <p className="mt-3 text-[11px] text-gray-400">Counts every order except cancelled ones. Days are in IST.</p>
    </section>
  );
}

/** Website link: copy, WhatsApp, share and a printable QR code. */
export function WebsiteCard({ shopName, siteUrl, products, hours }: { shopName: string; siteUrl: string; products: number; hours: string }) {
  const [copied, setCopied] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (canvas.current) QRCode.toCanvas(canvas.current, siteUrl, { width: 76, margin: 0, color: { dark: "#111827", light: "#ffffff" } });
  }, [siteUrl]);

  const download = async () => {
    const url = await QRCode.toDataURL(siteUrl, { width: 600, margin: 2, color: { dark: "#111827", light: "#ffffff" } });
    const a = document.createElement("a");
    a.href = url;
    a.download = `${shopName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-qr.png`;
    a.click();
  };

  return (
    <section className={cx(CARD, "overflow-hidden")}>
      <div className="flex items-center gap-3 p-5">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-600 ring-1 ring-primary-600/10">
          <GlobeAltIcon className="size-6" />
        </span>
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-gray-900">{shopName}</h3>
          <p className="text-xs text-gray-500">{products.toLocaleString("en-IN")} {products === 1 ? "product" : "products"} online · {hours}</p>
        </div>
      </div>
      <div className="px-5">
        <div className="flex items-center gap-2 rounded-xl bg-gray-50 py-1.5 pl-3 pr-1.5 ring-1 ring-black/5">
          <span className="min-w-0 flex-1 truncate font-mono text-xs text-gray-600">{siteUrl.replace(/^https?:\/\//, "")}</span>
          <button
            type="button"
            onClick={() => navigator.clipboard.writeText(siteUrl).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); })}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-gray-700 ring-1 ring-black/10 hover:bg-gray-50"
          >
            <ClipboardDocumentIcon className="size-3.5" />
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(`Shop online from ${shopName}: ${siteUrl}`)}`}
            target="_blank"
            rel="noopener"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200/70 hover:bg-emerald-100"
          >
            <ChatBubbleOvalLeftIcon className="size-4" /> WhatsApp
          </a>
          <button
            type="button"
            onClick={() => {
              // Phones share natively; desktops fall back to a Facebook share window.
              if (navigator.share) navigator.share({ title: shopName, url: siteUrl }).catch(() => {});
              else window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(siteUrl)}`, "_blank", "noopener");
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-gray-700 ring-1 ring-black/10 hover:bg-gray-50"
          >
            <ShareIcon className="size-4" /> Share
          </button>
        </div>
      </div>
      <div className="mt-5 flex items-center gap-4 border-t border-black/6 bg-gray-50/70 px-5 py-4">
        <div className="shrink-0 rounded-xl bg-white p-1.5 shadow-sm ring-1 ring-black/5">
          <canvas ref={canvas} width={76} height={76} className="size-[76px]" aria-label="QR code for the website" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-gray-800">Print &amp; share</p>
          <p className="mt-0.5 text-[11px] leading-snug text-gray-500">Put it on the counter, visiting cards and bills.</p>
          <button type="button" onClick={download} className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-primary-600 hover:text-primary-700">
            <ArrowDownTrayIcon className="size-3.5" /> Download QR
          </button>
        </div>
      </div>
    </section>
  );
}
