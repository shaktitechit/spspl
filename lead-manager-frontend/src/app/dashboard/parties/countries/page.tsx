import { redirect } from "next/navigation";

export default function PartyCountriesRedirectPage() {
  redirect("/dashboard/parties?view=countries");
}
