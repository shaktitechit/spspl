"use client";

import React from "react";
import { QuotationExpiryManagementPage } from "../shared/QuotationExpiryManagementPage";

export function OrganisationQuotationExpiryManagePage({
  portalHome = "/dashboard",
}: {
  portalHome?: string;
}) {
  return <QuotationExpiryManagementPage portalHome={portalHome} scope="organisation" />;
}
