import { redirect } from "next/navigation";

export default function ProductGroupsRedirectPage() {
  redirect("/dashboard/products?view=groups");
}
