import { redirect } from "next/navigation";

export default function PartyCitiesRedirectPage() {
  redirect("/dashboard/parties?view=cities");
}
