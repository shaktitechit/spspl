import { redirect } from "next/navigation";

export default function ProductManufacturersRedirectPage() {
  redirect("/dashboard/products?view=manufacturers");
}
