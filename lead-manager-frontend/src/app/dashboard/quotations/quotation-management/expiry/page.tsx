"use client";

import { useLeadManagerRole } from "@/hooks/useLeadManagerRole";
import { OrganisationQuotationExpiryManagePage } from "@/components/quotations/organisation";
import { ManagerQuotationExpiryManagePage } from "@/components/quotations/team/manager";
import { CoordinatorQuotationExpiryManagePage } from "@/components/quotations/team/coordinator";
import { MyQuotationExpiryManagePage } from "@/components/quotations/my";

export default function QuotationExpiryManagementRoutePage() {
  const { isAdmin, isManager, isCoordinator, loading } = useLeadManagerRole();

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[300px]">
        <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (isAdmin) return <OrganisationQuotationExpiryManagePage portalHome="/dashboard" />;
  if (isManager) return <ManagerQuotationExpiryManagePage portalHome="/dashboard" />;
  if (isCoordinator) return <CoordinatorQuotationExpiryManagePage portalHome="/dashboard" />;
  return <MyQuotationExpiryManagePage portalHome="/dashboard" />;
}
