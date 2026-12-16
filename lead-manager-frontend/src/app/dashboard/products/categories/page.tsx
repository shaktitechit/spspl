import { redirect } from "next/navigation";

export default function ProductCategoriesRedirectPage() {
  redirect("/dashboard/products?view=categories");
}
