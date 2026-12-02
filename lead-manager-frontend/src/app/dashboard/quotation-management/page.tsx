import { redirect } from "next/navigation";

export default function StandaloneQuotationManagementIndexPage() {
  redirect("/dashboard/quotations/quotation-management/expiry");
}
