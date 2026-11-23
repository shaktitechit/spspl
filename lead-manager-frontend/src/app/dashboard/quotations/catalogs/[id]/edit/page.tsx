"use client";

import { use } from "react";
import { CatalogFormPage } from "@/components/quotations/catalogs/CatalogFormPage";

export default function EditCatalogRoutePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const resolvedParams = use(params);
  return (
    <CatalogFormPage
      mode="edit"
      catalogId={resolvedParams.id}
      portalHome="/dashboard"
    />
  );
}
