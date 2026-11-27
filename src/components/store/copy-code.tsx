"use client";

import { useState } from "react";

export function CopyCode({ code, label, done }: { code: string; label: string; done: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="acc-link"
      onClick={() => {
        navigator.clipboard?.writeText(code);
        setCopied(true);
        setTimeout(() => setCopied(false), 1600);
      }}
    >
      {copied ? done : label}
    </button>
  );
}
