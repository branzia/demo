import { notFound } from "next/navigation";

/** Any unknown URL shows the storefront's own 404 page (inside the shop layout). */
export default function Missing() {
  notFound();
}
