import React from 'react';

export default function RadialGauge({ value = 0, label = 'Health', sub = '', size = 96 }) {
  const clamped = Math.max(0, Math.min(100, Number(value) || 0));
  const stroke = 9;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const dash = (clamped / 100) * c;
  const color = clamped >= 85 ? '#10b981' : clamped >= 60 ? '#f59e0b' : '#f43f5e';

  return (
    <div className="flex items-center gap-3">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeWidth={stroke} className="text-slate-200 dark:text-slate-800" />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${dash} ${c - dash}`}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-lg font-bold font-mono">{value != null ? clamped : '—'}</span>
          <span className="text-[9px] uppercase text-slate-400">{label}</span>
        </div>
      </div>
      {sub && <div className="text-[11px] text-slate-400 leading-snug">{sub}</div>}
    </div>
  );
}
