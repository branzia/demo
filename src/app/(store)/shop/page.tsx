import { redirect } from "next/navigation";

/** There is no "all products" page: shoppers pick a category from the home page. */
export default function ShopPage() {
  redirect("/#departments");
}
