"use client";

import { useEffect, useRef, useState } from "react";

type Palette = {
  primary: string;
  secondary: string;
  accent: string;
  surface: string;
  card: string;
  ink: string;
  muted: string;
  line: string;
};

const palettes: Record<string, { label: string; colors: string[]; values: Palette }> = {
  citrus: {
    label: "Ink & Terracotta",
    colors: ["#a93f22", "#1d1a16", "#f7f4ee"],
    values: { primary: "#a93f22", secondary: "#1d1a16", accent: "#f4e2d8", surface: "#f7f4ee", card: "#fffdf9", ink: "#1d1a16", muted: "#6f685f", line: "#e1ddd7" },
  },
  botanical: {
    label: "Deep Teal & Copper",
    colors: ["#0f766e", "#102a2a", "#d6a36a"],
    values: { primary: "#0f766e", secondary: "#102a2a", accent: "#d6a36a", surface: "#f1f5f2", card: "#fbfdfb", ink: "#142322", muted: "#64736f", line: "#dbe5e1" },
  },
  midnight: {
    label: "Sapphire & Champagne",
    colors: ["#315b82", "#12253a", "#c9a76a"],
    values: { primary: "#315b82", secondary: "#12253a", accent: "#c9a76a", surface: "#f2f5f7", card: "#ffffff", ink: "#172230", muted: "#687583", line: "#dce3e9" },
  },
  rose: {
    label: "Plum & Rose Gold",
    colors: ["#7c4057", "#2b1b24", "#d2a19b"],
    values: { primary: "#7c4057", secondary: "#2b1b24", accent: "#d2a19b", surface: "#f7f1f3", card: "#fffafa", ink: "#281a21", muted: "#76636a", line: "#e8dce1" },
  },
};

const fonts = {
  mukta: { label: "Mukta", family: "var(--font-mukta)" },
  instrument: { label: "Instrument", family: "var(--font-instrument)" },
  barlow: { label: "Barlow", family: "var(--font-barlow)" },
};

type PreviewSettings = {
  palette: string;
  font: string;
  mode: "light" | "dark" | "auto";
  density: "spacious" | "balanced" | "compact";
  corners: "sharp" | "soft" | "round";
  cards: "clean" | "editorial";
  motion: "full" | "reduced";
};

const defaults: PreviewSettings = { palette: "citrus", font: "mukta", mode: "light", density: "balanced", corners: "soft", cards: "clean", motion: "full" };

function applyPreview(settings: PreviewSettings) {
  const root = document.documentElement;
  const colors = palettes[settings.palette]?.values || palettes.citrus.values;
  for (const [key, value] of Object.entries(colors)) root.style.setProperty(`--color-${key}`, value);
  const selectedFont = fonts[settings.font as keyof typeof fonts] || fonts.mukta;
  root.style.setProperty("--font-store", selectedFont.family);
  root.style.setProperty("--font-head", selectedFont.family);
  const dark = settings.mode === "dark" || (settings.mode === "auto" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  if (dark) {
    root.style.setProperty("--color-surface", "#171614");
    root.style.setProperty("--color-card", "#211f1c");
    root.style.setProperty("--color-ink", "#f7f4ee");
    root.style.setProperty("--color-muted", "#b8afa5");
    root.style.setProperty("--color-line", "#3b3630");
  }
  root.dataset.storeMode = settings.mode;
  root.dataset.storeDensity = settings.density;
  root.dataset.storeCorners = settings.corners;
  root.dataset.storeCards = settings.cards;
  root.dataset.storeMotion = settings.motion;
}

export function StoreStylePreview({ initialFont = "mukta" }: { initialFont?: string }) {
  const [open, setOpen] = useState(false);
  const [settings, setSettings] = useState<PreviewSettings>({ ...defaults, font: initialFont });
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const saved = { ...defaults, ...JSON.parse(localStorage.getItem("branzia-style-preview-v3") || "null"), font: initialFont } as PreviewSettings;
      setSettings(saved);
      applyPreview(saved);
    } catch {
      applyPreview(defaults);
    }
  }, []);

  useEffect(() => {
    const close = (event: MouseEvent) => ref.current && !ref.current.contains(event.target as Node) && setOpen(false);
    const escape = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", escape);
    };
  }, []);

  const choose = (change: Partial<PreviewSettings>) => {
    const next = { ...settings, ...change };
    setSettings(next);
    applyPreview(next);
    localStorage.setItem("branzia-style-preview-v3", JSON.stringify(next));
  };

  return (
    <div className="style-preview" ref={ref}>
      <button type="button" className="style-preview-trigger" onClick={() => setOpen((value) => !value)} aria-expanded={open} aria-haspopup="dialog" aria-label="Open storefront style settings" title="Style settings">
        <span className="style-preview-gear" aria-hidden="true">⚙</span>
      </button>
      {open && (
        <div className="style-preview-panel" role="dialog" aria-label="Storefront style preview">
          <div className="style-preview-heading">
            <div><strong>Make it yours</strong><span>Preview the storefront live</span></div>
            <button type="button" className="style-preview-close" onClick={() => setOpen(false)} aria-label="Close style preview">×</button>
          </div>
          <p className="style-preview-label">Colour pattern</p>
          <div className="style-preview-palettes">
            {Object.entries(palettes).map(([key, option]) => (
              <button type="button" key={key} className={settings.palette === key ? "style-choice active" : "style-choice"} onClick={() => choose({ palette: key })}>
                <span className="style-swatches">{option.colors.map((color) => <i key={color} style={{ background: color }} />)}</span>
                <span><b>{option.label}</b></span>
                {settings.palette === key && <em>✓</em>}
              </button>
            ))}
          </div>
          <p className="style-preview-label">Typography</p>
          <div className="style-preview-fonts">
            {Object.entries(fonts).map(([key, option]) => (
              <button type="button" key={key} className={settings.font === key ? "style-font active" : "style-font"} onClick={() => choose({ font: key })}>{option.label}<span>Aa</span></button>
            ))}
          </div>
          <p className="style-preview-label">Theme mode</p>
          <div className="style-preview-options">
            {(["light", "dark", "auto"] as const).map((key) => <button type="button" key={key} className={settings.mode === key ? "style-option active" : "style-option"} onClick={() => choose({ mode: key })}>{key[0].toUpperCase() + key.slice(1)}</button>)}
          </div>
          <p className="style-preview-label">Storefront feel</p>
          <div className="style-preview-options">
            {(["spacious", "balanced", "compact"] as const).map((key) => <button type="button" key={key} className={settings.density === key ? "style-option active" : "style-option"} onClick={() => choose({ density: key })}>{key[0].toUpperCase() + key.slice(1)}</button>)}
          </div>
          <div className="style-preview-subgrid">
            <div><p className="style-preview-label">Corners</p><div className="style-preview-options">{(["sharp", "soft", "round"] as const).map((key) => <button type="button" key={key} className={settings.corners === key ? "style-option active" : "style-option"} onClick={() => choose({ corners: key })}>{key[0].toUpperCase() + key.slice(1)}</button>)}</div></div>
            <div><p className="style-preview-label">Animations</p><div className="style-preview-options"><button type="button" className={settings.motion === "full" ? "style-option active" : "style-option"} onClick={() => choose({ motion: "full" })}>On</button><button type="button" className={settings.motion === "reduced" ? "style-option active" : "style-option"} onClick={() => choose({ motion: "reduced" })}>Off</button></div></div>
          </div>
          <p className="style-preview-label">Product cards</p>
          <div className="style-preview-options"><button type="button" className={settings.cards === "clean" ? "style-option active" : "style-option"} onClick={() => choose({ cards: "clean" })}>Clean</button><button type="button" className={settings.cards === "editorial" ? "style-option active" : "style-option"} onClick={() => choose({ cards: "editorial" })}>Editorial</button></div>
          <p className="style-preview-footnote">Your preview is saved on this device only.</p>
        </div>
      )}
    </div>
  );
}
