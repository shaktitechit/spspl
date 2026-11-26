"use client";

import React, { createContext, useContext, useEffect, useState, useMemo } from "react";
import {
  readSessionFromStorage,
  isExpenseAdmin,
  isExpenseFinance,
  isExpenseManager,
  isExpenseCoordinator,
  isExpenseElevated,
  isSuperAdmin,
} from "@/utils/authStorage";
import type { AuthUser } from "@/types/workPlanner";

export type ExpensePortalMode = "admin" | "manager" | "coordinator" | "finance";

interface ExpenseRoleContextType {
  activeMode: ExpensePortalMode;
  activeDesk: ExpensePortalMode;
  isAdmin: boolean;
  isFinance: boolean;
  isManager: boolean;
  isCoordinator: boolean;
  isElevated: boolean;
  isSuper: boolean;
  isCurrentAdminMode: boolean;
  isCurrentFinanceMode: boolean;
  isCurrentManagerMode: boolean;
  isCurrentCoordinatorMode: boolean;
  isCurrentElevatedMode: boolean;
  user: AuthUser | null;
}

const ExpenseRoleContext = createContext<ExpenseRoleContextType>({
  activeMode: "admin",
  activeDesk: "admin",
  isAdmin: false,
  isFinance: false,
  isManager: false,
  isCoordinator: false,
  isElevated: false,
  isSuper: false,
  isCurrentAdminMode: true,
  isCurrentFinanceMode: false,
  isCurrentManagerMode: false,
  isCurrentCoordinatorMode: false,
  isCurrentElevatedMode: true,
  user: null,
});

export function ExpenseRoleProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    const session = readSessionFromStorage();
    if (session?.user) {
      setUser(session.user);
    }
  }, []);

  const isAdmin = useMemo(() => isExpenseAdmin(user), [user]);
  const isFinance = useMemo(() => isExpenseFinance(user), [user]);
  const isManager = useMemo(() => isExpenseManager(user), [user]);
  const isCoordinator = useMemo(() => isExpenseCoordinator(user), [user]);
  const isElevated = useMemo(() => isExpenseElevated(user), [user]);
  const isSuper = useMemo(() => isSuperAdmin(user), [user]);

  // activeDesk determined strictly by assigned expense portal access role
  const activeMode: ExpensePortalMode = useMemo(() => {
    if (isAdmin) return "admin";
    if (isManager) return "manager";
    if (isCoordinator) return "coordinator";
    if (isFinance) return "finance";
    return "admin";
  }, [isAdmin, isManager, isCoordinator, isFinance]);

  const isCurrentAdminMode = activeMode === "admin";
  const isCurrentFinanceMode = activeMode === "finance";
  const isCurrentManagerMode = activeMode === "manager";
  const isCurrentCoordinatorMode = activeMode === "coordinator";
  const isCurrentElevatedMode = ["admin", "manager", "coordinator"].includes(activeMode);

  return (
    <ExpenseRoleContext.Provider
      value={{
        activeMode,
        activeDesk: activeMode,
        isAdmin,
        isFinance,
        isManager,
        isCoordinator,
        isElevated,
        isSuper,
        isCurrentAdminMode,
        isCurrentFinanceMode,
        isCurrentManagerMode,
        isCurrentCoordinatorMode,
        isCurrentElevatedMode,
        user,
      }}
    >
      {children}
    </ExpenseRoleContext.Provider>
  );
}

export function useExpenseRole() {
  return useContext(ExpenseRoleContext);
}

