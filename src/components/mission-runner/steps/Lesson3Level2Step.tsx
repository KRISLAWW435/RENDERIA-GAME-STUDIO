import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Coins,
  Crown,
  Image as ImageIcon,
  Maximize2,
  Pencil,
  Ruler,
  ShieldCheck,
  Sparkles,
  Target,
  Upload,
} from 'lucide-react';
import {
  BACKGROUND_PRESETS,
  resolvePresetAssetDataUrl,
  resolvePresetAssetDataUrlAsync,
} from '../../../assets/starterLibrary';
import { LESSON3_MAX_COINS, LESSON3_STAGE_REWARDS } from '../../../data/rewardsConfig';
import {
  appendBuildEvent,
  ensureLesson3CampaignLevels,
  ensureLesson3Level2FromLevel1,
} from '../../../storage/projectFactory';
import type {
  Lesson3QuestId,
  Project,
  RunnerLevelConfig,
  SaveStatus,
  TileCategory,
  TilemapCell,
} from '../../../types/project';
import { resolveEffectiveHeroConfig } from '../../../utils/heroConfig';
import {
  LEVEL2_LENGTH_PRESETS,
  LESSON3_STEP8_QUESTS,
  awardLesson3CoinsWithCap,
  evaluatePanoramaDimensions,
  getMission3CoinsEarned,
  resizeLevel2TilemapCols,
  resolveLevel2LengthPresetId,
} from '../../../utils/lesson3Prompts';
import { describeLevelGoalForChild, resolveLevelPrimaryGoal } from '../../../utils/lesson2MarkQuests';
import { uploadAndAssignLevelBackground } from '../../../utils/levelBackgroundUpload';
import { analyzePlatformerPassability } from '../../../utils/platformerPassability';
import { soundFx } from '../../../utils/soundFx';
import { getMarkSpriteKey } from '../../../utils/spriteAssets';
import { AssetBlobImage, SpriteImage } from '../../common/SpriteImage';
import {
  CustomObjectCreatorModal,
  type CustomMaterialCategory,
} from '../../game-builder/CustomObjectCreatorModal';
import { MissionConstructorPanel } from '../../game-builder/MissionConstructorPanel';
import { TilemapEditor } from '../../game-builder/TilemapEditor';
import { Lesson3SequentialStage } from './Lesson3SequentialStage';
import { Lesson3WarmupCard } from './Lesson3WarmupCard';

interface Lesson3Level2StepProps {
  project: Project;
  saveStatus?: SaveStatus;
  onSaveProjectNow?: () => Promise<void> | void;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
}

const REFLECTION_Q1_PRESETS = [
  'Новые платформы и маршрут',
  'Другой фон и атмосфера',
  'Свои бонусы, враги и атака',
];
const REFLECTION_Q2_PRESETS = [
  'Да, прошёл как задумал!',
  'Почти — хочу чуть подправить прыжки',
  'Нужно доработать пару мест',
];
const REFLECTION_Q3_PRESETS = [
  'Добавить секреты и бонусы',
  'Поэкспериментировать с врагами',
  'Сделать ещё один уровень',
];

export function Lesson3Level2Step({
  project,
  saveStatus,
  onSaveProjectNow,
  onUpdateProject,
}: Lesson3Level2StepProps) {
  const l3 = project.missions?.['mission-03']?.lesson3;
  const level2 = project.runnerGame.levels[1];
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingLevelIdx, setEditingLevelIdx] = useState(1);
  const [customCreatorOpen, setCustomCreatorOpen] = useState(false);
  const [customCreatorCategory, setCustomCreatorCategory] =
    useState<CustomMaterialCategory>('block');
  const [fullscreenRequestNonce, setFullscreenRequestNonce] = useState(0);
  const [externalBrush, setExternalBrush] = useState<{
    ref: string;
    category: TileCategory;
    kind: NonNullable<TilemapCell['kind']>;
    title: string;
    brushSpanCols?: number;
    nonce: number;
  } | null>(null);
  const [rewardToast, setRewardToast] = useState<string | null>(null);
  const [diffAnswer, setDiffAnswer] = useState(l3?.level2Reflection?.diffFromLevel1 || '');
  const [passedAnswer, setPassedAnswer] = useState(l3?.level2Reflection?.passedAsPlanned || '');
  const [improveAnswer, setImproveAnswer] = useState(l3?.level2Reflection?.nextImprovement || '');
  const [editingReflection, setEditingReflection] = useState(false);
  const [uploadingLevel3Bg, setUploadingLevel3Bg] = useState(false);
  const [level3BgError, setLevel3BgError] = useState<string | null>(null);
  const [level3PresetThumbs, setLevel3PresetThumbs] = useState<Record<string, string>>({});
  const level3BgInputRef = useRef<HTMLInputElement>(null);
  const rewardTimerRef = useRef<number | null>(null);

  const showToast = (msg: string) => {
    setRewardToast(msg);
    if (typeof window !== 'undefined') {
      if (rewardTimerRef.current !== null) {
        window.clearTimeout(rewardTimerRef.current);
      }
      rewardTimerRef.current = window.setTimeout(() => {
        setRewardToast(null);
        rewardTimerRef.current = null;
      }, 3600);
    }
  };

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && rewardTimerRef.current !== null) {
        window.clearTimeout(rewardTimerRef.current);
      }
    };
  }, []);

  const level3 = project.runnerGame.levels.length >= 3 ? project.runnerGame.levels[2] : undefined;

  useEffect(() => {
    if (!level3) return;
    let cancelled = false;
    const refs = Array.from(
      new Set([
        ...BACKGROUND_PRESETS.map((b) => b.ref),
        ...(level3.backgroundRef?.startsWith('preset:') ? [level3.backgroundRef] : []),
      ]),
    );
    void Promise.all(
      refs.map(async (ref) => [ref, await resolvePresetAssetDataUrlAsync(ref)] as const),
    ).then((entries) => {
      if (cancelled) return;
      const next: Record<string, string> = {};
      for (const [ref, url] of entries) {
        if (url) next[ref] = url;
      }
      setLevel3PresetThumbs(next);
    });
    return () => {
      cancelled = true;
    };
  }, [level3?.backgroundRef, Boolean(level3)]);

  // Ensure Level 2 exists safely via deep clone of Level 1 without overwriting Level 1
  useEffect(() => {
    if (project.runnerGame.levels.length >= 2 && project.runnerGame.levels[1]) return;
    onUpdateProject((prev) => {
      if (prev.runnerGame.levels.length >= 2 && prev.runnerGame.levels[1]) {
        return prev;
      }
      const prevM3 = prev.missions['mission-03'] ?? {
        missionId: 'mission-03',
        status: 'in_progress' as const,
        steps: {},
      };
      const ensured = ensureLesson3Level2FromLevel1(prev.runnerGame, {
        panoramaRef: prevM3.lesson3?.customPanoramaRef,
        panoramaAspect: prevM3.lesson3?.customPanoramaAspect,
      });
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          levels: ensured,
        },
        missions: {
          ...prev.missions,
          'mission-03': {
            ...prevM3,
            lesson3: {
              ...(prevM3.lesson3 || {}),
              level2Created: true,
            },
          },
        },
      };
    });
  }, [onUpdateProject, project.runnerGame.levels]);

  const currentLengthPresetId = useMemo(
    () => l3?.level2LengthPreset || resolveLevel2LengthPresetId(level2?.tilemap?.cols),
    [l3?.level2LengthPreset, level2?.tilemap?.cols],
  );
  const currentLengthSpec = useMemo(
    () =>
      LEVEL2_LENGTH_PRESETS.find((p) => p.id === currentLengthPresetId) ||
      LEVEL2_LENGTH_PRESETS[1],
    [currentLengthPresetId],
  );

  const heroCfg = useMemo(
    () => resolveEffectiveHeroConfig(project.runnerGame, 1),
    [project.runnerGame],
  );

  const passReport = useMemo(
    () =>
      level2?.tilemap
        ? analyzePlatformerPassability(level2.tilemap, level2, { gameplay: heroCfg })
        : null,
    [level2, heroCfg],
  );

  const panoramaAssetMeta = useMemo(() => {
    const bgRef = level2?.backgroundRef || l3?.customPanoramaRef || '';
    if (!bgRef.startsWith('blob:')) return null;
    const id = bgRef.slice(5);
    return project.assets.find((a) => a.assetId === id) ?? null;
  }, [level2?.backgroundRef, l3?.customPanoramaRef, project.assets]);

  const panoramaFit = useMemo(() => {
    if (!level2) return null;
    const presetAspect =
      level2.panoramicAspectPreset || l3?.customPanoramaAspect || '4:1';
    if (panoramaAssetMeta?.width && panoramaAssetMeta?.height) {
      return evaluatePanoramaDimensions(
        panoramaAssetMeta.width,
        panoramaAssetMeta.height,
        presetAspect,
        level2,
      );
    }
    const cols = level2.tilemap?.cols ?? currentLengthSpec.cols;
    const recAspect = currentLengthSpec.recommendedPanoramaAspect;
    const isShorter =
      (cols >= 58 && presetAspect !== '8:1') ||
      (cols >= 44 && presetAspect === '21:9');
    return isShorter
      ? {
          ok: true,
          isNarrowWarning: true,
          isEndsEarlyWarning: true,
          isTooWideWarning: false,
          aspectRatio: 0,
          renderedWidthAt540: 0,
          routeCoveragePct: 72,
          excessWidthPx: 0,
          message: `Для выбранной длины (${cols} кл.) лучше подойдёт формат панорамы ${recAspect}, чтобы фон не закончился раньше финиша.`,
        }
      : {
          ok: true,
          isNarrowWarning: false,
          isEndsEarlyWarning: false,
          isTooWideWarning: false,
          aspectRatio: 0,
          renderedWidthAt540: 0,
          routeCoveragePct: 100,
          excessWidthPx: 0,
          message: `Ширина панорамы (${presetAspect}) хорошо подходит к длине Уровня 2 (${cols} кл.).`,
        };
  }, [level2, l3?.customPanoramaAspect, panoramaAssetMeta, currentLengthSpec]);

  const questEval = useMemo(() => {
    const cells = level2?.tilemap?.cells ?? [];
    const decorCells = level2?.tilemap?.decorCells ?? [];
    const goalConfigured = Boolean(l3?.level2GoalConfigured || level2?.primaryGoal);
    const lengthChosen = Boolean(
      l3?.level2LengthPreset || (level2?.tilemap?.cols && level2.tilemap.cols >= 24),
    );
    const routeBuilt = Boolean(passReport?.portalReachable);
    const challengesAdded = Boolean(
      l3?.level2Edited ||
        cells.some(
          (c) =>
            c.kind === 'collectible' ||
            c.kind === 'hazard' ||
            c.kind === 'enemy' ||
            c.kind === 'spring' ||
            c.kind === 'checkpoint',
        ) ||
        decorCells.length > 0,
    );
    const playtestDone = Boolean(l3?.level2PlaytestCompleted || l3?.level2Verified);

    const statusById: Record<
      'l3_s8_goal' | 'l3_s8_length' | 'l3_s8_route' | 'l3_s8_challenges' | 'l3_s8_playtest',
      boolean
    > = {
      l3_s8_goal: goalConfigured,
      l3_s8_length: lengthChosen,
      l3_s8_route: routeBuilt,
      l3_s8_challenges: challengesAdded,
      l3_s8_playtest: playtestDone,
    };

    const completedIds: Lesson3QuestId[] = LESSON3_STEP8_QUESTS.filter(
      (q) => statusById[q.id],
    ).map((q) => q.id);

    const activeQuest =
      LESSON3_STEP8_QUESTS.find((q) => !statusById[q.id]) ??
      LESSON3_STEP8_QUESTS[LESSON3_STEP8_QUESTS.length - 1];

    return {
      statusById,
      completedIds,
      completedCount: completedIds.length,
      allDone: Boolean(l3?.level2Saved && playtestDone),
      activeQuest,
    };
  }, [level2, l3, passReport?.portalReachable]);

  const lesson3CoinsEarned = getMission3CoinsEarned(project.coins);

  const awardStageReward = (
    prev: Project,
    rewardKey: keyof typeof LESSON3_STAGE_REWARDS,
  ): { coins: Project['coins']; awarded: number } => {
    const spec = LESSON3_STAGE_REWARDS[rewardKey];
    const { wallet, awarded } = awardLesson3CoinsWithCap(
      prev.coins,
      spec.amount,
      spec.reason,
      spec.id,
      'm3-s6-level2',
    );
    return { coins: wallet, awarded };
  };

  const handleUpdateLevelAt = (
    targetIdx: number,
    patch: Partial<RunnerLevelConfig>,
    eventLabel?: string,
    eventDetail?: string,
  ) => {
    let gainedReward = 0;
    onUpdateProject((prev) => {
      const nextLevels = prev.runnerGame.levels.map((lvl, idx) =>
        idx === targetIdx ? { ...lvl, ...patch } : lvl,
      );
      if (targetIdx !== 1) {
        return {
          ...prev,
          runnerGame: {
            ...prev.runnerGame,
            levels: nextLevels,
          },
          ...(eventLabel
            ? { buildEvents: appendBuildEvent(prev.buildEvents, eventLabel, eventDetail || '') }
            : {}),
        };
      }
      const prevM3 = prev.missions['mission-03'] ?? {
        missionId: 'mission-03',
        status: 'in_progress' as const,
        steps: {},
      };
      const prevL3 = prevM3.lesson3 || {};
      let nextCoins = prev.coins;
      const shouldAwardGoal = Boolean(patch.primaryGoal && !prevL3.level2GoalConfigured);
      if (shouldAwardGoal) {
        const res = awardStageReward(prev, 'goalParams');
        nextCoins = res.coins;
        gainedReward = res.awarded;
      }

      return {
        ...prev,
        coins: nextCoins,
        runnerGame: {
          ...prev.runnerGame,
          levels: nextLevels,
        },
        missions: {
          ...prev.missions,
          'mission-03': {
            ...prevM3,
            lesson3: {
              ...prevL3,
              level2Edited: true,
              ...(patch.primaryGoal ? { level2GoalConfigured: true } : {}),
            },
          },
        },
        ...(eventLabel
          ? { buildEvents: appendBuildEvent(prev.buildEvents, eventLabel, eventDetail || '') }
          : {}),
      };
    });
    if (gainedReward > 0) {
      soundFx.playSuccess();
      showToast(`+${gainedReward} ReCoins за настройку цели Уровня 2!`);
    }
  };

  const handleUpdateLevel2 = (
    patch: Partial<RunnerLevelConfig>,
    eventLabel?: string,
    eventDetail?: string,
  ) => handleUpdateLevelAt(1, patch, eventLabel, eventDetail);

  const handleSelectLengthPreset = (presetId: 'short' | 'standard' | 'long') => {
    const preset = LEVEL2_LENGTH_PRESETS.find((p) => p.id === presetId);
    if (!preset || !level2?.tilemap) return;
    soundFx.playClick();
    let gainedReward = 0;
    onUpdateProject((prev) => {
      const prevLvl2 = prev.runnerGame.levels[1];
      if (!prevLvl2?.tilemap) return prev;
      const resizedMap = resizeLevel2TilemapCols(
        prevLvl2.tilemap,
        preset.cols,
        prevLvl2.themeId,
      );
      const nextLevels = prev.runnerGame.levels.map((lvl, idx) =>
        idx === 1 ? { ...lvl, tilemap: resizedMap } : lvl,
      );
      const prevM3 = prev.missions['mission-03'] ?? {
        missionId: 'mission-03',
        status: 'in_progress' as const,
        steps: {},
      };
      const prevL3 = prevM3.lesson3 || {};
      let nextCoins = prev.coins;
      if (prevL3.level2GoalConfigured) {
        const res = awardStageReward(prev, 'goalParams');
        nextCoins = res.coins;
        gainedReward = res.awarded;
      }
      return {
        ...prev,
        coins: nextCoins,
        runnerGame: {
          ...prev.runnerGame,
          levels: nextLevels,
        },
        missions: {
          ...prev.missions,
          'mission-03': {
            ...prevM3,
            lesson3: {
              ...prevL3,
              level2LengthPreset: preset.id,
              level2Edited: true,
            },
          },
        },
        buildEvents: appendBuildEvent(
          prev.buildEvents,
          `Длина Уровня 2: ${preset.title} (${preset.cols} кл.)`,
          'Уровень 1 сохранён без изменений.',
        ),
      };
    });
    if (gainedReward > 0) {
      soundFx.playSuccess();
      showToast(`+${gainedReward} ReCoins за параметры Уровня 2!`);
    }
  };

  const handleConfirmGoalAndParams = () => {
    soundFx.playSuccess();
    let gained = 0;
    onUpdateProject((prev) => {
      const prevM3 = prev.missions['mission-03'] ?? {
        missionId: 'mission-03',
        status: 'in_progress' as const,
        steps: {},
      };
      const prevL3 = prevM3.lesson3 || {};
      const res = awardStageReward(prev, 'goalParams');
      gained = res.awarded;
      return {
        ...prev,
        coins: res.coins,
        missions: {
          ...prev.missions,
          'mission-03': {
            ...prevM3,
            lesson3: {
              ...prevL3,
              level2GoalConfigured: true,
              level2LengthPreset:
                prevL3.level2LengthPreset ||
                resolveLevel2LengthPresetId(prev.runnerGame.levels[1]?.tilemap?.cols),
            },
          },
        },
      };
    });
    if (gained > 0) {
      showToast(`+${gained} ReCoins за выбор цели и длины уровня!`);
    } else {
      showToast('Цель и длина Уровня 2 сохранены!');
    }
  };

  const handleStartBuildingFullscreen = async () => {
    soundFx.playClick();
    let gained = 0;
    onUpdateProject((prev) => {
      const prevM3 = prev.missions['mission-03'] ?? {
        missionId: 'mission-03',
        status: 'in_progress' as const,
        steps: {},
      };
      const prevL3 = prevM3.lesson3 || {};
      const res = awardStageReward(prev, 'goalParams');
      gained = res.awarded;
      return {
        ...prev,
        coins: res.coins,
        missions: {
          ...prev.missions,
          'mission-03': {
            ...prevM3,
            lesson3: {
              ...prevL3,
              level2GoalConfigured: true,
              level2LengthPreset:
                prevL3.level2LengthPreset ||
                resolveLevel2LengthPresetId(prev.runnerGame.levels[1]?.tilemap?.cols),
            },
          },
        },
      };
    });
    if (gained > 0) {
      showToast(`+${gained} ReCoins! Начинаем строительство Уровня 2.`);
    }
    try {
      await onSaveProjectNow?.();
    } catch {
      // Saving best-effort before opening fullscreen editor
    }
    setEditingLevelIdx(1);
    setEditorOpen(true);
    setFullscreenRequestNonce((n) => n + 1);
  };

  const handleMarkLevel2Saved = () => {
    let gained = 0;
    onUpdateProject((prev) => {
      const prevM3 = prev.missions['mission-03'] ?? {
        missionId: 'mission-03',
        status: 'in_progress' as const,
        steps: {},
      };
      const prevL3 = prevM3.lesson3 || {};
      let nextCoins = prev.coins;
      if (prevL3.level2Edited) {
        const res = awardStageReward(prev, 'level2Save');
        nextCoins = res.coins;
        gained = res.awarded;
      }
      return {
        ...prev,
        coins: nextCoins,
        missions: {
          ...prev.missions,
          'mission-03': {
            ...prevM3,
            lesson3: {
              ...prevL3,
              level2Saved: true,
            },
          },
        },
      };
    });
    if (gained > 0) {
      soundFx.playSuccess();
      showToast(`+${gained} ReCoins! Уровень 2 сохранён.`);
    }
  };

  const handlePlaytestSessionEnded = (info: { completed: boolean }) => {
    let gainedPlaytest = 0;
    let gainedSave = 0;
    let firstUnlock = false;
    onUpdateProject((prev) => {
      const prevM3 = prev.missions['mission-03'] ?? {
        missionId: 'mission-03',
        status: 'in_progress' as const,
        steps: {},
      };
      const prevL3 = prevM3.lesson3 || {};
      firstUnlock = !prevL3.level2FreeBuildUnlocked;

      let nextCoins = prev.coins;
      if (prevL3.level2Edited) {
        const saveRes = awardLesson3CoinsWithCap(
          nextCoins,
          LESSON3_STAGE_REWARDS.level2Save.amount,
          LESSON3_STAGE_REWARDS.level2Save.reason,
          LESSON3_STAGE_REWARDS.level2Save.id,
          'm3-s6-level2',
        );
        nextCoins = saveRes.wallet;
        gainedSave = saveRes.awarded;
      }
      const playRes = awardLesson3CoinsWithCap(
        nextCoins,
        LESSON3_STAGE_REWARDS.playtestComplete.amount,
        LESSON3_STAGE_REWARDS.playtestComplete.reason,
        LESSON3_STAGE_REWARDS.playtestComplete.id,
        'm3-s6-level2',
      );
      nextCoins = playRes.wallet;
      gainedPlaytest = playRes.awarded;

      return {
        ...prev,
        coins: nextCoins,
        missions: {
          ...prev.missions,
          'mission-03': {
            ...prevM3,
            lesson3: {
              ...prevL3,
              level2Saved: Boolean(prevL3.level2Saved || prevL3.level2Edited),
              level2PlaytestLaunched: true,
              level2PlaytestCompleted: true,
              level2FreeBuildUnlocked: true,
              level2Verified: Boolean(prevL3.level2Verified || info.completed),
            },
          },
        },
      };
    });
    const totalGained = gainedPlaytest + gainedSave;
    if (totalGained > 0) {
      soundFx.playSuccess();
      showToast(`+${totalGained} ReCoins за проверку Уровня 2! Свободное строительство открыто!`);
    } else if (firstUnlock) {
      soundFx.playSuccess();
      showToast('Отлично! Свободное строительство открыто — можешь улучшать игру без ограничений.');
    }
  };

  const handleSaveReflection = (skipped = false) => {
    soundFx.playClick();
    onUpdateProject((prev) => {
      const prevM3 = prev.missions['mission-03'] ?? {
        missionId: 'mission-03',
        status: 'in_progress' as const,
        steps: {},
      };
      return {
        ...prev,
        missions: {
          ...prev.missions,
          'mission-03': {
            ...prevM3,
            lesson3: {
              ...(prevM3.lesson3 || {}),
              level2Reflection: {
                diffFromLevel1: diffAnswer.trim() || undefined,
                passedAsPlanned: passedAnswer.trim() || undefined,
                nextImprovement: improveAnswer.trim() || undefined,
                skipped,
                savedAt: new Date().toISOString(),
              },
            },
          },
        },
      };
    });
    setEditingReflection(false);
    showToast(skipped ? 'Вопросы скрыты — можешь продолжить работу.' : 'Ответы сохранены в проект!');
  };

  const handleAddBossLevel3 = () => {
    soundFx.playSuccess();
    onUpdateProject((prev) => ({
      ...prev,
      runnerGame: {
        ...prev.runnerGame,
        levels: ensureLesson3CampaignLevels(prev.runnerGame),
      },
      buildEvents: appendBuildEvent(
        prev.buildEvents,
        'Добавлен Уровень 3 · Арена босса',
        'Уровни 1 и 2 сохранены без изменений.',
      ),
    }));
    setEditingLevelIdx(2);
    showToast(
      'Уровень 3 · Арена босса добавлен! Открой его в редакторе или загрузи фоновую картинку.',
    );
  };

  const handleOpenLevel3Editor = async () => {
    soundFx.playClick();
    try {
      await onSaveProjectNow?.();
    } catch {
      // Best-effort save before opening editor
    }
    setEditingLevelIdx(2);
    setEditorOpen(true);
    setFullscreenRequestNonce((n) => n + 1);
  };

  const handleUploadLevel3Bg = async (file: File) => {
    setUploadingLevel3Bg(true);
    setLevel3BgError(null);
    try {
      const res = await uploadAndAssignLevelBackground({
        project,
        levelIndex: 2,
        file,
        onUpdateProject,
      });
      if (!res.ok) {
        setLevel3BgError(res.error || 'Не удалось загрузить фоновую картинку.');
        return;
      }
      soundFx.playSuccess();
      showToast(
        res.isPanorama
          ? `Панорама «${res.label}» установлена на фон Уровня 3!`
          : `Фон «${res.label}» установлен для Уровня 3!`,
      );
    } catch {
      setLevel3BgError('Не удалось загрузить картинку. Попробуй PNG, JPG или WEBP.');
    } finally {
      setUploadingLevel3Bg(false);
    }
  };

  const handleSelectLevel3Bg = (ref: string, label: string, isPanorama?: boolean) => {
    soundFx.playClick();
    handleUpdateLevelAt(
      2,
      {
        backgroundRef: ref,
        backgroundScrollMode: isPanorama ? 'panorama' : 'auto',
      },
      'Фон Уровня 3 обновлён',
      `Выбран фон «${label}».`,
    );
    showToast(`Фон «${label}» установлен для Уровня 3!`);
  };

  if (!level2) {
    return (
      <div className="p-6 rounded-2xl border border-[#DFE9E7] bg-white text-sm text-[#4C656C]">
        Подготавливаем Уровень 2...
      </div>
    );
  }

  const primaryGoalSummary = describeLevelGoalForChild(
    resolveLevelPrimaryGoal(level2, project.runnerGame.gameRules),
  );
  const hasSavedReflection = Boolean(
    l3?.level2Reflection?.savedAt && !l3?.level2Reflection?.skipped,
  );
  const reflectionVisible = Boolean(
    l3?.level2PlaytestCompleted &&
      !l3?.level2Reflection?.skipped &&
      (!l3?.level2Reflection?.savedAt || editingReflection),
  );
  const freeBuildUnlocked = Boolean(l3?.level2FreeBuildUnlocked);
  const warmupSolved = Boolean(
    l3?.warmupAnswers?.['m3-s6-level2']?.solved ||
      l3?.level2Edited ||
      l3?.level2PlaytestCompleted ||
      freeBuildUnlocked,
  );
  const setupConfirmed = Boolean(
    l3?.level2GoalConfigured ||
      l3?.level2LengthPreset ||
      l3?.level2Edited ||
      freeBuildUnlocked,
  );

  const customAssetReadiness = [
    {
      id: 'attack',
      label: 'Атака героя',
      ready: Boolean(project.runnerGame.character.poses.attack),
    },
    {
      id: 'platform',
      label: 'Своя платформа',
      ready: Boolean(l3?.customPlatformRef),
    },
    {
      id: 'bonus',
      label: 'Свой бонус',
      ready: Boolean(l3?.customBonusRef),
    },
    {
      id: 'decor',
      label: 'Свой декор',
      ready: Boolean(l3?.customDecorRef),
    },
    {
      id: 'panorama',
      label: 'Панорама',
      ready: Boolean(l3?.customPanoramaRef || level2?.backgroundRef),
    },
    {
      id: 'sound',
      label: 'Музыка и атака SFX',
      ready: Boolean(
        l3?.soundMusicSelected ||
          l3?.soundAttackSelected ||
          project.runnerGame.audio.gameplayMusicId,
      ),
    },
  ];

  return (
    <div className="space-y-5" data-testid="lesson3-level2-step">
      <Lesson3WarmupCard
        project={project}
        stepId="m3-s6-level2"
        onUpdateProject={onUpdateProject}
      />

      {/* 1. Mark Intro + 3-Level Progression Diagram + Length & Goal Setup */}
      <Lesson3SequentialStage
        unlocked={warmupSolved}
        completed={setupConfirmed}
        testId="lesson3-level2-setup-stage"
        lockHint="Сначала ответь на вопрос разминки вверху — и откроется настройка длины и цели Уровня 2."
      >
      <div className="space-y-5">
      <div className="rounded-3xl border border-[#20B5A7]/45 bg-gradient-to-br from-[#F4FBF9] via-white to-[#F7F4FD] p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <div className="w-20 h-20 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/35 overflow-hidden shrink-0 flex items-end justify-center">
            <SpriteImage
              spriteKey={getMarkSpriteKey(freeBuildUnlocked ? 'celebrating' : 'explaining')}
              alt="Марк объясняет устройство Уровня 2"
              className="w-full h-full object-contain object-bottom"
            />
          </div>
          <div className="flex-1 min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#168E86]">
                Связь между уровнями игры
              </span>
              <span
                data-testid="lesson3-coins-meter"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#FFFDF4] border border-[#F3C54A]/80 text-xs font-extrabold text-[#7D5700] tabular-nums"
              >
                <Coins className="w-3.5 h-3.5 text-[#D97706]" />
                <span>
                  Урок 3: {lesson3CoinsEarned} / {LESSON3_MAX_COINS} ReCoins
                </span>
              </span>
            </div>
            <p className="text-sm text-[#263D45] font-medium leading-relaxed">
              «Ты уже создал первый уровень и научил героя двигаться. Теперь приключение продолжается! В настоящей игре каждый следующий уровень открывает что-то новое. Используй свои новые способности и предметы, чтобы придумать более интересный маршрут».
            </p>
          </div>
        </div>

        {/* 3-Level Visual Schema (Level 3 clearly marked as future example) */}
        <div
          className="grid grid-cols-1 md:grid-cols-3 gap-3"
          data-testid="level-progression-schema"
        >
          <div className="rounded-2xl border border-[#C6E8E3] bg-white p-3.5 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#168E86]">
                Уровень 1
              </span>
              <span className="text-[11px] font-bold text-[#116E67]">Готов</span>
            </div>
            <div className="font-display font-extrabold text-sm text-[#263D45]">
              Знакомство
            </div>
            <p className="text-xs text-[#4C656C] leading-snug">
              Первые прыжки, простые испытания и знакомство с героем. Уровень 1 остаётся нетронутым.
            </p>
          </div>

          <div className="rounded-2xl border-2 border-[#20B5A7] bg-[#EAF8F6]/60 p-3.5 space-y-1 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#116E67]">
                Уровень 2
              </span>
              <span className="text-[11px] font-extrabold text-[#168E86]">Сейчас собираем</span>
            </div>
            <div className="font-display font-extrabold text-sm text-[#263D45]">
              Новое приключение
            </div>
            <p className="text-xs text-[#263D45] leading-snug">
              Широкая панорама, новые способности атаки, свои платформы, бонусы и интересный маршрут.
            </p>
          </div>

          <div className="rounded-2xl border border-dashed border-[#C7BDF0] bg-[#F9F7FD] p-3.5 space-y-1 opacity-90">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#6E52B8]">
                Уровень 3
              </span>
              <span className="text-[10px] font-bold text-[#6E52B8]">Пример на будущее</span>
            </div>
            <div className="font-display font-extrabold text-sm text-[#263D45]">
              Большое испытание
            </div>
            <p className="text-xs text-[#667D82] leading-snug">
              Показан как пример развития игры. В этом уроке его делать не нужно — можно попробовать позже!
            </p>
          </div>
        </div>
      </div>

      {rewardToast && (
        <div
          data-testid="lesson3-level2-toast"
          className="px-4 py-2.5 rounded-2xl bg-[#FFFDF4] border border-[#F3C54A] text-xs font-extrabold text-[#7D5700] flex items-center gap-2 shadow-2xs"
        >
          <Sparkles className="w-4 h-4 text-[#D97706] shrink-0" />
          <span>{rewardToast}</span>
        </div>
      )}

      {/* 2. Level 2 Length & Goal Setup BEFORE Editor */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Length Selector */}
        <div
          className="rounded-3xl border border-[#DFE9E7] bg-white p-4 sm:p-5 space-y-3"
          data-testid="level2-length-selector"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#168E86]">
              <Ruler className="w-4 h-4 shrink-0" />
              <span>1. Длина Уровня 2</span>
            </div>
            <span className="text-xs font-extrabold text-[#263D45] tabular-nums">
              Сейчас: {level2.tilemap?.cols ?? 48} клеток
            </span>
          </div>
          <p className="text-xs text-[#4C656C] leading-snug">
            Выбери размер маршрута до открытия редактора — карта автоматически подстроится, не затрагивая Уровень 1.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {LEVEL2_LENGTH_PRESETS.map((preset) => {
              const active = currentLengthPresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`level2-length-${preset.id}`}
                  onClick={() => handleSelectLengthPreset(preset.id)}
                  className={`p-3 rounded-2xl border text-left cursor-pointer transition-all space-y-1 ${
                    active
                      ? 'bg-[#EAF8F6] border-2 border-[#20B5A7] shadow-2xs'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-display font-extrabold text-xs text-[#263D45]">
                      {preset.title}
                    </span>
                  </div>
                  <div className="text-[11px] font-bold text-[#168E86] tabular-nums">
                    {preset.cols} клеток{preset.recommended ? ' · Рекомендуем' : ''}
                  </div>
                  <div className="text-[11px] text-[#667D82] leading-snug">
                    {preset.subtitle.replace(/^\d+\s*клеток\s*—\s*/i, '')}
                  </div>
                </button>
              );
            })}
          </div>

          {panoramaFit && (
            <div
              data-testid="level2-panorama-fit-note"
              className={`p-3 rounded-2xl border text-xs flex items-start gap-2 ${
                panoramaFit.isEndsEarlyWarning || panoramaFit.isNarrowWarning
                  ? 'bg-[#FFF8EB] border-[#F3C54A] text-[#8A5300]'
                  : 'bg-[#F4FBF9] border-[#C6E8E3] text-[#116E67]'
              }`}
            >
              {panoramaFit.isEndsEarlyWarning || panoramaFit.isNarrowWarning ? (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#D97706]" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#168E86]" />
              )}
              <span className="leading-snug font-medium">{panoramaFit.message}</span>
            </div>
          )}
        </div>

        {/* Engine-Supported Goal Selector */}
        <div
          className="rounded-3xl border border-[#DFE9E7] bg-white p-4 sm:p-5 space-y-3"
          data-testid="level2-goal-selector"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#168E86]">
              <Target className="w-4 h-4 shrink-0" />
              <span>2. Цель Уровня 2</span>
            </div>
            <span className="text-[11px] font-bold text-[#4C656C] truncate max-w-[210px]">
              {primaryGoalSummary}
            </span>
          </div>
          <p className="text-xs text-[#4C656C] leading-snug">
            Выбери одно из правил победы, которые реально проверяет движок игры. Цель можно изменить и потом прямо в редакторе.
          </p>

          <div className="max-h-[340px] overflow-y-auto pr-1">
            <MissionConstructorPanel
              project={project}
              level={level2}
              rules={project.runnerGame.gameRules}
              simplifiedLesson2={false}
              hideBossGoal
              compact
              onChangePrimaryGoal={(nextGoal) =>
                handleUpdateLevel2(
                  { primaryGoal: nextGoal },
                  'Изменена цель Уровня 2',
                  describeLevelGoalForChild(nextGoal),
                )
              }
              onConfirmGoal={handleConfirmGoalAndParams}
            />
          </div>
        </div>
      </div>

      {/* 2B. Lesson 3 Custom Assets Readiness Strip */}
      <div
        data-testid="lesson3-assets-readiness-strip"
        className="rounded-2xl border border-[#DFE9E7] bg-white p-4 space-y-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[#168E86]">
            Твои заготовки Урока 3 для Уровня 2
          </div>
          <span className="text-[11px] font-bold text-[#4C656C]">
            Готово: {customAssetReadiness.filter((i) => i.ready).length} из{' '}
            {customAssetReadiness.length}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {customAssetReadiness.map((item) => (
            <span
              key={item.id}
              className={`px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 ${
                item.ready
                  ? 'bg-[#EAF8F6] border-[#20B5A7]/50 text-[#116E67]'
                  : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#667D82]'
              }`}
            >
              {item.ready ? (
                <Check className="w-3.5 h-3.5 text-[#168E86] shrink-0" />
              ) : (
                <span className="w-1.5 h-1.5 rounded-full bg-[#9EB2B6]" />
              )}
              <span>{item.label}</span>
            </span>
          ))}
        </div>
      </div>

      {!setupConfirmed && (
        <div className="rounded-2xl border border-[#20B5A7]/40 bg-[#F4FBF9] p-4 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs sm:text-sm font-bold text-[#116E67]">
            Выбери длину уровня или подтверди текущие настройки, чтобы открыть строительство:
          </span>
          <button
            type="button"
            data-testid="level2-confirm-setup-btn"
            onClick={handleConfirmGoalAndParams}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer shadow-xs"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Подтвердить длину и цель Уровня 2</span>
          </button>
        </div>
      )}
      </div>
      </Lesson3SequentialStage>

      {/* 3. 5 Non-Blocking Quests + Primary CTA "Начать строительство" */}
      <Lesson3SequentialStage
        unlocked={warmupSolved && setupConfirmed}
        completed={Boolean(freeBuildUnlocked)}
        testId="lesson3-level2-build-stage"
        lockHint="Сначала выбери длину карты или нажми кнопку подтверждения параметров выше — тогда откроется кнопка строительства Уровня 2."
      >
      <div className="rounded-3xl border border-[#20B5A7]/45 bg-gradient-to-r from-[#F4FBF9] via-white to-[#F7F4FD] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-extrabold text-[#168E86]">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>
              Путь создания Уровня 2 · Выполнено {questEval.completedCount} из{' '}
              {LESSON3_STEP8_QUESTS.length}
            </span>
          </div>
          <div className="text-[11px] font-bold text-[#4C656C]">
            Нет строгих норм по числу блоков, декора или врагов — строй по своему замыслу!
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
          {LESSON3_STEP8_QUESTS.map((q) => {
            const done = questEval.statusById[q.id];
            const isCurrent = questEval.activeQuest.id === q.id && !questEval.allDone;
            return (
              <div
                key={q.id}
                data-testid={`step8-quest-${q.id}`}
                data-done={done ? 'true' : 'false'}
                className={`p-2.5 rounded-2xl border text-xs space-y-1 transition-colors ${
                  done
                    ? 'bg-[#EAF8F6] border-[#20B5A7]/60 text-[#116E67]'
                    : isCurrent
                      ? 'bg-[#F5F2FC] border-[#9679DD] text-[#263D45]'
                      : 'bg-white border-[#DFE9E7] text-[#4C656C]'
                }`}
              >
                <div className="flex items-center justify-between gap-1 font-extrabold">
                  <span>Шаг {q.order}</span>
                  <span>{done ? '✓' : '•'}</span>
                </div>
                <div className="font-bold leading-snug text-[#263D45]">{q.title}</div>
              </div>
            );
          })}
        </div>

        {/* Main CTA Row */}
        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-between gap-3 rounded-2xl bg-white border border-[#DFE9E7] p-3.5">
          <div className="space-y-0.5 min-w-0 flex-1">
            <div className="font-display font-extrabold text-sm text-[#263D45]">
              {freeBuildUnlocked
                ? 'Свободное строительство открыто!'
                : l3?.level2Saved
                  ? 'Уровень 2 сохранён — осталось проверить его в игре!'
                  : 'Всё готово к сборке Уровня 2'}
            </div>
            <p className="text-xs text-[#4C656C] leading-snug">
              {freeBuildUnlocked
                ? 'Уровень 2 пройден и проверен! Теперь можно смело улучшать любые детали, добавлять испытания и делиться игрой.'
                : `Текущий совет Марка: ${questEval.activeQuest.hint}`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="start-level2-building-btn"
              onClick={handleStartBuildingFullscreen}
              className="btn-game btn-game-primary min-h-[44px] px-5 py-2 text-xs sm:text-sm whitespace-nowrap inline-flex items-center gap-2"
            >
              <Maximize2 className="w-4 h-4 shrink-0" />
              <span>
                {l3?.level2Edited ? 'Продолжить строительство' : 'Начать строительство'}
              </span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </div>
        </div>
      </div>
      </Lesson3SequentialStage>

      {/* 4. Free Building Celebration & Optional Level 3 Unlock (ONLY after Playtest completes) */}
      {freeBuildUnlocked && (
        <div className="space-y-3">
          <div
            data-testid="level2-free-build-banner"
            className="rounded-3xl border-2 border-[#20B5A7]/50 bg-[#EAF8F6]/70 p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
          >
            <div className="space-y-1">
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#116E67] inline-flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#D97706]" />
                <span>Режим свободного строительства открыт</span>
              </div>
              <p className="text-xs sm:text-sm text-[#263D45] leading-snug">
                Молодец! Уровень 2 создан, сохранён и проверен в игре. Можешь доработать маршрут или переходить к финалу Урока 3.
              </p>
            </div>

            {project.runnerGame.levels.length < 3 && (
              <button
                type="button"
                data-testid="add-boss-level3-btn"
                onClick={handleAddBossLevel3}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-[#9679DD]/60 bg-white hover:bg-[#F5F2FC] text-xs font-extrabold text-[#6E52B8] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Crown className="w-3.5 h-3.5" />
                <span>Попробовать Уровень 3 (Босс)</span>
              </button>
            )}
          </div>

          {level3 && (() => {
            const customBgs = project.assets
              .filter((a) => a.purpose === 'background')
              .map((a) => ({
                ref: `blob:${a.assetId}`,
                label: a.label || 'Загруженный фон',
                isPanorama: Boolean(a.width && a.height && a.width / a.height >= 2.0),
              }));
            if (
              l3?.customPanoramaRef &&
              !customBgs.some((b) => b.ref === l3.customPanoramaRef)
            ) {
              customBgs.unshift({
                ref: l3.customPanoramaRef,
                label: 'Твоя панорама (Шаг 6)',
                isPanorama: true,
              });
            }
            const activeWorldTheme =
              level3.themeId || level2?.themeId || project.runnerGame.levels[0]?.themeId;
            const matchedWorldBgs = BACKGROUND_PRESETS.filter(
              (b) => b.themeId === activeWorldTheme,
            );
            const quickPresetBgs =
              matchedWorldBgs.length > 0 ? matchedWorldBgs : BACKGROUND_PRESETS;
            const activeBgRef = level3.backgroundRef || '';
            const activeBgLabel =
              customBgs.find((b) => b.ref === activeBgRef)?.label ||
              BACKGROUND_PRESETS.find((b) => b.ref === activeBgRef)?.title ||
              'Стандартный фон арены';
            const activeBgPresetUrl = activeBgRef.startsWith('preset:')
              ? level3PresetThumbs[activeBgRef] || resolvePresetAssetDataUrl(activeBgRef)
              : '';

            return (
              <div
                data-testid="lesson3-boss-level3-panel"
                className="rounded-3xl border-2 border-[#9679DD]/50 bg-gradient-to-br from-[#F7F4FD] to-white p-4 sm:p-5 space-y-4"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                    <div className="w-28 sm:w-36 aspect-video rounded-2xl overflow-hidden border-2 border-[#C8B9EE] bg-[#132933] shrink-0">
                      {activeBgRef.startsWith('blob:') ? (
                        <AssetBlobImage
                          projectId={project.projectId}
                          assetId={activeBgRef.slice(5)}
                          alt={activeBgLabel}
                          className="w-full h-full object-cover"
                        />
                      ) : activeBgPresetUrl ? (
                        <img
                          src={activeBgPresetUrl}
                          alt={activeBgLabel}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[11px] font-bold text-slate-300">
                          Без фона
                        </div>
                      )}
                    </div>

                    <div className="space-y-1 min-w-0">
                      <div className="text-xs font-extrabold uppercase tracking-wider text-[#6E52B8] inline-flex items-center gap-1.5">
                        <Crown className="w-3.5 h-3.5" />
                        <span>{level3.name || 'Уровень 3 · Арена босса'}</span>
                      </div>
                      <div className="text-xs sm:text-sm font-extrabold text-[#263D45] truncate">
                        Фон арены: {activeBgLabel}
                      </div>
                      <p className="text-xs text-[#4C656C] leading-snug">
                        Загрузи свою фоновую картинку для 3 уровня, выбери готовый фон ниже или открой вкладку «Фон» прямо в редакторе.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <input
                      ref={level3BgInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      data-testid="level3-bg-upload-input"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleUploadLevel3Bg(f);
                        e.currentTarget.value = '';
                      }}
                    />
                    <button
                      type="button"
                      data-testid="level3-upload-bg-btn"
                      disabled={uploadingLevel3Bg}
                      onClick={() => level3BgInputRef.current?.click()}
                      className="min-h-[42px] px-4 py-2 rounded-xl border-2 border-[#20B5A7]/50 bg-white hover:bg-[#EAF8F6] text-xs font-extrabold text-[#116E67] inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60"
                    >
                      <Upload className="w-4 h-4 shrink-0" />
                      <span>
                        {uploadingLevel3Bg ? 'Загружаем фон...' : 'Загрузить фон для 3 уровня'}
                      </span>
                    </button>
                    <button
                      type="button"
                      data-testid="open-level3-editor-btn"
                      onClick={handleOpenLevel3Editor}
                      className="btn-game btn-game-primary min-h-[42px] px-4 py-2 text-xs whitespace-nowrap inline-flex items-center gap-1.5"
                    >
                      <Maximize2 className="w-4 h-4 shrink-0" />
                      <span>Открыть Уровень 3 в редакторе</span>
                    </button>
                  </div>
                </div>

                {level3BgError && (
                  <div className="p-2.5 rounded-xl bg-[#FFF3EF] border border-[#F28C69] text-xs font-bold text-[#B54325]">
                    {level3BgError}
                  </div>
                )}

                <div className="space-y-2">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#667D82] inline-flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-[#6E52B8]" />
                    <span>Быстрый выбор фона для Уровня 3</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2">
                    {customBgs.map((bg) => {
                      const selected = activeBgRef === bg.ref;
                      return (
                        <button
                          key={bg.ref}
                          type="button"
                          onClick={() => handleSelectLevel3Bg(bg.ref, bg.label, bg.isPanorama)}
                          className={`rounded-xl border overflow-hidden text-left cursor-pointer transition-all ${
                            selected
                              ? 'border-[#20B5A7] ring-2 ring-[#20B5A7]/35 bg-[#EAF8F6]'
                              : 'border-[#DFE9E7] bg-white hover:border-[#20B5A7]'
                          }`}
                        >
                          <div className="aspect-video w-full bg-[#132933] overflow-hidden">
                            <AssetBlobImage
                              projectId={project.projectId}
                              assetId={bg.ref.slice(5)}
                              alt={bg.label}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="px-2 py-1.5 text-[11px] font-extrabold text-[#263D45] truncate">
                            {bg.label}
                          </div>
                        </button>
                      );
                    })}

                    {quickPresetBgs.map((bg) => {
                      const selected = activeBgRef === bg.ref;
                      const thumbUrl =
                        level3PresetThumbs[bg.ref] || resolvePresetAssetDataUrl(bg.ref);
                      return (
                        <button
                          key={bg.ref}
                          type="button"
                          onClick={() => handleSelectLevel3Bg(bg.ref, bg.title, false)}
                          className={`rounded-xl border overflow-hidden text-left cursor-pointer transition-all ${
                            selected
                              ? 'border-[#20B5A7] ring-2 ring-[#20B5A7]/35 bg-[#EAF8F6]'
                              : 'border-[#DFE9E7] bg-white hover:border-[#20B5A7]'
                          }`}
                        >
                          <div className="aspect-video w-full bg-[#132933] overflow-hidden">
                            {thumbUrl ? (
                              <img
                                src={thumbUrl}
                                alt={bg.title}
                                className="w-full h-full object-cover"
                              />
                            ) : null}
                          </div>
                          <div className="px-2 py-1.5 text-[11px] font-extrabold text-[#263D45] truncate">
                            {bg.title}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* 5. 3-Question Post-Playtest Reflection (Shown after first completed test session) */}
      {reflectionVisible && (
        <div
          data-testid="level2-post-playtest-reflection"
          className="rounded-3xl border-2 border-[#9679DD]/55 bg-gradient-to-br from-[#F7F4FD] to-white p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-1">
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#6E52B8]">
                Вопросы от Марка после проверки игры
              </div>
              <p className="text-xs text-[#4C656C]">
                Ответь коротко своими словами или выбери подходящий вариант. Это не мешает идти дальше — при желании можно пропустить.
              </p>
            </div>
            <button
              type="button"
              data-testid="skip-level2-reflection-btn"
              onClick={() => handleSaveReflection(true)}
              className="min-h-[34px] px-3 py-1 rounded-xl border border-[#DFE9E7] bg-white text-xs font-bold text-[#667D82] hover:text-[#263D45] cursor-pointer"
            >
              Пропустить
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 text-xs">
            {/* Q1 */}
            <div className="p-3 rounded-2xl bg-white border border-[#DFE9E7] space-y-2">
              <div className="font-extrabold text-[#263D45]">
                1. Чем твой второй уровень отличается от первого?
              </div>
              <div className="flex flex-wrap gap-1">
                {REFLECTION_Q1_PRESETS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setDiffAnswer(opt)}
                    className={`px-2 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                      diffAnswer === opt
                        ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#4C656C]'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={diffAnswer}
                onChange={(e) => setDiffAnswer(e.target.value)}
                placeholder="Или напиши сам..."
                aria-label="Чем второй уровень отличается от первого"
                className="w-full min-h-[34px] px-2.5 py-1 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-xs text-[#263D45] focus:border-[#20B5A7] outline-none"
              />
            </div>

            {/* Q2 */}
            <div className="p-3 rounded-2xl bg-white border border-[#DFE9E7] space-y-2">
              <div className="font-extrabold text-[#263D45]">
                2. Удалось ли пройти уровень так, как ты задумал?
              </div>
              <div className="flex flex-wrap gap-1">
                {REFLECTION_Q2_PRESETS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setPassedAnswer(opt)}
                    className={`px-2 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                      passedAnswer === opt
                        ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#4C656C]'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={passedAnswer}
                onChange={(e) => setPassedAnswer(e.target.value)}
                placeholder="Или напиши сам..."
                aria-label="Удалось ли пройти уровень как задумал"
                className="w-full min-h-[34px] px-2.5 py-1 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-xs text-[#263D45] focus:border-[#20B5A7] outline-none"
              />
            </div>

            {/* Q3 */}
            <div className="p-3 rounded-2xl bg-white border border-[#DFE9E7] space-y-2">
              <div className="font-extrabold text-[#263D45]">
                3. Что ты хотел бы улучшить в своей игре дальше?
              </div>
              <div className="flex flex-wrap gap-1">
                {REFLECTION_Q3_PRESETS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setImproveAnswer(opt)}
                    className={`px-2 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                      improveAnswer === opt
                        ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#4C656C]'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={improveAnswer}
                onChange={(e) => setImproveAnswer(e.target.value)}
                placeholder="Или напиши сам..."
                aria-label="Что хотел бы улучшить дальше"
                className="w-full min-h-[34px] px-2.5 py-1 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-xs text-[#263D45] focus:border-[#20B5A7] outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              data-testid="save-level2-reflection-btn"
              onClick={() => handleSaveReflection(false)}
              className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#6E52B8] hover:bg-[#5B41A1] text-white text-xs font-extrabold cursor-pointer"
            >
              Сохранить ответ
            </button>
          </div>
        </div>
      )}

      {!reflectionVisible && hasSavedReflection && (
        <div
          data-testid="level2-reflection-summary"
          className="rounded-2xl border border-[#9679DD]/40 bg-[#F8F5FE] p-4 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#6E52B8]">
              Твоя заметка после проверки Уровня 2
            </div>
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setEditingReflection(true);
              }}
              className="min-h-[32px] px-3 py-1 rounded-xl border border-[#9679DD]/50 bg-white hover:bg-[#F5F2FC] text-xs font-extrabold text-[#4B3687] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Изменить ответ</span>
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs text-[#263D45]">
            <div className="rounded-xl bg-white border border-[#DFE9E7] p-2.5">
              <div className="font-bold text-[#667D82]">Отличие от Уровня 1:</div>
              <div className="font-semibold mt-0.5">
                {l3?.level2Reflection?.diffFromLevel1 || 'Не заполнено'}
              </div>
            </div>
            <div className="rounded-xl bg-white border border-[#DFE9E7] p-2.5">
              <div className="font-bold text-[#667D82]">Прохождение по плану:</div>
              <div className="font-semibold mt-0.5">
                {l3?.level2Reflection?.passedAsPlanned || 'Не заполнено'}
              </div>
            </div>
            <div className="rounded-xl bg-white border border-[#DFE9E7] p-2.5">
              <div className="font-bold text-[#667D82]">План на улучшение:</div>
              <div className="font-semibold mt-0.5">
                {l3?.level2Reflection?.nextImprovement || 'Не заполнено'}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 6. Fullscreen TilemapEditor Modal (opened only via CTA button, no inline preview) */}
      {editorOpen && (
        <TilemapEditor
          project={project}
          level={project.runnerGame.levels[editingLevelIdx] ?? level2}
          levelIndex={editingLevelIdx}
          onSelectLevelIndex={(nextIdx) => {
            if (nextIdx >= 0 && nextIdx < project.runnerGame.levels.length) {
              setEditingLevelIdx(nextIdx);
            }
          }}
          lesson3Level2Mode
          defaultFullscreen
          fullscreenRequestNonce={fullscreenRequestNonce}
          onExitFullscreen={() => setEditorOpen(false)}
          onUpdateLevel={(patch, label, detail) =>
            handleUpdateLevelAt(editingLevelIdx, patch, label, detail)
          }
          onUpdateProject={onUpdateProject}
          saveStatus={saveStatus}
          onSaveRequest={onSaveProjectNow}
          onLevelSaved={handleMarkLevel2Saved}
          externalBrushSelection={externalBrush}
          onOpenCustomCreator={(cat) => {
            setCustomCreatorCategory(cat || 'block');
            setCustomCreatorOpen(true);
          }}
          onPlayTested={() => {
            onUpdateProject((prev) => {
              const prevM3 = prev.missions['mission-03'] ?? {
                missionId: 'mission-03',
                status: 'in_progress' as const,
                steps: {},
              };
              const prevL3 = prevM3.lesson3 || {};
              if (prevL3.level2PlaytestLaunched) return prev;
              return {
                ...prev,
                missions: {
                  ...prev.missions,
                  'mission-03': {
                    ...prevM3,
                    lesson3: {
                      ...prevL3,
                      level2PlaytestLaunched: true,
                    },
                  },
                },
              };
            });
          }}
          onPlaytestSessionEnded={handlePlaytestSessionEnded}
          onPlayProgressExtra={(info) => {
            if (!info.completed && !info.attacked) return;
            onUpdateProject((prev) => {
              const prevM3 = prev.missions['mission-03'] ?? {
                missionId: 'mission-03',
                status: 'in_progress' as const,
                steps: {},
              };
              const prevL3 = prevM3.lesson3 || {};
              const nextVerified = Boolean(prevL3.level2Verified || info.completed);
              const nextAttackTested = Boolean(
                prevL3.attackTestedInSandbox || info.attacked,
              );
              if (
                nextVerified === Boolean(prevL3.level2Verified) &&
                nextAttackTested === Boolean(prevL3.attackTestedInSandbox)
              ) {
                return prev;
              }
              return {
                ...prev,
                missions: {
                  ...prev.missions,
                  'mission-03': {
                    ...prevM3,
                    lesson3: {
                      ...prevL3,
                      level2Verified: nextVerified,
                      attackTestedInSandbox: nextAttackTested,
                    },
                  },
                },
              };
            });
          }}
        />
      )}

      <CustomObjectCreatorModal
        isOpen={customCreatorOpen}
        project={project}
        worldTitle={project.gameBrief.world || 'Игровой мир'}
        initialCategory={customCreatorCategory}
        onClose={() => setCustomCreatorOpen(false)}
        onCreated={({ ref, assetRecord, backupRecord, category, collectibleEffect, enemyProfile }) => {
          const tileCategory: TileCategory =
            category === 'block'
              ? 'platform'
              : category === 'decor'
                ? 'decor'
                : 'object';
          const tileKind: TilemapCell['kind'] =
            category === 'block'
              ? 'solid'
              : category === 'decor'
                ? 'decor'
                : category === 'collectible'
                  ? 'collectible'
                  : category === 'enemy'
                    ? 'enemy'
                    : 'hazard';
          onUpdateProject((prev) => ({
            ...prev,
            assets: backupRecord
              ? [assetRecord, backupRecord, ...prev.assets]
              : [assetRecord, ...prev.assets],
            runnerGame: {
              ...prev.runnerGame,
              objectSettings: {
                ...(prev.runnerGame.objectSettings ?? {}),
                [ref]: {
                  ...(prev.runnerGame.objectSettings?.[ref] ?? {}),
                  title: assetRecord.label,
                  visualScale: assetRecord.visualScale ?? 1,
                  visualOffsetX: assetRecord.visualOffsetX ?? 0,
                  visualOffsetY: assetRecord.visualOffsetY ?? 0,
                  surfaceOffsetPx: assetRecord.surfaceOffsetPx ?? 0,
                  ...(assetRecord.decorPlacement
                    ? { decorPlacement: assetRecord.decorPlacement }
                    : {}),
                  ...(collectibleEffect ? { effect: collectibleEffect } : {}),
                  ...(enemyProfile ? { enemyConfig: enemyProfile } : {}),
                },
              },
            },
          }));
          setExternalBrush({
            ref,
            category: tileCategory,
            kind: tileKind,
            title: assetRecord.label,
            brushSpanCols:
              tileKind === 'solid'
                ? assetRecord.spanCols || assetRecord.widthCells || 1
                : undefined,
            nonce: Date.now(),
          });
        }}
      />
    </div>
  );
}
