import { Suspense } from "react";
import { MastersAccessGuard } from "@/components/portal/shared/MastersAccessGuard";
import ListProductsPage from "@/components/portal/shared/products/pages/ListProductsPage";

export default function ProductsPage() {
  return (
    <MastersAccessGuard>
      <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading Product Master...</div>}>
        <ListProductsPage portalHome="/dashboard" />
      </Suspense>
    </MastersAccessGuard>
  );
}
