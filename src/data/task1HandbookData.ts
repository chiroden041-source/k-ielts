import type { VocabGroupId, VocabItem } from '../utils/vocabFilter';

export interface GuideSectionMeta {
  id: 'overview' | 'five-things' | 'paraphrase' | 'strategies' | 'grammar-traps';
  label: string;
  shortLabel: string;
}

export const GUIDE_SECTIONS: GuideSectionMeta[] = [
  { id: 'overview', label: '1. Tổng quan & Quy tắc vàng', shortLabel: '1. Tổng quan' },
  { id: 'five-things', label: '2. 5 Things to Notice & 4 đoạn', shortLabel: '2. Soi đề & Bố cục' },
  { id: 'paraphrase', label: '3. Công thức Mở bài (Workshop)', shortLabel: '3. Mở bài' },
  { id: 'strategies', label: '4. Chiến thuật 7 dạng bài', shortLabel: '4. 7 dạng bài' },
  { id: 'grammar-traps', label: '5. Bẫy ngữ pháp & Giới từ', shortLabel: '5. Bẫy giới từ' },
];

export type StrategyTabId = 'line' | 'bar' | 'pie' | 'table' | 'mixed' | 'maps' | 'process';

export interface StrategyTabData {
  id: StrategyTabId;
  name: string;
  badge: string;
  readingData: string[];
  overviewFormula: string;
  body1: string;
  body2: string;
  tenseTip: string;
  extraNotes?: { heading: string; bullets: string[] }[];
}

export const STRATEGY_TABS: StrategyTabData[] = [
  {
    id: 'line',
    name: 'Line Graph',
    badge: 'Dynamic',
    readingData: [
      'Đọc kỹ trục X (mốc thời gian) và trục Y (đơn vị đo & bội số).',
      'Xác định xu hướng tổng thể của từng đường: tăng, giảm, dao động hay ổn định.',
      'Khoanh tròn các điểm đặc biệt: Peak (đỉnh), Trough (đáy), Crossover (giao cắt) và khoảng cách lớn nhất.',
    ],
    overviewFormula:
      'Gồm 2–3 ý lớn nhất (KHÔNG số liệu): (1) Xu hướng chung (lấy cuối trừ đầu), (2) Đường cao nhất / thấp nhất, (3) Biến động mạnh nhất hoặc giao cắt đáng chú ý.',
    body1: 'Gom nhóm các đường có xu hướng giống nhau (hoặc giai đoạn nửa đầu thời gian) kèm khoảng 5 số liệu chọn lọc.',
    body2: 'Nhóm các đường còn lại (hoặc giai đoạn nửa sau thời gian), nhấn mạnh so sánh trực tiếp và điểm vượt nhau (overtook).',
    tenseTip: 'Quá khứ hoàn tất → Quá khứ đơn (rose, fell). Có dự đoán tương lai → will / is projected to / is expected to.',
  },
  {
    id: 'bar',
    name: 'Bar Chart',
    badge: 'Dynamic / Static',
    readingData: [
      'Phân biệt ngay là Dynamic (có nhiều mốc năm) hay Static (chỉ 1 thời điểm / không có năm).',
      'Nếu Dynamic: gom theo xu hướng tăng/giảm. Nếu Static: gom theo nhóm cao nhất/thấp nhất để so sánh.',
      'Chú ý đơn vị trên trục (nghìn, triệu, %) và nhóm "Other" nếu có.',
    ],
    overviewFormula:
      'Dynamic: xu hướng chính + hạng mục dẫn đầu/thấp nhất. Static: hạng mục lớn nhất + nhỏ nhất + chênh lệch giữa hai nhóm nổi bật (VD: Nam vs Nữ).',
    body1: 'Trình bày nhóm có giá trị cao nhất hoặc tăng rõ rệt, dùng cấu trúc so sánh hơn/nhất (the highest, exceeded, doubled).',
    body2: 'Trình bày nhóm thấp hơn hoặc trái ngược, liên kết bằng từ nối tương phản (In contrast, Meanwhile, Conversely).',
    tenseTip: 'Biểu đồ không có năm hoặc diễn ra hiện tại → Hiện tại đơn. Có năm quá khứ → Quá khứ đơn.',
  },
  {
    id: 'pie',
    name: 'Pie Chart',
    badge: 'Distribution',
    readingData: [
      'Xác định rõ 2 yếu tố hiểu dữ liệu: (1) Distribution — tỷ trọng phân bổ của từng phần trong tổng 100%, và (2) How it changes — sự thay đổi & so sánh giữa các biểu đồ/năm.',
      'Kiểm tra xem tổng các miếng có đúng 100% không (một số đề là dữ liệu chồng lấn hoặc giá trị tuyệt đối).',
      'Ghi chú nhanh miếng lớn nhất (largest/majority), nhỏ nhất (smallest/minority) và phần tăng/giảm mạnh nhất.',
    ],
    overviewFormula:
      'Tập trung vào cặp ý Most / Least: chỉ ra hạng mục chiếm tỷ trọng cao nhất và thấp nhất (và phần có sự thay đổi mạnh nhất nếu có 2 mốc năm).',
    body1: 'Mô tả các hạng mục dẫn đầu & thay đổi nổi bật theo thời gian (hoặc quốc gia/nhóm chính), quy đổi linh hoạt giữa % và phân số (25% = a quarter, 50% = half).',
    body2: 'Mô tả các hạng mục nhỏ hơn và còn lại, dùng "respectively" để gom 2–3 con số ngắn gọn và tránh lặp từ "percentage" (đổi sang proportion / share / figure).',
    tenseTip: 'Không dùng "increase/decrease" cho biểu đồ 1 năm duy nhất — chỉ dùng so sánh (accounted for, constituted, made up).',
    extraNotes: [
      {
        heading: '2 yếu tố cốt lõi khi đọc Pie Chart',
        bullets: [
          'Distribution (Tỷ trọng phân bổ): Mỗi miếng chiếm bao nhiêu phần của tổng thể (majority / minority / a quarter / three-quarters).',
          'How it changes (Thay đổi & So sánh): Hạng mục nào mở rộng thị phần, hạng mục nào thu hẹp giữa các năm hoặc các nhóm.',
        ],
      },
    ],
  },
  {
    id: 'table',
    name: 'Table',
    badge: 'Static / Dynamic',
    readingData: [
      'Tuyệt đối KHÔNG đọc theo kiểu chép từng ô ngang/dọc. Hãy tô đậm số cao nhất và thấp nhất của mỗi cột/hàng.',
      'Nhìn tổng thể hàng cuối (Total/Average) nếu có để viết Overview cực nhanh.',
      'Chia bảng thành 2 cụm logic: nhóm vượt trội vs nhóm thấp hơn, hoặc xu hướng tăng vs giảm.',
    ],
    overviewFormula:
      'Nêu 2 đặc điểm rõ ràng nhất toàn bảng: quốc gia/nhóm có số liệu cao nhất – thấp nhất và xu hướng chung nếu có trục thời gian.',
    body1: 'Nhóm 2–3 hàng/cột lớn nhất hoặc tăng mạnh nhất (chỉ lấy khoảng 5 con số tiêu biểu + 1–2 số xấp xỉ/bội số).',
    body2: 'Nhóm các hàng/cột nhỏ hơn hoặc ngoại lệ ngược xu hướng, kết hợp phép so sánh gấp đôi/gấp ba (twice as much as, nearly tripled).',
    tenseTip: 'Kiểm tra kỹ đơn vị đầu mỗi cột (có cột là %, cột bên cạnh là USD hoặc nghìn người — rất dễ nhầm!).',
  },
  {
    id: 'mixed',
    name: 'Mixed Charts',
    badge: '2+ Charts',
    readingData: [
      'Xác định mối liên hệ nhân–quả hoặc tương đồng giữa 2 biểu đồ (thường là 1 biểu đồ xu hướng + 1 biểu đồ phân bổ).',
      'Đọc riêng 5 things to notice của từng biểu đồ để không nhầm đơn vị và thì.',
      'Không cần viết quá nhiều số liệu — mỗi biểu đồ chọn đúng 4–5 số tiêu biểu nhất.',
    ],
    overviewFormula:
      'Viết 2 câu tách bạch rõ: Câu 1 tóm tắt ý chính của biểu đồ 1, Câu 2 tóm tắt ý chính của biểu đồ 2 (có thể nối bằng While / Meanwhile).',
    body1: 'Phân tích trọn vẹn Biểu đồ 1 (xu hướng chính, đỉnh/đáy, so sánh nội bộ).',
    body2: 'Phân tích trọn vẹn Biểu đồ 2 + lồng ghép 1 câu chỉ ra điểm liên hệ/so sánh hợp lý giữa 2 biểu đồ nếu có.',
    tenseTip: 'Cảnh giác đổi thì giữa 2 biểu đồ (VD: biểu đồ 1 là năm 2010–2020 dùng Quá khứ đơn, biểu đồ 2 là khảo sát hiện tại dùng Hiện tại đơn).',
  },
  {
    id: 'maps',
    name: 'Maps',
    badge: 'Spatial Change',
    readingData: [
      'Xác định la bàn (N/S/E/W) và các trục mốc cố định (sông, đường chính, bờ biển, ngã tư) trước khi tả vị trí.',
      'Lập bảng 3 cột nháp: Bị xóa/Thay thế (Removed/Converted) · Xây mới (Added) · Giữ nguyên (Unchanged).',
      'Đọc kỹ năm trên từng bản đồ để chia thì chuẩn (quá khứ–quá khứ, quá khứ–hiện tại, hoặc hiện tại–tương lai).',
    ],
    overviewFormula:
      'Nêu 2 ý lớn: (1) Xu hướng chuyển đổi tổng thể (VD: rural farming village → modernized residential area), (2) Khu vực biến đổi mạnh nhất và công trình chính giữ nguyên.',
    body1: 'Chia theo không gian (Phía Bắc/Nam, Đông/Tây con đường) hoặc theo mốc thời gian (bản đồ cũ làm nền rồi đối chiếu sang bản đồ mới).',
    body2: 'Mô tả khu vực còn lại và nhấn mạnh những điểm mới đáng chú ý nhất (new infrastructure, leisure facilities, expanded housing).',
    tenseTip: 'Quá khứ → Quá khứ: was demolished / was constructed. Quá khứ → Hiện tại: has been converted into. Hiện tại → Tương lai: is planned/proposed to be built.',
  },
  {
    id: 'process',
    name: 'Process / Diagram',
    badge: 'Linear / Cycle',
    readingData: [
      'Phân loại ngay: Tuyến tính (Linear — có điểm đầu & cuối) hay Tuần hoàn (Cyclical — khép kín), Nhân tạo (Man-made) hay Tự nhiên (Natural).',
      'Đếm chính xác tổng số bước/giai đoạn và kiểm tra xem có nhánh phụ (branch) hay giai đoạn tái chế không.',
      'Gạch chân động từ gốc in sẵn trên đề để biến đổi sang bị động hoặc dạng danh từ.',
    ],
    overviewFormula:
      'Nêu 2 ý: (1) Tổng số bước và tính chất (linear/cyclical, man-made/natural), (2) Điểm bắt đầu (nguyên liệu/trứng...) → Điểm kết thúc (thành phẩm/trưởng thành...).',
    body1: 'Nửa đầu quy trình (VD: từ bước 1 đến giữa quy trình), nối mượt bằng Initially → Next → Subsequently → Once + S + V.',
    body2: 'Nửa sau quy trình cho tới kết thúc (hoặc quay lại đầu chu trình). Đa dạng cấu trúc: Before being V3/ed, After V-ing, Prior to + N.',
    tenseTip: 'Sản xuất nhân tạo → Hiện tại đơn BỊ ĐỘNG (is collected, are heated). Chu trình tự nhiên / Tiến hóa → chủ yếu CHỦ ĐỘNG (hatch, migrate, evolve).',
  },
];

export const BANANA_PRICES_CASE_STUDY = {
  title: 'Ví dụ phân tích mẫu — Line Graph: Banana Prices (1994–2004)',
  prompt:
    'The graph below shows the price of bananas in four countries between 1994 and 2004. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.',
  fiveThings: [
    { key: '1. Title', value: 'Giá chuối tại 4 quốc gia (Japan, France, Germany, USA).' },
    { key: '2. X-axis', value: '1994 – 2004 (10 năm) → Bắt buộc chia Quá khứ đơn (Past Simple).' },
    { key: '3. Y-axis', value: 'Giá tiền tính theo US dollars per kilogram (US$/kg) từ $0.50 đến $3.00.' },
    { key: '4. Labels', value: '4 đường: Japan (đỉnh cao), France, Germany, và USA (thấp nhất).' },
    { key: '5. Unit', value: 'US$/kg (không phải % hay tổng sản lượng — tránh viết nhầm "proportion").' },
  ],
  intro:
    'The line graph illustrates the prices of bananas per kilogram in four nations — Japan, France, Germany, and the USA — over a ten-year period from 1994 to 2004.',
  overviewPoints: [
    'Dao động chung: Giá chuối tại cả 4 nước đều biến động đáng kể (fluctuated notably), trong đó Japan là thị trường biến động mạnh nhất.',
    'Xu hướng (Cuối trừ Đầu): Kết thúc năm 2004, chỉ có Japan và USA cao hơn nhẹ so với năm 1994; riêng Germany và France giảm xuống thấp hơn mức ban đầu.',
    'Cao nhất / Thấp nhất: Japan duy trì là nước có giá chuối đắt nhất trong hầu hết cả giai đoạn, trái ngược với USA gần như luôn ở mức rẻ nhất.',
  ],
  body1:
    'Body 1 (Japan & USA — hai cực cao nhất và thấp nhất): Japan khởi đầu ở mức $1.88 (1994), vọt lên đỉnh $2.85 năm 1995 rồi dao động mạnh (xuống đáy $1.60 năm 2001) trước khi hồi phục lên $2.57 năm 2004. USA thấp hơn hẳn, mở đầu $0.78 (1994), sau đó ổn định quanh mức $1.09 (~$1.10) suốt giai đoạn 1999–2004.',
  body2:
    'Body 2 (France & Germany — nhóm ở giữa): France giữ ổn định ở $1.68 (1994–1997), tăng lên $1.78 năm 2001 (vượt qua Japan $1.60), rồi tụt xuống đáy $1.00 năm 2003 trước khi phục hồi lên $1.58 năm 2004. Germany khởi đầu $1.40 (1994), dao động trong khoảng $1.22–$1.54 và ổn định ở mức $1.19 (~$1.20) trong hai năm 2003–2004.',
  sampleEssayParagraphs: [
    {
      role: 'Introduction',
      text: 'The line graph illustrates the retail price of bananas (measured in US dollars per kilogram) in four countries — Japan, France, Germany, and the USA — over a ten-year period from 1994 to 2004.',
    },
    {
      role: 'Overview',
      text: 'Overall, banana prices fluctuated considerably across all four nations, with Japan experiencing the sharpest swings. Although Japan and the USA ended the period slightly above their initial levels, prices in France and Germany were lower in 2004 than in 1994; throughout nearly the entire decade, bananas were most expensive in Japan and least costly in the USA.',
    },
    {
      role: 'Body 1',
      text: 'Looking first at the highest and lowest figures, bananas in Japan began at $1.88/kg in 1994 before surging to a peak of $2.85/kg in 1995. Despite several steep drops — most notably hitting a trough of $1.60/kg in 2001 — the price made a strong recovery and finished the period at $2.57/kg. In contrast, the USA recorded far more modest figures: starting at $0.78/kg in 1994, prices rose slightly to $1.15/kg in 1995 and later stabilized at exactly $1.09/kg (roughly $1.10/kg) from 1999 to 2004.',
    },
    {
      role: 'Body 2',
      text: 'Turning to the two European countries, France and Germany opened at $1.68/kg and $1.40/kg respectively. The price in France held completely steady at $1.68/kg from 1994 to 1997, climbed to $1.78/kg in 2001 (briefly overtaking Japan at $1.60/kg), and then fell sharply to a low of $1.00/kg in 2003 before rebounding to $1.58/kg in 2004. Germany fluctuated between $1.22/kg and $1.54/kg for much of the decade before stabilizing at $1.19/kg (about $1.20/kg) in 2003 and 2004.',
    },
  ],
};

export const PARAPHRASE_COLUMNS = {
  chartType: [
    { orig: 'The graph below', options: ['The line graph', 'The given graph'] },
    { orig: 'The chart below', options: ['The bar chart', 'The pie charts', 'The provided charts'] },
    { orig: 'The table below', options: ['The given table', 'The data table'] },
    { orig: 'The diagram below', options: ['The process diagram', 'The illustration', 'The flow chart'] },
    { orig: 'The maps below', options: ['The two maps', 'The given maps'] },
  ],
  verb: [
    { orig: 'shows', options: ['illustrates', 'depicts', 'compares', 'gives information about', 'provides data on'] },
    { orig: 'show changes in', options: ['illustrate how ... changed', 'compare the layout of ...'] },
  ],
  subject: [
    { orig: 'the number of', options: ['how many [plural N] ...', 'the quantity of'] },
    { orig: 'the percentage of', options: ['the proportion of', 'the share of', 'the figure for'] },
    { orig: 'the price / cost of', options: ['how much [N] cost', 'the amount spent on'] },
    { orig: 'how [X] is made', options: ['the process by which [X] is produced', 'the production of [X]'] },
  ],
  time: [
    { orig: 'between 1994 and 2004', options: ['from 1994 to 2004', 'over a ten-year period from 1994 to 2004', 'over the decade starting in 1994'] },
    { orig: 'in 2000 and 2020', options: ['in two separate years, 2000 and 2020', 'at two points in time (2000 and 2020)'] },
    { orig: 'from 1990 to 2030', options: ['over a 40-year timeframe (1990–2030)', 'between 1990 and 2030, with projections'] },
  ],
};

export const PARAPHRASE_EXAMPLES = [
  {
    type: 'Line Graph / Chart',
    original: 'The graph below shows the percentage of people using the Internet in 3 countries between 2000 and 2020.',
    band8: 'The line graph illustrates the proportion of Internet users across three nations over a 20-year period from 2000 to 2020.',
  },
  {
    type: 'Process / Diagram',
    original: 'The diagram below shows how glass bottles are recycled.',
    band8: 'The process diagram depicts the stages involved in recycling used glass bottles into new commercial products.',
  },
  {
    type: 'Maps',
    original: 'The maps below show the changes in the town of Stokeford between 1930 and 2010.',
    band8: 'The two maps compare the transformation of Stokeford village over an 80-year span from 1930 to 2010.',
  },
];

export interface PrepositionTrap {
  expression: string;
  meaningVi: string;
  wrong: string;
  right: string;
  note: string;
}

export const PREPOSITION_TRAPS: PrepositionTrap[] = [
  {
    expression: 'increase / fall BY + [chênh lệch]',
    meaningVi: 'tăng / giảm THÊM bao nhiêu (độ lớn phần thay đổi)',
    wrong: 'Sales increased to 20% (khi ý muốn nói từ 40% lên 60%).',
    right: 'Sales increased by 20% (from 40% to 60%).',
    note: 'Lấy số sau trừ số trước rồi dùng BY.',
  },
  {
    expression: 'increase / fall TO + [mốc cuối]',
    meaningVi: 'tăng / giảm LÊN / XUỐNG TỚI mức nào',
    wrong: 'The figure rose by 80 million (khi số liệu thực tế đi từ 50 lên 80).',
    right: 'The figure rose to 80 million (from 50 million).',
    note: 'Dùng TO trước giá trị đích cuối cùng.',
  },
  {
    expression: 'an increase / a drop OF + [chênh lệch]',
    meaningVi: 'một sự tăng / giảm (danh từ) là bao nhiêu',
    wrong: 'There was an increase by 15% in fuel costs.',
    right: 'There was an increase of 15% in fuel costs.',
    note: 'Sau DANH TỪ xu hướng luôn dùng OF (không dùng BY).',
  },
  {
    expression: 'stood AT + [số liệu]',
    meaningVi: 'đứng ở mức (số liệu tĩnh ở 1 thời điểm)',
    wrong: 'In 2005, unemployment stood in 7%.',
    right: 'In 2005, unemployment stood at 7%.',
    note: 'Có thể thay bằng was at / remained at.',
  },
  {
    expression: 'fluctuated BETWEEN X and Y',
    meaningVi: 'dao động trong khoảng từ X đến Y',
    wrong: 'Prices fluctuated from $1.20 to $1.80 around.',
    right: 'Prices fluctuated between $1.20 and $1.80.',
    note: 'Hoặc dùng: fluctuated around [giá trị trung bình].',
  },
  {
    expression: 'peaked AT + [đỉnh]',
    meaningVi: 'đạt đỉnh ở mức...',
    wrong: 'Temperature peaked to 38°C in July.',
    right: 'Temperature peaked at 38°C in July.',
    note: 'Tương đương với reached a peak of 38°C.',
  },
  {
    expression: 'accounted FOR + [tỷ lệ]',
    meaningVi: 'chiếm bao nhiêu phần trăm (tỷ trọng)',
    wrong: 'Coal accounted of 42% of electricity.',
    right: 'Coal accounted for 42% of total electricity generation.',
    note: 'Đồng nghĩa: constituted / made up / represented (không đi kèm giới từ).',
  },
  {
    expression: 'respectively (cuối câu)',
    meaningVi: 'tương ứng lần lượt cho từng đối tượng',
    wrong: 'France and Germany accounted respectively for 30% and 25%.',
    right: 'France and Germany accounted for 30% and 25% respectively.',
    note: 'Luôn đặt ở cuối cụm số liệu để đảm bảo tự nhiên chuẩn Band 8.',
  },
];

export const VOCAB_GROUPS: Array<{ id: VocabGroupId; label: string; shortLabel: string }> = [
  { id: 'all', label: 'Tất cả', shortLabel: 'Tất cả' },
  { id: 'trends', label: 'Xu hướng', shortLabel: 'Xu hướng' },
  { id: 'intensity', label: 'Mức độ & Tốc độ', shortLabel: 'Mức độ' },
  { id: 'proportions', label: 'Tỷ lệ · Phân số · Gấp bội', shortLabel: 'Tỷ lệ & %' },
  { id: 'approximations', label: 'Số liệu xấp xỉ', shortLabel: 'Xấp xỉ' },
  { id: 'maps', label: 'Maps (Bản đồ)', shortLabel: 'Maps' },
  { id: 'process', label: 'Process (Quy trình)', shortLabel: 'Process' },
];

export const VOCAB_BANK_ITEMS: VocabItem[] = [
  // GROUP 1: TRENDS
  { id: 'tr-1', group: 'trends', subGroup: 'Tăng (Upward)', term: 'rise / a rise', copyText: 'rose significantly', pos: 'V / N', vi: 'tăng lên', example: 'Internet usage rose from 20% to 65%.', tone: 'up' },
  { id: 'tr-2', group: 'trends', subGroup: 'Tăng (Upward)', term: 'climb / a climb', copyText: 'climbed steadily', pos: 'V / N', vi: 'tăng dần / leo lên', example: 'Exports climbed steadily over the decade.', tone: 'up' },
  { id: 'tr-3', group: 'trends', subGroup: 'Tăng (Upward)', term: 'surge / a surge', copyText: 'surged to', pos: 'V / N', vi: 'tăng vọt mạnh mẽ', example: 'Solar energy surged to 40% in 2022.', tone: 'up' },
  { id: 'tr-4', group: 'trends', subGroup: 'Tăng (Upward)', term: 'skyrocket', copyText: 'skyrocketed', pos: 'V', vi: 'tăng đột biến như tên lửa', example: 'Online shopping skyrocketed during 2020.', tone: 'up' },
  { id: 'tr-5', group: 'trends', subGroup: 'Giảm (Downward)', term: 'fall / a fall', copyText: 'fell to', pos: 'V / N', vi: 'giảm xuống', example: 'Coal demand fell to 18 million tonnes.', tone: 'down' },
  { id: 'tr-6', group: 'trends', subGroup: 'Giảm (Downward)', term: 'decline / a decline', copyText: 'declined gradually', pos: 'V / N', vi: 'suy giảm', example: 'Newspaper sales declined gradually after 2005.', tone: 'down' },
  { id: 'tr-7', group: 'trends', subGroup: 'Giảm (Downward)', term: 'plunge / a plunge', copyText: 'plunged to', pos: 'V / N', vi: 'lao dốc mạnh', example: 'Air travel plunged to a record low.', tone: 'down' },
  { id: 'tr-8', group: 'trends', subGroup: 'Giảm (Downward)', term: 'plummet / a plummet', copyText: 'plummeted', pos: 'V / N', vi: 'sụt giảm thẳng đứng', example: 'Prices plummeted by 40% within two years.', tone: 'down' },
  { id: 'tr-9', group: 'trends', subGroup: 'Dao động (Fluctuation)', term: 'fluctuate / a fluctuation', copyText: 'fluctuated between', pos: 'V / N', vi: 'dao động lên xuống', example: 'Banana prices fluctuated between $1.50 and $2.80.', tone: 'wave' },
  { id: 'tr-10', group: 'trends', subGroup: 'Dao động (Fluctuation)', term: 'vary / variation', copyText: 'varied widely', pos: 'V / N', vi: 'thay đổi / biến thiên', example: 'Spending patterns varied widely by age group.', tone: 'wave' },
  { id: 'tr-11', group: 'trends', subGroup: 'Ổn định (Stability)', term: 'remain constant / unchanged', copyText: 'remained constant at', pos: 'V phrase', vi: 'giữ nguyên không đổi', example: 'The figure remained constant at 30%.', tone: 'flat' },
  { id: 'tr-12', group: 'trends', subGroup: 'Ổn định (Stability)', term: 'level off / level out', copyText: 'levelled off at', pos: 'V phrase', vi: 'chững lại, đi ngang', example: 'Growth levelled off at 5% after 2015.', tone: 'flat' },
  { id: 'tr-13', group: 'trends', subGroup: 'Ổn định (Stability)', term: 'stabilize / stability', copyText: 'stabilized at', pos: 'V / N', vi: 'ổn định trở lại', example: 'Output stabilized at around 400 units.', tone: 'flat' },
  { id: 'tr-14', group: 'trends', subGroup: 'Đỉnh · Đáy · Hồi phục', term: 'reach a peak of / peaked at', copyText: 'reached a peak of', pos: 'V phrase', vi: 'đạt đỉnh cao nhất tại', example: 'Tourism reached a peak of 12 million visitors.', tone: 'peak' },
  { id: 'tr-15', group: 'trends', subGroup: 'Đỉnh · Đáy · Hồi phục', term: 'hit a trough / bottom of', copyText: 'hit a trough of', pos: 'V phrase', vi: 'chạm mức đáy thấp nhất', example: 'Sales hit a trough of $1.5 million in 2001.', tone: 'peak' },
  { id: 'tr-16', group: 'trends', subGroup: 'Đỉnh · Đáy · Hồi phục', term: 'make a recovery / rebound', copyText: 'made a strong recovery', pos: 'V phrase', vi: 'phục hồi mạnh trở lại', example: 'The market made a strong recovery in 2004.', tone: 'peak' },

  // GROUP 2: INTENSITY & SPEED
  { id: 'in-1', group: 'intensity', subGroup: 'Mạnh / Nhanh', term: 'dramatically / dramatic', copyText: 'dramatically', pos: 'Adv / Adj', vi: 'mạnh mẽ, đột ngột', example: 'Emissions dropped dramatically after 2012.', tone: 'strong' },
  { id: 'in-2', group: 'intensity', subGroup: 'Mạnh / Nhanh', term: 'sharply / sharp', copyText: 'sharply', pos: 'Adv / Adj', vi: 'mạnh, dốc đứng', example: 'Unemployment rose sharply in 2009.', tone: 'strong' },
  { id: 'in-3', group: 'intensity', subGroup: 'Mạnh / Nhanh', term: 'steeply / steep', copyText: 'steeply', pos: 'Adv / Adj', vi: 'dốc, rất nhanh', example: 'Costs climbed steeply over three years.', tone: 'strong' },
  { id: 'in-4', group: 'intensity', subGroup: 'Mạnh / Nhanh', term: 'considerably / considerable', copyText: 'considerably', pos: 'Adv / Adj', vi: 'đáng kể', example: 'The budget expanded considerably.', tone: 'strong' },
  { id: 'in-5', group: 'intensity', subGroup: 'Mạnh / Nhanh', term: 'rapidly / rapid', copyText: 'rapidly', pos: 'Adv / Adj', vi: 'nhanh chóng', example: 'Urbanization spread rapidly in Asia.', tone: 'strong' },
  { id: 'in-6', group: 'intensity', subGroup: 'Vừa / Đều', term: 'moderately / moderate', copyText: 'moderately', pos: 'Adv / Adj', vi: 'ở mức vừa phải', example: 'Enrolment grew moderately by 8%.', tone: 'moderate' },
  { id: 'in-7', group: 'intensity', subGroup: 'Vừa / Đều', term: 'steadily / steady', copyText: 'steadily', pos: 'Adv / Adj', vi: 'đều đặn, ổn định', example: 'Income rose steadily throughout the decade.', tone: 'moderate' },
  { id: 'in-8', group: 'intensity', subGroup: 'Vừa / Đều', term: 'consistently / consistent', copyText: 'consistently', pos: 'Adv / Adj', vi: 'liên tục, nhất quán', example: 'Japan was consistently the most expensive market.', tone: 'moderate' },
  { id: 'in-9', group: 'intensity', subGroup: 'Nhẹ / Chậm', term: 'slightly / slight', copyText: 'slightly', pos: 'Adv / Adj', vi: 'nhẹ, đôi chút', example: 'Birth rates dipped slightly in 2018.', tone: 'mild' },
  { id: 'in-10', group: 'intensity', subGroup: 'Nhẹ / Chậm', term: 'marginally / marginal', copyText: 'marginally', pos: 'Adv / Adj', vi: 'rất ít, không đáng kể', example: 'Profits edged up marginally by 1.2%.', tone: 'mild' },
  { id: 'in-11', group: 'intensity', subGroup: 'Nhẹ / Chậm', term: 'minimally / minimal', copyText: 'minimally', pos: 'Adv / Adj', vi: 'tối thiểu', example: 'Waste levels changed minimally.', tone: 'mild' },
  { id: 'in-12', group: 'intensity', subGroup: 'Nhẹ / Chậm', term: 'gradually / gradual', copyText: 'gradually', pos: 'Adv / Adj', vi: 'từ từ, chậm rãi', example: 'Coal share declined gradually over time.', tone: 'mild' },

  // GROUP 3: PROPORTIONS, FRACTIONS & MULTIPLIERS
  { id: 'pr-1', group: 'proportions', subGroup: 'Tỷ lệ & Pie Chart', term: 'the percentage = the proportion', copyText: 'the proportion of', pos: 'N', vi: 'tỷ lệ phần trăm / tỷ trọng', example: 'The proportion of electric cars tripled.', tone: 'neutral' },
  { id: 'pr-2', group: 'proportions', subGroup: 'Tỷ lệ & Pie Chart', term: 'the majority (of)', copyText: 'the majority of', pos: 'N phrase', vi: 'chiếm phần lớn (>50%)', example: 'The majority of respondents chose rail travel.', tone: 'neutral' },
  { id: 'pr-3', group: 'proportions', subGroup: 'Tỷ lệ & Pie Chart', term: 'a minority (of)', copyText: 'a small minority of', pos: 'N phrase', vi: 'chỉ chiếm thiểu số', example: 'Only a minority of energy came from wind.', tone: 'neutral' },
  { id: 'pr-4', group: 'proportions', subGroup: 'Tỷ lệ & Pie Chart', term: 'accounted for / constituted / made up', copyText: 'accounted for', pos: 'V', vi: 'chiếm (bao nhiêu %)', example: 'Housing accounted for 45% of total spending.', tone: 'neutral' },
  { id: 'pr-5', group: 'proportions', subGroup: 'Tỷ lệ & Pie Chart', term: 'with the share of [N] rising to...', copyText: 'with the share of', pos: 'Clause', vi: 'với thị phần/tỷ trọng của... tăng lên', example: 'Renewables grew, with the share of solar rising to 22%.', tone: 'neutral' },
  { id: 'pr-6', group: 'proportions', subGroup: 'Tỷ lệ & Pie Chart', term: 'see a rise in popularity', copyText: 'saw a rise in popularity', pos: 'V phrase', vi: 'trở nên phổ biến hơn', example: 'Cycling saw a rise in popularity among commuters.', tone: 'neutral' },
  { id: 'pr-7', group: 'proportions', subGroup: 'Tỷ lệ & Pie Chart', term: 'most popular = most favoured = well-known', copyText: 'the most favoured', pos: 'Adj', vi: 'được ưa chuộng nhất', example: 'Football remained the most favoured sport.', tone: 'neutral' },
  { id: 'pr-8', group: 'proportions', subGroup: 'Tỷ lệ & Pie Chart', term: 'consistently', copyText: 'consistently', pos: 'Adv', vi: 'xuyên suốt, luôn luôn', example: 'Coffee was consistently the top choice.', tone: 'neutral' },
  { id: 'pr-9', group: 'proportions', subGroup: 'Tỷ lệ & Pie Chart', term: 'X% for A and Y% for B respectively', copyText: 'respectively', pos: 'Adv', vi: 'lần lượt tương ứng với từng đối tượng', example: 'Figures were 35% and 20% for France and Spain respectively.', tone: 'neutral' },
  { id: 'pr-f1', group: 'proportions', subGroup: 'Quy đổi Phân số', term: '75% = three-quarters', copyText: 'three-quarters', pos: 'Fraction', vi: 'ba phần tư (3/4)', example: 'Three-quarters of households owned a car.', tone: 'neutral' },
  { id: 'pr-f2', group: 'proportions', subGroup: 'Quy đổi Phân số', term: '67% = two-thirds', copyText: 'two-thirds', pos: 'Fraction', vi: 'hai phần ba (2/3)', example: 'Roughly two-thirds of water went to farming.', tone: 'neutral' },
  { id: 'pr-f3', group: 'proportions', subGroup: 'Quy đổi Phân số', term: '50% = half', copyText: 'half of', pos: 'Fraction', vi: 'một nửa (1/2)', example: 'Half of all students studied online.', tone: 'neutral' },
  { id: 'pr-f4', group: 'proportions', subGroup: 'Quy đổi Phân số', term: '33% = a third', copyText: 'a third of', pos: 'Fraction', vi: 'một phần ba (1/3)', example: 'Just over a third preferred printed books.', tone: 'neutral' },
  { id: 'pr-f5', group: 'proportions', subGroup: 'Quy đổi Phân số', term: '25% = a quarter', copyText: 'a quarter of', pos: 'Fraction', vi: 'một phần tư (1/4)', example: 'A quarter of electricity came from hydro.', tone: 'neutral' },
  { id: 'pr-f6', group: 'proportions', subGroup: 'Quy đổi Phân số', term: '20% = a fifth', copyText: 'a fifth of', pos: 'Fraction', vi: 'một phần năm (1/5)', example: 'A fifth of tourists arrived by train.', tone: 'neutral' },
  { id: 'pr-f7', group: 'proportions', subGroup: 'Quy đổi Phân số', term: '10% = a tenth', copyText: 'a tenth of', pos: 'Fraction', vi: 'một phần mười (1/10)', example: 'Less than a tenth lived alone.', tone: 'neutral' },
  { id: 'pr-m1', group: 'proportions', subGroup: 'Gấp số nhân (Multipliers)', term: '×2: double / twofold / twice as much as', copyText: 'twice as much as', pos: 'Multiplier', vi: 'gấp đôi', example: 'Urban spending was twice as much as rural spending.', tone: 'neutral' },
  { id: 'pr-m2', group: 'proportions', subGroup: 'Gấp số nhân (Multipliers)', term: '×3: three times / triple / tripled / trebled', copyText: 'tripled', pos: 'Multiplier', vi: 'gấp ba', example: 'Wind capacity tripled between 2010 and 2020.', tone: 'neutral' },
  { id: 'pr-m3', group: 'proportions', subGroup: 'Gấp số nhân (Multipliers)', term: '×4: four times / quadrupled', copyText: 'quadrupled', pos: 'Multiplier', vi: 'gấp bốn', example: 'Solar installations quadrupled in five years.', tone: 'neutral' },
  { id: 'pr-m4', group: 'proportions', subGroup: 'Gấp số nhân (Multipliers)', term: '×1.5: half as much again as', copyText: 'half as much again as', pos: 'Multiplier', vi: 'gấp rưỡi (1.5 lần)', example: 'Food costs were half as much again as transport.', tone: 'neutral' },

  // GROUP 4: APPROXIMATIONS
  { id: 'ap-1', group: 'approximations', subGroup: 'Xấp xỉ', term: 'approximately', copyText: 'approximately', pos: 'Adv', vi: 'xấp xỉ, khoảng chừng', example: 'Production reached approximately 500 tonnes.', tone: 'moderate' },
  { id: 'ap-2', group: 'approximations', subGroup: 'Xấp xỉ', term: 'roughly / around / about', copyText: 'roughly', pos: 'Adv', vi: 'khoảng (ước lượng)', example: 'Roughly 60% of commuters drove to work.', tone: 'moderate' },
  { id: 'ap-3', group: 'approximations', subGroup: 'Hơn một chút', term: 'just over', copyText: 'just over', pos: 'Adv phrase', vi: 'chỉ hơn một chút', example: 'Just over 30% chose renewable tariffs.', tone: 'up' },
  { id: 'ap-4', group: 'approximations', subGroup: 'Hơn một chút', term: 'slightly above / marginally more than', copyText: 'slightly above', pos: 'Adv phrase', vi: 'nhỉnh hơn một chút so với', example: 'Prices stood slightly above $2.00 per kg.', tone: 'up' },
  { id: 'ap-5', group: 'approximations', subGroup: 'Kém một chút', term: 'just under', copyText: 'just under', pos: 'Adv phrase', vi: 'chỉ dưới một chút', example: 'Exports amounted to just under $8 billion.', tone: 'down' },
  { id: 'ap-6', group: 'approximations', subGroup: 'Kém một chút', term: 'nearly / almost / slightly below', copyText: 'nearly', pos: 'Adv', vi: 'gần chạm mức, hơi thấp hơn', example: 'Nearly half of graduates worked remotely.', tone: 'down' },

  // GROUP 5: MAPS
  { id: 'mp-1', group: 'maps', subGroup: 'Vị trí & Phương hướng', term: 'adjacent to / next to', copyText: 'adjacent to', pos: 'Prep phrase', vi: 'nằm ngay sát cạnh', example: 'A car park was built adjacent to the station.', tone: 'neutral' },
  { id: 'mp-2', group: 'maps', subGroup: 'Vị trí & Phương hướng', term: 'on the opposite side (of)', copyText: 'on the opposite side of', pos: 'Prep phrase', vi: 'ở phía đối diện', example: 'Shops opened on the opposite side of the road.', tone: 'neutral' },
  { id: 'mp-3', group: 'maps', subGroup: 'Vị trí & Phương hướng', term: 'move further inside', copyText: 'moved further inside', pos: 'V phrase', vi: 'dịch chuyển sâu hơn vào bên trong', example: 'The entrance was moved further inside the park.', tone: 'neutral' },
  { id: 'mp-4', group: 'maps', subGroup: 'Vị trí & Phương hướng', term: 'on the outskirts', copyText: 'on the outskirts of', pos: 'Prep phrase', vi: 'ở vùng ngoại ô / rìa ngoài', example: 'New housing sprang up on the outskirts of town.', tone: 'neutral' },
  { id: 'mp-5', group: 'maps', subGroup: 'Vị trí & Phương hướng', term: 'to the north / south / east / west of', copyText: 'to the north of', pos: 'Prep phrase', vi: 'ở phía bắc/nam/đông/tây của (nằm ngoài)', example: 'A bridge was added to the north of the school.', tone: 'neutral' },
  { id: 'mp-6', group: 'maps', subGroup: 'Vị trí & Phương hướng', term: 'in the north-eastern corner', copyText: 'in the north-eastern corner', pos: 'Prep phrase', vi: 'ở góc đông bắc (nằm bên trong)', example: 'Farmland remained in the north-eastern corner.', tone: 'neutral' },
  { id: 'mp-7', group: 'maps', subGroup: 'Biến đổi & Xây dựng', term: 'constructed = built = erected', copyText: 'was constructed', pos: 'V (passive)', vi: 'được xây dựng mới', example: 'A retirement home was constructed in 2010.', tone: 'up' },
  { id: 'mp-8', group: 'maps', subGroup: 'Biến đổi & Xây dựng', term: 'expand = extend = enlarge', copyText: 'was expanded', pos: 'V (passive)', vi: 'được mở rộng quy mô', example: 'The primary school was significantly expanded.', tone: 'up' },
  { id: 'mp-9', group: 'maps', subGroup: 'Biến đổi & Xây dựng', term: 'renovate = modernize = upgrade', copyText: 'was modernized', pos: 'V (passive)', vi: 'được cải tạo, hiện đại hóa', example: 'The harbour facilities were modernized.', tone: 'moderate' },
  { id: 'mp-10', group: 'maps', subGroup: 'Biến đổi & Xây dựng', term: 'demolished / cleared to make way for', copyText: 'was demolished to make way for', pos: 'V phrase', vi: 'bị phá bỏ / dọn sạch để nhường chỗ cho', example: 'Old shops were demolished to make way for housing.', tone: 'down' },
  { id: 'mp-11', group: 'maps', subGroup: 'Biến đổi & Xây dựng', term: 'converted into', copyText: 'was converted into', pos: 'V phrase', vi: 'được chuyển đổi công năng thành', example: 'The warehouse was converted into apartments.', tone: 'wave' },
  { id: 'mp-12', group: 'maps', subGroup: 'Biến đổi & Xây dựng', term: 'remained unchanged / intact', copyText: 'remained unchanged', pos: 'V phrase', vi: 'giữ nguyên vẹn không thay đổi', example: 'The main river bridge remained intact.', tone: 'flat' },
  { id: 'mp-13', group: 'maps', subGroup: 'Biến đổi & Xây dựng', term: 'infrastructure = facilities', copyText: 'new facilities', pos: 'N', vi: 'cơ sở hạ tầng / tiện ích', example: 'Leisure facilities were introduced near the coast.', tone: 'neutral' },

  // GROUP 6: PROCESS
  { id: 'pc-1', group: 'process', subGroup: 'Từ nối trình tự', term: 'Initially, / At the first stage,', copyText: 'Initially,', pos: 'Linker', vi: 'Ban đầu / Ở giai đoạn đầu tiên', example: 'Initially, raw clay is dug from the ground.', tone: 'neutral' },
  { id: 'pc-2', group: 'process', subGroup: 'Từ nối trình tự', term: 'Subsequently, / Following this,', copyText: 'Subsequently,', pos: 'Linker', vi: 'Sau đó / Tiếp theo bước này', example: 'Subsequently, the bottles are washed thoroughly.', tone: 'neutral' },
  { id: 'pc-3', group: 'process', subGroup: 'Từ nối trình tự', term: 'Prior to + V-ing / N,', copyText: 'Prior to being', pos: 'Linker', vi: 'Trước khi (câu nâng band GRA)', example: 'Prior to being packed, jars are sterilized.', tone: 'neutral' },
  { id: 'pc-4', group: 'process', subGroup: 'Từ nối trình tự', term: 'Once + S + be + V3/ed,', copyText: 'Once this stage is completed,', pos: 'Clause', vi: 'Một khi bước này hoàn tất', example: 'Once heated, the mixture cools in moulds.', tone: 'neutral' },
  { id: 'pc-5', group: 'process', subGroup: 'Từ nối trình tự', term: 'Finally, / At the final stage,', copyText: 'Finally,', pos: 'Linker', vi: 'Cuối cùng / Ở công đoạn cuối', example: 'Finally, finished goods are shipped to stores.', tone: 'neutral' },
  { id: 'pc-6', group: 'process', subGroup: 'Động từ sản xuất (Bị động)', term: 'is collected / gathered / harvested', copyText: 'are harvested', pos: 'V (passive)', vi: 'được thu gom / thu hoạch', example: 'Ripe pineapples are harvested by hand.', tone: 'up' },
  { id: 'pc-7', group: 'process', subGroup: 'Động từ sản xuất (Bị động)', term: 'is sorted / washed / peeled', copyText: 'are sorted and washed', pos: 'V (passive)', vi: 'được phân loại / rửa sạch / gọt vỏ', example: 'Bottles are sorted by colour and washed.', tone: 'moderate' },
  { id: 'pc-8', group: 'process', subGroup: 'Động từ sản xuất (Bị động)', term: 'is crushed / pressed / ground', copyText: 'is crushed into', pos: 'V (passive)', vi: 'được nghiền / ép / xay nhuyễn', example: 'Clean glass is crushed into small pieces.', tone: 'strong' },
  { id: 'pc-9', group: 'process', subGroup: 'Động từ sản xuất (Bị động)', term: 'is heated / melted / pasteurized', copyText: 'is heated in a furnace', pos: 'V (passive)', vi: 'được đun nóng / nung chảy / thanh trùng', example: 'Juice is pasteurized to eliminate bacteria.', tone: 'peak' },
  { id: 'pc-10', group: 'process', subGroup: 'Động từ sản xuất (Bị động)', term: 'is moulded / bottled / sealed', copyText: 'are sealed and labelled', pos: 'V (passive)', vi: 'được tạo khuôn / đóng chai / niêm phong', example: 'The cans are sealed and labelled for retail.', tone: 'flat' },
  { id: 'pc-11', group: 'process', subGroup: 'Động từ sản xuất (Bị động)', term: 'is transported / distributed', copyText: 'are transported to', pos: 'V (passive)', vi: 'được vận chuyển / phân phối', example: 'Crates are transported to supermarkets by truck.', tone: 'neutral' },
  { id: 'pc-12', group: 'process', subGroup: 'Tiến trình tự nhiên (Chủ động)', term: 'hatch / emerge / develop into', copyText: 'hatch into', pos: 'V (active)', vi: 'nở ra / chui ra / phát triển thành', example: 'Salmon eggs hatch into tiny fry.', tone: 'wave' },
  { id: 'pc-13', group: 'process', subGroup: 'Tiến trình tự nhiên (Chủ động)', term: 'migrate / evolve / mature', copyText: 'migrate downstream to', pos: 'V (active)', vi: 'di cư / tiến hóa / trưởng thành', example: 'Young fish migrate downstream to the ocean.', tone: 'wave' },
];
