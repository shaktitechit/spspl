"use client";

import React from "react";
import { QuotationExpiryManagementPage } from "../../shared/QuotationExpiryManagementPage";

export function CoordinatorQuotationExpiryManagePage({
  portalHome = "/dashboard",
}: {
  portalHome?: string;
}) {
  return <QuotationExpiryManagementPage portalHome={portalHome} scope="coordinator" />;
}
