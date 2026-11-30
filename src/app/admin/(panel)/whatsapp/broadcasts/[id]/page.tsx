import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DocumentDuplicateIcon, PauseIcon, PencilSquareIcon, PlayIcon, XMarkIcon } from "@heroicons/react/20/solid";
import { ChatBubbleLeftRightIcon, CheckIcon, EyeIcon, ForwardIcon, PaperAirplaneIcon, UsersIcon, XCircleIcon } from "@heroicons/react/24/outline";
import type { Prisma } from "@/generated/prisma/client";
import type { WhatsAppRecipientStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { can, requireAdmin } from "@/modules/team/access";
import { audienceOf, dailyRoom, eligibleWhere, problems, refreshStats, summary } from "@/modules/whatsapp/campaigns";
import { cancelCampaignNow, duplicateCampaignNow, launchCampaign, pauseCampaignNow, resumeCampaignNow } from "@/modules/whatsapp/admin-actions";
import { acceptedCount, CAMPAIGN_STATUS, deliveryRate, isEditable, isFinished, money, progressPercent, RECIPIENT_STATUS, withTax } from "@/modules/whatsapp/labels";
import { preview, type Variables } from "@/modules/whatsapp/render";
import { cx, PageHeader, Table, ButtonLink } from "@/components/ui";
import { StatTile } from "@/components/admin/stat-tile";
import { ActionModal } from "@/components/admin/action-modal";
import { FilterMenu } from "@/components/admin/filter-menu";
import { TablePagination, TableSearch } from "@/components/admin/list-toolbar";
import { card } from "@/components/admin/social";
import { AudienceSummary, MessagePreview, ToneBadge } from "@/components/admin/whatsapp";
import { ago } from "@/components/admin/time";
import { AutoRefresh, SavedToast, WhenFields } from "./view-client";
import { like } from "@/lib/search";

export const metadata: Metadata = { title: "Broadcast" };

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
const full = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" });
const short = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" });
/** value for <input type="datetime-local"> in IST */
const localInput = (d: Date) => new Date(d.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 16);
/** Send modal defaults: its future schedule, else the next full hour + 1. */
function sendDefaults(scheduledAt: Date | null) {
  const later = Boolean(scheduledAt && scheduledAt.getTime() > Date.now());
  return { later, at: localInput(later ? scheduledAt! : new Date(Math.ceil(Date.now() / 3_600_000) * 3_600_000 + 3_600_000)) };
}

export default async function BroadcastPage({ params, searchParams }: PageProps<"/admin/whatsapp/broadcasts/[id]">) {
  const admin = await requireAdmin("whatsapp.view");
  const id = Number((await params).id) || 0;
  const sp = await searchParams;
  let c = await db.whatsAppCampaign.findUnique({ where: { id } });
  if (!c) notFound();
  if (c.status === "sending") {
    await refreshStats(c.id);
    c = await db.whatsAppCampaign.findUniqueOrThrow({ where: { id } });
  }
  const [template, creator] = await Promise.all([
    c.templateId ? db.whatsAppTemplate.findUnique({ where: { id: c.templateId } }) : null,
    c.createdById ? db.admin.findUnique({ where: { id: c.createdById }, select: { name: true } }) : null,
  ]);
  const canEdit = can(admin, "whatsapp.edit");
  const live = c.status === "sending" || c.status === "scheduled";
  const started = Boolean(c.startedAt);

  // a contact to show the message as: the first recipient, else someone in the audience
  const sample =
    (await db.whatsAppCampaignRecipient.findFirst({ where: { campaignId: c.id }, include: { contact: true }, orderBy: { id: "asc" } }))?.contact ??
    (await db.whatsAppContact.findFirst({ where: eligibleWhere(audienceOf(c), null) })) ??
    (await db.whatsAppContact.findFirst());
  const msg = template ? preview(template, (c.variables ?? {}) as Variables, sample) : null;
  const sum = started ? null : await summary({ ...c, template });
  const issues = started ? [] : await problems(c);
  const room = started ? null : await dailyRoom();
  const rate = deliveryRate(c);
  const pct = progressPercent(c);
  const defaults = sendDefaults(c.scheduledAt);
  const launchable = !started && ["draft", "paused", "scheduled"].includes(c.status);

  // recipients table
  const q = one(sp.q)?.trim() ?? "";
  const statusFilter = (one(sp.status) ?? "") as WhatsAppRecipientStatus | "";
  const perPage = [10, 25, 50].includes(Number(sp.perPage)) ? Number(sp.perPage) : 10;
  const page = Math.max(1, Number(sp.page) || 1);
  const digits = q.replace(/\D/g, "");
  const where: Prisma.WhatsAppCampaignRecipientWhereInput = {
    campaignId: c.id,
    ...(statusFilter && statusFilter in RECIPIENT_STATUS && { status: statusFilter }),
    ...(q && { OR: [...(digits ? [{ phoneE164: like(digits) }] : []), { contact: { name: like(q) } }] }),
  };
  const [recipients, recipientTotal] = started
    ? await Promise.all([
        db.whatsAppCampaignRecipient.findMany({ where, include: { contact: { select: { name: true } } }, orderBy: { id: "asc" }, skip: (page - 1) * perPage, take: perPage }),
        db.whatsAppCampaignRecipient.count({ where }),
      ])
    : [[], 0];
  const link = (p: { page?: number; perPage?: number }) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (statusFilter) params.set("status", statusFilter);
    const pp = p.perPage ?? perPage;
    if (pp !== 10) params.set("perPage", String(pp));
    if ((p.page ?? 1) > 1) params.set("page", String(p.page));
    const s = params.toString();
    return `/admin/whatsapp/broadcasts/${c.id}${s ? `?${s}` : ""}`;
  };

  const statusText: Record<typeof c.status, React.ReactNode> = {
    draft: "Draft: review the preview and press “Send broadcast”.",
    scheduled: (
      <>
        Goes out on <span className="font-semibold">{c.scheduledAt ? full.format(c.scheduledAt) : "—"}</span>.
      </>
    ),
    sending: "Sending now: this page updates by itself.",
    paused: c.pausedReason ? `Paused by WhatsApp: ${c.pausedReason}.` : "Paused. Press “Resume” to continue.",
    completed: `Finished ${c.completedAt ? full.format(c.completedAt) : ""}. Delivery and read updates may still come in.`,
    cancelled: `Cancelled ${c.completedAt ? full.format(c.completedAt) : ""}.`,
  };

  return (
    <>
      {live && <AutoRefresh />}
      <SavedToast show={sp.saved === "1"} />
      <PageHeader
        breadcrumbs={[{ label: "Broadcasts", href: "/admin/whatsapp/broadcasts" }, { label: c.name }, { label: "View" }]}
        title={c.name}
        actions={
          canEdit && (
            <>
              {launchable && (
                <ActionModal
                  label="Send broadcast"
                  icon={<PaperAirplaneIcon />}
                  variant="primary"
                  title={`Send “${c.name}”`}
                  submitLabel="Confirm"
                  action={launchCampaign.bind(null, c.id)}
                >
                  {sum && <AudienceSummary summary={sum} problems={issues} dailyRoom={room} />}
                  <WhenFields defaultLater={defaults.later} defaultAt={defaults.at} />
                </ActionModal>
              )}
              {live && (
                <ActionModal label="Pause" icon={<PauseIcon />} title="Pause broadcast" description="Messages already sent stay sent. Nobody else gets it until you resume." submitLabel="Pause" action={pauseCampaignNow.bind(null, c.id)} />
              )}
              {c.status === "paused" && started && (
                <ActionModal label="Resume" icon={<PlayIcon />} title="Resume broadcast" description="Sending continues with everyone who hasn’t received it yet." submitLabel="Resume" action={resumeCampaignNow.bind(null, c.id)} />
              )}
              {!isFinished(c.status) && c.status !== "draft" && (
                <ActionModal
                  label="Cancel broadcast"
                  icon={<XMarkIcon />}
                  variant="danger"
                  title="Cancel broadcast"
                  description="Nobody else will get this broadcast. This can’t be undone."
                  submitLabel="Cancel broadcast"
                  submitVariant="danger"
                  action={cancelCampaignNow.bind(null, c.id)}
                />
              )}
              <ActionModal label="Duplicate" icon={<DocumentDuplicateIcon />} title="Duplicate broadcast" description="A new draft with the same message and audience." submitLabel="Duplicate" action={duplicateCampaignNow.bind(null, c.id)} />
              {!started && isEditable(c.status) && (
                <ButtonLink href={`/admin/whatsapp/broadcasts/${c.id}/edit`} variant="secondary" icon={PencilSquareIcon}>
                  Edit
                </ButtonLink>
              )}
            </>
          )
        }
      />

      <div className="space-y-6">
        <section className={cx(card, "flex flex-wrap items-center gap-4 px-5 py-4")}>
          <ToneBadge tone={CAMPAIGN_STATUS[c.status].tone}>{CAMPAIGN_STATUS[c.status].label}</ToneBadge>
          <p className="min-w-0 flex-1 text-sm text-gray-600">{statusText[c.status]}</p>
          <p className="text-xs text-gray-400">
            {template ? `${template.name} (${template.language})` : "No template"}
            {creator ? ` · by ${creator.name}` : ""}
          </p>
        </section>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_340px] xl:items-start">
          <div className="min-w-0 space-y-6">
            {started ? (
              <>
                <section className={cx(card, "px-5 py-5")}>
                  <div className="flex items-end justify-between">
                    <div>
                      <p className="text-sm font-medium text-gray-600">Progress</p>
                      <p className="text-3xl font-bold text-gray-900 tabular-nums">{pct}%</p>
                    </div>
                    <p className="text-xs text-gray-500">{c.recipientsCount.toLocaleString("en-IN")} recipients</p>
                  </div>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-gray-100">
                    <div className="h-full rounded-full bg-primary-500 transition-all" style={{ width: `${pct}%` }} />
                  </div>
                </section>
                <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
                  <StatTile size="sm" label="Sent" icon={PaperAirplaneIcon} color="indigo" value={acceptedCount(c).toLocaleString("en-IN")} />
                  <StatTile size="sm" label="Delivered" icon={CheckIcon} color="emerald" value={(c.deliveredCount + c.readCount).toLocaleString("en-IN")} sub={rate !== null ? `${rate}% delivery rate` : undefined} />
                  <StatTile size="sm" label="Read" icon={EyeIcon} color="violet" value={c.readCount.toLocaleString("en-IN")} />
                  <StatTile size="sm" label="Failed" icon={XCircleIcon} color="rose" value={c.failedCount.toLocaleString("en-IN")} />
                  <StatTile size="sm" label="Replies" icon={ChatBubbleLeftRightIcon} color="sky" value={c.repliesCount.toLocaleString("en-IN")} />
                  <StatTile size="sm" label="Skipped" icon={ForwardIcon} color="amber" value={c.skippedCount.toLocaleString("en-IN")} sub="Opted out or cancelled" />
                </div>
              </>
            ) : (
              sum && (
                <section className={cx(card, "px-5 py-5")}>
                  <h3 className="mb-3 text-base font-semibold text-gray-900">Who will get it</h3>
                  <AudienceSummary summary={sum} problems={issues} />
                </section>
              )
            )}
          </div>

          <aside className="space-y-6">
            <section className={card}>
              <div className="border-b border-black/6 px-5 py-4">
                <h3 className="text-sm font-semibold text-gray-900">Message</h3>
                {sample && <p className="text-xs text-gray-500">As {sample.name || sample.phoneE164} will see it</p>}
              </div>
              <div className="p-4">
                <MessagePreview preview={msg} mediaUrl={c.headerMediaPath} />
              </div>
            </section>
            {started && (
              <section className={card}>
                <div className="border-b border-black/6 px-5 py-4">
                  <h3 className="text-sm font-semibold text-gray-900">Cost</h3>
                </div>
                <dl className="divide-y divide-black/5 text-sm">
                  <div className="flex justify-between px-5 py-3">
                    <dt className="text-gray-500">Estimated</dt>
                    <dd className="font-medium text-gray-900">{money(withTax(Number(c.estimatedCost), Number(c.taxPercent)), c.currency)}</dd>
                  </div>
                  <div className="flex justify-between px-5 py-3">
                    <dt className="text-gray-500">So far (delivered)</dt>
                    <dd className="font-semibold text-gray-900">{money(withTax(Number(c.actualCost), Number(c.taxPercent)), c.currency)}</dd>
                  </div>
                  <div className="px-5 py-2.5 text-[11px] text-gray-400">Includes {Number(Number(c.taxPercent).toFixed(2))}% tax. Meta bills you directly for delivered messages.</div>
                </dl>
              </section>
            )}
          </aside>
        </div>

        {started && (
          <div>
            <h2 className="mb-4 text-lg font-semibold text-gray-950">Recipients</h2>
            <Table
              toolbar={
                <>
                  <TableSearch q={q} keep={{ status: statusFilter || undefined }} />
                  <FilterMenu active={statusFilter ? 1 : 0} keep={{ q: q || undefined }} resetHref={`/admin/whatsapp/broadcasts/${c.id}`}>
                    <label className="block space-y-2 text-sm font-medium text-gray-950">
                      Status
                      <select name="status" defaultValue={statusFilter} className="block w-full rounded-lg border-0 py-1.5 text-gray-950 shadow-sm ring-1 ring-gray-950/10 focus:ring-2 focus:ring-primary-600">
                        <option value="">All</option>
                        {(Object.keys(RECIPIENT_STATUS) as WhatsAppRecipientStatus[]).map((s) => (
                          <option key={s} value={s}>
                            {RECIPIENT_STATUS[s].label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </FilterMenu>
                </>
              }
              head={["Contact", "Status", "Sent", "Read", "Replied", <span key="c" className="block text-end">Cost</span>]}
              empty={recipients.length ? undefined : "No recipients found"}
              emptyIcon={UsersIcon}
              footer={<TablePagination page={page} perPage={perPage} total={recipientTotal} href={link} />}
            >
              {recipients.map((r) => (
                <tr key={r.id} className="transition hover:bg-gray-50">
                  <td>
                    <span className="font-semibold">{r.contact.name || <span className="text-gray-400">No name</span>}</span>
                    <p className="text-gray-500">{r.phoneE164}</p>
                  </td>
                  <td className="max-w-72 whitespace-normal">
                    <ToneBadge tone={RECIPIENT_STATUS[r.status].tone}>{RECIPIENT_STATUS[r.status].label}</ToneBadge>
                    {r.errorTitle && <p className="mt-1 text-xs text-gray-500">{r.errorTitle}</p>}
                  </td>
                  <td className="text-gray-600">{r.sentAt ? short.format(r.sentAt) : <span className="text-gray-400">—</span>}</td>
                  <td className="text-gray-600">{r.readAt ? short.format(r.readAt) : <span className="text-gray-400">—</span>}</td>
                  <td className="text-gray-600">{r.repliedAt ? ago(r.repliedAt) : <span className="text-gray-400">—</span>}</td>
                  <td className="text-end tabular-nums">{r.billable ? money(Number(r.cost), c.currency, 4) : <span className="text-gray-400">—</span>}</td>
                </tr>
              ))}
            </Table>
          </div>
        )}
        {!started && (
          <p className="text-xs text-gray-400">
            Recipients appear here once the broadcast starts sending. <Link href="/admin/whatsapp/contacts" className="font-semibold text-primary-600">Manage contacts</Link>
          </p>
        )}
      </div>
    </>
  );
}
