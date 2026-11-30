import type { ReactNode } from "react";
import { DocumentIcon, ExclamationCircleIcon, FilmIcon, PhotoIcon } from "@heroicons/react/24/outline";
import { Badge } from "@/components/ui";
import { money, type Tone } from "@/modules/whatsapp/labels";
import type { Preview } from "@/modules/whatsapp/render";

/** Building blocks shared by the WhatsApp pages. No hooks: usable from server and client components. */

export function ToneBadge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <Badge tone={tone}>{children}</Badge>;
}

/** *bold*, _italic_ and ~strike~ like WhatsApp, with line breaks. */
function formatted(text: string) {
  const parts: ReactNode[] = [];
  text.split("\n").forEach((line, li) => {
    if (li) parts.push(<br key={`br${li}`} />);
    const re = /\*(.+?)\*|_(.+?)_|~(.+?)~/g;
    let last = 0;
    let m: RegExpExecArray | null;
    let k = 0;
    while ((m = re.exec(line))) {
      if (m.index > last) parts.push(line.slice(last, m.index));
      parts.push(m[1] ? <strong key={`${li}-${k++}`}>{m[1]}</strong> : m[2] ? <em key={`${li}-${k++}`}>{m[2]}</em> : <s key={`${li}-${k++}`}>{m[3]}</s>);
      last = m.index + m[0].length;
    }
    if (last < line.length) parts.push(line.slice(last));
  });
  return parts;
}

const timeNow = () => new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }).format(new Date());

/** WhatsApp-style chat bubble for a template. WhatsApp's own chat colours, not the shop theme. */
export function MessagePreview({ preview, mediaUrl, time }: { preview: Preview | null; mediaUrl?: string | null; time?: string }) {
  const MediaIcon = preview?.media === "video" ? FilmIcon : preview?.media === "document" ? DocumentIcon : PhotoIcon;
  return (
    <div className="rounded-2xl bg-[#efeae2] p-4">
      {preview ? (
        <div className="max-w-[300px] overflow-hidden rounded-xl rounded-tl-sm bg-white shadow-sm">
          {preview.media &&
            (mediaUrl && preview.media === "image" ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={mediaUrl} alt="" className="max-h-48 w-full object-cover" />
            ) : (
              <div className="flex h-28 items-center justify-center bg-gray-100 text-gray-400">
                <MediaIcon className="size-8" />
              </div>
            ))}
          <div className="space-y-1 px-3 pt-2 pb-1.5 text-[13.5px] leading-snug text-gray-900">
            {preview.header && <p className="font-semibold">{formatted(preview.header)}</p>}
            <p className="break-words">{formatted(preview.body)}</p>
            {preview.footer && <p className="text-xs text-gray-500">{preview.footer}</p>}
            <p className="text-end text-[10px] text-gray-400">{time ?? timeNow()}</p>
          </div>
          {preview.buttons.map((b, i) => (
            <div key={i} className="border-t border-black/5 py-2 text-center text-[13px] font-medium text-sky-600">
              {b}
            </div>
          ))}
        </div>
      ) : (
        <p className="py-8 text-center text-sm text-gray-500">Choose a template to see the message.</p>
      )}
    </div>
  );
}

export type SummaryData = {
  audience: { selected: number; eligible: number; noConsent: number; optedOut: number; invalid: number; recentlySent: number };
  estimate: { recipients: number; rate: number; subtotal: number; tax: number; total: number; taxPercent: number; currency: string };
};

/** Who will get the broadcast and what it should cost. */
export function AudienceSummary({ summary, problems = [], dailyRoom = null }: { summary: SummaryData; problems?: string[]; dailyRoom?: number | null }) {
  const a = summary.audience;
  const e = summary.estimate;
  const left = [
    ["noConsent", "no WhatsApp permission yet"],
    ["optedOut", "opted out"],
    ["invalid", "not on WhatsApp"],
    ["recentlySent", "got this template recently"],
  ] as const;
  const fmt = (n: number) => n.toLocaleString("en-IN");
  return (
    <div className="space-y-4 text-sm">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium tracking-wide text-gray-500 uppercase">Will receive it</p>
          <p className="text-3xl font-bold text-gray-900 tabular-nums">{fmt(a.eligible)}</p>
        </div>
        <p className="pb-1 text-xs text-gray-500">of {fmt(a.selected)} selected</p>
      </div>
      {left.some(([k]) => a[k] > 0) && (
        <ul className="space-y-1 rounded-xl bg-gray-50 px-3 py-2.5 text-xs text-gray-600">
          {left.map(([k, label]) =>
            a[k] > 0 ? (
              <li key={k} className="flex items-center justify-between gap-2">
                <span>Left out: {label}</span>
                <span className="font-semibold tabular-nums">{fmt(a[k])}</span>
              </li>
            ) : null,
          )}
        </ul>
      )}
      {dailyRoom !== null && a.eligible > dailyRoom && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          WhatsApp lets this number reach {fmt(dailyRoom)} more people today. The rest will go out automatically as the limit frees up.
        </p>
      )}
      <div className="rounded-xl border border-black/6">
        <div className="flex items-center justify-between border-b border-black/6 px-3 py-2">
          <span className="text-xs font-semibold tracking-wide text-gray-500 uppercase">Estimated cost</span>
          <span className="text-base font-bold text-gray-900">{money(e.total, e.currency)}</span>
        </div>
        <dl className="space-y-1 px-3 py-2 text-xs text-gray-600">
          <div className="flex justify-between gap-2">
            <dt>
              {fmt(e.recipients)} × {money(e.rate, e.currency, 4)}
            </dt>
            <dd className="tabular-nums">{money(e.subtotal, e.currency)}</dd>
          </div>
          <div className="flex justify-between gap-2 border-t border-black/5 pt-1">
            <dt>Tax ({Number(e.taxPercent.toFixed(2))}%)</dt>
            <dd className="tabular-nums">{money(e.tax, e.currency)}</dd>
          </div>
        </dl>
        <p className="border-t border-black/6 px-3 py-2 text-[11px] text-gray-400">Charged by Meta only for messages that are delivered.</p>
      </div>
      {problems.length > 0 && (
        <ul className="space-y-1 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
          {problems.map((p) => (
            <li key={p} className="flex gap-1.5">
              <ExclamationCircleIcon className="size-4 shrink-0" /> {p}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
