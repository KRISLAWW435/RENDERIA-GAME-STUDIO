import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Eraser,
  ExternalLink,
  Film,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  NEUTRAL_HERO_PRESETS,
  preloadStarterRasterAssets,
  resolvePresetAssetDataUrl,
  resolvePresetAssetDataUrlAsync,
} from '../../../assets/starterLibrary';
import { getAssetBlob, saveAssetBlob } from '../../../storage/indexeddb';
import { syncSingleProjectAssetToLibrary } from '../../../storage/profileAssetLibrary';
import {
  restoreOriginalAssetFile,
  saveOriginalAssetBackup,
  upsertAssetRecord,
} from '../../../storage/assetOriginalBackup';
import {
  appendBuildEvent,
  unlockAchievementOnce,
} from '../../../storage/projectFactory';
import type {
  CharacterPoseSlotKey,
  CharacterStateKey,
  PoseKey,
  Project,
  SpriteNormalizationMeta,
} from '../../../types/project';
import {
  CHARACTER_STATE_LABELS,
  SPRITE_SETTINGS_LIMITS,
  analyzeUploadedCharacterSpriteFile,
  clampCharacterSpriteSettings,
  poseSlotToStateKey,
  type SpriteUploadAnalysisResult,
} from '../../../utils/characterSprites';
import { soundFx } from '../../../utils/soundFx';
import { AssetBlobImage } from '../../common/SpriteImage';
import {
  CharacterScaleControl,
  clampCharacterScale,
} from '../../common/CharacterScaleControl';
import { SpriteNormalizationPreviewModal } from '../../common/SpriteNormalizationPreviewModal';
import {
  UnifiedAssetTransformEditor,
  type HeroEditorPoseId,
  type HeroPreviewPoseOption,
  type UnifiedAssetTransformValue,
} from '../../common/UnifiedAssetTransformEditor';
import { WhiteBgRemoverModal } from '../../common/WhiteBgRemoverModal';
import { VideoRunAnimationPanel } from '../../mission-runner/steps/VideoRunAnimationPanel';

export const POSE_SLOTS: Array<{ key: PoseKey; label: string; shortLabel: string }> = [
  { key: 'idle', label: 'Idle (спокойная)', shortLabel: 'Idle' },
  { key: 'runA', label: 'Run A (шаг 1)', shortLabel: 'Run A' },
  { key: 'runB', label: 'Run B (шаг 2)', shortLabel: 'Run B' },
  { key: 'jump', label: 'Jump (прыжок)', shortLabel: 'Jump' },
  { key: 'fall', label: 'Fall (бонус)', shortLabel: 'Fall' },
];

export const LESSON3_COMBAT_POSE_SLOTS: Array<{
  key: 'attack' | 'hit' | 'death';
  label: string;
  shortLabel: string;
  hint: string;
}> = [
  { key: 'attack', label: 'Attack (атака)', shortLabel: 'Attack', hint: 'Удар или выстрел' },
  { key: 'hit', label: 'Hit (получение урона)', shortLabel: 'Hit', hint: 'Краткая реакция' },
  { key: 'death', label: 'Death (поражение)', shortLabel: 'Death', hint: 'Когда кончились жизни' },
];

const PREVIEW_STATES: CharacterStateKey[] = [
  'idle',
  'run',
  'jump',
  'fall',
  'attack',
  'hit',
  'death',
];

interface CharacterPoseEditorPanelProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onOpenSpriteCutter: () => void;
  onPosesConfirmed?: () => void;
  posesConfirmed?: boolean;
  rasterUrls?: Record<string, string>;
  compact?: boolean;
}

export function CharacterPoseEditorPanel({
  project,
  onUpdateProject,
  onOpenSpriteCutter,
  onPosesConfirmed,
  posesConfirmed = false,
  rasterUrls: externalRasterUrls,
  compact = false,
}: CharacterPoseEditorPanelProps) {
  const cfg = project.runnerGame;
  const poseUploadRef = useRef<HTMLInputElement>(null);
  const [uploadPoseTarget, setUploadPoseTarget] = useState<CharacterPoseSlotKey>('idle');
  const [runPreviewTick, setRunPreviewTick] = useState(0);
  const [previewState, setPreviewState] = useState<CharacterStateKey>('run');
  const [alphaWarning, setAlphaWarning] = useState<string | null>(null);
  const [rejectedPoseFile, setRejectedPoseFile] = useState<File | null>(null);
  const [whiteBgOpen, setWhiteBgOpen] = useState(false);
  const [pendingPreview, setPendingPreview] = useState<{
    file: File;
    targetSlot: CharacterPoseSlotKey;
    analysis: SpriteUploadAnalysisResult;
  } | null>(null);
  const [videoRunOpen, setVideoRunOpen] = useState(false);
  const [advancedSlotsOpen, setAdvancedSlotsOpen] = useState(() => project.experienceMode === 'pro' || !compact);
  const [animSettingsOpen, setAnimSettingsOpen] = useState(false);
  const [localRasterUrls, setLocalRasterUrls] = useState<Record<string, string>>({});
  const [resolvedBlobUrls, setResolvedBlobUrls] = useState<Record<string, string>>({});
  const [revertingOriginal, setRevertingOriginal] = useState(false);
  const rawPoseFileRef = useRef<Partial<Record<CharacterPoseSlotKey, File | null>>>({});

  const rasterUrls = externalRasterUrls ?? localRasterUrls;
  const spriteSettings = clampCharacterSpriteSettings(
    cfg.character.spriteSettings,
    cfg.character.runVideoMeta?.fps,
  );
  const multiRunFrames = cfg.character.runFrames && cfg.character.runFrames.length >= 2
    ? cfg.character.runFrames
    : null;
  const runFps = spriteSettings.animFps || cfg.character.runVideoMeta?.fps || 10;

  useEffect(() => {
    const count = multiRunFrames ? multiRunFrames.length : 2;
    const ms = Math.max(45, Math.round(1000 / Math.max(4, runFps)));
    const id = window.setInterval(() => setRunPreviewTick((t) => (t + 1) % count), ms);
    return () => window.clearInterval(id);
  }, [multiRunFrames, runFps]);

  useEffect(() => {
    if (externalRasterUrls) return;
    let active = true;
    const refs = NEUTRAL_HERO_PRESETS.flatMap((h) => Object.values(h.poses));
    preloadStarterRasterAssets(refs)
      .then(async () => {
        const pairs = await Promise.all(
          Array.from(new Set(refs)).map(
            async (r) => [r, await resolvePresetAssetDataUrlAsync(r)] as const,
          ),
        );
        if (!active) return;
        const map: Record<string, string> = {};
        for (const [k, v] of pairs) {
          if (v) map[k] = v;
        }
        setLocalRasterUrls(map);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [externalRasterUrls]);

  const firstSolidPlatformRef =
    project.runnerGame.levels[0]?.tilemap?.cells.find((c) => c.kind === 'solid')?.ref || '';
  const platformSurfaceRef =
    project.runnerGame.levels[0]?.groundRef || firstSolidPlatformRef || 'preset:tile:forest-ground';

  useEffect(() => {
    let active = true;
    const objectUrls: string[] = [];
    const candidateRefs = Array.from(
      new Set(
        [
          cfg.character.poses.idle,
          cfg.character.runFrames?.[0] || cfg.character.poses.runA,
          cfg.character.poses.jump,
          cfg.character.poses.fall,
          cfg.character.poses.attack || cfg.character.attackFrames?.[0],
          platformSurfaceRef,
        ].filter((r): r is string => Boolean(r)),
      ),
    );

    async function loadRefs() {
      const next: Record<string, string> = {};
      await Promise.all(
        candidateRefs.map(async (ref) => {
          if (ref.startsWith('blob:')) {
            const rec = await getAssetBlob(project.projectId, ref.slice(5));
            if (rec?.blob) {
              const url = URL.createObjectURL(rec.blob);
              objectUrls.push(url);
              next[ref] = url;
            }
          } else if (ref.startsWith('preset:')) {
            const url =
              rasterUrls[ref] ||
              (await resolvePresetAssetDataUrlAsync(ref)) ||
              resolvePresetAssetDataUrl(ref);
            if (url) next[ref] = url;
          } else {
            next[ref] = ref;
          }
        }),
      );
      if (!active) {
        objectUrls.forEach((u) => URL.revokeObjectURL(u));
        return;
      }
      setResolvedBlobUrls(next);
    }

    void loadRefs();
    return () => {
      active = false;
      objectUrls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [
    project.projectId,
    project.assets.length,
    cfg.character.poses.idle,
    cfg.character.poses.runA,
    cfg.character.poses.jump,
    cfg.character.poses.fall,
    cfg.character.poses.attack,
    cfg.character.runFrames,
    cfg.character.attackFrames,
    platformSurfaceRef,
    rasterUrls,
  ]);

  const resolveThumb = (ref: string): string | undefined => {
    if (!ref) return undefined;
    return (
      resolvedBlobUrls[ref] ||
      rasterUrls[ref] ||
      (ref.startsWith('preset:') ? resolvePresetAssetDataUrl(ref) : undefined) ||
      undefined
    );
  };

  const hasCustomPose = Object.values(cfg.character.poses).some(
    (v) => typeof v === 'string' && v.startsWith('blob:'),
  );

  const getSlotLabel = (slot: CharacterPoseSlotKey): string => {
    const base = POSE_SLOTS.find((s) => s.key === slot);
    if (base) return base.label;
    const extra = LESSON3_COMBAT_POSE_SLOTS.find((s) => s.key === slot);
    return extra ? extra.label : slot;
  };

  const updateSpriteSettings = (patch: Partial<typeof spriteSettings>) => {
    onUpdateProject((prev) => {
      const prevSettings = clampCharacterSpriteSettings(
        prev.runnerGame.character.spriteSettings,
        prev.runnerGame.character.runVideoMeta?.fps,
      );
      const nextSettings = clampCharacterSpriteSettings(
        { ...prevSettings, ...patch },
        patch.animFps ?? prev.runnerGame.character.runVideoMeta?.fps,
      );
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          character: {
            ...prev.runnerGame.character,
            spriteSettings: nextSettings,
            ...(patch.animFps && prev.runnerGame.character.runVideoMeta
              ? {
                  runVideoMeta: {
                    ...prev.runnerGame.character.runVideoMeta,
                    fps: nextSettings.animFps,
                  },
                }
              : {}),
          },
        },
      };
    });
  };

  const saveValidatedPoseFile = async (
    file: File,
    targetPose: CharacterPoseSlotKey,
    technicalCheck?: SpriteUploadAnalysisResult['technicalCheck'],
    normalizationMeta?: SpriteNormalizationMeta,
  ) => {
    const assetId = `pose-${targetPose}-${Date.now()}`;
    const rawOriginalFile = rawPoseFileRef.current[targetPose] || file;
    rawPoseFileRef.current[targetPose] = null;
    await saveAssetBlob(project.projectId, assetId, file, file.name);
    const isAttackPose = targetPose === 'attack';
    void syncSingleProjectAssetToLibrary({
      project,
      assetId,
      category: isAttackPose ? 'attacks' : 'characters',
      title: `Поза ${targetPose}: ${file.name.replace(/\.[^.]+$/, '')}`,
      tags: isAttackPose ? ['атака', targetPose] : ['герой', 'поза', 'анимация', targetPose],
      purpose: 'character',
      materialRole: isAttackPose ? 'attack' : 'character',
      blob: file,
      fileName: file.name,
      width: normalizationMeta?.naturalWidth ?? technicalCheck?.width,
      height: normalizationMeta?.naturalHeight ?? technicalCheck?.height,
      hasAlpha: technicalCheck?.hasAlpha,
      source: 'user-upload',
    }).catch(() => {});
    const { originalAssetId, backupRecord } = await saveOriginalAssetBackup({
      projectId: project.projectId,
      targetAssetId: assetId,
      originalFile: rawOriginalFile,
      label: `Поза ${targetPose}`,
    });
    const ref = `blob:${assetId}`;
    const now = new Date().toISOString();
    const stateKey = poseSlotToStateKey(targetPose);

    onUpdateProject((prev) => {
      const prevSettings = clampCharacterSpriteSettings(
        prev.runnerGame.character.spriteSettings,
        prev.runnerGame.character.runVideoMeta?.fps,
      );
      const nextSettings = normalizationMeta
        ? clampCharacterSpriteSettings({
            ...prevSettings,
            perStateMeta: {
              ...(prevSettings.perStateMeta || {}),
              [stateKey]: normalizationMeta,
            },
          })
        : prevSettings;

      const extraArrayPatch =
        targetPose === 'attack'
          ? { attackFrames: [ref] }
          : targetPose === 'hit'
            ? { hitFrames: [ref] }
            : targetPose === 'death'
              ? { deathFrames: [ref] }
              : {};

      const nextAssets = upsertAssetRecord(
        [
          {
            assetId,
            fileName: file.name,
            mimeType: file.type || 'image/png',
            size: file.size,
            width: normalizationMeta?.naturalWidth ?? technicalCheck?.width,
            height: normalizationMeta?.naturalHeight ?? technicalCheck?.height,
            hasAlpha: technicalCheck?.hasAlpha,
            alphaRatio: technicalCheck?.alphaRatio,
            poseSlot: targetPose,
            purpose: 'character',
            originalAssetId,
            label: `Поза ${targetPose}: ${file.name}`,
            createdAt: now,
          },
          ...prev.assets,
        ],
        backupRecord,
      );

      return {
        ...prev,
        assets: nextAssets,
        runnerGame: {
          ...prev.runnerGame,
          character: {
            ...prev.runnerGame.character,
            singlePoseMode: false,
            spriteSettings: nextSettings,
            ...extraArrayPatch,
            poses: {
              ...prev.runnerGame.character.poses,
              [targetPose]: ref,
            },
            poseWorkflow: {
              ...(prev.runnerGame.character.poseWorkflow || {}),
              [targetPose]: {
                status: 'verified',
                technicalCheck,
                updatedAt: now,
                source: 'upload',
              },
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
          `Обновлена поза ${targetPose}`,
          `Загружен файл «${file.name}» для слота ${targetPose}.`,
        ),
      };
    });
    setPreviewState(stateKey);
    onPosesConfirmed?.();
    soundFx.playSuccess();
  };

  const handleSinglePoseUpload = async (file: File) => {
    const existingBounds = Object.entries(cfg.character.poseWorkflow || {})
      .filter(([slot, meta]) => slot !== uploadPoseTarget && Boolean(meta?.technicalCheck?.bounds))
      .map(([, meta]) => meta!.technicalCheck!.bounds!);

    const analysis = await analyzeUploadedCharacterSpriteFile(file, {
      virtualSize: spriteSettings.virtualSize,
      referenceBoundsList: existingBounds,
    });

    if (!analysis.passed) {
      soundFx.playError();
      setRejectedPoseFile(analysis.needsBgRemoval ? file : null);
      const errText =
        analysis.errorMessage ||
        `Файл «${file.name}» не прошёл проверку. Используй PNG с прозрачным фоном без обрезанных краёв.`;
      setAlphaWarning(errText);
      onUpdateProject((prev) => ({
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          character: {
            ...prev.runnerGame.character,
            poseWorkflow: {
              ...(prev.runnerGame.character.poseWorkflow || {}),
              [uploadPoseTarget]: {
                ...(prev.runnerGame.character.poseWorkflow?.[uploadPoseTarget] || {}),
                status: analysis.needsBgRemoval ? 'needs_bg_removal' : 'error',
                technicalCheck: analysis.technicalCheck,
                errorMessage: errText,
                updatedAt: new Date().toISOString(),
              },
            },
          },
        },
      }));
      return;
    }

    setAlphaWarning(null);
    setRejectedPoseFile(null);
    setPendingPreview({
      file,
      targetSlot: uploadPoseTarget,
      analysis,
    });
  };

  const handleApplyIdleToAllPoses = () => {
    const idleRef = cfg.character.poses.idle;
    if (!idleRef) return;
    const now = new Date().toISOString();
    soundFx.playSuccess();
    onUpdateProject((prev) => ({
      ...prev,
      runnerGame: {
        ...prev.runnerGame,
        character: {
          ...prev.runnerGame.character,
          singlePoseMode: true,
          runFrames: undefined,
          runVideoMeta: undefined,
          poses: {
            ...prev.runnerGame.character.poses,
            idle: idleRef,
            runA: idleRef,
            runB: idleRef,
            jump: idleRef,
            fall: idleRef,
          },
          poseWorkflow: {
            ...(prev.runnerGame.character.poseWorkflow || {}),
            idle: { status: 'verified', identityConfirmed: true, source: 'single-pose', updatedAt: now },
            runA: { status: 'verified', identityConfirmed: true, source: 'single-pose', updatedAt: now },
            runB: { status: 'verified', identityConfirmed: true, source: 'single-pose', updatedAt: now },
            jump: { status: 'verified', identityConfirmed: true, source: 'single-pose', updatedAt: now },
            fall: { status: 'verified', identityConfirmed: true, source: 'single-pose', updatedAt: now },
          },
        },
      },
      achievements: unlockAchievementOnce(prev.achievements, 'hero-alive', 'mission-02'),
      buildEvents: appendBuildEvent(
        prev.buildEvents,
        'Единая поза героя для движения',
        'Базовый спрайт героя подключён ко всем слотам движения — движок добавит плавный прыжок и наклон.',
      ),
    }));
    onPosesConfirmed?.();
  };

  const renderPoseImage = (ref: string | undefined, alt: string, className: string) => {
    if (!ref) return <span className="text-[10px] text-[#667D82] self-center">—</span>;
    if (ref.startsWith('blob:')) {
      return (
        <AssetBlobImage
          projectId={project.projectId}
          assetId={ref.slice(5)}
          alt={alt}
          className={className}
        />
      );
    }
    const src = resolveThumb(ref);
    return src ? (
      <img src={src} alt={alt} className={className} />
    ) : (
      <span className="text-[10px] text-[#667D82] self-center">—</span>
    );
  };

  const activeRunRef = multiRunFrames
    ? multiRunFrames[runPreviewTick % multiRunFrames.length]
    : runPreviewTick % 2 === 0
      ? cfg.character.poses.runA || cfg.character.poses.idle
      : cfg.character.poses.runB || cfg.character.poses.idle;

  const activeStatePreviewRef = (() => {
    switch (previewState) {
      case 'idle':
        return cfg.character.idleFrames?.[0] || cfg.character.poses.idle;
      case 'run':
        return activeRunRef;
      case 'jump':
        return cfg.character.jumpFrames?.[0] || cfg.character.poses.jump || cfg.character.poses.idle;
      case 'fall':
        return cfg.character.fallFrames?.[0] || cfg.character.poses.fall || cfg.character.poses.jump || cfg.character.poses.idle;
      case 'attack':
        return cfg.character.attackFrames?.[0] || cfg.character.poses.attack || cfg.character.poses.runA || cfg.character.poses.idle;
      case 'hit':
        return cfg.character.hitFrames?.[0] || cfg.character.poses.hit || cfg.character.poses.hurt || cfg.character.poses.fall || cfg.character.poses.idle;
      case 'death':
        return cfg.character.deathFrames?.[0] || cfg.character.poses.death || cfg.character.poses.hit || cfg.character.poses.fall || cfg.character.poses.idle;
    }
  })();

  return (
    <div className="space-y-4">
      {/* 1. Kid-friendly run & state machine live preview */}
      <div className="p-4 rounded-2xl bg-[#F4F8F7] border border-[#DFE9E7] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-display font-extrabold text-sm text-[#263D45]">
              Текущий герой: {cfg.character.name}
            </div>
            <p className="text-xs text-[#667D82] mt-0.5">
              {multiRunFrames
                ? `Плавный бег из ${multiRunFrames.length} кадров (${runFps} FPS) · Единый контейнер ${spriteSettings.virtualSize}×${spriteSettings.virtualSize}.`
                : `Все состояния героя выровнены по единой точке опоры на земле (${runFps} FPS).`}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setVideoRunOpen((v) => !v);
              }}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#9679DD] hover:bg-[#7D60C5] text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Film className="w-3.5 h-3.5" />
              <span>
                {videoRunOpen ? 'Скрыть мастер видео' : 'Создать анимацию бега из видео'}
              </span>
            </button>
            <button
              type="button"
              onClick={onOpenSpriteCutter}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Scissors className="w-3.5 h-3.5" />
              <span>Нарезать лист 2×2 / PhotoRoom</span>
            </button>
            {onPosesConfirmed && (
              <button
                type="button"
                onClick={() => {
                  soundFx.playSuccess();
                  onPosesConfirmed();
                }}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-xl font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer border ${
                  hasCustomPose || posesConfirmed
                    ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#168E86]'
                    : 'bg-white border-[#20B5A7] hover:bg-[#EAF8F6] text-[#168E86]'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {hasCustomPose || posesConfirmed
                    ? 'Позы подтверждены ✓'
                    : 'Подтвердить текущего героя'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Visual State Preview + Align Poses Strip */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
          <div className="lg:col-span-5 rounded-xl bg-white border border-[#DFE9E7] p-3 space-y-2.5">
            <div className="flex items-center gap-3">
              <div className="w-16 h-16 rounded-xl bg-[#EAF8F6] border-b-2 border-[#20B5A7] flex items-end justify-center p-1 shrink-0">
                {renderPoseImage(
                  activeStatePreviewRef,
                  CHARACTER_STATE_LABELS[previewState].label,
                  'max-h-14 w-auto object-contain',
                )}
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-extrabold text-[#168E86]">
                  Предпросмотр: {CHARACTER_STATE_LABELS[previewState].label}
                </div>
                <div className="text-xs font-bold text-[#263D45]">
                  {previewState === 'run'
                    ? multiRunFrames
                      ? `Кадр ${(runPreviewTick % multiRunFrames.length) + 1} из ${multiRunFrames.length}`
                      : runPreviewTick % 2 === 0
                        ? 'Кадр Run A (Шаг 1)'
                        : 'Кадр Run B (Шаг 2)'
                    : CHARACTER_STATE_LABELS[previewState].hint}
                </div>
                <p className="text-[11px] text-[#667D82] leading-snug mt-0.5">
                  Выбери состояние, чтобы проверить единую линию земли.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-1">
              {PREVIEW_STATES.map((stKey) => (
                <button
                  key={stKey}
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    setPreviewState(stKey);
                  }}
                  className={`px-2 py-1 rounded-lg border text-[10px] font-extrabold cursor-pointer transition-colors ${
                    previewState === stKey
                      ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#4C656C] hover:border-[#20B5A7]'
                  }`}
                >
                  {CHARACTER_STATE_LABELS[stKey].short}
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7 rounded-xl bg-white border border-[#DFE9E7] p-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-bold text-[#263D45]">
              <span>Align Poses (единая линия земли)</span>
              <span className="text-[#667D82]">Покой · Бег · Прыжок · Падение · Атака</span>
            </div>
            <div className="grid grid-cols-6 gap-1.5 items-end">
              {POSE_SLOTS.map((slot) => {
                const ref = cfg.character.poses[slot.key];
                return (
                  <div key={slot.key} className="text-center space-y-1">
                    <div className="h-14 flex items-end justify-center border-b-2 border-[#20B5A7] bg-[#F8FBFA] rounded-t-lg p-1">
                      {renderPoseImage(ref, slot.label, 'max-h-12 w-auto object-contain')}
                    </div>
                    <div className="text-[10px] font-bold text-[#263D45]">{slot.shortLabel}</div>
                  </div>
                );
              })}
              <div className="text-center space-y-1">
                <div className="h-14 flex items-end justify-center border-b-2 border-[#F28C69] bg-[#FFF8F5] rounded-t-lg p-1">
                  {renderPoseImage(
                    cfg.character.poses.attack || cfg.character.attackFrames?.[0],
                    'Атака героя',
                    'max-h-12 w-auto object-contain',
                  )}
                </div>
                <div className="text-[10px] font-bold text-[#B54325]">Attack</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {videoRunOpen && (
        <VideoRunAnimationPanel
          project={project}
          onUpdateProject={onUpdateProject}
          onSaved={() => {
            setVideoRunOpen(false);
            onPosesConfirmed?.();
          }}
          onCancel={() => setVideoRunOpen(false)}
        />
      )}

      {/* 2. Ready Studio Raster Presets */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-extrabold text-[#263D45]">
            Готовые герои студии (прозрачный PNG)
          </span>
          <button
            type="button"
            onClick={handleApplyIdleToAllPoses}
            className="text-[11px] font-bold text-[#6E52B8] hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Быстрый вариант: одна поза для всех движений</span>
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {NEUTRAL_HERO_PRESETS.map((cp) => {
            const selected = cfg.character.presetId === cp.id && !hasCustomPose;
            return (
              <button
                key={cp.id}
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  const now = new Date().toISOString();
                  onUpdateProject((prev) => ({
                    ...prev,
                    runnerGame: {
                      ...prev.runnerGame,
                      character: {
                        ...prev.runnerGame.character,
                        presetId: cp.id,
                        name: cp.name,
                        singlePoseMode: false,
                        runFrames: undefined,
                        runVideoMeta: undefined,
                        poses: { ...cp.poses },
                        poseWorkflow: {
                          idle: { status: 'verified', identityConfirmed: true, source: 'studio-preset', updatedAt: now },
                          runA: { status: 'verified', identityConfirmed: true, source: 'studio-preset', updatedAt: now },
                          runB: { status: 'verified', identityConfirmed: true, source: 'studio-preset', updatedAt: now },
                          jump: { status: 'verified', identityConfirmed: true, source: 'studio-preset', updatedAt: now },
                          fall: { status: 'verified', identityConfirmed: true, source: 'studio-preset', updatedAt: now },
                        },
                      },
                    },
                    achievements: unlockAchievementOnce(
                      prev.achievements,
                      'my-hero',
                      prev.activeMissionId,
                    ),
                    buildEvents: appendBuildEvent(
                      prev.buildEvents,
                      `Выбран герой ${cp.name}`,
                      'Подключён растровый спрайт персонажа с прозрачным фоном.',
                    ),
                  }));
                  onPosesConfirmed?.();
                }}
                className={`p-2.5 rounded-2xl border text-center space-y-1 cursor-pointer transition-colors ${
                  selected
                    ? 'bg-[#EAF8F6] border-[#20B5A7] ring-1 ring-[#20B5A7]/40'
                    : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7]'
                }`}
              >
                <img
                  src={resolveThumb(cp.poses.idle)}
                  alt={cp.name}
                  className="h-14 w-auto mx-auto object-contain"
                />
                <div className="text-[11px] font-bold text-[#263D45] leading-tight">
                  {cp.name}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Hero Scale Slider + Unified Transform & Platform Foot Alignment */}
      <CharacterScaleControl
        scale={cfg.character.scale ?? 1}
        onChangeScale={(nextScale) =>
          onUpdateProject((prev) => ({
            ...prev,
            runnerGame: {
              ...prev.runnerGame,
              character: {
                ...prev.runnerGame.character,
                scale: clampCharacterScale(nextScale),
              },
            },
          }))
        }
      />

      {(() => {
        const heroPoseOptions: HeroPreviewPoseOption[] = [
          { id: 'idle', label: 'Idle', src: resolveThumb(cfg.character.poses.idle) },
          {
            id: 'run',
            label: 'Run',
            src: resolveThumb(cfg.character.runFrames?.[0] || cfg.character.poses.runA || cfg.character.poses.idle),
          },
          {
            id: 'jump',
            label: 'Jump',
            src: resolveThumb(cfg.character.poses.jump || cfg.character.poses.idle),
          },
          {
            id: 'fall',
            label: 'Fall',
            src: resolveThumb(cfg.character.poses.fall || cfg.character.poses.jump || cfg.character.poses.idle),
          },
        ];
        const attackPoseRef = cfg.character.poses.attack || cfg.character.attackFrames?.[0];
        if (attackPoseRef) {
          heroPoseOptions.push({
            id: 'attack',
            label: 'Attack',
            src: resolveThumb(attackPoseRef),
          });
        }
        const activeHeroPoseId: HeroEditorPoseId =
          previewState === 'idle' ||
          previewState === 'run' ||
          previewState === 'jump' ||
          previewState === 'fall' ||
          (previewState === 'attack' && Boolean(attackPoseRef))
            ? previewState
            : 'idle';
        const activePoseRef =
          activeHeroPoseId === 'run'
            ? cfg.character.runFrames?.[0] || cfg.character.poses.runA
            : activeHeroPoseId === 'jump'
              ? cfg.character.poses.jump
              : activeHeroPoseId === 'fall'
                ? cfg.character.poses.fall
                : activeHeroPoseId === 'attack'
                  ? attackPoseRef
                  : cfg.character.poses.idle;
        const activeAssetId = activePoseRef?.startsWith('blob:') ? activePoseRef.slice(5) : '';
        const activeAssetRec = activeAssetId
          ? project.assets.find((a) => a.assetId === activeAssetId)
          : undefined;
        const canRevertPose = Boolean(activeAssetId && activeAssetRec?.originalAssetId);
        const heroTransformValue: UnifiedAssetTransformValue = {
          visualScale: cfg.character.scale ?? 1,
          visualOffsetX: spriteSettings.offsetX ?? 0,
          visualOffsetY: 0,
          baselineOffset: cfg.character.baselineOffset ?? spriteSettings.offsetY ?? 0,
        };

        return (
          <UnifiedAssetTransformEditor
            mode="hero"
            title="Настройка положения стоп и размера героя на платформе"
            imageSrc={resolveThumb(activePoseRef || cfg.character.poses.idle)}
            imageAlt={cfg.character.name || 'Герой'}
            heroPoseOptions={heroPoseOptions}
            activeHeroPoseId={activeHeroPoseId}
            onSelectHeroPose={(poseId) => setPreviewState(poseId)}
            platformSurfaceSrc={resolveThumb(platformSurfaceRef)}
            value={heroTransformValue}
            canRevertOriginal={canRevertPose}
            revertingOriginal={revertingOriginal}
            onChange={(next) => {
              const nextBaseline = Math.round(next.baselineOffset ?? 0);
              const nextOffsetX = Math.round(next.visualOffsetX ?? 0);
              const nextScale = clampCharacterScale(next.visualScale ?? 1);
              onUpdateProject((prev) => {
                const prevSettings = clampCharacterSpriteSettings(
                  prev.runnerGame.character.spriteSettings,
                  prev.runnerGame.character.runVideoMeta?.fps,
                );
                return {
                  ...prev,
                  runnerGame: {
                    ...prev.runnerGame,
                    character: {
                      ...prev.runnerGame.character,
                      scale: nextScale,
                      baselineOffset: nextBaseline,
                      spriteSettings: clampCharacterSpriteSettings({
                        ...prevSettings,
                        offsetX: nextOffsetX,
                        offsetY: nextBaseline,
                      }),
                    },
                  },
                };
              });
            }}
            onRevertOriginal={
              canRevertPose && activeAssetRec?.originalAssetId
                ? async () => {
                    setRevertingOriginal(true);
                    try {
                      const restored = await restoreOriginalAssetFile({
                        projectId: project.projectId,
                        originalAssetId: activeAssetRec.originalAssetId!,
                        fallbackAssetId: activeAssetId,
                      });
                      if (!restored) return;
                      await saveAssetBlob(project.projectId, activeAssetId, restored, restored.name);
                      const check = await analyzeUploadedCharacterSpriteFile(restored, {
                        virtualSize: spriteSettings.virtualSize,
                      });
                      const restoredUrl = URL.createObjectURL(restored);
                      setResolvedBlobUrls((prev) => ({
                        ...prev,
                        [`blob:${activeAssetId}`]: restoredUrl,
                      }));
                      onUpdateProject((prev) => {
                        const prevSettings = clampCharacterSpriteSettings(
                          prev.runnerGame.character.spriteSettings,
                          prev.runnerGame.character.runVideoMeta?.fps,
                        );
                        const nextPerState = { ...(prevSettings.perStateMeta || {}) };
                        delete nextPerState[activeHeroPoseId];
                        return {
                          ...prev,
                          assets: prev.assets.map((a) =>
                            a.assetId === activeAssetId
                              ? {
                                  ...a,
                                  fileName: restored.name,
                                  size: restored.size,
                                  width: check.technicalCheck?.width ?? a.width,
                                  height: check.technicalCheck?.height ?? a.height,
                                }
                              : a,
                          ),
                          runnerGame: {
                            ...prev.runnerGame,
                            character: {
                              ...prev.runnerGame.character,
                              scale: 1,
                              baselineOffset: 0,
                              spriteSettings: clampCharacterSpriteSettings({
                                ...prevSettings,
                                offsetX: 0,
                                offsetY: 0,
                                perStateMeta: nextPerState,
                              }),
                            },
                          },
                        };
                      });
                      soundFx.playSuccess();
                    } finally {
                      setRevertingOriginal(false);
                    }
                  }
                : undefined
            }
          />
        );
      })()}

      {alphaWarning && (
        <div
          data-testid="sprite-upload-error"
          className="p-3 rounded-2xl bg-[#FFF8E6] border border-[#F3C54A] text-[11px] text-[#6E5109] space-y-2"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2 font-semibold leading-relaxed">
              <AlertTriangle className="w-4 h-4 shrink-0 text-[#D98B14] mt-0.5" />
              <span>{alphaWarning}</span>
            </div>
            <button
              type="button"
              aria-label="Закрыть предупреждение"
              onClick={() => {
                setAlphaWarning(null);
                setRejectedPoseFile(null);
              }}
              className="p-0.5 rounded hover:bg-black/5 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {rejectedPoseFile && (
              <button
                type="button"
                onClick={() => setWhiteBgOpen(true)}
                className="px-2.5 py-1 rounded-lg bg-[#9679DD] text-white font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Eraser className="w-3 h-3" />
                <span>Убрать белый фон прямо здесь</span>
              </button>
            )}
            <a
              href="https://www.photoroom.com/tools/background-remover"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-bold text-[#6E52B8] underline"
            >
              <span>Открыть PhotoRoom</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      )}

      {/* 4. Animation & Display Settings (FPS, Attack Duration, Anchor Offset) */}
      <div className="rounded-2xl border border-[#DFE9E7] bg-white overflow-hidden">
        <button
          type="button"
          onClick={() => setAnimSettingsOpen((v) => !v)}
          data-testid="toggle-sprite-settings"
          className="w-full px-4 py-3 bg-[#F8FBFA] flex items-center justify-between gap-2 text-xs font-extrabold text-[#263D45] cursor-pointer"
        >
          <span className="inline-flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#20B5A7]" />
            <span>Настройки анимации и точки опоры ({spriteSettings.animFps} FPS)</span>
          </span>
          <ChevronDown
            className={`w-4 h-4 text-[#667D82] transition-transform ${animSettingsOpen ? 'rotate-180' : ''}`}
          />
        </button>

        {animSettingsOpen && (
          <div className="p-3.5 border-t border-[#EDF3F2] space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1 block">
                <div className="flex justify-between font-bold text-[#263D45] tabular-nums">
                  <span>Скорость анимации (FPS)</span>
                  <span className="text-[#168E86]">{spriteSettings.animFps} кадр/с</span>
                </div>
                <input
                  type="range"
                  min={SPRITE_SETTINGS_LIMITS.minAnimFps}
                  max={SPRITE_SETTINGS_LIMITS.maxAnimFps}
                  step={1}
                  value={spriteSettings.animFps}
                  onChange={(e) => updateSpriteSettings({ animFps: Number(e.target.value) })}
                  className="w-full accent-[#20B5A7]"
                />
              </label>

              <label className="space-y-1 block">
                <div className="flex justify-between font-bold text-[#263D45] tabular-nums">
                  <span>Длительность позы атаки</span>
                  <span className="text-[#B54325]">{spriteSettings.attackDurationSec.toFixed(2)} с</span>
                </div>
                <input
                  type="range"
                  min={SPRITE_SETTINGS_LIMITS.minAttackDurationSec}
                  max={SPRITE_SETTINGS_LIMITS.maxAttackDurationSec}
                  step={0.02}
                  value={spriteSettings.attackDurationSec}
                  onChange={(e) =>
                    updateSpriteSettings({ attackDurationSec: Number(e.target.value) })
                  }
                  className="w-full accent-[#F28C69]"
                />
              </label>

              <label className="space-y-1 block">
                <div className="flex justify-between font-bold text-[#263D45] tabular-nums">
                  <span>Смещение по горизонтали</span>
                  <span className="text-[#168E86]">
                    {spriteSettings.offsetX > 0 ? `+${spriteSettings.offsetX}` : spriteSettings.offsetX} px
                  </span>
                </div>
                <input
                  type="range"
                  min={SPRITE_SETTINGS_LIMITS.minOffset}
                  max={SPRITE_SETTINGS_LIMITS.maxOffset}
                  step={1}
                  value={spriteSettings.offsetX}
                  onChange={(e) => updateSpriteSettings({ offsetX: Number(e.target.value) })}
                  className="w-full accent-[#20B5A7]"
                />
              </label>

              <label className="space-y-1 block">
                <div className="flex justify-between font-bold text-[#263D45] tabular-nums">
                  <span>Смещение от земли (Y)</span>
                  <span className="text-[#168E86]">
                    {spriteSettings.offsetY > 0 ? `+${spriteSettings.offsetY}` : spriteSettings.offsetY} px
                  </span>
                </div>
                <input
                  type="range"
                  min={SPRITE_SETTINGS_LIMITS.minOffset}
                  max={SPRITE_SETTINGS_LIMITS.maxOffset}
                  step={1}
                  value={spriteSettings.offsetY}
                  onChange={(e) => updateSpriteSettings({ offsetY: Number(e.target.value) })}
                  className="w-full accent-[#20B5A7]"
                />
              </label>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-[#667D82]">
                Размер рамки отображения: {spriteSettings.virtualSize}×{spriteSettings.virtualSize}
              </span>
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  updateSpriteSettings({
                    animFps: 10,
                    attackDurationSec: 0.28,
                    offsetX: 0,
                    offsetY: 0,
                  });
                }}
                className="text-[11px] font-bold text-[#168E86] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Сбросить настройки анимации</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 5. Collapsible Individual Slot Upload (Base + Combat/Damage Slots) */}
      <input
        ref={poseUploadRef}
        type="file"
        accept="image/png,image/webp,image/jpeg"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            rawPoseFileRef.current[uploadPoseTarget] = f;
            void handleSinglePoseUpload(f);
          }
          e.target.value = '';
        }}
      />

      <div className="rounded-2xl border border-[#DFE9E7] bg-white overflow-hidden">
        <button
          type="button"
          onClick={() => setAdvancedSlotsOpen((v) => !v)}
          className="w-full px-4 py-3 bg-[#F8FBFA] flex items-center justify-between gap-2 text-xs font-extrabold text-[#263D45] cursor-pointer"
        >
          <span>Загрузить свои PNG по состояниям (базовые + Атака / Урон / Поражение)</span>
          <ChevronDown
            className={`w-4 h-4 text-[#667D82] transition-transform ${advancedSlotsOpen ? 'rotate-180' : ''}`}
          />
        </button>

        {advancedSlotsOpen && (
          <div className="p-3 space-y-3 border-t border-[#EDF3F2]">
            <div className="space-y-1.5">
              <div className="text-[11px] font-extrabold text-[#4C656C]">
                Базовое движение
              </div>
              {POSE_SLOTS.map((slot) => {
                const ref = cfg.character.poses[slot.key];
                const isCustom = Boolean(ref && ref.startsWith('blob:'));
                return (
                  <div
                    key={slot.key}
                    className="px-3 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-7 h-7 rounded-lg bg-white border border-[#DFE9E7] flex items-center justify-center shrink-0">
                        {renderPoseImage(ref, slot.label, 'max-h-6 w-auto object-contain')}
                      </div>
                      <span className="font-bold text-[#263D45]">{slot.label}</span>
                      <span className="text-[11px] text-[#168E86]">
                        {isCustom ? 'Свой PNG' : 'Готовая'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setUploadPoseTarget(slot.key);
                        poseUploadRef.current?.click();
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white border border-[#DFE9E7] hover:border-[#20B5A7] font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Upload className="w-3 h-3" />
                      <span>Заменить</span>
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="space-y-1.5 pt-2 border-t border-[#EDF3F2]">
              <div className="text-[11px] font-extrabold text-[#4C656C]">
                Бой и реакция (опционально)
              </div>
              {LESSON3_COMBAT_POSE_SLOTS.map((slot) => {
                const ref =
                  cfg.character.poses[slot.key] ||
                  (slot.key === 'attack'
                    ? cfg.character.attackFrames?.[0]
                    : slot.key === 'hit'
                      ? cfg.character.hitFrames?.[0] || cfg.character.hurtFrames?.[0]
                      : cfg.character.deathFrames?.[0]) ||
                  '';
                const isCustom = Boolean(ref);
                return (
                  <div
                    key={slot.key}
                    className="px-3 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-7 h-7 rounded-lg bg-white border border-[#DFE9E7] flex items-center justify-center shrink-0">
                        {renderPoseImage(ref, slot.label, 'max-h-6 w-auto object-contain')}
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-[#263D45]">{slot.label}</div>
                        <div className="text-[10px] text-[#667D82]">
                          {isCustom ? 'Подключён отдельный спрайт' : `${slot.hint} · авто-резерв`}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setUploadPoseTarget(slot.key);
                        poseUploadRef.current?.click();
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white border border-[#DFE9E7] hover:border-[#20B5A7] font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Upload className="w-3 h-3" />
                      <span>{isCustom ? 'Заменить' : 'Загрузить'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <SpriteNormalizationPreviewModal
        isOpen={Boolean(pendingPreview)}
        file={pendingPreview?.file ?? null}
        targetSlot={pendingPreview?.targetSlot ?? 'idle'}
        slotLabel={getSlotLabel(pendingPreview?.targetSlot ?? 'idle')}
        analysis={pendingPreview?.analysis ?? null}
        idleReferenceUrl={resolveThumb(cfg.character.poses.idle)}
        virtualSize={spriteSettings.virtualSize}
        onCancel={() => {
          soundFx.playClick();
          setPendingPreview(null);
        }}
        onOpenBgRemover={() => {
          if (!pendingPreview) return;
          setRejectedPoseFile(pendingPreview.file);
          setUploadPoseTarget(pendingPreview.targetSlot);
          setPendingPreview(null);
          setWhiteBgOpen(true);
        }}
        onConfirm={async (adjustedMeta) => {
          if (!pendingPreview) return;
          const { file, targetSlot, analysis } = pendingPreview;
          setPendingPreview(null);
          await saveValidatedPoseFile(file, targetSlot, analysis.technicalCheck, adjustedMeta);
        }}
      />

      <WhiteBgRemoverModal
        isOpen={whiteBgOpen}
        sourceFile={rejectedPoseFile}
        title={`Убрать белый фон для позы «${getSlotLabel(uploadPoseTarget)}»`}
        onClose={() => setWhiteBgOpen(false)}
        onApply={async (cleanedFile) => {
          setWhiteBgOpen(false);
          setAlphaWarning(null);
          setRejectedPoseFile(null);
          const analysis = await analyzeUploadedCharacterSpriteFile(cleanedFile, {
            virtualSize: spriteSettings.virtualSize,
          });
          if (analysis.passed) {
            setPendingPreview({
              file: cleanedFile,
              targetSlot: uploadPoseTarget,
              analysis,
            });
          } else {
            await saveValidatedPoseFile(cleanedFile, uploadPoseTarget, analysis.technicalCheck, analysis.normalizationMeta);
          }
        }}
      />
    </div>
  );
}
