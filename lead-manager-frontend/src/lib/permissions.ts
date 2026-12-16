import type { AuthUser } from "@/types/leadManager";
import { isAdmin, isManager } from "@/utils/authStorage";

export function getUserPermissionCodes(user: unknown): string[] {
  if (!user || typeof user !== "object") return [];
  const codes = (user as { permissionCodes?: unknown }).permissionCodes;
  if (!Array.isArray(codes)) return [];
  return codes.filter((c): c is string => typeof c === "string");
}

export function userHasAnyPermission(user: unknown, required: string[]): boolean {
  const codes = getUserPermissionCodes(user);
  if (codes.includes("*")) return true;
  return required.some((code) => codes.includes(code));
}

/** Admin and Manager roles in Lead Manager may bulk-upload parties. */
export function canBulkUploadParties(user: unknown): boolean {
  const authUser = (user ?? null) as AuthUser | null;
  if (isAdmin(authUser) || isManager(authUser)) return true;
  return userHasAnyPermission(user, ["parties:manage", "*"]);
}

/** Admin and Manager roles in Lead Manager may bulk-upload/delete party geo master data. */
export function canBulkManagePartyGeo(user: unknown): boolean {
  return canBulkUploadParties(user);
}

/** Admin and Manager roles may manage leads and masters. */
export function canManageLeads(user: unknown): boolean {
  const authUser = (user ?? null) as AuthUser | null;
  if (isAdmin(authUser) || isManager(authUser)) return true;
  return userHasAnyPermission(user, ["leads:manage", "*"]);
}
