import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BANANA_PRICES_CASE_STUDY,
  GUIDE_SECTIONS,
  PARAPHRASE_EXAMPLES,
  PREPOSITION_TRAPS,
  STRATEGY_TABS,
  VOCAB_BANK_ITEMS,
  VOCAB_GROUPS,
} from '../data/task1HandbookData';
import { appendPhraseToDraft, filterVocabItems, stripDiacritics } from './vocabFilter';

test('guide data includes all 5 sections, 7 strategy tabs, Banana Prices essay, and preposition traps', () => {
  assert.equal(GUIDE_SECTIONS.length, 5);
  assert.equal(STRATEGY_TABS.length, 7);
  assert.ok(STRATEGY_TABS.some((t) => t.id === 'line'));
  assert.ok(STRATEGY_TABS.some((t) => t.id === 'pie' && t.extraNotes && t.extraNotes.length > 0));
  assert.equal(BANANA_PRICES_CASE_STUDY.fiveThings.length, 5);
  assert.equal(BANANA_PRICES_CASE_STUDY.overviewPoints.length, 3);
  assert.equal(BANANA_PRICES_CASE_STUDY.sampleEssayParagraphs.length, 4);
  assert.ok(PARAPHRASE_EXAMPLES.length >= 3);
  assert.ok(PREPOSITION_TRAPS.length >= 7);
});

test('vocab bank contains all 6 groups with complete fields', () => {
  const expectedGroups = ['trends', 'intensity', 'proportions', 'approximations', 'maps', 'process'];
  assert.equal(VOCAB_GROUPS.length, 7); // 'all' + 6 groups
  for (const g of expectedGroups) {
    const items = VOCAB_BANK_ITEMS.filter((i) => i.group === g);
    assert.ok(items.length >= 6, `group ${g} should have at least 6 items`);
    for (const item of items) {
      assert.ok(item.term.trim().length > 0);
      assert.ok(item.copyText.trim().length > 0);
      assert.ok(item.vi.trim().length > 0);
      assert.ok(item.example.trim().length > 0);
    }
  }
});

test('filterVocabItems supports group filtering and Vietnamese diacritic-insensitive search', () => {
  assert.equal(stripDiacritics('Đạt đỉnh tăng vọt'), 'dat dinh tang vot');

  const trendsOnly = filterVocabItems(VOCAB_BANK_ITEMS, 'trends', '');
  assert.ok(trendsOnly.every((i) => i.group === 'trends'));
  assert.ok(trendsOnly.length >= 12);

  const byViNoAccent = filterVocabItems(VOCAB_BANK_ITEMS, 'all', 'tang vot');
  assert.ok(byViNoAccent.some((i) => i.copyText.includes('surged')));

  const byEn = filterVocabItems(VOCAB_BANK_ITEMS, 'maps', 'adjacent');
  assert.equal(byEn.length, 1);
  assert.equal(byEn[0].id, 'mp-1');
});

test('appendPhraseToDraft joins phrases with clean single spacing', () => {
  assert.equal(appendPhraseToDraft('', 'Initially,'), 'Initially,');
  assert.equal(appendPhraseToDraft('Sales', 'rose sharply'), 'Sales rose sharply');
  assert.equal(appendPhraseToDraft('Sales ', 'fell to 20%'), 'Sales fell to 20%');
  assert.equal(appendPhraseToDraft('  ', '  '), '  ');
});
