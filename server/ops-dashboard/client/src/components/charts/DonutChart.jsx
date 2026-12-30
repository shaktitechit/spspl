import React from 'react';

/**
 * SVG Donut Chart with center KPI and legend.
 * segments: [{ label, value, color }]
 */
export default function DonutChart({ segments = [], centerLabel = '', centerSub = '', size = 136 }) {
  const total = segments.reduce((s, x) => s + (Number(x.value) || 0), 0);
  const stroke = 16;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-4">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="currentColor"
            strokeWidth={stroke}
            className="text-slate-200 dark:text-slate-800"
          />
          {total > 0 &&
            segments.map((seg) => {
              const val = Number(seg.value) || 0;
              if (val <= 0) return null;
              const dash = (val / total) * c;
              const el = (
                <circle
                  key={seg.label}
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={stroke}
                  strokeDasharray={`${dash} ${c - dash}`}
                  strokeDashoffset={-offset}
                />
              );
              offset += dash;
              return el;
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-base font-bold font-mono">{centerLabel}</span>
          {centerSub && <span className="text-[10px] text-slate-400">{centerSub}</span>}
        </div>
      </div>

      <div className="flex-1 w-full space-y-1.5 text-xs">
        {segments.map((seg) => {
          const val = Number(seg.value) || 0;
          const pct = total > 0 ? ((val / total) * 100).toFixed(1) : '0.0';
          return (
            <div key={seg.label} className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-slate-400">
                <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: seg.color }} />
                <span>{seg.label}</span>
              </span>
              <span className="font-mono">
                {val.toLocaleString()} <span className="text-slate-500">({pct}%)</span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
