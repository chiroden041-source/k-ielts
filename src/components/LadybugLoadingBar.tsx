import React, { useId } from 'react';
import { X } from 'lucide-react';

interface LadybugLoadingBarProps {
  /** Progress value from 0 to 100 */
  percent: number;
  /** Current stage description shown beside percentage */
  stageLabel: string;
  /** Elapsed time in seconds shown alongside percentage & stage */
  elapsedSec?: number;
  /** Optional cancel callback to render an inline "× Hủy" button */
  onCancel?: () => void;
  /** Soft timeout alert box shown below the bar at 60s, 120s, ... */
  softTimeoutOpen?: boolean;
  onContinueWaiting?: () => void;
  onRetryFresh?: () => void;
  onStopAll?: () => void;
  /** Compact variant for floating 3D stage overlay & grading bar */
  compact?: boolean;
  /** Optional aria-label for cancel button */
  cancelLabel?: string;
  /** Show subtle soft-timeout helper line below bar (default: true when not compact) */
  showHint?: boolean;
  testId?: string;
}

export function LadybugLoadingBar({
  percent,
  stageLabel,
  elapsedSec,
  onCancel,
  softTimeoutOpen = false,
  onContinueWaiting,
  onRetryFresh,
  onStopAll,
  compact = false,
  cancelLabel = 'Hủy',
  showHint,
  testId = 'ladybug-loading-bar',
}: LadybugLoadingBarProps) {
  const reactId = useId();
  const clipId = `kielts-ladybug-clip-${reactId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const clamped = Math.min(100, Math.max(0, percent));
  const displayPercent = Math.round(clamped);
  const isComplete = displayPercent >= 100;
  const shouldShowHint = showHint ?? !compact;
  const elapsedSuffix =
    !isComplete && typeof elapsedSec === 'number' && elapsedSec >= 0 ? ` (${elapsedSec}s)` : '';

  return (
    <div className="w-full space-y-2">
      <div
        data-testid={testId}
        role="status"
        aria-live="polite"
        aria-label={`Đang xử lý ${displayPercent}%: ${stageLabel}${elapsedSuffix}`}
        className={`w-full rounded-2xl bg-[#fffaf5] border border-[#e7cfc4] shadow-xs ${
          compact ? 'px-3.5 py-2.5' : 'px-4 sm:px-5 py-3.5'
        }`}
      >
        {/* Top row: bold geometric LOADING... on left, % · Stage (elapsed) + optional Cancel on right */}
        <div className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-1 ${compact ? 'mb-2.5' : 'mb-3'}`}>
          <span
            className={`font-black uppercase tracking-wider text-[#9e2a10] leading-none select-none ${
              compact ? 'text-[11px]' : 'text-xs sm:text-[13px]'
            }`}
          >
            {isComplete ? 'DONE!' : 'LOADING...'}
          </span>

          <div className="flex items-center gap-2 min-w-0 ml-auto">
            <span
              data-testid={`${testId}-stage`}
              className={`font-bold text-[#9e2a10] tabular-nums truncate ${
                compact ? 'text-[11px]' : 'text-xs'
              }`}
            >
              {displayPercent}% · {stageLabel}
              {elapsedSuffix}
            </span>
            {onCancel && !isComplete && (
              <button
                type="button"
                onClick={onCancel}
                aria-label={cancelLabel}
                data-testid={`${testId}-cancel`}
                className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full border-[1.5px] border-[#9e2a10]/60 bg-white hover:bg-[#fdeee7] text-[#9e2a10] text-[11px] font-bold transition-colors whitespace-nowrap shrink-0"
              >
                <X className="w-3 h-3" />
                <span>Hủy</span>
              </button>
            )}
          </div>
        </div>

        {/* Minimalist Pill Track + Terracotta Gradient Fill + Riding Ladybug SVG */}
        <div className={`relative w-full mx-0.5 ${compact ? 'py-2' : 'py-2.5'}`}>
          <div
            className={`relative w-full rounded-full bg-[#fffaf5] border-[3px] border-[#9e2a10] ${
              compact ? 'h-[22px]' : 'h-[26px]'
            } p-[2px]`}
          >
            {/* Rounded fill clipped neatly inside the bold bordered track */}
            <div className="relative w-full h-full rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300 ease-out"
                style={{
                  width: `${clamped.toFixed(1)}%`,
                  background: 'linear-gradient(90deg, #b93815 0%, #d94e24 65%, #eb6b3d 100%)',
                }}
              />
            </div>

            {/* K'ielts Stylized Ladybug SVG riding the leading tip */}
            <div
              className={`pointer-events-none absolute top-1/2 z-10 transition-all duration-300 ease-out ${
                isComplete ? 'scale-110 -translate-x-1/2 -translate-y-1/2' : 'ladybug-crawler'
              }`}
              style={{ left: `${clamped.toFixed(1)}%` }}
              aria-hidden="true"
            >
              <svg
                viewBox="0 0 100 116"
                className={compact ? 'w-9 h-10 drop-shadow-sm' : 'w-11 h-12 drop-shadow-sm'}
              >
                <defs>
                  <clipPath id={clipId}>
                    <ellipse cx="50" cy="58" rx="34" ry="42" />
                  </clipPath>
                </defs>
                {/* Outer cream halo separates ladybug cleanly over both cream track and terracotta fill */}
                <ellipse cx="50" cy="58" rx="46" ry="54" fill="#fffaf5" />
                {/* Warm peach-cream shell + thick terracotta-red oval border */}
                <ellipse cx="50" cy="58" rx="37" ry="45" fill="#ffefe2" stroke="#9e2a10" strokeWidth="11" />
                <g clipPath={`url(#${clipId})`}>
                  {/* Crescent head + 2 almond eyes + center highlight dot */}
                  <path d="M 10 10 H 90 V 35 Q 50 56 10 35 Z" fill="#9e2a10" />
                  <path d="M 27 25 Q 35 18 43 22 Q 41 32 30 33 Z" fill="#ffefe2" />
                  <path d="M 73 25 Q 65 18 57 22 Q 59 32 70 33 Z" fill="#ffefe2" />
                  <circle cx="50" cy="36" r="4.8" fill="#ffefe2" />
                  {/* 6 semicircular inner edge spots */}
                  <circle cx="15" cy="54" r="7.5" fill="#9e2a10" />
                  <circle cx="16" cy="76" r="7.5" fill="#9e2a10" />
                  <circle cx="85" cy="54" r="7.5" fill="#9e2a10" />
                  <circle cx="84" cy="76" r="7.5" fill="#9e2a10" />
                  <circle cx="34" cy="99" r="7.5" fill="#9e2a10" />
                  <circle cx="66" cy="99" r="7.5" fill="#9e2a10" />
                  {/* Inverted heart center motif + wing seam */}
                  <path
                    d="M 50 45 C 55 56 69 61 69 72 C 69 81 59 86 50 79 C 41 86 31 81 31 72 C 31 61 45 56 50 45 Z"
                    fill="#c8431b"
                  />
                  <line x1="50" y1="77" x2="50" y2="103" stroke="#9e2a10" strokeWidth="3.5" />
                </g>
              </svg>
            </div>
          </div>
        </div>

        {shouldShowHint && !isComplete && (
          <p className="mt-1 text-[11px] text-[#7c5345] leading-snug">
            Sau 60 giây sẽ hỏi bạn <strong className="text-[#9e2a10]">Chờ tiếp</strong> hay{' '}
            <strong className="text-[#9e2a10]">Tải lại</strong> (tối đa 5 phút). Có thể bấm{' '}
            <strong className="text-[#9e2a10]">Hủy</strong> bất cứ lúc nào.
          </p>
        )}
      </div>

      {/* Non-blocking warm cream-orange decision panel below LadybugLoadingBar after 60s / 120s */}
      {softTimeoutOpen && !isComplete && (
        <div
          role="region"
          aria-live="polite"
          data-testid={`${testId}-soft-timeout-box`}
          className={`w-full rounded-2xl bg-[#fff7ed] border-[1.5px] border-[#f2b88a] shadow-xs flex flex-col gap-2.5 ${
            compact ? 'px-3.5 py-2.5' : 'px-4 py-3'
          }`}
        >
          <p
            data-testid={`${testId}-soft-timeout-msg`}
            className={`${compact ? 'text-[11.5px]' : 'text-xs'} font-semibold text-[#7c2d12] leading-snug`}
          >
            AI đang phân tích &amp; dựng hình khá kỹ (đã chờ {elapsedSec ?? 60}s)... Bạn muốn tiếp tục chờ hay chạy lại?
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {onContinueWaiting && (
              <button
                type="button"
                data-testid={`${testId}-wait-btn`}
                onClick={onContinueWaiting}
                className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-white hover:bg-[#ffedd5] border border-[#e79e69] text-[#9a3412] text-xs font-bold transition-colors whitespace-nowrap"
              >
                <span>⏳ Chờ tiếp</span>
              </button>
            )}
            {onRetryFresh && (
              <button
                type="button"
                data-testid={`${testId}-retry-btn`}
                onClick={onRetryFresh}
                className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-[#b83b1a] hover:bg-[#9b3014] text-white text-xs font-bold transition-colors shadow-2xs whitespace-nowrap"
              >
                <span>🔄 Hủy &amp; Load lại</span>
              </button>
            )}
            {(onStopAll || onCancel) && (
              <button
                type="button"
                data-testid={`${testId}-stop-btn`}
                onClick={onStopAll ?? onCancel}
                className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-white hover:bg-stone-100 border border-stone-300 text-stone-700 text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <span>✕ Dừng hẳn</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
