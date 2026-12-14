import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  Film,
  Loader2,
  Pause,
  Pipette,
  Play,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import { saveAssetBlob } from '../../../storage/indexeddb';
import { syncSingleProjectAssetToLibrary } from '../../../storage/profileAssetLibrary';
import { appendBuildEvent, unlockAchievementOnce } from '../../../storage/projectFactory';
import type { PoseSlotMeta, Project, PromptRecord } from '../../../types/project';
import {
  downloadCharacterSpriteRef,
  sanitizeDownloadBaseName,
} from '../../../utils/assetDownload';
import {
  VIDEO_BG_COLOR_OPTIONS,
  buildHeroRunVideoPrompt,
  extractHeroPassport,
  recommendVideoBgColor,
  resolveHeroAppearance,
  type VideoBgColorOption,
} from '../../../utils/heroPromptBuilder';
import { analyzeCharacterRasterPixels } from '../../../utils/imageTechnicalCheck';
import { soundFx } from '../../../utils/soundFx';
import {
  extractCandidateFramesFromVideo,
  selectDistinctRunFrames,
} from '../../../utils/videoFrameExtractor';
import {
  VIDEO_RUN_CONFIG,
  VIDEO_RUN_ERROR_MESSAGES,
  VIDEO_STAGE_LABELS,
  VideoProcessingError,
  isResourceExhaustionError,
  type VideoProcessingDiagnostic,
  type VideoProcessingStage,
} from '../../../utils/videoRunConfig';
import {
  analyzeAndNormalizeFrames,
  hexToRgb,
  imageFileToRgbaFrame,
  rgbaFrameToPngFile,
  rgbToHex,
  type NormalizeFramesResult,
  type RgbaFrame,
} from '../../../utils/videoSpriteProcessor';

interface VideoRunAnimationPanelProps {
  project: Project;
  missionId?: string;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onSaved?: () => void;
  onCancel?: () => void;
}

type WizardStage = 'prep' | 'upload' | 'review';

interface PreparedFramePreview {
  index: number;
  dataUrl: string;
  file: File;
  width: number;
  height: number;
  warnings: string[];
}

export function VideoRunAnimationPanel({
  project,
  missionId = 'mission-02',
  onUpdateProject,
  onSaved,
  onCancel,
}: VideoRunAnimationPanelProps) {
  const brief = project.gameBrief;
  const cfg = project.runnerGame;

  const heroAppearance = useMemo(
    () => resolveHeroAppearance(brief, project.startScreenPipeline?.heroDesign),
    [brief, project.startScreenPipeline?.heroDesign],
  );
  const passport = useMemo(
    () => extractHeroPassport(brief, heroAppearance),
    [brief, heroAppearance],
  );
  const recommendedBg = useMemo(
    () => recommendVideoBgColor(heroAppearance, brief),
    [heroAppearance, brief],
  );

  const [stage, setStage] = useState<WizardStage>('prep');
  const [selectedBgId, setSelectedBgId] = useState<VideoBgColorOption['id']>(recommendedBg.id);
  const [promptCopied, setPromptCopied] = useState(false);

  // Sync default recommended bg when hero colors change and user hasn't picked a video yet
  useEffect(() => {
    setSelectedBgId(recommendedBg.id);
  }, [recommendedBg.id]);

  const activeBgOption = useMemo(
    () => VIDEO_BG_COLOR_OPTIONS.find((o) => o.id === selectedBgId) || recommendedBg,
    [selectedBgId, recommendedBg],
  );

  const hasHeroReference = Boolean(cfg.character.poses.idle);
  const runVideoPrompt = useMemo(
    () => buildHeroRunVideoPrompt(brief, heroAppearance, activeBgOption, hasHeroReference),
    [brief, heroAppearance, activeBgOption, hasHeroReference],
  );

  // Video extraction & processing state
  const videoInputRef = useRef<HTMLInputElement>(null);
  const frameReplaceInputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const abortReasonRef = useRef<'user_cancelled' | 'replaced' | 'unmount' | null>(null);
  const sourceVideoUrlRef = useRef<string | null>(null);
  const [replaceTargetIndex, setReplaceTargetIndex] = useState<number>(0);

  const [sourceVideoFile, setSourceVideoFile] = useState<File | null>(null);
  const [sourceVideoUrl, setSourceVideoUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressPercent, setProgressPercent] = useState(0);
  const [progressLabel, setProgressLabel] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [diagnostic, setDiagnostic] = useState<VideoProcessingDiagnostic | null>(null);
  const [mentorDiagOpen, setMentorDiagOpen] = useState(false);

  // Selected raw 6 frames + tuning controls
  const [rawSelectedFrames, setRawSelectedFrames] = useState<RgbaFrame[]>([]);
  const [tolerance, setTolerance] = useState<number>(VIDEO_RUN_CONFIG.defaultBgTolerance);
  const [customBgHex, setCustomBgHex] = useState<string | null>(null);
  const [manualOffsets, setManualOffsets] = useState<Array<{ dx: number; dy: number }>>([]);
  const [showBgTools, setShowBgTools] = useState(false);
  const [eyedropperActive, setEyedropperActive] = useState(false);
  const [eyedropperFrameIdx, setEyedropperFrameIdx] = useState(0);

  // Normalized outputs & review preview state
  const [normResult, setNormResult] = useState<NormalizeFramesResult | null>(null);
  const [framePreviews, setFramePreviews] = useState<PreparedFramePreview[]>([]);
  const [extractionWarnings, setExtractionWarnings] = useState<string[]>([]);
  const [previewPlaying, setPreviewPlaying] = useState(true);
  const [previewFps, setPreviewFps] = useState<number>(VIDEO_RUN_CONFIG.defaultFps);
  const [previewFrameIdx, setPreviewFrameIdx] = useState(0);
  const [showGroundLine, setShowGroundLine] = useState(true);
  const [showSourceClipModal, setShowSourceClipModal] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const eyedropperCanvasRef = useRef<HTMLCanvasElement>(null);

  // Cleanup ONLY on component unmount (never on sourceVideoUrl change!)
  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortReasonRef.current = 'unmount';
        abortControllerRef.current.abort('unmount');
      }
      if (sourceVideoUrlRef.current) {
        URL.revokeObjectURL(sourceVideoUrlRef.current);
        sourceVideoUrlRef.current = null;
      }
    };
  }, []);

  // Animated loop preview timer
  useEffect(() => {
    if (stage !== 'review' || !previewPlaying || framePreviews.length === 0) return;
    const intervalMs = Math.max(55, Math.round(1000 / Math.max(4, previewFps)));
    const id = window.setInterval(() => {
      setPreviewFrameIdx((curr) => (curr + 1) % framePreviews.length);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [stage, previewPlaying, previewFps, framePreviews.length]);

  // Render raw frame into eyedropper canvas when eyedropper is open
  useEffect(() => {
    if (!eyedropperActive || !eyedropperCanvasRef.current) return;
    const raw = rawSelectedFrames[eyedropperFrameIdx];
    if (!raw) return;
    const canvas = eyedropperCanvasRef.current;
    canvas.width = raw.width;
    canvas.height = raw.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const imgData = new ImageData(new Uint8ClampedArray(raw.rgba), raw.width, raw.height);
    ctx.putImageData(imgData, 0, 0);
  }, [eyedropperActive, eyedropperFrameIdx, rawSelectedFrames]);

  const rebuildNormalizedPreviews = useCallback(
    async (
      framesToProcess: RgbaFrame[],
      tol: number,
      overrideHex: string | null,
      offsets: Array<{ dx: number; dy: number }>,
      extraWarnings: string[] = [],
    ) => {
      if (framesToProcess.length === 0) return null;
      const targetRgb = overrideHex ? hexToRgb(overrideHex) ?? undefined : undefined;
      const normalized = analyzeAndNormalizeFrames(framesToProcess, {
        targetRgb,
        tolerance: tol,
        manualOffsets: offsets,
      });

      setNormResult(normalized);
      setExtractionWarnings(extraWarnings);

      if (normalized.blockingError) {
        setShowBgTools(true);
      }

      const generated = await Promise.all(
        normalized.frames.map(async (nf, idx) => {
          const { file, dataUrl } = await rgbaFrameToPngFile(
            nf.rgba,
            nf.width,
            nf.height,
            `hero_run_${idx + 1}.png`,
          );
          return {
            index: idx,
            dataUrl,
            file,
            width: nf.width,
            height: nf.height,
            warnings: nf.quality.warnings,
          };
        }),
      );
      setFramePreviews(generated);
      return normalized;
    },
    [],
  );

  // Re-run normalization automatically when tolerance / bg color / offsets change in review stage
  useEffect(() => {
    if (stage !== 'review' || rawSelectedFrames.length === 0) return;
    let active = true;
    const timer = window.setTimeout(() => {
      if (!active) return;
      void rebuildNormalizedPreviews(
        rawSelectedFrames,
        tolerance,
        customBgHex,
        manualOffsets,
        extractionWarnings,
      );
    }, 60);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tolerance, customBgHex, manualOffsets]);

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(runVideoPrompt);
    } catch {
      // Clipboard may be blocked in embedded iframe
    }
    soundFx.playSuccess();
    setPromptCopied(true);
    window.setTimeout(() => setPromptCopied(false), 2200);

    const record: PromptRecord = {
      id: `prompt-video-run-${Date.now()}`,
      missionId,
      targetType: 'character',
      title: `Видео бега на месте: ${passport.summary}`,
      fields: {
        style: passport.visualStyle,
        locationOrSubject: passport.summary,
        mood: passport.mood,
        details: `Фон: ${activeBgOption.label}; цвета героя: ${passport.colors}`,
      },
      finalText: runVideoPrompt,
      generatorService: 'flow',
      note: 'Промпт для создания короткого видео бега на месте (3–5 сек)',
      createdAt: new Date().toISOString(),
    };

    onUpdateProject((prev) => ({
      ...prev,
      prompts: [record, ...prev.prompts.slice(0, 24)],
    }));
  };

  const handleDownloadReferencePng = async () => {
    const idleRef = cfg.character.poses.idle;
    if (!idleRef) return;
    soundFx.playClick();
    await downloadCharacterSpriteRef(
      project.projectId,
      idleRef,
      `${sanitizeDownloadBaseName(cfg.character.name)}_reference.png`,
    );
  };

  const handleCancelProcessing = () => {
    if (abortControllerRef.current) {
      abortReasonRef.current = 'user_cancelled';
      abortControllerRef.current.abort('user_cancelled');
      abortControllerRef.current = null;
    }
    setIsProcessing(false);
    setProgressPercent(0);
    setProgressLabel('');
  };

  const processVideoFile = async (file: File) => {
    if (abortControllerRef.current) {
      abortReasonRef.current = 'replaced';
      abortControllerRef.current.abort('replaced');
    }
    abortReasonRef.current = null;
    const controller = new AbortController();
    abortControllerRef.current = controller;

    if (sourceVideoUrlRef.current) {
      URL.revokeObjectURL(sourceVideoUrlRef.current);
      sourceVideoUrlRef.current = null;
    }
    const nextUrl = URL.createObjectURL(file);
    sourceVideoUrlRef.current = nextUrl;
    setSourceVideoFile(file);
    setSourceVideoUrl(nextUrl);
    setUploadError(null);
    setIsProcessing(true);
    setProgressPercent(4);
    setProgressLabel('Проверяем видео…');

    const startedMs = performance.now();
    let activeStage: VideoProcessingStage = 'file_validation';
    let liveDiag: VideoProcessingDiagnostic = {
      runId: `vrun-${Date.now()}`,
      startedAt: new Date().toISOString(),
      currentStage: 'file_validation',
      stageDurationsMs: {},
      fileName: file.name || 'video',
      fileType: file.type || '(не указан)',
      fileSizeBytes: file.size || 0,
      extractedFrameCount: 0,
      nonEmptyFrameCount: 0,
      selectedFrameCount: 0,
      distinctFrameCount: 0,
      stopReason: 'unexpected_error',
    };
    setDiagnostic({ ...liveDiag });

    const commitDiag = (patch: Partial<VideoProcessingDiagnostic>) => {
      liveDiag = {
        ...liveDiag,
        ...patch,
        stageDurationsMs: {
          ...liveDiag.stageDurationsMs,
          ...(patch.stageDurationsMs || {}),
        },
      };
      setDiagnostic({ ...liveDiag });
    };

    try {
      const extracted = await extractCandidateFramesFromVideo(file, {
        signal: controller.signal,
        onProgress: (p) => {
          if (p.stage) activeStage = p.stage;
          setProgressPercent(p.percent);
          setProgressLabel(p.label);
          commitDiag({ currentStage: activeStage });
        },
        onTelemetry: (t) => {
          commitDiag({
            canPlayTypeResult: t.canPlayTypeResult ?? liveDiag.canPlayTypeResult,
            durationSec: t.durationSec ?? liveDiag.durationSec,
            videoWidth: t.videoWidth ?? liveDiag.videoWidth,
            videoHeight: t.videoHeight ?? liveDiag.videoHeight,
            videoReadyState: t.videoReadyState ?? liveDiag.videoReadyState,
            videoErrorCode: t.videoErrorCode !== undefined ? t.videoErrorCode : liveDiag.videoErrorCode,
            videoErrorMessage:
              t.videoErrorMessage !== undefined ? t.videoErrorMessage : liveDiag.videoErrorMessage,
            extractedFrameCount: t.extractedFrameCount ?? liveDiag.extractedFrameCount,
            nonEmptyFrameCount: t.nonEmptyFrameCount ?? liveDiag.nonEmptyFrameCount,
            stageDurationsMs: t.stageTimingsMs,
          });
        },
      });

      if (controller.signal.aborted) return;

      // Stage 6: Frame selection
      activeStage = 'frame_selection';
      const tSelStart = performance.now();
      setProgressPercent(78);
      setProgressLabel('Выбираем 6 разных фаз шага…');
      commitDiag({ currentStage: 'frame_selection' });

      const selection = selectDistinctRunFrames(
        extracted.candidates,
        VIDEO_RUN_CONFIG.targetFrameCount,
      );
      const selMs = Math.round(performance.now() - tSelStart);
      commitDiag({
        selectedFrameCount: selection.selectedFrames.length,
        distinctFrameCount: selection.distinctCount,
        averageFrameDiff: Number(selection.averageDiff.toFixed(4)),
        stageDurationsMs: { frame_selection: selMs },
      });

      if (selection.selectedFrames.length < 2 || selection.insufficientMotion) {
        throw new VideoProcessingError({
          stage: 'frame_selection',
          stopReason: 'insufficient_motion',
          userMessage: selection.warning || VIDEO_RUN_ERROR_MESSAGES.notEnoughDistinctFrames,
          technicalReason: `Only ${selection.distinctCount}/${VIDEO_RUN_CONFIG.targetFrameCount} distinct frames (avgDiff=${selection.averageDiff.toFixed(4)})`,
        });
      }

      // Stage 7 & 8 & 9: Background removal, alignment, preview generation
      activeStage = 'bg_removal';
      const tBgStart = performance.now();
      setProgressPercent(88);
      setProgressLabel('Убираем фон и выравниваем героя по земле…');
      commitDiag({ currentStage: 'bg_removal' });

      const initialOffsets = selection.selectedFrames.map(() => ({ dx: 0, dy: 0 }));
      const extraWarnings = [
        ...(extracted.lowResolutionWarning ? [extracted.lowResolutionWarning] : []),
        ...(selection.tooSimilar && selection.warning ? [selection.warning] : []),
      ];

      setRawSelectedFrames(selection.selectedFrames);
      setTolerance(VIDEO_RUN_CONFIG.defaultBgTolerance);
      setCustomBgHex(null);
      setManualOffsets(initialOffsets);
      setShowBgTools(false);
      setEyedropperActive(false);

      activeStage = 'frame_alignment';
      commitDiag({ currentStage: 'frame_alignment' });
      const normalized = await rebuildNormalizedPreviews(
        selection.selectedFrames,
        VIDEO_RUN_CONFIG.defaultBgTolerance,
        null,
        initialOffsets,
        extraWarnings,
      );
      const normMs = Math.round(performance.now() - tBgStart);

      if (controller.signal.aborted || !normalized) return;

      activeStage = 'preview_build';
      const avgOpaque =
        normalized.frames.reduce((acc, f) => acc + f.quality.bgRemoval.opaqueRatio, 0) /
        Math.max(1, normalized.frames.length);

      const previewChecks = normalized.frames.map((nf) =>
        analyzeCharacterRasterPixels(nf.rgba, nf.width, nf.height, nf.width, nf.height, {
          mimeType: 'image/png',
        }),
      );
      const failedReasons = Array.from(
        new Set(previewChecks.flatMap((c) => (!c.passed ? c.warnings : []))),
      );

      commitDiag({
        currentStage: 'preview_build',
        bgRemovalSummary: {
          detectedBgHex: normalized.detectedBgHex,
          isBgUniform: normalized.isBgUniform,
          hasHeroErosion: normalized.hasHeroErosion,
          hasEdgeResidue: normalized.hasEdgeResidue,
          avgOpaqueRatio: Number(avgOpaque.toFixed(3)),
        },
        transparencyCheckSummary: {
          totalChecked: previewChecks.length,
          passedCount: previewChecks.filter((c) => c.passed).length,
          failedReasons,
        },
        stageDurationsMs: {
          bg_removal: Math.round(normMs * 0.6),
          frame_alignment: Math.max(1, Math.round(normMs * 0.4)),
        },
      });

      if (normalized.hasClippingIssue && normalized.frames.every((f) => f.normalizedBounds.isEmpty)) {
        throw new VideoProcessingError({
          stage: 'frame_alignment',
          stopReason: 'clipped_or_invisible',
          userMessage: VIDEO_RUN_ERROR_MESSAGES.clipped,
          technicalReason: 'All normalized frames clipped or empty after bounds measurement',
        });
      }
      if (!normalized.isBgUniform && normalized.frames.every((f) => f.normalizedBounds.isEmpty)) {
        throw new VideoProcessingError({
          stage: 'bg_removal',
          stopReason: 'bg_removal_failed',
          userMessage: VIDEO_RUN_ERROR_MESSAGES.nonUniformBg,
          technicalReason: 'Non-uniform background left all normalized frames empty',
        });
      }

      commitDiag({
        finishedAt: new Date().toISOString(),
        totalDurationMs: Math.round(performance.now() - startedMs),
        stopReason: 'completed',
      });

      setProgressPercent(100);
      setProgressLabel('Готово!');
      setPreviewFrameIdx(0);
      setPreviewPlaying(true);
      setStage('review');
      soundFx.playSuccess();
    } catch (err) {
      const isAbort = err instanceof DOMException && err.name === 'AbortError';
      const abortKind = abortReasonRef.current;

      if (isAbort && (abortKind === 'replaced' || abortKind === 'unmount')) {
        // Silent teardown — never overwrite new run state or report bogus cancellation
        return;
      }

      if (isAbort && abortKind === 'user_cancelled') {
        commitDiag({
          finishedAt: new Date().toISOString(),
          totalDurationMs: Math.round(performance.now() - startedMs),
          stopReason: 'user_cancelled',
          userMessage: VIDEO_RUN_ERROR_MESSAGES.cancelled,
          technicalReason: 'Aborted manually by user click',
        });
        setUploadError(VIDEO_RUN_ERROR_MESSAGES.cancelled);
        return;
      }

      let resolvedStage: VideoProcessingStage = activeStage;
      let resolvedReason: VideoProcessingDiagnostic['stopReason'] = 'unexpected_error';
      let userMsg: string = VIDEO_RUN_ERROR_MESSAGES.extractionFailed;
      let techMsg = err instanceof Error ? err.message : String(err);

      if (err instanceof VideoProcessingError) {
        resolvedStage = err.stage;
        resolvedReason = err.stopReason;
        userMsg = err.userMessage;
        techMsg = err.technicalReason;
      } else if (isResourceExhaustionError(err)) {
        resolvedReason = 'insufficient_resources';
        userMsg = VIDEO_RUN_ERROR_MESSAGES.insufficientResources;
      } else if (err instanceof Error && err.message) {
        userMsg = err.message;
      }

      const stackTrace =
        err instanceof Error
          ? err.stack || err.message
          : String(err);

      const finalDiag: VideoProcessingDiagnostic = {
        ...liveDiag,
        finishedAt: new Date().toISOString(),
        currentStage: resolvedStage,
        totalDurationMs: Math.round(performance.now() - startedMs),
        stopReason: resolvedReason,
        userMessage: userMsg,
        technicalReason: techMsg,
        stackTrace,
      };
      setDiagnostic(finalDiag);
      console.error('[VideoRunAnimationPanel] Video processing failed:', {
        diagnostic: finalDiag,
        error: err,
        stack: stackTrace,
      });

      soundFx.playError();
      setUploadError(userMsg);
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setIsProcessing(false);
    }
  };

  const handleVideoDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (isProcessing) return;
    const f = e.dataTransfer.files?.[0];
    if (f) void processVideoFile(f);
  };

  const handleSwapFrame = async (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= rawSelectedFrames.length) return;
    soundFx.playClick();
    const nextRaw = [...rawSelectedFrames];
    const tmp = nextRaw[fromIdx];
    nextRaw[fromIdx] = nextRaw[toIdx];
    nextRaw[toIdx] = tmp;

    const nextOffsets = [...manualOffsets];
    const tmpOff = nextOffsets[fromIdx] || { dx: 0, dy: 0 };
    nextOffsets[fromIdx] = nextOffsets[toIdx] || { dx: 0, dy: 0 };
    nextOffsets[toIdx] = tmpOff;

    setRawSelectedFrames(nextRaw);
    setManualOffsets(nextOffsets);
    await rebuildNormalizedPreviews(nextRaw, tolerance, customBgHex, nextOffsets, extractionWarnings);
  };

  const handleNudgeFrame = (idx: number, dxDelta: number, dyDelta: number) => {
    soundFx.playClick();
    setManualOffsets((prev) =>
      prev.map((off, i) =>
        i === idx
          ? {
              dx: Math.max(-60, Math.min(60, off.dx + dxDelta)),
              dy: Math.max(-60, Math.min(60, off.dy + dyDelta)),
            }
          : off,
      ),
    );
  };

  const handleReplaceSingleFrameFile = async (file: File, targetIdx: number) => {
    try {
      const rgbaFrame = await imageFileToRgbaFrame(file);
      const nextRaw = [...rawSelectedFrames];
      nextRaw[targetIdx] = { ...rgbaFrame, timeSec: rawSelectedFrames[targetIdx]?.timeSec ?? targetIdx };
      const nextOffsets = [...manualOffsets];
      nextOffsets[targetIdx] = { dx: 0, dy: 0 };
      setRawSelectedFrames(nextRaw);
      setManualOffsets(nextOffsets);
      await rebuildNormalizedPreviews(nextRaw, tolerance, customBgHex, nextOffsets, extractionWarnings);
      soundFx.playSuccess();
    } catch (err) {
      soundFx.playError();
      setUploadError(err instanceof Error ? err.message : 'Не удалось заменить кадр.');
    }
  };

  const handleEyedropperClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = eyedropperCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = Math.max(0, Math.min(canvas.width - 1, Math.floor(((e.clientX - rect.left) / rect.width) * canvas.width)));
    const y = Math.max(0, Math.min(canvas.height - 1, Math.floor(((e.clientY - rect.top) / rect.height) * canvas.height)));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const px = ctx.getImageData(x, y, 1, 1).data;
    const hex = rgbToHex([px[0], px[1], px[2]]);
    setCustomBgHex(hex);
    setEyedropperActive(false);
    soundFx.playSuccess();
  };

  const handleSaveAnimation = async () => {
    if (!normResult || framePreviews.length < 2 || normResult.blockingError) return;
    setIsSaving(true);
    setUploadError(null);
    const tSaveStart = performance.now();
    try {
      const now = new Date().toISOString();
      const batchTs = Date.now();
      const frameRefs: string[] = [];
      const frameAssetIds: string[] = [];
      const newAssetRecords: Project['assets'] = [];
      const frameChecks: Array<ReturnType<typeof analyzeCharacterRasterPixels>> = [];

      for (let i = 0; i < framePreviews.length; i++) {
        const preview = framePreviews[i];
        const nf = normResult.frames[i];
        const assetId = `run-video-${batchTs}-${i + 1}`;
        await saveAssetBlob(project.projectId, assetId, preview.file, preview.file.name);

        const techCheck = analyzeCharacterRasterPixels(
          nf.rgba,
          nf.width,
          nf.height,
          nf.width,
          nf.height,
          {
            fileName: preview.file.name,
            mimeType: 'image/png',
          },
        );
        frameChecks.push(techCheck);
        frameRefs.push(`blob:${assetId}`);
        frameAssetIds.push(assetId);
        newAssetRecords.push({
          assetId,
          fileName: preview.file.name,
          mimeType: 'image/png',
          size: preview.file.size,
          width: nf.width,
          height: nf.height,
          hasAlpha: techCheck.hasAlpha,
          alphaRatio: techCheck.alphaRatio,
          purpose: 'character',
          label: `Бег из видео · Кадр ${i + 1}`,
          createdAt: now,
        });
        void syncSingleProjectAssetToLibrary({
          project,
          assetId,
          category: 'characters',
          title: `Бег из видео · Кадр ${i + 1}`,
          tags: ['герой', 'анимация', 'бег'],
          purpose: 'character',
          materialRole: 'character',
          blob: preview.file,
          fileName: preview.file.name,
          width: nf.width,
          height: nf.height,
          hasAlpha: techCheck.hasAlpha,
          source: 'user-upload',
        }).catch(() => {});
      }

      const runARef = frameRefs[0];
      const oppositeIdx = frameRefs.length >= 4 ? 3 : frameRefs.length - 1;
      const runBRef = frameRefs[oppositeIdx] || frameRefs[0];
      const runAMeta: PoseSlotMeta = {
        status: 'verified',
        identityConfirmed: true,
        technicalCheck: frameChecks[0],
        updatedAt: now,
        source: 'video-run',
      };
      const runBMeta: PoseSlotMeta = {
        status: 'verified',
        identityConfirmed: true,
        technicalCheck: frameChecks[oppositeIdx] || frameChecks[0],
        updatedAt: now,
        source: 'video-run',
      };

      const combinedWarnings = Array.from(
        new Set([...extractionWarnings, ...(normResult.warnings || [])]),
      );

      onUpdateProject((prev) => {
        // Keep previously non-video character assets & replace previous video-run batch records
        const oldVideoIds = new Set(prev.runnerGame.character.runVideoMeta?.frameAssetIds || []);
        const keptAssets = prev.assets.filter((a) => !oldVideoIds.has(a.assetId));

        return {
          ...prev,
          assets: [...newAssetRecords, ...keptAssets],
          runnerGame: {
            ...prev.runnerGame,
            character: {
              ...prev.runnerGame.character,
              singlePoseMode: false,
              runFrames: frameRefs,
              runVideoMeta: {
                source: 'video',
                fps: previewFps,
                bgColorHex: customBgHex || normResult.detectedBgHex,
                updatedAt: now,
                warnings: combinedWarnings,
                frameAssetIds,
              },
              poses: {
                ...prev.runnerGame.character.poses,
                runA: runARef,
                runB: runBRef,
              },
              poseWorkflow: {
                ...(prev.runnerGame.character.poseWorkflow || {}),
                runA: runAMeta,
                runB: runBMeta,
              },
            },
          },
          achievements: unlockAchievementOnce(
            unlockAchievementOnce(prev.achievements, 'my-hero', prev.activeMissionId),
            'hero-alive',
            'mission-02',
          ),
          buildEvents: appendBuildEvent(
            prev.buildEvents,
            'Создана анимация бега из видео (6 кадров)',
            `Извлечены 6 прозрачных кадров бега (${previewFps} кадров/с) и выровнены по общей линии земли.`,
          ),
        };
      });

      setDiagnostic((prev) =>
        prev
          ? {
              ...prev,
              currentStage: 'save_assets',
              stopReason: 'completed',
              stageDurationsMs: {
                ...prev.stageDurationsMs,
                save_assets: Math.round(performance.now() - tSaveStart),
              },
              transparencyCheckSummary: {
                totalChecked: frameChecks.length,
                passedCount: frameChecks.filter((c) => c.passed).length,
                failedReasons: Array.from(
                  new Set(frameChecks.flatMap((c) => (!c.passed ? c.warnings : []))),
                ),
              },
            }
          : prev,
      );

      soundFx.playSuccess();
      onSaved?.();
    } catch (err) {
      const resourceErr = isResourceExhaustionError(err);
      const userMsg = resourceErr
        ? VIDEO_RUN_ERROR_MESSAGES.insufficientResources
        : VIDEO_RUN_ERROR_MESSAGES.saveFailed;
      const stack = err instanceof Error ? err.stack || err.message : String(err);
      setDiagnostic((prev) =>
        prev
          ? {
              ...prev,
              currentStage: 'save_assets',
              stopReason: resourceErr ? 'insufficient_resources' : 'save_failed',
              userMessage: userMsg,
              technicalReason: err instanceof Error ? err.message : String(err),
              stackTrace: stack,
            }
          : prev,
      );
      console.error('[VideoRunAnimationPanel] Failed to save video run frames:', err);
      soundFx.playError();
      setUploadError(userMsg);
    } finally {
      setIsSaving(false);
    }
  };

  const combinedWarnings = useMemo(() => {
    const list = [...extractionWarnings, ...(normResult?.warnings || [])];
    return Array.from(new Set(list));
  }, [extractionWarnings, normResult]);

  const activePreviewFrame = framePreviews[previewFrameIdx % Math.max(1, framePreviews.length)];

  return (
    <div className="rounded-3xl border-2 border-[#20B5A7]/50 bg-white p-4 sm:p-6 space-y-5 shadow-sm">
      {/* Header & Simple 3-Step Indicator (zero technical jargon) */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#EDF3F2]">
        <div className="space-y-1">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[#168E86]">
            Анимация бега из короткого видео
          </div>
          <h3 className="font-display font-extrabold text-lg sm:text-xl text-[#263D45]">
            {stage === 'prep'
              ? 'Шаг 1. Подготовь видео с бегущим героем'
              : stage === 'upload'
                ? 'Шаг 2. Загрузи видео с бегущим героем'
                : 'Шаг 3. Посмотри, как твой герой ожил!'}
          </h3>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-xl bg-[#F4F8F7] border border-[#DFE9E7] p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                if (!isProcessing) setStage('prep');
              }}
              className={`px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors ${
                stage === 'prep' ? 'bg-white text-[#168E86] shadow-xs' : 'text-[#667D82]'
              }`}
            >
              1. Видео
            </button>
            <button
              type="button"
              onClick={() => {
                if (!isProcessing) setStage('upload');
              }}
              className={`px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors ${
                stage === 'upload' ? 'bg-white text-[#168E86] shadow-xs' : 'text-[#667D82]'
              }`}
            >
              2. Загрузка
            </button>
            <button
              type="button"
              disabled={framePreviews.length === 0 || isProcessing}
              onClick={() => setStage('review')}
              className={`px-2.5 py-1.5 rounded-lg transition-colors ${
                stage === 'review'
                  ? 'bg-white text-[#168E86] shadow-xs cursor-pointer'
                  : framePreviews.length > 0
                    ? 'text-[#667D82] cursor-pointer'
                    : 'text-[#A0B3B8] cursor-not-allowed'
              }`}
            >
              3. Проверка
            </button>
          </div>

          {onCancel && (
            <button
              type="button"
              onClick={() => {
                handleCancelProcessing();
                onCancel();
              }}
              aria-label="Закрыть режим создания из видео"
              className="w-9 h-9 rounded-xl border border-[#DFE9E7] bg-white hover:bg-[#F4F8F7] text-[#4C656C] inline-flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* STAGE 1: VIDEO PREPARATION */}
      {stage === 'prep' && (
        <div className="space-y-5">
          {/* Visual Do / Don't Guide */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 rounded-2xl border border-[#20B5A7]/40 bg-[#EAF8F6]/60 p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-extrabold text-[#116E67]">
                <CheckCircle2 className="w-4 h-4 text-[#20B5A7] shrink-0" />
                <span>Какое видео сработает лучше всего (3–5 секунд)</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[#263D45]">
                <div className="rounded-xl bg-white border border-[#DFE9E7] p-3 space-y-1.5">
                  <div className="font-extrabold text-[#168E86]">Движение и ракурс</div>
                  <ul className="space-y-1 text-[#4C656C] list-disc pl-4">
                    <li>Герой бежит на месте в центре кадра</li>
                    <li>Смотрит в одну сторону (в профиль вправо)</li>
                    <li>Не убегает с экрана и не меняет размер</li>
                    <li>Одинаковая одежда, лицо и детали</li>
                  </ul>
                </div>

                <div className="rounded-xl bg-white border border-[#DFE9E7] p-3 space-y-1.5">
                  <div className="font-extrabold text-[#168E86]">Камера и фон</div>
                  <ul className="space-y-1 text-[#4C656C] list-disc pl-4">
                    <li>Камера стоит неподвижно</li>
                    <li>Видны голова, руки и ноги целиком</li>
                    <li>Ровный однотонный контрастный фон</li>
                    <li>Без предметов, надписей и других фигур</li>
                  </ul>
                </div>
              </div>
            </div>

            {/* Visual comparison mini diagram */}
            <div className="lg:col-span-5 grid grid-cols-2 gap-2.5">
              <div className="rounded-2xl border border-[#20B5A7]/50 bg-[#EAF8F6]/40 p-3 flex flex-col justify-between gap-2">
                <div className="text-[11px] font-extrabold text-[#168E86]">Так отлично ✓</div>
                <div
                  className="h-28 rounded-xl border border-[#20B5A7]/30 flex flex-col items-center justify-center relative overflow-hidden"
                  style={{ backgroundColor: activeBgOption.hex }}
                >
                  <svg viewBox="0 0 80 80" className="w-16 h-16 drop-shadow-sm" aria-hidden="true">
                    <circle cx="42" cy="18" r="9" fill="#FFFFFF" stroke="#263D45" strokeWidth="2.5" />
                    <path
                      d="M39 27 L42 46 M42 33 L54 38 M42 33 L30 41 M42 46 L52 63 M42 46 L31 61"
                      stroke="#263D45"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                      fill="none"
                    />
                  </svg>
                  <span className="absolute bottom-1 right-1.5 text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-white/85 text-[#263D45]">
                    → 3–5 сек
                  </span>
                </div>
                <div className="text-[11px] text-[#4C656C] leading-snug">
                  Целиком в кадре, однотонный фон, бег на месте вправо
                </div>
              </div>

              <div className="rounded-2xl border border-[#E05232]/40 bg-[#FFF4F1]/60 p-3 flex flex-col justify-between gap-2">
                <div className="text-[11px] font-extrabold text-[#B54325]">Так не подойдёт ✕</div>
                <div className="h-28 rounded-xl border border-[#E05232]/30 bg-gradient-to-b from-[#BCE3C5] to-[#7DA87B] flex items-end justify-end relative overflow-hidden p-1">
                  <svg viewBox="0 0 80 80" className="w-14 h-14 translate-x-3 translate-y-2 opacity-80" aria-hidden="true">
                    <circle cx="45" cy="24" r="10" fill="#5D875B" stroke="#263D45" strokeWidth="2.5" />
                    <path
                      d="M44 34 L46 58 M45 40 L60 36"
                      stroke="#263D45"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                      fill="none"
                    />
                  </svg>
                  <span className="absolute top-1.5 left-1.5 text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-white/90 text-[#B54325]">
                    Обрезан / пейзаж
                  </span>
                </div>
                <div className="text-[11px] text-[#7E2D18] leading-snug">
                  Герой сливается с фоном, убегает или обрезан по краю
                </div>
              </div>
            </div>
          </div>

          {/* Smart Contrasting Background Selection */}
          <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-extrabold text-[#263D45]">
                  Цвет фона для видео (подобран автоматически под цвета твоего героя)
                </div>
                <div className="text-[11px] text-[#667D82]">
                  Палитра героя: <strong className="text-[#263D45]">{passport.colors}</strong> · Рекомендуется:{' '}
                  <strong className="text-[#168E86]">{recommendedBg.label}</strong>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {VIDEO_BG_COLOR_OPTIONS.map((opt) => {
                const isSelected = opt.id === activeBgOption.id;
                const isRec = opt.id === recommendedBg.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      setSelectedBgId(opt.id);
                    }}
                    className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-white border-[#20B5A7] ring-2 ring-[#20B5A7]/30 text-[#263D45]'
                        : 'bg-white border-[#DFE9E7] text-[#4C656C] hover:border-[#20B5A7]/60'
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded-md border border-black/15 shrink-0"
                      style={{ backgroundColor: opt.hex }}
                    />
                    <span>{opt.label}</span>
                    {isRec && (
                      <span className="text-[10px] font-extrabold text-[#168E86]">
                        · Совет
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Auto-generated Prompt from Game Brief */}
          <div className="rounded-2xl bg-[#F4F8F7] border border-[#DFE9E7] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-extrabold text-[#263D45]">
                Готовый базовый промпт для видео «бег на месте»
              </div>
              {cfg.character.poses.idle && (
                <button
                  type="button"
                  data-testid="video-run-download-reference-btn"
                  onClick={() => void handleDownloadReferencePng()}
                  className="min-h-[36px] px-3 py-1 rounded-xl bg-white border border-[#20B5A7] text-[#168E86] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Скачать картинку героя для референса</span>
                </button>
              )}
            </div>

            <textarea
              readOnly
              rows={4}
              value={runVideoPrompt}
              aria-label="Промпт для создания видео с бегущим героем"
              className="w-full p-3 rounded-xl border border-[#DFE9E7] bg-white text-xs text-[#263D45] leading-relaxed focus:outline-none"
            />

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => void handleCopyPrompt()}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {promptCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{promptCopied ? 'Промпт скопирован!' : 'Скопировать промпт'}</span>
              </button>

              <a
                href="https://labs.google/fx/tools/flow"
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-4 py-2 rounded-xl bg-white border-2 border-[#20B5A7] hover:bg-[#EAF8F6] text-[#116E67] text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5"
              >
                <span>Открыть генератор</span>
                <ExternalLink className="w-4 h-4" />
              </a>

              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setStage('upload');
                }}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-[#9679DD] hover:bg-[#7D60C5] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer ml-auto"
              >
                <Film className="w-4 h-4" />
                <span>У меня уже есть видео</span>
              </button>
            </div>

            <p className="text-[11px] text-[#667D82] leading-snug">
              В Google Flow можно прикрепить картинку героя и создать короткое видео (3–5 секунд) в формате MP4 или WebM. Если видео не удаётся создать в одном сервисе, подойдёт любой видеогенератор, который умеет сохранять видео в MP4 или WebM.
            </p>
          </div>
        </div>
      )}

      {/* STAGE 2: VIDEO UPLOAD & EXTRACTION */}
      {stage === 'upload' && (
        <div className="space-y-4">
          <input
            ref={videoInputRef}
            type="file"
            accept="video/mp4,video/webm,video/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void processVideoFile(f);
              e.target.value = '';
            }}
          />

          <div
            onDragOver={(e) => {
              e.preventDefault();
              if (!isProcessing) setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleVideoDrop}
            className={`rounded-3xl border-2 border-dashed p-6 sm:p-8 text-center space-y-3 transition-colors ${
              isDragging
                ? 'border-[#20B5A7] bg-[#EAF8F6]'
                : 'border-[#BFD6D2] bg-[#F8FBFA] hover:border-[#20B5A7]'
            }`}
          >
            <div className="w-14 h-14 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/30 flex items-center justify-center mx-auto text-[#168E86]">
              <Film className="w-7 h-7" />
            </div>

            <div className="space-y-1">
              <div className="font-display font-extrabold text-base sm:text-lg text-[#263D45]">
                Загрузи видео с бегущим героем
              </div>
              <p className="text-xs text-[#667D82] max-w-md mx-auto">
                Перетащи файл сюда или выбери на компьютере. Формат MP4 или WebM, рекомендуемая длина — 3–5 секунд.
              </p>
            </div>

            {!isProcessing ? (
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => videoInputRef.current?.click()}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>Выбрать видеофайл</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStage('prep')}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white border border-[#DFE9E7] text-xs font-bold text-[#4C656C] cursor-pointer"
                >
                  Вернуться к инструкции
                </button>
              </div>
            ) : (
              <div className="max-w-md mx-auto space-y-2.5 pt-2">
                <div className="flex items-center justify-between text-xs font-extrabold text-[#168E86]">
                  <span className="inline-flex items-center gap-1.5">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{progressLabel || 'Готовим кадры…'}</span>
                  </span>
                  <span className="tabular-nums">{progressPercent}%</span>
                </div>
                <div className="h-3 rounded-full bg-[#DFE9E7] overflow-hidden">
                  <div
                    className="h-full bg-[#20B5A7] transition-all duration-200"
                    style={{ width: `${Math.max(4, progressPercent)}%` }}
                  />
                </div>
                <button
                  type="button"
                  onClick={handleCancelProcessing}
                  className="min-h-[38px] px-4 py-1.5 rounded-xl bg-white border border-[#E05232]/50 text-[#B54325] text-xs font-bold cursor-pointer"
                >
                  Отменить
                </button>
              </div>
            )}
          </div>

          {sourceVideoUrl && (
            <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-3 flex flex-wrap items-center gap-4">
              <video
                src={sourceVideoUrl}
                controls
                muted
                loop
                playsInline
                className="w-44 h-28 rounded-xl bg-black object-contain shrink-0"
              />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="text-xs font-extrabold text-[#263D45] truncate">
                  {sourceVideoFile?.name || 'Загруженное видео'}
                </div>
                <div className="text-[11px] text-[#667D82]">
                  {sourceVideoFile
                    ? `${(sourceVideoFile.size / (1024 * 1024)).toFixed(2)} МБ`
                    : ''}
                </div>
                {!isProcessing && (
                  <button
                    type="button"
                    onClick={() => {
                      if (sourceVideoFile) void processVideoFile(sourceVideoFile);
                    }}
                    className="min-h-[34px] px-3 py-1 rounded-lg bg-white border border-[#20B5A7] text-[#168E86] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Повторить обработку</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {uploadError && (
            <div className="rounded-2xl border border-[#E05232]/50 bg-[#FFF4F1] p-4 space-y-2 text-xs text-[#7E2D18]">
              <div className="flex items-start gap-2 font-extrabold">
                <AlertTriangle className="w-4 h-4 text-[#E05232] shrink-0 mt-0.5" />
                <span>{uploadError}</span>
              </div>
              <div className="text-[11px] text-[#4C656C]">
                Твои предыдущие сохранённые позы героя остались без изменений. Попробуй другое видео или выбери позы вручную.
              </div>
            </div>
          )}

          {diagnostic && !isProcessing && (
            <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] overflow-hidden">
              <button
                type="button"
                onClick={() => setMentorDiagOpen((v) => !v)}
                className="w-full px-4 py-2.5 flex items-center justify-between gap-2 text-xs font-bold text-[#4C656C] hover:text-[#263D45] cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
                  <Wrench className="w-3.5 h-3.5 text-[#667D82]" />
                  <span>Диагностика для наставника</span>
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-[#667D82] transition-transform ${mentorDiagOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {mentorDiagOpen && (
                <div className="px-4 pb-3 pt-2 border-t border-[#DFE9E7] text-[11px] text-[#4C656C] space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 tabular-nums">
                    <div>
                      <span className="font-bold text-[#263D45]">Этап:</span>{' '}
                      {VIDEO_STAGE_LABELS[diagnostic.currentStage]}
                    </div>
                    <div>
                      <span className="font-bold text-[#263D45]">Причина остановки:</span>{' '}
                      {diagnostic.stopReason}
                    </div>
                    <div>
                      <span className="font-bold text-[#263D45]">Файл:</span>{' '}
                      {diagnostic.fileName} ({(diagnostic.fileSizeBytes / (1024 * 1024)).toFixed(2)} МБ)
                    </div>
                    <div>
                      <span className="font-bold text-[#263D45]">MIME / Кодек:</span>{' '}
                      {diagnostic.fileType} · {diagnostic.canPlayTypeResult || '—'}
                    </div>
                    <div>
                      <span className="font-bold text-[#263D45]">Параметры видео:</span>{' '}
                      {diagnostic.videoWidth && diagnostic.videoHeight
                        ? `${diagnostic.videoWidth}×${diagnostic.videoHeight}`
                        : '—'}{' '}
                      ·{' '}
                      {typeof diagnostic.durationSec === 'number'
                        ? `${diagnostic.durationSec.toFixed(2)} с`
                        : '—'}
                    </div>
                    <div>
                      <span className="font-bold text-[#263D45]">readyState / error:</span>{' '}
                      {diagnostic.videoReadyState ?? '—'} /{' '}
                      {diagnostic.videoErrorCode ?? 'нет'}
                      {diagnostic.videoErrorMessage ? ` (${diagnostic.videoErrorMessage})` : ''}
                    </div>
                    <div>
                      <span className="font-bold text-[#263D45]">Кадры (извл./непуст./выбр./разн.):</span>{' '}
                      {diagnostic.extractedFrameCount} / {diagnostic.nonEmptyFrameCount} /{' '}
                      {diagnostic.selectedFrameCount} / {diagnostic.distinctFrameCount}
                    </div>
                    <div>
                      <span className="font-bold text-[#263D45]">Удаление фона:</span>{' '}
                      {diagnostic.bgRemovalSummary
                        ? `${diagnostic.bgRemovalSummary.detectedBgHex} (ровный: ${diagnostic.bgRemovalSummary.isBgUniform ? 'да' : 'нет'}, альфа: ${Math.round(diagnostic.bgRemovalSummary.avgOpaqueRatio * 100)}%)`
                        : '—'}
                    </div>
                    <div>
                      <span className="font-bold text-[#263D45]">Проверка прозрачности:</span>{' '}
                      {diagnostic.transparencyCheckSummary
                        ? `${diagnostic.transparencyCheckSummary.passedCount}/${diagnostic.transparencyCheckSummary.totalChecked}`
                        : '—'}
                    </div>
                  </div>
                  {Object.keys(diagnostic.stageDurationsMs).length > 0 && (
                    <div className="text-[11px] tabular-nums">
                      <span className="font-bold text-[#263D45]">Время этапов (мс):</span>{' '}
                      {Object.entries(diagnostic.stageDurationsMs)
                        .map(([st, ms]) => `${st}: ${ms}`)
                        .join(' · ')}
                      {typeof diagnostic.totalDurationMs === 'number'
                        ? ` · всего: ${diagnostic.totalDurationMs} мс`
                        : ''}
                    </div>
                  )}
                  {diagnostic.technicalReason && (
                    <div className="rounded-lg bg-white border border-[#DFE9E7] px-2.5 py-1.5 font-mono text-[10px] text-[#7E2D18] break-words">
                      {diagnostic.technicalReason}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* STAGE 3: ANIMATION REVIEW & CONFIRMATION */}
      {stage === 'review' && (
        <div className="space-y-5">
          <p className="text-sm font-semibold text-[#263D45]">
            Посмотри, как твой герой ожил! Проверь, что он не меняет размер и не прыгает по экрану.
          </p>

          {/* Diagnostic quality warnings (friendly non-technical messages) */}
          {(combinedWarnings.length > 0 || normResult?.blockingError) && (
            <div
              className={`rounded-2xl border p-3.5 space-y-2 text-xs ${
                normResult?.blockingError
                  ? 'border-[#E05232]/60 bg-[#FFF4F1] text-[#7E2D18]'
                  : 'border-[#F3C54A] bg-[#FFF9E8] text-[#6E5109]'
              }`}
            >
              <div className="flex items-start gap-2 font-extrabold">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  {normResult?.blockingError && <div>{normResult.blockingError}</div>}
                  {combinedWarnings.map((w) => (
                    <div key={w}>{w}</div>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => setShowBgTools(true)}
                  className="min-h-[34px] px-3 py-1 rounded-lg bg-white border border-current/25 font-bold cursor-pointer"
                >
                  Поправить очистку фона
                </button>
                <button
                  type="button"
                  onClick={() => setStage('upload')}
                  className="min-h-[34px] px-3 py-1 rounded-lg bg-white border border-current/25 font-bold cursor-pointer"
                >
                  Заменить видео
                </button>
              </div>
            </div>
          )}

          {/* Large Animated Preview + Controls */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <div className="lg:col-span-6 rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-4 flex flex-col items-center justify-between gap-3">
              <div
                className="w-full h-56 rounded-2xl border border-[#DFE9E7] flex items-end justify-center relative overflow-hidden p-4"
                style={{
                  backgroundImage:
                    'linear-gradient(45deg, #EEF3F2 25%, transparent 25%), linear-gradient(-45deg, #EEF3F2 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #EEF3F2 75%), linear-gradient(-45deg, transparent 75%, #EEF3F2 75%)',
                  backgroundSize: '20px 20px',
                  backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
                  backgroundColor: '#FFFFFF',
                }}
              >
                {activePreviewFrame && (
                  <img
                    src={activePreviewFrame.dataUrl}
                    alt={`Предпросмотр анимации бега — кадр ${previewFrameIdx + 1}`}
                    className="max-h-44 w-auto object-contain select-none"
                  />
                )}
                {showGroundLine && (
                  <div
                    className="absolute left-4 right-4 bottom-4 h-0.5 bg-[#20B5A7]"
                    title="Линия земли"
                  />
                )}
                <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-white/90 border border-[#DFE9E7] text-[11px] font-extrabold text-[#263D45] tabular-nums">
                  Кадр {previewFrameIdx + 1} из {framePreviews.length}
                </div>
              </div>

              <div className="w-full flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewPlaying((v) => !v)}
                    className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {previewPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    <span>{previewPlaying ? 'Пауза' : 'Играть'}</span>
                  </button>

                  <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[#4C656C] cursor-pointer px-2">
                    <input
                      type="checkbox"
                      checked={showGroundLine}
                      onChange={(e) => setShowGroundLine(e.target.checked)}
                      className="accent-[#20B5A7]"
                    />
                    <span>Линия земли</span>
                  </label>
                </div>

                <label className="flex items-center gap-2 text-xs font-bold text-[#263D45] tabular-nums">
                  <span>Скорость: {previewFps} к/с</span>
                  <input
                    type="range"
                    min={VIDEO_RUN_CONFIG.minFps}
                    max={VIDEO_RUN_CONFIG.maxFps}
                    value={previewFps}
                    onChange={(e) => setPreviewFps(Number(e.target.value))}
                    className="w-24 accent-[#20B5A7]"
                  />
                </label>
              </div>
            </div>

            {/* Right Controls: Reprocess, Bg Adjustment & Original Video Check */}
            <div className="lg:col-span-6 rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-4 space-y-3 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#263D45]">
                    Настройка прозрачности и положения
                  </span>
                  <div className="flex items-center gap-2">
                    {sourceVideoUrl && (
                      <button
                        type="button"
                        onClick={() => setShowSourceClipModal((v) => !v)}
                        className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white border border-[#DFE9E7] text-[11px] font-bold text-[#4C656C] cursor-pointer"
                      >
                        {showSourceClipModal ? 'Скрыть исходное видео' : 'Исходное видео'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowBgTools((v) => !v)}
                      className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white border border-[#20B5A7] text-[11px] font-bold text-[#168E86] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>{showBgTools ? 'Свернуть фон' : 'Поправить фон'}</span>
                    </button>
                  </div>
                </div>

                {showSourceClipModal && sourceVideoUrl && (
                  <video
                    src={sourceVideoUrl}
                    controls
                    muted
                    loop
                    playsInline
                    className="w-full h-32 rounded-xl bg-black object-contain"
                  />
                )}

                {showBgTools ? (
                  <div className="rounded-xl bg-white border border-[#DFE9E7] p-3 space-y-3">
                    <label className="block space-y-1 text-xs">
                      <div className="flex justify-between font-bold text-[#263D45]">
                        <span>Мягкость удаления фона</span>
                        <span className="tabular-nums">{tolerance}</span>
                      </div>
                      <input
                        type="range"
                        min={VIDEO_RUN_CONFIG.minBgTolerance}
                        max={VIDEO_RUN_CONFIG.maxBgTolerance}
                        value={tolerance}
                        onChange={(e) => setTolerance(Number(e.target.value))}
                        className="w-full accent-[#20B5A7]"
                      />
                    </label>

                    <div className="space-y-1.5">
                      <div className="text-[11px] font-bold text-[#4C656C]">
                        Цвет фона для удаления (автоопределён: {normResult?.detectedBgHex || '#FFFFFF'})
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {VIDEO_BG_COLOR_OPTIONS.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setCustomBgHex(opt.hex)}
                            title={opt.label}
                            className={`w-7 h-7 rounded-lg border cursor-pointer ${
                              customBgHex === opt.hex
                                ? 'border-[#20B5A7] ring-2 ring-[#20B5A7]/40'
                                : 'border-black/15'
                            }`}
                            style={{ backgroundColor: opt.hex }}
                          />
                        ))}
                        <input
                          type="color"
                          aria-label="Выбрать точный цвет фона"
                          value={customBgHex || normResult?.detectedBgHex || '#18D848'}
                          onChange={(e) => setCustomBgHex(e.target.value.toUpperCase())}
                          className="w-8 h-7 rounded cursor-pointer border border-[#DFE9E7]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setEyedropperFrameIdx(previewFrameIdx);
                            setEyedropperActive((v) => !v);
                          }}
                          className="min-h-[30px] px-2.5 py-1 rounded-lg bg-[#EAF8F6] border border-[#20B5A7] text-[11px] font-bold text-[#168E86] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Pipette className="w-3 h-3" />
                          <span>Указать цвет на кадре</span>
                        </button>
                        {customBgHex && (
                          <button
                            type="button"
                            onClick={() => setCustomBgHex(null)}
                            className="text-[11px] font-bold text-[#667D82] underline cursor-pointer px-1"
                          >
                            Авто
                          </button>
                        )}
                      </div>
                    </div>

                    {eyedropperActive && (
                      <div className="space-y-1.5 pt-1">
                        <div className="text-[11px] font-bold text-[#168E86]">
                          Нажми на цвет фона на кадре ниже:
                        </div>
                        <canvas
                          ref={eyedropperCanvasRef}
                          onClick={handleEyedropperClick}
                          className="max-h-36 w-auto rounded-lg border border-[#20B5A7] cursor-crosshair mx-auto"
                        />
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-[#4C656C] leading-relaxed">
                    Мы автоматически выбрали 6 разных фаз бега, сделали фон прозрачным и поставили героя на одну линию земли. Ниже ты можешь поменять кадры местами, заменить любой кадр или чуть поправить его высоту.
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#DFE9E7]">
                <button
                  type="button"
                  onClick={() => {
                    if (sourceVideoFile) {
                      setStage('upload');
                      void processVideoFile(sourceVideoFile);
                    } else {
                      setStage('upload');
                    }
                  }}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white border border-[#DFE9E7] hover:border-[#20B5A7] text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Повторить обработку</span>
                </button>

                <button
                  type="button"
                  onClick={() => setStage('upload')}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white border border-[#DFE9E7] hover:border-[#20B5A7] text-xs font-bold text-[#4C656C] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Другое видео</span>
                </button>
              </div>
            </div>
          </div>

          {/* 6 Extracted Frame Cards with Reorder, Individual PNG Replacement & Foot Nudge */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#263D45]">
                6 кадров бега ({normResult?.frames[0]?.width ?? 0}×{normResult?.frames[0]?.height ?? 0} PNG с прозрачным фоном)
              </span>
              <span className="text-[11px] text-[#667D82]">
                Можно поменять порядок, сдвинуть кадр или загрузить свой PNG в любой слот
              </span>
            </div>

            <input
              ref={frameReplaceInputRef}
              type="file"
              accept="image/png,image/webp,image/jpeg"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleReplaceSingleFrameFile(f, replaceTargetIndex);
                e.target.value = '';
              }}
            />

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {framePreviews.map((fp, idx) => {
                const isActiveTick = previewFrameIdx === idx;
                const off = manualOffsets[idx] || { dx: 0, dy: 0 };
                return (
                  <div
                    key={idx}
                    className={`rounded-2xl border p-2.5 space-y-2 bg-white transition-colors ${
                      isActiveTick ? 'border-[#20B5A7] ring-1 ring-[#20B5A7]/40' : 'border-[#DFE9E7]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] font-extrabold text-[#263D45]">
                      <span>Кадр {idx + 1}</span>
                      {(off.dx !== 0 || off.dy !== 0) && (
                        <button
                          type="button"
                          onClick={() => handleNudgeFrame(idx, -off.dx, -off.dy)}
                          className="text-[10px] text-[#168E86] underline cursor-pointer"
                        >
                          Сброс
                        </button>
                      )}
                    </div>

                    <div
                      onClick={() => {
                        setPreviewPlaying(false);
                        setPreviewFrameIdx(idx);
                      }}
                      className="h-24 rounded-xl border border-[#EDF3F2] flex items-end justify-center p-1.5 cursor-pointer relative"
                      style={{
                        backgroundImage:
                          'linear-gradient(45deg, #F0F5F4 25%, transparent 25%), linear-gradient(-45deg, #F0F5F4 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #F0F5F4 75%), linear-gradient(-45deg, transparent 75%, #F0F5F4 75%)',
                        backgroundSize: '14px 14px',
                        backgroundPosition: '0 0, 0 7px, 7px -7px, -7px 0',
                      }}
                    >
                      <img
                        src={fp.dataUrl}
                        alt={`Кадр бега ${idx + 1}`}
                        className="max-h-20 w-auto object-contain"
                      />
                      <div className="absolute left-1.5 right-1.5 bottom-1 h-0.5 bg-[#20B5A7]/70" />
                    </div>

                    {fp.warnings.length > 0 && (
                      <div className="text-[10px] font-bold text-[#8A6108] leading-tight">
                        {fp.warnings[0]}
                      </div>
                    )}

                    {/* Reorder & Nudge Controls */}
                    <div className="flex items-center justify-between gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => void handleSwapFrame(idx, idx - 1)}
                        title="Передвинуть левее"
                        className="w-7 h-7 rounded-lg border border-[#DFE9E7] disabled:opacity-35 hover:border-[#20B5A7] inline-flex items-center justify-center cursor-pointer"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                      </button>

                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => handleNudgeFrame(idx, 0, -4)}
                          title="Чуть выше"
                          className="w-6 h-7 rounded-md border border-[#DFE9E7] hover:border-[#20B5A7] inline-flex items-center justify-center cursor-pointer"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleNudgeFrame(idx, 0, 4)}
                          title="Чуть ниже"
                          className="w-6 h-7 rounded-md border border-[#DFE9E7] hover:border-[#20B5A7] inline-flex items-center justify-center cursor-pointer"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                      </div>

                      <button
                        type="button"
                        disabled={idx === framePreviews.length - 1}
                        onClick={() => void handleSwapFrame(idx, idx + 1)}
                        title="Передвинуть правее"
                        className="w-7 h-7 rounded-lg border border-[#DFE9E7] disabled:opacity-35 hover:border-[#20B5A7] inline-flex items-center justify-center cursor-pointer"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setReplaceTargetIndex(idx);
                        frameReplaceInputRef.current?.click();
                      }}
                      className="w-full min-h-[30px] px-2 py-1 rounded-lg bg-[#F4F8F7] hover:bg-[#EAF8F6] border border-[#DFE9E7] text-[11px] font-bold text-[#263D45] cursor-pointer"
                    >
                      Заменить кадр
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {uploadError && (
            <div className="rounded-2xl border border-[#E05232]/50 bg-[#FFF4F1] p-4 space-y-1.5 text-xs text-[#7E2D18]">
              <div className="flex items-start gap-2 font-extrabold">
                <AlertTriangle className="w-4 h-4 text-[#E05232] shrink-0 mt-0.5" />
                <span>{uploadError}</span>
              </div>
              <div className="text-[11px] text-[#4C656C]">
                Твои предыдущие сохранённые позы героя остались без изменений.
              </div>
            </div>
          )}

          {diagnostic && (
            <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] overflow-hidden">
              <button
                type="button"
                onClick={() => setMentorDiagOpen((v) => !v)}
                className="w-full px-4 py-2.5 flex items-center justify-between gap-2 text-xs font-bold text-[#4C656C] hover:text-[#263D45] cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
                  <Wrench className="w-3.5 h-3.5 text-[#667D82]" />
                  <span>Диагностика для наставника</span>
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-[#667D82] transition-transform ${mentorDiagOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {mentorDiagOpen && (
                <div className="px-4 pb-3 pt-2 border-t border-[#DFE9E7] text-[11px] text-[#4C656C] space-y-2 tabular-nums">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    <div>
                      <span className="font-bold text-[#263D45]">Этап:</span>{' '}
                      {VIDEO_STAGE_LABELS[diagnostic.currentStage]}
                    </div>
                    <div>
                      <span className="font-bold text-[#263D45]">Файл:</span>{' '}
                      {diagnostic.fileName} ({(diagnostic.fileSizeBytes / (1024 * 1024)).toFixed(2)} МБ)
                    </div>
                    <div>
                      <span className="font-bold text-[#263D45]">Видео:</span>{' '}
                      {diagnostic.videoWidth && diagnostic.videoHeight
                        ? `${diagnostic.videoWidth}×${diagnostic.videoHeight}`
                        : '—'}{' '}
                      ·{' '}
                      {typeof diagnostic.durationSec === 'number'
                        ? `${diagnostic.durationSec.toFixed(2)} с`
                        : '—'}
                    </div>
                    <div>
                      <span className="font-bold text-[#263D45]">Кадры:</span>{' '}
                      извлечено {diagnostic.extractedFrameCount} (непустых {diagnostic.nonEmptyFrameCount}), выбрано {diagnostic.selectedFrameCount} (разных {diagnostic.distinctFrameCount})
                    </div>
                    <div>
                      <span className="font-bold text-[#263D45]">Фон:</span>{' '}
                      {diagnostic.bgRemovalSummary
                        ? `${diagnostic.bgRemovalSummary.detectedBgHex}, однотонный: ${diagnostic.bgRemovalSummary.isBgUniform ? 'да' : 'нет'}`
                        : '—'}
                    </div>
                    <div>
                      <span className="font-bold text-[#263D45]">Прозрачность PNG:</span>{' '}
                      {diagnostic.transparencyCheckSummary
                        ? `${diagnostic.transparencyCheckSummary.passedCount}/${diagnostic.transparencyCheckSummary.totalChecked}`
                        : '—'}
                    </div>
                  </div>
                  {Object.keys(diagnostic.stageDurationsMs).length > 0 && (
                    <div>
                      <span className="font-bold text-[#263D45]">Время этапов (мс):</span>{' '}
                      {Object.entries(diagnostic.stageDurationsMs)
                        .map(([st, ms]) => `${st}: ${ms}`)
                        .join(' · ')}
                      {typeof diagnostic.totalDurationMs === 'number'
                        ? ` · всего: ${diagnostic.totalDurationMs} мс`
                        : ''}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Final Confirm & Save Bar */}
          <div className="pt-3 border-t border-[#EDF3F2] flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-[#667D82]">
              При сохранении все 6 кадров попадут в игру, а также обновят позы бега героя.
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {onCancel && (
                <button
                  type="button"
                  onClick={onCancel}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#DFE9E7] text-xs font-bold text-[#4C656C] cursor-pointer whitespace-nowrap shrink-0"
                >
                  Отмена
                </button>
              )}

              <button
                type="button"
                disabled={isSaving || Boolean(normResult?.blockingError) || framePreviews.length < 2}
                onClick={() => void handleSaveAnimation()}
                className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] disabled:opacity-45 text-white text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer shadow-sm whitespace-nowrap shrink-0"
              >
                {isSaving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                <span>{isSaving ? 'Сохраняем кадры…' : 'Сохранить анимацию'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
