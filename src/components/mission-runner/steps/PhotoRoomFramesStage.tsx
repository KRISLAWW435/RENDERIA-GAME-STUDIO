import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Brush,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Eye,
  ImagePlus,
  Loader2,
  Move,
  Pause,
  Play,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import type { SpriteNormalizationMeta } from '../../../types/project';
import {
  JPG_REJECT_ERROR,
  PHOTOROOM_GUIDE_STEPS,
  PHOTOROOM_QUALITY_CHECKLIST,
  PHOTOROOM_URL,
  buildOriginalFramesZipFromSlots,
  extractPngFilesFromZip,
  formatFrameExportFileName,
  inspectUploadedFramePng,
  matchUploadedFilesToFrameSlots,
} from '../../../utils/photoroomFramePipeline';
import { soundFx } from '../../../utils/soundFx';
import { rgbaFrameToPngFile, type RgbaFrame } from '../../../utils/videoSpriteProcessor';
import type { EditableFrameSlot } from '../../../utils/videoTrimSession';
import { triggerBlobDownload } from '../../../storage/zipExport';
import { CharacterScaleControl } from '../../common/CharacterScaleControl';
import { NormalizedSpritePreview } from './NormalizedSpritePreview';

export interface PhotoRoomSlotPreview {
  slotIndex: number;
  exportFileName: string;
  originalDataUrl: string;
  processedDataUrl: string | null;
  processedFileName?: string;
  transparentCheckPassed: boolean;
  transparentCheckWarning?: string;
  errorMessage?: string;
  dy: number;
}

export interface PendingManualMappingItem {
  id: string;
  file: File;
  frame: RgbaFrame;
  previewDataUrl: string;
  reason: string;
  warningMessage?: string;
  assignedSlotIndex: number | null;
}

interface PhotoRoomFramesStageProps {
  motion: 'run' | 'jump';
  slots: EditableFrameSlot[];
  manualOffsets: Array<{ dx: number; dy: number }>;
  globalVerticalOffset: number;
  previewFps: number;
  undoCount: number;
  checklistIds: string[];
  isSaving: boolean;
  editingFromFinalCheck: boolean;
  onChangeChecklistIds: (nextIds: string[]) => void;
  onUploadProcessedForSlot: (
    slotIndex: number,
    payload: {
      file: File;
      frame: RgbaFrame;
      warningMessage?: string;
    },
  ) => Promise<void>;
  onUploadProcessedBatch: (
    assignments: Array<{
      slotIndex: number;
      file: File;
      frame: RgbaFrame;
      warningMessage?: string;
    }>,
  ) => Promise<void>;
  onDeleteSlot: (slotIndex: number) => Promise<void> | void;
  onUndoDelete: () => Promise<void> | void;
  onNudgeSlot: (slotIndex: number, dyDelta: number) => void;
  onStepGlobalVerticalOffset: (delta: number) => void;
  onOpenOptionalMaskEditor?: (slotIndex: number) => void;
  onChangeFps: (fps: number) => void;
  onBackToTrim: () => void;
  onConfirmAndContinue: () => Promise<void> | void;
  characterScale?: number;
  onChangeCharacterScale?: (nextScale: number) => void;
  frameMetas?: Array<SpriteNormalizationMeta | undefined>;
  normalizedRunPreviewUrls?: string[];
  virtualSize?: number;
  onOpenFrameAlignment?: (slotIndex: number) => void;
}

function previewBgClass(mode: 'checker' | 'dark' | 'light'): string {
  if (mode === 'dark') return 'bg-[#1B2A30]';
  if (mode === 'light') return 'bg-[#FFFFFF]';
  return 'bg-[linear-gradient(45deg,#EAF0EF_25%,transparent_25%),linear-gradient(-45deg,#EAF0EF_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#EAF0EF_75%),linear-gradient(-45deg,transparent_75%,#EAF0EF_75%)] bg-[length:16px_16px] bg-[position:0_0,0_8px,8px_-8px,-8px_0px] bg-white';
}

export function PhotoRoomFramesStage({
  motion,
  slots,
  manualOffsets,
  globalVerticalOffset,
  previewFps,
  undoCount,
  checklistIds,
  isSaving,
  editingFromFinalCheck,
  onChangeChecklistIds,
  onUploadProcessedForSlot,
  onUploadProcessedBatch,
  onDeleteSlot,
  onUndoDelete,
  onNudgeSlot,
  onStepGlobalVerticalOffset,
  onOpenOptionalMaskEditor,
  onChangeFps,
  onBackToTrim,
  onConfirmAndContinue,
  characterScale = 1,
  onChangeCharacterScale,
  frameMetas = [],
  normalizedRunPreviewUrls = [],
  virtualSize = 128,
  onOpenFrameAlignment,
}: PhotoRoomFramesStageProps) {
  const [slotErrors, setSlotErrors] = useState<Record<number, string>>({});
  const [batchFeedback, setBatchFeedback] = useState<{
    kind: 'info' | 'warning' | 'error';
    messages: string[];
  } | null>(null);
  const [bgMode, setBgMode] = useState<'checker' | 'dark' | 'light'>('checker');
  const [isBusyUpload, setIsBusyUpload] = useState(false);
  const [isBuildingZip, setIsBuildingZip] = useState(false);
  const [pendingManualMappings, setPendingManualMappings] = useState<PendingManualMappingItem[]>([]);
  const [modalMappingError, setModalMappingError] = useState<string | null>(null);
  const [previewPlaying, setPreviewPlaying] = useState(true);
  const [previewIdx, setPreviewIdx] = useState(0);
  const [showGroundLine, setShowGroundLine] = useState(true);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [activeSlotTarget, setActiveSlotTarget] = useState<number | null>(null);

  const singlePngInputRef = useRef<HTMLInputElement>(null);
  const multiPngInputRef = useRef<HTMLInputElement>(null);
  const zipInputRef = useRef<HTMLInputElement>(null);

  const encodedFrameUrlCacheRef = useRef<WeakMap<Uint8ClampedArray, string>>(new WeakMap());
  const [slotThumbUrls, setSlotThumbUrls] = useState<
    Array<{
      slotIndex: number;
      exportFileName: string;
      originalDataUrl: string;
      processedDataUrl: string | null;
      processedFileName?: string;
      transparentCheckPassed: boolean;
      transparentCheckWarning?: string;
    }>
  >([]);

  // Build crisp thumbnails once per RGBA frame buffer (decoupled from offset nudges for 0ms responsiveness)
  useEffect(() => {
    let active = true;
    const renderThumbs = async () => {
      const next: typeof slotThumbUrls = [];
      for (let i = 0; i < slots.length; i++) {
        const slot = slots[i];
        if (!slot || slot.deleted || !slot.frame) continue;
        const exportFileName = formatFrameExportFileName(motion, i);
        let originalDataUrl = encodedFrameUrlCacheRef.current.get(slot.frame.rgba);
        if (!originalDataUrl) {
          const origPng = await rgbaFrameToPngFile(
            slot.frame.rgba,
            slot.frame.width,
            slot.frame.height,
            exportFileName,
          );
          originalDataUrl = origPng.dataUrl;
          encodedFrameUrlCacheRef.current.set(slot.frame.rgba, originalDataUrl);
        }
        let processedDataUrl: string | null = null;
        if (slot.processedFrame) {
          processedDataUrl = encodedFrameUrlCacheRef.current.get(slot.processedFrame.rgba) || null;
          if (!processedDataUrl) {
            const procPng = await rgbaFrameToPngFile(
              slot.processedFrame.rgba,
              slot.processedFrame.width,
              slot.processedFrame.height,
              slot.processedFileName || exportFileName,
            );
            processedDataUrl = procPng.dataUrl;
            encodedFrameUrlCacheRef.current.set(slot.processedFrame.rgba, processedDataUrl);
          }
        }
        next.push({
          slotIndex: i,
          exportFileName,
          originalDataUrl,
          processedDataUrl,
          processedFileName: slot.processedFileName,
          transparentCheckPassed: Boolean(slot.processedFrame && slot.transparentCheckPassed !== false),
          transparentCheckWarning: slot.transparentCheckWarning,
        });
      }
      if (active) {
        setSlotThumbUrls(next);
      }
    };
    void renderThumbs();
    return () => {
      active = false;
    };
  }, [motion, slots]);

  const slotPreviews = useMemo<PhotoRoomSlotPreview[]>(
    () =>
      slotThumbUrls.map((item) => ({
        ...item,
        errorMessage: slotErrors[item.slotIndex],
        dy: (manualOffsets[item.slotIndex]?.dy || 0) + globalVerticalOffset,
      })),
    [globalVerticalOffset, manualOffsets, slotErrors, slotThumbUrls],
  );

  const activeProcessedThumbs = useMemo(
    () =>
      slotPreviews.filter(
        (sp) => Boolean(sp.processedDataUrl) && sp.transparentCheckPassed && !sp.errorMessage,
      ),
    [slotPreviews],
  );

  useEffect(() => {
    if (!previewPlaying || activeProcessedThumbs.length <= 1) {
      setPreviewIdx(0);
      return;
    }
    const intervalMs = Math.max(60, Math.round(1000 / Math.max(4, previewFps || 10)));
    const timer = window.setInterval(() => {
      setPreviewIdx((curr) => (curr + 1) % activeProcessedThumbs.length);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [activeProcessedThumbs.length, previewFps, previewPlaying]);

  const totalFramesCount = slotPreviews.length;
  const completedFramesCount = activeProcessedThumbs.length;
  const allFramesHaveTransparentPng =
    totalFramesCount >= 1 && completedFramesCount === totalFramesCount;
  const checklistAllChecked = PHOTOROOM_QUALITY_CHECKLIST.every((item) =>
    checklistIds.includes(item.id),
  );
  const canContinue = allFramesHaveTransparentPng && checklistAllChecked && !isSaving && !isBusyUpload;

  const handleDownloadSingleOriginal = async (slotIndex: number) => {
    const slot = slots[slotIndex];
    if (!slot?.frame) return;
    soundFx.playClick();
    const fileName = formatFrameExportFileName(motion, slotIndex);
    const { file } = await rgbaFrameToPngFile(
      slot.frame.rgba,
      slot.frame.width,
      slot.frame.height,
      fileName,
    );
    triggerBlobDownload(file, fileName);
  };

  const handleDownloadAllOriginalsZip = async () => {
    if (totalFramesCount === 0) return;
    soundFx.playClick();
    setIsBuildingZip(true);
    try {
      const { blob, zipFileName } = await buildOriginalFramesZipFromSlots(slots, motion);
      triggerBlobDownload(blob, zipFileName);
    } catch {
      soundFx.playError();
      setBatchFeedback({
        kind: 'error',
        messages: ['Не удалось собрать ZIP-архив с кадрами. Попробуй скачать кадры по одному.'],
      });
    } finally {
      setIsBuildingZip(false);
    }
  };

  const handleSingleSlotFileChange = async (slotIndex: number, file: File) => {
    setIsBusyUpload(true);
    setBatchFeedback(null);
    setSlotErrors((prev) => {
      const next = { ...prev };
      delete next[slotIndex];
      return next;
    });
    try {
      const res = await inspectUploadedFramePng(file);
      if (!res.inspection.valid || !res.frame) {
        soundFx.playError();
        setSlotErrors((prev) => ({
          ...prev,
          [slotIndex]:
            res.inspection.errorMessage ||
            'Не удалось проверить PNG с прозрачностью. Скачай PNG заново из PhotoRoom.',
        }));
        return;
      }
      await onUploadProcessedForSlot(slotIndex, {
        file,
        frame: res.frame,
        warningMessage: res.inspection.warningMessage,
      });
      soundFx.playSuccess();
    } catch (err) {
      soundFx.playError();
      setSlotErrors((prev) => ({
        ...prev,
        [slotIndex]:
          err instanceof Error ? err.message : 'Не удалось загрузить обработанный PNG.',
      }));
    } finally {
      setIsBusyUpload(false);
    }
  };

  const processBatchPngFiles = async (
    rawFiles: File[],
    preRejected: Array<{ fileName: string; reason: string }> = [],
  ) => {
    if (rawFiles.length === 0 && preRejected.length === 0) return;
    setIsBusyUpload(true);
    setBatchFeedback(null);

    const feedbackWarnings: string[] = preRejected.map((r) => `${r.fileName}: ${r.reason}`);
    const validEntries: Array<{
      id: string;
      fileName: string;
      file: File;
      frame: RgbaFrame;
      warningMessage?: string;
    }> = [];

    try {
      for (let i = 0; i < rawFiles.length; i++) {
        const f = rawFiles[i];
        const res = await inspectUploadedFramePng(f);
        if (!res.inspection.valid || !res.frame) {
          feedbackWarnings.push(
            `${f.name}: ${res.inspection.errorMessage || JPG_REJECT_ERROR}`,
          );
          continue;
        }
        validEntries.push({
          id: `batch-${Date.now()}-${i}`,
          fileName: f.name,
          file: f,
          frame: res.frame,
          warningMessage: res.inspection.warningMessage,
        });
      }

      if (validEntries.length === 0) {
        soundFx.playError();
        setBatchFeedback({
          kind: 'error',
          messages:
            feedbackWarnings.length > 0
              ? feedbackWarnings
              : ['Не найдено ни одного подходящего PNG с прозрачным фоном.'],
        });
        return;
      }

      const matchRes = matchUploadedFilesToFrameSlots(validEntries, slots.length, motion);

      if (matchRes.matched.length > 0) {
        await onUploadProcessedBatch(
          matchRes.matched.map((m) => ({
            slotIndex: m.slotIndex,
            file: m.entry.file,
            frame: m.entry.frame,
            warningMessage: m.entry.warningMessage,
          })),
        );
        setSlotErrors((prev) => {
          const next = { ...prev };
          for (const m of matchRes.matched) delete next[m.slotIndex];
          return next;
        });
      }

      if (matchRes.needsManualMapping.length > 0) {
        const manualItems: PendingManualMappingItem[] = await Promise.all(
          matchRes.needsManualMapping.map(async (item) => {
            const { dataUrl } = await rgbaFrameToPngFile(
              item.entry.frame.rgba,
              item.entry.frame.width,
              item.entry.frame.height,
              item.entry.fileName,
            );
            return {
              id: item.entry.id,
              file: item.entry.file,
              frame: item.entry.frame,
              previewDataUrl: dataUrl,
              reason: item.reason,
              warningMessage: item.entry.warningMessage,
              assignedSlotIndex: item.suggestedSlotIndex,
            };
          }),
        );
        setModalMappingError(null);
        setPendingManualMappings(manualItems);
      }

      if (feedbackWarnings.length > 0) {
        soundFx.playError();
        setBatchFeedback({
          kind: matchRes.matched.length > 0 ? 'warning' : 'error',
          messages: feedbackWarnings,
        });
      } else if (matchRes.matched.length > 0) {
        soundFx.playSuccess();
        setBatchFeedback({
          kind: 'info',
          messages: [
            `Автоматически загружено и проверено кадров: ${matchRes.matched.length}.` +
              (matchRes.needsManualMapping.length > 0
                ? ` Ещё ${matchRes.needsManualMapping.length} файл(а) ждут ручного выбора слота.`
                : ''),
          ],
        });
      }
    } finally {
      setIsBusyUpload(false);
    }
  };

  const handleZipSelected = async (zipFile: File) => {
    setIsBusyUpload(true);
    setBatchFeedback(null);
    try {
      const extracted = await extractPngFilesFromZip(zipFile);
      if (extracted.pngFiles.length === 0 && extracted.rejectedFiles.length === 0) {
        soundFx.playError();
        setBatchFeedback({
          kind: 'error',
          messages: ['Внутри ZIP-архива не найдено ни одного PNG-файла.'],
        });
        return;
      }
      await processBatchPngFiles(extracted.pngFiles, extracted.rejectedFiles);
    } catch (err) {
      soundFx.playError();
      setBatchFeedback({
        kind: 'error',
        messages: [
          err instanceof Error ? err.message : 'Не удалось прочитать ZIP-архив с кадрами.',
        ],
      });
    } finally {
      setIsBusyUpload(false);
    }
  };

  const handleApplyManualMappings = async () => {
    setModalMappingError(null);
    const validAssignments = pendingManualMappings.filter(
      (item): item is PendingManualMappingItem & { assignedSlotIndex: number } =>
        item.assignedSlotIndex !== null &&
        item.assignedSlotIndex >= 0 &&
        item.assignedSlotIndex < slots.length,
    );
    if (validAssignments.length === 0) {
      setPendingManualMappings([]);
      return;
    }
    const chosenSlots = validAssignments.map((a) => a.assignedSlotIndex);
    const hasDuplicates = new Set(chosenSlots).size !== chosenSlots.length;
    if (hasDuplicates) {
      soundFx.playError();
      setModalMappingError(
        'Два файла выбраны на один и тот же кадр. Назначь каждому файлу свой номер кадра или выбери «Пропустить этот файл».',
      );
      return;
    }

    setIsBusyUpload(true);
    try {
      await onUploadProcessedBatch(
        validAssignments.map((a) => ({
          slotIndex: a.assignedSlotIndex,
          file: a.file,
          frame: a.frame,
          warningMessage: a.warningMessage,
        })),
      );
      setSlotErrors((prev) => {
        const next = { ...prev };
        for (const a of validAssignments) delete next[a.assignedSlotIndex];
        return next;
      });
      setModalMappingError(null);
      setPendingManualMappings([]);
      soundFx.playSuccess();
      setBatchFeedback({
        kind: 'info',
        messages: [`Назначено вручную кадров: ${validAssignments.length}.`],
      });
    } finally {
      setIsBusyUpload(false);
    }
  };

  const toggleChecklistItem = (id: string) => {
    soundFx.playClick();
    if (checklistIds.includes(id)) {
      onChangeChecklistIds(checklistIds.filter((x) => x !== id));
    } else {
      onChangeChecklistIds([...checklistIds, id]);
    }
  };

  const nextLabel = editingFromFinalCheck
    ? 'Сохранить и вернуться к финальной проверке'
    : motion === 'run'
      ? 'Перейти к проверке бега'
      : 'Перейти к позе падения';

  return (
    <div className="space-y-5">
      {/* Hidden inputs */}
      <input
        ref={singlePngInputRef}
        type="file"
        accept="image/png,image/jpeg,.png,.jpg,.jpeg"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          const targetIdx = activeSlotTarget;
          e.target.value = '';
          setActiveSlotTarget(null);
          if (f && targetIdx !== null) {
            void handleSingleSlotFileChange(targetIdx, f);
          }
        }}
      />
      <input
        ref={multiPngInputRef}
        type="file"
        multiple
        accept="image/png,image/jpeg,.png,.jpg,.jpeg"
        className="hidden"
        onChange={(e) => {
          const list = e.target.files ? Array.from(e.target.files) : [];
          e.target.value = '';
          if (list.length > 0) {
            void processBatchPngFiles(list);
          }
        }}
      />
      <input
        ref={zipInputRef}
        type="file"
        accept=".zip,application/zip,application/x-zip-compressed"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) {
            void handleZipSelected(f);
          }
        }}
      />

      {/* Header & Primary PhotoRoom CTA */}
      <div className="p-5 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/40 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#168E86]">
              {motion === 'run' ? 'Бег героя (Run)' : 'Прыжок героя (Jump)'}
            </div>
            <h2 className="font-display font-extrabold text-xl sm:text-2xl text-[#263D45]">
              Шаг 4. Удали фон у своего героя
            </h2>
            <p className="text-xs sm:text-sm text-[#38535B] leading-relaxed">
              Чтобы персонаж выглядел красиво в игре, нужно убрать белый фон вокруг него. Мы воспользуемся специальным инструментом PhotoRoom. Он поможет отделить героя от фона, сохранив его волосы, одежду и мелкие детали.
            </p>
          </div>

          <a
            href={PHOTOROOM_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => soundFx.playClick()}
            className="min-h-[48px] px-5 py-3 rounded-2xl bg-[#20B5A7] hover:bg-[#199D91] text-white text-sm font-extrabold inline-flex items-center gap-2 shadow-sm shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            <span>Открыть PhotoRoom — удалить фон</span>
            <ExternalLink className="w-4 h-4" />
          </a>
        </div>

        {/* 8-Step Guide + JPG Warning */}
        <div className="p-4 rounded-2xl bg-white border border-[#D4E6E3] space-y-3">
          <div className="font-display font-extrabold text-sm text-[#263D45]">
            Как удалить фон:
          </div>
          <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs text-[#263D45]">
            {PHOTOROOM_GUIDE_STEPS.map((stepText, idx) => (
              <li
                key={idx}
                className="p-2.5 rounded-xl bg-[#F8FBFA] border border-[#E5EEEC] flex items-start gap-2"
              >
                <span className="w-5 h-5 rounded-full bg-[#EAF8F6] text-[#168E86] font-extrabold text-[11px] flex items-center justify-center shrink-0">
                  {idx + 1}
                </span>
                <span className="leading-snug">{stepText}</span>
              </li>
            ))}
          </ol>

          <div className="p-3 rounded-xl bg-[#FFF9E8] border border-[#F3C54A]/80 text-xs font-bold text-[#6E5109] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-[#D99B16] shrink-0" />
            <span>Важно: не использовать JPG. Для игры необходим PNG с прозрачностью.</span>
          </div>
        </div>
      </div>

      {/* Progress & Bulk Transfer Controls */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white border border-[#DFE9E7] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="font-display font-extrabold text-base text-[#263D45] flex items-center gap-2">
              <span>Обработано {completedFramesCount} из {totalFramesCount} кадров</span>
              {allFramesHaveTransparentPng && (
                <CheckCircle2 className="w-5 h-5 text-[#20B5A7]" />
              )}
            </div>
            <p className="text-xs text-[#667D82]">
              Скачай кадры, обработай их в PhotoRoom и загрузи готовые PNG по одному, пачкой или через ZIP.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={totalFramesCount === 0 || isBuildingZip}
              onClick={() => void handleDownloadAllOriginalsZip()}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#F4F8F7] hover:bg-[#EAF8F6] border border-[#DFE9E7] text-xs font-extrabold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
            >
              {isBuildingZip ? <Loader2 className="w-4 h-4 animate-spin" /> : <Archive className="w-4 h-4 text-[#168E86]" />}
              <span>Скачать все кадры (ZIP)</span>
            </button>

            <button
              type="button"
              disabled={totalFramesCount === 0 || isBusyUpload}
              onClick={() => {
                soundFx.playClick();
                multiPngInputRef.current?.click();
              }}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#199D91] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
            >
              {isBusyUpload ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              <span>Загрузить несколько PNG</span>
            </button>

            <button
              type="button"
              disabled={totalFramesCount === 0 || isBusyUpload}
              onClick={() => {
                soundFx.playClick();
                zipInputRef.current?.click();
              }}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#EAF8F6] hover:bg-[#D7F1ED] border border-[#20B5A7]/45 text-xs font-extrabold text-[#168E86] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
            >
              <ImagePlus className="w-4 h-4" />
              <span>Загрузить ZIP с PNG</span>
            </button>
          </div>
        </div>

        {/* 3 Background View Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#EDF3F2]">
          <div className="text-xs text-[#4C656C]">
            {bgMode === 'dark'
              ? 'Тёмный фон: удобно проверять белые пятна и светлые волосы.'
              : bgMode === 'light'
                ? 'Светлый фон: удобно проверять тёмную одежду и контуры.'
                : 'Шахматный фон: показывает, где картинка действительно прозрачная.'}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {undoCount > 0 && (
              <button
                type="button"
                onClick={() => void onUndoDelete()}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#FFF9E8] border border-[#F3C54A] text-xs font-extrabold text-[#6E5109] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>Отменить удаление</span>
              </button>
            )}

            <div className="inline-flex rounded-xl bg-[#F4F8F7] border border-[#DFE9E7] p-1 text-xs font-bold">
              {(
                [
                  { id: 'checker', label: 'Шахматный' },
                  { id: 'dark', label: 'Тёмный' },
                  { id: 'light', label: 'Светлый' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    setBgMode(item.id);
                  }}
                  className={`px-3 py-1 rounded-lg cursor-pointer transition-colors ${
                    bgMode === item.id
                      ? 'bg-white text-[#168E86] shadow-2xs'
                      : 'text-[#667D82] hover:text-[#263D45]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Batch Upload Feedback */}
        {batchFeedback && (
          <div
            className={`p-3.5 rounded-xl border text-xs space-y-1 flex items-start justify-between gap-2 ${
              batchFeedback.kind === 'error'
                ? 'bg-[#FFF3EE] border-[#E06B47] text-[#9A3314]'
                : batchFeedback.kind === 'warning'
                  ? 'bg-[#FFF9E8] border-[#F3C54A] text-[#6E5109]'
                  : 'bg-[#EAF8F6] border-[#20B5A7]/40 text-[#146B65]'
            }`}
          >
            <div className="space-y-1">
              {batchFeedback.messages.map((msg, idx) => (
                <div key={idx} className="flex items-start gap-1.5">
                  {batchFeedback.kind === 'info' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#20B5A7]" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span>{msg}</span>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setBatchFeedback(null)}
              className="text-xs font-bold underline cursor-pointer shrink-0"
            >
              Скрыть
            </button>
          </div>
        )}

        {/* Frame Cards Grid */}
        {slotPreviews.length === 0 ? (
          <div className="p-6 rounded-2xl bg-[#FFF3EE] border border-[#E06B47] flex flex-wrap items-center justify-between gap-3 text-xs text-[#9A3314]">
            <span>Все кадры удалены. Верни кадр кнопкой «Отменить удаление» или выбери фрагмент видео снова.</span>
            {undoCount > 0 && (
              <button
                type="button"
                onClick={() => void onUndoDelete()}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-white border border-[#E06B47]/60 text-xs font-extrabold text-[#9A3314] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>Отменить удаление</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {slotPreviews.map((sp, spArrayIdx) => {
              const hasProcessed = Boolean(sp.processedDataUrl) && sp.transparentCheckPassed && !sp.errorMessage;
              const fm = frameMetas[sp.slotIndex];
              const hasCustomAlign = Boolean(
                fm &&
                  ((fm.offsetX ?? 0) !== 0 ||
                    (fm.offsetY ?? 0) !== 0 ||
                    Math.abs((fm.scale ?? 1) - 1) > 0.001),
              );
              return (
                <div
                  key={sp.slotIndex}
                  data-testid={`photoroom-slot-${sp.slotIndex}`}
                  className={`p-3.5 rounded-2xl border space-y-3 flex flex-col justify-between transition-colors ${
                    sp.errorMessage
                      ? 'bg-[#FFF9F7] border-[#E06B47]'
                      : hasProcessed
                        ? 'bg-[#F8FCFB] border-[#20B5A7]/50'
                        : 'bg-[#F8FBFA] border-[#DFE9E7]'
                  }`}
                >
                  {/* Top row: filename + status icon/text */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-display font-extrabold text-sm text-[#263D45]">
                      Кадр {sp.slotIndex + 1} · <span className="text-[#168E86]">{sp.exportFileName}</span>
                    </div>

                    {sp.errorMessage ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#C84A27]">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Ошибка файла</span>
                      </span>
                    ) : hasProcessed ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#168E86]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Готово</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#667D82]">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Ждёт PNG</span>
                      </span>
                    )}
                  </div>

                  {/* Side-by-side Original vs PhotoRoom PNG */}
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <div className="text-[10px] font-bold text-[#667D82]">Оригинал из видео</div>
                      <div className="h-28 rounded-xl bg-white border border-[#DFE9E7] flex items-center justify-center p-1.5 overflow-hidden">
                        <img
                          src={sp.originalDataUrl}
                          alt={`Оригинал ${sp.exportFileName}`}
                          className="max-h-24 w-auto object-contain"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="text-[10px] font-bold text-[#667D82]">После PhotoRoom</div>
                      <div
                        className={`h-28 rounded-xl border border-[#DFE9E7] relative flex items-center justify-center p-1.5 overflow-hidden ${previewBgClass(bgMode)}`}
                      >
                        {sp.processedDataUrl ? (
                          <img
                            src={sp.processedDataUrl}
                            alt={`Обработанный ${sp.exportFileName}`}
                            className="max-h-24 w-auto object-contain"
                          />
                        ) : (
                          <span className="text-[11px] text-center text-[#667D82] px-2">
                            Загрузи PNG без фона
                          </span>
                        )}
                        {showGroundLine && sp.processedDataUrl && (
                          <div className="absolute inset-x-0 bottom-2 border-t border-dashed border-[#20B5A7]/80 pointer-events-none" />
                        )}
                        {hasCustomAlign && fm && (
                          <div
                            title="Кадр подогнан по положению и размеру"
                            className="absolute top-1 left-1 px-1.5 py-0.5 rounded-md bg-white/92 border border-[#20B5A7]/45 text-[9px] font-extrabold text-[#168E86] tabular-nums pointer-events-none"
                          >
                            {fm.offsetX ? `X${fm.offsetX > 0 ? `+${fm.offsetX}` : fm.offsetX} ` : ''}
                            {fm.offsetY ? `Y${fm.offsetY > 0 ? `+${fm.offsetY}` : fm.offsetY} ` : ''}
                            {Math.round((fm.scale ?? 1) * 100)}%
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {sp.errorMessage && (
                    <div className="p-2 rounded-xl bg-[#FFF3EE] border border-[#E06B47]/60 text-[11px] font-semibold text-[#9A3314] leading-snug">
                      {sp.errorMessage}
                    </div>
                  )}

                  {!sp.errorMessage && sp.transparentCheckWarning && (
                    <div className="p-2 rounded-xl bg-[#FFF9E8] border border-[#F3C54A]/70 text-[11px] font-semibold text-[#6E5109] leading-snug">
                      {sp.transparentCheckWarning}
                    </div>
                  )}

                  {/* Slot Actions */}
                  <div className="space-y-1.5">
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleDownloadSingleOriginal(sp.slotIndex)}
                        className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-white hover:bg-[#EAF8F6] border border-[#DFE9E7] text-xs font-bold text-[#263D45] inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 text-[#168E86]" />
                        <span>Скачать кадр</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusyUpload}
                        onClick={() => {
                          soundFx.playClick();
                          setActiveSlotTarget(sp.slotIndex);
                          singlePngInputRef.current?.click();
                        }}
                        className={`min-h-[38px] px-2.5 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-45 ${
                          hasProcessed
                            ? 'bg-[#EAF8F6] hover:bg-[#D7F1ED] border border-[#20B5A7]/45 text-[#168E86]'
                            : 'bg-[#20B5A7] hover:bg-[#199D91] text-white'
                        }`}
                      >
                        {hasProcessed ? <RefreshCw className="w-3.5 h-3.5" /> : <Upload className="w-3.5 h-3.5" />}
                        <span>{hasProcessed ? 'Заменить PNG' : 'Загрузить PNG'}</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {hasProcessed && onOpenFrameAlignment && (
                        <button
                          type="button"
                          data-testid={`photoroom-align-slot-${sp.slotIndex}`}
                          onClick={() => {
                            soundFx.playClick();
                            onOpenFrameAlignment(sp.slotIndex);
                          }}
                          className={`flex-1 min-h-[34px] px-2.5 py-1 rounded-xl border text-[11px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                            hasCustomAlign
                              ? 'bg-[#EAF8F6] hover:bg-[#D7F1ED] border-[#20B5A7] text-[#146B65]'
                              : 'bg-white hover:bg-[#EAF8F6] border-[#CBE0DC] text-[#168E86]'
                          }`}
                        >
                          <Move className="w-3 h-3" />
                          <span>
                            {hasCustomAlign
                              ? 'Положение и размер ✓'
                              : spArrayIdx > 0
                                ? 'Подогнать к пред. кадру'
                                : 'Подогнать кадр'}
                          </span>
                        </button>
                      )}

                      {hasProcessed && (
                        <a
                          href={PHOTOROOM_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => soundFx.playClick()}
                          className="min-h-[34px] px-2.5 py-1 rounded-xl bg-white hover:bg-[#EAF8F6] border border-[#DFE9E7] text-[11px] font-bold text-[#168E86] inline-flex items-center justify-center gap-1"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>PhotoRoom</span>
                        </a>
                      )}

                      <button
                        type="button"
                        title="Удалить неудачный кадр"
                        onClick={() => void onDeleteSlot(sp.slotIndex)}
                        className="min-h-[34px] px-3 py-1 rounded-xl bg-[#FFF3EE] hover:bg-[#FFE3D9] text-[11px] font-bold text-[#C84A27] inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Удалить</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Live Animation Preview (from uploaded PhotoRoom PNGs) */}
      {activeProcessedThumbs.length > 0 && (
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-[#DFE9E7] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-display font-extrabold text-base text-[#263D45] flex items-center gap-2">
              <Eye className="w-4 h-4 text-[#20B5A7]" />
              <span>Проверка анимации из загруженных PNG</span>
            </div>
            <span className="text-xs font-bold text-[#168E86] tabular-nums">
              {activeProcessedThumbs.length} кадр(ов) · {previewFps} FPS
            </span>
          </div>

          <div className="flex flex-wrap items-start gap-4">
            <div className="relative w-full sm:w-[280px] h-[172px] rounded-2xl border border-[#DFE9E7] overflow-hidden shrink-0">
              <NormalizedSpritePreview
                projectId="photoroom-preview"
                frameRefs={
                  allFramesHaveTransparentPng &&
                  normalizedRunPreviewUrls.length === activeProcessedThumbs.length
                    ? normalizedRunPreviewUrls
                    : activeProcessedThumbs
                        .map((t) => t.processedDataUrl || '')
                        .filter(Boolean)
                }
                frameMetas={activeProcessedThumbs.map((t) => frameMetas[t.slotIndex])}
                animState={motion}
                virtualSize={virtualSize}
                characterScale={characterScale}
                bgMode={bgMode}
                showGroundLine={showGroundLine}
                activeIndexOverride={previewIdx % activeProcessedThumbs.length}
                width={280}
                height={172}
                className="w-full h-full block"
              />
              <div className="absolute top-2 left-2.5 px-2 py-0.5 rounded-md bg-white/90 text-[10px] font-bold text-[#263D45] tabular-nums">
                Кадр {(previewIdx % activeProcessedThumbs.length) + 1} / {activeProcessedThumbs.length}
              </div>
            </div>

            <div className="flex-1 min-w-[240px] space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    setPreviewPlaying((v) => !v);
                  }}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#199D91] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {previewPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{previewPlaying ? 'Пауза' : 'Старт'}</span>
                </button>

                <label className="text-xs font-semibold text-[#4C656C] inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showGroundLine}
                    onChange={(e) => setShowGroundLine(e.target.checked)}
                    className="accent-[#20B5A7]"
                  />
                  <span>Линия земли</span>
                </label>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs font-bold text-[#4C656C]">
                  <span>Скорость анимации</span>
                  <span className="tabular-nums text-[#168E86]">{previewFps} FPS</span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={16}
                  step={1}
                  value={previewFps}
                  onChange={(e) => onChangeFps(Number(e.target.value))}
                  className="w-full accent-[#20B5A7]"
                />
              </div>

              {onChangeCharacterScale && (
                <CharacterScaleControl
                  scale={characterScale}
                  onChangeScale={onChangeCharacterScale}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mandatory 7-Point Quality Checklist */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display font-extrabold text-base text-[#263D45]">
              Проверь, хорошо ли удалён фон
            </h3>
            <p className="text-xs text-[#667D82]">
              Переключай фон выше (Шахматный / Тёмный / Светлый) и отметь все 7 пунктов после осмотра кадров.
            </p>
          </div>
          <span className="text-xs font-extrabold text-[#168E86] tabular-nums">
            Отмечено {checklistIds.filter((id) => PHOTOROOM_QUALITY_CHECKLIST.some((c) => c.id === id)).length} из {PHOTOROOM_QUALITY_CHECKLIST.length}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {PHOTOROOM_QUALITY_CHECKLIST.map((item) => {
            const checked = checklistIds.includes(item.id);
            return (
              <label
                key={item.id}
                className={`p-3 rounded-xl border text-xs sm:text-sm font-semibold flex items-start gap-2.5 cursor-pointer transition-colors ${
                  checked
                    ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#146B65]'
                    : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleChecklistItem(item.id)}
                  className="mt-0.5 w-4 h-4 accent-[#20B5A7] shrink-0"
                />
                <span>{item.label}</span>
              </label>
            );
          })}
        </div>
      </div>

      {/* Optional Advanced Disclosure (Collapsed by default, non-mandatory) */}
      <div className="rounded-2xl bg-white border border-[#DFE9E7] overflow-hidden">
        <button
          type="button"
          aria-expanded={advancedOpen}
          onClick={() => {
            soundFx.playClick();
            setAdvancedOpen((v) => !v);
          }}
          className="w-full px-4 py-3 text-left flex items-center justify-between gap-2 text-xs font-bold text-[#667D82] hover:text-[#263D45] cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5">
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Дополнительно: высота кадров и ручная доработка (необязательно)</span>
          </span>
          {advancedOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {advancedOpen && (
          <div className="p-4 pt-0 space-y-3 border-t border-[#EDF3F2]">
            <div className="pt-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#263D45]">
                Общий сдвиг всех кадров по вертикали: {globalVerticalOffset > 0 ? `+${globalVerticalOffset}` : globalVerticalOffset} px
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onStepGlobalVerticalOffset(-3)}
                  className="min-h-[34px] px-3 py-1 rounded-xl bg-[#F4F8F7] border border-[#DFE9E7] text-xs font-bold text-[#263D45] inline-flex items-center gap-1 cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5 text-[#168E86]" />
                  <span>Выше</span>
                </button>
                <button
                  type="button"
                  onClick={() => onStepGlobalVerticalOffset(3)}
                  className="min-h-[34px] px-3 py-1 rounded-xl bg-[#F4F8F7] border border-[#DFE9E7] text-xs font-bold text-[#263D45] inline-flex items-center gap-1 cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5 text-[#168E86]" />
                  <span>Ниже</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {slotPreviews.map((sp) => (
                <div
                  key={`adv-${sp.slotIndex}`}
                  className="p-2 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7] flex items-center gap-1.5 text-xs"
                >
                  <span className="font-bold text-[#263D45]">#{sp.slotIndex + 1}</span>
                  <button
                    type="button"
                    onClick={() => onNudgeSlot(sp.slotIndex, -2)}
                    className="px-2 py-1 rounded-lg bg-white border border-[#DFE9E7] cursor-pointer"
                    title="Поднять кадр"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    onClick={() => onNudgeSlot(sp.slotIndex, 2)}
                    className="px-2 py-1 rounded-lg bg-white border border-[#DFE9E7] cursor-pointer"
                    title="Опустить кадр"
                  >
                    ↓
                  </button>
                  {onOpenOptionalMaskEditor && (
                    <button
                      type="button"
                      onClick={() => onOpenOptionalMaskEditor(sp.slotIndex)}
                      className="px-2 py-1 rounded-lg bg-[#EAF8F6] text-[#168E86] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Brush className="w-3 h-3" />
                      <span>Кисть</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Footer Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#EDF3F2]">
        <button
          type="button"
          onClick={() => {
            soundFx.playClick();
            onBackToTrim();
          }}
          className="btn-game btn-game-ghost min-h-[44px] px-4 py-2 text-sm"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Назад к обрезке видео</span>
        </button>

        <div className="flex flex-wrap items-center gap-3">
          {!allFramesHaveTransparentPng && (
            <span className="text-xs font-semibold text-[#667D82]">
              Загрузи прозрачные PNG для всех кадров или удали лишние ({completedFramesCount}/{totalFramesCount})
            </span>
          )}
          {allFramesHaveTransparentPng && !checklistAllChecked && (
            <span className="text-xs font-semibold text-[#8A6108]">
              Отметь все 7 пунктов проверки качества выше
            </span>
          )}

          <button
            type="button"
            disabled={!canContinue}
            onClick={() => void onConfirmAndContinue()}
            className="btn-game btn-game-primary min-h-[46px] px-5 py-2.5 text-sm disabled:opacity-45 disabled:cursor-not-allowed"
          >
            {isSaving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Сохраняем прозрачные PNG…</span>
              </>
            ) : (
              <>
                <span>{nextLabel}</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </div>

      {/* Manual Mapping Modal (Ambiguous or Colliding Filenames) */}
      {pendingManualMappings.length > 0 && (
        <div
          className="fixed inset-0 z-50 bg-[#1B2C32]/70 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Ручное сопоставление кадров"
        >
          <div className="w-full max-w-2xl max-h-[88vh] bg-white rounded-3xl border border-[#DFE9E7] shadow-2xl flex flex-col overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-[#EDF3F2] flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display font-extrabold text-lg text-[#263D45]">
                  Ручное сопоставление кадров
                </h3>
                <p className="text-xs text-[#667D82]">
                  Некоторые файлы не удалось распознать по имени автоматически. Выбери, на какой кадр положить каждый PNG.
                </p>
              </div>
              <button
                type="button"
                aria-label="Закрыть окно сопоставления"
                onClick={() => {
                  setModalMappingError(null);
                  setPendingManualMappings([]);
                }}
                className="w-9 h-9 rounded-xl bg-[#F4F8F7] hover:bg-[#EAF8F6] flex items-center justify-center text-[#263D45] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto space-y-3">
              {modalMappingError && (
                <div className="p-3 rounded-xl bg-[#FFF3EE] border border-[#E06B47] text-xs font-semibold text-[#9A3314] flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{modalMappingError}</span>
                </div>
              )}

              {pendingManualMappings.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-16 h-16 rounded-xl border border-[#DFE9E7] flex items-center justify-center p-1 shrink-0 ${previewBgClass('checker')}`}>
                      <img
                        src={item.previewDataUrl}
                        alt={item.file.name}
                        className="max-h-14 w-auto object-contain"
                      />
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-xs font-extrabold text-[#263D45] truncate">
                        {item.file.name}
                      </div>
                      <div className="text-[11px] text-[#8A6108]">{item.reason}</div>
                    </div>
                  </div>

                  <select
                    aria-label={`Назначить кадр для ${item.file.name}`}
                    value={item.assignedSlotIndex === null ? '' : String(item.assignedSlotIndex)}
                    onChange={(e) => {
                      const val = e.target.value === '' ? null : Number(e.target.value);
                      setModalMappingError(null);
                      setPendingManualMappings((prev) =>
                        prev.map((m) => (m.id === item.id ? { ...m, assignedSlotIndex: val } : m)),
                      );
                    }}
                    className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white border border-[#DFE9E7] text-xs font-bold text-[#263D45]"
                  >
                    <option value="">Пропустить этот файл</option>
                    {slots.map((s, sIdx) =>
                      !s.deleted && s.frame ? (
                        <option key={sIdx} value={String(sIdx)}>
                          Кадр {sIdx + 1} ({formatFrameExportFileName(motion, sIdx)})
                        </option>
                      ) : null,
                    )}
                  </select>
                </div>
              ))}
            </div>

            <div className="p-4 border-t border-[#EDF3F2] flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setModalMappingError(null);
                  setPendingManualMappings([]);
                }}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#F4F8F7] border border-[#DFE9E7] text-xs font-bold text-[#4C656C] cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="button"
                disabled={isBusyUpload}
                onClick={() => void handleApplyManualMappings()}
                className="min-h-[40px] px-5 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#199D91] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>Применить сопоставление</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
