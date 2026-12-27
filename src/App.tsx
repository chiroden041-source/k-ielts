import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BookMarked,
  BookOpen,
  Box,
  Camera,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Download,
  Eye,
  FileText,
  FlaskConical,
  Globe,
  Highlighter,
  Image as ImageIcon,
  KeyRound,
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
  Pause,
  PenLine,
  Play,
  Plus,
  Puzzle,
  RotateCcw,
  Rows2,
  Tag,
  Timer,
  Undo2,
  Upload,
  Wand2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { WEIRD_IELTS_LIBRARY } from './data/library';
import { BANANA_PRICES_TOPIC } from './data/bananaPricesData';
import type { ChartThemeMode, MapLabelStyle, MapLayoutMode, MapViewMode, TopicSpec } from './types/topic';
import {
  countWords,
  createBackupPayload,
  formatExamTimer,
  formatMapStageLabel,
  getModeLabel,
  isChartMode,
  isStepVisibleInMapView,
  mergeResculptResult,
  parseImportJsonPayload,
  resolveEffectiveMapLayout,
  resolveInitialChartTheme,
  sanitizeTopic,
  validateTopicSpec,
} from './utils/topicHelpers';
import { isRequestCancelledError, resculptTopicWithAI } from './utils/api';
import { advanceActiveKeyIndex, getUserApiKeys, isApiKeyActionableError } from './utils/apiKeys';
import { downloadStudyFlashcard } from './utils/snapshotCard';
import { UniversalScene3D } from './components/UniversalScene3D';
import { ChartVisualizer } from './components/ChartVisualizer';
import { CreatorPanel } from './components/CreatorPanel';
import { EmptyWorkspace } from './components/EmptyWorkspace';
import { StudyPanel } from './components/StudyPanel';
import { WritingWorkspace } from './components/WritingWorkspace';
import { CategoryMenuBar } from './components/CategoryMenuBar';
import { Task1GuideView } from './components/Task1GuideView';
import { VocabBankView } from './components/VocabBankView';
import { StructuresView } from './components/StructuresView';
import { VocabDrawer } from './components/VocabDrawer';
import { ApiKeyModal } from './components/ApiKeyModal';
import { appendPhraseToDraft } from './utils/vocabFilter';
import { LadybugLoadingBar } from './components/LadybugLoadingBar';
import { useSmartProgress } from './hooks/useSmartProgress';

const STORAGE_CUSTOM_TOPICS = 'ielts3d_custom_topics_v1';
const STORAGE_RESCULPT_OVERRIDES = 'ielts3d_resculpt_overrides_v1';
const STORAGE_FULL_ESSAYS = 'ielts3d_full_essays_v1';

function loadStoredJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [customTopics, setCustomTopics] = useState<TopicSpec[]>(() => {
    const raw = loadStoredJson<unknown[]>(STORAGE_CUSTOM_TOPICS, []);
    if (!Array.isArray(raw)) return [];
    const valid: TopicSpec[] = [];
    for (const item of raw) {
      try {
        valid.push(validateTopicSpec({ ...(item as Record<string, unknown>), isCustom: true }));
      } catch {
        // skip invalid stored entry
      }
    }
    return valid;
  });

  const [resculptOverrides, setResculptOverrides] = useState<Record<string, TopicSpec>>(() => {
    const raw = loadStoredJson<Record<string, unknown>>(STORAGE_RESCULPT_OVERRIDES, {});
    const valid: Record<string, TopicSpec> = {};
    if (raw && typeof raw === 'object') {
      for (const [key, val] of Object.entries(raw)) {
        try {
          valid[key] = validateTopicSpec(val);
        } catch {
          // skip corrupted override
        }
      }
    }
    return valid;
  });

  const [fullEssaysStore, setFullEssaysStore] = useState<Record<string, string>>(() =>
    loadStoredJson<Record<string, string>>(STORAGE_FULL_ESSAYS, {}),
  );

  const allTopics = useMemo(
    () => [
      ...WEIRD_IELTS_LIBRARY.map((t) => sanitizeTopic(resculptOverrides[t.id] ?? t)),
      ...customTopics.map((t) => sanitizeTopic(t)),
    ],
    [customTopics, resculptOverrides],
  );

  const [activeTopicId, setActiveTopicId] = useState<string>(() => customTopics[0]?.id ?? '');
  const [activeStepIndex, setActiveStepIndex] = useState<number | null>(null); // null = overview
  const [panelStepIndex, setPanelStepIndex] = useState<number>(0);
  const [focusTrigger, setFocusTrigger] = useState<number>(0);
  const [cancelCameraTrigger, setCancelCameraTrigger] = useState<number>(0);
  const [mapView, setMapView] = useState<MapViewMode>('before');
  const [mapLabelStyle, setMapLabelStyle] = useState<MapLabelStyle>('floor');
  const [mapLayout, setMapLayout] = useState<MapLayoutMode | undefined>(undefined);
  const [showMapDiff, setShowMapDiff] = useState<boolean>(true);
  const [chartThemeByTopic, setChartThemeByTopic] = useState<Record<string, ChartThemeMode>>({});

  // Zero-stale-closure Auto-Tour state + ref + interval ref
  const [isAutoTour, setIsAutoTour] = useState<boolean>(false);
  const isAutoTourRef = useRef<boolean>(false);
  const autoTourTimerRef = useRef<number | null>(null);
  const stepCountRef = useRef<number>(0);

  // Studio display toggles
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [showInputs, setShowInputs] = useState<boolean>(false);
  const [motionEnabled, setMotionEnabled] = useState<boolean>(true);

  const [activeView, setActiveView] = useState<'practice' | 'guide' | 'vocab' | 'structures'>('practice');
  const [isWritingMode, setIsWritingMode] = useState<boolean>(false);
  const [strictExamMode, setStrictExamMode] = useState<boolean>(false);
  const [vocabDrawerOpen, setVocabDrawerOpen] = useState<boolean>(false);
  const [apiKeyModalOpen, setApiKeyModalOpen] = useState<boolean>(false);
  const [userApiKeyCount, setUserApiKeyCount] = useState<number>(() => getUserApiKeys().length);
  const [creatorOpen, setCreatorOpen] = useState<boolean>(false);
  const [creatorCategoryHint, setCreatorCategoryHint] = useState<string>('');
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [toast, setToast] = useState<string>('');
  const [examMode, setExamMode] = useState<boolean>(false);
  const [timerSeconds, setTimerSeconds] = useState<number>(20 * 60);

  // Studio 3D utility states
  const [xrayMode, setXrayMode] = useState<boolean>(false);
  const [sourceImageOpen, setSourceImageOpen] = useState<boolean>(false);
  const [sourceImageZoom, setSourceImageZoom] = useState<number>(1);
  const [resculptLoading, setResculptLoading] = useState<boolean>(false);
  const [resculptStatusBanner, setResculptStatusBanner] = useState<{
    kind: 'loading' | 'success' | 'error';
    text: string;
    needsKeyAction?: boolean;
  } | null>(null);
  const [previous3DSnapshots, setPrevious3DSnapshots] = useState<Record<string, TopicSpec>>({});

  const stageRef = useRef<HTMLElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const sceneCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const resculptAbortRef = useRef<AbortController | null>(null);
  const resculptProgress = useSmartProgress(resculptLoading, 'resculpt');

  useEffect(() => {
    return () => {
      resculptAbortRef.current?.abort();
    };
  }, []);

  const activeTopic: TopicSpec | null = useMemo(
    () => allTopics.find((t) => t.id === activeTopicId) ?? allTopics[0] ?? null,
    [allTopics, activeTopicId],
  );
  stepCountRef.current = activeTopic?.steps.length ?? 0;

  const activeChartTheme: ChartThemeMode = useMemo(() => {
    if (!activeTopic || !isChartMode(activeTopic.mode)) return 'color';
    return chartThemeByTopic[activeTopic.id] ?? resolveInitialChartTheme(activeTopic);
  }, [activeTopic, chartThemeByTopic]);

  const activeFullEssay = activeTopic ? (fullEssaysStore[activeTopic.id] ?? '') : '';
  const activeEssayWords = useMemo(() => countWords(activeFullEssay), [activeFullEssay]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_CUSTOM_TOPICS, JSON.stringify(customTopics));
    } catch {
      // ignore quota error
    }
  }, [customTopics]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_FULL_ESSAYS, JSON.stringify(fullEssaysStore));
    } catch {
      // ignore quota error
    }
  }, [fullEssaysStore]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_RESCULPT_OVERRIDES, JSON.stringify(resculptOverrides));
    } catch {
      // ignore quota error
    }
  }, [resculptOverrides]);

  const showNotice = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? '' : curr));
    }, 2800);
  };

  const stopAutoTour = useCallback((cancelCamera = true) => {
    isAutoTourRef.current = false;
    if (autoTourTimerRef.current !== null) {
      window.clearInterval(autoTourTimerRef.current);
      autoTourTimerRef.current = null;
    }
    setIsAutoTour(false);
    if (cancelCamera) {
      setCancelCameraTrigger((c) => c + 1);
    }
  }, []);

  const startAutoTour = useCallback(() => {
    if (autoTourTimerRef.current !== null) {
      window.clearInterval(autoTourTimerRef.current);
      autoTourTimerRef.current = null;
    }
    isAutoTourRef.current = true;
    setIsAutoTour(true);

    setActiveStepIndex((curr) => {
      const target = curr === null ? panelStepIndex : curr;
      setPanelStepIndex(target);
      setFocusTrigger((f) => f + 1);
      return target;
    });

    autoTourTimerRef.current = window.setInterval(() => {
      if (!isAutoTourRef.current) {
        if (autoTourTimerRef.current !== null) {
          window.clearInterval(autoTourTimerRef.current);
          autoTourTimerRef.current = null;
        }
        return;
      }
      setPanelStepIndex((prev) => {
        const count = Math.max(1, stepCountRef.current);
        const next = (prev + 1) % count;
        if (isAutoTourRef.current) {
          setActiveStepIndex(next);
          setFocusTrigger((f) => f + 1);
        }
        return next;
      });
    }, 4200);
  }, [panelStepIndex]);

  useEffect(() => {
    return () => {
      if (autoTourTimerRef.current !== null) {
        window.clearInterval(autoTourTimerRef.current);
        autoTourTimerRef.current = null;
      }
      isAutoTourRef.current = false;
    };
  }, []);

  // 20-minute Exam Timer countdown
  useEffect(() => {
    if (!examMode) return;
    const id = window.setInterval(() => {
      setTimerSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [examMode]);

  // Keyboard navigation when not typing
  useEffect(() => {
    const stepCount = activeTopic?.steps.length ?? 0;
    const onKeyDown = (e: KeyboardEvent) => {
      if (stepCount === 0) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || isWritingMode) return;
      if (e.key === 'ArrowRight') {
        stopAutoTour(false);
        const next = (panelStepIndex + 1) % stepCount;
        setPanelStepIndex(next);
        setActiveStepIndex(next);
        setFocusTrigger((f) => f + 1);
      } else if (e.key === 'ArrowLeft') {
        stopAutoTour(false);
        const prev = (panelStepIndex - 1 + stepCount) % stepCount;
        setPanelStepIndex(prev);
        setActiveStepIndex(prev);
        setFocusTrigger((f) => f + 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [panelStepIndex, activeTopic, isWritingMode, stopAutoTour]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleSelectTopic = (id: string) => {
    stopAutoTour(false);
    setActiveTopicId(id);
    setActiveStepIndex(null);
    setPanelStepIndex(0);
    setMapView('before');
    setMapLayout(undefined);
    setSourceImageOpen(false);
    setSourceImageZoom(1);
    setFocusTrigger((f) => f + 1);
  };

  const handleSelectStep = (idx: number) => {
    stopAutoTour(false);
    setPanelStepIndex(idx);
    setActiveStepIndex(idx);
    setFocusTrigger((f) => f + 1);
  };

  const handleOverview = () => {
    stopAutoTour(false);
    setActiveStepIndex(null);
    setFocusTrigger((f) => f + 1);
  };

  const handlePrev = () => {
    if (!activeTopic || activeTopic.steps.length === 0) return;
    stopAutoTour(false);
    const prev = (panelStepIndex - 1 + activeTopic.steps.length) % activeTopic.steps.length;
    handleSelectStep(prev);
  };

  const handleNext = () => {
    if (!activeTopic || activeTopic.steps.length === 0) return;
    stopAutoTour(false);
    const next = (panelStepIndex + 1) % activeTopic.steps.length;
    handleSelectStep(next);
  };

  const handleTogglePlay = () => {
    if (!activeTopic || activeTopic.steps.length === 0) return;
    if (isAutoTourRef.current) {
      stopAutoTour(true);
    } else {
      startAutoTour();
    }
  };

  const handleUserInteract = useCallback(() => {
    if (isAutoTourRef.current) {
      stopAutoTour(true);
    }
  }, [stopAutoTour]);

  const handleChangeFullEssay = (text: string) => {
    if (!activeTopic) return;
    setFullEssaysStore((prev) => ({
      ...prev,
      [activeTopic.id]: text,
    }));
  };

  const handleInsertVocabPhrase = (phrase: string) => {
    if (!activeTopic) return;
    setFullEssaysStore((prev) => ({
      ...prev,
      [activeTopic.id]: appendPhraseToDraft(prev[activeTopic.id] ?? '', phrase),
    }));
    showNotice(`Đã chèn "${phrase}" vào bài viết Task 1`);
  };

  const handleSwitchView = (next: 'practice' | 'guide' | 'vocab' | 'structures') => {
    if (next !== 'practice' && isAutoTourRef.current) {
      stopAutoTour(true);
    }
    if (next !== 'practice') {
      setIsWritingMode(false);
    }
    setActiveView(next);
  };

  const handleTopicCreated = (newTopic: TopicSpec) => {
    const clean = sanitizeTopic({ ...newTopic, isCustom: true });
    stopAutoTour(false);
    setCustomTopics((prev) => [...prev, clean]);
    setActiveTopicId(clean.id);
    setActiveStepIndex(null);
    setPanelStepIndex(0);
    setMapView('before');
    setMapLayout(undefined);
    setIsWritingMode(false);
    setActiveView('practice');
    setFocusTrigger((f) => f + 1);
    showNotice(`Đã dựng xong: ${clean.title}`);
  };

  const handleOpenTopicFromGuide = (topicId: string) => {
    const existing = allTopics.find((t) => t.id === topicId);
    if (existing) {
      handleSelectTopic(existing.id);
      handleSwitchView('practice');
      return;
    }
    if (topicId === BANANA_PRICES_TOPIC.id) {
      const clean = sanitizeTopic({ ...BANANA_PRICES_TOPIC, isCustom: true });
      setCustomTopics((prev) => (prev.some((t) => t.id === clean.id) ? prev : [...prev, clean]));
      handleSelectTopic(clean.id);
      handleSwitchView('practice');
      showNotice(`Đã thêm "${clean.title}" vào kho đề luyện viết.`);
    }
  };

  const handleDeleteCustomTopic = (id: string) => {
    const remaining = customTopics.filter((t) => t.id !== id);
    setCustomTopics(remaining);
    if (activeTopicId === id || activeTopic?.id === id) {
      if (remaining.length > 0) {
        handleSelectTopic(remaining[0].id);
      } else {
        stopAutoTour(true);
        setActiveTopicId('');
        setActiveStepIndex(null);
        setPanelStepIndex(0);
        setIsWritingMode(false);
        setSourceImageOpen(false);
      }
    }
    showNotice('Đã xóa đề khỏi kho cá nhân.');
  };

  const handleToggleChartTheme = () => {
    if (!activeTopic || !isChartMode(activeTopic.mode)) return;
    const next: ChartThemeMode = activeChartTheme === 'bw' ? 'color' : 'bw';
    setChartThemeByTopic((prev) => ({ ...prev, [activeTopic.id]: next }));
  };

  const handleExportJSON = () => {
    if (allTopics.length === 0) {
      showNotice('Kho đề đang trống — hãy tạo hoặc mở ít nhất 1 đề trước khi sao lưu.');
      return;
    }
    try {
      const backup = createBackupPayload(allTopics, fullEssaysStore);
      const payload = JSON.stringify(backup, null, 2);
      const blob = new Blob([payload], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'k-ielts-backup.json';
      a.click();
      URL.revokeObjectURL(url);
      showNotice(`Đã sao lưu ${backup.topics.length} đề vào k-ielts-backup.json`);
    } catch {
      showNotice('Không thể xuất tệp JSON.');
    }
  };

  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result ?? ''));
        const result = parseImportJsonPayload(parsed, allTopics);
        if (result.addedTopics.length > 0) {
          setCustomTopics((prev) => [...prev, ...result.addedTopics]);
        }
        if (Object.keys(result.mergedEssays).length > 0) {
          setFullEssaysStore((prev) => ({ ...result.mergedEssays, ...prev }));
        }
        if (result.firstSelectedId) {
          stopAutoTour(false);
          setActiveTopicId(result.firstSelectedId);
          setActiveStepIndex(null);
          setPanelStepIndex(0);
          setMapView('before');
          setMapLayout(undefined);
          setIsWritingMode(false);
          setActiveView('practice');
          setFocusTrigger((f) => f + 1);
        }
        if (result.addedTopics.length > 0 && result.skippedDuplicates > 0) {
          showNotice(
            `Đã nhập ${result.addedTopics.length} đề mới (bỏ qua ${result.skippedDuplicates} đề trùng lặp).`,
          );
        } else if (result.addedTopics.length > 0) {
          showNotice(`Đã khôi phục ${result.addedTopics.length} đề từ file JSON.`);
        } else {
          showNotice(`Tất cả ${result.skippedDuplicates} đề trong file đã có sẵn trong kho.`);
        }
      } catch (err) {
        showNotice(err instanceof Error ? err.message : 'Tệp JSON không hợp lệ.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleToggleFullscreen = async () => {
    const el = stageRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore if fullscreen is blocked by iframe
    }
  };

  const handleSnapshotCard = () => {
    if (!activeTopic) return;
    const canvas = sceneCanvasRef.current;
    const step = activeTopic.steps[panelStepIndex] ?? activeTopic.steps[0];
    if (!canvas || !step) {
      showNotice('Khung 3D chưa sẵn sàng để chụp thẻ học.');
      return;
    }
    try {
      downloadStudyFlashcard(canvas, activeTopic, step, panelStepIndex);
      showNotice(`Đã tải thẻ học PNG: Bước ${panelStepIndex + 1} · ${step.label}`);
    } catch {
      showNotice('Không thể xuất thẻ học lúc này.');
    }
  };

  const handleCancelResculpt = () => {
    resculptAbortRef.current?.abort();
    resculptAbortRef.current = null;
    resculptProgress.reset();
    setResculptLoading(false);
    setResculptStatusBanner(null);
  };

  const handleAutoResculpt = async (opts?: { preferBackupModel?: boolean; forceRestart?: boolean }) => {
    if (!activeTopic || (!opts?.forceRestart && resculptLoading) || isChartMode(activeTopic.mode)) return;
    const topicSnapshot = activeTopic;
    const hasImage = Boolean(topicSnapshot.sourceImage);

    resculptAbortRef.current?.abort();
    const controller = new AbortController();
    resculptAbortRef.current = controller;

    // Save current 3D snapshot before updating so user can always Undo
    setPrevious3DSnapshots((prev) => ({
      ...prev,
      [topicSnapshot.id]: topicSnapshot,
    }));

    setResculptLoading(true);
    setResculptStatusBanner({
      kind: 'loading',
      text: hasImage
        ? 'AI đang đối chiếu ảnh đề gốc & nặn lại mô hình 3D...'
        : 'AI đang tự kiểm định đề bài & nâng cấp mô hình 3D...',
    });

    try {
      const result = await resculptTopicWithAI({
        topic: topicSnapshot,
        signal: controller.signal,
        preferBackupModel: opts?.preferBackupModel,
      });
      if (controller.signal.aborted) return;
      await resculptProgress.complete(350);
      if (controller.signal.aborted) return;
      const merged = mergeResculptResult(topicSnapshot, result);
      const updated = sanitizeTopic({
        ...merged,
        isCustom: topicSnapshot.isCustom,
      });

      if (updated.isCustom) {
        setCustomTopics((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      } else {
        setResculptOverrides((prev) => ({ ...prev, [updated.id]: updated }));
      }

      setResculptStatusBanner({
        kind: 'success',
        text: 'Đã nặn lại 3D thành công (giữ nguyên 100% từ vựng & bài viết). Bấm Hoàn tác nếu muốn quay lại.',
      });
      showNotice('Đã tự động kiểm định & nặn lại mô hình 3D.');
      window.setTimeout(() => {
        setResculptStatusBanner((curr) => (curr?.kind === 'success' ? null : curr));
      }, 6000);
    } catch (err) {
      if (resculptAbortRef.current === controller) {
        // Revert snapshot slot if audit failed or was cancelled without modifying the topic
        setPrevious3DSnapshots((prev) => {
          const next = { ...prev };
          delete next[topicSnapshot.id];
          return next;
        });
      }
      if (isRequestCancelledError(err) || controller.signal.aborted) {
        if (resculptAbortRef.current === controller) {
          setResculptStatusBanner(null);
        }
        return;
      }
      const msg = err instanceof Error ? err.message : 'Không thể tự động nặn lại mô hình 3D.';
      setResculptStatusBanner({
        kind: 'error',
        text: msg,
        needsKeyAction: isApiKeyActionableError(err),
      });
    } finally {
      if (resculptAbortRef.current === controller) {
        resculptAbortRef.current = null;
        setResculptLoading(false);
      }
    }
  };

  const handleRetryResculptFresh = () => {
    resculptAbortRef.current?.abort();
    resculptAbortRef.current = null;
    resculptProgress.reset();
    advanceActiveKeyIndex();
    void handleAutoResculpt({ preferBackupModel: true, forceRestart: true });
  };

  const handleUndoResculpt = () => {
    if (!activeTopic) return;
    const prevSnap = previous3DSnapshots[activeTopic.id];
    if (!prevSnap) return;
    const restored = sanitizeTopic({ ...prevSnap, isCustom: activeTopic.isCustom });
    if (restored.isCustom) {
      setCustomTopics((prev) => prev.map((t) => (t.id === restored.id ? restored : t)));
    } else {
      setResculptOverrides((prev) => ({ ...prev, [restored.id]: restored }));
    }
    setPrevious3DSnapshots((prev) => {
      const next = { ...prev };
      delete next[activeTopic.id];
      return next;
    });
    setResculptStatusBanner(null);
    showNotice('Đã hoàn tác về mô hình 3D trước đó.');
  };

  const hideQuickVocab = isWritingMode && strictExamMode;

  const stageSection = (compactForWriting: boolean) => {
    if (!activeTopic) return null;
    const isChart = isChartMode(activeTopic.mode);
    return (
    <section
      ref={stageRef}
      aria-label="Khung mô hình 3D tương tác"
      className={`${
        compactForWriting
          ? 'flex-1 min-h-[460px]'
          : 'lg:col-span-8 min-h-[500px] lg:min-h-[680px]'
      } bg-[#ece7de] rounded-xl border border-[#dcd4c7] shadow-xs flex flex-col overflow-hidden relative`}
    >
      {/* Studio Stage Header + 3D Utility Controls */}
      <div className="px-3 sm:px-4 py-2 bg-white border-b border-[#e2ddd5] flex flex-wrap items-center justify-between gap-2 text-xs text-stone-600 z-20">
        {isChart ? (
          <span className="truncate">
            Bấm điểm số, cột, miếng tròn hoặc ô bảng để soi từ vựng &amp; cấu trúc
          </span>
        ) : (
          <span className="font-semibold text-[#9e2212] whitespace-nowrap">
            {getModeLabel(activeTopic.mode)}
          </span>
        )}
        <div className="flex flex-wrap items-center gap-1.5">
          {!isChart ? (
            <>
              {activeTopic.sourceImage && (
                <button
                  type="button"
                  onClick={() => setSourceImageOpen((v) => !v)}
                  aria-pressed={sourceImageOpen}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11.5px] font-semibold transition-colors whitespace-nowrap ${
                    sourceImageOpen
                      ? 'bg-[#fdf1ed] border-[#efd2c9] text-[#9e2212]'
                      : 'bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Ảnh đề gốc</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowLabels((v) => !v)}
                aria-pressed={showLabels}
                title="Ẩn / hiện toàn bộ nhãn số và ghi chú 3D"
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11.5px] transition-colors whitespace-nowrap ${
                  showLabels
                    ? 'bg-[#fdf1ed] border-[#efd2c9] text-[#9e2212] font-bold'
                    : 'bg-stone-100 border-stone-300 text-stone-400 font-medium hover:bg-stone-200/70'
                }`}
              >
                <span className="relative inline-flex items-center justify-center w-3.5 h-3.5">
                  <Tag className="w-3.5 h-3.5" />
                  {!showLabels && (
                    <span
                      aria-hidden="true"
                      className="absolute w-4 h-[1.75px] bg-stone-500 rotate-45 rounded-full"
                    />
                  )}
                </span>
                <span className={showLabels ? '' : 'line-through decoration-stone-400'}>Nhãn</span>
              </button>
              {activeTopic.mode !== 'map' && (
                <button
                  type="button"
                  onClick={() => setShowInputs((v) => !v)}
                  aria-pressed={showInputs}
                  title="Hiện / ẩn chi tiết nguyên liệu đầu vào & điều kiện trên mọi bước"
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11.5px] font-semibold transition-colors whitespace-nowrap ${
                    showInputs
                      ? 'bg-sky-50 border-sky-300 text-sky-900'
                      : 'bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  <FlaskConical className="w-3.5 h-3.5" />
                  <span>Đầu vào</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setMotionEnabled((v) => !v)}
                aria-pressed={motionEnabled}
                title="Bật / đóng băng mọi hiệu ứng chuyển động 3D"
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11.5px] font-semibold transition-colors whitespace-nowrap ${
                  motionEnabled
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-stone-100 border-stone-300 text-stone-700 hover:bg-stone-200'
                }`}
              >
                <Activity className="w-3.5 h-3.5" />
                <span>{motionEnabled ? 'Động' : 'Đứng'}</span>
              </button>
              <button
                type="button"
                onClick={() => setXrayMode((v) => !v)}
                aria-pressed={xrayMode}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11.5px] font-semibold transition-colors whitespace-nowrap ${
                  xrayMode
                    ? 'bg-[#1e1b18] border-[#1e1b18] text-white'
                    : 'bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>X-Quang</span>
              </button>
              {!compactForWriting && (
                <button
                  type="button"
                  disabled={resculptLoading}
                  onClick={() => void handleAutoResculpt()}
                  title={
                    activeTopic.sourceImage
                      ? 'AI tự xem ảnh đề gốc để phát hiện lỗi và nặn lại mô hình 3D ngay lập tức'
                      : 'AI tự đối chiếu đề bài và các bước để tối ưu mô hình 3D ngay lập tức'
                  }
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11.5px] font-semibold transition-colors whitespace-nowrap ${
                    resculptLoading
                      ? 'bg-[#fff7ed] border-[#efd2c9] text-[#b83b1a] cursor-wait'
                      : 'bg-stone-50 border-stone-200 hover:bg-stone-100 text-stone-700 cursor-pointer'
                  }`}
                >
                  {resculptLoading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Đang soi ảnh &amp; nặn lại...</span>
                    </>
                  ) : (
                    <>
                      <Wand2 className="w-3.5 h-3.5" />
                      <span>Nặn lại 3D</span>
                    </>
                  )}
                </button>
              )}
              {!compactForWriting && previous3DSnapshots[activeTopic.id] && !resculptLoading && (
                <button
                  type="button"
                  onClick={handleUndoResculpt}
                  title="Hoàn tác về bản mô hình 3D trước khi nặn lại"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-amber-300 bg-amber-50 hover:bg-amber-100 text-[11.5px] font-semibold text-amber-900 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span>Hoàn tác</span>
                </button>
              )}
              {!compactForWriting && (
                <button
                  type="button"
                  onClick={handleSnapshotCard}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-stone-200 bg-stone-50 hover:bg-stone-100 text-[11.5px] font-semibold text-stone-700 transition-colors whitespace-nowrap"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Chụp thẻ học</span>
                </button>
              )}
            </>
          ) : (
            <>
              <span className="font-semibold text-[#9e2212] pl-1">{getModeLabel(activeTopic.mode)}</span>
              <button
                type="button"
                data-testid="chart-theme-toggle"
                onClick={handleToggleChartTheme}
                aria-pressed={activeChartTheme === 'bw'}
                title="Chuyển đổi giao diện biểu đồ Màu ↔ Trắng đen (Đề thi IELTS)"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11.5px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  activeChartTheme === 'bw'
                    ? 'bg-[#111827] border-[#111827] text-white'
                    : 'bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100'
                }`}
              >
                {activeChartTheme === 'bw' ? (
                  <>
                    <FileText className="w-3.5 h-3.5" />
                    <span>Trắng đen (Đề thi)</span>
                  </>
                ) : (
                  <>
                    <Eye className="w-3.5 h-3.5" />
                    <span>Chế độ: Màu</span>
                  </>
                )}
              </button>
            </>
          )}
          {!hideQuickVocab && (
            <button
              type="button"
              onClick={() => setVocabDrawerOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#efd2c9] bg-[#fff7ed] hover:bg-[#ffedd5] text-[11.5px] font-bold text-[#9e2212] transition-colors whitespace-nowrap"
            >
              <BookMarked className="w-3.5 h-3.5" />
              <span>Tra từ nhanh</span>
            </button>
          )}
        </div>
      </div>

      {/* Floating Map Controls (100% English: Before / After / Compare All + Row/Col + Diff + Floor/Floating) */}
      {activeTopic.mode === 'map' && (
        <div
          role="group"
          aria-label="Map view and label mode controls"
          className="absolute top-14 left-1/2 -translate-x-1/2 z-30 bg-white border border-stone-300 shadow-md rounded-lg p-1 flex flex-nowrap items-center justify-center gap-1 whitespace-nowrap max-w-[98%] overflow-x-auto"
        >
          {(
            [
              { id: 'before', label: formatMapStageLabel('before', activeTopic.mapYears?.[0]) },
              { id: 'after', label: formatMapStageLabel('after', activeTopic.mapYears?.[1]) },
              { id: 'diff', label: 'Compare All' },
            ] as Array<{ id: MapViewMode; label: string }>
          ).map((item) => {
            const active = mapView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setMapView(item.id);
                  if (item.id === 'diff') {
                    setActiveStepIndex(null);
                  } else {
                    const current = activeTopic.steps[panelStepIndex];
                    if (current && !isStepVisibleInMapView(current, activeTopic.mode, item.id)) {
                      const firstVisible = activeTopic.steps.findIndex((s) =>
                        isStepVisibleInMapView(s, activeTopic.mode, item.id),
                      );
                      if (firstVisible >= 0) {
                        setPanelStepIndex(firstVisible);
                      }
                    }
                    setActiveStepIndex(null);
                  }
                  setFocusTrigger((f) => f + 1);
                }}
                className={`px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  active ? 'bg-[#b83b1a] text-white' : 'text-stone-700 hover:bg-stone-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}

          {mapView === 'diff' && (() => {
            const effectiveLayout = resolveEffectiveMapLayout(activeTopic, mapLayout);
            return (
              <>
                <span aria-hidden="true" className="w-px h-5 bg-stone-200 mx-0.5" />
                <button
                  type="button"
                  onClick={() => {
                    setMapLayout(effectiveLayout === 'vertical' ? 'horizontal' : 'vertical');
                    setFocusTrigger((f) => f + 1);
                  }}
                  title="Đổi bố cục so sánh Row / Col"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold text-stone-700 hover:bg-stone-100 border border-stone-200 whitespace-nowrap"
                >
                  {effectiveLayout === 'vertical' ? (
                    <Rows2 className="w-3.5 h-3.5 text-[#b83b1a]" />
                  ) : (
                    <Columns2 className="w-3.5 h-3.5 text-[#b83b1a]" />
                  )}
                  <span>{effectiveLayout === 'vertical' ? 'Col' : 'Row'}</span>
                </button>
              </>
            );
          })()}

          <span aria-hidden="true" className="w-px h-5 bg-stone-200 mx-0.5" />
          <button
            type="button"
            onClick={() => setShowMapDiff((v) => !v)}
            aria-pressed={showMapDiff}
            title="Bật / tắt khung màu đánh dấu khác biệt trên bản đồ"
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
              showMapDiff
                ? 'bg-emerald-50 border border-emerald-300 text-emerald-900'
                : 'text-stone-600 hover:bg-stone-100 border border-stone-200'
            }`}
          >
            <Highlighter className="w-3.5 h-3.5" />
            <span>Diff</span>
          </button>

          <span aria-hidden="true" className="w-px h-5 bg-stone-200 mx-0.5" />
          <div
            role="group"
            aria-label="Kiểu hiển thị nhãn bản đồ"
            className="inline-flex items-center rounded-md bg-stone-100 p-0.5 border border-stone-200"
          >
            {(['floor', 'floating'] as MapLabelStyle[]).map((styleOption) => {
              const active = mapLabelStyle === styleOption;
              return (
                <button
                  key={styleOption}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setMapLabelStyle(styleOption)}
                  title={
                    styleOption === 'floor'
                      ? 'Chữ in trực tiếp lên mặt sàn/mái 3D'
                      : 'Nhãn bay lơ lửng 1 lớp gọn nhẹ'
                  }
                  className={`px-2 py-1 rounded text-[11px] font-bold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-slate-800 text-white shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {styleOption === 'floor' ? 'Floor' : 'Floating'}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 3D Canvas OR Interactive Chart Visualizer */}
      {isChart ? (
        <ChartVisualizer
          topic={activeTopic}
          activeStepIndex={activeStepIndex}
          chartTheme={activeChartTheme}
          onSelectStep={handleSelectStep}
        />
      ) : (
        <UniversalScene3D
          topic={activeTopic}
          activeStepIndex={activeStepIndex}
          mapView={mapView}
          mapLabelStyle={mapLabelStyle}
          mapLayout={mapLayout}
          showMapDiff={showMapDiff}
          isPlaying={isAutoTour}
          focusTrigger={focusTrigger}
          xrayMode={xrayMode}
          showLabels={showLabels}
          showInputs={showInputs}
          motionEnabled={motionEnabled}
          cancelCameraTrigger={cancelCameraTrigger}
          onUserInteract={handleUserInteract}
          onCanvasReady={(canvas) => {
            sceneCanvasRef.current = canvas;
          }}
          onSelectStep={handleSelectStep}
        />
      )}

      {/* Floating compact LadybugLoadingBar at top center of 3D stage during Nặn lại 3D */}
      {resculptLoading && !isChartMode(activeTopic.mode) && (
        <div className="pointer-events-auto absolute top-[92px] left-1/2 -translate-x-1/2 z-40 w-[min(92%,460px)]">
          <LadybugLoadingBar
            percent={resculptProgress.percent}
            stageLabel={resculptProgress.label}
            elapsedSec={resculptProgress.elapsedSec}
            softTimeoutOpen={resculptProgress.softTimeoutPromptVisible}
            onContinueWaiting={resculptProgress.acknowledgeSoftTimeout}
            onRetryFresh={handleRetryResculptFresh}
            onStopAll={handleCancelResculpt}
            onCancel={handleCancelResculpt}
            cancelLabel="Hủy nặn lại 3D"
            compact
            showHint={false}
            testId="resculpt-ladybug-loader"
          />
        </div>
      )}

      {/* Non-blocking corner banner for 1-click Auto Visual Audit result (success / error) */}
      {resculptStatusBanner && resculptStatusBanner.kind !== 'loading' && !isChartMode(activeTopic.mode) && (
        <div
          role="status"
          aria-live="polite"
          className={`absolute bottom-16 left-3 z-40 max-w-[360px] sm:max-w-[460px] flex items-center gap-2 px-3 py-2 rounded-lg border shadow-md text-xs font-semibold transition-opacity ${
            resculptStatusBanner.kind === 'success'
              ? 'bg-emerald-50/95 border-emerald-300 text-emerald-900'
              : 'bg-red-50/95 border-red-300 text-red-900'
          }`}
        >
          <span className="leading-snug flex-1">{resculptStatusBanner.text}</span>
          {resculptStatusBanner.kind === 'error' && (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => void handleAutoResculpt()}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-red-300 bg-white hover:bg-red-100 text-red-900 text-[11px] font-bold shrink-0 whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Thử lại ngay</span>
              </button>
              {resculptStatusBanner.needsKeyAction && (
                <button
                  type="button"
                  onClick={() => setApiKeyModalOpen(true)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[#b83b1a] bg-[#b83b1a] hover:bg-[#9b3014] text-white text-[11px] font-bold shrink-0 whitespace-nowrap"
                >
                  <KeyRound className="w-3 h-3" />
                  <span>Đổi / Thêm API Key</span>
                </button>
              )}
            </div>
          )}
          <button
            type="button"
            aria-label="Đóng thông báo"
            onClick={() => setResculptStatusBanner(null)}
            className="p-0.5 rounded hover:bg-black/5 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Floating Zoomable Source Image Overlay */}
      {sourceImageOpen && activeTopic.sourceImage && !isChartMode(activeTopic.mode) && (
        <div className="absolute top-14 right-3 z-40 w-[290px] sm:w-[340px] bg-white border border-stone-300 rounded-xl shadow-lg overflow-hidden">
          <div className="px-3 py-2 border-b border-stone-200 flex items-center justify-between gap-2 bg-[#faf8f4]">
            <span className="text-xs font-bold text-stone-800">Ảnh đề gốc</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Thu nhỏ ảnh đề"
                onClick={() => setSourceImageZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))}
                className="p-1 rounded hover:bg-stone-200 text-stone-700"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] font-mono tabular-nums text-stone-600 w-10 text-center">
                {Math.round(sourceImageZoom * 100)}%
              </span>
              <button
                type="button"
                aria-label="Phóng to ảnh đề"
                onClick={() => setSourceImageZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
                className="p-1 rounded hover:bg-stone-200 text-stone-700"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Đóng ảnh đề gốc"
                onClick={() => setSourceImageOpen(false)}
                className="p-1 rounded hover:bg-stone-200 text-stone-600 ml-1"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <div className="max-h-[260px] overflow-auto bg-white p-2">
            <img
              src={activeTopic.sourceImage}
              alt="Ảnh đề bài gốc"
              style={{ width: `${sourceImageZoom * 100}%`, maxWidth: 'none' }}
              className="rounded border border-stone-100 block"
            />
          </div>
        </div>
      )}

      {/* Bottom Playback Control Dock */}
      <div className="px-3 sm:px-4 py-2.5 bg-white border-t border-[#e2ddd5] flex flex-wrap items-center justify-between gap-2 z-20">
        <div className="flex items-center gap-1.5 sm:gap-2 flex-nowrap">
          <button
            type="button"
            onClick={handleOverview}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg border border-stone-200 hover:bg-stone-100 text-xs sm:text-sm font-semibold text-stone-700 transition-colors whitespace-nowrap shrink-0"
          >
            <Globe className="w-4 h-4" />
            <span>Toàn cảnh</span>
          </button>
          <button
            type="button"
            onClick={handlePrev}
            aria-label="Bước trước"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 sm:py-2 rounded-lg border border-stone-200 hover:bg-stone-100 text-xs sm:text-sm font-semibold text-stone-700 transition-colors whitespace-nowrap shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
            {!compactForWriting && <span className="hidden sm:inline">Trước</span>}
          </button>
          <button
            type="button"
            onClick={handleTogglePlay}
            aria-pressed={isAutoTour}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 sm:py-2 rounded-lg bg-[#b83b1a] hover:bg-[#9b3014] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            {isAutoTour ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{isAutoTour ? 'Tạm dừng' : 'Mô phỏng'}</span>
          </button>
          <button
            type="button"
            onClick={handleNext}
            aria-label="Bước sau"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 sm:py-2 rounded-lg border border-stone-200 hover:bg-stone-100 text-xs sm:text-sm font-semibold text-stone-700 transition-colors whitespace-nowrap shrink-0"
          >
            {!compactForWriting && <span className="hidden sm:inline">Sau</span>}
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleToggleFullscreen}
            aria-label={isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg border border-stone-200 hover:bg-stone-100 text-xs sm:text-sm font-semibold text-stone-700 transition-colors whitespace-nowrap shrink-0"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            {!compactForWriting && (
              <span className="hidden md:inline">{isFullscreen ? 'Thu gọn' : 'Toàn màn hình'}</span>
            )}
          </button>
          {!compactForWriting && (
            <button
              type="button"
              data-testid="start-writing-btn"
              onClick={() => {
                stopAutoTour(false);
                setIsWritingMode(true);
              }}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1e1b18] hover:bg-stone-800 text-white text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0"
            >
              <PenLine className="w-4 h-4" />
              <span>
                {activeEssayWords > 0
                  ? `Tiếp tục viết (${activeEssayWords} từ)`
                  : 'Bắt đầu viết'}
              </span>
            </button>
          )}
        </div>
      </div>
    </section>
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#f4f2ee] text-[#1e1b18]">
      {/* TOP BAR CONTRACT: 1-line brand — concise nav actions — 1 primary CTA */}
      <header className="bg-[#b83b1a] text-white border-b border-[#982e12]">
        <div className="max-w-[1520px] mx-auto px-4 sm:px-6 min-h-14 py-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 sm:gap-5 min-w-0">
            <a
              href="#top"
              onClick={(e) => {
                e.preventDefault();
                handleSwitchView('practice');
                handleOverview();
              }}
              className="text-base sm:text-lg font-extrabold tracking-tight text-white whitespace-nowrap shrink-0"
            >
              K'ielts
            </a>

            {/* Primary Workspace Tabs (Desktop & iPad) */}
            <nav aria-label="Chuyển khu vực học" className="hidden md:flex items-center gap-1 bg-[#982e12]/70 p-1 rounded-lg">
              {(
                [
                  { id: 'practice', label: 'Luyện 3D', icon: Box },
                  { id: 'guide', label: 'Cẩm nang Task 1', icon: BookOpen },
                  { id: 'vocab', label: 'Kho Từ Vựng', icon: BookMarked },
                  { id: 'structures', label: 'Cấu trúc Task 1', icon: Puzzle },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const active = activeView === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => handleSwitchView(id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white text-[#9e2212] shadow-xs'
                        : 'text-orange-100 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>

            <button
              type="button"
              data-testid="header-api-key-btn"
              onClick={() => setApiKeyModalOpen(true)}
              title="Cấu hình Gemini API Key cá nhân (hỗ trợ nhiều key tự xoay vòng khi hết quota)"
              className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#982e12]/85 hover:bg-[#82250e] border border-white/20 text-xs font-bold text-orange-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5 text-amber-200" />
              <span>API Key</span>
              {userApiKeyCount > 0 && (
                <span
                  data-testid="header-api-key-count"
                  className="px-1.5 py-0.2 rounded-full bg-emerald-400/25 border border-emerald-200/50 text-[10px] font-mono text-emerald-100 leading-tight"
                >
                  {userApiKeyCount}
                </span>
              )}
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden md:flex items-center gap-3 mr-1 text-xs font-medium text-orange-100">
              <button
                type="button"
                data-testid="export-json-btn"
                onClick={handleExportJSON}
                title="Sao lưu toàn bộ kho đề & bài viết thành 1 file JSON"
                className="inline-flex items-center gap-1.5 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Lưu JSON</span>
              </button>
              <button
                type="button"
                data-testid="import-json-btn"
                onClick={() => importInputRef.current?.click()}
                title="Mở & khôi phục đề bài hoặc bản sao lưu JSON"
                className="inline-flex items-center gap-1.5 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Mở JSON</span>
              </button>
            </div>
            <input
              ref={importInputRef}
              type="file"
              accept=".json"
              className="sr-only"
              onChange={handleImportJSON}
            />
            <button
              type="button"
              onClick={() => {
                if (!examMode && timerSeconds === 0) setTimerSeconds(20 * 60);
                setExamMode((v) => !v);
              }}
              aria-pressed={examMode}
              title="Bật chế độ thi thử 20 phút (tự ẩn câu mẫu)"
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                examMode
                  ? timerSeconds <= 300
                    ? 'bg-amber-300 text-stone-900'
                    : 'bg-stone-900 text-white'
                  : 'bg-[#982e12] hover:bg-[#82250e] text-white'
              }`}
            >
              <Timer className="w-4 h-4" />
              <span className="font-mono tabular-nums">
                {examMode ? formatExamTimer(timerSeconds) : 'Thi 20p'}
              </span>
            </button>
            {examMode && (
              <button
                type="button"
                onClick={() => setTimerSeconds(20 * 60)}
                aria-label="Đặt lại đồng hồ 20 phút"
                title="Đặt lại 20:00"
                className="p-2 rounded-lg bg-[#982e12] hover:bg-[#82250e] text-white transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setCreatorOpen((v) => !v)}
              aria-expanded={creatorOpen}
              className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-lg bg-[#fff4d6] hover:bg-[#ffe9ad] text-stone-900 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Nhập đề + ảnh</span>
              <span className="sm:hidden">Tạo đề</span>
            </button>
          </div>
        </div>

        {/* Mobile / narrow tablet secondary tab row */}
        <nav
          aria-label="Chuyển khu vực học trên di động"
          className="md:hidden px-3 pb-2 flex items-center gap-1.5 overflow-x-auto"
        >
          {(
            [
              { id: 'practice', label: 'Luyện 3D', icon: Box },
              { id: 'guide', label: 'Cẩm nang Task 1', icon: BookOpen },
              { id: 'vocab', label: 'Kho Từ Vựng', icon: BookMarked },
              { id: 'structures', label: 'Cấu trúc Task 1', icon: Puzzle },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = activeView === id;
            return (
              <button
                key={id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => handleSwitchView(id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold whitespace-nowrap shrink-0 ${
                  active ? 'bg-white text-[#9e2212]' : 'bg-[#982e12]/80 text-orange-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
          <button
            type="button"
            data-testid="mobile-api-key-btn"
            onClick={() => setApiKeyModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold bg-[#982e12]/90 border border-white/20 text-amber-100 whitespace-nowrap shrink-0"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>API Key{userApiKeyCount > 0 ? ` (${userApiKeyCount})` : ''}</span>
          </button>
        </nav>
      </header>

      {/* COLLAPSIBLE AI CREATOR DRAWER */}
      <CreatorPanel
        open={creatorOpen}
        categoryHint={creatorCategoryHint}
        onClose={() => {
          setCreatorOpen(false);
          setCreatorCategoryHint('');
        }}
        onTopicCreated={handleTopicCreated}
        onOpenApiKeyModal={() => setApiKeyModalOpen(true)}
      />

      {/* CATEGORY DROPDOWN MENU BAR (visible only in Practice Study mode) */}
      {activeView === 'practice' && !isWritingMode && (
        <CategoryMenuBar
          topics={allTopics}
          activeTopic={activeTopic}
          onSelectTopic={handleSelectTopic}
          onDeleteCustomTopic={handleDeleteCustomTopic}
          onOpenCreatorForCategory={(label) => {
            setCreatorCategoryHint(label);
            setCreatorOpen(true);
          }}
        />
      )}

      {/* TOAST NOTICE */}
      {toast && (
        <div
          role="status"
          className="max-w-[1520px] w-full mx-auto px-4 sm:px-6 pt-3"
        >
          <div className="inline-block text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
            {toast}
          </div>
        </div>
      )}

      {/* VIEW 1: INTERACTIVE HANDBOOK GUIDE */}
      {activeView === 'guide' && (
        <Task1GuideView
          onNotify={showNotice}
          onOpenTopic={handleOpenTopicFromGuide}
        />
      )}

      {/* VIEW 2: FULL VOCABULARY & CHUNKS BANK */}
      {activeView === 'vocab' && <VocabBankView mode="full" onNotify={showNotice} />}

      {/* VIEW 2B: FULL SENTENCE STRUCTURES BANK */}
      {activeView === 'structures' && <StructuresView mode="full" onNotify={showNotice} />}

      {/* VIEW 3: EMPTY WORKSPACE OR MAIN 3D / CHART PRACTICE WORKSPACE OR CD-IELTS SPLIT-SCREEN WRITING */}
      {activeView === 'practice' && !activeTopic && (
        <EmptyWorkspace
          onTopicCreated={handleTopicCreated}
          onTriggerImportJson={() => importInputRef.current?.click()}
          onOpenGuide={() => handleSwitchView('guide')}
          onOpenApiKeyModal={() => setApiKeyModalOpen(true)}
        />
      )}

      {activeView === 'practice' && activeTopic && !isWritingMode && (
        <main
          id="top"
          className="flex-1 max-w-[1520px] w-full mx-auto p-3 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch"
        >
          {stageSection(false)}

          {/* RIGHT: STUDY & REFERENCE PANEL */}
          <StudyPanel
            topic={activeTopic}
            currentStepIndex={panelStepIndex}
            examMode={examMode}
            onSelectStep={handleSelectStep}
          />
        </main>
      )}

      {activeView === 'practice' && activeTopic && isWritingMode && (
        <WritingWorkspace
          topic={activeTopic}
          essay={activeFullEssay}
          currentStepIndex={panelStepIndex}
          strictExamMode={strictExamMode}
          onChangeEssay={handleChangeFullEssay}
          onToggleStrictExamMode={() => setStrictExamMode((v) => !v)}
          onSelectStep={handleSelectStep}
          onExit={() => setIsWritingMode(false)}
          onNotify={showNotice}
          onOpenApiKeyModal={() => setApiKeyModalOpen(true)}
          stageSlot={stageSection(true)}
        />
      )}

      {/* QUICK VOCABULARY SLIDE-OVER DRAWER */}
      <VocabDrawer
        open={vocabDrawerOpen && !hideQuickVocab}
        stepLabel={
          activeTopic
            ? `${panelStepIndex + 1}. ${activeTopic.steps[panelStepIndex]?.label ?? ''}`
            : 'Kho từ vựng Task 1'
        }
        onClose={() => setVocabDrawerOpen(false)}
        onInsertPhrase={handleInsertVocabPhrase}
        onNotify={showNotice}
      />

      {/* GEMINI API KEY CONFIGURATION DIALOG */}
      <ApiKeyModal
        open={apiKeyModalOpen}
        onClose={() => setApiKeyModalOpen(false)}
        onKeysUpdated={(count) => setUserApiKeyCount(count)}
        onNotify={showNotice}
      />
    </div>
  );
}
