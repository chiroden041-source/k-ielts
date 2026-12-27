import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applySmartColorFallback,
  countWords,
  formatExamTimer,
  getOverviewHints,
  getOverviewSample,
  getSynonymVariants,
  inferSmartAnim,
  isChartMode,
  isPartVisibleInMapView,
  isStepVisibleInMapView,
  isUnnaturalNeonColor,
  MATERIAL_PRESETS,
  normalizeHexColor,
  normalizeTopicCategory,
  parseHighlightedSample,
  resolveAmbientLifeCounts,
  resolveLabelCollisions,
  resolvePartMaterialVisual,
  safeJsonExtract,
  stitchEssay,
  validateTopicSpec,
} from './topicHelpers';
import { WEIRD_IELTS_LIBRARY } from '../data/library';
import { BANANA_PRICES_TOPIC } from '../data/bananaPricesData';

test('built-in library starts empty so user starts with a clean workspace', () => {
  assert.equal(WEIRD_IELTS_LIBRARY.length, 0);
});

test('hardcoded BANANA_PRICES_TOPIC matches exact 1994-2004 IELTS dataset and validates cleanly', () => {
  const topic = validateTopicSpec(BANANA_PRICES_TOPIC);
  assert.equal(topic.id, 'banana-prices-line-chart');
  assert.ok(topic.chartData);
  assert.equal(topic.mode, 'line_chart');
  assert.equal(topic.category, 'line_chart');
  assert.equal(topic.defaultChartTheme, 'color');
  assert.equal(topic.chartData.title, 'Banana prices, 1994 to 2004');
  assert.deepEqual(topic.chartData.labels, [
    '1994', '1995', '1996', '1997', '1998', '1999', '2000', '2001', '2002', '2003', '2004',
  ]);
  assert.deepEqual(topic.chartData.series[0].values, [1.88, 2.85, 2.0, 1.89, 2.03, 2.24, 2.08, 1.6, 2.1, 2.18, 2.57]);
  assert.deepEqual(topic.chartData.series[1].values, [1.68, 1.68, 1.68, 1.68, 1.55, 1.75, 1.31, 1.78, 1.63, 1.0, 1.58]);
  assert.deepEqual(topic.chartData.series[2].values, [1.4, 1.25, 1.52, 1.49, 1.35, 1.54, 1.23, 1.44, 1.22, 1.19, 1.19]);
  assert.deepEqual(topic.chartData.series[3].values, [0.78, 1.15, 1.15, 1.02, 1.15, 1.09, 1.09, 1.09, 1.09, 1.09, 1.09]);
  assert.ok(topic.steps.length >= 4);
});

test('normalizeHexColor adds missing hash and expands shorthand', () => {
  assert.equal(normalizeHexColor('22c55e', '#000000'), '#22c55e');
  assert.equal(normalizeHexColor('#f90', '#000000'), '#ff9900');
  assert.equal(normalizeHexColor('0x38bdf8', '#000000'), '#38bdf8');
  assert.equal(normalizeHexColor('not-a-color', '#0284c7'), '#0284c7');
});

test('semantic material palette replaces missing, neon, or purple colors without rainbow cycling', () => {
  assert.equal(isUnnaturalNeonColor('#7c3aed'), true);
  assert.equal(isUnnaturalNeonColor('#ec4899'), true);
  assert.equal(isUnnaturalNeonColor('#f59e0b'), false);
  assert.equal(isUnnaturalNeonColor('#4d7c0f'), false);

  const purpleSun = resolvePartMaterialVisual({
    geo: 'sphere',
    p: [0, 3, 0],
    s: [1, 1, 1],
    material: 'sun_fire',
    color: '#7c3aed',
  });
  assert.equal(purpleSun.color, MATERIAL_PRESETS.sun_fire.color);
  assert.equal(purpleSun.emissive, '#d97706');
  assert.equal(purpleSun.emissiveIntensity, 0.8);

  const blueTree = resolvePartMaterialVisual({
    geo: 'cone',
    p: [0, 1, 0],
    s: [1, 1.5, 1],
    material: 'leaf_fresh',
    color: '#0284c7',
  });
  assert.equal(blueTree.color, MATERIAL_PRESETS.leaf_fresh.color);
  assert.equal(blueTree.roughness, 0.85);

  const harmoniousLeaf = resolvePartMaterialVisual({
    geo: 'cone',
    p: [0, 1, 0],
    s: [1, 1.5, 1],
    material: 'leaf_dry',
    color: '#65a30d',
  });
  assert.equal(harmoniousLeaf.color, '#65a30d');
  assert.equal(harmoniousLeaf.roughness, 0.9);

  const unknownFallback = applySmartColorFallback([
    { geo: 'box', p: [0, 0.1, 0], s: [2, 0.2, 2] },
    { geo: 'cylinder', p: [0, 0.9, 0], s: [1, 1.2, 1], color: '#a855f7' },
    { geo: 'box', p: [0, 1.5, 0], s: [1, 0.8, 1], material: 'tea_ripe' },
    { geo: 'cylinder', p: [1, 1.0, 0], s: [0.6, 1.2, 0.6], material: 'metal' },
  ]);
  assert.equal(unknownFallback[0].color, '#c7bfb3');
  assert.equal(unknownFallback[1].color, '#c7bfb3');
  assert.equal(unknownFallback[2].color, '#5c3317');
  assert.equal(unknownFallback[3].color, '#525a65');
  assert.equal(unknownFallback[3].metalness, 0.5);
});

test('validateTopicSpec accepts color/c/hex, expands anims, enforces linear spacing, and adds default connectors', () => {
  const result = validateTopicSpec({
    title: 'Tea Making',
    mode: 'linear',
    theme: { sky: 'not-a-color', ground: '#abc' },
    steps: [
      {
        label: 'Stage A',
        pos: [0, 0, 0],
        parts: [
          { geo: 'sphere', p: [0, 3, 0], s: [1, 1, 1], color: 'facc15', anim: 'pulse' },
        ],
      },
      {
        label: 'Stage B',
        pos: [1.5, 0, 0], // too close -> auto-spaced >= 5.0
        parts: [
          { geo: 'cylinder', p: [0, 0.8, 0], s: [1, 1, 1], hex: '22c55e', anim: 'flow_drop' },
        ],
      },
    ],
  });
  assert.equal(result.theme.sky, '#eef0ee');
  assert.equal(result.theme.ground, '#aabbcc');
  assert.equal(result.steps[0].parts[0].color, '#facc15');
  assert.equal(result.steps[0].parts[0].anim, 'pulse');
  assert.equal(result.steps[1].parts[0].color, '#22c55e');
  assert.equal(result.steps[1].parts[0].anim, 'flow_drop');
  assert.ok(Math.abs(result.steps[1].pos[0] - result.steps[0].pos[0]) >= 5.0);
  assert.equal(result.connectors?.length, 1);
});

test('inferSmartAnim detects sun pulse and water bob when AI leaves anim none', () => {
  assert.equal(
    inferSmartAnim({ geo: 'sphere', p: [0, 2.8, 0], s: [0.8, 0.8, 0.8], color: '#facc15' }),
    'pulse',
  );
  assert.equal(
    inferSmartAnim({ geo: 'cylinder', p: [0, 1.0, 0], s: [1, 1, 1], color: '#38bdf8' }),
    'bob',
  );
});

test('resolveLabelCollisions shifts overlapping 2D badges upward cleanly', () => {
  const shifts = resolveLabelCollisions([
    { id: 1, x: 200, y: 180, w: 150, h: 28 },
    { id: 2, x: 240, y: 182, w: 150, h: 28 },
  ]);
  assert.equal(shifts.get(1), 0);
  assert.ok((shifts.get(2) ?? 0) < -20);
});

test('map visibility filtering handles before, after, kept, and diff modes', () => {
  const mapTopic = validateTopicSpec({
    id: 'test-map-vis',
    title: 'Map Visibility Fixture',
    prompt: 'The maps show changes in a coastal village.',
    mode: 'map',
    steps: [
      { id: 1, label: 'Farmland', vi: 'Đất nông nghiệp', pos: [-2, 0, 0], mapStage: 'before', parts: [{ geo: 'box', p: [0, 0.2, 0], s: [1, 0.3, 1] }] },
      { id: 2, label: 'Housing', vi: 'Khu dân cư', pos: [0, 0, 0], mapStage: 'after', parts: [{ geo: 'box', p: [0, 0.5, 0], s: [1, 1, 1] }] },
      { id: 3, label: 'Primary School', vi: 'Trường học', pos: [2, 0, 0], mapStage: 'kept', parts: [{ geo: 'box', p: [0, 0.5, 0], s: [1, 1, 1] }] },
    ],
  });
  const farmland = mapTopic.steps.find((s) => s.mapStage === 'before')!;
  const housing = mapTopic.steps.find((s) => s.mapStage === 'after')!;
  const school = mapTopic.steps.find((s) => s.mapStage === 'kept')!;

  assert.equal(isStepVisibleInMapView(farmland, 'map', 'before'), true);
  assert.equal(isStepVisibleInMapView(farmland, 'map', 'after'), false);
  assert.equal(isStepVisibleInMapView(farmland, 'map', 'diff'), true);

  assert.equal(isStepVisibleInMapView(housing, 'map', 'before'), false);
  assert.equal(isStepVisibleInMapView(housing, 'map', 'after'), true);
  assert.equal(isStepVisibleInMapView(housing, 'map', 'diff'), true);

  assert.equal(isStepVisibleInMapView(school, 'map', 'before'), true);
  assert.equal(isStepVisibleInMapView(school, 'map', 'after'), true);
  assert.equal(isPartVisibleInMapView(school.parts[0], school, 'map', 'after'), true);
});

test('parseHighlightedSample extracts verb and connector tokens without HTML injection', () => {
  const tokens = parseHighlightedSample(
    '<span class="conn-hl">Initially,</span> water <span class="verb-hl">is heated</span> quickly.',
  );
  assert.deepEqual(tokens, [
    { kind: 'conn', text: 'Initially,' },
    { kind: 'text', text: 'water' },
    { kind: 'verb', text: 'is heated' },
    { kind: 'text', text: 'quickly.' },
  ]);
});

test('stitchEssay and countWords produce accurate Task 1 draft metrics', () => {
  const essay = stitchEssay(BANANA_PRICES_TOPIC, {
    1: 'At the first stage, Japan banana prices rose sharply to $2.85 per kilogram.',
    2: 'In 2001, France briefly overtook Japan at $1.78.',
  });
  assert.ok(essay.includes('The graph below gives information'));
  assert.ok(essay.includes('Japan banana prices rose sharply'));
  assert.ok(countWords(essay) > 30);
  assert.equal(countWords('   '), 0);
});

test('safeJsonExtract handles fenced markdown JSON from LLM outputs', () => {
  const parsed = safeJsonExtract('```json\n{"ok":true,"n":4}\n```') as { ok: boolean; n: number };
  assert.equal(parsed.ok, true);
  assert.equal(parsed.n, 4);
});

test('validateTopicSpec sanitizes ambientLife counts and resolveAmbientLifeCounts infers defaults', () => {
  const customMap = validateTopicSpec({
    title: 'Test Map',
    prompt: 'The maps show a coastal farmland village with a primary school and main road.',
    mode: 'map',
    steps: [
      { id: 1, label: 'Farmland', vi: 'Đất nông nghiệp', pos: [-3, 0, 0], mapStage: 'before', parts: [] },
      { id: 2, label: 'Housing Estate', vi: 'Khu dân cư', pos: [-3, 0, 0], mapStage: 'after', parts: [] },
      { id: 3, label: 'Primary School', vi: 'Trường học', pos: [2, 0, 0], mapStage: 'both', parts: [] },
    ],
    ambientLife: { before: { animals: 99, cars: -3 }, after: { pedestrians: 6, cars: 4, animals: 0 } },
  });
  assert.equal(customMap.ambientLife?.before?.animals, 8);
  assert.equal(customMap.ambientLife?.before?.cars, 0);

  const afterCounts = resolveAmbientLifeCounts(customMap, 'after');
  assert.equal(afterCounts.animals, 0);
  assert.equal(afterCounts.cars, 4);
  assert.equal(afterCounts.pedestrians, 6);

  const inferredMap = validateTopicSpec({
    title: 'Inferred Campus Map',
    prompt: 'The maps show a primary school campus.',
    mode: 'map',
    steps: [
      { id: 1, label: 'School', vi: 'Trường học', pos: [0, 0, 0], mapStage: 'both', parts: [] },
    ],
  });
  const inferredAfter = resolveAmbientLifeCounts(inferredMap, 'after');
  assert.ok(inferredAfter.students > 0);
  assert.ok(inferredAfter.pedestrians > 0);
});

test('chart modes validate without 3D parts and include line, pie, table, and mixed', () => {
  assert.equal(isChartMode('line_chart'), true);
  assert.equal(isChartMode('bar_chart'), true);
  assert.equal(isChartMode('pie_chart'), true);
  assert.equal(isChartMode('table'), true);
  assert.equal(isChartMode('mixed_chart'), true);
  assert.equal(isChartMode('map'), false);

  const pie = validateTopicSpec({
    id: 'pie-fixture',
    title: 'Energy Pie',
    mode: 'pie_chart',
    chartData: {
      title: 'Electricity Sources',
      unit: '%',
      labels: ['Coal', 'Gas', 'Wind'],
      series: [
        { name: '2000', values: [50, 30, 20] },
        { name: '2020', values: [20, 40, 40] },
      ],
    },
    steps: [{ id: 1, label: 'Coal drop', vi: 'Than giảm', pos: [0, 0, 0], parts: [] }],
  });
  assert.ok(pie.chartData && pie.chartData.series.length === 2);
});

test('getSynonymVariants returns multiple swap options and formatExamTimer formats MM:SS', () => {
  const vars = getSynonymVariants('accounted for', 'verb');
  assert.ok(vars.length >= 3);
  assert.equal(vars[0], 'accounted for');
  assert.ok(vars.includes('made up'));

  const connVars = getSynonymVariants('In contrast,', 'conn');
  assert.ok(connVars.length >= 2);

  assert.equal(formatExamTimer(1200), '20:00');
  assert.equal(formatExamTimer(65), '01:05');
  assert.equal(formatExamTimer(-5), '00:00');
});

test('BANANA_PRICES_TOPIC has 2 overviewHints, overviewSample, and valid category/subType', () => {
  const hints = getOverviewHints(BANANA_PRICES_TOPIC);
  assert.equal(hints.length, 2);
  assert.ok(getOverviewSample(BANANA_PRICES_TOPIC).length > 30);
  const info = normalizeTopicCategory(BANANA_PRICES_TOPIC);
  assert.equal(info.category, 'line_chart');
  assert.equal(info.processSubType, null);
});

test('normalizeTopicCategory migrates legacy localStorage topics cleanly without losing data', () => {
  const legacyTea = validateTopicSpec({
    title: 'Quy trình làm trà ô long',
    prompt: 'The diagram shows how oolong tea is manufactured.',
    mode: 'linear',
    overview: 'Overall, the process involves seven linear stages from plucking to packaging.',
    steps: [
      { id: 1, label: 'Plucking', vi: 'Hái trà', pos: [0, 0, 0], verbs: ['are plucked'], synonyms: [], chunks: [], grammarTip: '', sampleHtml: '', parts: [] },
      { id: 2, label: 'Packing', vi: 'Đóng gói', pos: [5, 0, 0], verbs: ['are packed'], synonyms: [], chunks: [], grammarTip: '', sampleHtml: '', parts: [] },
    ],
  });
  assert.equal(legacyTea.category, 'process');
  assert.equal(legacyTea.processSubType, 'manufacturing');
  assert.equal(legacyTea.overviewHints?.length, 2);
  assert.ok(legacyTea.overviewSample?.includes('seven linear stages'));

  const legacyCycle = normalizeTopicCategory({
    mode: 'cycle',
    title: 'Chu trình nước tự nhiên',
    prompt: 'The diagram illustrates the natural water cycle.',
    grammarTag: '',
  });
  assert.equal(legacyCycle.category, 'process');
  assert.equal(legacyCycle.processSubType, 'natural');

  const legacyDiagram = normalizeTopicCategory({
    mode: 'diagram',
    title: 'Cấu tạo khinh khí cầu',
    prompt: 'How a hot air balloon works.',
    grammarTag: '',
  });
  assert.equal(legacyDiagram.category, 'process');
  assert.equal(legacyDiagram.processSubType, 'diagram_evolution');

  const legacyMap = normalizeTopicCategory({
    mode: 'map',
    title: 'Town Map 2000-2020',
    prompt: 'Maps show changes.',
    grammarTag: '',
  });
  assert.equal(legacyMap.category, 'maps');
  assert.equal(legacyMap.processSubType, null);
});

test('studio 3D engine supports 8 new geometries, parametric fields, smart anims, and diffSummary/detailParts', async () => {
  const { mergeResculptResult } = await import('./topicHelpers');

  assert.equal(inferSmartAnim({ geo: 'gear', p: [0, 1, 0], s: [0.8, 0.8, 0.8] }), 'spin');
  assert.equal(inferSmartAnim({ geo: 'steam_puff', p: [0, 2, 0], s: [0.6, 0.6, 0.6] }), 'rise');
  assert.equal(inferSmartAnim({ geo: 'droplet', p: [0, 1.5, 0], s: [0.3, 0.4, 0.3] }), 'flow_drop');

  const studioTopic = validateTopicSpec({
    title: 'Solar Heater Studio',
    prompt: 'The diagram shows how a solar water heater works.',
    mode: 'diagram',
    sourceImage: 'data:image/jpeg;base64,/9j/4AAQ',
    overview: 'Overall, cold water is heated via solar collectors.',
    steps: [
      {
        id: 1,
        label: 'Collector Box',
        vi: 'Hộp thu nhiệt mặt trời',
        pos: [-3, 0, 0],
        diffSummary: 'Nước lạnh 20°C → Nóng 65°C',
        verbs: ['absorbs radiation', 'heats up'],
        synonyms: ['absorb = capture'],
        chunks: ['solar radiation'],
        grammarTip: 'Dùng thì hiện tại đơn bị động.',
        sampleHtml: '<span class="verb-hl">is heated</span>',
        parts: [
          { geo: 'rounded_box', p: [0, 0.5, 0], s: [2, 0.8, 1.4], layer: 'shell', material: 'metal' },
          { geo: 'tapered_cylinder', p: [0, 1.1, 0], s: [0.5, 0.9, 0.5], topR: 0.15, bottomR: 0.45, material: 'metal' },
          { geo: 'ellipsoid', p: [0.4, 0.8, 0], s: [0.5, 0.3, 0.5], material: 'sun_fire' },
          { geo: 'curved_tube', p: [0, 0.8, 0], s: [1, 1, 1], points: [[-0.5, 0, 0], [0, 0.4, 0], [0.5, 0, 0]], material: 'water' },
          { geo: 'glass_container', p: [0, 1.0, 0], s: [1.2, 1.0, 1.2], material: 'water', opacity: 0.34 },
          { geo: 'gear', p: [0.8, 0.6, 0], s: [0.5, 0.5, 0.5], layer: 'inner', material: 'metal' },
          { geo: 'steam_puff', p: [0, 1.8, 0], s: [0.4, 0.4, 0.4], material: 'paper_pack' },
          { geo: 'droplet', p: [-0.4, 1.4, 0], s: [0.2, 0.3, 0.2], material: 'water' },
        ],
        detailParts: [
          { geo: 'gear', p: [0, 0.3, 0], s: [0.5, 0.5, 0.5], material: 'metal' },
        ],
      },
    ],
  });

  const s = studioTopic.steps[0];
  assert.equal(studioTopic.sourceImage, 'data:image/jpeg;base64,/9j/4AAQ');
  assert.equal(s.diffSummary, 'Nước lạnh 20°C → Nóng 65°C');
  assert.equal(s.parts.length, 8);
  assert.equal(s.parts[0].geo, 'rounded_box');
  assert.equal(s.parts[0].layer, 'shell');
  assert.equal(s.parts[1].topR, 0.15);
  assert.equal(s.parts[1].bottomR, 0.45);
  assert.equal(s.parts[3].points?.length, 3);
  assert.equal(inferSmartAnim(s.parts[5]), 'spin');
  assert.equal(inferSmartAnim(s.parts[6]), 'rise');
  assert.equal(inferSmartAnim(s.parts[7]), 'flow_drop');
  assert.equal(s.detailParts?.length, 1);

  const resculpted = mergeResculptResult(studioTopic, {
    steps: [
      {
        id: 1,
        diffSummary: 'Thêm ống đồng & hơi nước',
        parts: [
          { geo: 'rounded_box', p: [0, 0.6, 0], s: [2.2, 1.0, 1.6], layer: 'shell', material: 'metal' },
          { geo: 'steam_puff', p: [0, 2.0, 0], s: [0.5, 0.5, 0.5], material: 'paper_pack' },
        ],
        detailParts: [
          { geo: 'droplet', p: [0, 0.25, 0], s: [0.3, 0.4, 0.3], material: 'water' },
        ],
      },
    ],
  });

  // 100% learning data preserved!
  assert.equal(resculpted.prompt, studioTopic.prompt);
  assert.equal(resculpted.sourceImage, studioTopic.sourceImage);
  assert.equal(resculpted.overviewSample, studioTopic.overviewSample);
  assert.deepEqual(resculpted.steps[0].verbs, s.verbs);
  assert.deepEqual(resculpted.steps[0].synonyms, s.synonyms);
  assert.deepEqual(resculpted.steps[0].chunks, s.chunks);
  assert.equal(resculpted.steps[0].grammarTip, s.grammarTip);
  assert.equal(resculpted.steps[0].sampleHtml, s.sampleHtml);
  // Only 3D geometry & diffSummary updated!
  assert.equal(resculpted.steps[0].diffSummary, 'Thêm ống đồng & hơi nước');
  assert.equal(resculpted.steps[0].parts.length, 2);
  assert.equal(resculpted.steps[0].detailParts?.[0].geo, 'droplet');
});

test('sanitizeTopic deduplicates step IDs, fixes NaN/zero vectors, drops orphan connectors, and survives invalid payloads', async () => {
  const { sanitizeTopic } = await import('./topicHelpers');

  const dirty = sanitizeTopic({
    title: 'Dirty AI Output',
    mode: 'diagram',
    steps: [
      {
        id: 1,
        label: '   ',
        pos: [Number.NaN, Number.POSITIVE_INFINITY, 0],
        parts: [
          { geo: 'box', p: [0, Number.NaN, 0], s: [0, 0, -2], r: [Number.NaN, 0, 0] },
        ],
      },
      {
        id: 1, // duplicate ID!
        label: 'Heater',
        pos: [0, 0, 0],
        parts: [
          { geo: 'cylinder', p: [0, 1, 0], s: [1, 1, 1] },
        ],
      },
      {
        id: 1, // duplicate ID again!
        label: 'Outlet',
        pos: [0, 0, 0],
        parts: [
          { geo: 'sphere', p: [0, 1, 0], s: [0.5, 0.5, 0.5] },
        ],
      },
    ],
    connectors: [
      { from: 1, to: 999 }, // orphan!
      { from: 1, to: 1 },   // self-loop!
      { from: 1, to: 2 },   // valid!
    ],
  });

  // All IDs unique
  const ids = dirty.steps.map((s) => s.id);
  assert.equal(new Set(ids).size, 3);
  // Empty label replaced
  assert.equal(dirty.steps[0].label, 'Step 1');
  // All positions finite and auto-spread (no overlap)
  for (const st of dirty.steps) {
    assert.ok(st.pos.every((n) => Number.isFinite(n)));
  }
  const dist01 = Math.hypot(
    dirty.steps[0].pos[0] - dirty.steps[1].pos[0],
    dirty.steps[0].pos[2] - dirty.steps[1].pos[2],
  );
  assert.ok(dist01 > 2.0, `Expected non-overlapping auto-spread, got ${dist01}`);
  // Zero/NaN part scale clamped away from 0, NaN position fixed
  assert.ok(dirty.steps[0].parts[0].s.every((n) => Number.isFinite(n) && n >= 0.03));
  assert.ok(dirty.steps[0].parts[0].p.every((n) => Number.isFinite(n)));
  assert.ok(dirty.steps[0].parts[0].r?.every((n) => Number.isFinite(n)));
  // Only valid non-self connector remains
  assert.deepEqual(
    dirty.connectors?.map((c) => [c.from, c.to]),
    [[1, 2]],
  );

  // Completely corrupted input produces safe fallback instead of crashing
  const fallback = sanitizeTopic(null);
  assert.ok(fallback.steps.length >= 1);
  assert.ok(fallback.steps[0].label.length > 0);
});

test('procedural prop and all 12 kinetic action kinds sanitize cleanly and preserve in resculpt', async () => {
  const { mergeResculptResult } = await import('./topicHelpers');
  const allActions = [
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
  ];

  const topic = validateTopicSpec({
    title: 'Pineapple Juice Process',
    prompt: 'The diagram shows how pineapples are processed into juice.',
    mode: 'linear',
    steps: [
      {
        id: 1,
        label: 'Growing',
        vi: 'Trồng dứa',
        pos: [0, 0, 0],
        actions: [
          { type: 'sun_rays', color: '#f59e0b' },
          { type: 'grow_mature', targetProp: 'pineapple', color: '#e09115' },
          { type: 'invalid_action' }, // dropped!
        ],
        parts: [{ geo: 'cylinder', prop: 'pineapple', p: [0, 0.5, 0], s: [1, 1, 1] }],
      },
      {
        id: 2,
        label: 'Washing',
        vi: 'Rửa sạch',
        pos: [5, 0, 0],
        actions: [{ type: 'water_wash', color: '#a855f7' }], // neon purple stripped!
        parts: [{ geo: 'cylinder', prop: 'invalid_prop', p: [0, 0.5, 0], s: [1, 1, 1] }],
      },
    ],
  });

  assert.equal(topic.steps[0].parts[0].prop, 'pineapple');
  assert.equal(topic.steps[0].actions?.length, 2);
  assert.equal(topic.steps[0].actions?.[0].type, 'sun_rays');
  assert.equal(topic.steps[0].actions?.[1].targetProp, 'pineapple');
  assert.equal(topic.steps[1].parts[0].prop, undefined);
  assert.equal(topic.steps[1].actions?.[0].color, undefined); // unnatural purple rejected

  // Verify every one of the 12 action types is accepted
  for (const actType of allActions) {
    const t = validateTopicSpec({
      title: `Action ${actType}`,
      mode: 'linear',
      steps: [
        {
          id: 1,
          label: actType,
          pos: [0, 0, 0],
          actions: [{ type: actType }],
          parts: [{ geo: 'box', p: [0, 0.5, 0], s: [1, 1, 1] }],
        },
      ],
    });
    assert.equal(t.steps[0].actions?.[0].type, actType);
  }

  // mergeResculptResult preserves existing actions if patch omits them, and replaces if provided
  const resculpted = mergeResculptResult(topic, {
    steps: [
      { id: 1, parts: [{ geo: 'box', prop: 'crate_box', p: [0, 0.5, 0], s: [1, 1, 1] }] },
      {
        id: 2,
        parts: [{ geo: 'cylinder', prop: 'bottle', p: [0, 0.5, 0], s: [1, 1, 1] }],
        actions: [{ type: 'pack_seal', targetProp: 'crate_box' }],
      },
    ],
  });
  assert.equal(resculpted.steps[0].actions?.[0].type, 'sun_rays');
  assert.equal(resculpted.steps[1].actions?.[0].type, 'pack_seal');
});

test('enforceUSLayout arranges linear processes with >= 6 steps into 2-row U/S-shape coordinates', async () => {
  const { enforceUSLayout } = await import('./topicHelpers');
  const makeSteps = (count: number) =>
    Array.from({ length: count }, (_, i) => ({
      id: i + 1,
      label: `Stage ${i + 1}`,
      vi: `Bước ${i + 1}`,
      pos: [i * 2, 0, 0] as [number, number, number],
      verbs: [],
      synonyms: [],
      chunks: [],
      grammarTip: '',
      sampleHtml: '',
      parts: [{ geo: 'box' as const, p: [0, 0.5, 0] as [number, number, number], s: [1, 1, 1] as [number, number, number] }],
    }));

  // 5 steps stay single-row
  const five = enforceUSLayout(makeSteps(5));
  assert.ok(five.every((s) => s.pos[2] === 0));

  // 6 steps -> 3 top (left->right) + 3 bottom (right->left)
  const six = validateTopicSpec({
    title: '6 Step Process',
    mode: 'linear',
    steps: makeSteps(6),
  });
  assert.equal(six.steps.length, 6);
  assert.ok(six.steps[0].pos[2] < 0);
  assert.ok(six.steps[1].pos[2] < 0);
  assert.ok(six.steps[2].pos[2] < 0);
  assert.ok(six.steps[0].pos[0] < six.steps[1].pos[0] && six.steps[1].pos[0] < six.steps[2].pos[0]);
  assert.ok(six.steps[3].pos[2] > 0);
  assert.ok(six.steps[4].pos[2] > 0);
  assert.ok(six.steps[5].pos[2] > 0);
  assert.ok(six.steps[3].pos[0] > six.steps[4].pos[0] && six.steps[4].pos[0] > six.steps[5].pos[0]);
  // Right edge lines up vertically for a neat U-turn drop
  assert.equal(six.steps[2].pos[0], six.steps[3].pos[0]);

  // 7 steps -> 4 top + 3 bottom
  const seven = enforceUSLayout(makeSteps(7));
  assert.ok(seven[3].pos[2] < 0);
  assert.ok(seven[4].pos[2] > 0);
  assert.equal(seven[3].pos[0], seven[4].pos[0]);
});

test('inputs and conditions sanitize cleanly, format overview summary, and preserve in resculpt', async () => {
  const { sanitizeStepInputs, sanitizeConditions, formatInputSummaryLine, mergeResculptResult } = await import(
    './topicHelpers'
  );

  const rawInputs = [
    { name: 'Water', amount: 'High pressure', visualType: 'liquid', color: '#38bdf8' },
    { name: 'Sugar', amount: '1/4 cup', visualType: 'powder', color: '#a855f7' }, // purple stripped -> fallback
    { name: 'Cullet', amount: '50%', visualType: 'solid', color: '#b45309' },
    { name: 'Steam', amount: '180°C', visualType: 'gas', color: '#cbd5e1' },
    { name: 'Overflow', amount: 'extra', visualType: 'solid', color: '#94a3b8' }, // capped at 4
    { name: '   ', amount: 'empty', visualType: 'liquid', color: '#38bdf8' }, // dropped
  ];
  const cleanInputs = sanitizeStepInputs(rawInputs);
  assert.ok(cleanInputs);
  assert.equal(cleanInputs.length, 4);
  assert.equal(cleanInputs[0].name, 'Water');
  assert.equal(cleanInputs[0].amount, 'High pressure');
  assert.equal(cleanInputs[1].visualType, 'powder');
  assert.equal(isUnnaturalNeonColor(cleanInputs[1].color), false);
  assert.equal(cleanInputs[2].visualType, 'solid');
  assert.equal(cleanInputs[3].visualType, 'gas');

  const cleanConds = sanitizeConditions(['1,500°C', '1,500°C', '  Blow-moulded ', '', '10 min', 'pH 4', 'extra5']);
  assert.deepEqual(cleanConds, ['1,500°C', 'Blow-moulded', '10 min', 'pH 4']);

  const glass = validateTopicSpec({
    id: 'glass-fixture',
    title: 'Tái chế thủy tinh',
    mode: 'cycle',
    steps: [
      { id: 1, label: 'Collection', vi: 'Thu gom', pos: [0, 0, 0], parts: [] },
      { id: 2, label: 'Washing', vi: 'Rửa sạch', pos: [5, 0, 0], parts: [] },
      {
        id: 3,
        label: 'Melting & Moulding',
        vi: 'Nung chảy',
        pos: [10, 0, 0],
        inputs: [
          { name: 'Soda ash', amount: '15%', visualType: 'powder', color: '#e2e8f0' },
          { name: 'Crushed glass', amount: '50%', visualType: 'solid', color: '#b45309' },
        ],
        conditions: ['1,500°C', 'Blow-moulded'],
        parts: [],
      },
    ],
  });
  const summaryStep3 = formatInputSummaryLine(glass.steps[2]);
  assert.equal(summaryStep3, '+2 nguyên liệu · 1,500°C');
  assert.equal(formatInputSummaryLine(glass.steps[0]), null);

  const resculpted = mergeResculptResult(glass, {
    steps: [
      { id: 3, parts: [{ geo: 'cylinder', p: [0, 1, 0], s: [1, 1.5, 1], material: 'metal' }] },
    ],
  });
  assert.equal(resculpted.steps[2].inputs?.length, 2);
  assert.deepEqual(resculpted.steps[2].conditions, ['1,500°C', 'Blow-moulded']);
});

test('computeDualMapLayout separates dual maps dynamically with minimum gap and auto-vertical ratio', async () => {
  const { computeDualMapLayout } = await import('./topicHelpers');

  // Normal aspect -> horizontal default
  const h = computeDualMapLayout(18.2, 14.2);
  assert.equal(h.layout, 'horizontal');
  assert.ok(h.gap >= 4.5);
  assert.equal(h.beforeOffset[0], -(18.2 / 2 + h.gap));
  assert.equal(h.afterOffset[0], 18.2 / 2 + h.gap);
  assert.equal(h.beforeOffset[1], 0);

  // Wide floorplan (mapW > mapD * 1.45) -> auto-vertical
  const vAuto = computeDualMapLayout(26, 14);
  assert.equal(vAuto.layout, 'vertical');
  assert.ok(vAuto.gap >= 4.5);
  assert.equal(vAuto.beforeOffset[0], 0);
  assert.equal(vAuto.beforeOffset[1], -(14 / 2 + vAuto.gap));
  assert.equal(vAuto.afterOffset[1], 14 / 2 + vAuto.gap);

  // Explicit override
  const vManual = computeDualMapLayout(18.2, 14.2, 'vertical');
  assert.equal(vManual.layout, 'vertical');
  assert.ok(Math.abs(vManual.afterOffset[1] - vManual.beforeOffset[1]) > 14.2 + 8.5);
});

test('sanitizeMapLabels, inferStepChangeType, and floorText layout handle 3D architectural labels cleanly', async () => {
  const { CHANGE_TYPE_META, inferStepChangeType, sanitizeMapLabels } = await import('./topicHelpers');
  const { computeFloorTextLayout, resolveFloorLabelOverlaps, wrapFloorLabelLines } = await import('./floorText');

  assert.equal(CHANGE_TYPE_META.removed.shortEn, 'Removed');
  assert.equal(CHANGE_TYPE_META.added.shortEn, 'Added');
  assert.equal(CHANGE_TYPE_META.expanded.shortEn, 'Expanded');
  assert.equal(CHANGE_TYPE_META.unchanged.shortEn, 'Unchanged');

  assert.equal(inferStepChangeType({ mapStage: 'before', label: 'Farmland', vi: 'Đất nông nghiệp' }), 'removed');
  assert.equal(inferStepChangeType({ mapStage: 'after', label: 'Housing', vi: 'Khu dân cư mới' }), 'added');
  assert.equal(inferStepChangeType({ mapStage: 'after', label: 'Primary School', vi: 'Mở rộng trường tiểu học' }), 'expanded');
  assert.equal(inferStepChangeType({ mapStage: 'kept', label: 'River', vi: 'Sông giữ nguyên' }), 'unchanged');

  const cleaned = sanitizeMapLabels([
    { text: '  Reception  ', pos: [1, 0.5, 2], width: 3.4, depth: 1.8, mapState: 'both', changeType: 'unchanged', stepId: 3 },
    { text: '', pos: [0, 0, 0], mapState: 'both', changeType: 'added' },
    { text: 'Changing room', pos: [-4.5, 0.5], width: 1.5, depth: 4.8, mapState: 'both', changeType: 'unchanged', stepId: 1 },
    { text: 'Seating', pos: [Number.NaN, -1, 4], mapState: 'invalid', changeType: 'unknown' },
    { text: 'Hospital Rd', pos: [-2.4, 0.24, 0], width: 1.4, depth: 6.2, rotateVertical: false, mapState: 'both', changeType: 'unchanged' },
    { text: 'Bus stop', pos: [-1.2, 0.24, 2.0], width: 2.8, depth: 1.4, mapState: 'both', changeType: 'unchanged' },
  ]);
  assert.equal(cleaned.length, 5);
  assert.equal(cleaned[0].text, 'Reception');
  assert.equal(cleaned[0].stepId, 3);
  assert.equal(cleaned[0].width, 3.4);
  assert.equal(cleaned[0].depth, 1.8);
  assert.equal(cleaned[0].rotateVertical, undefined);

  // 2-tuple [x, z] maps cleanly to [x, 0.24, z] and auto-infers rotateVertical for narrow tall rooms
  assert.deepEqual(cleaned[1].pos, [-4.5, 0.24, 0.5]);
  assert.equal(cleaned[1].rotateVertical, true);

  assert.equal(cleaned[2].mapState, 'both');
  assert.equal(cleaned[2].pos[0], 0);
  assert.ok(cleaned[2].pos[1] >= 0.14);

  // North-South narrow road (depth > width * 1.25) strictly forces rotateVertical = true
  assert.equal(cleaned[3].text, 'Hospital Rd');
  assert.equal(cleaned[3].rotateVertical, true);

  // Compact repeated landmarks like Bus stop clamp to <= 1.6 x 0.6
  assert.equal(cleaned[4].text, 'Bus stop');
  assert.ok((cleaned[4].width ?? 99) <= 1.6);
  assert.ok((cleaned[4].depth ?? 99) <= 0.6);

  // Floor text layout rotates long axis along depth without squashing letters
  const verticalLayout = computeFloorTextLayout(cleaned[1]);
  assert.equal(verticalLayout.rotated, true);
  assert.ok(verticalLayout.planeWidth > verticalLayout.planeHeight);
  assert.ok(verticalLayout.fontPx >= 30 && verticalLayout.fontPx <= 94);

  const busLayout = computeFloorTextLayout(cleaned[4]);
  assert.equal(busLayout.isCompactLandmark, true);
  assert.ok(busLayout.planeWidth <= 1.6);
  assert.ok(busLayout.planeHeight <= 0.6);

  const entranceLayout = computeFloorTextLayout({ text: 'Entrance', width: 2.6, depth: 1.4 });
  assert.equal(entranceLayout.isEntrance, true);
  assert.equal(entranceLayout.rotated, false);

  const wrapped = wrapFloorLabelLines('Outdoor courts', 9);
  assert.deepEqual(wrapped, ['Outdoor', 'courts']);

  const colonWrapped = wrapFloorLabelLines('Car park: staff & public', 14);
  assert.deepEqual(colonWrapped, ['Car park:', 'staff & public']);

  // 2D floor overlap solver separates colliding labels cleanly via shrink (0.85x) and nudge
  const resolved = resolveFloorLabelOverlaps([
    { x: 0, z: 0, spanX: 3.0, spanZ: 1.2 },
    { x: 0.4, z: 0.2, spanX: 1.8, spanZ: 0.8 },
  ]);
  assert.equal(resolved[0].scale, 1);
  assert.equal(resolved[1].scale, 0.85);
  const aHalfX = (3.0 * resolved[0].scale) / 2;
  const aHalfZ = (1.2 * resolved[0].scale) / 2;
  const bHalfX = (1.8 * resolved[1].scale) / 2;
  const bHalfZ = (0.8 * resolved[1].scale) / 2;
  const stillOverlaps =
    Math.abs(resolved[0].x - resolved[1].x) < aHalfX + bHalfX &&
    Math.abs(resolved[0].z - resolved[1].z) < aHalfZ + bHalfZ;
  assert.equal(stillOverlaps, false);
});

test('resolveInitialChartTheme auto-detects B&W for charts and excludes 3D modes', async () => {
  const { resolveInitialChartTheme } = await import('./topicHelpers');

  const bwBar = validateTopicSpec({
    id: 'cambridge-bw-bar',
    title: 'Cambridge Bar',
    mode: 'bar_chart',
    defaultChartTheme: 'bw',
    chartData: { labels: ['A', 'B'], series: [{ name: '2010', values: [20, 40] }] },
    steps: [{ id: 1, label: 'Peak', vi: 'Cao nhất', pos: [0, 0, 0], parts: [] }],
  });
  assert.equal(bwBar.defaultChartTheme, 'bw');
  assert.equal(resolveInitialChartTheme(bwBar), 'bw');

  const colorPie = validateTopicSpec({
    id: 'color-pie',
    title: 'Color Pie',
    mode: 'pie_chart',
    chartData: { labels: ['X', 'Y'], series: [{ name: '2020', values: [60, 40] }] },
    steps: [{ id: 1, label: 'Share', vi: 'Tỷ trọng', pos: [0, 0, 0], parts: [] }],
  });
  assert.equal(resolveInitialChartTheme(colorPie), 'color');

  const process3d = validateTopicSpec({
    id: 'proc-3d',
    title: 'Process',
    mode: 'linear',
    defaultChartTheme: 'bw',
    steps: [{ id: 1, label: 'Step 1', vi: 'Bước 1', pos: [0, 0, 0], parts: [] }],
  });
  assert.equal(process3d.defaultChartTheme, undefined);
  assert.equal(resolveInitialChartTheme(process3d), 'color');
  assert.equal(resolveInitialChartTheme(null), 'color');
});

test('createBackupPayload and parseImportJsonPayload export/restore multi-topic JSON and skip duplicates', async () => {
  const { createBackupPayload, parseImportJsonPayload } = await import('./topicHelpers');

  const topicA = validateTopicSpec({
    ...BANANA_PRICES_TOPIC,
    sourceImage: 'data:image/jpeg;base64,AAAA',
  });
  const topicB = validateTopicSpec({
    id: 'table-bw-fixture',
    title: 'Student Table',
    prompt: 'The table below shows student enrollment numbers.',
    mode: 'table',
    defaultChartTheme: 'bw',
    chartData: { labels: ['2015', '2020'], series: [{ name: 'Arts', values: [120, 145] }] },
    steps: [{ id: 1, label: 'Arts growth', vi: 'Ngành Arts tăng', pos: [0, 0, 0], parts: [] }],
  });

  const backup = createBackupPayload([topicA, topicB], {
    [topicA.id]: 'Draft essay for banana prices.',
    orphan: 'Should not export',
  });
  assert.equal(backup.version, 1);
  assert.equal(backup.app, 'ielts-3d-studio');
  assert.equal(backup.topics.length, 2);
  assert.equal(backup.topics[0].sourceImage, 'data:image/jpeg;base64,AAAA');
  assert.equal(backup.topics[1].defaultChartTheme, 'bw');
  assert.deepEqual(Object.keys(backup.essays), [topicA.id]);

  // Restore into empty library
  const freshImport = parseImportJsonPayload(backup, []);
  assert.equal(freshImport.addedTopics.length, 2);
  assert.equal(freshImport.skippedDuplicates, 0);
  assert.equal(freshImport.firstSelectedId, topicA.id);
  assert.equal(freshImport.mergedEssays[topicA.id], 'Draft essay for banana prices.');

  // Merge when topicA already exists (must skip duplicate by id / prompt+mode and add topicB)
  const partialImport = parseImportJsonPayload(backup, [topicA]);
  assert.equal(partialImport.addedTopics.length, 1);
  assert.equal(partialImport.addedTopics[0].id, topicB.id);
  assert.equal(partialImport.skippedDuplicates, 1);

  // Single-topic JSON format compatibility
  const singleImport = parseImportJsonPayload(topicB, [topicA]);
  assert.equal(singleImport.addedTopics.length, 1);
  assert.equal(singleImport.addedTopics[0].defaultChartTheme, 'bw');
});

test('formatMapStageLabel and buildFloatingMapItems format English tabs and deduplicate floating badges', async () => {
  const { formatMapStageLabel, buildFloatingMapItems } = await import('./topicHelpers');

  assert.equal(formatMapStageLabel('before'), 'Before');
  assert.equal(formatMapStageLabel('before', 'Before'), 'Before');
  assert.equal(formatMapStageLabel('before', '2007'), 'Before (2007)');
  assert.equal(formatMapStageLabel('after', 'Present'), 'After (Present)');
  assert.equal(formatMapStageLabel('after', 'after'), 'After');

  const mapTopic = validateTopicSpec({
    id: 'floating-test-map',
    title: 'Sports Centre Floating Labels',
    mode: 'map',
    mapYears: ['Present', 'Future'],
    mapLabels: [
      { text: '25m Pool', pos: [0, 0.25, 0], mapState: 'both', changeType: 'unchanged', stepId: 1 },
      { text: 'Seating', pos: [2.2, 0.25, 0], mapState: 'both', changeType: 'unchanged', stepId: 1 },
      { text: 'Outdoor courts', pos: [-5, 0.25, 0], mapState: 'before', changeType: 'removed', stepId: 2 },
      { text: 'Sports hall', pos: [5, 0.25, 0], mapState: 'after', changeType: 'added', stepId: 3 },
      { text: 'Entrance', pos: [0, 0.25, 6], mapState: 'both', changeType: 'unchanged' },
    ],
    steps: [
      { id: 1, label: '25m Pool', vi: 'Hồ bơi 25m', pos: [0, 0, 0], mapStage: 'kept', parts: [] },
      { id: 2, label: 'Outdoor courts', vi: 'Sân ngoài trời', pos: [-5, 0, 0], mapStage: 'before', parts: [] },
      { id: 3, label: 'Sports hall', vi: 'Nhà thi đấu', pos: [5, 0, 0], mapStage: 'after', parts: [] },
    ],
  });

  // Before view includes both/before labels, excludes after-only label
  const beforeItems = buildFloatingMapItems(mapTopic, 'before');
  assert.deepEqual(
    beforeItems.map((i) => i.text),
    ['25m Pool', 'Seating', 'Outdoor courts', 'Entrance'],
  );
  // Step 1 has two labels ('25m Pool' and 'Seating') -> only ONE primary badge (1) on '25m Pool'
  assert.equal(beforeItems[0].stepNumber, 1);
  assert.equal(beforeItems[1].stepNumber, null);
  assert.equal(beforeItems[2].stepNumber, 2);
  assert.equal(beforeItems[3].stepNumber, null);

  // Compare All ('diff') emits separate before and after keys cleanly
  const diffItems = buildFloatingMapItems(mapTopic, 'diff');
  const beforeKeys = diffItems.filter((i) => i.stage === 'before');
  const afterKeys = diffItems.filter((i) => i.stage === 'after');
  assert.equal(beforeKeys.length, 4);
  assert.equal(afterKeys.length, 4);
  assert.ok(afterKeys.some((i) => i.text === 'Sports hall' && i.stepNumber === 3));

  // Non-map topics return empty array
  const processTopic = validateTopicSpec({
    id: 'linear-proc',
    title: 'Tea Processing',
    mode: 'linear',
    steps: [{ id: 1, label: 'Plucking', vi: 'Hái lá', pos: [0, 0, 0], parts: [] }],
  });
  assert.deepEqual(buildFloatingMapItems(processTopic, 'before'), []);
});

test('scaleBar, mapLegend, paths sanitize cleanly and enforce Water vs Land clamping & footpath vehicle suppression', async () => {
  const {
    sanitizeScaleBar,
    sanitizeMapLegend,
    sanitizeMapPaths,
    extractLandAndWaterZones,
    isPointOnLandFootprint,
    clampShipToOpenWater,
    resolveAmbientLifeCounts,
    mergeResculptResult,
  } = await import('./topicHelpers');

  // 1. Scale bar sanitization (only returned when present === true)
  assert.equal(sanitizeScaleBar({ present: false, totalLabel: '100 Metres', segments: 2, worldUnits: 6 }), undefined);
  const sb = sanitizeScaleBar({ present: true, totalLabel: '100 Metres', segments: 2, worldUnits: 6.4 });
  assert.deepEqual(sb, { present: true, totalLabel: '100 Metres', segments: 2, worldUnits: 6.4 });

  // 2. Map Legend sanitization & deduplication
  const legend = sanitizeMapLegend([
    { label: 'Footpath', style: 'dashed', color: '#a16207' },
    { label: 'footpath', style: 'dashed', color: '#000000' }, // duplicate
    { label: 'Vehicle track', style: 'solid', color: '#64748b' },
  ]);
  assert.equal(legend?.length, 2);
  assert.equal(legend?.[0].style, 'dashed');
  assert.equal(legend?.[1].style, 'solid');

  // 3. Map Paths sanitization (closed loops & 3D/2D point tuples)
  const paths = sanitizeMapPaths([
    {
      kind: 'vehicle_track',
      points: [[0, 4.5], [1.4, 2.0], [0, 0.4], [-1.4, 2.0]],
      closed: true,
      width: 0.68,
      mapStage: 'after',
    },
    {
      kind: 'footpath',
      points: [[-5, 0.24, 1], [-2, 0.24, 1]],
      closed: false,
    },
    {
      kind: 'footpath',
      points: [[0, 0]], // invalid single point ignored
    },
  ]);
  assert.equal(paths?.length, 2);
  assert.equal(paths?.[0].closed, true);
  assert.deepEqual(paths?.[1].points, [[-5, 1], [-2, 1]]);
  assert.equal(paths?.[1].closed, false);

  // 4. Water vs Land footprint clamping: boat spawned on island land MUST be pushed to open water
  const islandTopic = validateTopicSpec({
    id: 'island-resort-test',
    title: 'Island Resort',
    prompt: 'The two maps show an island before and after the construction of some tourist facilities with footpaths.',
    mode: 'map',
    mapYears: ['Before', 'After'],
    scaleBar: { present: true, totalLabel: '100 Metres', segments: 2, worldUnits: 6 },
    mapLegend: [
      { label: 'Footpath', style: 'dashed', color: '#a16207' },
      { label: 'Vehicle track', style: 'solid', color: '#64748b' },
    ],
    envParts: [
      { geo: 'box', p: [0, 0.01, 0], s: [24, 0.06, 18], material: 'water', color: '#38bdf8' },
      { geo: 'box', p: [0, 0.05, 0], s: [16, 0.1, 9], material: 'leaf_fresh', color: '#84cc16' },
      { geo: 'box', p: [-7.2, 0.06, 0], s: [3.4, 0.1, 5.2], material: 'ceramic_stone', color: '#fde68a' },
    ],
    paths: [
      { kind: 'footpath', points: [[-6, 0], [-3, 0], [-1, 0]], closed: false, mapStage: 'after' },
    ],
    steps: [
      {
        id: 1,
        label: 'Beach',
        vi: 'Bãi cát phía Tây',
        pos: [-7, 0, 0],
        mapStage: 'both',
        changeType: 'unchanged',
        parts: [{ geo: 'box', p: [0, 0.08, 0], s: [2.2, 0.08, 3.0], material: 'ceramic_stone', color: '#fde68a' }],
      },
      {
        id: 2,
        label: 'Pier',
        vi: 'Cầu cảng phía Nam',
        pos: [0, 0, 5.4],
        mapStage: 'after',
        changeType: 'added',
        parts: [{ geo: 'box', p: [0, 0.12, 0], s: [1.1, 0.16, 2.4], material: 'wood', color: '#92400e' }],
      },
    ],
  });

  const { landBoxes, waterBoxes } = extractLandAndWaterZones(islandTopic, 'after');
  assert.equal(isPointOnLandFootprint(0, 0, landBoxes), true);
  assert.equal(isPointOnLandFootprint(-7, 0, landBoxes), true);
  assert.equal(isPointOnLandFootprint(0, 7.6, landBoxes), false);

  const clamped = clampShipToOpenWater(0, 0, landBoxes, waterBoxes, { halfW: 12, halfD: 9 });
  assert.ok(clamped !== null);
  assert.equal(clamped.adjusted, true);
  assert.equal(isPointOnLandFootprint(clamped.x, clamped.z, landBoxes, 0.5), false);

  // Inland-only map (no water boxes + covered by land) yields null instead of placing boat on land
  const inlandOnly = validateTopicSpec({
    id: 'inland-test',
    title: 'Town Centre',
    prompt: 'The map shows a town centre with footpaths.',
    mode: 'map',
    envParts: [{ geo: 'box', p: [0, 0.04, 0], s: [20, 0.08, 16], material: 'leaf_fresh', color: '#84cc16' }],
    steps: [{ id: 1, label: 'Park', vi: 'Công viên', pos: [0, 0, 0], mapStage: 'both', parts: [] }],
  });
  const inlandZones = extractLandAndWaterZones(inlandOnly, 'before');
  assert.equal(
    clampShipToOpenWater(0, 0, inlandZones.landBoxes, inlandZones.waterBoxes, { halfW: 10, halfD: 8 }),
    null,
  );

  // 5. Footpath-only map must NOT auto-spawn cars
  const footpathCounts = resolveAmbientLifeCounts(islandTopic, 'after');
  assert.equal(footpathCounts.cars, 0);

  // Adding a vehicle_track path enables compact shuttle/vehicle traffic
  const withVehicleTrack = validateTopicSpec({
    ...islandTopic,
    paths: [
      ...(islandTopic.paths ?? []),
      {
        kind: 'vehicle_track',
        points: [[0, 4.4], [1.2, 2.0], [0, 0.6], [-1.2, 2.0]],
        closed: true,
        width: 0.65,
        mapStage: 'after',
      },
    ],
  });
  assert.ok(resolveAmbientLifeCounts(withVehicleTrack, 'after').cars >= 1);

  // 6. Resculpt preserves & updates scaleBar, mapLegend, and paths while preserving learning text
  const resculpted = mergeResculptResult(islandTopic, {
    steps: [{ id: 1, diffSummary: 'Khóa tọa độ bãi cát', parts: islandTopic.steps[0].parts }],
    scaleBar: { present: true, totalLabel: '200 Metres', segments: 4, worldUnits: 7.2 },
    paths: withVehicleTrack.paths,
  });
  assert.equal(resculpted.scaleBar?.totalLabel, '200 Metres');
  assert.equal(resculpted.scaleBar?.segments, 4);
  assert.equal(resculpted.mapLegend?.length, 2);
  assert.equal(resculpted.paths?.length, 2);
  assert.equal(resculpted.prompt, islandTopic.prompt);

  // 7. Special diagram mode preserves scaleBar, mapLegend, and paths while linear/cycle strip them
  const diagramTopic = validateTopicSpec({
    id: 'diagram-scale-test',
    title: 'Site Cross-section',
    prompt: 'The diagram shows a dam cross-section with a 500 m scale bar.',
    mode: 'diagram',
    scaleBar: { present: true, totalLabel: '500 m', segments: 4, worldUnits: 7.5 },
    mapLegend: [{ label: 'Water zone', style: 'water_zone', color: '#38bdf8' }],
    paths: [{ kind: 'river', points: [[-6, 0], [6, 0]], closed: false, width: 1.2 }],
    steps: [{ id: 1, label: 'Reservoir', vi: 'Hồ chứa', pos: [0, 0, 0], parts: [] }],
  });
  assert.equal(diagramTopic.scaleBar?.totalLabel, '500 m');
  assert.equal(diagramTopic.mapLegend?.[0].label, 'Water zone');
  assert.equal(diagramTopic.paths?.length, 1);

  const linearStripped = validateTopicSpec({
    ...diagramTopic,
    id: 'linear-strip-test',
    mode: 'linear',
  });
  assert.equal(linearStripped.scaleBar, undefined);
  assert.equal(linearStripped.mapLegend, undefined);
  assert.equal(linearStripped.paths, undefined);

  // 8. Resculpt on map updates step.pos and step.changeType cleanly to snap clusters to 3x3 grid
  const posUpdated = mergeResculptResult(islandTopic, {
    steps: [
      {
        id: 2,
        pos: [0, 0, 6.2],
        changeType: 'expanded',
        diffSummary: 'Mở rộng cầu tàu phía Nam',
        parts: islandTopic.steps[1].parts,
      },
    ],
  });
  assert.deepEqual(posUpdated.steps[1].pos, [0, 0, 6.2]);
  assert.equal(posUpdated.steps[1].changeType, 'expanded');

  // 9. computeMapSurfaceHeights calculates top Y strictly above terrain grass/water plates
  const { computeMapSurfaceHeights } = await import('./mapProps');
  const heights = computeMapSurfaceHeights(islandTopic.envParts);
  assert.ok(heights.groundTopY >= 0.099, `expected groundTopY >= 0.099, got ${heights.groundTopY}`);
  assert.ok(heights.waterTopY >= 0.039, `expected waterTopY >= 0.039, got ${heights.waterTopY}`);
  assert.ok(heights.groundTopY > heights.waterTopY);
});

test('isPromptLikelyMap, enrichLazyStepParts, assessGeneratedTopicQuality prevent Maps-as-linear and single-box geometry', async () => {
  const {
    isPromptLikelyMap,
    isRawPartsLazySingleBox,
    enrichLazyStepParts,
    assessGeneratedTopicQuality,
  } = await import('./topicHelpers');

  // 1. Maps prompt detection
  assert.equal(isPromptLikelyMap('The two maps below show an island before and after construction.'), true);
  assert.equal(isPromptLikelyMap('The plans show a sports centre now and after redevelopment.'), true);
  assert.equal(isPromptLikelyMap('Describe the layout of this coastal town.', 'Maps'), true);
  assert.equal(isPromptLikelyMap('The diagram shows how bricks are manufactured for the building industry.'), false);
  assert.equal(isPromptLikelyMap('The line graph shows internet usage percentages between 2000 and 2020.'), false);

  // 2. Lazy single-box detection & deterministic multi-part upgrade
  assert.equal(isRawPartsLazySingleBox([]), true);
  assert.equal(isRawPartsLazySingleBox([{ geo: 'box', p: [0, 0.5, 0], s: [1, 1, 1] }]), true);
  assert.equal(isRawPartsLazySingleBox([{ geo: 'box', prop: 'truck', p: [0, 0.5, 0], s: [1, 1, 1] }]), false);
  assert.equal(
    isRawPartsLazySingleBox([
      { geo: 'rounded_box', p: [0, 0.5, 0], s: [1, 1, 1] },
      { geo: 'prism', p: [0, 1.3, 0], s: [1.1, 0.6, 1.1] },
    ]),
    false,
  );

  const upgradedProcess = enrichLazyStepParts(
    [{ geo: 'box', p: [0, 0.5, 0], s: [1.2, 1.0, 1.2], material: 'metal', color: '#525a65' }],
    'linear',
  );
  assert.ok(upgradedProcess.length >= 4);
  assert.ok(upgradedProcess.some((p) => p.geo === 'gear' && p.anim === 'spin'));

  const upgradedMapBuilding = enrichLazyStepParts(
    [{ geo: 'box', p: [0, 0.5, 0], s: [2, 1.2, 2], material: 'ceramic_stone', color: '#e2e8f0' }],
    'map',
    'after',
    'New Hotel',
  );
  assert.ok(upgradedMapBuilding.length >= 4);
  assert.ok(upgradedMapBuilding.some((p) => p.geo === 'prism'));
  assert.ok(upgradedMapBuilding.every((p) => p.mapStage === 'after'));

  // 3. Quality check rejects linear output on Maps prompts
  const wrongLinearForMap = assessGeneratedTopicQuality(
    {
      mode: 'linear',
      category: 'process',
      steps: [{ id: 1, label: 'Step 1', parts: [{ geo: 'box', p: [0, 0.5, 0], s: [1, 1, 1] }] }],
    },
    true,
  );
  assert.equal(wrongLinearForMap.ok, false);
  assert.equal(wrongLinearForMap.reason, 'missing_map_mode');

  // Rejects Maps missing before/after separation
  const missingStagesMap = assessGeneratedTopicQuality(
    {
      mode: 'map',
      category: 'maps',
      steps: [
        { id: 1, label: 'Pier', mapStage: 'after', parts: [{ geo: 'box', p: [0, 0.2, 0], s: [1, 0.2, 2] }] },
        { id: 2, label: 'Hotel', mapStage: 'after', parts: [{ geo: 'box', p: [0, 0.5, 0], s: [2, 1, 2] }] },
        { id: 3, label: 'Cafe', mapStage: 'after', parts: [{ geo: 'box', p: [0, 0.5, 0], s: [2, 1, 2] }] },
      ],
    },
    true,
  );
  assert.equal(missingStagesMap.ok, false);
  assert.equal(missingStagesMap.reason, 'missing_map_stages');

  // 4. validateTopicSpec honors explicit Maps signals (never falls back to linear) and upgrades single-box steps
  const validatedMap = validateTopicSpec({
    title: 'Island Map',
    mode: 'linear', // corrupted mode from AI despite map signals
    category: 'maps',
    mapYears: ['Before', 'After'],
    steps: [
      { id: 1, label: 'West Huts', vi: 'Chòi phía Tây', pos: [-4, 0, 0], mapStage: 'after', parts: [{ geo: 'box', p: [0, 0.5, 0], s: [1.5, 1, 1.5] }] },
      { id: 2, label: 'Forest', vi: 'Rừng cây', pos: [4, 0, 0], mapStage: 'both', parts: [{ geo: 'box', p: [0, 0.5, 0], s: [2, 1, 2] }] },
    ],
  });
  assert.equal(validatedMap.mode, 'map');
  assert.equal(validatedMap.category, 'maps');
  assert.ok(validatedMap.steps[0].parts.length >= 4);
  assert.ok(validatedMap.steps[1].parts.some((p) => p.prop === 'leaf_cluster'));
});

