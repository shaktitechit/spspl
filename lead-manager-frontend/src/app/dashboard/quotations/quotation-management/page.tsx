import { redirect } from "next/navigation";

export default function QuotationManagementIndexPage() {
  redirect("/dashboard/quotations/quotation-management/expiry");
}
