import { useMemo, useState } from 'react';
import type { ChartDataBase, ChartKind, ChartThemeMode, StepSpec, TopicSpec } from '../types/topic';

interface ChartVisualizerProps {
  topic: TopicSpec;
  activeStepIndex: number | null;
  chartTheme?: ChartThemeMode;
  onSelectStep: (idx: number) => void;
}

interface IndexedStep {
  step: StepSpec;
  globalIdx: number;
}

const SLICE_PALETTE = ['#b83b1a', '#0284c7', '#15803d', '#d97706', '#7c3aed', '#0d9488', '#e11d48'];

type BwMarkerShape = 'diamond' | 'circle' | 'square' | 'cross' | 'triangle';

const BW_LINE_STYLES: Array<{
  dash?: string;
  stroke: string;
  strokeWidth: number;
  marker: BwMarkerShape;
}> = [
  { dash: undefined, stroke: '#111827', strokeWidth: 2.5, marker: 'diamond' },
  { dash: '8 4', stroke: '#111827', strokeWidth: 2.2, marker: 'circle' },
  { dash: '2 3', stroke: '#1f2937', strokeWidth: 2.3, marker: 'square' },
  { dash: '8 3 2 3', stroke: '#111827', strokeWidth: 2.1, marker: 'cross' },
  { dash: '12 3 3 3 3 3', stroke: '#374151', strokeWidth: 2.1, marker: 'triangle' },
];

type BwFillDescriptor =
  | { kind: 'solid'; fill: string }
  | { kind: 'pattern'; patternSuffix: 'diag' | 'horiz' | 'dots' | 'cross' };

const BW_FILL_STYLES: BwFillDescriptor[] = [
  { kind: 'solid', fill: '#111827' },
  { kind: 'solid', fill: '#ffffff' },
  { kind: 'pattern', patternSuffix: 'diag' },
  { kind: 'pattern', patternSuffix: 'horiz' },
  { kind: 'pattern', patternSuffix: 'dots' },
  { kind: 'pattern', patternSuffix: 'cross' },
  { kind: 'solid', fill: '#9ca3af' },
];

function sanitizeSvgId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_');
}

function resolveBwFillValue(idx: number, patPrefix: string): string {
  const desc = BW_FILL_STYLES[idx % BW_FILL_STYLES.length];
  return desc.kind === 'solid' ? desc.fill : `url(#${patPrefix}-${desc.patternSuffix})`;
}

function BwPatternDefs({ patPrefix }: { patPrefix: string }) {
  return (
    <defs>
      <pattern
        id={`${patPrefix}-diag`}
        width="7"
        height="7"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(45)"
      >
        <rect width="7" height="7" fill="#ffffff" />
        <line x1="0" y1="0" x2="0" y2="7" stroke="#111827" strokeWidth="2.4" />
      </pattern>
      <pattern id={`${patPrefix}-horiz`} width="8" height="6" patternUnits="userSpaceOnUse">
        <rect width="8" height="6" fill="#ffffff" />
        <line x1="0" y1="3" x2="8" y2="3" stroke="#111827" strokeWidth="2" />
      </pattern>
      <pattern id={`${patPrefix}-dots`} width="7" height="7" patternUnits="userSpaceOnUse">
        <rect width="7" height="7" fill="#ffffff" />
        <circle cx="3.5" cy="3.5" r="1.7" fill="#111827" />
      </pattern>
      <pattern id={`${patPrefix}-cross`} width="8" height="8" patternUnits="userSpaceOnUse">
        <rect width="8" height="8" fill="#ffffff" />
        <path d="M 0 0 L 8 8 M 8 0 L 0 8" stroke="#111827" strokeWidth="1.4" />
      </pattern>
    </defs>
  );
}

function BwLegendSwatch({ idx, patPrefix }: { idx: number; patPrefix: string }) {
  const localPrefix = `${patPrefix}-leg-${idx}`;
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" className="shrink-0 block" aria-hidden="true">
      <BwPatternDefs patPrefix={localPrefix} />
      <rect
        x="1"
        y="1"
        width="12"
        height="12"
        fill={resolveBwFillValue(idx, localPrefix)}
        stroke="#111827"
        strokeWidth="1.4"
      />
    </svg>
  );
}

function BwLineMarker({
  shape,
  cx,
  cy,
  stroke,
  size = 4.4,
  emphasized = false,
  onMouseEnter,
  onMouseLeave,
}: {
  shape: BwMarkerShape;
  cx: number;
  cy: number;
  stroke: string;
  size?: number;
  emphasized?: boolean;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
}) {
  const r = emphasized ? size + 1.6 : size;
  const hitProps = onMouseEnter
    ? {
        className: 'cursor-pointer transition-all',
        onMouseEnter,
        onMouseLeave,
      }
    : {};

  if (shape === 'diamond') {
    const d = r + 0.7;
    return (
      <polygon
        points={`${cx},${cy - d} ${cx + d},${cy} ${cx},${cy + d} ${cx - d},${cy}`}
        fill={stroke}
        stroke="#ffffff"
        strokeWidth={emphasized ? 1.5 : 1}
        {...hitProps}
      />
    );
  }
  if (shape === 'circle') {
    return (
      <circle
        cx={cx}
        cy={cy}
        r={r - 0.1}
        fill="#ffffff"
        stroke={stroke}
        strokeWidth={emphasized ? 2.6 : 2}
        {...hitProps}
      />
    );
  }
  if (shape === 'square') {
    const s = r * 1.65;
    return (
      <rect
        x={cx - s / 2}
        y={cy - s / 2}
        width={s}
        height={s}
        fill={stroke}
        stroke="#ffffff"
        strokeWidth={emphasized ? 1.5 : 0.9}
        {...hitProps}
      />
    );
  }
  if (shape === 'triangle') {
    const h = r * 1.25;
    return (
      <polygon
        points={`${cx},${cy - h} ${cx + h * 0.95},${cy + h * 0.85} ${cx - h * 0.95},${cy + h * 0.85}`}
        fill="#ffffff"
        stroke={stroke}
        strokeWidth={emphasized ? 2.4 : 1.9}
        strokeLinejoin="round"
        {...hitProps}
      />
    );
  }
  // cross
  const d = r - 0.2;
  return (
    <g {...hitProps}>
      <circle cx={cx} cy={cy} r={r + 1.5} fill="transparent" />
      <line x1={cx - d} y1={cy - d} x2={cx + d} y2={cy + d} stroke={stroke} strokeWidth={emphasized ? 2.8 : 2.1} strokeLinecap="round" />
      <line x1={cx - d} y1={cy + d} x2={cx + d} y2={cy - d} stroke={stroke} strokeWidth={emphasized ? 2.8 : 2.1} strokeLinecap="round" />
    </g>
  );
}

function getFractionPhrase(pct: number): string {
  if (pct >= 72 && pct <= 78) return 'around three-quarters';
  if (pct >= 64 && pct <= 69) return 'roughly two-thirds';
  if (pct >= 48 && pct <= 52) return 'about half';
  if (pct >= 38 && pct <= 43) return 'roughly two-fifths';
  if (pct >= 28 && pct <= 31) return 'nearly a third';
  if (pct >= 32 && pct <= 36) return 'about a third';
  if (pct >= 23 && pct <= 27) return 'approximately a quarter';
  if (pct >= 18 && pct <= 22) return 'around one-fifth';
  if (pct >= 9 && pct <= 12) return 'roughly one-tenth';
  if (pct < 9) return 'a small fraction';
  return `${Math.round(pct)}% of total`;
}

function formatVal(v: number, unit?: string): string {
  const isCurrency = Boolean(unit && (unit.includes('$') || unit.toUpperCase() === 'USD'));
  const num = isCurrency
    ? v.toFixed(2)
    : Number.isInteger(v)
      ? v.toLocaleString('en-US')
      : v.toFixed(Math.abs(v) < 5 ? 2 : 1);
  if (!unit) return num;
  if (unit === '%') return `${num}%`;
  if (unit === 'USD' || unit === '$') return `$${num}`;
  if (isCurrency) return `$${num}`;
  return `${num} ${unit}`;
}

interface SingleChartProps {
  chart: ChartDataBase;
  kind: ChartKind;
  indexedSteps: IndexedStep[];
  activeStepIndex: number | null;
  chartTheme: ChartThemeMode;
  onSelectStep: (idx: number) => void;
  panelName: 'primary' | 'secondary';
  compact?: boolean;
  animKey: string;
}

function LineChartPanel({
  chart,
  indexedSteps,
  activeStepIndex,
  chartTheme,
  onSelectStep,
  compact,
  animKey,
}: Omit<SingleChartProps, 'kind' | 'panelName'>) {
  const [hoverInfo, setHoverInfo] = useState<{ sIdx: number; lIdx: number } | null>(null);
  const isBw = chartTheme === 'bw';

  const activeEntry = indexedSteps.find((e) => e.globalIdx === activeStepIndex) ?? null;
  const activeStep = activeEntry?.step ?? null;
  const activeSeriesSet = new Set(activeStep?.highlight?.seriesIndices ?? []);
  const activeLabelSet = new Set(activeStep?.highlight?.labelIndices ?? []);
  const hasFocus = activeSeriesSet.size > 0 || activeLabelSet.size > 0;

  const w = 680;
  const h = compact ? 250 : 340;
  const padL = 54;
  const padR = 32;
  const padT = 36;
  const padB = 42;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;

  const allVals = chart.series.flatMap((s) => s.values);
  const rawMin = Math.min(...allVals);
  const rawMax = Math.max(...allVals);
  const isSmallScale = rawMax <= 5;
  const isCurrency = Boolean(chart.unit && (chart.unit.includes('$') || chart.unit.toUpperCase() === 'USD'));
  const minVal = isSmallScale && rawMin >= 0.5 ? 0.5 : 0;
  const maxVal = isSmallScale
    ? Math.max(minVal + 0.5, Math.ceil((rawMax * 1.05) * 2) / 2)
    : Math.max(10, Math.ceil((rawMax * 1.12) / 10) * 10);
  const countX = Math.max(1, chart.labels.length - 1);
  const xAt = (i: number) => padL + (i / countX) * innerW;
  const yAt = (v: number) => padT + innerH - ((v - minVal) / (maxVal - minVal)) * innerH;

  const tickCount = isSmallScale ? 5 : 4;
  const yTicks = Array.from({ length: tickCount + 1 }, (_, i) => {
    const val = minVal + ((maxVal - minVal) * i) / tickCount;
    return isSmallScale ? Number(val.toFixed(2)) : Math.round(val);
  });

  return (
    <div className="w-full space-y-2">
      {chart.title && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <h3 className="text-sm font-bold text-stone-900">{chart.title}</h3>
          {chart.unit && (
            <span className="text-[11px] font-mono text-stone-500">Unit: {chart.unit}</span>
          )}
        </div>
      )}

      <div
        className={`relative bg-white rounded-xl p-2 sm:p-3 shadow-xs border ${
          isBw ? 'border-[#111827]' : 'border-[#e2ddd5]'
        }`}
      >
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto overflow-visible" key={`${animKey}-${chartTheme}`}>
          {/* Horizontal grid lines */}
          {yTicks.map((tick, tIdx) => {
            const y = yAt(tick);
            const label =
              chart.unit === '%' ? `${tick}%` : isCurrency ? `$${tick.toFixed(2)}` : isSmallScale ? tick.toFixed(2) : tick;
            return (
              <g key={tick}>
                <line
                  x1={padL}
                  y1={y}
                  x2={w - padR}
                  y2={y}
                  stroke={isBw ? (tIdx === 0 ? '#111827' : '#d4d4d8') : '#ece6dc'}
                  strokeWidth={isBw && tIdx === 0 ? 1.4 : 1}
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  className={`${isBw ? 'fill-[#111827]' : 'fill-stone-500'} text-[11px] font-mono`}
                >
                  {label}
                </text>
              </g>
            );
          })}

          {isBw && (
            <line x1={padL} y1={padT} x2={padL} y2={padT + innerH} stroke="#111827" strokeWidth="1.4" />
          )}

          {/* Highlighted X-axis column band */}
          {Array.from(activeLabelSet).map((lIdx) => {
            if (lIdx < 0 || lIdx >= chart.labels.length) return null;
            const x = xAt(lIdx);
            return (
              <line
                key={`band-${lIdx}`}
                x1={x}
                y1={padT}
                x2={x}
                y2={h - padB}
                stroke={isBw ? '#111827' : '#b83b1a'}
                strokeWidth="1.5"
                strokeDasharray="4 4"
                opacity="0.45"
              />
            );
          })}

          {/* X-axis labels */}
          {chart.labels.map((lbl, idx) => (
            <text
              key={lbl}
              x={xAt(idx)}
              y={h - 14}
              textAnchor="middle"
              className={`text-[11px] font-semibold ${
                activeLabelSet.has(idx)
                  ? isBw
                    ? 'fill-[#111827] font-extrabold underline'
                    : 'fill-[#b83b1a]'
                  : isBw
                    ? 'fill-[#111827]'
                    : 'fill-stone-600'
              }`}
            >
              {lbl}
            </text>
          ))}

          {/* Series paths */}
          {chart.series.map((ser, sIdx) => {
            const bwStyle = BW_LINE_STYLES[sIdx % BW_LINE_STYLES.length];
            const color = isBw ? bwStyle.stroke : ser.color || SLICE_PALETTE[sIdx % SLICE_PALETTE.length];
            const isHighlighted = !hasFocus || activeSeriesSet.size === 0 || activeSeriesSet.has(sIdx);
            const pathD = ser.values
              .map((v, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(v).toFixed(1)}`)
              .join(' ');
            const areaD = `${pathD} L ${xAt(ser.values.length - 1).toFixed(1)} ${(padT + innerH).toFixed(1)} L ${xAt(0).toFixed(1)} ${(padT + innerH).toFixed(1)} Z`;

            return (
              <g key={ser.name} style={{ opacity: isHighlighted ? 1 : 0.22, transition: 'opacity 0.25s ease' }}>
                {isHighlighted && hasFocus && activeSeriesSet.has(sIdx) && (
                  <path d={areaD} fill={color} opacity={isBw ? '0.06' : '0.09'} />
                )}
                <path
                  d={pathD}
                  fill="none"
                  stroke={color}
                  strokeWidth={
                    isHighlighted && hasFocus && activeSeriesSet.has(sIdx)
                      ? 3.8
                      : isBw
                        ? bwStyle.strokeWidth
                        : 2.8
                  }
                  strokeDasharray={isBw ? bwStyle.dash : undefined}
                  strokeLinecap={isBw && bwStyle.dash ? 'butt' : 'round'}
                  strokeLinejoin="round"
                  className={isBw ? undefined : 'chart-line-anim'}
                  style={isBw ? undefined : { animationDelay: `${sIdx * 0.05}s` }}
                />
                {ser.values.map((v, lIdx) => {
                  const cx = xAt(lIdx);
                  const cy = yAt(v);
                  const isPointFocus =
                    hasFocus &&
                    (activeSeriesSet.size === 0 || activeSeriesSet.has(sIdx)) &&
                    (activeLabelSet.size === 0 || activeLabelSet.has(lIdx));

                  if (isBw) {
                    return (
                      <BwLineMarker
                        key={`${sIdx}-${lIdx}`}
                        shape={bwStyle.marker}
                        cx={cx}
                        cy={cy}
                        stroke={color}
                        emphasized={isPointFocus}
                        onMouseEnter={() => setHoverInfo({ sIdx, lIdx })}
                        onMouseLeave={() => setHoverInfo(null)}
                      />
                    );
                  }

                  return (
                    <circle
                      key={`${sIdx}-${lIdx}`}
                      cx={cx}
                      cy={cy}
                      r={isPointFocus ? 5.5 : 3.8}
                      fill="#ffffff"
                      stroke={color}
                      strokeWidth={isPointFocus ? 3 : 2}
                      className="cursor-pointer transition-all"
                      onMouseEnter={() => setHoverInfo({ sIdx, lIdx })}
                      onMouseLeave={() => setHoverInfo(null)}
                    />
                  );
                })}
              </g>
            );
          })}

          {/* Numbered Key-Feature Markers directly on chart points */}
          {indexedSteps.map(({ step: st, globalIdx }) => {
            const hl = st.highlight;
            const sIdx = hl?.seriesIndices?.[0] ?? 0;
            const lIdx =
              hl?.labelIndices?.[hl.labelIndices.length - 1] ?? Math.min(globalIdx, chart.labels.length - 1);
            const ser = chart.series[sIdx];
            if (!ser || ser.values[lIdx] === undefined) return null;
            const x = xAt(lIdx);
            const y = yAt(ser.values[lIdx]) - 18 - (globalIdx % 2 === 1 ? 8 : 0);
            const active = activeStepIndex === globalIdx;
            return (
              <g
                key={`pin-${st.id}`}
                onClick={() => onSelectStep(globalIdx)}
                className="cursor-pointer chart-pop-anim"
                style={{ animationDelay: `${0.08 + globalIdx * 0.04}s` }}
                role="button"
                aria-label={`Chọn điểm ${globalIdx + 1}: ${st.label}`}
              >
                <circle
                  cx={x}
                  cy={Math.max(16, y)}
                  r={active ? 12 : 10}
                  fill={active ? (isBw ? '#111827' : '#b83b1a') : isBw ? '#52525b' : '#1e1b18'}
                  stroke="#ffffff"
                  strokeWidth="2"
                />
                <text
                  x={x}
                  y={Math.max(16, y) + 4}
                  textAnchor="middle"
                  className="fill-white text-[11px] font-bold font-mono select-none"
                >
                  {globalIdx + 1}
                </text>
              </g>
            );
          })}

          {/* Hover Tooltip */}
          {hoverInfo && chart.series[hoverInfo.sIdx] && (
            <g
              transform={`translate(${Math.min(Math.max(xAt(hoverInfo.lIdx), 90), w - 90)}, ${Math.max(
                yAt(chart.series[hoverInfo.sIdx].values[hoverInfo.lIdx]) - 36,
                26,
              )})`}
            >
              <rect x="-68" y="-22" width="136" height="24" rx="6" fill="#111827" />
              <text x="0" y="-6" textAnchor="middle" className="fill-white text-[11px] font-semibold font-mono">
                {chart.series[hoverInfo.sIdx].name}:{' '}
                {formatVal(chart.series[hoverInfo.sIdx].values[hoverInfo.lIdx], chart.unit)}
              </text>
            </g>
          )}
        </svg>

        {/* Legend (SVG line + marker matched 100% in B&W mode) */}
        <div
          className={`flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 pt-2 border-t text-xs ${
            isBw ? 'border-stone-300' : 'border-stone-100'
          }`}
        >
          {chart.series.map((ser, sIdx) => {
            const bwStyle = BW_LINE_STYLES[sIdx % BW_LINE_STYLES.length];
            const color = isBw ? bwStyle.stroke : ser.color || SLICE_PALETTE[sIdx % SLICE_PALETTE.length];
            const dim = hasFocus && activeSeriesSet.size > 0 && !activeSeriesSet.has(sIdx);
            return (
              <span
                key={ser.name}
                className={`inline-flex items-center gap-1.5 font-medium ${
                  dim ? 'opacity-35' : isBw ? 'text-[#111827] font-semibold' : 'text-stone-700'
                }`}
              >
                {isBw ? (
                  <svg width="32" height="14" viewBox="0 0 32 14" className="shrink-0 block" aria-hidden="true">
                    <line
                      x1="1"
                      y1="7"
                      x2="31"
                      y2="7"
                      stroke={bwStyle.stroke}
                      strokeWidth={bwStyle.strokeWidth}
                      strokeDasharray={bwStyle.dash}
                    />
                    <BwLineMarker shape={bwStyle.marker} cx={16} cy={7} stroke={bwStyle.stroke} size={3.6} />
                  </svg>
                ) : (
                  <span className="w-3.5 h-1 rounded-full inline-block" style={{ backgroundColor: color }} />
                )}
                {ser.name}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function BarChartPanel({
  chart,
  indexedSteps,
  activeStepIndex,
  chartTheme,
  onSelectStep,
  compact,
  animKey,
}: Omit<SingleChartProps, 'kind' | 'panelName'>) {
  const isBw = chartTheme === 'bw';
  const patPrefix = `bw-bar-${sanitizeSvgId(animKey)}`;

  const activeEntry = indexedSteps.find((e) => e.globalIdx === activeStepIndex) ?? null;
  const activeStep = activeEntry?.step ?? null;
  const activeSeriesSet = new Set(activeStep?.highlight?.seriesIndices ?? []);
  const activeLabelSet = new Set(activeStep?.highlight?.labelIndices ?? []);
  const hasFocus = activeSeriesSet.size > 0 || activeLabelSet.size > 0;

  const w = 680;
  const h = compact ? 250 : 340;
  const padL = 54;
  const padR = 24;
  const padT = 32;
  const padB = 46;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;

  const maxVal = Math.ceil((Math.max(10, ...chart.series.flatMap((s) => s.values)) * 1.15) / 10) * 10;
  const groupW = innerW / Math.max(1, chart.labels.length);
  const barW = Math.min(34, (groupW * 0.72) / Math.max(1, chart.series.length));
  const yAt = (v: number) => padT + innerH - (v / maxVal) * innerH;
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(maxVal * t));

  return (
    <div className="w-full space-y-2">
      {chart.title && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <h3 className="text-sm font-bold text-stone-900">{chart.title}</h3>
          {chart.unit && <span className="text-[11px] font-mono text-stone-500">Unit: {chart.unit}</span>}
        </div>
      )}
      <div
        className={`bg-white rounded-xl p-2 sm:p-3 shadow-xs border ${
          isBw ? 'border-[#111827]' : 'border-[#e2ddd5]'
        }`}
      >
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto" key={`${animKey}-${chartTheme}`}>
          {isBw && <BwPatternDefs patPrefix={patPrefix} />}

          {yTicks.map((tick, tIdx) => {
            const y = yAt(tick);
            return (
              <g key={tick}>
                <line
                  x1={padL}
                  y1={y}
                  x2={w - padR}
                  y2={y}
                  stroke={isBw ? (tIdx === 0 ? '#111827' : '#d4d4d8') : '#ece6dc'}
                  strokeWidth={isBw && tIdx === 0 ? 1.4 : 1}
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  className={`${isBw ? 'fill-[#111827]' : 'fill-stone-500'} text-[11px] font-mono`}
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {isBw && (
            <line x1={padL} y1={padT} x2={padL} y2={padT + innerH} stroke="#111827" strokeWidth="1.4" />
          )}

          {chart.labels.map((lbl, lIdx) => {
            const groupX = padL + lIdx * groupW;
            const totalBarsW = chart.series.length * barW + (chart.series.length - 1) * 4;
            const startX = groupX + (groupW - totalBarsW) / 2;
            const labelMatch = activeLabelSet.size === 0 || activeLabelSet.has(lIdx);
            return (
              <g key={lbl}>
                {chart.series.map((ser, sIdx) => {
                  const val = ser.values[lIdx] ?? 0;
                  const bx = startX + sIdx * (barW + 4);
                  const by = yAt(val);
                  const bh = Math.max(2, padT + innerH - by);
                  const seriesMatch = activeSeriesSet.size === 0 || activeSeriesSet.has(sIdx);
                  const focused = !hasFocus || (seriesMatch && labelMatch);
                  const fillVal = isBw
                    ? resolveBwFillValue(sIdx, patPrefix)
                    : ser.color || SLICE_PALETTE[sIdx % SLICE_PALETTE.length];

                  return (
                    <g key={`${lbl}-${ser.name}`}>
                      <rect
                        x={bx}
                        y={by}
                        width={barW}
                        height={bh}
                        rx={isBw ? 0 : 4}
                        fill={fillVal}
                        stroke={isBw ? '#111827' : undefined}
                        strokeWidth={isBw ? (focused && hasFocus ? 2.2 : 1.5) : undefined}
                        opacity={focused ? 1 : 0.24}
                        className="chart-bar-anim cursor-pointer transition-opacity"
                        style={{ animationDelay: `${(lIdx * chart.series.length + sIdx) * 0.04}s` }}
                        onClick={() => {
                          const match = indexedSteps.find(
                            ({ step: st }) =>
                              st.highlight?.labelIndices?.includes(lIdx) &&
                              (!st.highlight.seriesIndices?.length || st.highlight.seriesIndices.includes(sIdx)),
                          );
                          if (match) onSelectStep(match.globalIdx);
                        }}
                      />
                      {focused && hasFocus && (
                        <text
                          x={bx + barW / 2}
                          y={by - 6}
                          textAnchor="middle"
                          className="fill-[#111827] text-[10px] font-bold font-mono"
                        >
                          {formatVal(val, chart.unit === '%' ? '%' : undefined)}
                        </text>
                      )}
                    </g>
                  );
                })}
                <text
                  x={groupX + groupW / 2}
                  y={h - 16}
                  textAnchor="middle"
                  className={`text-[11px] font-semibold ${
                    activeLabelSet.has(lIdx)
                      ? isBw
                        ? 'fill-[#111827] font-extrabold underline'
                        : 'fill-[#b83b1a]'
                      : isBw
                        ? 'fill-[#111827]'
                        : 'fill-stone-600'
                  }`}
                >
                  {lbl}
                </text>
              </g>
            );
          })}
        </svg>

        <div
          className={`flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 pt-2 border-t text-xs ${
            isBw ? 'border-stone-300' : 'border-stone-100'
          }`}
        >
          {chart.series.map((ser, sIdx) => (
            <span
              key={ser.name}
              className={`inline-flex items-center gap-1.5 font-medium ${
                isBw ? 'text-[#111827] font-semibold' : 'text-stone-700'
              }`}
            >
              {isBw ? (
                <BwLegendSwatch idx={sIdx} patPrefix={patPrefix} />
              ) : (
                <span
                  className="w-3 h-3 rounded-xs inline-block"
                  style={{ backgroundColor: ser.color || SLICE_PALETTE[sIdx % SLICE_PALETTE.length] }}
                />
              )}
              {ser.name}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

function PieDonutPanel({
  chart,
  indexedSteps,
  activeStepIndex,
  chartTheme,
  onSelectStep,
  animKey,
}: Omit<SingleChartProps, 'kind' | 'panelName' | 'compact'>) {
  const [selectedSlice, setSelectedSlice] = useState<{ sIdx: number; lIdx: number } | null>(null);
  const isBw = chartTheme === 'bw';
  const patPrefixBase = `bw-pie-${sanitizeSvgId(animKey)}`;

  const activeEntry = indexedSteps.find((e) => e.globalIdx === activeStepIndex) ?? null;
  const activeStep = activeEntry?.step ?? null;
  const activeSeriesSet = new Set(activeStep?.highlight?.seriesIndices ?? []);
  const activeLabelSet = new Set(activeStep?.highlight?.labelIndices ?? []);

  const displayedSeries = chart.series.slice(0, 2);

  const renderDonut = (serIdx: number) => {
    const ser = displayedSeries[serIdx];
    const total = Math.max(1, ser.values.reduce((acc, v) => acc + Math.max(0, v), 0));
    const cx = 130;
    const cy = 128;
    const outerR = 92;
    const innerR = 48;
    const donutPatPrefix = `${patPrefixBase}-d${serIdx}`;

    let accAngle = -Math.PI / 2;
    const slices = ser.values.map((rawV, lIdx) => {
      const val = Math.max(0, rawV);
      const frac = val / total;
      const startA = accAngle;
      const endA = accAngle + frac * Math.PI * 2;
      accAngle = endA;
      const midA = (startA + endA) / 2;

      const isExploded =
        (selectedSlice?.sIdx === serIdx && selectedSlice?.lIdx === lIdx) ||
        (activeLabelSet.has(lIdx) && (activeSeriesSet.size === 0 || activeSeriesSet.has(serIdx)));
      const shift = isExploded ? 10 : 0;
      const ox = Math.cos(midA) * shift;
      const oy = Math.sin(midA) * shift;

      const x1 = cx + Math.cos(startA) * outerR;
      const y1 = cy + Math.sin(startA) * outerR;
      const x2 = cx + Math.cos(endA) * outerR;
      const y2 = cy + Math.sin(endA) * outerR;
      const x3 = cx + Math.cos(endA) * innerR;
      const y3 = cy + Math.sin(endA) * innerR;
      const x4 = cx + Math.cos(startA) * innerR;
      const y4 = cy + Math.sin(startA) * innerR;
      const largeArc = frac > 0.5 ? 1 : 0;
      const d = `M ${x1} ${y1} A ${outerR} ${outerR} 0 ${largeArc} 1 ${x2} ${y2} L ${x3} ${y3} A ${innerR} ${innerR} 0 ${largeArc} 0 ${x4} ${y4} Z`;

      return {
        lIdx,
        val,
        pct: frac * 100,
        d,
        ox,
        oy,
        fill: isBw ? resolveBwFillValue(lIdx, donutPatPrefix) : SLICE_PALETTE[lIdx % SLICE_PALETTE.length],
        isExploded,
      };
    });

    const centerSlice =
      slices.find((s) => selectedSlice?.sIdx === serIdx && selectedSlice.lIdx === s.lIdx) ??
      slices.find((s) => s.isExploded) ??
      null;

    return (
      <div
        key={`${animKey}-${ser.name}-${chartTheme}`}
        className={`flex flex-col items-center bg-white rounded-xl border p-3 shadow-xs chart-pop-anim ${
          isBw ? 'border-[#111827]' : 'border-[#e2ddd5]'
        }`}
      >
        <p className="text-sm font-extrabold text-stone-900 mb-1">{ser.name}</p>
        <svg viewBox="0 0 260 256" className="w-full max-w-[260px] h-auto overflow-visible">
          {isBw && <BwPatternDefs patPrefix={donutPatPrefix} />}
          {slices.map((sl) => (
            <path
              key={sl.lIdx}
              d={sl.d}
              fill={sl.fill}
              stroke={isBw ? '#111827' : '#ffffff'}
              strokeWidth={isBw ? (sl.isExploded ? '2.6' : '1.8') : '2.5'}
              transform={`translate(${sl.ox.toFixed(1)}, ${sl.oy.toFixed(1)})`}
              className="cursor-pointer transition-all duration-300"
              style={{
                filter: sl.isExploded
                  ? 'drop-shadow(0 6px 12px rgba(0,0,0,0.18))'
                  : 'drop-shadow(0 2px 3px rgba(0,0,0,0.08))',
                opacity:
                  activeLabelSet.size > 0 && !sl.isExploded && activeSeriesSet.has(serIdx) ? 0.55 : 1,
              }}
              onClick={() => {
                setSelectedSlice({ sIdx: serIdx, lIdx: sl.lIdx });
                const match = indexedSteps.find(
                  ({ step: st }) =>
                    st.highlight?.labelIndices?.includes(sl.lIdx) &&
                    (!st.highlight.seriesIndices?.length || st.highlight.seriesIndices.includes(serIdx)),
                );
                if (match) onSelectStep(match.globalIdx);
              }}
            />
          ))}
          <text x={cx} y={cy - 4} textAnchor="middle" className="fill-stone-900 text-[18px] font-extrabold font-mono">
            {centerSlice ? `${Math.round(centerSlice.pct)}%` : ser.name}
          </text>
          <text x={cx} y={cy + 15} textAnchor="middle" className="fill-stone-500 text-[10px] font-semibold">
            {centerSlice ? chart.labels[centerSlice.lIdx] : 'Select slice'}
          </text>
        </svg>
        {centerSlice && (
          <p
            className={`text-[11px] font-medium px-2.5 py-1 rounded-md mt-1 border ${
              isBw
                ? 'text-[#111827] bg-zinc-100 border-[#111827]'
                : 'text-[#9e2212] bg-[#fdf1ed] border-[#efd2c9]'
            }`}
          >
            {chart.labels[centerSlice.lIdx]}: <strong>{centerSlice.pct.toFixed(0)}%</strong> ·{' '}
            {getFractionPhrase(centerSlice.pct)}
          </p>
        )}
      </div>
    );
  };

  return (
    <div className="w-full space-y-3">
      {chart.title && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <h3 className="text-sm font-bold text-stone-900">{chart.title}</h3>
          <span className="text-[11px] text-stone-500">Bấm từng miếng để tách nhô &amp; xem phân số</span>
        </div>
      )}
      <div
        className={`grid gap-3 ${
          displayedSeries.length >= 2 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 max-w-sm mx-auto'
        }`}
      >
        {displayedSeries.map((_, idx) => renderDonut(idx))}
      </div>
      <div
        className={`flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs bg-white rounded-xl border px-3 py-2.5 ${
          isBw ? 'border-[#111827]' : 'border-[#e2ddd5]'
        }`}
      >
        {chart.labels.map((lbl, lIdx) => {
          const active = activeLabelSet.has(lIdx);
          return (
            <button
              key={lbl}
              type="button"
              onClick={() => {
                setSelectedSlice({ sIdx: 0, lIdx });
                const match = indexedSteps.find(({ step: st }) => st.highlight?.labelIndices?.includes(lIdx));
                if (match) onSelectStep(match.globalIdx);
              }}
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md transition-colors ${
                active
                  ? isBw
                    ? 'bg-zinc-900 text-white font-bold'
                    : 'bg-[#fdf1ed] text-[#9e2212] font-bold'
                  : 'text-stone-800 hover:bg-stone-100 font-medium'
              }`}
            >
              {isBw ? (
                <BwLegendSwatch idx={lIdx} patPrefix={patPrefixBase} />
              ) : (
                <span
                  className="w-3 h-3 rounded-xs inline-block"
                  style={{ backgroundColor: SLICE_PALETTE[lIdx % SLICE_PALETTE.length] }}
                />
              )}
              {lbl}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function HeatmapTablePanel({
  chart,
  indexedSteps,
  activeStepIndex,
  chartTheme,
  onSelectStep,
}: Omit<SingleChartProps, 'kind' | 'panelName' | 'compact' | 'animKey'>) {
  const isBw = chartTheme === 'bw';
  const activeEntry = indexedSteps.find((e) => e.globalIdx === activeStepIndex) ?? null;
  const activeStep = activeEntry?.step ?? null;
  const activeCells = useMemo(() => {
    const set = new Set<string>();
    (activeStep?.highlight?.cells ?? []).forEach(([r, c]) => set.add(`${r}:${c}`));
    return set;
  }, [activeStep]);

  const allVals = chart.series.flatMap((s) => s.values);
  const minVal = Math.min(...allVals);
  const maxVal = Math.max(...allVals);
  const span = Math.max(1, maxVal - minVal);

  const cellBg = (v: number): string => {
    if (isBw) return '#ffffff';
    const ratio = (v - minVal) / span;
    if (ratio >= 0.85) return 'rgba(184, 59, 26, 0.24)';
    if (ratio >= 0.6) return 'rgba(217, 119, 6, 0.16)';
    if (ratio >= 0.35) return 'rgba(2, 132, 199, 0.08)';
    return 'rgba(21, 128, 61, 0.14)';
  };

  return (
    <div className="w-full space-y-2.5">
      {chart.title && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <h3 className="text-sm font-bold text-stone-900">{chart.title}</h3>
          {isBw ? (
            <div className="flex items-center gap-3 text-[11px] text-stone-800 font-semibold font-mono">
              <span>▲ Highest</span>
              <span>▼ Lowest</span>
            </div>
          ) : (
            <div className="flex items-center gap-3 text-[11px] text-stone-600">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs inline-block" style={{ background: 'rgba(184, 59, 26, 0.28)' }} />
                Cao nhất
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs inline-block" style={{ background: 'rgba(21, 128, 61, 0.22)' }} />
                Thấp nhất
              </span>
            </div>
          )}
        </div>
      )}

      <div
        className={`bg-white shadow-xs overflow-x-auto ${
          isBw ? 'rounded-none border border-[#111827]' : 'rounded-xl border border-[#e2ddd5]'
        }`}
      >
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className={isBw ? 'bg-[#f3f4f6] border-b-2 border-[#111827]' : 'bg-[#f8f6f2] border-b border-[#e2ddd5]'}>
              <th
                className={`text-left px-4 py-3 text-xs uppercase tracking-wide ${
                  isBw ? 'font-extrabold text-[#111827] border-r border-[#111827]' : 'font-bold text-stone-600'
                }`}
              >
                Category
              </th>
              {chart.labels.map((lbl) => (
                <th
                  key={lbl}
                  className={`text-right px-3.5 py-3 text-xs whitespace-nowrap ${
                    isBw ? 'font-extrabold text-[#111827] border-l border-[#111827]' : 'font-bold text-stone-700'
                  }`}
                >
                  {lbl}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {chart.series.map((row, rIdx) => (
              <tr
                key={row.name}
                className={isBw ? 'border-b border-[#111827] last:border-b-0' : 'border-b border-stone-100 last:border-b-0'}
              >
                <td
                  className={`px-4 py-3 font-bold whitespace-nowrap ${
                    isBw ? 'text-[#111827] bg-white border-r border-[#111827]' : 'text-stone-900'
                  }`}
                >
                  {row.name}
                </td>
                {chart.labels.map((lbl, cIdx) => {
                  const val = row.values[cIdx] ?? 0;
                  const isHit = activeCells.has(`${rIdx}:${cIdx}`);
                  const isMax = val === maxVal;
                  const isMin = val === minVal;
                  return (
                    <td
                      key={`${rIdx}-${cIdx}`}
                      style={
                        isBw
                          ? {
                              backgroundColor: isHit ? '#f3f4f6' : '#ffffff',
                              outline: isHit ? '2px dashed #111827' : undefined,
                              outlineOffset: isHit ? '-3px' : undefined,
                            }
                          : { backgroundColor: cellBg(val) }
                      }
                      onClick={() => {
                        const match = indexedSteps.find(({ step: st }) =>
                          st.highlight?.cells?.some(([rr, cc]) => rr === rIdx && cc === cIdx),
                        );
                        if (match) onSelectStep(match.globalIdx);
                      }}
                      className={`text-right px-3.5 py-3 font-mono tabular-nums cursor-pointer transition-all whitespace-nowrap ${
                        isBw ? 'border-l border-[#111827]' : ''
                      } ${
                        isHit
                          ? isBw
                            ? 'font-extrabold text-[#111827]'
                            : 'cell-highlight-pulse font-extrabold text-[#9e2212]'
                          : isBw
                            ? 'text-[#111827] font-medium'
                            : 'text-stone-800 font-semibold'
                      }`}
                    >
                      <span>{formatVal(val, chart.unit)}</span>
                      {isMax && (
                        <span
                          className={`ml-1.5 text-[10px] font-sans font-bold ${
                            isBw ? 'text-[#111827]' : 'text-[#9e2212]'
                          }`}
                        >
                          ▲
                        </span>
                      )}
                      {isMin && (
                        <span
                          className={`ml-1.5 text-[10px] font-sans font-bold ${
                            isBw ? 'text-[#111827]' : 'text-emerald-800'
                          }`}
                        >
                          ▼
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function renderChartPanel(props: SingleChartProps) {
  switch (props.kind) {
    case 'line_chart':
      return <LineChartPanel {...props} />;
    case 'bar_chart':
      return <BarChartPanel {...props} />;
    case 'pie_chart':
      return <PieDonutPanel {...props} />;
    case 'table':
      return <HeatmapTablePanel {...props} />;
  }
}

export function ChartVisualizer({
  topic,
  activeStepIndex,
  chartTheme = 'color',
  onSelectStep,
}: ChartVisualizerProps) {
  const chart = topic.chartData;
  if (!chart) {
    return (
      <div className="flex-1 flex items-center justify-center p-8 text-sm text-stone-600">
        Chưa có dữ liệu biểu đồ cho đề bài này. Hãy thử nhập lại đề + ảnh rõ nét hơn.
      </div>
    );
  }

  const isBw = chartTheme === 'bw';
  const isMixed = topic.mode === 'mixed_chart' && Boolean(chart.secondaryChart);
  const primaryKind: ChartKind =
    chart.kind ??
    (topic.mode === 'line_chart' ||
    topic.mode === 'bar_chart' ||
    topic.mode === 'pie_chart' ||
    topic.mode === 'table'
      ? topic.mode
      : 'bar_chart');

  const secondaryKind: ChartKind = chart.secondaryChart?.kind ?? 'line_chart';

  const allIndexedSteps: IndexedStep[] = topic.steps.map((step, globalIdx) => ({ step, globalIdx }));
  const primarySteps = isMixed
    ? allIndexedSteps.filter(({ step }) => (step.highlight?.chartPanel ?? 'primary') === 'primary')
    : allIndexedSteps;
  const secondarySteps = isMixed
    ? allIndexedSteps.filter(({ step }) => step.highlight?.chartPanel === 'secondary')
    : allIndexedSteps;

  return (
    <div
      className={`flex-1 flex flex-col justify-between gap-4 p-4 sm:p-5 overflow-y-auto ${
        isBw ? 'bg-[#f4f4f5]' : 'bg-[#f7f4ee]'
      }`}
      data-testid="chart-visualizer"
      data-chart-mode={topic.mode}
      data-chart-theme={chartTheme}
    >
      {/* Key-Feature Quick Selector Ribbon */}
      <div className="flex flex-wrap items-center gap-1.5">
        {topic.steps.map((st, idx) => {
          const active = activeStepIndex === idx;
          return (
            <button
              key={st.id}
              type="button"
              onClick={() => onSelectStep(idx)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                active
                  ? isBw
                    ? 'bg-[#111827] border-[#111827] text-white shadow-xs'
                    : 'bg-[#b83b1a] border-[#8c2a10] text-white shadow-xs'
                  : isBw
                    ? 'bg-white border-stone-400 text-stone-800 hover:bg-stone-100'
                    : 'bg-white border-[#dfd8cc] text-stone-700 hover:bg-[#fdf1ed] hover:text-[#9e2212]'
              }`}
            >
              <span
                className={`font-mono tabular-nums w-4 h-4 rounded-full inline-flex items-center justify-center text-[10px] font-bold ${
                  active
                    ? isBw
                      ? 'bg-white text-[#111827]'
                      : 'bg-white text-[#b83b1a]'
                    : isBw
                      ? 'bg-[#111827] text-white'
                      : 'bg-[#b83b1a] text-white'
                }`}
              >
                {idx + 1}
              </span>
              <span>{st.highlight?.badge ? `${st.highlight.badge}: ${st.label}` : st.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main Chart Display (Single or Mixed 2-panel) */}
      <div className={`flex-1 flex flex-col justify-center ${isMixed ? 'gap-4' : ''}`}>
        {renderChartPanel({
          chart,
          kind: primaryKind,
          indexedSteps: primarySteps,
          activeStepIndex,
          chartTheme,
          onSelectStep,
          panelName: 'primary',
          compact: isMixed,
          animKey: `${topic.id}-p`,
        })}
        {isMixed && chart.secondaryChart && (
          renderChartPanel({
            chart: chart.secondaryChart,
            kind: secondaryKind,
            indexedSteps: secondarySteps,
            activeStepIndex,
            chartTheme,
            onSelectStep,
            panelName: 'secondary',
            compact: true,
            animKey: `${topic.id}-s`,
          })
        )}
      </div>

      {/* Active Feature Readout Hint */}
      {activeStepIndex !== null && topic.steps[activeStepIndex] && (
        <div
          className={`bg-white rounded-lg px-3.5 py-2.5 flex items-start justify-between gap-3 text-xs border ${
            isBw ? 'border-[#111827]' : 'border-[#efd2c9]'
          }`}
        >
          <div>
            <span className={`font-bold mr-1.5 ${isBw ? 'text-[#111827]' : 'text-[#9e2212]'}`}>
              #{activeStepIndex + 1} {topic.steps[activeStepIndex].highlight?.badge ?? 'Key Feature'}:
            </span>
            <span className="text-stone-800">{topic.steps[activeStepIndex].vi}</span>
          </div>
        </div>
      )}
    </div>
  );
}
