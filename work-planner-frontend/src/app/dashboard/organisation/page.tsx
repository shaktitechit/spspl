import { AssignedUsersPage } from "@/components/workPlanner/settings/AssignedUsersPage";

export const metadata = {
  description: "Manage organisation users, team assignments, and default Work Planner policy & rules.",
};

export default function OrganisationPage() {
  return <AssignedUsersPage mode="organisation" />;
}
