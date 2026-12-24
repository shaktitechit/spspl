"use client";

import React, { useState, useRef, useEffect, useMemo } from "react";
import { Search, ChevronDown, Check, X } from "lucide-react";

export interface UserSelectOption {
  id: string;
  name: string;
  email?: string;
  department?: string;
  label?: string;
}

interface SearchableUserSelectProps {
  options: UserSelectOption[];
  value: string;
  onChange: (value: string) => void;
  allowAll?: boolean;
  allValue?: string;
  allLabel?: string;
  placeholder?: string;
  searchPlaceholder?: string;
  className?: string;
  buttonClassName?: string;
  dropdownClassName?: string;
  disabled?: boolean;
}

export function SearchableUserSelect({
  options,
  value,
  onChange,
  allowAll = true,
  allValue = "all",
  allLabel = "All Users",
  placeholder = "Select user...",
  searchPlaceholder = "Search user by name, email...",
  className = "",
  buttonClassName = "",
  dropdownClassName = "",
  disabled = false,
}: SearchableUserSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      setQuery("");
      requestAnimationFrame(() => {
        searchInputRef.current?.focus();
      });
    }
  }, [open]);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.id === value),
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => {
      const name = (opt.label || opt.name || "").toLowerCase();
      const email = (opt.email || "").toLowerCase();
      const dept = (opt.department || "").toLowerCase();
      return name.includes(q) || email.includes(q) || dept.includes(q);
    });
  }, [options, query]);

  const displayLabel =
    allowAll && value === allValue
      ? allLabel
      : selectedOption
      ? selectedOption.label || selectedOption.name
      : placeholder;

  const isSpecificSelected = allowAll && value !== allValue && Boolean(value);

  return (
    <div ref={containerRef} className={`relative inline-block ${className}`}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className={`flex items-center justify-between gap-2 rounded-lg border border-border bg-surface-muted px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary hover:bg-surface-muted/80 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${buttonClassName}`}
      >
        <span className="truncate">{displayLabel}</span>
        <span className="flex items-center gap-1 shrink-0">
          {isSpecificSelected && (
            <span
              role="button"
              tabIndex={-1}
              title={`Reset to ${allLabel}`}
              onClick={(e) => {
                e.stopPropagation();
                onChange(allValue);
                setOpen(false);
              }}
              className="rounded-full p-0.5 text-muted hover:text-foreground hover:bg-card transition"
            >
              <X className="h-3 w-3" />
            </span>
          )}
          <ChevronDown className={`h-3.5 w-3.5 text-muted transition-transform ${open ? "rotate-180" : ""}`} />
        </span>
      </button>

      {open && (
        <div
          className={`absolute left-0 z-50 mt-1 w-64 rounded-xl border border-border bg-card shadow-lg overflow-hidden ${dropdownClassName}`}
        >
          {/* Search input */}
          <div className="p-2 border-b border-border/70 bg-surface-muted/40">
            <div className="relative">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full rounded-lg border border-border bg-card pl-8 pr-7 py-1.5 text-xs text-foreground outline-none focus:border-primary"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="absolute right-2 top-2 text-muted hover:text-foreground cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Options list */}
          <div className="max-h-60 overflow-y-auto py-1">
            {allowAll && !query.trim() && (
              <button
                type="button"
                onClick={() => {
                  onChange(allValue);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-1.5 text-left text-xs transition cursor-pointer ${
                  value === allValue
                    ? "bg-primary/10 text-primary font-semibold"
                    : "text-foreground hover:bg-surface-muted"
                }`}
              >
                <span className="truncate">{allLabel}</span>
                {value === allValue && <Check className="h-3.5 w-3.5 shrink-0" />}
              </button>
            )}

            {filteredOptions.length === 0 ? (
              <div className="px-3 py-4 text-center text-[11px] text-muted">
                No matching users found
              </div>
            ) : (
              filteredOptions.map((opt) => {
                const isSelected = opt.id === value;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onChange(opt.id);
                      setOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-1.5 text-left text-xs transition cursor-pointer ${
                      isSelected
                        ? "bg-primary/10 text-primary font-semibold"
                        : "text-foreground hover:bg-surface-muted"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate">{opt.label || opt.name}</div>
                      {(opt.email || opt.department) && (
                        <div className="truncate text-[10px] text-muted">
                          {[opt.email, opt.department].filter(Boolean).join(" · ")}
                        </div>
                      )}
                    </div>
                    {isSelected && <Check className="h-3.5 w-3.5 shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
