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
  Brush,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Film,
  Image as ImageIcon,
  Loader2,
  Mail,
  Move,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
  X,
  ZoomIn,
} from 'lucide-react';
import { resolvePresetAssetDataUrlAsync } from '../../../assets/starterLibrary';
import { getAssetBlob, saveAssetBlob } from '../../../storage/indexeddb';
import { syncSingleProjectAssetToLibrary } from '../../../storage/profileAssetLibrary';
import {
  appendBuildEvent,
  buildNeutralCharacterTestLevel,
  unlockAchievementOnce,
} from '../../../storage/projectFactory';
import type {
  ExtractionDensity,
  FrameMaskPersistenceRecord,
  FrameProcessingStatus,
  Lesson2CharacterStage,
  MotionCreationMethod,
  MotionKey,
  PoseKey,
  PoseSlotMeta,
  Project,
  PromptRecord,
  RunVideoMeta,
  SpriteNormalizationMeta,
} from '../../../types/project';
import {
  DEFAULT_VIRTUAL_SPRITE_SIZE,
  getResolvedFrameNormalizationMeta,
  upsertStateFrameNormalizationMeta,
} from '../../../utils/characterSprites';
import {
  composeFrameFromOriginalAndMask,
  createFrameMaskEditState,
  decodeSingleChannelMaskFromRgba,
  encodeSingleChannelMaskToRgba,
  propagateManualEditsToFrames,
  restoreMaskSnapshot,
  type FrameMaskEditState,
  type MaskSnapshot,
} from '../../../utils/frameMaskEditor';
import {
  downloadCharacterMotionFrames,
  downloadCharacterSpriteRef,
  sanitizeDownloadBaseName,
} from '../../../utils/assetDownload';
import {
  AI_GENERATOR_MOTION_DISCLAIMER,
  LESSON2_MARK_QUESTIONS,
  VIDEO_BG_COLOR_OPTIONS,
  analyzeVideoBgRecommendation,
  buildHeroRunVideoPrompt,
  buildStage2IdlePngPrompt,
  buildStage8FallPngPrompt,
  buildStageJumpPosePngPrompt,
  extractHeroPassport,
  resolveHeroAppearance,
  type VideoBgColorOption,
} from '../../../utils/heroPromptBuilder';
import { analyzeCharacterRasterPixels } from '../../../utils/imageTechnicalCheck';
import { STAGE_REWARDS } from '../../../data/rewardsConfig';
import { awardLesson2CoinsWithCap } from '../../../utils/lesson2MarkQuests';
import { soundFx } from '../../../utils/soundFx';
import { evaluateFourMotionsReadiness } from '../../../utils/stepGating';
import {
  extractCandidateFramesFromVideo,
  selectDistinctRunFrames,
} from '../../../utils/videoFrameExtractor';
import {
  DEFAULT_EXTRACTION_DENSITY,
  VIDEO_RUN_CONFIG,
  VIDEO_RUN_ERROR_MESSAGES,
  VideoProcessingError,
  getExtractionTargets,
  isResourceExhaustionError,
  type VideoProcessingDiagnostic,
  type VideoProcessingStage,
} from '../../../utils/videoRunConfig';
import {
  analyzeAndNormalizeFrames,
  extractForegroundPalette,
  hexToRgb,
  imageFileToRgbaFrame,
  rgbaFrameToPngFile,
  segmentCharacterSilhouetteMask,
  type NormalizeFramesResult,
  type PrecomputedFrameMaskInput,
  type RgbaFrame,
} from '../../../utils/videoSpriteProcessor';
import {
  bakeGlobalVerticalOffset,
  clampTrimWindow,
  computeEffectiveFrameOffsets,
  createEditableFrameSlots,
  evaluateAnimationFramesReadiness,
  getCandidatePoolAlternatives,
  removeFrameAndCompact,
  replaceFrameSlot,
  undoCompactFrameRemoval,
  type CompactedFrameUndoItem,
  type EditableFrameSlot,
} from '../../../utils/videoTrimSession';
import { removeWhiteBackgroundFromFile } from '../../../utils/whiteBgRemover';
import {
  PHOTOROOM_QUALITY_CHECKLIST,
  PHOTOROOM_URL,
  formatFrameExportFileName,
  inspectSingleJumpPosePng,
  type JumpPosePngInspection,
} from '../../../utils/photoroomFramePipeline';
import {
  CharacterScaleControl,
  clampCharacterScale,
} from '../../common/CharacterScaleControl';
import { PlayPreviewStage } from '../../game-builder/PlayPreviewStage';
import { FrameMaskEditorModal, type FrameMaskSavePayload } from './FrameMaskEditorModal';
import { JumpPoseStage } from './JumpPoseStage';
import {
  Lesson2FrameAlignmentModal,
  type AlignableFrameItem,
} from './Lesson2FrameAlignmentModal';
import { NormalizedSpritePreview } from './NormalizedSpritePreview';
import { PhotoRoomFramesStage } from './PhotoRoomFramesStage';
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
  status?: FrameProcessingStatus;
  reviewReasons?: string[];
  hasManualEdits?: boolean;
}

export interface PropagationUndoBatch {
  targetMotion: 'run' | 'jump';
  updatedCount: number;
  previousSnapshots: Map<number, MaskSnapshot>;
}

export interface StaticPoseMaskBundle {
  originalFrame: RgbaFrame;
  autoMask: Uint8Array;
  effectiveMask: Uint8Array;
  manualTouched: Uint8Array;
  hasManualEdits: boolean;
  status: FrameProcessingStatus;
  reviewReasons: string[];
  originalAssetId?: string;
  autoMaskAssetId?: string;
  effectiveMaskAssetId?: string;
  manualTouchedAssetId?: string;
}

export interface Lesson2VideoSessionState {
  sourceVideoAssetId?: string;
  sourceVideoFile: File | null;
  sourceVideoUrl: string | null;
  videoDurationSec: number;
  trimStartSec: number;
  trimEndSec: number;
  extractionDensity: ExtractionDensity;
  candidatePool: RgbaFrame[];
  candidateThumbUrls: string[];
  slots: EditableFrameSlot[];
  undoStack: CompactedFrameUndoItem[];
  lastPropagationBatch?: PropagationUndoBatch | null;
  tolerance: number;
  customBgHex: string | null;
  globalVerticalOffset: number;
  appliedGlobalVerticalOffset: number;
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
    extractionDensity: DEFAULT_EXTRACTION_DENSITY,
    candidatePool: [],
    candidateThumbUrls: [],
    slots: [],
    undoStack: [],
    lastPropagationBatch: null,
    tolerance: VIDEO_RUN_CONFIG.defaultBgTolerance,
    customBgHex: null,
    globalVerticalOffset: 0,
    appliedGlobalVerticalOffset: 0,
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
    fullTitle: 'Поза покоя (Idle)',
    actionHint: 'Боковая стойка вправо в полный рост на чистом белом фоне #FFFFFF.',
    defaultFps: 6,
  },
  run: {
    key: 'run',
    shortTitle: 'Run',
    fullTitle: 'Бег (Run)',
    actionHint: 'Видео бега на месте в профиль вправо, 8–12 чётких кадров.',
    defaultFps: 10,
  },
  jump: {
    key: 'jump',
    shortTitle: 'Jump',
    fullTitle: 'Прыжок (Jump)',
    actionHint: 'Видео толчка и взлёта вверх в профиль вправо.',
    defaultFps: 9,
  },
  fall: {
    key: 'fall',
    shortTitle: 'Fall',
    fullTitle: 'Падение (Fall)',
    actionHint: 'Одна статичная PNG-поза приземления, отличающаяся от Idle и Jump.',
    defaultFps: 8,
  },
};

const MOTION_ORDER: MotionKey[] = ['idle', 'run', 'jump', 'fall'];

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

function formatSec(sec: number): string {
  return `${Math.max(0, sec).toFixed(1).replace('.', ',')} с`;
}

function MarkContextQuestionCard({
  targetQuestionId,
  answers,
  onSelectAnswer,
}: {
  targetQuestionId: string;
  answers: Record<string, string>;
  onSelectAnswer: (questionId: string, optionId: string) => void;
}) {
  const question = useMemo(
    () =>
      LESSON2_MARK_QUESTIONS.find((q) => q.id === targetQuestionId) ?? LESSON2_MARK_QUESTIONS[0],
    [targetQuestionId],
  );
  const chosenId = answers[question.id];
  const chosenOption = question.options.find((o) => o.id === chosenId);

  return (
    <div
      data-testid={`mark-question-${question.id}`}
      className="p-4 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-2.5"
    >
      <div className="flex items-start gap-2.5">
        <div className="w-8 h-8 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/35 flex items-center justify-center shrink-0 text-xs font-extrabold text-[#168E86]">
          М
        </div>
        <div className="min-w-0 space-y-0.5">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#168E86]">
            Вопрос от Марка по этому шагу
          </div>
          <div className="text-xs sm:text-sm font-bold text-[#263D45]">{question.question}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {question.options.map((opt) => {
          const isPicked = chosenId === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                soundFx.playClick();
                onSelectAnswer(question.id, opt.id);
              }}
              className={`p-2.5 rounded-xl border text-left text-xs font-semibold cursor-pointer transition-colors ${
                isPicked
                  ? opt.isCorrect
                    ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#146B65]'
                    : 'bg-[#FFF3EE] border-[#E06B47] text-[#9A3314]'
                  : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {chosenOption && (
        <div
          className={`px-3 py-2 rounded-xl text-xs leading-relaxed ${
            chosenOption.isCorrect
              ? 'bg-[#EAF8F6] text-[#146B65] border border-[#20B5A7]/30'
              : 'bg-[#FFF9E8] text-[#6E5109] border border-[#F3C54A]/60'
          }`}
        >
          <strong>{chosenOption.isCorrect ? 'Верно! ' : 'Подсказка Марка: '}</strong>
          {question.explanation}
        </div>
      )}
    </div>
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
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onStepSignal: (patch: Record<string, unknown>, targetStepId?: string) => void;
  onGoToStep: (stepId: string) => void;
  onOpenSpriteCutter: () => void;
  onEditHeroInBrief: () => void;
}

const PROGRESS_NODES: Array<{
  id: string;
  label: string;
  stageTargets: Lesson2CharacterStage[];
}> = [
  { id: 'hero', label: '1. Персонаж', stageTargets: ['hero'] },
  { id: 'idle', label: '2. Поза (Idle)', stageTargets: ['idle'] },
  { id: 'run', label: '3–4. Бег (Run)', stageTargets: ['run-prompt', 'run-trim', 'run-photoroom'] },
  { id: 'run-check', label: '5. Тест бега', stageTargets: ['run-check'] },
  {
    id: 'jump',
    label: '6. Прыжок (Jump)',
    stageTargets: ['jump-pose', 'jump-prompt', 'jump-trim', 'jump-photoroom'],
  },
  { id: 'fall', label: '7. Падение (Fall)', stageTargets: ['fall'] },
  { id: 'final', label: '8. Проверка 4/4', stageTargets: ['final-check'] },
];

export function Lesson2VideoWorkshop({
  project,
  missionId,
  session: legacySession,
  setSession: setLegacySession,
  motionSessions,
  setMotionSessions,
  activeMotion: controlledMotion,
  onActiveMotionChange,
  onUpdateProject,
  onStepSignal,
  onGoToStep,
}: Lesson2VideoWorkshopProps) {
  const brief = project.gameBrief;
  const cfg = project.runnerGame;
  const fourMotions = useMemo(() => evaluateFourMotionsReadiness(project), [project]);

  const hasRunVideo = Boolean(
    motionSessions?.run.sourceVideoFile || getMotionVideoMeta(cfg.character, 'run')?.sourceVideoAssetId,
  );
  const hasRunOriginals = Boolean(
    (motionSessions?.run.slots.length ?? 0) > 0 ||
      (getMotionVideoMeta(cfg.character, 'run')?.frameMaskRecords?.length ?? 0) > 0,
  );
  const idleConfirmed = Boolean(cfg.character.idleSidePoseConfirmed || fourMotions.motions.idle.ready);
  const runReady = fourMotions.motions.run.ready || getMotionFramesFromCharacter(cfg.character, 'run').length >= 1;
  const runCheckConfirmed = Boolean(cfg.character.runCheckConfirmed);
  const jumpReady = fourMotions.motions.jump.ready || getMotionFramesFromCharacter(cfg.character, 'jump').length >= 1;
  const fallReady = fourMotions.motions.fall.ready;

  // Derive valid linear stage and clamp any out-of-order stored state
  const currentStage: Lesson2CharacterStage = useMemo(() => {
    const raw = cfg.character.lesson2Stage;
    let candidate: Lesson2CharacterStage;
    if (!raw || raw === 'hero' || raw === 'completed') {
      if (!idleConfirmed) candidate = 'idle';
      else if (!runReady) {
        candidate = hasRunOriginals ? 'run-photoroom' : hasRunVideo ? 'run-trim' : 'run-prompt';
      } else if (!runCheckConfirmed) candidate = 'run-check';
      else if (!jumpReady) candidate = 'jump-pose';
      else if (!fallReady) candidate = 'fall';
      else candidate = 'final-check';
    } else if (
      raw === 'jump-prompt' ||
      raw === 'jump-trim' ||
      raw === 'jump-photoroom'
    ) {
      // Legacy saved Jump video stages always open in the simplified static PNG Jump stage
      candidate = 'jump-pose';
    } else {
      candidate = raw;
    }

    if (candidate === 'run-prompt' && !idleConfirmed) return 'idle';
    if (candidate === 'run-trim') {
      if (!idleConfirmed) return 'idle';
      if (!hasRunVideo && !hasRunOriginals && !runReady) return 'run-prompt';
    }
    if (candidate === 'run-photoroom') {
      if (!idleConfirmed) return 'idle';
      if (!hasRunOriginals && !runReady) return hasRunVideo ? 'run-trim' : 'run-prompt';
    }
    if (candidate === 'run-check') {
      if (!idleConfirmed) return 'idle';
      if (!runReady) return hasRunOriginals ? 'run-photoroom' : hasRunVideo ? 'run-trim' : 'run-prompt';
    }
    if (candidate === 'jump-pose') {
      if (!idleConfirmed) return 'idle';
      if (!runReady) return hasRunOriginals ? 'run-photoroom' : hasRunVideo ? 'run-trim' : 'run-prompt';
      if (!runCheckConfirmed) return 'run-check';
    }
    if (candidate === 'fall') {
      if (!idleConfirmed) return 'idle';
      if (!runCheckConfirmed) return 'run-check';
      if (!jumpReady) return 'jump-pose';
    }
    if (candidate === 'final-check' && !fourMotions.allReady) {
      if (!idleConfirmed) return 'idle';
      if (!runReady) return hasRunOriginals ? 'run-photoroom' : 'run-prompt';
      if (!runCheckConfirmed) return 'run-check';
      if (!jumpReady) return 'jump-pose';
      return 'fall';
    }
    return candidate;
  }, [
    cfg.character.lesson2Stage,
    fallReady,
    fourMotions.allReady,
    hasRunOriginals,
    hasRunVideo,
    idleConfirmed,
    jumpReady,
    runCheckConfirmed,
    runReady,
  ]);

  const stageMotion: MotionKey = useMemo(() => {
    if (currentStage === 'idle') return 'idle';
    if (
      currentStage === 'run-prompt' ||
      currentStage === 'run-trim' ||
      currentStage === 'run-photoroom' ||
      currentStage === 'run-check'
    ) {
      return 'run';
    }
    if (currentStage === 'jump-pose') {
      return 'jump';
    }
    if (currentStage === 'fall') return 'fall';
    return 'run';
  }, [currentStage]);

  useEffect(() => {
    if (onActiveMotionChange && controlledMotion !== stageMotion) {
      onActiveMotionChange(stageMotion);
    }
  }, [controlledMotion, onActiveMotionChange, stageMotion]);

  const session: Lesson2VideoSessionState = motionSessions
    ? motionSessions[stageMotion]
    : legacySession;

  const setSession: Dispatch<SetStateAction<Lesson2VideoSessionState>> = useCallback(
    (updater) => {
      if (setMotionSessions) {
        setMotionSessions((prevMap) => {
          const current = prevMap[stageMotion];
          const next = typeof updater === 'function' ? updater(current) : updater;
          return { ...prevMap, [stageMotion]: next };
        });
      } else {
        setLegacySession(updater);
      }
    },
    [stageMotion, setMotionSessions, setLegacySession],
  );

  const updateSpecificMotionSession = useCallback(
    (motion: MotionKey, updater: (prev: Lesson2VideoSessionState) => Lesson2VideoSessionState) => {
      if (setMotionSessions) {
        setMotionSessions((prevMap) => ({
          ...prevMap,
          [motion]: updater(prevMap[motion]),
        }));
      } else if (motion === stageMotion) {
        setLegacySession(updater);
      }
    },
    [stageMotion, setMotionSessions, setLegacySession],
  );

  const setLesson2CharacterStage = useCallback(
    (nextStage: Lesson2CharacterStage, targetStepId?: string) => {
      onUpdateProject((prev) => ({
        ...prev,
        ...(targetStepId ? { activeStepId: targetStepId } : {}),
        runnerGame: {
          ...prev.runnerGame,
          character: {
            ...prev.runnerGame.character,
            lesson2Stage: nextStage,
          },
        },
      }));
    },
    [onUpdateProject],
  );

  const handleChangeCharacterScale = useCallback(
    (nextScale: number) => {
      const clamped = clampCharacterScale(nextScale);
      onUpdateProject((prev) => ({
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          character: {
            ...prev.runnerGame.character,
            scale: clamped,
          },
        },
      }));
    },
    [onUpdateProject],
  );

  // Sync activeStepId cleanly with linear stage so sidebar / reload match
  useEffect(() => {
    const desiredStep =
      currentStage === 'run-photoroom'
        ? 'm2-s4-frames'
        : currentStage === 'run-trim'
          ? 'm2-s3-video-trim'
          : currentStage === 'run-check' || currentStage === 'final-check'
            ? 'm2-s5-motion-check'
            : 'm2-s2-video-prompt';
    if (project.activeMissionId === 'mission-02' && project.activeStepId !== desiredStep) {
      onUpdateProject((prev) => ({
        ...prev,
        activeStepId: desiredStep,
      }));
    }
  }, [currentStage, onUpdateProject, project.activeMissionId, project.activeStepId]);

  const heroAppearance = useMemo(
    () => resolveHeroAppearance(brief, project.startScreenPipeline?.heroDesign),
    [brief, project.startScreenPipeline?.heroDesign],
  );
  const passport = useMemo(
    () => extractHeroPassport(brief, heroAppearance),
    [brief, heroAppearance],
  );

  const l1HeroRef = cfg.character.lesson1HeroRef || cfg.character.poses.idle || '';
  const hasHeroReference = Boolean(cfg.character.poses.idle || cfg.character.lesson1HeroRef);

  const [sampledHeroColors, setSampledHeroColors] = useState<Array<[number, number, number]>>([]);
  const [selectedPromptBgId, setSelectedPromptBgId] = useState<string | null>(null);

  useEffect(() => {
    const refForSampling = cfg.character.poses.idle || l1HeroRef;
    if (!refForSampling) {
      setSampledHeroColors([]);
      return;
    }
    let active = true;
    const sampleRefColors = async () => {
      try {
        let srcUrl = '';
        let shouldRevoke = false;
        if (refForSampling.startsWith('blob:')) {
          const stored = await getAssetBlob(project.projectId, refForSampling.slice(5));
          if (!stored || !active) return;
          srcUrl = URL.createObjectURL(stored.blob);
          shouldRevoke = true;
        } else if (refForSampling.startsWith('preset:')) {
          srcUrl = await resolvePresetAssetDataUrlAsync(refForSampling);
        }
        if (!srcUrl || !active) return;
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('palette_sample_error'));
          el.src = srcUrl;
        });
        if (shouldRevoke) URL.revokeObjectURL(srcUrl);
        if (!active) return;
        const maxSide = 96;
        const scale = Math.min(1, maxSide / Math.max(1, img.naturalWidth, img.naturalHeight));
        const w = Math.max(1, Math.round(img.naturalWidth * scale));
        const h = Math.max(1, Math.round(img.naturalHeight * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, w, h);
        const data = ctx.getImageData(0, 0, w, h).data;
        canvas.width = 0;
        canvas.height = 0;
        const palette = extractForegroundPalette(data, w, h, undefined, 5);
        if (active) setSampledHeroColors(palette);
      } catch {
        // Palette sampling is advisory only
      }
    };
    void sampleRefColors();
    return () => {
      active = false;
    };
  }, [cfg.character.poses.idle, l1HeroRef, project.projectId]);

  const bgRecommendation = useMemo(
    () => analyzeVideoBgRecommendation(heroAppearance, brief, sampledHeroColors),
    [heroAppearance, brief, sampledHeroColors],
  );
  const recommendedBgOption = bgRecommendation.recommended;

  const activePromptBgOption: VideoBgColorOption = useMemo(
    () =>
      VIDEO_BG_COLOR_OPTIONS.find((opt) => opt.id === selectedPromptBgId) ?? recommendedBgOption,
    [selectedPromptBgId, recommendedBgOption],
  );

  const stage2IdlePrompt = useMemo(
    () => buildStage2IdlePngPrompt(brief, heroAppearance, hasHeroReference, activePromptBgOption),
    [brief, heroAppearance, hasHeroReference, activePromptBgOption],
  );
  const stage3RunPrompt = useMemo(
    () => buildHeroRunVideoPrompt(brief, heroAppearance, activePromptBgOption, hasHeroReference),
    [brief, heroAppearance, activePromptBgOption, hasHeroReference],
  );
  const stage6JumpPosePrompt = useMemo(
    () => buildStageJumpPosePngPrompt(brief, heroAppearance, hasHeroReference, activePromptBgOption),
    [brief, heroAppearance, hasHeroReference, activePromptBgOption],
  );
  const stage8FallPrompt = useMemo(
    () => buildStage8FallPngPrompt(brief, heroAppearance, hasHeroReference, activePromptBgOption),
    [brief, heroAppearance, hasHeroReference, activePromptBgOption],
  );

  // UI & Transient States
  const idlePngInputRef = useRef<HTMLInputElement>(null);
  const fallPngInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const frameUploadInputRef = useRef<HTMLInputElement>(null);
  const playerVideoRef = useRef<HTMLVideoElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const abortReasonRef = useRef<'user_cancelled' | 'replaced' | 'unmount' | null>(null);

  const [promptCopiedLocal, setPromptCopiedLocal] = useState(false);
  const [navNotice, setNavNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isUploadingPose, setIsUploadingPose] = useState(false);
  const [pendingIdleReplaceFile, setPendingIdleReplaceFile] = useState<File | null>(null);
  const [videoReplaceConfirmOpen, setVideoReplaceConfirmOpen] = useState(false);
  const [editingFromFinalCheck, setEditingFromFinalCheckState] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.sessionStorage.getItem(`renderia-edit-final:${project.projectId}`) === '1';
    } catch {
      return false;
    }
  });
  const setEditingFromFinalCheck = useCallback(
    (next: boolean) => {
      setEditingFromFinalCheckState(next);
      if (typeof window === 'undefined') return;
      try {
        const key = `renderia-edit-final:${project.projectId}`;
        if (next) window.sessionStorage.setItem(key, '1');
        else window.sessionStorage.removeItem(key);
      } catch {
        // Ignore storage errors in restricted environments
      }
    },
    [project.projectId],
  );

  // Extraction & Frame Inspection States
  const [isExtracting, setIsExtracting] = useState(false);
  const [progressPercent, setProgressPercent] = useState(0);
  const [progressLabel, setProgressLabel] = useState('');
  const [cardsBgMode, setCardsBgMode] = useState<'checker' | 'light' | 'dark'>('checker');
  const [staticBgMode, setStaticBgMode] = useState<'checker' | 'light' | 'dark'>('checker');
  const [showGroundLine, setShowGroundLine] = useState(true);
  const [editorSlotIdx, setEditorSlotIdx] = useState<number | null>(null);
  const [staticEditorTarget, setStaticEditorTarget] = useState<{
    poseTarget: 'idle' | 'fall';
    originalFrame: RgbaFrame;
    autoMask: Uint8Array;
    effectiveMask: Uint8Array;
    manualTouched: Uint8Array;
    hasManualEdits: boolean;
    status: FrameProcessingStatus;
    reviewReasons: string[];
  } | null>(null);
  const [staticPoseMasks, setStaticPoseMasks] = useState<
    Partial<Record<'idle' | 'fall', StaticPoseMaskBundle>>
  >({});
  const [replaceSlotIdx, setReplaceSlotIdx] = useState<number | null>(null);
  const [previewPlaying, setPreviewPlaying] = useState(true);
  const [previewFrameIdx, setPreviewFrameIdx] = useState(0);
  const [gameScalePreviewOpen, setGameScalePreviewOpen] = useState(false);
  const [tempamailGuideOpen, setTempamailGuideOpen] = useState(false);
  const [staticAdvancedOpen, setStaticAdvancedOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [markAnswers, setMarkAnswers] = useState<Record<string, string>>({});
  const [jumpUploadError, setJumpUploadError] = useState<{
    message: string;
    recommendation?: string;
  } | null>(null);
  const [jumpFrameInspections, setJumpFrameInspections] = useState<
    Partial<Record<1 | 2, JumpPosePngInspection>>
  >({});
  const [alignModalTarget, setAlignModalTarget] = useState<{
    motion: 'idle' | 'run' | 'jump' | 'fall';
    initialFrameIndex: number;
    frames: AlignableFrameItem[];
  } | null>(null);

  useEffect(() => {
    setErrorMsg(null);
    setJumpUploadError(null);
    setNavNotice(null);
    setPromptCopiedLocal(false);
    setVideoReplaceConfirmOpen(false);
    setPendingIdleReplaceFile(null);
    setGameScalePreviewOpen(false);
    setTempamailGuideOpen(false);
    setEditorSlotIdx(null);
    setStaticEditorTarget(null);
    setAlignModalTarget(null);
  }, [currentStage]);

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
      globalOffset = 0,
      extraWarnings: string[] = [],
    ) => {
      const readiness = evaluateAnimationFramesReadiness(slots);
      const activeIndexed = slots
        .map((s, slotIdx) => ({ s, slotIdx }))
        .filter(
          (item): item is { s: EditableFrameSlot & { frame: RgbaFrame }; slotIdx: number } =>
            !item.s.deleted && Boolean(item.s.frame),
        );

      if (activeIndexed.length === 0) {
        updateSpecificMotionSession(motion, (prev) => ({
          ...prev,
          normResult: null,
          framePreviews: [],
        }));
        onStepSignal(
          {
            deletedFrameSlotsCount: 0,
            emptyAnimation: true,
            framesReady: false,
          },
          'm2-s4-frames',
        );
        return null;
      }

      const targetRgb = overrideHex ? hexToRgb(overrideHex) ?? undefined : undefined;
      const activeOffsets = computeEffectiveFrameOffsets(
        activeIndexed.map((item) => offsets[item.slotIdx] || { dx: 0, dy: 0 }),
        globalOffset,
      );

      const framesForNormalization: RgbaFrame[] = activeIndexed.map(({ s }) =>
        s.processedFrame ? s.processedFrame : s.frame,
      );

      const precomputedMasks: PrecomputedFrameMaskInput[] = activeIndexed.map(({ s }) => {
        if (s.processedFrame) {
          return {
            skipBgRemoval: true,
            hasManualEdits: Boolean(s.hasManualEdits),
            status: s.frameStatus || 'processed',
            reviewReasons: s.reviewReasons,
          };
        }
        const totalPixels = s.frame.width * s.frame.height;
        if (s.effectiveMask && s.effectiveMask.length === totalPixels) {
          return {
            mask: s.effectiveMask,
            hasManualEdits: Boolean(s.hasManualEdits),
            status: s.frameStatus,
            reviewReasons: s.reviewReasons,
          };
        }
        if (s.bgRemovalSource === 'photoroom') {
          return {
            skipBgRemoval: true,
            status: 'processed',
          };
        }
        return {};
      });

      const normalized = analyzeAndNormalizeFrames(framesForNormalization, {
        targetRgb,
        tolerance: tol,
        manualOffsets: activeOffsets,
        motionType: motion,
        precomputedMasks,
      });

      const computedMasksBySlot = new Map<
        number,
        {
          autoMask: Uint8Array;
          status: FrameProcessingStatus;
          reviewReasons: string[];
        }
      >();

      const generatedActive = await Promise.all(
        normalized.frames.map(async (nf, activePos) => {
          const item = activeIndexed[activePos];
          const slotIdx = item.slotIdx;
          if (!item.s.autoMask && nf.autoMask) {
            computedMasksBySlot.set(slotIdx, {
              autoMask: new Uint8Array(nf.autoMask),
              status: nf.quality.status,
              reviewReasons: nf.quality.reviewReasons,
            });
          }
          const resolvedStatus: FrameProcessingStatus = item.s.hasManualEdits
            ? 'manual'
            : nf.quality.status;
          const resolvedReasons =
            resolvedStatus === 'manual' ? [] : nf.quality.reviewReasons;

          const { file, dataUrl } = await rgbaFrameToPngFile(
            nf.rgba,
            nf.width,
            nf.height,
            `hero_${motion}_${slotIdx + 1}.png`,
          );
          const preview: PreparedRunFramePreview = {
            index: slotIdx,
            dataUrl,
            file,
            width: nf.width,
            height: nf.height,
            warnings: nf.quality.warnings,
            deleted: false,
            sourceTimeSec: item.s.sourceTimeSec,
            status: resolvedStatus,
            reviewReasons: resolvedReasons,
            hasManualEdits: Boolean(item.s.hasManualEdits),
          };
          return {
            slotIdx,
            preview,
          };
        }),
      );

      const mapBySlot = new Map<number, PreparedRunFramePreview>(
        generatedActive.map((g) => [g.slotIdx, g.preview]),
      );
      const fullPreviews: PreparedRunFramePreview[] = slots
        .map((_, idx) => mapBySlot.get(idx))
        .filter((p): p is PreparedRunFramePreview => p !== undefined);

      updateSpecificMotionSession(motion, (prev) => {
        const nextSlots =
          computedMasksBySlot.size > 0
            ? prev.slots.map((slot, sIdx) => {
                const initMask = computedMasksBySlot.get(sIdx);
                if (!initMask || slot.autoMask) return slot;
                return {
                  ...slot,
                  autoMask: new Uint8Array(initMask.autoMask),
                  effectiveMask:
                    slot.effectiveMask || new Uint8Array(initMask.autoMask),
                  manualTouched:
                    slot.manualTouched || new Uint8Array(initMask.autoMask.length),
                  frameStatus: slot.hasManualEdits ? 'manual' : initMask.status,
                  reviewReasons: initMask.reviewReasons,
                };
              })
            : prev.slots;

        return {
          ...prev,
          slots: nextSlots,
          normResult: normalized,
          framePreviews: fullPreviews,
          extractionWarnings: extraWarnings,
        };
      });

      onStepSignal(
        {
          deletedFrameSlotsCount: 0,
          emptyAnimation: !readiness.ready,
          hasBlockedFrame: Boolean(normalized.blockingError),
          framesReady: readiness.ready && !normalized.blockingError,
        },
        'm2-s4-frames',
      );
      return normalized;
    },
    [onStepSignal, updateSpecificMotionSession],
  );

  // Hydrate persisted video blobs, untouched original frames, and masks from IndexedDB
  useEffect(() => {
    if (session.hydratedProjectId === project.projectId) return;
    let active = true;
    const motionToHydrate = stageMotion;

    const loadStoredRgba = async (assetId?: string): Promise<RgbaFrame | null> => {
      if (!assetId) return null;
      const stored = await getAssetBlob(project.projectId, assetId);
      if (!stored) return null;
      const f = new File([stored.blob], stored.fileName || `${assetId}.png`, {
        type: 'image/png',
      });
      return imageFileToRgbaFrame(f, 4096);
    };

    const hydrate = async () => {
      const meta = getMotionVideoMeta(cfg.character, motionToHydrate);
      let restoredFile: File | null = session.sourceVideoFile;
      let restoredUrl: string | null = session.sourceVideoUrl;
      const duration = session.videoDurationSec || meta?.sourceVideoDurationSec || 0;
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

      // Restore static Idle / Fall mask bundle if saved
      if (motionToHydrate === 'idle' || motionToHydrate === 'fall') {
        const rec = meta?.frameMaskRecords?.[0];
        if (rec?.originalAssetId) {
          try {
            const orig = await loadStoredRgba(rec.originalAssetId);
            if (orig && active) {
              const total = orig.width * orig.height;
              const autoRgba = await loadStoredRgba(rec.autoMaskAssetId);
              const effRgba = await loadStoredRgba(rec.effectiveMaskAssetId);
              const touchRgba = await loadStoredRgba(rec.manualTouchedAssetId);

              const decodedAuto =
                autoRgba && autoRgba.width === orig.width && autoRgba.height === orig.height
                  ? decodeSingleChannelMaskFromRgba(autoRgba.rgba, total)
                  : null;
              const autoMask =
                decodedAuto || segmentCharacterSilhouetteMask(orig.rgba, orig.width, orig.height).mask;

              const decodedEff =
                effRgba && effRgba.width === orig.width && effRgba.height === orig.height
                  ? decodeSingleChannelMaskFromRgba(effRgba.rgba, total)
                  : null;
              const effectiveMask = decodedEff || new Uint8Array(autoMask);

              const decodedTouch =
                touchRgba && touchRgba.width === orig.width && touchRgba.height === orig.height
                  ? decodeSingleChannelMaskFromRgba(touchRgba.rgba, total)
                  : null;
              const manualTouched = decodedTouch || new Uint8Array(total);

              setStaticPoseMasks((prev) => ({
                ...prev,
                [motionToHydrate]: {
                  originalFrame: orig,
                  autoMask,
                  effectiveMask,
                  manualTouched,
                  hasManualEdits: Boolean(rec.hasManualEdits),
                  status: rec.status || (rec.hasManualEdits ? 'manual' : 'processed'),
                  reviewReasons: rec.reviewReasons || [],
                  originalAssetId: rec.originalAssetId,
                  autoMaskAssetId: rec.autoMaskAssetId,
                  effectiveMaskAssetId: rec.effectiveMaskAssetId,
                  manualTouchedAssetId: rec.manualTouchedAssetId,
                },
              }));
            }
          } catch {
            // Non-fatal fallback to saved sprite on demand
          }
        }
      }

      const savedRefs = getMotionFramesFromCharacter(cfg.character, motionToHydrate);
      const savedRecords = meta?.frameMaskRecords || [];
      let restoredSlots = session.slots;
      if (
        restoredSlots.length === 0 &&
        (savedRefs.length > 0 || savedRecords.length > 0) &&
        (motionToHydrate === 'run' || motionToHydrate === 'jump')
      ) {
        const countToRestore = Math.max(savedRefs.length, savedRecords.length);
        const restoredList: EditableFrameSlot[] = [];

        for (let i = 0; i < countToRestore; i++) {
          const ref = savedRefs[i];
          const rec = savedRecords[i];
          try {
            const orig = rec?.originalAssetId ? await loadStoredRgba(rec.originalAssetId) : null;
            const processed = rec?.processedAssetId ? await loadStoredRgba(rec.processedAssetId) : null;

            if (orig && (processed || rec?.bgRemovalSource === 'photoroom')) {
              restoredList.push({
                slotIndex: restoredList.length,
                frame: { ...orig, timeSec: i },
                deleted: false,
                sourceTimeSec: i,
                originalAssetId: rec?.originalAssetId,
                ...(processed ? { processedFrame: processed } : {}),
                ...(rec?.processedAssetId ? { processedAssetId: rec.processedAssetId } : {}),
                ...(rec?.processedFileName ? { processedFileName: rec.processedFileName } : {}),
                bgRemovalSource: rec?.bgRemovalSource || 'photoroom',
                transparentCheckPassed: processed ? rec?.transparentCheckPassed !== false : false,
                transparentCheckWarning: rec?.transparentCheckWarning,
                frameStatus: rec?.status || 'processed',
                reviewReasons: rec?.reviewReasons || [],
                hasManualEdits: Boolean(rec?.hasManualEdits),
              });
              continue;
            }

            if (orig) {
              const total = orig.width * orig.height;
              const autoRgba = await loadStoredRgba(rec?.autoMaskAssetId);
              const effRgba = await loadStoredRgba(rec?.effectiveMaskAssetId);
              const touchRgba = await loadStoredRgba(rec?.manualTouchedAssetId);

              const decodedAuto =
                autoRgba && autoRgba.width === orig.width && autoRgba.height === orig.height
                  ? decodeSingleChannelMaskFromRgba(autoRgba.rgba, total)
                  : null;
              const autoMask =
                decodedAuto || segmentCharacterSilhouetteMask(orig.rgba, orig.width, orig.height).mask;

              const decodedEff =
                effRgba && effRgba.width === orig.width && effRgba.height === orig.height
                  ? decodeSingleChannelMaskFromRgba(effRgba.rgba, total)
                  : null;
              const effectiveMask = decodedEff || new Uint8Array(autoMask);

              const decodedTouch =
                touchRgba && touchRgba.width === orig.width && touchRgba.height === orig.height
                  ? decodeSingleChannelMaskFromRgba(touchRgba.rgba, total)
                  : null;
              const manualTouched = decodedTouch || new Uint8Array(total);

              restoredList.push({
                slotIndex: restoredList.length,
                frame: { ...orig, timeSec: i },
                deleted: false,
                sourceTimeSec: i,
                autoMask,
                effectiveMask,
                manualTouched,
                hasManualEdits: Boolean(rec?.hasManualEdits),
                frameStatus: rec?.status || (rec?.hasManualEdits ? 'manual' : 'processed'),
                reviewReasons: rec?.reviewReasons || [],
                originalAssetId: rec?.originalAssetId,
              });
              continue;
            }

            if (ref && ref.startsWith('blob:')) {
              const rgba = await loadStoredRgba(ref.slice(5));
              if (!rgba) continue;
              restoredList.push({
                slotIndex: restoredList.length,
                frame: { ...rgba, timeSec: i },
                deleted: false,
                sourceTimeSec: i,
                processedFrame: rgba,
                processedAssetId: ref.slice(5),
                processedFileName: rec?.processedFileName || formatFrameExportFileName(motionToHydrate, i),
                bgRemovalSource: rec?.bgRemovalSource || 'photoroom',
                transparentCheckPassed: true,
                frameStatus: rec?.status || 'processed',
                reviewReasons: rec?.reviewReasons || [],
              });
            }
          } catch {
            // Skip unreadable frame
          }
        }
        if (restoredList.length > 0 && active) {
          restoredSlots = restoredList;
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
      const restoredGlobalOffset = meta?.globalVerticalOffset ?? 0;
      const restoredAppliedGlobalOffset = meta?.appliedGlobalVerticalOffset ?? 0;
      const restoredDensity: ExtractionDensity =
        meta?.extractionDensity || session.extractionDensity || DEFAULT_EXTRACTION_DENSITY;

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
        extractionDensity: restoredDensity,
        globalVerticalOffset: restoredGlobalOffset,
        appliedGlobalVerticalOffset: restoredAppliedGlobalOffset,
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
          restoredGlobalOffset,
          [],
        );
      }
    };

    void hydrate();
    return () => {
      active = false;
    };
  }, [
    cfg.character,
    project.projectId,
    rebuildPreviewsForMotion,
    session.extractionDensity,
    session.hydratedProjectId,
    session.slots,
    session.sourceVideoFile,
    session.sourceVideoUrl,
    session.trimEndSec,
    session.trimStartSec,
    session.videoDurationSec,
    stageMotion,
    updateSpecificMotionSession,
  ]);

  // Re-normalize when manualOffsets or globalVerticalOffset change on trim/frames stages
  const initialMountEffectRef = useRef(true);
  useEffect(() => {
    if (initialMountEffectRef.current) {
      initialMountEffectRef.current = false;
      return;
    }
    if (
      (currentStage !== 'run-trim' && currentStage !== 'run-photoroom') ||
      session.slots.length === 0
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      void rebuildPreviewsForMotion(
        stageMotion,
        session.slots,
        session.tolerance,
        session.customBgHex,
        session.manualOffsets,
        session.globalVerticalOffset,
        session.extractionWarnings,
      );
    }, 60);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.manualOffsets, session.globalVerticalOffset]);

  const activeStageFrames = useMemo(
    () => session.framePreviews.filter((f) => !f.deleted && Boolean(f.dataUrl)),
    [session.framePreviews],
  );

  useEffect(() => {
    if (!previewPlaying || activeStageFrames.length === 0 || editorSlotIdx !== null) return;
    const intervalMs = Math.max(55, Math.round(1000 / Math.max(4, session.previewFps)));
    const id = window.setInterval(() => {
      setPreviewFrameIdx((curr) => (curr + 1) % activeStageFrames.length);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [previewPlaying, session.previewFps, activeStageFrames.length]);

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

  // Neutral test arenas for Stage 5 (Run Check) and Stage 9 (Final Check)
  const neutralRunCheckProject = useMemo<Project>(
    () => ({
      ...project,
      runnerGame: {
        ...cfg,
        levels: [
          buildNeutralCharacterTestLevel(cfg.themeId || 'forest', {
            disableJump: true,
            animFps: cfg.character.motionVideoMeta?.run?.fps || cfg.character.runVideoMeta?.fps || 10,
          }),
        ],
      },
    }),
    [cfg, project],
  );

  const neutralFinalCheckProject = useMemo<Project>(
    () => ({
      ...project,
      runnerGame: {
        ...cfg,
        levels: [
          buildNeutralCharacterTestLevel(cfg.themeId || 'forest', {
            disableJump: false,
            animFps: cfg.character.motionVideoMeta?.run?.fps || cfg.character.runVideoMeta?.fps || 10,
          }),
        ],
      },
    }),
    [cfg, project],
  );

  // Helpers: Download reference or pose image (blob:, preset:, data:, or URL)
  const handleDownloadSpriteRef = async (spriteRef: string, fileName: string) => {
    if (!spriteRef) return;
    soundFx.playClick();
    await downloadCharacterSpriteRef(project.projectId, spriteRef, fileName);
  };

  const handleCopyPrompt = async (promptText: string, label: string) => {
    try {
      await navigator.clipboard.writeText(promptText);
    } catch {
      // Clipboard blocked in restricted iframe
    }
    soundFx.playSuccess();
    setPromptCopiedLocal(true);
    window.setTimeout(() => setPromptCopiedLocal(false), 2200);

    const record: PromptRecord = {
      id: `prompt-${stageMotion}-${Date.now()}`,
      missionId,
      targetType: 'character',
      title: `${label}: ${passport.summary}`,
      fields: {
        style: passport.visualStyle,
        locationOrSubject: passport.summary,
        mood: passport.mood,
        details: `Фон: ${activePromptBgOption.hex}; движение: ${stageMotion}; цвета: ${passport.colors}`,
      },
      finalText: promptText,
      generatorService: 'yandex-alice',
      note: `Промпт для ${stageMotion} (Урок 2, ${activePromptBgOption.hex})`,
      createdAt: new Date().toISOString(),
    };

    onUpdateProject((prev) => ({
      ...prev,
      prompts: [record, ...prev.prompts.slice(0, 24)],
    }));
    onStepSignal({ promptCopied: true, videoPromptReviewed: true }, 'm2-s2-video-prompt');
  };

  const persistStaticPoseWithMasks = async (
    poseTarget: 'idle' | 'fall',
    bundle: {
      originalFrame: RgbaFrame;
      autoMask: Uint8Array;
      effectiveMask: Uint8Array;
      manualTouched: Uint8Array;
      hasManualEdits: boolean;
      status: FrameProcessingStatus;
      reviewReasons: string[];
    },
    fileNameBase: string,
  ) => {
    const { width, height } = bundle.originalFrame;
    const composedRgba = composeFrameFromOriginalAndMask(
      bundle.originalFrame.rgba,
      bundle.effectiveMask,
      bundle.manualTouched,
    );
    const composedOut = await rgbaFrameToPngFile(
      composedRgba,
      width,
      height,
      `${fileNameBase}_nobg.png`,
    );

    const techCheck = analyzeCharacterRasterPixels(
      composedRgba,
      width,
      height,
      width,
      height,
      { fileName: composedOut.file.name, mimeType: 'image/png' },
    );

    const now = new Date().toISOString();
    const ts = Date.now();
    const assetId = `${poseTarget}-pose-${ts}`;
    const originalAssetId = `${poseTarget}-orig-${ts}`;
    const autoMaskAssetId = `${poseTarget}-automask-${ts}`;
    const effectiveMaskAssetId = `${poseTarget}-effmask-${ts}`;
    const manualTouchedAssetId = `${poseTarget}-touchmask-${ts}`;

    const origOut = await rgbaFrameToPngFile(
      bundle.originalFrame.rgba,
      width,
      height,
      `${poseTarget}_original.png`,
    );
    const autoMaskOut = await rgbaFrameToPngFile(
      encodeSingleChannelMaskToRgba(bundle.autoMask, width, height),
      width,
      height,
      `${poseTarget}_automask.png`,
    );
    const effMaskOut = await rgbaFrameToPngFile(
      encodeSingleChannelMaskToRgba(bundle.effectiveMask, width, height),
      width,
      height,
      `${poseTarget}_effmask.png`,
    );
    const touchMaskOut = await rgbaFrameToPngFile(
      encodeSingleChannelMaskToRgba(bundle.manualTouched, width, height),
      width,
      height,
      `${poseTarget}_touched.png`,
    );

    await Promise.all([
      saveAssetBlob(project.projectId, assetId, composedOut.file, composedOut.file.name),
      saveAssetBlob(project.projectId, originalAssetId, origOut.file, origOut.file.name),
      saveAssetBlob(project.projectId, autoMaskAssetId, autoMaskOut.file, autoMaskOut.file.name),
      saveAssetBlob(project.projectId, effectiveMaskAssetId, effMaskOut.file, effMaskOut.file.name),
      saveAssetBlob(project.projectId, manualTouchedAssetId, touchMaskOut.file, touchMaskOut.file.name),
    ]);

    setStaticPoseMasks((prev) => ({
      ...prev,
      [poseTarget]: {
        ...bundle,
        originalAssetId,
        autoMaskAssetId,
        effectiveMaskAssetId,
        manualTouchedAssetId,
      },
    }));

    const blobRef = `blob:${assetId}`;
    const slotMeta: PoseSlotMeta = {
      status: 'verified',
      identityConfirmed: true,
      technicalCheck: techCheck,
      updatedAt: now,
      source: 'single-pose',
    };

    const maskRecord: FrameMaskPersistenceRecord = {
      slotIndex: 0,
      width,
      height,
      originalAssetId,
      autoMaskAssetId,
      effectiveMaskAssetId,
      manualTouchedAssetId,
      hasManualEdits: bundle.hasManualEdits,
      status: bundle.status,
      reviewReasons: bundle.reviewReasons,
    };

    const videoMeta: RunVideoMeta = {
      source: 'manual-png',
      fps: poseTarget === 'idle' ? 6 : 8,
      bgColorHex: activePromptBgOption.hex,
      recommendedBgHex: bgRecommendation.recommended.hex,
      updatedAt: now,
      frameAssetIds: [assetId],
      frameMaskRecords: [maskRecord],
      animationMethod: 'manual-png',
      confirmedInStage5: true,
    };

    const makeHiddenRecord = (
      id: string,
      file: File,
      label: string,
    ): Project['assets'][number] => ({
      assetId: id,
      fileName: file.name,
      mimeType: 'image/png',
      size: file.size,
      width,
      height,
      hasAlpha: true,
      purpose: 'other',
      label,
      createdAt: now,
    });

    const assetRecord: Project['assets'][number] = {
      assetId,
      fileName: composedOut.file.name,
      mimeType: 'image/png',
      size: composedOut.file.size,
      width,
      height,
      hasAlpha: techCheck.hasAlpha,
      alphaRatio: techCheck.alphaRatio,
      purpose: 'character',
      label:
        poseTarget === 'idle'
          ? 'Поза покоя (Idle PNG)'
          : 'Поза падения (Fall PNG)',
      createdAt: now,
    };
    void syncSingleProjectAssetToLibrary({
      project,
      assetId,
      category: 'characters',
      title: assetRecord.label,
      tags: ['герой', 'анимация', poseTarget],
      purpose: 'character',
      materialRole: 'character',
      blob: composedOut.file,
      fileName: composedOut.file.name,
      width,
      height,
      hasAlpha: techCheck.hasAlpha,
      source: 'user-upload',
    }).catch(() => {});

    const hiddenMaskAssets: Project['assets'] = [
      makeHiddenRecord(originalAssetId, origOut.file, `Исходник (${poseTarget})`),
      makeHiddenRecord(autoMaskAssetId, autoMaskOut.file, `Автоочистка (${poseTarget})`),
      makeHiddenRecord(effectiveMaskAssetId, effMaskOut.file, `Итоговый контур (${poseTarget})`),
      makeHiddenRecord(manualTouchedAssetId, touchMaskOut.file, `Правки кистью (${poseTarget})`),
    ];

    onUpdateProject((prev) => {
      const prevMeta = getMotionVideoMeta(prev.runnerGame.character, poseTarget);
      const oldIds = new Set<string>(prevMeta?.frameAssetIds || []);
      for (const r of prevMeta?.frameMaskRecords || []) {
        if (r.originalAssetId) oldIds.add(r.originalAssetId);
        if (r.autoMaskAssetId) oldIds.add(r.autoMaskAssetId);
        if (r.effectiveMaskAssetId) oldIds.add(r.effectiveMaskAssetId);
        if (r.manualTouchedAssetId) oldIds.add(r.manualTouchedAssetId);
      }
      const keptAssets = prev.assets.filter((a) => !oldIds.has(a.assetId));
      const preservedL1 =
        prev.runnerGame.character.lesson1HeroRef || prev.runnerGame.character.poses.idle || undefined;

      const clearedSpriteSettings = !bundle.hasManualEdits
        ? upsertStateFrameNormalizationMeta(
            prev.runnerGame.character.spriteSettings,
            poseTarget,
            0,
            undefined,
            prev.runnerGame.character.runVideoMeta?.fps,
          )
        : prev.runnerGame.character.spriteSettings;

      return {
        ...prev,
        assets: [assetRecord, ...hiddenMaskAssets, ...keptAssets],
        runnerGame: {
          ...prev.runnerGame,
          character: {
            ...prev.runnerGame.character,
            ...(preservedL1 ? { lesson1HeroRef: preservedL1 } : {}),
            singlePoseMode: false,
            ...(clearedSpriteSettings ? { spriteSettings: clearedSpriteSettings } : {}),
            ...(poseTarget === 'idle'
              ? {
                  idleSidePoseConfirmed: true,
                  idleFrames: [blobRef],
                  poses: { ...prev.runnerGame.character.poses, idle: blobRef },
                  poseWorkflow: { ...(prev.runnerGame.character.poseWorkflow || {}), idle: slotMeta },
                }
              : {
                  fallFrames: [blobRef],
                  poses: { ...prev.runnerGame.character.poses, fall: blobRef },
                  poseWorkflow: { ...(prev.runnerGame.character.poseWorkflow || {}), fall: slotMeta },
                }),
            motionMethods: {
              ...(prev.runnerGame.character.motionMethods || {}),
              [poseTarget]: 'manual-png',
            },
            motionStatuses: {
              ...(prev.runnerGame.character.motionStatuses || {}),
              [poseTarget]: 'ready',
            },
            motionVideoMeta: {
              ...(prev.runnerGame.character.motionVideoMeta || {}),
              [poseTarget]: videoMeta,
            },
          },
        },
        achievements: unlockAchievementOnce(prev.achievements, 'my-hero', prev.activeMissionId),
        buildEvents: appendBuildEvent(
          prev.buildEvents,
          bundle.hasManualEdits
            ? `Сохранена ручная правка фона (${poseTarget.toUpperCase()})`
            : poseTarget === 'idle'
              ? 'Загружена боковая поза Idle'
              : 'Загружена поза падения Fall',
          bundle.hasManualEdits
            ? 'Контур персонажа поправлен кистью, исходная картинка сохранена.'
            : 'Фон аккуратно удалён с сохранением деталей персонажа.',
        ),
      };
    });

    if (poseTarget === 'idle') {
      onStepSignal({ idleConfirmed: true, idleSaved: true }, 'm2-s5-motion-check');
    }
  };

  // Stage 2 (Idle) & Stage 8 (Fall) static PNG handler with silhouette-aware bg removal + non-destructive backup
  const applyStaticPosePng = async (poseTarget: 'idle' | 'fall', rawFile: File) => {
    setIsUploadingPose(true);
    setErrorMsg(null);
    try {
      const cleaned = await removeWhiteBackgroundFromFile(rawFile, 36);
      URL.revokeObjectURL(cleaned.previewUrl);

      const originalFrame: RgbaFrame = {
        width: cleaned.width,
        height: cleaned.height,
        rgba: new Uint8ClampedArray(cleaned.originalRgba),
      };
      const autoMask = new Uint8Array(cleaned.autoMask);
      const effectiveMask = new Uint8Array(cleaned.autoMask);
      const manualTouched = new Uint8Array(cleaned.autoMask.length);
      const reviewReasons = cleaned.stats.contrastAnalysis?.reviewReasons || [];
      const status: FrameProcessingStatus =
        cleaned.stats.contrastAnalysis?.confidence === 'review' || reviewReasons.length > 0
          ? 'needs_review'
          : 'processed';

      await persistStaticPoseWithMasks(
        poseTarget,
        {
          originalFrame,
          autoMask,
          effectiveMask,
          manualTouched,
          hasManualEdits: false,
          status,
          reviewReasons,
        },
        rawFile.name.replace(/\.[^.]+$/, ''),
      );
      soundFx.playSuccess();
    } catch (err) {
      soundFx.playError();
      setErrorMsg(
        err instanceof Error ? err.message : 'Не удалось загрузить PNG-картинку и очистить фон.',
      );
    } finally {
      setIsUploadingPose(false);
    }
  };

  const handleOpenStaticPoseEditor = async (poseTarget: 'idle' | 'fall') => {
    soundFx.playClick();
    const cached = staticPoseMasks[poseTarget];
    if (cached) {
      setStaticEditorTarget({
        poseTarget,
        originalFrame: cached.originalFrame,
        autoMask: cached.autoMask,
        effectiveMask: cached.effectiveMask,
        manualTouched: cached.manualTouched,
        hasManualEdits: cached.hasManualEdits,
        status: cached.status,
        reviewReasons: cached.reviewReasons,
      });
      return;
    }

    const loadStoredMaskRgba = async (assetId?: string): Promise<RgbaFrame | null> => {
      if (!assetId) return null;
      const stored = await getAssetBlob(project.projectId, assetId);
      if (!stored) return null;
      const f = new File([stored.blob], stored.fileName || `${assetId}.png`, {
        type: 'image/png',
      });
      return imageFileToRgbaFrame(f, 4096);
    };

    try {
      const rec = getMotionVideoMeta(cfg.character, poseTarget)?.frameMaskRecords?.[0];
      if (rec?.originalAssetId) {
        const orig = await loadStoredMaskRgba(rec.originalAssetId);
        if (orig) {
          const total = orig.width * orig.height;
          const [autoRgba, effRgba, touchRgba] = await Promise.all([
            loadStoredMaskRgba(rec.autoMaskAssetId),
            loadStoredMaskRgba(rec.effectiveMaskAssetId),
            loadStoredMaskRgba(rec.manualTouchedAssetId),
          ]);
          const autoMask =
            (autoRgba && autoRgba.width === orig.width && autoRgba.height === orig.height
              ? decodeSingleChannelMaskFromRgba(autoRgba.rgba, total)
              : null) || segmentCharacterSilhouetteMask(orig.rgba, orig.width, orig.height).mask;
          const effectiveMask =
            (effRgba && effRgba.width === orig.width && effRgba.height === orig.height
              ? decodeSingleChannelMaskFromRgba(effRgba.rgba, total)
              : null) || new Uint8Array(autoMask);
          const manualTouched =
            (touchRgba && touchRgba.width === orig.width && touchRgba.height === orig.height
              ? decodeSingleChannelMaskFromRgba(touchRgba.rgba, total)
              : null) || new Uint8Array(total);
          const bundle: StaticPoseMaskBundle = {
            originalFrame: orig,
            autoMask,
            effectiveMask,
            manualTouched,
            hasManualEdits: Boolean(rec.hasManualEdits),
            status: rec.status || (rec.hasManualEdits ? 'manual' : 'processed'),
            reviewReasons: rec.reviewReasons || [],
            originalAssetId: rec.originalAssetId,
            autoMaskAssetId: rec.autoMaskAssetId,
            effectiveMaskAssetId: rec.effectiveMaskAssetId,
            manualTouchedAssetId: rec.manualTouchedAssetId,
          };
          setStaticPoseMasks((prev) => ({ ...prev, [poseTarget]: bundle }));
          setStaticEditorTarget({
            poseTarget,
            originalFrame: bundle.originalFrame,
            autoMask: bundle.autoMask,
            effectiveMask: bundle.effectiveMask,
            manualTouched: bundle.manualTouched,
            hasManualEdits: bundle.hasManualEdits,
            status: bundle.status,
            reviewReasons: bundle.reviewReasons,
          });
          return;
        }
      }

      const ref =
        poseTarget === 'idle'
          ? cfg.character.idleFrames?.[0] || cfg.character.poses.idle
          : cfg.character.fallFrames?.[0] || cfg.character.poses.fall;
      if (!ref) return;

      let file: File | null = null;
      if (ref.startsWith('blob:')) {
        const stored = await getAssetBlob(project.projectId, ref.slice(5));
        if (stored) {
          file = new File([stored.blob], stored.fileName || `${poseTarget}.png`, {
            type: 'image/png',
          });
        }
      } else if (ref.startsWith('preset:')) {
        const dataUrl = await resolvePresetAssetDataUrlAsync(ref);
        if (dataUrl) {
          const res = await fetch(dataUrl);
          const blob = await res.blob();
          file = new File([blob], `${poseTarget}.png`, { type: 'image/png' });
        }
      }
      if (!file) return;
      const rgba = await imageFileToRgbaFrame(file, 1536);
      const total = rgba.width * rgba.height;
      const alphaMask = new Uint8Array(total);
      for (let i = 0; i < total; i++) {
        alphaMask[i] = rgba.rgba[i * 4 + 3];
      }
      setStaticEditorTarget({
        poseTarget,
        originalFrame: rgba,
        autoMask: new Uint8Array(alphaMask),
        effectiveMask: new Uint8Array(alphaMask),
        manualTouched: new Uint8Array(total),
        hasManualEdits: false,
        status: 'processed',
        reviewReasons: [],
      });
    } catch {
      setErrorMsg('Не удалось открыть картинку в редакторе.');
    }
  };

  const handleIdleFileSelected = async (file: File) => {
    const hasDownstream = runReady || jumpReady || fallReady;
    if (hasDownstream && cfg.character.idleSidePoseConfirmed) {
      setPendingIdleReplaceFile(file);
      return;
    }
    await applyStaticPosePng('idle', file);
  };

  // Simplified Stage 6 (Jump): 1 mandatory transparent PNG + 1 optional 2nd transparent PNG
  const applyJumpPosePng = async (slotNum: 1 | 2, rawFile: File) => {
    setIsUploadingPose(true);
    setJumpUploadError(null);
    setErrorMsg(null);
    try {
      const { frame, inspection } = await inspectSingleJumpPosePng(rawFile, 1536);
      if (!inspection.valid || !frame) {
        soundFx.playError();
        setJumpUploadError({
          message:
            inspection.errorMessage ||
            'Не удалось принять файл: нужен PNG с прозрачным фоном без обрезки персонажа.',
          recommendation: inspection.recommendation,
        });
        return;
      }

      const now = new Date().toISOString();
      const assetId = `jump-pose-${slotNum}-${Date.now()}`;
      const pngOut = await rgbaFrameToPngFile(
        frame.rgba,
        frame.width,
        frame.height,
        `jump_pose_${slotNum}.png`,
      );
      await saveAssetBlob(project.projectId, assetId, pngOut.file, pngOut.file.name);
      const blobRef = `blob:${assetId}`;

      const techCheck = analyzeCharacterRasterPixels(
        frame.rgba,
        frame.width,
        frame.height,
        frame.width,
        frame.height,
        { fileName: pngOut.file.name, mimeType: 'image/png' },
      );

      const assetRecord: Project['assets'][number] = {
        assetId,
        fileName: pngOut.file.name,
        mimeType: 'image/png',
        size: pngOut.file.size,
        width: frame.width,
        height: frame.height,
        hasAlpha: techCheck.hasAlpha,
        alphaRatio: techCheck.alphaRatio,
        purpose: 'character',
        label: `Поза прыжка Jump · Кадр ${slotNum} (PNG)`,
        createdAt: now,
      };
      void syncSingleProjectAssetToLibrary({
        project,
        assetId,
        category: 'characters',
        title: assetRecord.label,
        tags: ['герой', 'анимация', 'jump'],
        purpose: 'character',
        materialRole: 'character',
        blob: pngOut.file,
        fileName: pngOut.file.name,
        width: frame.width,
        height: frame.height,
        hasAlpha: techCheck.hasAlpha,
        source: 'user-upload',
      }).catch(() => {});

      const slotMeta: PoseSlotMeta = {
        status: 'verified',
        identityConfirmed: true,
        technicalCheck: techCheck,
        updatedAt: now,
        source: 'upload',
      };

      onUpdateProject((prev) => {
        const prevChar = prev.runnerGame.character;
        const existingFrames =
          prevChar.jumpFrames && prevChar.jumpFrames.length > 0
            ? [...prevChar.jumpFrames]
            : prevChar.poses.jump && prevChar.poses.jump !== prevChar.poses.idle
              ? [prevChar.poses.jump]
              : [];

        const nextFrames: string[] =
          slotNum === 1
            ? existingFrames.length >= 2
              ? [blobRef, existingFrames[1]]
              : [blobRef]
            : existingFrames.length >= 1
              ? [existingFrames[0], blobRef]
              : [blobRef];

        const prevMeta = getMotionVideoMeta(prevChar, 'jump');
        const nextFrameAssetIds = nextFrames
          .filter((r) => r.startsWith('blob:'))
          .map((r) => r.slice(5));
        const retainedIds = new Set(nextFrameAssetIds);
        const obsoleteIds = new Set<string>();
        for (const id of prevMeta?.frameAssetIds || []) {
          if (!retainedIds.has(id)) obsoleteIds.add(id);
        }
        for (const r of prevMeta?.frameMaskRecords || []) {
          if (r.originalAssetId && !retainedIds.has(r.originalAssetId)) obsoleteIds.add(r.originalAssetId);
          if (r.processedAssetId && !retainedIds.has(r.processedAssetId)) obsoleteIds.add(r.processedAssetId);
          if (r.autoMaskAssetId) obsoleteIds.add(r.autoMaskAssetId);
          if (r.effectiveMaskAssetId) obsoleteIds.add(r.effectiveMaskAssetId);
          if (r.manualTouchedAssetId) obsoleteIds.add(r.manualTouchedAssetId);
        }
        const replacedRef = existingFrames[slotNum - 1];
        if (replacedRef?.startsWith('blob:')) {
          const repId = replacedRef.slice(5);
          if (!retainedIds.has(repId)) obsoleteIds.add(repId);
        }

        const nextAssets = [assetRecord, ...prev.assets.filter((a) => !obsoleteIds.has(a.assetId))];
        const nextMeta: RunVideoMeta = {
          source: 'manual-png',
          animationMethod: 'manual-png',
          bgRemovalMethod: 'photoroom',
          fps: 6,
          confirmedInStage5: true,
          frameAssetIds: nextFrameAssetIds,
          updatedAt: now,
        };

        const resetSpriteSettings = upsertStateFrameNormalizationMeta(
          prevChar.spriteSettings,
          'jump',
          slotNum - 1,
          undefined,
          prevChar.runVideoMeta?.fps,
        );

        return {
          ...prev,
          assets: nextAssets,
          runnerGame: {
            ...prev.runnerGame,
            character: {
              ...prevChar,
              singlePoseMode: false,
              spriteSettings: resetSpriteSettings,
              jumpFrames: nextFrames,
              poses: {
                ...prevChar.poses,
                jump: nextFrames[0],
              },
              poseWorkflow: {
                ...(prevChar.poseWorkflow || {}),
                jump: slotMeta,
              },
              motionMethods: {
                ...(prevChar.motionMethods || {}),
                jump: 'manual-png',
              },
              motionStatuses: {
                ...(prevChar.motionStatuses || {}),
                jump: 'ready',
              },
              motionVideoMeta: {
                ...(prevChar.motionVideoMeta || {}),
                jump: nextMeta,
              },
            },
          },
          achievements: unlockAchievementOnce(prev.achievements, 'my-hero', prev.activeMissionId),
          buildEvents: appendBuildEvent(
            prev.buildEvents,
            slotNum === 1 ? 'Загружена поза прыжка Jump (PNG)' : 'Добавлен 2-й кадр прыжка Jump',
            nextFrames.length >= 2
              ? 'Прыжок будет воспроизводиться циклом из 2 прозрачных PNG-кадров.'
              : 'Один прозрачный PNG прыжка подключён к игровому движку.',
          ),
        };
      });

      setJumpFrameInspections((prev) => ({ ...prev, [slotNum]: inspection }));
      soundFx.playSuccess();
    } catch (err) {
      soundFx.playError();
      setJumpUploadError({
        message:
          err instanceof Error
            ? err.message
            : 'Не удалось прочитать PNG-файл. Проверь, что он сохранён как прозрачный PNG.',
        recommendation: 'Скачай из PhotoRoom PNG с прозрачным фоном и загрузи снова.',
      });
    } finally {
      setIsUploadingPose(false);
    }
  };

  const removeOptionalSecondJumpFrame = () => {
    const now = new Date().toISOString();
    onUpdateProject((prev) => {
      const prevChar = prev.runnerGame.character;
      const existing = prevChar.jumpFrames || [];
      if (existing.length <= 1) return prev;
      const keptFirst = existing[0];
      const removedRef = existing[1];
      const removedId = removedRef?.startsWith('blob:') ? removedRef.slice(5) : null;
      const nextFrameAssetIds = keptFirst.startsWith('blob:') ? [keptFirst.slice(5)] : [];
      const prevMeta = getMotionVideoMeta(prevChar, 'jump');
      const nextMeta: RunVideoMeta = {
        ...(prevMeta || {
          source: 'manual-png' as const,
          fps: 6,
          updatedAt: now,
        }),
        source: 'manual-png',
        animationMethod: 'manual-png',
        confirmedInStage5: true,
        frameAssetIds: nextFrameAssetIds,
        updatedAt: now,
      };
      const nextSpriteSettings = upsertStateFrameNormalizationMeta(
        prevChar.spriteSettings,
        'jump',
        1,
        undefined,
        prevChar.runVideoMeta?.fps,
      );

      return {
        ...prev,
        assets: removedId ? prev.assets.filter((a) => a.assetId !== removedId) : prev.assets,
        runnerGame: {
          ...prev.runnerGame,
          character: {
            ...prevChar,
            spriteSettings: nextSpriteSettings,
            jumpFrames: [keptFirst],
            poses: {
              ...prevChar.poses,
              jump: keptFirst,
            },
            motionVideoMeta: {
              ...(prevChar.motionVideoMeta || {}),
              jump: nextMeta,
            },
          },
        },
        buildEvents: appendBuildEvent(
          prev.buildEvents,
          'Удалён дополнительный 2-й кадр прыжка',
          'Прыжок снова использует основной одиночный PNG-кадр.',
        ),
      };
    });
    setJumpFrameInspections((prev) => {
      const next = { ...prev };
      delete next[2];
      return next;
    });
  };

  // Stage 3 & Stage 6 video upload (replacing a video resets ONLY that motion's trim/frames!)
  const handleUploadSourceVideoFile = async (
    targetMotion: 'run' | 'jump',
    file: File,
    resetExistingMotionFrames: boolean,
  ) => {
    setErrorMsg(null);
    setVideoReplaceConfirmOpen(false);
    const prevUrl = motionSessions?.[targetMotion].sourceVideoUrl ?? session.sourceVideoUrl;
    const nextUrl = URL.createObjectURL(file);
    if (prevUrl) {
      URL.revokeObjectURL(prevUrl);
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
        const oldFrameIds = new Set<string>();
        if (resetExistingMotionFrames) {
          for (const fid of oldMeta?.frameAssetIds || []) oldFrameIds.add(fid);
          for (const rec of oldMeta?.frameMaskRecords || []) {
            if (rec.originalAssetId) oldFrameIds.add(rec.originalAssetId);
            if (rec.processedAssetId) oldFrameIds.add(rec.processedAssetId);
            if (rec.autoMaskAssetId) oldFrameIds.add(rec.autoMaskAssetId);
            if (rec.effectiveMaskAssetId) oldFrameIds.add(rec.effectiveMaskAssetId);
            if (rec.manualTouchedAssetId) oldFrameIds.add(rec.manualTouchedAssetId);
          }
        }
        const kept = prev.assets.filter(
          (a) => a.assetId !== oldMeta?.sourceVideoAssetId && !oldFrameIds.has(a.assetId),
        );
        const updatedMeta: RunVideoMeta = {
          ...(resetExistingMotionFrames
            ? {
                source: 'video',
                fps: MOTION_DEFINITIONS[targetMotion].defaultFps,
                updatedAt: new Date().toISOString(),
              }
            : oldMeta || {
                source: 'video',
                fps: MOTION_DEFINITIONS[targetMotion].defaultFps,
                updatedAt: new Date().toISOString(),
              }),
          sourceVideoAssetId: videoAssetId,
          sourceVideoFileName: file.name || `hero_${targetMotion}.mp4`,
          sourceVideoDurationSec: undefined,
          trimStartSec: undefined,
          trimEndSec: undefined,
          ...(resetExistingMotionFrames
            ? {
                frameAssetIds: undefined,
                frameMaskRecords: undefined,
                bgRemovalMethod: undefined,
                photoroomChecklistIds: undefined,
                photoroomChecklistConfirmed: false,
                confirmedInStage5: false,
              }
            : {}),
          updatedAt: new Date().toISOString(),
        };

        const charPatch: Partial<Project['runnerGame']['character']> = resetExistingMotionFrames
          ? targetMotion === 'run'
            ? {
                runFrames: [],
                runCheckConfirmed: false,
                poses: {
                  ...prev.runnerGame.character.poses,
                  runA: '',
                  runB: '',
                },
                runVideoMeta: updatedMeta,
                motionStatuses: {
                  ...(prev.runnerGame.character.motionStatuses || {}),
                  run: 'in_progress',
                },
              }
            : {
                jumpFrames: [],
                poses: {
                  ...prev.runnerGame.character.poses,
                  jump: '',
                },
                motionStatuses: {
                  ...(prev.runnerGame.character.motionStatuses || {}),
                  jump: 'in_progress',
                },
              }
          : {
              motionStatuses: {
                ...(prev.runnerGame.character.motionStatuses || {}),
                [targetMotion]:
                  prev.runnerGame.character.motionStatuses?.[targetMotion] === 'ready'
                    ? 'ready'
                    : 'in_progress',
              },
              ...(targetMotion === 'run' ? { runVideoMeta: updatedMeta } : {}),
            };

        const nextPerStateFrameMeta = resetExistingMotionFrames
          ? (() => {
              const copy = { ...(prev.runnerGame.character.spriteSettings?.perStateFrameMeta || {}) };
              delete copy[targetMotion];
              return copy;
            })()
          : prev.runnerGame.character.spriteSettings?.perStateFrameMeta;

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
              ...charPatch,
              ...(resetExistingMotionFrames && prev.runnerGame.character.spriteSettings
                ? {
                    spriteSettings: {
                      ...prev.runnerGame.character.spriteSettings,
                      perStateFrameMeta: nextPerStateFrameMeta,
                    },
                  }
                : {}),
              motionMethods: {
                ...(prev.runnerGame.character.motionMethods || {}),
                [targetMotion]: 'video',
              },
              motionVideoMeta: {
                ...(prev.runnerGame.character.motionVideoMeta || {}),
                [targetMotion]: updatedMeta,
              },
            },
          },
        };
      });
    } catch {
      // Non-fatal in mock environments
    }

    updateSpecificMotionSession(targetMotion, (prev) => ({
      ...prev,
      sourceVideoAssetId: videoAssetId,
      sourceVideoFile: file,
      sourceVideoUrl: nextUrl,
      videoDurationSec: 0,
      trimStartSec: 0,
      trimEndSec: 0,
      candidatePool: [],
      candidateThumbUrls: [],
      slots: [],
      undoStack: [],
      lastPropagationBatch: null,
      globalVerticalOffset: 0,
      appliedGlobalVerticalOffset: 0,
      manualOffsets: [],
      normResult: null,
      framePreviews: [],
      extractionWarnings: [],
      diagnostic: null,
    }));
    soundFx.playSuccess();
  };

  // Immediately persist extracted originals and uploaded PhotoRoom PNGs to IndexedDB
  const persistPhotoRoomDraftToProject = useCallback(
    async (
      targetMotion: 'run' | 'jump',
      slotsSource: EditableFrameSlot[],
      options?: {
        nextStage?: Lesson2CharacterStage;
        nextStepId?: string;
        sourceVideoDurationSec?: number;
        trimStartSec?: number;
        trimEndSec?: number;
        extractionDensity?: ExtractionDensity;
        extractionWarnings?: string[];
        checklistIds?: string[];
      },
    ): Promise<EditableFrameSlot[]> => {
      const now = new Date().toISOString();
      const batchTs = Date.now();
      const newAssetRecords: Project['assets'] = [];
      const frameMaskRecords: FrameMaskPersistenceRecord[] = [];
      const updatedSlots: EditableFrameSlot[] = [...slotsSource];

      for (let i = 0; i < updatedSlots.length; i++) {
        const slot = updatedSlots[i];
        if (!slot || slot.deleted || !slot.frame) continue;

        let originalAssetId = slot.originalAssetId;
        if (!originalAssetId) {
          originalAssetId = `${targetMotion}-orig-${batchTs}-${i + 1}`;
          const origName = formatFrameExportFileName(targetMotion, i);
          const origOut = await rgbaFrameToPngFile(
            slot.frame.rgba,
            slot.frame.width,
            slot.frame.height,
            origName,
          );
          await saveAssetBlob(project.projectId, originalAssetId, origOut.file, origName);
          newAssetRecords.push({
            assetId: originalAssetId,
            fileName: origName,
            mimeType: 'image/png',
            size: origOut.file.size,
            width: slot.frame.width,
            height: slot.frame.height,
            hasAlpha: false,
            purpose: 'other',
            label: `Исходный кадр ${targetMotion} #${i + 1}`,
            createdAt: now,
          });
        }

        let processedAssetId = slot.processedAssetId;
        if (slot.processedFrame && !processedAssetId) {
          processedAssetId = `${targetMotion}-photoroom-${batchTs}-${i + 1}`;
          const procName =
            slot.processedFileName || formatFrameExportFileName(targetMotion, i);
          const procOut = await rgbaFrameToPngFile(
            slot.processedFrame.rgba,
            slot.processedFrame.width,
            slot.processedFrame.height,
            procName,
          );
          await saveAssetBlob(project.projectId, processedAssetId, procOut.file, procName);
          newAssetRecords.push({
            assetId: processedAssetId,
            fileName: procName,
            mimeType: 'image/png',
            size: procOut.file.size,
            width: slot.processedFrame.width,
            height: slot.processedFrame.height,
            hasAlpha: true,
            purpose: 'other',
            label: `PhotoRoom ${targetMotion} #${i + 1}`,
            createdAt: now,
          });
        }

        updatedSlots[i] = {
          ...slot,
          originalAssetId,
          ...(processedAssetId ? { processedAssetId } : {}),
          bgRemovalSource: slot.bgRemovalSource || 'photoroom',
        };

        frameMaskRecords.push({
          slotIndex: frameMaskRecords.length,
          width: slot.frame.width,
          height: slot.frame.height,
          originalAssetId,
          ...(processedAssetId ? { processedAssetId } : {}),
          ...(slot.processedFileName ? { processedFileName: slot.processedFileName } : {}),
          bgRemovalSource: slot.bgRemovalSource || 'photoroom',
          transparentCheckPassed: Boolean(
            slot.processedFrame && slot.transparentCheckPassed !== false,
          ),
          ...(slot.transparentCheckWarning
            ? { transparentCheckWarning: slot.transparentCheckWarning }
            : {}),
          status: slot.frameStatus || 'processed',
          reviewReasons: slot.reviewReasons || [],
          hasManualEdits: Boolean(slot.hasManualEdits),
        });
      }

      onUpdateProject((prev) => {
        const existingMeta = getMotionVideoMeta(prev.runnerGame.character, targetMotion);
        const existingChecklist =
          options?.checklistIds ?? existingMeta?.photoroomChecklistIds ?? [];
        const checklistConfirmed = PHOTOROOM_QUALITY_CHECKLIST.every((item) =>
          existingChecklist.includes(item.id),
        );

        const nextMeta: RunVideoMeta = {
          ...(existingMeta || {
            source: 'video',
            fps: MOTION_DEFINITIONS[targetMotion].defaultFps,
            updatedAt: now,
          }),
          updatedAt: now,
          bgRemovalMethod: 'photoroom',
          photoroomChecklistIds: existingChecklist,
          photoroomChecklistConfirmed: checklistConfirmed,
          frameMaskRecords,
          ...(options?.sourceVideoDurationSec !== undefined
            ? { sourceVideoDurationSec: options.sourceVideoDurationSec }
            : {}),
          ...(options?.trimStartSec !== undefined ? { trimStartSec: options.trimStartSec } : {}),
          ...(options?.trimEndSec !== undefined ? { trimEndSec: options.trimEndSec } : {}),
          ...(options?.extractionDensity
            ? { extractionDensity: options.extractionDensity }
            : {}),
          ...(options?.extractionWarnings
            ? { warnings: options.extractionWarnings }
            : {}),
        };

        const existingAssetIds = new Set(prev.assets.map((a) => a.assetId));
        const uniqueNewAssets = newAssetRecords.filter((a) => !existingAssetIds.has(a.assetId));

        return {
          ...prev,
          ...(options?.nextStepId ? { activeStepId: options.nextStepId } : {}),
          assets: [...uniqueNewAssets, ...prev.assets],
          runnerGame: {
            ...prev.runnerGame,
            character: {
              ...prev.runnerGame.character,
              ...(options?.nextStage ? { lesson2Stage: options.nextStage } : {}),
              ...(targetMotion === 'run' ? { runVideoMeta: nextMeta } : {}),
              motionVideoMeta: {
                ...(prev.runnerGame.character.motionVideoMeta || {}),
                [targetMotion]: nextMeta,
              },
            },
          },
        };
      });

      return updatedSlots;
    },
    [onUpdateProject, project.projectId],
  );

  // Video Frame Extraction inside Stage 3 (`run-trim`)
  // Extracts original frames cleanly without auto-segmentation and opens PhotoRoom Step 4.
  const handleExtractFromTrimWindow = async (densityOverride?: ExtractionDensity) => {
    const targetMotion = 'run' as const;
    const file = session.sourceVideoFile;
    if (!file) {
      setErrorMsg('Сначала загрузи видеофайл MP4 или WebM.');
      return;
    }
    if (session.videoDurationSec > 0 && !trimEval.isValid) {
      setErrorMsg(trimEval.errorMessage || VIDEO_RUN_ERROR_MESSAGES.invalidTrimRange);
      return;
    }

    const activeDensity = densityOverride || session.extractionDensity || DEFAULT_EXTRACTION_DENSITY;
    const { targetCount, sampleCount } = getExtractionTargets(targetMotion, activeDensity);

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
        sampleCount,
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
      setProgressLabel(
        `Выбираем до ${targetCount} ключевых кадров (${MOTION_DEFINITIONS[targetMotion].shortTitle})…`,
      );
      commitDiag({ currentStage: 'frame_selection' });

      const selection = selectDistinctRunFrames(extracted.candidates, targetCount);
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
          technicalReason: `Only ${selection.distinctCount}/${targetCount} distinct frames inside trim window`,
        });
      }

      const candidateThumbs = await Promise.all(
        extracted.candidates.map(async (c, i) => {
          const { dataUrl } = await rgbaFrameToPngFile(c.rgba, c.width, c.height, `cand_${i}.png`);
          return dataUrl;
        }),
      );

      const initialSlots: EditableFrameSlot[] = createEditableFrameSlots(
        selection.selectedFrames,
      ).map((slot) => ({
        ...slot,
        bgRemovalSource: 'photoroom',
        transparentCheckPassed: false,
      }));
      const offsets = initialSlots.map(() => ({ dx: 0, dy: 0 }));
      const extraWarnings = [
        ...(extracted.lowResolutionWarning ? [extracted.lowResolutionWarning] : []),
        ...(selection.tooSimilar && selection.warning ? [selection.warning] : []),
      ];

      setProgressPercent(92);
      setProgressLabel('Сохраняем исходные кадры для обработки в PhotoRoom…');
      const nextPhotoroomStage: Lesson2CharacterStage = 'run-photoroom';

      const persistedSlots = await persistPhotoRoomDraftToProject(targetMotion, initialSlots, {
        nextStage: nextPhotoroomStage,
        nextStepId: 'm2-s4-frames',
        sourceVideoDurationSec: extracted.durationSec,
        trimStartSec: extracted.trimStartSec,
        trimEndSec: extracted.trimEndSec,
        extractionDensity: activeDensity,
        extractionWarnings: extraWarnings,
        checklistIds: [],
      });

      if (controller.signal.aborted) return;

      updateSpecificMotionSession(targetMotion, (prev) => ({
        ...prev,
        videoDurationSec: extracted.durationSec,
        trimStartSec: extracted.trimStartSec,
        trimEndSec: extracted.trimEndSec,
        extractionDensity: activeDensity,
        candidatePool: extracted.candidates,
        candidateThumbUrls: candidateThumbs,
        slots: persistedSlots,
        undoStack: [],
        lastPropagationBatch: null,
        tolerance: VIDEO_RUN_CONFIG.defaultBgTolerance,
        customBgHex: null,
        globalVerticalOffset: 0,
        appliedGlobalVerticalOffset: 0,
        manualOffsets: offsets,
        normResult: null,
        framePreviews: [],
        extractionWarnings: extraWarnings,
      }));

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

  const handleDeleteSlot = async (slotIdx: number): Promise<EditableFrameSlot[]> => {
    soundFx.playClick();
    const currentRunMetas = cfg.character.spriteSettings?.perStateFrameMeta?.run;
    const {
      slots: nextSlots,
      manualOffsets: nextOffsets,
      undoStack: nextUndo,
      frameMetas: nextMetas,
    } = removeFrameAndCompact(
      session.slots,
      session.manualOffsets,
      session.undoStack,
      slotIdx,
      currentRunMetas,
    );
    if (stageMotion === 'run' && currentRunMetas && currentRunMetas.length > 0) {
      onUpdateProject((prev) => ({
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          character: {
            ...prev.runnerGame.character,
            spriteSettings: {
              ...(prev.runnerGame.character.spriteSettings || {
                virtualSize: DEFAULT_VIRTUAL_SPRITE_SIZE,
                animFps: prev.runnerGame.character.runVideoMeta?.fps || 10,
                attackDurationSec: 0.28,
                hitDurationSec: 0.35,
                deathDurationSec: 0.55,
                offsetX: 0,
                offsetY: 0,
              }),
              perStateFrameMeta: {
                ...(prev.runnerGame.character.spriteSettings?.perStateFrameMeta || {}),
                run: nextMetas,
              },
            },
          },
        },
      }));
    }
    setSession((prev) => ({
      ...prev,
      slots: nextSlots,
      manualOffsets: nextOffsets,
      undoStack: nextUndo,
    }));
    await rebuildPreviewsForMotion(
      stageMotion,
      nextSlots,
      session.tolerance,
      session.customBgHex,
      nextOffsets,
      session.globalVerticalOffset,
      session.extractionWarnings,
    );
    return nextSlots;
  };

  const handleUndoDelete = async (): Promise<EditableFrameSlot[]> => {
    if (session.undoStack.length === 0) return session.slots;
    soundFx.playClick();
    const currentRunMetas = cfg.character.spriteSettings?.perStateFrameMeta?.run;
    const {
      slots: nextSlots,
      manualOffsets: nextOffsets,
      undoStack: nextUndo,
      frameMetas: nextMetas,
    } = undoCompactFrameRemoval(
      session.slots,
      session.manualOffsets,
      session.undoStack,
      currentRunMetas,
    );
    if (stageMotion === 'run' && (nextMetas.length > 0 || (currentRunMetas && currentRunMetas.length > 0))) {
      onUpdateProject((prev) => ({
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          character: {
            ...prev.runnerGame.character,
            spriteSettings: {
              ...(prev.runnerGame.character.spriteSettings || {
                virtualSize: DEFAULT_VIRTUAL_SPRITE_SIZE,
                animFps: prev.runnerGame.character.runVideoMeta?.fps || 10,
                attackDurationSec: 0.28,
                hitDurationSec: 0.35,
                deathDurationSec: 0.55,
                offsetX: 0,
                offsetY: 0,
              }),
              perStateFrameMeta: {
                ...(prev.runnerGame.character.spriteSettings?.perStateFrameMeta || {}),
                run: nextMetas,
              },
            },
          },
        },
      }));
    }
    setSession((prev) => ({
      ...prev,
      slots: nextSlots,
      manualOffsets: nextOffsets,
      undoStack: nextUndo,
    }));
    await rebuildPreviewsForMotion(
      stageMotion,
      nextSlots,
      session.tolerance,
      session.customBgHex,
      nextOffsets,
      session.globalVerticalOffset,
      session.extractionWarnings,
    );
    return nextSlots;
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
      stageMotion,
      nextSlots,
      session.tolerance,
      session.customBgHex,
      nextOffsets,
      session.globalVerticalOffset,
      session.extractionWarnings,
    );
    if (currentStage === 'run-photoroom') {
      await persistPhotoRoomDraftToProject(stageMotion as 'run' | 'jump', nextSlots);
    }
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

  const handleSetGlobalVerticalOffset = (nextDy: number) => {
    const clamped = Math.max(-48, Math.min(48, Math.round(nextDy)));
    setSession((prev) => ({
      ...prev,
      globalVerticalOffset: clamped,
    }));
  };

  const handleStepGlobalVerticalOffset = (delta: number) => {
    soundFx.playClick();
    setSession((prev) => ({
      ...prev,
      globalVerticalOffset: Math.max(-48, Math.min(48, Math.round(prev.globalVerticalOffset + delta))),
    }));
  };

  const handleResetGlobalVerticalOffset = () => {
    soundFx.playClick();
    setSession((prev) => ({
      ...prev,
      globalVerticalOffset: 0,
    }));
  };

  const handleBakeGlobalOffsetToFrames = () => {
    if (session.globalVerticalOffset === 0) return;
    soundFx.playSuccess();
    setSession((prev) => ({
      ...prev,
      manualOffsets: bakeGlobalVerticalOffset(prev.manualOffsets, prev.globalVerticalOffset),
      appliedGlobalVerticalOffset: Math.max(
        -72,
        Math.min(72, prev.appliedGlobalVerticalOffset + prev.globalVerticalOffset),
      ),
      globalVerticalOffset: 0,
    }));
  };

  const persistMotionFramesToProject = async (
    targetMotion: 'run' | 'jump',
    slotsSource: EditableFrameSlot[],
    normResult: NormalizeFramesResult,
    previews: PreparedRunFramePreview[],
    options?: {
      nextStage?: Lesson2CharacterStage;
      fps?: number;
      customBgHex?: string | null;
      sourceVideoAssetId?: string;
      sourceVideoFileName?: string;
      sourceVideoDurationSec?: number;
      trimStartSec?: number;
      trimEndSec?: number;
      extractionDensity?: ExtractionDensity;
      extractionWarnings?: string[];
      globalVerticalOffset?: number;
      appliedGlobalVerticalOffset?: number;
      manualOffsets?: Array<{ dx: number; dy: number }>;
      signalStep?: boolean;
    },
  ) => {
    const now = new Date().toISOString();
    const batchTs = Date.now();
    const frameRefs: string[] = [];
    const frameAssetIds: string[] = [];
    const frameMaskRecords: FrameMaskPersistenceRecord[] = [];
    const newAssetRecords: Project['assets'] = [];
    const frameChecks: Array<ReturnType<typeof analyzeCharacterRasterPixels>> = [];
    const activeSlots = slotsSource.filter((s) => !s.deleted && Boolean(s.frame));

    for (let i = 0; i < previews.length; i++) {
      const preview = previews[i];
      const nf = normResult.frames[i];
      const slot = activeSlots[i];
      if (!nf) continue;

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
      const frameTitle = `${MOTION_DEFINITIONS[targetMotion].fullTitle} · Кадр ${i + 1}`;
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
        label: frameTitle,
        createdAt: now,
      });
      void syncSingleProjectAssetToLibrary({
        project,
        assetId,
        category: 'characters',
        title: frameTitle,
        tags: ['герой', 'анимация', targetMotion],
        purpose: 'character',
        materialRole: 'character',
        blob: preview.file,
        fileName: preview.file.name,
        width: nf.width,
        height: nf.height,
        hasAlpha: techCheck.hasAlpha,
        source: 'user-upload',
      }).catch(() => {});

      if (slot?.frame) {
        const origW = slot.frame.width;
        const origH = slot.frame.height;
        const totalPx = origW * origH;
        const isPhotoRoom = slot.bgRemovalSource === 'photoroom' && Boolean(slot.processedFrame);

        let originalAssetId = slot.originalAssetId;
        if (!originalAssetId) {
          originalAssetId = `${targetMotion}-orig-${batchTs}-${i + 1}`;
          const origPng = await rgbaFrameToPngFile(
            slot.frame.rgba,
            origW,
            origH,
            formatFrameExportFileName(targetMotion, i),
          );
          await saveAssetBlob(project.projectId, originalAssetId, origPng.file, origPng.file.name);
          newAssetRecords.push({
            assetId: originalAssetId,
            fileName: origPng.file.name,
            mimeType: 'image/png',
            size: origPng.file.size,
            width: origW,
            height: origH,
            hasAlpha: false,
            purpose: 'other',
            label: `Исходник ${targetMotion} #${i + 1}`,
            createdAt: now,
          });
        }

        if (isPhotoRoom && slot.processedFrame) {
          let processedAssetId = slot.processedAssetId;
          if (!processedAssetId) {
            processedAssetId = `${targetMotion}-photoroom-${batchTs}-${i + 1}`;
            const procName =
              slot.processedFileName || formatFrameExportFileName(targetMotion, i);
            const procPng = await rgbaFrameToPngFile(
              slot.processedFrame.rgba,
              slot.processedFrame.width,
              slot.processedFrame.height,
              procName,
            );
            await saveAssetBlob(project.projectId, processedAssetId, procPng.file, procName);
            newAssetRecords.push({
              assetId: processedAssetId,
              fileName: procName,
              mimeType: 'image/png',
              size: procPng.file.size,
              width: slot.processedFrame.width,
              height: slot.processedFrame.height,
              hasAlpha: true,
              purpose: 'other',
              label: `PhotoRoom ${targetMotion} #${i + 1}`,
              createdAt: now,
            });
          }

          frameMaskRecords.push({
            slotIndex: i,
            width: origW,
            height: origH,
            originalAssetId,
            processedAssetId,
            processedFileName:
              slot.processedFileName || formatFrameExportFileName(targetMotion, i),
            bgRemovalSource: 'photoroom',
            transparentCheckPassed: true,
            ...(slot.transparentCheckWarning
              ? { transparentCheckWarning: slot.transparentCheckWarning }
              : {}),
            hasManualEdits: Boolean(slot.hasManualEdits),
            status: preview.status || slot.frameStatus || 'processed',
            reviewReasons: preview.reviewReasons || slot.reviewReasons || [],
          });
        } else {
          const autoMask =
            slot.autoMask && slot.autoMask.length === totalPx
              ? slot.autoMask
              : nf.autoMask || new Uint8Array(totalPx).fill(255);
          const effectiveMask =
            slot.effectiveMask && slot.effectiveMask.length === totalPx
              ? slot.effectiveMask
              : autoMask;
          const manualTouched =
            slot.manualTouched && slot.manualTouched.length === totalPx
              ? slot.manualTouched
              : new Uint8Array(totalPx);

          const autoMaskAssetId = `${targetMotion}-automask-${batchTs}-${i + 1}`;
          const effectiveMaskAssetId = `${targetMotion}-effmask-${batchTs}-${i + 1}`;
          const manualTouchedAssetId = `${targetMotion}-touchmask-${batchTs}-${i + 1}`;

          const [autoPng, effPng, touchPng] = await Promise.all([
            rgbaFrameToPngFile(
              encodeSingleChannelMaskToRgba(autoMask, origW, origH),
              origW,
              origH,
              `${targetMotion}_${i + 1}_automask.png`,
            ),
            rgbaFrameToPngFile(
              encodeSingleChannelMaskToRgba(effectiveMask, origW, origH),
              origW,
              origH,
              `${targetMotion}_${i + 1}_effmask.png`,
            ),
            rgbaFrameToPngFile(
              encodeSingleChannelMaskToRgba(manualTouched, origW, origH),
              origW,
              origH,
              `${targetMotion}_${i + 1}_touched.png`,
            ),
          ]);

          await Promise.all([
            saveAssetBlob(project.projectId, autoMaskAssetId, autoPng.file, autoPng.file.name),
            saveAssetBlob(project.projectId, effectiveMaskAssetId, effPng.file, effPng.file.name),
            saveAssetBlob(project.projectId, manualTouchedAssetId, touchPng.file, touchPng.file.name),
          ]);

          const pushMaskRecord = (id: string, file: File, label: string) => {
            newAssetRecords.push({
              assetId: id,
              fileName: file.name,
              mimeType: 'image/png',
              size: file.size,
              width: origW,
              height: origH,
              hasAlpha: true,
              purpose: 'other',
              label,
              createdAt: now,
            });
          };
          pushMaskRecord(autoMaskAssetId, autoPng.file, `Автоочистка ${targetMotion} #${i + 1}`);
          pushMaskRecord(effectiveMaskAssetId, effPng.file, `Итоговый контур ${targetMotion} #${i + 1}`);
          pushMaskRecord(manualTouchedAssetId, touchPng.file, `Правки кистью ${targetMotion} #${i + 1}`);

          frameMaskRecords.push({
            slotIndex: i,
            width: origW,
            height: origH,
            originalAssetId,
            autoMaskAssetId,
            effectiveMaskAssetId,
            manualTouchedAssetId,
            hasManualEdits: Boolean(slot.hasManualEdits),
            status: preview.status || slot.frameStatus || 'processed',
            reviewReasons: preview.reviewReasons || slot.reviewReasons || [],
          });
        }
      }
    }

    const firstRef = frameRefs[0];
    const oppositeIdx = frameRefs.length >= 4 ? 3 : frameRefs.length - 1;
    const secondRef = frameRefs[oppositeIdx] || firstRef;
    const metaA: PoseSlotMeta = {
      status: 'verified',
      identityConfirmed: true,
      technicalCheck: frameChecks[0],
      updatedAt: now,
      source: 'video-run',
    };
    const metaB: PoseSlotMeta = {
      status: 'verified',
      identityConfirmed: true,
      technicalCheck: frameChecks[oppositeIdx] || frameChecks[0],
      updatedAt: now,
      source: 'video-run',
    };

    const existingMeta = getMotionVideoMeta(cfg.character, targetMotion);
    const combinedWarnings = Array.from(
      new Set([...(options?.extractionWarnings ?? session.extractionWarnings), ...(normResult.warnings || [])]),
    );
    const hasPhotoRoomFrames = activeSlots.some(
      (s) => s.bgRemovalSource === 'photoroom' && Boolean(s.processedFrame),
    );
    const currentChecklistIds = existingMeta?.photoroomChecklistIds || [];

    const nextVideoMeta: RunVideoMeta = {
      source: 'video',
      fps: options?.fps ?? session.previewFps,
      bgColorHex: (options?.customBgHex ?? session.customBgHex) || normResult.detectedBgHex,
      recommendedBgHex: bgRecommendation.recommended.hex,
      updatedAt: now,
      warnings: combinedWarnings,
      frameAssetIds,
      frameMaskRecords,
      sourceVideoAssetId: options?.sourceVideoAssetId ?? session.sourceVideoAssetId ?? existingMeta?.sourceVideoAssetId,
      sourceVideoFileName: options?.sourceVideoFileName ?? session.sourceVideoFile?.name ?? existingMeta?.sourceVideoFileName,
      sourceVideoDurationSec: options?.sourceVideoDurationSec ?? (session.videoDurationSec || existingMeta?.sourceVideoDurationSec),
      trimStartSec: options?.trimStartSec ?? session.trimStartSec ?? existingMeta?.trimStartSec,
      trimEndSec: options?.trimEndSec ?? session.trimEndSec ?? existingMeta?.trimEndSec,
      extractionDensity: options?.extractionDensity ?? session.extractionDensity,
      animationMethod: 'video',
      confirmedInStage5: true,
      footStatusLabel: normResult.footBaseline?.status,
      globalVerticalOffset: options?.globalVerticalOffset ?? session.globalVerticalOffset,
      appliedGlobalVerticalOffset: options?.appliedGlobalVerticalOffset ?? session.appliedGlobalVerticalOffset,
      manualOffsets: (options?.manualOffsets ?? session.manualOffsets).map((o) => ({ dx: o.dx, dy: o.dy })),
      ...(hasPhotoRoomFrames
        ? {
            bgRemovalMethod: 'photoroom',
            photoroomChecklistIds: currentChecklistIds,
            photoroomChecklistConfirmed: PHOTOROOM_QUALITY_CHECKLIST.every((item) =>
              currentChecklistIds.includes(item.id),
            ),
          }
        : {}),
    };

    onUpdateProject((prev) => {
      const oldMeta = getMotionVideoMeta(prev.runnerGame.character, targetMotion);
      const retainedAssetIds = new Set<string>();
      for (const r of frameMaskRecords) {
        if (r.originalAssetId) retainedAssetIds.add(r.originalAssetId);
        if (r.processedAssetId) retainedAssetIds.add(r.processedAssetId);
      }
      const oldMotionIds = new Set<string>(oldMeta?.frameAssetIds || []);
      for (const r of oldMeta?.frameMaskRecords || []) {
        if (r.originalAssetId && !retainedAssetIds.has(r.originalAssetId)) oldMotionIds.add(r.originalAssetId);
        if (r.processedAssetId && !retainedAssetIds.has(r.processedAssetId)) oldMotionIds.add(r.processedAssetId);
        if (r.autoMaskAssetId) oldMotionIds.add(r.autoMaskAssetId);
        if (r.effectiveMaskAssetId) oldMotionIds.add(r.effectiveMaskAssetId);
        if (r.manualTouchedAssetId) oldMotionIds.add(r.manualTouchedAssetId);
      }
      const keptAssets = prev.assets.filter((a) => !oldMotionIds.has(a.assetId));
      const preservedL1Hero =
        prev.runnerGame.character.lesson1HeroRef || prev.runnerGame.character.poses.idle || undefined;

      const posePatch: Partial<Record<PoseKey, string>> =
        targetMotion === 'run'
          ? { runA: firstRef, runB: secondRef }
          : { jump: frameRefs[Math.floor(frameRefs.length / 2)] || firstRef };

      const workflowPatch: Partial<Record<PoseKey, PoseSlotMeta>> =
        targetMotion === 'run'
          ? { runA: metaA, runB: metaB }
          : { jump: metaA };

      const framesFieldPatch =
        targetMotion === 'run'
          ? { runFrames: frameRefs, runVideoMeta: nextVideoMeta }
          : { jumpFrames: frameRefs };

      return {
        ...prev,
        assets: [...newAssetRecords, ...keptAssets],
        runnerGame: {
          ...prev.runnerGame,
          character: {
            ...prev.runnerGame.character,
            ...(preservedL1Hero ? { lesson1HeroRef: preservedL1Hero } : {}),
            singlePoseMode: false,
            ...(options?.nextStage ? { lesson2Stage: options.nextStage } : {}),
            ...framesFieldPatch,
            motionMethods: {
              ...(prev.runnerGame.character.motionMethods || {}),
              [targetMotion]: 'video',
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

    if (options?.signalStep) {
      onStepSignal(
        {
          framesReady: true,
          deletedFrameSlotsCount: 0,
        },
        'm2-s4-frames',
      );
    }
  };

  const buildPreviewsArrayFromNorm = async (
    motion: 'run' | 'jump',
    slotsList: EditableFrameSlot[],
    normalized: NormalizeFramesResult,
  ): Promise<PreparedRunFramePreview[]> => {
    const activeIndexed = slotsList
      .map((s, slotIdx) => ({ s, slotIdx }))
      .filter(
        (item): item is { s: EditableFrameSlot & { frame: RgbaFrame }; slotIdx: number } =>
          !item.s.deleted && Boolean(item.s.frame),
      );
    return Promise.all(
      normalized.frames.map(async (nf, activePos) => {
        const item = activeIndexed[activePos];
        const slotIdx = item.slotIdx;
        const resolvedStatus: FrameProcessingStatus = item.s.hasManualEdits
          ? 'manual'
          : nf.quality.status;
        const resolvedReasons = resolvedStatus === 'manual' ? [] : nf.quality.reviewReasons;
        const { file, dataUrl } = await rgbaFrameToPngFile(
          nf.rgba,
          nf.width,
          nf.height,
          `hero_${motion}_${slotIdx + 1}.png`,
        );
        return {
          index: slotIdx,
          dataUrl,
          file,
          width: nf.width,
          height: nf.height,
          warnings: nf.quality.warnings,
          deleted: false,
          sourceTimeSec: item.s.sourceTimeSec,
          status: resolvedStatus,
          reviewReasons: resolvedReasons,
          hasManualEdits: Boolean(item.s.hasManualEdits),
        };
      }),
    );
  };

  const handleSaveEditedFrameSlot = async (
    slotIdx: number,
    payload: FrameMaskSavePayload,
  ) => {
    const targetMotion = stageMotion as 'run' | 'jump';
    const currentSlots = session.slots;
    const editedSlot = currentSlots[slotIdx];
    if (!editedSlot?.frame) return;

    const editedTotal = editedSlot.frame.width * editedSlot.frame.height;
    const editedAutoMask =
      editedSlot.autoMask && editedSlot.autoMask.length === editedTotal
        ? editedSlot.autoMask
        : segmentCharacterSilhouetteMask(
            editedSlot.frame.rgba,
            editedSlot.frame.width,
            editedSlot.frame.height,
          ).mask;

    const composedEditedRgba = composeFrameFromOriginalAndMask(
      editedSlot.frame.rgba,
      payload.effectiveMask,
      payload.manualTouched,
    );

    let nextSlots: EditableFrameSlot[] = currentSlots.map((slot, idx) =>
      idx === slotIdx
        ? {
            ...slot,
            ...(slot.bgRemovalSource === 'photoroom' || slot.processedFrame
              ? {
                  processedFrame: {
                    ...editedSlot.frame!,
                    rgba: composedEditedRgba,
                  },
                  processedAssetId: undefined,
                  transparentCheckPassed: true,
                }
              : {}),
            autoMask: editedAutoMask,
            effectiveMask: new Uint8Array(payload.effectiveMask),
            manualTouched: new Uint8Array(payload.manualTouched),
            hasManualEdits: payload.hasManualEdits,
            frameStatus: payload.status,
            reviewReasons:
              payload.status === 'processed' || payload.status === 'manual' ? [] : slot.reviewReasons,
          }
        : slot,
    );

    let propagationBatch: PropagationUndoBatch | null = null;
    if (payload.propagateToSimilar) {
      const sourceState = createFrameMaskEditState(
        editedSlot.frame,
        editedAutoMask,
        payload.effectiveMask,
        payload.manualTouched,
        {
          hasManualEdits: payload.hasManualEdits,
          status: payload.status,
          reviewReasons:
            payload.status === 'processed' || payload.status === 'manual'
              ? []
              : editedSlot.reviewReasons,
        },
      );

      const targets: Array<{ frameIndex: number; state: FrameMaskEditState }> = [];

      nextSlots.forEach((slot, idx) => {
        if (idx === slotIdx || slot.deleted || !slot.frame) return;
        const total = slot.frame.width * slot.frame.height;
        const autoMask =
          slot.autoMask && slot.autoMask.length === total
            ? slot.autoMask
            : segmentCharacterSilhouetteMask(slot.frame.rgba, slot.frame.width, slot.frame.height).mask;
        const effMask =
          slot.effectiveMask && slot.effectiveMask.length === total
            ? slot.effectiveMask
            : new Uint8Array(autoMask);
        const touched =
          slot.manualTouched && slot.manualTouched.length === total
            ? slot.manualTouched
            : new Uint8Array(total);
        targets.push({
          frameIndex: idx,
          state: createFrameMaskEditState(slot.frame, autoMask, effMask, touched, {
            hasManualEdits: slot.hasManualEdits,
            status: slot.frameStatus,
            reviewReasons: slot.reviewReasons,
          }),
        });
      });

      const propRes = propagateManualEditsToFrames(sourceState, targets);

      if (propRes.updatedCount > 0) {
        const updatedMap = new Map(propRes.updatedTargets.map((u) => [u.frameIndex, u.state]));
        nextSlots = nextSlots.map((slot, idx) => {
          const upd = updatedMap.get(idx);
          if (!upd) return slot;
          const updComposed =
            slot.frame && (slot.bgRemovalSource === 'photoroom' || slot.processedFrame)
              ? {
                  ...slot.frame,
                  rgba: composeFrameFromOriginalAndMask(
                    slot.frame.rgba,
                    upd.effectiveMask,
                    upd.manualTouched,
                  ),
                }
              : slot.processedFrame;
          return {
            ...slot,
            ...(updComposed ? { processedFrame: updComposed, processedAssetId: undefined } : {}),
            autoMask: new Uint8Array(upd.autoMask),
            effectiveMask: new Uint8Array(upd.effectiveMask),
            manualTouched: new Uint8Array(upd.manualTouched),
            hasManualEdits: upd.hasManualEdits,
            frameStatus: upd.status,
            reviewReasons: [],
          };
        });
        propagationBatch = {
          targetMotion,
          updatedCount: propRes.updatedCount,
          previousSnapshots: propRes.previousSnapshots,
        };
        setNavNotice(
          `Правка аккуратно перенесена ещё на ${propRes.updatedCount} похож(их) кадр(а). При желании её можно отменить одной кнопкой.`,
        );
      } else {
        setNavNotice('Кадр сохранён. Похожих кадров для автоматического переноса не нашлось.');
      }
    }

    if (currentStage === 'run-photoroom') {
      nextSlots = await persistPhotoRoomDraftToProject(targetMotion, nextSlots);
    }

    setSession((prev) => ({
      ...prev,
      slots: nextSlots,
      lastPropagationBatch: propagationBatch,
    }));

    const rebuiltNorm = await rebuildPreviewsForMotion(
      targetMotion,
      nextSlots,
      session.tolerance,
      session.customBgHex,
      session.manualOffsets,
      session.globalVerticalOffset,
      session.extractionWarnings,
    );

    if (
      rebuiltNorm &&
      !rebuiltNorm.blockingError &&
      cfg.character.motionStatuses?.[targetMotion] === 'ready'
    ) {
      const rebuiltPreviews = await buildPreviewsArrayFromNorm(targetMotion, nextSlots, rebuiltNorm);
      await persistMotionFramesToProject(targetMotion, nextSlots, rebuiltNorm, rebuiltPreviews);
    }
    setEditorSlotIdx(null);
  };

  const handleUndoPropagationBatch = async () => {
    const batch = session.lastPropagationBatch;
    if (!batch || batch.previousSnapshots.size === 0) return;
    soundFx.playClick();
    const restoredSlots: EditableFrameSlot[] = session.slots.map((slot, idx) => {
      const snap = batch.previousSnapshots.get(idx);
      if (!snap || !slot.frame || !slot.autoMask) return slot;
      const currentState = createFrameMaskEditState(
        slot.frame,
        slot.autoMask,
        slot.effectiveMask,
        slot.manualTouched,
        {
          hasManualEdits: slot.hasManualEdits,
          status: slot.frameStatus,
          reviewReasons: slot.reviewReasons,
        },
      );
      const restored = restoreMaskSnapshot(currentState, snap);
      return {
        ...slot,
        effectiveMask: restored.effectiveMask,
        manualTouched: restored.manualTouched,
        hasManualEdits: restored.hasManualEdits,
        frameStatus: restored.status,
      };
    });
    setSession((prev) => ({
      ...prev,
      slots: restoredSlots,
      lastPropagationBatch: null,
    }));
    setNavNotice('Перенос правки на похожие кадры отменён.');
    const rebuiltNorm = await rebuildPreviewsForMotion(
      batch.targetMotion,
      restoredSlots,
      session.tolerance,
      session.customBgHex,
      session.manualOffsets,
      session.globalVerticalOffset,
      session.extractionWarnings,
    );

    if (
      rebuiltNorm &&
      !rebuiltNorm.blockingError &&
      cfg.character.motionStatuses?.[batch.targetMotion] === 'ready'
    ) {
      const rebuiltPreviews = await buildPreviewsArrayFromNorm(
        batch.targetMotion,
        restoredSlots,
        rebuiltNorm,
      );
      await persistMotionFramesToProject(
        batch.targetMotion,
        restoredSlots,
        rebuiltNorm,
        rebuiltPreviews,
      );
    }
  };

  // PhotoRoom Step 4 Upload & Quality Confirmation handlers
  const handlePhotoRoomBatchUpload = async (
    targetMotion: 'run' | 'jump',
    assignments: Array<{
      slotIndex: number;
      file: File;
      frame: RgbaFrame;
      warningMessage?: string;
    }>,
  ) => {
    const batchTs = Date.now();
    const now = new Date().toISOString();
    const uploadedAssets: Array<{ slotIndex: number; assetId: string; file: File; frame: RgbaFrame }> = [];

    for (let k = 0; k < assignments.length; k++) {
      const item = assignments[k];
      const assetId = `${targetMotion}-photoroom-${batchTs}-${item.slotIndex + 1}`;
      const pngOut = await rgbaFrameToPngFile(
        item.frame.rgba,
        item.frame.width,
        item.frame.height,
        item.file.name || formatFrameExportFileName(targetMotion, item.slotIndex),
      );
      await saveAssetBlob(project.projectId, assetId, pngOut.file, pngOut.file.name);
      uploadedAssets.push({
        slotIndex: item.slotIndex,
        assetId,
        file: pngOut.file,
        frame: item.frame,
      });
    }

    const bySlot = new Map(
      uploadedAssets.map((u, idx) => [
        u.slotIndex,
        {
          ...u,
          warningMessage: assignments[idx].warningMessage,
        },
      ]),
    );

    const replacedOldAssetIds = new Set<string>();
    for (const item of assignments) {
      const prevAssetId = session.slots[item.slotIndex]?.processedAssetId;
      if (prevAssetId) replacedOldAssetIds.add(prevAssetId);
    }

    const nextSlots: EditableFrameSlot[] = session.slots.map((slot, sIdx) => {
      const upd = bySlot.get(sIdx);
      if (!upd) return slot;
      const total = upd.frame.width * upd.frame.height;
      const alphaMask = new Uint8Array(total);
      for (let p = 0; p < total; p++) {
        alphaMask[p] = upd.frame.rgba[p * 4 + 3];
      }
      return {
        ...slot,
        processedFrame: upd.frame,
        processedFileName: upd.file.name,
        processedAssetId: upd.assetId,
        bgRemovalSource: 'photoroom',
        transparentCheckPassed: true,
        transparentCheckWarning: upd.warningMessage,
        autoMask: alphaMask,
        effectiveMask: new Uint8Array(alphaMask),
        manualTouched: new Uint8Array(total),
        frameStatus: 'processed',
        reviewReasons: upd.warningMessage ? [upd.warningMessage] : [],
      };
    });

    updateSpecificMotionSession(targetMotion, (prev) => ({
      ...prev,
      slots: nextSlots,
    }));

    // Persist immediately to IndexedDB & project metadata so reloads keep uploaded PhotoRoom PNGs
    await persistPhotoRoomDraftToProject(targetMotion, nextSlots);

    onUpdateProject((prev) => {
      const keptAssets = prev.assets.filter((a) => !replacedOldAssetIds.has(a.assetId));
      const existingIds = new Set(keptAssets.map((a) => a.assetId));
      const newRecs: Project['assets'] = uploadedAssets
        .filter((u) => !existingIds.has(u.assetId))
        .map((u) => ({
          assetId: u.assetId,
          fileName: u.file.name,
          mimeType: 'image/png',
          size: u.file.size,
          width: u.frame.width,
          height: u.frame.height,
          hasAlpha: true,
          purpose: 'other',
          label: `PhotoRoom ${targetMotion} #${u.slotIndex + 1}`,
          createdAt: now,
        }));
      return {
        ...prev,
        assets: [...newRecs, ...keptAssets],
      };
    });

    await rebuildPreviewsForMotion(
      targetMotion,
      nextSlots,
      session.tolerance,
      session.customBgHex,
      session.manualOffsets,
      session.globalVerticalOffset,
      session.extractionWarnings,
    );
  };

  const handlePhotoRoomChecklistChange = (
    targetMotion: 'run' | 'jump',
    nextIds: string[],
  ) => {
    const confirmed = PHOTOROOM_QUALITY_CHECKLIST.every((item) => nextIds.includes(item.id));
    onUpdateProject((prev) => {
      const prevMeta = getMotionVideoMeta(prev.runnerGame.character, targetMotion) || {
        source: 'video' as const,
        fps: MOTION_DEFINITIONS[targetMotion].defaultFps,
        updatedAt: new Date().toISOString(),
      };
      const updatedMeta: RunVideoMeta = {
        ...prevMeta,
        updatedAt: new Date().toISOString(),
        bgRemovalMethod: 'photoroom',
        photoroomChecklistIds: nextIds,
        photoroomChecklistConfirmed: confirmed,
      };
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          character: {
            ...prev.runnerGame.character,
            ...(targetMotion === 'run' ? { runVideoMeta: updatedMeta } : {}),
            motionVideoMeta: {
              ...(prev.runnerGame.character.motionVideoMeta || {}),
              [targetMotion]: updatedMeta,
            },
          },
        },
      };
    });
  };

  const handleConfirmPhotoRoomAndAdvance = async (
    targetMotion: 'run' | 'jump',
    nextStage: Lesson2CharacterStage,
  ) => {
    const activeSlots = session.slots.filter((s) => !s.deleted && Boolean(s.frame));
    const missingProcessed = activeSlots.filter(
      (s) => !s.processedFrame || s.transparentCheckPassed === false,
    );
    if (activeSlots.length === 0 || missingProcessed.length > 0) {
      setErrorMsg(
        activeSlots.length === 0
          ? 'Нельзя сохранить пустую анимацию — оставь хотя бы 1 кадр.'
          : 'Загрузи прозрачные PNG из PhotoRoom для всех оставшихся кадров (или удали лишние кадры).',
      );
      return;
    }

    const meta = getMotionVideoMeta(cfg.character, targetMotion);
    const checklistIds = meta?.photoroomChecklistIds || [];
    const checklistDone = PHOTOROOM_QUALITY_CHECKLIST.every((item) =>
      checklistIds.includes(item.id),
    );
    if (!checklistDone) {
      setErrorMsg('Отметь все 7 пунктов в проверке качества «Проверь, хорошо ли удалён фон».');
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);
    try {
      const normalized = await rebuildPreviewsForMotion(
        targetMotion,
        session.slots,
        session.tolerance,
        session.customBgHex,
        session.manualOffsets,
        session.globalVerticalOffset,
        session.extractionWarnings,
      );
      if (!normalized || normalized.blockingError) {
        setErrorMsg(
          normalized?.blockingError || 'Один из PNG-файлов пустой — проверь кадры и попробуй снова.',
        );
        return;
      }
      const rebuiltPreviews = await buildPreviewsArrayFromNorm(
        targetMotion,
        session.slots,
        normalized,
      );
      await persistMotionFramesToProject(
        targetMotion,
        session.slots,
        normalized,
        rebuiltPreviews,
        {
          nextStage,
          signalStep: true,
        },
      );
      soundFx.playSuccess();
    } catch (err) {
      soundFx.playError();
      setErrorMsg(err instanceof Error ? err.message : 'Не удалось сохранить прозрачные PNG.');
    } finally {
      setIsSaving(false);
    }
  };

  // Helper to check if a progress node is unlocked
  const canNavigateToProgressNode = (nodeId: string): { allowed: boolean; reason?: string; stage?: Lesson2CharacterStage } => {
    switch (nodeId) {
      case 'hero':
        return { allowed: true, stage: 'hero' };
      case 'idle':
        return { allowed: true, stage: 'idle' };
      case 'run':
        if (!idleConfirmed) return { allowed: false, reason: 'Сначала подготовь позу покоя (Idle) в профиль вправо.' };
        return {
          allowed: true,
          stage: hasRunOriginals ? 'run-photoroom' : hasRunVideo ? 'run-trim' : 'run-prompt',
        };
      case 'run-check':
        if (!idleConfirmed) return { allowed: false, reason: 'Сначала подготовь позу покоя (Idle).' };
        if (!runReady) return { allowed: false, reason: 'Сначала загрузи видео бега и удали фон у кадров в PhotoRoom.' };
        return { allowed: true, stage: 'run-check' };
      case 'jump':
        if (!runCheckConfirmed) return { allowed: false, reason: 'Сначала проверь бег на тестовой площадке.' };
        return {
          allowed: true,
          stage: 'jump-pose',
        };
      case 'fall':
        if (!runCheckConfirmed) return { allowed: false, reason: 'Сначала проверь бег на тестовой площадке.' };
        if (!jumpReady) return { allowed: false, reason: 'Сначала подготовь позу прыжка в формате прозрачного PNG.' };
        return { allowed: true, stage: 'fall' };
      case 'final':
        if (!fourMotions.allReady) return { allowed: false, reason: 'Сначала подготовь все 4 движения (Idle, Run, Jump и Fall).' };
        return { allowed: true, stage: 'final-check' };
      default:
        return { allowed: false, reason: 'Этап пока закрыт.' };
    }
  };

  const bgPreviewClass = (mode: 'checker' | 'light' | 'dark') => {
    if (mode === 'light') return 'bg-white';
    if (mode === 'dark') return 'bg-[#1D2D34]';
    return 'bg-[linear-gradient(45deg,#EAF0EF_25%,transparent_25%),linear-gradient(-45deg,#EAF0EF_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#EAF0EF_75%),linear-gradient(-45deg,transparent_75%,#EAF0EF_75%)] bg-[length:16px_16px] bg-[position:0_0,0_8px,8px_-8px,-8px_0px] bg-white';
  };

  const renderFrameStatusBadge = (
    status: FrameProcessingStatus | undefined,
    reviewReasons?: string[],
  ) => {
    if (status === 'manual') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#EAF8F6] border border-[#20B5A7]/40 text-[10px] font-extrabold text-[#168E86]">
          <Brush className="w-2.5 h-2.5" />
          <span>Исправлен вручную</span>
        </span>
      );
    }
    if (status === 'needs_review') {
      return (
        <span
          title={reviewReasons?.join(' · ') || 'Проверь, не потерялись ли светлые детали'}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#FFF9E8] border border-[#F3C54A] text-[10px] font-extrabold text-[#8A6108]"
        >
          <AlertTriangle className="w-2.5 h-2.5" />
          <span>Проверить</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#F4F8F7] border border-[#DFE9E7] text-[10px] font-bold text-[#4C656C]">
        <CheckCircle2 className="w-2.5 h-2.5 text-[#20B5A7]" />
        <span>Обработан</span>
      </span>
    );
  };

  const renderContrastBgSelector = () => (
    <div className="p-3 rounded-xl bg-white border border-[#DFE9E7] space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-extrabold text-[#263D45]">
          Цвет фона для генерации
        </div>
        <span className="text-[11px] font-semibold text-[#168E86]">
          {bgRecommendation.lightHeroDetected
            ? `Рекомендуем ${bgRecommendation.recommended.label} — для светлых волос или одежды`
            : `Рекомендуем: ${bgRecommendation.recommended.label}`}
        </span>
      </div>
      <p className="text-[11px] text-[#667D82] leading-relaxed">
        {bgRecommendation.reason}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {VIDEO_BG_COLOR_OPTIONS.map((opt) => {
          const isPicked = activePromptBgOption.id === opt.id;
          const isRec = bgRecommendation.recommended.id === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                soundFx.playClick();
                setSelectedPromptBgId(opt.id);
              }}
              className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                isPicked
                  ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#146B65]'
                  : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#4C656C] hover:border-[#20B5A7]'
              }`}
            >
              <span
                className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
                style={{ backgroundColor: opt.hex }}
              />
              <span>{opt.label}</span>
              {isRec && (
                <span className="text-[10px] font-extrabold text-[#168E86]">★</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );

  const renderYandexAliceGuide = (motionName: string) => (
    <div className="space-y-4">
      {/* Основной генератор: Студия Яндекса (Alice AI) */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[#F5F2FC] border-2 border-[#9679DD]/55 space-y-3 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#5B40A3]">
              Основной генератор · Студия Яндекса (Alice AI)
            </div>
            <p className="text-xs sm:text-sm text-[#263D45] font-bold">
              Создай видео своего героя по готовой картинке и промпту движения.
            </p>
            <p className="text-xs text-[#4C656C]">
              Оживи своего персонажа по готовой картинке и получи короткое видео с движением ({motionName}).
            </p>
          </div>
          <a
            href="https://alice.yandex.ru/media/video"
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#6E52B8] hover:bg-[#5D42A3] text-white text-sm font-extrabold inline-flex items-center gap-2 whitespace-nowrap shrink-0 shadow-sm"
          >
            <span>Открыть Студию Яндекса</span>
            <ExternalLink className="w-4 h-4" />
          </a>
        </div>

        <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-[11px] text-[#3B3054]">
          <li className="p-2 rounded-xl bg-white/90 border border-[#E5DDF7]">
            <strong>Шаг 1. Скачай своего героя</strong> — сохрани картинку позы на компьютер.
          </li>
          <li className="p-2 rounded-xl bg-white/90 border border-[#E5DDF7]">
            <strong>Шаг 2. Открой Студию Яндекса</strong> — перейди по фиолетовой кнопке выше.
          </li>
          <li className="p-2 rounded-xl bg-white/90 border border-[#E5DDF7]">
            <strong>Шаг 3. Загрузи картинку героя</strong> — добавь сохранённую позу как основу.
          </li>
          <li className="p-2 rounded-xl bg-white/90 border border-[#E5DDF7]">
            <strong>Шаг 4. Опиши движение</strong> — вставь скопированный промпт ниже.
          </li>
          <li className="p-2 rounded-xl bg-white/90 border border-[#E5DDF7]">
            <strong>Шаг 5. Скачай видео</strong> — сохрани готовый MP4-ролик на компьютер.
          </li>
          <li className="p-2 rounded-xl bg-white/90 border border-[#E5DDF7]">
            <strong>Шаг 6. Вернись в RENDERIA GAME STUDIO</strong> — загрузи видео прямо под промптом.
          </li>
        </ol>
      </div>

      {/* Запасные видеогенераторы */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {/* Запасной генератор №1: Qwen Chat */}
        <div className="p-4 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-3 flex flex-col justify-between">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#168E86]">
                  Запасной генератор №1
                </div>
                <div className="font-display font-extrabold text-sm text-[#263D45]">Qwen Chat</div>
              </div>
              <a
                href="https://qwen.ai/qwenchat"
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[34px] px-3 py-1.5 rounded-xl bg-white border border-[#20B5A7]/60 hover:bg-[#EAF8F6] text-xs font-extrabold text-[#168E86] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <span>Открыть Qwen Chat</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            <p className="text-xs text-[#4C656C] leading-relaxed">
              Если Яндекс не справился, попробуй создать видео в чате Qwen. Загрузи картинку героя и выбери создание видео.
            </p>

            <ol className="space-y-1 text-[11px] text-[#263D45] list-decimal list-inside">
              <li>Открой Qwen Chat.</li>
              <li>Войди в сервис, если он попросит.</li>
              <li>Найди функцию создания видео.</li>
              <li>Загрузи подготовленную позу героя.</li>
              <li>Вставь тот же промпт движения.</li>
              <li>Создай и скачай видео.</li>
            </ol>
          </div>
        </div>

        {/* Запасной генератор №2: Vidu — Image to Video */}
        <div className="p-4 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-3 flex flex-col justify-between">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#168E86]">
                  Запасной генератор №2
                </div>
                <div className="font-display font-extrabold text-sm text-[#263D45]">
                  Vidu — Image to Video
                </div>
              </div>
              <a
                href="https://www.vidu.com/create/img2video"
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[34px] px-3 py-1.5 rounded-xl bg-white border border-[#20B5A7]/60 hover:bg-[#EAF8F6] text-xs font-extrabold text-[#168E86] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <span>Открыть Vidu</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            <p className="text-xs text-[#4C656C] leading-relaxed">
              Оживи картинку своего героя: загрузи позу и опиши, какое движение нужно создать.
            </p>

            <ol className="space-y-1 text-[11px] text-[#263D45] list-decimal list-inside">
              <li>Открой Vidu.</li>
              <li>Выбери режим Image to Video.</li>
              <li>Загрузи картинку героя.</li>
              <li>Вставь скопированный промпт движения.</li>
              <li>Запусти генерацию и скачай готовое видео.</li>
            </ol>

            <p className="text-[11px] font-semibold text-[#667D82]">
              Сервис предоставляет ограниченное количество бесплатных кредитов.
            </p>

            {/* Раскрывающийся блок про временную почту для Vidu */}
            <div className="pt-1 border-t border-[#DFE9E7]">
              <button
                type="button"
                aria-expanded={tempamailGuideOpen}
                onClick={() => {
                  soundFx.playClick();
                  setTempamailGuideOpen((v) => !v);
                }}
                className="w-full py-1.5 text-left text-xs font-extrabold text-[#168E86] hover:text-[#116E68] inline-flex items-center justify-between gap-2 cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 shrink-0" />
                  <span>Нужна регистрация? Как получить временную почту</span>
                </span>
                {tempamailGuideOpen ? (
                  <ChevronUp className="w-4 h-4 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 shrink-0" />
                )}
              </button>

              {tempamailGuideOpen && (
                <div className="mt-2 p-3 rounded-xl bg-white border border-[#DFE9E7] space-y-2.5 text-[11px] text-[#263D45]">
                  <p className="leading-relaxed">
                    Если Vidu просит электронную почту для регистрации, можно воспользоваться временным почтовым адресом. Делай это с разрешения преподавателя.
                  </p>
                  <div>
                    <a
                      href="https://tempamail.com/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EAF8F6] text-[#168E86] font-extrabold hover:bg-[#D8F1ED]"
                    >
                      <span>Открыть Tempamail</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                  <ol className="space-y-1 list-decimal list-inside text-[#4C656C]">
                    <li>Открой Tempamail.</li>
                    <li>Создай временный адрес электронной почты.</li>
                    <li>Скопируй адрес.</li>
                    <li>Используй его при регистрации в Vidu, если сервис принимает такой адрес.</li>
                    <li>Открой письмо с подтверждением на странице Tempamail и заверши регистрацию.</li>
                    <li>После входа загрузи картинку героя и создай видео.</li>
                  </ol>
                  <div className="p-2 rounded-lg bg-[#FFF9E8] border border-[#F3C54A]/70 text-[#6E5109] leading-relaxed">
                    Временная почта подходит только для кратковременной регистрации. Не используй её для важных аккаунтов и не храни там личную информацию. Если адрес перестанет работать, восстановить доступ к аккаунту может быть невозможно.
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  const renderTrimAndFramesStage = (targetMotion: 'run') => {
    const stageTitle = 'Выбери лучшие моменты бега';
    const backStage: Lesson2CharacterStage = 'run-prompt';
    const backLabel = 'Назад к видео бега';
    const photoroomStage: Lesson2CharacterStage = 'run-photoroom';
    const extractedActiveSlots = session.slots.filter((s) => !s.deleted && Boolean(s.frame));
    const hasExtractedFrames = extractedActiveSlots.length >= 1;

    return (
      <div className="space-y-5">
        <div className="p-4 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/35 space-y-1">
          <h2 className="font-display font-extrabold text-xl text-[#263D45]">{stageTitle}</h2>
          <p className="text-xs sm:text-sm text-[#4C656C]">
            Отметь удачный цикл бега без лишней паузы, выбери плотность нарезки и извлеки чёткие кадры.
          </p>
        </div>

        {session.sourceVideoUrl ? (
          <VisualVideoTrimmer
            sourceVideoFile={session.sourceVideoFile}
            sourceVideoUrl={session.sourceVideoUrl}
            videoDurationSec={session.videoDurationSec}
            trimStartSec={session.trimStartSec}
            trimEndSec={session.trimEndSec}
            extractionDensity={session.extractionDensity || DEFAULT_EXTRACTION_DENSITY}
            hasExistingFrames={session.slots.length > 0 || session.undoStack.length > 0}
            isExtracting={isExtracting}
            progressPercent={progressPercent}
            progressLabel={progressLabel}
            playerVideoRef={playerVideoRef}
            motionLabel="бега"
            onVideoLoadedMetadata={(dur) => {
              updateSpecificMotionSession(targetMotion, (prev) => ({
                ...prev,
                videoDurationSec: dur,
                trimEndSec:
                  prev.trimEndSec > 0 && prev.trimEndSec <= dur ? prev.trimEndSec : dur,
              }));
            }}
            onTrimChange={(startSec, endSec) => {
              updateSpecificMotionSession(targetMotion, (prev) => ({
                ...prev,
                trimStartSec: startSec,
                trimEndSec: endSec,
              }));
            }}
            onDensityChange={(nextDensity) => {
              updateSpecificMotionSession(targetMotion, (prev) => ({
                ...prev,
                extractionDensity: nextDensity,
              }));
            }}
            onConfirmExtract={() => void handleExtractFromTrimWindow()}
            onCancelExtract={() => {
              if (abortControllerRef.current) {
                abortReasonRef.current = 'user_cancelled';
                abortControllerRef.current.abort('user_cancelled');
              }
            }}
          />
        ) : (
          <div className="p-5 rounded-2xl bg-[#FFF9E8] border border-[#F3C54A] flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs sm:text-sm font-semibold text-[#6E5109]">
              Видео для обрезки ещё не загружено. Вернись на предыдущий экран и выбери файл MP4/WebM.
            </div>
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setLesson2CharacterStage(backStage, 'm2-s2-video-prompt');
              }}
              className="min-h-[38px] px-4 py-1.5 rounded-xl bg-white border border-[#DFE9E7] text-xs font-extrabold text-[#263D45] cursor-pointer"
            >
              {backLabel}
            </button>
          </div>
        )}

        {/* Summary Strip When Frames Already Extracted + Next Step CTA to PhotoRoom Step 4 */}
        {hasExtractedFrames && (
          <div className="p-4 sm:p-5 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-display font-extrabold text-base text-[#263D45]">
                  Извлечено исходных кадров: {extractedActiveSlots.length}
                </div>
                <p className="text-xs text-[#667D82]">
                  Дальше — Шаг 4: скачай кадры, удали фон через PhotoRoom и загрузи прозрачные PNG.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundFx.playSuccess();
                  setLesson2CharacterStage(photoroomStage, 'm2-s4-frames');
                }}
                className="btn-game btn-game-primary min-h-[42px] px-4 py-2 text-xs sm:text-sm inline-flex items-center gap-1.5"
              >
                <span>Шаг 4. Удалить фон (PhotoRoom)</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#EDF3F2]">
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setLesson2CharacterStage(backStage, 'm2-s2-video-prompt');
            }}
            className="btn-game btn-game-ghost min-h-[44px] px-4 py-2 text-sm"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{backLabel}</span>
          </button>

          <button
            type="button"
            disabled={!hasExtractedFrames || isExtracting}
            onClick={() => {
              soundFx.playSuccess();
              setLesson2CharacterStage(photoroomStage, 'm2-s4-frames');
            }}
            className="btn-game btn-game-primary min-h-[46px] px-5 py-2.5 text-sm disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <span>Перейти к Шагу 4 (PhotoRoom)</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  };

  const handleOpenFrameAlignment = async (
    targetMotion: 'idle' | 'run' | 'jump' | 'fall',
    frameIndex: number,
  ) => {
    soundFx.playClick();
    const virtualSize =
      cfg.character.spriteSettings?.virtualSize || DEFAULT_VIRTUAL_SPRITE_SIZE;

    if (targetMotion === 'idle') {
      const ref = cfg.character.idleFrames?.[0] || cfg.character.poses.idle || '';
      if (!ref) return;
      setAlignModalTarget({
        motion: 'idle',
        initialFrameIndex: 0,
        frames: [
          {
            frameIndex: 0,
            label: 'Боковая поза (Idle)',
            spriteRef: ref,
            initialMeta: getResolvedFrameNormalizationMeta(cfg.character.spriteSettings, 'idle', 0),
          },
        ],
      });
      return;
    }

    if (targetMotion === 'fall') {
      const ref = cfg.character.fallFrames?.[0] || cfg.character.poses.fall || '';
      if (!ref) return;
      setAlignModalTarget({
        motion: 'fall',
        initialFrameIndex: 0,
        frames: [
          {
            frameIndex: 0,
            label: 'Поза падения (Fall)',
            spriteRef: ref,
            initialMeta: getResolvedFrameNormalizationMeta(cfg.character.spriteSettings, 'fall', 0),
          },
        ],
      });
      return;
    }

    if (targetMotion === 'jump') {
      const jFrames = getMotionFramesFromCharacter(cfg.character, 'jump');
      if (jFrames.length === 0) return;
      setAlignModalTarget({
        motion: 'jump',
        initialFrameIndex: Math.max(0, Math.min(jFrames.length - 1, frameIndex)),
        frames: jFrames.map((ref, idx) => ({
          frameIndex: idx,
          label: jFrames.length > 1 ? `Прыжок · Кадр ${idx + 1}` : 'Поза прыжка (Jump)',
          spriteRef: ref,
          initialMeta: getResolvedFrameNormalizationMeta(cfg.character.spriteSettings, 'jump', idx),
        })),
      });
      return;
    }

    // Motion 'run': build alignable frames from active slots with PhotoRoom PNGs
    const activeEntries = session.slots
      .map((s, idx) => ({ s, idx }))
      .filter((entry) => !entry.s.deleted && Boolean(entry.s.frame) && Boolean(entry.s.processedFrame));
    if (activeEntries.length === 0) return;

    const allSlotsActive = session.slots.filter((s) => !s.deleted && Boolean(s.frame)).length;
    const canUseNormalized =
      activeEntries.length === allSlotsActive && activeStageFrames.length === allSlotsActive;

    const items: AlignableFrameItem[] = await Promise.all(
      activeEntries.map(async (entry, pos) => {
        let spriteUrl = canUseNormalized ? activeStageFrames[pos]?.dataUrl || '' : '';
        if (!spriteUrl && entry.s.processedFrame) {
          const out = await rgbaFrameToPngFile(
            entry.s.processedFrame.rgba,
            entry.s.processedFrame.width,
            entry.s.processedFrame.height,
            entry.s.processedFileName || `run_${entry.idx + 1}.png`,
          );
          spriteUrl = out.dataUrl;
        }
        return {
          frameIndex: entry.idx,
          label: `Бег · Кадр ${entry.idx + 1} (${formatFrameExportFileName('run', entry.idx)})`,
          spriteRef: spriteUrl,
          initialMeta: getResolvedFrameNormalizationMeta(
            cfg.character.spriteSettings,
            'run',
            entry.idx,
          ),
        };
      }),
    );

    const validItems = items.filter((it) => Boolean(it.spriteRef));
    if (validItems.length === 0) return;
    setAlignModalTarget({
      motion: 'run',
      initialFrameIndex: frameIndex,
      frames: validItems,
    });
    void virtualSize;
  };

  const renderPhotoRoomStage = (targetMotion: 'run') => {
    const nextStage: Lesson2CharacterStage = editingFromFinalCheck
      ? 'final-check'
      : 'run-check';
    const trimStage: Lesson2CharacterStage = 'run-trim';
    const meta = getMotionVideoMeta(cfg.character, targetMotion);
    const checklistIds = meta?.photoroomChecklistIds || [];

    const charScale = cfg.character.scale || 1;
    const virtualSize =
      cfg.character.spriteSettings?.virtualSize || DEFAULT_VIRTUAL_SPRITE_SIZE;
    const runFrameMetas = (cfg.character.spriteSettings?.perStateFrameMeta?.run || []);
    const activeRunSlotsCount = session.slots.filter((s) => !s.deleted && Boolean(s.frame)).length;
    const normalizedRunUrls =
      activeStageFrames.length === activeRunSlotsCount
        ? activeStageFrames.map((f) => f.dataUrl)
        : [];

    return (
      <div className="space-y-5">
        <PhotoRoomFramesStage
          motion={targetMotion}
          slots={session.slots}
          manualOffsets={session.manualOffsets}
          globalVerticalOffset={session.globalVerticalOffset}
          previewFps={session.previewFps}
          undoCount={session.undoStack.length}
          checklistIds={checklistIds}
          isSaving={isSaving}
          editingFromFinalCheck={editingFromFinalCheck}
          onChangeChecklistIds={(ids) => handlePhotoRoomChecklistChange(targetMotion, ids)}
          onUploadProcessedForSlot={async (slotIndex, payload) => {
            await handlePhotoRoomBatchUpload(targetMotion, [{ slotIndex, ...payload }]);
          }}
          onUploadProcessedBatch={async (assignments) => {
            await handlePhotoRoomBatchUpload(targetMotion, assignments);
          }}
          onDeleteSlot={async (slotIndex) => {
            const nextSlots = await handleDeleteSlot(slotIndex);
            await persistPhotoRoomDraftToProject(targetMotion, nextSlots);
          }}
          onUndoDelete={async () => {
            const nextSlots = await handleUndoDelete();
            await persistPhotoRoomDraftToProject(targetMotion, nextSlots);
          }}
          onNudgeSlot={(slotIdx, dyDelta) => handleNudgeSlot(slotIdx, 0, dyDelta)}
          onStepGlobalVerticalOffset={(delta) => handleStepGlobalVerticalOffset(delta)}
          onOpenOptionalMaskEditor={(slotIdx) => {
            soundFx.playClick();
            setEditorSlotIdx(slotIdx);
          }}
          onChangeFps={(fps) => setSession((prev) => ({ ...prev, previewFps: fps }))}
          onBackToTrim={() => setLesson2CharacterStage(trimStage, 'm2-s3-video-trim')}
          onConfirmAndContinue={() => handleConfirmPhotoRoomAndAdvance(targetMotion, nextStage)}
          characterScale={charScale}
          onChangeCharacterScale={handleChangeCharacterScale}
          frameMetas={runFrameMetas}
          normalizedRunPreviewUrls={normalizedRunUrls}
          virtualSize={virtualSize}
          onOpenFrameAlignment={(slotIdx) => void handleOpenFrameAlignment('run', slotIdx)}
        />

        {/* Collapsed Optional Game-Scale & Per-Frame Alignment Tools (Non-Mandatory) */}
        <div className="rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] overflow-hidden">
          <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Eye className="w-4 h-4 text-[#20B5A7]" />
              <span className="font-display font-extrabold text-sm text-[#263D45]">
                Как герой будет выглядеть в игре
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {session.undoStack.length > 0 && (
                <button
                  type="button"
                  onClick={async () => {
                    const nextSlots = await handleUndoDelete();
                    await persistPhotoRoomDraftToProject(targetMotion, nextSlots);
                  }}
                  className="min-h-[34px] px-3 py-1 rounded-xl bg-[#FFF9E8] border border-[#F3C54A] text-xs font-extrabold text-[#6E5109] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span>Отменить удаление</span>
                </button>
              )}

              <button
                type="button"
                aria-expanded={gameScalePreviewOpen}
                onClick={() => {
                  soundFx.playClick();
                  setGameScalePreviewOpen((v) => !v);
                }}
                className="min-h-[34px] px-3.5 py-1.5 rounded-xl bg-white border border-[#DFE9E7] hover:border-[#20B5A7] text-xs font-extrabold text-[#168E86] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
                <span>{gameScalePreviewOpen ? 'Скрыть анимацию' : 'Посмотреть анимацию'}</span>
              </button>
            </div>
          </div>

          {gameScalePreviewOpen && (
            <div className="p-4 pt-0 space-y-4 border-t border-[#EDF3F2]">
              <div className="pt-3 flex flex-wrap items-center gap-4">
                <div className="relative w-[220px] h-[172px] rounded-2xl border border-[#DFE9E7] overflow-hidden shrink-0">
                  <NormalizedSpritePreview
                    projectId={project.projectId}
                    frameRefs={activeStageFrames.map((f) => f.dataUrl)}
                    frameMetas={activeStageFrames.map((_, i) => runFrameMetas[i])}
                    animState="run"
                    virtualSize={virtualSize}
                    characterScale={charScale}
                    bgMode={cardsBgMode}
                    showGroundLine={showGroundLine}
                    activeIndexOverride={
                      activeStageFrames.length > 0
                        ? previewFrameIdx % activeStageFrames.length
                        : 0
                    }
                    width={220}
                    height={172}
                    className="w-full h-full block"
                  />
                </div>

                <div className="flex-1 min-w-[220px] space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPreviewPlaying((v) => !v)}
                      className="min-h-[34px] px-3 py-1 rounded-xl bg-[#20B5A7] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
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

                    <div className="inline-flex rounded-lg bg-white border border-[#DFE9E7] p-0.5 text-[10px] font-bold">
                      {(['checker', 'light', 'dark'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setCardsBgMode(m)}
                          className={`px-2 py-0.5 rounded cursor-pointer ${
                            cardsBgMode === m ? 'bg-[#EAF8F6] text-[#168E86]' : 'text-[#667D82]'
                          }`}
                        >
                          {m === 'checker' ? 'Сетка' : m === 'light' ? 'Светлый' : 'Тёмный'}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Global vertical offset controls */}
                  <div className="p-3 rounded-xl bg-white border border-[#DFE9E7] space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-extrabold text-[#263D45]">
                        Положение всех кадров ({session.globalVerticalOffset} px)
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleStepGlobalVerticalOffset(-3)}
                          className="px-2.5 py-1 rounded-lg bg-[#F4F8F7] border border-[#DFE9E7] font-bold text-[#263D45] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ArrowUp className="w-3 h-3" />
                          <span>Поднять все кадры</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStepGlobalVerticalOffset(3)}
                          className="px-2.5 py-1 rounded-lg bg-[#F4F8F7] border border-[#DFE9E7] font-bold text-[#263D45] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ArrowDown className="w-3 h-3" />
                          <span>Опустить все кадры</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResetGlobalVerticalOffset()}
                          className="px-2.5 py-1 rounded-lg bg-white border border-[#DFE9E7] font-bold text-[#667D82] cursor-pointer"
                        >
                          Сбросить смещение
                        </button>
                        <button
                          type="button"
                          disabled={session.globalVerticalOffset === 0}
                          onClick={() => handleBakeGlobalOffsetToFrames()}
                          className="px-2.5 py-1 rounded-lg bg-[#EAF8F6] text-[#168E86] font-extrabold cursor-pointer disabled:opacity-45"
                        >
                          Применить к кадрам
                        </button>
                      </div>
                    </div>

                    <input
                      type="range"
                      min={-48}
                      max={48}
                      step={1}
                      value={session.globalVerticalOffset}
                      onChange={(e) => handleSetGlobalVerticalOffset(Number(e.target.value))}
                      className="w-full accent-[#20B5A7]"
                    />
                  </div>

                  <CharacterScaleControl
                    scale={charScale}
                    onChangeScale={handleChangeCharacterScale}
                    className="bg-white"
                  />
                </div>
              </div>

              {session.lastPropagationBatch && (
                <div className="p-2.5 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/40 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#146B65]">
                    Перенесена правка на {session.lastPropagationBatch.updatedCount} похожих кадр(а).
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleUndoPropagationBatch()}
                    className="px-2.5 py-1 rounded-lg bg-white border border-[#20B5A7]/40 font-bold text-[#168E86] cursor-pointer"
                  >
                    Отменить перенос
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {session.slots.map((slot, idx) =>
                  !slot.deleted && slot.frame ? (
                    <div
                      key={`opt-slot-${idx}`}
                      className="p-2 rounded-xl bg-white border border-[#DFE9E7] space-y-1.5 text-[11px]"
                    >
                      <div className="flex items-center justify-between font-bold text-[#263D45]">
                        <span>Кадр {idx + 1}</span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              soundFx.playClick();
                              setReplaceSlotIdx(idx);
                            }}
                            title="Заменить кадр"
                            className="p-1 rounded bg-[#F4F8F7] text-[#168E86] cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const nextSlots = await handleDeleteSlot(idx);
                              await persistPhotoRoomDraftToProject(targetMotion, nextSlots);
                            }}
                            title="Удалить кадр"
                            className="p-1 rounded bg-[#FFF3EE] text-[#C84A27] cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleNudgeSlot(idx, 0, -2)}
                          className="flex-1 py-1 rounded bg-[#F4F8F7] font-bold text-[#263D45] cursor-pointer"
                        >
                          Поднять кадр
                        </button>
                        <button
                          type="button"
                          onClick={() => handleNudgeSlot(idx, 0, 2)}
                          className="flex-1 py-1 rounded bg-[#F4F8F7] font-bold text-[#263D45] cursor-pointer"
                        >
                          Опустить кадр
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResetSlotOffset(idx)}
                          title="Сбросить сдвиг кадра"
                          className="px-1.5 py-1 rounded bg-white border border-[#DFE9E7] text-[#667D82] cursor-pointer"
                        >
                          0
                        </button>
                      </div>
                    </div>
                  ) : null,
                )}
              </div>
            </div>
          )}
        </div>

        <MarkContextQuestionCard
          targetQuestionId="ground"
          answers={markAnswers}
          onSelectAnswer={(qId, optId) => setMarkAnswers((prev) => ({ ...prev, [qId]: optId }))}
        />
      </div>
    );
  };

  const renderVideoPromptStage = (targetMotion: 'run') => {
    const title = 'Теперь научим героя бегать!';
    const subtitle =
      'Возьми подтверждённую боковую позу героя, создай короткое видео бега в Студии Яндекса и загрузи файл прямо сюда.';
    const promptText = stage3RunPrompt;
    const uploadLabel = 'Загрузить видео бега';
    const replaceLabel = 'Заменить видео бега';
    const replaceWarning =
      'Новое видео заменит предыдущий ролик. Кадры, извлечённые из старого видео бега, потребуется создать заново.';
    const backStage: Lesson2CharacterStage = 'idle';
    const backLabel = 'Назад к позе героя';
    const trimStage: Lesson2CharacterStage = 'run-trim';

    const meta = getMotionVideoMeta(cfg.character, targetMotion);
    const hasUploadedVideo = Boolean(session.sourceVideoFile || meta?.sourceVideoAssetId);
    const refForDownload = cfg.character.poses.idle || l1HeroRef;

    return (
      <div className="space-y-5">
        <div className="p-4 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/35 space-y-1">
          <h2 className="font-display font-extrabold text-xl text-[#263D45]">{title}</h2>
          <p className="text-xs sm:text-sm text-[#4C656C]">{subtitle}</p>
        </div>

        {/* Prompt Card */}
        <div className="p-4 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#20B5A7]" />
              <span className="font-display font-extrabold text-sm text-[#263D45]">
                Промпт для видео (Бег) на фоне {activePromptBgOption.hex}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {refForDownload && (
                <button
                  type="button"
                  onClick={() =>
                    void handleDownloadSpriteRef(
                      refForDownload,
                      `${(cfg.character.name || 'hero').replace(/\s+/g, '_')}_idle_ref.png`,
                    )
                  }
                  className="min-h-[34px] px-3 py-1 rounded-xl bg-white border border-[#DFE9E7] hover:border-[#20B5A7] text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#168E86]" />
                  <span>Скачать позу героя</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => void handleCopyPrompt(promptText, 'Видео бега')}
                className="min-h-[34px] px-3 py-1 rounded-xl bg-[#20B5A7] hover:bg-[#199D91] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {promptCopiedLocal ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{promptCopiedLocal ? 'Скопировано!' : 'Скопировать промпт'}</span>
              </button>
            </div>
          </div>

          {renderContrastBgSelector()}

          <pre className="p-3 rounded-xl bg-white border border-[#DFE9E7] text-xs text-[#263D45] whitespace-pre-wrap font-sans leading-relaxed">
            {promptText}
          </pre>

          <p className="text-[11px] text-[#667D82]">{AI_GENERATOR_MOTION_DISCLAIMER}</p>
        </div>

        {renderYandexAliceGuide('бег на месте')}

        {/* Inline Video Upload / Existing Video Management directly beneath prompt */}
        <div
          onDragOver={(e: DragEvent<HTMLDivElement>) => {
            e.preventDefault();
            setIsDraggingFile(true);
          }}
          onDragLeave={() => setIsDraggingFile(false)}
          onDrop={(e: DragEvent<HTMLDivElement>) => {
            e.preventDefault();
            setIsDraggingFile(false);
            const dropped = e.dataTransfer.files?.[0];
            if (dropped && dropped.type.startsWith('video/')) {
              void handleUploadSourceVideoFile(targetMotion, dropped, hasUploadedVideo);
            }
          }}
          className={`p-5 rounded-2xl border-2 border-dashed transition-colors space-y-4 ${
            isDraggingFile
              ? 'bg-[#EAF8F6] border-[#20B5A7]'
              : 'bg-white border-[#CBE0DC]'
          }`}
        >
          <input
            ref={videoInputRef}
            type="file"
            accept="video/mp4,video/webm,video/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) {
                void handleUploadSourceVideoFile(targetMotion, f, hasUploadedVideo);
              }
            }}
          />

          {hasUploadedVideo ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-[#20B5A7] shrink-0" />
                  <div>
                    <div className="text-sm font-extrabold text-[#263D45]">
                      Видео загружено:{' '}
                      {session.sourceVideoFile?.name || meta?.sourceVideoFileName || 'video.mp4'}
                    </div>
                    <div className="text-xs text-[#667D82]">
                      {session.videoDurationSec > 0
                        ? `Длительность: ${formatSec(session.videoDurationSec)}`
                        : 'Ролик готов к обрезке'}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      setLesson2CharacterStage(trimStage, 'm2-s3-video-trim');
                    }}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/40 text-xs font-extrabold text-[#168E86] cursor-pointer"
                  >
                    Оставить это видео
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      setVideoReplaceConfirmOpen(true);
                    }}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white border border-[#DFE9E7] hover:border-[#F3C54A] text-xs font-bold text-[#4C656C] cursor-pointer"
                  >
                    {replaceLabel}
                  </button>
                </div>
              </div>

              {session.sourceVideoUrl && (
                <video
                  src={session.sourceVideoUrl}
                  controls
                  muted
                  playsInline
                  onLoadedMetadata={(e) => {
                    const dur = e.currentTarget.duration;
                    if (Number.isFinite(dur) && dur > 0) {
                      updateSpecificMotionSession(targetMotion, (prev) => ({
                        ...prev,
                        videoDurationSec: dur,
                        trimEndSec: prev.trimEndSec > 0 ? prev.trimEndSec : dur,
                      }));
                    }
                  }}
                  className="w-full max-h-56 rounded-xl bg-[#111B1E]"
                />
              )}

              {videoReplaceConfirmOpen && (
                <div className="p-3.5 rounded-xl bg-[#FFF9E8] border border-[#F3C54A] space-y-2.5">
                  <div className="flex items-start gap-2 text-xs text-[#6E5109]">
                    <AlertTriangle className="w-4 h-4 text-[#D99B16] shrink-0 mt-0.5" />
                    <span>{replaceWarning}</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => videoInputRef.current?.click()}
                      className="min-h-[34px] px-3.5 py-1.5 rounded-xl bg-[#E06B47] text-white text-xs font-extrabold cursor-pointer"
                    >
                      Выбрать новое видео
                    </button>
                    <button
                      type="button"
                      onClick={() => setVideoReplaceConfirmOpen(false)}
                      className="min-h-[34px] px-3 py-1.5 rounded-xl bg-white border border-[#DFE9E7] text-xs font-bold text-[#4C656C] cursor-pointer"
                    >
                      Отмена
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="text-center space-y-3 py-2">
              <div className="w-11 h-11 rounded-2xl bg-[#EAF8F6] text-[#168E86] flex items-center justify-center mx-auto">
                <Film className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <div className="font-display font-extrabold text-sm text-[#263D45]">
                  Перетащи видеофайл сюда или нажми кнопку ниже
                </div>
                <p className="text-xs text-[#667D82]">Поддерживаются форматы MP4 и WebM</p>
              </div>
              <button
                type="button"
                onClick={() => videoInputRef.current?.click()}
                className="btn-game btn-game-primary min-h-[44px] px-5 py-2 text-sm inline-flex items-center gap-2"
              >
                <Upload className="w-4 h-4" />
                <span>{uploadLabel}</span>
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#EDF3F2]">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setLesson2CharacterStage(backStage, 'm2-s2-video-prompt');
              }}
              className="btn-game btn-game-ghost min-h-[44px] px-4 py-2 text-sm"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{backLabel}</span>
            </button>

            {editingFromFinalCheck && fourMotions.allReady && (
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setEditingFromFinalCheck(false);
                  setLesson2CharacterStage('final-check', 'm2-s5-motion-check');
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#EAF8F6] text-xs font-extrabold text-[#168E86] cursor-pointer"
              >
                Вернуться к финальной проверке
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={!hasUploadedVideo}
            onClick={() => {
              soundFx.playClick();
              setLesson2CharacterStage(trimStage, 'm2-s3-video-trim');
            }}
            className="btn-game btn-game-primary min-h-[46px] px-5 py-2.5 text-sm disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <span>Перейти к обрезке</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Unified Linear Lesson 2 Character Progress Strip */}
      <div className="p-3.5 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-display font-extrabold text-[#263D45]">
            Последовательное оживление героя
          </span>
          <span className="font-bold text-[#168E86] tabular-nums">
            Готово движений: {fourMotions.readyCount} из 4
          </span>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {PROGRESS_NODES.map((node) => {
            const isCurrent = node.stageTargets.includes(currentStage);
            const navCheck = canNavigateToProgressNode(node.id);
            const isDone =
              node.id === 'hero' ||
              (node.id === 'idle' && idleConfirmed && currentStage !== 'idle') ||
              (node.id === 'run' && runReady && !node.stageTargets.includes(currentStage)) ||
              (node.id === 'run-check' && runCheckConfirmed && currentStage !== 'run-check') ||
              (node.id === 'jump' && jumpReady && !node.stageTargets.includes(currentStage)) ||
              (node.id === 'fall' && fallReady && currentStage !== 'fall') ||
              (node.id === 'final' && fourMotions.allReady && currentStage === 'final-check');

            return (
              <button
                key={node.id}
                type="button"
                aria-disabled={!navCheck.allowed}
                onClick={() => {
                  if (!navCheck.allowed) {
                    soundFx.playError();
                    setNavNotice(navCheck.reason || 'Сначала заверши текущий этап.');
                    return;
                  }
                  setNavNotice(null);
                  soundFx.playClick();
                  if (node.id === 'hero') {
                    setLesson2CharacterStage('hero', 'm2-s1-intro');
                    onGoToStep('m2-s1-intro');
                    return;
                  }
                  if (navCheck.stage) {
                    const stepTarget =
                      navCheck.stage === 'run-photoroom'
                        ? 'm2-s4-frames'
                        : navCheck.stage === 'run-trim'
                          ? 'm2-s3-video-trim'
                          : navCheck.stage === 'run-check' || navCheck.stage === 'final-check'
                            ? 'm2-s5-motion-check'
                            : 'm2-s2-video-prompt';
                    setLesson2CharacterStage(navCheck.stage, stepTarget);
                  }
                }}
                className={`min-h-[34px] px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  isCurrent
                    ? 'bg-[#20B5A7] text-white shadow-xs'
                    : isDone
                      ? 'bg-[#EAF8F6] text-[#168E86] border border-[#20B5A7]/40'
                      : navCheck.allowed
                        ? 'bg-white text-[#263D45] border border-[#DFE9E7] hover:border-[#20B5A7]'
                        : 'bg-[#F4F8F7] text-[#9EB2B6] border border-dashed border-[#D3E0DE]'
                }`}
              >
                {node.label}
              </button>
            );
          })}
        </div>

        {navNotice && (
          <div className="px-3 py-2 rounded-xl bg-[#FFF9E8] border border-[#F3C54A] text-xs font-semibold text-[#6E5109] flex items-center justify-between gap-2">
            <span>{navNotice}</span>
            <button
              type="button"
              onClick={() => setNavNotice(null)}
              className="text-[11px] font-bold underline cursor-pointer shrink-0"
            >
              Понятно
            </button>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-[#FFF3EE] border border-[#E06B47] text-xs sm:text-sm text-[#9A3314] flex items-start justify-between gap-2">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-xs font-bold underline cursor-pointer shrink-0"
          >
            Скрыть
          </button>
        </div>
      )}

      {/* STAGE 2: IDLE SIDE POSE (STATIC PNG ONLY) */}
      {currentStage === 'idle' && (
        <div className="space-y-5">
          <div className="p-4 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/35 space-y-1">
            <h2 className="font-display font-extrabold text-xl text-[#263D45]">
              Создай позу своего героя
            </h2>
            <p className="text-xs sm:text-sm text-[#4C656C]">
              В игре герой должен стоять боком, чтобы ему было удобно бегать по уровню. Давай подготовим такую позу.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#20B5A7]" />
                <span className="font-display font-extrabold text-sm text-[#263D45]">
                  Промпт для боковой позы Idle (фон {activePromptBgOption.hex})
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {l1HeroRef && (
                  <button
                    type="button"
                    onClick={() =>
                      void handleDownloadSpriteRef(
                        l1HeroRef,
                        `${(cfg.character.name || 'hero').replace(/\s+/g, '_')}_lesson1.png`,
                      )
                    }
                    className="min-h-[34px] px-3 py-1 rounded-xl bg-white border border-[#DFE9E7] hover:border-[#20B5A7] text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-[#168E86]" />
                    <span>Скачать героя (Урок 1)</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleCopyPrompt(stage2IdlePrompt, 'Боковая поза Idle')}
                  className="min-h-[34px] px-3 py-1 rounded-xl bg-[#20B5A7] hover:bg-[#199D91] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {promptCopiedLocal ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{promptCopiedLocal ? 'Скопировано!' : 'Скопировать промпт'}</span>
                </button>
              </div>
            </div>

            {renderContrastBgSelector()}

            <pre className="p-3 rounded-xl bg-white border border-[#DFE9E7] text-xs text-[#263D45] whitespace-pre-wrap font-sans leading-relaxed">
              {stage2IdlePrompt}
            </pre>
          </div>

          {/* Inline Static PNG Upload & Checkerboard Preview */}
          <div className="p-5 rounded-2xl bg-white border-2 border-dashed border-[#CBE0DC] space-y-4">
            <input
              ref={idlePngInputRef}
              type="file"
              accept="image/png,image/webp,image/jpeg"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) void handleIdleFileSelected(f);
              }}
            />

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
              <div className="space-y-3">
                <div className="text-sm font-extrabold text-[#263D45]">
                  Загрузка боковой позы (PNG)
                </div>
                <p className="text-xs text-[#667D82] leading-relaxed">
                  Сгенерируй картинку по промпту выше с опорой на героя из Урока 1. Чтобы волосы и мелкие детали сохранились идеально, лучше удалить фон в{' '}
                  <a
                    href={PHOTOROOM_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-bold text-[#168E86] underline"
                  >
                    PhotoRoom
                  </a>{' '}
                  и загрузить готовый PNG с прозрачным фоном (не JPG).
                </p>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={isUploadingPose}
                    onClick={() => idlePngInputRef.current?.click()}
                    className="btn-game btn-game-primary min-h-[42px] px-4 py-2 text-xs sm:text-sm inline-flex items-center gap-2"
                  >
                    {isUploadingPose ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Проверяем PNG…</span>
                      </>
                    ) : (
                      <>
                        <Upload className="w-4 h-4" />
                        <span>
                          {idleConfirmed ? 'Заменить позу' : 'Загрузить позу героя (PNG)'}
                        </span>
                      </>
                    )}
                  </button>

                  <a
                    href={PHOTOROOM_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-[#EAF8F6] hover:bg-[#D7F1ED] border border-[#20B5A7]/45 text-xs sm:text-sm font-extrabold text-[#168E86] inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span>PhotoRoom</span>
                  </a>
                </div>

                {cfg.character.poses.idle && (idleConfirmed || cfg.character.idleFrames?.length) && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => setStaticAdvancedOpen((v) => !v)}
                      className="text-[11px] font-bold text-[#667D82] hover:text-[#263D45] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>Дополнительно (необязательно)</span>
                      {staticAdvancedOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                    {staticAdvancedOpen && (
                      <div className="mt-2">
                        <button
                          type="button"
                          disabled={isUploadingPose}
                          onClick={() => void handleOpenStaticPoseEditor('idle')}
                          className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#EAF8F6] hover:bg-[#D7F1ED] border border-[#20B5A7]/45 text-xs font-extrabold text-[#168E86] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
                        >
                          <Brush className="w-3.5 h-3.5" />
                          <span>Подправить фон</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {pendingIdleReplaceFile && (
                  <div className="p-3 rounded-xl bg-[#FFF9E8] border border-[#F3C54A] space-y-2 text-xs text-[#6E5109]">
                    <div>
                      После замены боковой позы (Idle) уже созданные движения (Бег, Прыжок или Падение) могут отличаться по внешности или стилю. Всё равно заменить позу?
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const file = pendingIdleReplaceFile;
                          setPendingIdleReplaceFile(null);
                          void applyStaticPosePng('idle', file);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#E06B47] text-white font-bold cursor-pointer"
                      >
                        Да, заменить позу
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingIdleReplaceFile(null)}
                        className="px-3 py-1.5 rounded-lg bg-white border border-[#DFE9E7] font-bold cursor-pointer"
                      >
                        Отмена
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Contrast Preview with Status Badge */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[#667D82]">
                      {idleConfirmed ? 'Боковая поза без фона' : 'Здесь появится поза без фона'}
                    </span>
                    {idleConfirmed &&
                      renderFrameStatusBadge(
                        staticPoseMasks.idle?.status ||
                          getMotionVideoMeta(cfg.character, 'idle')?.frameMaskRecords?.[0]?.status,
                        staticPoseMasks.idle?.reviewReasons ||
                          getMotionVideoMeta(cfg.character, 'idle')?.frameMaskRecords?.[0]
                            ?.reviewReasons,
                      )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {cfg.character.poses.idle && (idleConfirmed || cfg.character.idleFrames?.length) && (
                      <button
                        type="button"
                        data-testid="lesson2-align-idle-btn"
                        onClick={() => void handleOpenFrameAlignment('idle', 0)}
                        className="min-h-[26px] px-2.5 py-0.5 rounded-lg bg-[#EAF8F6] border border-[#20B5A7]/55 hover:border-[#20B5A7] text-[11px] font-extrabold text-[#168E86] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Move className="w-3 h-3" />
                        <span>Подогнать кадр</span>
                      </button>
                    )}
                    {cfg.character.poses.idle && (idleConfirmed || cfg.character.idleFrames?.length) && (
                      <button
                        type="button"
                        data-testid="lesson2-download-idle-btn"
                        onClick={() =>
                          void handleDownloadSpriteRef(
                            cfg.character.idleFrames?.[0] || cfg.character.poses.idle,
                            `${sanitizeDownloadBaseName(cfg.character.name)}_idle.png`,
                          )
                        }
                        className="min-h-[26px] px-2 py-0.5 rounded-lg bg-white border border-[#DFE9E7] hover:border-[#20B5A7] text-[11px] font-bold text-[#263D45] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Download className="w-3 h-3 text-[#168E86]" />
                        <span>Скачать позу Idle</span>
                      </button>
                    )}
                    <div className="inline-flex rounded-lg bg-[#F4F8F7] border border-[#DFE9E7] p-0.5 text-[10px] font-bold">
                      {(['checker', 'light', 'dark'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setStaticBgMode(m)}
                          className={`px-2 py-0.5 rounded cursor-pointer ${
                            staticBgMode === m ? 'bg-white text-[#168E86]' : 'text-[#667D82]'
                          }`}
                        >
                          {m === 'checker' ? 'Сетка' : m === 'light' ? 'Светлый' : 'Тёмный'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <div
                  className={`h-48 rounded-2xl border border-[#DFE9E7] flex items-center justify-center overflow-hidden ${bgPreviewClass(staticBgMode)}`}
                >
                  {cfg.character.poses.idle && (idleConfirmed || cfg.character.idleFrames?.length) ? (
                    <NormalizedSpritePreview
                      projectId={project.projectId}
                      frameRefs={[cfg.character.idleFrames?.[0] || cfg.character.poses.idle]}
                      frameMetas={[
                        getResolvedFrameNormalizationMeta(cfg.character.spriteSettings, 'idle', 0),
                      ]}
                      animState="idle"
                      virtualSize={
                        cfg.character.spriteSettings?.virtualSize || DEFAULT_VIRTUAL_SPRITE_SIZE
                      }
                      characterScale={cfg.character.scale ?? 1}
                      bgMode={staticBgMode}
                      showGroundLine
                      width={260}
                      height={192}
                      className="w-full h-full object-contain block"
                    />
                  ) : (
                    <div className="text-center text-xs text-[#667D82] px-4">
                      Загрузи PNG позы на однотонном фоне — и мы проверим прозрачность на сетке.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#EDF3F2]">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setLesson2CharacterStage('hero', 'm2-s1-intro');
                  onGoToStep('m2-s1-intro');
                }}
                className="btn-game btn-game-ghost min-h-[44px] px-4 py-2 text-sm"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Назад к герою</span>
              </button>

              {editingFromFinalCheck && fourMotions.allReady && (
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    setEditingFromFinalCheck(false);
                    setLesson2CharacterStage('final-check', 'm2-s5-motion-check');
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#EAF8F6] text-xs font-extrabold text-[#168E86] cursor-pointer"
                >
                  Вернуться к финальной проверке
                </button>
              )}
            </div>

            <button
              type="button"
              disabled={!idleConfirmed}
              onClick={() => {
                soundFx.playSuccess();
                if (editingFromFinalCheck && fourMotions.allReady) {
                  setEditingFromFinalCheck(false);
                  setLesson2CharacterStage('final-check', 'm2-s5-motion-check');
                } else {
                  setLesson2CharacterStage('run-prompt', 'm2-s2-video-prompt');
                }
              }}
              className="btn-game btn-game-primary min-h-[46px] px-5 py-2.5 text-sm disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <span>Поза подходит, продолжить</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STAGE 3: RUN PROMPT + INLINE VIDEO UPLOAD */}
      {currentStage === 'run-prompt' && renderVideoPromptStage('run')}

      {/* STAGE 4: RUN TRIM + STEP 4 PHOTOROOM */}
      {currentStage === 'run-trim' && renderTrimAndFramesStage('run')}
      {currentStage === 'run-photoroom' && renderPhotoRoomStage('run')}

      {/* STAGE 5: RUN CHECK ON NEUTRAL ARENA (JUMP DISABLED) */}
      {currentStage === 'run-check' && (
        <div className="space-y-5">
          <div className="p-4 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/35 space-y-1">
            <h2 className="font-display font-extrabold text-xl text-[#263D45]">
              Попробуй управлять своим героем!
            </h2>
            <p className="text-xs sm:text-sm text-[#4C656C]">
              Побегай влево и вправо (стрелками ← / →, клавишами A / D или кнопками под экраном). Прыжок пока выключен — проверим, что герой красиво стоит и бежит в обе стороны!
            </p>
          </div>

          <PlayPreviewStage
            key="neutral-run-check"
            project={neutralRunCheckProject}
            activeLevelIndex={0}
            previewTarget="level"
            autoStartLevel
            neutralTestMode
            disableJump
            allowDebugToggles={false}
            defaultShowSafeZones={false}
          />

          <CharacterScaleControl
            scale={cfg.character.scale ?? 1}
            onChangeScale={handleChangeCharacterScale}
          />

          <MarkContextQuestionCard
            targetQuestionId="run"
            answers={markAnswers}
            onSelectAnswer={(qId, optId) => setMarkAnswers((prev) => ({ ...prev, [qId]: optId }))}
          />

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#EDF3F2]">
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setLesson2CharacterStage(hasRunOriginals ? 'run-photoroom' : 'run-trim', hasRunOriginals ? 'm2-s4-frames' : 'm2-s3-video-trim');
              }}
              className="btn-game btn-game-ghost min-h-[44px] px-4 py-2 text-sm"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Назад к кадрам бега</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundFx.playSuccess();
                onUpdateProject((prev) => ({
                  ...prev,
                  runnerGame: {
                    ...prev.runnerGame,
                    character: {
                      ...prev.runnerGame.character,
                      runCheckConfirmed: true,
                      lesson2Stage:
                        editingFromFinalCheck && fourMotions.allReady
                          ? 'final-check'
                          : 'jump-pose',
                    },
                  },
                }));
                if (editingFromFinalCheck && fourMotions.allReady) {
                  setEditingFromFinalCheck(false);
                }
              }}
              className="btn-game btn-game-primary min-h-[46px] px-5 py-2.5 text-sm"
            >
              <span>Бег работает! Перейти к прыжку</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STAGE 6: SIMPLIFIED JUMP POSE (1 MANDATORY PNG + OPTIONAL 2ND PNG) */}
      {currentStage === 'jump-pose' && (
        <JumpPoseStage
          projectId={project.projectId}
          characterName={cfg.character.name || brief.hero || 'Герой'}
          idleRef={cfg.character.poses.idle || l1HeroRef}
          jumpPrompt={stage6JumpPosePrompt}
          bgColorHex={activePromptBgOption.hex}
          promptCopied={promptCopiedLocal}
          jumpFrames={getMotionFramesFromCharacter(cfg.character, 'jump')}
          jumpReady={jumpReady}
          isUploading={isUploadingPose}
          uploadError={jumpUploadError}
          frameInspections={jumpFrameInspections}
          editingFromFinalCheck={editingFromFinalCheck}
          allFourReady={fourMotions.allReady}
          contrastBgSelector={renderContrastBgSelector()}
          markQuestionCard={
            <MarkContextQuestionCard
              targetQuestionId="jump"
              answers={markAnswers}
              onSelectAnswer={(qId, optId) =>
                setMarkAnswers((prev) => ({ ...prev, [qId]: optId }))
              }
            />
          }
          onCopyPrompt={() => void handleCopyPrompt(stage6JumpPosePrompt, 'Поза прыжка Jump')}
          onDownloadIdleRef={() =>
            void handleDownloadSpriteRef(
              cfg.character.poses.idle || l1HeroRef,
              `${sanitizeDownloadBaseName(cfg.character.name)}_idle_ref.png`,
            )
          }
          onDownloadJumpFrame={(frameRef, slot) =>
            void handleDownloadSpriteRef(
              frameRef,
              `${sanitizeDownloadBaseName(cfg.character.name)}_jump_${slot}.png`,
            )
          }
          onUploadFrame={(slot, file) => applyJumpPosePng(slot, file)}
          onRemoveSecondFrame={removeOptionalSecondJumpFrame}
          onClearError={() => setJumpUploadError(null)}
          frameMetas={cfg.character.spriteSettings?.perStateFrameMeta?.jump || []}
          virtualSize={
            cfg.character.spriteSettings?.virtualSize || DEFAULT_VIRTUAL_SPRITE_SIZE
          }
          characterScale={cfg.character.scale ?? 1}
          onOpenFrameAlignment={(frameIdx) => void handleOpenFrameAlignment('jump', frameIdx)}
          onBack={() => setLesson2CharacterStage('run-check', 'm2-s5-motion-check')}
          onContinue={() => {
            if (editingFromFinalCheck && fourMotions.allReady) {
              setEditingFromFinalCheck(false);
              setLesson2CharacterStage('final-check', 'm2-s5-motion-check');
            } else {
              setLesson2CharacterStage('fall', 'm2-s2-video-prompt');
            }
          }}
        />
      )}

      {/* STAGE 8: FALL POSE (STATIC PNG ONLY) */}
      {currentStage === 'fall' && (
        <div className="space-y-5">
          <div className="p-4 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/35 space-y-1">
            <h2 className="font-display font-extrabold text-xl text-[#263D45]">
              Подготовим героя к приземлению
            </h2>
            <p className="text-xs sm:text-sm text-[#4C656C]">
              Для падения достаточно одной выразительной PNG-позы (видео загружать не нужно). Пусть герой тянется к земле и готовится приземлиться!
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#20B5A7]" />
                <span className="font-display font-extrabold text-sm text-[#263D45]">
                  Промпт для позы падения Fall (PNG на фоне {activePromptBgOption.hex})
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(cfg.character.poses.idle || l1HeroRef) && (
                  <button
                    type="button"
                    onClick={() =>
                      void handleDownloadSpriteRef(
                        cfg.character.poses.idle || l1HeroRef,
                        `${(cfg.character.name || 'hero').replace(/\s+/g, '_')}_ref.png`,
                      )
                    }
                    className="min-h-[34px] px-3 py-1 rounded-xl bg-white border border-[#DFE9E7] hover:border-[#20B5A7] text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-[#168E86]" />
                    <span>Скачать референс героя</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleCopyPrompt(stage8FallPrompt, 'Поза падения Fall')}
                  className="min-h-[34px] px-3 py-1 rounded-xl bg-[#20B5A7] hover:bg-[#199D91] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {promptCopiedLocal ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{promptCopiedLocal ? 'Скопировано!' : 'Скопировать промпт'}</span>
                </button>
              </div>
            </div>

            {renderContrastBgSelector()}

            <pre className="p-3 rounded-xl bg-white border border-[#DFE9E7] text-xs text-[#263D45] whitespace-pre-wrap font-sans leading-relaxed">
              {stage8FallPrompt}
            </pre>
          </div>

          {/* Static PNG Only Upload & Preview */}
          <div className="p-5 rounded-2xl bg-white border-2 border-dashed border-[#CBE0DC] space-y-4">
            <input
              ref={fallPngInputRef}
              type="file"
              accept="image/png,image/webp,image/jpeg"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) void applyStaticPosePng('fall', f);
              }}
            />

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
              <div className="space-y-3">
                <div className="text-sm font-extrabold text-[#263D45]">
                  Одна статичная PNG-картинка падения
                </div>
                <p className="text-xs text-[#667D82] leading-relaxed">
                  Загрузи готовую PNG-картинку с прозрачным фоном (удобно очистить в{' '}
                  <a
                    href={PHOTOROOM_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-bold text-[#168E86] underline"
                  >
                    PhotoRoom
                  </a>
                  ). Не используй JPG.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={isUploadingPose}
                    onClick={() => fallPngInputRef.current?.click()}
                    className="btn-game btn-game-primary min-h-[42px] px-4 py-2 text-xs sm:text-sm inline-flex items-center gap-2"
                  >
                    {isUploadingPose ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Проверяем PNG…</span>
                      </>
                    ) : (
                      <>
                        <Upload className="w-4 h-4" />
                        <span>{fallReady ? 'Заменить позу падения' : 'Загрузить позу падения'}</span>
                      </>
                    )}
                  </button>

                  <a
                    href={PHOTOROOM_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-[#EAF8F6] hover:bg-[#D7F1ED] border border-[#20B5A7]/45 text-xs sm:text-sm font-extrabold text-[#168E86] inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span>PhotoRoom</span>
                  </a>
                </div>

                {fallReady && (cfg.character.fallFrames?.[0] || cfg.character.poses.fall) && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => setStaticAdvancedOpen((v) => !v)}
                      className="text-[11px] font-bold text-[#667D82] hover:text-[#263D45] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>Дополнительно (необязательно)</span>
                      {staticAdvancedOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                    {staticAdvancedOpen && (
                      <div className="mt-2">
                        <button
                          type="button"
                          disabled={isUploadingPose}
                          onClick={() => void handleOpenStaticPoseEditor('fall')}
                          className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#EAF8F6] hover:bg-[#D7F1ED] border border-[#20B5A7]/45 text-xs font-extrabold text-[#168E86] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
                        >
                          <Brush className="w-3.5 h-3.5" />
                          <span>Подправить фон</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[#667D82]">
                      {fallReady ? 'Поза падения без фона' : 'Здесь появится поза падения'}
                    </span>
                    {fallReady &&
                      renderFrameStatusBadge(
                        staticPoseMasks.fall?.status ||
                          getMotionVideoMeta(cfg.character, 'fall')?.frameMaskRecords?.[0]?.status,
                        staticPoseMasks.fall?.reviewReasons ||
                          getMotionVideoMeta(cfg.character, 'fall')?.frameMaskRecords?.[0]
                            ?.reviewReasons,
                      )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {fallReady && (cfg.character.fallFrames?.[0] || cfg.character.poses.fall) && (
                      <button
                        type="button"
                        data-testid="lesson2-align-fall-btn"
                        onClick={() => void handleOpenFrameAlignment('fall', 0)}
                        className="min-h-[26px] px-2.5 py-0.5 rounded-lg bg-[#EAF8F6] border border-[#20B5A7]/55 hover:border-[#20B5A7] text-[11px] font-extrabold text-[#168E86] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Move className="w-3 h-3" />
                        <span>Подогнать кадр</span>
                      </button>
                    )}
                    {fallReady && (cfg.character.fallFrames?.[0] || cfg.character.poses.fall) && (
                      <button
                        type="button"
                        data-testid="lesson2-download-fall-btn"
                        onClick={() =>
                          void handleDownloadSpriteRef(
                            cfg.character.fallFrames?.[0] || cfg.character.poses.fall,
                            `${sanitizeDownloadBaseName(cfg.character.name)}_fall.png`,
                          )
                        }
                        className="min-h-[26px] px-2 py-0.5 rounded-lg bg-white border border-[#DFE9E7] hover:border-[#20B5A7] text-[11px] font-bold text-[#263D45] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Download className="w-3 h-3 text-[#168E86]" />
                        <span>Скачать позу Fall</span>
                      </button>
                    )}
                    <div className="inline-flex rounded-lg bg-[#F4F8F7] border border-[#DFE9E7] p-0.5 text-[10px] font-bold">
                      {(['checker', 'light', 'dark'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setStaticBgMode(m)}
                          className={`px-2 py-0.5 rounded cursor-pointer ${
                            staticBgMode === m ? 'bg-white text-[#168E86]' : 'text-[#667D82]'
                          }`}
                        >
                          {m === 'checker' ? 'Сетка' : m === 'light' ? 'Светлый' : 'Тёмный'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <div
                  className={`h-48 rounded-2xl border border-[#DFE9E7] flex items-center justify-center overflow-hidden ${bgPreviewClass(staticBgMode)}`}
                >
                  {fallReady && (cfg.character.fallFrames?.[0] || cfg.character.poses.fall) ? (
                    <NormalizedSpritePreview
                      projectId={project.projectId}
                      frameRefs={[cfg.character.fallFrames?.[0] || cfg.character.poses.fall]}
                      frameMetas={[
                        getResolvedFrameNormalizationMeta(cfg.character.spriteSettings, 'fall', 0),
                      ]}
                      animState="fall"
                      virtualSize={
                        cfg.character.spriteSettings?.virtualSize || DEFAULT_VIRTUAL_SPRITE_SIZE
                      }
                      characterScale={cfg.character.scale ?? 1}
                      bgMode={staticBgMode}
                      showGroundLine
                      width={260}
                      height={192}
                      className="w-full h-full object-contain block"
                    />
                  ) : (
                    <div className="text-center text-xs text-[#667D82] px-4">
                      Загрузи PNG позы падения — она сразу подключится к движку игры.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          <MarkContextQuestionCard
            targetQuestionId="fall"
            answers={markAnswers}
            onSelectAnswer={(qId, optId) => setMarkAnswers((prev) => ({ ...prev, [qId]: optId }))}
          />

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#EDF3F2]">
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setLesson2CharacterStage('jump-pose', 'm2-s2-video-prompt');
              }}
              className="btn-game btn-game-ghost min-h-[44px] px-4 py-2 text-sm"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Назад к позе прыжка</span>
            </button>

            <button
              type="button"
              disabled={!fourMotions.allReady}
              onClick={() => {
                soundFx.playSuccess();
                setEditingFromFinalCheck(false);
                setLesson2CharacterStage('final-check', 'm2-s5-motion-check');
                onStepSignal(
                  { idleConfirmed: true, idleSaved: true, framesReady: true },
                  'm2-s5-motion-check',
                );
              }}
              className="btn-game btn-game-primary min-h-[46px] px-5 py-2.5 text-sm disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <span>Перейти к финальной проверке</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STAGE 9: FINAL CHECK (NEUTRAL ARENA FULL MOVES + 4-MOTION SUMMARY TABLE ONLY HERE) */}
      {currentStage === 'final-check' && (
        <div className="space-y-5">
          <div className="p-4 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/35 space-y-1">
            <h2 className="font-display font-extrabold text-xl text-[#263D45]">
              Твой герой ожил! Проверь, как он управляется
            </h2>
            <p className="text-xs sm:text-sm text-[#4C656C]">
              Побегай (← / →), попрыгай (Пробел или ↑) и посмотри приземление. Когда убедишься, что все 4 движения работают идеально — переходи к созданию своего уровня!
            </p>
          </div>

          <PlayPreviewStage
            key="neutral-final-check"
            project={neutralFinalCheckProject}
            activeLevelIndex={0}
            previewTarget="level"
            autoStartLevel
            neutralTestMode
            disableJump={false}
            allowDebugToggles={false}
            defaultShowSafeZones={false}
            onPlayTested={() => onStepSignal({ posesConfirmed: true }, 'm2-s5-motion-check')}
          />

          <CharacterScaleControl
            scale={cfg.character.scale ?? 1}
            onChangeScale={handleChangeCharacterScale}
          />

          {/* 4-Motion Summary Table (ONLY shown on Stage 9!) */}
          <div className="p-4 sm:p-5 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-display font-extrabold text-base text-[#263D45]">
                Итоговая таблица движений
              </div>
              <span className="text-xs font-extrabold text-[#168E86] tabular-nums">
                Готово {fourMotions.readyCount} из 4
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {MOTION_ORDER.map((m) => {
                const status = fourMotions.motions[m];
                const frameRefs = getMotionFramesFromCharacter(cfg.character, m);
                const meta = getMotionVideoMeta(cfg.character, m);
                const fps = meta?.fps || MOTION_DEFINITIONS[m].defaultFps;
                const targetStage: Lesson2CharacterStage =
                  m === 'idle'
                    ? 'idle'
                    : m === 'run'
                      ? 'run-prompt'
                      : m === 'jump'
                        ? 'jump-pose'
                        : 'fall';

                return (
                  <div
                    key={m}
                    className="p-3 rounded-2xl bg-white border border-[#DFE9E7] space-y-2.5 flex flex-col justify-between"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-extrabold text-[#263D45]">
                          {MOTION_DEFINITIONS[m].fullTitle}
                        </div>
                        <div className="text-[11px] font-bold text-[#168E86]">
                          {status.ready
                            ? `${status.frameCount} кадр(ов) · Готово`
                            : 'Не готово'}
                        </div>
                      </div>
                      <CheckCircle2 className="w-4 h-4 text-[#20B5A7] shrink-0" />
                    </div>

                    <div
                      className={`h-24 rounded-xl border border-[#EDF3F2] flex items-center justify-center p-1 overflow-hidden ${bgPreviewClass('checker')}`}
                    >
                      {frameRefs.length > 0 ? (
                        <NormalizedSpritePreview
                          projectId={project.projectId}
                          frameRefs={frameRefs}
                          frameMetas={frameRefs.map((_, fIdx) =>
                            getResolvedFrameNormalizationMeta(cfg.character.spriteSettings, m, fIdx),
                          )}
                          animState={m}
                          virtualSize={cfg.character.spriteSettings?.virtualSize}
                          characterScale={cfg.character.scale || 1}
                          bgMode="checker"
                          showGroundLine={false}
                          playing={frameRefs.length > 1}
                          fps={fps}
                          width={140}
                          height={88}
                          className="h-full w-auto object-contain rounded-lg"
                        />
                      ) : (
                        <span className="text-[10px] text-[#667D82]">Нет кадров</span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          setEditingFromFinalCheck(true);
                          setLesson2CharacterStage(targetStage, 'm2-s2-video-prompt');
                        }}
                        className="min-h-[34px] flex-1 px-3 py-1 rounded-xl bg-[#F4F8F7] hover:bg-[#EAF8F6] border border-[#DFE9E7] text-xs font-bold text-[#263D45] cursor-pointer"
                      >
                        Изменить
                      </button>
                      <button
                        type="button"
                        disabled={frameRefs.length === 0}
                        data-testid={`final-check-download-${m}-btn`}
                        onClick={() => {
                          soundFx.playClick();
                          void downloadCharacterMotionFrames(
                            project.projectId,
                            frameRefs,
                            `${sanitizeDownloadBaseName(cfg.character.name)}_${m}`,
                          );
                        }}
                        className="min-h-[34px] px-3 py-1 rounded-xl bg-white hover:bg-[#EAF8F6] border border-[#DFE9E7] hover:border-[#20B5A7] text-xs font-bold text-[#168E86] inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                        title={`Скачать ${MOTION_DEFINITIONS[m].fullTitle}`}
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Скачать</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <MarkContextQuestionCard
            targetQuestionId="controls"
            answers={markAnswers}
            onSelectAnswer={(qId, optId) => setMarkAnswers((prev) => ({ ...prev, [qId]: optId }))}
          />

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#EDF3F2]">
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setLesson2CharacterStage('fall', 'm2-s2-video-prompt');
              }}
              className="btn-game btn-game-ghost min-h-[44px] px-4 py-2 text-sm"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Назад к позе падения</span>
            </button>

            <button
              type="button"
              disabled={!fourMotions.allReady}
              onClick={() => {
                soundFx.playReward();
                onUpdateProject((prev) => {
                  const prevM = prev.missions['mission-02'] ?? {
                    missionId: 'mission-02',
                    status: 'in_progress' as const,
                    steps: {},
                  };
                  const now = new Date().toISOString();
                  const markDone = (stepId: string, extra?: Record<string, unknown>) => ({
                    ...(prevM.steps[stepId] ?? {
                      stepId,
                      completedChecklist: [],
                    }),
                    stepId,
                    status:
                      prevM.steps[stepId]?.status === 'approved'
                        ? ('approved' as const)
                        : ('self_checked' as const),
                    interactionData: {
                      ...(prevM.steps[stepId]?.interactionData ?? {}),
                      ...(extra ?? {}),
                    },
                    updatedAt: now,
                  });

                  const heroReward = awardLesson2CoinsWithCap(
                    prev.coins,
                    STAGE_REWARDS.m2HeroMotions.amount,
                    STAGE_REWARDS.m2HeroMotions.reason,
                    STAGE_REWARDS.m2HeroMotions.id,
                    'm2-s5-motion-check',
                  );

                  return {
                    ...prev,
                    activeStepId: 'm2-s6-game-setup',
                    coins: heroReward.wallet,
                    runnerGame: {
                      ...prev.runnerGame,
                      character: {
                        ...prev.runnerGame.character,
                        lesson2Stage: 'completed',
                      },
                    },
                    missions: {
                      ...prev.missions,
                      'mission-02': {
                        ...prevM,
                        steps: {
                          ...prevM.steps,
                          'm2-s2-video-prompt': markDone('m2-s2-video-prompt', {
                            promptCopied: true,
                            videoPromptReviewed: true,
                          }),
                          'm2-s3-video-trim': markDone('m2-s3-video-trim', {
                            framesExtracted: true,
                          }),
                          'm2-s4-frames': markDone('m2-s4-frames', {
                            framesReady: true,
                            deletedFrameSlotsCount: 0,
                          }),
                          'm2-s5-motion-check': markDone('m2-s5-motion-check', {
                            posesConfirmed: true,
                          }),
                          'm2-s6-game-setup': prevM.steps['m2-s6-game-setup'] ?? {
                            stepId: 'm2-s6-game-setup',
                            status: 'in_progress',
                            completedChecklist: [],
                            updatedAt: now,
                          },
                        },
                      },
                    },
                  };
                });
              }}
              className="btn-game btn-game-primary min-h-[48px] px-6 py-3 text-sm sm:text-base"
            >
              <span>Перейти к настройке игры (+5 ReCoins)</span>
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {/* Non-Destructive Brush Mask Editor for Video Frames (Run / Jump) */}
      {editorSlotIdx !== null &&
        session.slots[editorSlotIdx]?.frame &&
        (() => {
          const slot = session.slots[editorSlotIdx];
          const frame = slot.frame!;
          const total = frame.width * frame.height;
          const autoMask =
            slot.autoMask && slot.autoMask.length === total
              ? slot.autoMask
              : session.normResult?.frames[editorSlotIdx]?.autoMask ||
                segmentCharacterSilhouetteMask(frame.rgba, frame.width, frame.height).mask;
          return (
            <FrameMaskEditorModal
              open
              title={`Кадр ${editorSlotIdx + 1} · ${MOTION_DEFINITIONS[stageMotion].shortTitle}`}
              originalFrame={frame}
              autoMask={autoMask}
              initialEffectiveMask={slot.effectiveMask || autoMask}
              initialManualTouched={slot.manualTouched}
              initialHasManualEdits={slot.hasManualEdits}
              reviewReasons={slot.reviewReasons}
              canPropagate={activeStageFrames.length > 1}
              initialBgMode={cardsBgMode}
              showGroundLineDefault={showGroundLine}
              onClose={() => setEditorSlotIdx(null)}
              onSave={(payload) => void handleSaveEditedFrameSlot(editorSlotIdx, payload)}
            />
          );
        })()}

      {/* Non-Destructive Brush Mask Editor for Static Poses (Idle / Fall) */}
      {staticEditorTarget && (
        <FrameMaskEditorModal
          open
          title={
            staticEditorTarget.poseTarget === 'idle'
              ? 'Боковая поза (Idle) · Подправить фон'
              : 'Поза падения (Fall) · Подправить фон'
          }
          originalFrame={staticEditorTarget.originalFrame}
          autoMask={staticEditorTarget.autoMask}
          initialEffectiveMask={staticEditorTarget.effectiveMask}
          initialManualTouched={staticEditorTarget.manualTouched}
          initialHasManualEdits={staticEditorTarget.hasManualEdits}
          reviewReasons={staticEditorTarget.reviewReasons}
          canPropagate={false}
          initialBgMode={staticBgMode}
          onClose={() => setStaticEditorTarget(null)}
          onSave={async (payload) => {
            const target = staticEditorTarget;
            await persistStaticPoseWithMasks(
              target.poseTarget,
              {
                originalFrame: target.originalFrame,
                autoMask: target.autoMask,
                effectiveMask: payload.effectiveMask,
                manualTouched: payload.manualTouched,
                hasManualEdits: payload.hasManualEdits,
                status: payload.status,
                reviewReasons: payload.status === 'manual' ? [] : target.reviewReasons,
              },
              target.poseTarget,
            );
            setStaticEditorTarget(null);
            soundFx.playSuccess();
          }}
        />
      )}

      {/* Replace Frame Slot Drawer */}
      {replaceSlotIdx !== null && (
        <div
          className="fixed inset-0 z-50 bg-[#142228]/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setReplaceSlotIdx(null)}
        >
          <div
            className="bg-white rounded-3xl border border-[#DFE9E7] max-w-2xl w-full p-5 space-y-4 shadow-xl max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="font-display font-extrabold text-base text-[#263D45]">
                Заменить кадр {replaceSlotIdx + 1}
              </div>
              <button
                type="button"
                onClick={() => setReplaceSlotIdx(null)}
                className="p-1.5 rounded-xl hover:bg-[#F4F8F7] text-[#667D82] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <input
              ref={frameUploadInputRef}
              type="file"
              accept="image/png,image/webp,image/jpeg"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                const targetIdx = replaceSlotIdx;
                e.target.value = '';
                if (f && targetIdx !== null) {
                  void handleReplaceFromPngFile(targetIdx, f);
                }
              }}
            />

            <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7]">
              <span className="text-xs text-[#4C656C]">
                Выбери запасной кадр из видео ниже или загрузи свой PNG:
              </span>
              <button
                type="button"
                onClick={() => frameUploadInputRef.current?.click()}
                className="min-h-[34px] px-3 py-1 rounded-xl bg-white border border-[#DFE9E7] text-xs font-bold text-[#168E86] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>Загрузить PNG</span>
              </button>
            </div>

            {session.candidatePool.length > 0 ? (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                {getCandidatePoolAlternatives(session.candidatePool, session.slots).map(
                  ({ candidateIndex, frame, timeSec, isCurrentlyUsed }) => {
                    const thumb = session.candidateThumbUrls[candidateIndex];
                    return (
                      <button
                        key={`cand-${candidateIndex}`}
                        type="button"
                        onClick={() => void handleReplaceFromCandidate(replaceSlotIdx, frame)}
                        className={`p-2 rounded-xl border text-center space-y-1 cursor-pointer transition-colors ${
                          isCurrentlyUsed
                            ? 'bg-[#F8FBFA] border-[#DFE9E7] opacity-75 hover:border-[#20B5A7]'
                            : 'bg-white border-[#CBE0DC] hover:border-[#20B5A7]'
                        }`}
                      >
                        <div className="h-20 rounded-lg bg-[#F4F8F7] flex items-center justify-center overflow-hidden">
                          {thumb ? (
                            <img
                              src={thumb}
                              alt={`Запасной кадр ${candidateIndex + 1}`}
                              className="max-h-16 w-auto object-contain"
                            />
                          ) : (
                            <RotateCcw className="w-4 h-4 text-[#667D82]" />
                          )}
                        </div>
                        <div className="text-[10px] font-bold text-[#263D45]">
                          {formatSec(timeSec)} {isCurrentlyUsed ? '· в слоте' : ''}
                        </div>
                      </button>
                    );
                  },
                )}
              </div>
            ) : (
              <p className="text-xs text-[#667D82]">
                Запасные кадры из видео появятся после обрезки, либо нажми «Загрузить PNG» выше.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Non-Destructive Per-Frame Position & Scale Alignment Modal with Translucent Onion-Skin */}
      {alignModalTarget && (
        <Lesson2FrameAlignmentModal
          isOpen
          projectId={project.projectId}
          motion={alignModalTarget.motion}
          motionLabel={MOTION_DEFINITIONS[alignModalTarget.motion].fullTitle}
          frames={alignModalTarget.frames}
          initialFrameIndex={alignModalTarget.initialFrameIndex}
          idleRef={cfg.character.idleFrames?.[0] || cfg.character.poses.idle}
          idleMeta={getResolvedFrameNormalizationMeta(cfg.character.spriteSettings, 'idle', 0)}
          jumpRefs={getMotionFramesFromCharacter(cfg.character, 'jump')}
          jumpMetas={cfg.character.spriteSettings?.perStateFrameMeta?.jump}
          lesson1HeroRef={l1HeroRef}
          virtualSize={
            cfg.character.spriteSettings?.virtualSize || DEFAULT_VIRTUAL_SPRITE_SIZE
          }
          initialBgMode={
            alignModalTarget.motion === 'idle' || alignModalTarget.motion === 'fall'
              ? staticBgMode
              : cardsBgMode
          }
          onCancel={() => setAlignModalTarget(null)}
          onSaveAll={(updatedByFrameIndex) => {
            const targetMotion = alignModalTarget.motion;
            onUpdateProject((prev) => {
              let nextSpriteSettings = prev.runnerGame.character.spriteSettings;
              for (const [idxStr, meta] of Object.entries(updatedByFrameIndex)) {
                nextSpriteSettings = upsertStateFrameNormalizationMeta(
                  nextSpriteSettings,
                  targetMotion,
                  Number(idxStr),
                  meta,
                  prev.runnerGame.character.runVideoMeta?.fps,
                );
              }
              return {
                ...prev,
                runnerGame: {
                  ...prev.runnerGame,
                  character: {
                    ...prev.runnerGame.character,
                    spriteSettings: nextSpriteSettings,
                  },
                },
                buildEvents: appendBuildEvent(
                  prev.buildEvents,
                  `Подогнано положение кадров (${MOTION_DEFINITIONS[targetMotion].shortTitle})`,
                  'Обновлены позиция и масштаб кадров без обрезки исходных PNG.',
                ),
              };
            });
            soundFx.playSuccess();
            setAlignModalTarget(null);
          }}
        />
      )}
    </div>
  );
}
