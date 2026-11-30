/**
 * Demo Instagram & Facebook data: a connected demo Instagram account (no real Meta app
 * needed: its "demo-token" makes every Meta call succeed locally), posts made from the
 * demo products, contacts, DMs, comments and a few automations. All people are made up.
 */
import type { PrismaClient } from "../../src/generated/prisma/client";

const DEMO_TOKEN = "demo-token"; // same value as DEMO_TOKEN in src/modules/social/meta-api.ts

const H = 3_600_000;
const ago = (hours: number) => new Date(Date.now() - hours * H);

const CONTACTS = [
  { id: "17841400000000001", name: "Priya Sharma", username: "priya.shops", phone: "9800000000" },
  { id: "17841400000000002", name: "Arjun Mehta", username: "arjun_m" },
  { id: "17841400000000003", name: "Sneha Iyer", username: "sneha.styles" },
  { id: "17841400000000004", name: "Vikram Rao", username: "vik.rao" },
  { id: "17841400000000005", name: "Fatima Khan", username: "fatima.k" },
  { id: "17841400000000006", name: "Rohan Das", username: "rohandas" },
  { id: "17841400000000007", name: "Kavya Nair", username: "kavya.homes" },
  { id: "17841400000000008", name: "Imran Sheikh", username: "imran.fit" },
];

/** [contact index, direction, text, hours ago, sentBy] */
const MESSAGES: [number, "in" | "out", string, number, string | null][] = [
  [0, "in", "Hi! Is the wireless earphones in stock?", 30, null],
  [0, "out", "Hi Priya! 🙏 Yes, it's in stock. Delivery in 2–4 days.", 29.9, "bot"],
  [0, "in", "Can I pay cash on delivery?", 2, null],
  [1, "in", "price?", 5, null],
  [1, "out", "Hi Arjun! 🙏 Which item would you like the price for? Tap a product below or tell us what you're looking for.", 4.99, "bot"],
  [1, "in", "The smartwatch from your last post", 4.5, null],
  [2, "in", "Do you have this kurta in size L?", 1, null],
  [3, "in", "Thanks, received my order today 👍", 50, null],
  [3, "out", "Great to hear, Vikram! Thanks for shopping with us 🙏", 49, "Shop owner"],
  [4, "in", "What time does your store close?", 26, null],
  [4, "out", "We are open 10 am to 9 pm, all days.", 25.5, "bot"],
  [5, "in", "Bulk order for 40 water bottles possible?", 8, null],
  [6, "in", "Love your home collection! Any offers this week?", 0.5, null],
  [7, "in", "Is the yoga mat non-slip?", 72, null],
  [7, "out", "Yes! It has a non-slip textured surface on both sides.", 71, "Shop owner"],
];

/** [contact index, post index, text, status, hours ago, reply, dm sent, automated] */
const COMMENTS: [number, number, string, "new" | "replied" | "hidden" | "ignored", number, string | null, boolean, boolean][] = [
  [1, 0, "Price please?", "replied", 6, "Thanks Arjun! We have sent you the details in DM 📩", true, true],
  [2, 1, "Wow 😍 what's the rate?", "replied", 3, "Thanks Sneha! We have sent you the details in DM 📩", true, true],
  [5, 2, "Do you deliver to Pune?", "new", 2, null, false, false],
  [6, 0, "Beautiful! Is it available in black?", "new", 1, null, false, false],
  [3, 3, "Got mine last week, super quality 👌", "replied", 30, "Thank you so much, Vikram! 🙏", false, false],
  [4, 1, "Link?", "replied", 20, "Thanks Fatima! 🙏 We have sent you a DM.", true, true],
  [7, 4, "Check my page for cheap followers www.spam-followers.xyz", "hidden", 12, null, false, false],
  [0, 2, "Ordered! Can't wait 🥳", "ignored", 40, null, false, false],
  [2, 5, "Size chart please", "new", 0.4, null, false, false],
  [1, 3, "How many days for delivery?", "replied", 48, "Usually 2–4 days. Free delivery above ₹999!", false, false],
];

export async function seedDemoSocial(db: PrismaClient) {
  if (await db.socialChannel.findFirst()) {
    console.log("• Instagram & Facebook data already exists, skipping the demo social data.");
    return;
  }
  const products = await db.product.findMany({ where: { image: { not: null }, isAvailable: true }, orderBy: { id: "asc" }, take: 12 });
  if (products.length < 6) return;

  const channel = await db.socialChannel.create({
    data: {
      source: "instagram",
      providerAccountId: "17841400000000000",
      webhookId: "17841400000000000",
      name: "Demo Store",
      username: "demostore",
      accessToken: DEMO_TOKEN,
      status: "connected",
      metadata: { followers: 12480, mediaCount: products.length },
    },
  });

  const captions = [
    "New arrivals are here ✨ Comment PRICE and we'll DM you the details.",
    "Weekend sale 🔥 Flat 20% off. Comment LINK to get it in your DMs.",
    "Customer favourite, back in stock! 🙌",
    "Behind the scenes: packing your orders with care 📦",
    "Gift ideas under ₹999 🎁",
    "Fresh colours for the season 🌈 Which one is your pick?",
    "Swipe to see all the colours ➡️",
    "Quick demo of how it works 🎥",
  ];
  const media = [];
  for (const [i, p] of products.slice(0, 8).entries()) {
    const img = p.image!.startsWith("/") || /^https?:/.test(p.image!) ? p.image! : `/${p.image}`;
    media.push(
      await db.socialMedia.create({
        data: {
          channelId: channel.id,
          providerMediaId: `demo_media_${i + 1}`,
          mediaType: i === 7 ? "VIDEO" : i === 6 ? "CAROUSEL_ALBUM" : "IMAGE",
          caption: captions[i],
          mediaUrl: img,
          thumbnailUrl: img,
          permalink: null,
          postedAt: ago(6 + i * 30),
          productId: p.id,
        },
      }),
    );
  }

  const customer = await db.customer.findUnique({ where: { phone: "9800000000" }, select: { id: true } });
  const contacts = [];
  for (const [i, c] of CONTACTS.entries()) {
    const msgs = MESSAGES.filter((m) => m[0] === i);
    const last = msgs.reduce<(typeof MESSAGES)[number] | null>((a, m) => (!a || m[3] < a[3] ? m : a), null);
    const lastIn = msgs.filter((m) => m[1] === "in").reduce<number | null>((a, m) => (a === null || m[3] < a ? m[3] : a), null);
    const unread = last?.[1] === "in" ? msgs.filter((m) => m[1] === "in" && m[3] <= (last?.[3] ?? 0) + 0.01).length : 0;
    contacts.push(
      await db.socialContact.create({
        data: {
          channelId: channel.id,
          providerUserId: c.id,
          name: c.name,
          username: c.username,
          phone: c.phone ?? null,
          customerId: c.phone && customer ? customer.id : null,
          isStarred: i === 0 || i === 5,
          isDone: i === 3,
          tags: i === 5 ? ["bulk order"] : i === 0 ? ["repeat buyer"] : undefined,
          notes: i === 5 ? "Asked for 40 bottles with company logo. Send a quote." : null,
          botPausedUntil: i === 7 ? new Date(Date.now() + 6 * H) : null,
          lastInboundAt: lastIn !== null ? ago(lastIn) : null,
          lastMessageAt: last ? ago(last[3]) : null,
          lastMessagePreview: last ? `${last[1] === "out" ? (last[4] === "bot" ? "🤖 " : "You: ") : ""}${last[2]}`.slice(0, 190) : null,
          unreadCount: unread,
          createdAt: ago(100 + i * 10),
        },
      }),
    );
  }

  for (const [ci, dir, text, h, sentBy] of MESSAGES) {
    await db.socialMessage.create({
      data: { contactId: contacts[ci].id, direction: dir, text, sentBy, status: dir === "in" ? "received" : "sent", mid: `demo_mid_${ci}_${h}`, createdAt: ago(h) },
    });
  }

  // Automations: one for every post, one for a single post, and a few DM auto replies.
  const allPosts = await db.automation.create({
    data: {
      name: "All posts & reels",
      trigger: "comment",
      channel: "both",
      status: "active",
      runsCount: 3,
      lastRunAt: ago(3),
      rules: {
        create: [
          {
            name: "Price",
            position: 0,
            keywords: ["price", "rate", "cost"],
            publicReplyEnabled: true,
            publicReplies: ["Thanks {name}! We have sent you the details in DM 📩", "Hi {name}! Check your DMs 📩"],
            dmEnabled: true,
            dmMessage: "Hi {name}! 🙏 Thanks for asking. Here are the details:",
            productId: products[0].id,
          },
          {
            name: "Link",
            position: 1,
            keywords: ["link", "order", "buy"],
            publicReplyEnabled: true,
            publicReplies: ["Thanks {name}! 🙏 We have sent you a DM."],
            dmEnabled: true,
            dmMessage: "Hi {name}! Here is the link to order. Free delivery above ₹999 🚚",
          },
          {
            name: "Any comment",
            position: 2,
            matchAny: true,
            publicReplyEnabled: false,
            publicReplies: [],
            dmEnabled: false,
            dmMessage: null,
            enabled: false,
          },
        ],
      },
    },
  });
  await db.automation.create({
    data: {
      name: captions[1].slice(0, 59) + "…",
      trigger: "comment",
      mediaId: media[1].id,
      status: "draft",
      rules: { create: [{ name: "Sale", position: 0, keywords: ["sale", "offer"], publicReplyEnabled: true, publicReplies: ["Sent you the sale details, {name}! 📩"], dmEnabled: true, dmMessage: "" }] },
    },
  });
  await db.automation.createMany({
    data: [
      { name: "Price enquiry", trigger: "dm", keywords: ["price", "rate", "cost"], dmMessage: "Hi {name}! 🙏 Which item would you like the price for? Tap a product below or tell us what you're looking for.", status: "active", priority: 30, runsCount: 12 },
      { name: "Store timings", trigger: "dm", keywords: ["timing", "open", "close", "hours"], dmMessage: "We are open 10 am to 9 pm, all days. 📍 {website}", status: "active", priority: 20, runsCount: 5 },
      { name: "Delivery", trigger: "dm", keywords: ["delivery", "ship", "courier"], dmMessage: "We deliver across India in 2–4 days. Free delivery above ₹999 🚚", status: "paused", priority: 10, runsCount: 2 },
      { name: "Any message", trigger: "dm", matchAny: true, keywords: [], dmMessage: "Thanks for messaging {shop_name}! 🙏 Our team will reply shortly.", status: "draft" },
    ],
  });

  for (const [i, [ci, pi, text, status, h, reply, dm, auto]] of COMMENTS.entries()) {
    const providerCommentId = `demo_comment_${i + 1}`;
    await db.socialComment.create({
      data: {
        channelId: channel.id,
        contactId: contacts[ci].id,
        providerCommentId,
        providerMediaId: media[pi].providerMediaId,
        fromName: CONTACTS[ci].username,
        text,
        status,
        replyText: reply,
        dmSent: dm,
        repliedAt: reply ? ago(h - 0.05) : null,
        createdAt: ago(h),
      },
    });
    if (auto) {
      await db.automationRun.create({ data: { automationId: allPosts.id, contactId: contacts[ci].id, triggerType: "comment", triggerId: providerCommentId, status: "done", actions: dm ? ["public_reply", "private_reply"] : ["public_reply"] } });
    }
  }

  const menu = [
    { title: "Price list", reply: "Here are our best sellers with prices 👇 Reply with a product name for more details.", productId: products[0].id, handover: false },
    { title: "Track my order", reply: "Please share your order number (it starts with ORD) and we'll check it for you.", productId: null, handover: false },
    { title: "Store timings", reply: "We are open 10 am to 9 pm, all days.", productId: null, handover: false },
    { title: "Talk to a person", reply: "Sure! Someone from our team will reply here shortly 🙏", productId: null, handover: true },
  ];
  for (const [key, value] of Object.entries({ welcome_enabled: true, chat_menu: menu, protection_enabled: true, protection_words: "spam, fake, scam, followers", protection_hide_links: true })) {
    await db.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
  }

  console.log(`• Demo Instagram: @demostore with ${media.length} posts, ${contacts.length} contacts, ${MESSAGES.length} messages, ${COMMENTS.length} comments and 6 automations.`);
}

/** --fresh: remove the demo Instagram account and everything attached to it. */
export async function clearDemoSocial(db: PrismaClient) {
  const demo = await db.socialChannel.findFirst({ where: { accessToken: DEMO_TOKEN } });
  if (!demo) return;
  await db.automationRun.deleteMany();
  await db.automation.deleteMany();
  await db.socialChannel.delete({ where: { id: demo.id } }); // media, contacts, messages and comments cascade
}
