import { MastersAccessGuard } from "@/components/portal/shared/MastersAccessGuard";
import PartyDetailPage from "@/components/portal/shared/parties/pages/PartyDetailPage";

export default async function PartyDetailRoutePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <MastersAccessGuard>
      <PartyDetailPage id={id} portalHome="/dashboard" />
    </MastersAccessGuard>
  );
}
