import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Eye,
  Flag,
  Heart,
  Palette,
  Shield,
  Sparkles,
  Target,
  X,
} from 'lucide-react';
import { BACKGROUND_PRESETS } from '../../../assets/starterLibrary';
import type { RunnerEngineSnapshot } from '../../../engine/gameRuntime';
import { LOGICAL_STAGE_WIDTH } from '../../../engine/startScreenLayout';
import {
  appendBuildEvent,
  buildStarterManualPlatformerTilemap,
  createDefaultGameRules,
  migrateGameRulesToV5,
  primaryGoalToLegacyTemplate,
} from '../../../storage/projectFactory';
import type {
  GameGoalTemplateId,
  GameUiThemeId,
  PlatformerDifficultyPreset,
  PrimaryGoalConfig,
  PrimaryGoalType,
  Project,
  TimerMode,
} from '../../../types/project';
import {
  GAME_UI_THEMES,
  applyThemePresetPreservingSettings,
  getGameUiThemePreset,
  normalizeGameUiConfig,
  resolveGameUiTokens,
} from '../../../utils/gameUiThemes';
import { clampHeroGameplayConfig } from '../../../utils/heroConfig';
import { getNormalizedLesson2QuestState } from '../../../utils/lesson2MarkQuests';
import { PLATFORMER_PRESETS } from '../../../utils/platformerPassability';
import { soundFx } from '../../../utils/soundFx';
import { getMarkSpriteKey } from '../../../utils/spriteAssets';
import { AssetBlobImage, SpriteImage } from '../../common/SpriteImage';
import { GameUiStageOverlay, GameUiSvgIcon } from '../../game-builder/GameUiStageOverlay';

interface Lesson2GameSetupStepProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onProceedToLevelBuild: () => void;
}

interface GoalChoice {
  id: Extract<GameGoalTemplateId, 'portal' | 'collect_and_portal' | 'timed' | 'custom'>;
  primaryType: Extract<PrimaryGoalType, 'portal' | 'collect_and_portal' | 'timed' | 'custom'>;
  title: string;
  description: string;
  badge: string;
  recommended?: boolean;
}

const STEP6_GOAL_CHOICES: GoalChoice[] = [
  {
    id: 'portal',
    primaryType: 'portal',
    title: 'Добраться до финиша',
    description: 'Пройти весь маршрут от старта до светящегося финишного портала.',
    badge: 'Рекомендуем',
    recommended: true,
  },
  {
    id: 'collect_and_portal',
    primaryType: 'collect_and_portal',
    title: 'Собрать сокровища и добраться до финиша',
    description:
      'Игроку нужно собрать сокровища на уровне, а потом дойти до финиша. Точное число предметов зададим позже на карте.',
    badge: 'Сокровища',
  },
  {
    id: 'timed',
    primaryType: 'timed',
    title: 'Пройти маршрут за ограниченное время',
    description: 'Динамичный забег на скорость: успей добраться до финиша до конца таймера.',
    badge: 'На время',
  },
  {
    id: 'custom',
    primaryType: 'custom',
    title: 'Выполнить особое задание',
    description: 'Напиши собственное особое задание для первого уровня своей игры.',
    badge: 'Своя цель',
  },
];

const TIMER_CHOICES: Array<{ id: TimerMode; label: string; seconds: number }> = [
  { id: 'off', label: 'Отключён', seconds: 60 },
  { id: '60', label: '60 сек', seconds: 60 },
  { id: '90', label: '90 сек', seconds: 90 },
  { id: '120', label: '120 сек', seconds: 120 },
  { id: 'custom', label: 'Своё значение', seconds: 75 },
];

const CLEAR_POINTS_OPTIONS: Array<100 | 250 | 500> = [100, 250, 500];

const DIFFICULTY_CARDS: Array<{
  id: PlatformerDifficultyPreset;
  title: string;
  badge?: string;
  desc: string;
}> = [
  {
    id: 'easy',
    title: 'Лёгкая',
    badge: 'Рекомендуем',
    desc: 'Спокойный темп и уверенные прыжки — идеально, чтобы построить и проверить свой первый уровень.',
  },
  {
    id: 'medium',
    title: 'Средняя',
    desc: 'Бодрая скорость бега и активные прыжки для тех, кто любит динамику.',
  },
  {
    id: 'hard',
    title: 'Сложная',
    desc: 'Быстрый ритм и испытание на реакцию для опытных игроков.',
  },
];

export function Lesson2GameSetupStep({
  project,
  onUpdateProject,
  onProceedToLevelBuild,
}: Lesson2GameSetupStepProps) {
  const cfg = project.runnerGame;
  const level1 = cfg.levels[0];
  const rules = migrateGameRulesToV5(cfg.gameRules || createDefaultGameRules());

  const [uiStylePickerOpen, setUiStylePickerOpen] = useState(false);
  const [previewModalThemeId, setPreviewModalThemeId] = useState<GameUiThemeId | null>(null);
  const [previewModeState, setPreviewModeState] = useState<'playing' | 'paused' | 'victory'>('playing');

  const stageRef = useRef<HTMLDivElement>(null);
  const [stageScale, setStageScale] = useState(0.6);

  // Initialize child-friendly Step 6 defaults once if the child hasn't configured Step 6 yet
  useEffect(() => {
    if (cfg.gameRules?.gameSetupConfigured) return;
    onUpdateProject((prev) => {
      if (prev.runnerGame.gameRules?.gameSetupConfigured) return prev;
      const prevRules = migrateGameRulesToV5(
        prev.runnerGame.gameRules || createDefaultGameRules(),
      );
      const defaultGoal: PrimaryGoalConfig = {
        type: 'portal',
        label: 'Добраться до финиша',
      };
      const easyPreset = PLATFORMER_PRESETS.easy;
      const nextLevels = prev.runnerGame.levels.map((lvl, idx) => {
        if (idx !== 0) return lvl;
        const tm =
          lvl.tilemap || buildStarterManualPlatformerTilemap(lvl.themeId || prev.runnerGame.themeId, 'easy');
        return {
          ...lvl,
          gameplayMode: 'platformer' as const,
          primaryGoal: defaultGoal,
          tilemap: {
            ...tm,
            difficultyPreset: 'easy' as const,
            moveSpeedPxSec: easyPreset.moveSpeedPxSec,
            jumpVelocityPxSec: easyPreset.jumpVelocityPxSec,
            animFps: easyPreset.animFps,
          },
        };
      });
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          lives: 3,
          uiConfig: normalizeGameUiConfig(prev.runnerGame.uiConfig, prev.runnerGame.themeId),
          character: {
            ...prev.runnerGame.character,
            gameplay: clampHeroGameplayConfig(
              {
                ...(prev.runnerGame.character.gameplay || {}),
                maxHp: 3,
                moveSpeedPxSec: easyPreset.moveSpeedPxSec,
                jumpVelocityPxSec: easyPreset.jumpVelocityPxSec,
              },
              3,
            ),
          },
          gameRules: {
            ...prevRules,
            goalTemplateId: 'portal',
            primaryGoal: defaultGoal,
            timerMode: 'off',
            timerSeconds: 60,
            levelClearBonusPoints: 100,
            gameSetupConfigured: true,
          },
          levels: nextLevels,
        },
      };
    });
  }, [cfg.gameRules?.gameSetupConfigured, onUpdateProject]);

  useEffect(() => {
    if (!previewModalThemeId) return;
    const el = stageRef.current;
    if (!el) return;
    const syncScale = () => {
      if (el.clientWidth > 0) {
        setStageScale(el.clientWidth / LOGICAL_STAGE_WIDTH);
      }
    };
    syncScale();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(syncScale);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', syncScale);
    return () => window.removeEventListener('resize', syncScale);
  }, [previewModalThemeId]);

  const currentPrimaryGoal: PrimaryGoalConfig = level1?.primaryGoal?.type
    ? level1.primaryGoal
    : rules.primaryGoal || { type: 'portal', label: 'Добраться до финиша' };

  const currentLives = Math.max(1, Math.min(5, cfg.lives || 3));
  const currentTimerMode: TimerMode = rules.timerMode || 'off';
  const currentClearPoints: number = rules.levelClearBonusPoints ?? 100;
  const currentDifficulty: PlatformerDifficultyPreset =
    (level1?.tilemap?.difficultyPreset as PlatformerDifficultyPreset | undefined) || 'easy';
  const uiConfig = useMemo(
    () => normalizeGameUiConfig(cfg.uiConfig, cfg.themeId),
    [cfg.uiConfig, cfg.themeId],
  );
  const uiPreset = getGameUiThemePreset(uiConfig.themeId);
  const uiTokens = useMemo(() => resolveGameUiTokens(uiConfig), [uiConfig]);

  const heroRef =
    cfg.character.poses.idle ||
    cfg.character.idleFrames?.[0] ||
    cfg.character.lesson1HeroRef ||
    '';
  const heroName = cfg.character.name?.trim() || project.gameBrief.hero?.trim() || 'Герой';
  const worldTitle = project.gameBrief.world?.trim() || 'Волшебный мир';
  const gameTitle = cfg.startScreen.title?.trim() || project.gameBrief.title?.trim() || 'Моя игра';

  const applyPrimaryGoal = (nextGoal: PrimaryGoalConfig, briefText?: string) => {
    soundFx.playClick();
    onUpdateProject((prev) => {
      const prevRules = migrateGameRulesToV5(
        prev.runnerGame.gameRules || createDefaultGameRules(),
      );
      const nextTemplate = primaryGoalToLegacyTemplate(nextGoal.type);
      const shouldEnableTimer =
        nextGoal.type === 'timed' && (prevRules.timerMode === 'off' || !prevRules.timerMode);
      const nextTimerMode: TimerMode = shouldEnableTimer ? '60' : prevRules.timerMode;
      const nextTimerSec = shouldEnableTimer
        ? nextGoal.timerSeconds || 60
        : nextGoal.type === 'timed'
          ? nextGoal.timerSeconds || prevRules.timerSeconds || 60
          : prevRules.timerSeconds;

      return {
        ...prev,
        gameBrief: {
          ...prev.gameBrief,
          goalTemplateId: nextTemplate,
          ...(briefText ? { goal: briefText } : {}),
        },
        runnerGame: {
          ...prev.runnerGame,
          gameRules: {
            ...prevRules,
            goalTemplateId: nextTemplate,
            primaryGoal: nextGoal,
            timerMode: nextTimerMode,
            timerSeconds: nextTimerSec,
            customGoalNote:
              nextGoal.type === 'custom'
                ? nextGoal.customNote || nextGoal.label
                : prevRules.customGoalNote,
            gameSetupConfigured: true,
          },
          levels: prev.runnerGame.levels.map((lvl, idx) =>
            idx === 0 ? { ...lvl, primaryGoal: nextGoal } : lvl,
          ),
        },
      };
    });
  };

  const applyLives = (livesVal: number) => {
    soundFx.playClick();
    onUpdateProject((prev) => ({
      ...prev,
      runnerGame: {
        ...prev.runnerGame,
        lives: livesVal,
        gameRules: {
          ...(prev.runnerGame.gameRules || createDefaultGameRules()),
          gameSetupConfigured: true,
        },
        character: {
          ...prev.runnerGame.character,
          gameplay: clampHeroGameplayConfig(
            {
              ...(prev.runnerGame.character.gameplay || {}),
              maxHp: livesVal,
            },
            livesVal,
          ),
        },
      },
    }));
  };

  const applyTimer = (mode: TimerMode, seconds: number) => {
    soundFx.playClick();
    onUpdateProject((prev) => {
      const prevRules = migrateGameRulesToV5(
        prev.runnerGame.gameRules || createDefaultGameRules(),
      );
      const nextLevels = prev.runnerGame.levels.map((lvl, idx) => {
        if (idx !== 0) return lvl;
        if (lvl.primaryGoal?.type !== 'timed') return lvl;
        return {
          ...lvl,
          primaryGoal: {
            ...lvl.primaryGoal,
            timerSeconds: seconds,
            label: `Пройти маршрут за ${seconds} сек`,
          },
        };
      });
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          levels: nextLevels,
          gameRules: {
            ...prevRules,
            timerMode: mode,
            timerSeconds: seconds,
            gameSetupConfigured: true,
          },
        },
      };
    });
  };

  const applyClearPoints = (pts: 100 | 250 | 500) => {
    soundFx.playClick();
    onUpdateProject((prev) => {
      const prevRules = migrateGameRulesToV5(
        prev.runnerGame.gameRules || createDefaultGameRules(),
      );
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          gameRules: {
            ...prevRules,
            levelClearBonusPoints: pts,
            gameSetupConfigured: true,
          },
        },
      };
    });
  };

  const applyDifficulty = (presetId: PlatformerDifficultyPreset) => {
    soundFx.playClick();
    const preset = PLATFORMER_PRESETS[presetId];
    onUpdateProject((prev) => {
      const nextLevels = prev.runnerGame.levels.map((lvl, idx) => {
        if (idx !== 0) return lvl;
        const tm =
          lvl.tilemap ||
          buildStarterManualPlatformerTilemap(lvl.themeId || prev.runnerGame.themeId, presetId);
        return {
          ...lvl,
          gameplayMode: 'platformer' as const,
          tilemap: {
            ...tm,
            difficultyPreset: presetId,
            moveSpeedPxSec: preset.moveSpeedPxSec,
            jumpVelocityPxSec: preset.jumpVelocityPxSec,
            animFps: preset.animFps,
          },
        };
      });
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          levels: nextLevels,
          gameRules: {
            ...(prev.runnerGame.gameRules || createDefaultGameRules()),
            gameSetupConfigured: true,
          },
          character: {
            ...prev.runnerGame.character,
            gameplay: clampHeroGameplayConfig(
              {
                ...(prev.runnerGame.character.gameplay || {}),
                moveSpeedPxSec: preset.moveSpeedPxSec,
                jumpVelocityPxSec: preset.jumpVelocityPxSec,
              },
              prev.runnerGame.lives || 3,
            ),
          },
        },
      };
    });
  };

  const applyUiTheme = (themeId: GameUiThemeId) => {
    soundFx.playClick();
    onUpdateProject((prev) => {
      const curUi = normalizeGameUiConfig(prev.runnerGame.uiConfig, prev.runnerGame.themeId);
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          uiConfig: applyThemePresetPreservingSettings(curUi, themeId),
        },
      };
    });
  };

  const handleProceed = () => {
    soundFx.playSuccess();
    onUpdateProject((prev) => {
      const mId = 'mission-02';
      const prevM = prev.missions[mId] ?? {
        missionId: mId,
        status: 'in_progress' as const,
        steps: {},
      };
      const prevS6 = prevM.steps['m2-s6-game-setup'] ?? {
        stepId: 'm2-s6-game-setup',
        status: 'in_progress' as const,
        completedChecklist: [],
        updatedAt: new Date().toISOString(),
      };
      const prevS7 = prevM.steps['m2-s7-level-build'];
      const prevQ = getNormalizedLesson2QuestState(prev);
      const prevRules = migrateGameRulesToV5(
        prev.runnerGame.gameRules || createDefaultGameRules(),
      );
      const resolvedGoal: PrimaryGoalConfig = prev.runnerGame.levels[0]?.primaryGoal?.type
        ? prev.runnerGame.levels[0].primaryGoal
        : prevRules.primaryGoal || { type: 'portal', label: 'Добраться до финиша' };
      const now = new Date().toISOString();

      return {
        ...prev,
        activeMissionId: mId,
        activeStepId: 'm2-s7-level-build',
        runnerGame: {
          ...prev.runnerGame,
          gameRules: {
            ...prevRules,
            primaryGoal: resolvedGoal,
            goalTemplateId: primaryGoalToLegacyTemplate(resolvedGoal.type),
            gameSetupConfigured: true,
          },
          levels: prev.runnerGame.levels.map((lvl, idx) =>
            idx === 0
              ? {
                  ...lvl,
                  gameplayMode: 'platformer' as const,
                  primaryGoal: lvl.primaryGoal || resolvedGoal,
                }
              : lvl,
          ),
        },
        missions: {
          ...prev.missions,
          [mId]: {
            ...prevM,
            lesson2Quests: {
              ...prevQ,
              goalConfigured: true,
            },
            steps: {
              ...prevM.steps,
              'm2-s6-game-setup': {
                ...prevS6,
                status: prevS6.status === 'approved' ? 'approved' : 'self_checked',
                interactionData: {
                  ...(prevS6.interactionData ?? {}),
                  rulesConfirmed: true,
                  gameSetupConfigured: true,
                },
                updatedAt: now,
              },
              'm2-s7-level-build': prevS7 ?? {
                stepId: 'm2-s7-level-build',
                status: 'in_progress',
                completedChecklist: [],
                updatedAt: now,
              },
            },
          },
        },
        buildEvents: appendBuildEvent(
          prev.buildEvents,
          'Правила игры настроены',
          `Цель: «${resolvedGoal.label}», жизней: ${prev.runnerGame.lives}, стиль: ${getGameUiThemePreset(prev.runnerGame.uiConfig?.themeId).name}.`,
        ),
      };
    });
    onProceedToLevelBuild();
  };

  const modalPreviewConfig = useMemo(() => {
    if (!previewModalThemeId) return uiConfig;
    if (previewModalThemeId === uiConfig.themeId) return uiConfig;
    return applyThemePresetPreservingSettings(uiConfig, previewModalThemeId);
  }, [previewModalThemeId, uiConfig]);

  const bgRef = level1?.backgroundRef || cfg.startScreen.backgroundRef || 'preset:bg:forest-1';
  const bgPreset = BACKGROUND_PRESETS.find((b) => b.ref === bgRef);

  const modalPreviewSnap: RunnerEngineSnapshot = useMemo(
    () => ({
      mode: previewModeState,
      gameplayMode: 'platformer',
      levelIndex: 0,
      totalLevels: Math.max(1, cfg.levels.length),
      levelName: level1?.name || 'Уровень 1',
      score: currentClearPoints,
      lives: currentLives,
      maxLives: currentLives,
      progress: previewModeState === 'victory' ? 1 : 0.45,
      collectedCount: 2,
      coinsCount: 5,
      totalCoinsCount: 5,
      bonusPoints: currentClearPoints,
      earnedStar: true,
      bonusGoalsResults: [],
      primaryGoalLabel: currentPrimaryGoal.label || 'Добраться до финиша',
      goalType: currentPrimaryGoal.type,
      goalCurrent: 2,
      goalTarget: 3,
      goalAchieved: previewModeState === 'victory',
      timeRemaining:
        currentTimerMode !== 'off' ? Math.max(15, Number(rules.timerSeconds) || 60) : null,
      timeElapsed: 18,
      timeUp: false,
      levelCompleteReason: 'Все условия уровня выполнены!',
    }),
    [
      previewModeState,
      cfg.levels.length,
      level1?.name,
      currentClearPoints,
      currentLives,
      currentPrimaryGoal.label,
      currentPrimaryGoal.type,
      currentTimerMode,
      rules.timerSeconds,
    ],
  );

  const activeGoalLabel =
    currentPrimaryGoal.type === 'portal'
      ? 'Добраться до финиша'
      : currentPrimaryGoal.type === 'collect_and_portal' || currentPrimaryGoal.type === 'collect_n'
        ? 'Собрать сокровища и добраться до финиша'
        : currentPrimaryGoal.type === 'timed'
          ? `Успеть до финиша (${rules.timerSeconds || 60} сек)`
          : currentPrimaryGoal.label || 'Особое задание';

  const difficultyLabel = DIFFICULTY_CARDS.find((d) => d.id === currentDifficulty)?.title || 'Лёгкая';

  return (
    <div className="space-y-6" data-testid="lesson2-game-setup-step">
      {/* Intro Banner + Mark Explanation */}
      <div className="rounded-3xl border-2 border-[#20B5A7]/35 bg-gradient-to-br from-[#EAF8F6] via-[#FFFDF7] to-[#F4F8F7] p-5 space-y-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#20B5A7] text-white text-xs font-extrabold">
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>Шаг 6 · Подготовка к созданию уровня</span>
          </div>
          <h2 className="font-display font-extrabold text-xl sm:text-2xl text-[#263D45]">
            Подготовим правила твоей игры!
          </h2>
          <p className="text-xs sm:text-sm text-[#4C656C] leading-relaxed max-w-3xl">
            Ты уже придумал своего героя и научил его двигаться. Теперь решим, какая цель будет у твоей игры, сколько у героя будет жизней и какие испытания ждут игрока. После этого ты сможешь построить собственный игровой уровень!
          </p>
        </div>

        <div className="p-3.5 rounded-2xl bg-white border border-[#20B5A7]/30 flex items-start gap-3">
          <div className="w-12 h-12 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/30 overflow-hidden shrink-0 flex items-end justify-center">
            <SpriteImage
              spriteKey={getMarkSpriteKey('explaining')}
              alt="Марк объясняет правила"
              className="w-full h-full object-contain object-bottom"
            />
          </div>
          <div className="text-xs sm:text-sm text-[#263D45] leading-relaxed">
            <strong className="text-[#168E86]">Зачем настраивать правила до строительства:</strong>{' '}
            когда ты заранее знаешь цель уровня, число жизней и сложность, тебе гораздо проще расставлять платформы, сокровища и препятствия так, чтобы игру было интересно проходить!
          </div>
        </div>
      </div>

      {/* 1.1 Primary Goal */}
      <section className="p-4 sm:p-5 rounded-3xl border border-[#DFE9E7] bg-white space-y-3">
        <div className="flex items-center gap-2">
          <Target className="w-5 h-5 text-[#20B5A7] shrink-0" />
          <h3 className="font-display font-extrabold text-base text-[#263D45]">
            1. Главная цель игры
          </h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {STEP6_GOAL_CHOICES.map((choice) => {
            const isSelected =
              currentPrimaryGoal.type === choice.primaryType ||
              (choice.id === 'collect_and_portal' && currentPrimaryGoal.type === 'collect_n');
            return (
              <button
                key={choice.id}
                type="button"
                data-testid={`setup-goal-${choice.id}`}
                onClick={() => {
                  const nextGoal: PrimaryGoalConfig =
                    choice.id === 'portal'
                      ? { type: 'portal', label: 'Добраться до финиша' }
                      : choice.id === 'collect_and_portal'
                        ? {
                            type: 'collect_and_portal',
                            targetCount: currentPrimaryGoal.targetCount ?? 3,
                            label: 'Собрать сокровища и добраться до финиша',
                          }
                        : choice.id === 'timed'
                          ? {
                              type: 'timed',
                              timerSeconds:
                                currentTimerMode !== 'off'
                                  ? rules.timerSeconds || 60
                                  : 60,
                              label: `Пройти маршрут за ${currentTimerMode !== 'off' ? rules.timerSeconds || 60 : 60} сек`,
                            }
                          : {
                              type: 'custom',
                              customNote: currentPrimaryGoal.customNote || '',
                              label: currentPrimaryGoal.customNote || 'Особое задание уровня',
                            };
                  applyPrimaryGoal(
                    nextGoal,
                    choice.id === 'custom' ? undefined : choice.title,
                  );
                }}
                className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                  isSelected
                    ? 'border-[#20B5A7] bg-[#EAF8F6]/70 ring-2 ring-[#20B5A7]/25'
                    : 'border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-lg text-[10px] font-extrabold ${
                      choice.recommended
                        ? 'bg-[#20B5A7] text-white'
                        : 'bg-white border border-[#DFE9E7] text-[#168E86]'
                    }`}
                  >
                    {choice.badge}
                  </span>
                  {isSelected && <CheckCircle2 className="w-4 h-4 text-[#168E86] shrink-0" />}
                </div>
                <div>
                  <div className="font-display font-extrabold text-sm text-[#263D45]">
                    {choice.title}
                  </div>
                  <p className="text-xs text-[#667D82] mt-1 leading-relaxed">
                    {choice.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {(currentPrimaryGoal.type === 'collect_and_portal' ||
          currentPrimaryGoal.type === 'collect_n') && (
          <div className="p-3 rounded-2xl bg-[#FFFDF4] border border-[#F3C54A]/70 text-xs text-[#6E5109] leading-relaxed">
            Отличный выбор! Ты выбрал сбор сокровищ. Когда построишь уровень на следующем шаге и поставишь награды на карту, сможешь указать точное количество предметов в окне <strong>«Правила игры»</strong>.
          </div>
        )}

        {currentPrimaryGoal.type === 'custom' && (
          <div className="p-3.5 rounded-2xl bg-[#F8F5FD] border border-[#9679DD]/40 space-y-1.5">
            <label className="block text-xs font-extrabold text-[#263D45]">
              Опиши своё особое задание для игрока:
            </label>
            <input
              type="text"
              data-testid="setup-custom-goal-input"
              value={currentPrimaryGoal.customNote || ''}
              onChange={(e) => {
                const txt = e.target.value;
                applyPrimaryGoal(
                  {
                    type: 'custom',
                    customNote: txt,
                    label: txt.trim() || 'Особое задание уровня',
                  },
                  txt,
                );
              }}
              placeholder="Например: перепрыгнуть все препятствия и зажечь финишный маяк"
              className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-white text-sm text-[#263D45]"
            />
          </div>
        )}
      </section>

      {/* 1.2 Hero Lives & 1.3 Level Timer */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* 1.2 Lives */}
        <section className="p-4 sm:p-5 rounded-3xl border border-[#DFE9E7] bg-white space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Heart className="w-5 h-5 text-[#EF4444] shrink-0" />
              <h3 className="font-display font-extrabold text-base text-[#263D45]">
                2. Жизни героя
              </h3>
            </div>
            <span className="text-xs font-extrabold text-[#168E86] tabular-nums">
              {currentLives} из 5
            </span>
          </div>

          <div className="grid grid-cols-5 gap-2">
            {[1, 2, 3, 4, 5].map((lv) => {
              const selected = currentLives === lv;
              return (
                <button
                  key={lv}
                  type="button"
                  data-testid={`setup-lives-${lv}`}
                  onClick={() => applyLives(lv)}
                  className={`min-h-[44px] rounded-xl border-2 text-sm font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer transition-all tabular-nums ${
                    selected
                      ? 'bg-[#20B5A7] border-[#20B5A7] text-white shadow-xs'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                  }`}
                >
                  <span>{lv}</span>
                  <span className="w-4 h-4 inline-flex">
                    <GameUiSvgIcon
                      themeId={uiConfig.themeId}
                      kind="heart-full"
                      tokens={uiTokens}
                    />
                  </span>
                </button>
              );
            })}
          </div>

          <div
            data-testid="setup-lives-preview"
            className="p-3 rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] flex items-center justify-between gap-3"
          >
            <span className="text-xs font-bold text-[#4C656C]">Как это выглядит в игре:</span>
            <div
              className="px-3 py-1.5 rounded-xl flex items-center gap-1.5"
              style={{
                backgroundColor: uiTokens.panelBg,
                border: `2px solid ${uiTokens.borderColor}`,
                borderRadius: uiTokens.radiusPx,
              }}
            >
              {Array.from({ length: 5 }).map((_, idx) => (
                <span
                  key={idx}
                  className={`w-5 h-5 inline-flex transition-opacity ${
                    idx < currentLives ? 'opacity-100' : 'opacity-35'
                  }`}
                >
                  <GameUiSvgIcon
                    themeId={uiConfig.themeId}
                    kind={idx < currentLives ? 'heart-full' : 'heart-empty'}
                    tokens={uiTokens}
                  />
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* 1.3 Timer */}
        <section className="p-4 sm:p-5 rounded-3xl border border-[#DFE9E7] bg-white space-y-3.5">
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-[#F28C69] shrink-0" />
            <h3 className="font-display font-extrabold text-base text-[#263D45]">
              3. Таймер уровня
            </h3>
          </div>

          <div className="flex flex-wrap gap-2">
            {TIMER_CHOICES.map((tc) => {
              const selected = currentTimerMode === tc.id;
              return (
                <button
                  key={tc.id}
                  type="button"
                  data-testid={`setup-timer-${tc.id}`}
                  onClick={() =>
                    applyTimer(
                      tc.id,
                      tc.id === 'custom' ? Math.max(15, Number(rules.timerSeconds) || 75) : tc.seconds,
                    )
                  }
                  className={`min-h-[40px] px-3.5 py-1.5 rounded-xl border-2 text-xs font-extrabold cursor-pointer transition-all ${
                    selected
                      ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                  }`}
                >
                  {tc.label}
                </button>
              );
            })}
          </div>

          {currentTimerMode === 'custom' && (
            <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7]">
              <span className="text-xs font-bold text-[#263D45]">Сколько секунд дать игроку:</span>
              <input
                type="number"
                min={15}
                max={300}
                value={rules.timerSeconds || 75}
                onChange={(e) =>
                  applyTimer(
                    'custom',
                    Math.max(15, Math.min(300, Number(e.target.value) || 60)),
                  )
                }
                className="w-24 min-h-[36px] px-3 rounded-xl border border-[#DFE9E7] bg-white text-sm font-extrabold text-[#263D45] tabular-nums"
              />
              <span className="text-xs font-semibold text-[#667D82]">сек</span>
            </div>
          )}

          <p className="text-xs text-[#667D82] leading-relaxed bg-[#F8FBFA] border border-[#DFE9E7] rounded-2xl p-3">
            <strong>Подсказка:</strong> таймер добавляет игре скорости и азарта — игрок должен добежать до финиша, пока не кончилось время. Для первого спокойного уровня его лучше оставить <strong>отключённым</strong>.
          </p>
        </section>
      </div>

      {/* 1.4 Level Clear Points + 1.5 Difficulty */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* 1.4 Points Reward */}
        <section className="lg:col-span-5 p-4 sm:p-5 rounded-3xl border border-[#DFE9E7] bg-white space-y-3.5">
          <div className="flex items-center gap-2">
            <Flag className="w-5 h-5 text-[#9679DD] shrink-0" />
            <h3 className="font-display font-extrabold text-base text-[#263D45]">
              4. Награда за прохождение
            </h3>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {CLEAR_POINTS_OPTIONS.map((pts) => {
              const selected = currentClearPoints === pts;
              return (
                <button
                  key={pts}
                  type="button"
                  data-testid={`setup-points-${pts}`}
                  onClick={() => applyClearPoints(pts)}
                  className={`min-h-[46px] rounded-xl border-2 text-sm font-extrabold cursor-pointer tabular-nums transition-all ${
                    selected
                      ? 'bg-[#9679DD] border-[#9679DD] text-white shadow-xs'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#9679DD]'
                  }`}
                >
                  +{pts}
                </button>
              );
            })}
          </div>

          <div className="p-3 rounded-2xl bg-[#F5F2FC] border border-[#9679DD]/30 flex items-start gap-2 text-xs text-[#43346D] leading-relaxed">
            <Award className="w-4 h-4 text-[#6E52B8] shrink-0 mt-0.5" />
            <span>
              Эти <strong>игровые очки</strong> начисляются игроку внутри самой игры при победе. Это не ReCoins студии.
            </span>
          </div>
        </section>

        {/* 1.5 Difficulty */}
        <section className="lg:col-span-7 p-4 sm:p-5 rounded-3xl border border-[#DFE9E7] bg-white space-y-3.5">
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-[#20B5A7] shrink-0" />
            <h3 className="font-display font-extrabold text-base text-[#263D45]">
              5. Сложность игры
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {DIFFICULTY_CARDS.map((card) => {
              const selected = currentDifficulty === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  data-testid={`setup-difficulty-${card.id}`}
                  onClick={() => applyDifficulty(card.id)}
                  className={`p-3.5 rounded-2xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                    selected
                      ? 'bg-[#EAF8F6] border-[#20B5A7] ring-2 ring-[#20B5A7]/25'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="font-display font-extrabold text-sm text-[#263D45]">
                      {card.title}
                    </span>
                    {card.badge ? (
                      <span className="px-2 py-0.5 rounded-lg bg-[#20B5A7] text-white text-[10px] font-extrabold">
                        {card.badge}
                      </span>
                    ) : selected ? (
                      <CheckCircle2 className="w-4 h-4 text-[#168E86] shrink-0" />
                    ) : null}
                  </div>
                  <p className="text-[11px] text-[#4C656C] leading-snug">{card.desc}</p>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* 1.6 Game UI Style */}
      <section className="p-4 sm:p-5 rounded-3xl border border-[#DFE9E7] bg-white space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Palette className="w-5 h-5 text-[#20B5A7] shrink-0" />
              <h3 className="font-display font-extrabold text-base text-[#263D45]">
                6. Оформление интерфейса игры
              </h3>
            </div>
            <p className="text-xs text-[#667D82]">
              Выбери, как будут выглядеть сердечки жизней, очки и меню паузы внутри твоей игры.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="setup-ui-preview-btn"
              onClick={() => {
                soundFx.playClick();
                setPreviewModeState('playing');
                setPreviewModalThemeId(uiConfig.themeId);
              }}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] text-xs font-extrabold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 text-[#168E86]" />
              <span>Посмотреть</span>
            </button>

            <button
              type="button"
              data-testid="setup-ui-change-style-btn"
              onClick={() => {
                soundFx.playClick();
                setUiStylePickerOpen((v) => !v);
              }}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/40 hover:bg-[#D5F2EE] text-xs font-extrabold text-[#168E86] cursor-pointer"
            >
              {uiStylePickerOpen ? 'Скрыть стили' : 'Изменить стиль'}
            </button>
          </div>
        </div>

        {/* Active theme highlight when collapsed, or all 6 cards when expanded/by default */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {(uiStylePickerOpen ? GAME_UI_THEMES : GAME_UI_THEMES).map((theme) => {
            const active = uiConfig.themeId === theme.id;
            const specimenConfig = normalizeGameUiConfig({
              themeId: theme.id,
              primaryColor: theme.defaultPrimaryColor,
              accentColor: theme.defaultAccentColor,
              panelShape: theme.defaultPanelShape,
              panelOpacity: theme.defaultPanelOpacity,
            });
            const specimenTokens = resolveGameUiTokens(specimenConfig);

            return (
              <div
                key={theme.id}
                data-testid={`setup-ui-card-${theme.id}`}
                className={`rounded-2xl border-2 p-3 flex flex-col justify-between gap-2.5 transition-all ${
                  active
                    ? 'border-[#20B5A7] bg-[#EAF8F6]/70 shadow-xs'
                    : 'border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#9FDAD3]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => applyUiTheme(theme.id)}
                  className="text-left space-y-2.5 cursor-pointer w-full"
                >
                  <div
                    className="w-full rounded-xl px-2.5 py-2 flex items-center justify-between gap-2"
                    style={{
                      backgroundColor: specimenTokens.panelBg,
                      color: specimenTokens.panelText,
                      border: `2px solid ${specimenTokens.borderColor}`,
                      borderRadius: specimenTokens.radiusPx,
                      clipPath: specimenTokens.clipPathCss,
                      boxShadow: specimenTokens.panelShadowCss,
                      fontFamily: theme.fontFamilyCss,
                    }}
                  >
                    <div className="flex items-center gap-1">
                      <span className="w-4 h-4 inline-flex">
                        <GameUiSvgIcon themeId={theme.id} kind="heart-full" tokens={specimenTokens} />
                      </span>
                      <span className="w-4 h-4 inline-flex">
                        <GameUiSvgIcon themeId={theme.id} kind="heart-full" tokens={specimenTokens} />
                      </span>
                      <span className="w-4 h-4 inline-flex opacity-45">
                        <GameUiSvgIcon themeId={theme.id} kind="heart-empty" tokens={specimenTokens} />
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs font-extrabold">
                      <span className="w-4 h-4 inline-flex">
                        <GameUiSvgIcon themeId={theme.id} kind="coin" tokens={specimenTokens} />
                      </span>
                      <span>12</span>
                      <span
                        className="ml-1 px-1.5 py-0.5 text-[10px] font-extrabold"
                        style={{
                          backgroundColor: specimenTokens.accentColor,
                          color: specimenTokens.accentText,
                          borderRadius: theme.defaultPanelShape === 'pixel' ? '0px' : '6px',
                        }}
                      >
                        II
                      </span>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display font-extrabold text-sm text-[#263D45]">
                        {theme.name}
                      </span>
                      <span className="text-[11px] font-extrabold text-[#168E86]">
                        {active ? '✓ Выбран' : theme.tagline}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#667D82] mt-0.5 leading-snug">
                      {theme.description}
                    </p>
                  </div>
                </button>

                <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#E6EFED]">
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      setPreviewModeState('playing');
                      setPreviewModalThemeId(theme.id);
                    }}
                    className="text-[11px] font-bold text-[#168E86] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Посмотреть</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => applyUiTheme(theme.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer ${
                      active
                        ? 'bg-[#20B5A7] text-white'
                        : 'bg-white border border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                    }`}
                  >
                    {active ? 'Выбран' : 'Выбрать'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 1.7 Live Game Summary Card */}
      <section
        data-testid="setup-live-preview-card"
        className="p-4 sm:p-5 rounded-3xl border-2 border-[#20B5A7]/40 bg-gradient-to-r from-[#F4FBF9] via-white to-[#FFFDF4] flex flex-col md:flex-row items-center gap-4"
      >
        <div className="w-24 h-24 rounded-2xl bg-white border border-[#DFE9E7] p-2 flex items-center justify-center shrink-0 shadow-2xs">
          {heroRef ? (
            heroRef.startsWith('blob:') ? (
              <AssetBlobImage
                projectId={project.projectId}
                assetId={heroRef.slice(5)}
                alt={heroName}
                className="w-full h-full object-contain"
              />
            ) : (
              <SpriteImage
                spriteKey={heroRef}
                alt={heroName}
                className="w-full h-full object-contain"
              />
            )
          ) : (
            <Sparkles className="w-8 h-8 text-[#20B5A7]" />
          )}
        </div>

        <div className="flex-1 min-w-0 space-y-2 text-center md:text-left">
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
            <span className="font-display font-extrabold text-base sm:text-lg text-[#263D45]">
              {gameTitle}
            </span>
            <span className="px-2.5 py-0.5 rounded-lg bg-[#EAF8F6] text-[#168E86] text-xs font-bold">
              Мир: {worldTitle}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 text-xs text-[#263D45]">
            <span className="px-2.5 py-1 rounded-xl bg-white border border-[#DFE9E7] font-bold">
              Цель: {activeGoalLabel}
            </span>
            <span className="px-2.5 py-1 rounded-xl bg-white border border-[#DFE9E7] font-bold">
              Сложность: {difficultyLabel}
            </span>
            <span className="px-2.5 py-1 rounded-xl bg-white border border-[#DFE9E7] font-bold">
              Стиль UI: {uiPreset.name}
            </span>
            <span className="px-2.5 py-1 rounded-xl bg-white border border-[#DFE9E7] font-bold inline-flex items-center gap-1">
              <span>Жизни:</span>
              {Array.from({ length: currentLives }).map((_, i) => (
                <span key={i} className="w-3.5 h-3.5 inline-flex">
                  <GameUiSvgIcon themeId={uiConfig.themeId} kind="heart-full" tokens={uiTokens} />
                </span>
              ))}
            </span>
          </div>
        </div>

        {/* 1.8 Primary CTA */}
        <button
          type="button"
          data-testid="setup-proceed-to-level-btn"
          onClick={handleProceed}
          className="btn-game btn-game-primary w-full md:w-auto min-h-[52px] px-6 py-3 text-sm sm:text-base whitespace-nowrap shrink-0"
        >
          <span>Всё готово! Перейти к созданию уровня</span>
          <ArrowRight className="w-5 h-5 shrink-0" />
        </button>
      </section>

      {/* Enlarged UI Theme Preview Modal */}
      {previewModalThemeId && (
        <div
          data-testid="setup-ui-preview-modal"
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-[#14282E]/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewModalThemeId(null)}
        >
          <div
            className="w-full max-w-3xl rounded-3xl bg-white border border-[#DFE9E7] p-4 sm:p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display font-extrabold text-base sm:text-lg text-[#263D45]">
                  Стиль «{getGameUiThemePreset(previewModalThemeId).name}» в игре
                </h3>
                <p className="text-xs text-[#667D82]">
                  {getGameUiThemePreset(previewModalThemeId).description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewModalThemeId(null)}
                aria-label="Закрыть предпросмотр"
                className="p-2 rounded-xl bg-[#F4F8F7] text-[#4C656C] hover:text-[#263D45] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'playing', label: 'В игре' },
                  { id: 'paused', label: 'Пауза' },
                  { id: 'victory', label: 'Победа' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPreviewModeState(tab.id)}
                  className={`px-3 py-1 rounded-xl text-xs font-extrabold cursor-pointer ${
                    previewModeState === tab.id
                      ? 'bg-[#20B5A7] text-white'
                      : 'bg-[#F4F8F7] text-[#4C656C]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div
              ref={stageRef}
              className="relative aspect-video w-full rounded-2xl overflow-hidden border-2 border-[#DFE9E7] bg-[#1D2D34] shadow-md select-none"
            >
              {bgRef.startsWith('blob:') ? (
                <AssetBlobImage
                  projectId={project.projectId}
                  assetId={bgRef.slice(5)}
                  alt="Фон игры"
                  className="absolute inset-0 w-full h-full object-cover"
                />
              ) : (
                <SpriteImage
                  spriteKey={bgRef}
                  alt="Фон игры"
                  className="absolute inset-0 w-full h-full object-cover"
                />
              )}
              <div
                className="absolute left-0 right-0 bottom-0 h-[18%]"
                style={{
                  backgroundColor: level1?.groundColor || bgPreset?.groundColor || '#3E6B48',
                  borderTop: `5px solid ${level1?.groundAccentColor || bgPreset?.groundAccentColor || '#66B05E'}`,
                }}
              />
              {heroRef && (
                <div className="absolute left-[14%] bottom-[17%] w-[13%] h-[28%] flex items-end justify-center pointer-events-none">
                  {heroRef.startsWith('blob:') ? (
                    <AssetBlobImage
                      projectId={project.projectId}
                      assetId={heroRef.slice(5)}
                      alt={heroName}
                      className="max-w-full max-h-full object-contain"
                    />
                  ) : (
                    <SpriteImage
                      spriteKey={heroRef}
                      alt={heroName}
                      className="max-w-full max-h-full object-contain"
                    />
                  )}
                </div>
              )}
              <GameUiStageOverlay
                uiConfig={modalPreviewConfig}
                snap={modalPreviewSnap}
                stageScale={stageScale}
                onTogglePause={() =>
                  setPreviewModeState((m) => (m === 'paused' ? 'playing' : 'paused'))
                }
                onContinue={() => setPreviewModeState('playing')}
                onRestartLevel={() => setPreviewModeState('playing')}
                onNextLevel={() => setPreviewModeState('playing')}
                onRestartGame={() => setPreviewModeState('playing')}
                onReturnToMenu={() => setPreviewModeState('playing')}
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPreviewModalThemeId(null)}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-xs font-bold text-[#263D45] cursor-pointer"
              >
                Закрыть
              </button>
              <button
                type="button"
                onClick={() => {
                  applyUiTheme(previewModalThemeId);
                  setPreviewModalThemeId(null);
                }}
                className="min-h-[40px] px-5 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold cursor-pointer"
              >
                Выбрать стиль «{getGameUiThemePreset(previewModalThemeId).name}»
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
