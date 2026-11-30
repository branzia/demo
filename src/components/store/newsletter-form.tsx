"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { Messages } from "@/modules/storefront/messages";
import { subscribeNewsletter, type NewsletterFormState } from "@/modules/newsletter/actions";
import { storeTw } from "@/components/store/tw";

type Copy = Pick<
  Messages,
  "newsletter_email" | "newsletter_submit" | "newsletter_pending" | "newsletter_consent" | "newsletter_privacy"
>;

const initialState: NewsletterFormState = { status: "idle", message: "" };

export function NewsletterForm({ copy }: { copy: Copy }) {
  const [state, action, pending] = useActionState(subscribeNewsletter, initialState);

  return (
    <form action={action} className={storeTw("newsletter-form")}>
      <div className={storeTw("newsletter-row")}>
        <label className={storeTw("sr-only")} htmlFor="newsletter-email">{copy.newsletter_email}</label>
        <input
          id="newsletter-email"
          name="email"
          type="email"
          autoComplete="email"
          maxLength={191}
          placeholder={copy.newsletter_email}
          required
          aria-invalid={state.status === "error" || undefined}
          aria-describedby="newsletter-status"
        />
        <button type="submit" disabled={pending}>
          {pending ? copy.newsletter_pending : copy.newsletter_submit}
        </button>
      </div>
      <div className={storeTw("newsletter-honeypot")} aria-hidden="true">
        <label htmlFor="newsletter-website">Leave this field empty</label>
        <input id="newsletter-website" name="website" tabIndex={-1} autoComplete="off" />
      </div>
      <label className={storeTw("newsletter-consent")}>
        <input type="checkbox" name="consent" value="on" required />
        <span>
          {copy.newsletter_consent}{" "}
          <Link href="/policy/privacy">{copy.newsletter_privacy}</Link>
        </span>
      </label>
      <p id="newsletter-status" className={storeTw("newsletter-status")} data-status={state.status} role="status" aria-live="polite">
        {state.message}
      </p>
    </form>
  );
}
