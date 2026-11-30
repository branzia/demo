import Link from "next/link";
import type { Automation } from "@/generated/prisma/client";
import { deleteAutomation, setAutomationStatus } from "@/modules/social/admin-actions";
import { ActButton } from "./social-client";

/** Where "Edit" goes for an automation row. */
export function automationEditUrl(a: Pick<Automation, "id" | "trigger" | "mediaId">, from: string) {
  return a.trigger === "comment"
    ? `/admin/instagram/automation-setup/${a.mediaId ?? "all"}?from=${encodeURIComponent(from)}`
    : `/admin/instagram/dm-auto-reply/builder/${a.id}`;
}

/** Edit / Pause / Resume / Go Live / Delete links for one automation row. */
export function RowActions({ automation: a, from }: { automation: Pick<Automation, "id" | "trigger" | "mediaId" | "status" | "name">; from: string }) {
  return (
    <div className="flex items-center justify-end gap-3 text-xs font-semibold whitespace-nowrap">
      <Link href={automationEditUrl(a, from)} className="text-gray-600 hover:text-gray-900">
        Edit
      </Link>
      {a.status === "active" ? (
        <ActButton action={setAutomationStatus.bind(null, a.id, "pause")} confirm="Pause this automation? It stops replying until you resume it." className="text-amber-600 hover:text-amber-800">
          Pause
        </ActButton>
      ) : a.status === "paused" ? (
        <ActButton action={setAutomationStatus.bind(null, a.id, "resume")} className="text-emerald-600 hover:text-emerald-800">
          Resume
        </ActButton>
      ) : (
        <ActButton action={setAutomationStatus.bind(null, a.id, "live")} className="text-primary-600 hover:text-primary-800">
          Go Live
        </ActButton>
      )}
      <ActButton action={deleteAutomation.bind(null, a.id)} confirm={`Delete '${a.name}'? It stops running. Past reply history is kept.`} className="text-red-600 hover:text-red-800">
        Delete
      </ActButton>
    </div>
  );
}
