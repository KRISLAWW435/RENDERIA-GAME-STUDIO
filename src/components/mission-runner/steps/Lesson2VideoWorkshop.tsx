import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type DragEvent,
  type SetStateAction,
} from 'react';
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
  Eye,
  Film,
  Loader2,
  Pause,
  Pipette,
  Play,
  RefreshCw,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import { resolvePresetAssetDataUrlAsync } from '../../../assets/starterLibrary';
import { getAssetBlob, saveAssetBlob } from '../../../storage/indexeddb';
import { appendBuildEvent, unlockAchievementOnce } from '../../../storage/projectFactory';
import type { PoseSlotMeta, Project, PromptRecord } from '../../../types/project';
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
import {
  applyQuickTrim,
  clampTrimWindow,
  createEditableFrameSlots,
  deleteFrameSlot,
  evaluateEditableSlotsReadiness,
  getCandidatePoolAlternatives,
  replaceFrameSlot,
  undoLastFrameDeletion,
  type EditableFrameSlot,
  type FrameDeletionHistoryItem,
} from '../../../utils/videoTrimSession';
import { AssetBlobImage, SpriteImage } from '../../common/SpriteImage';
import { HeroPoseWorkshopStep } from './HeroPoseWorkshopStep';

export type Lesson2WorkshopStage =
  | 'video-prompt'
  | 'video-trim'
  | 'frames-editor'
  | 'motion-check';

export interface PreparedRunFramePreview {
  index: number;
  dataUrl: string;
  file: File;
  width: number;
  height: number;
  warnings: string[];
  deleted?: boolean;
  sourceTimeSec?: number;
}

export interface Lesson2VideoSessionState {
  sourceVideoAssetId?: string;
  sourceVideoFile: File | null;
  sourceVideoUrl: string | null;
  videoDurationSec: number;
  trimStartSec: number;
  trimEndSec: number;
  candidatePool: RgbaFrame[];
  candidateThumbUrls: string[];
  slots: EditableFrameSlot[];
  undoStack: FrameDeletionHistoryItem[];
  tolerance: number;
  customBgHex: string | null;
  manualOffsets: Array<{ dx: number; dy: number }>;
  normResult: NormalizeFramesResult | null;
  framePreviews: PreparedRunFramePreview[];
  extractionWarnings: string[];
  previewFps: number;
  diagnostic: VideoProcessingDiagnostic | null;
  hydratedProjectId?: string;
}

export function createInitialLesson2VideoSession(): Lesson2VideoSessionState {
  return {
    sourceVideoAssetId: undefined,
    sourceVideoFile: null,
    sourceVideoUrl: null,
    videoDurationSec: 0,
    trimStartSec: 0,
    trimEndSec: 0,
    candidatePool: [],
    candidateThumbUrls: [],
    slots: [],
    undoStack: [],
    tolerance: VIDEO_RUN_CONFIG.defaultBgTolerance,
    customBgHex: null,
    manualOffsets: [],
    normResult: null,
    framePreviews: [],
    extractionWarnings: [],
    previewFps: VIDEO_RUN_CONFIG.defaultFps,
    diagnostic: null,
    hydratedProjectId: undefined,
  };
}

interface Lesson2VideoWorkshopProps {
  stage: Lesson2WorkshopStage;
  project: Project;
  missionId: string;
  session: Lesson2VideoSessionState;
  setSession: Dispatch<SetStateAction<Lesson2VideoSessionState>>;
  animationMethod: 'video' | 'manual-png';
  onSwitchAnimationMethod: (method: 'video' | 'manual-png') => void;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onStepSignal: (patch: Record<string, unknown>, targetStepId?: string) => void;
  onGoToStep: (stepId: string) => void;
  onOpenSpriteCutter: () => void;
  onEditHeroInBrief: () => void;
}

function formatSec(sec: number): string {
  return `${Math.max(0, sec).toFixed(1).replace('.', ',')} с`;
}

export function Lesson2VideoWorkshop({
  stage,
  project,
  missionId,
  session,
  setSession,
  animationMethod,
  onSwitchAnimationMethod,
  onUpdateProject,
  onStepSignal,
  onGoToStep,
  onOpenSpriteCutter,
  onEditHeroInBrief,
}: Lesson2VideoWorkshopProps) {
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

  const [selectedBgId, setSelectedBgId] = useState<VideoBgColorOption['id']>(recommendedBg.id);
  const [promptCopiedLocal, setPromptCopiedLocal] = useState(false);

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

  // Refs & transient UI states
  const videoInputRef = useRef<HTMLInputElement>(null);
  const playerVideoRef = useRef<HTMLVideoElement>(null);
  const timelineTrackRef = useRef<HTMLDivElement>(null);
  const frameUploadInputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const abortReasonRef = useRef<'user_cancelled' | 'replaced' | 'unmount' | null>(null);
  const eyedropperCanvasRef = useRef<HTMLCanvasElement>(null);

  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [draggingHandle, setDraggingHandle] = useState<'start' | 'end' | null>(null);
  const [isPlayingFragment, setIsPlayingFragment] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [progressPercent, setProgressPercent] = useState(0);
  const [progressLabel, setProgressLabel] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [diagOpen, setDiagOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [eyedropperActive, setEyedropperActive] = useState(false);
  const [eyedropperFrameIdx, setEyedropperFrameIdx] = useState(0);

  // Frame viewer / replacer modals
  const [inspectIdx, setInspectIdx] = useState<number | null>(null);
  const [inspectBgMode, setInspectBgMode] = useState<'checker' | 'light' | 'dark'>('checker');
  const [replaceSlotIdx, setReplaceSlotIdx] = useState<number | null>(null);

  // Stage 5 preview player
  const [previewPlaying, setPreviewPlaying] = useState(true);
  const [previewFrameIdx, setPreviewFrameIdx] = useState(0);
  const [showGroundLine, setShowGroundLine] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccessNotice, setSaveSuccessNotice] = useState(false);

  // Cleanup active extraction abort only on unmount
  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortReasonRef.current = 'unmount';
        abortControllerRef.current.abort('unmount');
      }
    };
  }, []);

  useEffect(() => {
    if (
      stage === 'motion-check' &&
      animationMethod === 'manual-png' &&
      session.framePreviews.filter((f) => !f.deleted).length === 0
    ) {
      setAdvancedOpen(true);
    }
  }, [stage, animationMethod, session.framePreviews]);

  // Re-normalize previews cleanly from active (non-deleted) slots
  const rebuildPreviewsFromSlots = useCallback(
    async (
      slots: EditableFrameSlot[],
      tol: number,
      overrideHex: string | null,
      offsets: Array<{ dx: number; dy: number }>,
      extraWarnings: string[] = [],
    ) => {
      const readiness = evaluateEditableSlotsReadiness(slots);
      const activeIndexed = slots
        .map((s, slotIdx) => ({ s, slotIdx }))
        .filter((item): item is { s: EditableFrameSlot & { frame: RgbaFrame }; slotIdx: number } =>
          !item.s.deleted && Boolean(item.s.frame),
        );

      if (activeIndexed.length === 0) {
        setSession((prev) => ({
          ...prev,
          normResult: null,
          framePreviews: slots.map((_, idx) => ({
            index: idx,
            dataUrl: '',
            file: new File([], `empty_${idx}.png`, { type: 'image/png' }),
            width: 0,
            height: 0,
            warnings: [],
            deleted: true,
          })),
        }));
        onStepSignal(
          {
            deletedFrameSlotsCount: readiness.deletedCount,
            framesReady: false,
          },
          'm2-s4-frames',
        );
        return null;
      }

      const targetRgb = overrideHex ? hexToRgb(overrideHex) ?? undefined : undefined;
      const activeOffsets = activeIndexed.map((item) => offsets[item.slotIdx] || { dx: 0, dy: 0 });
      const normalized = analyzeAndNormalizeFrames(
        activeIndexed.map((item) => item.s.frame),
        {
          targetRgb,
          tolerance: tol,
          manualOffsets: activeOffsets,
        },
      );

      const generatedActive = await Promise.all(
        normalized.frames.map(async (nf, activePos) => {
          const slotIdx = activeIndexed[activePos].slotIdx;
          const { file, dataUrl } = await rgbaFrameToPngFile(
            nf.rgba,
            nf.width,
            nf.height,
            `hero_run_${slotIdx + 1}.png`,
          );
          return {
            slotIdx,
            preview: {
              index: slotIdx,
              dataUrl,
              file,
              width: nf.width,
              height: nf.height,
              warnings: nf.quality.warnings,
              deleted: false,
              sourceTimeSec: activeIndexed[activePos].s.sourceTimeSec,
            } satisfies PreparedRunFramePreview,
          };
        }),
      );

      const mapBySlot = new Map(generatedActive.map((g) => [g.slotIdx, g.preview]));
      const fullPreviews: PreparedRunFramePreview[] = slots.map((s, idx) => {
        const hit = mapBySlot.get(idx);
        if (hit) return hit;
        return {
          index: idx,
          dataUrl: '',
          file: new File([], `deleted_${idx + 1}.png`, { type: 'image/png' }),
          width: 0,
          height: 0,
          warnings: [],
          deleted: true,
          sourceTimeSec: s.sourceTimeSec,
        };
      });

      setSession((prev) => ({
        ...prev,
        normResult: normalized,
        framePreviews: fullPreviews,
        extractionWarnings: extraWarnings,
      }));

      onStepSignal(
        {
          deletedFrameSlotsCount: readiness.deletedCount,
          hasBlockedFrame: Boolean(normalized.blockingError),
          framesReady: readiness.ready && !normalized.blockingError,
        },
        'm2-s4-frames',
      );

      return normalized;
    },
    [onStepSignal, setSession],
  );

  // Hydrate persisted video asset + saved runFrames after page reload or ZIP import
  useEffect(() => {
    if (session.hydratedProjectId === project.projectId) return;
    let active = true;

    const hydrate = async () => {
      const meta = cfg.character.runVideoMeta;
      let restoredFile: File | null = session.sourceVideoFile;
      let restoredUrl: string | null = session.sourceVideoUrl;
      let duration = session.videoDurationSec || meta?.sourceVideoDurationSec || 0;
      let trimStart = meta?.trimStartSec ?? session.trimStartSec ?? 0;
      let trimEnd = meta?.trimEndSec ?? session.trimEndSec ?? duration;

      if (!restoredFile && meta?.sourceVideoAssetId) {
        const storedVideo = await getAssetBlob(project.projectId, meta.sourceVideoAssetId);
        if (storedVideo && active) {
          restoredFile = new File(
            [storedVideo.blob],
            meta.sourceVideoFileName || storedVideo.fileName || 'hero_run.mp4',
            { type: storedVideo.blob.type || 'video/mp4' },
          );
          restoredUrl = URL.createObjectURL(storedVideo.blob);
          if (duration > 0 && trimEnd <= 0) trimEnd = duration;
        }
      }

      let restoredSlots = session.slots;
      if (restoredSlots.length === 0 && cfg.character.runFrames && cfg.character.runFrames.length > 0) {
        const loadedFrames: RgbaFrame[] = [];
        for (let i = 0; i < cfg.character.runFrames.length; i++) {
          const ref = cfg.character.runFrames[i];
          if (!ref.startsWith('blob:')) continue;
          const storedFrame = await getAssetBlob(project.projectId, ref.slice(5));
          if (!storedFrame) continue;
          try {
            const f = new File([storedFrame.blob], storedFrame.fileName || `frame_${i + 1}.png`, {
              type: 'image/png',
            });
            const rgba = await imageFileToRgbaFrame(f);
            loadedFrames.push({ ...rgba, timeSec: i });
          } catch {
            // Skip unreadable frame
          }
        }
        if (loadedFrames.length > 0 && active) {
          restoredSlots = createEditableFrameSlots(loadedFrames);
        }
      }

      if (!active) return;
      setSession((prev) => ({
        ...prev,
        hydratedProjectId: project.projectId,
        sourceVideoAssetId: meta?.sourceVideoAssetId || prev.sourceVideoAssetId,
        sourceVideoFile: restoredFile,
        sourceVideoUrl: restoredUrl,
        videoDurationSec: duration,
        trimStartSec: trimStart,
        trimEndSec: trimEnd,
        slots: restoredSlots,
        manualOffsets:
          restoredSlots.length > 0
            ? restoredSlots.map(() => ({ dx: 0, dy: 0 }))
            : prev.manualOffsets,
        previewFps: meta?.fps || prev.previewFps || VIDEO_RUN_CONFIG.defaultFps,
      }));

      if (restoredSlots.length > 0) {
        void rebuildPreviewsFromSlots(
          restoredSlots,
          VIDEO_RUN_CONFIG.defaultBgTolerance,
          null,
          restoredSlots.map(() => ({ dx: 0, dy: 0 })),
          [],
        );
      }
    };

    void hydrate();
    return () => {
      active = false;
    };
  }, [
    project.projectId,
    cfg.character.runVideoMeta,
    cfg.character.runFrames,
    session.hydratedProjectId,
    session.sourceVideoFile,
    session.sourceVideoUrl,
    session.videoDurationSec,
    session.trimStartSec,
    session.trimEndSec,
    session.slots,
    setSession,
    rebuildPreviewsFromSlots,
  ]);

  // Re-run normalization automatically when tolerance / bg / offsets change in Stage 4
  const initialMountEffectRef = useRef(true);
  useEffect(() => {
    if (initialMountEffectRef.current) {
      initialMountEffectRef.current = false;
      return;
    }
    if (stage !== 'frames-editor' || session.slots.length === 0) return;
    const timer = window.setTimeout(() => {
      void rebuildPreviewsFromSlots(
        session.slots,
        session.tolerance,
        session.customBgHex,
        session.manualOffsets,
        session.extractionWarnings,
      );
    }, 60);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.tolerance, session.customBgHex, session.manualOffsets]);

  // Animated loop preview timer for Stage 5
  const activeStage5Frames = useMemo(
    () => session.framePreviews.filter((f) => !f.deleted && Boolean(f.dataUrl)),
    [session.framePreviews],
  );

  useEffect(() => {
    if (stage !== 'motion-check' || !previewPlaying || activeStage5Frames.length === 0) return;
    const intervalMs = Math.max(55, Math.round(1000 / Math.max(4, session.previewFps)));
    const id = window.setInterval(() => {
      setPreviewFrameIdx((curr) => (curr + 1) % activeStage5Frames.length);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [stage, previewPlaying, session.previewFps, activeStage5Frames.length]);

  // Render eyedropper canvas
  useEffect(() => {
    if (!eyedropperActive || !eyedropperCanvasRef.current) return;
    const slot = session.slots[eyedropperFrameIdx];
    const raw = slot?.frame;
    if (!raw) return;
    const canvas = eyedropperCanvasRef.current;
    canvas.width = raw.width;
    canvas.height = raw.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const imgData = new ImageData(new Uint8ClampedArray(raw.rgba), raw.width, raw.height);
    ctx.putImageData(imgData, 0, 0);
  }, [eyedropperActive, eyedropperFrameIdx, session.slots]);

  // Pause fragment preview cleanly when reaching trimEndSec
  useEffect(() => {
    const v = playerVideoRef.current;
    if (!v || stage !== 'video-trim') return;
    const handleTimeUpdate = () => {
      if (isPlayingFragment && session.trimEndSec > 0 && v.currentTime >= session.trimEndSec) {
        v.pause();
        v.currentTime = session.trimStartSec;
        setIsPlayingFragment(false);
      }
    };
    v.addEventListener('timeupdate', handleTimeUpdate);
    return () => v.removeEventListener('timeupdate', handleTimeUpdate);
  }, [stage, isPlayingFragment, session.trimStartSec, session.trimEndSec]);

  // Drag timeline handles (mouse + touch via Pointer Events)
  useEffect(() => {
    if (!draggingHandle) return;
    const updateFromClientX = (clientX: number) => {
      const track = timelineTrackRef.current;
      if (!track || session.videoDurationSec <= 0) return;
      const rect = track.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
      const sec = Number((ratio * session.videoDurationSec).toFixed(2));
      setSession((prev) => {
        const minGap = 0.2;
        if (draggingHandle === 'start') {
          return {
            ...prev,
            trimStartSec: Math.min(sec, Math.max(0, prev.trimEndSec - minGap)),
          };
        }
        return {
          ...prev,
          trimEndSec: Math.max(sec, Math.min(prev.videoDurationSec, prev.trimStartSec + minGap)),
        };
      });
    };

    const onPointerMove = (e: PointerEvent) => {
      updateFromClientX(e.clientX);
    };
    const onPointerUp = () => {
      setDraggingHandle(null);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [draggingHandle, session.videoDurationSec, setSession]);

  const trimEval = useMemo(
    () =>
      clampTrimWindow(
        session.videoDurationSec,
        session.trimStartSec,
        session.trimEndSec,
        VIDEO_RUN_CONFIG.minTrimDurationSec,
      ),
    [session.videoDurationSec, session.trimStartSec, session.trimEndSec],
  );

  // Actions
  const handleDownloadReferencePng = async () => {
    const idleRef = cfg.character.poses.idle;
    if (!idleRef) return;
    if (idleRef.startsWith('blob:')) {
      const stored = await getAssetBlob(project.projectId, idleRef.slice(5));
      if (!stored) return;
      const url = URL.createObjectURL(stored.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = stored.fileName || 'hero_reference.png';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      return;
    }
    if (idleRef.startsWith('preset:')) {
      const dataUrl = await resolvePresetAssetDataUrlAsync(idleRef);
      if (!dataUrl) return;
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${(cfg.character.name || 'hero').replace(/\s+/g, '_')}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(runVideoPrompt);
    } catch {
      // Clipboard blocked in restricted iframe
    }
    soundFx.playSuccess();
    setPromptCopiedLocal(true);
    window.setTimeout(() => setPromptCopiedLocal(false), 2200);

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
      generatorService: 'yandex-alice',
      note: 'Промпт для видео бега (Урок 2, Студия Алисы AI)',
      createdAt: new Date().toISOString(),
    };

    onUpdateProject((prev) => ({
      ...prev,
      prompts: [record, ...prev.prompts.slice(0, 24)],
    }));

    // Copying prompt marks Step 2 ready to advance to Step 3 — NEVER completes hero animation!
    onStepSignal({ promptCopied: true, videoPromptReviewed: true }, 'm2-s2-video-prompt');
  };

  const handleUploadSourceVideoFile = async (file: File) => {
    setErrorMsg(null);
    const nextUrl = URL.createObjectURL(file);
    if (session.sourceVideoUrl) {
      URL.revokeObjectURL(session.sourceVideoUrl);
    }

    // Persist original uploaded video blob in IndexedDB cleanly without mutating sprites
    const videoAssetId = `src-video-${Date.now()}`;
    try {
      await saveAssetBlob(project.projectId, videoAssetId, file, file.name || 'hero_run.mp4');
      onUpdateProject((prev) => {
        const kept = prev.assets.filter((a) => a.purpose !== 'video');
        return {
          ...prev,
          assets: [
            {
              assetId: videoAssetId,
              fileName: file.name || 'hero_run.mp4',
              mimeType: file.type || 'video/mp4',
              size: file.size,
              purpose: 'video',
              label: `Исходное видео бега: ${file.name || 'hero_run.mp4'}`,
              createdAt: new Date().toISOString(),
            },
            ...kept,
          ],
          runnerGame: {
            ...prev.runnerGame,
            character: {
              ...prev.runnerGame.character,
              runVideoMeta: prev.runnerGame.character.runVideoMeta
                ? {
                    ...prev.runnerGame.character.runVideoMeta,
                    sourceVideoAssetId: videoAssetId,
                    sourceVideoFileName: file.name || 'hero_run.mp4',
                  }
                : undefined,
            },
          },
        };
      });
    } catch {
      // Non-fatal if IndexedDB temporarily unavailable in test environment
    }

    setSession((prev) => ({
      ...prev,
      sourceVideoAssetId: videoAssetId,
      sourceVideoFile: file,
      sourceVideoUrl: nextUrl,
      videoDurationSec: 0,
      trimStartSec: 0,
      trimEndSec: 0,
    }));
    soundFx.playSuccess();
  };

  const handlePlaySelectedFragment = () => {
    const v = playerVideoRef.current;
    if (!v || !trimEval.isValid) return;
    soundFx.playClick();
    v.currentTime = trimEval.startSec;
    setIsPlayingFragment(true);
    void v.play().catch(() => {
      setIsPlayingFragment(false);
    });
  };

  const handleExtractFromTrimWindow = async (opts?: { goToFramesStage?: boolean }) => {
    const file = session.sourceVideoFile;
    if (!file) {
      setErrorMsg('Сначала загрузи видеофайл MP4 или WebM.');
      return;
    }
    if (session.videoDurationSec > 0 && !trimEval.isValid) {
      setErrorMsg(trimEval.errorMessage || VIDEO_RUN_ERROR_MESSAGES.invalidTrimRange);
      return;
    }

    if (abortControllerRef.current) {
      abortReasonRef.current = 'replaced';
      abortControllerRef.current.abort('replaced');
    }
    abortReasonRef.current = null;
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsExtracting(true);
    setErrorMsg(null);
    setProgressPercent(5);
    setProgressLabel('Готовим извлечение кадров…');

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

    const commitDiag = (patch: Partial<VideoProcessingDiagnostic>) => {
      liveDiag = {
        ...liveDiag,
        ...patch,
        stageDurationsMs: {
          ...liveDiag.stageDurationsMs,
          ...(patch.stageDurationsMs || {}),
        },
      };
      setSession((prev) => ({ ...prev, diagnostic: { ...liveDiag } }));
    };

    try {
      const hasKnownDur = session.videoDurationSec > 0;
      const extracted = await extractCandidateFramesFromVideo(file, {
        signal: controller.signal,
        sampleCount: 16,
        ...(hasKnownDur
          ? {
              trimStartSec: trimEval.startSec,
              trimEndSec: trimEval.endSec,
            }
          : {}),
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

      activeStage = 'frame_selection';
      setProgressPercent(80);
      setProgressLabel('Выбираем 6 лучших фаз бега…');
      commitDiag({ currentStage: 'frame_selection' });

      const selection = selectDistinctRunFrames(
        extracted.candidates,
        VIDEO_RUN_CONFIG.targetFrameCount,
      );
      commitDiag({
        selectedFrameCount: selection.selectedFrames.length,
        distinctFrameCount: selection.distinctCount,
        averageFrameDiff: Number(selection.averageDiff.toFixed(4)),
      });

      if (selection.selectedFrames.length < 2 || selection.insufficientMotion) {
        throw new VideoProcessingError({
          stage: 'frame_selection',
          stopReason: 'insufficient_motion',
          userMessage: selection.warning || VIDEO_RUN_ERROR_MESSAGES.notEnoughDistinctFrames,
          technicalReason: `Only ${selection.distinctCount}/${VIDEO_RUN_CONFIG.targetFrameCount} distinct frames inside trim window`,
        });
      }

      // Build candidate thumbnails so Replacement modal is instant & clear
      const candidateThumbs = await Promise.all(
        extracted.candidates.map(async (c, i) => {
          const { dataUrl } = await rgbaFrameToPngFile(c.rgba, c.width, c.height, `cand_${i}.png`);
          return dataUrl;
        }),
      );

      const slots = createEditableFrameSlots(selection.selectedFrames);
      const offsets = slots.map(() => ({ dx: 0, dy: 0 }));
      const extraWarnings = selection.tooSimilar && selection.warning ? [selection.warning] : [];

      setSession((prev) => ({
        ...prev,
        videoDurationSec: extracted.durationSec,
        trimStartSec: extracted.trimStartSec,
        trimEndSec: extracted.trimEndSec,
        candidatePool: extracted.candidates,
        candidateThumbUrls: candidateThumbs,
        slots,
        undoStack: [],
        tolerance: VIDEO_RUN_CONFIG.defaultBgTolerance,
        customBgHex: null,
        manualOffsets: offsets,
        extractionWarnings: extraWarnings,
      }));

      activeStage = 'bg_removal';
      setProgressPercent(92);
      setProgressLabel('Убираем однотонный фон и выравниваем героя…');
      const normalized = await rebuildPreviewsFromSlots(
        slots,
        VIDEO_RUN_CONFIG.defaultBgTolerance,
        null,
        offsets,
        extraWarnings,
      );

      if (controller.signal.aborted || !normalized) return;

      commitDiag({
        finishedAt: new Date().toISOString(),
        totalDurationMs: Math.round(performance.now() - startedMs),
        stopReason: 'completed',
      });

      onStepSignal(
        {
          framesExtracted: true,
          trimStartSec: extracted.trimStartSec,
          trimEndSec: extracted.trimEndSec,
          videoDurationSec: extracted.durationSec,
        },
        'm2-s3-video-trim',
      );
      setProgressPercent(100);
      setProgressLabel('Готово!');
      soundFx.playSuccess();
      if (opts?.goToFramesStage !== false) {
        onGoToStep('m2-s4-frames');
      }
    } catch (err) {
      const isAbort = err instanceof DOMException && err.name === 'AbortError';
      if (isAbort && (abortReasonRef.current === 'replaced' || abortReasonRef.current === 'unmount')) {
        return;
      }
      if (isAbort && abortReasonRef.current === 'user_cancelled') {
        setErrorMsg(VIDEO_RUN_ERROR_MESSAGES.cancelled);
        return;
      }
      let userMsg: string = VIDEO_RUN_ERROR_MESSAGES.extractionFailed;
      let resolvedStage: VideoProcessingStage = activeStage;
      let resolvedReason: VideoProcessingDiagnostic['stopReason'] = 'unexpected_error';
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

      commitDiag({
        finishedAt: new Date().toISOString(),
        currentStage: resolvedStage,
        totalDurationMs: Math.round(performance.now() - startedMs),
        stopReason: resolvedReason,
        userMessage: userMsg,
        technicalReason: techMsg,
      });
      soundFx.playError();
      setErrorMsg(userMsg);
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setIsExtracting(false);
    }
  };

  const handleDeleteSlot = async (slotIdx: number) => {
    soundFx.playClick();
    const { slots: nextSlots, undoStack: nextUndo } = deleteFrameSlot(
      session.slots,
      session.undoStack,
      slotIdx,
    );
    setSession((prev) => ({
      ...prev,
      slots: nextSlots,
      undoStack: nextUndo,
    }));
    await rebuildPreviewsFromSlots(
      nextSlots,
      session.tolerance,
      session.customBgHex,
      session.manualOffsets,
      session.extractionWarnings,
    );
  };

  const handleUndoDelete = async () => {
    if (session.undoStack.length === 0) return;
    soundFx.playClick();
    const { slots: nextSlots, undoStack: nextUndo } = undoLastFrameDeletion(
      session.slots,
      session.undoStack,
    );
    setSession((prev) => ({
      ...prev,
      slots: nextSlots,
      undoStack: nextUndo,
    }));
    await rebuildPreviewsFromSlots(
      nextSlots,
      session.tolerance,
      session.customBgHex,
      session.manualOffsets,
      session.extractionWarnings,
    );
  };

  const handleReplaceFromCandidate = async (slotIdx: number, candidateFrame: RgbaFrame) => {
    soundFx.playSuccess();
    const nextSlots = replaceFrameSlot(session.slots, slotIdx, candidateFrame);
    const nextOffsets = session.manualOffsets.map((o, i) => (i === slotIdx ? { dx: 0, dy: 0 } : o));
    setSession((prev) => ({
      ...prev,
      slots: nextSlots,
      manualOffsets: nextOffsets,
    }));
    setReplaceSlotIdx(null);
    await rebuildPreviewsFromSlots(
      nextSlots,
      session.tolerance,
      session.customBgHex,
      nextOffsets,
      session.extractionWarnings,
    );
  };

  const handleReplaceFromPngFile = async (slotIdx: number, file: File) => {
    try {
      const rgba = await imageFileToRgbaFrame(file);
      await handleReplaceFromCandidate(slotIdx, {
        ...rgba,
        timeSec: session.slots[slotIdx]?.sourceTimeSec ?? slotIdx,
      });
    } catch (err) {
      soundFx.playError();
      setErrorMsg(err instanceof Error ? err.message : 'Не удалось загрузить PNG для кадра.');
    }
  };

  const handleSwapOrder = async (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= session.slots.length) return;
    soundFx.playClick();
    const nextSlots = [...session.slots];
    const tmp = nextSlots[fromIdx];
    nextSlots[fromIdx] = { ...nextSlots[toIdx], slotIndex: fromIdx };
    nextSlots[toIdx] = { ...tmp, slotIndex: toIdx };
    const nextOffsets = [...session.manualOffsets];
    const tmpOff = nextOffsets[fromIdx] || { dx: 0, dy: 0 };
    nextOffsets[fromIdx] = nextOffsets[toIdx] || { dx: 0, dy: 0 };
    nextOffsets[toIdx] = tmpOff;
    setSession((prev) => ({ ...prev, slots: nextSlots, manualOffsets: nextOffsets }));
    await rebuildPreviewsFromSlots(
      nextSlots,
      session.tolerance,
      session.customBgHex,
      nextOffsets,
      session.extractionWarnings,
    );
  };

  const handleNudgeSlot = (idx: number, dxDelta: number, dyDelta: number) => {
    soundFx.playClick();
    setSession((prev) => ({
      ...prev,
      manualOffsets: prev.manualOffsets.map((off, i) =>
        i === idx
          ? {
              dx: Math.max(-60, Math.min(60, off.dx + dxDelta)),
              dy: Math.max(-60, Math.min(60, off.dy + dyDelta)),
            }
          : off,
      ),
    }));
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
    setSession((prev) => ({ ...prev, customBgHex: hex }));
    setEyedropperActive(false);
    soundFx.playSuccess();
  };

  const handleSaveAnimationToEngine = async () => {
    const readyInfo = evaluateEditableSlotsReadiness(session.slots);
    if (!session.normResult || activeStage5Frames.length < 2 || session.normResult.blockingError || !readyInfo.ready) {
      setErrorMsg('Проверь, что все 6 кадров на месте и без ошибок.');
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);
    try {
      const now = new Date().toISOString();
      const batchTs = Date.now();
      const frameRefs: string[] = [];
      const frameAssetIds: string[] = [];
      const newAssetRecords: Project['assets'] = [];
      const frameChecks: Array<ReturnType<typeof analyzeCharacterRasterPixels>> = [];

      for (let i = 0; i < activeStage5Frames.length; i++) {
        const preview = activeStage5Frames[i];
        const nf = session.normResult.frames[i];
        const assetId = `run-video-${batchTs}-${i + 1}`;
        await saveAssetBlob(project.projectId, assetId, preview.file, preview.file.name);

        const techCheck = analyzeCharacterRasterPixels(
          nf.rgba,
          nf.width,
          nf.height,
          nf.width,
          nf.height,
          { fileName: preview.file.name, mimeType: 'image/png' },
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
        new Set([...session.extractionWarnings, ...(session.normResult.warnings || [])]),
      );

      onUpdateProject((prev) => {
        const oldVideoIds = new Set(prev.runnerGame.character.runVideoMeta?.frameAssetIds || []);
        const keptAssets = prev.assets.filter((a) => !oldVideoIds.has(a.assetId));
        const hasExistingIdle = Boolean(prev.runnerGame.character.poses.idle);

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
                fps: session.previewFps,
                bgColorHex: session.customBgHex || session.normResult?.detectedBgHex,
                updatedAt: now,
                warnings: combinedWarnings,
                frameAssetIds,
                sourceVideoAssetId:
                  session.sourceVideoAssetId ||
                  prev.runnerGame.character.runVideoMeta?.sourceVideoAssetId,
                sourceVideoFileName:
                  session.sourceVideoFile?.name ||
                  prev.runnerGame.character.runVideoMeta?.sourceVideoFileName,
                sourceVideoDurationSec:
                  session.videoDurationSec ||
                  prev.runnerGame.character.runVideoMeta?.sourceVideoDurationSec,
                trimStartSec: session.trimStartSec,
                trimEndSec: session.trimEndSec,
                animationMethod,
                confirmedInStage5: true,
              },
              poses: {
                ...prev.runnerGame.character.poses,
                // Preserve Lesson 1 idle hero; only fill fallback if idle is completely empty
                ...(hasExistingIdle ? {} : { idle: runARef }),
                runA: runARef,
                runB: runBRef,
              },
              poseWorkflow: {
                ...(prev.runnerGame.character.poseWorkflow || {}),
                ...(hasExistingIdle ? {} : { idle: runAMeta }),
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
            'Сохранена анимация бега героя (6 кадров)',
            `Анимация бега (${session.previewFps} кадр/с) подключена к игровому персонажу.`,
          ),
        };
      });

      onStepSignal(
        { posesConfirmed: true, runAnimationSaved: true },
        'm2-s5-motion-check',
      );
      setSaveSuccessNotice(true);
      soundFx.playSuccess();
    } catch (err) {
      soundFx.playError();
      setErrorMsg(
        isResourceExhaustionError(err)
          ? VIDEO_RUN_ERROR_MESSAGES.insufficientResources
          : VIDEO_RUN_ERROR_MESSAGES.saveFailed,
      );
    } finally {
      setIsSaving(false);
    }
  };

  // ==================== STAGE 2: VIDEO PROMPT ====================
  if (stage === 'video-prompt') {
    return (
      <div className="space-y-5">
        {animationMethod === 'manual-png' && (
          <div className="rounded-2xl border border-[#9679DD]/50 bg-[#F8F5FD] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-sm font-extrabold text-[#43346D]">
                Выбран режим «Добавить готовые кадры PNG»
              </div>
              <p className="text-xs text-[#4C656C]">
                Ты можешь загрузить отдельные PNG-позы ниже или переключиться на создание анимации из короткого видео.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                onSwitchAnimationMethod('video');
              }}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white border border-[#20B5A7] text-xs font-extrabold text-[#168E86] cursor-pointer whitespace-nowrap shrink-0"
            >
              Перейти на создание из видео
            </button>
          </div>
        )}

        {animationMethod === 'manual-png' ? (
          <div className="space-y-4">
            <HeroPoseWorkshopStep
              project={project}
              missionId={missionId}
              onUpdateProject={onUpdateProject}
              onEditHeroInBrief={onEditHeroInBrief}
              onOpenSpriteCutter={onOpenSpriteCutter}
              onPosesReadyConfirmed={() =>
                onStepSignal({ videoPromptReviewed: true }, 'm2-s2-video-prompt')
              }
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  onStepSignal({ videoPromptReviewed: true }, 'm2-s2-video-prompt');
                  onGoToStep('m2-s5-motion-check');
                }}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-sm font-extrabold cursor-pointer whitespace-nowrap shrink-0"
              >
                Продолжить к проверке движения
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Hero reference card synced from Lesson 1 */}
            <div className="rounded-2xl border border-[#20B5A7]/40 bg-[#EAF8F6]/60 p-4 flex flex-col sm:flex-row items-center sm:items-start gap-4">
              <div className="w-24 h-28 rounded-2xl border border-[#20B5A7]/40 bg-white flex items-center justify-center p-2 shrink-0">
                {cfg.character.poses.idle ? (
                  cfg.character.poses.idle.startsWith('blob:') ? (
                    <AssetBlobImage
                      projectId={project.projectId}
                      assetId={cfg.character.poses.idle.slice(5)}
                      alt={passport.summary}
                      className="max-h-24 w-auto object-contain"
                    />
                  ) : (
                    <SpriteImage
                      spriteKey={cfg.character.poses.idle.replace('preset:', '')}
                      alt={passport.summary}
                      className="max-h-24 w-auto object-contain"
                    />
                  )
                ) : (
                  <span className="text-[11px] text-[#667D82] text-center">Нет PNG</span>
                )}
              </div>

              <div className="flex-1 min-w-0 space-y-2 text-center sm:text-left">
                <div className="text-xs font-extrabold text-[#168E86]">
                  Твой герой из Урока 1 (референс для Студии Алисы AI)
                </div>
                <div className="font-display font-extrabold text-base sm:text-lg text-[#263D45]">
                  {passport.summary}
                </div>
                <p className="text-xs text-[#4C656C]">
                  Загрузи PNG или JPG героя в генератор видео, чтобы нейросеть сохранила лицо, одежду, цвета и боковой ракурс.
                </p>
                {cfg.character.poses.idle && (
                  <button
                    type="button"
                    onClick={() => void handleDownloadReferencePng()}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-white border border-[#20B5A7] hover:bg-[#EAF8F6] text-xs font-extrabold text-[#168E86] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Download className="w-4 h-4" />
                    <span>Скачать картинку героя (PNG)</span>
                  </button>
                )}
              </div>
            </div>

            {/* Background Contrast Picker */}
            <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-4 space-y-2.5">
              <div className="text-xs font-extrabold text-[#263D45]">
                Цвет фона в видео (для чистого вырезания героя):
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
                      className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 ${
                        isSelected
                          ? 'bg-white border-[#20B5A7] ring-2 ring-[#20B5A7]/30 text-[#263D45]'
                          : 'bg-white border-[#DFE9E7] text-[#4C656C] hover:border-[#20B5A7]'
                      }`}
                    >
                      <span
                        className="w-4 h-4 rounded-md border border-black/15 shrink-0"
                        style={{ backgroundColor: opt.hex }}
                      />
                      <span>{opt.label}</span>
                      {isRec && <span className="text-[10px] font-extrabold text-[#168E86]">· Совет</span>}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Auto-generated Prompt + Yandex Alice AI Studio CTA */}
            <div className="rounded-2xl border border-[#DFE9E7] bg-white p-4 space-y-3.5">
              <div className="text-xs font-extrabold text-[#263D45]">
                Автоматический промпт для видео бега (вид сбоку вправо, бег на месте, однотонный фон):
              </div>
              <textarea
                readOnly
                rows={4}
                value={runVideoPrompt}
                aria-label="Промпт для создания видео с бегущим героем"
                className="w-full p-3 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-xs text-[#263D45] leading-relaxed focus:outline-none"
              />

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleCopyPrompt()}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {promptCopiedLocal ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{promptCopiedLocal ? 'Промпт скопирован!' : 'Скопировать промпт'}</span>
                </button>
              </div>

              {/* Primary Video Generator Card: Студия Алисы AI */}
              <div className="rounded-2xl border-2 border-[#9679DD]/50 bg-[#F8F5FD] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-[#6E52B8]">
                    Студия Алисы AI
                  </div>
                  <p className="text-xs sm:text-sm font-semibold text-[#263D45] leading-snug">
                    Оживи своего персонажа по готовой картинке и получи короткое видео с движением
                  </p>
                </div>
                <a
                  href="https://alice.yandex.ru/media/video"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#9679DD] hover:bg-[#7D60C5] text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 shadow-xs"
                >
                  <span>Открыть Студию Яндекса</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#667D82]">
                <span>Запасные генераторы:</span>
                <a
                  href="https://labs.google/fx/tools/flow"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-[#168E86] hover:underline inline-flex items-center gap-1"
                >
                  <span>Google Flow</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                <span>·</span>
                <a
                  href="https://chat.qwen.ai/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-[#168E86] hover:underline inline-flex items-center gap-1"
                >
                  <span>Qwen Chat</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>

            {/* Always-Visible 6-Step Child-Friendly Instructions */}
            <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-4 space-y-3">
              <div className="font-display font-extrabold text-sm text-[#263D45]">
                Пошаговая инструкция: как оживить героя
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                <div className="rounded-xl bg-white border border-[#DFE9E7] p-3 space-y-1">
                  <div className="font-extrabold text-[#168E86]">Шаг 1. Скачай своего героя</div>
                  <p className="text-[#4C656C] leading-relaxed">
                    Возьми картинку персонажа, которую ты создал в первом уроке.
                  </p>
                </div>
                <div className="rounded-xl bg-white border border-[#DFE9E7] p-3 space-y-1">
                  <div className="font-extrabold text-[#168E86]">Шаг 2. Открой Студию Яндекса</div>
                  <p className="text-[#4C656C] leading-relaxed">
                    Нажми кнопку «Открыть Студию Яндекса».
                  </p>
                </div>
                <div className="rounded-xl bg-white border border-[#DFE9E7] p-3 space-y-1">
                  <div className="font-extrabold text-[#168E86]">Шаг 3. Загрузи картинку героя</div>
                  <p className="text-[#4C656C] leading-relaxed">
                    Загрузи PNG или JPG своего персонажа.
                  </p>
                </div>
                <div className="rounded-xl bg-white border border-[#DFE9E7] p-3 space-y-1">
                  <div className="font-extrabold text-[#168E86]">Шаг 4. Опиши движение</div>
                  <p className="text-[#4C656C] leading-relaxed">
                    Вставь автоматически подготовленный промпт. Важно: нейросеть должна сохранить внешний вид героя и его боковой ракурс.
                  </p>
                </div>
                <div className="rounded-xl bg-white border border-[#DFE9E7] p-3 space-y-1">
                  <div className="font-extrabold text-[#168E86]">Шаг 5. Скачай видео</div>
                  <p className="text-[#4C656C] leading-relaxed">
                    Когда видео будет готово, скачай MP4 на компьютер.
                  </p>
                </div>
                <div className="rounded-xl bg-white border border-[#DFE9E7] p-3 space-y-1">
                  <div className="font-extrabold text-[#168E86]">Шаг 6. Вернись в RENDERIA GAME STUDIO</div>
                  <p className="text-[#4C656C] leading-relaxed">
                    Загрузи видео в мастерскую. Программа сама извлечёт кадры бега, удалит однотонный фон и подготовит анимацию.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  onStepSignal({ videoPromptReviewed: true }, 'm2-s2-video-prompt');
                  onGoToStep('m2-s3-video-trim');
                }}
                className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#9679DD] hover:bg-[#7D60C5] text-white text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer shadow-sm whitespace-nowrap shrink-0"
              >
                <Film className="w-4 h-4" />
                <span>Перейти к загрузке видео</span>
              </button>
            </div>
          </>
        )}
      </div>
    );
  }

  // ==================== STAGE 3: VIDEO UPLOAD & TIMELINE TRIMMING ====================
  if (stage === 'video-trim') {
    const dur = session.videoDurationSec;
    const startPct = dur > 0 ? Math.max(0, Math.min(100, (trimEval.startSec / dur) * 100)) : 0;
    const endPct = dur > 0 ? Math.max(startPct, Math.min(100, (trimEval.endSec / dur) * 100)) : 100;

    return (
      <div className="space-y-5">
        <input
          ref={videoInputRef}
          type="file"
          accept="video/mp4,video/webm,video/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleUploadSourceVideoFile(f);
            e.target.value = '';
          }}
        />

        {/* Upload Dropzone */}
        <div
          onDragOver={(e: DragEvent<HTMLDivElement>) => {
            e.preventDefault();
            if (!isExtracting) setIsDraggingFile(true);
          }}
          onDragLeave={() => setIsDraggingFile(false)}
          onDrop={(e: DragEvent<HTMLDivElement>) => {
            e.preventDefault();
            setIsDraggingFile(false);
            if (isExtracting) return;
            const f = e.dataTransfer.files?.[0];
            if (f) void handleUploadSourceVideoFile(f);
          }}
          className={`rounded-3xl border-2 border-dashed p-5 sm:p-6 text-center space-y-3 transition-colors ${
            isDraggingFile
              ? 'border-[#20B5A7] bg-[#EAF8F6]'
              : 'border-[#BFD6D2] bg-[#F8FBFA] hover:border-[#20B5A7]'
          }`}
        >
          <div className="w-12 h-12 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/30 flex items-center justify-center mx-auto text-[#168E86]">
            <Film className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <div className="font-display font-extrabold text-base text-[#263D45]">
              {session.sourceVideoFile
                ? `Загружено видео: ${session.sourceVideoFile.name}`
                : 'Загрузи видео с бегущим героем (MP4 / WebM)'}
            </div>
            <p className="text-xs text-[#667D82]">
              Перетащи файл сюда или нажми кнопку. После загрузки сразу появится шкала обрезки.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              disabled={isExtracting}
              onClick={() => videoInputRef.current?.click()}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] disabled:opacity-50 text-white text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Upload className="w-4 h-4" />
              <span>{session.sourceVideoUrl ? 'Загрузить другое видео' : 'Выбрать видеофайл'}</span>
            </button>
          </div>
        </div>

        {/* Video Player & Timeline Trimmer */}
        {session.sourceVideoUrl && (
          <div className="rounded-3xl border-2 border-[#20B5A7]/40 bg-white p-4 sm:p-5 space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
              <div className="lg:col-span-6">
                <video
                  ref={playerVideoRef}
                  src={session.sourceVideoUrl}
                  controls
                  muted
                  playsInline
                  onLoadedMetadata={(e) => {
                    const vd = e.currentTarget.duration;
                    if (Number.isFinite(vd) && vd > 0) {
                      setSession((prev) => {
                        const alreadySet =
                          prev.videoDurationSec > 0 &&
                          prev.trimEndSec > prev.trimStartSec &&
                          prev.trimEndSec <= vd;
                        return {
                          ...prev,
                          videoDurationSec: vd,
                          trimStartSec: alreadySet ? prev.trimStartSec : 0,
                          trimEndSec: alreadySet ? prev.trimEndSec : Number(vd.toFixed(2)),
                        };
                      });
                    }
                  }}
                  onPause={() => setIsPlayingFragment(false)}
                  className="w-full max-h-60 rounded-2xl bg-black object-contain"
                />
              </div>

              <div className="lg:col-span-6 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#263D45] inline-flex items-center gap-1.5">
                    <Scissors className="w-4 h-4 text-[#20B5A7]" />
                    <span>Выбери рабочий фрагмент бега</span>
                  </span>
                  {dur > 0 && (
                    <span className="text-xs font-extrabold text-[#168E86] tabular-nums">
                      {formatSec(trimEval.startSec)} – {formatSec(trimEval.endSec)} (длина: {formatSec(trimEval.selectedDurationSec)})
                    </span>
                  )}
                </div>

                {/* Tactile Timeline with Draggable Handles */}
                {dur > 0 && (
                  <div className="space-y-3">
                    <div
                      ref={timelineTrackRef}
                      className="relative h-12 rounded-xl bg-[#EDF3F2] border border-[#DFE9E7] select-none touch-none"
                    >
                      {/* Active Selected Window */}
                      <div
                        className="absolute top-1.5 bottom-1.5 rounded-lg bg-[#20B5A7]/30 border-2 border-[#20B5A7]"
                        style={{
                          left: `${startPct}%`,
                          width: `${Math.max(2, endPct - startPct)}%`,
                        }}
                      />
                      {/* Start Handle */}
                      <button
                        type="button"
                        aria-label="Начало фрагмента"
                        onPointerDown={(e) => {
                          e.preventDefault();
                          setDraggingHandle('start');
                        }}
                        className="absolute top-0 bottom-0 -ml-2.5 w-5 rounded-lg bg-[#20B5A7] hover:bg-[#168E86] text-white flex items-center justify-center shadow-sm cursor-ew-resize"
                        style={{ left: `${startPct}%` }}
                      >
                        <span className="w-0.5 h-5 bg-white rounded-full" />
                      </button>
                      {/* End Handle */}
                      <button
                        type="button"
                        aria-label="Конец фрагмента"
                        onPointerDown={(e) => {
                          e.preventDefault();
                          setDraggingHandle('end');
                        }}
                        className="absolute top-0 bottom-0 -ml-2.5 w-5 rounded-lg bg-[#9679DD] hover:bg-[#7D60C5] text-white flex items-center justify-center shadow-sm cursor-ew-resize"
                        style={{ left: `${endPct}%` }}
                      >
                        <span className="w-0.5 h-5 bg-white rounded-full" />
                      </button>
                    </div>

                    {/* Fine accessible range inputs */}
                    <div className="grid grid-cols-2 gap-3 text-[11px] font-bold text-[#4C656C] tabular-nums">
                      <label className="space-y-1">
                        <span>Начало: {formatSec(trimEval.startSec)}</span>
                        <input
                          type="range"
                          min={0}
                          max={Math.max(0.2, Number((dur - 0.2).toFixed(2)))}
                          step={0.1}
                          value={trimEval.startSec}
                          onChange={(e) => {
                            const nextStart = Number(e.target.value);
                            setSession((prev) => ({
                              ...prev,
                              trimStartSec: Math.min(nextStart, Math.max(0, prev.trimEndSec - 0.2)),
                            }));
                          }}
                          className="w-full accent-[#20B5A7]"
                        />
                      </label>
                      <label className="space-y-1">
                        <span>Конец: {formatSec(trimEval.endSec)}</span>
                        <input
                          type="range"
                          min={0.2}
                          max={Number(dur.toFixed(2))}
                          step={0.1}
                          value={trimEval.endSec}
                          onChange={(e) => {
                            const nextEnd = Number(e.target.value);
                            setSession((prev) => ({
                              ...prev,
                              trimEndSec: Math.max(nextEnd, prev.trimStartSec + 0.2),
                            }));
                          }}
                          className="w-full accent-[#9679DD]"
                        />
                      </label>
                    </div>

                    {/* Quick Kid-Friendly Trim Buttons */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { id: 'cut_end_0_3', label: 'Убрать концовку с логотипом (-0,3 сек)' },
                          { id: 'cut_end_0_5', label: 'Убрать последние 0,5 секунды' },
                          { id: 'cut_end_1', label: 'Убрать последнюю 1 секунду' },
                          { id: 'cut_end_2', label: 'Убрать последние 2 секунды' },
                          { id: 'cut_start_0_5', label: 'Убрать первые 0,5 сек' },
                          { id: 'reset', label: 'Восстановить исходный фрагмент' },
                        ] as const
                      ).map((btn) => (
                        <button
                          key={btn.id}
                          type="button"
                          onClick={() => {
                            soundFx.playClick();
                            const next = applyQuickTrim(
                              dur,
                              session.trimStartSec,
                              session.trimEndSec,
                              btn.id,
                            );
                            setSession((prev) => ({
                              ...prev,
                              trimStartSec: next.startSec,
                              trimEndSec: next.endSec,
                            }));
                          }}
                          className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                            btn.id === 'cut_end_0_3'
                              ? 'border-[#9679DD]/50 bg-[#F8F5FD] hover:border-[#9679DD] text-[#43346D]'
                              : 'border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] text-[#263D45]'
                          }`}
                        >
                          {btn.label}
                        </button>
                      ))}
                    </div>
                    <p className="text-[11px] text-[#667D82] leading-snug">
                      Совет: если в конце ролика появился логотип генератора — нажми «Убрать концовку с логотипом (-0,3 сек)» или сдвинь правый бегунок чуть влево.
                    </p>
                  </div>
                )}

                {!trimEval.isValid && dur > 0 && (
                  <div className="rounded-xl bg-[#FFF4F1] border border-[#E05232]/50 p-2.5 text-xs font-bold text-[#7E2D18] flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-[#E05232] shrink-0" />
                    <span>{trimEval.errorMessage}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={!trimEval.isValid || isExtracting}
                    onClick={handlePlaySelectedFragment}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-white border border-[#20B5A7] hover:bg-[#EAF8F6] disabled:opacity-45 text-xs font-extrabold text-[#168E86] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Play className="w-4 h-4" />
                    <span>Воспроизвести выбранный фрагмент</span>
                  </button>
                </div>
              </div>
            </div>

            {isExtracting ? (
              <div className="space-y-2 pt-2 border-t border-[#EDF3F2]">
                <div className="flex items-center justify-between text-xs font-extrabold text-[#168E86]">
                  <span className="inline-flex items-center gap-1.5">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{progressLabel || 'Извлекаем кадры…'}</span>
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
                  onClick={() => {
                    if (abortControllerRef.current) {
                      abortReasonRef.current = 'user_cancelled';
                      abortControllerRef.current.abort('user_cancelled');
                    }
                    setIsExtracting(false);
                  }}
                  className="min-h-[36px] px-3 py-1 rounded-lg border border-[#E05232]/50 text-xs font-bold text-[#B54325] cursor-pointer"
                >
                  Отменить
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#EDF3F2]">
                <span className="text-xs text-[#667D82]">
                  Кадры извлекутся только из выбранного отрезка видео — лишние края в начале и конце не попадут.
                </span>
                <button
                  type="button"
                  disabled={!session.sourceVideoFile || (dur > 0 && !trimEval.isValid)}
                  onClick={() => void handleExtractFromTrimWindow({ goToFramesStage: true })}
                  className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#9679DD] hover:bg-[#7D60C5] disabled:opacity-45 text-white text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer shadow-sm whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Извлечь кадры из выбранного фрагмента</span>
                </button>
              </div>
            )}
          </div>
        )}

        {errorMsg && (
          <div className="rounded-2xl border border-[#E05232]/50 bg-[#FFF4F1] p-4 space-y-1.5 text-xs text-[#7E2D18]">
            <div className="flex items-start gap-2 font-extrabold">
              <AlertTriangle className="w-4 h-4 text-[#E05232] shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
            <div className="text-[11px] text-[#4C656C]">
              Твои предыдущие сохранённые позы героя остались без изменений.
            </div>
          </div>
        )}

        {session.diagnostic && (
          <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] overflow-hidden">
            <button
              type="button"
              onClick={() => setDiagOpen((v) => !v)}
              className="w-full px-4 py-2.5 flex items-center justify-between gap-2 text-xs font-bold text-[#4C656C] cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
                <Wrench className="w-3.5 h-3.5 text-[#667D82]" />
                <span>Диагностика для наставника</span>
              </span>
              <ChevronDown className={`w-4 h-4 text-[#667D82] transition-transform ${diagOpen ? 'rotate-180' : ''}`} />
            </button>
            {diagOpen && (
              <div className="px-4 pb-3 pt-2 border-t border-[#DFE9E7] text-[11px] text-[#4C656C] grid grid-cols-1 sm:grid-cols-3 gap-2 tabular-nums">
                <div><strong>Этап:</strong> {VIDEO_STAGE_LABELS[session.diagnostic.currentStage]}</div>
                <div><strong>Статус:</strong> {session.diagnostic.stopReason}</div>
                <div>
                  <strong>Видео:</strong>{' '}
                  {session.diagnostic.videoWidth && session.diagnostic.videoHeight
                    ? `${session.diagnostic.videoWidth}×${session.diagnostic.videoHeight}`
                    : '—'}{' '}
                  · {typeof session.diagnostic.durationSec === 'number' ? `${session.diagnostic.durationSec.toFixed(2)} с` : '—'}
                </div>
                {session.diagnostic.technicalReason && (
                  <div className="sm:col-span-3 font-mono text-[10px] text-[#7E2D18]">
                    {session.diagnostic.technicalReason}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // ==================== STAGE 4: 6-FRAME CLEAN EDITOR ====================
  if (stage === 'frames-editor') {
    const slotReadiness = evaluateEditableSlotsReadiness(session.slots);
    const poolChoices = getCandidatePoolAlternatives(session.candidatePool, session.slots);

    return (
      <div className="space-y-5">
        <input
          ref={frameUploadInputRef}
          type="file"
          accept="image/png,image/webp,image/jpeg"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f && replaceSlotIdx !== null) {
              void handleReplaceFromPngFile(replaceSlotIdx, f);
            }
            e.target.value = '';
          }}
        />

        {session.slots.length === 0 ? (
          <div className="rounded-3xl border border-[#DFE9E7] bg-[#F8FBFA] p-6 text-center space-y-3">
            <div className="font-display font-extrabold text-base text-[#263D45]">
              Сначала извлеки кадры из видео на прошлом шаге
            </div>
            <p className="text-xs text-[#667D82]">
              Загрузи MP4/WebM и выбери рабочий кусок — здесь сразу появятся 6 чистых кадров бега.
            </p>
            <button
              type="button"
              onClick={() => onGoToStep('m2-s3-video-trim')}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-sm font-extrabold cursor-pointer"
            >
              Перейти к загрузке видео
            </button>
          </div>
        ) : (
          <>
            {/* Top Simple Action Row */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-3.5">
              <div className="text-xs font-extrabold text-[#263D45] tabular-nums">
                Готово {session.slots.length - slotReadiness.deletedCount} из {session.slots.length} кадров бега
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {session.undoStack.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleUndoDelete()}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-[#20B5A7] text-xs font-extrabold text-[#168E86] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    <span>Отменить удаление</span>
                  </button>
                )}
                {session.sourceVideoFile && (
                  <button
                    type="button"
                    disabled={isExtracting}
                    onClick={() => void handleExtractFromTrimWindow({ goToFramesStage: false })}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-[#DFE9E7] hover:border-[#20B5A7] text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Повторно извлечь кадры</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onGoToStep('m2-s3-video-trim')}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-[#DFE9E7] hover:border-[#20B5A7] text-xs font-bold text-[#4C656C] cursor-pointer whitespace-nowrap shrink-0"
                >
                  Изменить обрезку
                </button>
              </div>
            </div>

            {slotReadiness.deletedCount > 0 && (
              <div className="rounded-2xl border border-[#F3C54A] bg-[#FFF9E8] p-3.5 text-xs font-bold text-[#6E5109] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[#D99B16] shrink-0" />
                <span>
                  Удалено кадров: {slotReadiness.deletedCount}. Нажми «Заменить» на пустой карточке или «Отменить удаление», чтобы собрать все 6 кадров.
                </span>
              </div>
            )}

            {session.normResult?.blockingError && (
              <div className="rounded-2xl border border-[#E05232]/50 bg-[#FFF4F1] p-3.5 text-xs font-bold text-[#7E2D18] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[#E05232] shrink-0" />
                <span>{session.normResult.blockingError}</span>
              </div>
            )}

            {!session.normResult?.blockingError &&
              session.normResult &&
              session.normResult.warnings.length > 0 && (
                <div className="rounded-2xl border border-[#F3C54A]/80 bg-[#FFFDF4] p-3.5 space-y-1 text-xs text-[#6E5109]">
                  <div className="font-extrabold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-[#D99B16] shrink-0" />
                    <span>На что обратить внимание в кадрах (при желании замени нужный кадр):</span>
                  </div>
                  <ul className="list-disc pl-5 space-y-0.5">
                    {session.normResult.warnings.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

            {/* 6 Clean Frame Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {session.slots.map((slot, idx) => {
                const preview = session.framePreviews[idx];
                const isDeleted = slot.deleted || !preview?.dataUrl;

                return (
                  <div
                    key={idx}
                    className={`rounded-2xl border-2 p-3.5 space-y-3 bg-white ${
                      isDeleted ? 'border-dashed border-[#E05232]/60 bg-[#FFF8F6]' : 'border-[#DFE9E7]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-extrabold text-[#263D45] tabular-nums">
                      <span>Кадр {idx + 1}</span>
                      {typeof slot.sourceTimeSec === 'number' && (
                        <span className="text-[11px] font-bold text-[#667D82]">
                          {formatSec(slot.sourceTimeSec)}
                        </span>
                      )}
                    </div>

                    <div
                      className="h-36 rounded-xl border border-[#EDF3F2] flex items-end justify-center p-2 relative overflow-hidden"
                      style={{
                        backgroundImage:
                          'linear-gradient(45deg, #F0F5F4 25%, transparent 25%), linear-gradient(-45deg, #F0F5F4 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #F0F5F4 75%), linear-gradient(-45deg, transparent 75%, #F0F5F4 75%)',
                        backgroundSize: '14px 14px',
                        backgroundPosition: '0 0, 0 7px, 7px -7px, -7px 0',
                      }}
                    >
                      {isDeleted ? (
                        <div className="m-auto text-center text-xs font-bold text-[#B54325] px-2">
                          Кадр удалён — выбери замену
                        </div>
                      ) : (
                        <>
                          <img
                            src={preview.dataUrl}
                            alt={`Кадр ${idx + 1}`}
                            className="max-h-28 w-auto object-contain select-none"
                          />
                          <div className="absolute left-2 right-2 bottom-1.5 h-0.5 bg-[#20B5A7]/70" />
                        </>
                      )}
                    </div>

                    {!isDeleted && preview.warnings.length > 0 && (
                      <div className="text-[11px] font-bold text-[#8A6108]">
                        {preview.warnings[0]}
                      </div>
                    )}

                    {/* 3 Simple Clear Actions per Card */}
                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        disabled={isDeleted}
                        onClick={() => setInspectIdx(idx)}
                        className="min-h-[38px] px-2 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] disabled:opacity-40 text-[11px] font-bold text-[#263D45] inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Посмотреть</span>
                      </button>

                      <button
                        type="button"
                        disabled={isDeleted}
                        onClick={() => void handleDeleteSlot(idx)}
                        className="min-h-[38px] px-2 py-1.5 rounded-xl border border-[#E05232]/40 bg-[#FFF4F1] hover:bg-[#FFE8E2] disabled:opacity-40 text-[11px] font-bold text-[#B54325] inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Удалить</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setReplaceSlotIdx(idx)}
                        className="min-h-[38px] px-2 py-1.5 rounded-xl border border-[#20B5A7] bg-[#EAF8F6] hover:bg-[#D8F2EE] text-[11px] font-extrabold text-[#168E86] inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Заменить</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Collapsible Advanced Bg & Alignment Settings */}
            <div className="rounded-2xl border border-[#DFE9E7] bg-white overflow-hidden">
              <button
                type="button"
                onClick={() => setAdvancedOpen((v) => !v)}
                className="w-full px-4 py-3 bg-[#F8FBFA] flex items-center justify-between gap-2 text-xs font-extrabold text-[#4C656C] cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5">
                  <SlidersHorizontal className="w-4 h-4 text-[#20B5A7]" />
                  <span>Дополнительные настройки (удаление фона и сдвиги)</span>
                </span>
                <ChevronDown className={`w-4 h-4 transition-transform ${advancedOpen ? 'rotate-180' : ''}`} />
              </button>

              {advancedOpen && (
                <div className="p-4 border-t border-[#EDF3F2] space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="space-y-1 text-xs">
                      <div className="flex justify-between font-bold text-[#263D45]">
                        <span>Чувствительность удаления фона</span>
                        <span className="tabular-nums">{session.tolerance}</span>
                      </div>
                      <input
                        type="range"
                        min={VIDEO_RUN_CONFIG.minBgTolerance}
                        max={VIDEO_RUN_CONFIG.maxBgTolerance}
                        value={session.tolerance}
                        onChange={(e) =>
                          setSession((prev) => ({ ...prev, tolerance: Number(e.target.value) }))
                        }
                        className="w-full accent-[#20B5A7]"
                      />
                    </label>

                    <div className="space-y-1.5">
                      <div className="text-xs font-bold text-[#263D45]">Цвет фона для удаления</div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {VIDEO_BG_COLOR_OPTIONS.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setSession((prev) => ({ ...prev, customBgHex: opt.hex }))}
                            title={opt.label}
                            className={`w-7 h-7 rounded-lg border cursor-pointer ${
                              session.customBgHex === opt.hex
                                ? 'border-[#20B5A7] ring-2 ring-[#20B5A7]/40'
                                : 'border-black/15'
                            }`}
                            style={{ backgroundColor: opt.hex }}
                          />
                        ))}
                        <button
                          type="button"
                          onClick={() => {
                            setEyedropperFrameIdx(0);
                            setEyedropperActive((v) => !v);
                          }}
                          className="min-h-[30px] px-2.5 py-1 rounded-lg bg-[#EAF8F6] border border-[#20B5A7] text-[11px] font-bold text-[#168E86] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Pipette className="w-3 h-3" />
                          <span>Пипетка</span>
                        </button>
                        {session.customBgHex && (
                          <button
                            type="button"
                            onClick={() => setSession((prev) => ({ ...prev, customBgHex: null }))}
                            className="text-[11px] font-bold text-[#667D82] underline cursor-pointer px-1"
                          >
                            Авто
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {eyedropperActive && (
                    <div className="space-y-2">
                      <div className="text-xs font-bold text-[#168E86]">
                        Нажми на цвет фона прямо на изображении кадра:
                      </div>
                      <canvas
                        ref={eyedropperCanvasRef}
                        onClick={handleEyedropperClick}
                        className="max-h-40 w-auto rounded-lg border border-[#20B5A7] cursor-crosshair"
                      />
                    </div>
                  )}

                  {/* Fine reorder & height nudges */}
                  <div className="space-y-2 pt-2 border-t border-[#EDF3F2]">
                    <div className="text-xs font-bold text-[#263D45]">
                      Точный порядок и сдвиг по высоте:
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                      {session.slots.map((_, idx) => (
                        <div key={idx} className="rounded-xl border border-[#DFE9E7] p-2 text-center space-y-1.5">
                          <div className="text-[11px] font-bold text-[#4C656C]">Кадр {idx + 1}</div>
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => void handleSwapOrder(idx, idx - 1)}
                              className="w-7 h-7 rounded-md border border-[#DFE9E7] disabled:opacity-35 inline-flex items-center justify-center cursor-pointer"
                            >
                              <ArrowLeft className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleNudgeSlot(idx, 0, -4)}
                              className="w-7 h-7 rounded-md border border-[#DFE9E7] inline-flex items-center justify-center cursor-pointer"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleNudgeSlot(idx, 0, 4)}
                              className="w-7 h-7 rounded-md border border-[#DFE9E7] inline-flex items-center justify-center cursor-pointer"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === session.slots.length - 1}
                              onClick={() => void handleSwapOrder(idx, idx + 1)}
                              className="w-7 h-7 rounded-md border border-[#DFE9E7] disabled:opacity-35 inline-flex items-center justify-center cursor-pointer"
                            >
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={!slotReadiness.ready || Boolean(session.normResult?.blockingError)}
                onClick={() => {
                  soundFx.playClick();
                  onGoToStep('m2-s5-motion-check');
                }}
                className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] disabled:opacity-45 text-white text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer shadow-sm whitespace-nowrap shrink-0"
              >
                <Play className="w-4 h-4" />
                <span>Перейти к проверке движения</span>
              </button>
            </div>
          </>
        )}

        {/* Frame Inspect Modal */}
        {inspectIdx !== null && session.framePreviews[inspectIdx]?.dataUrl && (
          <div className="fixed inset-0 z-50 bg-[#263D45]/70 flex items-center justify-center p-4">
            <div className="w-full max-w-md rounded-3xl bg-white border border-[#DFE9E7] p-5 space-y-4 shadow-xl">
              <div className="flex items-center justify-between gap-2">
                <div className="font-display font-extrabold text-base text-[#263D45]">
                  Просмотр: Кадр {inspectIdx + 1}
                </div>
                <button
                  type="button"
                  onClick={() => setInspectIdx(null)}
                  className="w-9 h-9 rounded-xl border border-[#DFE9E7] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div
                className={`h-64 rounded-2xl border border-[#DFE9E7] flex items-center justify-center p-4 ${
                  inspectBgMode === 'dark'
                    ? 'bg-[#263D45]'
                    : inspectBgMode === 'light'
                      ? 'bg-white'
                      : ''
                }`}
                style={
                  inspectBgMode === 'checker'
                    ? {
                        backgroundImage:
                          'linear-gradient(45deg, #EEF3F2 25%, transparent 25%), linear-gradient(-45deg, #EEF3F2 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #EEF3F2 75%), linear-gradient(-45deg, transparent 75%, #EEF3F2 75%)',
                        backgroundSize: '18px 18px',
                        backgroundPosition: '0 0, 0 9px, 9px -9px, -9px 0',
                      }
                    : undefined
                }
              >
                <img
                  src={session.framePreviews[inspectIdx].dataUrl}
                  alt={`Кадр ${inspectIdx + 1}`}
                  className="max-h-56 w-auto object-contain"
                />
              </div>
              <div className="flex items-center justify-center gap-2 text-xs font-bold">
                {(
                  [
                    { id: 'checker', label: 'Прозрачность' },
                    { id: 'light', label: 'Светлый фон' },
                    { id: 'dark', label: 'Тёмный фон' },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setInspectBgMode(mode.id)}
                    className={`min-h-[34px] px-3 py-1 rounded-lg border cursor-pointer ${
                      inspectBgMode === mode.id
                        ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#168E86]'
                        : 'bg-white border-[#DFE9E7] text-[#4C656C]'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Frame Replace Modal (Candidate pool OR custom PNG upload) */}
        {replaceSlotIdx !== null && (
          <div className="fixed inset-0 z-50 bg-[#263D45]/70 flex items-center justify-center p-4">
            <div className="w-full max-w-2xl rounded-3xl bg-white border border-[#DFE9E7] p-5 space-y-4 shadow-xl max-h-[85vh] flex flex-col">
              <div className="flex items-center justify-between gap-2">
                <div className="font-display font-extrabold text-base text-[#263D45]">
                  Заменить Кадр {replaceSlotIdx + 1}
                </div>
                <button
                  type="button"
                  onClick={() => setReplaceSlotIdx(null)}
                  className="w-9 h-9 rounded-xl border border-[#DFE9E7] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#EDF3F2]">
                <span className="text-xs text-[#4C656C]">
                  Выбери другой кадр из загруженного видео или загрузи свой файл PNG:
                </span>
                <button
                  type="button"
                  onClick={() => frameUploadInputRef.current?.click()}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#9679DD] hover:bg-[#7D60C5] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Загрузить PNG с компьютера</span>
                </button>
              </div>

              <div className="overflow-y-auto grid grid-cols-2 sm:grid-cols-4 gap-3 py-1">
                {poolChoices.length === 0 ? (
                  <div className="col-span-full text-center text-xs text-[#667D82] py-6">
                    Запасные кадры из видео не найдены — загрузи готовый PNG кнопкой выше или переизвлеки видео.
                  </div>
                ) : (
                  poolChoices.map((cand) => {
                    const thumb = session.candidateThumbUrls[cand.candidateIndex];
                    return (
                      <button
                        key={cand.candidateIndex}
                        type="button"
                        onClick={() => void handleReplaceFromCandidate(replaceSlotIdx, cand.frame)}
                        className={`rounded-2xl border p-2 text-center space-y-1.5 cursor-pointer hover:border-[#20B5A7] ${
                          cand.isCurrentlyUsed
                            ? 'bg-[#F8FBFA] border-[#DFE9E7] opacity-80'
                            : 'bg-white border-[#20B5A7]/50'
                        }`}
                      >
                        <div className="h-24 rounded-xl bg-[#F4F8F7] flex items-center justify-center p-1 overflow-hidden">
                          {thumb ? (
                            <img src={thumb} alt={`Кандидат ${cand.candidateIndex + 1}`} className="max-h-20 w-auto object-contain" />
                          ) : null}
                        </div>
                        <div className="text-[11px] font-bold text-[#263D45] tabular-nums">
                          {formatSec(cand.timeSec)}
                        </div>
                        <div className="text-[10px] font-extrabold text-[#168E86]">
                          {cand.isCurrentlyUsed ? 'Уже используется' : 'Запасной кадр'}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== STAGE 5: MOTION CHECK & ENGINE SAVE ====================
  const activeStage5Preview =
    activeStage5Frames[previewFrameIdx % Math.max(1, activeStage5Frames.length)];
  const readinessInfo = evaluateEditableSlotsReadiness(session.slots);
  const canSaveVideoRun =
    Boolean(session.normResult) &&
    activeStage5Frames.length >= 2 &&
    !session.normResult?.blockingError &&
    readinessInfo.ready;
  const alreadySavedToEngine = Boolean(
    cfg.character.runFrames && cfg.character.runFrames.length >= 2 && cfg.character.runVideoMeta?.source === 'video',
  );

  return (
    <div className="space-y-5">
      {activeStage5Frames.length > 0 ? (
        <div className="rounded-3xl border-2 border-[#20B5A7]/50 bg-white p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display font-extrabold text-lg text-[#263D45]">
                Большой предпросмотр бега героя
              </h3>
              <p className="text-xs text-[#4C656C]">
                Проверь, как плавно перебирает ногами герой. Если нравится — нажми «Сохранить анимацию героя».
              </p>
            </div>
            {alreadySavedToEngine && (
              <div className="px-3 py-1.5 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/40 text-xs font-extrabold text-[#168E86] inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>Анимация подключена к игре</span>
              </div>
            )}
          </div>

          {/* Large Preview Canvas Box */}
          <div
            className="w-full h-64 rounded-2xl border border-[#DFE9E7] flex items-end justify-center relative overflow-hidden p-4"
            style={{
              backgroundImage:
                'linear-gradient(45deg, #EEF3F2 25%, transparent 25%), linear-gradient(-45deg, #EEF3F2 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #EEF3F2 75%), linear-gradient(-45deg, transparent 75%, #EEF3F2 75%)',
              backgroundSize: '20px 20px',
              backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
              backgroundColor: '#FFFFFF',
            }}
          >
            {activeStage5Preview && (
              <img
                src={activeStage5Preview.dataUrl}
                alt={`Бег героя — кадр ${previewFrameIdx + 1}`}
                className="max-h-52 w-auto object-contain select-none"
                style={{ transform: `scale(${cfg.character.scale || 1})`, transformOrigin: 'bottom center' }}
              />
            )}
            {showGroundLine && (
              <div className="absolute left-6 right-6 bottom-4 h-0.5 bg-[#20B5A7]" />
            )}
            <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-white/95 border border-[#DFE9E7] text-xs font-extrabold text-[#263D45] tabular-nums">
              Кадр {(previewFrameIdx % activeStage5Frames.length) + 1} из {activeStage5Frames.length}
            </div>
          </div>

          {/* Playback Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setPreviewPlaying((v) => !v)}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                {previewPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{previewPlaying ? 'Пауза' : 'Смотреть бег'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPreviewFrameIdx(0);
                  setPreviewPlaying(true);
                }}
                className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white border border-[#DFE9E7] hover:border-[#20B5A7] text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Повторить</span>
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

            <label className="flex items-center gap-2.5 text-xs font-extrabold text-[#263D45] tabular-nums">
              <span>Изменить скорость: {session.previewFps} к/с</span>
              <input
                type="range"
                min={VIDEO_RUN_CONFIG.minFps}
                max={VIDEO_RUN_CONFIG.maxFps}
                value={session.previewFps}
                onChange={(e) => {
                  const nextFps = Number(e.target.value);
                  setSession((prev) => ({ ...prev, previewFps: nextFps }));
                }}
                className="w-28 accent-[#20B5A7]"
              />
            </label>
          </div>

          {/* 6-Frame Strip Under Preview */}
          <div className="grid grid-cols-6 gap-2 pt-1">
            {activeStage5Frames.map((fp, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setPreviewPlaying(false);
                  setPreviewFrameIdx(idx);
                }}
                className={`h-16 rounded-xl border p-1 flex items-end justify-center cursor-pointer transition-colors ${
                  previewFrameIdx % activeStage5Frames.length === idx
                    ? 'border-[#20B5A7] bg-[#EAF8F6] ring-1 ring-[#20B5A7]'
                    : 'border-[#DFE9E7] bg-[#F8FBFA]'
                }`}
              >
                <img src={fp.dataUrl} alt={`Миниатюра ${idx + 1}`} className="max-h-12 w-auto object-contain" />
              </button>
            ))}
          </div>

          {errorMsg && (
            <div className="rounded-xl bg-[#FFF4F1] border border-[#E05232]/50 p-3 text-xs font-bold text-[#7E2D18]">
              {errorMsg}
            </div>
          )}

          {saveSuccessNotice && (
            <div className="rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/50 p-3 text-xs font-extrabold text-[#116E67] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#20B5A7] shrink-0" />
              <span>Отлично! Анимация бега сохранена и подключена к твоему герою.</span>
            </div>
          )}

          <div className="pt-3 border-t border-[#EDF3F2] flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onGoToStep('m2-s4-frames')}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-white border border-[#DFE9E7] hover:border-[#20B5A7] text-xs font-bold text-[#4C656C] cursor-pointer whitespace-nowrap shrink-0"
            >
              Вернуться к кадрам
            </button>

            <button
              type="button"
              disabled={isSaving || !canSaveVideoRun}
              onClick={() => void handleSaveAnimationToEngine()}
              className="min-h-[48px] px-6 py-2.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] disabled:opacity-45 text-white text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer shadow-sm whitespace-nowrap shrink-0"
            >
              {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>{isSaving ? 'Сохраняем…' : 'Сохранить анимацию героя'}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-3xl border border-[#DFE9E7] bg-[#F8FBFA] p-6 text-center space-y-3">
          <div className="font-display font-extrabold text-base text-[#263D45]">
            {animationMethod === 'manual-png'
              ? 'Раскрой «Дополнительные настройки» ниже, чтобы загрузить или подтвердить позы PNG'
              : 'Сначала извлеки и проверь 6 кадров бега на прошлых шагах'}
          </div>
          {animationMethod !== 'manual-png' && (
            <button
              type="button"
              onClick={() => onGoToStep('m2-s3-video-trim')}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-[#20B5A7] text-white text-sm font-extrabold cursor-pointer"
            >
              Загрузить видео
            </button>
          )}
        </div>
      )}

      {/* Collapsible Advanced Settings: Scale, Manual PNG Poses, 2x2 Cutter, Studio Fallbacks */}
      <div className="rounded-2xl border border-[#DFE9E7] bg-white overflow-hidden">
        <button
          type="button"
          onClick={() => setAdvancedOpen((v) => !v)}
          className="w-full px-4 py-3 bg-[#F8FBFA] flex items-center justify-between gap-2 text-xs font-extrabold text-[#4C656C] cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5">
            <SlidersHorizontal className="w-4 h-4 text-[#20B5A7]" />
            <span>Дополнительные настройки (ручные позы PNG, масштаб, лист 2×2)</span>
          </span>
          <ChevronDown className={`w-4 h-4 transition-transform ${advancedOpen ? 'rotate-180' : ''}`} />
        </button>

        {advancedOpen && (
          <div className="p-4 border-t border-[#EDF3F2] space-y-4">
            <div className="rounded-xl bg-[#F8FBFA] border border-[#DFE9E7] p-3 flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-3 text-xs font-bold text-[#263D45] tabular-nums">
                <span>Размер героя в игре: {Math.round((cfg.character.scale || 1) * 100)}%</span>
                <input
                  type="range"
                  min={0.75}
                  max={1.35}
                  step={0.05}
                  value={cfg.character.scale || 1}
                  onChange={(e) => {
                    const nextScale = Number(e.target.value);
                    onUpdateProject((prev) => ({
                      ...prev,
                      runnerGame: {
                        ...prev.runnerGame,
                        character: { ...prev.runnerGame.character, scale: nextScale },
                      },
                    }));
                  }}
                  className="w-28 accent-[#20B5A7]"
                />
              </label>
            </div>

            <HeroPoseWorkshopStep
              project={project}
              missionId={missionId}
              onUpdateProject={onUpdateProject}
              onEditHeroInBrief={onEditHeroInBrief}
              onOpenSpriteCutter={onOpenSpriteCutter}
              onPosesReadyConfirmed={() =>
                onStepSignal({ posesConfirmed: true }, 'm2-s5-motion-check')
              }
            />
          </div>
        )}
      </div>
    </div>
  );
}
