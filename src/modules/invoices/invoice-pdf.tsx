import { themeColors } from "@/modules/settings/theme-colors";
import "server-only";
import path from "node:path";
import { Document, Font, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { db } from "@/lib/db";
import { getSettings } from "@/modules/settings/service";
import { DELIVERY_LABEL, ORDER_STATUS, PAYMENT_LABEL, paymentLabel } from "@/modules/orders/status";
import { addressLine } from "@/modules/customers/orders";

/**
 * Invoice PDF for one order (customer account now, admin panel in Phase 6).
 * Mukta Malar is bundled because the built-in PDF fonts have no ₹ sign.
 */
const FONT_DIR = path.join(process.cwd(), "src", "modules", "invoices", "fonts");
let fontsReady = false;
function registerFonts() {
  if (fontsReady) return;
  Font.register({
    family: "Mukta",
    fonts: [
      { src: path.join(FONT_DIR, "MuktaMalar-Regular.ttf") },
      { src: path.join(FONT_DIR, "MuktaMalar-Bold.ttf"), fontWeight: "bold" },
    ],
  });
  Font.registerHyphenationCallback((word) => [word]);
  fontsReady = true;
}

const money = (n: unknown) => new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(n ?? 0));
const date = (d: Date) => new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(d);

export async function renderInvoice(orderId: number): Promise<Buffer> {
  registerFonts();
  const [order, s] = await Promise.all([
    db.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: { orderBy: { id: "asc" } } } }),
    getSettings(),
  ]);
  const theme = themeColors(s);
  const dark = theme.secondary;
  const brand = theme.primary;

  const st = StyleSheet.create({
    page: { fontFamily: "Mukta", fontSize: 10, color: theme.ink, paddingBottom: 32 },
    bar: { height: 8, backgroundColor: dark, borderBottomWidth: 3, borderBottomColor: brand },
    wrap: { paddingHorizontal: 32, paddingTop: 22 },
    row: { flexDirection: "row" },
    h1: { fontSize: 20, fontWeight: "bold", color: dark },
    muted: { color: "#6e5f63" },
    right: { textAlign: "right" },
    box: { backgroundColor: "#faf5ec", borderWidth: 1, borderColor: "#eadfce", padding: 10, flex: 1 },
    th: { backgroundColor: dark, color: "#fff", fontWeight: "bold", fontSize: 9, paddingVertical: 6, paddingHorizontal: 8 },
    td: { borderBottomWidth: 1, borderBottomColor: "#eadfce", paddingVertical: 6, paddingHorizontal: 8 },
    totRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 3, paddingHorizontal: 8 },
    grand: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 6, paddingHorizontal: 8, borderTopWidth: 2, borderTopColor: dark, fontSize: 13, fontWeight: "bold" },
  });
  const cols = { n: { width: "6%" }, item: { width: "58%" }, qty: { width: "12%", textAlign: "right" as const }, amt: { width: "24%", textAlign: "right" as const } };
  const addr = addressLine(order.address);
  const bank = [s.bank_name && `Bank: ${s.bank_name}`, s.bank_account_no && `A/c ${s.bank_account_no}`, s.bank_ifsc && `IFSC ${s.bank_ifsc}`, s.upi_id && `UPI ${s.upi_id}`].filter(Boolean).join(" · ");

  const doc = (
    <Document title={`Invoice ${order.number}`} author={s.store_name}>
      <Page size="A4" style={st.page}>
        <View style={st.bar} />
        <View style={st.wrap}>
          <View style={st.row}>
            <View style={{ width: "60%" }}>
              <Text style={st.h1}>{s.store_name}</Text>
              {s.address ? <Text style={st.muted}>{s.address}</Text> : null}
              <Text style={st.muted}>{[s.mobile, s.email].filter(Boolean).join(" · ")}</Text>
              {s.gstin ? (
                <Text>
                  <Text style={{ fontWeight: "bold" }}>GSTIN: </Text>
                  {s.gstin}
                </Text>
              ) : null}
            </View>
            <View style={{ width: "40%", alignItems: "flex-end" }}>
              <Text style={{ fontSize: 15, fontWeight: "bold", color: brand }}>{order.gstin ? "TAX INVOICE" : "INVOICE"}</Text>
              <Text>
                <Text style={{ fontWeight: "bold" }}>No: </Text>
                {order.number}
              </Text>
              <Text>
                <Text style={{ fontWeight: "bold" }}>Date: </Text>
                {date(order.createdAt)}
              </Text>
              <Text style={st.right}>
                <Text style={{ fontWeight: "bold" }}>Payment: </Text>
                {PAYMENT_LABEL[order.paymentMethod]} ({paymentLabel(order.paymentMethod, order.paymentStatus)})
              </Text>
            </View>
          </View>

          <View style={[st.row, { marginVertical: 14, gap: 10 }]}>
            <View style={st.box}>
              <Text style={{ fontWeight: "bold" }}>Bill to</Text>
              <Text>
                {order.customerName}
                {order.company ? `, ${order.company}` : ""}
              </Text>
              <Text>+91 {order.phone}</Text>
              {order.gstin ? <Text>GSTIN: {order.gstin}</Text> : null}
              {addr ? <Text>{addr}</Text> : null}
            </View>
            <View style={st.box}>
              <Text style={{ fontWeight: "bold" }}>Delivery</Text>
              <Text>{DELIVERY_LABEL[order.deliveryMethod]}</Text>
              <Text style={{ fontWeight: "bold", marginTop: 4 }}>Status</Text>
              <Text>{ORDER_STATUS[order.status].label}</Text>
            </View>
          </View>

          <View style={st.row} fixed>
            <Text style={[st.th, cols.n]}>#</Text>
            <Text style={[st.th, cols.item]}>Item</Text>
            <Text style={[st.th, cols.qty]}>Qty</Text>
            <Text style={[st.th, cols.amt]}>Amount (₹)</Text>
          </View>
          {order.items.map((i, n) => (
            <View style={st.row} key={i.id} wrap={false}>
              <Text style={[st.td, cols.n]}>{n + 1}</Text>
              <View style={[st.td, cols.item]}>
                <Text style={{ fontWeight: "bold" }}>{i.name}</Text>
                {i.summary ? <Text style={st.muted}>{i.summary}</Text> : null}
                {i.hsnCode || i.gstRate !== null ? (
                  <Text style={st.muted}>{[i.hsnCode && `HSN ${i.hsnCode}`, i.gstRate !== null && `GST ${Number(i.gstRate)}%`].filter(Boolean).join(" · ")}</Text>
                ) : null}
                {i.notes ? <Text style={st.muted}>Notes: {i.notes}</Text> : null}
              </View>
              <Text style={[st.td, cols.qty]}>{i.quantity}</Text>
              <Text style={[st.td, cols.amt]}>{i.price === null ? "Quote" : money(i.price)}</Text>
            </View>
          ))}

          <View style={{ width: "45%", marginLeft: "55%", marginTop: 10 }} wrap={false}>
            <View style={st.totRow}>
              <Text>Subtotal</Text>
              <Text>{money(order.subtotal)}</Text>
            </View>
            {Number(order.designFee) > 0 && (
              <View style={st.totRow}>
                <Text>Design fee</Text>
                <Text>{money(order.designFee)}</Text>
              </View>
            )}
            {Number(order.discount) > 0 && (
              <View style={st.totRow}>
                <Text>Discount ({order.couponCode})</Text>
                <Text>−{money(order.discount)}</Text>
              </View>
            )}
            <View style={st.totRow}>
              <Text>Delivery</Text>
              <Text>{money(order.deliveryFee)}</Text>
            </View>
            {Number(order.codFee) > 0 && (
              <View style={st.totRow}>
                <Text>COD handling</Text>
                <Text>{money(order.codFee)}</Text>
              </View>
            )}
            <View style={st.grand}>
              <Text>Total</Text>
              <Text>₹ {money(order.total)}</Text>
            </View>
          </View>

          {order.hasQuote ? <Text style={[st.muted, { marginTop: 8 }]}>Ask-for-price items are billed separately once priced.</Text> : null}
          <Text style={[st.muted, { marginTop: 22 }]}>
            Prices are inclusive of applicable GST. Thank you for choosing {s.store_name}
            {s.tagline ? ` — ${s.tagline}` : ""}.
          </Text>
          {bank ? <Text style={[st.muted, { fontSize: 8 }]}>{bank}</Text> : null}
        </View>
      </Page>
    </Document>
  );
  return renderToBuffer(doc);
}
