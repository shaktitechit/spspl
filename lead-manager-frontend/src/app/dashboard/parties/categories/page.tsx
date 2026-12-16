import { redirect } from "next/navigation";

export default function PartyCategoriesRedirectPage() {
  redirect("/dashboard/parties?view=categories");
}
