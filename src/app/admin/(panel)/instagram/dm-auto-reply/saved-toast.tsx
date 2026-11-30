"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { showToast } from "@/components/admin/action-modal";

/** The DM builder redirects here with ?saved=live|draft: show the toast once, then drop the param. */
export function SavedToast({ saved }: { saved?: string }) {
  const router = useRouter();
  const path = usePathname();
  useEffect(() => {
    if (!saved) return;
    showToast(saved === "live" ? "Auto-reply is live" : "Draft saved");
    router.replace(path, { scroll: false });
  }, [saved, router, path]);
  return null;
}
