import { redirect } from "next/navigation";

export default function PartyDistrictsRedirectPage() {
  redirect("/dashboard/parties?view=districts");
}
