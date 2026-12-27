import type { ChartDataSpec, TopicSpec } from '../types/topic';

export type BananaMarkerKind = 'diamond' | 'circle' | 'square' | 'cross';

export interface BananaPriceSeriesItem {
  name: string;
  values: number[];
  color: string;
  marker: BananaMarkerKind;
  bwDash?: string;
  bwStroke: string;
  bwStrokeWidth: number;
}

export const BANANA_PRICES_TITLE = 'Banana prices, 1994 to 2004';
export const BANANA_PRICES_Y_LABEL = 'US $ per kilogram';
export const BANANA_PRICES_YEARS = [
  '1994',
  '1995',
  '1996',
  '1997',
  '1998',
  '1999',
  '2000',
  '2001',
  '2002',
  '2003',
  '2004',
];

export const BANANA_PRICES_Y_TICKS = [0.5, 1.0, 1.5, 2.0, 2.5, 3.0];

export const BANANA_PRICES_SERIES: BananaPriceSeriesItem[] = [
  {
    name: 'Japan',
    values: [1.88, 2.85, 2.0, 1.89, 2.03, 2.24, 2.08, 1.6, 2.1, 2.18, 2.57],
    color: '#b83b1a',
    marker: 'diamond',
    bwStroke: '#18181b',
    bwStrokeWidth: 2.4,
  },
  {
    name: 'France',
    values: [1.68, 1.68, 1.68, 1.68, 1.55, 1.75, 1.31, 1.78, 1.63, 1.0, 1.58],
    color: '#0284c7',
    marker: 'circle',
    bwDash: '6 3',
    bwStroke: '#27272a',
    bwStrokeWidth: 2.0,
  },
  {
    name: 'Germany',
    values: [1.4, 1.25, 1.52, 1.49, 1.35, 1.54, 1.23, 1.44, 1.22, 1.19, 1.19],
    color: '#15803d',
    marker: 'square',
    bwDash: '2 3',
    bwStroke: '#3f3f46',
    bwStrokeWidth: 2.1,
  },
  {
    name: 'USA',
    values: [0.78, 1.15, 1.15, 1.02, 1.15, 1.09, 1.09, 1.09, 1.09, 1.09, 1.09],
    color: '#d97706',
    marker: 'cross',
    bwDash: '8 3 2 3',
    bwStroke: '#52525b',
    bwStrokeWidth: 1.9,
  },
];

export const BANANA_PRICES_CHART_DATA: ChartDataSpec = {
  title: BANANA_PRICES_TITLE,
  unit: 'US$/kg',
  labels: BANANA_PRICES_YEARS,
  series: BANANA_PRICES_SERIES.map(({ name, values, color }) => ({
    name,
    values,
    color,
  })),
};

export function formatBananaPrice(val: number): string {
  return `$${val.toFixed(2)}`;
}

export const BANANA_PRICES_TOPIC: TopicSpec = {
  id: 'banana-prices-line-chart',
  title: 'Đường: Giá chuối 4 nước',
  prompt:
    'The graph below gives information about the price of bananas in four countries between 1994 and 2004. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.',
  mode: 'line_chart',
  category: 'line_chart',
  processSubType: null,
  defaultChartTheme: 'color',
  grammarTag: 'Line Graph · Quá khứ đơn, Đỉnh/Đáy & Điểm cắt',
  theme: { sky: '#f4f2ee', ground: '#e8e2d8', groundShape: 'rect' },
  chartData: BANANA_PRICES_CHART_DATA,
  overviewHints: [
    'Xu hướng chung: prices fluctuated across all 4 countries (1994 → 2004); Japan & USA ended slightly higher, France & Germany ended lower',
    'Nổi bật nhất: Japan was most expensive (peak $2.85 in 1995), USA was cheapest almost throughout ($1.09 from 1999–2004)',
  ],
  overviewSample:
    'Overall, banana prices fluctuated considerably across all four nations, with Japan experiencing the sharpest swings. Although Japan and the USA ended the period slightly above their initial levels, prices in France and Germany were lower in 2004 than in 1994; throughout nearly the entire decade, bananas were most expensive in Japan and least costly in the USA.',
  body1:
    'Nhóm cao nhất & thấp nhất (Japan & USA): Japan khởi đầu $1.88 (1994), vọt lên đỉnh $2.85 (1995), tụt đáy $1.60 (2001) rồi hồi phục lên $2.57 (2004). USA thấp hơn hẳn, mở đầu $0.78 và ổn định tại $1.09 (~$1.10) từ 1999–2004.',
  body2:
    'Nhóm châu Âu (France & Germany): France giữ nguyên $1.68 (1994–1997), vượt Japan năm 2001 ($1.78 vs $1.60), rơi xuống đáy $1.00 năm 2003 rồi bật lại $1.58 (2004). Germany dao động $1.22–$1.54 và ổn định ở $1.19 cuối kỳ.',
  isCustom: true,
  steps: [
    {
      id: 1,
      label: 'Japan Peak (1995)',
      vi: 'Đỉnh cao nhất toàn biểu đồ: Japan vọt từ $1.88 (1994) lên $2.85/kg năm 1995',
      pos: [0, 0, 0],
      highlight: { badge: 'Peak', seriesIndices: [0], labelIndices: [0, 1] },
      verbs: ['surged to a peak of', 'jumped sharply from ... to ...'],
      synonyms: ['reached the highest point = peaked at / hit a high of', 'rose quickly = surged / climbed steeply'],
      chunks: ['After starting at $1.88/kg,', 'surged to a peak of $2.85/kg', 'the highest price on the chart'],
      grammarTip: 'Dùng "before + V-ing" ("before surging to a peak of $2.85/kg") để ghép 2 mốc 1994–1995 thành một câu mượt.',
      sampleHtml:
        '<span class="conn-hl">Looking first at Japan,</span> banana prices started at $1.88/kg in 1994 <span class="verb-hl">before surging to a peak</span> of $2.85/kg in 1995.',
      parts: [],
    },
    {
      id: 2,
      label: '2001 Crossover (FR > JP)',
      vi: 'Điểm cắt quan trọng nhất: Năm 2001, France ($1.78) lần duy nhất vượt Japan ($1.60)',
      pos: [0, 0, 0],
      highlight: { badge: 'Crossover', seriesIndices: [0, 1], labelIndices: [7] },
      verbs: ['briefly overtook Japan', 'fell to a low of $1.60'],
      synonyms: ['went higher than = overtook / surpassed', 'dropped sharply = dipped / plummeted'],
      chunks: ['the only year when', 'briefly overtook Japan', 'at $1.78 compared with $1.60'],
      grammarTip: 'Khi hai đường cắt nhau trong Line Graph, hãy luôn nêu rõ cả hai số liệu và nhấn mạnh "briefly" hoặc "temporarily".',
      sampleHtml:
        '<span class="conn-hl">Notably, in 2001,</span> France rose to $1.78/kg and <span class="verb-hl">briefly overtook</span> Japan, which dropped to its lowest figure of $1.60/kg.',
      parts: [],
    },
    {
      id: 3,
      label: 'France Trough (2003)',
      vi: 'Cú rơi mạnh nhất: France tụt từ $1.63 (2002) xuống đáy $1.00/kg năm 2003',
      pos: [0, 0, 0],
      highlight: { badge: 'Trough', seriesIndices: [1, 2, 3], labelIndices: [8, 9] },
      verbs: ['plummeted to a trough of', 'fell below both Germany and the USA'],
      synonyms: ['dropped to the lowest point = hit a trough of / bottomed out at', 'went under = fell below'],
      chunks: ['plummeted to just $1.00/kg', 'even cheaper than the USA', 'before rebounding sharply'],
      grammarTip: 'So sánh chéo với Germany ($1.19) và USA ($1.09) năm 2003 sẽ ăn tối đa điểm Comparison.',
      sampleHtml:
        '<span class="conn-hl">Two years later,</span> prices in France <span class="verb-hl">hit a trough</span> of exactly $1.00/kg, falling below both Germany ($1.19) and the USA ($1.09).',
      parts: [],
    },
    {
      id: 4,
      label: 'Japan Recovery (2004)',
      vi: 'Hồi phục cuối kỳ: Japan bật tăng lại lên $2.57/kg năm 2004, France lên lại $1.58',
      pos: [0, 0, 0],
      highlight: { badge: 'Recovery', seriesIndices: [0, 1], labelIndices: [9, 10] },
      verbs: ['made a strong recovery', 'rebounded to finish at'],
      synonyms: ['rose back up = rebounded / recovered', 'ended at = finished the period at'],
      chunks: ['by the final year', 'more than double Germany’s price', 'significantly above its 1994 level'],
      grammarTip: 'Dùng "more than double" để so sánh Japan ($2.57) với Germany ($1.19) và USA ($1.09) năm 2004.',
      sampleHtml:
        '<span class="conn-hl">By 2004,</span> Japan <span class="verb-hl">rebounded strongly</span> to $2.57/kg — more than double the figures recorded in Germany ($1.19) and the USA ($1.09).',
      parts: [],
    },
    {
      id: 5,
      label: 'USA Stability (1999–2004)',
      vi: 'Mốc ổn định dài nhất: USA giữ nguyên $1.09 (~$1.10) suốt 6 năm từ 1999 đến 2004',
      pos: [0, 0, 0],
      highlight: { badge: 'Stability', seriesIndices: [3], labelIndices: [5, 6, 7, 8, 9, 10] },
      verbs: ['remained completely stable at', 'plateaued at $1.09/kg'],
      synonyms: ['stayed the same = remained unchanged / plateaued / held steady', 'cheap = least costly / modest'],
      chunks: ['over the final six years', 'from 1999 onwards', 'the most affordable market overall'],
      grammarTip: 'Đừng quên cấu trúc "plateaued at" hoặc "remained flat at" khi đường đi ngang liên tục nhiều năm.',
      sampleHtml:
        '<span class="conn-hl">In sharp contrast,</span> banana prices in the USA rose from $0.78/kg in 1994 and <span class="verb-hl">remained completely flat</span> at $1.09/kg from 1999 through 2004.',
      parts: [],
    },
  ],
};
