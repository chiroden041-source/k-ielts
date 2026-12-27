export const STORAGE_GEMINI_API_KEYS = 'kielts_gemini_api_keys_v1';
export const STORAGE_GEMINI_ACTIVE_KEY_IDX = 'kielts_gemini_active_key_idx_v1';
export const STORAGE_GEMINI_MODEL = 'kielts_gemini_model_v1';
export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

export type ApiKeySource = 'localStorage' | 'env' | 'none';

export function sanitizeModelName(raw: string | undefined | null): string {
  const cleaned = (raw ?? '')
    .trim()
    .replace(/^models\//i, '')
    .replace(/\s+/g, '');
  return cleaned || DEFAULT_GEMINI_MODEL;
}

export function shouldOmitThinkingConfig(model: string): boolean {
  return /3\.5-flash-lite|flash-lite/i.test(model);
}

export function buildModelCandidateList(preferredModel?: string): string[] {
  const primary = sanitizeModelName(preferredModel);
  if (primary === DEFAULT_GEMINI_MODEL) {
    return [DEFAULT_GEMINI_MODEL];
  }
  return [primary, DEFAULT_GEMINI_MODEL];
}

export class QuotaExhaustedError extends Error {
  readonly isQuotaError = true;
  readonly needsApiKey = true;

  constructor(
    message = 'Đã chạm giới hạn quota Gemini API trên tất cả key. Bạn có thể thử lại hoặc đổi/thêm API Key từ Gmail khác.',
  ) {
    super(message);
    this.name = 'QuotaExhaustedError';
  }
}

export class ApiKeyConfigError extends Error {
  readonly needsApiKey = true;

  constructor(
    message = 'API Key chưa hợp lệ hoặc chưa được cấu hình. Hãy kiểm tra hoặc thêm Gemini API Key mới.',
  ) {
    super(message);
    this.name = 'ApiKeyConfigError';
  }
}

export function isQuotaExhaustedError(err: unknown): boolean {
  if (err instanceof QuotaExhaustedError) return true;
  if (err instanceof Error) {
    if (err.name === 'QuotaExhaustedError') return true;
    return /429|RESOURCE_EXHAUSTED|hết quota|giới hạn quota|chạm quota/i.test(err.message);
  }
  return false;
}

export function isApiKeyActionableError(err: unknown): boolean {
  if (isQuotaExhaustedError(err) || err instanceof ApiKeyConfigError) return true;
  if (err instanceof Error) {
    return /API_KEY_INVALID|API Key|khóa API|PERMISSION_DENIED|403|401|chưa có.*key/i.test(err.message);
  }
  return false;
}

/**
 * Splits multi-line / comma-separated API keys, trims whitespace,
 * strips empty or comment lines, and deduplicates while keeping order.
 */
export function parseApiKeyLines(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(/[\r\n,;]+/)) {
    const trimmed = part.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      out.push(trimmed);
    }
  }
  return out;
}

function getSafeStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access errors in restricted frames
  }
  return null;
}

export function getPreferredGeminiModel(): string {
  const storage = getSafeStorage();
  if (!storage) return DEFAULT_GEMINI_MODEL;
  const raw = storage.getItem(STORAGE_GEMINI_MODEL);
  return sanitizeModelName(raw);
}

export function savePreferredGeminiModel(raw: string): string {
  const clean = sanitizeModelName(raw);
  const storage = getSafeStorage();
  if (storage) {
    storage.setItem(STORAGE_GEMINI_MODEL, clean);
  }
  return clean;
}

export function getUserApiKeys(): string[] {
  const storage = getSafeStorage();
  if (!storage) return [];
  const raw = storage.getItem(STORAGE_GEMINI_API_KEYS) ?? '';
  return parseApiKeyLines(raw);
}

export function getUserApiKeysRawText(): string {
  const storage = getSafeStorage();
  if (!storage) return '';
  return storage.getItem(STORAGE_GEMINI_API_KEYS) ?? '';
}

export function saveUserApiKeys(rawOrList: string | string[]): string[] {
  const list = Array.isArray(rawOrList)
    ? parseApiKeyLines(rawOrList.join('\n'))
    : parseApiKeyLines(rawOrList);
  const storage = getSafeStorage();
  if (storage) {
    if (list.length === 0) {
      storage.removeItem(STORAGE_GEMINI_API_KEYS);
      storage.removeItem(STORAGE_GEMINI_ACTIVE_KEY_IDX);
    } else {
      storage.setItem(STORAGE_GEMINI_API_KEYS, list.join('\n'));
      storage.setItem(STORAGE_GEMINI_ACTIVE_KEY_IDX, '0');
    }
  }
  return list;
}

export function getActiveKeyIndex(totalKeys: number): number {
  if (totalKeys <= 0) return 0;
  const storage = getSafeStorage();
  if (!storage) return 0;
  const raw = Number(storage.getItem(STORAGE_GEMINI_ACTIVE_KEY_IDX) ?? '0');
  if (!Number.isFinite(raw) || raw < 0) return 0;
  return Math.floor(raw) % totalKeys;
}

export function setActiveKeyIndex(idx: number): void {
  const storage = getSafeStorage();
  if (!storage) return;
  storage.setItem(STORAGE_GEMINI_ACTIVE_KEY_IDX, String(Math.max(0, Math.floor(idx))));
}

/**
 * Advances active key index to the next configured key (round-robin)
 * when user explicitly triggers "Hủy & Load lại" during a slow AI request.
 */
export function advanceActiveKeyIndex(): {
  rotated: boolean;
  nextIndex: number;
  totalKeys: number;
} {
  const userKeys = getUserApiKeys();
  if (userKeys.length <= 1) {
    return { rotated: false, nextIndex: 0, totalKeys: userKeys.length };
  }
  const current = getActiveKeyIndex(userKeys.length);
  const nextIndex = (current + 1) % userKeys.length;
  setActiveKeyIndex(nextIndex);
  return { rotated: true, nextIndex, totalKeys: userKeys.length };
}

/**
 * Rotates key array so the currently active key index comes first,
 * preserving full round-robin coverage of all keys.
 */
export function orderKeysFromActive(keys: string[], activeIdx = 0): string[] {
  if (keys.length <= 1) return [...keys];
  const start = ((activeIdx % keys.length) + keys.length) % keys.length;
  return [...keys.slice(start), ...keys.slice(0, start)];
}

export function getEnvFallbackApiKey(): string {
  try {
    const viteMeta = (import.meta as unknown as { env?: Record<string, string | undefined> })?.env;
    const viteKey = viteMeta?.VITE_GEMINI_API_KEY?.trim();
    if (viteKey) return viteKey;
  } catch {
    // Ignore outside Vite
  }
  try {
    if (typeof process !== 'undefined' && process.env) {
      const nodeKey = (process.env.API_KEY || process.env.GEMINI_API_KEY || '').trim();
      if (nodeKey) return nodeKey;
    }
  } catch {
    // Ignore in browser
  }
  return '';
}

/**
 * Smart key resolver:
 * 1) Priority: user-entered keys in localStorage
 * 2) Fallback: environment variable (VITE_GEMINI_API_KEY / process.env.API_KEY)
 */
export function getResolvedApiKeys(): { keys: string[]; source: ApiKeySource } {
  const userKeys = getUserApiKeys();
  if (userKeys.length > 0) {
    return {
      keys: orderKeysFromActive(userKeys, getActiveKeyIndex(userKeys.length)),
      source: 'localStorage',
    };
  }
  const envKey = getEnvFallbackApiKey();
  if (envKey) {
    return {
      keys: [envKey],
      source: 'env',
    };
  }
  return {
    keys: [],
    source: 'none',
  };
}

export function maskApiKey(key: string): string {
  const clean = key.trim();
  if (clean.length <= 10) return clean ? '••••••' : '';
  return `${clean.slice(0, 6)}••••${clean.slice(-4)}`;
}

export type GeminiModelTier = 'flash' | 'pro' | 'lite' | 'other';

export interface RawGeminiModelEntry {
  name?: string;
  displayName?: string;
  description?: string;
  supportedGenerationMethods?: string[];
}

export interface DiscoveredGeminiModel {
  id: string;
  displayName: string;
  description: string;
  tier: GeminiModelTier;
  recommended: boolean;
  badge: string;
}

const EXCLUDED_SCAN_MODEL_PATTERN =
  /embedding|embed|aqa|imagen|veo|lyria|tts|transcribe|robotics|computer-use|native-audio|live|bisect|customtools|deep-research|-image\b|image-generation/i;

export function classifyGeminiModelTier(modelId: string): GeminiModelTier {
  const lower = modelId.toLowerCase();
  if (/(?:^|[-_])lite\b|flash-lite/.test(lower)) return 'lite';
  if (/\bpro\b|-pro/.test(lower)) return 'pro';
  if (/\bflash\b|-flash|\bhelium\b/.test(lower)) return 'flash';
  return 'other';
}

function getModelVersionWeight(modelId: string): number {
  const match = modelId.match(/gemini-(\d+(?:\.\d+)?)/i);
  const baseVer = match ? Number.parseFloat(match[1]) : 0;
  const isSnapshotOrExp = /-\d{3,}$|-\d{2}-\d{2}$|-exp\b|-experimental\b/i.test(modelId) ? -0.05 : 0;
  const isPreview = /-preview\b/i.test(modelId) ? -0.01 : 0;
  return baseVer + isSnapshotOrExp + isPreview;
}

export function rankAndFilterAvailableModels(
  rawModels: RawGeminiModelEntry[],
): DiscoveredGeminiModel[] {
  const tierPriority: Record<GeminiModelTier, number> = {
    flash: 0,
    pro: 1,
    lite: 2,
    other: 3,
  };

  const seen = new Set<string>();
  const filtered: Array<Omit<DiscoveredGeminiModel, 'recommended' | 'badge'>> = [];

  for (const entry of rawModels) {
    if (!entry || typeof entry !== 'object') continue;
    const methods = Array.isArray(entry.supportedGenerationMethods)
      ? entry.supportedGenerationMethods
      : [];
    if (!methods.includes('generateContent')) continue;

    const rawName = typeof entry.name === 'string' ? entry.name.trim() : '';
    if (!rawName) continue;
    const id = rawName.replace(/^models\//i, '').replace(/\s+/g, '');
    if (!id || seen.has(id) || EXCLUDED_SCAN_MODEL_PATTERN.test(id)) continue;
    // Focus on Gemini models for 3D & IELTS JSON generation
    if (!/^gemini-/i.test(id)) continue;

    seen.add(id);
    const tier = classifyGeminiModelTier(id);
    filtered.push({
      id,
      displayName: typeof entry.displayName === 'string' && entry.displayName.trim() ? entry.displayName.trim() : id,
      description: typeof entry.description === 'string' ? entry.description.trim() : '',
      tier,
    });
  }

  filtered.sort((a, b) => {
    const tierDiff = tierPriority[a.tier] - tierPriority[b.tier];
    if (tierDiff !== 0) return tierDiff;
    const verDiff = getModelVersionWeight(b.id) - getModelVersionWeight(a.id);
    if (Math.abs(verDiff) > 0.001) return verDiff;
    return a.id.length - b.id.length || a.id.localeCompare(b.id);
  });

  let recommendedAssigned = false;
  return filtered.map((m) => {
    let recommended = false;
    if (!recommendedAssigned && (m.tier === 'flash' || m.tier === 'pro')) {
      recommended = true;
      recommendedAssigned = true;
    }
    const badge = recommended
      ? 'Khuyên dùng 3D'
      : m.tier === 'flash'
        ? 'Nhanh & Đẹp 3D'
        : m.tier === 'pro'
          ? 'Chi tiết cao'
          : m.tier === 'lite'
            ? 'Tiết kiệm quota'
            : 'Khả dụng';
    return {
      ...m,
      recommended,
      badge,
    };
  });
}

