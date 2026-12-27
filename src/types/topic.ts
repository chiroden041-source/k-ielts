export type TopicMode =
  | 'linear'
  | 'cycle'
  | 'diagram'
  | 'map'
  | 'line_chart'
  | 'bar_chart'
  | 'pie_chart'
  | 'table'
  | 'mixed_chart';

export type TopicCategory =
  | 'process'
  | 'maps'
  | 'line_chart'
  | 'bar_chart'
  | 'pie_chart'
  | 'table'
  | 'mixed_chart';

export type ProcessSubType = 'manufacturing' | 'natural' | 'diagram_evolution';

export type ChartKind = 'line_chart' | 'bar_chart' | 'pie_chart' | 'table';

export type MapViewMode = 'before' | 'after' | 'diff';

export type MapLabelStyle = 'floor' | 'floating';

export type MapLayoutMode = 'horizontal' | 'vertical';

export type ChangeType = 'removed' | 'added' | 'expanded' | 'unchanged';

export type MapStage = 'before' | 'after' | 'both' | 'kept';

export interface MapLabelSpec {
  text: string;
  pos: [number, number, number];
  width?: number;
  depth?: number;
  rotateVertical?: boolean;
  mapState: 'before' | 'after' | 'both';
  changeType: ChangeType;
  stepId?: number;
}

export interface ScaleBarSpec {
  present: boolean;
  totalLabel: string;
  segments: number;
  worldUnits: number;
}

export type MapLegendStyle = 'dashed' | 'solid' | 'double_line' | 'water_zone';

export interface MapLegendItem {
  label: string;
  style: MapLegendStyle;
  color: string;
}

export type MapPathKind =
  | 'footpath'
  | 'vehicle_track'
  | 'road'
  | 'river'
  | 'swimming_boundary';

export interface MapPathSpec {
  kind: MapPathKind;
  points: Array<[number, number]>;
  closed?: boolean;
  width?: number;
  mapStage?: MapStage;
}

export type GroundShape = 'rect' | 'round' | 'water' | 'map';

export type GeoKind =
  | 'box'
  | 'cylinder'
  | 'sphere'
  | 'capsule'
  | 'cone'
  | 'torus'
  | 'ring'
  | 'octahedron'
  | 'dome'
  | 'prism'
  | 'rounded_box'
  | 'tapered_cylinder'
  | 'ellipsoid'
  | 'curved_tube'
  | 'glass_container'
  | 'gear'
  | 'steam_puff'
  | 'droplet';

export type PartAnimKind =
  | 'none'
  | 'spin'
  | 'bob'
  | 'sway'
  | 'flow'
  | 'pulse'
  | 'rise'
  | 'flow_drop';

export type MaterialKind =
  | 'leaf_fresh'
  | 'leaf_dry'
  | 'tea_ripe'
  | 'wood'
  | 'metal'
  | 'sun_fire'
  | 'water'
  | 'ceramic_stone'
  | 'paper_pack';

export type PropKind =
  | 'pineapple'
  | 'bottle'
  | 'jar'
  | 'cup'
  | 'flask'
  | 'truck'
  | 'ship'
  | 'faucet_pipe'
  | 'fruit_round'
  | 'leaf_cluster'
  | 'brick'
  | 'crate_box';

export type ActionKind =
  | 'sun_rays'
  | 'water_wash'
  | 'stir_mix'
  | 'pour_add'
  | 'feed_machine'
  | 'heat_steam'
  | 'transport_move'
  | 'grow_mature'
  | 'cut_slice'
  | 'press_crush'
  | 'ferment_bubble'
  | 'pack_seal';

export interface ActionSpec {
  type: ActionKind;
  targetProp?: PropKind;
  color?: string;
  intensity?: number;
}

export type InputVisualType = 'liquid' | 'powder' | 'solid' | 'gas';

export interface StepInputSpec {
  name: string;
  amount?: string;
  visualType: InputVisualType;
  color: string;
}

export interface PartSpec {
  geo: GeoKind;
  prop?: PropKind;
  p: [number, number, number];
  s: [number, number, number];
  r?: [number, number, number];
  topR?: number;
  bottomR?: number;
  points?: Array<[number, number, number]>;
  layer?: 'shell' | 'inner' | 'detail';
  material?: MaterialKind;
  color?: string;
  c?: string;
  hex?: string;
  metalness?: number;
  roughness?: number;
  opacity?: number;
  emissive?: string;
  mapStage?: MapStage;
  anim?: PartAnimKind;
}

export interface ChartSeriesSpec {
  name: string;
  values: number[];
  color?: string;
}

export interface ChartDataBase {
  kind?: ChartKind;
  title?: string;
  unit?: string;
  labels: string[];
  series: ChartSeriesSpec[];
}

export interface ChartDataSpec extends ChartDataBase {
  secondaryChart?: ChartDataBase;
}

export interface StepHighlightSpec {
  badge?: string;
  seriesIndices?: number[];
  labelIndices?: number[];
  cells?: Array<[number, number]>; // [rowIndex (series), colIndex (label)]
  chartPanel?: 'primary' | 'secondary';
}

export interface StepSpec {
  id: number;
  label: string;
  vi: string;
  pos: [number, number, number];
  camOffset?: [number, number, number];
  mapStage?: MapStage;
  changeType?: ChangeType;
  highlight?: StepHighlightSpec;
  verbs: string[];
  synonyms: string[];
  chunks: string[];
  grammarTip: string;
  sampleHtml: string;
  diffSummary?: string;
  detailParts?: PartSpec[];
  actions?: ActionSpec[];
  inputs?: StepInputSpec[];
  conditions?: string[];
  parts: PartSpec[];
}

export interface ConnectorSpec {
  from: number;
  to: number;
  color?: string;
  curved?: boolean;
  height?: number;
}

export interface ThemeSpec {
  sky: string;
  ground: string;
  groundShape?: GroundShape;
}

export type AmbientLifeKind = 'pedestrians' | 'students' | 'cars' | 'boats' | 'animals';

export interface AmbientLifeCounts {
  pedestrians?: number;
  students?: number;
  cars?: number;
  boats?: number;
  animals?: number;
}

export interface AmbientLifeSpec {
  before?: AmbientLifeCounts;
  after?: AmbientLifeCounts;
}

export type ChartThemeMode = 'bw' | 'color';

export interface TopicSpec {
  id: string;
  title: string;
  prompt: string;
  mode: TopicMode;
  category?: TopicCategory;
  processSubType?: ProcessSubType | null;
  grammarTag: string;
  theme: ThemeSpec;
  mapYears?: [string, string];
  ambientLife?: AmbientLifeSpec;
  chartData?: ChartDataSpec;
  defaultChartTheme?: ChartThemeMode;
  overviewHints?: string[];
  overviewSample?: string;
  /** @deprecated Legacy single-string overview kept optional for backward compatibility */
  overview?: string;
  body1: string;
  body2: string;
  steps: StepSpec[];
  connectors?: ConnectorSpec[];
  envParts?: PartSpec[];
  mapLabels?: MapLabelSpec[];
  scaleBar?: ScaleBarSpec;
  mapLegend?: MapLegendItem[];
  paths?: MapPathSpec[];
  sourceImage?: string;
  isCustom?: boolean;
}

export interface ResculptResult {
  steps: Array<{
    id: number;
    pos?: [number, number] | [number, number, number];
    changeType?: ChangeType;
    diffSummary?: string;
    parts: PartSpec[];
    detailParts?: PartSpec[];
    actions?: ActionSpec[];
    inputs?: StepInputSpec[];
    conditions?: string[];
  }>;
  connectors?: ConnectorSpec[];
  envParts?: PartSpec[];
  mapLabels?: MapLabelSpec[];
  scaleBar?: ScaleBarSpec;
  mapLegend?: MapLegendItem[];
  paths?: MapPathSpec[];
}

export interface GradeFeedback {
  band: string;
  grammarFixes: string[];
  vocabUpgrades: string[];
  improvedSentence: string;
  explanation: string;
}

export interface OverviewGradeFeedback {
  band: string;
  hasKeyPoints: boolean;
  tenseCheck: string;
  noSpecificNumbers: boolean;
  checklistNote: string;
  improvedOverview: string;
  explanation: string;
}

export interface CriterionScore {
  score: string;
  comment: string;
}

export interface FullEssayFeedback {
  overallBand: string;
  taskAchievement: CriterionScore;
  coherenceCohesion: CriterionScore;
  lexicalResource: CriterionScore;
  grammaticalRange: CriterionScore;
  strengths: string[];
  actionableFixes: string[];
  improvedEssay: string;
}

export interface HighlightToken {
  kind: 'text' | 'verb' | 'conn';
  text: string;
}
