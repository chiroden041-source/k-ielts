import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, FolderOpen, ImagePlus, KeyRound, RotateCcw, Sparkles, Upload } from 'lucide-react';
import type { TopicSpec } from '../types/topic';
import { generateTopicFromAI, isRequestCancelledError } from '../utils/api';
import { advanceActiveKeyIndex, isApiKeyActionableError } from '../utils/apiKeys';
import { compressImageToDataUrl } from '../utils/imageUtils';
import { LadybugLoadingBar } from './LadybugLoadingBar';
import { useSmartProgress } from '../hooks/useSmartProgress';

interface EmptyWorkspaceProps {
  onTopicCreated: (topic: TopicSpec) => void;
  onTriggerImportJson: () => void;
  onOpenGuide: () => void;
  onOpenApiKeyModal?: () => void;
}

export function EmptyWorkspace({
  onTopicCreated,
  onTriggerImportJson,
  onOpenGuide,
  onOpenApiKeyModal,
}: EmptyWorkspaceProps) {
  const [prompt, setPrompt] = useState('');
  const [imageBase64, setImageBase64] = useState('');
  const [imageMimeType, setImageMimeType] = useState('image/png');
  const [imagePreview, setImagePreview] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [needsKeyAction, setNeedsKeyAction] = useState(false);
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
  }, []);

  const handleCancel = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    progress.reset();
    setLoading(false);
  };

  const handleGenerate = async (preferBackupModel = false) => {
    if (!prompt.trim() && !imageBase64) {
      setError('Hãy nhập đề bài IELTS hoặc dán/tải ảnh biểu đồ, quy trình hay bản đồ để bắt đầu.');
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
        isCustom: true,
      });
      setPrompt('');
      setImageBase64('');
      setImagePreview('');
    } catch (err) {
      if (isRequestCancelledError(err) || controller.signal.aborted) {
        return;
      }
      setNeedsKeyAction(isApiKeyActionableError(err));
      setError(err instanceof Error ? err.message : 'Không thể dựng mô hình từ đề bài này.');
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
    <main
      id="top"
      data-testid="empty-workspace"
      className="flex-1 max-w-[1100px] w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 flex items-center justify-center"
    >
      <div className="w-full bg-white rounded-2xl border border-[#e2ddd5] shadow-sm p-5 sm:p-8 space-y-6">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#fdf1ed] border border-[#efd2c9] text-[#9e2212] text-xs font-bold">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Kho đề cá nhân · Sẵn sàng 100%</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-stone-900 tracking-tight">
            Kho đề IELTS Task 1 của bạn đang trống
          </h1>
          <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
            Dán đề bài và ảnh (Process, Maps, Line/Bar/Pie Chart, Table hoặc Mixed) để AI dựng sân khấu 3D / Biểu đồ chuẩn đề thi, hoặc khôi phục lại bộ đề đã sao lưu từ file JSON.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
          <div className="md:col-span-7 flex flex-col">
            <label htmlFor="empty-prompt-input" className="text-xs font-bold text-stone-700 mb-1.5">
              1. Đề bài IELTS Writing Task 1
            </label>
            <textarea
              id="empty-prompt-input"
              rows={5}
              value={prompt}
              onChange={(e) => {
                setPrompt(e.target.value);
                if (error) setError('');
              }}
              placeholder="Ví dụ: The chart below shows changes in global energy consumption between 1995 and 2020..."
              className="flex-1 w-full text-sm p-3.5 rounded-xl border border-stone-300 bg-[#faf9f7] text-stone-900 placeholder:text-stone-400 resize-none focus:outline-none focus:border-[#b83b1a]"
            />
          </div>

          <div className="md:col-span-5 flex flex-col">
            <span className="text-xs font-bold text-stone-700 mb-1.5">
              2. Ảnh đề gốc (chọn ảnh hoặc bấm Ctrl + V)
            </span>
            <div className="relative flex-1 min-h-[142px] border-2 border-dashed border-stone-300 hover:border-[#b83b1a] rounded-xl bg-[#faf9f7] transition-colors flex items-center justify-center p-3">
              <input
                ref={fileInputRef}
                id="empty-image-input"
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) loadImageFile(file);
                }}
              />
              {imagePreview ? (
                <div className="flex flex-col items-center gap-2 w-full">
                  <img
                    src={imagePreview}
                    alt="Ảnh đề bài đã chọn"
                    className="max-h-28 w-auto object-contain rounded-lg border border-stone-200 bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setImagePreview('');
                      setImageBase64('');
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    className="text-xs font-semibold text-[#b83b1a] hover:underline"
                  >
                    Gỡ ảnh này
                  </button>
                </div>
              ) : (
                <label
                  htmlFor="empty-image-input"
                  className="flex flex-col items-center justify-center gap-2 text-stone-500 cursor-pointer w-full h-full py-3"
                >
                  <ImagePlus className="w-6 h-6 text-[#b83b1a]" />
                  <span className="text-xs font-medium text-center leading-snug">
                    Chạm để tải ảnh đề thi
                    <br />
                    hoặc dán trực tiếp <strong className="text-stone-800">Ctrl + V</strong>
                  </span>
                </label>
              )}
            </div>
          </div>
        </div>

        {error && !loading && (
          <div
            role="alert"
            data-testid="empty-error-banner"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs font-semibold text-red-800 bg-red-50 border border-red-200 px-3.5 py-2.5 rounded-xl"
          >
            <span className="leading-snug flex-1">{error}</span>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {(prompt.trim() || imageBase64) && (
                <button
                  type="button"
                  data-testid="empty-retry-btn"
                  onClick={() => void handleGenerate(false)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-red-100 border border-red-300 text-red-900 text-xs font-bold transition-colors whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Thử lại ngay</span>
                </button>
              )}
              {needsKeyAction && onOpenApiKeyModal && (
                <button
                  type="button"
                  data-testid="empty-change-key-btn"
                  onClick={onOpenApiKeyModal}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#b83b1a] hover:bg-[#9b3014] text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Đổi / Thêm API Key</span>
                </button>
              )}
            </div>
          </div>
        )}

        {loading && (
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
            testId="empty-ladybug-loader"
          />
        )}

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2 border-t border-stone-100">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="empty-import-json-btn"
              onClick={onTriggerImportJson}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-stone-300 bg-stone-50 hover:bg-stone-100 text-stone-800 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap"
            >
              <FolderOpen className="w-4 h-4 text-[#b83b1a]" />
              <span>Nhập kho đề từ file JSON</span>
            </button>
            <button
              type="button"
              onClick={onOpenGuide}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-stone-700 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
            >
              <BookOpen className="w-4 h-4 text-stone-500" />
              <span>Xem Cẩm nang &amp; Case Study</span>
            </button>
          </div>

          {!loading && (
            <button
              type="button"
              data-testid="empty-generate-btn"
              onClick={() => void handleGenerate(false)}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#b83b1a] hover:bg-[#9b3014] text-white text-sm font-extrabold shadow-xs transition-colors whitespace-nowrap"
            >
              <Upload className="w-4 h-4" />
              <span>Tự dựng mô hình 3D / Biểu đồ</span>
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
