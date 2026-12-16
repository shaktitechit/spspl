import { redirect } from "next/navigation";

export default function PartyZonesRedirectPage() {
  redirect("/dashboard/parties?view=zones");
}
