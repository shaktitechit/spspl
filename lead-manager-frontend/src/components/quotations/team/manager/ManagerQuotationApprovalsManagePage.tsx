"use client";

import React from "react";
import { QuotationApprovalsManagementPage } from "../../shared/QuotationApprovalsManagementPage";

export function ManagerQuotationApprovalsManagePage({
  portalHome = "/dashboard",
}: {
  portalHome?: string;
}) {
  return <QuotationApprovalsManagementPage portalHome={portalHome} scope="manager" />;
}
