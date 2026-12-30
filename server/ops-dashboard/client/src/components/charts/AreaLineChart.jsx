import React, { useId, useState } from 'react';

/**
 * Multi-series interactive SVG Area/Line chart with gridlines and hover tooltip.
 * series: [{ label, data: [{ ts, value }], color, unit }]
 */
export default function AreaLineChart({ series = [], height = 160, yMax = null, emptyText = 'Collecting data...' }) {
  const uid = useId().replace(/:/g, '');
  const [hoverIdx, setHoverIdx] = useState(null);

  const primary = series.find((s) => Array.isArray(s.data) && s.data.length > 0);
  if (!primary) {
    return (
      <div style={{ height }} className="flex items-center justify-center text-xs text-slate-500">
        {emptyText}
      </div>
    );
  }

  const len = primary.data.length;
  const w = 520;
  const padL = 36;
  const padR = 10;
  const padT = 10;
  const padB = 20;
  const plotW = w - padL - padR;
  const plotH = height - padT - padB;

  const allVals = series.flatMap((s) => (s.data || []).map((d) => Number(d.value) || 0));
  const rawMax = yMax != null ? yMax : Math.max(1, ...allVals);
  const maxVal = yMax != null ? yMax : rawMax * 1.15;

  const xAt = (i) => padL + (len <= 1 ? plotW / 2 : (i / (len - 1)) * plotW);
  const yAt = (v) => padT + plotH - Math.min(1, Math.max(0, v / maxVal)) * plotH;

  const ticks = [0, 0.25, 0.5, 0.75, 1];

  const handleMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * w;
    const clamped = Math.max(padL, Math.min(w - padR, relX));
    const idx = len <= 1 ? 0 : Math.round(((clamped - padL) / plotW) * (len - 1));
    setHoverIdx(Math.max(0, Math.min(len - 1, idx)));
  };

  return (
    <div className="relative select-none">
      <svg
        viewBox={`0 0 ${w} ${height}`}
        className="w-full overflow-visible"
        onMouseMove={handleMove}
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          {series.map((s, si) => (
            <linearGradient key={si} id={`grad-${uid}-${si}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={s.color} stopOpacity="0.28" />
              <stop offset="100%" stopColor={s.color} stopOpacity="0.02" />
            </linearGradient>
          ))}
        </defs>

        {/* Horizontal Gridlines & Y Labels */}
        {ticks.map((t) => {
          const y = padT + plotH - t * plotH;
          const labelVal = (maxVal * t).toFixed(maxVal >= 20 ? 0 : 1);
          return (
            <g key={t}>
              <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="currentColor" className="text-slate-200 dark:text-slate-800" strokeDasharray="3 3" />
              <text x={padL - 5} y={y + 3} textAnchor="end" className="fill-slate-400 text-[9px] font-mono">
                {labelVal}
              </text>
            </g>
          );
        })}

        {/* Areas & Lines */}
        {series.map((s, si) => {
          const pts = (s.data || []).map((d, i) => [xAt(i), yAt(Number(d.value) || 0)]);
          if (pts.length === 0) return null;
          const linePath = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
          const areaPath = `${linePath} L${pts[pts.length - 1][0].toFixed(1)},${(padT + plotH).toFixed(1)} L${pts[0][0].toFixed(1)},${(padT + plotH).toFixed(1)} Z`;
          return (
            <g key={s.label}>
              <path d={areaPath} fill={`url(#grad-${uid}-${si})`} />
              <path d={linePath} fill="none" stroke={s.color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          );
        })}

        {/* Hover Crosshair */}
        {hoverIdx != null && (
          <g>
            <line
              x1={xAt(hoverIdx)}
              y1={padT}
              x2={xAt(hoverIdx)}
              y2={padT + plotH}
              stroke="currentColor"
              className="text-slate-400 dark:text-slate-600"
              strokeWidth="1"
            />
            {series.map((s) => {
              const pt = s.data?.[hoverIdx];
              if (!pt) return null;
              return (
                <circle
                  key={s.label}
                  cx={xAt(hoverIdx)}
                  cy={yAt(Number(pt.value) || 0)}
                  r="3.5"
                  fill={s.color}
                  stroke="#0f172a"
                  strokeWidth="1.5"
                />
              );
            })}
          </g>
        )}

        {/* X Axis Start / End Timestamps */}
        <text x={padL} y={height - 3} className="fill-slate-400 text-[9px] font-mono">
          {primary.data[0]?.ts ? new Date(primary.data[0].ts * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
        </text>
        <text x={w - padR} y={height - 3} textAnchor="end" className="fill-slate-400 text-[9px] font-mono">
          {primary.data[len - 1]?.ts ? new Date(primary.data[len - 1].ts * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
        </text>
      </svg>

      {/* Legend + Hover Readout */}
      <div className="flex flex-wrap items-center justify-between gap-2 mt-1 text-[11px]">
        <div className="flex flex-wrap items-center gap-3">
          {series.map((s) => {
            const val = hoverIdx != null ? s.data?.[hoverIdx]?.value : s.data?.[s.data.length - 1]?.value;
            return (
              <span key={s.label} className="inline-flex items-center gap-1.5 text-slate-400">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: s.color }} />
                <span>{s.label}:</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                  {val != null ? `${Number(val).toFixed(1)}${s.unit || ''}` : '—'}
                </span>
              </span>
            );
          })}
        </div>
        {hoverIdx != null && primary.data[hoverIdx]?.ts && (
          <span className="font-mono text-slate-400">
            {new Date(primary.data[hoverIdx].ts * 1000).toLocaleTimeString()}
          </span>
        )}
      </div>
    </div>
  );
}
