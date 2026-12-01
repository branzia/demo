/**
 * Demo WhatsApp data: a connected demo number ("demo-token": sending works locally without
 * Meta, messages stay "Sent"), templates, groups, contacts and broadcasts in every state.
 * All people are made up.
 */
import type { PrismaClient } from "../../src/generated/prisma/client";
import type { WhatsAppConsent, WhatsAppRecipientStatus } from "../../src/generated/prisma/enums";

const DEMO_TOKEN = "demo-token"; // same as DEMO_TOKEN in src/modules/whatsapp/api.ts
const H = 3_600_000;
const ago = (hours: number) => new Date(Date.now() - hours * H);

const TEMPLATES = [
  {
    name: "festival_offer",
    category: "MARKETING",
    status: "APPROVED",
    components: [
      { type: "HEADER", format: "IMAGE", example: { header_handle: ["https://example.com/offer.jpg"] } },
      { type: "BODY", text: "Hi {{1}}! 🎉 Our *{{2}}* is on: get {{3}} off on everything this week. Free delivery above ₹999.", example: { body_text: [["Priya", "Festival Sale", "20%"]] } },
      { type: "FOOTER", text: "Reply STOP to stop offers" },
      { type: "BUTTONS", buttons: [{ type: "URL", text: "Shop now", url: "https://example.com/{{1}}", example: ["shop"] }] },
    ],
  },
  {
    name: "new_arrivals",
    category: "MARKETING",
    status: "APPROVED",
    parameterFormat: "NAMED",
    components: [
      { type: "HEADER", format: "TEXT", text: "New arrivals are here ✨" },
      { type: "BODY", text: "Hello {{first_name}}, fresh stock just landed in {{category}}. Have a look before it sells out!", example: { body_text_named_params: [{ param_name: "first_name", example: "Rahul" }, { param_name: "category", example: "Home & Kitchen" }] } },
      { type: "BUTTONS", buttons: [{ type: "URL", text: "See what's new", url: "https://example.com/shop" }, { type: "QUICK_REPLY", text: "Stop offers" }] },
    ],
  },
  {
    name: "coupon_code",
    category: "MARKETING",
    status: "APPROVED",
    components: [
      { type: "BODY", text: "Thanks for shopping with us, {{1}}! Here is a coupon for your next order.", example: { body_text: [["Anitha"]] } },
      { type: "BUTTONS", buttons: [{ type: "COPY_CODE", text: "Copy code", example: ["THANKYOU10"] }] },
    ],
  },
  {
    name: "order_update",
    category: "UTILITY",
    status: "APPROVED",
    components: [{ type: "BODY", text: "Hi {{1}}, your order {{2}} is on its way. Track it from your account.", example: { body_text: [["Karthik", "ORD261127001"]] } }],
  },
  {
    name: "flash_sale_hindi",
    category: "MARKETING",
    status: "REJECTED",
    rejectedReason: "INVALID_FORMAT",
    components: [{ type: "BODY", text: "Flash sale!!! Buy now {{1}}" }],
  },
];

const PEOPLE = [
  "Priya Sharma", "Rahul Kumar", "Anitha Raj", "Mohammed Faizal", "Divya Menon", "Karthik Subramani", "Lakshmi Narayanan", "Arjun Prakash",
  "Meena Krishnan", "Suresh Babu", "Neha Gupta", "Vikram Singh", "Pooja Iyer", "Sanjay Reddy", "Kavitha Ramesh", "Imran Sheikh",
  "Deepa Nair", "Ajay Verma", "Sneha Kulkarni", "Ravi Shankar", "Fatima Khan", "Gopal Das", "Anjali Mehta", "Naveen Joseph",
];
const CITIES = ["Chennai", "Coimbatore", "Madurai", "Bengaluru", "Hyderabad", "Kochi", "Pune", "Mumbai"];

export async function seedDemoWhatsApp(db: PrismaClient) {
  if (await db.whatsAppAccount.findFirst()) {
    console.log("• WhatsApp data already exists, skipping the demo WhatsApp data.");
    return;
  }
  await db.whatsAppAccount.create({
    data: {
      wabaId: "100000000000001",
      phoneNumberId: "100000000000002",
      displayPhone: "+91 73587 20104",
      verifiedName: "Demo Store",
      accessToken: DEMO_TOKEN,
      qualityRating: "GREEN",
      messagingLimitTier: "TIER_1K",
      nameStatus: "APPROVED",
      status: "connected",
      lastSyncedAt: ago(2),
    },
  });

  const templates = [];
  for (const [i, t] of TEMPLATES.entries()) {
    templates.push(
      await db.whatsAppTemplate.create({
        data: {
          metaTemplateId: `demo_tpl_${i + 1}`,
          name: t.name,
          language: "en",
          category: t.category,
          status: t.status,
          parameterFormat: t.parameterFormat ?? "POSITIONAL",
          qualityScore: t.status === "APPROVED" ? "GREEN" : null,
          rejectedReason: t.rejectedReason ?? null,
          components: t.components,
          lastSyncedAt: ago(2),
        },
      }),
    );
  }
  const [festival, arrivals, coupon] = templates;

  const groups = await Promise.all(
    [
      ["Regular buyers", "Ordered more than once"],
      ["Wholesale enquiries", "Shops and offices that asked for bulk prices"],
      ["Chennai customers", null],
    ].map(([name, description]) => db.whatsAppGroup.create({ data: { name: name!, description } })),
  );

  const customers = await db.customer.findMany({ where: { phone: { not: null } }, select: { id: true, phone: true, name: true } });
  const contacts = [];
  for (const [i, name] of PEOPLE.entries()) {
    const customer = customers.find((c) => c.name === name);
    const phone = customer?.phone ? `+91${customer.phone.replace(/\D/g, "").slice(-10)}` : `+919${String(700000000 + i * 1357913).slice(0, 9)}`;
    const consent: WhatsAppConsent = i % 9 === 4 ? "opted_out" : i % 5 === 3 ? "unknown" : "opted_in";
    const groupIds = [i % 2 === 0 && groups[0].id, i % 6 === 1 && groups[1].id, CITIES[i % CITIES.length] === "Chennai" && groups[2].id].filter(Boolean) as number[];
    contacts.push(
      await db.whatsAppContact.create({
        data: {
          phoneE164: phone,
          name,
          customerId: customer?.id ?? null,
          consentStatus: consent,
          consentSource: consent === "opted_in" ? (customer ? "website" : "csv") : null,
          consentAt: consent === "opted_in" ? ago(400 + i * 12) : null,
          consentNote: consent === "opted_in" ? (customer ? "Ticked “Send me offers on WhatsApp” at checkout" : "Signed up at the shop counter") : null,
          optedOutAt: consent === "opted_out" ? ago(50 + i) : null,
          optOutReason: consent === "opted_out" ? "Replied “STOP” on WhatsApp" : null,
          isInvalid: i === 22,
          customFields: { city: CITIES[i % CITIES.length] },
          lastInboundAt: i % 4 === 0 ? ago(10 + i * 3) : null,
          groups: { connect: groupIds.map((id) => ({ id })) },
          createdAt: ago(500 + i * 10),
        },
      }),
    );
  }

  const admin = await db.admin.findFirst({ orderBy: { id: "asc" }, select: { id: true } });
  const snap = { currency: "INR", taxPercent: 18, rates: { marketing: 0.8631, utility: 0.115, authentication: 0.115 } };
  const vars = { "body.1": { source: "field", value: "first_name", fallback: "friend" }, "body.2": { source: "text", value: "Festival Sale" }, "body.3": { source: "text", value: "20%" }, "button.0": { source: "text", value: "shop" } };

  // A finished broadcast with delivery stats
  const done = await db.whatsAppCampaign.create({
    data: {
      name: "Festival Sale: 20% off",
      templateId: festival.id,
      status: "completed",
      audience: { groupIds: [groups[0].id], contactIds: [] },
      variables: vars,
      scheduledAt: ago(72),
      startedAt: ago(72),
      completedAt: ago(71.5),
      createdById: admin?.id ?? null,
      rateSnapshot: snap,
      taxPercent: 18,
    },
  });
  const eligible = contacts.filter((c) => c.consentStatus === "opted_in" && !c.isInvalid);
  const outcomes: WhatsAppRecipientStatus[] = ["read", "read", "delivered", "read", "delivered", "failed", "read", "delivered", "sent", "read", "delivered", "read", "read", "delivered", "read"];
  for (const [i, c] of eligible.slice(0, 15).entries()) {
    const status = outcomes[i % outcomes.length];
    const reached = status !== "failed";
    await db.whatsAppCampaignRecipient.create({
      data: {
        campaignId: done.id,
        contactId: c.id,
        phoneE164: c.phoneE164,
        status,
        wamid: `wamid.demo.done.${i}`,
        attempts: 1,
        sentAt: ago(72 - i * 0.01),
        deliveredAt: status === "delivered" || status === "read" ? ago(71.9) : null,
        readAt: status === "read" ? ago(70 - i * 0.2) : null,
        failedAt: reached ? null : ago(71.9),
        errorCode: reached ? null : "131026",
        errorTitle: reached ? null : "Not on WhatsApp or can’t receive messages",
        repliedAt: i % 5 === 0 ? ago(69) : null,
        pricingCategory: status === "delivered" || status === "read" ? "marketing" : null,
        billable: status === "delivered" || status === "read",
        cost: status === "delivered" || status === "read" ? 0.8631 : 0,
      },
    });
  }
  const recips = await db.whatsAppCampaignRecipient.findMany({ where: { campaignId: done.id } });
  const count = (...s: WhatsAppRecipientStatus[]) => recips.filter((r) => s.includes(r.status)).length;
  await db.whatsAppCampaign.update({
    where: { id: done.id },
    data: {
      recipientsCount: recips.length,
      sentCount: count("sent"),
      deliveredCount: count("delivered"),
      readCount: count("read"),
      failedCount: count("failed"),
      repliesCount: recips.filter((r) => r.repliedAt).length,
      estimatedCost: Math.round(recips.length * 0.8631 * 10000) / 10000,
      actualCost: recips.reduce((t, r) => t + Number(r.cost), 0),
    },
  });

  // Scheduled, paused by WhatsApp and a draft
  await db.whatsAppCampaign.create({
    data: {
      name: "New arrivals: Home & Kitchen",
      templateId: arrivals.id,
      status: "scheduled",
      audience: { groupIds: [groups[2].id, groups[0].id], contactIds: [] },
      variables: { "body.first_name": { source: "field", value: "first_name", fallback: "there" }, "body.category": { source: "text", value: "Home & Kitchen" } },
      scheduledAt: new Date(Date.now() + 26 * H),
      createdById: admin?.id ?? null,
    },
  });
  await db.whatsAppCampaign.create({
    data: {
      name: "Thank-you coupon",
      templateId: coupon.id,
      status: "draft",
      audience: { groupIds: [], contactIds: eligible.slice(0, 4).map((c) => c.id) },
      variables: { "body.1": { source: "field", value: "first_name", fallback: "friend" }, "button.0": { source: "text", value: "THANKYOU10" } },
      createdById: admin?.id ?? null,
    },
  });

  const logs: [string, string, number | null, number][] = [
    ["account_connected", "WhatsApp number connected (+91 73587 20104)", null, 600],
    ["contacts_imported", "Website customers import: 10 added, 0 updated", null, 500],
    ["contacts_imported", "CSV import: 14 added, 0 updated, 2 invalid numbers skipped", null, 480],
    ["template_status", "Template “flash_sale_hindi” is now Rejected", null, 300],
    ["campaign_created", `Broadcast “${done.name}” created`, done.id, 80],
    ["campaign_started", `Broadcast “${done.name}” started sending to ${recips.length} contacts`, done.id, 72],
    ["campaign_completed", `Broadcast “${done.name}” finished: ${recips.length - count("failed")} sent, ${count("failed")} failed`, done.id, 71.5],
    ["contact_opted_out", "Divya Menon opted out by replying “STOP”", null, 60],
  ];
  for (const [event, description, campaignId, h] of logs) {
    await db.whatsAppActivityLog.create({ data: { event, description, campaignId, adminId: event.startsWith("campaign_created") || event === "contacts_imported" ? (admin?.id ?? null) : null, createdAt: ago(h) } });
  }

  console.log(`• Demo WhatsApp: demo number, ${templates.length} templates, ${groups.length} groups, ${contacts.length} contacts and 3 broadcasts.`);
}

/** --fresh: remove the demo WhatsApp data. */
export async function clearDemoWhatsApp(db: PrismaClient) {
  const demo = await db.whatsAppAccount.findFirst({ where: { accessToken: DEMO_TOKEN } });
  if (!demo) return;
  await db.whatsAppActivityLog.deleteMany();
  await db.whatsAppCampaign.deleteMany(); // recipients cascade
  await db.whatsAppMessage.deleteMany();
  await db.whatsAppContact.deleteMany();
  await db.whatsAppGroup.deleteMany();
  await db.whatsAppTemplate.deleteMany();
  await db.whatsAppDailySpend.deleteMany();
  await db.whatsAppAccount.delete({ where: { id: demo.id } });
}
