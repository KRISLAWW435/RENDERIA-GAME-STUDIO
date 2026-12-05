import { useEffect, useState } from 'react';
import { AlertCircle, ArrowLeft, ArrowRight, CheckCircle2, Sparkles } from 'lucide-react';
import { THEME_PACKS } from '../../../assets/starterLibrary';
import { STAGE_REWARDS } from '../../../data/rewardsConfig';
import {
  awardCoinsIdempotent,
  buildPrimaryGoalFromLegacy,
  createDefaultGameRules,
  createDefaultStartScreenPipeline,
  migrateGameRulesToV5,
  unlockAchievementOnce,
} from '../../../storage/projectFactory';
import type {
  GameBrief,
  GameGoalTemplateId,
  HeroAppearanceConfig,
  Project,
  ThemeId,
} from '../../../types/project';
import {
  appearanceToLegacyHeroDesign,
  cleanDuplicatedHeroText,
  doesHeroTextConflictWithCreature,
  isCorruptedHeroDescription,
  resolveHeroAppearance,
  summarizeHeroAppearance,
} from '../../../utils/heroPromptBuilder';
import {
  validateBriefTab1,
  validateBriefTab2,
  validateFullGameBrief,
} from '../../../utils/gameBriefValidation';
import { soundFx } from '../../../utils/soundFx';
import { GENERATED_IMAGES } from '../../../utils/spriteAssets';
import { SpriteImage } from '../../common/SpriteImage';
import { GOAL_TEMPLATES } from './GameRulesStep';
import { HeroAppearanceEditor } from './HeroAppearanceEditor';

interface GameBriefBuilderProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  initialWizardStep?: 0 | 1 | 2;
  onCompleteBrief?: () => void;
  onExitBack?: () => void;
  onReturnToStartScreen?: () => void;
  returnActionLabel?: string;
}

const VISUAL_STYLE_CARDS: Array<{
  id: string;
  title: string;
  hint: string;
  spriteKey?: string;
  imageSrc?: string;
  isCustom?: boolean;
}> = [
  {
    id: 'Stylized 3D',
    title: 'Stylized 3D',
    hint: 'Объёмный мультфильм',
    spriteKey: 'style-3d',
  },
  {
    id: 'Яркая 2D-иллюстрация',
    title: 'Яркая 2D-иллюстрация',
    hint: 'Сочная книжная графика',
    spriteKey: 'style-2d',
  },
  {
    id: 'Пиксель-арт',
    title: 'Пиксель-арт',
    hint: 'Ретро-аркада',
    spriteKey: 'style-pixel',
  },
  {
    id: 'Рисованная сказка',
    title: 'Рисованная сказка',
    hint: 'Акварель и магия',
    spriteKey: 'style-fairytale',
  },
  {
    id: 'Комиксный стиль',
    title: 'Комиксный стиль',
    hint: 'Смелые контуры и экшен',
    imageSrc: GENERATED_IMAGES.gameSplashScene,
  },
  {
    id: 'Свой вариант',
    title: 'Свой вариант',
    hint: 'Придумай уникальный стиль',
    isCustom: true,
  },
];

const MOOD_OPTIONS = [
  'Приключение',
  'Загадка',
  'Фантастика',
  'Фэнтези',
  'Комедия',
  'Светлая и уютная',
  'Свой вариант',
];

const HERO_CHIPS = [
  'Исследователь в очках и с рюкзаком',
  'Быстрый робот с антенной',
  'Рыцарь-лисёнок с фонариком',
  'Космический пилот в шлеме',
];

const ITEM_CHIPS = ['Золотые монеты', 'Изумрудные кристаллы', 'Волшебные ягоды', 'Звёздные ключи'];
const OBSTACLE_CHIPS = ['Древние корни и шипы', 'Лазерные ворота', 'Каменные валуны', 'Классические бомбы'];
const FINALE_CHIPS = ['Открывается светящийся портал домой', 'Герой зажигает древний маяк', 'Запуск звездолёта к победе'];

const WIZARD_TABS = [
  { id: 0, label: '1. Стиль, формат и атмосфера' },
  { id: 1, label: '2. Внешность героя и мир' },
  { id: 2, label: '3. Цель, предметы и название' },
] as const;

function toggleMultiChipValue(currentValue: string, chip: string): string {
  const parts = currentValue
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  const exists = parts.some((p) => p.toLowerCase() === chip.toLowerCase());
  const nextParts = exists
    ? parts.filter((p) => p.toLowerCase() !== chip.toLowerCase())
    : [...parts, chip];
  return nextParts.join(', ');
}

function hasChipSelected(currentValue: string, chip: string): boolean {
  return currentValue
    .split(',')
    .map((p) => p.trim().toLowerCase())
    .includes(chip.toLowerCase());
}

export function GameBriefBuilder({
  project,
  onUpdateProject,
  initialWizardStep = 0,
  onCompleteBrief,
  onExitBack,
  onReturnToStartScreen,
  returnActionLabel,
}: GameBriefBuilderProps) {
  const [wizardStep, setWizardStep] = useState<0 | 1 | 2>(initialWizardStep);
  const [tabErrorItems, setTabErrorItems] = useState<string[]>([]);

  useEffect(() => {
    setWizardStep(initialWizardStep);
    setTabErrorItems([]);
  }, [initialWizardStep]);

  const brief = project.gameBrief;

  const updateField = (key: keyof GameBrief, value: string, extraPatch?: Partial<GameBrief>) => {
    setTabErrorItems([]);
    onUpdateProject((prev) => ({
      ...prev,
      gameBrief: {
        ...prev.gameBrief,
        [key]: value,
        ...(key === 'hero'
          ? {
              heroIsAutoSummary: value.trim().length === 0,
              heroNeedsReviewNotice: false,
            }
          : {}),
        ...extraPatch,
      },
      runnerGame:
        key === 'title'
          ? {
              ...prev.runnerGame,
              startScreen: { ...prev.runnerGame.startScreen, title: value },
              poster: { ...prev.runnerGame.poster, title: value },
            }
          : prev.runnerGame,
    }));
  };

  const selectWorldPreset = (themeId: ThemeId, title: string) => {
    setTabErrorItems([]);
    onUpdateProject((prev) => ({
      ...prev,
      gameBrief: {
        ...prev.gameBrief,
        world: title,
        isCustomWorld: false,
      },
      runnerGame: !prev.runnerGame.startScreen.backgroundRef
        ? {
            ...prev.runnerGame,
            themeId,
          }
        : prev.runnerGame,
    }));
  };

  const selectGoalTemplate = (tplId: GameGoalTemplateId, goalText: string) => {
    setTabErrorItems([]);
    onUpdateProject((prev) => {
      const prevRules = migrateGameRulesToV5(prev.runnerGame.gameRules || createDefaultGameRules());
      const nextPrimary = buildPrimaryGoalFromLegacy(
        tplId,
        prevRules.goalTargetCount,
        prevRules.timerSeconds,
        prevRules.customGoalNote,
      );
      return {
        ...prev,
        gameBrief: {
          ...prev.gameBrief,
          goalTemplateId: tplId,
          goal: tplId === 'custom' ? prev.gameBrief.goal : goalText,
        },
        runnerGame: {
          ...prev.runnerGame,
          gameRules: {
            ...prevRules,
            goalTemplateId: tplId,
            primaryGoal: nextPrimary,
          },
        },
      };
    });
  };

  const heroAppearance = resolveHeroAppearance(brief, project.startScreenPipeline?.heroDesign);

  const updateHeroAppearance = (nextAppearance: HeroAppearanceConfig) => {
    setTabErrorItems([]);
    onUpdateProject((prev) => {
      const pipe = prev.startScreenPipeline || createDefaultStartScreenPipeline();
      const prevAppearance = resolveHeroAppearance(prev.gameBrief, pipe.heroDesign);
      const prevAutoSummary = summarizeHeroAppearance('', prevAppearance);
      const currentHero = prev.gameBrief.hero.trim();
      const targetCreature =
        nextAppearance.creatureType === 'Свой вариант'
          ? nextAppearance.customCreatureType || ''
          : nextAppearance.creatureType;
      const shouldReplaceWithAutoSummary =
        prev.gameBrief.heroIsAutoSummary !== false ||
        currentHero.length < 2 ||
        currentHero === prevAutoSummary ||
        isCorruptedHeroDescription(currentHero) ||
        doesHeroTextConflictWithCreature(currentHero, targetCreature);
      const nextHeroText = shouldReplaceWithAutoSummary
        ? summarizeHeroAppearance('', nextAppearance)
        : cleanDuplicatedHeroText(prev.gameBrief.hero);
      return {
        ...prev,
        gameBrief: {
          ...prev.gameBrief,
          genre: '2D-раннер',
          gameplayGenre: '2d-auto-runner',
          heroAppearance: nextAppearance,
          hero: nextHeroText,
          heroIsAutoSummary: shouldReplaceWithAutoSummary,
          heroNeedsReviewNotice: false,
        },
        startScreenPipeline: {
          ...pipe,
          heroDesign: appearanceToLegacyHeroDesign(nextAppearance),
        },
      };
    });
  };

  const fullValidation = validateFullGameBrief(project);
  const isBriefReady = fullValidation.isValid;

  useEffect(() => {
    if (isBriefReady) {
      const hasAch = project.achievements.some((a) => a.achievementId === 'idea-ready');
      const hasCoin = project.coins.transactions.some(
        (t) => t.idempotencyKey === STAGE_REWARDS.m1BriefMoodboard.id,
      );
      if (!hasAch || !hasCoin) {
        onUpdateProject((prev) => ({
          ...prev,
          achievements: unlockAchievementOnce(prev.achievements, 'idea-ready', 'mission-01'),
          coins: awardCoinsIdempotent(
            prev.coins,
            STAGE_REWARDS.m1BriefMoodboard.amount,
            STAGE_REWARDS.m1BriefMoodboard.reason,
            STAGE_REWARDS.m1BriefMoodboard.id,
            'mission-01',
            'm1-s5-brief',
          ),
        }));
      }
    }
  }, [isBriefReady, onUpdateProject, project.achievements, project.coins.transactions]);

  const knownMoodPresets = MOOD_OPTIONS.slice(0, -1);
  const isCustomMoodActive =
    Boolean(brief.isCustomMood) ||
    (Boolean((brief.moodPalette || '').trim()) && !knownMoodPresets.includes(brief.moodPalette));

  const handlePrimaryNext = () => {
    if (wizardStep === 0) {
      const tab1Res = validateBriefTab1(brief);
      if (!tab1Res.isValid) {
        soundFx.playError();
        setTabErrorItems(tab1Res.missingItems);
        return;
      }
      soundFx.playClick();
      setTabErrorItems([]);
      setWizardStep(1);
      return;
    }

    if (wizardStep === 1) {
      const tab2Res = validateBriefTab2(project);
      if (!tab2Res.isValid) {
        soundFx.playError();
        setTabErrorItems(tab2Res.missingItems);
        return;
      }
      soundFx.playClick();
      setTabErrorItems([]);
      setWizardStep(2);
      return;
    }

    if (!fullValidation.isValid) {
      soundFx.playError();
      setTabErrorItems(fullValidation.missingItems);
      return;
    }

    soundFx.playSuccess();
    setTabErrorItems([]);
    onCompleteBrief?.();
  };

  const handleBack = () => {
    soundFx.playClick();
    setTabErrorItems([]);
    if (wizardStep > 0) {
      setWizardStep((s) => (s > 0 ? ((s - 1) as 0 | 1 | 2) : 0));
      return;
    }
    onExitBack?.();
  };

  return (
    <div className="space-y-5">
      {/* 3-Step Free Wizard Stepper */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {WIZARD_TABS.map((tab) => {
          const active = wizardStep === tab.id;
          const tabDone =
            tab.id === 0
              ? fullValidation.tab1.isValid
              : tab.id === 1
                ? fullValidation.tab2.isValid
                : fullValidation.tab3.isValid;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                soundFx.playClick();
                setTabErrorItems([]);
                setWizardStep(tab.id);
              }}
              className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                active
                  ? 'bg-[#20B5A7] border-[#20B5A7] text-white shadow-sm'
                  : tabDone
                    ? 'bg-[#EAF8F6] border-[#20B5A7]/50 text-[#168E86] hover:border-[#20B5A7]'
                    : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
              }`}
            >
              {tabDone && !active && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Step 1: Visual Style (with Custom Option) + Genre + Mood */}
      {wizardStep === 0 && (
        <div className="space-y-5">
          <div className="space-y-2.5">
            <div className="text-xs font-extrabold text-[#263D45]">
              Выбери визуальный стиль игры (или впиши свой вариант):
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {VISUAL_STYLE_CARDS.map((card) => {
                const selected = card.isCustom
                  ? Boolean(brief.isCustomStyle)
                  : !brief.isCustomStyle && brief.visualStyle === card.id;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      if (card.isCustom) {
                        updateField('visualStyle', brief.isCustomStyle ? brief.visualStyle : '', {
                          isCustomStyle: true,
                        });
                      } else {
                        updateField('visualStyle', card.id, { isCustomStyle: false });
                      }
                    }}
                    className={`rounded-2xl border overflow-hidden text-left transition-all cursor-pointer flex flex-col ${
                      selected
                        ? 'border-[#9679DD] ring-2 ring-[#9679DD]/35 bg-[#F8F5FD]'
                        : 'border-[#DFE9E7] bg-white hover:border-[#9679DD]'
                    }`}
                  >
                    <div className="aspect-video w-full bg-[#E8F1F0] overflow-hidden relative flex items-center justify-center">
                      {card.isCustom ? (
                        <div className="w-full h-full bg-gradient-to-br from-[#F5F2FC] to-[#EAF8F6] flex flex-col items-center justify-center p-2 text-center">
                          <Sparkles className="w-6 h-6 text-[#9679DD]" />
                          <span className="text-[11px] font-bold text-[#6E52B8] mt-1">
                            Свой стиль
                          </span>
                        </div>
                      ) : card.spriteKey ? (
                        <SpriteImage
                          spriteKey={card.spriteKey}
                          alt={card.title}
                          className="w-full h-full object-cover"
                        />
                      ) : card.imageSrc ? (
                        <img
                          src={card.imageSrc}
                          alt={card.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : null}
                      {selected && (
                        <CheckCircle2 className="w-4 h-4 text-[#9679DD] bg-white rounded-full absolute top-1.5 right-1.5 shadow" />
                      )}
                    </div>
                    <div className="p-2.5">
                      <div className="font-display font-extrabold text-xs text-[#263D45] leading-tight">
                        {card.title}
                      </div>
                      <div className="text-[11px] text-[#667D82] mt-0.5">{card.hint}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            {brief.isCustomStyle && (
              <input
                type="text"
                value={brief.visualStyle}
                onChange={(e) => updateField('visualStyle', e.target.value, { isCustomStyle: true })}
                placeholder="Опиши свой стиль: например, бумажная аппликация или лего-стиль"
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#9679DD] bg-[#F8F5FD] text-sm text-[#263D45]"
              />
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2 p-3.5 rounded-2xl bg-[#F4F8F7] border border-[#DFE9E7]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#263D45]">Игровой жанр (механика):</span>
                <span className="px-2.5 py-0.5 rounded-lg bg-[#20B5A7] text-white text-xs font-extrabold">
                  2D-раннер
                </span>
              </div>
              <p className="text-xs text-[#4C656C] leading-relaxed">
                В нашей студии мы делаем именно <strong>2D-раннер</strong> — герой сам бежит вперёд, а игрок перепрыгивает опасности и собирает сокровища. А атмосферу приключения ты выбираешь сам справа!
              </p>
              {brief.legacyGenreTag && (
                <div className="text-[11px] font-semibold text-[#168E86]">
                  Твоя прежняя тема «{brief.legacyGenreTag}» сохранена в атмосфере приключения.
                </div>
              )}
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-extrabold text-[#263D45]">
                Какая атмосфера будет у твоего приключения?
              </label>
              <div className="flex flex-wrap gap-1.5">
                {MOOD_OPTIONS.map((m) => {
                  const isCustomBtn = m === 'Свой вариант';
                  const active = isCustomBtn ? isCustomMoodActive : !isCustomMoodActive && brief.moodPalette === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        if (isCustomBtn) {
                          updateField(
                            'moodPalette',
                            isCustomMoodActive ? brief.moodPalette : '',
                            {
                              genre: '2D-раннер',
                              gameplayGenre: '2d-auto-runner',
                              isCustomMood: true,
                            },
                          );
                        } else {
                          updateField('moodPalette', m, {
                            genre: '2D-раннер',
                            gameplayGenre: '2d-auto-runner',
                            isCustomMood: false,
                          });
                        }
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#20B5A7] text-white border-[#20B5A7]'
                          : 'bg-white text-[#263D45] border-[#DFE9E7] hover:border-[#20B5A7]'
                      }`}
                    >
                      {m}
                    </button>
                  );
                })}
              </div>
              {isCustomMoodActive && (
                <input
                  type="text"
                  value={brief.moodPalette}
                  onChange={(e) =>
                    updateField('moodPalette', e.target.value, {
                      genre: '2D-раннер',
                      gameplayGenre: '2d-auto-runner',
                      isCustomMood: true,
                    })
                  }
                  placeholder="Опиши атмосферу и настроение приключения..."
                  className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-[#20B5A7] bg-white text-sm"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Step 2: Independent Hero Appearance & World */}
      {wizardStep === 1 && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="block text-xs font-bold text-[#263D45]">
                Кто твой главный герой? (идея в одной фразе, не зависит от мира)
              </label>
              <input
                type="text"
                value={brief.hero}
                onChange={(e) => updateField('hero', e.target.value)}
                placeholder="Например: кот-изобретатель в лётных очках"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#20B5A7] text-sm"
              />
              {brief.heroNeedsReviewNotice && (
                <div className="rounded-xl bg-[#FFF9E8] border border-[#F3C54A] px-3 py-2 text-[11px] font-bold text-[#6E5109]">
                  Проверь короткое описание героя выше — старые повторяющиеся фразы были автоматически очищены.
                </div>
              )}
              <div className="flex flex-wrap gap-1.5">
                {HERO_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      updateField('hero', chip);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[#F4F8F7] hover:bg-[#EAF8F6] border border-[#DFE9E7] text-[11px] font-semibold text-[#263D45] cursor-pointer"
                  >
                    + {chip}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-[#263D45]">
                Игровой мир (выбери готовый вариант или опиши свой):
              </label>
              <input
                type="text"
                value={brief.world}
                onChange={(e) =>
                  updateField('world', e.target.value, {
                    isCustomWorld: !THEME_PACKS.some((t) => t.title === e.target.value.trim()),
                  })
                }
                placeholder="Например: древний лес с летающими фонарями"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#20B5A7] text-sm"
              />
              <div className="flex flex-wrap gap-1.5">
                {THEME_PACKS.map((t) => {
                  const active = !brief.isCustomWorld && brief.world.trim() === t.title;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        selectWorldPreset(t.id, t.title);
                      }}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                        active
                          ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                          : 'bg-[#F4F8F7] hover:bg-[#EAF8F6] border-[#DFE9E7] text-[#263D45]'
                      }`}
                    >
                      {t.title}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    updateField('world', brief.isCustomWorld ? brief.world : '', {
                      isCustomWorld: true,
                    });
                  }}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                    brief.isCustomWorld
                      ? 'bg-[#9679DD] border-[#9679DD] text-white'
                      : 'bg-[#F5F2FC] hover:bg-[#EAE3FA] border-[#9679DD]/40 text-[#6E52B8]'
                  }`}
                >
                  Свой вариант
                </button>
              </div>
              <p className="text-[11px] text-[#667D82]">
                Смена мира не сбрасывает внешность героя — оба описания сохраняются отдельно.
              </p>
            </div>
          </div>

          <HeroAppearanceEditor
            appearance={heroAppearance}
            heroIdeaText={brief.hero}
            onChange={updateHeroAppearance}
            compact
          />
        </div>
      )}

      {/* Step 3: Goal Templates + Items + Obstacles + Finale + Title */}
      {wizardStep === 2 && (
        <div className="space-y-4">
          {/* Illustrated Goal Templates */}
          <div className="space-y-2">
            <label className="block text-xs font-extrabold text-[#263D45]">
              Выбери главную цель игры (или задай свой вариант):
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {GOAL_TEMPLATES.slice(0, 4).map((tpl) => {
                const selected = brief.goalTemplateId === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      selectGoalTemplate(tpl.id, tpl.briefGoalText);
                    }}
                    className={`p-2.5 rounded-xl border text-left cursor-pointer transition-all ${
                      selected
                        ? 'bg-[#EAF8F6] border-[#20B5A7] ring-1 ring-[#20B5A7]'
                        : 'bg-white border-[#DFE9E7] hover:border-[#20B5A7]'
                    }`}
                  >
                    <div className="text-[10px] font-bold text-[#168E86]">{tpl.badge}</div>
                    <div className="text-xs font-extrabold text-[#263D45] leading-tight mt-0.5">
                      {tpl.title}
                    </div>
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              value={brief.goal}
              onChange={(e) => updateField('goal', e.target.value, { goalTemplateId: 'custom' })}
              placeholder="Свой вариант цели игры..."
              className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] focus:bg-white text-sm"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-[#263D45] mb-1.5">
                Название игры (появится на твоём мудборде и на стартовом экране — без обязательного шрифта здесь!)
              </label>
              <input
                type="text"
                value={brief.title}
                onChange={(e) => updateField('title', e.target.value)}
                placeholder="Например: Тайна Кристального Леса"
                className="w-full min-h-[46px] px-4 py-2 rounded-xl border-2 border-[#20B5A7]/50 bg-[#F8FBFA] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#20B5A7] text-base font-bold text-[#263D45]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#263D45]">
                Что собирает герой (можно выбрать один или несколько вариантов)
              </label>
              <input
                type="text"
                value={brief.item}
                onChange={(e) => updateField('item', e.target.value)}
                placeholder="Свой вариант или выбери ниже..."
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] focus:bg-white text-sm"
              />
              <div className="flex flex-wrap gap-1">
                {ITEM_CHIPS.map((c) => {
                  const active = hasChipSelected(brief.item, c);
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        updateField('item', toggleMultiChipValue(brief.item, c));
                      }}
                      className={`px-2 py-0.5 rounded-lg border text-[10px] font-semibold cursor-pointer ${
                        active
                          ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                          : 'bg-[#F4F8F7] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                      }`}
                    >
                      {active ? `✓ ${c}` : c}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#263D45]">
                Что мешает на пути (можно выбрать один или несколько вариантов)
              </label>
              <input
                type="text"
                value={brief.obstacle}
                onChange={(e) => updateField('obstacle', e.target.value)}
                placeholder="Свой вариант или выбери ниже..."
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] focus:bg-white text-sm"
              />
              <div className="flex flex-wrap gap-1">
                {OBSTACLE_CHIPS.map((c) => {
                  const active = hasChipSelected(brief.obstacle, c);
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        updateField('obstacle', toggleMultiChipValue(brief.obstacle, c));
                      }}
                      className={`px-2 py-0.5 rounded-lg border text-[10px] font-semibold cursor-pointer ${
                        active
                          ? 'bg-[#9679DD] border-[#9679DD] text-white'
                          : 'bg-[#F4F8F7] border-[#DFE9E7] text-[#263D45] hover:border-[#9679DD]'
                      }`}
                    >
                      {active ? `✓ ${c}` : c}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="md:col-span-2 space-y-1.5">
              <label className="block text-xs font-bold text-[#263D45]">Чем заканчивается игра</label>
              <input
                type="text"
                value={brief.finale}
                onChange={(e) => updateField('finale', e.target.value)}
                placeholder="Свой вариант финала..."
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] focus:bg-white text-sm"
              />
              <div className="flex flex-wrap gap-1.5">
                {FINALE_CHIPS.map((c) => {
                  const active = brief.finale.trim() === c;
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        updateField('finale', c);
                      }}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                        active
                          ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                          : 'bg-[#F4F8F7] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                      }`}
                    >
                      + {c}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Live Moodboard Formula Preview */}
          <div className="p-4 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/40 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#168E86]">
                Мудборд-резюме ({brief.visualStyle || 'Стиль'} · 2D-раннер · {brief.moodPalette || 'Атмосфера'}):
              </span>
              {isBriefReady ? (
                <span className="text-xs font-bold text-[#168E86] inline-flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Паспорт готов · +5 ReCoins и значок «Идея готова»</span>
                </span>
              ) : (
                <span className="text-xs font-semibold text-[#B54325]">
                  Не заполнено: {fullValidation.missingItems.join(', ')}
                </span>
              )}
            </div>
            <p className="text-sm text-[#263D45] leading-relaxed">
              «<strong>{summarizeHeroAppearance(brief.hero, heroAppearance) || brief.hero || '[Герой]'}</strong> отправляется в{' '}
              <strong>{brief.world || '[мир]'}</strong>. Цель: <strong>{brief.goal || '[цель]'}</strong>,
              перепрыгивая <strong>{brief.obstacle || '[преграды]'}</strong> и собирая{' '}
              <strong>{brief.item || '[сокровища]'}</strong>. В финале —{' '}
              <strong>{brief.finale || '[финал]'}</strong>!»
            </p>
          </div>
        </div>
      )}

      {/* Explicit missing fields notice for active tab or full passport */}
      {wizardStep < 2 && tabErrorItems.length > 0 && (
        <div className="rounded-2xl bg-[#FFF4F1] border border-[#E05232]/40 p-3.5 space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#B54325]">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>Чтобы перейти к следующему разделу, заполни обязательные поля:</span>
          </div>
          <ul className="list-disc pl-5 text-xs text-[#7E2D18] space-y-0.5">
            {tabErrorItems.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      )}

      {wizardStep === 2 && !fullValidation.isValid && (
        <div className="rounded-2xl bg-[#FFF9E8] border border-[#F3C54A]/70 p-4 space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#6E5109]">
            <AlertCircle className="w-4 h-4 text-[#D99B16] shrink-0" />
            <span>Чтобы завершить паспорт игры, осталось заполнить:</span>
          </div>
          <ul className="list-disc pl-5 text-xs text-[#4C3A0D] space-y-0.5">
            {fullValidation.missingItems.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Single Navigation Bar: 1 Small Secondary Back + 1 Large Primary Action */}
      <div className="pt-3 border-t border-[#EDF3F2] flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
        <button
          type="button"
          disabled={wizardStep === 0 && !onExitBack}
          onClick={handleBack}
          className="min-h-[42px] px-4 py-2 rounded-xl border border-[#DFE9E7] bg-white hover:bg-[#F4F8F7] text-xs font-bold text-[#4C656C] inline-flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Назад</span>
        </button>

        <button
          type="button"
          disabled={wizardStep === 2 && !fullValidation.isValid}
          onClick={handlePrimaryNext}
          className="btn-game btn-game-primary w-full sm:w-auto min-h-[48px] px-6 py-2.5 text-sm font-extrabold inline-flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed"
        >
          <span>
            {wizardStep === 0
              ? 'Далее: герой и мир'
              : wizardStep === 1
                ? 'Далее: цель и название'
                : 'Завершить паспорт и продолжить'}
          </span>
          <ArrowRight className="w-4 h-4 shrink-0" />
        </button>
      </div>

      {onReturnToStartScreen && (
        <div className="p-3.5 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/50 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-[#168E86]">
            {returnActionLabel
              ? 'Закончил править внешность героя? Вернись в Урок 2 — промпты и карточка героя обновятся автоматически без потери прогресса.'
              : 'Закончил править внешность героя? Вернись на стартовый экран — Stage 3 покажет подсказку для обновления промпта.'}
          </div>
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              onReturnToStartScreen();
            }}
            className="btn-game btn-game-primary min-h-[38px] px-4 py-1.5 text-xs"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{returnActionLabel || 'Вернуться к стартовому экрану (Этап 3)'}</span>
          </button>
        </div>
      )}
    </div>
  );
}
