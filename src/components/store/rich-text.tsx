import { Fragment, type ReactNode } from "react";

/**
 * Light formatting for shop-owner text from Settings, rendered safely (no HTML):
 * **bold** and *highlighted* (coloured in headings).
 */
export function Rich({ text }: { text: string }): ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) return <b key={i}>{part.slice(2, -2)}</b>;
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) return <em key={i}>{part.slice(1, -1)}</em>;
    return <Fragment key={i}>{part}</Fragment>;
  });
}

/** Paragraphs (blank line between), single line breaks kept. */
export function RichParagraphs({ paragraphs, className }: { paragraphs: string[]; className?: string }) {
  return paragraphs.map((p, i) => (
    <p key={i} className={className}>
      {p.split(/\r?\n/).map((line, j) => (
        <Fragment key={j}>
          {j > 0 && <br />}
          <Rich text={line} />
        </Fragment>
      ))}
    </p>
  ));
}
