import { redirect } from "next/navigation";

export default function PartyStatesRedirectPage() {
  redirect("/dashboard/parties?view=states");
}
