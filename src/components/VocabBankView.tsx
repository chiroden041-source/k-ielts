import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  PlusCircle,
  Search,
  Volume2,
  X,
} from 'lucide-react';
import { VOCAB_BANK_ITEMS, VOCAB_GROUPS } from '../data/task1HandbookData';
import {
  filterVocabItems,
  speakEnglish,
  type VocabGroupId,
  type VocabItem,
} from '../utils/vocabFilter';

interface VocabBankViewProps {
  mode?: 'full' | 'drawer';
  onInsertPhrase?: (phrase: string) => void;
  onNotify?: (msg: string) => void;
}

function getToneClasses(tone?: VocabItem['tone']): string {
  switch (tone) {
    case 'up':
      return 'border-l-emerald-500';
    case 'down':
      return 'border-l-red-500';
    case 'wave':
      return 'border-l-amber-500';
    case 'flat':
      return 'border-l-sky-500';
    case 'peak':
      return 'border-l-[#b83b1a]';
    case 'strong':
      return 'border-l-red-600';
    case 'moderate':
      return 'border-l-amber-500';
    case 'mild':
      return 'border-l-emerald-500';
    default:
      return 'border-l-stone-300';
  }
}

export function VocabBankView({
  mode = 'full',
  onInsertPhrase,
  onNotify,
}: VocabBankViewProps) {
  const [group, setGroup] = useState<VocabGroupId>('all');
  const [query, setQuery] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string>('');

  const filtered = useMemo(
    () => filterVocabItems(VOCAB_BANK_ITEMS, group, query),
    [group, query],
  );

  // Group filtered items preserving logical order
  const groupedSections = useMemo(() => {
    const map = new Map<string, VocabItem[]>();
    filtered.forEach((item) => {
      const list = map.get(item.subGroup) ?? [];
      list.push(item);
      map.set(item.subGroup, list);
    });
    return Array.from(map.entries());
  }, [filtered]);

  const handleCopy = async (item: VocabItem) => {
    try {
      await navigator.clipboard.writeText(item.copyText);
      setCopiedId(item.id);
      onNotify?.(`Đã copy: "${item.copyText}"`);
      window.setTimeout(() => setCopiedId((c) => (c === item.id ? '' : c)), 1400);
    } catch {
      onNotify?.('Không thể sao chép.');
    }
  };

  const isDrawer = mode === 'drawer';

  return (
    <div className={isDrawer ? 'space-y-4' : 'flex-1 max-w-[1520px] w-full mx-auto px-3 sm:px-5 py-4 sm:py-6 space-y-5'}>
      {/* Header & Search Controls */}
      <div className={isDrawer ? 'space-y-3' : 'bg-white rounded-xl border border-[#dcd4c7] p-4 sm:p-5 shadow-xs space-y-4'}>
        {!isDrawer && (
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#b83b1a]">
                IELTS Writing Task 1
              </p>
              <h1 className="text-xl sm:text-2xl font-extrabold text-stone-900">
                Kho Từ Vựng &amp; Cụm Từ Ăn Điểm
              </h1>
              <p className="text-xs text-stone-500 mt-0.5">
                6 nhóm từ chuẩn Band 8.0 · Có phát âm mẫu, ví dụ thực tế và copy 1 chạm.
              </p>
            </div>
            <span className="text-xs font-mono font-bold text-stone-600 bg-[#faf8f4] border border-[#e5ddd2] px-2.5 py-1 rounded-md">
              {filtered.length} / {VOCAB_BANK_ITEMS.length} mục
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
            placeholder="Tìm từ tiếng Anh hoặc nghĩa tiếng Việt (VD: tăng vọt, adjacent, phân số...)"
            aria-label="Tìm kiếm trong kho từ vựng"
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

        {/* Filter Buttons */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {VOCAB_GROUPS.map((g) => {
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

      {/* Special Formula Box for Trends */}
      {(group === 'all' || group === 'trends') && !query && (
        <div className={`rounded-xl border border-[#efd2c9] bg-[#fff7ed] p-4 ${isDrawer ? 'space-y-2' : 'grid grid-cols-1 md:grid-cols-2 gap-3 items-center'}`}>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#9e2212]">
              2 Công thức biến đổi câu ăn điểm (Paraphrase Trend)
            </p>
            <p className="text-xs text-stone-700 mt-1">
              Luân phiên cả hai cấu trúc trong Body để tăng điểm <strong>Grammar Range (GRA)</strong>.
            </p>
          </div>
          <div className="space-y-1.5 text-xs">
            <div className="bg-white border border-[#efd2c9] rounded-lg px-3 py-2 font-mono font-semibold text-stone-900">
              <span className="text-[#b83b1a]">1.</span> S + V + Adv{' '}
              <span className="text-stone-400 font-sans font-normal">— Sales rose sharply.</span>
            </div>
            <div className="bg-white border border-[#efd2c9] rounded-lg px-3 py-2 font-mono font-semibold text-stone-900">
              <span className="text-[#b83b1a]">2.</span> S + witnessed / experienced / saw + a/an + Adj + N
            </div>
          </div>
        </div>
      )}

      {/* Intensity Color Legend Cards (Group 2) */}
      {(group === 'all' || group === 'intensity') && !query && !isDrawer && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl border border-red-200 bg-red-50/70 p-3.5">
            <p className="text-xs font-extrabold text-red-900">Mạnh / Nhanh (Strong)</p>
            <p className="text-xs text-red-800 mt-1">dramatically · sharply · steeply · considerably · rapidly</p>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
            <p className="text-xs font-extrabold text-amber-900">Vừa / Đều (Moderate)</p>
            <p className="text-xs text-amber-800 mt-1">moderately · steadily · consistently</p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
            <p className="text-xs font-extrabold text-emerald-900">Nhẹ / Chậm (Mild)</p>
            <p className="text-xs text-emerald-800 mt-1">slightly · marginally · minimally · gradually</p>
          </div>
        </div>
      )}

      {/* Empty Search Result */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-xl border border-[#dcd4c7] p-8 text-center text-sm text-stone-500">
          Không tìm thấy từ vựng khớp với &ldquo;{query}&rdquo;. Hãy thử từ khóa khác ngắn gọn hơn.
        </div>
      ) : (
        <div className="space-y-4">
          {groupedSections.map(([subGroup, items]) => (
            <section
              key={subGroup}
              className="bg-white rounded-xl border border-[#dcd4c7] overflow-hidden shadow-xs"
            >
              <div className="px-4 py-2.5 bg-[#faf8f4] border-b border-[#ebe4da] flex items-center justify-between gap-2">
                <h2 className="text-xs font-extrabold uppercase tracking-wide text-stone-800">
                  {subGroup}
                </h2>
                <span className="text-[11px] font-mono text-stone-500">{items.length}</span>
              </div>

              <div className={`p-3 grid gap-2.5 ${isDrawer ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3'}`}>
                {items.map((item) => {
                  const isCopied = copiedId === item.id;
                  return (
                    <article
                      key={item.id}
                      className={`rounded-lg border border-stone-200 border-l-4 ${getToneClasses(item.tone)} bg-white p-3 flex flex-col justify-between gap-2`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-extrabold text-stone-900 leading-snug">
                            {item.term}
                          </h3>
                          {item.pos && (
                            <span className="text-[10px] font-mono font-bold text-stone-500 bg-stone-100 px-1.5 py-0.5 rounded shrink-0">
                              {item.pos}
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-medium text-[#9e2212]">{item.vi}</p>
                        <p className="text-xs text-stone-600 italic leading-relaxed">
                          &ldquo;{item.example}&rdquo;
                        </p>
                      </div>

                      <div className="flex items-center justify-end gap-1.5 pt-1.5 border-t border-stone-100">
                        <button
                          type="button"
                          onClick={() => speakEnglish(item.copyText)}
                          title={`Nghe phát âm: ${item.copyText}`}
                          aria-label={`Nghe phát âm ${item.term}`}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-stone-200 bg-stone-50 hover:bg-stone-100 text-[11px] font-semibold text-stone-700"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>Nghe</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopy(item)}
                          title={`Sao chép: ${item.copyText}`}
                          aria-label={`Copy ${item.term}`}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-semibold transition-colors ${
                            isCopied
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                              : 'bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100'
                          }`}
                        >
                          {isCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{isCopied ? 'Đã chép' : 'Copy'}</span>
                        </button>
                        {onInsertPhrase && (
                          <button
                            type="button"
                            onClick={() => onInsertPhrase(item.copyText)}
                            title={`Chèn "${item.copyText}" vào ô viết bài`}
                            aria-label={`Chèn ${item.term} vào bài viết`}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#b83b1a] hover:bg-[#982e12] text-white text-[11px] font-semibold"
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
          ))}
        </div>
      )}
    </div>
  );
}
