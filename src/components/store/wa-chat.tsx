"use client";

import { useEffect, useRef, useState } from "react";
import { SendIcon, WhatsAppIcon } from "./icons";

export type WaChatText = {
  wa_float: string;
  wa_default: string;
  wa_replies: string;
  wa_bubble: string;
  wa_ph: string;
  wa_msg_aria: string;
  wa_send_aria: string;
  wa_close_aria: string;
  wa_teaser: string;
};

const SEEN_KEY = "bz_wa_seen";

/**
 * Floating WhatsApp chat box. Topic chips fill the message; Send opens WhatsApp
 * with it. A teaser bubble shows once per visitor after 8 s. Any element with
 * data-wa-msg (hero / product "ask on WhatsApp") opens the box pre-filled.
 */
export function WaChat({ number, name, topics, t }: { number: string; name: string; topics: [string, string][]; t: WaChatText }) {
  const [open, setOpen] = useState(false);
  const [teaser, setTeaser] = useState(false);
  const [msg, setMsg] = useState("");
  const [topic, setTopic] = useState<number | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const btn = useRef<HTMLButtonElement>(null);

  const focusBox = () =>
    requestAnimationFrame(() => {
      const el = box.current;
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    });

  const show = (prefill?: string) => {
    setOpen(true);
    setTeaser(false);
    setTopic(null);
    try {
      localStorage.setItem(SEEN_KEY, "1");
    } catch {}
    if (prefill !== undefined) setMsg(prefill);
    focusBox();
  };
  const close = () => {
    setOpen(false);
    btn.current?.focus();
  };

  useEffect(() => {
    let seen = false;
    try {
      seen = localStorage.getItem(SEEN_KEY) === "1";
    } catch {}
    const timer = seen ? undefined : setTimeout(() => setTeaser(true), 8000);
    const onClick = (e: MouseEvent) => {
      const trigger = (e.target as HTMLElement | null)?.closest<HTMLElement>("[data-wa-msg]");
      if (trigger) {
        e.preventDefault();
        show(trigger.dataset.waMsg ?? "");
      }
    };
    document.addEventListener("click", onClick);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("click", onClick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const send = () => {
    const text = msg.trim() || t.wa_default;
    window.open(`https://wa.me/${number}?text=${encodeURIComponent(text)}`, "_blank", "noopener");
    close();
    setMsg("");
  };

  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("");

  return (
    <div>
      {open && (
        <div className="wa-pop" role="dialog" aria-modal="false" aria-labelledby="waPopTitle">
          <div className="wa-pop-head">
            <div className="wa-avatar">{initials}</div>
            <div>
              <strong id="waPopTitle">{name}</strong>
              <span>
                <i className="wa-dot" /> {t.wa_replies}
              </span>
            </div>
            <button type="button" className="wa-close" onClick={close} aria-label={t.wa_close_aria}>
              ×
            </button>
          </div>
          <div className="wa-pop-body">
            <div className="wa-bubble">{t.wa_bubble}</div>
            {topics.length > 0 && (
              <div className="wa-chips">
                {topics.map(([label, text], i) => (
                  <button
                    key={i}
                    type="button"
                    className={topic === i ? "on" : undefined}
                    onClick={() => {
                      setTopic(i);
                      setMsg(text);
                      focusBox();
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <form
            className="wa-pop-foot"
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <textarea
              ref={box}
              value={msg}
              onChange={(e) => setMsg(e.target.value)}
              rows={2}
              placeholder={t.wa_ph}
              aria-label={t.wa_msg_aria}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
            />
            <button type="submit" className="wa-send" aria-label={t.wa_send_aria}>
              <SendIcon />
            </button>
          </form>
        </div>
      )}
      {teaser && !open && (
        <button type="button" className="wa-teaser" onClick={() => show()}>
          {t.wa_teaser}
        </button>
      )}
      <button ref={btn} type="button" className="wa-float" onClick={() => (open ? close() : show())} aria-expanded={open} aria-label={t.wa_float}>
        {open ? "×" : <WhatsAppIcon size={28} />}
      </button>
    </div>
  );
}
