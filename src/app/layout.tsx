import type { Metadata } from "next";
import { Barlow_Condensed, Instrument_Sans, Mukta_Malar } from "next/font/google";
import "./globals.css";

const instrument = Instrument_Sans({ variable: "--font-instrument", subsets: ["latin"] });
const barlow = Barlow_Condensed({ variable: "--font-barlow", subsets: ["latin"], weight: ["600", "700"] });
// Storefront text font; covers Latin and Tamil
const mukta = Mukta_Malar({ variable: "--font-mukta", subsets: ["latin", "tamil"], weight: ["400", "500", "700"] });

export const metadata: Metadata = {
  title: { default: "Store", template: "%s" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${instrument.variable} ${barlow.variable} ${mukta.variable} h-full antialiased`}>
      <body className="min-h-full font-sans">{children}</body>
    </html>
  );
}
