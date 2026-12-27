import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_AI_TIMEOUT_MS,
  fetchAvailableGeminiModels,
  fetchJsonWithTimeout,
  generateTopicFromAI,
  isRequestCancelledError,
  RequestCancelledError,
  SOFT_AI_TIMEOUT_MS,
} from './api';
import {
  advanceActiveKeyIndex,
  DEFAULT_GEMINI_MODEL,
  QuotaExhaustedError,
  savePreferredGeminiModel,
  saveUserApiKeys,
  STORAGE_GEMINI_ACTIVE_KEY_IDX,
} from './apiKeys';

test('fetchJsonWithTimeout returns parsed JSON on success', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ ok: true, value: 42 }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  try {
    const result = await fetchJsonWithTimeout<{ ok: boolean; value: number }>(
      '/api/test',
      { hello: 'world' },
      { fallbackError: 'fallback' },
    );
    assert.deepEqual(result, { ok: true, value: 42 });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('fetchJsonWithTimeout throws friendly Vietnamese message on truncated JSON', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response('{"topic":{"id":"broken', {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  try {
    await assert.rejects(
      () => fetchJsonWithTimeout('/api/test', {}, { fallbackError: 'fallback' }),
      /JSON bị cắt cụt/,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('fetchJsonWithTimeout throws timeout error when request exceeds timeoutMs', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (_url, init) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => {
        const err = new Error('The operation was aborted.');
        err.name = 'AbortError';
        reject(err);
      });
    });
  try {
    await assert.rejects(
      () => fetchJsonWithTimeout('/api/test', {}, { timeoutMs: 25, fallbackError: 'fallback' }),
      /Quá thời gian chờ/,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('fetchJsonWithTimeout throws RequestCancelledError when external signal aborts', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (_url, init) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => {
        const err = new Error('The operation was aborted.');
        err.name = 'AbortError';
        reject(err);
      });
    });
  const controller = new AbortController();
  const promise = fetchJsonWithTimeout(
    '/api/test',
    {},
    { timeoutMs: 5000, signal: controller.signal, fallbackError: 'fallback' },
  );
  setTimeout(() => controller.abort(), 15);
  try {
    await assert.rejects(
      () => promise,
      (err: unknown) => err instanceof RequestCancelledError && isRequestCancelledError(err),
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('fetchJsonWithTimeout immediately throws RequestCancelledError if already aborted', async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    () =>
      fetchJsonWithTimeout(
        '/api/test',
        {},
        { signal: controller.signal, fallbackError: 'fallback' },
      ),
    (err: unknown) => isRequestCancelledError(err),
  );
});

test('fetchJsonWithTimeout forwards server error message on non-OK response', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ error: 'Dữ liệu AI trả về bị cắt cụt.' }), {
      status: 502,
      headers: { 'Content-Type': 'application/json' },
    });
  try {
    await assert.rejects(
      () => fetchJsonWithTimeout('/api/test', {}, { fallbackError: 'fallback' }),
      /Dữ liệu AI trả về bị cắt cụt\./,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('fetchJsonWithTimeout maps HTTP 429 QUOTA_EXHAUSTED to QuotaExhaustedError', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({ code: 'QUOTA_EXHAUSTED', error: 'Đã chạm quota trên tất cả key.' }),
      {
        status: 429,
        headers: { 'Content-Type': 'application/json' },
      },
    );
  try {
    await assert.rejects(
      () => fetchJsonWithTimeout('/api/test', {}, { fallbackError: 'fallback' }),
      (err: unknown) => err instanceof QuotaExhaustedError && /chạm quota/.test(err.message),
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('fetchJsonWithTimeout maps network Failed to fetch to friendly Vietnamese message', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new TypeError('Failed to fetch');
  };
  try {
    await assert.rejects(
      () => fetchJsonWithTimeout('/api/test', {}, { fallbackError: 'fallback' }),
      /Không thể kết nối tới máy chủ AI/,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

function createMockLocalStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(k: string) {
      return store.has(k) ? (store.get(k) as string) : null;
    },
    key(i: number) {
      return Array.from(store.keys())[i] ?? null;
    },
    removeItem(k: string) {
      store.delete(k);
    },
    setItem(k: string, v: string) {
      store.set(k, String(v));
    },
  };
}

const SAMPLE_GENERATED_TOPIC = {
  title: 'Coffee Processing',
  mode: 'linear',
  prompt: 'The diagram shows how coffee is produced.',
  grammarTag: 'Present Simple Passive',
  overview: 'Overall, the process involves drying and roasting.',
  body1: 'Drying beans',
  body2: 'Roasting beans',
  steps: [
    {
      id: 1,
      label: 'Sun Drying',
      vi: 'Phơi nắng hạt cà phê',
      sampleHtml: 'The beans <v>are dried</v> in the sun.',
      verbs: ['be dried'],
      synonyms: ['be dehydrated'],
      chunks: ['in the sun'],
      parts: [
        { geo: 'rounded_box', p: [0, 0.15, 0], s: [2.2, 0.3, 2.2], material: 'wood', color: '#a67449' },
        { geo: 'box', prop: 'leaf_cluster', p: [0, 0.7, 0], s: [0.9, 0.9, 0.9], material: 'leaf_dry', color: '#71793e' },
        { geo: 'sphere', p: [0, 2.8, 0], s: [0.7, 0.7, 0.7], material: 'sun_fire', color: '#f59e0b', anim: 'pulse' },
      ],
    },
  ],
};

test('generateTopicFromAI static fallback uses gemini-3.5-flash-lite without thinkingConfig and rotates keys on 429', async () => {
  const originalFetch = globalThis.fetch;
  const prevWindow = (globalThis as { window?: unknown }).window;
  const storage = createMockLocalStorage();
  (globalThis as { window?: unknown }).window = { localStorage: storage };
  saveUserApiKeys(['AIzaSyKeyOne111111', 'AIzaSyKeyTwo222222']);

  const calledEndpoints: string[] = [];
  const restBodies: Array<Record<string, unknown>> = [];
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    calledEndpoints.push(url);
    if (url === '/api/gemini/generate-topic') {
      return new Response('Not Found', { status: 404 });
    }
    if (init?.body) {
      restBodies.push(JSON.parse(String(init.body)) as Record<string, unknown>);
    }
    if (url.includes('AIzaSyKeyOne111111')) {
      return new Response(
        JSON.stringify({ error: { message: 'Quota exceeded', status: 'RESOURCE_EXHAUSTED' } }),
        { status: 429, headers: { 'Content-Type': 'application/json' } },
      );
    }
    if (url.includes('AIzaSyKeyTwo222222')) {
      return new Response(
        JSON.stringify({
          candidates: [
            { content: { parts: [{ text: JSON.stringify(SAMPLE_GENERATED_TOPIC) }] } },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  try {
    const topic = await generateTopicFromAI({ prompt: 'Describe coffee production' });
    assert.equal(topic.title, 'Coffee Processing');
    assert.equal(calledEndpoints.length, 3);
    assert.equal(calledEndpoints[1].includes('gemini-3.5-flash-lite:'), true);
    assert.equal(calledEndpoints[1].includes('AIzaSyKeyOne111111'), true);
    assert.equal(calledEndpoints[2].includes('gemini-3.5-flash-lite:'), true);
    assert.equal(calledEndpoints[2].includes('AIzaSyKeyTwo222222'), true);
    // thinkingConfig MUST be omitted for gemini-3.5-flash-lite
    assert.equal(
      (restBodies[0]?.generationConfig as Record<string, unknown> | undefined)?.thinkingConfig,
      undefined,
    );
    assert.equal(storage.getItem(STORAGE_GEMINI_ACTIVE_KEY_IDX), '1');
  } finally {
    globalThis.fetch = originalFetch;
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});

test('generateTopicFromAI static fallback retries without thinkingConfig when a custom model returns 400 thinking error', async () => {
  const originalFetch = globalThis.fetch;
  const prevWindow = (globalThis as { window?: unknown }).window;
  const storage = createMockLocalStorage();
  (globalThis as { window?: unknown }).window = { localStorage: storage };
  saveUserApiKeys(['AIzaSySingleKey1111']);
  savePreferredGeminiModel('gemini-custom-preview');

  const restBodies: Array<Record<string, unknown>> = [];
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url === '/api/gemini/generate-topic') {
      return new Response('<html>static 404</html>', { status: 404 });
    }
    const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    restBodies.push(body);
    const genCfg = (body.generationConfig ?? {}) as Record<string, unknown>;
    if (genCfg.thinkingConfig) {
      return new Response(
        JSON.stringify({
          error: {
            message: 'Unknown name "thinkingConfig" in generationConfig',
            status: 'INVALID_ARGUMENT',
          },
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } },
      );
    }
    return new Response(
      JSON.stringify({
        candidates: [
          { content: { parts: [{ text: JSON.stringify(SAMPLE_GENERATED_TOPIC) }] } },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };

  try {
    const topic = await generateTopicFromAI({ prompt: 'Describe coffee production' });
    assert.equal(topic.title, 'Coffee Processing');
    assert.equal(restBodies.length, 2);
    assert.notEqual(
      (restBodies[0].generationConfig as Record<string, unknown>).thinkingConfig,
      undefined,
    );
    assert.equal(
      (restBodies[1].generationConfig as Record<string, unknown>).thinkingConfig,
      undefined,
    );
  } finally {
    globalThis.fetch = originalFetch;
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});

test('generateTopicFromAI static fallback throws QuotaExhaustedError when all keys hit 429 on gemini-3.5-flash-lite', async () => {
  const originalFetch = globalThis.fetch;
  const prevWindow = (globalThis as { window?: unknown }).window;
  const storage = createMockLocalStorage();
  (globalThis as { window?: unknown }).window = { localStorage: storage };
  saveUserApiKeys(['AIzaSyKeyOne111111', 'AIzaSyKeyTwo222222']);

  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url === '/api/gemini/generate-topic') {
      return new Response('Not Found', { status: 404 });
    }
    return new Response(
      JSON.stringify({ error: { message: 'Quota exceeded', status: 'RESOURCE_EXHAUSTED' } }),
      { status: 429, headers: { 'Content-Type': 'application/json' } },
    );
  };

  try {
    await assert.rejects(
      () => generateTopicFromAI({ prompt: 'Describe coffee production' }),
      (err: unknown) => err instanceof QuotaExhaustedError,
    );
  } finally {
    globalThis.fetch = originalFetch;
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});

test('fetchAvailableGeminiModels calls Google v1beta models endpoint directly and ranks Flash/Pro first', async () => {
  const originalFetch = globalThis.fetch;
  let requestedUrl = '';
  globalThis.fetch = async (input) => {
    requestedUrl = String(input);
    return new Response(
      JSON.stringify({
        models: [
          { name: 'models/gemini-3.5-flash-lite', supportedGenerationMethods: ['generateContent'] },
          { name: 'models/embedding-001', supportedGenerationMethods: ['embedContent'] },
          { name: 'models/gemini-2.5-flash', supportedGenerationMethods: ['generateContent'] },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };

  try {
    const res = await fetchAvailableGeminiModels(['AIzaSyScannerKey9999']);
    assert.equal(requestedUrl.includes('generativelanguage.googleapis.com/v1beta/models?key=AIzaSyScannerKey9999'), true);
    assert.deepEqual(
      res.models.map((m) => m.id),
      ['gemini-2.5-flash', 'gemini-3.5-flash-lite'],
    );
    assert.equal(res.models[0].recommended, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('generateTopicFromAI static fallback retries Maps mistakenly output as linear and refuses silent linear fallback', async () => {
  const originalFetch = globalThis.fetch;
  const prevWindow = (globalThis as { window?: unknown }).window;
  const storage = createMockLocalStorage();
  (globalThis as { window?: unknown }).window = { localStorage: storage };
  saveUserApiKeys(['AIzaSyMapKey1111111']);
  savePreferredGeminiModel('gemini-3.5-flash-lite');

  let restCallCount = 0;
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url === '/api/gemini/generate-topic') {
      return new Response('Not Found', { status: 404 });
    }
    restCallCount += 1;
    // Always return wrong linear output for a Maps prompt -> must retry once (2 calls), then throw error!
    return new Response(
      JSON.stringify({
        candidates: [
          { content: { parts: [{ text: JSON.stringify(SAMPLE_GENERATED_TOPIC) }] } },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };

  try {
    await assert.rejects(
      () =>
        generateTopicFromAI({
          prompt: 'The two maps show an island before and after tourist development.',
          categoryHint: 'Maps',
        }),
      /Bản đồ Before\/After/,
    );
    assert.equal(restCallCount, 2);
  } finally {
    globalThis.fetch = originalFetch;
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});

test('AI timeout constants use 60s soft prompt and 300s hard ceiling, and advanceActiveKeyIndex rotates keys', async () => {
  assert.equal(SOFT_AI_TIMEOUT_MS, 60_000);
  assert.equal(DEFAULT_AI_TIMEOUT_MS, 300_000);

  const originalFetch = globalThis.fetch;
  const prevWindow = (globalThis as { window?: unknown }).window;
  const storage = createMockLocalStorage();
  (globalThis as { window?: unknown }).window = { localStorage: storage };

  saveUserApiKeys(['AIzaSyKeyA1111111', 'AIzaSyKeyB2222222']);
  savePreferredGeminiModel('gemini-2.5-flash');

  assert.equal(storage.getItem(STORAGE_GEMINI_ACTIVE_KEY_IDX), '0');
  assert.deepEqual(advanceActiveKeyIndex(), { rotated: true, nextIndex: 1, totalKeys: 2 });
  assert.equal(storage.getItem(STORAGE_GEMINI_ACTIVE_KEY_IDX), '1');
  assert.deepEqual(advanceActiveKeyIndex(), { rotated: true, nextIndex: 0, totalKeys: 2 });
  assert.equal(storage.getItem(STORAGE_GEMINI_ACTIVE_KEY_IDX), '0');

  let capturedModelHeader = '';
  globalThis.fetch = async (_input, init) => {
    const hdrs = (init?.headers ?? {}) as Record<string, string>;
    capturedModelHeader = hdrs['X-Gemini-Model'] ?? '';
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    await fetchJsonWithTimeout('/api/test', {}, { preferBackupModel: true, fallbackError: 'err' });
    assert.equal(capturedModelHeader, DEFAULT_GEMINI_MODEL);
  } finally {
    globalThis.fetch = originalFetch;
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});


