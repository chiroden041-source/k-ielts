import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  PlusCircle,
  Search,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import {
  STRUCTURE_GROUPS,
  STRUCTURE_KEYWORDS,
  SUBJECT_DIVERSIFICATION_FACT,
  SUBJECT_DIVERSIFICATION_ROWS,
  TASK1_STRUCTURES,
} from '../data/task1StructuresData';
import {
  filterStructureItems,
  parseFormulaSegments,
  type StructureGroupId,
  type StructureItem,
} from '../utils/structureFilter';
import { speakEnglish } from '../utils/vocabFilter';

interface StructuresViewProps {
  mode?: 'full' | 'drawer';
  onInsertPhrase?: (phrase: string) => void;
  onNotify?: (msg: string) => void;
}

function getGroupAccent(group: StructureItem['group']): string {
  switch (group) {
    case 'openers':
      return 'border-l-[#b83b1a]';
    case 'comparisons':
      return 'border-l-sky-600';
    case 'sequencers':
      return 'border-l-emerald-600';
    case 'data':
      return 'border-l-amber-500';
    case 'passive_maps':
      return 'border-l-stone-700';
    case 'subjects':
      return 'border-l-orange-600';
    case 'future':
      return 'border-l-teal-600';
  }
}

function getBadgeClasses(tag?: string): string {
  if (!tag) return 'bg-stone-100 text-stone-600';
  if (tag.includes('8.5')) return 'bg-[#fdf1ed] text-[#9e2212] border border-[#efd2c9]';
  if (tag.includes('8.0')) return 'bg-amber-50 text-amber-900 border border-amber-200';
  if (tag === 'Maps' || tag === 'Process') return 'bg-emerald-50 text-emerald-800 border border-emerald-200';
  return 'bg-stone-100 text-stone-600 border border-stone-200';
}

function FormulaDisplay({ formula }: { formula: string }) {
  const segments = useMemo(
    () => parseFormulaSegments(formula, STRUCTURE_KEYWORDS),
    [formula],
  );
  return (
    <p className="text-[13px] leading-relaxed font-mono text-stone-800 bg-[#faf8f4] border border-[#e5ddd2] rounded-lg px-3 py-2.5">
      {segments.map((seg, i) => {
        if (seg.kind === 'slot') {
          return (
            <span
              key={i}
              className="inline-block px-1 py-px mx-px rounded bg-sky-50 border border-sky-200 text-sky-900 font-semibold text-[11.5px] font-sans"
            >
              {seg.text}
            </span>
          );
        }
        if (seg.kind === 'keyword') {
          return (
            <strong
              key={i}
              className="font-extrabold text-[#9e2212] bg-[#fdf1ed] px-1 py-px rounded"
            >
              {seg.text}
            </strong>
          );
        }
        return <span key={i}>{seg.text}</span>;
      })}
    </p>
  );
}

export function StructuresView({
  mode = 'full',
  onInsertPhrase,
  onNotify,
}: StructuresViewProps) {
  const [group, setGroup] = useState<StructureGroupId>('all');
  const [query, setQuery] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string>('');

  const filtered = useMemo(
    () => filterStructureItems(TASK1_STRUCTURES, group, query),
    [group, query],
  );

  const groupedSections = useMemo(() => {
    const map = new Map<string, StructureItem[]>();
    filtered.forEach((item) => {
      const list = map.get(item.subGroup) ?? [];
      list.push(item);
      map.set(item.subGroup, list);
    });
    return Array.from(map.entries());
  }, [filtered]);

  const handleCopy = async (id: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      onNotify?.(`Đã copy khung câu (${label}): "${text}"`);
      window.setTimeout(() => setCopiedId((curr) => (curr === id ? '' : curr)), 1400);
    } catch {
      onNotify?.('Không thể sao chép.');
    }
  };

  const isDrawer = mode === 'drawer';
  const showSubjectTable = (group === 'all' || group === 'subjects') && !query.trim();

  const subjectTableNode = (
    <section className="bg-white rounded-xl border border-[#efd2c9] overflow-hidden shadow-xs">
      <div className="px-4 py-3 bg-[#fff7ed] border-b border-[#efd2c9] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#b83b1a] shrink-0" />
          <div>
            <h2 className="text-xs sm:text-sm font-extrabold text-[#9e2212]">
              Bảng đối chiếu: 4 cách viết cùng 1 số liệu (Đa dạng hóa Chủ ngữ)
            </h2>
            <p className="text-[11px] text-stone-600 mt-0.5">
              Dữ kiện gốc: <strong>{SUBJECT_DIVERSIFICATION_FACT}</strong>
            </p>
          </div>
        </div>
      </div>

      {isDrawer ? (
        <div className="p-3 space-y-2.5">
          {SUBJECT_DIVERSIFICATION_ROWS.map((row) => {
            const isCopied = copiedId === row.id;
            return (
              <div
                key={row.id}
                className="rounded-lg border border-stone-200 bg-[#faf9f7] p-2.5 space-y-1.5"
              >
                <p className="text-[11px] font-extrabold text-[#9e2212]">{row.subjectType}</p>
                <p className="text-xs text-stone-800 italic">&ldquo;{row.example}&rdquo;</p>
                <div className="flex items-center justify-end gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => speakEnglish(row.example)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-stone-200 bg-white hover:bg-stone-100 text-[11px] font-semibold text-stone-700"
                  >
                    <Volume2 className="w-3 h-3" />
                    <span>Nghe</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopy(row.id, row.copyTemplate, row.subjectType)}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-semibold ${
                      isCopied
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                        : 'bg-white border-stone-200 text-stone-700 hover:bg-stone-100'
                    }`}
                  >
                    {isCopied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{isCopied ? 'Đã chép' : 'Copy'}</span>
                  </button>
                  {onInsertPhrase && (
                    <button
                      type="button"
                      onClick={() => onInsertPhrase(row.copyTemplate)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#b83b1a] hover:bg-[#982e12] text-white text-[11px] font-semibold"
                    >
                      <PlusCircle className="w-3 h-3" />
                      <span>Chèn</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="bg-[#faf8f4] border-b border-[#ebe4da] text-[11px] font-extrabold uppercase tracking-wider text-stone-600">
                <th className="py-2.5 px-4 w-[22%]">Kiểu chủ ngữ</th>
                <th className="py-2.5 px-4 w-[38%]">Ví dụ Band 8.0</th>
                <th className="py-2.5 px-4 w-[25%]">Ghi chú dùng</th>
                <th className="py-2.5 px-4 text-right w-[15%]">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 text-xs">
              {SUBJECT_DIVERSIFICATION_ROWS.map((row) => {
                const isCopied = copiedId === row.id;
                return (
                  <tr key={row.id} className="hover:bg-[#faf9f7] transition-colors">
                    <td className="py-3 px-4 font-extrabold text-stone-900 align-top">
                      {row.subjectType}
                      <p className="font-mono font-normal text-[11px] text-stone-500 mt-0.5">
                        {row.pattern}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-stone-800 italic leading-relaxed align-top">
                      &ldquo;{row.example}&rdquo;
                    </td>
                    <td className="py-3 px-4 text-stone-600 leading-relaxed align-top">
                      {row.highlightNote}
                    </td>
                    <td className="py-3 px-4 align-top">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          aria-label={`Nghe ví dụ ${row.subjectType}`}
                          onClick={() => speakEnglish(row.example)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-stone-200 bg-white hover:bg-stone-100 text-[11px] font-semibold text-stone-700"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Copy khung ${row.subjectType}`}
                          onClick={() => handleCopy(row.id, row.copyTemplate, row.subjectType)}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-semibold transition-colors whitespace-nowrap ${
                            isCopied
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                              : 'bg-white border-stone-200 text-stone-700 hover:bg-stone-100'
                          }`}
                        >
                          {isCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{isCopied ? 'Đã chép' : 'Copy'}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );

  return (
    <div
      className={
        isDrawer
          ? 'space-y-4'
          : 'flex-1 max-w-[1520px] w-full mx-auto px-3 sm:px-5 py-4 sm:py-6 space-y-5'
      }
    >
      {/* Header + Search + Group Filter */}
      <div
        className={
          isDrawer
            ? 'space-y-3'
            : 'bg-white rounded-xl border border-[#dcd4c7] p-4 sm:p-5 shadow-xs space-y-4'
        }
      >
        {!isDrawer && (
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#b83b1a]">
                IELTS Writing Task 1
              </p>
              <h1 className="text-xl sm:text-2xl font-extrabold text-stone-900">
                Cấu trúc Task 1 &amp; Khung câu ăn điểm
              </h1>
              <p className="text-xs text-stone-500 mt-0.5">
                7 nhóm công thức từ mở bài đến dự đoán tương lai · Copy khung có chỗ trống <span className="font-mono">[...]</span> để dán thẳng vào bài viết.
              </p>
            </div>
            <span className="text-xs font-mono font-bold text-stone-600 bg-[#faf8f4] border border-[#e5ddd2] px-2.5 py-1 rounded-md">
              {filtered.length} / {TASK1_STRUCTURES.length} công thức
            </span>
          </div>
        )}

        {/* Search Input */}
        <div className="relative">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm công thức (VD: once, while, demolished, projected, số liệu...)"
            aria-label="Tìm kiếm cấu trúc câu Task 1"
            className="w-full pl-9 pr-8 py-2 rounded-lg border border-stone-300 bg-[#faf9f7] text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#b83b1a]/25 focus:border-[#b83b1a]"
          />
          {query && (
            <button
              type="button"
              aria-label="Xóa từ khóa tìm kiếm"
              onClick={() => setQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-stone-400 hover:text-stone-700"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Group Filter Buttons */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {STRUCTURE_GROUPS.map((g) => {
            const active = group === g.id;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => setGroup(g.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#b83b1a] border-[#982e12] text-white'
                    : 'bg-[#faf8f4] border-[#e5ddd2] text-stone-700 hover:bg-stone-100'
                }`}
              >
                {isDrawer ? g.shortLabel : g.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Formula Cards Grouped by subGroup (with 4-Subject Table anchored neatly at Group 6) */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-xl border border-[#dcd4c7] p-8 text-center text-sm text-stone-500">
          Không tìm thấy cấu trúc khớp với &ldquo;{query}&rdquo;. Hãy thử từ khóa khác ngắn hơn.
        </div>
      ) : (
        <div className="space-y-4">
          {groupedSections.map(([subGroup, items]) => (
            <div key={subGroup} className="space-y-4">
              {showSubjectTable && items[0]?.group === 'subjects' && subjectTableNode}
              <section className="bg-white rounded-xl border border-[#dcd4c7] overflow-hidden shadow-xs">
              <div className="px-4 py-2.5 bg-[#faf8f4] border-b border-[#ebe4da] flex items-center justify-between gap-2">
                <h2 className="text-xs font-extrabold uppercase tracking-wide text-stone-800">
                  {subGroup}
                </h2>
                <span className="text-[11px] font-mono text-stone-500">{items.length}</span>
              </div>

              <div
                className={`p-3 grid gap-3 ${
                  isDrawer ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'
                }`}
              >
                {items.map((item) => {
                  const isCopied = copiedId === item.id;
                  return (
                    <article
                      key={item.id}
                      className={`rounded-lg border border-stone-200 border-l-4 ${getGroupAccent(item.group)} bg-white p-3.5 flex flex-col justify-between gap-2.5`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-extrabold text-stone-900 leading-snug">
                            {item.title}
                          </h3>
                          {item.bandTag && (
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded whitespace-nowrap shrink-0 ${getBadgeClasses(item.bandTag)}`}
                            >
                              {item.bandTag}
                            </span>
                          )}
                        </div>

                        <FormulaDisplay formula={item.formula} />

                        <p className="text-xs text-stone-700 leading-relaxed">
                          <span className="font-bold text-stone-900">Khi dùng:</span> {item.functionVi}
                        </p>

                        <p className="text-xs text-stone-600 italic leading-relaxed bg-stone-50 border border-stone-100 rounded-md px-2.5 py-2">
                          <span className="not-italic font-bold text-[#9e2212] mr-1">VD Band 8.0:</span>
                          &ldquo;{item.example}&rdquo;
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-1.5 pt-2 border-t border-stone-100">
                        <button
                          type="button"
                          onClick={() => speakEnglish(item.example)}
                          title={`Nghe ví dụ: ${item.example}`}
                          aria-label={`Nghe ví dụ ${item.title}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-stone-200 bg-stone-50 hover:bg-stone-100 text-[11px] font-semibold text-stone-700"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>Nghe ví dụ</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopy(item.id, item.templateCopy, item.title)}
                          title={`Sao chép khung câu: ${item.templateCopy}`}
                          aria-label={`Copy khung câu ${item.title}`}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border text-[11px] font-semibold transition-colors ${
                            isCopied
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                              : 'bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100'
                          }`}
                        >
                          {isCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{isCopied ? 'Đã chép' : 'Copy khung câu'}</span>
                        </button>
                        {onInsertPhrase && (
                          <button
                            type="button"
                            onClick={() => onInsertPhrase(item.templateCopy)}
                            title={`Chèn khung "${item.templateCopy}" vào ô viết bài`}
                            aria-label={`Chèn khung ${item.title} vào bài viết`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#b83b1a] hover:bg-[#982e12] text-white text-[11px] font-semibold"
                          >
                            <PlusCircle className="w-3.5 h-3.5" />
                            <span>Chèn</span>
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
              </section>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
