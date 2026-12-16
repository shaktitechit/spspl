import { redirect } from "next/navigation";

export default function ProductBrandsRedirectPage() {
  redirect("/dashboard/products?view=brands");
}
