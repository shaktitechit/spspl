"use client";

import React from "react";
import { QuotationExpiryManagementPage } from "../shared/QuotationExpiryManagementPage";

export function MyQuotationExpiryManagePage({
  portalHome = "/dashboard",
}: {
  portalHome?: string;
}) {
  return <QuotationExpiryManagementPage portalHome={portalHome} scope="my" />;
}
