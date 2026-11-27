"use client";

import Script from "next/script";
import { useCallback, useEffect, useRef, useState, startTransition } from "react";
import { verifyRazorpayPayment } from "@/modules/checkout/actions";

type RazorpayResponse = { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string };
type RazorpayOptions = Record<string, unknown> & { order_id: string };
declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions & { handler: (r: RazorpayResponse) => void }) => { open(): void };
  }
}

/** Opens Razorpay Checkout as soon as its script loads, and again from the button. */
export function RazorpayButton({ label, options, number }: { label: string; options: RazorpayOptions; number: string }) {
  const [ready, setReady] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const opened = useRef(false);

  const open = useCallback(() => {
    if (!window.Razorpay) return;
    new window.Razorpay({
      ...options,
      handler: (r) => {
        setVerifying(true);
        startTransition(() => verifyRazorpayPayment(number, r));
      },
    }).open();
  }, [options, number]);

  useEffect(() => {
    if (ready && !opened.current) {
      opened.current = true;
      open();
    }
  }, [ready, open]);

  return (
    <>
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="afterInteractive" onReady={() => setReady(true)} />
      <button type="button" className="btn btn-primary mt-6" onClick={open} disabled={!ready || verifying}>
        {label}
      </button>
    </>
  );
}
