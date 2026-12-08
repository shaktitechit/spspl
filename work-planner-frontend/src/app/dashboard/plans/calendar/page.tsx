"use client";

import { Suspense } from "react";
import { WorkPlanCalendarPage } from "@/components/workPlanner/calendar";

export default function CalendarRoutePage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-400 font-sans">Loading calendar…</div>}>
      <WorkPlanCalendarPage />
    </Suspense>
  );
}
