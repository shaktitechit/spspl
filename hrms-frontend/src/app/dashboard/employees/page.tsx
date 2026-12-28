"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRightLeft, Building, Check, Pencil, Search, Trash2, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import { useActiveWorkspace } from "@/hooks/useActiveWorkspace";
import { NoWorkspaceState } from "@/components/hrms/NoWorkspaceState";
import { ShiftWorkspaceModal } from "@/components/hrms/ShiftWorkspaceModal";
import {
  useDeleteEmployeeMutation,
  useGetDepartmentsQuery,
  useGetEmployeesQuery,
  useGetOtherWorkspaceUsersQuery,
  useImportFromAuthUsersMutation,
  useUpdateEmployeeMutation,
} from "@/store/api/employeeApiSlice";
import { useGetShiftsQuery } from "@/store/api/attendanceApiSlice";
import { useGetAuthDepartmentsQuery, useGetAuthUsersQuery } from "@/store/api/directoryApiSlice";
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

  const [importFromAuthUsers, { isLoading: importing }] = useImportFromAuthUsersMutation();
  const [updateEmployee, { isLoading: updatingEmp }] = useUpdateEmployeeMutation();
  const [deleteEmployee] = useDeleteEmployeeMutation();

  const employees = useMemo(() => empRes?.data ?? [], [empRes]);
  const departments = deptRes?.data ?? [];
  const authDepartments = authDeptsRes?.data ?? [];
  const shifts = shiftRes?.data ?? [];

  // Auth-service user picker state
  const [showAuthPicker, setShowAuthPicker] = useState(false);
  const [authSearch, setAuthSearch] = useState("");
  const [authDeptFilter, setAuthDeptFilter] = useState("all");
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [batchShiftId, setBatchShiftId] = useState("");
  const [batchEmploymentType, setBatchEmploymentType] =
    useState<Employee["employmentType"]>("full_time");

  const { data: authUsersRes, isLoading: authUsersLoading } = useGetAuthUsersQuery(
    { search: authSearch || undefined, department: authDeptFilter },
    { skip: !showAuthPicker }
  );
  const authUsers = authUsersRes?.data ?? [];
  const { data: otherWsUsersRes } = useGetOtherWorkspaceUsersQuery(workspaceId || "", {
    skip: !workspaceId || !showAuthPicker,
  });

  const existingAuthUserIds = useMemo(
    () => new Set(employees.map((e) => e.userId).filter(Boolean) as string[]),
    [employees]
  );

  const otherWsUserMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of otherWsUsersRes?.data ?? []) {
      if (item.userId) map.set(`id:${item.userId}`, item.workspaceName);
      if (item.email) map.set(`email:${item.email.toLowerCase()}`, item.workspaceName);
    }
    return map;
  }, [otherWsUsersRes]);

  // Edit employee modal state
  const [editingEmp, setEditingEmp] = useState<Employee | null>(null);
  const [shiftingEmp, setShiftingEmp] = useState<Employee | null>(null);
  const [empForm, setEmpForm] = useState({
    employeeCode: "",
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    department: "",
    designation: "",
    shiftId: "",
    employmentType: "full_time" as Employee["employmentType"],
    status: "active" as Employee["status"],
    basic: 0,
    hra: 0,
    allowances: 0,
    deductions: 0,
  });

  if (!wsLoading && !workspace) {
    return <NoWorkspaceState />;
  }

  const toggleSelectUser = (uid: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleImportUsers = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId || selectedUserIds.length === 0) {
      toast.error("Select at least one user from Auth Service");
      return;
    }
    try {
      const res = await importFromAuthUsers({
        workspaceId,
        body: {
          userIds: selectedUserIds,
          shiftId: batchShiftId || undefined,
          employmentType: batchEmploymentType,
        },
      }).unwrap();
      const otherWsCount = res.data.skippedOtherWorkspace || 0;
      const otherNames = (res.data.skippedOtherWorkspaceDetails || [])
        .map((d) => `${d.name} (${d.workspaceName})`)
        .slice(0, 3)
        .join(", ");
      const skipMsg = res.data.skippedCount
        ? ` (${res.data.skippedCount} skipped${
            otherWsCount
              ? `; ${otherWsCount} already active in another workspace${
                  otherNames ? `: ${otherNames}` : ""
                }`
              : ""
          })`
        : "";
      toast.success(`Added ${res.data.createdCount} employee(s)${skipMsg}`);
      setSelectedUserIds([]);
      setShowAuthPicker(false);
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message || "Failed to add employees";
      toast.error(msg);
    }
  };

  const openEditEmployee = (emp: Employee) => {
    setEditingEmp(emp);
    setEmpForm({
      employeeCode: emp.employeeCode,
      firstName: emp.firstName,
      lastName: emp.lastName || "",
      email: emp.email || "",
      phone: emp.phone || "",
      department: emp.department || "",
      designation: emp.designation || "",
      shiftId:
        typeof emp.shiftId === "object" && emp.shiftId
          ? emp.shiftId._id
          : (emp.shiftId as string) || "",
      employmentType: emp.employmentType,
      status: emp.status,
      basic: emp.salaryStructure?.basic || 0,
      hra: emp.salaryStructure?.hra || 0,
      allowances: emp.salaryStructure?.allowances || 0,
      deductions: emp.salaryStructure?.deductions || 0,
    });
  };

  const handleUpdateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId || !editingEmp) return;

    try {
      await updateEmployee({
        workspaceId,
        employeeId: editingEmp._id,
        body: {
          employeeCode: empForm.employeeCode,
          firstName: empForm.firstName,
          lastName: empForm.lastName,
          email: empForm.email,
          phone: empForm.phone,
          department: empForm.department,
          designation: empForm.designation,
          shiftId: empForm.shiftId || null,
          employmentType: empForm.employmentType,
          status: empForm.status,
          salaryStructure: {
            basic: Number(empForm.basic) || 0,
            hra: Number(empForm.hra) || 0,
            allowances: Number(empForm.allowances) || 0,
            deductions: Number(empForm.deductions) || 0,
          },
        },
      }).unwrap();
      toast.success("Employee updated");
      setEditingEmp(null);
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message || "Failed to update employee";
      toast.error(msg);
    }
  };

  const handleDeleteEmployee = async (emp: Employee) => {
    if (!workspaceId) return;
    try {
      await deleteEmployee({ workspaceId, employeeId: emp._id }).unwrap();
      toast.success("Employee removed from workspace");
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message || "Failed to remove employee";
      toast.error(msg);
    }
  };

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
          {showAuthPicker && (
            <form
              onSubmit={handleImportUsers}
              className="rounded-2xl border border-primary/30 bg-card p-5 shadow-sm space-y-4"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-foreground">
                    Add Employees from Auth Service Users
                  </h2>
                  <p className="text-[11px] text-muted">
                    Select users from the central Auth Service directory to onboard into{" "}
                    <span className="font-semibold text-foreground">{workspace?.name}</span>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAuthPicker(false)}
                  className="text-xs text-muted hover:text-foreground cursor-pointer"
                >
                  Close
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <div className="relative sm:col-span-2">
                  <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
                  <input
                    type="text"
                    placeholder="Search auth users by name or email..."
                    value={authSearch}
                    onChange={(e) => setAuthSearch(e.target.value)}
                    className="w-full rounded-xl border border-border bg-background pl-8 pr-3 py-2 text-xs text-foreground"
                  />
                </div>
                <select
                  value={authDeptFilter}
                  onChange={(e) => setAuthDeptFilter(e.target.value)}
                  className="rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                >
                  <option value="all">All Auth Departments</option>
                  {authDepartments.map((d) => (
                    <option key={d._id} value={d.code}>
                      {d.name} ({d.code})
                    </option>
                  ))}
                </select>
                <select
                  value={batchShiftId}
                  onChange={(e) => setBatchShiftId(e.target.value)}
                  className="rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                >
                  <option value="">Default Shift</option>
                  {shifts.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.name} ({s.startTime}-{s.endTime})
                    </option>
                  ))}
                </select>
              </div>

              <div className="max-h-64 overflow-y-auto rounded-xl border border-border divide-y divide-border">
                {authUsersLoading ? (
                  <div className="p-6 text-center text-xs text-muted">
                    Loading users from auth-service...
                  </div>
                ) : authUsers.length === 0 ? (
                  <div className="p-6 text-center text-xs text-muted">
                    No matching users found in auth-service.
                  </div>
                ) : (
                  authUsers.map((u) => {
                    const alreadyAdded = existingAuthUserIds.has(u._id);
                    const otherWorkspaceName =
                      otherWsUserMap.get(`id:${u._id}`) ||
                      (u.email ? otherWsUserMap.get(`email:${u.email.toLowerCase()}`) : undefined);
                    const isBlocked = alreadyAdded || Boolean(otherWorkspaceName);
                    const checked = selectedUserIds.includes(u._id);
                    return (
                      <label
                        key={u._id}
                        className={`flex items-center justify-between gap-3 px-4 py-2.5 text-xs ${
                          isBlocked
                            ? "opacity-50 cursor-not-allowed bg-surface-muted/30"
                            : "hover:bg-surface-muted/40 cursor-pointer"
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <input
                            type="checkbox"
                            disabled={isBlocked}
                            checked={checked}
                            onChange={() => toggleSelectUser(u._id)}
                            className="rounded border-border"
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-foreground truncate">{u.name}</div>
                            <div className="text-[11px] text-muted truncate">{u.email}</div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="rounded-lg bg-surface-muted px-2 py-0.5 text-[10px] font-bold uppercase text-foreground">
                            {u.department || "—"}
                          </span>
                          {alreadyAdded && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-500">
                              <Check className="h-3 w-3" /> In Workspace
                            </span>
                          )}
                          {!alreadyAdded && otherWorkspaceName && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-500">
                              In: {otherWorkspaceName}
                            </span>
                          )}
                        </div>
                      </label>
                    );
                  })
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-muted">Employment Type:</span>
                  <select
                    value={batchEmploymentType}
                    onChange={(e) =>
                      setBatchEmploymentType(e.target.value as Employee["employmentType"])
                    }
                    className="rounded-xl border border-border bg-background px-3 py-1.5 text-xs text-foreground"
                  >
                    <option value="full_time">Full Time</option>
                    <option value="part_time">Part Time</option>
                    <option value="contract">Contract</option>
                    <option value="intern">Intern</option>
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={importing || selectedUserIds.length === 0}
                  className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50 transition cursor-pointer"
                >
                  {importing
                    ? "Adding..."
                    : `Add ${selectedUserIds.length} Selected User(s)`}
                </button>
              </div>
            </form>
          )}

          {editingEmp && (
            <form
              onSubmit={handleUpdateEmployee}
              className="rounded-2xl border border-border bg-card p-5 shadow-sm space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-foreground">
                  Edit {editingEmp.firstName} {editingEmp.lastName}
                </h2>
                <button
                  type="button"
                  onClick={() => setEditingEmp(null)}
                  className="text-xs text-muted hover:text-foreground cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="block text-[11px] font-semibold text-foreground mb-1">
                    Employee Code
                  </label>
                  <input
                    type="text"
                    required
                    value={empForm.employeeCode}
                    onChange={(e) =>
                      setEmpForm((f) => ({ ...f, employeeCode: e.target.value.toUpperCase() }))
                    }
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-foreground mb-1">
                    Department (Auth Service)
                  </label>
                  <select
                    value={empForm.department}
                    onChange={(e) => setEmpForm((f) => ({ ...f, department: e.target.value }))}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                  >
                    <option value="">Unassigned</option>
                    {authDepartments.map((d) => (
                      <option key={d._id} value={d.code}>
                        {d.name} ({d.code})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-foreground mb-1">
                    Designation
                  </label>
                  <input
                    type="text"
                    value={empForm.designation}
                    onChange={(e) => setEmpForm((f) => ({ ...f, designation: e.target.value }))}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-foreground mb-1">
                    Shift
                  </label>
                  <select
                    value={empForm.shiftId}
                    onChange={(e) => setEmpForm((f) => ({ ...f, shiftId: e.target.value }))}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                  >
                    <option value="">Default</option>
                    {shifts.map((s) => (
                      <option key={s._id} value={s._id}>
                        {s.name} ({s.startTime}-{s.endTime})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-foreground mb-1">
                    Basic ({workspace?.currency || "INR"})
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={empForm.basic}
                    onChange={(e) => setEmpForm((f) => ({ ...f, basic: Number(e.target.value) }))}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-foreground mb-1">HRA</label>
                  <input
                    type="number"
                    min={0}
                    value={empForm.hra}
                    onChange={(e) => setEmpForm((f) => ({ ...f, hra: Number(e.target.value) }))}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-foreground mb-1">
                    Allowances
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={empForm.allowances}
                    onChange={(e) =>
                      setEmpForm((f) => ({ ...f, allowances: Number(e.target.value) }))
                    }
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-foreground mb-1">
                    Deductions
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={empForm.deductions}
                    onChange={(e) =>
                      setEmpForm((f) => ({ ...f, deductions: Number(e.target.value) }))
                    }
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <div className="flex items-center gap-3">
                  <select
                    value={empForm.employmentType}
                    onChange={(e) =>
                      setEmpForm((f) => ({
                        ...f,
                        employmentType: e.target.value as Employee["employmentType"],
                      }))
                    }
                    className="rounded-xl border border-border bg-background px-3 py-1.5 text-xs text-foreground"
                  >
                    <option value="full_time">Full Time</option>
                    <option value="part_time">Part Time</option>
                    <option value="contract">Contract</option>
                    <option value="intern">Intern</option>
                  </select>
                  <select
                    value={empForm.status}
                    onChange={(e) =>
                      setEmpForm((f) => ({ ...f, status: e.target.value as Employee["status"] }))
                    }
                    className="rounded-xl border border-border bg-background px-3 py-1.5 text-xs text-foreground"
                  >
                    <option value="active">Active</option>
                    <option value="on_leave">On Leave</option>
                    <option value="resigned">Resigned</option>
                    <option value="terminated">Terminated</option>
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={updatingEmp}
                  className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60 transition cursor-pointer"
                >
                  {updatingEmp ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          )}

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
              <option value="on_leave">On Leave</option>
              <option value="resigned">Resigned</option>
              <option value="terminated">Terminated</option>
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
                              {emp.status.replace("_", " ")}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1">
                              {(emp.status === "active" || emp.status === "on_leave") && (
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
                              <button
                                type="button"
                                onClick={() => openEditEmployee(emp)}
                                className="rounded-lg p-1.5 text-muted hover:bg-surface-muted hover:text-foreground cursor-pointer"
                                title="Edit"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteEmployee(emp)}
                                className="rounded-lg p-1.5 text-muted hover:bg-rose-500/10 hover:text-rose-500 cursor-pointer"
                                title="Remove"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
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

      <ShiftWorkspaceModal
        employee={shiftingEmp}
        onClose={() => setShiftingEmp(null)}
      />
    </div>
  );
}
