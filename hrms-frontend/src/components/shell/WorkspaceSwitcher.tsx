"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { Building2, Check, ChevronsUpDown, Plus } from "lucide-react";
import { useActiveWorkspace } from "@/hooks/useActiveWorkspace";

export function WorkspaceSwitcher({
  desktopCollapsed = false,
  onNavigate,
}: {
  desktopCollapsed?: boolean;
  onNavigate?: () => void;
}) {
  const { workspaces, workspace, selectWorkspace, isLoading } = useActiveWorkspace();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (desktopCollapsed) {
    return (
      <div className="px-3 pt-3">
        <Link
          href="/dashboard/workspaces"
          onClick={onNavigate}
          title={workspace ? `Workspace: ${workspace.name}` : "Manage Workspaces"}
          className="flex h-10 w-full items-center justify-center rounded-xl border border-border bg-surface-muted text-primary hover:bg-primary/10 transition"
        >
          <Building2 className="h-4 w-4" />
        </Link>
      </div>
    );
  }

  return (
    <div ref={ref} className="relative px-3 pt-3">
      <div className="mb-1 px-1 text-[10px] font-bold uppercase tracking-wider text-muted">
        Workspace
      </div>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-2 rounded-xl border border-border bg-surface-muted/70 px-3 py-2 text-left text-xs font-semibold text-foreground hover:bg-surface-muted transition cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Building2 className="h-4 w-4 shrink-0 text-primary" />
          <div className="min-w-0">
            <div className="truncate font-bold">
              {isLoading
                ? "Loading..."
                : workspace
                ? workspace.name
                : "No Workspace"}
            </div>
            {workspace && (
              <div className="truncate text-[10px] font-medium text-muted">
                {workspace.code} • {workspace.stats?.activeEmployees ?? 0} emp
              </div>
            )}
          </div>
        </div>
        <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-muted" />
      </button>

      {open && (
        <div className="absolute left-3 right-3 top-full z-50 mt-1.5 rounded-xl border border-border bg-card p-1.5 shadow-xl">
          <div className="max-h-56 overflow-y-auto space-y-0.5">
            {workspaces.length === 0 ? (
              <div className="px-2.5 py-2 text-xs text-muted">No workspaces yet</div>
            ) : (
              workspaces.map((ws) => {
                const selected = ws._id === workspace?._id;
                return (
                  <button
                    key={ws._id}
                    type="button"
                    onClick={() => {
                      selectWorkspace(ws._id);
                      setOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition cursor-pointer ${
                      selected
                        ? "bg-primary/15 text-primary font-bold"
                        : "text-foreground hover:bg-surface-muted"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate">{ws.name}</div>
                      <div className="truncate text-[10px] text-muted">{ws.code}</div>
                    </div>
                    {selected && <Check className="h-3.5 w-3.5 shrink-0 text-primary" />}
                  </button>
                );
              })
            )}
          </div>
          <div className="mt-1.5 border-t border-border pt-1.5">
            <Link
              href="/dashboard/workspaces"
              onClick={() => {
                setOpen(false);
                onNavigate?.();
              }}
              className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-primary hover:bg-primary/10 transition"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Manage Workspaces</span>
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
