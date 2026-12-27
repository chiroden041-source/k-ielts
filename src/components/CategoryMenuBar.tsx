import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BarChart3,
  Check,
  ChevronDown,
  Cog,
  Compass,
  Factory,
  GitCompareArrows,
  Leaf,
  Map as MapIcon,
  PieChart,
  Plus,
  Table2,
  TrendingUp,
  X,
} from 'lucide-react';
import type { ProcessSubType, TopicCategory, TopicSpec } from '../types/topic';
import { normalizeTopicCategory } from '../utils/topicHelpers';

interface CategoryMenuBarProps {
  topics: TopicSpec[];
  activeTopic: TopicSpec | null;
  onSelectTopic: (topicId: string) => void;
  onDeleteCustomTopic: (topicId: string) => void;
  onOpenCreatorForCategory: (categoryLabel: string) => void;
}

interface CategoryMeta {
  id: TopicCategory;
  label: string;
  Icon: typeof Cog;
}

const CATEGORIES: CategoryMeta[] = [
  { id: 'process', label: 'Process', Icon: Cog },
  { id: 'maps', label: 'Maps', Icon: MapIcon },
  { id: 'line_chart', label: 'Line Graph', Icon: TrendingUp },
  { id: 'bar_chart', label: 'Bar Chart', Icon: BarChart3 },
  { id: 'pie_chart', label: 'Pie Chart', Icon: PieChart },
  { id: 'table', label: 'Table', Icon: Table2 },
  { id: 'mixed_chart', label: 'Mixed', Icon: GitCompareArrows },
];

const PROCESS_GROUPS: Array<{
  id: ProcessSubType;
  label: string;
  Icon: typeof Factory;
}> = [
  { id: 'manufacturing', label: 'Sản xuất & Nhân tạo', Icon: Factory },
  { id: 'natural', label: 'Tự nhiên & Vòng đời', Icon: Leaf },
  { id: 'diagram_evolution', label: 'Cấu tạo, Nguyên lý & Tiến hóa', Icon: Compass },
];

interface AnchorRect {
  top: number;
  left: number;
  width: number;
}

export function CategoryMenuBar({
  topics,
  activeTopic,
  onSelectTopic,
  onDeleteCustomTopic,
  onOpenCreatorForCategory,
}: CategoryMenuBarProps) {
  const [openCategory, setOpenCategory] = useState<TopicCategory | null>(null);
  const [anchor, setAnchor] = useState<AnchorRect | null>(null);
  const buttonRefs = useRef<Partial<Record<TopicCategory, HTMLButtonElement | null>>>({});
  const menuRef = useRef<HTMLDivElement | null>(null);

  const groupedByCategory = useMemo(() => {
    const map: Record<TopicCategory, TopicSpec[]> = {
      process: [],
      maps: [],
      line_chart: [],
      bar_chart: [],
      pie_chart: [],
      table: [],
      mixed_chart: [],
    };
    for (const topic of topics) {
      const { category } = normalizeTopicCategory(topic);
      map[category].push(topic);
    }
    return map;
  }, [topics]);

  const activeCategoryInfo = useMemo(
    () => (activeTopic ? normalizeTopicCategory(activeTopic) : null),
    [activeTopic],
  );
  const activeCategoryLabel = activeCategoryInfo
    ? CATEGORIES.find((c) => c.id === activeCategoryInfo.category)?.label ?? 'Process'
    : '';

  const computeAnchor = (cat: TopicCategory) => {
    const el = buttonRefs.current[cat];
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const desiredWidth = cat === 'process' ? 320 : 268;
    const maxLeft = Math.max(12, window.innerWidth - desiredWidth - 12);
    setAnchor({
      top: rect.bottom + 6,
      left: Math.min(Math.max(12, rect.left), maxLeft),
      width: Math.min(desiredWidth, window.innerWidth - 24),
    });
  };

  const handleToggle = (cat: TopicCategory) => {
    if (openCategory === cat) {
      setOpenCategory(null);
      return;
    }
    computeAnchor(cat);
    setOpenCategory(cat);
  };

  useEffect(() => {
    if (!openCategory) return;

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (menuRef.current?.contains(target)) return;
      const activeBtn = buttonRefs.current[openCategory];
      if (activeBtn?.contains(target)) return;
      // Check if user tapped another category button (that button's onClick handles switch)
      for (const btn of Object.values(buttonRefs.current)) {
        if (btn?.contains(target)) return;
      }
      setOpenCategory(null);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenCategory(null);
    };

    const handleReposition = () => computeAnchor(openCategory);

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [openCategory]);

  const openMeta = CATEGORIES.find((c) => c.id === openCategory) ?? null;
  const openTopics = openCategory ? groupedByCategory[openCategory] : [];

  const renderTopicRow = (topic: TopicSpec) => {
    const isActive = activeTopic?.id === topic.id;
    return (
      <div
        key={topic.id}
        className={`flex items-center justify-between gap-1 rounded-lg px-2 py-1.5 transition-colors ${
          isActive ? 'bg-[#fdf1ed] text-[#9e2212]' : 'text-stone-800 hover:bg-stone-100'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            onSelectTopic(topic.id);
            setOpenCategory(null);
          }}
          className="flex-1 min-w-0 flex items-center gap-2 text-left py-0.5 text-xs sm:text-[13px] font-semibold"
        >
          <span className="w-4 h-4 shrink-0 inline-flex items-center justify-center">
            {isActive && <Check className="w-3.5 h-3.5 text-[#b83b1a]" />}
          </span>
          <span className="truncate">{topic.title}</span>
        </button>
        {topic.isCustom && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDeleteCustomTopic(topic.id);
            }}
            aria-label={`Xóa bài ${topic.title}`}
            title="Xóa bài tự tạo"
            className="shrink-0 p-1 rounded-md text-stone-400 hover:text-red-700 hover:bg-red-50 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="bg-white border-b border-[#e2ddd5] relative z-40">
      <div className="max-w-[1520px] mx-auto px-4 sm:px-6 py-2 flex flex-col gap-1.5 md:flex-row md:items-center md:justify-between md:gap-4">
        <div
          role="menubar"
          aria-label="Danh mục dạng đề IELTS Task 1"
          className="flex flex-wrap items-center gap-1.5"
        >
          {CATEGORIES.map(({ id, label, Icon }) => {
            const count = groupedByCategory[id].length;
            const isActiveCategory = activeCategoryInfo?.category === id;
            const isOpen = openCategory === id;
            const isEmpty = count === 0;

            return (
              <button
                key={id}
                ref={(el) => {
                  buttonRefs.current[id] = el;
                }}
                type="button"
                role="menuitem"
                aria-expanded={isOpen}
                aria-haspopup="menu"
                onClick={() => handleToggle(id)}
                className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap touch-manipulation ${
                  isActiveCategory
                    ? 'bg-[#1e1b18] text-white shadow-xs'
                    : isOpen
                      ? 'bg-[#fdf1ed] text-[#9e2212] ring-1 ring-[#efd2c9]'
                      : isEmpty
                        ? 'text-stone-400 hover:text-stone-700 hover:bg-stone-100'
                        : 'text-stone-700 hover:bg-stone-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{label}</span>
                <span
                  className={`font-mono tabular-nums text-[11px] ${
                    isActiveCategory ? 'text-stone-300' : isEmpty ? 'text-stone-400' : 'text-stone-500'
                  }`}
                >
                  ({count})
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`}
                />
              </button>
            );
          })}
        </div>

        {/* Active topic breadcrumb so user always sees which prompt is currently open */}
        <div className="flex items-center gap-1.5 text-xs min-w-0 md:justify-end">
          <span className="text-stone-400 shrink-0">Đang mở:</span>
          {activeTopic ? (
            <span className="font-bold text-[#9e2212] truncate">
              {activeCategoryLabel} · {activeTopic.title}
            </span>
          ) : (
            <span className="font-semibold text-stone-500 italic">Chưa có đề nào</span>
          )}
        </div>
      </div>

      {/* Portal Dropdown Menu — never clipped by overflow containers, always above 3D scene & labels */}
      {openCategory &&
        anchor &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={`Danh sách đề ${openMeta?.label ?? ''}`}
            style={{
              position: 'fixed',
              top: `${anchor.top}px`,
              left: `${anchor.left}px`,
              width: `${anchor.width}px`,
            }}
            className="z-[120] bg-white border border-[#d8d0c4] rounded-xl shadow-xl p-2 max-h-[380px] overflow-y-auto"
          >
            {openCategory === 'process' ? (
              <div className="space-y-2.5">
                {PROCESS_GROUPS.map((group) => {
                  const items = openTopics.filter(
                    (t) => normalizeTopicCategory(t).processSubType === group.id,
                  );
                  const GroupIcon = group.Icon;
                  return (
                    <div key={group.id}>
                      <div className="flex items-center gap-1.5 px-2 py-1 text-[10.5px] font-bold uppercase tracking-wider text-stone-500">
                        <GroupIcon className="w-3.5 h-3.5 text-[#b83b1a]" />
                        <span>{group.label}</span>
                        <span className="font-mono text-stone-400">({items.length})</span>
                      </div>
                      {items.length > 0 ? (
                        <div className="space-y-0.5 mt-0.5">{items.map(renderTopicRow)}</div>
                      ) : (
                        <p className="px-2 py-1 text-[11px] text-stone-400 italic">Chưa có bài mẫu</p>
                      )}
                    </div>
                  );
                })}
                <div className="pt-2 border-t border-stone-100">
                  <button
                    type="button"
                    onClick={() => {
                      setOpenCategory(null);
                      onOpenCreatorForCategory('Process');
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-semibold text-[#b83b1a] bg-[#fdf1ed] hover:bg-[#fae2da] transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Nhập đề Process mới</span>
                  </button>
                </div>
              </div>
            ) : openTopics.length > 0 ? (
              <div className="space-y-0.5">
                {openTopics.map(renderTopicRow)}
                <div className="pt-2 mt-1 border-t border-stone-100">
                  <button
                    type="button"
                    onClick={() => {
                      const label = openMeta?.label ?? 'Task 1';
                      setOpenCategory(null);
                      onOpenCreatorForCategory(label);
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-semibold text-[#b83b1a] hover:bg-[#fdf1ed] transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Nhập đề {openMeta?.label} mới</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-2 text-center space-y-2.5">
                <p className="text-xs text-stone-500">
                  Chưa có đề <strong>{openMeta?.label}</strong> nào trong thư viện.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    const label = openMeta?.label ?? 'Task 1';
                    setOpenCategory(null);
                    onOpenCreatorForCategory(label);
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#b83b1a] hover:bg-[#9b3014] text-white text-xs font-bold transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Nhập đề {openMeta?.label} ngay</span>
                </button>
              </div>
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}
