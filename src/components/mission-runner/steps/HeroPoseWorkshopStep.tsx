import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  Eraser,
  ExternalLink,
  Film,
  Gamepad2,
  Pencil,
  RefreshCw,
  Save,
  Scissors,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  NEUTRAL_HERO_PRESETS,
  preloadStarterRasterAssets,
  resolvePresetAssetDataUrl,
  resolvePresetAssetDataUrlAsync,
} from '../../../assets/starterLibrary';
import { saveAssetBlob } from '../../../storage/indexeddb';
import { syncSingleProjectAssetToLibrary } from '../../../storage/profileAssetLibrary';
import {
  downloadCharacterSpriteRef,
  sanitizeDownloadBaseName,
} from '../../../utils/assetDownload';
import {
  appendBuildEvent,
  unlockAchievementOnce,
} from '../../../storage/projectFactory';
import type {
  PoseKey,
  PoseSlotMeta,
  PoseWorkflowStatus,
  Project,
  PromptRecord,
  TechnicalImageCheckBounds,
} from '../../../types/project';
import {
  POSE_GUIDE_META,
  POSE_GUIDE_ORDER,
  buildSinglePoseRussianPrompt,
  computeHeroPromptSignature,
  extractHeroPassport,
  resolveHeroAppearance,
} from '../../../utils/heroPromptBuilder';
import { isJpegImageFile, runTechnicalImageCheck } from '../../../utils/imageTechnicalCheck';
import { soundFx } from '../../../utils/soundFx';
import { POSE_EXAMPLE_IMAGES } from '../../../utils/spriteAssets';
import { evaluateCharacterPosesReadiness } from '../../../utils/stepGating';
import { AssetBackgroundHelp } from '../../common/AssetBackgroundHelp';
import { AssetBlobImage } from '../../common/SpriteImage';
import { WhiteBgRemoverModal } from '../../common/WhiteBgRemoverModal';
import { PlayPreviewStage } from '../../game-builder/PlayPreviewStage';
import { VideoRunAnimationPanel } from './VideoRunAnimationPanel';

interface HeroPoseWorkshopStepProps {
  project: Project;
  missionId: string;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onEditHeroInBrief: () => void;
  onOpenSpriteCutter: () => void;
  onPosesReadyConfirmed?: () => void;
}

const TEN_STEP_INSTRUCTIONS = [
  'Нажми «Скопировать промпт».',
  'Открой Google Flow (основной вариант) или доступный альтернативный генератор.',
  'Прикрепи исходную картинку своего героя как референс.',
  'Вставь промпт.',
  'Выбери вертикальный формат 3:4 в настройках генератора.',
  'Создай изображение и проверь, что поза соответствует примеру.',
  'Скачай изображение.',
  'Если фон не прозрачный, открой встроенный инструмент удаления фона или PhotoRoom и сохрани PNG.',
  'Вернись в RENDERIA и загрузи файл именно в карточку текущей позы.',
  'Дождись автоматической проверки.',
];

const STATUS_BADGE_MAP: Record<
  PoseWorkflowStatus,
  { label: string; className: string }
> = {
  todo: {
    label: 'Нужно создать',
    className: 'bg-[#F4F8F7] text-[#4C656C] border-[#DFE9E7]',
  },
  prompt_ready: {
    label: 'Промпт готов',
    className: 'bg-[#EEF6FF] text-[#1D5F9E] border-[#BFDBFE]',
  },
  checking: {
    label: 'Файл загружен — проверяем',
    className: 'bg-[#FFF9E8] text-[#8A6108] border-[#F3C54A]',
  },
  needs_bg_removal: {
    label: 'Нужно удалить фон',
    className: 'bg-[#FFF4F1] text-[#B54325] border-[#F28C69]',
  },
  verified: {
    label: 'Проверено',
    className: 'bg-[#EAF8F6] text-[#168E86] border-[#20B5A7]',
  },
  error: {
    label: 'Есть проблема — исправить',
    className: 'bg-[#FFF4F1] text-[#B54325] border-[#E05232]',
  },
};

export function HeroPoseWorkshopStep({
  project,
  missionId,
  onUpdateProject,
  onEditHeroInBrief,
  onOpenSpriteCutter,
  onPosesReadyConfirmed,
}: HeroPoseWorkshopStepProps) {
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
  const currentSignature = useMemo(
    () => computeHeroPromptSignature(brief, heroAppearance),
    [brief, heroAppearance],
  );
  const readiness = useMemo(
    () => evaluateCharacterPosesReadiness(project),
    [project],
  );

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadTargetPose, setUploadTargetPose] = useState<PoseKey>('idle');
  const [copiedPose, setCopiedPose] = useState<PoseKey | null>(null);
  const [savedNoticePose, setSavedNoticePose] = useState<PoseKey | null>(null);
  const [bgFixState, setBgFixState] = useState<{
    pose: PoseKey;
    file: File;
  } | null>(null);
  const [whiteBgOpen, setWhiteBgOpen] = useState(false);
  const [presetRasterUrls, setPresetRasterUrls] = useState<Record<string, string>>({});
  const [previewOpen, setPreviewOpen] = useState(false);
  const [videoRunOpen, setVideoRunOpen] = useState(false);
  const [showStudioFallbacks, setShowStudioFallbacks] = useState(false);

  const hasHeroReferencePng = Boolean(cfg.character.poses.idle);

  useEffect(() => {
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
        setPresetRasterUrls(map);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const hasStalePrompts = useMemo(() => {
    const workflow = cfg.character.poseWorkflow || {};
    const anyStaleSlot = POSE_GUIDE_ORDER.some((poseKey) => {
      const meta = workflow[poseKey];
      if (!meta || meta.status === 'verified') return false;
      return Boolean(meta.promptSignature && meta.promptSignature !== currentSignature);
    });
    const staleSavedLast =
      Boolean(cfg.character.lastPromptSignature) &&
      cfg.character.lastPromptSignature !== currentSignature;
    return anyStaleSlot || staleSavedLast;
  }, [cfg.character.lastPromptSignature, cfg.character.poseWorkflow, currentSignature]);

  const resolveThumb = (ref: string): string | undefined => {
    if (!ref) return undefined;
    return (
      presetRasterUrls[ref] ||
      (ref.startsWith('preset:') ? resolvePresetAssetDataUrl(ref) : undefined) ||
      undefined
    );
  };

  const renderRefPreview = (ref: string, alt: string, className: string) => {
    if (!ref) return null;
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
    return src ? <img src={src} alt={alt} className={className} /> : null;
  };

  const getSlotStatus = (poseKey: PoseKey): PoseWorkflowStatus => {
    const meta = cfg.character.poseWorkflow?.[poseKey];
    const ref = cfg.character.poses[poseKey];
    if (meta?.status) return meta.status;
    if (ref && ref.startsWith('blob:') && poseKey !== 'idle') return 'verified';
    if (ref && ref.startsWith('preset:char:') && cfg.character.presetId) return 'verified';
    return 'todo';
  };

  const handleRefreshStalePrompts = () => {
    soundFx.playClick();
    onUpdateProject((prev) => {
      const nextWorkflow: Partial<Record<PoseKey, PoseSlotMeta>> = {
        ...(prev.runnerGame.character.poseWorkflow || {}),
      };
      for (const poseKey of POSE_GUIDE_ORDER) {
        const meta = nextWorkflow[poseKey];
        if (meta && meta.status !== 'verified') {
          nextWorkflow[poseKey] = {
            ...meta,
            promptSignature: currentSignature,
            updatedAt: new Date().toISOString(),
          };
        }
      }
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          character: {
            ...prev.runnerGame.character,
            lastPromptSignature: currentSignature,
            poseWorkflow: nextWorkflow,
          },
        },
      };
    });
  };

  const handleCopyPrompt = async (poseKey: PoseKey, promptText: string) => {
    try {
      await navigator.clipboard.writeText(promptText);
    } catch {
      // Clipboard may be unavailable in restricted frames
    }
    setCopiedPose(poseKey);
    soundFx.playSuccess();
    window.setTimeout(() => {
      setCopiedPose((curr) => (curr === poseKey ? null : curr));
    }, 2200);

    onUpdateProject((prev) => {
      const prevMeta = prev.runnerGame.character.poseWorkflow?.[poseKey];
      const nextStatus: PoseWorkflowStatus =
        prevMeta?.status === 'verified' ? 'verified' : 'prompt_ready';
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          character: {
            ...prev.runnerGame.character,
            lastPromptSignature: currentSignature,
            poseWorkflow: {
              ...(prev.runnerGame.character.poseWorkflow || {}),
              [poseKey]: {
                ...prevMeta,
                status: nextStatus,
                promptSignature: currentSignature,
                promptCopiedAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              },
            },
          },
        },
      };
    });
  };

  const handleSavePromptToLog = (poseKey: PoseKey, promptText: string) => {
    const meta = POSE_GUIDE_META[poseKey];
    const newRecord: PromptRecord = {
      id: `prompt-${poseKey}-${Date.now()}`,
      missionId,
      targetType: 'character',
      title: `${meta.title}: ${passport.summary}`,
      fields: {
        style: passport.visualStyle,
        locationOrSubject: passport.summary,
        mood: passport.mood,
        details: `${passport.faceAndTraits}; цвета: ${passport.colors}`,
      },
      finalText: promptText,
      generatorService: 'flow',
      note: `Отдельная генерация позы ${poseKey} (3:4)`,
      createdAt: new Date().toISOString(),
    };

    onUpdateProject((prev) => ({
      ...prev,
      prompts: [newRecord, ...prev.prompts],
      runnerGame: {
        ...prev.runnerGame,
        character: {
          ...prev.runnerGame.character,
          lastPromptSignature: currentSignature,
          poseWorkflow: {
            ...(prev.runnerGame.character.poseWorkflow || {}),
            [poseKey]: {
              ...(prev.runnerGame.character.poseWorkflow?.[poseKey] || {
                status: 'prompt_ready',
              }),
              status:
                prev.runnerGame.character.poseWorkflow?.[poseKey]?.status === 'verified'
                  ? 'verified'
                  : 'prompt_ready',
              promptSignature: currentSignature,
              updatedAt: new Date().toISOString(),
            },
          },
        },
      },
    }));
    soundFx.playSuccess();
    setSavedNoticePose(poseKey);
    window.setTimeout(() => {
      setSavedNoticePose((curr) => (curr === poseKey ? null : curr));
    }, 2200);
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

  const collectSiblingBounds = (
    excludePose: PoseKey,
  ): Array<Pick<TechnicalImageCheckBounds, 'widthRatio' | 'heightRatio'>> => {
    const workflow = cfg.character.poseWorkflow || {};
    const list: Array<Pick<TechnicalImageCheckBounds, 'widthRatio' | 'heightRatio'>> = [];
    for (const k of POSE_GUIDE_ORDER) {
      if (k === excludePose) continue;
      const bounds = workflow[k]?.technicalCheck?.bounds;
      if (bounds && workflow[k]?.status === 'verified') {
        list.push({ widthRatio: bounds.widthRatio, heightRatio: bounds.heightRatio });
      }
    }
    return list;
  };

  const commitVerifiedPose = async (
    file: File,
    targetPose: PoseKey,
    technicalCheck: Awaited<ReturnType<typeof runTechnicalImageCheck>>,
  ) => {
    const assetId = `pose-${targetPose}-${Date.now()}`;
    await saveAssetBlob(project.projectId, assetId, file, file.name);
    void syncSingleProjectAssetToLibrary({
      project,
      assetId,
      category: 'characters',
      title: `Поза ${POSE_GUIDE_META[targetPose].shortTitle}: ${file.name.replace(/\.[^.]+$/, '')}`,
      tags: ['герой', 'поза', 'анимация', targetPose],
      purpose: 'character',
      materialRole: 'character',
      blob: file,
      fileName: file.name,
      width: technicalCheck.width,
      height: technicalCheck.height,
      hasAlpha: technicalCheck.hasAlpha,
      source: 'user-upload',
    }).catch(() => {});
    const ref = `blob:${assetId}`;
    const now = new Date().toISOString();

    onUpdateProject((prev) => ({
      ...prev,
      assets: [
        {
          assetId,
          fileName: file.name,
          mimeType: file.type || 'image/png',
          size: file.size,
          hasAlpha: technicalCheck.hasAlpha,
          alphaRatio: technicalCheck.alphaRatio,
          poseSlot: targetPose,
          purpose: 'character',
          label: `Поза ${POSE_GUIDE_META[targetPose].shortTitle}: ${file.name}`,
          createdAt: now,
        },
        ...prev.assets,
      ],
      runnerGame: {
        ...prev.runnerGame,
        character: {
          ...prev.runnerGame.character,
          singlePoseMode: false,
          lastPromptSignature: currentSignature,
          poses: {
            ...prev.runnerGame.character.poses,
            [targetPose]: ref,
          },
          poseWorkflow: {
            ...(prev.runnerGame.character.poseWorkflow || {}),
            [targetPose]: {
              status: 'verified',
              identityConfirmed: undefined,
              technicalCheck,
              promptSignature: currentSignature,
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
        `Поза ${POSE_GUIDE_META[targetPose].shortTitle} загружена`,
        `Файл «${file.name}» прошёл техническую проверку и сохранён в проект.`,
      ),
    }));

    onPosesReadyConfirmed?.();
    soundFx.playSuccess();
  };

  const handleUploadForPose = async (file: File, targetPose: PoseKey) => {
    const now = new Date().toISOString();
    onUpdateProject((prev) => ({
      ...prev,
      runnerGame: {
        ...prev.runnerGame,
        character: {
          ...prev.runnerGame.character,
          poseWorkflow: {
            ...(prev.runnerGame.character.poseWorkflow || {}),
            [targetPose]: {
              ...(prev.runnerGame.character.poseWorkflow?.[targetPose] || {}),
              status: 'checking',
              updatedAt: now,
            },
          },
        },
      },
    }));

    const check = await runTechnicalImageCheck(file, 'character', {
      referenceBoundsList: collectSiblingBounds(targetPose),
    });

    if (!check.passed) {
      soundFx.playError();
      const isJpg = isJpegImageFile(file);
      const needsBg =
        !isJpg &&
        Boolean(
          check.width &&
            check.width >= 120 &&
            check.height &&
            check.height >= 120 &&
            !check.hasAlpha &&
            !check.isClipped,
        );
      const nextStatus: PoseWorkflowStatus = needsBg ? 'needs_bg_removal' : 'error';
      const errMsg = isJpg
        ? 'Формат JPG не поддерживает прозрачный фон — вокруг героя останется прямоугольный фон. Удали фон в PhotoRoom, скачай PNG и загрузи его сюда.'
        : check.warnings[0] ||
          'Изображение не прошло техническую проверку — исправь файл и загрузи снова.';

      setBgFixState(needsBg ? { pose: targetPose, file } : null);

      onUpdateProject((prev) => ({
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          character: {
            ...prev.runnerGame.character,
            // CRITICAL: Do NOT overwrite prev.runnerGame.character.poses[targetPose]!
            poseWorkflow: {
              ...(prev.runnerGame.character.poseWorkflow || {}),
              [targetPose]: {
                ...(prev.runnerGame.character.poseWorkflow?.[targetPose] || {}),
                status: nextStatus,
                technicalCheck: check,
                errorMessage: errMsg,
                updatedAt: new Date().toISOString(),
              },
            },
          },
        },
      }));
      return;
    }

    setBgFixState(null);
    await commitVerifiedPose(file, targetPose, check);
  };

  const handleConfirmLesson1Idle = () => {
    const idleRef = cfg.character.poses.idle;
    if (!idleRef) return;
    soundFx.playSuccess();
    onUpdateProject((prev) => ({
      ...prev,
      runnerGame: {
        ...prev.runnerGame,
        character: {
          ...prev.runnerGame.character,
          poseWorkflow: {
            ...(prev.runnerGame.character.poseWorkflow || {}),
            idle: {
              status: 'verified',
              identityConfirmed: true,
              technicalCheck: prev.startScreenPipeline?.heroCheck,
              promptSignature: currentSignature,
              updatedAt: new Date().toISOString(),
              source: 'upload',
            },
          },
        },
      },
    }));
  };

  const handleSelectStudioHeroPreset = (presetId: string) => {
    const cp = NEUTRAL_HERO_PRESETS.find((item) => item.id === presetId);
    if (!cp) return;
    soundFx.playSuccess();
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
        unlockAchievementOnce(prev.achievements, 'my-hero', prev.activeMissionId),
        'hero-alive',
        'mission-02',
      ),
      buildEvents: appendBuildEvent(
        prev.buildEvents,
        `Выбран готовый герой студии: ${cp.name}`,
        'Проверенный комплект поз подключён для быстрого старта.',
      ),
    }));
    onPosesReadyConfirmed?.();
  };

  const handleEnableSinglePoseMode = () => {
    const baseRef = cfg.character.poses.idle || cfg.character.poses.runA;
    if (!baseRef) return;
    soundFx.playSuccess();
    const now = new Date().toISOString();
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
            idle: baseRef,
            runA: baseRef,
            runB: baseRef,
            jump: baseRef,
            fall: baseRef,
          },
          poseWorkflow: {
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
        'Включён упрощённый режим: 1 поза',
        'Использован один базовый спрайт героя для движения с плавным наклоном движка.',
      ),
    }));
    onPosesReadyConfirmed?.();
  };

  return (
    <div className="space-y-6">
      {/* 1. Top Hero Passport Card (Auto-populated from Game Brief, zero duplicate manual inputs) */}
      <section className="rounded-3xl border border-[#20B5A7]/40 bg-[#EAF8F6]/70 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-start gap-4">
          <div className="w-28 h-32 rounded-2xl border border-[#20B5A7]/40 bg-white flex flex-col items-center justify-center p-2 shrink-0 mx-auto md:mx-0">
            {cfg.character.poses.idle ? (
              renderRefPreview(
                cfg.character.poses.idle,
                passport.summary,
                'max-h-24 w-auto object-contain',
              )
            ) : (
              <div className="text-center text-[11px] text-[#667D82] px-1 leading-tight">
                Референс героя пока не загружен
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0 space-y-2.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#168E86]">
                  Паспорт внешности героя из Game Brief
                </div>
                <h2 className="font-display font-extrabold text-lg sm:text-xl text-[#263D45] leading-snug">
                  {passport.summary}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  onEditHeroInBrief();
                }}
                className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#20B5A7] bg-white hover:bg-[#F4F8F7] text-xs font-extrabold text-[#168E86] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Изменить героя</span>
              </button>
            </div>

            <div className="px-3.5 py-2 rounded-xl bg-white border border-[#20B5A7]/35 text-xs sm:text-sm font-extrabold text-[#168E86]">
              Это один и тот же герой. Во всех позах сохраняем его внешность
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs text-[#263D45]">
              <div className="p-2.5 rounded-xl bg-white/90 border border-[#DFE9E7]">
                <span className="text-[11px] font-bold text-[#667D82] block">Тип существа</span>
                <span className="font-bold">{passport.creatureType}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-white/90 border border-[#DFE9E7]">
                <span className="text-[11px] font-bold text-[#667D82] block">Одежда и детали</span>
                <span className="font-bold line-clamp-2">{passport.clothing}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-white/90 border border-[#DFE9E7]">
                <span className="text-[11px] font-bold text-[#667D82] block">Стиль и цвета</span>
                <span className="font-bold line-clamp-2">
                  {passport.visualStyle} · {passport.colors}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              {cfg.character.poses.idle && (
                <button
                  type="button"
                  data-testid="workshop-download-reference-btn"
                  onClick={() => void handleDownloadReferencePng()}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Скачать PNG героя для референса</span>
                </button>
              )}
              <span className="text-xs font-semibold text-[#263D45]">
                Прикрепи PNG героя из карточки выше в генераторе — тогда герой сохранит лицо, одежду и цвета.
              </span>
            </div>
          </div>
        </div>

        {/* Expandable "Из чего составлен промпт" without manual re-entry inputs */}
        <details className="rounded-2xl bg-white border border-[#DFE9E7] px-4 py-3">
          <summary className="text-xs font-extrabold text-[#263D45] cursor-pointer list-none flex items-center justify-between gap-2">
            <span>Из чего составлен промпт (данные подтянулись из Game Brief автоматически)</span>
            <ChevronDown className="w-4 h-4 text-[#667D82]" />
          </summary>
          <div className="pt-3 mt-2 border-t border-[#EDF3F2] grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#263D45]">
            <div><strong>Характер/роль:</strong> {passport.roleTrait}</div>
            <div><strong>Характерные черты:</strong> {passport.faceAndTraits}</div>
            <div><strong>Аксессуары:</strong> {passport.accessories}</div>
            <div><strong>Основные цвета:</strong> {passport.colors}</div>
            <div><strong>Визуальный стиль:</strong> {passport.visualStyle}</div>
            <div><strong>Мир и атмосфера:</strong> {passport.world} · {passport.mood}</div>
          </div>
        </details>

        {hasStalePrompts && (
          <div className="rounded-2xl bg-[#FFF9E8] border border-[#F3C54A] p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2 text-xs text-[#6E5109]">
              <AlertTriangle className="w-4 h-4 text-[#D99B16] shrink-0 mt-0.5" />
              <span>
                Ты обновил внешность героя в Game Brief. Промпты ниже уже пересобраны под нового героя; уже загруженные и проверенные позы не тронуты.
              </span>
            </div>
            <button
              type="button"
              onClick={handleRefreshStalePrompts}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#F3C54A] hover:bg-[#E7B633] text-[#263D45] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Обновить статусы промптов</span>
            </button>
          </div>
        )}
      </section>

      {/* 2. Progress Bar + Video-to-Run Mode Entry + Quick Live Preview Toggle */}
      <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="font-display font-extrabold text-sm text-[#263D45]">
            План подготовки поз: готово {readiness.readyCount} из {readiness.requiredCount} обязательных
          </div>
          <p className="text-xs text-[#667D82]">
            Один промпт → одна поза → одно изображение — или создай сразу 6 кадров бега из короткого видео.
            {' Пятая поза (Fall) — по желанию.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setVideoRunOpen((v) => !v);
            }}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#9679DD] hover:bg-[#7D60C5] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <Film className="w-4 h-4" />
            <span>
              {videoRunOpen
                ? 'Скрыть мастер видео-бега'
                : 'Создать анимацию бега из видео'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setPreviewOpen((v) => !v);
            }}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white border border-[#20B5A7] hover:bg-[#EAF8F6] text-xs font-extrabold text-[#168E86] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Gamepad2 className="w-4 h-4" />
            <span>{previewOpen ? 'Скрыть Play Preview' : 'Проверить анимацию в Play Preview'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              onOpenSpriteCutter();
            }}
            className="min-h-[40px] px-3 py-2 rounded-xl bg-white border border-[#DFE9E7] hover:border-[#20B5A7] text-xs font-bold text-[#4C656C] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Scissors className="w-3.5 h-3.5" />
            <span>Уже есть лист 2×2</span>
          </button>
        </div>
      </div>

      {/* Saved 6-frame video run strip summary */}
      {!videoRunOpen && cfg.character.runFrames && cfg.character.runFrames.length >= 2 && (
        <div className="rounded-2xl border border-[#20B5A7]/40 bg-[#EAF8F6]/60 p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center gap-1.5">
              {cfg.character.runFrames.slice(0, 6).map((ref, idx) => (
                <div
                  key={ref + idx}
                  className="w-10 h-12 rounded-lg bg-white border border-[#20B5A7]/30 flex items-end justify-center p-0.5 shrink-0"
                >
                  {renderRefPreview(ref, `Кадр бега ${idx + 1}`, 'max-h-10 w-auto object-contain')}
                </div>
              ))}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-[#116E67]">
                Анимация бега из видео подключена ({cfg.character.runFrames.length} кадров)
              </div>
              <div className="text-[11px] text-[#4C656C]">
                Кадры бега автоматически работают в игре и обновлены в слотах Run A и Run B.
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setVideoRunOpen(true);
            }}
            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white border border-[#20B5A7] text-[#168E86] text-xs font-bold cursor-pointer"
          >
            Обновить из видео
          </button>
        </div>
      )}

      {videoRunOpen && (
        <VideoRunAnimationPanel
          project={project}
          missionId={missionId}
          onUpdateProject={onUpdateProject}
          onSaved={() => {
            setVideoRunOpen(false);
            setPreviewOpen(true);
            onPosesReadyConfirmed?.();
          }}
          onCancel={() => setVideoRunOpen(false)}
        />
      )}

      {previewOpen && (
        <div className="rounded-2xl border border-[#20B5A7]/40 bg-white p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-[#263D45]">
            <span>Живой Play Preview (сразу после загрузки каждой позы)</span>
            <span className="text-[#667D82] font-semibold">Пробел / клик — прыжок</span>
          </div>
          <PlayPreviewStage
            project={project}
            activeLevelIndex={0}
            previewTarget="level"
            allowDebugToggles={false}
            defaultShowSafeZones={false}
          />
        </div>
      )}

      {/* 3. Sequential Pose Cards (1..4 mandatory + 5 Fall optional) */}
      <div className="space-y-5">
        {POSE_GUIDE_ORDER.map((poseKey) => {
          const meta = POSE_GUIDE_META[poseKey];
          const status = getSlotStatus(poseKey);
          const badge = STATUS_BADGE_MAP[status];
          const slotMeta = cfg.character.poseWorkflow?.[poseKey];
          const currentRef = cfg.character.poses[poseKey];
          const isRequired = meta.requiredInBase;

          const singlePosePrompt = buildSinglePoseRussianPrompt(
            brief,
            heroAppearance,
            poseKey,
            hasHeroReferencePng,
          );
          const isCopied = copiedPose === poseKey;
          const isSaved = savedNoticePose === poseKey;
          const isUploadedCustom = currentRef.startsWith('blob:');

          return (
            <article
              key={poseKey}
              data-pose-card={poseKey}
              className={`rounded-3xl border-2 bg-white p-4 sm:p-5 space-y-4 transition-colors ${
                status === 'verified'
                  ? 'border-[#20B5A7]/60'
                  : status === 'needs_bg_removal' || status === 'error'
                    ? 'border-[#E05232]/60'
                    : 'border-[#DFE9E7]'
              }`}
            >
              {/* Card Header */}
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-extrabold text-[#168E86]">
                      Поза {meta.order} из 5 · {isRequired ? 'Обязательная' : 'По желанию'}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-lg border text-[11px] font-extrabold ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                  <h3 className="font-display font-extrabold text-lg text-[#263D45]">
                    {meta.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#4C656C]">{meta.usage}</p>
                </div>

                {currentRef && status === 'verified' && (
                  <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/40 text-xs font-extrabold text-[#168E86]">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Готово в слоте {poseKey}</span>
                  </div>
                )}
              </div>

              {/* Main 2-column Card Body: Example Image Left + Instructions, Prompt & Upload Right */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Large Raster Example Illustration (NO SVG silhouette or emoji) */}
                <div className="lg:col-span-4 space-y-2">
                  <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FAFC] overflow-hidden">
                    <img
                      src={POSE_EXAMPLE_IMAGES[poseKey]}
                      alt={`Пример позы: ${meta.title}`}
                      className="w-full aspect-[3/4] object-contain"
                    />
                  </div>
                  <div className="text-[11px] font-semibold text-[#667D82] leading-snug text-center">
                    Образец позы (учебный пример, не подменяет твоего героя)
                  </div>
                </div>

                {/* Prompt + Generator CTA + Always-Visible 10-step Instructions + Slot Upload */}
                <div className="lg:col-span-8 space-y-4">
                  {/* Auto-generated Prompt */}
                  <div className="rounded-2xl bg-[#F4F8F7] border border-[#DFE9E7] p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#263D45]">
                        Автоматический промпт для этой позы (формат 3:4 в настройках генератора)
                      </span>
                      <span className="text-[11px] font-semibold text-[#168E86]">
                        {hasHeroReferencePng
                          ? 'Прикрепи PNG героя из карточки выше'
                          : 'Без референса опирайся на паспорт'}
                      </span>
                    </div>

                    <textarea
                      readOnly
                      rows={4}
                      value={singlePosePrompt}
                      aria-label={`Промпт для позы ${meta.title}`}
                      className="w-full p-3 rounded-xl border border-[#DFE9E7] bg-white text-xs text-[#263D45] leading-relaxed focus:outline-none"
                    />

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopyPrompt(poseKey, singlePosePrompt)}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {isCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                        <span>{isCopied ? 'Промпт скопирован!' : 'Скопировать промпт'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSavePromptToLog(poseKey, singlePosePrompt)}
                        className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-[#DFE9E7] hover:border-[#9679DD] text-xs font-bold text-[#43346D] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Save className="w-4 h-4 text-[#9679DD]" />
                        <span>{isSaved ? 'Сохранено ✓' : 'Сохранить в журнал'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Generator Action Row: Big Google Flow CTA + Compact Alternatives */}
                  <div className="rounded-2xl border border-[#20B5A7]/40 bg-[#EAF8F6]/50 p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <a
                        href="https://labs.google/fx/tools/flow"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[48px] px-5 py-2.5 rounded-2xl bg-[#20B5A7] hover:bg-[#168E86] text-white font-display font-extrabold text-sm inline-flex items-center gap-2 shadow-sm motion-safe:animate-[pulse_3.2s_ease-in-out_infinite]"
                      >
                        <span>Открыть генератор и создать позу</span>
                        <ExternalLink className="w-4 h-4 shrink-0" />
                      </a>

                      <div className="flex flex-wrap items-center gap-2">
                        <a
                          href="https://chat.qwen.ai/"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-white hover:border-[#20B5A7] text-xs font-bold text-[#263D45] inline-flex items-center gap-1"
                        >
                          <span>Qwen Chat</span>
                          <ExternalLink className="w-3 h-3 text-[#667D82]" />
                        </a>
                        <a
                          href="https://www.dola.com/chat/"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-white hover:border-[#20B5A7] text-xs font-bold text-[#263D45] inline-flex items-center gap-1"
                        >
                          <span>Dola Chat</span>
                          <ExternalLink className="w-3 h-3 text-[#667D82]" />
                        </a>
                      </div>
                    </div>

                    <p className="text-[11px] text-[#4C656C] leading-snug">
                      Google Flow поддерживает прикрепление PNG героя из карточки выше. Если альтернативный сервис не поддерживает референс-картинку, сохранение внешности может быть менее точным — внимательно проверь результат перед подтверждением.
                    </p>
                  </div>

                  {/* Always-visible 10-step checklist + unified transparent PNG help */}
                  <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-3.5 space-y-2">
                    <div className="text-xs font-extrabold text-[#263D45]">
                      Пошаговая инструкция для этой позы:
                    </div>
                    <ol className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 list-decimal pl-4 text-[11px] text-[#4C656C] leading-snug">
                      {TEN_STEP_INSTRUCTIONS.map((stepText) => (
                        <li key={stepText}>{stepText}</li>
                      ))}
                    </ol>
                  </div>

                  <AssetBackgroundHelp
                    variant="light"
                    compact
                    objectLabel={`поза «${meta.shortTitle}»`}
                    onOpenBuiltInRemover={
                      bgFixState?.pose === poseKey
                        ? () => setBgFixState({ pose: poseKey, file: bgFixState.file })
                        : undefined
                    }
                  />

                  {/* Slot-bound Upload + PhotoRoom + Built-in Cleaner */}
                  <div className="rounded-2xl border border-[#DFE9E7] bg-white p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setUploadTargetPose(poseKey);
                          fileInputRef.current?.click();
                        }}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-[#9679DD] hover:bg-[#7D60C5] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
                      >
                        <Upload className="w-4 h-4" />
                        <span>
                          {currentRef
                            ? `Заменить изображение (${meta.shortTitle})`
                            : `Загрузить изображение в «${meta.shortTitle}»`}
                        </span>
                      </button>

                      <div className="flex flex-wrap items-center gap-2">
                        {currentRef && (
                          <button
                            type="button"
                            data-testid={`download-pose-${poseKey}-btn`}
                            onClick={() => {
                              soundFx.playClick();
                              void downloadCharacterSpriteRef(
                                project.projectId,
                                currentRef,
                                `${sanitizeDownloadBaseName(cfg.character.name)}_${poseKey}.png`,
                              );
                            }}
                            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white border border-[#DFE9E7] hover:border-[#20B5A7] text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5 text-[#168E86]" />
                            <span>Скачать PNG</span>
                          </button>
                        )}

                        {poseKey === 'idle' &&
                          currentRef.startsWith('blob:') &&
                          status !== 'verified' && (
                            <button
                              type="button"
                              onClick={handleConfirmLesson1Idle}
                              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#EAF8F6] border border-[#20B5A7] text-xs font-bold text-[#168E86] cursor-pointer"
                            >
                              Оставить героя из Урока 1 как Idle
                            </button>
                          )}

                        <a
                          href="https://www.photoroom.com/tools/background-remover"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#9679DD]/50 bg-[#F8F5FD] text-xs font-bold text-[#6E52B8] inline-flex items-center gap-1"
                        >
                          <span>PhotoRoom</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>

                    {/* Error / Non-transparent feedback without clobbering active pose */}
                    {(status === 'needs_bg_removal' || status === 'error') &&
                      slotMeta?.errorMessage && (
                        <div className="rounded-xl bg-[#FFF4F1] border border-[#E05232]/50 p-3 space-y-2 text-xs text-[#7E2D18]">
                          <div className="flex items-start gap-2 font-bold">
                            <AlertTriangle className="w-4 h-4 text-[#E05232] shrink-0 mt-0.5" />
                            <span>{slotMeta.errorMessage}</span>
                          </div>
                          {currentRef && (
                            <div className="text-[11px] text-[#4C656C]">
                              Предыдущая рабочая поза сохранена в игре и не перезаписана.
                            </div>
                          )}
                          <div className="flex flex-wrap items-center gap-2">
                            {status === 'needs_bg_removal' &&
                              bgFixState?.pose === poseKey && (
                                <button
                                  type="button"
                                  onClick={() => setWhiteBgOpen(true)}
                                  className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#9679DD] hover:bg-[#7D60C5] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  <Eraser className="w-3.5 h-3.5" />
                                  <span>Убрать фон прямо здесь</span>
                                </button>
                              )}
                            {currentRef && (
                              <button
                                type="button"
                                onClick={() => {
                                  soundFx.playClick();
                                  onUpdateProject((prev) => ({
                                    ...prev,
                                    runnerGame: {
                                      ...prev.runnerGame,
                                      character: {
                                        ...prev.runnerGame.character,
                                        poseWorkflow: {
                                          ...(prev.runnerGame.character.poseWorkflow || {}),
                                          [poseKey]: {
                                            ...(prev.runnerGame.character.poseWorkflow?.[poseKey] || {}),
                                            status: 'verified',
                                            errorMessage: undefined,
                                            updatedAt: new Date().toISOString(),
                                          },
                                        },
                                      },
                                    },
                                  }));
                                }}
                                className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white border border-[#DFE9E7] text-xs font-bold text-[#263D45] cursor-pointer"
                              >
                                Оставить прошлую рабочую позу
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                    {/* Technical check details + Side-by-side Kid Identity Confirmation */}
                    {currentRef && isUploadedCustom && (
                      <div className="rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] p-3.5 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                          <div className="p-2.5 rounded-xl bg-white border border-[#DFE9E7] flex items-center gap-2.5">
                            <div className="w-14 h-16 rounded-lg bg-[#F4F8F7] flex items-center justify-center shrink-0 p-1">
                              {cfg.character.poses.idle ? (
                                renderRefPreview(
                                  cfg.character.poses.idle,
                                  'Исходный референс героя',
                                  'max-h-14 w-auto object-contain',
                                )
                              ) : (
                                <span className="text-[10px] text-[#667D82]">Нет</span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#667D82]">
                              <div className="font-bold text-[#263D45]">Исходный референс героя</div>
                              <div>Образец внешности</div>
                            </div>
                          </div>

                          <div className="p-2.5 rounded-xl bg-white border border-[#20B5A7]/40 flex items-center gap-2.5">
                            <div className="w-14 h-16 rounded-lg bg-[#EAF8F6] flex items-center justify-center shrink-0 p-1">
                              {renderRefPreview(
                                currentRef,
                                `Загруженная поза ${meta.title}`,
                                'max-h-14 w-auto object-contain',
                              )}
                            </div>
                            <div className="text-[11px] text-[#263D45] space-y-0.5">
                              <div className="font-bold">Загруженная поза ({meta.shortTitle})</div>
                              {slotMeta?.technicalCheck && (
                                <div className="text-[#168E86]">
                                  PNG {slotMeta.technicalCheck.width}×{slotMeta.technicalCheck.height} ·{' '}
                                  {slotMeta.technicalCheck.hasAlpha ? 'прозрачный фон ✓' : 'нет alpha'}
                                </div>
                              )}
                              {slotMeta?.technicalCheck?.scaleWarning && (
                                <div className="text-[#8A6108]">
                                  {slotMeta.technicalCheck.scaleWarning}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EDF3F2]">
                          <span className="text-xs font-bold text-[#263D45]">
                            Это тот же герой? Его одежда, цвета и детали сохранились?
                          </span>
                          <div className="flex items-center gap-2">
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
                                      poseWorkflow: {
                                        ...(prev.runnerGame.character.poseWorkflow || {}),
                                        [poseKey]: {
                                          ...(prev.runnerGame.character.poseWorkflow?.[poseKey] || {
                                            status: 'verified',
                                          }),
                                          identityConfirmed: true,
                                          updatedAt: new Date().toISOString(),
                                        },
                                      },
                                    },
                                  },
                                }));
                              }}
                              className={`min-h-[34px] px-3 py-1 rounded-lg border text-xs font-bold cursor-pointer ${
                                slotMeta?.identityConfirmed === true
                                  ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                                  : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                              }`}
                            >
                              {slotMeta?.identityConfirmed === true ? 'Да, тот же герой ✓' : 'Да'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                soundFx.playClick();
                                onUpdateProject((prev) => ({
                                  ...prev,
                                  runnerGame: {
                                    ...prev.runnerGame,
                                    character: {
                                      ...prev.runnerGame.character,
                                      poseWorkflow: {
                                        ...(prev.runnerGame.character.poseWorkflow || {}),
                                        [poseKey]: {
                                          ...(prev.runnerGame.character.poseWorkflow?.[poseKey] || {
                                            status: 'error',
                                          }),
                                          status: 'error',
                                          identityConfirmed: false,
                                          errorMessage:
                                            'Внешность отличается от референса — перегенерируй эту позу с прикреплённым PNG героя.',
                                          updatedAt: new Date().toISOString(),
                                        },
                                      },
                                    },
                                  },
                                }));
                              }}
                              className={`min-h-[34px] px-3 py-1 rounded-lg border text-xs font-bold cursor-pointer ${
                                slotMeta?.identityConfirmed === false
                                  ? 'bg-[#FFF4F1] border-[#E05232] text-[#B54325]'
                                  : 'bg-white border-[#DFE9E7] text-[#667D82] hover:border-[#E05232]'
                              }`}
                            >
                              Нет, перегенерировать
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* 4. Secondary Fallback Options: Verified Studio Heroes & Explicit Single-Pose Route */}
      <div className="rounded-2xl border border-[#DFE9E7] bg-white overflow-hidden">
        <button
          type="button"
          onClick={() => setShowStudioFallbacks((v) => !v)}
          className="w-full px-4 py-3.5 bg-[#F8FBFA] flex items-center justify-between gap-2 text-xs sm:text-sm font-extrabold text-[#263D45] cursor-pointer"
        >
          <span>Резервный маршрут: готовые герои студии или упрощённый режим (1 поза)</span>
          <ChevronDown
            className={`w-4 h-4 text-[#667D82] transition-transform ${showStudioFallbacks ? 'rotate-180' : ''}`}
          />
        </button>

        {showStudioFallbacks && (
          <div className="p-4 space-y-4 border-t border-[#EDF3F2]">
            <div className="space-y-2">
              <div className="text-xs font-bold text-[#263D45]">
                Выбрать готового совместимого героя студии (все позы сразу проверены):
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {NEUTRAL_HERO_PRESETS.map((cp) => {
                  const isSelected =
                    cfg.character.presetId === cp.id &&
                    !Object.values(cfg.character.poses).some((v) => v.startsWith('blob:'));
                  return (
                    <button
                      key={cp.id}
                      type="button"
                      onClick={() => handleSelectStudioHeroPreset(cp.id)}
                      className={`p-3 rounded-2xl border flex items-center gap-3 text-left cursor-pointer ${
                        isSelected
                          ? 'bg-[#EAF8F6] border-[#20B5A7] ring-1 ring-[#20B5A7]/40'
                          : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7]'
                      }`}
                    >
                      <div className="w-14 h-14 rounded-xl bg-white border border-[#DFE9E7] flex items-center justify-center shrink-0 p-1">
                        <img
                          src={resolveThumb(cp.poses.idle)}
                          alt={cp.name}
                          className="max-h-12 w-auto object-contain"
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-[#263D45]">{cp.name}</div>
                        <div className="text-[11px] text-[#667D82]">{cp.tagline}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {cfg.character.poses.idle && (
              <div className="pt-3 border-t border-[#EDF3F2] flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5 max-w-xl">
                  <div className="text-xs font-extrabold text-[#263D45]">
                    Упрощённый режим: использовать одну позу для всех движений
                  </div>
                  <p className="text-[11px] text-[#667D82]">
                    Ограничение анимации: герой будет бежать без смены кадров шага (движок добавит лёгкое покачивание и наклон при прыжке). Позже можно загрузить все позы отдельно.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleEnableSinglePoseMode}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#9679DD] bg-[#F8F5FD] hover:bg-[#EFE8FB] text-xs font-extrabold text-[#6E52B8] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Включить режим «1 поза»</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Hidden single shared file input bound to active card */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleUploadForPose(f, uploadTargetPose);
          e.target.value = '';
        }}
      />

      <WhiteBgRemoverModal
        isOpen={whiteBgOpen}
        sourceFile={bgFixState?.file ?? null}
        title={`Убрать фон для позы «${bgFixState ? POSE_GUIDE_META[bgFixState.pose].shortTitle : ''}»`}
        onClose={() => setWhiteBgOpen(false)}
        onApply={async (cleanedFile) => {
          const targetPose = bgFixState?.pose ?? uploadTargetPose;
          setWhiteBgOpen(false);
          setBgFixState(null);
          const check = await runTechnicalImageCheck(cleanedFile, 'character', {
            referenceBoundsList: collectSiblingBounds(targetPose),
          });
          await commitVerifiedPose(cleanedFile, targetPose, check);
        }}
      />
    </div>
  );
}
