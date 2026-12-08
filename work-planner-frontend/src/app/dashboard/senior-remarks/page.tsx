"use client";

import { Suspense } from "react";
import { SeniorRemarksPage } from "@/components/workPlanner/senior-remarks/SeniorRemarksPage";

export default function SeniorRemarksPageRoute() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-muted text-xs font-sans">Loading directives…</div>}>
      <SeniorRemarksPage />
    </Suspense>
  );
}
