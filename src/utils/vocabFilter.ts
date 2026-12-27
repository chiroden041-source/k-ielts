export type VocabGroupId =
  | 'all'
  | 'trends'
  | 'intensity'
  | 'proportions'
  | 'approximations'
  | 'maps'
  | 'process';

export interface VocabItem {
  id: string;
  group: Exclude<VocabGroupId, 'all'>;
  subGroup: string;
  term: string;
  copyText: string;
  pos?: string;
  vi: string;
  example: string;
  tone?: 'up' | 'down' | 'wave' | 'flat' | 'peak' | 'strong' | 'moderate' | 'mild' | 'neutral';
}

export function stripDiacritics(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

export function filterVocabItems(
  items: VocabItem[],
  group: VocabGroupId,
  query: string,
): VocabItem[] {
  const cleanQuery = stripDiacritics(query.trim());
  return items.filter((item) => {
    if (group !== 'all' && item.group !== group) return false;
    if (!cleanQuery) return true;
    const haystack = stripDiacritics(
      `${item.term} ${item.copyText} ${item.vi} ${item.example} ${item.subGroup}`,
    );
    return haystack.includes(cleanQuery);
  });
}

export function appendPhraseToDraft(current: string, phrase: string): string {
  const cleanPhrase = phrase.trim();
  if (!cleanPhrase) return current;
  const trimmed = current.trimEnd();
  if (!trimmed) return cleanPhrase;
  const lastChar = trimmed[trimmed.length - 1];
  const needsSpace = lastChar !== ' ' && lastChar !== '\n' && lastChar !== '(' && lastChar !== '"';
  return `${trimmed}${needsSpace ? ' ' : ''}${cleanPhrase}`;
}

export function speakEnglish(text: string): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'en-GB';
    utter.rate = 0.94;
    window.speechSynthesis.speak(utter);
  } catch {
    // ignore speech synthesis restrictions
  }
}
