import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ApiKeyConfigError,
  getActiveKeyIndex,
  getResolvedApiKeys,
  getUserApiKeys,
  isApiKeyActionableError,
  isQuotaExhaustedError,
  maskApiKey,
  orderKeysFromActive,
  parseApiKeyLines,
  QuotaExhaustedError,
  saveUserApiKeys,
  setActiveKeyIndex,
  STORAGE_GEMINI_ACTIVE_KEY_IDX,
  STORAGE_GEMINI_API_KEYS,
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
