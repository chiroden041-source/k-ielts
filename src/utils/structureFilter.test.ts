import assert from 'node:assert/strict';
import test from 'node:test';
import {
  STRUCTURE_GROUPS,
  SUBJECT_DIVERSIFICATION_ROWS,
  TASK1_STRUCTURES,
} from '../data/task1StructuresData';
import { filterStructureItems, parseFormulaSegments } from './structureFilter';

test('task 1 structures bank contains all 7 core groups with complete templates and examples', () => {
  const expectedGroups = [
    'openers',
    'comparisons',
    'sequencers',
    'data',
    'passive_maps',
    'subjects',
    'future',
  ] as const;

  assert.equal(STRUCTURE_GROUPS.length, 8); // 'all' + 7 groups
  assert.equal(SUBJECT_DIVERSIFICATION_ROWS.length, 4);

  for (const g of expectedGroups) {
    const items = TASK1_STRUCTURES.filter((i) => i.group === g);
    assert.ok(items.length >= 3, `group ${g} should have at least 3 formulas`);
    for (const item of items) {
      assert.ok(item.title.trim().length > 0);
      assert.ok(item.formula.trim().length > 0);
      assert.ok(item.templateCopy.includes('['), `${item.id} copy template should keep blank [...] slots`);
      assert.ok(item.functionVi.trim().length > 0);
      assert.ok(item.example.trim().length > 15);
    }
  }
});

test('filterStructureItems supports group filtering and Vietnamese diacritic-insensitive search', () => {
  const futureOnly = filterStructureItems(TASK1_STRUCTURES, 'future', '');
  assert.equal(futureOnly.length, 3);
  assert.ok(futureOnly.every((i) => i.group === 'future'));

  const byViNoAccent = filterStructureItems(TASK1_STRUCTURES, 'all', 'pha bo');
  assert.ok(byViNoAccent.some((i) => i.id === 'pm-demo'));

  const byEn = filterStructureItems(TASK1_STRUCTURES, 'sequencers', 'having been');
  assert.equal(byEn.length, 1);
  assert.equal(byEn[0].id, 'sq-mid-6');

  const empty = filterStructureItems(TASK1_STRUCTURES, 'all', 'nonexistentxyztoken');
  assert.equal(empty.length, 0);
});

test('parseFormulaSegments splits placeholders and keywords safely', () => {
  const segs = parseFormulaSegments(
    'Where [A] once stood in [năm cũ], [B] has been constructed.',
    ['Where', 'once stood in', 'has been constructed'],
  );
  assert.ok(segs.some((s) => s.kind === 'keyword' && s.text === 'Where'));
  assert.ok(segs.some((s) => s.kind === 'slot' && s.text === '[A]'));
  assert.ok(segs.some((s) => s.kind === 'slot' && s.text === '[năm cũ]'));
  assert.ok(segs.some((s) => s.kind === 'keyword' && s.text === 'has been constructed'));
});
