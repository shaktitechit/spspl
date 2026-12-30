import React from 'react';

export default function Sparkline({ data = [], dataKey = 'value', color = '#6366f1', height = 64, unit = '%' }) {
  if (!data || data.length < 2) {
    return (
      <div style={{ height }} className="flex items-center justify-center text-xs text-slate-500">
        Waiting for time-series points...
      </div>
    );
  }

  const values = data.map((d) => Number(d[dataKey] ?? 0));
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const span = max - min || 1;

  const width = 300;
  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * width;
    const y = height - 6 - ((v - min) / span) * (height - 12);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const latest = values[values.length - 1];

  return (
    <div className="space-y-1">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full overflow-visible" preserveAspectRatio="none">
        <polyline
          fill="none"
          stroke={color}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={pts.join(' ')}
        />
      </svg>
      <div className="flex justify-between text-[11px] text-slate-500 font-mono">
        <span>min {min.toFixed(1)}{unit}</span>
        <span>now {latest.toFixed(1)}{unit}</span>
        <span>max {max.toFixed(1)}{unit}</span>
      </div>
    </div>
  );
}
