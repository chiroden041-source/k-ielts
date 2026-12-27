import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
  GitBranch,
  Target,
  Volume2,
  XCircle,
} from 'lucide-react';
import {
  BANANA_PRICES_CASE_STUDY,
  GUIDE_SECTIONS,
  PARAPHRASE_COLUMNS,
  PARAPHRASE_EXAMPLES,
  PREPOSITION_TRAPS,
  STRATEGY_TABS,
  type GuideSectionMeta,
  type StrategyTabId,
} from '../data/task1HandbookData';
import { speakEnglish } from '../utils/vocabFilter';
import { BananaPricesChart } from './BananaPricesChart';

interface Task1GuideViewProps {
  onNotify?: (msg: string) => void;
  onOpenTopic?: (topicId: string) => void;
}

export function Task1GuideView({ onNotify, onOpenTopic }: Task1GuideViewProps) {
  const [activeSection, setActiveSection] = useState<GuideSectionMeta['id']>('overview');
  const [activeStrategy, setActiveStrategy] = useState<StrategyTabId>('line');
  const [copiedKey, setCopiedKey] = useState<string>('');

  // Interactive Paraphrase Workshop state
  const [selChart, setSelChart] = useState<string>('The line graph');
  const [selVerb, setSelVerb] = useState<string>('illustrates');
  const [selSubject, setSelSubject] = useState<string>('the proportion of');
  const [selTime, setSelTime] = useState<string>('over a ten-year period from 1994 to 2004');

  const assembledIntro = `${selChart} ${selVerb} ${selSubject} [...] ${selTime}.`;

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onNotify?.('Đã sao chép!');
      window.setTimeout(() => setCopiedKey((c) => (c === key ? '' : c)), 1600);
    } catch {
      onNotify?.('Không thể sao chép.');
    }
  };

  const scrollToSection = (id: GuideSectionMeta['id']) => {
    setActiveSection(id);
    const el = document.getElementById(`guide-section-${id}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const currentStrategy = STRATEGY_TABS.find((t) => t.id === activeStrategy) ?? STRATEGY_TABS[0];

  return (
    <div className="flex-1 max-w-[1520px] w-full mx-auto px-3 sm:px-5 py-4 sm:py-6">
      {/* iPad / Mobile horizontal quick-nav */}
      <nav
        aria-label="Mục lục Cẩm nang Task 1"
        className="lg:hidden mb-4 flex items-center gap-1.5 overflow-x-auto pb-1.5"
      >
        {GUIDE_SECTIONS.map((sec) => {
          const active = activeSection === sec.id;
          return (
            <button
              key={sec.id}
              type="button"
              onClick={() => scrollToSection(sec.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-[#b83b1a] border-[#982e12] text-white'
                  : 'bg-white border-[#ded7cc] text-stone-700 hover:bg-stone-50'
              }`}
            >
              {sec.shortLabel}
            </button>
          );
        })}
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Desktop sticky left sidebar TOC */}
        <aside className="hidden lg:block lg:col-span-3 sticky top-4">
          <div className="bg-white rounded-xl border border-[#dcd4c7] p-4 shadow-xs space-y-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#9e2212]">Sổ tay chiến thuật</p>
              <h1 className="text-lg font-extrabold text-stone-900 mt-0.5">Cẩm nang Task 1</h1>
              <p className="text-xs text-stone-500 mt-1 leading-relaxed">
                Lộ trình đầy đủ từ soi đề, lập dàn ý 4 đoạn đến mẫu Band 8.0 và bẫy giới từ.
              </p>
            </div>
            <nav aria-label="Mục lục sổ tay" className="space-y-1 pt-2 border-t border-stone-100">
              {GUIDE_SECTIONS.map((sec) => {
                const active = activeSection === sec.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => scrollToSection(sec.id)}
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[#fdf1ed] text-[#9e2212] border border-[#efd2c9]'
                        : 'text-stone-700 hover:bg-stone-100 border border-transparent'
                    }`}
                  >
                    {sec.label}
                  </button>
                );
              })}
            </nav>
            <div className="pt-2 border-t border-stone-100 grid grid-cols-2 gap-2 text-center">
              <div className="bg-[#faf8f4] border border-[#e7dfd3] rounded-lg p-2">
                <p className="text-[11px] text-stone-500">Thời gian</p>
                <p className="text-sm font-extrabold text-stone-900 font-mono">15–20p</p>
              </div>
              <div className="bg-[#faf8f4] border border-[#e7dfd3] rounded-lg p-2">
                <p className="text-[11px] text-stone-500">Tối thiểu</p>
                <p className="text-sm font-extrabold text-[#b83b1a] font-mono">150 từ</p>
              </div>
            </div>
          </div>
        </aside>

        {/* Main Handbook Content */}
        <div className="lg:col-span-9 space-y-6">
          {/* SECTION 1: OVERVIEW & GOLDEN RULES */}
          <section
            id="guide-section-overview"
            onMouseEnter={() => setActiveSection('overview')}
            className="bg-white rounded-xl border border-[#dcd4c7] p-5 sm:p-6 shadow-xs space-y-5 scroll-mt-4"
          >
            <header className="border-b border-stone-100 pb-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#b83b1a]">Mục 1</p>
              <h2 className="text-xl font-extrabold text-stone-900">Tổng quan &amp; Quy tắc vàng (DO / DON&apos;T)</h2>
            </header>

            {/* Core metrics row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-xl bg-[#faf8f4] border border-[#e5ddd2] p-3.5 flex items-start gap-3">
                <div className="p-2 rounded-lg bg-[#fdf1ed] text-[#b83b1a] shrink-0">
                  <Clock className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase text-stone-500">Thời gian khuyến nghị</p>
                  <p className="text-base font-extrabold text-stone-900">15–20 phút</p>
                  <p className="text-xs text-stone-500">Dành 3p soi đề &amp; lập dàn ý</p>
                </div>
              </div>
              <div className="rounded-xl bg-[#faf8f4] border border-[#e5ddd2] p-3.5 flex items-start gap-3">
                <div className="p-2 rounded-lg bg-[#fdf1ed] text-[#b83b1a] shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase text-stone-500">Độ dài tối thiểu</p>
                  <p className="text-base font-extrabold text-stone-900">150 từ (chuẩn 160–190)</p>
                  <p className="text-xs text-stone-500">Chiếm 1/3 tổng điểm Writing</p>
                </div>
              </div>
              <div className="rounded-xl bg-[#faf8f4] border border-[#e5ddd2] p-3.5 flex items-start gap-3">
                <div className="p-2 rounded-lg bg-[#fdf1ed] text-[#b83b1a] shrink-0">
                  <Target className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase text-stone-500">2 nhiệm vụ chính</p>
                  <p className="text-xs font-bold text-stone-900 leading-snug mt-0.5">
                    Report main features &amp; Make comparisons where relevant
                  </p>
                </div>
              </div>
            </div>

            {/* Visual Mind Map Tree */}
            <div className="rounded-xl border border-[#e5ddd2] bg-[#fcfbf8] p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-stone-800">
                <GitBranch className="w-4 h-4 text-[#b83b1a]" />
                <span>Sơ đồ phân loại 7 dạng đề IELTS Writing Task 1</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-stretch">
                <div className="md:col-span-3 flex items-center justify-center">
                  <div className="w-full text-center px-3 py-4 rounded-xl bg-[#1e1b18] text-white font-extrabold text-sm shadow-xs">
                    IELTS Writing<br />Task 1 (7 dạng)
                  </div>
                </div>
                <div className="md:col-span-9 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Branch 1: Graphs & Charts */}
                  <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-3.5 space-y-2.5">
                    <div className="text-xs font-extrabold text-sky-900 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-sky-600" />
                      Nhánh 1: Graphs &amp; Charts (Số liệu)
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-sky-950">
                      {['Line Graph', 'Bar Chart', 'Pie Chart', 'Table'].map((item) => (
                        <span key={item} className="px-2.5 py-1 rounded-md bg-white border border-sky-200">
                          {item}
                        </span>
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-950 pt-0.5">
                      <ArrowRight className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                      <span className="px-2.5 py-1 rounded-md bg-sky-700 text-white font-bold">
                        Mixed Charts
                      </span>
                    </div>
                  </div>
                  {/* Branch 2: Maps & Diagrams */}
                  <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 space-y-2.5">
                    <div className="text-xs font-extrabold text-amber-900 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-amber-600" />
                      Nhánh 2: Maps &amp; Diagrams (Hình ảnh)
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-amber-950">
                      {['Maps (Bản đồ)', 'Process (Quy trình)', 'Diagram (Cấu tạo)'].map((item) => (
                        <span key={item} className="px-2.5 py-1 rounded-md bg-white border border-amber-200">
                          {item}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* DO / DON'T Table */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-sm font-extrabold text-emerald-900">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  DO — Nên làm để đạt Band 7.0+
                </div>
                <ul className="space-y-2 text-xs text-emerald-950 leading-relaxed">
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span><strong>Chỉ chọn lọc Key Features</strong>: đỉnh, đáy, giao cắt, chênh lệch lớn nhất, xu hướng chính.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span><strong>Đưa số liệu chính xác vào Body</strong> (khoảng 5 số liệu chọn lọc mỗi đoạn Body để chứng minh).</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span><strong>Viết trên 150 từ</strong> (lý tưởng 160–190 từ), luôn so sánh đối chiếu giữa các nhóm.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>Dành rõ 1 đoạn <strong>Overview</strong> ngay sau Mở bài (tổng hợp 2–3 ý lớn nhất).</span>
                  </li>
                </ul>
              </div>

              <div className="rounded-xl border border-red-200 bg-red-50/60 p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-sm font-extrabold text-red-900">
                  <XCircle className="w-4 h-4 text-red-600" />
                  DON&apos;T — Tuyệt đối tránh
                </div>
                <ul className="space-y-2 text-xs text-red-950 leading-relaxed">
                  <li className="flex items-start gap-2">
                    <XCircle className="w-3.5 h-3.5 text-red-500 shrink-0 mt-0.5" />
                    <span><strong>Liệt kê toàn bộ mọi số liệu</strong> máy móc như đọc bảng điểm (sẽ bị tụt điểm TA).</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <XCircle className="w-3.5 h-3.5 text-red-500 shrink-0 mt-0.5" />
                    <span><strong>Đưa số liệu chi tiết vào Overview</strong> — Overview chỉ nêu xu hướng &amp; bức tranh lớn.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <XCircle className="w-3.5 h-3.5 text-red-500 shrink-0 mt-0.5" />
                    <span><strong>Thêm quan điểm cá nhân / phỏng đoán lý do</strong> không có trong hình (&quot;I think…&quot;, &quot;because of COVID…&quot;).</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <XCircle className="w-3.5 h-3.5 text-red-500 shrink-0 mt-0.5" />
                    <span>Viết thêm <strong>đoạn Conclusion</strong> riêng (Task 1 chỉ cần Overview, không cần kết bài).</span>
                  </li>
                </ul>
              </div>
            </div>

            {/* 4 Criteria + Dynamic vs Static */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
              <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { code: 'TA', name: 'Task Achievement', desc: 'Có Overview rõ, chọn lọc đúng ý lớn, đủ số liệu & so sánh.' },
                  { code: 'CC', name: 'Coherence & Cohesion', desc: '4 đoạn rõ ràng, nhóm ý logic, dùng từ nối mượt mà.' },
                  { code: 'LR', name: 'Lexical Resource', desc: 'Paraphrase linh hoạt, dùng đúng collocations xu hướng/vị trí.' },
                  { code: 'GRA', name: 'Grammar Range', desc: 'Chuẩn thì/thể (bị động cho Process/Maps), đa dạng cấu trúc câu.' },
                ].map((c) => (
                  <div key={c.code} className="rounded-lg border border-stone-200 bg-[#faf9f7] p-2.5">
                    <span className="inline-block font-mono text-xs font-extrabold text-[#b83b1a]">{c.code}</span>
                    <p className="text-[11px] font-bold text-stone-800 leading-tight mt-0.5">{c.name}</p>
                    <p className="text-[11px] text-stone-500 mt-1 leading-snug">{c.desc}</p>
                  </div>
                ))}
              </div>
              <div className="lg:col-span-5 rounded-lg border border-[#e5ddd2] bg-[#faf8f4] p-3 space-y-2">
                <p className="text-xs font-extrabold text-stone-900">Phân biệt nhanh: Động vs Tĩnh</p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="bg-white rounded-md border border-stone-200 p-2">
                    <p className="font-bold text-[#9e2212]">Dynamic (Động)</p>
                    <p className="text-[11px] text-stone-600 mt-0.5">
                      Có <strong>nhiều mốc thời gian</strong> → tả xu hướng tăng/giảm (rose, fell, fluctuated).
                    </p>
                  </div>
                  <div className="bg-white rounded-md border border-stone-200 p-2">
                    <p className="font-bold text-sky-900">Static (Tĩnh)</p>
                    <p className="text-[11px] text-stone-600 mt-0.5">
                      <strong>1 năm / không có năm</strong> → CHỈ so sánh cao/thấp, gấp bội (higher than, twice).
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 2: 5 THINGS TO NOTICE + 4 PARAGRAPH STRUCTURE */}
          <section
            id="guide-section-five-things"
            onMouseEnter={() => setActiveSection('five-things')}
            className="bg-white rounded-xl border border-[#dcd4c7] p-5 sm:p-6 shadow-xs space-y-5 scroll-mt-4"
          >
            <header className="border-b border-stone-100 pb-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#b83b1a]">Mục 2</p>
              <h2 className="text-xl font-extrabold text-stone-900">5 Things to Notice &amp; Cấu trúc 4 đoạn chuẩn</h2>
            </header>

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-center">
              {/* 5 Things Checklist */}
              <div className="xl:col-span-5 space-y-2">
                {[
                  { n: 1, title: 'Title (Tiêu đề)', desc: 'Hiểu đúng chủ đề chính để viết Mở bài paraphrase chuẩn xác.' },
                  { n: 2, title: 'X-axis (Trục ngang)', desc: 'Xem mốc thời gian → quyết định chia thì Quá khứ / Hiện tại / Tương lai.' },
                  { n: 3, title: 'Y-axis (Trục dọc)', desc: 'Là % hay số lượng tuyệt đối → chọn từ "proportion" hay "number/amount".' },
                  { n: 4, title: 'Labels (Nhãn đối tượng)', desc: 'Đếm số đường/nhóm để chia Body 1 & Body 2 cân đối.' },
                  { n: 5, title: 'Unit (Đơn vị đo & bội số)', desc: 'Đọc kỹ nghìn, triệu, US$/kg, tonnes — lỗi sai đơn vị rất mất điểm!' },
                ].map((item) => (
                  <div key={item.n} className="flex items-start gap-2.5 p-2.5 rounded-lg bg-[#faf8f4] border border-[#ebe4da]">
                    <span className="w-5 h-5 rounded-full bg-[#b83b1a] text-white text-[11px] font-bold font-mono inline-flex items-center justify-center shrink-0 mt-0.5">
                      {item.n}
                    </span>
                    <div className="text-xs">
                      <p className="font-bold text-stone-900">{item.title}</p>
                      <p className="text-stone-600 leading-snug mt-0.5">{item.desc}</p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Annotated SVG Line Graph Illustration */}
              <div className="xl:col-span-7 bg-[#fcfbf8] border border-[#e5ddd2] rounded-xl p-3 sm:p-4">
                <svg
                  viewBox="0 0 560 300"
                  role="img"
                  aria-label="Minh họa Line Graph với 5 điểm cần chú ý: Title, X-axis, Y-axis, Labels và Unit"
                  className="w-full h-auto"
                >
                  <defs>
                    <marker id="guideArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                      <path d="M 0 1 L 10 5 L 0 9 z" fill="#b83b1a" />
                    </marker>
                  </defs>

                  {/* Title box */}
                  <rect x="135" y="14" width="270" height="26" rx="6" fill="#fff7ed" stroke="#efd2c9" />
                  <text x="270" y="31" textAnchor="middle" fontSize="12" fontWeight="700" fill="#1e1b18">
                    Internet Usage by Country (2000–2020)
                  </text>

                  {/* Grid & Axes */}
                  <line x1="90" y1="70" x2="90" y2="232" stroke="#44403c" strokeWidth="2" />
                  <line x1="90" y1="232" x2="460" y2="232" stroke="#44403c" strokeWidth="2" />
                  {[95, 140, 185].map((gy) => (
                    <line key={gy} x1="90" y1={gy} x2="455" y2={gy} stroke="#e7e5e4" strokeDasharray="4 4" />
                  ))}

                  {/* Y-axis ticks & unit */}
                  <text x="80" y="99" textAnchor="end" fontSize="10" fill="#57534e">100</text>
                  <text x="80" y="144" textAnchor="end" fontSize="10" fill="#57534e">60</text>
                  <text x="80" y="189" textAnchor="end" fontSize="10" fill="#57534e">20</text>
                  <text x="80" y="235" textAnchor="end" fontSize="10" fill="#57534e">0</text>
                  <rect x="26" y="60" width="54" height="20" rx="4" fill="#e0f2fe" stroke="#7dd3fc" />
                  <text x="53" y="74" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#0369a1">(% / pop)</text>

                  {/* X-axis ticks */}
                  {[
                    { x: 110, label: '2000' },
                    { x: 215, label: '2007' },
                    { x: 325, label: '2014' },
                    { x: 430, label: '2020' },
                  ].map((tick) => (
                    <text key={tick.label} x={tick.x} y="249" textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#57534e">
                      {tick.label}
                    </text>
                  ))}

                  {/* Two lines */}
                  <polyline
                    points="110,192 215,152 325,112 430,90"
                    fill="none"
                    stroke="#b83b1a"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <polyline
                    points="110,210 215,190 325,168 430,136"
                    fill="none"
                    stroke="#0284c7"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {/* Line Labels */}
                  <text x="438" y="94" fontSize="11" fontWeight="700" fill="#b83b1a">Country A</text>
                  <text x="438" y="140" fontSize="11" fontWeight="700" fill="#0284c7">Country B</text>

                  {/* Callout badges 1-5 */}
                  {/* 1. Title */}
                  <line x1="435" y1="27" x2="410" y2="27" stroke="#b83b1a" strokeWidth="1.8" markerEnd="url(#guideArrow)" />
                  <circle cx="448" cy="27" r="10" fill="#b83b1a" />
                  <text x="448" y="31" textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#fff">1</text>
                  <text x="463" y="31" fontSize="10" fontWeight="700" fill="#9e2212">Title</text>

                  {/* 2. X-axis */}
                  <line x1="270" y1="272" x2="270" y2="254" stroke="#b83b1a" strokeWidth="1.8" markerEnd="url(#guideArrow)" />
                  <circle cx="242" cy="282" r="10" fill="#b83b1a" />
                  <text x="242" y="286" textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#fff">2</text>
                  <text x="257" y="286" fontSize="10" fontWeight="700" fill="#9e2212">X-axis (Thời gian)</text>

                  {/* 3. Y-axis */}
                  <line x1="36" y1="158" x2="62" y2="158" stroke="#b83b1a" strokeWidth="1.8" markerEnd="url(#guideArrow)" />
                  <circle cx="22" cy="158" r="10" fill="#b83b1a" />
                  <text x="22" y="162" textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#fff">3</text>
                  <text x="10" y="178" fontSize="9.5" fontWeight="700" fill="#9e2212">Y-axis</text>

                  {/* 4. Labels */}
                  <line x1="505" y1="176" x2="478" y2="147" stroke="#b83b1a" strokeWidth="1.8" markerEnd="url(#guideArrow)" />
                  <circle cx="512" cy="186" r="10" fill="#b83b1a" />
                  <text x="512" y="190" textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#fff">4</text>
                  <text x="488" y="208" fontSize="9.5" fontWeight="700" fill="#9e2212">Labels</text>

                  {/* 5. Unit */}
                  <line x1="53" y1="42" x2="53" y2="57" stroke="#b83b1a" strokeWidth="1.8" markerEnd="url(#guideArrow)" />
                  <circle cx="38" cy="30" r="10" fill="#b83b1a" />
                  <text x="38" y="34" textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#fff">5</text>
                  <text x="53" y="34" fontSize="10" fontWeight="700" fill="#9e2212">Unit</text>
                </svg>
              </div>
            </div>

            {/* 4-Paragraph Blueprint */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {[
                { step: 'Đoạn 1', title: 'Introduction', len: '1 câu', desc: 'Paraphrase lại câu đề bài (loại biểu đồ + động từ + đối tượng + thời gian).', tone: 'border-stone-300 bg-stone-50' },
                { step: 'Đoạn 2', title: 'Overview', len: '2 câu', desc: 'Nêu 2–3 ý lớn nhất (xu hướng, cao/thấp, đỉnh/đáy). Tuyệt đối KHÔNG đưa số liệu!', tone: 'border-amber-300 bg-amber-50/70' },
                { step: 'Đoạn 3', title: 'Body 1', len: '2–3 câu · ~5 số liệu', desc: 'Nhóm đối tượng chính / nửa đầu quy trình / nhóm dẫn đầu kèm so sánh.', tone: 'border-sky-200 bg-sky-50/60' },
                { step: 'Đoạn 4', title: 'Body 2', len: '2–3 câu · ~5 số liệu', desc: 'Nhóm đối tượng còn lại / nửa sau quy trình / điểm ngoại lệ & giao cắt.', tone: 'border-emerald-200 bg-emerald-50/60' },
              ].map((p) => (
                <div key={p.title} className={`rounded-xl border p-3.5 ${p.tone}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase text-stone-500">{p.step}</span>
                    <span className="text-[10.5px] font-mono font-bold text-[#9e2212] bg-white px-2 py-0.5 rounded border border-stone-200">
                      {p.len}
                    </span>
                  </div>
                  <p className="text-sm font-extrabold text-stone-900 mt-1">{p.title}</p>
                  <p className="text-xs text-stone-700 mt-1 leading-relaxed">{p.desc}</p>
                </div>
              ))}
            </div>
          </section>

          {/* SECTION 3: PARAPHRASE WORKSHOP */}
          <section
            id="guide-section-paraphrase"
            onMouseEnter={() => setActiveSection('paraphrase')}
            className="bg-white rounded-xl border border-[#dcd4c7] p-5 sm:p-6 shadow-xs space-y-5 scroll-mt-4"
          >
            <header className="border-b border-stone-100 pb-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#b83b1a]">Mục 3</p>
              <h2 className="text-xl font-extrabold text-stone-900">Công thức viết Mở bài (Paraphrase Workshop)</h2>
              <p className="text-xs text-stone-500 mt-1">
                Bấm chọn từng mảnh ghép ở 4 cột bên dưới để tự lắp câu Mở bài chuẩn Band 8.0.
              </p>
            </header>

            {/* 4-column interactive builder */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                { key: 'chart', label: '1. Loại biểu đồ', selected: selChart, setter: setSelChart, rows: PARAPHRASE_COLUMNS.chartType },
                { key: 'verb', label: '2. Động từ', selected: selVerb, setter: setSelVerb, rows: PARAPHRASE_COLUMNS.verb },
                { key: 'subject', label: '3. Đối tượng', selected: selSubject, setter: setSelSubject, rows: PARAPHRASE_COLUMNS.subject },
                { key: 'time', label: '4. Thời gian', selected: selTime, setter: setSelTime, rows: PARAPHRASE_COLUMNS.time },
              ].map((col) => (
                <div key={col.key} className="rounded-xl border border-[#e5ddd2] bg-[#faf8f4] p-3 space-y-2">
                  <p className="text-xs font-extrabold text-stone-900">{col.label}</p>
                  <div className="space-y-2">
                    {col.rows.map((r) => (
                      <div key={r.orig} className="space-y-1">
                        <p className="text-[10.5px] text-stone-500 line-through">{r.orig}</p>
                        <div className="flex flex-wrap gap-1">
                          {r.options.map((opt) => {
                            const active = col.selected === opt;
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => col.setter(opt)}
                                className={`text-left text-[11px] px-2 py-1 rounded border transition-colors ${
                                  active
                                    ? 'bg-[#b83b1a] border-[#982e12] text-white font-semibold'
                                    : 'bg-white border-stone-200 text-stone-700 hover:border-[#b83b1a]/60 hover:bg-orange-50'
                                }`}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Assembled Output */}
            <div className="rounded-xl bg-[#fff7ed] border border-[#efd2c9] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase text-[#9e2212]">Câu Mở bài lắp ghép nhanh</p>
                <p className="text-sm font-bold text-stone-900 mt-1">{assembledIntro}</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => speakEnglish(assembledIntro.replace('[...]', 'university students'))}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-stone-300 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  Nghe
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy(assembledIntro, 'assembled-intro')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#b83b1a] hover:bg-[#982e12] text-white text-xs font-semibold"
                >
                  {copiedKey === 'assembled-intro' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === 'assembled-intro' ? 'Đã chép' : 'Copy'}
                </button>
              </div>
            </div>

            {/* Before -> After examples */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {PARAPHRASE_EXAMPLES.map((ex) => (
                <div key={ex.type} className="rounded-xl border border-stone-200 p-3.5 bg-white space-y-2">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-[#b83b1a]">{ex.type}</span>
                  <div className="text-xs text-stone-500 bg-stone-50 border border-stone-200 rounded-lg p-2">
                    <span className="font-bold text-stone-700">Đề gốc: </span>
                    {ex.original}
                  </div>
                  <div className="text-xs text-emerald-950 bg-emerald-50/80 border border-emerald-200 rounded-lg p-2 leading-relaxed">
                    <span className="font-bold text-emerald-800">Band 8.0: </span>
                    {ex.band8}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* SECTION 4: 7 TASK TYPE STRATEGIES */}
          <section
            id="guide-section-strategies"
            onMouseEnter={() => setActiveSection('strategies')}
            className="bg-white rounded-xl border border-[#dcd4c7] p-5 sm:p-6 shadow-xs space-y-4 scroll-mt-4"
          >
            <header className="border-b border-stone-100 pb-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#b83b1a]">Mục 4</p>
              <h2 className="text-xl font-extrabold text-stone-900">Chiến thuật chi tiết cho 7 dạng đề</h2>
            </header>

            {/* 7 Sub-tabs */}
            <div role="tablist" aria-label="Chiến thuật 7 dạng Task 1" className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {STRATEGY_TABS.map((tab) => {
                const active = activeStrategy === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveStrategy(tab.id)}
                    className={`px-3 py-2 rounded-lg text-xs font-bold border whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'bg-[#1e1b18] border-[#1e1b18] text-white'
                        : 'bg-[#faf8f4] border-[#e5ddd2] text-stone-700 hover:bg-stone-100'
                    }`}
                  >
                    {tab.name}
                  </button>
                );
              })}
            </div>

            {/* Active Strategy Content */}
            <div role="tabpanel" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#faf8f4] border border-[#e5ddd2] rounded-xl px-4 py-3">
                <h3 className="text-base font-extrabold text-stone-900">{currentStrategy.name}</h3>
                <span className="text-[11px] font-bold text-[#9e2212] bg-[#fdf1ed] border border-[#efd2c9] px-2.5 py-0.5 rounded-md">
                  {currentStrategy.badge}
                </span>
              </div>

              {currentStrategy.extraNotes && (
                <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4 space-y-2">
                  {currentStrategy.extraNotes.map((note) => (
                    <div key={note.heading}>
                      <p className="text-xs font-extrabold text-sky-900">{note.heading}</p>
                      <ul className="mt-1.5 space-y-1 text-xs text-sky-950 list-disc list-inside leading-relaxed">
                        {note.bullets.map((b) => (
                          <li key={b}>{b}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-xl border border-stone-200 p-4 space-y-2">
                  <p className="text-xs font-extrabold uppercase tracking-wide text-stone-500">Cách đọc dữ liệu</p>
                  <ul className="space-y-1.5 text-xs text-stone-700 list-disc list-inside leading-relaxed">
                    {currentStrategy.readingData.map((pt) => (
                      <li key={pt}>{pt}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-2">
                  <p className="text-xs font-extrabold uppercase tracking-wide text-amber-900">Công thức tìm ý Overview</p>
                  <p className="text-xs text-amber-950 leading-relaxed">{currentStrategy.overviewFormula}</p>
                </div>
                <div className="rounded-xl border border-stone-200 p-4 space-y-1.5">
                  <p className="text-xs font-extrabold text-stone-900">Body 1</p>
                  <p className="text-xs text-stone-700 leading-relaxed">{currentStrategy.body1}</p>
                </div>
                <div className="rounded-xl border border-stone-200 p-4 space-y-1.5">
                  <p className="text-xs font-extrabold text-stone-900">Body 2</p>
                  <p className="text-xs text-stone-700 leading-relaxed">{currentStrategy.body2}</p>
                </div>
              </div>

              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 px-4 py-3 text-xs text-emerald-950">
                <span className="font-extrabold text-emerald-900">Mẹo chia thì / thể: </span>
                {currentStrategy.tenseTip}
              </div>

              {/* SPECIAL CASE STUDY FOR LINE GRAPH: BANANA PRICES (1994-2004) */}
              {currentStrategy.id === 'line' && (
                <article className="mt-4 rounded-xl border border-[#efd2c9] bg-[#fffaf5] p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#efd2c9]/70 pb-3">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#b83b1a]">Case Study hoàn chỉnh</p>
                      <h4 className="text-base font-extrabold text-stone-900 mt-0.5">
                        {BANANA_PRICES_CASE_STUDY.title}
                      </h4>
                      <p className="text-xs text-stone-600 italic mt-1">{BANANA_PRICES_CASE_STUDY.prompt}</p>
                    </div>
                  </div>

                  {/* Embedded Official Exam-Style Line Graph */}
                  <BananaPricesChart
                    onOpenPractice={onOpenTopic ? () => onOpenTopic('banana-prices-line-chart') : undefined}
                  />

                  {/* 5 Things to Notice */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                    {BANANA_PRICES_CASE_STUDY.fiveThings.map((item) => (
                      <div key={item.key} className="rounded-lg bg-white border border-stone-200 p-2.5 text-xs">
                        <p className="font-extrabold text-[#9e2212]">{item.key}</p>
                        <p className="text-stone-700 mt-1 leading-snug">{item.value}</p>
                      </div>
                    ))}
                  </div>

                  {/* Intro + 3 Overview Points */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="rounded-lg bg-white border border-stone-200 p-3 text-xs space-y-1.5">
                      <p className="font-extrabold text-stone-900">Mở bài (Paraphrase)</p>
                      <p className="text-stone-700 leading-relaxed">{BANANA_PRICES_CASE_STUDY.intro}</p>
                    </div>
                    <div className="rounded-lg bg-amber-50/70 border border-amber-200 p-3 text-xs space-y-1.5">
                      <p className="font-extrabold text-amber-900">3 ý Overview cốt lõi</p>
                      <ul className="space-y-1 text-amber-950 list-disc list-inside leading-snug">
                        {BANANA_PRICES_CASE_STUDY.overviewPoints.map((pt) => (
                          <li key={pt}>{pt}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Body Outlines */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="rounded-lg bg-white border border-stone-200 p-3 leading-relaxed text-stone-700">
                      <span className="font-extrabold text-stone-900">Dàn ý </span>
                      {BANANA_PRICES_CASE_STUDY.body1}
                    </div>
                    <div className="rounded-lg bg-white border border-stone-200 p-3 leading-relaxed text-stone-700">
                      <span className="font-extrabold text-stone-900">Dàn ý </span>
                      {BANANA_PRICES_CASE_STUDY.body2}
                    </div>
                  </div>

                  {/* Full Band 8.0 Sample Essay */}
                  <div className="rounded-xl bg-white border border-stone-300 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-extrabold uppercase tracking-wider text-stone-900">
                        Bài mẫu Band 8.0 hoàn chỉnh (Chuẩn ngữ pháp)
                      </p>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            speakEnglish(BANANA_PRICES_CASE_STUDY.sampleEssayParagraphs.map((p) => p.text).join(' '))
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-stone-100 hover:bg-stone-200 text-xs font-semibold text-stone-700"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          Nghe cả bài
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopy(
                              BANANA_PRICES_CASE_STUDY.sampleEssayParagraphs.map((p) => p.text).join('\n\n'),
                              'banana-essay',
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#b83b1a] hover:bg-[#982e12] text-xs font-semibold text-white"
                        >
                          {copiedKey === 'banana-essay' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          {copiedKey === 'banana-essay' ? 'Đã chép' : 'Copy bài mẫu'}
                        </button>
                      </div>
                    </div>
                    <div className="space-y-2.5 text-sm text-stone-800 leading-relaxed">
                      {BANANA_PRICES_CASE_STUDY.sampleEssayParagraphs.map((p) => (
                        <p key={p.role}>
                          <span className="inline-block mr-2 text-[10.5px] font-bold uppercase tracking-wide text-[#9e2212] bg-[#fdf1ed] border border-[#efd2c9] px-1.5 py-0.5 rounded">
                            {p.role}
                          </span>
                          {p.text}
                        </p>
                      ))}
                    </div>
                  </div>
                </article>
              )}
            </div>
          </section>

          {/* SECTION 5: GRAMMAR & PREPOSITION TRAPS */}
          <section
            id="guide-section-grammar-traps"
            onMouseEnter={() => setActiveSection('grammar-traps')}
            className="bg-white rounded-xl border border-[#dcd4c7] p-5 sm:p-6 shadow-xs space-y-4 scroll-mt-4"
          >
            <header className="border-b border-stone-100 pb-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#b83b1a]">Mục 5</p>
              <h2 className="text-xl font-extrabold text-stone-900 flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-600" />
                <span>Bẫy ngữ pháp &amp; Giới từ ăn điểm</span>
              </h2>
            </header>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs min-w-[660px]">
                <thead>
                  <tr className="border-b-2 border-stone-200 bg-[#faf8f4] text-stone-700">
                    <th className="py-2.5 px-3 font-extrabold">Cấu trúc / Giới từ</th>
                    <th className="py-2.5 px-3 font-extrabold">Nghĩa</th>
                    <th className="py-2.5 px-3 font-extrabold text-red-700">Hay viết sai</th>
                    <th className="py-2.5 px-3 font-extrabold text-emerald-800">Viết chuẩn</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {PREPOSITION_TRAPS.map((trap) => (
                    <tr key={trap.expression} className="hover:bg-[#fcfbf8]">
                      <td className="py-3 px-3 align-top">
                        <code className="font-mono font-bold text-[#9e2212] bg-[#fdf1ed] px-1.5 py-0.5 rounded">
                          {trap.expression}
                        </code>
                        <p className="text-[11px] text-stone-500 mt-1">{trap.note}</p>
                      </td>
                      <td className="py-3 px-3 align-top text-stone-700">{trap.meaningVi}</td>
                      <td className="py-3 px-3 align-top text-red-800 bg-red-50/35 line-through decoration-red-400">
                        {trap.wrong}
                      </td>
                      <td className="py-3 px-3 align-top text-emerald-950 bg-emerald-50/35 font-medium">
                        {trap.right}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
