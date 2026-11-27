import type { SettingKey } from "./defaults";

export type FieldType = "text" | "textarea" | "email" | "emails" | "url" | "number" | "optional-number" | "bool" | "color" | "multi";

export type SettingField = {
  key: SettingKey;
  label: string;
  type: FieldType;
  help?: string;
  placeholder?: string;
  /** for type "multi" */
  options?: { value: string; label: string }[];
  /** half-width inside its section */
  half?: boolean;
};

export type SettingSection = {
  title: string;
  description?: string;
  /** heroicon name, resolved in the form */
  icon: string;
  /** main column or the narrow right column */
  column?: "main" | "aside";
  /** extra content rendered by the page above the fields (e.g. the courier gateway list) */
  slot?: string;
  fields: SettingField[];
};

export type SettingPage = { id: string; title: string; href: string; sections: SettingSection[] };

/** Every settings page, section and field. The forms and the save action are both driven by this list. */
export const SETTING_PAGES: SettingPage[] = [
  {
    id: "general",
    title: "General",
    href: "/admin/settings/general",
    sections: [
      {
        title: "Shop details",
        description: "Your shop name, owner and tax details.",
        icon: "store",
        fields: [
          { key: "store_name", label: "Shop name", type: "text", half: true },
          { key: "tagline", label: "Tagline", type: "text" },
          { key: "owner_name", label: "Proprietor", type: "text", half: true },
          { key: "since", label: "Established (year)", type: "optional-number", half: true, placeholder: "e.g. 1995" },
          { key: "gstin", label: "GSTIN", type: "text", half: true },
          { key: "shop_hours", label: "Shop hours", type: "text", half: true },
        ],
      },
      {
        title: "Contact",
        description: "Shown in the website header, footer and contact page.",
        icon: "phone",
        fields: [
          { key: "mobile", label: "Mobile", type: "text", half: true },
          { key: "office_phone", label: "Office phone", type: "text", half: true },
          { key: "whatsapp", label: "WhatsApp number", type: "text", half: true, help: "With country code, digits only — e.g. 919876543210." },
          { key: "email", label: "Email", type: "email", half: true },
          { key: "address", label: "Address", type: "textarea" },
          { key: "map_url", label: "Google Maps link", type: "url", half: true },
          { key: "map_embed", label: "Map embed URL", type: "url" },
        ],
      },
      {
        title: "Brand",
        description: "Logo and colours used on the website and in this admin panel. Leave a colour blank to use the theme (src/app/theme.css).",
        icon: "swatch",
        fields: [
          { key: "logo", label: "Logo URL", type: "url", half: true, help: "Leave blank to show the shop name as a wordmark." },
          { key: "favicon", label: "Favicon URL", type: "url", half: true },
          { key: "brand_color", label: "Brand colour", type: "color", half: true },
          { key: "accent_color", label: "Accent colour", type: "color", half: true },
          { key: "secondary_color", label: "Dark colour", type: "color", half: true, help: "Website top bar, footer and headings." },
        ],
      },
      {
        title: "Social media",
        icon: "share",
        column: "aside",
        fields: [
          { key: "instagram_url", label: "Instagram", type: "url" },
          { key: "facebook_url", label: "Facebook", type: "url" },
          { key: "youtube_url", label: "YouTube channel", type: "url" },
          { key: "youtube_ids", label: "YouTube video IDs", type: "text", help: "Comma separated — shown on the home page." },
        ],
      },
      {
        title: "Language",
        icon: "language",
        column: "aside",
        fields: [
          {
            key: "second_language_enabled",
            label: "Second language version of the website",
            type: "bool",
            help: "Shows a language switch on the website and second-language boxes on products and categories. Untick for an English-only shop.",
          },
          { key: "second_language_code", label: "Language code", type: "text", help: "e.g. ta, hi, ml, te, kn" },
          { key: "second_language_label", label: "Language name", type: "text", help: "As shown, e.g. தமிழ், हिन्दी" },
        ],
      },
      {
        title: "Prices",
        icon: "rupee",
        column: "aside",
        fields: [{ key: "sample_prices", label: "Show “indicative price” note under prices", type: "bool", help: "Untick once real prices are entered." }],
      },
      {
        title: "Features",
        description: "Switch off whatever this shop doesn't use.",
        icon: "puzzle",
        column: "aside",
        fields: [
          { key: "feature_quotes", label: "Quote requests", type: "bool", help: "“Price on request” products and the quote form." },
          { key: "feature_design_upload", label: "Design upload", type: "bool", help: "Customers upload artwork or ask you to design it." },
          { key: "design_fee", label: "“Design for me” fee (₹)", type: "number" },
          { key: "feature_proofs", label: "Proof approval", type: "bool", help: "Send a proof; the customer approves before you start." },
          { key: "feature_instagram", label: "Instagram & Facebook", type: "bool" },
          { key: "feature_whatsapp", label: "WhatsApp broadcasts", type: "bool" },
          { key: "feature_ai_assistant", label: "AI assistant", type: "bool" },
        ],
      },
    ],
  },
  {
    id: "emails",
    title: "Emails",
    href: "/admin/settings/emails",
    sections: [
      {
        title: "Emails to customers",
        description: "Sent automatically. The mail server itself is set in the .env file. The password reset email is always on.",
        icon: "envelope",
        fields: [
          { key: "email_welcome", label: "Welcome email after sign-up", type: "bool" },
          { key: "email_order_placed", label: "Order placed", type: "bool" },
          { key: "email_order_updates", label: "Order status and proof updates", type: "bool" },
          { key: "email_payment_received", label: "Payment received", type: "bool" },
          { key: "email_quote_received", label: "Quote request received", type: "bool" },
        ],
      },
      {
        title: "Emails to the shop",
        icon: "inbox",
        fields: [
          { key: "email_shop_new_order", label: "New order", type: "bool" },
          { key: "email_shop_new_quote", label: "New quote request", type: "bool" },
          { key: "email_shop_proof_reply", label: "Customer replied to a proof", type: "bool" },
          { key: "email_shop_cancelled", label: "Order cancelled", type: "bool" },
        ],
      },
      {
        title: "Shop inbox",
        icon: "inbox",
        column: "aside",
        fields: [{ key: "email_shop_to", label: "Send shop emails to", type: "emails", help: "Leave blank to use the contact email. Separate several addresses with commas." }],
      },
      {
        title: "Phone alerts",
        description: "Push notifications to the shop's mobile app (Firebase, FCM_CREDENTIALS_PATH in .env). They also appear under the bell at the top of this panel.",
        icon: "bell",
        column: "aside",
        fields: [
          { key: "notify_new_order", label: "New order", type: "bool" },
          { key: "notify_new_quote", label: "New quote request", type: "bool" },
          { key: "notify_new_message", label: "New Instagram / Facebook message", type: "bool" },
        ],
      },
    ],
  },
  {
    id: "payments",
    title: "Payments",
    href: "/admin/payments",
    sections: [
      {
        title: "How customers pay",
        description: "Razorpay keys are set in the .env file on the server.",
        icon: "card",
        fields: [
          { key: "pay_razorpay", label: "Online payment (Razorpay)", type: "bool", help: "UPI, cards and net banking at checkout." },
          { key: "pay_upi", label: "UPI after confirmation", type: "bool", help: "The customer pays to your UPI ID once you confirm the order." },
          { key: "pay_bank", label: "Bank transfer (NEFT / IMPS)", type: "bool" },
          { key: "pay_shop", label: "Pay at the shop on pickup", type: "bool" },
          { key: "unpaid_cancel_minutes", label: "Cancel unpaid online orders after (minutes)", type: "number", half: true },
        ],
      },
      {
        title: "UPI & bank details",
        description: "Shown to customers who choose UPI or bank transfer, and on invoices.",
        icon: "bank",
        fields: [
          { key: "upi_id", label: "UPI ID", type: "text", half: true },
          { key: "bank_name", label: "Bank & branch", type: "text", half: true },
          { key: "bank_account_name", label: "Account name", type: "text", half: true },
          { key: "bank_account_no", label: "Account number", type: "text", half: true },
          { key: "bank_ifsc", label: "IFSC", type: "text", half: true },
        ],
      },
      {
        title: "Cash on Delivery",
        icon: "cash",
        column: "aside",
        fields: [
          { key: "cod_enabled", label: "Allow Cash on Delivery", type: "bool" },
          {
            key: "cod_methods",
            label: "Allowed for",
            type: "multi",
            options: [
              { value: "local", label: "Local delivery" },
              { value: "courier", label: "Courier" },
            ],
          },
          { key: "cod_fee", label: "COD fee (₹)", type: "number" },
          { key: "cod_min", label: "Minimum order (₹)", type: "number", help: "0 = no minimum" },
          { key: "cod_max", label: "Maximum order (₹)", type: "number", help: "0 = no maximum" },
          { key: "cod_pincodes", label: "Only these pincodes", type: "textarea", help: "Separate with commas. Blank = all pincodes." },
          { key: "cod_note", label: "Note shown at checkout", type: "textarea" },
        ],
      },
    ],
  },
  {
    id: "shipping",
    title: "Shipping",
    href: "/admin/shipping",
    sections: [
      {
        title: "How customers get their order",
        description: "Switch each method on or off and set its charge.",
        icon: "truck",
        fields: [
          { key: "delivery_pickup_enabled", label: "Store pickup", type: "bool" },
          { key: "delivery_pickup_fee", label: "Pickup charge (₹)", type: "number", half: true },
          { key: "delivery_local_enabled", label: "Local delivery", type: "bool" },
          { key: "delivery_local_fee", label: "Local delivery charge (₹)", type: "number", half: true },
          { key: "delivery_courier_enabled", label: "Courier", type: "bool" },
          { key: "delivery_courier_fee", label: "Courier charge (₹)", type: "number", half: true },
        ],
      },
      {
        title: "Shipping gateways",
        description: "Courier services this shop can book parcels with. The account is set in the .env file (SHIPPING_DRIVER and its sign-in details).",
        icon: "globe",
        slot: "gateways",
        fields: [],
      },
      {
        title: "Free delivery",
        icon: "gift",
        column: "aside",
        fields: [{ key: "free_delivery_above", label: "Free when the order is at least (₹)", type: "optional-number", help: "Leave blank to always charge." }],
      },
      {
        title: "Courier",
        icon: "map",
        column: "aside",
        slot: "courier",
        fields: [
          { key: "delivery_courier_live", label: "Charge the courier’s rate by pincode", type: "bool", help: "Customers pay what the courier charges for their pincode and parcel weight. The courier charge above is used if the rate can’t be fetched." },
          { key: "pickup_pincode", label: "Pickup pincode", type: "text", help: "Where the courier collects parcels." },
        ],
      },
    ],
  },
];

/** Website content: not in the Settings cluster, shown under Website → Home & pages. */
SETTING_PAGES.push({
  id: "website",
  title: "Home & pages",
  href: "/admin/website",
  sections: [
    {
      title: "Home page banner",
      description: "The big banner at the top of the home page. Wrap words in *stars* to colour them.",
      icon: "home",
      fields: [
        { key: "topbar_text", label: "Top bar message", type: "text" },
        { key: "hero_eyebrow", label: "Small heading", type: "text", half: true },
        { key: "hero_image", label: "Banner image URL", type: "url", half: true },
        { key: "hero_title", label: "Headline", type: "text" },
        { key: "hero_lead", label: "Intro text", type: "textarea" },
        { key: "hero_points", label: "Highlights", type: "textarea", help: "One per line: bold part | rest, e.g. “1000+ | happy customers”." },
      ],
    },
    {
      title: "How it works",
      description: "The coloured band of numbered steps on the home page.",
      icon: "steps",
      fields: [{ key: "steps", label: "Steps", type: "textarea", help: "One per line: title | text. Up to 4." }],
    },
    {
      title: "Our story & about page",
      icon: "store",
      fields: [
        { key: "story_title", label: "Heading", type: "text", half: true },
        { key: "about_image", label: "Photo URL", type: "url", half: true },
        { key: "story_text", label: "Story", type: "textarea", help: "Leave a blank line between paragraphs. The first paragraph is shown on the home page." },
        { key: "services", label: "What we offer", type: "textarea", help: "One per line. Shown on the about page." },
      ],
    },
    {
      title: "Policies",
      description: "Leave a blank line between paragraphs. Wrap words in **double stars** for bold.",
      icon: "document",
      fields: [
        { key: "policy_shipping", label: "Shipping & delivery", type: "textarea" },
        { key: "policy_refund", label: "Returns & refunds", type: "textarea" },
        { key: "policy_privacy", label: "Privacy policy", type: "textarea" },
        { key: "policy_terms", label: "Terms & conditions", type: "textarea" },
      ],
    },
    {
      title: "Product page",
      icon: "check",
      column: "aside",
      fields: [{ key: "assurances", label: "Promises under the buy button", type: "textarea", help: "One per line." }],
    },
    {
      title: "Footer",
      icon: "share",
      column: "aside",
      fields: [{ key: "footer_text", label: "Footer line", type: "textarea" }],
    },
    {
      title: "WhatsApp chat box",
      icon: "chat",
      column: "aside",
      fields: [{ key: "whatsapp_topics", label: "Quick topics", type: "textarea", help: "One per line: button | message it fills in." }],
    },
  ],
});

export function findSettingPage(id: string) {
  return SETTING_PAGES.find((p) => p.id === id);
}
