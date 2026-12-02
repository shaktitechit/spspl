"use client";

import React from "react";
import { QuotationApprovalsManagementPage } from "../shared/QuotationApprovalsManagementPage";

export function OrganisationQuotationApprovalsManagePage({
  portalHome = "/dashboard",
}: {
  portalHome?: string;
}) {
  return <QuotationApprovalsManagementPage portalHome={portalHome} scope="organisation" />;
}
