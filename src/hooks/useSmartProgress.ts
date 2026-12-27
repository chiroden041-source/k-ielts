import { useCallback, useEffect, useRef, useState } from 'react';

export type SmartProgressMode = 'create' | 'resculpt' | 'grade';

export interface ProgressStage {
  /** Upper bound percent (exclusive except the final stage) */
  untilPercent: number;
  label: string;
}

export const SMART_PROGRESS_STAGES: Record<SmartProgressMode, ProgressStage[]> = {
  create: [
    { untilPercent: 22, label: 'Đang đọc đề bài & quét ảnh gốc...' },
    { untilPercent: 52, label: 'Đang tách giai đoạn, thông số & bố cục...' },
    { untilPercent: 80, label: 'Đang nặn mô hình 3D & thiết lập chuyển động...' },
    { untilPercent: 95, label: 'Đang hoàn thiện từ vựng, synonyms & dàn ý Band 8.0...' },
  ],
  resculpt: [
    { untilPercent: 32, label: 'Soi lại ảnh gốc...' },
    { untilPercent: 70, label: 'Chỉnh sửa hình khối...' },
    { untilPercent: 95, label: 'Cập nhật cảnh 3D...' },
  ],
  grade: [
    { untilPercent: 30, label: 'Đọc bài viết...' },
    { untilPercent: 70, label: 'Đánh giá 4 tiêu chí...' },
    { untilPercent: 95, label: 'Viết bài mẫu nâng band...' },
  ],
};

/** Asymptotic time constant (seconds) per mode so 6-15s responses traverse every stage smoothly */
const MODE_TIME_CONSTANT_SEC: Record<SmartProgressMode, number> = {
  create: 6.2,
  resculpt: 5.0,
  grade: 4.5,
};

const MAX_IN_FLIGHT_PERCENT = 93.8;
const START_PERCENT = 4;

export function getStageLabelForPercent(percent: number, mode: SmartProgressMode): string {
  if (percent >= 100) return 'Hoàn tất!';
  const stages = SMART_PROGRESS_STAGES[mode];
  for (const stage of stages) {
    if (percent < stage.untilPercent) return stage.label;
  }
  return stages[stages.length - 1].label;
}

/**
 * Computes a smooth, monotonically increasing progress value (4% -> ~94%)
 * plus the corresponding Vietnamese stage label. Never stalls at 0% and never exceeds 94% while waiting.
 */
export function computeSmartProgress(
  elapsedMs: number,
  mode: SmartProgressMode,
): { percent: number; label: string } {
  const safeElapsedSec = Math.max(0, elapsedMs / 1000);
  const tau = MODE_TIME_CONSTANT_SEC[mode];
  const raw = START_PERCENT + (MAX_IN_FLIGHT_PERCENT - START_PERCENT) * (1 - Math.exp(-safeElapsedSec / tau));
  const percent = Math.min(MAX_IN_FLIGHT_PERCENT, Math.max(START_PERCENT, raw));
  return {
    percent,
    label: getStageLabelForPercent(percent, mode),
  };
}

export interface SmartProgressState {
  percent: number;
  label: string;
  isFinishing: boolean;
  /** Snaps progress to 100% · Hoàn tất! and waits holdMs (default 350ms) so the ladybug crosses the finish line */
  complete: (holdMs?: number) => Promise<void>;
  reset: () => void;
}

export function useSmartProgress(
  isLoading: boolean,
  mode: SmartProgressMode,
): SmartProgressState {
  const [percent, setPercent] = useState<number>(START_PERCENT);
  const [label, setLabel] = useState<string>(() => SMART_PROGRESS_STAGES[mode][0].label);
  const [isFinishing, setIsFinishing] = useState<boolean>(false);
  const finishingRef = useRef<boolean>(false);
  const finishTimerRef = useRef<number | null>(null);

  const clearFinishTimer = useCallback(() => {
    if (finishTimerRef.current !== null) {
      window.clearTimeout(finishTimerRef.current);
      finishTimerRef.current = null;
    }
  }, []);

  const reset = useCallback(() => {
    clearFinishTimer();
    finishingRef.current = false;
    setIsFinishing(false);
    setPercent(START_PERCENT);
    setLabel(SMART_PROGRESS_STAGES[mode][0].label);
  }, [clearFinishTimer, mode]);

  useEffect(() => {
    return () => {
      clearFinishTimer();
    };
  }, [clearFinishTimer]);

  useEffect(() => {
    if (!isLoading) {
      if (!finishingRef.current) {
        setPercent(START_PERCENT);
        setLabel(SMART_PROGRESS_STAGES[mode][0].label);
      }
      return;
    }

    finishingRef.current = false;
    setIsFinishing(false);
    const start = Date.now();
    const initial = computeSmartProgress(0, mode);
    setPercent(initial.percent);
    setLabel(initial.label);

    const id = window.setInterval(() => {
      if (finishingRef.current) return;
      const next = computeSmartProgress(Date.now() - start, mode);
      setPercent((prev) => (next.percent > prev ? next.percent : prev));
      setLabel(next.label);
    }, 120);

    return () => window.clearInterval(id);
  }, [isLoading, mode]);

  const complete = useCallback(
    (holdMs = 350) => {
      clearFinishTimer();
      finishingRef.current = true;
      setIsFinishing(true);
      setPercent(100);
      setLabel('Hoàn tất!');
      return new Promise<void>((resolve) => {
        finishTimerRef.current = window.setTimeout(() => {
          finishTimerRef.current = null;
          finishingRef.current = false;
          setIsFinishing(false);
          resolve();
        }, holdMs);
      });
    },
    [clearFinishTimer],
  );

  return { percent, label, isFinishing, complete, reset };
}
