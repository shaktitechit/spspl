"use client";

import { useLeadManagerRole } from "@/hooks/useLeadManagerRole";
import { OrganisationQuotationApprovalsManagePage } from "@/components/quotations/organisation";
import { ManagerQuotationApprovalsManagePage } from "@/components/quotations/team/manager";
import { CoordinatorQuotationApprovalsManagePage } from "@/components/quotations/team/coordinator";
import { MyQuotationApprovalsManagePage } from "@/components/quotations/my";

export default function QuotationApprovalsManagementRoutePage() {
  const { isAdmin, isManager, isCoordinator, loading } = useLeadManagerRole();

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[300px]">
        <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (isAdmin) return <OrganisationQuotationApprovalsManagePage portalHome="/dashboard" />;
  if (isManager) return <ManagerQuotationApprovalsManagePage portalHome="/dashboard" />;
  if (isCoordinator) return <CoordinatorQuotationApprovalsManagePage portalHome="/dashboard" />;
  return <MyQuotationApprovalsManagePage portalHome="/dashboard" />;
}
