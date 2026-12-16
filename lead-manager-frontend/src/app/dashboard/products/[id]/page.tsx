import { MastersAccessGuard } from "@/components/portal/shared/MastersAccessGuard";
import ProductDetailPage from "@/components/portal/shared/products/pages/ProductDetailPage";

export default async function ProductDetailRoutePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <MastersAccessGuard>
      <ProductDetailPage id={id} portalHome="/dashboard" />
    </MastersAccessGuard>
  );
}
