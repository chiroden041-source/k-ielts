import { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  EyeOff,
  Flame,
  FlaskConical,
  Volume2,
} from 'lucide-react';
import type { StepSpec, TopicSpec } from '../types/topic';
import {
  CHANGE_TYPE_META,
  getOverviewHints,
  getOverviewSample,
  getSynonymVariants,
  inferStepChangeType,
  isChartMode,
  parseHighlightedSample,
} from '../utils/topicHelpers';

interface StudyPanelProps {
  topic: TopicSpec | null;
  currentStepIndex: number;
  examMode: boolean;
  onSelectStep: (idx: number) => void;
  /** 'vertical' for Study Mode right sidebar; 'horizontal' for Tier 2 grid in Writing Mode */
  layout?: 'vertical' | 'horizontal';
}

function speakEnglish(text: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'en-GB';
    utter.rate = 0.94;
    window.speechSynthesis.speak(utter);
  } catch {
    // Ignore if speech synthesis is unavailable
  }
}

function renderHintLine(line: string) {
  const colonIdx = line.indexOf(':');
  if (colonIdx > 0 && colonIdx <= 28) {
    const label = line.slice(0, colonIdx + 1);
    const rest = line.slice(colonIdx + 1).trim();
    const parts = rest.split(/(\s*\|\s*[^:|]{2,26}:)/g);
    return (
      <span>
        <strong className="text-stone-900 font-bold">{label}</strong>{' '}
        {parts.map((seg, i) =>
          seg.trim().startsWith('|') && seg.trim().endsWith(':') ? (
            <strong key={i} className="text-stone-900 font-bold">
              {seg}
            </strong>
          ) : (
            <span key={i}>{seg}</span>
          ),
        )}
      </span>
    );
  }
  return <span>{line}</span>;
}

export function StudyPanel({
  topic,
  currentStepIndex,
  examMode,
  onSelectStep,
  layout = 'vertical',
}: StudyPanelProps) {
  const [outlineOpen, setOutlineOpen] = useState(layout === 'horizontal');
  const [showOverviewSample, setShowOverviewSample] = useState(false);
  const [showSample, setShowSample] = useState(false);
  const [swapIndexMap, setSwapIndexMap] = useState<Record<string, number>>({});
  const [copiedBadge, setCopiedBadge] = useState<string>('');

  const handleCopyInputBadge = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedBadge(key);
      window.setTimeout(() => setCopiedBadge((c) => (c === key ? '' : c)), 1400);
    } catch {
      // ignore clipboard errors
    }
  };

  if (!topic || topic.steps.length === 0) {
    return null;
  }

  const step: StepSpec = topic.steps[currentStepIndex] ?? topic.steps[0];
  const stepKey = `${topic.id}:${step.id}`;
  const overviewHints = getOverviewHints(topic);
  const overviewSample = getOverviewSample(topic);
  const sampleTokens = parseHighlightedSample(step.sampleHtml);
  const changeMeta = topic.mode === 'map' ? CHANGE_TYPE_META[inferStepChangeType(step)] : null;

  const getActiveText = (tokenIdx: number, raw: string, kind: 'verb' | 'conn') => {
    const variants = getSynonymVariants(raw, kind, step);
    const chosen = swapIndexMap[`${stepKey}:${tokenIdx}`] ?? 0;
    return {
      text: variants[chosen % variants.length],
      variants,
      idx: chosen % variants.length,
    };
  };

  const renderedSamplePlain = sampleTokens
    .map((tok, i) => (tok.kind === 'text' ? tok.text : getActiveText(i, tok.text, tok.kind).text))
    .join(' ');

  const isHorizontal = layout === 'horizontal';

  const outlineCard = (
    <section className="bg-white rounded-xl border border-[#e2ddd5] p-4 shadow-xs flex flex-col">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-stone-500">Đề bài &amp; Dàn ý</p>
          {!isHorizontal && (
            <p className="text-sm font-bold text-stone-900 mt-1 leading-snug">{topic.prompt}</p>
          )}
          {isHorizontal && (
            <p className="text-xs font-semibold text-emerald-800 mt-1">{topic.grammarTag}</p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setOutlineOpen((v) => !v)}
          aria-expanded={outlineOpen}
          className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-[#b83b1a] hover:bg-[#fdf1ed] px-2.5 py-1.5 rounded-lg border border-[#efd2c9] transition-colors whitespace-nowrap"
        >
          <span>Dàn ý</span>
          {outlineOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {!isHorizontal && (
        <p className="mt-2.5 text-xs font-medium text-emerald-800">{topic.grammarTag}</p>
      )}

      {(outlineOpen || isHorizontal) && (
        <div className="mt-3 pt-3 border-t border-stone-200 space-y-3 text-xs text-stone-700 leading-relaxed">
          <div className="space-y-2">
            <p className="font-bold text-stone-900">Gợi ý viết Overview</p>
            <ul className="space-y-1.5 bg-[#faf8f4] border border-[#e8e1d5] rounded-lg p-2.5 text-stone-700">
              {overviewHints.map((hint, i) => (
                <li key={i} className="leading-snug flex items-start gap-1.5">
                  <span className="text-[#b83b1a] font-bold shrink-0">•</span>
                  <span>{renderHintLine(hint)}</span>
                </li>
              ))}
            </ul>

            {!examMode && overviewSample && (
              <button
                type="button"
                onClick={() => setShowOverviewSample((v) => !v)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-800 text-[11.5px] font-semibold transition-colors"
              >
                {showOverviewSample ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{showOverviewSample ? 'Ẩn câu Overview mẫu' : 'Hiện câu Overview mẫu'}</span>
              </button>
            )}

            {showOverviewSample && !examMode && overviewSample && (
              <div className="bg-[#fcf5f2] border border-[#efd2c9] rounded-lg p-2.5 text-stone-900 leading-relaxed">
                <p className="text-[11px] font-bold text-[#9e2212] mb-1">Câu Overview mẫu Band 8.0</p>
                <p>{overviewSample}</p>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-stone-100">
            <div>
              <p className="font-bold text-stone-900">Body 1</p>
              <p className="text-stone-600 mt-0.5">{topic.body1}</p>
            </div>
            <div>
              <p className="font-bold text-stone-900">Body 2</p>
              <p className="text-stone-600 mt-0.5">{topic.body2}</p>
            </div>
          </div>
        </div>
      )}
    </section>
  );

  const activeStepCard = (
    <section className="bg-white rounded-xl border border-[#e2ddd5] p-4 shadow-xs space-y-3.5 flex flex-col">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[#b83b1a] font-mono tabular-nums flex flex-wrap items-center gap-1.5">
            <span>
              {isChartMode(topic.mode) ? 'Điểm nổi bật' : 'Giai đoạn'} {currentStepIndex + 1} / {topic.steps.length}
            </span>
            {step.highlight?.badge ? (
              <span className="font-sans text-stone-500 font-medium">· {step.highlight.badge}</span>
            ) : null}
            {changeMeta ? (
              <span className="inline-flex items-center gap-1 font-sans text-[11px] font-semibold px-2 py-0.5 rounded-full bg-stone-100 text-stone-700">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: changeMeta.color }}
                />
                {changeMeta.labelVi}
              </span>
            ) : null}
          </p>
          <h2 className="text-lg sm:text-xl font-extrabold text-stone-900 leading-tight mt-0.5">
            {step.label}
          </h2>
          {step.diffSummary && (
            <p className="mt-1.5 inline-flex items-center px-2 py-0.5 rounded-md bg-[#fdf1ed] border border-[#efd2c9] text-[11.5px] font-semibold text-[#9e2212]">
              {step.diffSummary}
            </p>
          )}
          <p className="text-sm text-stone-600 mt-1 leading-snug">{step.vi}</p>
        </div>
        <button
          type="button"
          onClick={() => speakEnglish(step.label)}
          aria-label={`Nghe phát âm ${step.label}`}
          title="Nghe phát âm"
          className="shrink-0 p-2 rounded-lg bg-stone-100 hover:bg-[#fdf1ed] text-stone-700 hover:text-[#b83b1a] transition-colors"
        >
          <Volume2 className="w-4 h-4" />
        </button>
      </div>

      {/* Inputs (Add-ins) & Operating Conditions copyable badges */}
      {((step.inputs && step.inputs.length > 0) || (step.conditions && step.conditions.length > 0)) && (
        <div className="rounded-lg bg-[#faf8f4] border border-[#e5ddd2] p-3 space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wide text-stone-600 flex items-center gap-1.5">
            <FlaskConical className="w-3.5 h-3.5 text-[#b83b1a]" />
            <span>Nguyên liệu &amp; Thông số cần đưa vào bài</span>
          </p>
          <div className="flex flex-wrap gap-1.5">
            {step.inputs?.map((inp, i) => {
              const text = inp.amount ? `${inp.amount} ${inp.name}` : inp.name;
              const key = `in-${stepKey}-${i}`;
              const copied = copiedBadge === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleCopyInputBadge(text, key)}
                  title={`Bấm để copy "${text}"`}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11.5px] font-semibold transition-colors ${
                    copied
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                      : 'bg-white border-stone-300 text-stone-800 hover:border-[#b83b1a] hover:bg-orange-50'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full border border-stone-300 shrink-0"
                    style={{ backgroundColor: inp.color }}
                  />
                  <span>{text}</span>
                  {copied ? (
                    <Check className="w-3 h-3 text-emerald-600 shrink-0" />
                  ) : (
                    <Copy className="w-3 h-3 text-stone-400 shrink-0" />
                  )}
                </button>
              );
            })}
            {step.conditions?.map((cond, i) => {
              const key = `cond-${stepKey}-${i}`;
              const copied = copiedBadge === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleCopyInputBadge(cond, key)}
                  title={`Bấm để copy "${cond}"`}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11.5px] font-semibold transition-colors ${
                    copied
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                      : 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                  }`}
                >
                  <Flame className="w-3 h-3 text-amber-600 shrink-0" />
                  <span>{cond}</span>
                  {copied ? (
                    <Check className="w-3 h-3 text-emerald-600 shrink-0" />
                  ) : (
                    <Copy className="w-3 h-3 text-amber-500 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Vocab sections separated cleanly by whitespace and hairlines */}
      <div className="space-y-3 pt-3 border-t border-stone-200 text-xs">
        <div>
          <p className="font-semibold text-stone-500 mb-1">Động từ và cấu trúc cốt lõi</p>
          <p className="text-stone-900 font-medium leading-relaxed">
            {step.verbs.join('  ·  ')}
          </p>
        </div>
        <div>
          <p className="font-semibold text-stone-500 mb-1">Từ đồng nghĩa và paraphrase</p>
          <ul className="space-y-0.5 text-stone-800 leading-relaxed">
            {step.synonyms.map((syn) => (
              <li key={syn}>{syn}</li>
            ))}
          </ul>
        </div>
        <div>
          <p className="font-semibold text-stone-500 mb-1">Cụm từ ăn điểm (Collocations)</p>
          <p className="text-stone-800 leading-relaxed">{step.chunks.join('  ·  ')}</p>
        </div>
        {step.grammarTip && (
          <p className="text-stone-600 italic pt-2 border-t border-stone-100 leading-relaxed">
            {step.grammarTip}
          </p>
        )}
      </div>

      {/* Band 8.0 Sample Toggle (only when not in strict exam mode) */}
      {!examMode && (
        <div className="pt-2 border-t border-stone-200 space-y-2.5">
          <button
            type="button"
            onClick={() => setShowSample((v) => !v)}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-semibold transition-colors whitespace-nowrap"
          >
            {showSample ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{showSample ? 'Ẩn câu mẫu Band 8.0' : 'Hiện câu mẫu Band 8.0'}</span>
          </button>

          {showSample && (
            <div className="bg-[#fcf5f2] border border-[#efd2c9] rounded-lg p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#9e2212]">Câu mẫu Band 8.0</span>
                <button
                  type="button"
                  onClick={() => speakEnglish(renderedSamplePlain)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#b83b1a] hover:underline"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Nghe câu</span>
                </button>
              </div>
              <p className="text-sm text-stone-900 leading-relaxed">
                {sampleTokens.map((tok, i) => {
                  const spacer = i < sampleTokens.length - 1 ? ' ' : '';
                  if (tok.kind === 'verb' || tok.kind === 'conn') {
                    const info = getActiveText(i, tok.text, tok.kind);
                    return (
                      <span key={i}>
                        <button
                          type="button"
                          onClick={() => {
                            setSwapIndexMap((prev) => ({
                              ...prev,
                              [`${stepKey}:${i}`]: (info.idx + 1) % info.variants.length,
                            }));
                          }}
                          title={`Bấm để đổi từ đồng nghĩa (${info.idx + 1}/${info.variants.length}): ${info.variants.join(' / ')}`}
                          className={`${tok.kind === 'verb' ? 'verb-hl' : 'conn-hl'} swap-hl inline text-left`}
                        >
                          {info.text}
                          {info.variants.length > 1 && (
                            <sup className="ml-0.5 text-[9px] opacity-70 font-mono font-normal">
                              {info.idx + 1}/{info.variants.length}
                            </sup>
                          )}
                        </button>
                        {spacer}
                      </span>
                    );
                  }
                  return (
                    <span key={i}>
                      {tok.text}
                      {spacer}
                    </span>
                  );
                })}
              </p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-stone-600 pt-1">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#fde4df] inline-block" />
                  động từ (bấm đổi)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#dff0fa] inline-block" />
                  từ nối (bấm đổi)
                </span>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );

  const stepsListCard = (
    <section className="bg-white rounded-xl border border-[#e2ddd5] p-4 shadow-xs flex flex-col">
      <p className="text-xs font-bold text-stone-500 mb-2">
        {topic.mode === 'map' ? 'Các khu vực trọng tâm' : 'Các giai đoạn / Điểm nổi bật'}
      </p>
      <div className={`space-y-1 overflow-y-auto pr-1 ${isHorizontal ? 'max-h-[260px]' : 'max-h-[220px]'}`}>
        {topic.steps.map((s, idx) => {
          const active = idx === currentStepIndex;
          const dotColor = topic.mode === 'map' ? CHANGE_TYPE_META[inferStepChangeType(s)].color : null;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => onSelectStep(idx)}
              className={`w-full text-left flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs transition-colors ${
                active
                  ? 'bg-[#fdf1ed] text-[#9e2212] font-bold'
                  : 'text-stone-700 hover:bg-stone-100 font-medium'
              }`}
            >
              <span className="truncate flex items-center gap-1.5">
                {dotColor && (
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: dotColor }}
                  />
                )}
                <span className="font-mono tabular-nums">{idx + 1}.</span>
                <span className="truncate">{s.label}</span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );

  if (isHorizontal) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-stretch">
        {outlineCard}
        {activeStepCard}
        {stepsListCard}
      </div>
    );
  }

  return (
    <aside className="lg:col-span-4 flex flex-col gap-4 lg:max-h-[760px] lg:overflow-y-auto lg:pr-1">
      {outlineCard}
      {activeStepCard}
      {stepsListCard}
    </aside>
  );
}
