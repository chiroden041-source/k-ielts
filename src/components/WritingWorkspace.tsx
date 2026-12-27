import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  KeyRound,
  Lock,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Timer,
  Trash2,
  Unlock,
} from 'lucide-react';
import type { FullEssayFeedback, TopicSpec } from '../types/topic';
import {
  countWords,
  formatExamTimer,
  getModeLabel,
  getOverviewSample,
} from '../utils/topicHelpers';
import { gradeFullEssayWithAI, isRequestCancelledError } from '../utils/api';
import { advanceActiveKeyIndex, isApiKeyActionableError } from '../utils/apiKeys';
import { StudyPanel } from './StudyPanel';
import { LadybugLoadingBar } from './LadybugLoadingBar';
import { useSmartProgress } from '../hooks/useSmartProgress';

interface WritingWorkspaceProps {
  topic: TopicSpec;
  essay: string;
  currentStepIndex: number;
  strictExamMode: boolean;
  onChangeEssay: (text: string) => void;
  onToggleStrictExamMode: () => void;
  onSelectStep: (idx: number) => void;
  onExit: () => void;
  onNotify: (msg: string) => void;
  onOpenApiKeyModal?: () => void;
  /** Live 3D Stage or ChartVisualizer rendered inside Left 50% pane */
  stageSlot: React.ReactNode;
}

const DEFAULT_EXAM_SECONDS = 20 * 60;

export function WritingWorkspace({
  topic,
  essay,
  currentStepIndex,
  strictExamMode,
  onChangeEssay,
  onToggleStrictExamMode,
  onSelectStep,
  onExit,
  onNotify,
  onOpenApiKeyModal,
  stageSlot,
}: WritingWorkspaceProps) {
  const [secondsLeft, setSecondsLeft] = useState<number>(DEFAULT_EXAM_SECONDS);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);
  const [timerAutoStarted, setTimerAutoStarted] = useState<boolean>(false);
  const [fontSize, setFontSize] = useState<number>(15);
  const [spellCheck, setSpellCheck] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [grading, setGrading] = useState<boolean>(false);
  const [gradeError, setGradeError] = useState<string>('');
  const [gradeNeedsKeyAction, setGradeNeedsKeyAction] = useState<boolean>(false);
  const [feedbackByTopic, setFeedbackByTopic] = useState<Record<string, FullEssayFeedback>>({});
  const [referenceOpen, setReferenceOpen] = useState<boolean>(false);
  const [savedAt, setSavedAt] = useState<string>('');
  const feedbackRef = useRef<HTMLDivElement | null>(null);
  const gradeAbortRef = useRef<AbortController | null>(null);
  const gradeProgress = useSmartProgress(grading, 'grade');

  const feedback = feedbackByTopic[topic.id] ?? null;

  useEffect(() => {
    return () => {
      gradeAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    gradeAbortRef.current?.abort();
    gradeAbortRef.current = null;
    gradeProgress.reset();
    setGrading(false);
    setGradeError('');
  }, [topic.id]);

  // Live countdown timer
  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const wordCount = useMemo(() => countWords(essay), [essay]);

  const wordCountStyle =
    wordCount < 100
      ? 'text-stone-600 bg-stone-100 border-stone-200'
      : wordCount < 150
        ? 'text-amber-800 bg-amber-50 border-amber-300'
        : 'text-emerald-800 bg-emerald-50 border-emerald-300';

  const isTimerDanger = secondsLeft < 180; // < 3 minutes

  const handleTextChange = (nextText: string) => {
    onChangeEssay(nextText);
    const now = new Date();
    setSavedAt(
      `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
    );
    if (!timerAutoStarted && nextText.trim().length > 0 && secondsLeft > 0) {
      setTimerAutoStarted(true);
      setTimerRunning(true);
    }
    if (gradeError) setGradeError('');
  };

  const handleResetTimer = () => {
    setTimerRunning(false);
    setSecondsLeft(DEFAULT_EXAM_SECONDS);
    setTimerAutoStarted(false);
  };

  const handleCopy = async () => {
    if (!essay.trim()) return;
    try {
      await navigator.clipboard.writeText(essay);
      setCopied(true);
      onNotify('Đã sao chép bài viết vào clipboard.');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('Không thể sao chép bài viết.');
    }
  };

  const handleClear = () => {
    if (!essay.trim()) return;
    onChangeEssay('');
    setGradeError('');
    setSavedAt('');
    onNotify('Đã xóa bản nháp hiện tại.');
  };

  const buildReferenceSummary = (): string => {
    const parts: string[] = [];
    const ov = getOverviewSample(topic);
    if (ov) parts.push(`Overview reference: ${ov}`);
    parts.push(
      `Key steps/areas (${topic.steps.length}): ${topic.steps
        .map((s) => `${s.label} (${s.changeType ?? s.mapStage ?? 'info'}): ${s.vi}`)
        .join(' | ')}`,
    );
    if (topic.mapLabels && topic.mapLabels.length > 0) {
      parts.push(
        `Original map labels: ${topic.mapLabels
          .map((l) => `${l.text} [${l.mapState}/${l.changeType}]`)
          .join(', ')}`,
      );
    }
    if (topic.chartData) {
      parts.push(
        `Chart series: ${topic.chartData.series
          .map((s) => `${s.name}: [${s.values.join(', ')}]`)
          .join('; ')} (unit: ${topic.chartData.unit ?? ''}, labels: ${topic.chartData.labels.join(', ')})`,
      );
    }
    return parts.join('\n');
  };

  const handleCancelGrade = () => {
    gradeAbortRef.current?.abort();
    gradeAbortRef.current = null;
    gradeProgress.reset();
    setGrading(false);
  };

  const handleSubmitAndGrade = async (preferBackupModel = false) => {
    if (wordCount < 20) {
      setGradeError('Bài viết còn quá ngắn. Hãy viết ít nhất 20 từ trước khi nộp bài chấm 4 tiêu chí.');
      return;
    }
    gradeAbortRef.current?.abort();
    const controller = new AbortController();
    gradeAbortRef.current = controller;
    setGradeError('');
    setGradeNeedsKeyAction(false);
    setGrading(true);
    setTimerRunning(false);
    try {
      const result = await gradeFullEssayWithAI({
        prompt: topic.prompt,
        modeLabel: getModeLabel(topic.mode),
        essay: essay.trim(),
        wordCount,
        referenceSummary: buildReferenceSummary(),
        sourceImage: topic.sourceImage,
        signal: controller.signal,
        preferBackupModel,
      });
      if (controller.signal.aborted) return;
      await gradeProgress.complete(350);
      if (controller.signal.aborted) return;
      setFeedbackByTopic((prev) => ({ ...prev, [topic.id]: result }));
      window.setTimeout(() => {
        feedbackRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    } catch (err) {
      if (isRequestCancelledError(err) || controller.signal.aborted) {
        return;
      }
      setGradeNeedsKeyAction(isApiKeyActionableError(err));
      setGradeError(err instanceof Error ? err.message : 'Không thể chấm bài lúc này. Vui lòng thử lại.');
    } finally {
      if (gradeAbortRef.current === controller) {
        gradeAbortRef.current = null;
        setGrading(false);
      }
    }
  };

  const handleRetryGradeFresh = () => {
    gradeAbortRef.current?.abort();
    gradeAbortRef.current = null;
    gradeProgress.reset();
    advanceActiveKeyIndex();
    void handleSubmitAndGrade(true);
  };

  const criteria = feedback
    ? [
        { label: 'Task Achievement (TA)', data: feedback.taskAchievement },
        { label: 'Coherence & Cohesion (CC)', data: feedback.coherenceCohesion },
        { label: 'Lexical Resource (LR)', data: feedback.lexicalResource },
        { label: 'Grammatical Range (GRA)', data: feedback.grammaticalRange },
      ]
    : [];

  return (
    <div
      className="flex-1 max-w-[1580px] w-full mx-auto px-3 sm:px-5 py-3 flex flex-col gap-4"
      data-testid="cd-writing-workspace"
    >
      {/* TOP EXAM BAR */}
      <div className="bg-white rounded-xl border border-[#e2ddd5] shadow-xs px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-200 hover:bg-stone-100 text-xs sm:text-sm font-semibold text-stone-800 transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Quay lại chế độ học</span>
        </button>

        {/* 20:00 Exam Countdown Timer */}
        <div className="flex items-center gap-1.5">
          <div
            data-testid="cd-exam-timer"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-mono text-sm font-extrabold tabular-nums transition-colors ${
              isTimerDanger
                ? 'bg-red-50 border-red-300 text-red-700'
                : timerRunning
                  ? 'bg-stone-900 border-stone-900 text-white'
                  : 'bg-[#faf8f4] border-stone-300 text-stone-900'
            }`}
          >
            <Timer className="w-4 h-4" />
            <span>{formatExamTimer(secondsLeft)}</span>
          </div>
          <button
            type="button"
            onClick={() => setTimerRunning((r) => !r)}
            aria-label={timerRunning ? 'Tạm dừng đồng hồ' : 'Bắt đầu đồng hồ'}
            className="p-1.5 rounded-lg border border-stone-200 hover:bg-stone-100 text-stone-700 transition-colors"
          >
            {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={handleResetTimer}
            aria-label="Đặt lại đồng hồ 20 phút"
            className="p-1.5 rounded-lg border border-stone-200 hover:bg-stone-100 text-stone-700 transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>

        {/* Strict Exam Mode Lock */}
        <button
          type="button"
          onClick={onToggleStrictExamMode}
          aria-pressed={strictExamMode}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors whitespace-nowrap ${
            strictExamMode
              ? 'bg-amber-100 border-amber-400 text-amber-950'
              : 'bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100'
          }`}
        >
          {strictExamMode ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
          <span>Chế độ thi thật (Ẩn gợi ý)</span>
        </button>
      </div>

      {/* TIER 1 — 50/50 COMPUTER-DELIVERED SPLIT-SCREEN */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch min-h-[620px]">
        {/* LEFT 50%: Compact Prompt + Live 3D Stage / Chart */}
        <div className="flex flex-col gap-3 min-w-0 min-h-[540px] lg:min-h-[620px]">
          <div className="bg-white rounded-xl border border-[#e2ddd5] px-4 py-3 shadow-xs">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-[11px] font-bold uppercase tracking-wide text-[#9e2212]">
                {getModeLabel(topic.mode)} · Task 1
              </span>
              <span className="text-[11px] font-medium text-stone-500">
                Viết ít nhất 150 từ · 20 phút
              </span>
            </div>
            <p className="text-sm font-bold text-stone-900 leading-snug">{topic.prompt}</p>
          </div>
          <div className="flex-1 flex flex-col min-h-[460px]">{stageSlot}</div>
        </div>

        {/* RIGHT 50%: Full-Height CD-IELTS Essay Editor */}
        <section
          aria-label="Khung viết bài IELTS Task 1"
          className="bg-white rounded-xl border border-[#e2ddd5] shadow-xs flex flex-col overflow-hidden min-h-[520px] lg:min-h-[620px]"
        >
          {/* Editor Mini Toolbar */}
          <div className="px-3.5 py-2.5 bg-[#faf8f4] border-b border-[#e2ddd5] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-stone-800 mr-1">Bài viết Task 1</span>
              <button
                type="button"
                onClick={() => setFontSize((s) => Math.max(12, s - 1))}
                aria-label="Giảm cỡ chữ"
                className="px-2 py-1 rounded border border-stone-200 bg-white hover:bg-stone-100 text-[11px] font-bold text-stone-700"
              >
                A-
              </button>
              <button
                type="button"
                onClick={() => setFontSize((s) => Math.min(22, s + 1))}
                aria-label="Tăng cỡ chữ"
                className="px-2 py-1 rounded border border-stone-200 bg-white hover:bg-stone-100 text-[11px] font-bold text-stone-700"
              >
                A+
              </button>
              <button
                type="button"
                onClick={() => setSpellCheck((v) => !v)}
                aria-pressed={spellCheck}
                className={`px-2 py-1 rounded border text-[11px] font-semibold transition-colors ${
                  spellCheck
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                    : 'bg-white border-stone-200 text-stone-500 hover:bg-stone-100'
                }`}
              >
                Chính tả: {spellCheck ? 'Bật' : 'Tắt'}
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-stone-400 mr-1 hidden sm:inline">
                {savedAt ? `Đã tự lưu ${savedAt}` : essay.trim() ? 'Đã tự lưu' : 'Sẵn sàng viết'}
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-stone-200 bg-white hover:bg-stone-100 text-[11.5px] font-semibold text-stone-700"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                <span>Copy bài</span>
              </button>
              <button
                type="button"
                onClick={handleClear}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-stone-200 bg-white hover:bg-red-50 hover:border-red-200 text-[11.5px] font-semibold text-stone-600 hover:text-red-700"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Xóa nháp</span>
              </button>
            </div>
          </div>

          {/* Full-height Essay Textarea */}
          <textarea
            data-testid="cd-essay-editor"
            value={essay}
            onChange={(e) => handleTextChange(e.target.value)}
            spellCheck={spellCheck}
            autoCorrect={spellCheck ? 'on' : 'off'}
            autoCapitalize="sentences"
            style={{ fontSize: `${fontSize}px`, lineHeight: 1.72 }}
            placeholder={
              'The diagram illustrates...\n\nOverall, ...\n\nAt the first stage, ...\n\nIn contrast, ...'
            }
            className="flex-1 w-full p-5 bg-white text-stone-900 placeholder:text-stone-300 resize-none focus:outline-none min-h-[380px]"
          />

          {grading && (
            <div className="px-4 pb-3">
              <LadybugLoadingBar
                percent={gradeProgress.percent}
                stageLabel={gradeProgress.label}
                elapsedSec={gradeProgress.elapsedSec}
                softTimeoutOpen={gradeProgress.softTimeoutPromptVisible}
                onContinueWaiting={gradeProgress.acknowledgeSoftTimeout}
                onRetryFresh={handleRetryGradeFresh}
                onStopAll={handleCancelGrade}
                onCancel={handleCancelGrade}
                cancelLabel="Hủy chấm bài"
                compact
                showHint={false}
                testId="grade-ladybug-loader"
              />
            </div>
          )}

          {gradeError && !grading && (
            <div
              role="alert"
              data-testid="grade-error-banner"
              className="mx-4 mb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs font-medium text-red-800 bg-red-50 border border-red-200 px-3 py-2 rounded-lg"
            >
              <span className="leading-snug flex-1">{gradeError}</span>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {wordCount >= 20 && (
                  <button
                    type="button"
                    onClick={() => void handleSubmitAndGrade(false)}
                    className="inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-md bg-white hover:bg-red-100 border border-red-300 text-red-900 text-xs font-bold shrink-0 whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Thử lại ngay</span>
                  </button>
                )}
                {gradeNeedsKeyAction && onOpenApiKeyModal && (
                  <button
                    type="button"
                    data-testid="grade-change-key-btn"
                    onClick={onOpenApiKeyModal}
                    className="inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-md bg-[#b83b1a] hover:bg-[#9b3014] text-white text-xs font-bold shrink-0 whitespace-nowrap"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Đổi / Thêm API Key</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Editor Footer: Submit button + Live Word Count */}
          <div className="px-4 py-3 bg-[#faf8f4] border-t border-[#e2ddd5] flex flex-wrap items-center justify-between gap-3">
            {!grading ? (
              <button
                type="button"
                data-testid="grade-submit-btn"
                onClick={() => void handleSubmitAndGrade(false)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#b83b1a] hover:bg-[#9b3014] text-white text-xs sm:text-sm font-bold shadow-xs transition-colors"
              >
                <Sparkles className="w-4 h-4" />
                <span>Nộp bài &amp; AI Chấm Band (4 tiêu chí)</span>
              </button>
            ) : (
              <span className="text-xs font-bold text-[#9e2a10]">
                Đang chấm 4 tiêu chí IELTS...
              </span>
            )}

            <div
              data-testid="cd-word-count"
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border font-mono text-xs sm:text-sm font-bold tabular-nums ${wordCountStyle}`}
            >
              <span>Words: {wordCount} / 150+</span>
            </div>
          </div>
        </section>
      </div>

      {/* TIER 2A — FULL 4-CRITERION IELTS BAND FEEDBACK */}
      {feedback && (
        <section
          ref={feedbackRef}
          aria-label="Kết quả chấm Band 4 tiêu chí IELTS"
          className="bg-[#f7faf8] border border-emerald-200 rounded-xl p-5 shadow-xs space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-emerald-200/80">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-emerald-800">
                Bảng điểm chuẩn 4 tiêu chí IELTS Writing Task 1
              </p>
              <p className="text-xs text-stone-600 mt-0.5">
                Phân tích Overview, dữ liệu chính, ngữ pháp và nâng cấp câu chuẩn Band 8.0+
              </p>
            </div>
            <div className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-center shadow-xs">
              <p className="text-[10px] uppercase tracking-wider opacity-85">Overall Band</p>
              <p className="text-2xl font-extrabold font-mono leading-tight">{feedback.overallBand}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {criteria.map((c) => (
              <div key={c.label} className="bg-white border border-emerald-100 rounded-lg p-3.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-stone-900">{c.label}</span>
                  <span className="text-xs font-extrabold font-mono text-[#b83b1a] bg-[#fdf1ed] px-2 py-0.5 rounded-md">
                    {c.data.score}
                  </span>
                </div>
                <p className="text-xs text-stone-600 leading-relaxed">{c.data.comment}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="bg-white border border-emerald-100 rounded-lg p-3.5">
              <p className="font-bold text-emerald-900 mb-1.5">Điểm mạnh</p>
              <ul className="list-disc pl-4 space-y-1 text-stone-700 leading-relaxed">
                {feedback.strengths.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
            <div className="bg-white border border-amber-200/80 rounded-lg p-3.5">
              <p className="font-bold text-amber-900 mb-1.5">Cần sửa để nâng Band (Câu gốc → Câu sửa)</p>
              <ul className="list-disc pl-4 space-y-1 text-stone-700 leading-relaxed">
                {feedback.actionableFixes.map((f, i) => (
                  <li key={i}>{f}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="bg-white border border-stone-200 rounded-lg p-4 space-y-1.5">
            <p className="text-xs font-bold text-stone-900">Bản sửa nâng cấp Band 8.0+</p>
            <p className="text-sm text-stone-800 whitespace-pre-line leading-relaxed">
              {feedback.improvedEssay}
            </p>
          </div>
        </section>
      )}

      {/* TIER 2B — COLLAPSIBLE OUTLINE & VOCAB REFERENCE (Hidden in strict exam mode) */}
      {!strictExamMode && (
        <section className="space-y-3" data-testid="cd-reference-section">
          <button
            type="button"
            onClick={() => setReferenceOpen((v) => !v)}
            aria-expanded={referenceOpen}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-[#e2ddd5] hover:bg-[#faf8f4] text-xs sm:text-sm font-bold text-stone-800 shadow-xs transition-colors"
          >
            <BookOpen className="w-4 h-4 text-[#b83b1a]" />
            <span>Xem Dàn ý &amp; Từ vựng tham khảo</span>
            {referenceOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {referenceOpen && (
            <StudyPanel
              topic={topic}
              currentStepIndex={currentStepIndex}
              examMode={false}
              onSelectStep={onSelectStep}
              layout="horizontal"
            />
          )}
        </section>
      )}
    </div>
  );
}
