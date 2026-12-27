import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, KeyRound, RotateCcw, Sparkles, X } from 'lucide-react';
import type { TopicSpec } from '../types/topic';
import { generateTopicFromAI, isRequestCancelledError } from '../utils/api';
import { advanceActiveKeyIndex, isApiKeyActionableError } from '../utils/apiKeys';
import { compressImageToDataUrl } from '../utils/imageUtils';
import { LadybugLoadingBar } from './LadybugLoadingBar';
import { useSmartProgress } from '../hooks/useSmartProgress';

interface CreatorPanelProps {
  open: boolean;
  categoryHint?: string;
  onClose: () => void;
  onTopicCreated: (topic: TopicSpec) => void;
  onOpenApiKeyModal?: () => void;
}

export function CreatorPanel({ open, categoryHint, onClose, onTopicCreated, onOpenApiKeyModal }: CreatorPanelProps) {
  const [prompt, setPrompt] = useState('');
  const [imageBase64, setImageBase64] = useState<string>('');
  const [imageMimeType, setImageMimeType] = useState<string>('image/png');
  const [imagePreview, setImagePreview] = useState<string>('');
  const [error, setError] = useState('');
  const [needsKeyAction, setNeedsKeyAction] = useState(false);
  const [loading, setLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const progress = useSmartProgress(loading, 'create');

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const loadImageFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setError('Vui lòng chọn đúng định dạng tệp ảnh (PNG, JPG, WebP).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      setImagePreview(dataUrl);
      setImageBase64(dataUrl);
      setImageMimeType(file.type || 'image/png');
      setError('');
    };
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    if (!open) return;
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            e.preventDefault();
            loadImageFile(blob);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [open]);

  if (!open) return null;

  const handleCancel = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    progress.reset();
    setLoading(false);
  };

  const handleGenerate = async (preferBackupModel = false) => {
    if (!prompt.trim() && !imageBase64) {
      setError('Vui lòng nhập đề bài IELTS hoặc dán/tải ảnh sơ đồ trước khi dựng 3D.');
      return;
    }
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setError('');
    setNeedsKeyAction(false);
    setLoading(true);
    try {
      const newTopic = await generateTopicFromAI({
        prompt: prompt.trim(),
        categoryHint,
        imageBase64: imageBase64 || undefined,
        imageMimeType: imageBase64 ? imageMimeType : undefined,
        signal: controller.signal,
        preferBackupModel,
      });
      if (controller.signal.aborted) return;
      const compressedSourceImage = imageBase64
        ? await compressImageToDataUrl(imageBase64, 960, 0.78)
        : undefined;
      await progress.complete(350);
      if (controller.signal.aborted) return;
      onTopicCreated({
        ...newTopic,
        sourceImage: compressedSourceImage,
      });
      setPrompt('');
      setImageBase64('');
      setImagePreview('');
      onClose();
    } catch (err) {
      if (isRequestCancelledError(err) || controller.signal.aborted) {
        return;
      }
      setNeedsKeyAction(isApiKeyActionableError(err));
      setError(err instanceof Error ? err.message : 'Có lỗi xảy ra khi AI dựng mô hình 3D.');
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setLoading(false);
      }
    }
  };

  const handleRetryFresh = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    progress.reset();
    advanceActiveKeyIndex();
    void handleGenerate(true);
  };

  return (
    <section
      aria-label="Tạo mô hình 3D bằng AI"
      className="bg-white border-b border-[#e2ddd5] shadow-sm"
    >
      <div className="max-w-[1520px] mx-auto px-4 sm:px-6 py-4">
        <div className="flex items-center justify-between gap-4 mb-3">
          <div>
            <h2 className="text-sm font-bold text-stone-900">
              Nhập đề bài và ảnh sơ đồ để AI tự dựng mô hình 3D
            </h2>
            <p className="text-xs text-stone-500">
              {categoryHint
                ? `Đang mở nhanh cho dạng ${categoryHint} · AI sẽ tự phân loại đúng danh mục & dựng hình tương tác`
                : 'Hỗ trợ Process, Maps, Line/Bar/Pie Graph, Table và Mixed · AI tự phân loại đúng danh mục'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng khung tạo đề 3D"
            className="p-2 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
          <div className="md:col-span-5 flex flex-col">
            <label htmlFor="ai-prompt-input" className="text-xs font-semibold text-stone-700 mb-1.5">
              1. Đề bài IELTS Writing Task 1
            </label>
            <textarea
              id="ai-prompt-input"
              rows={3}
              value={prompt}
              onChange={(e) => {
                setPrompt(e.target.value);
                if (error) setError('');
              }}
              placeholder="Ví dụ: The diagram shows how bricks are manufactured for the building industry..."
              className="flex-1 w-full text-sm p-3 rounded-lg border border-stone-300 bg-[#faf9f7] text-stone-900 placeholder:text-stone-400 resize-none"
            />
          </div>

          <div className="md:col-span-4 flex flex-col">
            <span className="text-xs font-semibold text-stone-700 mb-1.5">
              2. Ảnh sơ đồ (chọn tệp hoặc bấm Ctrl+V dán trực tiếp)
            </span>
            <div className="relative flex-1 min-h-[96px] border border-dashed border-stone-300 hover:border-[#b83b1a] rounded-lg bg-[#faf9f7] transition-colors flex items-center justify-center p-2">
              <input
                ref={fileInputRef}
                id="ai-image-input"
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) loadImageFile(file);
                }}
              />
              {imagePreview ? (
                <div className="flex items-center gap-3 w-full px-2">
                  <img
                    src={imagePreview}
                    alt="Ảnh đề bài đã tải lên"
                    className="h-20 w-28 object-contain rounded border border-stone-200 bg-white"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-stone-800 truncate">Đã đính kèm ảnh đề</p>
                    <button
                      type="button"
                      onClick={() => {
                        setImagePreview('');
                        setImageBase64('');
                        if (fileInputRef.current) fileInputRef.current.value = '';
                      }}
                      className="text-xs font-semibold text-[#b83b1a] hover:underline mt-1"
                    >
                      Gỡ ảnh
                    </button>
                  </div>
                </div>
              ) : (
                <label
                  htmlFor="ai-image-input"
                  className="flex flex-col items-center justify-center gap-1.5 text-stone-500 cursor-pointer w-full h-full py-2"
                >
                  <ImagePlus className="w-5 h-5 text-stone-400" />
                  <span className="text-xs font-medium text-center">
                    Chọn ảnh hoặc dán <strong className="text-stone-700">Ctrl + V</strong>
                  </span>
                </label>
              )}
            </div>
          </div>

          <div className="md:col-span-3 flex flex-col justify-between gap-2.5">
            <p className="text-xs text-stone-600 leading-relaxed pt-5 md:pt-6">
              AI tự tách từng bước, dựng hình 3D ghép khối, kèm từ vựng, synonyms và câu mẫu Band 8.0.
            </p>
            {!loading && (
              <button
                type="button"
                data-testid="creator-generate-btn"
                onClick={() => void handleGenerate(false)}
                className="w-full py-2.5 px-4 rounded-lg bg-[#b83b1a] hover:bg-[#9b3014] text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4" />
                <span>Tự dựng mô hình 3D</span>
              </button>
            )}
          </div>
        </div>

        {loading && (
          <div className="mt-3">
            <LadybugLoadingBar
              percent={progress.percent}
              stageLabel={progress.label}
              elapsedSec={progress.elapsedSec}
              softTimeoutOpen={progress.softTimeoutPromptVisible}
              onContinueWaiting={progress.acknowledgeSoftTimeout}
              onRetryFresh={handleRetryFresh}
              onStopAll={handleCancel}
              onCancel={handleCancel}
              cancelLabel="Hủy tạo mô hình"
              compact
              testId="creator-ladybug-loader"
            />
          </div>
        )}

        {error && !loading && (
          <div
            role="alert"
            data-testid="creator-error-banner"
            className="mt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs font-medium text-red-800 bg-red-50 border border-red-200 px-3 py-2 rounded-lg"
          >
            <span className="leading-snug flex-1">{error}</span>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {(prompt.trim() || imageBase64) && (
                <button
                  type="button"
                  data-testid="creator-retry-btn"
                  onClick={() => void handleGenerate(false)}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-md bg-white hover:bg-red-100 border border-red-300 text-red-900 text-xs font-bold transition-colors whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Thử lại ngay</span>
                </button>
              )}
              {needsKeyAction && onOpenApiKeyModal && (
                <button
                  type="button"
                  data-testid="creator-change-key-btn"
                  onClick={onOpenApiKeyModal}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-md bg-[#b83b1a] hover:bg-[#9b3014] text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Đổi / Thêm API Key</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
