import { cx } from "./ui";

/**
 * The shop's wordmark: its logo when one is uploaded, otherwise the shop name
 * in Barlow Condensed with a brand-colour gradient and a small caption (ADMIN / ADMIN PANEL).
 */
export function Wordmark({
  name,
  logo,
  caption = "Admin",
  size = "md",
  className,
}: {
  name: string;
  logo?: string | null;
  caption?: string;
  size?: "md" | "lg";
  className?: string;
}) {
  if (logo) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={logo} alt={name} className={cx(size === "lg" ? "h-12" : "h-9", "w-auto", className)} />;
  }
  return (
    <span className={cx("wordmark", size === "lg" && "justify-items-center", className)} aria-label={`${name} ${caption}`}>
      <b className={size === "lg" ? "text-[30px]" : "text-[22px]"}>{name}</b>
      {caption && <small>{caption}</small>}
    </span>
  );
}
