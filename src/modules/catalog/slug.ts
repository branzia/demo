import "server-only";
import { db } from "@/lib/db";

export function slugify(text: string): string {
  return (
    text
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 180) || "item"
  );
}

/** A slug that no other category / product uses, adding -2, -3… when needed. */
export async function uniqueSlug(kind: "category" | "product", wanted: string, exceptId?: number): Promise<string> {
  const base = slugify(wanted);
  for (let i = 1; i < 500; i++) {
    const slug = i === 1 ? base : `${base}-${i}`;
    const where = { slug, NOT: exceptId ? { id: exceptId } : undefined };
    const taken = kind === "category" ? await db.category.findFirst({ where }) : await db.product.findFirst({ where });
    if (!taken) return slug;
  }
  return `${base}-${Date.now()}`;
}
