import { useEffect, useState } from 'react';
import { BookMarked, Puzzle, X } from 'lucide-react';
import { VocabBankView } from './VocabBankView';
import { StructuresView } from './StructuresView';

interface VocabDrawerProps {
  open: boolean;
  stepLabel: string;
  onClose: () => void;
  onInsertPhrase: (phrase: string) => void;
  onNotify?: (msg: string) => void;
}

export function VocabDrawer({
  open,
  stepLabel,
  onClose,
  onInsertPhrase,
  onNotify,
}: VocabDrawerProps) {
  const [drawerTab, setDrawerTab] = useState<'vocab' | 'structures'>('vocab');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Ngăn kéo tra từ và cấu trúc nhanh"
      className="fixed inset-0 z-50 flex justify-end"
    >
      {/* Dimmed backdrop */}
      <div
        className="absolute inset-0 bg-stone-900/40"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Slide-over panel */}
      <div className="relative z-10 w-full max-w-md bg-[#f4f2ee] h-full shadow-2xl border-l border-[#dcd4c7] flex flex-col">
        <header className="px-4 pt-3 pb-2.5 bg-[#1e1b18] text-white space-y-2.5 shrink-0">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              {drawerTab === 'vocab' ? (
                <BookMarked className="w-4 h-4 text-amber-300 shrink-0" />
              ) : (
                <Puzzle className="w-4 h-4 text-amber-300 shrink-0" />
              )}
              <div className="min-w-0">
                <p className="text-sm font-extrabold truncate">Tra từ &amp; Cấu trúc nhanh</p>
                <p className="text-[11px] text-stone-300 truncate">
                  Bấm &ldquo;Chèn&rdquo; để thêm vào bước: {stepLabel}
                </p>
              </div>
            </div>
            <button
              type="button"
              aria-label="Đóng ngăn kéo tra từ"
              onClick={onClose}
              className="p-1.5 rounded-lg text-stone-300 hover:bg-stone-800 hover:text-white shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Sub-tab Switcher: Từ vựng | Cấu trúc */}
          <div
            role="tablist"
            aria-label="Chọn kho tra cứu nhanh"
            className="grid grid-cols-2 gap-1 bg-stone-800/90 p-1 rounded-lg"
          >
            <button
              type="button"
              role="tab"
              aria-selected={drawerTab === 'vocab'}
              onClick={() => setDrawerTab('vocab')}
              className={`inline-flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-bold transition-colors ${
                drawerTab === 'vocab'
                  ? 'bg-white text-[#9e2212]'
                  : 'text-stone-300 hover:text-white hover:bg-white/10'
              }`}
            >
              <BookMarked className="w-3.5 h-3.5" />
              <span>Từ vựng</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={drawerTab === 'structures'}
              onClick={() => setDrawerTab('structures')}
              className={`inline-flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-bold transition-colors ${
                drawerTab === 'structures'
                  ? 'bg-white text-[#9e2212]'
                  : 'text-stone-300 hover:text-white hover:bg-white/10'
              }`}
            >
              <Puzzle className="w-3.5 h-3.5" />
              <span>Cấu trúc</span>
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-3 sm:p-4">
          {drawerTab === 'vocab' ? (
            <VocabBankView
              mode="drawer"
              onInsertPhrase={onInsertPhrase}
              onNotify={onNotify}
            />
          ) : (
            <StructuresView
              mode="drawer"
              onInsertPhrase={onInsertPhrase}
              onNotify={onNotify}
            />
          )}
        </div>
      </div>
    </div>
  );
}
