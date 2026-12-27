import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import {
  FULL_ESSAY_GRADER_PROMPT,
  GRADER_SYSTEM_PROMPT,
  OVERVIEW_GRADER_PROMPT,
  RESCULPT_SYSTEM_PROMPT,
  UNIVERSAL_3D_SYSTEM_PROMPT,
} from './src/utils/prompts';
import {
  assessGeneratedTopicQuality,
  isPromptLikelyMap,
  safeJsonExtract,
  validateTopicSpec,
} from './src/utils/topicHelpers';

import {
  buildModelCandidateList,
  DEFAULT_GEMINI_MODEL,
  maskApiKey,
  parseApiKeyLines,
  rankAndFilterAvailableModels,
  sanitizeModelName,
  shouldOmitThinkingConfig,
  type RawGeminiModelEntry,
} from './src/utils/apiKeys';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const FAST_GENERATION_CONFIG = { thinking_level: 'minimal' as const };

function parseAiJsonOrThrow(rawText: string): unknown {
  try {
    return safeJsonExtract(rawText);
  } catch {
    const err = new Error(
      'Dữ liệu AI trả về bị cắt cụt hoặc chưa đúng định dạng JSON. Vui lòng bấm Thử lại.',
    );
    (err as Error & { status?: number }).status = 502;
    throw err;
  }
}

function getEnvApiKeys(): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of [process.env.GEMINI_API_KEY, process.env.API_KEY]) {
    const trimmed = typeof raw === 'string' ? raw.trim() : '';
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      out.push(trimmed);
    }
  }
  return out;
}

function resolveRequestApiKeys(req: express.Request): { keys: string[]; fromUser: boolean } {
  const headerRaw = req.headers['x-gemini-api-keys'];
  const headerText = Array.isArray(headerRaw) ? headerRaw.join('\n') : typeof headerRaw === 'string' ? headerRaw : '';
  if (headerText.trim()) {
    try {
      const parsedJson = JSON.parse(headerText);
      if (Array.isArray(parsedJson)) {
        const list = parseApiKeyLines(parsedJson.filter((v): v is string => typeof v === 'string').join('\n'));
        if (list.length > 0) return { keys: list, fromUser: true };
      }
    } catch {
      const list = parseApiKeyLines(headerText);
      if (list.length > 0) return { keys: list, fromUser: true };
    }
  }
  const envKeys = getEnvApiKeys();
  return { keys: envKeys, fromUser: false };
}

function createAiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function isQuotaErrorLike(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  const status =
    err && typeof err === 'object' && 'status' in err && typeof (err as { status?: unknown }).status === 'number'
      ? (err as { status: number }).status
      : undefined;
  return status === 429 || /RESOURCE_EXHAUSTED|429|quota|rate limit/i.test(raw);
}

function isModelNotFoundLike(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  const status =
    err && typeof err === 'object' && 'status' in err && typeof (err as { status?: unknown }).status === 'number'
      ? (err as { status: number }).status
      : undefined;
  return status === 404 || /NOT_FOUND|is not found|unsupported model/i.test(raw);
}

function isInvalidKeyErrorLike(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  const status =
    err && typeof err === 'object' && 'status' in err && typeof (err as { status?: unknown }).status === 'number'
      ? (err as { status: number }).status
      : undefined;
  return status === 401 || status === 403 || /API_KEY_INVALID|PERMISSION_DENIED|invalid api key/i.test(raw);
}

function resolveRequestModels(req: express.Request): string[] {
  const headerVal = req.headers['x-gemini-model'];
  const rawHeader = Array.isArray(headerVal) ? headerVal[0] : typeof headerVal === 'string' ? headerVal : '';
  const bodyModel = typeof req.body?.model === 'string' ? req.body.model : '';
  const chosen = sanitizeModelName(bodyModel || rawHeader || DEFAULT_GEMINI_MODEL);
  return buildModelCandidateList(chosen);
}

function isThinkingUnsupportedErrorLike(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  const status =
    err && typeof err === 'object' && 'status' in err && typeof (err as { status?: unknown }).status === 'number'
      ? (err as { status: number }).status
      : undefined;
  return (
    (status === 400 || /INVALID_ARGUMENT|400/i.test(raw)) &&
    /thinking|thinking_level|thinking_budget|thinkingConfig|generation_config|Unknown name|not supported/i.test(raw)
  );
}

async function createInteractionCompat(params: {
  ai: GoogleGenAI;
  model: string;
  input: string | Array<{ type: 'text'; text: string } | { type: 'image'; mime_type: string; data: string }>;
  system_instruction?: string;
  response_format?: unknown;
}) {
  const basePayload = {
    model: params.model,
    input: params.input,
    ...(params.system_instruction ? { system_instruction: params.system_instruction } : {}),
    ...(params.response_format ? { response_format: params.response_format as never } : {}),
    store: false as const,
  };

  if (shouldOmitThinkingConfig(params.model)) {
    return params.ai.interactions.create(basePayload);
  }

  try {
    return await params.ai.interactions.create({
      ...basePayload,
      generation_config: FAST_GENERATION_CONFIG,
    });
  } catch (err) {
    if (isThinkingUnsupportedErrorLike(err)) {
      return params.ai.interactions.create(basePayload);
    }
    throw err;
  }
}

async function runInteractionWithFallback<TResponseFormat>(params: {
  req: express.Request;
  input: string | Array<{ type: 'text'; text: string } | { type: 'image'; mime_type: string; data: string }>;
  system_instruction: string;
  response_format: TResponseFormat;
}): Promise<{ outputText: string; usedModel: string; usedKeyIndex: number }> {
  const { keys, fromUser } = resolveRequestApiKeys(params.req);
  if (keys.length === 0) {
    const err = new Error(
      'Chưa có Gemini API Key. Hãy bấm nút "🔑 API Key" trên thanh Header để nhập key miễn phí từ aistudio.google.com/apikey.',
    );
    (err as Error & { status?: number; code?: string }).status = 403;
    (err as Error & { status?: number; code?: string }).code = 'API_KEY_MISSING';
    throw err;
  }

  const candidateModels = resolveRequestModels(params.req);
  let sawQuota = false;
  let sawInvalidKey = false;
  let lastError: unknown = null;

  for (const model of candidateModels) {
    let modelNotFoundEverywhere = false;

    for (let keyIdx = 0; keyIdx < keys.length; keyIdx++) {
      const ai = createAiClient(keys[keyIdx]);
      try {
        const interaction = await createInteractionCompat({
          ai,
          model,
          input: params.input,
          system_instruction: params.system_instruction,
          response_format: params.response_format,
        });
        return {
          outputText: interaction.output_text ?? '',
          usedModel: model,
          usedKeyIndex: keyIdx,
        };
      } catch (err) {
        lastError = err;
        if (isModelNotFoundLike(err)) {
          modelNotFoundEverywhere = true;
          break;
        }
        if (isQuotaErrorLike(err)) {
          sawQuota = true;
          continue;
        }
        if (isInvalidKeyErrorLike(err)) {
          sawInvalidKey = true;
          continue;
        }
        throw err;
      }
    }

    if (modelNotFoundEverywhere) {
      continue;
    }
    break;
  }

  if (sawQuota) {
    const err = new Error(
      `Đã thử hết ${keys.length} API Key trên model ${candidateModels.join(' / ')} nhưng đều chạm giới hạn quota. Vui lòng thử lại sau ít phút hoặc thêm Key từ Gmail khác.`,
    );
    (err as Error & { status?: number; code?: string }).status = 429;
    (err as Error & { status?: number; code?: string }).code = 'QUOTA_EXHAUSTED';
    throw err;
  }

  if (sawInvalidKey) {
    const err = new Error(
      fromUser
        ? 'API Key cá nhân không hợp lệ hoặc đã bị thu hồi. Vui lòng kiểm tra lại trong mục "🔑 API Key".'
        : 'Khóa API mặc định trên máy chủ chưa hợp lệ. Hãy kiểm tra Secrets hoặc nhập Key cá nhân ở mục "🔑 API Key".',
    );
    (err as Error & { status?: number; code?: string }).status = 403;
    (err as Error & { status?: number; code?: string }).code = 'API_KEY_INVALID';
    throw err;
  }

  throw lastError ?? new Error('Không thể kết nối tới Gemini API.');
}

function mapGeminiError(err: unknown): { status: number; message: string; code?: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const customStatus =
    err && typeof err === 'object' && 'status' in err && typeof (err as { status?: unknown }).status === 'number'
      ? (err as { status: number }).status
      : undefined;
  const customCode =
    err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
      ? (err as { code: string }).code
      : undefined;
  if (customStatus === 502 || customStatus === 422) {
    return { status: customStatus, message: raw, code: customCode };
  }
  if (customStatus === 429 || /RESOURCE_EXHAUSTED|429/i.test(raw)) {
    return {
      status: 429,
      message: raw || 'Đã chạm giới hạn quota Gemini API. Vui lòng thử lại hoặc đổi API Key khác.',
      code: customCode || 'QUOTA_EXHAUSTED',
    };
  }
  if (customStatus === 403 || customStatus === 401 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(raw)) {
    return {
      status: 403,
      message: raw || 'API Key chưa hợp lệ hoặc chưa đủ quyền. Vui lòng kiểm tra lại.',
      code: customCode || 'API_KEY_INVALID',
    };
  }
  if (/timeout|timed out|abort|DEADLINE_EXCEEDED|504/i.test(raw)) {
    return {
      status: 504,
      message: 'Máy chủ AI phản hồi quá lâu (hết giờ chờ). Vui lòng bấm Thử lại.',
      code: 'TIMEOUT',
    };
  }
  return {
    status: 500,
    message: raw || 'Không thể kết nối tới Gemini API.',
    code: customCode,
  };
}

const PROP_ENUM = [
  'pineapple',
  'bottle',
  'jar',
  'cup',
  'flask',
  'truck',
  'ship',
  'faucet_pipe',
  'fruit_round',
  'leaf_cluster',
  'brick',
  'crate_box',
];

const ACTION_ENUM = [
  'sun_rays',
  'water_wash',
  'stir_mix',
  'pour_add',
  'feed_machine',
  'heat_steam',
  'transport_move',
  'grow_mature',
  'cut_slice',
  'press_crush',
  'ferment_bubble',
  'pack_seal',
];

const actionSchema = {
  type: 'object',
  properties: {
    type: { type: 'string', enum: ACTION_ENUM },
    targetProp: { type: 'string', enum: PROP_ENUM },
    color: { type: 'string' },
    intensity: { type: 'number' },
  },
  required: ['type'],
};

const stepInputSchema = {
  type: 'object',
  properties: {
    name: {
      type: 'string',
      description: 'Tên nguyên liệu / hóa chất / thành phần bằng tiếng Anh (VD: Sugar, Peanuts, Gravel, Cement, Water).',
    },
    amount: {
      type: 'string',
      description: 'Định lượng hoặc tỷ lệ ghi trên hình (VD: 1/4 cup, 2 tbsp, 50%, 4 kg, 10 L). Để "" nếu không ghi số.',
    },
    visualType: {
      type: 'string',
      enum: ['liquid', 'powder', 'solid', 'gas'],
      description: 'Dạng vật chất để engine dựng vật chứa/dòng đổ 3D tương ứng.',
    },
    color: {
      type: 'string',
      description: 'Mã màu Hex 6 ký tự đúng màu thực tế (VD: nước #38bdf8, đường #f8fafc, cát/sỏi #a8a29e, đất/lạc #b45309).',
    },
  },
  required: ['name', 'visualType', 'color'],
};

const partSchema = {
  type: 'object',
  properties: {
    geo: {
      type: 'string',
      enum: [
        'box',
        'cylinder',
        'sphere',
        'capsule',
        'cone',
        'torus',
        'ring',
        'octahedron',
        'dome',
        'prism',
        'rounded_box',
        'tapered_cylinder',
        'ellipsoid',
        'curved_tube',
        'glass_container',
        'gear',
        'steam_puff',
        'droplet',
      ],
    },
    prop: {
      type: 'string',
      enum: PROP_ENUM,
      description: 'Tùy chọn đạo cụ 3D thực tế dựng bằng LatheGeometry & CanvasTexture.',
    },
    p: { type: 'array', items: { type: 'number' } },
    s: { type: 'array', items: { type: 'number' } },
    r: { type: 'array', items: { type: 'number' } },
    topR: { type: 'number', description: 'Bán kính đỉnh cho tapered_cylinder (0.02..2).' },
    bottomR: { type: 'number', description: 'Bán kính đáy cho tapered_cylinder (0.02..2).' },
    points: {
      type: 'array',
      description: 'Mảng điểm [x,y,z] cho curved_tube (3–6 điểm).',
      items: { type: 'array', items: { type: 'number' } },
    },
    layer: {
      type: 'string',
      enum: ['shell', 'inner', 'detail'],
      description: 'shell = vỏ ngoài (bị mờ khi bật X-Quang), inner = lõi/bánh răng bên trong, detail = chi tiết nhỏ.',
    },
    material: {
      type: 'string',
      enum: [
        'leaf_fresh',
        'leaf_dry',
        'tea_ripe',
        'wood',
        'metal',
        'sun_fire',
        'water',
        'ceramic_stone',
        'paper_pack',
      ],
      description: 'Chất liệu thực tế của khối 3D để engine áp màu và độ nhám chuẩn Studio.',
    },
    color: {
      type: 'string',
      description: 'Mã màu Hex 6 ký tự hài hòa với material (ví dụ "#4d7c0f", "#a67449", "#525a65"). TUYỆT ĐỐI KHÔNG dùng tím, hồng, neon.',
    },
    metalness: { type: 'number' },
    roughness: { type: 'number' },
    opacity: { type: 'number' },
    emissive: { type: 'string' },
    mapStage: { type: 'string', enum: ['before', 'after', 'both', 'kept'] },
    anim: {
      type: 'string',
      enum: ['none', 'spin', 'bob', 'sway', 'flow', 'pulse', 'rise', 'flow_drop'],
    },
  },
  required: ['geo', 'p', 's', 'material', 'color'],
};

const chartDataBaseSchema = {
  type: 'object',
  properties: {
    kind: { type: 'string', enum: ['line_chart', 'bar_chart', 'pie_chart', 'table'] },
    title: { type: 'string' },
    unit: { type: 'string' },
    labels: { type: 'array', items: { type: 'string' } },
    series: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          values: { type: 'array', items: { type: 'number' } },
          color: { type: 'string' },
        },
        required: ['name', 'values'],
      },
    },
  },
  required: ['labels', 'series'],
};

const topicSchema = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    title: { type: 'string' },
    prompt: { type: 'string' },
    mode: {
      type: 'string',
      enum: [
        'linear',
        'cycle',
        'diagram',
        'map',
        'line_chart',
        'bar_chart',
        'pie_chart',
        'table',
        'mixed_chart',
      ],
    },
    category: {
      type: 'string',
      enum: ['process', 'maps', 'line_chart', 'bar_chart', 'pie_chart', 'table', 'mixed_chart'],
      description: 'Danh mục hiển thị chính trên thanh Category Bar.',
    },
    processSubType: {
      type: ['string', 'null'],
      enum: ['manufacturing', 'natural', 'diagram_evolution', null],
      description: 'Chỉ bắt buộc khi category="process": manufacturing | natural | diagram_evolution. Các dạng khác để null.',
    },
    grammarTag: { type: 'string' },
    theme: {
      type: 'object',
      properties: {
        sky: { type: 'string' },
        ground: { type: 'string' },
        groundShape: { type: 'string', enum: ['rect', 'round', 'water', 'map'] },
      },
      required: ['sky', 'ground', 'groundShape'],
    },
    mapYears: { type: 'array', items: { type: 'string' } },
    ambientLife: {
      type: 'object',
      description: 'Chỉ dùng khi mode="map". Mật độ cư dân/xe cộ/thuyền/gia súc riêng cho before và after.',
      properties: {
        before: {
          type: 'object',
          properties: {
            pedestrians: { type: 'integer' },
            students: { type: 'integer' },
            cars: { type: 'integer' },
            boats: { type: 'integer' },
            animals: { type: 'integer' },
          },
        },
        after: {
          type: 'object',
          properties: {
            pedestrians: { type: 'integer' },
            students: { type: 'integer' },
            cars: { type: 'integer' },
            boats: { type: 'integer' },
            animals: { type: 'integer' },
          },
        },
      },
    },
    chartData: {
      type: 'object',
      description: 'Chỉ dùng khi mode thuộc nhóm line_chart/bar_chart/pie_chart/table/mixed_chart.',
      properties: {
        ...chartDataBaseSchema.properties,
        secondaryChart: chartDataBaseSchema,
      },
      required: ['labels', 'series'],
    },
    defaultChartTheme: {
      type: ['string', 'null'],
      enum: ['bw', 'color', null],
      description:
        'Chỉ dùng cho nhóm Graphs & Charts: "bw" nếu ảnh gốc là trắng đen / grayscale / đề thi giấy Cambridge, "color" nếu ảnh có màu (hoặc không có ảnh). Nhóm 3D để null.',
    },
    overviewHints: {
      type: 'array',
      items: { type: 'string' },
      description: 'Đúng 2 dòng từ khóa/mũi tên ngắn gọn để học viên tự ghép câu Overview (KHÔNG viết nguyên câu mẫu dài).',
    },
    overviewSample: {
      type: 'string',
      description: 'Câu Overview mẫu hoàn chỉnh chuẩn Band 8.0 bằng tiếng Anh (ẩn mặc định để tham khảo sau).',
    },
    body1: { type: 'string' },
    body2: { type: 'string' },
    steps: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'integer' },
          label: { type: 'string' },
          vi: { type: 'string' },
          pos: { type: 'array', items: { type: 'number' } },
          mapStage: { type: 'string', enum: ['before', 'after', 'both', 'kept'] },
          changeType: {
            type: 'string',
            enum: ['removed', 'added', 'expanded', 'unchanged'],
            description: 'Phân loại thay đổi cho dạng bản đồ: removed | added | expanded | unchanged.',
          },
          highlight: {
            type: 'object',
            properties: {
              badge: { type: 'string' },
              seriesIndices: { type: 'array', items: { type: 'integer' } },
              labelIndices: { type: 'array', items: { type: 'integer' } },
              cells: {
                type: 'array',
                items: { type: 'array', items: { type: 'integer' } },
              },
              chartPanel: { type: 'string', enum: ['primary', 'secondary'] },
            },
          },
          verbs: { type: 'array', items: { type: 'string' } },
          synonyms: { type: 'array', items: { type: 'string' } },
          chunks: { type: 'array', items: { type: 'string' } },
          grammarTip: { type: 'string' },
          sampleHtml: { type: 'string' },
          diffSummary: {
            type: 'string',
            description: 'Nhãn 2–4 từ tiếng Anh chốt điểm khác biệt nổi bật nhất của bước này.',
          },
          detailParts: {
            type: 'array',
            description: 'Tùy chọn 3–6 khối phóng đại chi tiết nhỏ đặt trên đĩa kính phía trước trạm.',
            items: partSchema,
          },
          actions: {
            type: 'array',
            description: '1–2 bộ animation hành động sát nghĩa động từ của bước (chỉ Process/Diagram).',
            items: actionSchema,
          },
          inputs: {
            type: 'array',
            description: 'MỌI nguyên liệu, hóa chất, chất phụ gia và định lượng/tỷ lệ (kg, cup, tbsp, %, L) ghi quanh bước này trên hình gốc. Để [] nếu không có.',
            items: stepInputSchema,
          },
          conditions: {
            type: 'array',
            description: 'MỌI điều kiện vận hành ghi quanh bước này (nhiệt độ °C, high temp, thời gian minutes/hours, tốc độ, áp suất, VD: ["1500°C", "10 minutes", "Rotating drum"]). Để [] nếu không có.',
            items: { type: 'string' },
          },
          parts: { type: 'array', items: partSchema },
        },
        required: [
          'id',
          'label',
          'vi',
          'pos',
          'verbs',
          'synonyms',
          'chunks',
          'grammarTip',
          'sampleHtml',
          'inputs',
          'conditions',
          'parts',
        ],
      },
    },
    connectors: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          from: { type: 'integer' },
          to: { type: 'integer' },
          color: { type: 'string' },
          curved: { type: 'boolean' },
          height: { type: 'number' },
        },
        required: ['from', 'to'],
      },
    },
    envParts: { type: 'array', items: partSchema },
    mapLabels: {
      type: 'array',
      description: 'BẮT BUỘC khi mode="map". 1 Phòng = 1 Nhãn riêng biệt (TUYỆT ĐỐI CẤM gộp nhiều phòng vào 1 nhãn). Liệt kê 100% từng phòng, hành lang, lối vào (Entrance), sân bãi từ ảnh đề gốc.',
      items: {
        type: 'object',
        properties: {
          text: { type: 'string', description: 'Tên 1 phòng hoặc khu vực riêng lẻ bằng tiếng Anh đúng ảnh gốc (không gộp nhiều phòng).' },
          pos: { type: 'array', items: { type: 'number' }, description: 'Tọa độ tâm phòng [x, z] hoặc [x, y, z].' },
          width: { type: 'number', description: 'Chiều rộng phòng theo trục X để căn cỡ chữ lọt lòng phòng.' },
          depth: { type: 'number', description: 'Chiều sâu phòng theo trục Z.' },
          rotateVertical: { type: 'boolean', description: 'true nếu phòng/hành lang hẹp theo chiều dọc (depth > width) để xoay chữ dọc 90°.' },
          mapState: { type: 'string', enum: ['before', 'after', 'both'] },
          changeType: { type: 'string', enum: ['removed', 'added', 'expanded', 'unchanged'] },
          stepId: { type: 'integer' },
        },
        required: ['text', 'pos', 'mapState', 'changeType'],
      },
    },
    scaleBar: {
      type: 'object',
      description: 'Chỉ dùng khi mode="map" hoặc "diagram" VÀ ảnh đề gốc thực sự có thước tỷ lệ (Scale bar). Nếu không có thì để present: false hoặc bỏ qua.',
      properties: {
        present: { type: 'boolean' },
        totalLabel: { type: 'string', description: 'Nhãn tổng chiều dài bằng tiếng Anh đúng ảnh gốc (VD: "100 Metres", "500 m", "1 km").' },
        segments: { type: 'integer', description: 'Số đoạn đen-trắng xen kẽ trên thước (2 hoặc 4).' },
        worldUnits: { type: 'number', description: 'Độ dài 3D tương ứng theo tỷ lệ thật của sa bàn (2.0..12.0, VD: đảo dài 250m = 20 đơn vị -> 100m = 8.0 đơn vị).' },
      },
      required: ['present', 'totalLabel', 'segments', 'worldUnits'],
    },
    mapLegend: {
      type: 'array',
      description: 'Chỉ dùng khi mode="map" hoặc "diagram" VÀ ảnh đề gốc có bảng chú giải (Key/Legend). Mọi nhãn 100% tiếng Anh.',
      items: {
        type: 'object',
        properties: {
          label: { type: 'string', description: 'Tên ký hiệu bằng tiếng Anh đúng ảnh gốc (VD: "Footpath", "Vehicle track", "Railway line").' },
          style: { type: 'string', enum: ['dashed', 'solid', 'double_line', 'water_zone'] },
          color: { type: 'string', description: 'Mã Hex 6 ký tự.' },
        },
        required: ['label', 'style', 'color'],
      },
    },
    paths: {
      type: 'array',
      description: 'BẮT BUỘC cho mọi đề Maps (hoặc Diagram mặt bằng) có đường mòn, đường xe chạy, đường bộ, sông hoặc phao vùng bơi.',
      items: {
        type: 'object',
        properties: {
          kind: { type: 'string', enum: ['footpath', 'vehicle_track', 'road', 'river', 'swimming_boundary'] },
          points: {
            type: 'array',
            description: 'Mảng tọa độ [x, z] nối tiếp nhau.',
            items: { type: 'array', items: { type: 'number' } },
          },
          closed: { type: 'boolean', description: 'true nếu tạo thành vòng khép kín (VD: đường xe vòng quanh Reception).' },
          width: { type: 'number' },
          mapStage: { type: 'string', enum: ['before', 'after', 'both', 'kept'] },
        },
        required: ['kind', 'points', 'closed', 'width'],
      },
    },
  },
  required: [
    'title',
    'prompt',
    'mode',
    'category',
    'grammarTag',
    'theme',
    'overviewHints',
    'overviewSample',
    'body1',
    'body2',
    'steps',
  ],
};

const gradeSchema = {
  type: 'object',
  properties: {
    band: { type: 'string' },
    grammarFixes: { type: 'array', items: { type: 'string' } },
    vocabUpgrades: { type: 'array', items: { type: 'string' } },
    improvedSentence: { type: 'string' },
    explanation: { type: 'string' },
  },
  required: ['band', 'grammarFixes', 'vocabUpgrades', 'improvedSentence', 'explanation'],
};

const overviewGradeSchema = {
  type: 'object',
  properties: {
    band: { type: 'string' },
    hasKeyPoints: { type: 'boolean' },
    tenseCheck: { type: 'string' },
    noSpecificNumbers: { type: 'boolean' },
    checklistNote: { type: 'string' },
    improvedOverview: { type: 'string' },
    explanation: { type: 'string' },
  },
  required: [
    'band',
    'hasKeyPoints',
    'tenseCheck',
    'noSpecificNumbers',
    'checklistNote',
    'improvedOverview',
    'explanation',
  ],
};

const criterionSchema = {
  type: 'object',
  properties: {
    score: { type: 'string' },
    comment: { type: 'string' },
  },
  required: ['score', 'comment'],
};

const fullEssayGradeSchema = {
  type: 'object',
  properties: {
    overallBand: { type: 'string' },
    taskAchievement: criterionSchema,
    coherenceCohesion: criterionSchema,
    lexicalResource: criterionSchema,
    grammaticalRange: criterionSchema,
    strengths: { type: 'array', items: { type: 'string' } },
    actionableFixes: { type: 'array', items: { type: 'string' } },
    improvedEssay: { type: 'string' },
  },
  required: [
    'overallBand',
    'taskAchievement',
    'coherenceCohesion',
    'lexicalResource',
    'grammaticalRange',
    'strengths',
    'actionableFixes',
    'improvedEssay',
  ],
};

const resculptSchema = {
  type: 'object',
  properties: {
    steps: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'integer' },
          pos: {
            type: 'array',
            items: { type: 'number' },
            description: 'Tùy chọn cập nhật tọa độ [x, y, z] cho mode="map" để khóa lưới 3x3 và cụm vòng tròn sát ảnh gốc.',
          },
          changeType: {
            type: 'string',
            enum: ['removed', 'added', 'expanded', 'unchanged'],
          },
          diffSummary: { type: 'string' },
          parts: { type: 'array', items: partSchema },
          detailParts: { type: 'array', items: partSchema },
          actions: { type: 'array', items: actionSchema },
        },
        required: ['id', 'parts'],
      },
    },
    connectors: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          from: { type: 'integer' },
          to: { type: 'integer' },
          color: { type: 'string' },
          curved: { type: 'boolean' },
          height: { type: 'number' },
        },
        required: ['from', 'to'],
      },
    },
    envParts: { type: 'array', items: partSchema },
    mapLabels: topicSchema.properties.mapLabels,
    scaleBar: topicSchema.properties.scaleBar,
    mapLegend: topicSchema.properties.mapLegend,
    paths: topicSchema.properties.paths,
  },
  required: ['steps'],
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.post('/api/gemini/check-key', async (req, res) => {
    try {
      const requestedKeys = Array.isArray(req.body?.keys)
        ? parseApiKeyLines(req.body.keys.filter((k: unknown): k is string => typeof k === 'string').join('\n'))
        : [];
      const fallbackEnv = requestedKeys.length === 0 ? getEnvApiKeys() : [];
      const keysToTest = requestedKeys.length > 0 ? requestedKeys : fallbackEnv;
      const source = requestedKeys.length > 0 ? 'user' : fallbackEnv.length > 0 ? 'env' : 'none';

      if (keysToTest.length === 0) {
        res.status(400).json({
          error: 'Chưa có API Key nào để kiểm tra.',
          results: [],
        });
        return;
      }

      const modelsToTest = resolveRequestModels(req);
      const results = await Promise.all(
        keysToTest.map(async (key, index) => {
          const ai = createAiClient(key);
          for (const model of modelsToTest) {
            try {
              await createInteractionCompat({
                ai,
                model,
                input: 'Reply with OK.',
              });
              return {
                index,
                masked: maskApiKey(key),
                source,
                ok: true,
                status: 'ok' as const,
                message: `Hoạt động tốt (${model})`,
              };
            } catch (err) {
              if (isModelNotFoundLike(err)) {
                continue;
              }
              if (isQuotaErrorLike(err)) {
                return {
                  index,
                  masked: maskApiKey(key),
                  source,
                  ok: false,
                  status: 'quota' as const,
                  message: 'Đang chạm giới hạn quota (429)',
                };
              }
              if (isInvalidKeyErrorLike(err)) {
                return {
                  index,
                  masked: maskApiKey(key),
                  source,
                  ok: false,
                  status: 'invalid' as const,
                  message: 'API Key không hợp lệ hoặc đã bị khóa',
                };
              }
              return {
                index,
                masked: maskApiKey(key),
                source,
                ok: false,
                status: 'error' as const,
                message: err instanceof Error ? err.message : 'Không kiểm tra được key này',
              };
            }
          }
          return {
            index,
            masked: maskApiKey(key),
            source,
            ok: false,
            status: 'error' as const,
            message: 'Không kết nối được tới model kiểm tra',
          };
        }),
      );

      res.json({ results });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  app.post('/api/gemini/list-models', async (req, res) => {
    try {
      const requestedKeys = Array.isArray(req.body?.keys)
        ? parseApiKeyLines(req.body.keys.filter((k: unknown): k is string => typeof k === 'string').join('\n'))
        : [];
      const resolved = resolveRequestApiKeys(req);
      const keysToTry = requestedKeys.length > 0 ? requestedKeys : resolved.keys;

      if (keysToTry.length === 0) {
        res.status(400).json({
          error: 'Chưa có API Key để quét danh sách model khả dụng.',
          code: 'API_KEY_MISSING',
        });
        return;
      }

      let lastErrMsg = 'Không thể lấy danh sách model từ Gemini API.';
      let sawInvalid = false;

      for (const key of keysToTry) {
        try {
          const apiRes = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}&pageSize=100`,
            { method: 'GET' },
          );
          const data = (await apiRes.json().catch(() => null)) as {
            models?: RawGeminiModelEntry[];
            error?: { message?: string; status?: string };
          } | null;

          if (!apiRes.ok) {
            const msg = data?.error?.message || `HTTP ${apiRes.status}`;
            lastErrMsg = msg;
            if (apiRes.status === 401 || apiRes.status === 403 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(msg)) {
              sawInvalid = true;
              continue;
            }
            continue;
          }

          const models = rankAndFilterAvailableModels(Array.isArray(data?.models) ? data.models : []);
          res.json({
            models,
            testedKeyMasked: maskApiKey(key),
          });
          return;
        } catch (err) {
          lastErrMsg = err instanceof Error ? err.message : lastErrMsg;
        }
      }

      if (sawInvalid) {
        res.status(403).json({
          error: 'API Key không hợp lệ hoặc không có quyền xem danh sách model.',
          code: 'API_KEY_INVALID',
        });
        return;
      }
      res.status(502).json({ error: lastErrMsg });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  app.post('/api/gemini/generate-topic', async (req, res) => {
    try {
      const promptText = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
      const categoryHint = typeof req.body?.categoryHint === 'string' ? req.body.categoryHint.trim() : '';
      const imageBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64.trim() : '';
      const imageMimeType =
        typeof req.body?.imageMimeType === 'string' && /^image\/(png|jpeg|jpg|webp|gif)$/i.test(req.body.imageMimeType)
          ? req.body.imageMimeType
          : 'image/png';

      if (!promptText && !imageBase64) {
        res.status(400).json({ error: 'Vui lòng nhập đề bài IELTS hoặc dán/tải ảnh sơ đồ.' });
        return;
      }

      const expectMap = isPromptLikelyMap(promptText, categoryHint);

      const buildInputBlocks = (extraInstruction?: string) => {
        const blocks: Array<
          | { type: 'text'; text: string }
          | { type: 'image'; mime_type: string; data: string }
        > = [];

        if (imageBase64) {
          const cleanData = imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
          blocks.push({
            type: 'image',
            mime_type: imageMimeType,
            data: cleanData,
          });
        }

        const mapGuidance = expectMap
          ? '\nLƯU Ý BẮT BUỘC: Đề bài này là dạng BẢN ĐỒ (Maps). BẮT BUỘC trả về "mode": "map", "category": "maps", "theme.groundShape": "map", "mapYears", "envParts" địa hình, "paths" đường đi, "mapLabels" riêng từng khu vực và "steps" có "mapStage": "before" | "after" | "both" với 10–18 công trình/đạo cụ 3D chi tiết (tuyệt đối KHÔNG xuất linear đĩa tròn hay 1 khối hộp trơn!).'
          : '';

        const basePrompt = promptText
          ? `Đề bài IELTS: ${promptText}\nHãy phân tích kỹ ${imageBase64 ? 'ảnh sơ đồ đính kèm và đề bài' : 'đề bài'} để tự dựng mô hình 3D Universal JSON.${mapGuidance}`
          : `Hãy phân tích kỹ ảnh sơ đồ IELTS đính kèm để trích xuất đề bài và tự dựng mô hình 3D Universal JSON.${mapGuidance}`;

        blocks.push({
          type: 'text',
          text: extraInstruction ? `${basePrompt}\n\n${extraInstruction}` : basePrompt,
        });
        return blocks;
      };

      const firstRun = await runInteractionWithFallback({
        req,
        input: buildInputBlocks(),
        system_instruction: UNIVERSAL_3D_SYSTEM_PROMPT,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: topicSchema,
        },
      });

      let parsed = parseAiJsonOrThrow(firstRun.outputText) as Record<string, unknown>;
      let usedModel = firstRun.usedModel;
      let usedKeyIndex = firstRun.usedKeyIndex;

      // Detect if image itself was recognized by AI as Maps even without strong text keywords
      const aiDetectedMap =
        expectMap ||
        String(parsed?.mode ?? '').toLowerCase() === 'map' ||
        String(parsed?.category ?? '').toLowerCase() === 'maps';

      let quality = assessGeneratedTopicQuality(parsed, aiDetectedMap);

      if (!quality.ok) {
        try {
          const retryRun = await runInteractionWithFallback({
            req,
            input: buildInputBlocks(quality.retryInstruction),
            system_instruction: UNIVERSAL_3D_SYSTEM_PROMPT,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: topicSchema,
            },
          });
          const retryParsed = parseAiJsonOrThrow(retryRun.outputText) as Record<string, unknown>;
          const retryQuality = assessGeneratedTopicQuality(retryParsed, aiDetectedMap);

          if (retryQuality.ok || !expectMap || retryQuality.reason === 'lazy_geometry') {
            parsed = retryParsed;
            usedModel = retryRun.usedModel;
            usedKeyIndex = retryRun.usedKeyIndex;
            quality = retryQuality;
          } else {
            parsed = retryParsed;
            quality = retryQuality;
          }
        } catch (retryErr) {
          // If retry fails on hard Maps mismatch, surface clear Maps error below;
          // if Process just had lazy_geometry and retry hit quota/timeout, keep firstRun + deterministic enrichLazyStepParts.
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
        const err = new Error(
          `${quality.message} Model "${usedModel}" hiện tại đang trả thiếu cấu trúc Before/After của Maps. Bạn hãy bấm "Thử lại" hoặc bấm "🔑 API Key" -> "Quét model khả dụng" để chọn model Flash/Pro mạnh hơn.`,
        );
        (err as Error & { status?: number; code?: string }).status = 422;
        (err as Error & { status?: number; code?: string }).code = 'MAP_GENERATION_FAILED';
        throw err;
      }

      const topic = validateTopicSpec({
        ...parsed,
        id: `custom-${Date.now()}`,
        isCustom: true,
      });

      res.json({ topic, meta: { usedModel, usedKeyIndex } });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  app.post('/api/gemini/grade', async (req, res) => {
    try {
      const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
      const stepLabel = typeof req.body?.stepLabel === 'string' ? req.body.stepLabel.trim() : '';
      const stepVi = typeof req.body?.stepVi === 'string' ? req.body.stepVi.trim() : '';
      const userSentence = typeof req.body?.userSentence === 'string' ? req.body.userSentence.trim() : '';

      if (!userSentence) {
        res.status(400).json({ error: 'Vui lòng nhập câu tiếng Anh trước khi bấm chấm điểm.' });
        return;
      }

      const { outputText, usedModel, usedKeyIndex } = await runInteractionWithFallback({
        req,
        input: `Đề bài IELTS Task 1: ${prompt}\nGiai đoạn / khu vực đang mô tả: ${stepLabel} (${stepVi})\nCâu học viên viết: "${userSentence}"`,
        system_instruction: GRADER_SYSTEM_PROMPT,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: gradeSchema,
        },
      });

      const feedback = parseAiJsonOrThrow(outputText);
      res.json({ feedback, meta: { usedModel, usedKeyIndex } });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  app.post('/api/gemini/grade-overview', async (req, res) => {
    try {
      const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
      const modeLabel = typeof req.body?.modeLabel === 'string' ? req.body.modeLabel.trim() : '';
      const hints = Array.isArray(req.body?.overviewHints)
        ? req.body.overviewHints.filter((h: unknown) => typeof h === 'string').join(' | ')
        : '';
      const userOverview = typeof req.body?.userOverview === 'string' ? req.body.userOverview.trim() : '';

      if (!userOverview) {
        res.status(400).json({ error: 'Vui lòng gõ thử 1–2 câu Overview trước khi bấm chấm điểm.' });
        return;
      }

      const { outputText, usedModel, usedKeyIndex } = await runInteractionWithFallback({
        req,
        input: `Dạng bài: ${modeLabel}\nĐề bài IELTS Task 1: ${prompt}\nGợi ý ý chính (Key-point Hints): ${hints}\nĐoạn Overview học viên viết: "${userOverview}"`,
        system_instruction: OVERVIEW_GRADER_PROMPT,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: overviewGradeSchema,
        },
      });

      const feedback = parseAiJsonOrThrow(outputText);
      res.json({ feedback, meta: { usedModel, usedKeyIndex } });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  app.post('/api/gemini/grade-essay', async (req, res) => {
    try {
      const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
      const modeLabel = typeof req.body?.modeLabel === 'string' ? req.body.modeLabel.trim() : '';
      const essay = typeof req.body?.essay === 'string' ? req.body.essay.trim() : '';
      const wordCount = typeof req.body?.wordCount === 'number' ? req.body.wordCount : 0;
      const referenceSummary =
        typeof req.body?.referenceSummary === 'string' ? req.body.referenceSummary.trim() : '';
      const sourceImageRaw =
        typeof req.body?.sourceImage === 'string' ? req.body.sourceImage.trim() : '';

      if (!essay || essay.split(/\s+/).filter(Boolean).length < 15) {
        res.status(400).json({ error: 'Bài viết còn quá ngắn. Hãy viết ít nhất 15 từ trước khi chấm toàn bài.' });
        return;
      }

      const inputBlocks: Array<
        | { type: 'text'; text: string }
        | { type: 'image'; mime_type: string; data: string }
      > = [];

      if (sourceImageRaw && sourceImageRaw.startsWith('data:image/')) {
        const mimeMatch = sourceImageRaw.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,/);
        const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
        const cleanData = sourceImageRaw.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
        if (cleanData.length > 0) {
          inputBlocks.push({
            type: 'image',
            mime_type: mimeType,
            data: cleanData,
          });
        }
      }

      inputBlocks.push({
        type: 'text',
        text: `Dạng bài IELTS Task 1: ${modeLabel}\nĐề bài: ${prompt}\nSố từ học viên viết: ${wordCount}${referenceSummary ? `\n\nDữ liệu/số liệu/khu vực gốc để đối chiếu độ chính xác:\n${referenceSummary}` : ''}\n\nBài viết của học viên:\n"""\n${essay}\n"""\n\nHãy kiểm tra kỹ: (1) Đã có Overview rõ ràng chưa, (2) Có bỏ sót số liệu/khu vực quan trọng hoặc sai thì/bị động không, (3) Trình bày rõ các câu cần sửa theo dạng "Câu gốc → Câu sửa" trong actionableFixes.`,
      });

      const { outputText, usedModel, usedKeyIndex } = await runInteractionWithFallback({
        req,
        input: inputBlocks,
        system_instruction: FULL_ESSAY_GRADER_PROMPT,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: fullEssayGradeSchema,
        },
      });

      const feedback = parseAiJsonOrThrow(outputText);
      res.json({ feedback, meta: { usedModel, usedKeyIndex } });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  app.post('/api/gemini/resculpt', async (req, res) => {
    try {
      const mode = typeof req.body?.mode === 'string' ? req.body.mode : 'linear';
      const title = typeof req.body?.title === 'string' ? req.body.title : '';
      const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt : '';
      const steps = Array.isArray(req.body?.steps) ? req.body.steps : [];
      const connectors = Array.isArray(req.body?.connectors) ? req.body.connectors : [];
      const envParts = Array.isArray(req.body?.envParts) ? req.body.envParts : [];
      const mapLabels = Array.isArray(req.body?.mapLabels) ? req.body.mapLabels : undefined;
      const scaleBar = req.body?.scaleBar && typeof req.body.scaleBar === 'object' ? req.body.scaleBar : undefined;
      const mapLegend = Array.isArray(req.body?.mapLegend) ? req.body.mapLegend : undefined;
      const paths = Array.isArray(req.body?.paths) ? req.body.paths : undefined;
      const sourceImageRaw =
        typeof req.body?.sourceImage === 'string' ? req.body.sourceImage.trim() : '';

      if (steps.length === 0) {
        res.status(400).json({ error: 'Không tìm thấy danh sách các bước để nặn lại 3D.' });
        return;
      }

      // Send concise but complete snapshot of current 3D parts, inputs, conditions, and connections
      const auditSteps = steps.map((s: Record<string, unknown>) => ({
        id: s.id,
        label: s.label,
        vi: s.vi,
        pos: s.pos,
        mapStage: s.mapStage,
        changeType: s.changeType,
        inputs: s.inputs,
        conditions: s.conditions,
        actions: s.actions,
        parts: Array.isArray(s.parts) ? s.parts : [],
        detailParts: Array.isArray(s.detailParts) ? s.detailParts : undefined,
      }));

      const inputBlocks: Array<
        | { type: 'text'; text: string }
        | { type: 'image'; mime_type: string; data: string }
      > = [];

      let hasImage = false;
      if (sourceImageRaw && sourceImageRaw.startsWith('data:image/')) {
        const mimeMatch = sourceImageRaw.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,/);
        const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
        const cleanData = sourceImageRaw.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
        if (cleanData.length > 0) {
          inputBlocks.push({
            type: 'image',
            mime_type: mimeType,
            data: cleanData,
          });
          hasImage = true;
        }
      }

      const auditInstruction = hasImage
        ? 'Hãy tự đối chiếu kỹ mô hình 3D hiện tại với Ảnh đề gốc đính kèm (và đề bài). Tự phát hiện các chi tiết bị thiếu, sai hình dáng, lạc quẻ hoặc bố cục rối mắt, sau đó tự thiết kế lại toàn bộ parts, detailParts, actions và connectors (cũng như pos, changeType, paths, mapLabels, scaleBar, mapLegend nếu là map/diagram đặc biệt) cho chính xác, sinh động và giống hình gốc nhất có thể.'
        : 'Bài học này chưa có ảnh tải lên. Hãy tự đối chiếu kỹ mô hình 3D hiện tại với đề bài và mô tả từng bước để phát hiện các chi tiết còn sơ sài, sai tỷ lệ hoặc thiếu logic, sau đó tự thiết kế lại toàn bộ parts, detailParts, actions và connectors cho chi tiết, sinh động và chuẩn thực tế nhất có thể.';

      inputBlocks.push({
        type: 'text',
        text: `CHẾ ĐỘ TỰ ĐỘNG KIỂM ĐỊNH 3D (Auto Visual Audit)\nBài học: ${title} (mode: ${mode})\nĐề bài: ${prompt}\n\n${auditInstruction}\n\nDữ liệu các bước, inputs/conditions và parts hiện tại:\n${JSON.stringify({
          steps: auditSteps,
          connectors,
          envParts,
          ...(mapLabels ? { mapLabels } : {}),
          ...(scaleBar ? { scaleBar } : {}),
          ...(mapLegend ? { mapLegend } : {}),
          ...(paths ? { paths } : {}),
        })}`,
      });

      const { outputText, usedModel, usedKeyIndex } = await runInteractionWithFallback({
        req,
        input: inputBlocks,
        system_instruction: RESCULPT_SYSTEM_PROMPT,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: resculptSchema,
        },
      });

      const resculpt = parseAiJsonOrThrow(outputText);
      res.json({ resculpt, meta: { usedModel, usedKeyIndex } });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (isProd && fs.existsSync(path.resolve(__dirname, 'dist'))) {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist/index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`K'ielts server listening on http://localhost:${PORT}`);
  });
  httpServer.requestTimeout = 310_000;
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
