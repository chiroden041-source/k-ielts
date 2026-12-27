import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ApiKeyConfigError,
  buildModelCandidateList,
  classifyGeminiModelTier,
  DEFAULT_GEMINI_MODEL,
  getActiveKeyIndex,
  getPreferredGeminiModel,
  getResolvedApiKeys,
  getUserApiKeys,
  isApiKeyActionableError,
  isQuotaExhaustedError,
  maskApiKey,
  orderKeysFromActive,
  parseApiKeyLines,
  QuotaExhaustedError,
  rankAndFilterAvailableModels,
  sanitizeModelName,
  savePreferredGeminiModel,
  saveUserApiKeys,
  setActiveKeyIndex,
  shouldOmitThinkingConfig,
  STORAGE_GEMINI_ACTIVE_KEY_IDX,
  STORAGE_GEMINI_API_KEYS,
  STORAGE_GEMINI_MODEL,
} from './apiKeys';

function createMockStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? (store.get(key) as string) : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

function withMockWindowStorage(fn: (storage: Storage) => void) {
  const prevWindow = (globalThis as { window?: unknown }).window;
  const storage = createMockStorage();
  (globalThis as { window?: unknown }).window = { localStorage: storage };
  try {
    fn(storage);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
}

test('parseApiKeyLines splits lines/commas, ignores comments & blanks, and deduplicates', () => {
  const parsed = parseApiKeyLines(`
    # Main key
    AIzaSyFirstKey12345
    AIzaSySecondKey67890, AIzaSyFirstKey12345
    ;AIzaSyThirdKeyABCDE;
  `);
  assert.deepEqual(parsed, [
    'AIzaSyFirstKey12345',
    'AIzaSySecondKey67890',
    'AIzaSyThirdKeyABCDE',
  ]);
});

test('saveUserApiKeys prioritizes localStorage keys over env fallback and rotates active index', () => {
  const prevKey = process.env.API_KEY;
  process.env.API_KEY = 'AIzaSyEnvFallback0000';
  try {
    withMockWindowStorage((storage) => {
      // Without user keys -> falls back to env key
      const initial = getResolvedApiKeys();
      assert.equal(initial.source, 'env');
      assert.deepEqual(initial.keys, ['AIzaSyEnvFallback0000']);

      // Save 3 user keys -> localStorage takes strict priority
      const saved = saveUserApiKeys('AIzaSyKeyA111111\nAIzaSyKeyB222222\nAIzaSyKeyC333333');
      assert.equal(saved.length, 3);
      assert.equal(
        storage.getItem(STORAGE_GEMINI_API_KEYS),
        'AIzaSyKeyA111111\nAIzaSyKeyB222222\nAIzaSyKeyC333333',
      );
      assert.deepEqual(getUserApiKeys(), [
        'AIzaSyKeyA111111',
        'AIzaSyKeyB222222',
        'AIzaSyKeyC333333',
      ]);

      // Rotate active index to #1 -> resolved keys start from Key B
      setActiveKeyIndex(1);
      assert.equal(getActiveKeyIndex(3), 1);
      const rotated = getResolvedApiKeys();
      assert.equal(rotated.source, 'localStorage');
      assert.deepEqual(rotated.keys, [
        'AIzaSyKeyB222222',
        'AIzaSyKeyC333333',
        'AIzaSyKeyA111111',
      ]);

      // Clear personal keys -> reverts to env fallback
      saveUserApiKeys([]);
      assert.equal(storage.getItem(STORAGE_GEMINI_API_KEYS), null);
      assert.equal(storage.getItem(STORAGE_GEMINI_ACTIVE_KEY_IDX), null);
      const reverted = getResolvedApiKeys();
      assert.equal(reverted.source, 'env');
      assert.deepEqual(reverted.keys, ['AIzaSyEnvFallback0000']);
    });
  } finally {
    if (prevKey === undefined) {
      delete process.env.API_KEY;
    } else {
      process.env.API_KEY = prevKey;
    }
  }
});

test('preferred Gemini model defaults to gemini-3.5-flash-lite, sanitizes prefixes, and saves to localStorage', () => {
  assert.equal(DEFAULT_GEMINI_MODEL, 'gemini-3.5-flash-lite');
  assert.equal(sanitizeModelName(' models/gemini-3.5-flash-lite '), 'gemini-3.5-flash-lite');
  assert.equal(sanitizeModelName('   '), 'gemini-3.5-flash-lite');
  assert.equal(shouldOmitThinkingConfig('gemini-3.5-flash-lite'), true);
  assert.equal(shouldOmitThinkingConfig('gemini-4-neon'), false);
  assert.deepEqual(buildModelCandidateList('gemini-3.5-flash-lite'), ['gemini-3.5-flash-lite']);
  assert.deepEqual(buildModelCandidateList('gemini-4-flash'), ['gemini-4-flash', 'gemini-3.5-flash-lite']);

  withMockWindowStorage((storage) => {
    assert.equal(getPreferredGeminiModel(), 'gemini-3.5-flash-lite');
    const saved = savePreferredGeminiModel('models/gemini-4-flash');
    assert.equal(saved, 'gemini-4-flash');
    assert.equal(storage.getItem(STORAGE_GEMINI_MODEL), 'gemini-4-flash');
    assert.equal(getPreferredGeminiModel(), 'gemini-4-flash');

    const reset = savePreferredGeminiModel('');
    assert.equal(reset, 'gemini-3.5-flash-lite');
    assert.equal(getPreferredGeminiModel(), 'gemini-3.5-flash-lite');
  });
});

test('orderKeysFromActive handles negative/overflow indices and maskApiKey obscures secrets', () => {
  assert.deepEqual(orderKeysFromActive(['k1', 'k2', 'k3'], 4), ['k2', 'k3', 'k1']);
  assert.deepEqual(orderKeysFromActive(['k1', 'k2', 'k3'], -1), ['k3', 'k1', 'k2']);
  assert.equal(maskApiKey('AIzaSyExampleKey9999'), 'AIzaSy••••9999');
  assert.equal(maskApiKey('short'), '••••••');
});

test('quota and API key error helpers classify QuotaExhaustedError and 429/403 messages', () => {
  const quotaErr = new QuotaExhaustedError();
  const cfgErr = new ApiKeyConfigError();
  assert.equal(isQuotaExhaustedError(quotaErr), true);
  assert.equal(isQuotaExhaustedError(new Error('HTTP 429 RESOURCE_EXHAUSTED')), true);
  assert.equal(isQuotaExhaustedError(new Error('Network timeout')), false);
  assert.equal(isApiKeyActionableError(quotaErr), true);
  assert.equal(isApiKeyActionableError(cfgErr), true);
  assert.equal(isApiKeyActionableError(new Error('API_KEY_INVALID from server')), true);
  assert.equal(isApiKeyActionableError(new Error('JSON bị cắt cụt')), false);
});

test('rankAndFilterAvailableModels filters generateContent models and prioritizes standard Flash/Pro over Lite', () => {
  assert.equal(classifyGeminiModelTier('gemini-3.5-flash'), 'flash');
  assert.equal(classifyGeminiModelTier('gemini-2.5-pro'), 'pro');
  assert.equal(classifyGeminiModelTier('gemini-3.5-flash-lite'), 'lite');

  const ranked = rankAndFilterAvailableModels([
    {
      name: 'models/text-embedding-004',
      supportedGenerationMethods: ['embedContent'],
    },
    {
      name: 'models/gemini-2.5-flash-preview-tts',
      supportedGenerationMethods: ['generateContent'],
    },
    {
      name: 'models/gemini-3.5-flash-lite',
      displayName: 'Gemini 3.5 Flash-Lite',
      supportedGenerationMethods: ['generateContent', 'countTokens'],
    },
    {
      name: 'models/gemini-2.5-pro',
      displayName: 'Gemini 2.5 Pro',
      supportedGenerationMethods: ['generateContent'],
    },
    {
      name: 'models/gemini-2.5-flash',
      displayName: 'Gemini 2.5 Flash',
      supportedGenerationMethods: ['generateContent'],
    },
    {
      name: 'models/gemini-3.5-flash',
      displayName: 'Gemini 3.5 Flash',
      supportedGenerationMethods: ['generateContent'],
    },
  ]);

  assert.deepEqual(
    ranked.map((m) => m.id),
    ['gemini-3.5-flash', 'gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-3.5-flash-lite'],
  );
  assert.equal(ranked[0].recommended, true);
  assert.equal(ranked[0].badge, 'Khuyên dùng 3D');
  assert.equal(ranked[2].tier, 'pro');
  assert.equal(ranked[3].tier, 'lite');
});

