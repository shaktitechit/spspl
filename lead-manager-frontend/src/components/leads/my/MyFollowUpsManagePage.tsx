"use client";

import React from "react";
import { FollowUpsManagementPage } from "../shared/FollowUpsManagementPage";

export function MyFollowUpsManagePage({
  portalHome = "/dashboard",
}: {
  portalHome?: string;
}) {
  return <FollowUpsManagementPage portalHome={portalHome} scope="my" />;
}
