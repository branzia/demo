import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowPathIcon,
  ArrowRightCircleIcon,
  ArrowTopRightOnSquareIcon,
  BanknotesIcon,
  CubeIcon,
  DocumentArrowDownIcon,
  DocumentIcon,
  DocumentTextIcon,
  PencilSquareIcon,
  PhotoIcon,
  XCircleIcon,
  TruckIcon as TruckOutline,
  PrinterIcon as PrinterOutline,
  MapPinIcon as MapPinOutline,
} from "@heroicons/react/24/outline";
import {
  ArrowRightIcon,
  BuildingStorefrontIcon,
  ChatBubbleOvalLeftIcon,
  CheckBadgeIcon,
  CheckIcon,
  ClockIcon,
  CogIcon,
  HandThumbUpIcon,
  MapPinIcon,
  PhoneIcon,
  PhotoIcon as PhotoSolid,
  PrinterIcon,
  ShoppingBagIcon,
  TruckIcon,
  XCircleIcon as XCircleSolid,
  XMarkIcon,
} from "@heroicons/react/16/solid";
import { db } from "@/lib/db";
import type { OrderStatus } from "@/generated/prisma/enums";
import { can, requireAdmin } from "@/modules/team/access";
import { getSettings } from "@/modules/settings/service";
import { formatInr } from "@/modules/catalog/pricing";
import { DELIVERY_LABEL, nextStatus, ORDER_STATUS, PAYMENT_LABEL, paymentLabel } from "@/modules/orders/status";
import { addressLine, flowIndex, fmtDateTime, fmtShort, initials, orderFlow } from "@/modules/customers/orders";
import { advanceOrder, changeOrderStatus, recordPayment, saveOrderNotes, uploadProof } from "@/modules/orders/admin-actions";
import { ActionModal } from "@/components/admin/action-modal";
import { CourierPicker } from "@/components/admin/courier-picker";
import { canBook, collectsCod, loadCourierOrder, parcelFor, shippingEnabled } from "@/modules/shipping/service";
import { bookCourierAction, cancelCourierAction, refreshTrackingAction } from "@/modules/shipping/admin-actions";
import { Dropdown, DropdownLink } from "@/components/admin/dropdown";
import { cx, Field, Input, PageHeader, Select, Textarea, type Icon } from "@/components/ui";
import { ago } from "@/components/admin/time";

export async function generateMetadata({ params }: PageProps<"/admin/orders/[id]">): Promise<Metadata> {
  const order = await db.order.findUnique({ where: { id: Number((await params).id) || 0 }, select: { number: true } });
  return { title: order ? `Order ${order.number}` : "Order" };
}

const card = "rounded-2xl border border-black/6 bg-white/80 shadow-[0_1px_2px_rgba(23,33,31,0.05)] backdrop-blur-xl";

const TONE = {
  gray: "bg-gray-100 text-gray-700 ring-gray-200",
  info: "bg-sky-50 text-sky-700 ring-sky-200",
  primary: "bg-primary-50 text-primary-700 ring-primary-200",
  warning: "bg-amber-50 text-amber-700 ring-amber-200",
  success: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  danger: "bg-rose-50 text-rose-700 ring-rose-200",
  violet: "bg-violet-50 text-violet-700 ring-violet-200",
  indigo: "bg-indigo-50 text-indigo-700 ring-indigo-200",
};

const STATUS_TONE: Record<OrderStatus, keyof typeof TONE> = {
  placed: "warning",
  proof_sent: "info",
  proof_approved: "primary",
  confirmed: "primary",
  processing: "violet",
  ready: "indigo",
  shipped: "indigo",
  delivered: "success",
  cancelled: "danger",
};

const STEP_ICON: Record<OrderStatus, Icon> = {
  placed: ShoppingBagIcon,
  proof_sent: PhotoSolid,
  proof_approved: HandThumbUpIcon,
  confirmed: CheckIcon,
  processing: CogIcon,
  ready: BuildingStorefrontIcon,
  shipped: TruckIcon,
  delivered: CheckBadgeIcon,
  cancelled: XMarkIcon,
};

const PROOF_TONE = { pending: "warning", approved: "success", changes_requested: "danger" } as const;
const PROOF_LABEL = { pending: "Pending", approved: "Approved", changes_requested: "Changes requested" };
const isImage = (p: string) => /\.(jpe?g|png|webp|gif)(\?|$)/i.test(p);

export default async function AdminOrderPage({ params }: PageProps<"/admin/orders/[id]">) {
  const admin = await requireAdmin("orders.view");
  const id = Number((await params).id);
  const order = Number.isInteger(id)
    ? await db.order.findUnique({
        where: { id },
        include: {
          items: { orderBy: { id: "asc" }, include: { product: { select: { image: true, slug: true } } } },
          history: { orderBy: { id: "asc" } },
          proofs: { orderBy: { id: "desc" } },
          customer: { select: { id: true } },
        },
      })
    : null;
  if (!order) notFound();

  const s = await getSettings();
  const canEdit = can(admin, "orders.edit");
  const cancelled = order.status === "cancelled";
  const paid = order.paymentStatus === "paid";
  const flow = orderFlow(order, order.proofs.length > 0);
  const reached = Math.max(0, flowIndex(flow, order.status));
  const next = nextStatus(order.status, order.deliveryMethod);
  const lastProof = order.proofs[0];
  const proofsOn = Boolean(s.feature_proofs) || order.proofs.length > 0;
  const canProof = Boolean(s.feature_proofs) && ["placed", "proof_sent", "proof_approved", "confirmed"].includes(order.status);
  const phone = order.phone.replace(/\D+/g, "").slice(-10);
  const address = addressLine(order.address);
  const mapUrl = address ? `https://www.google.com/maps/search/${encodeURIComponent(address)}` : null;
  const waText = `Hello ${order.customerName}, about your order ${order.number} from ${s.store_name}: `;
  const cancelReason = [...order.history].reverse().find((h) => h.status === "cancelled")?.note;
  const proofUrl = (pid: number) => `/admin/orders/${order.id}/proof/${pid}`;
  const invoiceUrl = `/admin/orders/${order.id}/invoice`;

  const courierOrder = canEdit && canBook(order) ? await loadCourierOrder(order.id) : null;
  const parcel = courierOrder ? await parcelFor(courierOrder) : null;
  const courierOn = shippingEnabled();

  const statusOptions = (Object.keys(ORDER_STATUS) as OrderStatus[]).filter((k) => proofsOn || !ORDER_STATUS[k].proofOnly);

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Orders", href: "/admin/orders" }, { label: order.number }, { label: "View" }]}
        title={`Order ${order.number}`}
        description={`${ORDER_STATUS[order.status].label} · placed ${ago(order.createdAt)}`}
        actions={
          canEdit ? (
            <>
              {next && (
                <ActionModal
                  label={`Mark as: ${ORDER_STATUS[next].label}`}
                  icon={<ArrowRightCircleIcon />}
                  variant="primary"
                  title={`Mark as: ${ORDER_STATUS[next].label}`}
                  description="Are you sure you would like to do this?"
                  action={advanceOrder.bind(null, order.id)}
                />
              )}
              {canProof && (
                <ActionModal
                  label="Upload proof"
                  icon={<PhotoIcon />}
                  variant={order.status === "placed" ? "primary" : "secondary"}
                  submitLabel="Send proof"
                  action={uploadProof.bind(null, order.id)}
                >
                  <Field label="Proof image or PDF" htmlFor="proof-file" required help="JPG, PNG, WebP or PDF, up to 20 MB.">
                    <Input id="proof-file" name="file" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" required />
                  </Field>
                  <Field label="Message to customer" htmlFor="proof-note">
                    <Textarea id="proof-note" name="note" rows={2} className="min-h-0" placeholder="Please check the spelling and phone number" />
                  </Field>
                </ActionModal>
              )}
              {!paid && !cancelled && (
                <ActionModal
                  label={order.paymentMethod === "cod" ? "COD collected" : "Record payment"}
                  icon={<BanknotesIcon />}
                  triggerClassName="bg-green-600! text-white! ring-0! hover:bg-green-500!"
                  submitLabel="Save"
                  action={recordPayment.bind(null, order.id)}
                >
                  <Field label="UPI / bank reference (optional)" htmlFor="pay-ref">
                    <Input id="pay-ref" name="reference" maxLength={191} />
                  </Field>
                </ActionModal>
              )}
              {parcel && (
                <ActionModal
                  label="Book courier"
                  icon={<TruckOutline />}
                  variant={order.status === "processing" ? "primary" : "secondary"}
                  description={`Parcel to ${address ?? "the customer"}${collectsCod(order) ? ` · courier collects ${formatInr(order.total)}` : ""}`}
                  submitLabel="Book & schedule pickup"
                  action={bookCourierAction.bind(null, order.id)}
                >
                  <CourierPicker orderId={order.id} parcel={parcel} />
                </ActionModal>
              )}
              {order.courierLabelUrl && (
                <a href={order.courierLabelUrl} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-sm font-semibold text-gray-950 shadow-sm ring-1 ring-gray-950/10 hover:bg-gray-50">
                  <PrinterOutline className="size-5 text-gray-400" /> Shipping label
                </a>
              )}
              <Dropdown label="More">
                {order.courierAwb && courierOn && (
                  <ActionModal menuItem label="Update tracking" icon={<MapPinOutline />} description="Fetch the latest status from the courier." submitLabel="Update" action={refreshTrackingAction.bind(null, order.id)} />
                )}
                {order.courierAwb && courierOn && order.status !== "delivered" && (
                  <ActionModal
                    menuItem
                    label="Cancel courier booking"
                    icon={<XCircleIcon />}
                    triggerClassName="text-rose-600!"
                    description="The pickup is cancelled. You can book a courier again afterwards."
                    submitLabel="Cancel booking"
                    submitVariant="danger"
                    action={cancelCourierAction.bind(null, order.id)}
                  />
                )}
                <ActionModal menuItem label="Change status" icon={<ArrowPathIcon />} submitLabel="Save" action={changeOrderStatus.bind(null, order.id)}>
                  <Field label="Status" htmlFor="st" required>
                    <Select id="st" name="status" defaultValue={order.status} required>
                      {statusOptions.map((k) => (
                        <option key={k} value={k}>{ORDER_STATUS[k].label}</option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Note" htmlFor="st-note">
                    <Textarea id="st-note" name="note" rows={2} className="min-h-0" />
                  </Field>
                </ActionModal>
                <ActionModal menuItem label="Shop notes" icon={<PencilSquareIcon />} submitLabel="Save" action={saveOrderNotes.bind(null, order.id)}>
                  <Field label="Private notes (customer can’t see)" htmlFor="notes">
                    <Textarea id="notes" name="adminNotes" rows={4} defaultValue={order.adminNotes ?? ""} />
                  </Field>
                </ActionModal>
                <DropdownLink href={invoiceUrl} icon={<DocumentArrowDownIcon />} newTab>Invoice PDF</DropdownLink>
              </Dropdown>
            </>
          ) : (
            <a href={invoiceUrl} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-sm font-semibold text-gray-950 shadow-sm ring-1 ring-gray-950/10 hover:bg-gray-50">
              <DocumentArrowDownIcon className="size-5" /> Invoice PDF
            </a>
          )
        }
      />

      <div className="grid w-full grid-cols-1 gap-6 pb-16 xl:grid-cols-[minmax(0,1fr)_340px] xl:items-start">
        {/* ── Main column ── */}
        <div className="min-w-0 space-y-6">
          {/* Progress */}
          <section className={cx(card, "p-5")}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Pill tone={STATUS_TONE[order.status]} icon={cancelled ? XCircleSolid : STEP_ICON[order.status] ?? ClockIcon}>
                {ORDER_STATUS[order.status].label}
              </Pill>
              <span className="text-2xl font-bold tabular-nums text-gray-900">
                {formatInr(order.total)}
                {order.hasQuote && <span className="ml-1 text-sm font-semibold text-gray-500"> + quote</span>}
              </span>
            </div>

            {cancelled ? (
              <div className="mt-4 flex items-start gap-3 rounded-xl bg-rose-50 px-4 py-3">
                <XCircleIcon className="mt-0.5 size-5 shrink-0 text-rose-600" />
                <div>
                  <p className="text-sm font-semibold text-rose-800">This order was cancelled</p>
                  <p className="mt-0.5 text-sm text-rose-700/90">{cancelReason || "No reason given."}</p>
                </div>
              </div>
            ) : (
              <>
                <ol className={cx("mt-5 grid grid-cols-3 gap-2", flow.length > 6 ? "sm:grid-cols-4 lg:grid-cols-7" : "sm:grid-cols-5")}>
                  {flow.map((step, i) => {
                    const done = i <= reached;
                    const StepIcon = STEP_ICON[step];
                    return (
                      <li key={step}>
                        <div className={cx("h-1.5 rounded-full", done ? "bg-primary-500" : "bg-gray-100")} />
                        <div className="mt-2.5 flex items-center gap-2">
                          <span className={cx("flex size-6 shrink-0 items-center justify-center rounded-full", done ? "bg-primary-600 text-white" : "bg-gray-100 text-gray-400")}>
                            <StepIcon className="size-3.5" />
                          </span>
                          <span className={cx("text-xs font-semibold leading-tight", done ? "text-gray-900" : "text-gray-400")}>{ORDER_STATUS[step].label}</span>
                        </div>
                      </li>
                    );
                  })}
                </ol>
                {order.status === "placed" ? (
                  <p className="mt-4 rounded-xl bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
                    New order — check the details, then <span className="font-semibold">Mark as: Confirmed</span>
                    {s.feature_proofs ? (
                      <>
                        {" "}or <span className="font-semibold">Upload proof</span> if the customer should approve a design first
                      </>
                    ) : null}
                    .
                  </p>
                ) : order.status === "proof_sent" && lastProof?.status === "changes_requested" ? (
                  <p className="mt-4 rounded-xl bg-rose-50 px-4 py-2.5 text-sm text-rose-800">
                    The customer asked for changes — see <span className="font-semibold">Proofs</span> below and upload a new proof.
                  </p>
                ) : order.status === "proof_sent" ? (
                  <p className="mt-4 rounded-xl bg-sky-50 px-4 py-2.5 text-sm text-sky-800">Waiting for the customer to approve the proof.</p>
                ) : next ? (
                  <p className="mt-4 text-xs text-gray-500">
                    Next step: <span className="font-semibold text-gray-700">{ORDER_STATUS[next].label}</span>
                  </p>
                ) : null}
              </>
            )}
          </section>

          {/* Items */}
          <section className={cx(card, "overflow-hidden")}>
            <div className="flex items-center justify-between border-b border-black/6 px-5 py-4">
              <h3 className="text-base font-semibold text-gray-900">Items</h3>
              <span className="text-xs text-gray-500">
                {order.items.length} {order.items.length === 1 ? "item" : "items"}
              </span>
            </div>
            <ul className="divide-y divide-black/5">
              {order.items.map((item) => {
                const files = Array.isArray(item.files) ? (item.files as unknown[]).filter((f): f is string => typeof f === "string") : [];
                return (
                  <li key={item.id} className="flex gap-4 px-5 py-4">
                    {item.product?.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={item.product.image} alt="" loading="lazy" className="size-14 shrink-0 rounded-xl object-cover ring-1 ring-black/5" />
                    ) : (
                      <div className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-gray-100 text-gray-400">
                        <CubeIcon className="size-6" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-sm font-semibold text-gray-900">
                          {item.product?.slug ? (
                            <a href={`/p/${item.product.slug}`} target="_blank" rel="noopener" className="hover:text-primary-600">{item.name}</a>
                          ) : (
                            item.name
                          )}
                        </p>
                        <p className="shrink-0 text-sm font-semibold tabular-nums text-gray-900">{item.price === null ? "Quote" : formatInr(item.price)}</p>
                      </div>
                      <p className="mt-0.5 text-xs text-gray-500">
                        Qty {item.quantity}
                        {item.unitPrice !== null && item.quantity > 1 ? ` × ${formatInr(item.unitPrice)}` : ""}
                        {item.sku ? ` · SKU ${item.sku}` : ""}
                      </p>
                      {(item.summary || item.notes || files.length > 0) && (
                        <dl className="mt-2.5 space-y-1.5 rounded-xl bg-gray-50 px-3 py-2.5 text-xs">
                          {item.summary && (
                            <div className="flex flex-wrap gap-x-2 gap-y-1">
                              <dt className="font-semibold text-gray-700">Choices:</dt>
                              <dd className="min-w-0 whitespace-pre-line text-gray-600">{item.summary}</dd>
                            </div>
                          )}
                          {item.notes && (
                            <div className="flex flex-wrap gap-x-2 gap-y-1">
                              <dt className="font-semibold text-gray-700">Notes:</dt>
                              <dd className="min-w-0 whitespace-pre-line text-gray-600">{item.notes}</dd>
                            </div>
                          )}
                          {files.length > 0 && (
                            <div className="flex flex-wrap items-start gap-x-2 gap-y-1">
                              <dt className="font-semibold text-gray-700">Customer files:</dt>
                              <dd className="flex min-w-0 flex-wrap gap-2">
                                {files.map((f) => (
                                  <a key={f} href={f} target="_blank" rel="noopener" className="group inline-flex items-center gap-1.5 rounded-lg bg-white px-1.5 py-1 ring-1 ring-black/5 hover:ring-primary-300">
                                    {isImage(f) ? (
                                      // eslint-disable-next-line @next/next/no-img-element
                                      <img src={f} alt="" loading="lazy" className="size-8 rounded object-cover" />
                                    ) : (
                                      <DocumentIcon className="size-5 text-gray-400" />
                                    )}
                                    <span className="max-w-32 truncate text-primary-700 group-hover:underline">{f.split("/").pop()}</span>
                                  </a>
                                ))}
                              </dd>
                            </div>
                          )}
                        </dl>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
            <dl className="space-y-1.5 border-t border-black/6 bg-gray-50/70 px-5 py-4 text-sm">
              <Row label="Subtotal" value={formatInr(order.subtotal)} />
              {Number(order.designFee) > 0 && <Row label="Design fee" value={formatInr(order.designFee)} />}
              {Number(order.discount) > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <dt>
                    Discount {order.couponCode && <span className="font-mono text-xs">({order.couponCode})</span>}
                  </dt>
                  <dd className="tabular-nums">−{formatInr(order.discount)}</dd>
                </div>
              )}
              <Row label={DELIVERY_LABEL[order.deliveryMethod]} value={Number(order.deliveryFee) > 0 ? formatInr(order.deliveryFee) : "Free"} />
              {Number(order.codFee) > 0 && <Row label="COD fee" value={formatInr(order.codFee)} />}
              <div className="flex justify-between border-t border-dashed border-gray-200 pt-2 text-base font-bold text-gray-900">
                <dt>Total</dt>
                <dd className="tabular-nums">
                  {formatInr(order.total)}
                  {order.hasQuote ? " + quote" : ""}
                </dd>
              </div>
            </dl>
          </section>

          {/* Proofs */}
          {proofsOn && (
            <section className={cx(card, "overflow-hidden")}>
              <div className="border-b border-black/6 px-5 py-4">
                <h3 className="text-base font-semibold text-gray-900">Proofs</h3>
                <p className="text-xs text-gray-500">The customer approves these in their account before you go ahead</p>
              </div>
              {order.proofs.length ? (
                order.proofs.map((p) => (
                  <div key={p.id} className="flex gap-4 border-b border-black/5 px-5 py-4 last:border-0">
                    <a href={proofUrl(p.id)} target="_blank" rel="noopener" className="shrink-0">
                      {isImage(p.filePath) ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={proofUrl(p.id)} alt="" loading="lazy" className="size-20 rounded-xl object-cover ring-1 ring-black/5" />
                      ) : (
                        <div className="flex size-20 items-center justify-center rounded-xl bg-gray-100 text-gray-500 ring-1 ring-black/5">
                          <DocumentTextIcon className="size-8" />
                        </div>
                      )}
                    </a>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={cx("rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1", TONE[PROOF_TONE[p.status]])}>{PROOF_LABEL[p.status]}</span>
                        <span className="text-xs text-gray-500">
                          Sent {fmtShort(p.createdAt)}
                          {p.uploadedBy ? ` by ${p.uploadedBy}` : ""}
                        </span>
                      </div>
                      {p.note && <p className="mt-1.5 text-sm text-gray-700">{p.note}</p>}
                      {p.customerComment && (
                        <p className="mt-1.5 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">
                          <span className="font-semibold">Customer says:</span> {p.customerComment}
                        </p>
                      )}
                    </div>
                  </div>
                ))
              ) : (
                <div className="px-5 py-10 text-center">
                  <PhotoIcon className="mx-auto size-7 text-gray-300" />
                  <p className="mt-2 text-sm text-gray-500">No proof sent yet.</p>
                </div>
              )}
            </section>
          )}

          {/* Timeline */}
          <section className={cx(card, "overflow-hidden")}>
            <div className="border-b border-black/6 px-5 py-4">
              <h3 className="text-base font-semibold text-gray-900">Timeline</h3>
            </div>
            <ol className="px-5 py-4">
              {[...order.history].reverse().map((h, i, all) => {
                const HIcon = STEP_ICON[h.status] ?? ClockIcon;
                return (
                  <li key={h.id} className="relative flex gap-3 pb-4 last:pb-0">
                    {i < all.length - 1 && <span className="absolute left-[11px] top-6 h-full w-px bg-black/8" />}
                    <span className={cx("relative flex size-6 shrink-0 items-center justify-center rounded-full ring-1", TONE[STATUS_TONE[h.status]])}>
                      <HIcon className="size-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-gray-900">{ORDER_STATUS[h.status].label}</p>
                      <p className="text-xs text-gray-500">
                        {fmtDateTime(h.createdAt)}
                        {h.by ? ` · by ${h.by}` : ""}
                      </p>
                      {h.note && <p className="mt-1 text-sm text-gray-600">{h.note}</p>}
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        </div>

        {/* ── Side column ── */}
        <aside className="space-y-6 xl:sticky xl:top-24">
          <section className={cx(card, "p-5")}>
            <div className="flex items-center gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-gray-100 to-gray-200 text-xs font-bold text-gray-600">
                {initials(order.customerName || "?")}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-gray-900">{order.customerName}</p>
                <p className="text-xs text-gray-500">{order.company || (order.customer ? "Registered customer" : "Guest checkout")}</p>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <a href={`tel:+91${phone}`} className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-gray-700 ring-1 ring-black/10 hover:bg-gray-50">
                <PhoneIcon className="size-4" /> Call
              </a>
              <a
                href={`https://wa.me/91${phone}?text=${encodeURIComponent(waText)}`}
                target="_blank"
                rel="noopener"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200/70 hover:bg-emerald-100"
              >
                <ChatBubbleOvalLeftIcon className="size-4" /> WhatsApp
              </a>
            </div>
            <dl className="mt-4 space-y-3 text-sm">
              <Detail label="Phone">{order.phone}</Detail>
              {order.email && <Detail label="Email"><span className="block truncate">{order.email}</span></Detail>}
              {order.gstin && <Detail label="GSTIN"><span className="font-mono">{order.gstin}</span></Detail>}
            </dl>
            {order.customer && (
              <Link href={`/admin/customers/${order.customer.id}`} className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-primary-600 hover:text-primary-700">
                View customer &amp; past orders <ArrowRightIcon className="size-3.5" />
              </Link>
            )}
          </section>

          <section className={cx(card, "p-5")}>
            <h3 className="text-sm font-semibold text-gray-900">Payment</h3>
            <dl className="mt-3 space-y-2.5 text-sm">
              <Split label="Method"><span className="font-medium text-gray-900">{PAYMENT_LABEL[order.paymentMethod]}</span></Split>
              <Split label="Status">
                <span className={cx("rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1", paid ? TONE.success : order.paymentStatus === "failed" ? TONE.danger : TONE.warning)}>
                  {paymentLabel(order.paymentMethod, order.paymentStatus)}
                </span>
              </Split>
              {order.paidAt && <Split label="Paid"><span className="text-xs text-gray-700">{fmtShort(order.paidAt)}</span></Split>}
              {order.paymentReference && <Split label="Reference"><span className="block truncate font-mono text-xs text-gray-700">{order.paymentReference}</span></Split>}
            </dl>
          </section>

          <section className={cx(card, "p-5")}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-gray-900">{order.deliveryMethod === "pickup" ? "Pickup" : "Delivery"}</h3>
              <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-600">
                {order.deliveryMethod === "pickup" ? <BuildingStorefrontIcon className="size-3.5" /> : <TruckIcon className="size-3.5" />}
                {DELIVERY_LABEL[order.deliveryMethod]}
              </span>
            </div>
            {order.deliveryMethod !== "pickup" ? (
              <>
                <dl className="mt-3 text-sm">
                  <dt className="text-xs font-medium text-gray-500">Address</dt>
                  <dd className="whitespace-pre-line text-gray-900">{address ?? "—"}</dd>
                </dl>
                {mapUrl && (
                  <a href={mapUrl} target="_blank" rel="noopener" className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-primary-600 hover:text-primary-700">
                    <MapPinIcon className="size-3.5" /> Open in Maps
                  </a>
                )}
                {order.courierAwb && (
                  <>
                    <dl className="mt-4 space-y-2 border-t border-black/6 pt-3 text-sm">
                      <Split label="Courier"><span className="truncate font-medium text-gray-900">{order.courierName}</span></Split>
                      <Split label="Tracking no."><span className="font-mono text-xs text-gray-700">{order.courierAwb}</span></Split>
                      {order.courierStatus && (
                        <Split label="Status">
                          <span className="rounded-full bg-primary-50 px-2 py-0.5 text-[11px] font-semibold text-primary-700">{order.courierStatus}</span>
                        </Split>
                      )}
                      {order.courierCharge && <Split label="Courier cost"><span className="tabular-nums text-gray-700">{formatInr(order.courierCharge)}</span></Split>}
                    </dl>
                    <div className="mt-3 flex flex-wrap gap-3">
                      {order.courierTrackingUrl && (
                        <a href={order.courierTrackingUrl} target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-xs font-semibold text-primary-600 hover:text-primary-700">
                          <TruckIcon className="size-3.5" /> Track parcel
                        </a>
                      )}
                      {order.courierLabelUrl && (
                        <a href={order.courierLabelUrl} target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-xs font-semibold text-primary-600 hover:text-primary-700">
                          <PrinterIcon className="size-3.5" /> Shipping label
                        </a>
                      )}
                    </div>
                  </>
                )}
              </>
            ) : (
              <p className="mt-2 text-xs text-gray-500">The customer collects this order from the shop.</p>
            )}
          </section>

          <section className={cx(card, "p-5")}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-gray-900">Shop notes</h3>
              {canEdit && (
                <ActionModal
                  label={order.adminNotes ? "Edit" : "Add"}
                  title="Shop notes"
                  iconOnly={false}
                  variant="link"
                  triggerClassName="text-xs!"
                  submitLabel="Save"
                  action={saveOrderNotes.bind(null, order.id)}
                >
                  <Field label="Private notes (customer can’t see)" htmlFor="notes-side">
                    <Textarea id="notes-side" name="adminNotes" rows={4} defaultValue={order.adminNotes ?? ""} />
                  </Field>
                </ActionModal>
              )}
            </div>
            <p className={cx("mt-2 whitespace-pre-line text-sm", order.adminNotes ? "text-gray-700" : "text-gray-400")}>
              {order.adminNotes || "Private — the customer can’t see these."}
            </p>
          </section>

          <a href={invoiceUrl} target="_blank" rel="noopener" className={cx(card, "flex items-center gap-3 p-4 text-sm font-semibold text-gray-700 hover:bg-white")}>
            <DocumentArrowDownIcon className="size-5 text-gray-400" /> Download invoice PDF
            <ArrowTopRightOnSquareIcon className="ml-auto size-4 text-gray-400" />
          </a>
        </aside>
      </div>
    </>
  );
}

function Pill({ tone, icon: IconCmp, children }: { tone: keyof typeof TONE; icon: Icon; children: React.ReactNode }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1", TONE[tone])}>
      <IconCmp className="size-3.5" />
      {children}
    </span>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-gray-600">
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium text-gray-500">{label}</dt>
      <dd className="text-gray-900">{children}</dd>
    </div>
  );
}

function Split({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <dt className="text-gray-500">{label}</dt>
      <dd className="min-w-0 text-right">{children}</dd>
    </div>
  );
}
