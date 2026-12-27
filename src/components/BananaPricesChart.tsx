import { useState } from 'react';
import { Eye, PenLine } from 'lucide-react';
import {
  BANANA_PRICES_SERIES,
  BANANA_PRICES_TITLE,
  BANANA_PRICES_Y_LABEL,
  BANANA_PRICES_YEARS,
  BANANA_PRICES_Y_TICKS,
  formatBananaPrice,
  type BananaMarkerKind,
} from '../data/bananaPricesData';

interface BananaPricesChartProps {
  onOpenPractice?: () => void;
}

function SeriesMarker({
  kind,
  cx,
  cy,
  color,
  size = 4.5,
  emphasized = false,
}: {
  kind: BananaMarkerKind;
  cx: number;
  cy: number;
  color: string;
  size?: number;
  emphasized?: boolean;
}) {
  const r = emphasized ? size + 1.6 : size;
  if (kind === 'diamond') {
    const pts = `${cx},${cy - r - 0.6} ${cx + r + 0.6},${cy} ${cx},${cy + r + 0.6} ${cx - r - 0.6},${cy}`;
    return <polygon points={pts} fill={color} stroke="#ffffff" strokeWidth={emphasized ? 1.6 : 1} />;
  }
  if (kind === 'circle') {
    return <circle cx={cx} cy={cy} r={r - 0.2} fill="#ffffff" stroke={color} strokeWidth={emphasized ? 2.5 : 2} />;
  }
  if (kind === 'square') {
    const s = r * 1.65;
    return (
      <rect
        x={cx - s / 2}
        y={cy - s / 2}
        width={s}
        height={s}
        fill={color}
        stroke="#ffffff"
        strokeWidth={emphasized ? 1.5 : 0.9}
      />
    );
  }
  const d = r - 0.2;
  return (
    <g stroke={color} strokeWidth={emphasized ? 2.6 : 2} strokeLinecap="round">
      <line x1={cx - d} y1={cy - d} x2={cx + d} y2={cy + d} />
      <line x1={cx - d} y1={cy + d} x2={cx + d} y2={cy - d} />
    </g>
  );
}

export function BananaPricesChart({ onOpenPractice }: BananaPricesChartProps) {
  const [bwMode, setBwMode] = useState(false);
  const [activeYearIdx, setActiveYearIdx] = useState<number | null>(null);

  // SVG coordinate geometry
  const W = 700;
  const H = 370;
  const padL = 70;
  const padR = 30;
  const padT = 36;
  const padB = 56;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const yMin = 0.5;
  const yMax = 3.0;
  const xStep = innerW / (BANANA_PRICES_YEARS.length - 1);
  const xAt = (idx: number) => padL + idx * xStep;
  const yAt = (val: number) => padT + innerH - ((val - yMin) / (yMax - yMin)) * innerH;

  // Key scoring feature coordinates
  const peak1995X = xAt(1);
  const peak1995Y = yAt(2.85);
  const cross2001X = xAt(7);
  const crossFrY = yAt(1.78);
  const crossJpY = yAt(1.6);
  const trough2003X = xAt(9);
  const trough2003Y = yAt(1.0);

  const activeYear = activeYearIdx !== null ? BANANA_PRICES_YEARS[activeYearIdx] : null;
  const tooltipOnLeft = activeYearIdx !== null && activeYearIdx >= 6;
  const tooltipLeftPct = activeYearIdx !== null ? (xAt(activeYearIdx) / W) * 100 : 50;

  return (
    <div className="rounded-xl border border-stone-300/90 bg-white overflow-hidden shadow-xs">
      {/* Top toolbar inside chart card */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 bg-stone-50/90 border-b border-stone-200">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500 shrink-0">
            Biểu đồ gốc đề thi
          </span>
          <span className="text-stone-300 hidden sm:inline">•</span>
          <span className="text-xs font-extrabold text-stone-900 truncate">{BANANA_PRICES_TITLE}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setBwMode((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1.5 rounded-lg border transition cursor-pointer ${
              bwMode
                ? 'bg-stone-900 text-white border-stone-900'
                : 'bg-white text-stone-700 border-stone-300 hover:bg-stone-100'
            }`}
            aria-pressed={bwMode}
          >
            <Eye className="w-3.5 h-3.5 shrink-0" />
            <span>{bwMode ? 'Chế độ: Trắng đen (Đề thi)' : 'Chế độ: Màu 4 đường'}</span>
          </button>

          {onOpenPractice && (
            <button
              type="button"
              onClick={onOpenPractice}
              className="inline-flex items-center gap-1.5 text-[11px] font-extrabold px-3 py-1.5 rounded-lg bg-[#b83b1a] hover:bg-[#9c2f13] text-white transition cursor-pointer shadow-xs"
            >
              <PenLine className="w-3.5 h-3.5 shrink-0" />
              <span>Mở sang màn hình luyện viết</span>
            </button>
          )}
        </div>
      </div>

      {/* Main SVG Plot Area */}
      <div className="relative px-2 sm:px-4 pt-3 pb-2 bg-white">
        <div
          className="relative w-full"
          onMouseLeave={() => setActiveYearIdx(null)}
        >
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="w-full h-auto block select-none"
            role="img"
            aria-label="Biểu đồ đường Banana prices, 1994 to 2004 tại Japan, France, Germany và USA (US $ per kilogram)"
          >
            {/* Chart Title */}
            <text
              x={padL + innerW / 2}
              y={20}
              textAnchor="middle"
              className="fill-stone-900 text-[15px] font-extrabold tracking-tight"
            >
              {BANANA_PRICES_TITLE}
            </text>

            {/* Y-axis label */}
            <text
              x={20}
              y={padT + innerH / 2}
              textAnchor="middle"
              transform={`rotate(-90, 20, ${padT + innerH / 2})`}
              className="fill-stone-700 text-[12px] font-bold"
            >
              {BANANA_PRICES_Y_LABEL}
            </text>

            {/* Horizontal gridlines & Y ticks */}
            {BANANA_PRICES_Y_TICKS.map((tick) => {
              const y = yAt(tick);
              const isBase = tick === yMin;
              return (
                <g key={tick}>
                  <line
                    x1={padL}
                    y1={y}
                    x2={W - padR}
                    y2={y}
                    stroke={isBase ? '#374151' : bwMode ? '#d4d4d8' : '#e7e2d8'}
                    strokeWidth={isBase ? 1.4 : 1}
                  />
                  <text
                    x={padL - 10}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-stone-700 text-[11.5px] font-semibold"
                    style={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    {tick.toFixed(2)}
                  </text>
                </g>
              );
            })}

            {/* Y-axis spine */}
            <line x1={padL} y1={padT} x2={padL} y2={padT + innerH} stroke="#374151" strokeWidth="1.4" />

            {/* X-axis ticks & year labels */}
            {BANANA_PRICES_YEARS.map((yr, idx) => {
              const x = xAt(idx);
              const isActive = activeYearIdx === idx;
              return (
                <g key={yr}>
                  <line x1={x} y1={padT + innerH} x2={x} y2={padT + innerH + 5} stroke="#374151" strokeWidth="1.2" />
                  <text
                    x={x}
                    y={padT + innerH + 22}
                    textAnchor="middle"
                    className={`text-[11.5px] ${isActive ? 'fill-[#b83b1a] font-extrabold' : 'fill-stone-700 font-semibold'}`}
                    style={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    {yr}
                  </text>
                </g>
              );
            })}

            {/* Key Feature subtle target rings (behind lines for clean focus cues) */}
            <g className="pointer-events-none">
              <circle
                cx={peak1995X}
                cy={peak1995Y}
                r={10.5}
                fill="none"
                stroke={bwMode ? '#18181b' : '#b83b1a'}
                strokeWidth="1.3"
                strokeDasharray="3 2"
                opacity="0.7"
              />
              <rect
                x={cross2001X - 10}
                y={crossFrY - 10}
                width={20}
                height={crossJpY - crossFrY + 20}
                rx={10}
                fill={bwMode ? 'rgba(24,24,27,0.07)' : 'rgba(2,132,199,0.11)'}
                stroke={bwMode ? '#3f3f46' : '#0284c7'}
                strokeWidth="1.2"
                strokeDasharray="3 2"
              />
              <circle
                cx={trough2003X}
                cy={trough2003Y}
                r={10.5}
                fill="none"
                stroke={bwMode ? '#18181b' : '#0284c7'}
                strokeWidth="1.3"
                strokeDasharray="3 2"
                opacity="0.75"
              />
            </g>

            {/* Active Hover Vertical Guide Line */}
            {activeYearIdx !== null && (
              <line
                x1={xAt(activeYearIdx)}
                y1={padT}
                x2={xAt(activeYearIdx)}
                y2={padT + innerH}
                stroke={bwMode ? '#18181b' : '#b83b1a'}
                strokeWidth="1.4"
                strokeDasharray="4 3"
                opacity="0.7"
                className="pointer-events-none"
              />
            )}

            {/* 4 Country Lines + Markers */}
            {BANANA_PRICES_SERIES.map((ser) => {
              const strokeColor = bwMode ? ser.bwStroke : ser.color;
              const points = ser.values.map((v, i) => `${xAt(i).toFixed(1)},${yAt(v).toFixed(1)}`).join(' ');
              return (
                <g key={ser.name}>
                  <polyline
                    points={points}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={bwMode ? ser.bwStrokeWidth : 2.3}
                    strokeDasharray={bwMode ? ser.bwDash : undefined}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                  {ser.values.map((v, idx) => (
                    <SeriesMarker
                      key={`${ser.name}-${idx}`}
                      kind={ser.marker}
                      cx={xAt(idx)}
                      cy={yAt(v)}
                      color={strokeColor}
                      emphasized={activeYearIdx === idx}
                    />
                  ))}
                </g>
              );
            })}

            {/* Key Feature Callout Labels — rendered ON TOP of lines so text is 100% legible */}
            <g className="pointer-events-none">
              {/* 1. Japan Peak 1995 */}
              <line
                x1={peak1995X + 10}
                y1={peak1995Y - 2}
                x2={peak1995X + 18}
                y2={peak1995Y - 2}
                stroke={bwMode ? '#3f3f46' : '#dc2626'}
                strokeWidth="1.1"
              />
              <g transform={`translate(${peak1995X + 18}, ${peak1995Y - 2})`}>
                <rect
                  x={0}
                  y={-10}
                  width={122}
                  height={20}
                  rx={4}
                  fill={bwMode ? '#f4f4f5' : '#fef2f2'}
                  stroke={bwMode ? '#3f3f46' : '#f87171'}
                  strokeWidth="1"
                />
                <text
                  x={61}
                  y={3.5}
                  textAnchor="middle"
                  className={`text-[10.5px] font-bold ${bwMode ? 'fill-zinc-900' : 'fill-[#991b1b]'}`}
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  Japan peak: $2.85
                </text>
              </g>

              {/* 2. France overtook Japan in 2001 — positioned in clean open space ABOVE the chart line */}
              <line
                x1={cross2001X}
                y1={padT + 30}
                x2={cross2001X}
                y2={crossFrY - 10}
                stroke={bwMode ? '#52525b' : '#0284c7'}
                strokeWidth="1.1"
                strokeDasharray="3 2"
              />
              <g transform={`translate(${cross2001X - 108}, ${padT + 10})`}>
                <rect
                  x={0}
                  y={0}
                  width={216}
                  height={20}
                  rx={4}
                  fill={bwMode ? '#f4f4f5' : '#f0f9ff'}
                  stroke={bwMode ? '#3f3f46' : '#38bdf8'}
                  strokeWidth="1"
                />
                <text
                  x={108}
                  y={13.5}
                  textAnchor="middle"
                  className={`text-[10px] font-bold ${bwMode ? 'fill-zinc-900' : 'fill-[#075985]'}`}
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  2001: France ($1.78) &gt; Japan ($1.60)
                </text>
              </g>

              {/* 3. France Trough 2003 — cleanly below line in open white space */}
              <line
                x1={trough2003X}
                y1={trough2003Y + 10}
                x2={trough2003X}
                y2={trough2003Y + 20}
                stroke={bwMode ? '#52525b' : '#0284c7'}
                strokeWidth="1.1"
              />
              <g transform={`translate(${trough2003X - 60}, ${trough2003Y + 20})`}>
                <rect
                  x={0}
                  y={0}
                  width={120}
                  height={20}
                  rx={4}
                  fill={bwMode ? '#f4f4f5' : '#f0f9ff'}
                  stroke={bwMode ? '#3f3f46' : '#38bdf8'}
                  strokeWidth="1"
                />
                <text
                  x={60}
                  y={13.5}
                  textAnchor="middle"
                  className={`text-[10px] font-bold ${bwMode ? 'fill-zinc-900' : 'fill-[#075985]'}`}
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  France low: $1.00
                </text>
              </g>
            </g>

            {/* Invisible interactive hover/tap columns for each year */}
            {BANANA_PRICES_YEARS.map((yr, idx) => {
              const colX = xAt(idx) - xStep / 2;
              return (
                <rect
                  key={`hit-${yr}`}
                  x={colX}
                  y={padT}
                  width={xStep}
                  height={innerH + 28}
                  fill="transparent"
                  pointerEvents="all"
                  className="cursor-pointer"
                  onMouseEnter={() => setActiveYearIdx(idx)}
                  onClick={() => setActiveYearIdx(idx)}
                  role="button"
                  aria-label={`Xem giá chuối năm ${yr}`}
                />
              );
            })}

            {/* Legend */}
            <g transform={`translate(${padL + innerW / 2 - 200}, ${H - 15})`}>
              {BANANA_PRICES_SERIES.map((ser, idx) => {
                const offsetX = idx * 106;
                const strokeColor = bwMode ? ser.bwStroke : ser.color;
                return (
                  <g key={`leg-${ser.name}`} transform={`translate(${offsetX}, 0)`}>
                    <line
                      x1={0}
                      y1={0}
                      x2={28}
                      y2={0}
                      stroke={strokeColor}
                      strokeWidth={bwMode ? ser.bwStrokeWidth : 2.4}
                      strokeDasharray={bwMode ? ser.bwDash : undefined}
                    />
                    <SeriesMarker kind={ser.marker} cx={14} cy={0} color={strokeColor} size={4.2} />
                    <text x={35} y={4} className="fill-stone-800 text-[12px] font-bold">
                      {ser.name}
                    </text>
                  </g>
                );
              })}
            </g>
          </svg>

          {/* Interactive Tooltip for hovered/tapped year */}
          {activeYearIdx !== null && activeYear && (
            <div
              className="absolute top-12 z-20 w-44 rounded-lg border border-stone-300 bg-white/95 backdrop-blur-xs shadow-lg p-2.5 text-xs pointer-events-none"
              style={{
                left: tooltipOnLeft ? undefined : `min(calc(${tooltipLeftPct}% + 12px), calc(100% - 184px))`,
                right: tooltipOnLeft ? `min(calc(${100 - tooltipLeftPct}% + 12px), calc(100% - 184px))` : undefined,
              }}
            >
              <p className="font-extrabold text-stone-900 border-b border-stone-200 pb-1 mb-1.5 flex items-center justify-between">
                <span>Năm {activeYear}</span>
                <span className="text-[10px] font-medium text-stone-500">US$/kg</span>
              </p>
              <div className="space-y-1">
                {BANANA_PRICES_SERIES.map((ser) => {
                  const val = ser.values[activeYearIdx];
                  const color = bwMode ? ser.bwStroke : ser.color;
                  return (
                    <div key={`tt-${ser.name}`} className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 font-semibold text-stone-700">
                        <span
                          className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                          style={{ backgroundColor: color }}
                        />
                        {ser.name}
                      </span>
                      <span
                        className="font-extrabold text-stone-900"
                        style={{ fontVariantNumeric: 'tabular-nums' }}
                      >
                        {formatBananaPrice(val)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Tiny helper footer */}
        <p className="text-[11px] text-stone-500 text-center pt-1">
          Di chuột hoặc chạm vào từng năm (1994–2004) để xem chính xác giá chuối của cả 4 nước.
        </p>
      </div>
    </div>
  );
}
