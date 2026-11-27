"use client";

import { useLeadManagerRole } from "@/hooks/useLeadManagerRole";
import { OrganisationFollowUpsManagePage } from "@/components/leads/organisation";
import { ManagerFollowUpsManagePage } from "@/components/leads/team/manager";
import { CoordinatorFollowUpsManagePage } from "@/components/leads/team/coordinator";
import { MyFollowUpsManagePage } from "@/components/leads/my";

export default function FollowUpsManagementRoutePage() {
  const { isAdmin, isManager, isCoordinator } = useLeadManagerRole();

  if (isAdmin) return <OrganisationFollowUpsManagePage portalHome="/dashboard" />;
  if (isManager) return <ManagerFollowUpsManagePage portalHome="/dashboard" />;
  if (isCoordinator) return <CoordinatorFollowUpsManagePage portalHome="/dashboard" />;
  return <MyFollowUpsManagePage portalHome="/dashboard" />;
}
