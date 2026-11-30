/**
 * Everything the shop owner can change in Admin → Settings, with its default.
 * Defaults are neutral demo values. API keys and secrets live in .env, never here.
 */
export const SETTING_DEFAULTS = {
  // ── Store ──
  store_name: "Demo Store",
  tagline: "Everything you need, delivered to your door.",
  logo: null as string | null,
  favicon: null as string | null,
  /** blank = the theme colours in src/app/theme.css */
  brand_color: "",
  accent_color: "",
  /** dark colour for the website top bar, footer and headings */
  secondary_color: "",
  since: null as number | null,
  owner_name: "",
  mobile: "+91 90000 00000",
  office_phone: "",
  whatsapp: "919000000000",
  email: "hello@example.com",
  gstin: "",
  address: "12, Main Road, Demo City, Tamil Nadu 600001",
  map_url: "",
  map_embed: "",
  shop_hours: "Mon–Sat 9:00 AM – 8:00 PM",
  instagram_url: "",
  facebook_url: "",
  youtube_url: "",
  youtube_ids: "",
  currency: "INR",
  timezone: "Asia/Kolkata",
  /** Show a "prices are samples" note on the storefront */
  sample_prices: false,

  // ── Website content (Admin → Website → Home & pages) ──
  topbar_text: "Free delivery on orders above ₹999 · Cash on Delivery available",
  hero_eyebrow: "New season, new arrivals",
  hero_title: "Shop the latest, *delivered fast.*",
  hero_lead: "Electronics, fashion, home, beauty, groceries and sports gear at honest prices. Secure checkout, cash on delivery and easy 7-day returns.",
  hero_points: "10,000+ | happy customers\n7-day | easy returns\n100% | secure payments",
  /** blank = a collage of featured products */
  hero_image: "",
  steps: "Free delivery | On every order above ₹999, anywhere in India.\nEasy returns | Changed your mind? Return within 7 days, no questions asked.\nSecure payments | UPI, cards, net banking or cash on delivery.\nHelp on WhatsApp | Real people to answer your questions, 7 days a week.",
  story_title: "Quality you can trust, prices you'll love",
  story_text: "We started with a simple idea: everyday products, carefully chosen, at fair prices, with friendly people to help. Today thousands of customers shop with us for the latest gadgets, fashion, home essentials and groceries.\n\nEvery order is checked before it ships, and our support team is just a WhatsApp message away.",
  /** blank = no photo beside the story */
  about_image: "",
  services: "Wide range of products\nGenuine brands\nFair prices\nCash on delivery\nFree delivery above ₹999\nEasy 7-day returns\nGST invoices\nFriendly support on WhatsApp",
  assurances: "✔ Genuine products, checked before dispatch\n✔ Easy 7-day returns\n✔ GST invoice available",
  footer_text: "Good products, fair prices and friendly service.",
  whatsapp_topics: "Product question | Hi, I have a question about a product: \nReturns & refunds | Hi, I'd like help with a return for order \nTrack my order | Hi, I'd like to know the status of my order. Order ID: \nSomething else | Hi, ",
  policy_shipping: "Orders are packed and dispatched within 1–3 working days.\n\n**Store pickup:** free, at our shop.\n**Local delivery:** within the city, for a small charge shown at checkout.\n**Courier:** anywhere in India. Charges depend on weight and pincode and are shown at checkout.",
  policy_refund: "Not happy with your purchase? Return most items within 7 days of delivery, unused and in their original packaging, and we will refund or exchange them.\n\nFor hygiene reasons, opened beauty products and groceries cannot be returned unless they arrive damaged or wrong. Engraved items cannot be returned unless faulty.\n\nRefunds go back to the original payment method within 5–7 working days of us receiving the item.",
  policy_privacy: "We collect only the details needed to process your order: name, phone, email, address and GSTIN. We use them to contact you about your order and do not sell or share them, except with couriers for delivery and our payment provider.\n\n**Newsletter:** if you sign up, we store your email address, consent time and subscription status to send new-arrival and offer updates. We do not add you to the list without your consent. You can unsubscribe at any time using the link in a newsletter email; we retain your unsubscribe status so we do not contact you again.\n\nCard and UPI payments are handled entirely by the payment provider and never reach our servers.\n\n**Instagram & Facebook:** when you comment on or message our pages, we store that message and your public profile name so we can reply. To have it deleted, message us or remove our app from your Facebook/Instagram settings.",
  policy_terms: "Prices include GST unless stated otherwise. Product colours may vary slightly from the photos. We may cancel an order if an item is out of stock or the price was shown wrongly, and will refund any amount paid.",

  // ── Languages ──
  second_language_enabled: false,
  second_language_code: "ta",
  second_language_label: "தமிழ்",

  // ── Features (switch modules on/off per shop) ──
  /** bulk / custom-price requests ("Get a Quote" page and ask-for-price products) */
  feature_quotes: false,
  /** customers upload artwork for personalised products */
  feature_design_upload: false,
  /** send design proofs for approval before making an order */
  feature_proofs: false,
  feature_instagram: true,
  feature_whatsapp: true,
  feature_ai_assistant: false,
  design_fee: 0,

  // ── Payments ──
  pay_razorpay: false,
  pay_upi: true,
  pay_bank: true,
  pay_shop: true,
  upi_id: "",
  bank_name: "",
  bank_account_name: "",
  bank_account_no: "",
  bank_ifsc: "",
  unpaid_cancel_minutes: 60,

  // ── Delivery ──
  delivery_pickup_enabled: true,
  delivery_local_enabled: true,
  delivery_courier_enabled: true,
  delivery_pickup_fee: 0,
  delivery_local_fee: 50,
  delivery_courier_fee: 80,
  free_delivery_above: 999 as number | null,
  delivery_courier_live: false,
  pickup_pincode: "",

  // ── Cash on Delivery ──
  cod_enabled: true,
  cod_fee: 40,
  cod_min: 200,
  cod_max: 15000,
  cod_methods: ["local", "courier"] as string[],
  cod_pincodes: "",
  cod_note: "Pay cash or UPI to our delivery person when your order arrives.",

  // ── Phone alerts ──
  notify_new_order: true,
  notify_new_message: true,
  notify_new_quote: true,

  // ── Emails ── (mail server itself is in .env)
  email_shop_to: "",
  email_order_placed: true,
  email_order_updates: true,
  email_payment_received: true,
  email_quote_received: true,
  email_welcome: true,
  email_shop_new_order: true,
  email_shop_new_quote: true,
  email_shop_proof_reply: true,
  email_shop_cancelled: true,

  // ── Instagram / Facebook automation ──
  automation_enabled: true,
  bot_pause_hours: 12,
  welcome_enabled: false,
  welcome_message: "Hi! 👋 Thanks for messaging us. Tell us what you're looking for, or tap an option below.",
  away_message: "",
  protection_enabled: false,
  protection_words: "",
  protection_hide_links: false,
  chat_menu: [] as { title: string; reply?: string; productId?: number | null; handover?: boolean }[],
};

export type Settings = typeof SETTING_DEFAULTS;
export type SettingKey = keyof Settings;
