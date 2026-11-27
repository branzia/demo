/** Message keys the checkout form needs (picked on the server, passed to the client form). */
export const CHECKOUT_TEXT = [
  "your_details", "full_name", "wa_number", "business", "gstin_label", "email_optional",
  "delivery", "no_shipping_note", "deliver_to", "new_address", "delivery_addr", "pincode", "city", "save_as", "save_as_ph",
  "payment", "only_pickup", "cod_fee_note", "cod_arrive",
  "order_summary", "quote", "coupon", "coupon_ph", "apply", "applied", "remove", "view_offers",
  "subtotal", "design_fee", "cod_handling", "total", "quote_note_co", "sample_note",
  "place_order", "pay_now", "no_payment_methods", "error_generic",
] as const;

export type CheckoutText = Record<(typeof CHECKOUT_TEXT)[number], string>;
