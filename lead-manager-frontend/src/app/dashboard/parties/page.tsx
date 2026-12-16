import { Suspense } from "react";
import { MastersAccessGuard } from "@/components/portal/shared/MastersAccessGuard";
import ListPartiesPage from "@/components/portal/shared/parties/pages/ListPartiesPage";

export default function PartiesPage() {
  return (
    <MastersAccessGuard>
      <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading Party Master...</div>}>
        <ListPartiesPage portalHome="/dashboard" />
      </Suspense>
    </MastersAccessGuard>
  );
}
