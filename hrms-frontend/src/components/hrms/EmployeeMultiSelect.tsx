"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import type { Employee } from "@/types/hrms";

export function EmployeeMultiSelect({
  employees,
  selectedIds,
  onChange,
}: {
  employees: Employee[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
}) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    if (!query.trim()) return employees;
    const q = query.toLowerCase();
    return employees.filter(
      (e) =>
        `${e.firstName} ${e.lastName || ""}`.toLowerCase().includes(q) ||
        e.employeeCode.toLowerCase().includes(q) ||
        (e.department || "").toLowerCase().includes(q)
    );
  }, [employees, query]);

  const toggle = (id: string) => {
    if (selectedIds.includes(id)) {
      onChange(selectedIds.filter((x) => x !== id));
    } else {
      onChange([...selectedIds, id]);
    }
  };

  return (
    <div className="rounded-xl border border-border bg-background p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-foreground">
          Select Employee(s){" "}
          <span className="text-muted font-normal">
            (
            {selectedIds.length > 0
              ? `${selectedIds.length} selected`
              : "none selected — applies to all"}
            )
          </span>
        </span>
        <div className="flex items-center gap-2 text-[11px] font-semibold">
          <button
            type="button"
            onClick={() => onChange(filtered.map((e) => e._id))}
            className="text-primary hover:underline cursor-pointer"
          >
            Select All ({filtered.length})
          </button>
          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={() => onChange([])}
              className="text-muted hover:text-rose-500 cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      <div className="relative">
        <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
        <input
          type="text"
          placeholder="Search employee by name, code, or department..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="w-full rounded-lg border border-border bg-card pl-8 pr-3 py-1.5 text-xs text-foreground"
        />
      </div>

      <div className="max-h-40 overflow-y-auto divide-y divide-border rounded-lg border border-border bg-card">
        {filtered.length === 0 ? (
          <div className="p-3 text-center text-[11px] text-muted">No matching employees</div>
        ) : (
          filtered.map((emp) => {
            const checked = selectedIds.includes(emp._id);
            return (
              <label
                key={emp._id}
                className="flex items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-surface-muted/40 cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggle(emp._id)}
                  />
                  <span className="truncate font-semibold text-foreground">
                    {emp.firstName} {emp.lastName}
                  </span>
                  <span className="text-[10px] font-mono text-primary">{emp.employeeCode}</span>
                </div>
                {emp.department && (
                  <span className="rounded bg-surface-muted px-1.5 py-0.5 text-[10px] text-muted shrink-0">
                    {emp.department}
                  </span>
                )}
              </label>
            );
          })
        )}
      </div>
    </div>
  );
}
