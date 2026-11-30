import type { Metadata } from "next";
import Link from "next/link";
import { ArrowPathIcon, ArrowRightIcon, CheckIcon, PlusIcon } from "@heroicons/react/20/solid";
import {
  BanknotesIcon,
  CheckBadgeIcon,
  CheckIcon as CheckOutline,
  DocumentTextIcon,
  ExclamationTriangleIcon,
  EyeIcon,
  MegaphoneIcon,
  PaperAirplaneIcon,
  PauseCircleIcon,
  UsersIcon,
  XCircleIcon,
} from "@heroicons/react/24/outline";
import { ChatBubbleOvalLeftIcon } from "@heroicons/react/24/solid";
import { db } from "@/lib/db";
import { can, requireAdmin } from "@/modules/team/access";
import { syncAccountFromEnv } from "@/modules/whatsapp/account";
import { dailyRoom } from "@/modules/whatsapp/campaigns";
import { WA } from "@/modules/whatsapp/config";
import { syncNow } from "@/modules/whatsapp/admin-actions";
import { CAMPAIGN_STATUS, dailyLimitLabel, deliveryRate, money, progressPercent, qualityBadge } from "@/modules/whatsapp/labels";
import { cx, PageHeader } from "@/components/ui";
import { StatTile } from "@/components/admin/stat-tile";
import { card } from "@/components/admin/social";
import { ActButton } from "@/components/admin/social-client";
import { ToneBadge } from "@/components/admin/whatsapp";

export const metadata: Metadata = { title: "WhatsApp" };

const fmt = (n: number) => n.toLocaleString("en-IN");
const shortDate = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const monthStart = () => {
  const ist = new Date(Date.now() + 5.5 * 3_600_000);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), 1) - 5.5 * 3_600_000);
};

export default async function WhatsAppDashboard() {
  const admin = await requireAdmin("whatsapp.view");
  await syncAccountFromEnv().catch((e) => console.warn("[whatsapp] sync from .env failed:", (e as Error).message)); // picks up a new / changed number
  const canEdit = can(admin, "whatsapp.edit");
  const account = await db.whatsAppAccount.findFirst({ orderBy: { id: "desc" } });
  const connected = account?.status === "connected" && Boolean(account.accessToken);
  const tax = 1 + WA.taxPercent / 100;
  const since = monthStart();

  const [byStatus, contacts, eligible, campaigns, spendRows, monthSpendRows, campaignSpend, campaignMonthSpend, upcoming, attention, rejected, recent, room] = await Promise.all([
    db.whatsAppCampaignRecipient.groupBy({ by: ["status"], _count: { _all: true } }),
    db.whatsAppContact.count(),
    db.whatsAppContact.count({ where: { consentStatus: "opted_in", isInvalid: false } }),
    db.whatsAppCampaign.count(),
    db.whatsAppDailySpend.aggregate({ _sum: { cost: true }, _count: { _all: true } }),
    db.whatsAppDailySpend.aggregate({ where: { day: { gte: since } }, _sum: { cost: true } }),
    db.whatsAppCampaign.findMany({ select: { actualCost: true, taxPercent: true } }),
    db.whatsAppCampaign.findMany({ where: { startedAt: { gte: since } }, select: { actualCost: true, taxPercent: true } }),
    db.whatsAppCampaign.findMany({ where: { status: { in: ["scheduled", "sending"] } }, select: { estimatedCost: true, taxPercent: true } }),
    db.whatsAppCampaign.findMany({ where: { status: "paused", pausedReason: { not: null } }, orderBy: { updatedAt: "desc" }, take: 5 }),
    db.whatsAppTemplate.count({ where: { status: { in: ["REJECTED", "PAUSED", "DISABLED"] } } }),
    db.whatsAppCampaign.findMany({ include: { template: { select: { name: true } } }, orderBy: { id: "desc" }, take: 6 }),
    dailyRoom(),
  ]);
  const n = (...s: string[]) => byStatus.filter((b) => s.includes(b.status)).reduce((t, b) => t + b._count._all, 0);
  const sent = n("sent", "delivered", "read");
  const delivered = n("delivered", "read");
  const read = n("read");
  const failed = n("failed", "unknown");
  const rate = sent + failed > 0 ? Math.round((delivered / (sent + failed)) * 1000) / 10 : null;
  const withTaxSum = (rows: { actualCost?: unknown; estimatedCost?: unknown; taxPercent: unknown }[], key: "actualCost" | "estimatedCost") =>
    rows.reduce((t, r) => t + Number(r[key] ?? 0) * (1 + Number(r.taxPercent) / 100), 0);
  // spend = what Meta billed; until Meta reports, delivery receipts × rate card
  const fromMeta = spendRows._count._all > 0;
  const spend = fromMeta ? Number(spendRows._sum.cost ?? 0) * tax : withTaxSum(campaignSpend, "actualCost");
  const monthSpend = fromMeta ? Number(monthSpendRows._sum.cost ?? 0) * tax : withTaxSum(campaignMonthSpend, "actualCost");
  const upcomingSpend = withTaxSum(upcoming, "estimatedCost");
  const quality = qualityBadge(account?.qualityRating);

  return (
    <div className="w-full pb-24">
      <PageHeader title="WhatsApp" />
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-gray-900">Welcome back, {admin.name.trim() || "there"}</h2>
          <p className="mt-0.5 text-sm text-gray-500">
            {connected
              ? `${fmt(eligible)} ${eligible === 1 ? "customer" : "customers"} can receive your WhatsApp offers.`
              : "WhatsApp isn't connected yet. Once it is, you can send offers to every opted-in customer."}
          </p>
        </div>
        {canEdit && (
          <Link href="/admin/whatsapp/broadcasts/new" className="inline-flex items-center gap-1.5 rounded-xl bg-primary-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary-700">
            <PlusIcon className="size-4" /> New broadcast
          </Link>
        )}
      </div>

      {(attention.length > 0 || rejected > 0 || account?.lastError) && (
        <section className="mb-6 space-y-2">
          {account?.lastError && (
            <div className="flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              <ExclamationTriangleIcon className="size-5 shrink-0" />
              <span className="min-w-0 flex-1">{account.lastError}</span>
            </div>
          )}
          {attention.map((c) => (
            <Link key={c.id} href={`/admin/whatsapp/broadcasts/${c.id}`} className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 transition hover:bg-amber-100/70">
              <PauseCircleIcon className="size-5 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="font-semibold">{c.name}</span> was paused: {c.pausedReason}
              </span>
              <ArrowRightIcon className="size-4 shrink-0" />
            </Link>
          ))}
          {rejected > 0 && (
            <Link href="/admin/whatsapp/templates" className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 transition hover:bg-amber-100/70">
              <DocumentTextIcon className="size-5 shrink-0" />
              <span className="min-w-0 flex-1">
                {rejected} {rejected === 1 ? "template" : "templates"} rejected or paused by WhatsApp
              </span>
              <ArrowRightIcon className="size-4 shrink-0" />
            </Link>
          )}
        </section>
      )}

      <div className="mb-4 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatTile label="Contacts" icon={UsersIcon} color="sky" value={fmt(contacts)} sub={`${fmt(eligible)} can get marketing`} url="/admin/whatsapp/contacts" />
        <StatTile label="Broadcasts" icon={MegaphoneIcon} color="indigo" value={fmt(campaigns)} sub="All time" url="/admin/whatsapp/broadcasts" />
        <StatTile label="Delivery rate" icon={CheckBadgeIcon} color="teal" value={rate !== null ? `${rate}%` : "—"} progress={rate ?? 0} sub={`${fmt(delivered)} delivered of ${fmt(sent + failed)}`} />
        <StatTile label="Spent (incl. tax)" icon={BanknotesIcon} color="amber" value={money(spend, WA.currency)} sub={`${money(monthSpend, WA.currency)} this month · ${fromMeta ? "billed by Meta" : "estimate"}`} />
      </div>
      <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatTile size="sm" label="Messages sent" icon={PaperAirplaneIcon} color="indigo" value={fmt(sent)} />
        <StatTile size="sm" label="Delivered" icon={CheckOutline} color="emerald" value={fmt(delivered)} />
        <StatTile size="sm" label="Read" icon={EyeIcon} color="violet" value={fmt(read)} sub={delivered ? `${Math.round((read / delivered) * 100)}% of delivered` : undefined} />
        <StatTile size="sm" label="Failed" icon={XCircleIcon} color="rose" value={fmt(failed)} />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_340px] xl:items-start">
        <section className={cx(card, "min-w-0 overflow-hidden")}>
          <div className="flex items-center justify-between border-b border-black/6 px-5 py-4">
            <div>
              <h3 className="text-base font-semibold text-gray-900">Recent broadcasts</h3>
              <p className="text-xs text-gray-500">Progress updates as WhatsApp confirms delivery</p>
            </div>
            <Link href="/admin/whatsapp/broadcasts" className="inline-flex items-center gap-1 text-sm font-semibold text-primary-600 hover:text-primary-700">
              All broadcasts <ArrowRightIcon className="size-4" />
            </Link>
          </div>
          {recent.length ? (
            recent.map((c) => {
              const r = deliveryRate(c);
              return (
                <Link key={c.id} href={`/admin/whatsapp/broadcasts/${c.id}`} className="flex items-center gap-4 border-b border-black/5 px-5 py-3.5 transition-colors last:border-0 hover:bg-gray-50/80">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                    <MegaphoneIcon className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-gray-900">{c.name}</p>
                    <p className="truncate text-xs text-gray-500">
                      {c.template?.name ?? "No template"} · {c.status === "scheduled" && c.scheduledAt ? shortDate.format(c.scheduledAt) : `${fmt(c.recipientsCount)} recipients`}
                    </p>
                    {(c.status === "sending" || c.status === "paused") && c.recipientsCount > 0 && (
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-gray-100">
                        <div className="h-full rounded-full bg-primary-500" style={{ width: `${progressPercent(c)}%` }} />
                      </div>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <ToneBadge tone={CAMPAIGN_STATUS[c.status].tone}>{CAMPAIGN_STATUS[c.status].label}</ToneBadge>
                    {r !== null && <span className="text-[11px] text-gray-500">{r}% delivered</span>}
                  </div>
                </Link>
              );
            })
          ) : (
            <div className="px-5 py-12 text-center">
              <MegaphoneIcon className="mx-auto size-7 text-gray-300" />
              <p className="mt-2 text-sm font-medium text-gray-700">No broadcasts yet</p>
              <p className="text-xs text-gray-400">Add contacts, pick an approved template and send your first offer.</p>
            </div>
          )}
        </section>

        <aside className="space-y-6">
          <section className={card}>
            <div className="flex items-center justify-between border-b border-black/6 px-5 py-4">
              <h3 className="text-sm font-semibold text-gray-900">WhatsApp number</h3>
              {connected && canEdit && (
                <ActButton action={syncNow} pendingText="Syncing…" className="inline-flex items-center gap-1 text-xs font-semibold text-primary-600 hover:text-primary-700">
                  <ArrowPathIcon className="size-3.5" /> Sync now
                </ActButton>
              )}
            </div>
            {connected && account ? (
              <>
                <div className="flex items-center gap-3 px-5 py-4">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
                    <ChatBubbleOvalLeftIcon className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-gray-900">{account.verifiedName ?? "WhatsApp Business"}</p>
                    <p className="flex items-center gap-1.5 text-xs text-gray-500">
                      <span className="size-1.5 rounded-full bg-emerald-500" /> {account.displayPhone ?? "Connected"}
                    </p>
                  </div>
                </div>
                <dl className="divide-y divide-black/5 border-t border-black/6 text-sm">
                  <div className="flex items-center justify-between px-5 py-3">
                    <dt className="text-gray-500">Quality</dt>
                    <dd>
                      <ToneBadge tone={quality.tone}>{quality.label}</ToneBadge>
                    </dd>
                  </div>
                  <div className="flex items-center justify-between px-5 py-3">
                    <dt className="text-gray-500">Daily limit</dt>
                    <dd className="font-medium text-gray-900">{dailyLimitLabel(account.messagingLimitTier)}</dd>
                  </div>
                  {room !== null && (
                    <div className="flex items-center justify-between px-5 py-3">
                      <dt className="text-gray-500">Left today</dt>
                      <dd className="font-medium text-gray-900">{fmt(room)} people</dd>
                    </div>
                  )}
                  {upcomingSpend > 0 && (
                    <div className="flex items-center justify-between px-5 py-3">
                      <dt className="text-gray-500">Scheduled spend</dt>
                      <dd className="font-medium text-gray-900">{money(upcomingSpend, WA.currency)}</dd>
                    </div>
                  )}
                </dl>
              </>
            ) : account?.status === "error" ? (
              <p className="px-5 py-4 text-sm text-red-600">{account.lastError || "Connection expired"}: your website team needs to fix this.</p>
            ) : (
              <p className="px-5 py-4 text-sm text-gray-500">Not connected. Your website team will connect your WhatsApp Business number.</p>
            )}
          </section>

          <section className={cx(card, "px-5 py-4")}>
            <h3 className="text-sm font-semibold text-gray-900">Sending rules</h3>
            <ul className="mt-2 space-y-2 text-xs text-gray-600">
              {[
                "Only contacts who agreed to WhatsApp messages get broadcasts.",
                "Anyone who replies STOP is opted out automatically.",
                "Nobody gets the same broadcast twice, or the same template again within a day.",
              ].map((t) => (
                <li key={t} className="flex gap-2">
                  <CheckIcon className="size-4 shrink-0 text-emerald-500" /> {t}
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
