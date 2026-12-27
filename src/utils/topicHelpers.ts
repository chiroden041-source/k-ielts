import type {
  ActionKind,
  ActionSpec,
  AmbientLifeCounts,
  AmbientLifeSpec,
  ChartDataBase,
  ChartDataSpec,
  ChartKind,
  ChartThemeMode,
  ChangeType,
  ConnectorSpec,
  GeoKind,
  HighlightToken,
  InputVisualType,
  MapLabelSpec,
  MapLayoutMode,
  MapLegendItem,
  MapLegendStyle,
  MapPathKind,
  MapPathSpec,
  MapStage,
  MapViewMode,
  MaterialKind,
  PartAnimKind,
  PartSpec,
  ProcessSubType,
  PropKind,
  ResculptResult,
  ScaleBarSpec,
  StepHighlightSpec,
  StepInputSpec,
  StepSpec,
  TopicCategory,
  TopicMode,
  TopicSpec,
} from '../types/topic';

export const VALID_CHANGE_TYPES = new Set<ChangeType>([
  'removed',
  'added',
  'expanded',
  'unchanged',
]);

export const CHANGE_TYPE_META: Record<
  ChangeType,
  { color: string; hex: number; labelVi: string; shortEn: string }
> = {
  removed: { color: '#dc2626', hex: 0xdc2626, labelVi: 'Phá bỏ / thay thế', shortEn: 'Removed' },
  added: { color: '#16a34a', hex: 0x16a34a, labelVi: 'Xây mới', shortEn: 'Added' },
  expanded: { color: '#f59e0b', hex: 0xf59e0b, labelVi: 'Mở rộng / cải tạo', shortEn: 'Expanded' },
  unchanged: { color: '#94a3b8', hex: 0x94a3b8, labelVi: 'Giữ nguyên', shortEn: 'Unchanged' },
};

export function inferStepChangeType(step: Pick<StepSpec, 'changeType' | 'mapStage' | 'label' | 'vi'>): ChangeType {
  if (step.changeType && VALID_CHANGE_TYPES.has(step.changeType)) {
    return step.changeType;
  }
  const combined = `${step.label ?? ''} ${step.vi ?? ''}`.toLowerCase();
  if (/mở rộng|cải tạo|di dời|expanded|extended|converted|enlarged|redeveloped/.test(combined)) {
    return 'expanded';
  }
  if (step.mapStage === 'before') return 'removed';
  if (step.mapStage === 'after') return 'added';
  return 'unchanged';
}

export function sanitizeMapLabels(raw: unknown): MapLabelSpec[] {
  if (!Array.isArray(raw)) return [];
  const out: MapLabelSpec[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const text = typeof obj.text === 'string' ? obj.text.trim() : '';
    if (!text) continue;
    const stateRaw = typeof obj.mapState === 'string' ? obj.mapState.toLowerCase() : 'both';
    const mapState: MapLabelSpec['mapState'] =
      stateRaw === 'before' || stateRaw === 'after' || stateRaw === 'both' ? stateRaw : 'both';
    const ctRaw = typeof obj.changeType === 'string' ? (obj.changeType.toLowerCase() as ChangeType) : undefined;
    const changeType: ChangeType =
      ctRaw && VALID_CHANGE_TYPES.has(ctRaw)
        ? ctRaw
        : mapState === 'before'
          ? 'removed'
          : mapState === 'after'
            ? 'added'
            : 'unchanged';
    const rawPos = Array.isArray(obj.pos) ? obj.pos : [0, 0.24, 0];
    const isTwoTuple = rawPos.length === 2;
    const px = Number.isFinite(Number(rawPos[0])) ? Number(rawPos[0]) : 0;
    const py = isTwoTuple
      ? 0.24
      : Number.isFinite(Number(rawPos[1]))
        ? Math.max(0.14, Number(rawPos[1]))
        : 0.24;
    const pzRaw = isTwoTuple ? rawPos[1] : rawPos[2];
    const pz = Number.isFinite(Number(pzRaw)) ? Number(pzRaw) : 0;
    const pos: [number, number, number] = [px, py, pz];

    const isCompactLandmark = /\bbus\s*stop\b/i.test(text);
    const widthNum = Number(obj.width);
    const depthNum = Number(obj.depth);
    let width = Number.isFinite(widthNum) && widthNum > 0
      ? Math.min(18, Math.max(0.45, widthNum))
      : undefined;
    let depth = Number.isFinite(depthNum) && depthNum > 0
      ? Math.min(16, Math.max(0.4, depthNum))
      : undefined;

    if (isCompactLandmark) {
      width = width !== undefined ? Math.min(1.6, width) : 1.45;
      depth = depth !== undefined ? Math.min(0.6, depth) : 0.55;
    }

    const mustRotateVertical =
      width !== undefined && depth !== undefined && depth > width * 1.25;
    const rotateVertical = mustRotateVertical
      ? true
      : typeof obj.rotateVertical === 'boolean'
        ? obj.rotateVertical
        : width !== undefined && depth !== undefined && depth > width * 1.15
          ? true
          : undefined;

    const stepId =
      typeof obj.stepId === 'number' && Number.isFinite(obj.stepId) && obj.stepId > 0
        ? Math.floor(obj.stepId)
        : undefined;
    out.push({
      text,
      pos,
      ...(width !== undefined ? { width } : {}),
      ...(depth !== undefined ? { depth } : {}),
      ...(rotateVertical !== undefined ? { rotateVertical } : {}),
      mapState,
      changeType,
      stepId,
    });
  }
  return out;
}

const VALID_LEGEND_STYLES = new Set<MapLegendStyle>([
  'dashed',
  'solid',
  'double_line',
  'water_zone',
]);

const DEFAULT_LEGEND_COLORS: Record<MapLegendStyle, string> = {
  dashed: '#b45309',
  solid: '#475569',
  double_line: '#334155',
  water_zone: '#38bdf8',
};

export function sanitizeScaleBar(raw: unknown): ScaleBarSpec | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  if (obj.present !== true) return undefined;
  const totalLabel =
    typeof obj.totalLabel === 'string' && obj.totalLabel.trim()
      ? obj.totalLabel.trim()
      : '100 Metres';
  const segNum = Number(obj.segments);
  const segments =
    Number.isFinite(segNum) && segNum >= 2
      ? Math.max(2, Math.min(6, Math.round(segNum)))
      : 2;
  const wuNum = Number(obj.worldUnits);
  const worldUnits =
    Number.isFinite(wuNum) && wuNum > 0
      ? Math.min(14, Math.max(2.0, wuNum))
      : 6.0;
  return {
    present: true,
    totalLabel,
    segments,
    worldUnits,
  };
}

export function sanitizeMapLegend(raw: unknown): MapLegendItem[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const out: MapLegendItem[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const label = typeof obj.label === 'string' ? obj.label.trim() : '';
    if (!label) continue;
    const key = label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const styleRaw =
      typeof obj.style === 'string' ? (obj.style.toLowerCase() as MapLegendStyle) : 'solid';
    const style: MapLegendStyle = VALID_LEGEND_STYLES.has(styleRaw) ? styleRaw : 'solid';
    const color = normalizeHexColor(obj.color, DEFAULT_LEGEND_COLORS[style]);
    out.push({ label, style, color });
  }
  return out.length > 0 ? out : undefined;
}

const VALID_PATH_KINDS = new Set<MapPathKind>([
  'footpath',
  'vehicle_track',
  'road',
  'river',
  'swimming_boundary',
]);

const DEFAULT_PATH_WIDTH: Record<MapPathKind, number> = {
  footpath: 0.36,
  vehicle_track: 0.72,
  road: 1.15,
  river: 1.5,
  swimming_boundary: 0.24,
};

export function sanitizeMapPaths(raw: unknown): MapPathSpec[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: MapPathSpec[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const kindRaw =
      typeof obj.kind === 'string' ? (obj.kind.toLowerCase() as MapPathKind) : 'footpath';
    const kind: MapPathKind = VALID_PATH_KINDS.has(kindRaw) ? kindRaw : 'footpath';

    const rawPts = Array.isArray(obj.points) ? obj.points : [];
    const points: Array<[number, number]> = [];
    for (const pt of rawPts) {
      if (!Array.isArray(pt) || pt.length < 2) continue;
      const x = Number(pt[0]);
      const z = Number(pt.length >= 3 ? pt[2] : pt[1]);
      if (Number.isFinite(x) && Number.isFinite(z)) {
        points.push([Number(x.toFixed(3)), Number(z.toFixed(3))]);
      }
    }
    if (points.length < 2) continue;

    const closed = Boolean(obj.closed) && points.length >= 3;
    const wNum = Number(obj.width);
    const width =
      Number.isFinite(wNum) && wNum > 0
        ? Math.min(3.2, Math.max(0.15, wNum))
        : DEFAULT_PATH_WIDTH[kind];
    const stageRaw =
      typeof obj.mapStage === 'string' ? (obj.mapStage.toLowerCase() as MapStage) : undefined;
    const mapStage =
      stageRaw && VALID_MAP_STAGES.has(stageRaw) ? stageRaw : undefined;

    out.push({
      kind,
      points,
      closed,
      width,
      ...(mapStage ? { mapStage } : {}),
    });
  }
  return out.length > 0 ? out : undefined;
}

export interface FootprintBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export function isPartWaterSurface(part: PartSpec): boolean {
  if (part.material === 'water') return true;
  const hex = normalizeHexColor(getPartRawColor(part), '');
  const rgb = hexToRgb(hex);
  if (!rgb) return false;
  const [r, , b] = rgb;
  return b > r + 24 && b > 110 && part.s[1] <= 0.45 && Math.max(part.s[0], part.s[2]) >= 2.2;
}

export function extractLandAndWaterZones(
  topic: Pick<TopicSpec, 'steps' | 'envParts' | 'paths'>,
  stage?: 'before' | 'after',
): { landBoxes: FootprintBox[]; waterBoxes: FootprintBox[] } {
  const landBoxes: FootprintBox[] = [];
  const waterBoxes: FootprintBox[] = [];

  const pushPartBox = (
    target: FootprintBox[],
    ox: number,
    oz: number,
    part: PartSpec,
    minPad = 0.25,
  ) => {
    const hx = Math.max(minPad, Math.abs(part.s[0]) * 0.5);
    const hz = Math.max(minPad, Math.abs(part.s[2]) * 0.5);
    const cx = ox + part.p[0];
    const cz = oz + part.p[2];
    if (!Number.isFinite(cx) || !Number.isFinite(cz)) return;
    target.push({
      minX: cx - hx,
      maxX: cx + hx,
      minZ: cz - hz,
      maxZ: cz + hz,
    });
  };

  for (const part of topic.envParts ?? []) {
    if (stage && !isStageVisible(part.mapStage, stage)) continue;
    if (isPartWaterSurface(part)) {
      pushPartBox(waterBoxes, 0, 0, part, 0.5);
    } else if (part.prop !== 'ship') {
      pushPartBox(landBoxes, 0, 0, part, 0.35);
    }
  }

  for (const step of topic.steps) {
    if (stage && !isStepVisibleInMapView(step, 'map', stage)) continue;
    for (const part of step.parts) {
      if (stage && !isPartVisibleInMapView(part, step, 'map', stage)) continue;
      if (part.prop === 'ship') continue;
      if (isPartWaterSurface(part)) {
        pushPartBox(waterBoxes, step.pos[0], step.pos[2], part, 0.5);
      } else {
        pushPartBox(landBoxes, step.pos[0], step.pos[2], part, 0.35);
      }
    }
  }

  for (const path of topic.paths ?? []) {
    if (stage && !isStageVisible(path.mapStage, stage)) continue;
    if (path.kind === 'river' || path.kind === 'swimming_boundary') continue;
    const halfW = Math.max(0.4, (path.width ?? 0.45) * 0.65);
    for (let i = 0; i < path.points.length; i++) {
      const [px, pz] = path.points[i];
      landBoxes.push({
        minX: px - halfW,
        maxX: px + halfW,
        minZ: pz - halfW,
        maxZ: pz + halfW,
      });
      if (i + 1 < path.points.length) {
        const [nx, nz] = path.points[i + 1];
        const mx = (px + nx) * 0.5;
        const mz = (pz + nz) * 0.5;
        landBoxes.push({
          minX: mx - halfW,
          maxX: mx + halfW,
          minZ: mz - halfW,
          maxZ: mz + halfW,
        });
      }
    }
  }

  return { landBoxes, waterBoxes };
}

export function isPointInBoxes(
  x: number,
  z: number,
  boxes: FootprintBox[],
  margin = 0,
): boolean {
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (
      x >= b.minX - margin &&
      x <= b.maxX + margin &&
      z >= b.minZ - margin &&
      z <= b.maxZ + margin
    ) {
      return true;
    }
  }
  return false;
}

export function isPointOnLandFootprint(
  x: number,
  z: number,
  landBoxes: FootprintBox[],
  margin = 0.5,
): boolean {
  return isPointInBoxes(x, z, landBoxes, margin);
}

export function clampShipToOpenWater(
  x: number,
  z: number,
  landBoxes: FootprintBox[],
  waterBoxes: FootprintBox[],
  bounds?: { halfW: number; halfD: number },
): { x: number; z: number; adjusted: boolean } | null {
  const insideBounds = (cx: number, cz: number) =>
    !bounds || (Math.abs(cx) <= bounds.halfW - 0.85 && Math.abs(cz) <= bounds.halfD - 0.85);
  const inWater = (cx: number, cz: number) =>
    waterBoxes.length === 0 || isPointInBoxes(cx, cz, waterBoxes, -0.45);
  const isValid = (cx: number, cz: number) =>
    insideBounds(cx, cz) &&
    inWater(cx, cz) &&
    !isPointOnLandFootprint(cx, cz, landBoxes, 0.65);

  if (isValid(x, z)) {
    return { x, z, adjusted: false };
  }

  let best: { x: number; z: number; dist: number } | null = null;
  const consider = (cx: number, cz: number) => {
    if (!isValid(cx, cz)) return;
    const dist = Math.hypot(cx - x, cz - z);
    if (!best || dist < best.dist) {
      best = { x: Number(cx.toFixed(3)), z: Number(cz.toFixed(3)), dist };
    }
  };

  // Search concentric rings around (x, z)
  const radii = [0.8, 1.4, 2.2, 3.2, 4.4, 5.8, 7.4, 9.2, 11.2];
  for (const r of radii) {
    for (let a = 0; a < 16; a++) {
      const ang = (a / 16) * Math.PI * 2;
      consider(x + Math.cos(ang) * r, z + Math.sin(ang) * r);
    }
  }

  // Also sample perimeter margins just inside every water box (helpful for coastal islands)
  for (const wb of waterBoxes) {
    const pad = 1.05;
    const xCoords = [
      wb.minX + pad,
      (wb.minX + wb.maxX) * 0.5,
      wb.maxX - pad,
      (wb.minX * 0.75 + wb.maxX * 0.25),
      (wb.minX * 0.25 + wb.maxX * 0.75),
    ];
    const zCoords = [
      wb.minZ + pad,
      (wb.minZ + wb.maxZ) * 0.5,
      wb.maxZ - pad,
      (wb.minZ * 0.75 + wb.maxZ * 0.25),
      (wb.minZ * 0.25 + wb.maxZ * 0.75),
    ];
    for (const cx of xCoords) {
      for (const cz of zCoords) {
        consider(cx, cz);
      }
    }
  }

  if (!best) return null;
  const chosen = best as { x: number; z: number; dist: number };
  return { x: chosen.x, z: chosen.z, adjusted: true };
}

export function formatMapStageLabel(stage: 'before' | 'after', yearLabel?: string): string {
  const prefix = stage === 'before' ? 'Before' : 'After';
  const trimmed = typeof yearLabel === 'string' ? yearLabel.trim() : '';
  if (!trimmed || trimmed.toLowerCase() === prefix.toLowerCase()) {
    return prefix;
  }
  return `${prefix} (${trimmed})`;
}

export interface FloatingMapItem {
  key: string;
  stage: 'before' | 'after';
  text: string;
  pos: [number, number, number];
  changeType: ChangeType;
  stepIndex: number; // -1 if unlinked
  stepNumber: number | null; // 1-based badge shown only on primary label for that step
}

/**
 * Builds a single unified, non-duplicated set of floating map labels for `Floating` mode:
 * renders concise `mapLabels` pills with color status dots and attaches a small step number
 * to the primary label of each step so big numbered pills never overlap mini labels.
 */
export function buildFloatingMapItems(
  topic: Pick<TopicSpec, 'mode' | 'steps' | 'mapLabels'>,
  mapView: MapViewMode,
): FloatingMapItem[] {
  if (topic.mode !== 'map') return [];

  const stages: Array<'before' | 'after'> =
    mapView === 'diff' ? ['before', 'after'] : [mapView === 'after' ? 'after' : 'before'];

  const stepIndexById = new Map<number, number>();
  topic.steps.forEach((st, idx) => stepIndexById.set(st.id, idx));

  const out: FloatingMapItem[] = [];

  for (const stage of stages) {
    const rawLabels =
      topic.mapLabels && topic.mapLabels.length > 0
        ? topic.mapLabels.filter((lbl) => lbl.mapState === 'both' || lbl.mapState === stage)
        : topic.steps
            .filter((st) => isStepVisibleInMapView(st, 'map', stage))
            .map((st) => ({
              text: st.label,
              pos: [st.pos[0], 0.24, st.pos[2]] as [number, number, number],
              mapState: (st.mapStage === 'before' || st.mapStage === 'after' ? st.mapStage : 'both') as
                | 'before'
                | 'after'
                | 'both',
              changeType: inferStepChangeType(st),
              stepId: st.id,
            }));

    const resolved = rawLabels.map((lbl, idx) => {
      let linkedIdx = lbl.stepId ? (stepIndexById.get(lbl.stepId) ?? -1) : -1;
      if (linkedIdx < 0) {
        const norm = lbl.text.trim().toLowerCase();
        linkedIdx = topic.steps.findIndex((st) => {
          if (!isStepVisibleInMapView(st, 'map', stage)) return false;
          const sl = st.label.toLowerCase();
          return sl === norm || sl.includes(norm) || norm.includes(sl);
        });
      }
      return { lbl, idx, linkedIdx };
    });

    // Pick ONE primary label per stepIndex on this stage to carry the compact step number badge
    const primaryKeyByStep = new Map<number, number>();
    resolved.forEach(({ lbl, idx, linkedIdx }) => {
      if (linkedIdx < 0) return;
      const stepLabel = (topic.steps[linkedIdx]?.label ?? '').toLowerCase();
      const lblLower = lbl.text.trim().toLowerCase();
      const exactMatch = stepLabel === lblLower || stepLabel.includes(lblLower);
      if (!primaryKeyByStep.has(linkedIdx) || exactMatch) {
        // Keep exact/title match if found, otherwise keep first occurrence
        const prevIdx = primaryKeyByStep.get(linkedIdx);
        if (prevIdx === undefined || exactMatch) {
          primaryKeyByStep.set(linkedIdx, idx);
        }
      }
    });

    resolved.forEach(({ lbl, idx, linkedIdx }) => {
      const isPrimary = linkedIdx >= 0 && primaryKeyByStep.get(linkedIdx) === idx;
      out.push({
        key: `${stage}-${idx}`,
        stage,
        text: lbl.text,
        pos: lbl.pos,
        changeType: lbl.changeType,
        stepIndex: linkedIdx,
        stepNumber: isPrimary ? linkedIdx + 1 : null,
      });
    });
  }

  return out;
}

export interface DualMapLayoutResult {
  layout: MapLayoutMode;
  gap: number;
  beforeOffset: [number, number];
  afterOffset: [number, number];
}

export function computeDualMapLayout(
  mapWidth: number,
  mapDepth: number,
  preferredLayout?: MapLayoutMode,
): DualMapLayoutResult {
  const safeW = Math.max(8, Number.isFinite(mapWidth) ? mapWidth : 18.2);
  const safeD = Math.max(6, Number.isFinite(mapDepth) ? mapDepth : 14.2);
  const layout: MapLayoutMode =
    preferredLayout ?? (safeW > safeD * 1.45 ? 'vertical' : 'horizontal');
  if (layout === 'vertical') {
    const gap = Math.max(5.2, safeD * 0.28);
    const halfSpan = safeD / 2 + gap;
    return {
      layout,
      gap,
      beforeOffset: [0, -halfSpan],
      afterOffset: [0, halfSpan],
    };
  }
  const gap = Math.max(4.5, safeW * 0.22);
  const halfSpan = safeW / 2 + gap;
  return {
    layout,
    gap,
    beforeOffset: [-halfSpan, 0],
    afterOffset: [halfSpan, 0],
  };
}

export function measureMapFootprint(
  topic: Pick<TopicSpec, 'steps' | 'envParts' | 'mapLabels' | 'paths'>,
): { mapW: number; mapD: number } {
  let maxAbsX = 8.4;
  let maxAbsZ = 6.4;
  const expand = (x: number, z: number, padX: number, padZ: number) => {
    if (Number.isFinite(x)) maxAbsX = Math.max(maxAbsX, Math.abs(x) + padX);
    if (Number.isFinite(z)) maxAbsZ = Math.max(maxAbsZ, Math.abs(z) + padZ);
  };
  topic.steps.forEach((s) => {
    expand(s.pos[0], s.pos[2], 2.2, 2.0);
    s.parts.forEach((p) => {
      expand(
        s.pos[0] + p.p[0],
        s.pos[2] + p.p[2],
        Math.abs(p.s[0]) * 0.55 + 0.8,
        Math.abs(p.s[2]) * 0.55 + 0.8,
      );
    });
  });
  (topic.envParts ?? []).forEach((p) => {
    expand(p.p[0], p.p[2], Math.abs(p.s[0]) * 0.5 + 0.4, Math.abs(p.s[2]) * 0.5 + 0.4);
  });
  (topic.mapLabels ?? []).forEach((lbl) => {
    expand(lbl.pos[0], lbl.pos[2], (lbl.width ?? 2.4) * 0.5 + 0.6, (lbl.depth ?? 1.6) * 0.5 + 0.6);
  });
  (topic.paths ?? []).forEach((path) => {
    const pad = (path.width ?? 0.5) * 0.5 + 0.5;
    path.points.forEach(([px, pz]) => {
      expand(px, pz, pad, pad);
    });
  });
  return {
    mapW: Math.max(18.2, Math.min(34, maxAbsX * 2)),
    mapD: Math.max(14.2, Math.min(28, maxAbsZ * 2)),
  };
}

export function resolveEffectiveMapLayout(
  topic: Pick<TopicSpec, 'mode' | 'steps' | 'envParts' | 'mapLabels'> | null | undefined,
  preferredLayout?: MapLayoutMode,
): MapLayoutMode {
  if (preferredLayout) return preferredLayout;
  if (!topic || topic.mode !== 'map') return 'horizontal';
  const { mapW, mapD } = measureMapFootprint(topic);
  return computeDualMapLayout(mapW, mapD).layout;
}

const VALID_PROPS = new Set<PropKind>([
  'pineapple',
  'bottle',
  'jar',
  'cup',
  'flask',
  'truck',
  'ship',
  'faucet_pipe',
  'fruit_round',
  'leaf_cluster',
  'brick',
  'crate_box',
]);

const VALID_ACTIONS = new Set<ActionKind>([
  'sun_rays',
  'water_wash',
  'stir_mix',
  'pour_add',
  'feed_machine',
  'heat_steam',
  'transport_move',
  'grow_mature',
  'cut_slice',
  'press_crush',
  'ferment_bubble',
  'pack_seal',
]);

const VALID_GEOS = new Set<GeoKind>([
  'box',
  'cylinder',
  'sphere',
  'capsule',
  'cone',
  'torus',
  'ring',
  'octahedron',
  'dome',
  'prism',
  'rounded_box',
  'tapered_cylinder',
  'ellipsoid',
  'curved_tube',
  'glass_container',
  'gear',
  'steam_puff',
  'droplet',
]);

const VALID_MODES = new Set<TopicMode>([
  'linear',
  'cycle',
  'diagram',
  'map',
  'line_chart',
  'bar_chart',
  'pie_chart',
  'table',
  'mixed_chart',
]);
const VALID_CHART_KINDS = new Set<ChartKind>(['line_chart', 'bar_chart', 'pie_chart', 'table']);
const CHART_PALETTE = ['#b83b1a', '#0284c7', '#15803d', '#d97706', '#7c3aed', '#0d9488'];

const VALID_CATEGORIES = new Set<TopicCategory>([
  'process',
  'maps',
  'line_chart',
  'bar_chart',
  'pie_chart',
  'table',
  'mixed_chart',
]);
const VALID_PROCESS_SUBTYPES = new Set<ProcessSubType>([
  'manufacturing',
  'natural',
  'diagram_evolution',
]);

export function isChartMode(mode: TopicMode): boolean {
  return (
    mode === 'line_chart' ||
    mode === 'bar_chart' ||
    mode === 'pie_chart' ||
    mode === 'table' ||
    mode === 'mixed_chart'
  );
}

/**
 * Backward-compatible classifier that ensures every built-in topic, newly generated AI topic,
 * and legacy localStorage entry resolves to one of the 7 Task 1 categories (and a Process subtype when applicable).
 */
export function normalizeTopicCategory(
  topic: Pick<TopicSpec, 'mode' | 'category' | 'processSubType' | 'title' | 'prompt' | 'grammarTag'>,
): { category: TopicCategory; processSubType: ProcessSubType | null } {
  let category: TopicCategory;
  if (topic.category && VALID_CATEGORIES.has(topic.category)) {
    category = topic.category;
  } else {
    switch (topic.mode) {
      case 'map':
        category = 'maps';
        break;
      case 'line_chart':
        category = 'line_chart';
        break;
      case 'bar_chart':
        category = 'bar_chart';
        break;
      case 'pie_chart':
        category = 'pie_chart';
        break;
      case 'table':
        category = 'table';
        break;
      case 'mixed_chart':
        category = 'mixed_chart';
        break;
      default:
        category = 'process';
        break;
    }
  }

  if (category !== 'process') {
    return { category, processSubType: null };
  }

  if (topic.processSubType && VALID_PROCESS_SUBTYPES.has(topic.processSubType)) {
    return { category, processSubType: topic.processSubType };
  }

  const text = `${topic.title} ${topic.prompt} ${topic.grammarTag}`.toLowerCase();
  if (
    topic.mode === 'diagram' ||
    /evolution|horse|stone tool|structure|how .* works|water heater|balloon|turbine|cấu tạo|nguyên lý|tiến hóa|sơ đồ/.test(
      text,
    )
  ) {
    return { category, processSubType: 'diagram_evolution' };
  }
  if (
    /life cycle|salmon|frog|butterfly|water cycle|carbon|nitrogen|natural|climate|vòng đời|tự nhiên|chu trình nước|cá hồi|sinh thái/.test(
      text,
    )
  ) {
    return { category, processSubType: 'natural' };
  }
  return { category, processSubType: 'manufacturing' };
}

export function getOverviewSample(topic: Pick<TopicSpec, 'overviewSample' | 'overview'>): string {
  return (topic.overviewSample ?? topic.overview ?? '').trim();
}

export function getOverviewHints(
  topic: Pick<TopicSpec, 'mode' | 'overviewHints' | 'steps' | 'mapYears' | 'chartData'>,
): string[] {
  const existing = (topic.overviewHints ?? []).map((h) => h.trim()).filter(Boolean);
  if (existing.length >= 2) return existing.slice(0, 2);

  const first = topic.steps[0]?.label ?? 'Start';
  const last = topic.steps[topic.steps.length - 1]?.label ?? 'End';
  if (topic.mode === 'map') {
    const years = topic.mapYears ? `${topic.mapYears[0]}–${topic.mapYears[1]}` : 'Before → After';
    const kept = topic.steps.find((s) => s.mapStage === 'kept' || s.mapStage === 'both')?.label ?? 'unchanged landmarks';
    return [
      `Xu hướng chính: rural / earlier layout (${years}) → developed modern layout`,
      `Điểm nổi bật: major redevelopment | Giữ nguyên: ${kept}`,
    ];
  }
  if (isChartMode(topic.mode)) {
    const seriesNames = topic.chartData?.series.map((s) => s.name).join(', ') || 'categories';
    return [
      `Xu hướng chung: compare overall upward / downward trends across ${seriesNames}`,
      `Nổi bật nhất: Highest: ${first} | Lowest / Biggest shift: ${last}`,
    ];
  }
  const kind = topic.mode === 'cycle' ? 'tuần hoàn' : topic.mode === 'diagram' ? 'sơ đồ cấu tạo' : 'tuyến tính';
  return [
    `Quy mô: ${topic.steps.length} bước / giai đoạn (${kind})`,
    `Start: ${first} → End: ${last}`,
  ];
}
const VALID_MAP_STAGES = new Set<MapStage>(['before', 'after', 'both', 'kept']);
const VALID_ANIMS = new Set<PartAnimKind>([
  'none',
  'spin',
  'bob',
  'sway',
  'flow',
  'pulse',
  'rise',
  'flow_drop',
]);

export interface MaterialVisual {
  color: string;
  roughness: number;
  metalness: number;
  emissive?: string;
  emissiveIntensity?: number;
}

export const DEFAULT_NEUTRAL_MATERIAL: MaterialVisual = {
  color: '#c7bfb3',
  roughness: 0.85,
  metalness: 0.05,
};

export const MATERIAL_PRESETS: Record<MaterialKind, MaterialVisual> = {
  leaf_fresh: { color: '#4d7c0f', roughness: 0.85, metalness: 0.02 },
  leaf_dry: { color: '#71793e', roughness: 0.9, metalness: 0.02 },
  tea_ripe: { color: '#5c3317', roughness: 0.9, metalness: 0.03 },
  wood: { color: '#a67449', roughness: 0.85, metalness: 0.03 },
  metal: { color: '#525a65', roughness: 0.4, metalness: 0.5 },
  sun_fire: {
    color: '#f59e0b',
    roughness: 0.55,
    metalness: 0.0,
    emissive: '#d97706',
    emissiveIntensity: 0.8,
  },
  water: { color: '#38bdf8', roughness: 0.2, metalness: 0.12 },
  ceramic_stone: { color: '#d6cfc4', roughness: 0.85, metalness: 0.04 },
  paper_pack: { color: '#efe6d5', roughness: 0.9, metalness: 0.02 },
};

const VALID_MATERIALS = new Set<MaterialKind>(
  Object.keys(MATERIAL_PRESETS) as MaterialKind[],
);

// Calm natural connector palette (zero purple/magenta/neon cycling)
const DEFAULT_CONNECTOR_PALETTE = ['#0284c7', '#65a30d', '#d97706', '#b83b1a'];

function toNum(value: unknown, fallback = 0): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function toVec3(value: unknown, fallback: [number, number, number]): [number, number, number] {
  if (!Array.isArray(value) || value.length < 3) return fallback;
  return [toNum(value[0], fallback[0]), toNum(value[1], fallback[1]), toNum(value[2], fallback[2])];
}

export function normalizeHexColor(value: unknown, fallback = '#c7bfb3'): string {
  if (typeof value !== 'string') return fallback;
  let cleaned = value.trim().replace(/^0x/i, '#');
  if (!cleaned) return fallback;
  if (!cleaned.startsWith('#') && /^[0-9a-fA-F]{3,6}$/.test(cleaned)) {
    cleaned = `#${cleaned}`;
  }
  const shortMatch = cleaned.match(/^#([0-9a-fA-F])([0-9a-fA-F])([0-9a-fA-F])$/);
  if (shortMatch) {
    return `#${shortMatch[1]}${shortMatch[1]}${shortMatch[2]}${shortMatch[2]}${shortMatch[3]}${shortMatch[3]}`.toLowerCase();
  }
  if (/^#[0-9a-fA-F]{6}$/.test(cleaned)) {
    return cleaned.toLowerCase();
  }
  return fallback;
}

function hexToRgb(hex: string): [number, number, number] | null {
  const norm = normalizeHexColor(hex, '');
  if (!norm || norm.length !== 7) return null;
  const r = parseInt(norm.slice(1, 3), 16);
  const g = parseInt(norm.slice(3, 5), 16);
  const b = parseInt(norm.slice(5, 7), 16);
  if (![r, g, b].every(Number.isFinite)) return null;
  return [r, g, b];
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  switch (max) {
    case rn:
      h = (gn - bn) / d + (gn < bn ? 6 : 0);
      break;
    case gn:
      h = (bn - rn) / d + 2;
      break;
    default:
      h = (rn - gn) / d + 4;
      break;
  }
  return [h * 60, s, l];
}

/**
 * Rejects purple, magenta, hot pink, and overly bright neon hues
 * so natural/low-poly Studio objects never look like rainbow toys.
 */
export function isUnnaturalNeonColor(hex: string): boolean {
  const rgb = hexToRgb(hex);
  if (!rgb) return false;
  const [h, s, l] = rgbToHsl(rgb[0], rgb[1], rgb[2]);
  // Purple, violet, magenta, hot pink band (roughly 255° - 348°)
  if (h >= 255 && h <= 348 && s > 0.24) return true;
  // Electric cyan/lime/neon saturation (allow warm amber/sun/fire around 18° - 56°)
  const isWarmSunBand = h >= 18 && h <= 56;
  if (!isWarmSunBand && s > 0.88 && l > 0.42 && l < 0.78) return true;
  return false;
}

export function isColorHarmoniousWithMaterial(hex: string, material: MaterialKind): boolean {
  const rgb = hexToRgb(hex);
  if (!rgb) return false;
  if (isUnnaturalNeonColor(hex)) return false;
  const [h, s, l] = rgbToHsl(rgb[0], rgb[1], rgb[2]);

  switch (material) {
    case 'leaf_fresh':
    case 'leaf_dry':
      // Must sit in natural green/olive/yellow-brown range (never bright blue/red)
      return s < 0.2 || (h >= 38 && h <= 155 && l >= 0.14 && l <= 0.72);
    case 'tea_ripe':
    case 'wood':
      // Warm earthy brown/tan/amber range
      return s < 0.18 || (h >= 10 && h <= 55 && l >= 0.12 && l <= 0.78);
    case 'sun_fire':
      // Warm yellow/amber/orange/red
      return h <= 62 || h >= 348;
    case 'water':
      // Cool blue/teal/slate range (neutral light foam also okay)
      return s < 0.15 || (h >= 175 && h <= 238);
    case 'metal':
      // Low saturation steel/iron/bronze/brass
      return s <= 0.38 || (h >= 25 && h <= 52 && s <= 0.55);
    case 'ceramic_stone':
      // Stone, clay, brick, concrete, and warm beach sand / terracotta
      return (
        (s <= 0.45 && l >= 0.2 && l <= 0.94) ||
        (h >= 18 && h <= 52 && l >= 0.36 && l <= 0.92 && s <= 0.98)
      );
    case 'paper_pack':
      // Light/warm neutral packaging, or calm earthy accent
      return l >= 0.35 && s <= 0.52;
  }
}

export function getPartRawColor(part: PartSpec): string {
  return part.color ?? part.c ?? part.hex ?? '';
}

export function resolvePartMaterialVisual(part: PartSpec): MaterialVisual {
  const preset =
    part.material && VALID_MATERIALS.has(part.material) ? MATERIAL_PRESETS[part.material] : undefined;
  const fallbackVisual = preset ?? DEFAULT_NEUTRAL_MATERIAL;
  const rawHex = normalizeHexColor(getPartRawColor(part), '');

  const validRaw =
    Boolean(rawHex) &&
    !isUnnaturalNeonColor(rawHex) &&
    (!part.material || !preset || isColorHarmoniousWithMaterial(rawHex, part.material));

  const resolvedColor = validRaw ? rawHex : fallbackVisual.color;
  const emissive = part.emissive
    ? normalizeHexColor(part.emissive, '')
    : preset?.emissive;

  return {
    color: resolvedColor,
    roughness: part.roughness ?? fallbackVisual.roughness,
    metalness: part.metalness ?? fallbackVisual.metalness,
    emissive: emissive || undefined,
    emissiveIntensity:
      emissive && part.material === 'sun_fire'
        ? preset?.emissiveIntensity ?? 0.8
        : emissive
          ? 0.55
          : 0,
  };
}

/**
 * Replaces the old rainbow palette fallback with deterministic semantic material resolution.
 * Never invents purple, pink, or bright neon colors for any 3D part.
 */
export function applySmartColorFallback(parts: PartSpec[]): PartSpec[] {
  if (parts.length === 0) return parts;
  return parts.map((part) => {
    const visual = resolvePartMaterialVisual(part);
    return {
      ...part,
      color: visual.color,
      c: visual.color,
      roughness: visual.roughness,
      metalness: visual.metalness,
      emissive: visual.emissive,
    };
  });
}

export function inferSmartAnim(part: PartSpec): PartAnimKind {
  if (part.anim && part.anim !== 'none') return part.anim;
  if (part.geo === 'gear') return 'spin';
  if (part.geo === 'steam_puff') return 'rise';
  if (part.geo === 'droplet') return 'flow_drop';
  if (part.material === 'sun_fire') return 'pulse';
  if (part.material === 'water' && part.p[1] > 0.25) return 'bob';
  if (
    part.material === 'leaf_fresh' &&
    part.s[1] > Math.max(part.s[0], part.s[2]) * 2.2
  ) {
    return 'sway';
  }
  const color = normalizeHexColor(getPartRawColor(part), '');
  const rgb = hexToRgb(color);
  if (rgb) {
    const [r, g, b] = rgb;
    // Elevated yellow/orange/red sphere or emissive heat -> pulse
    if (
      (part.geo === 'sphere' && part.p[1] >= 2.0 && r > 180 && g > 110 && b < 110) ||
      Boolean(part.emissive && part.emissive !== '#000000')
    ) {
      return 'pulse';
    }
    // Blue / translucent water / glass-like fluid -> bob
    if (
      (b > r + 35 && b > 140) ||
      (typeof part.opacity === 'number' && part.opacity < 0.85 && part.p[1] > 0.25)
    ) {
      return 'bob';
    }
    // Tall thin green stalk/reed -> sway
    if (g > r + 20 && g > b + 20 && part.s[1] > Math.max(part.s[0], part.s[2]) * 2.2) {
      return 'sway';
    }
  }
  // Cylindrical/torus roller or wheel horizontally oriented -> spin
  if (
    (part.geo === 'torus' || part.geo === 'cylinder') &&
    part.r &&
    Math.abs(part.r[2]) > 1.2 &&
    part.p[1] > 0.35 &&
    part.s[0] >= 0.35 &&
    part.s[0] <= 0.8
  ) {
    return 'spin';
  }
  return 'none';
}

function sanitizePart(raw: unknown): PartSpec | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const geoRaw = String(r.geo ?? 'box').toLowerCase() as GeoKind;
  const geo: GeoKind = VALID_GEOS.has(geoRaw) ? geoRaw : 'box';
  const mapStageRaw = typeof r.mapStage === 'string' ? (r.mapStage.toLowerCase() as MapStage) : undefined;
  const materialRaw =
    typeof r.material === 'string' ? (r.material.toLowerCase().trim() as MaterialKind) : undefined;
  const rawColor = r.color ?? r.c ?? r.hex;
  const normalizedColor =
    typeof rawColor === 'string' && rawColor.trim() ? normalizeHexColor(rawColor, '') : '';

  const part: PartSpec = {
    geo,
    p: toVec3(r.p, [0, 0.5, 0]),
    s: toVec3(r.s, [1, 1, 1]).map((v) => Math.max(0.03, Math.abs(v))) as [number, number, number],
    color: normalizedColor || undefined,
    c: normalizedColor || undefined,
  };
  const propRaw =
    typeof r.prop === 'string' ? (r.prop.toLowerCase().trim() as PropKind) : undefined;
  if (propRaw && VALID_PROPS.has(propRaw)) {
    part.prop = propRaw;
  }
  if (materialRaw && VALID_MATERIALS.has(materialRaw)) {
    part.material = materialRaw;
  }
  if (Array.isArray(r.r) && r.r.length >= 3) {
    part.r = toVec3(r.r, [0, 0, 0]);
  }
  if (typeof r.topR === 'number' && Number.isFinite(r.topR)) {
    part.topR = Math.min(2, Math.max(0.02, r.topR));
  }
  if (typeof r.bottomR === 'number' && Number.isFinite(r.bottomR)) {
    part.bottomR = Math.min(2, Math.max(0.02, r.bottomR));
  }
  if (Array.isArray(r.points) && r.points.length >= 2) {
    const pts = r.points
      .filter((pt): pt is unknown[] => Array.isArray(pt) && pt.length >= 3)
      .map((pt) => toVec3(pt, [0, 0, 0]));
    if (pts.length >= 2) part.points = pts.slice(0, 10);
  }
  if (r.layer === 'shell' || r.layer === 'inner' || r.layer === 'detail') {
    part.layer = r.layer;
  }
  if (typeof r.metalness === 'number' && Number.isFinite(r.metalness)) {
    part.metalness = Math.min(1, Math.max(0, r.metalness));
  }
  if (typeof r.roughness === 'number' && Number.isFinite(r.roughness)) {
    part.roughness = Math.min(1, Math.max(0.05, r.roughness));
  }
  if (typeof r.opacity === 'number' && Number.isFinite(r.opacity)) {
    part.opacity = Math.min(1, Math.max(0.08, r.opacity));
  }
  if (typeof r.emissive === 'string' && r.emissive.trim()) {
    const em = normalizeHexColor(r.emissive, '');
    if (em) part.emissive = em;
  }
  if (mapStageRaw && VALID_MAP_STAGES.has(mapStageRaw)) {
    part.mapStage = mapStageRaw;
  }
  const animRaw = typeof r.anim === 'string' ? (r.anim.toLowerCase() as PartAnimKind) : undefined;
  if (animRaw && VALID_ANIMS.has(animRaw)) {
    part.anim = animRaw;
  }
  return part;
}

function toStringArray(value: unknown, fallback: string[] = []): string[] {
  if (!Array.isArray(value)) return fallback;
  return value
    .map((item) => (typeof item === 'string' ? item.trim() : String(item ?? '').trim()))
    .filter((item) => item.length > 0);
}

function sanitizeActions(raw: unknown): ActionSpec[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const actions: ActionSpec[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const typeRaw = typeof obj.type === 'string' ? (obj.type.toLowerCase().trim() as ActionKind) : undefined;
    if (!typeRaw || !VALID_ACTIONS.has(typeRaw)) continue;
    const spec: ActionSpec = { type: typeRaw };
    const propRaw =
      typeof obj.targetProp === 'string' ? (obj.targetProp.toLowerCase().trim() as PropKind) : undefined;
    if (propRaw && VALID_PROPS.has(propRaw)) {
      spec.targetProp = propRaw;
    }
    if (typeof obj.color === 'string' && obj.color.trim()) {
      const hex = normalizeHexColor(obj.color, '');
      if (hex && !isUnnaturalNeonColor(hex)) {
        spec.color = hex;
      }
    }
    if (typeof obj.intensity === 'number' && Number.isFinite(obj.intensity)) {
      spec.intensity = Math.min(2, Math.max(0.2, obj.intensity));
    }
    actions.push(spec);
    if (actions.length >= 2) break;
  }
  return actions.length > 0 ? actions : undefined;
}

const VALID_INPUT_VISUAL_TYPES = new Set<InputVisualType>(['liquid', 'powder', 'solid', 'gas']);

const DEFAULT_INPUT_COLORS: Record<InputVisualType, string> = {
  liquid: '#38bdf8',
  powder: '#e7e5e4',
  solid: '#a67449',
  gas: '#cbd5e1',
};

export function sanitizeStepInputs(raw: unknown): StepInputSpec[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const result: StepInputSpec[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const name = typeof obj.name === 'string' ? obj.name.trim() : '';
    if (!name) continue;
    const vtRaw = typeof obj.visualType === 'string' ? (obj.visualType.toLowerCase().trim() as InputVisualType) : 'solid';
    const visualType: InputVisualType = VALID_INPUT_VISUAL_TYPES.has(vtRaw) ? vtRaw : 'solid';
    const rawColor = normalizeHexColor(obj.color, DEFAULT_INPUT_COLORS[visualType]);
    const color = isUnnaturalNeonColor(rawColor) ? DEFAULT_INPUT_COLORS[visualType] : rawColor;
    const amount = typeof obj.amount === 'string' && obj.amount.trim() ? obj.amount.trim() : undefined;
    result.push({ name, amount, visualType, color });
    if (result.length >= 4) break;
  }
  return result.length > 0 ? result : undefined;
}

export function sanitizeConditions(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const result: string[] = [];
  for (const item of raw) {
    const str = typeof item === 'string' ? item.trim() : String(item ?? '').trim();
    if (!str) continue;
    if (!result.includes(str)) result.push(str);
    if (result.length >= 4) break;
  }
  return result.length > 0 ? result : undefined;
}

export function formatInputSummaryLine(step: StepSpec): string | null {
  const parts: string[] = [];
  const inCount = step.inputs?.length ?? 0;
  if (inCount > 0) {
    parts.push(`+${inCount} nguyên liệu`);
  }
  if (step.conditions && step.conditions.length > 0) {
    parts.push(step.conditions[0]);
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}

/**
 * Automatically arranges long linear processes (>= 6 steps) into a compact,
 * readable 2-row U/S-shape layout:
 * - Top row: left -> right at z = -rowGapZ / 2
 * - Bottom row: right -> left at z = +rowGapZ / 2
 */
export function enforceUSLayout(steps: StepSpec[], gapX = 5.4, rowGapZ = 6.8): StepSpec[] {
  const n = steps.length;
  if (n < 6) return steps;
  const topCount = Math.ceil(n / 2);
  const halfSpan = ((topCount - 1) * gapX) / 2;
  const topZ = Number((-rowGapZ / 2).toFixed(2));
  const botZ = Number((rowGapZ / 2).toFixed(2));

  return steps.map((step, idx) => {
    if (idx < topCount) {
      const x = Number((-halfSpan + idx * gapX).toFixed(2));
      return { ...step, pos: [x, 0, topZ] };
    }
    const botIdx = idx - topCount;
    // Flow right -> left beneath the right-most top-row node so the U-turn drops cleanly
    const x = Number((halfSpan - botIdx * gapX).toFixed(2));
    return { ...step, pos: [x, 0, botZ] };
  });
}

function enforceLinearSpacing(steps: StepSpec[], minGap = 5.0): StepSpec[] {
  if (steps.length < 2) return steps;
  const xs = steps.map((s) => s.pos[0]);
  let tooClose = false;
  for (let i = 1; i < xs.length; i++) {
    if (Math.abs(xs[i] - xs[i - 1]) < minGap - 0.01) {
      tooClose = true;
      break;
    }
  }
  if (!tooClose) return steps;
  return steps.map((step, idx) => ({
    ...step,
    pos: [Number(((idx - (steps.length - 1) / 2) * minGap).toFixed(2)), step.pos[1], step.pos[2]],
  }));
}

function buildDefaultConnectors(steps: StepSpec[], mode: TopicMode): ConnectorSpec[] {
  if (mode === 'map' || steps.length < 2) return [];
  const result: ConnectorSpec[] = [];
  for (let i = 0; i < steps.length - 1; i++) {
    result.push({
      from: steps[i].id,
      to: steps[i + 1].id,
      color: DEFAULT_CONNECTOR_PALETTE[i % DEFAULT_CONNECTOR_PALETTE.length],
      curved: mode === 'cycle' || mode === 'diagram',
      height: mode === 'cycle' ? 0.65 : 0.45,
    });
  }
  if (mode === 'cycle' && steps.length >= 3) {
    result.push({
      from: steps[steps.length - 1].id,
      to: steps[0].id,
      color: DEFAULT_CONNECTOR_PALETTE[(steps.length - 1) % DEFAULT_CONNECTOR_PALETTE.length],
      curved: true,
      height: 0.65,
    });
  }
  return result;
}

const MAP_STRONG_KEYWORDS =
  /\b(maps?|floor\s?plans?|site\s?plans?|town\s?plans?|redevelopment|before\s+and\s+after|sports\s?cent(?:re|er)|shopping\s?cent(?:re|er)|coastal\s?town|ground\s+floor|car\s?park|footpath|vehicle\s+track|harbour|harbor)\b/i;
const MAP_PLACE_KEYWORDS =
  /\b(island|village|town|city\s+hospital|library|museum|campus|park|resort|port|neighbourhood|neighborhood|layout\s+of)\b/i;
const CHART_OR_PROCESS_KEYWORDS =
  /\b(line\s+graph|bar\s+chart|pie\s+chart|table|mixed\s+chart|percentage|proportion|million|tonnes|kilograms|production|consumption|expenditure|life\s+cycle|how\s+.+\s+is\s+(made|produced|manufactured|recycled))\b/i;

export function isPromptLikelyMap(prompt: string, categoryHint?: string): boolean {
  const hint = (categoryHint ?? '').trim().toLowerCase();
  if (hint === 'map' || hint === 'maps') return true;
  const text = prompt.trim();
  if (!text) return false;
  if (MAP_STRONG_KEYWORDS.test(text)) return true;
  if (CHART_OR_PROCESS_KEYWORDS.test(text)) return false;
  if (MAP_PLACE_KEYWORDS.test(text)) return true;
  return false;
}

export function isRawPartsLazySingleBox(rawParts: unknown): boolean {
  if (!Array.isArray(rawParts) || rawParts.length === 0) return true;
  if (rawParts.length === 1) {
    const first = rawParts[0] as Record<string, unknown> | undefined;
    if (first && typeof first.prop === 'string' && first.prop.trim()) {
      return false;
    }
    return true;
  }
  return false;
}

export function enrichLazyStepParts(
  sanitizedParts: PartSpec[],
  mode: TopicMode,
  mapStage?: MapStage,
  label?: string,
): PartSpec[] {
  if (isChartMode(mode)) return sanitizedParts;
  if (sanitizedParts.length >= 2 || (sanitizedParts.length === 1 && sanitizedParts[0].prop)) {
    return sanitizedParts;
  }

  const seed = sanitizedParts[0];
  const baseMat: MaterialKind = seed?.material ?? (mode === 'map' ? 'ceramic_stone' : 'metal');
  const baseColor = normalizeHexColor(
    seed?.color ?? seed?.c,
    mode === 'map' ? '#d97757' : '#525a65',
  );
  const w = Math.max(1.2, Math.min(4.2, seed?.s[0] ?? 1.8));
  const h = Math.max(0.8, Math.min(3.5, seed?.s[1] ?? 1.3));
  const d = Math.max(1.2, Math.min(4.2, seed?.s[2] ?? 1.8));
  const cx = seed?.p[0] ?? 0;
  const cy = seed?.p[1] ?? 0.65;
  const cz = seed?.p[2] ?? 0;
  const stageProp = mapStage ? { mapStage } : {};

  if (mode === 'map') {
    const isParkOrTree = /tree|park|forest|wood|garden|golf|grass|green/i.test(label ?? '');
    if (isParkOrTree) {
      const coreCanopy: PartSpec = seed
        ? {
            ...seed,
            geo: seed.geo === 'box' ? 'ellipsoid' : seed.geo,
            material: seed.material ?? 'leaf_dry',
            ...stageProp,
          }
        : {
            geo: 'ellipsoid',
            p: [cx + w * 0.22, 0.65, cz + d * 0.15],
            s: [0.9, 0.65, 0.85],
            material: 'leaf_dry',
            color: '#65a30d',
            anim: 'sway',
            ...stageProp,
          };
      return applySmartColorFallback([
        coreCanopy,
        { geo: 'rounded_box', p: [cx, 0.08, cz], s: [w * 1.15, 0.16, d * 1.15], material: 'leaf_fresh', color: '#84cc16', ...stageProp },
        { geo: 'tapered_cylinder', p: [cx - w * 0.25, 0.55, cz], s: [0.24, 0.9, 0.24], topR: 0.14, bottomR: 0.22, material: 'wood', color: '#8b5e34', ...stageProp },
        { geo: 'box', p: [cx - w * 0.25, 1.15, cz], s: [0.95, 0.95, 0.95], prop: 'leaf_cluster', material: 'leaf_fresh', color: '#4d7c0f', anim: 'sway', ...stageProp },
      ]);
    }
    const coreBuilding: PartSpec = seed
      ? {
          ...seed,
          geo: seed.geo === 'box' ? 'rounded_box' : seed.geo,
          layer: seed.layer ?? 'shell',
          ...stageProp,
        }
      : {
          geo: 'rounded_box',
          p: [cx, 0.2 + h * 0.45, cz],
          s: [w, h * 0.9, d],
          material: baseMat,
          color: baseColor,
          layer: 'shell',
          ...stageProp,
        };
    const roofY = Math.max(0.95, cy + (seed ? seed.s[1] * 0.5 : h * 0.45) + 0.36);
    return applySmartColorFallback([
      coreBuilding,
      { geo: 'rounded_box', p: [cx, 0.1, cz], s: [w * 1.18, 0.2, d * 1.18], material: 'ceramic_stone', color: '#d6cfc4', ...stageProp },
      { geo: 'prism', p: [cx, roofY, cz], s: [w * 1.08, 0.72, d * 1.08], material: 'tea_ripe', color: '#a8442a', ...stageProp },
      { geo: 'box', p: [cx, 0.45, cz + d * 0.51], s: [w * 0.34, 0.5, 0.1], material: 'wood', color: '#784b2a', ...stageProp },
    ]);
  }

  const coreProcessPart: PartSpec = seed
    ? {
        ...seed,
        geo: seed.geo === 'box' ? 'rounded_box' : seed.geo,
        layer: seed.layer ?? 'shell',
      }
    : {
        geo: 'rounded_box',
        p: [cx, 0.28 + h * 0.45, cz],
        s: [w * 0.9, h * 0.9, d * 0.9],
        material: baseMat,
        color: baseColor,
        layer: 'shell',
      };
  const topFunnelY = Math.max(1.15, cy + (seed ? seed.s[1] * 0.5 : h * 0.45) + 0.3);
  return applySmartColorFallback([
    coreProcessPart,
    { geo: 'rounded_box', p: [cx, 0.14, cz], s: [w * 1.12, 0.28, d * 1.12], material: 'ceramic_stone', color: '#c7bfb3' },
    { geo: 'tapered_cylinder', p: [cx, topFunnelY, cz], s: [w * 0.55, 0.58, d * 0.55], topR: 0.4, bottomR: 0.22, material: 'metal', color: '#475569' },
    { geo: 'gear', p: [cx + w * 0.48, Math.max(0.55, cy), cz], s: [0.55, 0.55, 0.2], material: 'metal', color: '#d97706', anim: 'spin', layer: 'inner' },
    { geo: 'droplet', p: [cx, Math.max(0.6, cy), cz + d * 0.48], s: [0.22, 0.32, 0.22], material: 'water', color: '#38bdf8', anim: 'pulse', layer: 'detail' },
  ]);
}

export interface GeneratedTopicQualityCheck {
  ok: boolean;
  reason?: 'missing_map_mode' | 'missing_map_stages' | 'lazy_geometry';
  message: string;
  retryInstruction: string;
}

export function assessGeneratedTopicQuality(
  raw: unknown,
  expectMap: boolean,
): GeneratedTopicQualityCheck {
  if (!raw || typeof raw !== 'object') {
    return {
      ok: false,
      reason: 'lazy_geometry',
      message: 'Dữ liệu AI trả về không đúng cấu trúc JSON.',
      retryInstruction: 'Trả về JSON hợp lệ theo schema.',
    };
  }
  const obj = raw as Record<string, unknown>;
  const modeRaw = String(obj.mode ?? '').toLowerCase();
  const categoryRaw = String(obj.category ?? '').toLowerCase();
  const rawSteps = Array.isArray(obj.steps) ? obj.steps : [];

  if (expectMap) {
    if (modeRaw !== 'map' && categoryRaw !== 'maps') {
      return {
        ok: false,
        reason: 'missing_map_mode',
        message: 'AI chưa dựng đúng định dạng Bản đồ Before/After cho đề Maps này (tránh hiển thị nhầm sang quy trình tuyến tính).',
        retryInstruction:
          'LỖI NGHIÊM TRỌNG: Đây là đề dạng BẢN ĐỒ (Maps), KHÔNG PHẢI quy trình tuyến tính (linear)! BẮT BUỘC đặt "mode": "map", "category": "maps", "theme.groundShape": "map", "mapYears": ["Before", "After"], có "envParts" địa hình, "paths" đường đi, "mapLabels" riêng từng phòng/khu vực, và "steps" phân tách rõ "mapStage": "before" | "after" | "both".',
      };
    }

    const stages = new Set<string>();
    let totalMapParts = Array.isArray(obj.envParts) ? obj.envParts.length : 0;
    let lazyStepCount = 0;
    for (const s of rawSteps) {
      if (!s || typeof s !== 'object') continue;
      const st = s as Record<string, unknown>;
      if (typeof st.mapStage === 'string') stages.add(st.mapStage.toLowerCase());
      const partsArr = Array.isArray(st.parts) ? st.parts : [];
      totalMapParts += partsArr.length;
      if (isRawPartsLazySingleBox(partsArr)) lazyStepCount += 1;
    }
    const rawLabels = Array.isArray(obj.mapLabels) ? obj.mapLabels : [];
    for (const l of rawLabels) {
      if (l && typeof l === 'object' && typeof (l as Record<string, unknown>).mapState === 'string') {
        stages.add(String((l as Record<string, unknown>).mapState).toLowerCase());
      }
    }

    const hasBeforeStage = stages.has('before') || stages.has('both') || stages.has('kept');
    const hasAfterStage = stages.has('after') || stages.has('both') || stages.has('kept');
    if (rawSteps.length < 3 || !hasBeforeStage || !hasAfterStage) {
      return {
        ok: false,
        reason: 'missing_map_stages',
        message: 'Bản đồ AI sinh ra đang thiếu phân tách hai giai đoạn Before và After.',
        retryInstruction:
          'BẮT BUỘC chia rõ hai giai đoạn Before & After trong "steps" (với "mapStage": "before" / "after" / "both"), kèm "mapYears", "envParts" địa hình, "paths" đường đi và "mapLabels" đầy đủ.',
      };
    }

    if (totalMapParts < 10 || (rawSteps.length > 0 && lazyStepCount / rawSteps.length >= 0.6)) {
      return {
        ok: false,
        reason: 'lazy_geometry',
        message: 'Mô hình bản đồ còn quá sơ sài (chỉ dùng khối hộp đơn lẻ).',
        retryInstruction:
          'CẤM VẼ LƯỜI 1 KHỐI HỘP TRƠN! Hãy dựng sa bàn Maps chi tiết gồm nền địa hình trong "envParts", đường xá trong "paths", và ít nhất 10–18 công trình/đạo cụ 3D ghép nhiều khối (tường + mái dốc prism/cone + cửa/cây leaf_cluster/xe/tàu) rải đều ở before và after.',
      };
    }

    return { ok: true, message: 'OK', retryInstruction: '' };
  }

  if (!isChartMode(modeRaw as TopicMode) && rawSteps.length > 0) {
    let lazySteps = 0;
    for (const s of rawSteps) {
      if (!s || typeof s !== 'object') {
        lazySteps += 1;
        continue;
      }
      const st = s as Record<string, unknown>;
      if (isRawPartsLazySingleBox(st.parts)) {
        lazySteps += 1;
      }
    }
    if (lazySteps / rawSteps.length >= 0.5) {
      return {
        ok: false,
        reason: 'lazy_geometry',
        message: 'Mô hình 3D AI sinh ra quá đơn giản (mỗi bước chỉ có 1 khối trơn).',
        retryInstruction:
          'CẤM VẼ LƯỜI 1 CỤC HỘP TRƠN! Mỗi bước trong "steps" BẮT BUỘC phải ghép ít nhất 4–6 thành phần "parts" / "prop" (đế đỡ + thân máy/bồn chứa rounded_box/tapered_cylinder + nắp/phễu/ống curved_tube + bánh răng gear/nước/khói) kèm "actions" và "anim" rõ ràng.',
      };
    }
  }

  return { ok: true, message: 'OK', retryInstruction: '' };
}

export function validateTopicSpec(raw: unknown): TopicSpec {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Dữ liệu mô hình 3D không hợp lệ (không phải object JSON).');
  }
  const obj = raw as Record<string, unknown>;
  const rawSteps = Array.isArray(obj.steps) ? obj.steps : [];
  if (rawSteps.length === 0) {
    throw new Error('Dữ liệu mô hình 3D thiếu danh sách bước (steps).');
  }

  const modeRaw = String(obj.mode ?? 'linear').toLowerCase() as TopicMode;
  const hasExplicitMapSignals =
    String(obj.category ?? '').toLowerCase() === 'maps' ||
    (Array.isArray(obj.mapLabels) && obj.mapLabels.length > 0) ||
    (Array.isArray(obj.mapYears) && obj.mapYears.length >= 2);
  const mode: TopicMode =
    hasExplicitMapSignals && !isChartMode(modeRaw)
      ? 'map'
      : VALID_MODES.has(modeRaw)
        ? modeRaw
        : 'linear';

  let steps: StepSpec[] = rawSteps.map((sRaw, idx) => {
    const s = (sRaw && typeof sRaw === 'object' ? sRaw : {}) as Record<string, unknown>;
    const rawParts = Array.isArray(s.parts) ? s.parts : [];
    const sanitizedParts = rawParts.map(sanitizePart).filter((p): p is PartSpec => p !== null);
    const mapStageRawPre = typeof s.mapStage === 'string' ? (s.mapStage.toLowerCase() as MapStage) : undefined;
    const validStagePre = mapStageRawPre && VALID_MAP_STAGES.has(mapStageRawPre) ? mapStageRawPre : undefined;
    const stepLabelStr = typeof s.label === 'string' ? s.label : '';
    const upgradedParts = !isChartMode(mode)
      ? enrichLazyStepParts(sanitizedParts, mode, validStagePre, stepLabelStr)
      : sanitizedParts;
    const parts = upgradedParts.length > 0 ? applySmartColorFallback(upgradedParts) : [];

    const spreadX = Number(((idx - (rawSteps.length - 1) / 2) * 5.2).toFixed(2));
    const angle = (idx / rawSteps.length) * Math.PI * 2 - Math.PI / 2;
    const defaultPos: [number, number, number] =
      mode === 'cycle'
        ? [Math.cos(angle) * 5.6, 0, Math.sin(angle) * 5.6]
        : [spreadX, 0, 0];

    const mapStageRaw = typeof s.mapStage === 'string' ? (s.mapStage.toLowerCase() as MapStage) : undefined;
    const changeTypeRaw =
      typeof s.changeType === 'string' ? (s.changeType.toLowerCase() as ChangeType) : undefined;
    const validStage = mapStageRaw && VALID_MAP_STAGES.has(mapStageRaw) ? mapStageRaw : undefined;
    const resolvedChangeType =
      mode === 'map'
        ? changeTypeRaw && VALID_CHANGE_TYPES.has(changeTypeRaw)
          ? changeTypeRaw
          : inferStepChangeType({
              mapStage: validStage,
              label: typeof s.label === 'string' ? s.label : '',
              vi: typeof s.vi === 'string' ? s.vi : '',
            })
        : changeTypeRaw && VALID_CHANGE_TYPES.has(changeTypeRaw)
          ? changeTypeRaw
          : undefined;
    const sampleHtml =
      typeof s.sampleHtml === 'string' && s.sampleHtml.trim()
        ? s.sampleHtml.trim()
        : typeof s.sampleSentence === 'string'
          ? s.sampleSentence.trim()
          : '';

    const rawDetailParts = Array.isArray(s.detailParts) ? s.detailParts : [];
    const detailParts =
      rawDetailParts.length > 0
        ? applySmartColorFallback(
            rawDetailParts.map(sanitizePart).filter((p): p is PartSpec => p !== null),
          )
        : undefined;
    const diffSummary =
      typeof s.diffSummary === 'string' && s.diffSummary.trim() ? s.diffSummary.trim() : undefined;

    return {
      id: typeof s.id === 'number' && Number.isFinite(s.id) ? s.id : idx + 1,
      label: typeof s.label === 'string' && s.label.trim() ? s.label.trim() : `Step ${idx + 1}`,
      vi: typeof s.vi === 'string' ? s.vi.trim() : '',
      pos: toVec3(s.pos, defaultPos),
      camOffset: Array.isArray(s.camOffset) ? toVec3(s.camOffset, [0, 4.5, 7.5]) : undefined,
      mapStage: validStage,
      changeType: resolvedChangeType,
      highlight: sanitizeStepHighlight(s.highlight),
      verbs: toStringArray(s.verbs),
      synonyms: toStringArray(s.synonyms),
      chunks: toStringArray(s.chunks),
      grammarTip: typeof s.grammarTip === 'string' ? s.grammarTip.trim() : '',
      sampleHtml,
      diffSummary,
      detailParts: detailParts && detailParts.length > 0 ? detailParts : undefined,
      actions: sanitizeActions(s.actions),
      inputs: sanitizeStepInputs(s.inputs),
      conditions: sanitizeConditions(s.conditions),
      parts,
    };
  });

  // Ensure unique numeric step IDs across all steps so labels & connectors never collide
  const usedIds = new Set<number>();
  let nextFallbackId = 1;
  steps = steps.map((step, idx) => {
    let candidateId =
      typeof step.id === 'number' && Number.isFinite(step.id) && step.id > 0
        ? Math.floor(step.id)
        : idx + 1;
    while (usedIds.has(candidateId)) {
      candidateId = Math.max(candidateId + 1, nextFallbackId);
      nextFallbackId = candidateId + 1;
    }
    usedIds.add(candidateId);
    if (candidateId >= nextFallbackId) nextFallbackId = candidateId + 1;

    const safePos: [number, number, number] = [
      Number.isFinite(step.pos[0]) ? step.pos[0] : (idx - (steps.length - 1) / 2) * 5.1,
      Number.isFinite(step.pos[1]) ? step.pos[1] : 0,
      Number.isFinite(step.pos[2]) ? step.pos[2] : 0,
    ];
    return {
      ...step,
      id: candidateId,
      label: step.label.trim() || `Step ${idx + 1}`,
      pos: safePos,
    };
  });

  // Prevent severe overlapping step positions in non-map modes
  if (mode === 'linear') {
    steps = steps.length >= 6 ? enforceUSLayout(steps, 5.4, 6.8) : enforceLinearSpacing(steps, 5.1);
  } else if (mode === 'cycle' || mode === 'diagram') {
    let hasOverlap = false;
    for (let i = 0; i < steps.length; i++) {
      for (let j = i + 1; j < steps.length; j++) {
        const dx = steps[i].pos[0] - steps[j].pos[0];
        const dy = steps[i].pos[1] - steps[j].pos[1];
        const dz = steps[i].pos[2] - steps[j].pos[2];
        if (Math.hypot(dx, dy, dz) < 1.2) {
          hasOverlap = true;
          break;
        }
      }
      if (hasOverlap) break;
    }
    if (hasOverlap && steps.length >= 2) {
      steps = steps.map((step, idx) => {
        const ang = (idx / steps.length) * Math.PI * 2 - Math.PI / 2;
        const r = Math.max(4.8, steps.length * 1.15);
        return {
          ...step,
          pos: [Number((Math.cos(ang) * r).toFixed(2)), 0, Number((Math.sin(ang) * r).toFixed(2))],
        };
      });
    }
  }

  const themeObj = (obj.theme && typeof obj.theme === 'object' ? obj.theme : {}) as Record<string, unknown>;
  const groundShapeRaw = String(themeObj.groundShape ?? (mode === 'map' ? 'map' : mode === 'cycle' ? 'round' : 'rect'));
  const groundShape =
    groundShapeRaw === 'round' || groundShapeRaw === 'water' || groundShapeRaw === 'map'
      ? groundShapeRaw
      : 'rect';

  const idRaw = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `custom-${Date.now()}`;
  const mapYears =
    Array.isArray(obj.mapYears) && obj.mapYears.length >= 2
      ? ([String(obj.mapYears[0]), String(obj.mapYears[1])] as [string, string])
      : mode === 'map'
        ? (['Before', 'After'] as [string, string])
        : undefined;

  const ambientLife = mode === 'map' ? sanitizeAmbientLife(obj.ambientLife) : undefined;

  const envParts = Array.isArray(obj.envParts)
    ? applySmartColorFallback(
        obj.envParts.map(sanitizePart).filter((p): p is PartSpec => p !== null),
      )
    : undefined;

  const validStepIds = new Set(steps.map((s) => s.id));
  let connectors: ConnectorSpec[] = Array.isArray(obj.connectors)
    ? obj.connectors
        .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
        .map((c, idx) => ({
          from: toNum(c.from, -1),
          to: toNum(c.to, -1),
          color: normalizeHexColor(
            c.color,
            DEFAULT_CONNECTOR_PALETTE[idx % DEFAULT_CONNECTOR_PALETTE.length],
          ),
          curved: Boolean(c.curved),
          height: typeof c.height === 'number' && Number.isFinite(c.height) ? c.height : undefined,
        }))
        .filter((c) => validStepIds.has(c.from) && validStepIds.has(c.to) && c.from !== c.to)
    : [];

  const chartData = isChartMode(mode) ? sanitizeChartData(obj.chartData, mode) : undefined;

  if (connectors.length === 0 && mode !== 'map' && !isChartMode(mode)) {
    connectors = buildDefaultConnectors(steps, mode);
  }

  const categoryRaw = typeof obj.category === 'string' ? (obj.category.toLowerCase() as TopicCategory) : undefined;
  const subRaw =
    typeof obj.processSubType === 'string' ? (obj.processSubType.toLowerCase() as ProcessSubType) : null;
  const titleStr = typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim() : 'Mô hình 3D tùy chỉnh';
  const promptStr = typeof obj.prompt === 'string' ? obj.prompt.trim() : '';
  const grammarTagStr =
    typeof obj.grammarTag === 'string' && obj.grammarTag.trim()
      ? obj.grammarTag.trim()
      : 'IELTS Writing Task 1';

  const { category, processSubType } = normalizeTopicCategory({
    mode,
    category: categoryRaw && VALID_CATEGORIES.has(categoryRaw) ? categoryRaw : undefined,
    processSubType: subRaw && VALID_PROCESS_SUBTYPES.has(subRaw) ? subRaw : null,
    title: titleStr,
    prompt: promptStr,
    grammarTag: grammarTagStr,
  });

  const overviewSampleStr =
    typeof obj.overviewSample === 'string' && obj.overviewSample.trim()
      ? obj.overviewSample.trim()
      : typeof obj.overview === 'string'
        ? obj.overview.trim()
        : '';

  const rawOverviewHints = toStringArray(obj.overviewHints);
  const overviewHints =
    rawOverviewHints.length >= 2
      ? rawOverviewHints.slice(0, 2)
      : getOverviewHints({
          mode,
          overviewHints: rawOverviewHints,
          steps,
          mapYears,
          chartData,
        });

  return {
    id: idRaw,
    title: titleStr,
    prompt: promptStr,
    mode,
    category,
    processSubType,
    grammarTag: grammarTagStr,
    theme: {
      sky: normalizeHexColor(themeObj.sky, '#eef0ee'),
      ground: normalizeHexColor(themeObj.ground, '#d6cfbe'),
      groundShape,
    },
    mapYears,
    ambientLife,
    chartData,
    defaultChartTheme: isChartMode(mode)
      ? obj.defaultChartTheme === 'bw'
        ? 'bw'
        : obj.defaultChartTheme === 'color'
          ? 'color'
          : undefined
      : undefined,
    overviewHints,
    overviewSample: overviewSampleStr,
    overview: overviewSampleStr,
    body1: typeof obj.body1 === 'string' ? obj.body1.trim() : '',
    body2: typeof obj.body2 === 'string' ? obj.body2.trim() : '',
    steps,
    connectors,
    envParts,
    mapLabels: mode === 'map' ? sanitizeMapLabels(obj.mapLabels) : undefined,
    scaleBar: mode === 'map' || mode === 'diagram' ? sanitizeScaleBar(obj.scaleBar) : undefined,
    mapLegend: mode === 'map' || mode === 'diagram' ? sanitizeMapLegend(obj.mapLegend) : undefined,
    paths: mode === 'map' || mode === 'diagram' ? sanitizeMapPaths(obj.paths) : undefined,
    sourceImage:
      typeof obj.sourceImage === 'string' && obj.sourceImage.startsWith('data:image/')
        ? obj.sourceImage
        : undefined,
    isCustom: Boolean(obj.isCustom),
  };
}

/**
 * Universal sanitizer that MUST run before rendering any topic (built-in, AI-generated,
 * localStorage, or imported JSON). Never throws on NaN/duplicate IDs/orphan connectors.
 */
export function sanitizeTopic(rawTopic: unknown): TopicSpec {
  try {
    return validateTopicSpec(rawTopic);
  } catch {
    return validateTopicSpec({
      id: 'safe-fallback',
      title: 'Mô hình an toàn',
      prompt: 'The diagram shows a standard three-stage workflow.',
      mode: 'linear',
      steps: [
        {
          id: 1,
          label: 'Stage 1',
          vi: 'Giai đoạn 1',
          pos: [0, 0, 0],
          parts: [
            { geo: 'rounded_box', p: [0, 0.5, 0], s: [1.4, 0.9, 1.4], material: 'ceramic_stone' },
          ],
        },
      ],
    });
  }
}

/**
 * Merges an AI Re-sculpt geometry update onto the current topic while strictly preserving
 * 100% of learning content: vocab, synonyms, chunks, grammarTip, sampleHtml, overview, body1/2, prompt, sourceImage.
 */
export function mergeResculptResult(current: TopicSpec, rawResculpt: unknown): TopicSpec {
  if (!rawResculpt || typeof rawResculpt !== 'object') {
    throw new Error('Dữ liệu nặn lại 3D không hợp lệ.');
  }
  const res = rawResculpt as Partial<ResculptResult>;
  const byId = new Map<
    number,
    {
      pos?: unknown;
      changeType?: unknown;
      diffSummary?: string;
      parts?: unknown[];
      detailParts?: unknown[];
      actions?: unknown[];
      inputs?: unknown[];
      conditions?: unknown[];
    }
  >();
  if (Array.isArray(res.steps)) {
    for (const s of res.steps) {
      if (s && typeof s === 'object' && typeof s.id === 'number') {
        byId.set(
          s.id,
          s as {
            pos?: unknown;
            changeType?: unknown;
            diffSummary?: string;
            parts?: unknown[];
            detailParts?: unknown[];
            actions?: unknown[];
            inputs?: unknown[];
            conditions?: unknown[];
          },
        );
      }
    }
  }

  const nextSteps = current.steps.map((step) => {
    const patch = byId.get(step.id);
    if (!patch) return step;
    const rawParts = Array.isArray(patch.parts) ? patch.parts : [];
    const nextParts = applySmartColorFallback(
      rawParts.map(sanitizePart).filter((p): p is PartSpec => p !== null),
    );
    const rawDetail = Array.isArray(patch.detailParts) ? patch.detailParts : [];
    const nextDetail =
      rawDetail.length > 0
        ? applySmartColorFallback(rawDetail.map(sanitizePart).filter((p): p is PartSpec => p !== null))
        : step.detailParts;
    const nextActions = sanitizeActions(patch.actions) ?? step.actions;
    const nextInputs = sanitizeStepInputs(patch.inputs) ?? step.inputs;
    const nextConditions = sanitizeConditions(patch.conditions) ?? step.conditions;

    let nextPos = step.pos;
    if (current.mode === 'map' && Array.isArray(patch.pos) && patch.pos.length >= 2) {
      const px = Number(patch.pos[0]);
      const isTwoTuple = patch.pos.length === 2;
      const py = isTwoTuple ? step.pos[1] : Number(patch.pos[1]);
      const pz = Number(isTwoTuple ? patch.pos[1] : patch.pos[2]);
      if (Number.isFinite(px) && Number.isFinite(py) && Number.isFinite(pz)) {
        nextPos = [
          Math.max(-28, Math.min(28, px)),
          Math.max(-4, Math.min(12, py)),
          Math.max(-24, Math.min(24, pz)),
        ];
      }
    }
    const nextChangeType: ChangeType | undefined =
      current.mode === 'map' &&
      typeof patch.changeType === 'string' &&
      VALID_CHANGE_TYPES.has(patch.changeType as ChangeType)
        ? (patch.changeType as ChangeType)
        : step.changeType;

    return {
      ...step,
      pos: nextPos,
      ...(nextChangeType ? { changeType: nextChangeType } : {}),
      diffSummary:
        typeof patch.diffSummary === 'string' && patch.diffSummary.trim()
          ? patch.diffSummary.trim()
          : step.diffSummary,
      parts: nextParts.length > 0 ? nextParts : step.parts,
      detailParts: nextDetail && nextDetail.length > 0 ? nextDetail : undefined,
      actions: nextActions,
      inputs: nextInputs,
      conditions: nextConditions,
    };
  });

  const nextEnv = Array.isArray(res.envParts)
    ? applySmartColorFallback(res.envParts.map(sanitizePart).filter((p): p is PartSpec => p !== null))
    : current.envParts;

  const nextConnectors = Array.isArray(res.connectors)
    ? res.connectors
        .filter((c): c is ConnectorSpec => Boolean(c && typeof c === 'object'))
        .map((c, idx) => ({
          from: toNum(c.from, 1),
          to: toNum(c.to, 2),
          color: normalizeHexColor(
            c.color,
            DEFAULT_CONNECTOR_PALETTE[idx % DEFAULT_CONNECTOR_PALETTE.length],
          ),
          curved: Boolean(c.curved),
          height: typeof c.height === 'number' ? c.height : undefined,
        }))
    : current.connectors;

  const nextMapLabels = Array.isArray(res.mapLabels) && res.mapLabels.length > 0
    ? sanitizeMapLabels(res.mapLabels)
    : current.mapLabels;

  const nextScaleBar =
    res.scaleBar !== undefined
      ? res.scaleBar && res.scaleBar.present === false
        ? undefined
        : (sanitizeScaleBar(res.scaleBar) ?? current.scaleBar)
      : current.scaleBar;

  const nextMapLegend =
    Array.isArray(res.mapLegend) && res.mapLegend.length > 0
      ? (sanitizeMapLegend(res.mapLegend) ?? current.mapLegend)
      : current.mapLegend;

  const nextPaths =
    Array.isArray(res.paths) && res.paths.length > 0
      ? (sanitizeMapPaths(res.paths) ?? current.paths)
      : current.paths;

  return {
    ...current,
    steps: nextSteps,
    envParts: nextEnv && nextEnv.length > 0 ? nextEnv : current.envParts,
    connectors: nextConnectors && nextConnectors.length > 0 ? nextConnectors : current.connectors,
    mapLabels: nextMapLabels,
    scaleBar: nextScaleBar,
    mapLegend: nextMapLegend,
    paths: nextPaths,
  };
}

function sanitizeStepHighlight(raw: unknown): StepHighlightSpec | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const badge = typeof r.badge === 'string' && r.badge.trim() ? r.badge.trim() : undefined;
  const seriesIndices = Array.isArray(r.seriesIndices)
    ? r.seriesIndices.map((n) => Math.round(Number(n))).filter((n) => Number.isFinite(n) && n >= 0)
    : undefined;
  const labelIndices = Array.isArray(r.labelIndices)
    ? r.labelIndices.map((n) => Math.round(Number(n))).filter((n) => Number.isFinite(n) && n >= 0)
    : undefined;
  const cells = Array.isArray(r.cells)
    ? r.cells
        .filter((pair): pair is [unknown, unknown] => Array.isArray(pair) && pair.length >= 2)
        .map(([row, col]) => [Math.round(Number(row)), Math.round(Number(col))] as [number, number])
        .filter(([row, col]) => Number.isFinite(row) && Number.isFinite(col) && row >= 0 && col >= 0)
    : undefined;
  const chartPanel = r.chartPanel === 'secondary' ? 'secondary' : r.chartPanel === 'primary' ? 'primary' : undefined;
  if (!badge && !seriesIndices?.length && !labelIndices?.length && !cells?.length && !chartPanel) {
    return undefined;
  }
  return { badge, seriesIndices, labelIndices, cells, chartPanel };
}

function sanitizeChartDataBase(raw: unknown, fallbackKind: ChartKind): ChartDataBase | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const labels = toStringArray(r.labels);
  const rawSeries = Array.isArray(r.series) ? r.series : [];
  const series = rawSeries
    .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
    .map((s, idx) => {
      const vals = Array.isArray(s.values)
        ? s.values.map((v) => {
            const n = Number(v);
            return Number.isFinite(n) ? n : 0;
          })
        : [];
      return {
        name: typeof s.name === 'string' && s.name.trim() ? s.name.trim() : `Series ${idx + 1}`,
        values: vals,
        color: normalizeHexColor(s.color, CHART_PALETTE[idx % CHART_PALETTE.length]),
      };
    })
    .filter((s) => s.values.length > 0);
  if (labels.length === 0 || series.length === 0) return undefined;
  const kindRaw = typeof r.kind === 'string' ? (r.kind.toLowerCase() as ChartKind) : undefined;
  const kind: ChartKind = kindRaw && VALID_CHART_KINDS.has(kindRaw) ? kindRaw : fallbackKind;
  return {
    kind,
    title: typeof r.title === 'string' && r.title.trim() ? r.title.trim() : undefined,
    unit: typeof r.unit === 'string' && r.unit.trim() ? r.unit.trim() : undefined,
    labels,
    series,
  };
}

function sanitizeChartData(raw: unknown, mode: TopicMode): ChartDataSpec | undefined {
  const fallbackKind: ChartKind =
    mode === 'line_chart' || mode === 'bar_chart' || mode === 'pie_chart' || mode === 'table'
      ? mode
      : 'bar_chart';
  const base = sanitizeChartDataBase(raw, fallbackKind);
  if (!base) return undefined;
  const r = raw as Record<string, unknown>;
  const secondaryChart = sanitizeChartDataBase(r.secondaryChart, 'line_chart');
  return secondaryChart ? { ...base, secondaryChart } : base;
}

function clampCount(v: unknown, max = 8): number | undefined {
  if (v === undefined || v === null || v === '') return undefined;
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return undefined;
  return Math.max(0, Math.min(max, n));
}

function sanitizeAmbientLifeCounts(raw: unknown): AmbientLifeCounts | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const counts: AmbientLifeCounts = {};
  const ped = clampCount(r.pedestrians, 10);
  const stu = clampCount(r.students, 8);
  const cars = clampCount(r.cars, 6);
  const boats = clampCount(r.boats, 5);
  const animals = clampCount(r.animals, 8);
  if (ped !== undefined) counts.pedestrians = ped;
  if (stu !== undefined) counts.students = stu;
  if (cars !== undefined) counts.cars = cars;
  if (boats !== undefined) counts.boats = boats;
  if (animals !== undefined) counts.animals = animals;
  return Object.keys(counts).length > 0 ? counts : undefined;
}

function sanitizeAmbientLife(raw: unknown): AmbientLifeSpec | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const before = sanitizeAmbientLifeCounts(r.before);
  const after = sanitizeAmbientLifeCounts(r.after);
  if (!before && !after) return undefined;
  return { before, after };
}

export function resolveAmbientLifeCounts(
  topic: TopicSpec,
  stage: 'before' | 'after',
): Required<AmbientLifeCounts> {
  if (topic.mode !== 'map') {
    return { pedestrians: 0, students: 0, cars: 0, boats: 0, animals: 0 };
  }

  const visibleSteps = topic.steps.filter((s) => isStepVisibleInMapView(s, 'map', stage));
  const textBlob = `${topic.prompt} ${visibleSteps.map((s) => `${s.label} ${s.vi}`).join(' ')}`.toLowerCase();
  const visiblePaths = (topic.paths ?? []).filter((p) => isStageVisible(p.mapStage, stage));
  const hasVehiclePath = visiblePaths.some(
    (p) => p.kind === 'vehicle_track' || p.kind === 'road',
  );
  const hasFootpathOnly =
    visiblePaths.length > 0 &&
    !hasVehiclePath &&
    visiblePaths.every(
      (p) => p.kind === 'footpath' || p.kind === 'swimming_boundary' || p.kind === 'river',
    );
  const explicitlyMentionsMotorVehicles =
    /\b(car|cars|vehicle|vehicles|vehicle\s*track|traffic|highway|motor\s*road|main\s*road|avenue|street|bus|car\s*park)\b|đường ô tô|bãi đỗ xe|đại lộ/.test(
      textBlob,
    );

  const explicit = topic.ambientLife?.[stage];
  if (explicit) {
    const safeCars =
      hasFootpathOnly && !explicitlyMentionsMotorVehicles ? 0 : (explicit.cars ?? 0);
    return {
      pedestrians: explicit.pedestrians ?? 0,
      students: explicit.students ?? 0,
      cars: safeCars,
      boats: explicit.boats ?? 0,
      animals: explicit.animals ?? 0,
    };
  }

  const hasFarm = /farm|agri|field|rural|pasture|nông nghiệp|đồng ruộng|trang trại/.test(textBlob);
  const hasSchool = /school|university|college|campus|trường|đại học/.test(textBlob);
  const hasHousing = /housing|residential|house|home|village|town|shop|hotel|apartment|hut|accommodation|nhà ở|dân cư|cửa hàng|dưỡng lão|resort/.test(
    textBlob,
  );
  const hasRiver =
    /\b(river|sea|ocean|lake|canal|harbour|harbor|port|pier|coast)\b|sông|biển|hồ|cảng/.test(textBlob) ||
    Boolean(
      (topic.envParts ?? []).some((p) => {
        const hex = normalizeHexColor(getPartRawColor(p), '').toLowerCase();
        const rgb = hexToRgb(hex);
        return Boolean(rgb && rgb[2] > rgb[0] + 25 && Math.max(p.s[0], p.s[2]) >= 4);
      }),
    );

  const hasRoadEnvPart = Boolean(
    (topic.envParts ?? []).some((p) => {
      if (isPartWaterSurface(p)) return false;
      const hex = normalizeHexColor(getPartRawColor(p), '');
      const rgb = hexToRgb(hex);
      if (!rgb) return false;
      const max = Math.max(rgb[0], rgb[1], rgb[2]);
      const min = Math.min(rgb[0], rgb[1], rgb[2]);
      const isNeutralGrey = max - min < 28 && max >= 55 && max <= 165;
      const elongated = Math.max(p.s[0], p.s[2]) >= Math.min(p.s[0], p.s[2]) * 3;
      return isNeutralGrey && elongated && p.s[1] <= 0.2 && Math.max(p.s[0], p.s[2]) >= 6;
    }),
  );

  // Never auto-spawn vehicles on footpath-only routes when prompt does not depict motor vehicles
  const hasRoad =
    hasVehiclePath ||
    (!hasFootpathOnly && (explicitlyMentionsMotorVehicles || hasRoadEnvPart));

  const isQuietVehicleTrack = hasVehiclePath && !/\b(car|traffic|highway|main\s*road|avenue)\b/.test(textBlob);

  return {
    pedestrians: hasHousing ? (stage === 'after' ? 6 : 3) : 2,
    students: hasSchool ? (stage === 'after' ? 4 : 3) : 0,
    cars: hasRoad ? (isQuietVehicleTrack ? (stage === 'after' ? 1 : 0) : stage === 'after' ? 4 : 1) : 0,
    boats: hasRiver ? 2 : 0,
    animals: hasFarm ? (stage === 'before' ? 5 : 2) : 0,
  };
}

export function isStageVisible(stage: MapStage | undefined, mapView: MapViewMode): boolean {
  if (!stage || stage === 'both' || stage === 'kept') return true;
  if (mapView === 'diff') return true;
  return stage === mapView;
}

export function isStepVisibleInMapView(step: StepSpec, mode: TopicMode, mapView: MapViewMode): boolean {
  if (mode !== 'map') return true;
  return isStageVisible(step.mapStage, mapView);
}

export function isPartVisibleInMapView(
  part: PartSpec,
  step: StepSpec,
  mode: TopicMode,
  mapView: MapViewMode,
): boolean {
  if (mode !== 'map') return true;
  return isStageVisible(part.mapStage ?? step.mapStage, mapView);
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export function stripHtmlTags(html: string): string {
  return html.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
}

export function parseHighlightedSample(sampleHtml: string): HighlightToken[] {
  const tokens: HighlightToken[] = [];
  const regex = /<span\s+class="(verb-hl|conn-hl)">([\s\S]*?)<\/span>/gi;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(sampleHtml)) !== null) {
    if (match.index > lastIndex) {
      const plain = stripHtmlTags(sampleHtml.slice(lastIndex, match.index));
      if (plain) tokens.push({ kind: 'text', text: plain });
    }
    const cls = match[1].toLowerCase();
    const inner = stripHtmlTags(match[2]);
    if (inner) {
      tokens.push({ kind: cls === 'verb-hl' ? 'verb' : 'conn', text: inner });
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < sampleHtml.length) {
    const tail = stripHtmlTags(sampleHtml.slice(lastIndex));
    if (tail) tokens.push({ kind: 'text', text: tail });
  }

  return tokens.length > 0 ? tokens : [{ kind: 'text', text: stripHtmlTags(sampleHtml) }];
}

export function stitchEssay(
  topic: TopicSpec,
  sentencesByStepId: Record<number, string>,
  overviewDraft?: string,
): string {
  const lines: string[] = [];
  if (topic.prompt) {
    const cleaned = topic.prompt.replace(/^The\s+(diagram|maps|process)\s+(below\s+)?shows/i, 'The $1 illustrates');
    lines.push(cleaned);
  }
  const overviewText = (overviewDraft ?? '').trim() || getOverviewSample(topic);
  if (overviewText) {
    lines.push(overviewText);
  }
  const written = topic.steps
    .map((s) => (sentencesByStepId[s.id] ?? '').trim())
    .filter((s) => s.length > 0);
  if (written.length > 0) {
    const mid = Math.ceil(written.length / 2);
    lines.push(written.slice(0, mid).join(' '));
    if (written.length > mid) {
      lines.push(written.slice(mid).join(' '));
    }
  }
  return lines.join('\n\n');
}

export function getModeLabel(mode: TopicMode): string {
  switch (mode) {
    case 'linear':
      return 'Quy trình tuyến tính';
    case 'cycle':
      return 'Chu trình khép kín';
    case 'diagram':
      return 'Sơ đồ cấu tạo';
    case 'map':
      return 'Bản đồ biến đổi';
    case 'line_chart':
      return 'Biểu đồ đường';
    case 'bar_chart':
      return 'Biểu đồ cột';
    case 'pie_chart':
      return 'Biểu đồ tròn';
    case 'table':
      return 'Bảng số liệu';
    case 'mixed_chart':
      return 'Biểu đồ kết hợp';
  }
}

export function formatExamTimer(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mm = String(Math.floor(safe / 60)).padStart(2, '0');
  const ss = String(safe % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

const BUILTIN_SYNONYMS: Array<[RegExp, string[]]> = [
  [/^at the initial stage,?$/i, ['Initially,', 'At the outset,']],
  [/^at the earliest stage,?$/i, ['Initially,', 'To begin with,']],
  [/^overall,?$/i, ['In general,', 'Broadly speaking,']],
  [/^meanwhile,?$/i, ['At the same time,', 'Concurrently,']],
  [/^in contrast,?$/i, ['By contrast,', 'Conversely,']],
  [/^subsequently,?$/i, ['Following this,', 'Thereafter,']],
  [/^finally,?$/i, ['Ultimately,', 'In the final stage,']],
  [/^additionally,?$/i, ['Furthermore,', 'Moreover,']],
  [/^by (\d{4}),?$/i, ['In $1,', 'By the year $1,']],
  [/^in (\d{4}),?$/i, ['During $1,', 'As of $1,']],
  [/^was$/i, ['represented', 'constituted']],
  [/^rose$/i, ['climbed', 'surged', 'increased']],
  [/^increased$/i, ['climbed', 'grew steadily', 'rose']],
  [/^surged$/i, ['soared', 'rocketed', 'jumped sharply']],
  [/^fell$/i, ['declined', 'dropped', 'dipped']],
  [/^decreased$/i, ['declined', 'went down', 'contracted']],
  [/^plunged$/i, ['plummeted', 'tumbled', 'fell steeply']],
  [/^peaked$/i, ['reached a high', 'hit its zenith', 'topped out']],
  [/^reached a peak$/i, ['hit a peak', 'culminated at a high', 'topped out']],
  [/^accounted for$/i, ['made up', 'represented', 'constituted']],
  [/^remained unchanged$/i, ['stayed constant', 'saw no alteration', 'was retained intact']],
  [/^remained stable$/i, ['held steady', 'levelled off', 'plateaued']],
  [/^was constructed$/i, ['was erected', 'was built', 'was established']],
  [/^had been constructed$/i, ['had been erected', 'had been developed']],
  [/^had been converted into$/i, ['was transformed into', 'was repurposed as']],
  [/^was pulled down$/i, ['was demolished', 'was knocked down', 'was cleared']],
  [/^were demolished$/i, ['were cleared', 'were torn down']],
  [/^possessed$/i, ['featured', 'had', 'was equipped with']],
  [/^grew noticeably larger$/i, ['expanded significantly', 'increased in stature']],
  [/^reduced$/i, ['decreased', 'shrank', 'declined']],
  [/^is fed into$/i, ['is supplied to', 'is channelled into']],
  [/^absorbs$/i, ['captures', 'takes in']],
  [/^is heated$/i, ['is warmed', 'rises in temperature']],
  [/^replaced$/i, ['displaced', 'superseded', 'took the place of']],
  [/^outstripped$/i, ['surpassed', 'overtook', 'exceeded']],
  [/^overtook$/i, ['surpassed', 'exceeded', 'edged past']],
];

/**
 * Returns 2–3 swap variants (including the original phrase at index 0)
 * so learners can click any highlighted verb/connector in Band 8.0 samples to swap synonyms in 1 tap.
 */
export function getSynonymVariants(original: string, kind: 'verb' | 'conn', step?: StepSpec): string[] {
  const clean = original.trim();
  const variants: string[] = [clean];

  const pushUnique = (cand: string) => {
    const trimmed = cand.trim();
    if (!trimmed) return;
    if (!variants.some((v) => v.toLowerCase() === trimmed.toLowerCase())) {
      variants.push(trimmed);
    }
  };

  // Match explicit step synonyms first ("base = alt1 / alt2")
  if (step?.synonyms) {
    for (const pair of step.synonyms) {
      const eqIdx = pair.indexOf('=');
      if (eqIdx === -1) continue;
      const lhs = pair.slice(0, eqIdx).trim().toLowerCase();
      const rhsItems = pair
        .slice(eqIdx + 1)
        .split('/')
        .map((s) => s.trim())
        .filter(Boolean);
      const low = clean.toLowerCase().replace(/[.,;:!?]+$/, '');
      if (lhs && (low === lhs || low.includes(lhs) || lhs.includes(low))) {
        rhsItems.forEach(pushUnique);
      }
    }
  }

  // Match built-in curated IELTS Task 1 dictionary
  for (const [pattern, alts] of BUILTIN_SYNONYMS) {
    const m = clean.match(pattern);
    if (m) {
      alts.forEach((a) => pushUnique(a.replace(/\$1/g, m[1] ?? '')));
    }
  }

  // Safe generic fallbacks so every highlighted token always feels interactive
  if (variants.length < 2) {
    if (kind === 'conn') {
      if (clean.endsWith(',')) {
        ['Meanwhile,', 'Subsequently,', 'Notably,'].forEach(pushUnique);
      } else {
        ['In addition', 'Correspondingly', 'Notably'].forEach(pushUnique);
      }
    } else if (/^is\s+/i.test(clean)) {
      pushUnique(clean.replace(/^is\s+/i, 'becomes '));
      pushUnique(clean.replace(/^is\s+/i, 'gets '));
    } else if (/^was\s+/i.test(clean)) {
      pushUnique(clean.replace(/^was\s+/i, 'became '));
      pushUnique(clean.replace(/^was\s+/i, 'had been '));
    } else {
      ['recorded', 'experienced', 'exhibited'].forEach(pushUnique);
    }
  }

  return variants.slice(0, 4);
}

export function safeJsonExtract(text: string): unknown {
  const trimmed = text.trim();
  if (!trimmed) throw new Error('AI trả về nội dung rỗng.');
  try {
    return JSON.parse(trimmed);
  } catch {
    const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch && fenceMatch[1]) {
      return JSON.parse(fenceMatch[1].trim());
    }
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1));
    }
    throw new Error('Không thể đọc dữ liệu JSON từ phản hồi của AI.');
  }
}

export interface LabelBox {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export function resolveLabelCollisions(boxes: LabelBox[], gapX = 10, gapY = 6): Map<number, number> {
  // Returns vertical top offset (in px, negative shifts upward) to prevent overlapping 2D label badges
  const offsets = new Map<number, number>();
  const placed: Array<{ id: number; left: number; right: number; top: number; bottom: number }> = [];
  const sorted = [...boxes].sort((a, b) => a.x - b.x || a.y - b.y);

  for (const box of sorted) {
    let shiftY = 0;
    const left = box.x - box.w / 2;
    const right = box.x + box.w / 2;
    let attempts = 0;
    while (attempts < 8) {
      const top = box.y - box.h + shiftY;
      const bottom = box.y + shiftY;
      const hit = placed.find(
        (p) => left < p.right + gapX && right > p.left - gapX && top < p.bottom + gapY && bottom > p.top - gapY,
      );
      if (!hit) break;
      shiftY -= hit.bottom - top + gapY;
      attempts += 1;
    }
    offsets.set(box.id, shiftY);
    placed.push({
      id: box.id,
      left,
      right,
      top: box.y - box.h + shiftY,
      bottom: box.y + shiftY,
    });
  }
  return offsets;
}

export function resolveInitialChartTheme(topic: TopicSpec | null | undefined): ChartThemeMode {
  if (!topic || !isChartMode(topic.mode)) return 'color';
  return topic.defaultChartTheme === 'bw' ? 'bw' : 'color';
}

export interface IeltsBackupFile {
  version: number;
  app: 'ielts-3d-studio';
  exportedAt: string;
  topics: TopicSpec[];
  essays: Record<string, string>;
}

export function createBackupPayload(
  topics: TopicSpec[],
  essays: Record<string, string>,
): IeltsBackupFile {
  const cleanTopics = topics.map((t) => sanitizeTopic({ ...t, isCustom: true }));
  const topicIds = new Set(cleanTopics.map((t) => t.id));
  const filteredEssays: Record<string, string> = {};
  for (const [id, text] of Object.entries(essays)) {
    if (topicIds.has(id) && typeof text === 'string' && text.trim()) {
      filteredEssays[id] = text;
    }
  }
  return {
    version: 1,
    app: 'ielts-3d-studio',
    exportedAt: new Date().toISOString(),
    topics: cleanTopics,
    essays: filteredEssays,
  };
}

export interface ParsedImportResult {
  addedTopics: TopicSpec[];
  skippedDuplicates: number;
  mergedEssays: Record<string, string>;
  firstSelectedId: string | null;
}

function normalizePromptSignature(t: Pick<TopicSpec, 'prompt' | 'mode' | 'title'>): string {
  const p = (t.prompt || t.title || '').trim().toLowerCase().replace(/\s+/g, ' ');
  return `${t.mode}::${p}`;
}

export function parseImportJsonPayload(
  raw: unknown,
  existingTopics: TopicSpec[],
): ParsedImportResult {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Tệp JSON không hợp lệ hoặc bị trống.');
  }

  let candidateList: unknown[] = [];
  let rawEssays: Record<string, string> = {};

  if (Array.isArray(raw)) {
    candidateList = raw;
  } else {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj.topics)) {
      candidateList = obj.topics;
      if (obj.essays && typeof obj.essays === 'object') {
        for (const [k, v] of Object.entries(obj.essays as Record<string, unknown>)) {
          if (typeof v === 'string' && v.trim()) rawEssays[k] = v;
        }
      }
    } else if (Array.isArray(obj.steps) || typeof obj.mode === 'string') {
      candidateList = [obj];
    } else {
      throw new Error('Không tìm thấy dữ liệu đề bài hoặc bản sao lưu hợp lệ trong file JSON.');
    }
  }

  const existingIds = new Set(existingTopics.map((t) => t.id));
  const existingSignatures = new Set(existingTopics.map(normalizePromptSignature));
  const addedTopics: TopicSpec[] = [];
  const idRemap = new Map<string, string>();
  let skippedDuplicates = 0;

  for (let i = 0; i < candidateList.length; i++) {
    const item = candidateList[i];
    if (!item || typeof item !== 'object') continue;
    const itemObj = item as Record<string, unknown>;
    const originalId = typeof itemObj.id === 'string' && itemObj.id.trim() ? itemObj.id.trim() : '';

    // Validate strict structure so corrupt entries don't sneak in silently
    const validated = validateTopicSpec({
      ...itemObj,
      id: originalId || `imported-${Date.now()}-${i}`,
      isCustom: true,
    });

    const sig = normalizePromptSignature(validated);
    if (existingIds.has(validated.id) || (sig.length > 6 && existingSignatures.has(sig))) {
      skippedDuplicates += 1;
      if (originalId) idRemap.set(originalId, validated.id);
      continue;
    }

    existingIds.add(validated.id);
    existingSignatures.add(sig);
    if (originalId) idRemap.set(originalId, validated.id);
    addedTopics.push(validated);
  }

  if (addedTopics.length === 0 && skippedDuplicates === 0) {
    throw new Error('Không có đề bài hợp lệ nào trong tệp JSON.');
  }

  const mergedEssays: Record<string, string> = {};
  for (const [essayId, text] of Object.entries(rawEssays)) {
    const mappedId = idRemap.get(essayId) ?? essayId;
    mergedEssays[mappedId] = text;
  }

  const firstExistingMatch =
    addedTopics[0]?.id ??
    (candidateList.length > 0 && typeof (candidateList[0] as Record<string, unknown>)?.id === 'string'
      ? (candidateList[0] as Record<string, unknown>).id as string
      : null);

  return {
    addedTopics,
    skippedDuplicates,
    mergedEssays,
    firstSelectedId: firstExistingMatch,
  };
}
