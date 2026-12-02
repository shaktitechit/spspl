"use client";

import React from "react";
import { QuotationApprovalsManagementPage } from "../../shared/QuotationApprovalsManagementPage";

export function CoordinatorQuotationApprovalsManagePage({
  portalHome = "/dashboard",
}: {
  portalHome?: string;
}) {
  return <QuotationApprovalsManagementPage portalHome={portalHome} scope="coordinator" />;
}
