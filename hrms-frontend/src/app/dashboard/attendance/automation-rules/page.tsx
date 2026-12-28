"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function AutomationRulesIndexPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/dashboard/attendance/automation-rules/punctuality");
  }, [router]);

  return null;
}
