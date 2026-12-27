import { stripDiacritics } from './vocabFilter';

export type StructureGroupId =
  | 'all'
  | 'openers'
  | 'comparisons'
  | 'sequencers'
  | 'data'
  | 'passive_maps'
  | 'subjects'
  | 'future';

export interface StructureFormulaSegment {
  kind: 'keyword' | 'slot' | 'text';
  text: string;
}

export interface StructureItem {
  id: string;
  group: Exclude<StructureGroupId, 'all'>;
  subGroup: string;
  title: string;
  bandTag?: string;
  formula: string;
  templateCopy: string;
  functionVi: string;
  example: string;
}

export interface StructureGroupMeta {
  id: StructureGroupId;
  label: string;
  shortLabel: string;
  description: string;
}

export interface SubjectVariationRow {
  id: string;
  subjectType: string;
  pattern: string;
  example: string;
  copyTemplate: string;
  highlightNote: string;
}

/**
 * Splits a formula string into semantic tokens (`keyword` / `slot` / `text`)
 * without using raw HTML injection. Bracketed `[...]` expressions render as
 * copy-ready blank slots, and `highlightTerms` render in high-contrast bold.
 */
export function parseFormulaSegments(
  formula: string,
  keywords: string[] = [],
): StructureFormulaSegment[] {
  const parts = formula.split(/(\[[^\]]+\])/g).filter(Boolean);
  const result: StructureFormulaSegment[] = [];

  const cleanKeywords = [...keywords]
    .map((k) => k.trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);

  for (const part of parts) {
    if (part.startsWith('[') && part.endsWith(']')) {
      result.push({ kind: 'slot', text: part });
      continue;
    }

    if (cleanKeywords.length === 0) {
      result.push({ kind: 'text', text: part });
      continue;
    }

    const escaped = cleanKeywords.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
    const tokens = part.split(regex).filter(Boolean);
    for (const tok of tokens) {
      const isKw = cleanKeywords.some((k) => k.toLowerCase() === tok.toLowerCase());
      result.push({ kind: isKw ? 'keyword' : 'text', text: tok });
    }
  }

  return result;
}

export function filterStructureItems(
  items: StructureItem[],
  group: StructureGroupId,
  query: string,
): StructureItem[] {
  const cleanQuery = stripDiacritics(query.trim());
  return items.filter((item) => {
    if (group !== 'all' && item.group !== group) return false;
    if (!cleanQuery) return true;
    const haystack = stripDiacritics(
      `${item.title} ${item.formula} ${item.templateCopy} ${item.functionVi} ${item.example} ${item.subGroup} ${item.bandTag ?? ''}`,
    );
    return haystack.includes(cleanQuery);
  });
}
