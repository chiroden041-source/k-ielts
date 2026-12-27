import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  DEFAULT_GEMINI_MODEL,
  getPreferredGeminiModel,
  getResolvedApiKeys,
  getUserApiKeysRawText,
  maskApiKey,
  parseApiKeyLines,
  sanitizeModelName,
  savePreferredGeminiModel,
  saveUserApiKeys,
} from '../utils/apiKeys';
import { checkGeminiKeys, type ApiKeyCheckResult } from '../utils/api';

interface ApiKeyModalProps {
  open: boolean;
  onClose: () => void;
  onKeysUpdated: (savedCount: number) => void;
  onNotify: (msg: string) => void;
}

export function ApiKeyModal({ open, onClose, onKeysUpdated, onNotify }: ApiKeyModalProps) {
  const [rawInput, setRawInput] = useState('');
  const [modelInput, setModelInput] = useState(DEFAULT_GEMINI_MODEL);
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState('');
  const [checkResults, setCheckResults] = useState<ApiKeyCheckResult[]>([]);

  useEffect(() => {
    if (!open) return;
    setRawInput(getUserApiKeysRawText());
    setModelInput(getPreferredGeminiModel());
    setCheckError('');
    setCheckResults([]);
  }, [open]);

  const parsedKeys = useMemo(() => parseApiKeyLines(rawInput), [rawInput]);
  const sanitizedModel = useMemo(() => sanitizeModelName(modelInput), [modelInput]);
  const currentResolved = useMemo(() => (open ? getResolvedApiKeys() : { keys: [], source: 'none' as const }), [open]);

  if (!open) return null;

  const handleSave = () => {
    const saved = saveUserApiKeys(rawInput);
    const savedModel = savePreferredGeminiModel(modelInput);
    onKeysUpdated(saved.length);
    if (saved.length > 0) {
      onNotify(
        `Đã lưu ${saved.length} Gemini API Key & model ${savedModel} vào trình duyệt.`,
      );
    } else {
      onNotify(
        `Đã lưu model ${savedModel}; ứng dụng dùng API Key mặc định của hệ thống.`,
      );
    }
    onClose();
  };

  const handleClearPersonalKeys = () => {
    setRawInput('');
    saveUserApiKeys([]);
    onKeysUpdated(0);
    setCheckResults([]);
    setCheckError('');
    onNotify('Đã xóa toàn bộ API Key cá nhân khỏi trình duyệt.');
  };

  const handleCheckStatus = async () => {
    setChecking(true);
    setCheckError('');
    setCheckResults([]);
    try {
      const results = await checkGeminiKeys(parsedKeys, sanitizedModel);
      setCheckResults(results);
    } catch (err) {
      setCheckError(err instanceof Error ? err.message : 'Không thể kiểm tra trạng thái Key lúc này.');
    } finally {
      setChecking(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="api-key-modal-title"
      data-testid="api-key-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl bg-white rounded-2xl border border-[#e2ddd5] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-5 py-4 bg-[#b83b1a] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
              <KeyRound className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 id="api-key-modal-title" className="text-sm sm:text-base font-extrabold tracking-tight truncate">
                Cấu hình Gemini API Key
              </h2>
              <p className="text-[11px] text-orange-100 truncate">
                Mặc định {DEFAULT_GEMINI_MODEL} · Tự động xoay vòng nhiều Gmail khi hết quota
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại API Key"
            className="p-1.5 rounded-lg hover:bg-white/15 text-white transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Active source status strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#fffaf5] border border-[#efd2c9] text-xs">
            <div className="flex items-center gap-2 text-[#8c2a10] font-semibold">
              <ShieldCheck className="w-4 h-4 text-[#b83b1a] shrink-0" />
              <span>
                {parsedKeys.length > 0
                  ? `Đang nhập ${parsedKeys.length} Key cá nhân (ưu tiên xoay vòng #1 → #${parsedKeys.length})`
                  : currentResolved.source === 'env'
                    ? 'Đang dùng Key mặc định của môi trường Preview'
                    : 'Chưa có Key cá nhân — cần dán ít nhất 1 Key để chạy độc lập'}
              </span>
            </div>
          </div>

          {/* Guide box */}
          <div className="rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-3 text-xs text-stone-700 space-y-1.5">
            <p className="font-bold text-stone-900">Cách lấy Key miễn phí (chạy mượt trên iPad / Vercel / GitHub):</p>
            <ol className="list-decimal pl-4 space-y-1 leading-relaxed">
              <li>
                Mở{' '}
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-0.5 font-bold text-[#b83b1a] hover:underline"
                >
                  <span>aistudio.google.com/apikey</span>
                  <ExternalLink className="w-3 h-3" />
                </a>{' '}
                và bấm <strong>Create API key</strong>.
              </li>
              <li>
                Bạn có thể dán <strong>nhiều Key từ các tài khoản Gmail khác nhau</strong> (mỗi dòng 1 key). Khi Key #1 chạm quota (429), K&apos;ielts sẽ tự động chuyển ngay sang Key #2 trên model <code>{sanitizedModel}</code>.
              </li>
            </ol>
          </div>

          {/* Model ID input */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="gemini-model-input" className="text-xs font-bold text-stone-800">
                Tên Model AI
              </label>
              {sanitizedModel !== DEFAULT_GEMINI_MODEL && (
                <button
                  type="button"
                  data-testid="api-model-reset-btn"
                  onClick={() => setModelInput(DEFAULT_GEMINI_MODEL)}
                  className="text-[11px] font-semibold text-[#b83b1a] hover:underline"
                >
                  Đặt lại mặc định ({DEFAULT_GEMINI_MODEL})
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <input
                id="gemini-model-input"
                data-testid="api-model-input"
                type="text"
                value={modelInput}
                onChange={(e) => {
                  setModelInput(e.target.value);
                  if (checkResults.length > 0) setCheckResults([]);
                  if (checkError) setCheckError('');
                }}
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                placeholder={DEFAULT_GEMINI_MODEL}
                className="flex-1 px-3 py-2 rounded-xl border border-stone-300 bg-[#faf9f7] text-xs font-mono text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-[#b83b1a]"
              />
            </div>
            <p className="text-[11px] text-stone-500">
              Mặc định dùng <code className="font-mono text-stone-700">{DEFAULT_GEMINI_MODEL}</code>. Tự sửa trực tiếp tại đây nếu Google phát hành tên model mới.
            </p>
          </div>

          {/* Multi-key textarea */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="gemini-api-keys-input" className="text-xs font-bold text-stone-800">
                Danh sách Gemini API Key (mỗi dòng 1 key)
              </label>
              <span className="text-[11px] font-mono text-stone-500">
                {parsedKeys.length} key hợp lệ
              </span>
            </div>
            <textarea
              id="gemini-api-keys-input"
              data-testid="api-key-textarea"
              rows={4}
              value={rawInput}
              onChange={(e) => {
                setRawInput(e.target.value);
                if (checkResults.length > 0) setCheckResults([]);
                if (checkError) setCheckError('');
              }}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              placeholder={'AIzaSy... (Key Gmail 1)\nAIzaSy... (Key Gmail 2 - dự phòng)\nAIzaSy... (Key Gmail 3)'}
              className="w-full p-3 rounded-xl border border-stone-300 bg-[#faf9f7] text-xs font-mono text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-[#b83b1a]"
            />
            {parsedKeys.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {parsedKeys.map((k, idx) => (
                  <span
                    key={`${k}-${idx}`}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-stone-100 border border-stone-200 text-[11px] font-mono text-stone-700"
                  >
                    <span className="font-bold text-[#9e2a10]">#{idx + 1}</span>
                    <span>{maskApiKey(k)}</span>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Check Key Results */}
          {checkError && (
            <div
              role="alert"
              className="text-xs font-semibold text-red-800 bg-red-50 border border-red-200 px-3 py-2 rounded-xl"
            >
              {checkError}
            </div>
          )}

          {checkResults.length > 0 && (
            <div
              data-testid="api-key-check-results"
              className="space-y-1.5 rounded-xl border border-stone-200 bg-stone-50 p-3"
            >
              <p className="text-[11px] font-bold uppercase tracking-wide text-stone-600">
                Kết quả kiểm tra trạng thái Key
              </p>
              <div className="space-y-1.5">
                {checkResults.map((r) => (
                  <div
                    key={`${r.index}-${r.masked}`}
                    className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs ${
                      r.ok
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : r.status === 'quota'
                          ? 'bg-amber-50 border-amber-200 text-amber-900'
                          : 'bg-red-50 border-red-200 text-red-900'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {r.ok ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span className="font-mono font-bold shrink-0">
                        {r.source === 'env' ? 'Mặc định' : `#${r.index + 1}`} ({r.masked})
                      </span>
                    </div>
                    <span className="text-[11px] font-semibold truncate">{r.message}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <p className="text-[11px] text-stone-500 leading-relaxed">
            Key chỉ lưu cục bộ trong <code>localStorage</code> của thiết bị này, không gửi lưu trữ ở bất kỳ kho mã nguồn nào.
          </p>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-[#faf8f4] border-t border-[#e2ddd5] flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="api-key-check-btn"
              onClick={handleCheckStatus}
              disabled={checking}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 disabled:opacity-60 text-xs font-bold text-stone-800 transition-colors whitespace-nowrap"
            >
              {checking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
              <span>{checking ? 'Đang kiểm tra...' : 'Kiểm tra Key'}</span>
            </button>

            {parsedKeys.length > 0 && (
              <button
                type="button"
                data-testid="api-key-clear-btn"
                onClick={handleClearPersonalKeys}
                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-stone-200 hover:bg-red-50 hover:border-red-200 text-xs font-semibold text-stone-600 hover:text-red-700 transition-colors whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Xóa hết</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg border border-stone-200 bg-white hover:bg-stone-100 text-xs font-semibold text-stone-700 transition-colors"
            >
              Đóng
            </button>
            <button
              type="button"
              data-testid="api-key-save-btn"
              onClick={handleSave}
              className="px-4 py-2 rounded-lg bg-[#b83b1a] hover:bg-[#9b3014] text-white text-xs sm:text-sm font-bold shadow-xs transition-colors whitespace-nowrap"
            >
              Lưu cấu hình Key
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
