import type { Metadata } from "next";
import { getSettings } from "@/modules/settings/service";
import { storeTw } from "@/components/store/tw";

export const metadata: Metadata = { title: "Data deletion", robots: { index: false } };

/** Where Meta sends people after a data-deletion request (see /api/meta/[source]/data-deletion). */
export default async function DataDeletionPage({ searchParams }: PageProps<"/data-deletion">) {
  const [s, { code }] = await Promise.all([getSettings(), searchParams]);
  return (
    <section className={storeTw("wrap max-w-2xl! py-16")}>
      <h1 className={storeTw("text-3xl! text-secondary-800")}>Data deletion request</h1>
      {code ? (
        <>
          <p className={storeTw("mt-3")}>Your request has been processed. The messages, comments and profile details we stored from Instagram / Facebook for your account have been deleted.</p>
          <p className={storeTw("mt-3 text-sm text-muted")}>
            Confirmation code: <b>{String(code).slice(0, 32)}</b>
          </p>
        </>
      ) : (
        <p className={storeTw("mt-3")}>
          To have the messages and comments we stored from Instagram or Facebook deleted, remove our app from your Facebook / Instagram settings (Apps and websites), or message us and we will delete them.
        </p>
      )}
      <p className={storeTw("mt-3 text-sm text-muted")}>Questions? {[s.email, s.mobile].filter(Boolean).join(" · ")}</p>
    </section>
  );
}
