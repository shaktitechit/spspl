"use client";

import React from "react";
import { useParams } from "next/navigation";
import { SaleDetailPage } from "@/components/sales/SaleDetailPage";

export default function SaleDetailRoutePage() {
  const params = useParams<{ id: string }>();
  return <SaleDetailPage id={params.id} portalHome="/dashboard" />;
}
