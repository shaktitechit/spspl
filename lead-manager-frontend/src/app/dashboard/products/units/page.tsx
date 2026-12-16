import { redirect } from "next/navigation";

export default function ProductUnitsRedirectPage() {
  redirect("/dashboard/products?view=units");
}
