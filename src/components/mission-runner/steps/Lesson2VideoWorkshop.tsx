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
  Film,
  Image as ImageIcon,
  Layers,
  Loader2,
  Pause,
  Pipette,
  Play,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
  Wrench,
  X,
  ZoomIn,
} from 'lucide-react';
import { resolvePresetAssetDataUrlAsync } from '../../../assets/starterLibrary';
import { getAssetBlob, saveAssetBlob } from '../../../storage/indexeddb';
import { appendBuildEvent, unlockAchievementOnce } from '../../../storage/projectFactory';
import type {
  MotionCreationMethod,
  MotionKey,
  PoseKey,
  PoseSlotMeta,
  Project,
  PromptRecord,
  RunVideoMeta,
} from '../../../types/project';
import {
  AI_GENERATOR_MOTION_DISCLAIMER,
  LESSON2_MARK_QUESTIONS,
  VIDEO_BG_COLOR_OPTIONS,
  buildMotionPosePngPrompt,
  buildMotionVideoPrompt,
  extractHeroPassport,
  resolveHeroAppearance,
} from '../../../utils/heroPromptBuilder';
import { analyzeCharacterRasterPixels } from '../../../utils/imageTechnicalCheck';
import { soundFx } from '../../../utils/soundFx';
import { evaluateFourMotionsReadiness } from '../../../utils/stepGating';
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
  computeMotionPairDifference,
  hexToRgb,
  imageFileToRgbaFrame,
  rgbaFrameToPngFile,
  rgbToHex,
  type NormalizeFramesResult,
  type RgbaFrame,
} from '../../../utils/videoSpriteProcessor';
import {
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
import { VisualVideoTrimmer } from './VisualVideoTrimmer';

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

export type Lesson2MotionSessionsMap = Record<MotionKey, Lesson2VideoSessionState>;

export function createInitialLesson2MotionSessions(): Lesson2MotionSessionsMap {
  return {
    idle: createInitialLesson2VideoSession(),
    run: createInitialLesson2VideoSession(),
    jump: createInitialLesson2VideoSession(),
    fall: createInitialLesson2VideoSession(),
  };
}

export const MOTION_DEFINITIONS: Record<
  MotionKey,
  {
    key: MotionKey;
    shortTitle: string;
    fullTitle: string;
    actionHint: string;
    defaultFps: number;
  }
> = {
  idle: {
    key: 'idle',
    shortTitle: 'Idle',
    fullTitle: 'Спокойное ожидание',
    actionHint: 'Спокойная поза героя на месте. Можно оставить героя из Урока 1 или заменить позу.',
    defaultFps: 6,
  },
  run: {
    key: 'run',
    shortTitle: 'Run',
    fullTitle: 'Бег',
    actionHint: 'Герой бежит на месте в профиль вправо, руки и ноги сменяют друг друга.',
    defaultFps: 10,
  },
  jump: {
    key: 'jump',
    shortTitle: 'Jump',
    fullTitle: 'Прыжок',
    actionHint: 'Толчок от земли, взлёт вверх и согнутые ноги в позе прыжка.',
    defaultFps: 9,
  },
  fall: {
    key: 'fall',
    shortTitle: 'Fall',
    fullTitle: 'Падение',
    actionHint: 'Снижение в воздухе и подготовка ног и рук к мягкому приземлению.',
    defaultFps: 8,
  },
};

const MOTION_ORDER: MotionKey[] = ['idle', 'run', 'jump', 'fall'];

function SavedMotionThumbPreview({
  projectId,
  frameRefs,
  fps,
  alt,
}: {
  projectId: string;
  frameRefs: string[];
  fps: number;
  alt: string;
}) {
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    if (frameRefs.length <= 1) {
      setIdx(0);
      return;
    }
    const ms = Math.max(80, Math.round(1000 / Math.max(4, fps || 8)));
    const timer = window.setInterval(() => {
      setIdx((i) => (i + 1) % frameRefs.length);
    }, ms);
    return () => window.clearInterval(timer);
  }, [frameRefs.length, fps]);

  const ref = frameRefs[idx % Math.max(1, frameRefs.length)] || '';
  if (!ref) {
    return <span className="text-[10px] text-[#667D82]">Нет кадров</span>;
  }
  if (ref.startsWith('blob:')) {
    return (
      <AssetBlobImage
        projectId={projectId}
        assetId={ref.slice(5)}
        alt={alt}
        className="max-h-14 w-auto object-contain"
      />
    );
  }
  return (
    <SpriteImage
      spriteKey={ref.replace('preset:', '')}
      alt={alt}
      className="max-h-14 w-auto object-contain"
    />
  );
}

interface Lesson2VideoWorkshopProps {
  stage: Lesson2WorkshopStage;
  project: Project;
  missionId: string;
  session: Lesson2VideoSessionState;
  setSession: Dispatch<SetStateAction<Lesson2VideoSessionState>>;
  motionSessions?: Lesson2MotionSessionsMap;
  setMotionSessions?: Dispatch<SetStateAction<Lesson2MotionSessionsMap>>;
  activeMotion?: MotionKey;
  onActiveMotionChange?: (motion: MotionKey) => void;
  animationMethod: MotionCreationMethod;
  onSwitchAnimationMethod: (method: MotionCreationMethod, motion?: MotionKey) => void;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onStepSignal: (patch: Record<string, unknown>, targetStepId?: string) => void;
  onGoToStep: (stepId: string) => void;
  onOpenSpriteCutter: () => void;
  onEditHeroInBrief: () => void;
}

function formatSec(sec: number): string {
  return `${Math.max(0, sec).toFixed(1).replace('.', ',')} с`;
}

function getMotionFramesFromCharacter(
  character: Project['runnerGame']['character'],
  motion: MotionKey,
): string[] {
  switch (motion) {
    case 'idle':
      return character.idleFrames && character.idleFrames.length > 0
        ? character.idleFrames
        : character.poses.idle
          ? [character.poses.idle]
          : [];
    case 'run':
      return character.runFrames && character.runFrames.length > 0
        ? character.runFrames
        : [character.poses.runA, character.poses.runB].filter(Boolean);
    case 'jump':
      return character.jumpFrames && character.jumpFrames.length > 0
        ? character.jumpFrames
        : character.poses.jump
          ? [character.poses.jump]
          : [];
    case 'fall':
      return character.fallFrames && character.fallFrames.length > 0
        ? character.fallFrames
        : character.poses.fall
          ? [character.poses.fall]
          : [];
  }
}

function getMotionVideoMeta(
  character: Project['runnerGame']['character'],
  motion: MotionKey,
): RunVideoMeta | undefined {
  if (character.motionVideoMeta?.[motion]) return character.motionVideoMeta[motion];
  if (motion === 'run') return character.runVideoMeta;
  return undefined;
}

export function Lesson2VideoWorkshop({
  stage,
  project,
  missionId,
  session: legacySession,
  setSession: setLegacySession,
  motionSessions,
  setMotionSessions,
  activeMotion: controlledMotion,
  onActiveMotionChange,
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

  const [internalMotion, setInternalMotion] = useState<MotionKey>('run');
  const activeMotion = controlledMotion ?? internalMotion;
  const selectMotion = (m: MotionKey) => {
    soundFx.playClick();
    if (onActiveMotionChange) onActiveMotionChange(m);
    else setInternalMotion(m);
  };

  // Resolve active session & setter cleanly (multi-motion map if provided, else fallback)
  const session: Lesson2VideoSessionState = motionSessions
    ? motionSessions[activeMotion]
    : legacySession;

  const setSession: Dispatch<SetStateAction<Lesson2VideoSessionState>> = useCallback(
    (updater) => {
      if (setMotionSessions) {
        setMotionSessions((prevMap) => {
          const current = prevMap[activeMotion];
          const next = typeof updater === 'function' ? updater(current) : updater;
          return { ...prevMap, [activeMotion]: next };
        });
      } else {
        setLegacySession(updater);
      }
    },
    [activeMotion, setMotionSessions, setLegacySession],
  );

  const updateSpecificMotionSession = useCallback(
    (motion: MotionKey, updater: (prev: Lesson2VideoSessionState) => Lesson2VideoSessionState) => {
      if (setMotionSessions) {
        setMotionSessions((prevMap) => ({
          ...prevMap,
          [motion]: updater(prevMap[motion]),
        }));
      } else if (motion === activeMotion) {
        setLegacySession(updater);
      }
    },
    [activeMotion, setMotionSessions, setLegacySession],
  );

  const activeMethod: MotionCreationMethod = useMemo(() => {
    const perMotion = cfg.character.motionMethods?.[activeMotion];
    if (perMotion) return perMotion;
    if (activeMotion === 'run') return animationMethod;
    return 'video';
  }, [cfg.character.motionMethods, activeMotion, animationMethod]);

  const setMethodForMotion = (motion: MotionKey, method: MotionCreationMethod) => {
    soundFx.playClick();
    onUpdateProject((prev) => ({
      ...prev,
      runnerGame: {
        ...prev.runnerGame,
        character: {
          ...prev.runnerGame.character,
          motionMethods: {
            ...(prev.runnerGame.character.motionMethods || {}),
            [motion]: method,
          },
        },
      },
    }));
    onSwitchAnimationMethod(method, motion);
  };

  const heroAppearance = useMemo(
    () => resolveHeroAppearance(brief, project.startScreenPipeline?.heroDesign),
    [brief, project.startScreenPipeline?.heroDesign],
  );
  const passport = useMemo(
    () => extractHeroPassport(brief, heroAppearance),
    [brief, heroAppearance],
  );
  const fourMotions = useMemo(() => evaluateFourMotionsReadiness(project), [project]);

  const hasHeroReference = Boolean(cfg.character.poses.idle);
  const activeVideoPrompt = useMemo(
    () => buildMotionVideoPrompt(activeMotion, brief, heroAppearance, hasHeroReference),
    [activeMotion, brief, heroAppearance, hasHeroReference],
  );
  const activePngPrompt = useMemo(
    () => buildMotionPosePngPrompt(activeMotion, brief, heroAppearance, hasHeroReference),
    [activeMotion, brief, heroAppearance, hasHeroReference],
  );

  const [promptCopiedLocal, setPromptCopiedLocal] = useState(false);

  // Refs & transient UI states
  const videoInputRef = useRef<HTMLInputElement>(null);
  const pngBatchInputRef = useRef<HTMLInputElement>(null);
  const playerVideoRef = useRef<HTMLVideoElement>(null);
  const frameUploadInputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const abortReasonRef = useRef<'user_cancelled' | 'replaced' | 'unmount' | null>(null);
  const eyedropperCanvasRef = useRef<HTMLCanvasElement>(null);

  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [progressPercent, setProgressPercent] = useState(0);
  const [progressLabel, setProgressLabel] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [diagOpen, setDiagOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [legacyModalOpen, setLegacyModalOpen] = useState(false);
  const [eyedropperActive, setEyedropperActive] = useState(false);
  const [eyedropperFrameIdx, setEyedropperFrameIdx] = useState(0);
  const [cardsBgMode, setCardsBgMode] = useState<'checker' | 'light' | 'dark'>('checker');

  // Frame viewer / replacer modals
  const [inspectIdx, setInspectIdx] = useState<number | null>(null);
  const [inspectBgMode, setInspectBgMode] = useState<'checker' | 'light' | 'dark'>('checker');
  const [replaceSlotIdx, setReplaceSlotIdx] = useState<number | null>(null);

  // Stage 5 preview player
  const [previewPlaying, setPreviewPlaying] = useState(true);
  const [previewFrameIdx, setPreviewFrameIdx] = useState(0);
  const [showGroundLine, setShowGroundLine] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccessMotion, setSaveSuccessMotion] = useState<MotionKey | null>(null);
  const [idleEditMode, setIdleEditMode] = useState(false);

  // Mark reflection mini-quiz state
  const [markAnswers, setMarkAnswers] = useState<Record<string, string>>({});

  useEffect(() => {
    setSaveSuccessMotion(null);
    setErrorMsg(null);
    setPromptCopiedLocal(false);
    setIdleEditMode(false);
  }, [activeMotion]);

  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortReasonRef.current = 'unmount';
        abortControllerRef.current.abort('unmount');
      }
    };
  }, []);

  const rebuildPreviewsForMotion = useCallback(
    async (
      motion: MotionKey,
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
        updateSpecificMotionSession(motion, (prev) => ({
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
          motionType: motion,
        },
      );

      const generatedActive = await Promise.all(
        normalized.frames.map(async (nf, activePos) => {
          const slotIdx = activeIndexed[activePos].slotIdx;
          const { file, dataUrl } = await rgbaFrameToPngFile(
            nf.rgba,
            nf.width,
            nf.height,
            `hero_${motion}_${slotIdx + 1}.png`,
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

      updateSpecificMotionSession(motion, (prev) => ({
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
    [onStepSignal, updateSpecificMotionSession],
  );

  // Hydrate persisted video blobs and frames for activeMotion (from IndexedDB after reload or ZIP import)
  useEffect(() => {
    if (session.hydratedProjectId === project.projectId) return;
    let active = true;
    const motionToHydrate = activeMotion;

    const hydrate = async () => {
      const meta = getMotionVideoMeta(cfg.character, motionToHydrate);
      let restoredFile: File | null = session.sourceVideoFile;
      let restoredUrl: string | null = session.sourceVideoUrl;
      let duration = session.videoDurationSec || meta?.sourceVideoDurationSec || 0;
      const trimStart = meta?.trimStartSec ?? session.trimStartSec ?? 0;
      let trimEnd = meta?.trimEndSec ?? session.trimEndSec ?? duration;

      if (!restoredFile && meta?.sourceVideoAssetId) {
        const storedVideo = await getAssetBlob(project.projectId, meta.sourceVideoAssetId);
        if (storedVideo && active) {
          restoredFile = new File(
            [storedVideo.blob],
            meta.sourceVideoFileName || storedVideo.fileName || `hero_${motionToHydrate}.mp4`,
            { type: storedVideo.blob.type || 'video/mp4' },
          );
          restoredUrl = URL.createObjectURL(storedVideo.blob);
          if (duration > 0 && trimEnd <= 0) trimEnd = duration;
        }
      }

      const savedRefs = getMotionFramesFromCharacter(cfg.character, motionToHydrate);
      let restoredSlots = session.slots;
      if (restoredSlots.length === 0 && savedRefs.length > 0) {
        const loadedFrames: RgbaFrame[] = [];
        for (let i = 0; i < savedRefs.length; i++) {
          const ref = savedRefs[i];
          if (ref.startsWith('blob:')) {
            const storedFrame = await getAssetBlob(project.projectId, ref.slice(5));
            if (!storedFrame) continue;
            try {
              const f = new File(
                [storedFrame.blob],
                storedFrame.fileName || `${motionToHydrate}_${i + 1}.png`,
                { type: 'image/png' },
              );
              const rgba = await imageFileToRgbaFrame(f);
              loadedFrames.push({ ...rgba, timeSec: i });
            } catch {
              // Skip unreadable
            }
          }
        }
        if (loadedFrames.length > 0 && active) {
          restoredSlots = createEditableFrameSlots(loadedFrames);
        }
      }

      const restoredOffsets =
        restoredSlots.length > 0
          ? restoredSlots.map((_, idx) =>
              meta?.manualOffsets?.[idx]
                ? {
                    dx: Number(meta.manualOffsets[idx].dx) || 0,
                    dy: Number(meta.manualOffsets[idx].dy) || 0,
                  }
                : { dx: 0, dy: 0 },
            )
          : [];

      if (!active) return;
      updateSpecificMotionSession(motionToHydrate, (prev) => ({
        ...prev,
        hydratedProjectId: project.projectId,
        sourceVideoAssetId: meta?.sourceVideoAssetId || prev.sourceVideoAssetId,
        sourceVideoFile: restoredFile,
        sourceVideoUrl: restoredUrl,
        videoDurationSec: duration,
        trimStartSec: trimStart,
        trimEndSec: trimEnd,
        slots: restoredSlots,
        manualOffsets: restoredSlots.length > 0 ? restoredOffsets : prev.manualOffsets,
        previewFps:
          meta?.fps || prev.previewFps || MOTION_DEFINITIONS[motionToHydrate].defaultFps,
      }));

      if (restoredSlots.length > 0) {
        void rebuildPreviewsForMotion(
          motionToHydrate,
          restoredSlots,
          VIDEO_RUN_CONFIG.defaultBgTolerance,
          null,
          restoredOffsets,
          [],
        );
      }
    };

    void hydrate();
    return () => {
      active = false;
    };
  }, [
    activeMotion,
    project.projectId,
    cfg.character,
    session.hydratedProjectId,
    session.sourceVideoFile,
    session.sourceVideoUrl,
    session.videoDurationSec,
    session.trimStartSec,
    session.trimEndSec,
    session.slots,
    updateSpecificMotionSession,
    rebuildPreviewsForMotion,
  ]);

  // Re-normalize automatically when tolerance / bg / offsets change in frames editor
  const initialMountEffectRef = useRef(true);
  useEffect(() => {
    if (initialMountEffectRef.current) {
      initialMountEffectRef.current = false;
      return;
    }
    if (stage !== 'frames-editor' || session.slots.length === 0) return;
    const timer = window.setTimeout(() => {
      void rebuildPreviewsForMotion(
        activeMotion,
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

  // Distinctness validation between motions (Jump vs Run, Fall vs Jump)
  const motionDistinctnessWarning = useMemo(() => {
    if (!motionSessions || activeStage5Frames.length === 0) return null;
    const currentFrames = session.normResult?.frames || [];
    if (currentFrames.length === 0) return null;

    if (activeMotion === 'jump') {
      const runFrames = motionSessions.run.normResult?.frames || [];
      if (runFrames.length > 0) {
        const diff = computeMotionPairDifference(runFrames, currentFrames);
        if (!diff.isDistinct) {
          return 'Кадры прыжка (Jump) почти не отличаются от бега (Run). Проверь, что в Jump герой отталкивается и поднимает ноги в воздухе!';
        }
      }
    }
    if (activeMotion === 'fall') {
      const jumpFrames = motionSessions.jump.normResult?.frames || [];
      if (jumpFrames.length > 0) {
        const diff = computeMotionPairDifference(jumpFrames, currentFrames);
        if (!diff.isDistinct) {
          return 'Кадры падения (Fall) почти повторяют прыжок (Jump). Убедись, что здесь герой летит вниз и готовится к приземлению!';
        }
      }
    }
    return null;
  }, [activeMotion, activeStage5Frames.length, motionSessions, session.normResult]);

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
    const promptText = activeMethod === 'manual-png' ? activePngPrompt : activeVideoPrompt;
    try {
      await navigator.clipboard.writeText(promptText);
    } catch {
      // Clipboard blocked in restricted iframe
    }
    soundFx.playSuccess();
    setPromptCopiedLocal(true);
    window.setTimeout(() => setPromptCopiedLocal(false), 2200);

    const record: PromptRecord = {
      id: `prompt-${activeMotion}-${Date.now()}`,
      missionId,
      targetType: 'character',
      title: `${MOTION_DEFINITIONS[activeMotion].fullTitle} (${MOTION_DEFINITIONS[activeMotion].shortTitle}): ${passport.summary}`,
      fields: {
        style: passport.visualStyle,
        locationOrSubject: passport.summary,
        mood: passport.mood,
        details: `Фон: #FFFFFF; движение: ${activeMotion}; цвета: ${passport.colors}`,
      },
      finalText: promptText,
      generatorService: 'yandex-alice',
      note: `Промпт для ${activeMotion} (Урок 2, #FFFFFF)`,
      createdAt: new Date().toISOString(),
    };

    onUpdateProject((prev) => ({
      ...prev,
      prompts: [record, ...prev.prompts.slice(0, 24)],
    }));

    onStepSignal({ promptCopied: true, videoPromptReviewed: true }, 'm2-s2-video-prompt');
  };

  const handleUploadSourceVideoFile = async (file: File) => {
    setErrorMsg(null);
    const targetMotion = activeMotion;
    const nextUrl = URL.createObjectURL(file);
    if (session.sourceVideoUrl) {
      URL.revokeObjectURL(session.sourceVideoUrl);
    }

    const videoAssetId = `src-video-${targetMotion}-${Date.now()}`;
    try {
      await saveAssetBlob(
        project.projectId,
        videoAssetId,
        file,
        file.name || `hero_${targetMotion}.mp4`,
      );
      onUpdateProject((prev) => {
        const oldMeta = getMotionVideoMeta(prev.runnerGame.character, targetMotion);
        const kept = prev.assets.filter(
          (a) => a.assetId !== oldMeta?.sourceVideoAssetId,
        );
        const updatedMeta: RunVideoMeta = {
          ...(oldMeta || {
            source: 'video',
            fps: MOTION_DEFINITIONS[targetMotion].defaultFps,
            updatedAt: new Date().toISOString(),
          }),
          sourceVideoAssetId: videoAssetId,
          sourceVideoFileName: file.name || `hero_${targetMotion}.mp4`,
          updatedAt: new Date().toISOString(),
        };
        return {
          ...prev,
          assets: [
            {
              assetId: videoAssetId,
              fileName: file.name || `hero_${targetMotion}.mp4`,
              mimeType: file.type || 'video/mp4',
              size: file.size,
              purpose: 'video',
              label: `Видео (${MOTION_DEFINITIONS[targetMotion].shortTitle}): ${file.name || 'video.mp4'}`,
              createdAt: new Date().toISOString(),
            },
            ...kept,
          ],
          runnerGame: {
            ...prev.runnerGame,
            character: {
              ...prev.runnerGame.character,
              motionStatuses: {
                ...(prev.runnerGame.character.motionStatuses || {}),
                [targetMotion]:
                  prev.runnerGame.character.motionStatuses?.[targetMotion] === 'ready'
                    ? 'ready'
                    : 'in_progress',
              },
              motionVideoMeta: {
                ...(prev.runnerGame.character.motionVideoMeta || {}),
                [targetMotion]: updatedMeta,
              },
              ...(targetMotion === 'run' ? { runVideoMeta: updatedMeta } : {}),
            },
          },
        };
      });
    } catch {
      // Non-fatal in mock test storage
    }

    updateSpecificMotionSession(targetMotion, (prev) => ({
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

  // Method B: Direct batch PNG upload for activeMotion
  const handleUploadMotionPngFiles = async (files: FileList | File[]) => {
    const fileArr = Array.from(files).slice(0, 8);
    if (fileArr.length === 0) return;
    setErrorMsg(null);
    const targetMotion = activeMotion;
    try {
      const loaded: RgbaFrame[] = [];
      for (let i = 0; i < fileArr.length; i++) {
        const rgba = await imageFileToRgbaFrame(fileArr[i]);
        loaded.push({ ...rgba, timeSec: i });
      }
      const slots = createEditableFrameSlots(loaded);
      const offsets = slots.map(() => ({ dx: 0, dy: 0 }));
      updateSpecificMotionSession(targetMotion, (prev) => ({
        ...prev,
        slots,
        undoStack: [],
        candidatePool: loaded,
        candidateThumbUrls: [],
        tolerance: VIDEO_RUN_CONFIG.defaultBgTolerance,
        customBgHex: null,
        manualOffsets: offsets,
        extractionWarnings: [],
      }));
      await rebuildPreviewsForMotion(
        targetMotion,
        slots,
        VIDEO_RUN_CONFIG.defaultBgTolerance,
        null,
        offsets,
        [],
      );
      onStepSignal({ videoPromptReviewed: true, framesExtracted: true }, 'm2-s2-video-prompt');
      soundFx.playSuccess();
      onGoToStep('m2-s4-frames');
    } catch (err) {
      soundFx.playError();
      setErrorMsg(err instanceof Error ? err.message : 'Не удалось загрузить PNG позы.');
    }
  };

  const handleExtractFromTrimWindow = async (opts?: { goToFramesStage?: boolean }) => {
    const targetMotion = activeMotion;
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
      runId: `vrun-${targetMotion}-${Date.now()}`,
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
      updateSpecificMotionSession(targetMotion, (prev) => ({
        ...prev,
        diagnostic: { ...liveDiag },
      }));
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
      setProgressLabel(`Выбираем 6 ключевых кадров (${MOTION_DEFINITIONS[targetMotion].shortTitle})…`);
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

      const candidateThumbs = await Promise.all(
        extracted.candidates.map(async (c, i) => {
          const { dataUrl } = await rgbaFrameToPngFile(c.rgba, c.width, c.height, `cand_${i}.png`);
          return dataUrl;
        }),
      );

      const slots = createEditableFrameSlots(selection.selectedFrames);
      const offsets = slots.map(() => ({ dx: 0, dy: 0 }));
      const extraWarnings = selection.tooSimilar && selection.warning ? [selection.warning] : [];

      updateSpecificMotionSession(targetMotion, (prev) => ({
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
      setProgressLabel('Удаляем белый фон #FFFFFF и проверяем линию земли…');
      const normalized = await rebuildPreviewsForMotion(
        targetMotion,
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

  const handleConfirmLesson1Idle = () => {
    const idleRef = cfg.character.lesson1HeroRef || cfg.character.poses.idle;
    if (!idleRef) return;
    const now = new Date().toISOString();
    soundFx.playSuccess();
    onUpdateProject((prev) => {
      const baseIdleRef = prev.runnerGame.character.lesson1HeroRef || prev.runnerGame.character.poses.idle || idleRef;
      const keepIdleRef = prev.runnerGame.character.poses.idle || baseIdleRef;
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          character: {
            ...prev.runnerGame.character,
            lesson1HeroRef: baseIdleRef,
            poses: {
              ...prev.runnerGame.character.poses,
              idle: keepIdleRef,
            },
            idleFrames:
              prev.runnerGame.character.idleFrames && prev.runnerGame.character.idleFrames.length > 0
                ? prev.runnerGame.character.idleFrames
                : [keepIdleRef],
            motionMethods: {
              ...(prev.runnerGame.character.motionMethods || {}),
              idle: 'manual-png',
            },
            motionStatuses: {
              ...(prev.runnerGame.character.motionStatuses || {}),
              idle: 'ready',
            },
            motionVideoMeta: {
              ...(prev.runnerGame.character.motionVideoMeta || {}),
              idle: {
                ...(prev.runnerGame.character.motionVideoMeta?.idle || {
                  source: 'manual-png',
                  fps: 6,
                }),
                source: 'manual-png',
                fps: 6,
                updatedAt: now,
                confirmedInStage5: true,
              },
            },
          },
        },
        buildEvents: appendBuildEvent(
          prev.buildEvents,
          'Подтверждена поза Idle из Урока 1',
          'Герой Урока 1 сохранён как спокойная поза ожидания.',
        ),
      };
    });
    onStepSignal({ idleConfirmed: true, idleSaved: true }, 'm2-s5-motion-check');
    onStepSignal({ videoPromptReviewed: true }, 'm2-s2-video-prompt');
    setSaveSuccessMotion('idle');
    if (onActiveMotionChange) onActiveMotionChange('run');
    else setInternalMotion('run');
    onGoToStep('m2-s2-video-prompt');
  };

  const reusableVideoDonor: MotionKey | null = useMemo(() => {
    const searchOrder: MotionKey[] =
      activeMotion === 'fall'
        ? ['jump', 'run', 'idle']
        : activeMotion === 'jump'
          ? ['fall', 'run', 'idle']
          : ['jump', 'fall', 'run', 'idle'];
    for (const m of searchOrder) {
      if (m === activeMotion) continue;
      const ms = motionSessions?.[m];
      const meta = getMotionVideoMeta(cfg.character, m);
      if (ms?.sourceVideoFile || meta?.sourceVideoAssetId) {
        return m;
      }
    }
    return null;
  }, [activeMotion, motionSessions, cfg.character]);

  const handleReuseExistingVideo = async (donor: MotionKey) => {
    setErrorMsg(null);
    const targetMotion = activeMotion;
    const donorSession = motionSessions?.[donor];
    const donorMeta = getMotionVideoMeta(cfg.character, donor);

    let file = donorSession?.sourceVideoFile || null;
    let assetId = donorSession?.sourceVideoAssetId || donorMeta?.sourceVideoAssetId;
    if (!file && assetId) {
      try {
        const stored = await getAssetBlob(project.projectId, assetId);
        if (stored) {
          file = new File(
            [stored.blob],
            donorMeta?.sourceVideoFileName || stored.fileName || `hero_${donor}.mp4`,
            { type: stored.blob.type || 'video/mp4' },
          );
        }
      } catch {
        // Ignore read error
      }
    }
    if (!file) {
      setErrorMsg('Не удалось открыть уже загруженное видео. Попробуй выбрать файл с компьютера.');
      return;
    }

    const nextUrl = URL.createObjectURL(file);
    if (session.sourceVideoUrl) {
      URL.revokeObjectURL(session.sourceVideoUrl);
    }

    const duration = donorSession?.videoDurationSec || donorMeta?.sourceVideoDurationSec || 0;
    const donorEnd = donorSession?.trimEndSec || donorMeta?.trimEndSec || 0;
    const smartStart =
      targetMotion === 'fall' && donor === 'jump' && duration > 0 && donorEnd > 0 && donorEnd < duration - 0.4
        ? Number(donorEnd.toFixed(2))
        : 0;
    const smartEnd = duration > 0 ? Number(duration.toFixed(2)) : 0;

    updateSpecificMotionSession(targetMotion, (prev) => ({
      ...prev,
      sourceVideoAssetId: assetId,
      sourceVideoFile: file,
      sourceVideoUrl: nextUrl,
      videoDurationSec: duration,
      trimStartSec: smartStart,
      trimEndSec: smartEnd,
    }));

    if (assetId) {
      onUpdateProject((prev) => ({
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          character: {
            ...prev.runnerGame.character,
            motionMethods: {
              ...(prev.runnerGame.character.motionMethods || {}),
              [targetMotion]: 'video',
            },
            motionVideoMeta: {
              ...(prev.runnerGame.character.motionVideoMeta || {}),
              [targetMotion]: {
                ...(prev.runnerGame.character.motionVideoMeta?.[targetMotion] || {
                  source: 'video',
                  fps: MOTION_DEFINITIONS[targetMotion].defaultFps,
                  updatedAt: new Date().toISOString(),
                }),
                sourceVideoAssetId: assetId,
                sourceVideoFileName: file!.name,
                sourceVideoDurationSec: duration || undefined,
              },
            },
          },
        },
      }));
    }

    soundFx.playSuccess();
    onGoToStep('m2-s3-video-trim');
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
    await rebuildPreviewsForMotion(
      activeMotion,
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
    await rebuildPreviewsForMotion(
      activeMotion,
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
    await rebuildPreviewsForMotion(
      activeMotion,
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
    await rebuildPreviewsForMotion(
      activeMotion,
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
              dx: Math.max(-72, Math.min(72, off.dx + dxDelta)),
              dy: Math.max(-72, Math.min(72, off.dy + dyDelta)),
            }
          : off,
      ),
    }));
  };

  const handleResetSlotOffset = (idx: number) => {
    soundFx.playClick();
    setSession((prev) => ({
      ...prev,
      manualOffsets: prev.manualOffsets.map((off, i) => (i === idx ? { dx: 0, dy: 0 } : off)),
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

  const handleSaveActiveMotionToEngine = async () => {
    const targetMotion = activeMotion;
    const readinessInfo = evaluateEditableSlotsReadiness(session.slots);
    const minFramesRequired = activeMethod === 'manual-png' ? 1 : 2;
    if (
      !session.normResult ||
      activeStage5Frames.length < minFramesRequired ||
      session.normResult.blockingError ||
      (activeMethod === 'video' && !readinessInfo.ready && activeStage5Frames.length < 2)
    ) {
      setErrorMsg('Проверь, что кадры загружены, очищены от фона и без ошибок.');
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
        const assetId = `${targetMotion}-frame-${batchTs}-${i + 1}`;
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
          label: `${MOTION_DEFINITIONS[targetMotion].fullTitle} · Кадр ${i + 1}`,
          createdAt: now,
        });
      }

      const firstRef = frameRefs[0];
      const oppositeIdx = frameRefs.length >= 4 ? 3 : frameRefs.length - 1;
      const secondRef = frameRefs[oppositeIdx] || firstRef;
      const metaA: PoseSlotMeta = {
        status: 'verified',
        identityConfirmed: true,
        technicalCheck: frameChecks[0],
        updatedAt: now,
        source: activeMethod === 'video' ? 'video-run' : 'single-pose',
      };
      const metaB: PoseSlotMeta = {
        status: 'verified',
        identityConfirmed: true,
        technicalCheck: frameChecks[oppositeIdx] || frameChecks[0],
        updatedAt: now,
        source: activeMethod === 'video' ? 'video-run' : 'single-pose',
      };

      const combinedWarnings = Array.from(
        new Set([...session.extractionWarnings, ...(session.normResult.warnings || [])]),
      );

      const nextVideoMeta: RunVideoMeta = {
        source: activeMethod,
        fps: session.previewFps,
        bgColorHex: session.customBgHex || session.normResult?.detectedBgHex,
        updatedAt: now,
        warnings: combinedWarnings,
        frameAssetIds,
        sourceVideoAssetId: session.sourceVideoAssetId,
        sourceVideoFileName: session.sourceVideoFile?.name,
        sourceVideoDurationSec: session.videoDurationSec,
        trimStartSec: session.trimStartSec,
        trimEndSec: session.trimEndSec,
        animationMethod: activeMethod,
        confirmedInStage5: true,
        footStatusLabel: session.normResult.footBaseline?.status,
        manualOffsets: session.manualOffsets.map((o) => ({ dx: o.dx, dy: o.dy })),
      };

      onUpdateProject((prev) => {
        const oldMotionIds = new Set(
          getMotionVideoMeta(prev.runnerGame.character, targetMotion)?.frameAssetIds || [],
        );
        const keptAssets = prev.assets.filter((a) => !oldMotionIds.has(a.assetId));
        const preservedL1Hero =
          prev.runnerGame.character.lesson1HeroRef || prev.runnerGame.character.poses.idle || undefined;

        const posePatch: Partial<Record<PoseKey, string>> = {};
        const workflowPatch: Partial<Record<PoseKey, PoseSlotMeta>> = {};
        if (targetMotion === 'idle') {
          posePatch.idle = firstRef;
          workflowPatch.idle = metaA;
        } else if (targetMotion === 'run') {
          posePatch.runA = firstRef;
          posePatch.runB = secondRef;
          workflowPatch.runA = metaA;
          workflowPatch.runB = metaB;
        } else if (targetMotion === 'jump') {
          posePatch.jump = frameRefs[Math.floor(frameRefs.length / 2)] || firstRef;
          workflowPatch.jump = metaA;
        } else if (targetMotion === 'fall') {
          posePatch.fall = frameRefs[Math.floor(frameRefs.length / 2)] || firstRef;
          workflowPatch.fall = metaA;
        }

        const framesFieldPatch =
          targetMotion === 'idle'
            ? { idleFrames: frameRefs }
            : targetMotion === 'run'
              ? { runFrames: frameRefs, runVideoMeta: nextVideoMeta }
              : targetMotion === 'jump'
                ? { jumpFrames: frameRefs }
                : { fallFrames: frameRefs };

        return {
          ...prev,
          assets: [...newAssetRecords, ...keptAssets],
          runnerGame: {
            ...prev.runnerGame,
            character: {
              ...prev.runnerGame.character,
              ...(preservedL1Hero ? { lesson1HeroRef: preservedL1Hero } : {}),
              singlePoseMode: false,
              ...framesFieldPatch,
              motionMethods: {
                ...(prev.runnerGame.character.motionMethods || {}),
                [targetMotion]: activeMethod,
              },
              motionVideoMeta: {
                ...(prev.runnerGame.character.motionVideoMeta || {}),
                [targetMotion]: nextVideoMeta,
              },
              motionStatuses: {
                ...(prev.runnerGame.character.motionStatuses || {}),
                [targetMotion]: 'ready',
              },
              poses: {
                ...prev.runnerGame.character.poses,
                ...posePatch,
              },
              poseWorkflow: {
                ...(prev.runnerGame.character.poseWorkflow || {}),
                ...workflowPatch,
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
            `Сохранено движение «${MOTION_DEFINITIONS[targetMotion].fullTitle}»`,
            `${frameRefs.length} кадр(ов) подключены к игровому движку.`,
          ),
        };
      });

      onStepSignal(
        {
          posesConfirmed: true,
          [`${targetMotion}Saved`]: true,
          ...(targetMotion === 'run' ? { runAnimationSaved: true } : {}),
        },
        'm2-s5-motion-check',
      );
      setSaveSuccessMotion(targetMotion);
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

  // ==================== SEQUENTIAL MOTION WIZARD HEADER ====================
  const activeMotionIdx = MOTION_ORDER.indexOf(activeMotion);
  const prevMotionKey: MotionKey | null =
    activeMotionIdx > 0 ? MOTION_ORDER[activeMotionIdx - 1] : null;
  const nextIncompleteMotion: MotionKey | null =
    MOTION_ORDER.find((m) => !fourMotions.motions[m].ready) ?? null;

  const canOpenMotion = (mKey: MotionKey): boolean => {
    const idx = MOTION_ORDER.indexOf(mKey);
    if (idx === 0 || fourMotions.allReady || fourMotions.motions[mKey].ready) return true;
    return MOTION_ORDER.slice(0, idx).every((prevKey) => fourMotions.motions[prevKey].ready);
  };

  const renderSequentialMotionHeader = (opts?: { hideMethodToggle?: boolean }) => {
    const stepNum = activeMotionIdx + 1;
    const activeInfo = fourMotions.motions[activeMotion];

    return (
      <div className="space-y-3">
        <div className="rounded-3xl border border-[#DFE9E7] bg-[#F8FBFA] p-3.5 sm:p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-[#263D45]">
              <Layers className="w-4 h-4 text-[#20B5A7] shrink-0" />
              <span>
                Движение {stepNum} из 4 · {MOTION_DEFINITIONS[activeMotion].fullTitle} (
                {MOTION_DEFINITIONS[activeMotion].shortTitle})
              </span>
            </div>

            {prevMotionKey && (
              <button
                type="button"
                onClick={() => {
                  selectMotion(prevMotionKey);
                  onGoToStep(
                    prevMotionKey === 'idle' && !fourMotions.motions.idle.ready
                      ? 'm2-s2-video-prompt'
                      : stage === 'video-prompt'
                        ? 'm2-s2-video-prompt'
                        : 'm2-s5-motion-check',
                  );
                }}
                className="min-h-[34px] px-3 py-1 rounded-xl bg-white border border-[#DFE9E7] hover:border-[#20B5A7] text-[11px] font-extrabold text-[#4C656C] inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Назад к {MOTION_DEFINITIONS[prevMotionKey].shortTitle}</span>
              </button>
            )}
          </div>

          {/* Sequential Progress Strip (Idle -> Run -> Jump -> Fall) */}
          <div className="grid grid-cols-4 gap-2">
            {MOTION_ORDER.map((mKey, idx) => {
              const def = MOTION_DEFINITIONS[mKey];
              const info = fourMotions.motions[mKey];
              const isSelected = activeMotion === mKey;
              const unlocked = canOpenMotion(mKey);

              return (
                <button
                  key={mKey}
                  type="button"
                  disabled={!unlocked}
                  data-motion-card={mKey}
                  onClick={() => {
                    if (!unlocked) return;
                    selectMotion(mKey);
                    if (stage === 'frames-editor' || stage === 'video-trim') {
                      if (!info.ready && mKey !== activeMotion) {
                        onGoToStep('m2-s2-video-prompt');
                      }
                    }
                  }}
                  title={
                    unlocked
                      ? info.ready
                        ? `Открыть и изменить ${def.shortTitle}`
                        : `Открыть ${def.shortTitle}`
                      : `Сначала сохрани ${MOTION_DEFINITIONS[MOTION_ORDER[Math.max(0, idx - 1)]].shortTitle}`
                  }
                  className={`px-2.5 py-2 rounded-2xl border-2 text-left transition-all ${
                    isSelected
                      ? 'bg-white border-[#20B5A7] shadow-xs ring-2 ring-[#20B5A7]/15 cursor-pointer'
                      : info.ready
                        ? 'bg-[#EAF8F6]/70 border-[#20B5A7]/40 hover:border-[#20B5A7] cursor-pointer'
                        : unlocked
                          ? 'bg-white border-[#DFE9E7] hover:border-[#20B5A7]/60 cursor-pointer'
                          : 'bg-[#F2F6F5] border-[#E4ECEA] opacity-55 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-display font-extrabold text-[11px] sm:text-xs text-[#263D45] truncate">
                      {idx + 1}. {def.shortTitle}
                    </span>
                    {info.ready ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#168E86] shrink-0" />
                    ) : null}
                  </div>
                  <div className="text-[10px] text-[#667D82] truncate mt-0.5">
                    {info.ready ? 'Сохранено' : isSelected ? 'Сейчас делаем' : 'Дальше'}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="pt-2 border-t border-[#E6EFED] flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-[#263D45]">
              <span className="font-extrabold">{MOTION_DEFINITIONS[activeMotion].fullTitle}:</span>{' '}
              <span className="text-[#4C656C]">{MOTION_DEFINITIONS[activeMotion].actionHint}</span>
              {activeInfo.ready && (
                <span className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#EAF8F6] text-[#116E67] text-[10px] font-extrabold">
                  Сохранено
                </span>
              )}
            </div>

            {!opts?.hideMethodToggle && (
              <div className="inline-flex rounded-xl bg-white border border-[#DFE9E7] p-0.5 text-[11px] font-extrabold shrink-0">
                <button
                  type="button"
                  onClick={() => setMethodForMotion(activeMotion, 'video')}
                  className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                    activeMethod === 'video'
                      ? 'bg-[#20B5A7] text-white shadow-xs'
                      : 'text-[#4C656C] hover:text-[#263D45]'
                  }`}
                >
                  Из видео (по умолчанию)
                </button>
                <button
                  type="button"
                  onClick={() => setMethodForMotion(activeMotion, 'manual-png')}
                  className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                    activeMethod === 'manual-png'
                      ? 'bg-[#9679DD] text-white shadow-xs'
                      : 'text-[#4C656C] hover:text-[#263D45]'
                  }`}
                >
                  Через PNG
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Legacy Run-only notice (never substitutes Fall with Jump!) */}
        {fourMotions.isLegacyRunOnly && !fourMotions.allReady && (
          <div className="rounded-2xl border border-[#F3C54A] bg-[#FFFDF4] p-3.5 text-xs text-[#6E5109] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-[#D99B16] shrink-0 mt-0.5" />
              <span>
                В этом проекте уже есть бег (Run), но ещё нужно добавить{' '}
                {!fourMotions.motions.idle.ready ? 'Idle, ' : ''}
                {!fourMotions.motions.jump.ready ? 'Прыжок (Jump)' : ''}
                {!fourMotions.motions.jump.ready && !fourMotions.motions.fall.ready ? ' и ' : ''}
                {!fourMotions.motions.fall.ready ? 'Падение (Fall)' : ''}. Идём по шагам!
              </span>
            </div>
            {nextIncompleteMotion && activeMotion !== nextIncompleteMotion && (
              <button
                type="button"
                onClick={() => {
                  selectMotion(nextIncompleteMotion);
                  onGoToStep('m2-s2-video-prompt');
                }}
                className="px-3 py-1.5 rounded-xl bg-[#F3C54A] text-[#263D45] font-extrabold cursor-pointer shrink-0"
              >
                Создать {MOTION_DEFINITIONS[nextIncompleteMotion].shortTitle}
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  // ==================== EXPLICIT LESSON 1 IDLE KEEP / CHANGE CARD ====================
  const renderIdleChoiceCard = () => {
    const heroRef = cfg.character.lesson1HeroRef || cfg.character.poses.idle;
    const alreadyConfirmed = fourMotions.motions.idle.ready;

    return (
      <div
        data-testid="idle-choice-card"
        className="rounded-3xl border-2 border-[#20B5A7]/45 bg-white p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#168E86]">
              Шаг 1 из 4 · Спокойное ожидание (Idle)
            </div>
            <h3 className="font-display font-extrabold text-lg sm:text-xl text-[#263D45]">
              Выбери позу ожидания (Idle) для своего героя
            </h3>
            <p className="text-xs sm:text-sm text-[#4C656C] max-w-2xl">
              Это твой герой из Урока 1. Ты можешь оставить его спокойную позу как Idle или создать новую анимацию ожидания на белом фоне #FFFFFF. Картинка героя из Урока 1 в любом случае сохранится.
            </p>
          </div>
          {alreadyConfirmed && (
            <div className="px-3 py-1.5 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/40 text-xs font-extrabold text-[#116E67] inline-flex items-center gap-1.5 shrink-0">
              <CheckCircle2 className="w-4 h-4" />
              <span>Idle сохранён</span>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-4 flex flex-col sm:flex-row items-center gap-5">
          <div className="w-36 h-40 rounded-2xl border border-[#20B5A7]/35 bg-white flex items-end justify-center p-3 relative shrink-0">
            {heroRef ? (
              heroRef.startsWith('blob:') ? (
                <AssetBlobImage
                  projectId={project.projectId}
                  assetId={heroRef.slice(5)}
                  alt={passport.summary}
                  className="max-h-32 w-auto object-contain"
                />
              ) : (
                <SpriteImage
                  spriteKey={heroRef.replace('preset:', '')}
                  alt={passport.summary}
                  className="max-h-32 w-auto object-contain"
                />
              )
            ) : (
              <span className="m-auto text-xs text-[#667D82] text-center">
                Герой из Урока 1 не загружен
              </span>
            )}
            <div className="absolute left-3 right-3 bottom-2.5 h-0.5 bg-[#20B5A7]/80 pointer-events-none" />
          </div>

          <div className="flex-1 min-w-0 space-y-3 text-center sm:text-left">
            <div className="font-display font-extrabold text-base sm:text-lg text-[#263D45]">
              {passport.summary}
            </div>
            <p className="text-xs text-[#4C656C] leading-relaxed">
              Idle включается в игре, когда игрок останавливается и стоит на платформе.
            </p>
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 pt-1">
              {heroRef && (
                <button
                  type="button"
                  onClick={handleConfirmLesson1Idle}
                  className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer shadow-xs"
                >
                  <Check className="w-4 h-4" />
                  <span>Оставить эту позу</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setIdleEditMode(true);
                  if (stage !== 'video-prompt') {
                    onGoToStep('m2-s2-video-prompt');
                  }
                }}
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-white border-2 border-[#9679DD]/60 hover:border-[#9679DD] text-[#43346D] text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Изменить позу</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // ==================== REUSE COMBINED VIDEO SHORTCUT ====================
  const renderReusableVideoBanner = () => {
    if (!reusableVideoDonor || activeMethod !== 'video') return null;
    const donorTitle = MOTION_DEFINITIONS[reusableVideoDonor].fullTitle;
    const donorShort = MOTION_DEFINITIONS[reusableVideoDonor].shortTitle;

    return (
      <div className="rounded-2xl border-2 border-[#20B5A7]/45 bg-[#EAF8F6]/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="text-xs font-extrabold text-[#116E67]">
            Уже загружено видео (из «{donorTitle} · {donorShort}»)
          </div>
          <p className="text-xs text-[#263D45] leading-relaxed">
            Если в одном видео есть сразу несколько движений (например, прыжок и падение), можно выбрать другой отрезок из этого же ролика!
          </p>
        </div>
        <button
          type="button"
          disabled={isExtracting}
          onClick={() => void handleReuseExistingVideo(reusableVideoDonor)}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] disabled:opacity-50 text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 shadow-xs"
        >
          <Film className="w-4 h-4" />
          <span>Использовать уже загруженное видео ({donorShort})</span>
        </button>
      </div>
    );
  };

  // ==================== STRICT SUMMARY TABLE (ONLY WHEN ALL 4 READY) ====================
  const renderMotionSummaryTable = () => {
    if (!fourMotions.allReady) return null;

    return (
      <div
        data-testid="four-motions-summary-table"
        className="rounded-3xl border-2 border-[#20B5A7] bg-white p-4 sm:p-5 space-y-4 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#168E86]">
              Итоговая таблица движений
            </div>
            <h3 className="font-display font-extrabold text-base sm:text-lg text-[#263D45]">
              Все 4 движения героя сохранены и подключены к игре!
            </h3>
          </div>
          <span className="px-3 py-1 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/40 text-xs font-extrabold text-[#116E67]">
            4 из 4 готовы
          </span>
        </div>

        <div className="divide-y divide-[#EDF3F2] rounded-2xl border border-[#DFE9E7] overflow-hidden">
          {MOTION_ORDER.map((mKey) => {
            const def = MOTION_DEFINITIONS[mKey];
            const frames = getMotionFramesFromCharacter(cfg.character, mKey);
            const meta = getMotionVideoMeta(cfg.character, mKey);
            const method = cfg.character.motionMethods?.[mKey] || meta?.source || 'video';
            const isL1Idle = mKey === 'idle' && frames.length <= 1 && method === 'manual-png';

            return (
              <div
                key={mKey}
                className="p-3 sm:p-3.5 bg-white flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-16 h-16 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] flex items-end justify-center p-1.5 shrink-0">
                    <SavedMotionThumbPreview
                      projectId={project.projectId}
                      frameRefs={frames}
                      fps={meta?.fps || def.defaultFps}
                      alt={def.fullTitle}
                    />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="font-display font-extrabold text-sm text-[#263D45]">
                      {def.fullTitle} ({def.shortTitle})
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="px-2 py-0.5 rounded-md bg-[#EAF8F6] text-[#116E67] font-extrabold">
                        Сохранён
                      </span>
                      <span className="text-[#667D82] font-semibold">
                        {isL1Idle
                          ? 'Поза из Урока 1'
                          : method === 'manual-png'
                            ? `PNG · ${frames.length} кадр.`
                            : `Видео · ${frames.length} кадр.`}
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    selectMotion(mKey);
                    setIdleEditMode(false);
                    onGoToStep('m2-s2-video-prompt');
                  }}
                  className="min-h-[38px] px-4 py-1.5 rounded-xl bg-white border border-[#DFE9E7] hover:border-[#20B5A7] text-xs font-extrabold text-[#263D45] cursor-pointer shrink-0"
                >
                  Изменить
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  // ==================== SINGLE CONTEXTUAL MARK QUESTION ====================
  const renderMarkQuestionCard = () => {
    const targetQuestionId: 'run' | 'jump' | 'fall' | 'ground' | 'controls' =
      stage === 'frames-editor'
        ? 'ground'
        : stage === 'motion-check' && fourMotions.allReady
          ? 'controls'
          : activeMotion === 'jump'
            ? 'jump'
            : activeMotion === 'fall'
              ? 'fall'
              : 'run';

    const q =
      LESSON2_MARK_QUESTIONS.find((item) => item.id === targetQuestionId) ||
      LESSON2_MARK_QUESTIONS[0];
    const pickedId = markAnswers[q.id];
    const pickedOpt = q.options.find((o) => o.id === pickedId);

    return (
      <div
        data-testid={`mark-question-${q.id}`}
        className="rounded-3xl border border-[#20B5A7]/35 bg-[#EAF8F6]/70 p-4 sm:p-5 space-y-3"
      >
        <div className="text-xs font-extrabold uppercase tracking-wider text-[#168E86]">
          Вопрос от Марка · {q.topic}
        </div>

        <div className="font-display font-extrabold text-sm sm:text-base text-[#263D45]">
          {q.question}
        </div>

        <div className="grid grid-cols-1 gap-2">
          {q.options.map((opt) => {
            const isPicked = pickedId === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setMarkAnswers((prev) => ({ ...prev, [q.id]: opt.id }));
                }}
                className={`p-3 rounded-xl border text-left text-xs sm:text-sm font-semibold cursor-pointer transition-colors ${
                  isPicked
                    ? opt.isCorrect
                      ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67] font-bold'
                      : 'bg-[#FFF4F1] border-[#E05232] text-[#7E2D18]'
                    : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {pickedOpt && (
          <div
            className={`p-3 rounded-xl text-xs font-bold ${
              pickedOpt.isCorrect
                ? 'bg-white border border-[#20B5A7]/40 text-[#116E67]'
                : 'bg-[#FFF9E8] border border-[#F3C54A] text-[#6E5109]'
            }`}
          >
            {pickedOpt.isCorrect
              ? q.explanation
              : `Попробуй ещё раз! Подсказка: ${q.explanation}`}
          </div>
        )}
      </div>
    );
  };

  // ==================== STAGE 2: MOTION PROMPT & METHOD A / B ====================
  if (stage === 'video-prompt') {
    if (activeMotion === 'idle' && !idleEditMode) {
      return (
        <div className="space-y-5">
          {renderSequentialMotionHeader({ hideMethodToggle: true })}
          {renderIdleChoiceCard()}
        </div>
      );
    }

    const promptValue = activeMethod === 'manual-png' ? activePngPrompt : activeVideoPrompt;
    const referenceHeroRef = cfg.character.lesson1HeroRef || cfg.character.poses.idle;

    return (
      <div className="space-y-5">
        {renderSequentialMotionHeader()}

        {activeMotion === 'idle' && idleEditMode && (cfg.character.lesson1HeroRef || cfg.character.poses.idle) && (
          <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[#4C656C] font-semibold">
              Передумал менять Idle? Можно в любой момент вернуть позу из Урока 1.
            </span>
            <button
              type="button"
              onClick={() => setIdleEditMode(false)}
              className="font-extrabold text-[#168E86] underline cursor-pointer"
            >
              Вернуться к выбору позы из Урока 1
            </button>
          </div>
        )}

        {/* Hero Reference Card from Lesson 1 */}
        <div className="rounded-2xl border border-[#20B5A7]/40 bg-[#EAF8F6]/60 p-4 flex flex-col sm:flex-row items-center sm:items-start gap-4">
          <div className="w-24 h-28 rounded-2xl border border-[#20B5A7]/40 bg-white flex items-center justify-center p-2 shrink-0">
            {referenceHeroRef ? (
              referenceHeroRef.startsWith('blob:') ? (
                <AssetBlobImage
                  projectId={project.projectId}
                  assetId={referenceHeroRef.slice(5)}
                  alt={passport.summary}
                  className="max-h-24 w-auto object-contain"
                />
              ) : (
                <SpriteImage
                  spriteKey={referenceHeroRef.replace('preset:', '')}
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
              Твой герой из Урока 1 (образец для нейросети)
            </div>
            <div className="font-display font-extrabold text-base sm:text-lg text-[#263D45]">
              {passport.summary}
            </div>
            <p className="text-xs text-[#4C656C]">
              Во всех видео и позах используется чистый белый фон #FFFFFF, неподвижная камера и полный рост героя.
            </p>
            {referenceHeroRef && (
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

        {/* Prompt Card (Video or PNG depending on activeMethod) */}
        <div className="rounded-2xl border border-[#DFE9E7] bg-white p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-extrabold text-[#263D45]">
              Промпт для «{MOTION_DEFINITIONS[activeMotion].fullTitle} ({MOTION_DEFINITIONS[activeMotion].shortTitle})» · фон #FFFFFF
            </div>
            <span className="px-2.5 py-0.5 rounded-lg bg-[#F8FBFA] border border-[#DFE9E7] text-[10px] font-extrabold text-[#4C656C]">
              {activeMethod === 'manual-png' ? 'Для генерации PNG-поз' : 'Для генерации видео'}
            </span>
          </div>

          <textarea
            readOnly
            rows={4}
            value={promptValue}
            aria-label={`Промпт для движения ${activeMotion}`}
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

          <div className="rounded-xl bg-[#FFFDF4] border border-[#F3C54A]/80 p-3 text-xs text-[#6E5109] flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-[#D99B16] shrink-0 mt-0.5" />
            <span>{AI_GENERATOR_MOTION_DISCLAIMER}</span>
          </div>
        </div>

        {activeMethod === 'manual-png' ? (
          <div className="space-y-4">
            {/* Method B: Single-motion PNG pose upload */}
            <input
              ref={pngBatchInputRef}
              type="file"
              accept="image/png,image/webp,image/jpeg"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  void handleUploadMotionPngFiles(e.target.files);
                }
                e.target.value = '';
              }}
            />

            <div className="rounded-3xl border-2 border-dashed border-[#9679DD]/50 bg-[#F8F5FD] p-5 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-white border border-[#9679DD]/30 flex items-center justify-center mx-auto text-[#6E52B8]">
                <ImageIcon className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <div className="font-display font-extrabold text-base text-[#263D45]">
                  Способ Б: Загрузи PNG-позы для «{MOTION_DEFINITIONS[activeMotion].fullTitle}»
                </div>
                <p className="text-xs text-[#4C656C] max-w-xl mx-auto">
                  Можно выбрать 1 или несколько PNG-картинок на белом или прозрачном фоне. Программа уберёт белый фон #FFFFFF и откроет проверку кадров.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => pngBatchInputRef.current?.click()}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-[#9679DD] hover:bg-[#7D60C5] text-white text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>Загрузить PNG-кадры для {MOTION_DEFINITIONS[activeMotion].shortTitle}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLegacyModalOpen((v) => !v)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#DFE9E7] text-xs font-bold text-[#4C656C] cursor-pointer"
                >
                  {legacyModalOpen ? 'Скрыть таблицу всех поз' : 'Таблица поз и лист 2×2'}
                </button>
              </div>
            </div>

            {errorMsg && (
              <div className="rounded-xl bg-[#FFF4F1] border border-[#E05232]/50 p-3 text-xs font-bold text-[#7E2D18]">
                {errorMsg}
              </div>
            )}

            {legacyModalOpen && (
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
            )}

            {session.slots.length > 0 && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    onStepSignal({ videoPromptReviewed: true }, 'm2-s2-video-prompt');
                    onGoToStep('m2-s4-frames');
                  }}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-sm font-extrabold cursor-pointer whitespace-nowrap shrink-0"
                >
                  Продолжить к кадрам
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            {renderReusableVideoBanner()}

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

            {/* Child-Friendly 6-Step Instructions */}
            <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-4 space-y-2.5">
              <div className="font-display font-extrabold text-sm text-[#263D45]">
                Как сделать видео с движением героя:
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs text-[#4C656C]">
                <div className="rounded-xl bg-white border border-[#DFE9E7] px-3 py-2 font-semibold">
                  Шаг 1. Скачай своего героя
                </div>
                <div className="rounded-xl bg-white border border-[#DFE9E7] px-3 py-2 font-semibold">
                  Шаг 2. Открой Студию Яндекса
                </div>
                <div className="rounded-xl bg-white border border-[#DFE9E7] px-3 py-2 font-semibold">
                  Шаг 3. Загрузи картинку героя
                </div>
                <div className="rounded-xl bg-white border border-[#DFE9E7] px-3 py-2 font-semibold">
                  Шаг 4. Опиши движение
                </div>
                <div className="rounded-xl bg-white border border-[#DFE9E7] px-3 py-2 font-semibold">
                  Шаг 5. Скачай видео
                </div>
                <div className="rounded-xl bg-white border border-[#DFE9E7] px-3 py-2 font-semibold">
                  Шаг 6. Вернись в RENDERIA GAME STUDIO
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
                <span>Перейти к загрузке и обрезке видео ({MOTION_DEFINITIONS[activeMotion].shortTitle})</span>
              </button>
            </div>
          </>
        )}
      </div>
    );
  }

  // ==================== STAGE 3: VIDEO UPLOAD & 3-STEP VISUAL TRIMMER ====================
  if (stage === 'video-trim') {
    return (
      <div className="space-y-5">
        {renderSequentialMotionHeader()}

        {!session.sourceVideoFile && renderReusableVideoBanner()}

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
                ? `Видео для ${MOTION_DEFINITIONS[activeMotion].shortTitle}: ${session.sourceVideoFile.name}`
                : `Загрузи видео для «${MOTION_DEFINITIONS[activeMotion].fullTitle}» (MP4 / WebM)`}
            </div>
            <p className="text-xs text-[#667D82]">
              Перетащи файл сюда или выбери на компьютере. Ниже откроются 3 простых шага обрезки.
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

        {/* Visual Filmstrip Timeline Trimmer */}
        {session.sourceVideoUrl && (
          <VisualVideoTrimmer
            sourceVideoFile={session.sourceVideoFile}
            sourceVideoUrl={session.sourceVideoUrl}
            videoDurationSec={session.videoDurationSec}
            trimStartSec={session.trimStartSec}
            trimEndSec={session.trimEndSec}
            isExtracting={isExtracting}
            progressPercent={progressPercent}
            progressLabel={progressLabel}
            playerVideoRef={playerVideoRef}
            motionLabel={MOTION_DEFINITIONS[activeMotion].fullTitle}
            onVideoLoadedMetadata={(vd) => {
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
            }}
            onTrimChange={(startSec, endSec) =>
              setSession((prev) => ({ ...prev, trimStartSec: startSec, trimEndSec: endSec }))
            }
            onConfirmExtract={() => void handleExtractFromTrimWindow({ goToFramesStage: true })}
            onCancelExtract={() => {
              if (abortControllerRef.current) {
                abortReasonRef.current = 'user_cancelled';
                abortControllerRef.current.abort('user_cancelled');
              }
              setIsExtracting(false);
            }}
          />
        )}

        {errorMsg && (
          <div className="rounded-2xl border border-[#E05232]/50 bg-[#FFF4F1] p-4 space-y-1.5 text-xs text-[#7E2D18]">
            <div className="flex items-start gap-2 font-extrabold">
              <AlertTriangle className="w-4 h-4 text-[#E05232] shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
            <div className="text-[11px] text-[#4C656C]">
              Твои предыдущие сохранённые позы и движения героя остались без изменений.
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

  // ==================== STAGE 4: FRAMES EDITOR, MANUAL ALIGNMENT & ICON BUTTONS ====================
  if (stage === 'frames-editor') {
    const slotReadiness = evaluateEditableSlotsReadiness(session.slots);
    const poolChoices = getCandidatePoolAlternatives(session.candidatePool, session.slots);
    const footStatus = session.normResult?.footBaseline?.status;
    const isAirborneMotion = activeMotion === 'jump' || activeMotion === 'fall';

    return (
      <div className="space-y-5">
        {renderSequentialMotionHeader()}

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
              Для «{MOTION_DEFINITIONS[activeMotion].fullTitle}» ещё нет кадров
            </div>
            <p className="text-xs text-[#667D82]">
              {activeMethod === 'manual-png'
                ? 'Загрузи отдельные PNG-кадры на экране выбора движения.'
                : 'Загрузи MP4/WebM, выбери нужный отрезок и нажми «Извлечь кадры из выбранного фрагмента».'}
            </p>
            <button
              type="button"
              onClick={() => onGoToStep(activeMethod === 'manual-png' ? 'm2-s2-video-prompt' : 'm2-s3-video-trim')}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-sm font-extrabold cursor-pointer"
            >
              {activeMethod === 'manual-png' ? 'Загрузить PNG-кадры' : 'Перейти к обрезке видео'}
            </button>
          </div>
        ) : (
          <>
            {/* Top Toolbar + 3-Background Checker Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-3.5">
              <div className="text-xs font-extrabold text-[#263D45] tabular-nums">
                Кадров для «{MOTION_DEFINITIONS[activeMotion].shortTitle}»:{' '}
                {session.slots.length - slotReadiness.deletedCount} из {session.slots.length}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* 3-bg Preview Switcher */}
                <div className="inline-flex rounded-xl bg-white border border-[#DFE9E7] p-0.5 text-[11px] font-bold">
                  {(
                    [
                      { id: 'checker', label: 'Сетка' },
                      { id: 'light', label: 'Светлый' },
                      { id: 'dark', label: 'Тёмный' },
                    ] as const
                  ).map((bg) => (
                    <button
                      key={bg.id}
                      type="button"
                      onClick={() => setCardsBgMode(bg.id)}
                      className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                        cardsBgMode === bg.id
                          ? 'bg-[#20B5A7] text-white'
                          : 'text-[#4C656C]'
                      }`}
                    >
                      {bg.label}
                    </button>
                  ))}
                </div>

                {session.undoStack.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleUndoDelete()}
                    className="min-h-[36px] px-3 py-1 rounded-xl bg-white border border-[#20B5A7] text-xs font-extrabold text-[#168E86] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    <span>Отменить удаление</span>
                  </button>
                )}

                {session.sourceVideoFile && (
                  <button
                    type="button"
                    onClick={() => onGoToStep('m2-s3-video-trim')}
                    className="min-h-[36px] px-3 py-1 rounded-xl bg-white border border-[#DFE9E7] hover:border-[#20B5A7] text-xs font-bold text-[#4C656C] cursor-pointer"
                  >
                    Изменить обрезку
                  </button>
                )}
              </div>
            </div>

            {/* Cyan Ground Line & Kid-Friendly Manual Alignment Hint (NO Auto-Align button!) */}
            <div
              className={`rounded-2xl border p-3.5 space-y-1 text-xs ${
                isAirborneMotion
                  ? 'bg-[#F8F5FD] border-[#9679DD]/50 text-[#43346D]'
                  : footStatus === 'Ноги стоят на земле'
                    ? 'bg-[#EAF8F6] border-[#20B5A7]/50 text-[#116E67]'
                    : 'bg-[#FFF9E8] border-[#F3C54A] text-[#6E5109]'
              }`}
            >
              <div className="font-extrabold flex flex-wrap items-center gap-1.5">
                <span>Линия земли (бирюзовая черта):</span>
                {footStatus && (
                  <span data-testid="foot-baseline-status" className="underline decoration-dotted">
                    {footStatus}
                  </span>
                )}
              </div>
              <p className="text-[11px] opacity-95">
                {isAirborneMotion
                  ? 'Для прыжка и падения герой может быть выше бирюзовой линии — это нормально! Подвигай нужный кадр вручную кнопками ↑ Поднять / ↓ Опустить, если хочется поправить высоту.'
                  : 'Опорные ноги должны касаться бирюзовой линии земли. Если какой-то кадр висит слишком высоко или ушёл ниже линии, нажми на карточке «↑ Поднять кадр» или «↓ Опустить кадр».'}
              </p>
            </div>

            {/* White #FFFFFF Background Removal Problem Warning */}
            {session.normResult?.hasWhiteBgProblem && (
              <div className="rounded-2xl border border-[#F28C69] bg-[#FFF4F1] p-3.5 text-xs text-[#7E2D18] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-[#E05232] shrink-0 mt-0.5" />
                  <span>
                    Возможна проблема с удалением белого фона #FFFFFF (остался светлый контур или задеты светлые части героя). Открой настройки ниже, подвигай чувствительность или выбери цвет фона пипеткой!
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setAdvancedOpen(true)}
                  className="px-3 py-1.5 rounded-xl bg-white border border-[#E05232]/40 text-[11px] font-extrabold text-[#B54325] cursor-pointer shrink-0"
                >
                  Настроить очистку фона
                </button>
              </div>
            )}

            {session.normResult?.blockingError && (
              <div className="rounded-2xl border border-[#E05232]/50 bg-[#FFF4F1] p-3.5 text-xs font-bold text-[#7E2D18] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[#E05232] shrink-0" />
                <span>{session.normResult.blockingError}</span>
              </div>
            )}

            {/* Frame Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {session.slots.map((slot, idx) => {
                const preview = session.framePreviews[idx];
                const isDeleted = slot.deleted || !preview?.dataUrl;
                const dyOffset = session.manualOffsets[idx]?.dy || 0;

                return (
                  <div
                    key={idx}
                    className={`rounded-2xl border-2 p-3.5 space-y-3 bg-white ${
                      isDeleted ? 'border-dashed border-[#E05232]/60 bg-[#FFF8F6]' : 'border-[#DFE9E7]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-[#263D45] tabular-nums">
                      <span>Кадр {idx + 1}</span>
                      {!isDeleted && dyOffset !== 0 && (
                        <button
                          type="button"
                          onClick={() => handleResetSlotOffset(idx)}
                          title="Сбросить ручной сдвиг кадра по вертикали"
                          className="px-2 py-0.5 rounded-lg bg-[#EAF8F6] border border-[#20B5A7]/40 text-[10px] font-extrabold text-[#116E67] cursor-pointer"
                        >
                          Сброс ({dyOffset > 0 ? `+${dyOffset}` : dyOffset} px)
                        </button>
                      )}
                    </div>

                    <div
                      className={`h-36 rounded-xl border border-[#EDF3F2] flex items-end justify-center p-2 relative overflow-hidden ${
                        cardsBgMode === 'dark'
                          ? 'bg-[#263D45]'
                          : cardsBgMode === 'light'
                            ? 'bg-white'
                            : ''
                      }`}
                      style={
                        cardsBgMode === 'checker'
                          ? {
                              backgroundImage:
                                'linear-gradient(45deg, #F0F5F4 25%, transparent 25%), linear-gradient(-45deg, #F0F5F4 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #F0F5F4 75%), linear-gradient(-45deg, transparent 75%, #F0F5F4 75%)',
                              backgroundSize: '14px 14px',
                              backgroundPosition: '0 0, 0 7px, 7px -7px, -7px 0',
                            }
                          : undefined
                      }
                    >
                      {isDeleted ? (
                        <div className="m-auto text-center space-y-2 px-2">
                          <div className="text-xs font-bold text-[#B54325]">
                            Кадр удалён — выбери замену
                          </div>
                          {session.undoStack.length > 0 && (
                            <button
                              type="button"
                              onClick={() => void handleUndoDelete()}
                              className="px-2.5 py-1 rounded-lg bg-white border border-[#20B5A7] text-[11px] font-extrabold text-[#168E86] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Undo2 className="w-3 h-3" />
                              <span>Отменить удаление</span>
                            </button>
                          )}
                        </div>
                      ) : (
                        <>
                          <img
                            src={preview.dataUrl}
                            alt={`Кадр ${idx + 1}`}
                            className="max-h-28 w-auto object-contain select-none"
                          />
                          {/* Visual Ground Line */}
                          <div
                            title="Линия земли"
                            className="absolute left-2 right-2 bottom-2 h-0.5 bg-[#20B5A7]/85 pointer-events-none"
                          />
                        </>
                      )}
                    </div>

                    {/* Clear Manual Vertical Adjustment Controls (No Auto-Align!) */}
                    {!isDeleted && (
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          title="Поднять кадр чуть выше относительно линии земли"
                          aria-label={`Поднять кадр ${idx + 1}`}
                          onClick={() => handleNudgeSlot(idx, 0, -4)}
                          className="min-h-[34px] px-2 py-1 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] text-[11px] font-extrabold text-[#263D45] inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5 text-[#168E86]" />
                          <span>Поднять кадр</span>
                        </button>
                        <button
                          type="button"
                          title="Опустить кадр чуть ниже относительно линии земли"
                          aria-label={`Опустить кадр ${idx + 1}`}
                          onClick={() => handleNudgeSlot(idx, 0, 4)}
                          className="min-h-[34px] px-2 py-1 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] text-[11px] font-extrabold text-[#263D45] inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5 text-[#168E86]" />
                          <span>Опустить кадр</span>
                        </button>
                      </div>
                    )}

                    {!isDeleted && preview.warnings.length > 0 && (
                      <div className="text-[11px] font-bold text-[#8A6108]">
                        {preview.warnings[0]}
                      </div>
                    )}

                    {/* Large Icon Action Buttons (Magnifier, Trash, Replace) with Hover Tooltips */}
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        disabled={isDeleted}
                        title="Посмотреть крупно"
                        aria-label={`Увеличить кадр ${idx + 1}`}
                        onClick={() => {
                          setInspectBgMode(cardsBgMode);
                          setInspectIdx(idx);
                        }}
                        className="min-h-[42px] rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] hover:bg-[#EAF8F6] disabled:opacity-40 text-[#263D45] inline-flex items-center justify-center cursor-pointer"
                      >
                        <ZoomIn className="w-5 h-5" />
                      </button>

                      <button
                        type="button"
                        disabled={isDeleted}
                        title="Удалить кадр"
                        aria-label={`Удалить кадр ${idx + 1}`}
                        onClick={() => void handleDeleteSlot(idx)}
                        className="min-h-[42px] rounded-xl border border-[#E05232]/40 bg-[#FFF4F1] hover:bg-[#FFE8E2] disabled:opacity-40 text-[#B54325] inline-flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-5 h-5" />
                      </button>

                      <button
                        type="button"
                        title="Заменить другим кадром или PNG"
                        aria-label={`Заменить кадр ${idx + 1}`}
                        onClick={() => setReplaceSlotIdx(idx)}
                        className="min-h-[42px] rounded-xl border border-[#20B5A7] bg-[#EAF8F6] hover:bg-[#D8F2EE] text-[#168E86] inline-flex items-center justify-center cursor-pointer"
                      >
                        <RefreshCw className="w-5 h-5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Collapsible Bg Tolerance, Eyedropper & Reordering */}
            <div className="rounded-2xl border border-[#DFE9E7] bg-white overflow-hidden">
              <button
                type="button"
                onClick={() => setAdvancedOpen((v) => !v)}
                className="w-full px-4 py-3 bg-[#F8FBFA] flex items-center justify-between gap-2 text-xs font-extrabold text-[#4C656C] cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5">
                  <SlidersHorizontal className="w-4 h-4 text-[#20B5A7]" />
                  <span>Ручная настройка удаления фона #FFFFFF, пипетка и порядок кадров</span>
                </span>
                <ChevronDown className={`w-4 h-4 transition-transform ${advancedOpen ? 'rotate-180' : ''}`} />
              </button>

              {advancedOpen && (
                <div className="p-4 border-t border-[#EDF3F2] space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="space-y-1 text-xs">
                      <div className="flex justify-between font-bold text-[#263D45]">
                        <span>Чувствительность очистки белого фона</span>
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
                      <div className="text-xs font-bold text-[#263D45]">
                        Ручная пипетка / цвет фона (если фон на видео нечистый)
                      </div>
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
                            Авто (#FFFFFF)
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {eyedropperActive && (
                    <div className="space-y-2">
                      <div className="text-xs font-bold text-[#168E86]">
                        Нажми на фон на картинке, чтобы указать цвет для удаления:
                      </div>
                      <canvas
                        ref={eyedropperCanvasRef}
                        onClick={handleEyedropperClick}
                        className="max-h-40 w-auto rounded-lg border border-[#20B5A7] cursor-crosshair"
                      />
                    </div>
                  )}

                  <div className="space-y-2 pt-2 border-t border-[#EDF3F2]">
                    <div className="text-xs font-bold text-[#263D45]">Порядок кадров:</div>
                    <div className="flex flex-wrap gap-2">
                      {session.slots.map((_, idx) => (
                        <div key={idx} className="rounded-xl border border-[#DFE9E7] px-2.5 py-1.5 flex items-center gap-1.5 text-[11px] font-bold">
                          <span>#{idx + 1}</span>
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => void handleSwapOrder(idx, idx - 1)}
                            className="w-6 h-6 rounded border border-[#DFE9E7] disabled:opacity-35 flex items-center justify-center cursor-pointer"
                          >
                            <ArrowLeft className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === session.slots.length - 1}
                            onClick={() => void handleSwapOrder(idx, idx + 1)}
                            className="w-6 h-6 rounded border border-[#DFE9E7] disabled:opacity-35 flex items-center justify-center cursor-pointer"
                          >
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {renderMarkQuestionCard()}

            <div className="flex justify-end">
              <button
                type="button"
                disabled={Boolean(session.normResult?.blockingError)}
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
                className={`h-64 rounded-2xl border border-[#DFE9E7] flex items-end justify-center p-4 relative ${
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
                  className="max-h-52 w-auto object-contain"
                />
                <div className="absolute left-4 right-4 bottom-4 h-0.5 bg-[#20B5A7]" />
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

        {/* Frame Replace Modal */}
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
                  Выбери другой кадр из видео или загрузи свой файл PNG:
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
                    Запасные кадры из видео не найдены — загрузи готовый PNG кнопкой выше.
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

  // ==================== STAGE 5: MOTION CHECK, NEXT MOTION CTA & STRICT SUMMARY ====================
  const activeStage5Preview =
    activeStage5Frames[previewFrameIdx % Math.max(1, activeStage5Frames.length)];
  const activeSavedInEngine = fourMotions.motions[activeMotion].ready;
  const canSaveActiveMotion =
    Boolean(session.normResult) &&
    activeStage5Frames.length >= (activeMethod === 'manual-png' ? 1 : 2) &&
    !session.normResult?.blockingError;

  return (
    <div className="space-y-5">
      {renderSequentialMotionHeader({
        hideMethodToggle:
          activeMotion === 'idle' && !idleEditMode && activeStage5Frames.length === 0,
      })}

      {activeMotion === 'idle' && !idleEditMode && activeStage5Frames.length === 0 ? (
        renderIdleChoiceCard()
      ) : activeStage5Frames.length > 0 ? (
        <div className="rounded-3xl border-2 border-[#20B5A7]/50 bg-white p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display font-extrabold text-lg text-[#263D45]">
                Предпросмотр: {MOTION_DEFINITIONS[activeMotion].fullTitle} ({MOTION_DEFINITIONS[activeMotion].shortTitle})
              </h3>
              <p className="text-xs text-[#4C656C]">
                Проверь плавность и силуэт, а затем нажми «Сохранить {MOTION_DEFINITIONS[activeMotion].shortTitle} в игру».
              </p>
            </div>
            {activeSavedInEngine && (
              <div className="px-3 py-1.5 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/40 text-xs font-extrabold text-[#168E86] inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>Сохранено</span>
              </div>
            )}
          </div>

          {motionDistinctnessWarning && (
            <div className="rounded-2xl border border-[#F3C54A] bg-[#FFF9E8] p-3 text-xs font-bold text-[#6E5109] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-[#D99B16] shrink-0 mt-0.5" />
              <span>{motionDistinctnessWarning}</span>
            </div>
          )}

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
                alt={`${activeMotion} — кадр ${previewFrameIdx + 1}`}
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
            {session.normResult?.footBaseline && (
              <div className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-white/95 border border-[#DFE9E7] text-[11px] font-bold text-[#168E86]">
                {session.normResult.footBaseline.status}
              </div>
            )}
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
                <span>{previewPlaying ? 'Пауза' : 'Смотреть движение'}</span>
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
              <span>Скорость: {session.previewFps} к/с</span>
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

          {/* Frame Strip */}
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

          {(saveSuccessMotion === activeMotion || (activeSavedInEngine && nextIncompleteMotion)) && (
            <div className="rounded-2xl bg-[#EAF8F6] border-2 border-[#20B5A7]/50 p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-[#116E67]">
                <CheckCircle2 className="w-4 h-4 text-[#20B5A7] shrink-0" />
                <span>
                  Движение «{MOTION_DEFINITIONS[activeMotion].fullTitle} ({MOTION_DEFINITIONS[activeMotion].shortTitle})» сохранено!
                </span>
              </div>

              {nextIncompleteMotion && (
                <button
                  type="button"
                  onClick={() => {
                    selectMotion(nextIncompleteMotion);
                    onGoToStep('m2-s2-video-prompt');
                  }}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-xs shrink-0"
                >
                  <span>
                    Перейти к следующему движению: {MOTION_DEFINITIONS[nextIncompleteMotion].fullTitle} (
                    {MOTION_DEFINITIONS[nextIncompleteMotion].shortTitle}) →
                  </span>
                </button>
              )}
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
              disabled={isSaving || !canSaveActiveMotion}
              onClick={() => void handleSaveActiveMotionToEngine()}
              className="min-h-[48px] px-6 py-2.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] disabled:opacity-45 text-white text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer shadow-sm whitespace-nowrap shrink-0"
            >
              {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>
                {isSaving
                  ? 'Сохраняем…'
                  : `Сохранить ${MOTION_DEFINITIONS[activeMotion].shortTitle} в игру`}
              </span>
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-3xl border border-[#DFE9E7] bg-[#F8FBFA] p-6 text-center space-y-3">
          <div className="font-display font-extrabold text-base text-[#263D45]">
            Движение «{MOTION_DEFINITIONS[activeMotion].fullTitle} ({MOTION_DEFINITIONS[activeMotion].shortTitle})» ещё не создано
          </div>
          <p className="text-xs text-[#667D82]">
            {activeMethod === 'manual-png'
              ? 'Открой экран создания и загрузи PNG-позы для этого движения.'
              : 'Создай видео по промпту, обрежь его и извлеки кадры — здесь откроется предпросмотр и кнопка сохранения.'}
          </p>
          <div className="flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={() => onGoToStep(activeMethod === 'manual-png' ? 'm2-s2-video-prompt' : 'm2-s3-video-trim')}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-[#20B5A7] text-white text-sm font-extrabold cursor-pointer"
            >
              {activeMethod === 'manual-png' ? 'Загрузить PNG' : 'Загрузить видео'}
            </button>
            <button
              type="button"
              onClick={() => onGoToStep('m2-s2-video-prompt')}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#DFE9E7] text-xs font-bold text-[#4C656C] cursor-pointer"
            >
              Открыть промпт
            </button>
          </div>
        </div>
      )}

      {/* Strict Post-Completion Summary Table (ONLY after all 4 motions are genuinely confirmed!) */}
      {renderMotionSummaryTable()}

      {/* Single Contextual Mark Question */}
      {renderMarkQuestionCard()}

      {/* Collapsible Scale & Classic Pose Workshop */}
      <div className="rounded-2xl border border-[#DFE9E7] bg-white overflow-hidden">
        <button
          type="button"
          onClick={() => setAdvancedOpen((v) => !v)}
          className="w-full px-4 py-3 bg-[#F8FBFA] flex items-center justify-between gap-2 text-xs font-extrabold text-[#4C656C] cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5">
            <SlidersHorizontal className="w-4 h-4 text-[#20B5A7]" />
            <span>Размер героя и ручная таблица поз PNG / лист 2×2</span>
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

