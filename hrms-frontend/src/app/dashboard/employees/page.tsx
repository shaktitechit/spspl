"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRightLeft,
  Building,
  CheckCircle2,
  PauseCircle,
  Pencil,
  Search,
  UserPlus,
  Users,
} from "lucide-react";
import { useActiveWorkspace } from "@/hooks/useActiveWorkspace";
import { NoWorkspaceState } from "@/components/hrms/NoWorkspaceState";
import { AddEmployeesFromAuthModal } from "@/components/hrms/AddEmployeesFromAuthModal";
import { EditEmployeeModal } from "@/components/hrms/EditEmployeeModal";
import {
  EmployeeStatusModal,
  type EmployeeStatusAction,
} from "@/components/hrms/EmployeeStatusModal";
import { ShiftWorkspaceModal } from "@/components/hrms/ShiftWorkspaceModal";
import {
  useGetDepartmentsQuery,
  useGetEmployeesQuery,
} from "@/store/api/employeeApiSlice";
import { useGetShiftsQuery } from "@/store/api/attendanceApiSlice";
import { useGetAuthDepartmentsQuery } from "@/store/api/directoryApiSlice";
import type { Employee } from "@/types/hrms";

export default function EmployeesPage() {
  const { workspace, workspaceId, isLoading: wsLoading } = useActiveWorkspace();
  const [tab, setTab] = useState<"employees" | "departments">("employees");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [deptFilter, setDeptFilter] = useState("all");

  const { data: empRes, isLoading: empLoading } = useGetEmployeesQuery(
    {
      workspaceId: workspaceId || "",
      search: search || undefined,
      status: statusFilter !== "all" ? statusFilter : undefined,
      department: deptFilter !== "all" ? deptFilter : undefined,
    },
    { skip: !workspaceId }
  );
  const { data: deptRes } = useGetDepartmentsQuery(workspaceId || "", { skip: !workspaceId });
  const { data: authDeptsRes } = useGetAuthDepartmentsQuery();
  const { data: shiftRes } = useGetShiftsQuery(workspaceId || "", { skip: !workspaceId });

  const employees = useMemo(() => empRes?.data ?? [], [empRes]);
  const departments = deptRes?.data ?? [];
  const authDepartments = authDeptsRes?.data ?? [];
  const shifts = shiftRes?.data ?? [];

  const [showAuthPicker, setShowAuthPicker] = useState(false);
  const [editingEmp, setEditingEmp] = useState<Employee | null>(null);
  const [shiftingEmp, setShiftingEmp] = useState<Employee | null>(null);
  const [statusAction, setStatusAction] = useState<{
    employee: Employee;
    targetStatus: EmployeeStatusAction;
  } | null>(null);

  if (!wsLoading && !workspace) {
    return <NoWorkspaceState />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-bold text-foreground">
            Employees {workspace ? `— ${workspace.name}` : ""}
          </h1>
          <p className="text-xs text-muted">
            Add employees & departments from Auth Service, and configure shifts & salary
            structures.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-border bg-card p-1 text-xs">
            <button
              type="button"
              onClick={() => setTab("employees")}
              className={`rounded-lg px-3 py-1.5 font-semibold transition cursor-pointer ${
                tab === "employees"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted hover:text-foreground"
              }`}
            >
              Employees ({employees.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("departments")}
              className={`rounded-lg px-3 py-1.5 font-semibold transition cursor-pointer ${
                tab === "departments"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted hover:text-foreground"
              }`}
            >
              Departments ({departments.length})
            </button>
          </div>

          {tab === "employees" && (
            <button
              type="button"
              onClick={() => setShowAuthPicker((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover transition cursor-pointer"
            >
              <UserPlus className="h-4 w-4" />
              <span>Add from Auth Users</span>
            </button>
          )}
        </div>
      </div>

      {tab === "employees" ? (
        <>
          {/* Filters */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                type="text"
                placeholder="Search by name, code, email, department, or designation..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-xl border border-border bg-card pl-9 pr-3 py-2 text-xs text-foreground focus:outline-none focus:border-primary"
              />
            </div>
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="rounded-xl border border-border bg-card px-3 py-2 text-xs text-foreground"
            >
              <option value="all">All Departments</option>
              {authDepartments.map((d) => (
                <option key={d._id} value={d.code}>
                  {d.name} ({d.code})
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-border bg-card px-3 py-2 text-xs text-foreground"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="deactivated">Deactivated</option>
            </select>
          </div>

          {/* Table */}
          <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
            {empLoading ? (
              <div className="p-8 text-center text-xs text-muted">Loading employees...</div>
            ) : employees.length === 0 ? (
              <div className="p-10 text-center">
                <Users className="mx-auto h-8 w-8 text-muted" />
                <p className="mt-2 text-sm font-semibold text-foreground">No employees found</p>
                <p className="mt-1 text-xs text-muted">
                  Click &ldquo;Add from Auth Users&rdquo; to onboard users from Auth Service into
                  this workspace.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border bg-surface-muted/50 text-[11px] uppercase text-muted">
                    <tr>
                      <th className="px-4 py-3">Code</th>
                      <th className="px-4 py-3">Employee</th>
                      <th className="px-4 py-3">Department</th>
                      <th className="px-4 py-3">Shift</th>
                      <th className="px-4 py-3">Gross Salary</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {employees.map((emp) => {
                      const deptName =
                        emp.department ||
                        (typeof emp.departmentId === "object" && emp.departmentId
                          ? emp.departmentId.name
                          : "—");
                      const shiftName =
                        typeof emp.shiftId === "object" && emp.shiftId ? emp.shiftId.name : "—";
                      const gross =
                        (emp.salaryStructure?.basic || 0) +
                        (emp.salaryStructure?.hra || 0) +
                        (emp.salaryStructure?.allowances || 0);
                      return (
                        <tr key={emp._id} className="hover:bg-surface-muted/30">
                          <td className="px-4 py-3 font-mono font-semibold text-primary">
                            {emp.employeeCode}
                          </td>
                          <td className="px-4 py-3">
                            <Link
                              href={`/dashboard/employees/${emp._id}`}
                              className="font-semibold text-foreground hover:text-primary transition"
                            >
                              {emp.firstName} {emp.lastName}
                            </Link>
                            <div className="text-[11px] text-muted">
                              {emp.designation || emp.email || "—"}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <span className="rounded-lg bg-surface-muted px-2 py-0.5 text-[10px] font-bold uppercase text-foreground">
                              {deptName}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-muted">{shiftName}</td>
                          <td className="px-4 py-3 font-semibold text-foreground">
                            {workspace?.currency || "INR"} {gross.toLocaleString()}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                emp.status === "active"
                                  ? "bg-emerald-500/15 text-emerald-500"
                                  : "bg-amber-500/15 text-amber-500"
                              }`}
                            >
                              {emp.status}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1">
                              {emp.status === "active" && (
                                <button
                                  type="button"
                                  onClick={() => setShiftingEmp(emp)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-[11px] font-semibold text-muted hover:border-primary/50 hover:bg-primary/10 hover:text-primary cursor-pointer"
                                  title="Shift Workspace"
                                >
                                  <ArrowRightLeft className="h-3 w-3" />
                                  <span>Shift</span>
                                </button>
                              )}
                              {emp.status === "active" ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setStatusAction({
                                      employee: emp,
                                      targetStatus: "deactivated",
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-[11px] font-semibold text-amber-500 hover:border-amber-500/50 hover:bg-amber-500/10 cursor-pointer"
                                  title="Deactivate Employee"
                                >
                                  <PauseCircle className="h-3 w-3" />
                                  <span>Deactivate</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setStatusAction({
                                      employee: emp,
                                      targetStatus: "active",
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-[11px] font-semibold text-emerald-500 hover:border-emerald-500/50 hover:bg-emerald-500/10 cursor-pointer"
                                  title="Activate Employee"
                                >
                                  <CheckCircle2 className="h-3 w-3" />
                                  <span>Activate</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setEditingEmp(emp)}
                                className="rounded-lg p-1.5 text-muted hover:bg-surface-muted hover:text-foreground cursor-pointer"
                                title="Edit"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-foreground">
                Departments (Synced from Auth Service)
              </h2>
              <p className="text-[11px] text-muted">
                Departments are managed centrally in Auth Service. Counts below reflect employees in{" "}
                <span className="font-semibold text-foreground">{workspace?.name}</span>.
              </p>
            </div>
          </div>

          {departments.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted">
              <Building className="mx-auto h-7 w-7 text-muted mb-2" />
              No departments found in Auth Service.
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {departments.map((d) => (
                <div
                  key={d._id}
                  className="flex items-center justify-between rounded-xl border border-border bg-surface-muted/40 p-4"
                >
                  <div>
                    <div className="text-xs font-bold text-foreground">{d.name}</div>
                    <div className="mt-0.5 text-[10px] font-mono uppercase text-muted">
                      {d.code}
                    </div>
                  </div>
                  <div className="rounded-lg bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">
                    {d.employeeCount ?? 0} emp
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <AddEmployeesFromAuthModal
        open={showAuthPicker}
        onClose={() => setShowAuthPicker(false)}
        workspaceId={workspaceId || ""}
        workspaceName={workspace?.name}
        existingEmployees={employees}
        authDepartments={authDepartments}
        shifts={shifts}
      />

      <EditEmployeeModal
        employee={editingEmp}
        onClose={() => setEditingEmp(null)}
        workspaceId={workspaceId || ""}
        authDepartments={authDepartments}
        shifts={shifts}
        employees={employees}
      />

      <EmployeeStatusModal
        employee={statusAction?.employee ?? null}
        targetStatus={statusAction?.targetStatus ?? null}
        workspaceId={workspaceId || ""}
        onClose={() => setStatusAction(null)}
      />

      <ShiftWorkspaceModal
        employee={shiftingEmp}
        onClose={() => setShiftingEmp(null)}
      />
    </div>
  );
}
