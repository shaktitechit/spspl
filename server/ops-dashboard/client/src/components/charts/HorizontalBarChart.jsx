import React from 'react';

/**
 * Ranked horizontal bar chart.
 * items: [{ label, value, displayValue?, color? }]
 */
export default function HorizontalBarChart({ items = [], color = '#6366f1', emptyText = 'No data available' }) {
  if (!items || items.length === 0) {
    return <div className="text-xs text-slate-400 py-4">{emptyText}</div>;
  }
  const max = Math.max(1, ...items.map((i) => Number(i.value) || 0));

  return (
    <div className="space-y-2.5 text-xs">
      {items.map((item) => {
        const val = Number(item.value) || 0;
        const pct = Math.min(100, (val / max) * 100);
        return (
          <div key={item.label} className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate font-medium">{item.label}</span>
              <span className="font-mono text-slate-400 shrink-0">{item.displayValue ?? val.toLocaleString()}</span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{ width: `${pct}%`, backgroundColor: item.color || color }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
