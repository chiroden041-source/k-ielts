import type {
  FullEssayFeedback,
  GradeFeedback,
  OverviewGradeFeedback,
  ResculptResult,
  TopicSpec,
} from '../types/topic';
import {
  ApiKeyConfigError,
  buildModelCandidateList,
  DEFAULT_GEMINI_MODEL,
  type DiscoveredGeminiModel,
  getPreferredGeminiModel,
  getResolvedApiKeys,
  getUserApiKeys,
  maskApiKey,
  parseApiKeyLines,
  QuotaExhaustedError,
  rankAndFilterAvailableModels,
  type RawGeminiModelEntry,
  sanitizeModelName,
  setActiveKeyIndex,
  shouldOmitThinkingConfig,
} from './apiKeys';
import { compressImageForAI } from './imageUtils';
import {
  FULL_ESSAY_GRADER_PROMPT,
  GRADER_SYSTEM_PROMPT,
  OVERVIEW_GRADER_PROMPT,
  RESCULPT_SYSTEM_PROMPT,
  UNIVERSAL_3D_SYSTEM_PROMPT,
} from './prompts';
import {
  assessGeneratedTopicQuality,
  isPromptLikelyMap,
  safeJsonExtract,
  validateTopicSpec,
} from './topicHelpers';

export const SOFT_AI_TIMEOUT_MS = 60_000;
export const DEFAULT_AI_TIMEOUT_MS = 300_000;

export class RequestCancelledError extends Error {
  constructor(message = 'Đã hủy yêu cầu.') {
    super(message);
    this.name = 'RequestCancelledError';
  }
}

export function isRequestCancelledError(err: unknown): boolean {
  return err instanceof RequestCancelledError || (err instanceof Error && err.name === 'RequestCancelledError');
}

interface FetchJsonOptions {
  timeoutMs?: number;
  signal?: AbortSignal;
  fallbackError: string;
  preferBackupModel?: boolean;
}

class StaticHostNoBackendError extends Error {
  constructor() {
    super('STATIC_HOST_NO_BACKEND');
    this.name = 'StaticHostNoBackendError';
  }
}

function buildApiHeaders(preferBackupModel = false): Record<string, string> {
  const preferred = getPreferredGeminiModel();
  const effectiveModel =
    preferBackupModel && preferred !== DEFAULT_GEMINI_MODEL ? DEFAULT_GEMINI_MODEL : preferred;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Gemini-Model': effectiveModel,
  };
  const resolved = getResolvedApiKeys();
  if (resolved.keys.length > 0 && (resolved.source === 'localStorage' || resolved.source === 'env')) {
    // Only send custom localStorage keys (or client VITE env key) to server;
    // when source is 'none' on AI Studio preview, server uses process.env.GEMINI_API_KEY directly.
    if (resolved.source === 'localStorage' || (typeof import.meta !== 'undefined' && (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_GEMINI_API_KEY)) {
      headers['X-Gemini-Api-Keys'] = JSON.stringify(resolved.keys);
    }
  }
  return headers;
}

function createCombinedAbortSignal(timeoutMs: number, externalSignal?: AbortSignal): {
  signal: AbortSignal;
  didTimeOut: () => boolean;
  cleanup: () => void;
} {
  const controller = new AbortController();
  let timedOut = false;

  const timer = globalThis.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      globalThis.clearTimeout(timer);
      throw new RequestCancelledError();
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  return {
    signal: controller.signal,
    didTimeOut: () => timedOut,
    cleanup: () => {
      globalThis.clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    },
  };
}

export async function fetchJsonWithTimeout<T>(
  url: string,
  payload: unknown,
  options: FetchJsonOptions,
): Promise<T> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_AI_TIMEOUT_MS;
  const { signal, didTimeOut, cleanup } = createCombinedAbortSignal(timeoutMs, options.signal);

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: buildApiHeaders(options.preferBackupModel),
      body: JSON.stringify(payload),
      signal,
    });

    const rawText = await res.text();
    const looksLikeStaticHtml = /^\s*<!doctype|^\s*<html/i.test(rawText);
    if ((res.status === 404 || res.status === 405) && url.startsWith('/api/')) {
      throw new StaticHostNoBackendError();
    }
    if (looksLikeStaticHtml && url.startsWith('/api/')) {
      throw new StaticHostNoBackendError();
    }

    let data: (T & { error?: string; code?: string; meta?: { usedKeyIndex?: number } }) | null = null;
    if (rawText) {
      try {
        data = JSON.parse(rawText) as T & {
          error?: string;
          code?: string;
          meta?: { usedKeyIndex?: number };
        };
      } catch {
        if (!res.ok) {
          throw new Error(options.fallbackError);
        }
        throw new Error('Dữ liệu AI trả về chưa hoàn chỉnh (JSON bị cắt cụt). Vui lòng thử lại.');
      }
    }

    if (!res.ok || !data) {
      const msg = data?.error || options.fallbackError;
      if (res.status === 429 || data?.code === 'QUOTA_EXHAUSTED') {
        throw new QuotaExhaustedError(msg);
      }
      if (res.status === 401 || res.status === 403 || data?.code === 'API_KEY_INVALID' || data?.code === 'API_KEY_MISSING') {
        throw new ApiKeyConfigError(msg);
      }
      throw new Error(msg);
    }

    if (typeof data.meta?.usedKeyIndex === 'number' && data.meta.usedKeyIndex > 0) {
      const currentUserKeys = getUserApiKeys();
      if (currentUserKeys.length > 1) {
        setActiveKeyIndex(data.meta.usedKeyIndex % currentUserKeys.length);
      }
    }

    return data;
  } catch (err) {
    if (err instanceof StaticHostNoBackendError) {
      throw err;
    }
    if (options.signal?.aborted) {
      throw new RequestCancelledError();
    }
    if (didTimeOut() || (err instanceof Error && err.name === 'AbortError')) {
      throw new Error(
        `Quá thời gian chờ (${Math.round(timeoutMs / 1000)} giây). Máy chủ AI đang phản hồi chậm, vui lòng thử lại.`,
      );
    }
    if (err instanceof Error) {
      if (err instanceof TypeError && /failed to fetch|networkerror|load failed/i.test(err.message)) {
        throw new Error('Không thể kết nối tới máy chủ AI. Vui lòng kiểm tra mạng và bấm Thử lại.');
      }
      throw err;
    }
    throw new Error(options.fallbackError);
  } finally {
    cleanup();
  }
}

interface DirectRestPart {
  text?: string;
  inline_data?: { mime_type: string; data: string };
}

function isThinkingUnsupportedRestError(status: number, errMsg: string): boolean {
  return (
    (status === 400 || /INVALID_ARGUMENT/i.test(errMsg)) &&
    /thinking|thinkingConfig|thinkingBudget|thinking_level|Unknown name|not supported/i.test(errMsg)
  );
}

async function postDirectRestGenerateContent(params: {
  model: string;
  apiKey: string;
  parts: DirectRestPart[];
  systemInstruction?: string;
  jsonMode: boolean;
  maxOutputTokens?: number;
  signal?: AbortSignal;
}): Promise<{ res: Response; body: Record<string, unknown> | null }> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(params.model)}:generateContent?key=${encodeURIComponent(params.apiKey)}`;
  const omitThinking = shouldOmitThinkingConfig(params.model);

  const buildRequestBody = (includeThinking: boolean) => {
    const generationConfig: Record<string, unknown> = {};
    if (params.jsonMode) {
      generationConfig.responseMimeType = 'application/json';
    }
    if (typeof params.maxOutputTokens === 'number') {
      generationConfig.maxOutputTokens = params.maxOutputTokens;
    }
    if (includeThinking) {
      generationConfig.thinkingConfig = { thinkingBudget: 0 };
    }
    return {
      ...(params.systemInstruction
        ? { system_instruction: { parts: [{ text: params.systemInstruction }] } }
        : {}),
      contents: [{ role: 'user', parts: params.parts }],
      ...(Object.keys(generationConfig).length > 0 ? { generationConfig } : {}),
    };
  };

  const executeAttempt = async (includeThinking: boolean) => {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: params.signal,
      body: JSON.stringify(buildRequestBody(includeThinking)),
    });
    const rawText = await res.text();
    let body: Record<string, unknown> | null = null;
    try {
      body = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : null;
    } catch {
      body = null;
    }
    return { res, body };
  };

  const first = await executeAttempt(!omitThinking);
  if (!omitThinking && !first.res.ok) {
    const errObj = first.body?.error as { message?: string } | undefined;
    const errMsg = errObj?.message || `HTTP ${first.res.status}`;
    if (isThinkingUnsupportedRestError(first.res.status, errMsg)) {
      return executeAttempt(false);
    }
  }
  return first;
}

/**
 * Direct browser REST fallback ONLY used when deployed on static hosting
 * without Express `/api/*` (e.g., GitHub Pages). Implements key rotation
 * across the active Gemini model (default: gemini-3.5-flash-lite) and
 * skips thinkingConfig on Flash-Lite or unsupported models.
 */
async function callGeminiDirectRestWithFallback(params: {
  parts: DirectRestPart[];
  systemInstruction: string;
  signal?: AbortSignal;
  timeoutMs?: number;
  preferBackupModel?: boolean;
}): Promise<unknown> {
  const resolved = getResolvedApiKeys();
  if (resolved.keys.length === 0) {
    throw new ApiKeyConfigError(
      'Chưa có Gemini API Key để chạy độc lập. Hãy bấm "🔑 API Key" để dán key miễn phí từ aistudio.google.com/apikey.',
    );
  }

  const baseModels = buildModelCandidateList(getPreferredGeminiModel());
  const candidateModels =
    params.preferBackupModel && baseModels.length > 1
      ? [...baseModels.slice(1), baseModels[0]]
      : baseModels;
  let sawQuota = false;
  let sawInvalid = false;
  let lastMessage = '';

  const timeoutMs = params.timeoutMs ?? DEFAULT_AI_TIMEOUT_MS;
  const { signal, didTimeOut, cleanup } = createCombinedAbortSignal(timeoutMs, params.signal);

  try {
    for (const model of candidateModels) {
      let modelNotFound = false;

      for (let keyIdx = 0; keyIdx < resolved.keys.length; keyIdx++) {
        const apiKey = resolved.keys[keyIdx];
        const { res, body } = await postDirectRestGenerateContent({
          model,
          apiKey,
          parts: params.parts,
          systemInstruction: params.systemInstruction,
          jsonMode: true,
          signal,
        });

        if (res.ok && body) {
          const candidates = Array.isArray(body.candidates) ? body.candidates : [];
          const firstContent = (candidates[0] as { content?: { parts?: Array<{ text?: string }> } } | undefined)
            ?.content;
          const outText =
            firstContent?.parts
              ?.map((p) => (typeof p.text === 'string' ? p.text : ''))
              .join('') ?? '';
          if (!outText.trim()) {
            throw new Error('Dữ liệu AI trả về bị rỗng. Vui lòng bấm Thử lại.');
          }
          if (resolved.source === 'localStorage' && resolved.keys.length > 1 && keyIdx > 0) {
            setActiveKeyIndex(keyIdx);
          }
          try {
            return safeJsonExtract(outText);
          } catch {
            throw new Error(
              'Dữ liệu AI trả về bị cắt cụt hoặc chưa đúng định dạng JSON. Vui lòng bấm Thử lại.',
            );
          }
        }

        const errObj = body?.error as { message?: string; status?: string } | undefined;
        const errMsg = errObj?.message || `HTTP ${res.status}`;
        lastMessage = errMsg;

        if (res.status === 404 || /NOT_FOUND|is not found|not supported for generateContent/i.test(errMsg)) {
          modelNotFound = true;
          break;
        }
        if (res.status === 429 || /RESOURCE_EXHAUSTED|quota|rate limit/i.test(errMsg)) {
          sawQuota = true;
          continue;
        }
        if (res.status === 401 || res.status === 403 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(errMsg)) {
          sawInvalid = true;
          continue;
        }
        throw new Error(errMsg);
      }

      if (modelNotFound) {
        continue;
      }
      break;
    }

    if (sawQuota) {
      throw new QuotaExhaustedError(
        `Đã thử hết ${resolved.keys.length} API Key trên model ${candidateModels.join(' / ')} nhưng đều chạm quota. Hãy thử lại hoặc thêm Key từ Gmail khác.`,
      );
    }
    if (sawInvalid) {
      throw new ApiKeyConfigError(
        'API Key không hợp lệ hoặc đã bị khóa. Vui lòng kiểm tra lại trong mục "🔑 API Key".',
      );
    }
    throw new Error(lastMessage || 'Không thể kết nối tới Gemini API.');
  } catch (err) {
    if (params.signal?.aborted) {
      throw new RequestCancelledError();
    }
    if (didTimeOut() || (err instanceof Error && err.name === 'AbortError')) {
      throw new Error(
        `Quá thời gian chờ (${Math.round(timeoutMs / 1000)} giây). Vui lòng thử lại.`,
      );
    }
    throw err;
  } finally {
    cleanup();
  }
}

export interface ApiKeyCheckResult {
  index: number;
  masked: string;
  source: 'user' | 'env' | 'none';
  ok: boolean;
  status: 'ok' | 'quota' | 'invalid' | 'error';
  message: string;
}

export async function checkGeminiKeys(keys: string[], modelOverride?: string): Promise<ApiKeyCheckResult[]> {
  const targetModel = sanitizeModelName(modelOverride ?? getPreferredGeminiModel());
  try {
    const data = await fetchJsonWithTimeout<{ results?: ApiKeyCheckResult[] }>(
      '/api/gemini/check-key',
      { keys, model: targetModel },
      {
        timeoutMs: 25_000,
        fallbackError: 'Không thể kiểm tra trạng thái API Key lúc này.',
      },
    );
    return Array.isArray(data.results) ? data.results : [];
  } catch (err) {
    if (!(err instanceof StaticHostNoBackendError)) {
      throw err;
    }
    const targetKeys = keys.length > 0 ? keys : getResolvedApiKeys().keys;
    if (targetKeys.length === 0) {
      throw new ApiKeyConfigError('Chưa có API Key nào để kiểm tra.');
    }
    const modelsToTry = buildModelCandidateList(targetModel);
    return Promise.all(
      targetKeys.map(async (key, index): Promise<ApiKeyCheckResult> => {
        for (const candidateModel of modelsToTry) {
          try {
            const { res, body } = await postDirectRestGenerateContent({
              model: candidateModel,
              apiKey: key,
              parts: [{ text: 'OK' }],
              jsonMode: false,
              maxOutputTokens: 8,
            });
            if (res.ok) {
              return {
                index,
                masked: maskApiKey(key),
                source: keys.length > 0 ? 'user' : 'env',
                ok: true,
                status: 'ok',
                message: `Hoạt động tốt (${candidateModel})`,
              };
            }
            const errObj = body?.error as { message?: string } | undefined;
            const errMsg = errObj?.message || `HTTP ${res.status}`;
            if (res.status === 404 || /NOT_FOUND/i.test(errMsg)) {
              continue;
            }
            if (res.status === 429) {
              return {
                index,
                masked: maskApiKey(key),
                source: keys.length > 0 ? 'user' : 'env',
                ok: false,
                status: 'quota',
                message: 'Đang chạm giới hạn quota (429)',
              };
            }
            if (res.status === 401 || res.status === 403 || res.status === 400) {
              return {
                index,
                masked: maskApiKey(key),
                source: keys.length > 0 ? 'user' : 'env',
                ok: false,
                status: 'invalid',
                message: 'API Key không hợp lệ',
              };
            }
            return {
              index,
              masked: maskApiKey(key),
              source: keys.length > 0 ? 'user' : 'env',
              ok: false,
              status: 'error',
              message: errMsg,
            };
          } catch {
            return {
              index,
              masked: maskApiKey(key),
              source: keys.length > 0 ? 'user' : 'env',
              ok: false,
              status: 'error',
              message: 'Lỗi kết nối mạng',
            };
          }
        }
        return {
          index,
          masked: maskApiKey(key),
          source: keys.length > 0 ? 'user' : 'env',
          ok: false,
          status: 'error',
          message: `Model ${DEFAULT_GEMINI_MODEL} không khả dụng`,
        };
      }),
    );
  }
}

export interface AvailableModelsScanResult {
  models: DiscoveredGeminiModel[];
  testedKeyMasked: string;
}

export async function fetchAvailableGeminiModels(
  keysOverride?: string[],
): Promise<AvailableModelsScanResult> {
  const overrideList = Array.isArray(keysOverride)
    ? parseApiKeyLines(keysOverride.join('\n'))
    : [];
  const resolved = getResolvedApiKeys();
  const browserKeys =
    overrideList.length > 0
      ? overrideList
      : resolved.source === 'localStorage' ||
          (resolved.source === 'env' &&
            Boolean(
              (import.meta as unknown as { env?: Record<string, string> })?.env?.VITE_GEMINI_API_KEY,
            ))
        ? resolved.keys
        : [];

  if (browserKeys.length > 0) {
    let lastErrorMsg = 'Không thể quét danh sách model từ Gemini API.';
    let sawInvalid = false;

    for (const key of browserKeys) {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}&pageSize=100`;
      const res = await fetch(endpoint, { method: 'GET' });
      const data = (await res.json().catch(() => null)) as {
        models?: RawGeminiModelEntry[];
        error?: { message?: string };
      } | null;

      if (res.ok && data) {
        return {
          models: rankAndFilterAvailableModels(Array.isArray(data.models) ? data.models : []),
          testedKeyMasked: maskApiKey(key),
        };
      }

      const msg = data?.error?.message || `HTTP ${res.status}`;
      lastErrorMsg = msg;
      if (res.status === 401 || res.status === 403 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(msg)) {
        sawInvalid = true;
        continue;
      }
      if (res.status === 429) {
        continue;
      }
    }

    if (sawInvalid) {
      throw new ApiKeyConfigError(
        'API Key không hợp lệ hoặc không có quyền quét danh sách model. Hãy kiểm tra lại key.',
      );
    }
    throw new Error(lastErrorMsg);
  }

  try {
    const data = await fetchJsonWithTimeout<AvailableModelsScanResult>(
      '/api/gemini/list-models',
      { keys: overrideList },
      {
        timeoutMs: 25_000,
        fallbackError: 'Không thể quét danh sách model khả dụng lúc này.',
      },
    );
    return {
      models: Array.isArray(data.models) ? data.models : [],
      testedKeyMasked: data.testedKeyMasked ?? '',
    };
  } catch (err) {
    if (err instanceof StaticHostNoBackendError) {
      throw new ApiKeyConfigError(
        'Vui lòng nhập ít nhất 1 Gemini API Key vào ô bên dưới trước khi bấm quét model khả dụng.',
      );
    }
    throw err;
  }
}

export interface GenerateTopicPayload {
  prompt: string;
  categoryHint?: string;
  imageBase64?: string;
  imageMimeType?: string;
  signal?: AbortSignal;
  preferBackupModel?: boolean;
}

export async function generateTopicFromAI(payload: GenerateTopicPayload): Promise<TopicSpec> {
  let imageBase64 = payload.imageBase64;
  let imageMimeType = payload.imageMimeType;
  if (imageBase64) {
    const compressed = await compressImageForAI(imageBase64, 1024, 0.78);
    imageBase64 = compressed.dataUrl;
    imageMimeType = compressed.mimeType;
  }

  try {
    const data = await fetchJsonWithTimeout<{ topic?: unknown }>(
      '/api/gemini/generate-topic',
      {
        prompt: payload.prompt,
        categoryHint: payload.categoryHint,
        imageBase64,
        imageMimeType,
      },
      {
        signal: payload.signal,
        timeoutMs: DEFAULT_AI_TIMEOUT_MS,
        preferBackupModel: payload.preferBackupModel,
        fallbackError: 'Không thể tạo bài học từ AI. Vui lòng thử lại.',
      },
    );
    if (!data.topic) {
      throw new Error('AI không trả về dữ liệu bài học. Vui lòng thử lại.');
    }
    return validateTopicSpec(data.topic);
  } catch (err) {
    if (!(err instanceof StaticHostNoBackendError)) throw err;

    const expectMap = isPromptLikelyMap(payload.prompt, payload.categoryHint);

    const buildDirectParts = (extraInstruction?: string): DirectRestPart[] => {
      const parts: DirectRestPart[] = [];
      if (imageBase64) {
        parts.push({
          inline_data: {
            mime_type: imageMimeType || 'image/jpeg',
            data: imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, ''),
          },
        });
      }
      const mapGuidance = expectMap
        ? '\nLƯU Ý BẮT BUỘC: Đề bài này là dạng BẢN ĐỒ (Maps). BẮT BUỘC trả về "mode": "map", "category": "maps", "theme.groundShape": "map", "mapYears", "envParts" địa hình, "paths" đường đi, "mapLabels" riêng từng khu vực và "steps" có "mapStage": "before" | "after" | "both" với 10–18 công trình/đạo cụ 3D chi tiết (tuyệt đối KHÔNG xuất linear đĩa tròn hay 1 khối hộp trơn!).'
        : '';
      const baseText = payload.prompt.trim()
        ? `Đề bài IELTS: ${payload.prompt.trim()}\nHãy phân tích kỹ ${imageBase64 ? 'ảnh sơ đồ đính kèm và đề bài' : 'đề bài'} để tự dựng mô hình 3D Universal JSON.${mapGuidance}`
        : `Hãy phân tích kỹ ảnh sơ đồ IELTS đính kèm để trích xuất đề bài và tự dựng mô hình 3D Universal JSON.${mapGuidance}`;

      parts.push({
        text: extraInstruction ? `${baseText}\n\n${extraInstruction}` : baseText,
      });
      return parts;
    };

    let parsed = (await callGeminiDirectRestWithFallback({
      parts: buildDirectParts(),
      systemInstruction: UNIVERSAL_3D_SYSTEM_PROMPT,
      signal: payload.signal,
      preferBackupModel: payload.preferBackupModel,
    })) as Record<string, unknown>;

    const aiDetectedMap =
      expectMap ||
      String(parsed?.mode ?? '').toLowerCase() === 'map' ||
      String(parsed?.category ?? '').toLowerCase() === 'maps';

    let quality = assessGeneratedTopicQuality(parsed, aiDetectedMap);
    if (!quality.ok) {
      try {
        const retryParsed = (await callGeminiDirectRestWithFallback({
          parts: buildDirectParts(quality.retryInstruction),
          systemInstruction: UNIVERSAL_3D_SYSTEM_PROMPT,
          signal: payload.signal,
          preferBackupModel: payload.preferBackupModel,
        })) as Record<string, unknown>;
        parsed = retryParsed;
        quality = assessGeneratedTopicQuality(retryParsed, aiDetectedMap);
      } catch (retryErr) {
        if (expectMap && (quality.reason === 'missing_map_mode' || quality.reason === 'missing_map_stages')) {
          throw retryErr;
        }
      }
    }

    if (
      aiDetectedMap &&
      !quality.ok &&
      (quality.reason === 'missing_map_mode' || quality.reason === 'missing_map_stages')
    ) {
      throw new Error(
        `${quality.message} Hãy bấm "Thử lại" hoặc mở "🔑 API Key" -> "Quét model khả dụng" để chọn model Flash/Pro mạnh hơn.`,
      );
    }

    return validateTopicSpec({
      ...parsed,
      id: `custom-${Date.now()}`,
      isCustom: true,
    });
  }
}

export interface GradeSentencePayload {
  prompt: string;
  stepLabel: string;
  stepVi: string;
  userSentence: string;
  signal?: AbortSignal;
  preferBackupModel?: boolean;
}

export async function gradeSentenceWithAI(payload: GradeSentencePayload): Promise<GradeFeedback> {
  try {
    const data = await fetchJsonWithTimeout<{ feedback?: GradeFeedback }>(
      '/api/gemini/grade',
      {
        prompt: payload.prompt,
        stepLabel: payload.stepLabel,
        stepVi: payload.stepVi,
        userSentence: payload.userSentence,
      },
      {
        signal: payload.signal,
        timeoutMs: DEFAULT_AI_TIMEOUT_MS,
        preferBackupModel: payload.preferBackupModel,
        fallbackError: 'Không thể chấm câu ngay lúc này. Vui lòng thử lại.',
      },
    );
    if (!data.feedback) {
      throw new Error('Không thể chấm câu ngay lúc này. Vui lòng thử lại.');
    }
    return data.feedback;
  } catch (err) {
    if (!(err instanceof StaticHostNoBackendError)) throw err;
    const parsed = await callGeminiDirectRestWithFallback({
      parts: [
        {
          text: `Đề bài IELTS Task 1: ${payload.prompt}\nGiai đoạn / khu vực đang mô tả: ${payload.stepLabel} (${payload.stepVi})\nCâu học viên viết: "${payload.userSentence}"`,
        },
      ],
      systemInstruction: GRADER_SYSTEM_PROMPT,
      signal: payload.signal,
      preferBackupModel: payload.preferBackupModel,
    });
    return parsed as GradeFeedback;
  }
}

export interface GradeOverviewPayload {
  prompt: string;
  modeLabel: string;
  overviewHints: string[];
  userOverview: string;
  signal?: AbortSignal;
  preferBackupModel?: boolean;
}

export async function gradeOverviewWithAI(
  payload: GradeOverviewPayload,
): Promise<OverviewGradeFeedback> {
  try {
    const data = await fetchJsonWithTimeout<{ feedback?: OverviewGradeFeedback }>(
      '/api/gemini/grade-overview',
      {
        prompt: payload.prompt,
        modeLabel: payload.modeLabel,
        overviewHints: payload.overviewHints,
        userOverview: payload.userOverview,
      },
      {
        signal: payload.signal,
        timeoutMs: DEFAULT_AI_TIMEOUT_MS,
        preferBackupModel: payload.preferBackupModel,
        fallbackError: 'Không thể chấm Overview ngay lúc này. Vui lòng thử lại.',
      },
    );
    if (!data.feedback) {
      throw new Error('Không thể chấm Overview ngay lúc này. Vui lòng thử lại.');
    }
    return data.feedback;
  } catch (err) {
    if (!(err instanceof StaticHostNoBackendError)) throw err;
    const parsed = await callGeminiDirectRestWithFallback({
      parts: [
        {
          text: `Dạng bài: ${payload.modeLabel}\nĐề bài IELTS Task 1: ${payload.prompt}\nGợi ý ý chính (Key-point Hints): ${payload.overviewHints.join(' | ')}\nĐoạn Overview học viên viết: "${payload.userOverview}"`,
        },
      ],
      systemInstruction: OVERVIEW_GRADER_PROMPT,
      signal: payload.signal,
      preferBackupModel: payload.preferBackupModel,
    });
    return parsed as OverviewGradeFeedback;
  }
}

export interface ResculptPayload {
  topic: TopicSpec;
  signal?: AbortSignal;
  preferBackupModel?: boolean;
}

export async function resculptTopicWithAI(payload: ResculptPayload): Promise<ResculptResult> {
  let sourceImage = payload.topic.sourceImage;
  if (sourceImage) {
    const compressed = await compressImageForAI(sourceImage, 1024, 0.78);
    sourceImage = compressed.dataUrl;
  }

  const snapshotBody = {
    title: payload.topic.title,
    mode: payload.topic.mode,
    prompt: payload.topic.prompt,
    sourceImage,
    connectors: payload.topic.connectors ?? [],
    envParts: payload.topic.envParts ?? [],
    mapLabels: payload.topic.mapLabels,
    scaleBar: payload.topic.scaleBar,
    mapLegend: payload.topic.mapLegend,
    paths: payload.topic.paths,
    steps: payload.topic.steps.map((s) => ({
      id: s.id,
      label: s.label,
      vi: s.vi,
      pos: s.pos,
      mapStage: s.mapStage,
      changeType: s.changeType,
      inputs: s.inputs,
      conditions: s.conditions,
      actions: s.actions,
      parts: s.parts,
      detailParts: s.detailParts,
    })),
  };

  try {
    const data = await fetchJsonWithTimeout<{ resculpt?: ResculptResult }>(
      '/api/gemini/resculpt',
      snapshotBody,
      {
        signal: payload.signal,
        timeoutMs: DEFAULT_AI_TIMEOUT_MS,
        preferBackupModel: payload.preferBackupModel,
        fallbackError: 'Không thể nặn lại mô hình 3D lúc này. Vui lòng thử lại.',
      },
    );
    if (!data.resculpt) {
      throw new Error('Không thể nặn lại mô hình 3D lúc này. Vui lòng thử lại.');
    }
    return data.resculpt;
  } catch (err) {
    if (!(err instanceof StaticHostNoBackendError)) throw err;
    const parts: DirectRestPart[] = [];
    if (sourceImage && sourceImage.startsWith('data:image/')) {
      const mimeMatch = sourceImage.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,/);
      parts.push({
        inline_data: {
          mime_type: mimeMatch ? mimeMatch[1] : 'image/jpeg',
          data: sourceImage.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, ''),
        },
      });
    }
    parts.push({
      text: `CHẾ ĐỘ TỰ ĐỘNG KIỂM ĐỊNH 3D (Auto Visual Audit)\nBài học: ${payload.topic.title} (mode: ${payload.topic.mode})\nĐề bài: ${payload.topic.prompt}\n\nDữ liệu hiện tại:\n${JSON.stringify({
        steps: snapshotBody.steps,
        connectors: snapshotBody.connectors,
        envParts: snapshotBody.envParts,
        ...(snapshotBody.mapLabels ? { mapLabels: snapshotBody.mapLabels } : {}),
        ...(snapshotBody.scaleBar ? { scaleBar: snapshotBody.scaleBar } : {}),
        ...(snapshotBody.mapLegend ? { mapLegend: snapshotBody.mapLegend } : {}),
        ...(snapshotBody.paths ? { paths: snapshotBody.paths } : {}),
      })}`,
    });
    const parsed = await callGeminiDirectRestWithFallback({
      parts,
      systemInstruction: RESCULPT_SYSTEM_PROMPT,
      signal: payload.signal,
      preferBackupModel: payload.preferBackupModel,
    });
    return parsed as ResculptResult;
  }
}

export interface GradeFullEssayPayload {
  prompt: string;
  modeLabel: string;
  essay: string;
  wordCount: number;
  referenceSummary?: string;
  sourceImage?: string;
  signal?: AbortSignal;
  preferBackupModel?: boolean;
}

export async function gradeFullEssayWithAI(
  payload: GradeFullEssayPayload,
): Promise<FullEssayFeedback> {
  let sourceImage = payload.sourceImage;
  if (sourceImage) {
    const compressed = await compressImageForAI(sourceImage, 1024, 0.78);
    sourceImage = compressed.dataUrl;
  }

  try {
    const data = await fetchJsonWithTimeout<{ feedback?: FullEssayFeedback }>(
      '/api/gemini/grade-essay',
      {
        prompt: payload.prompt,
        modeLabel: payload.modeLabel,
        essay: payload.essay,
        wordCount: payload.wordCount,
        referenceSummary: payload.referenceSummary,
        sourceImage,
      },
      {
        signal: payload.signal,
        timeoutMs: DEFAULT_AI_TIMEOUT_MS,
        preferBackupModel: payload.preferBackupModel,
        fallbackError: 'Không thể chấm toàn bài ngay lúc này. Vui lòng thử lại.',
      },
    );
    if (!data.feedback) {
      throw new Error('Không thể chấm toàn bài ngay lúc này. Vui lòng thử lại.');
    }
    return data.feedback;
  } catch (err) {
    if (!(err instanceof StaticHostNoBackendError)) throw err;
    const parts: DirectRestPart[] = [];
    if (sourceImage && sourceImage.startsWith('data:image/')) {
      const mimeMatch = sourceImage.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,/);
      parts.push({
        inline_data: {
          mime_type: mimeMatch ? mimeMatch[1] : 'image/jpeg',
          data: sourceImage.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, ''),
        },
      });
    }
    parts.push({
      text: `Dạng bài IELTS Task 1: ${payload.modeLabel}\nĐề bài: ${payload.prompt}\nSố từ học viên viết: ${payload.wordCount}${payload.referenceSummary ? `\n\nDữ liệu đối chiếu:\n${payload.referenceSummary}` : ''}\n\nBài viết:\n"""\n${payload.essay}\n"""`,
    });
    const parsed = await callGeminiDirectRestWithFallback({
      parts,
      systemInstruction: FULL_ESSAY_GRADER_PROMPT,
      signal: payload.signal,
      preferBackupModel: payload.preferBackupModel,
    });
    return parsed as FullEssayFeedback;
  }
}
