import assert from 'node:assert/strict';
import test from 'node:test';
import {
  fetchJsonWithTimeout,
  generateTopicFromAI,
  isRequestCancelledError,
  RequestCancelledError,
} from './api';
import { QuotaExhaustedError, saveUserApiKeys, STORAGE_GEMINI_ACTIVE_KEY_IDX } from './apiKeys';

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
      parts: [{ geo: 'box', p: [0, 0.3, 0], s: [2, 0.6, 2], c: '#a67449' }],
    },
  ],
};

test('generateTopicFromAI static fallback rotates from quota-exhausted key #1 to key #2', async () => {
  const originalFetch = globalThis.fetch;
  const prevWindow = (globalThis as { window?: unknown }).window;
  const storage = createMockLocalStorage();
  (globalThis as { window?: unknown }).window = { localStorage: storage };
  saveUserApiKeys(['AIzaSyKeyOne111111', 'AIzaSyKeyTwo222222']);

  const calledEndpoints: string[] = [];
  globalThis.fetch = async (input) => {
    const url = String(input);
    calledEndpoints.push(url);
    if (url === '/api/gemini/generate-topic') {
      return new Response('Not Found', { status: 404 });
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
    assert.equal(calledEndpoints[1].includes('gemini-2.5-flash'), true);
    assert.equal(calledEndpoints[1].includes('AIzaSyKeyOne111111'), true);
    assert.equal(calledEndpoints[2].includes('AIzaSyKeyTwo222222'), true);
    // Active index persisted to key #2 (index 1)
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

test('generateTopicFromAI static fallback downgrades from gemini-2.5-flash to gemini-2.5-flash-lite on 429', async () => {
  const originalFetch = globalThis.fetch;
  const prevWindow = (globalThis as { window?: unknown }).window;
  const storage = createMockLocalStorage();
  (globalThis as { window?: unknown }).window = { localStorage: storage };
  saveUserApiKeys(['AIzaSySingleKey1111']);

  const calledEndpoints: string[] = [];
  globalThis.fetch = async (input) => {
    const url = String(input);
    calledEndpoints.push(url);
    if (url === '/api/gemini/generate-topic') {
      return new Response('<html>static 404</html>', { status: 404 });
    }
    if (url.includes('gemini-2.5-flash:')) {
      return new Response(
        JSON.stringify({ error: { message: 'Quota exceeded', status: 'RESOURCE_EXHAUSTED' } }),
        { status: 429, headers: { 'Content-Type': 'application/json' } },
      );
    }
    if (url.includes('gemini-2.5-flash-lite:')) {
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
    assert.equal(calledEndpoints.some((u) => u.includes('gemini-2.5-flash:')), true);
    assert.equal(calledEndpoints.some((u) => u.includes('gemini-2.5-flash-lite:')), true);
  } finally {
    globalThis.fetch = originalFetch;
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});

test('generateTopicFromAI static fallback throws QuotaExhaustedError when all keys and lite model hit 429', async () => {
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

