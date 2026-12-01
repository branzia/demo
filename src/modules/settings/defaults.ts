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
  /** One global typeface for every storefront route and text role. */
  store_font: "mukta",
  since: null as number | null,
  owner_name: "",
  mobile: "+91 73587 20104",
  office_phone: "",
  whatsapp: "917358720104",
  email: "info@branzia.app",
  gstin: "",
  address: "12, Main Road, Demo City, Tamil Nadu 600001",
  map_url: "",
  map_embed: "",
  shop_hours: "Mon–Sat 9:00 AM – 8:00 PM",
  instagram_url: "https://www.instagram.com/branzia.app/",
  facebook_url: "https://www.facebook.com/branzia.officials",
  linkedin_url: "https://www.linkedin.com/company/branzia/",
  youtube_url: "",
  youtube_ids: "",
  currency: "INR",
  timezone: "Asia/Kolkata",
  /** Show a "prices are samples" note on the storefront */
  sample_prices: false,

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
