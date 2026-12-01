import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Sparkles } from 'lucide-react';
import { STAGE_REWARDS } from '../../../data/rewardsConfig';
import {
  awardCoinsIdempotent,
  buildPrimaryGoalFromLegacy,
  createDefaultGameRules,
  createDefaultStartScreenPipeline,
  migrateGameRulesToV5,
  unlockAchievementOnce,
} from '../../../storage/projectFactory';
import type { GameBrief, GameGoalTemplateId, HeroAppearanceConfig, Project } from '../../../types/project';
import {
  appearanceToLegacyHeroDesign,
  doesHeroTextConflictWithCreature,
  resolveHeroAppearance,
  summarizeHeroAppearance,
} from '../../../utils/heroPromptBuilder';
import { soundFx } from '../../../utils/soundFx';
import { GENERATED_IMAGES } from '../../../utils/spriteAssets';
import { SpriteImage } from '../../common/SpriteImage';
import { GOAL_TEMPLATES } from './GameRulesStep';
import { HeroAppearanceEditor } from './HeroAppearanceEditor';

interface GameBriefBuilderProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  initialWizardStep?: 0 | 1 | 2;
  onReturnToStartScreen?: () => void;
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

export function GameBriefBuilder({
  project,
  onUpdateProject,
  initialWizardStep = 0,
  onReturnToStartScreen,
}: GameBriefBuilderProps) {
  const [wizardStep, setWizardStep] = useState<0 | 1 | 2>(initialWizardStep);
  useEffect(() => {
    setWizardStep(initialWizardStep);
  }, [initialWizardStep]);
  const brief = project.gameBrief;

  const updateField = (key: keyof GameBrief, value: string, extraPatch?: Partial<GameBrief>) => {
    onUpdateProject((prev) => ({
      ...prev,
      gameBrief: {
        ...prev.gameBrief,
        [key]: value,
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

  const selectGoalTemplate = (tplId: GameGoalTemplateId, goalText: string) => {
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
    onUpdateProject((prev) => {
      const pipe = prev.startScreenPipeline || createDefaultStartScreenPipeline();
      const prevAppearance = resolveHeroAppearance(prev.gameBrief, pipe.heroDesign);
      const prevAutoSummary = summarizeHeroAppearance('', prevAppearance);
      const currentHero = prev.gameBrief.hero.trim();
      const targetCreature =
        nextAppearance.creatureType === 'Свой вариант'
          ? nextAppearance.customCreatureType || ''
          : nextAppearance.creatureType;
      const shouldRegenerate =
        currentHero.length < 2 ||
        currentHero === prevAutoSummary ||
        doesHeroTextConflictWithCreature(currentHero, targetCreature);
      const nextHeroText = shouldRegenerate
        ? summarizeHeroAppearance('', nextAppearance)
        : summarizeHeroAppearance(prev.gameBrief.hero, nextAppearance);
      return {
        ...prev,
        gameBrief: {
          ...prev.gameBrief,
          genre: '2D-раннер',
          gameplayGenre: '2d-auto-runner',
          heroAppearance: nextAppearance,
          hero: nextHeroText,
        },
        startScreenPipeline: {
          ...pipe,
          heroDesign: appearanceToLegacyHeroDesign(nextAppearance),
        },
      };
    });
  };

  const hasHeroReady =
    brief.hero.trim().length >= 2 || Boolean(heroAppearance.creatureType?.trim());

  const missingFields: string[] = [];
  if (brief.title.trim().length < 2) missingFields.push('Название игры');
  if (!hasHeroReady) missingFields.push('Герой');
  if (brief.world.trim().length < 2) missingFields.push('Мир');
  if (brief.goal.trim().length < 2) missingFields.push('Цель');
  if (brief.item.trim().length < 2) missingFields.push('Что собираем');

  const isBriefReady = missingFields.length === 0;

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

  const isKnownMood = MOOD_OPTIONS.slice(0, -1).includes(brief.moodPalette);

  return (
    <div className="space-y-5">
      {/* 3-Step Wizard Stepper */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {WIZARD_TABS.map((tab) => {
          const active = wizardStep === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                soundFx.playClick();
                setWizardStep(tab.id);
              }}
              className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                active
                  ? 'bg-[#20B5A7] border-[#20B5A7] text-white shadow-sm'
                  : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
              }`}
            >
              {tab.label}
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
                  const active = isCustomBtn ? !isKnownMood : brief.moodPalette === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        updateField('moodPalette', isCustomBtn ? '' : m, {
                          genre: '2D-раннер',
                          gameplayGenre: '2d-auto-runner',
                        });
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
              {!isKnownMood && (
                <input
                  type="text"
                  value={brief.moodPalette}
                  onChange={(e) =>
                    updateField('moodPalette', e.target.value, {
                      genre: '2D-раннер',
                      gameplayGenre: '2d-auto-runner',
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
                Мир игры (выбран на предыдущем шаге — можно уточнить деталями):
              </label>
              <input
                type="text"
                value={brief.world}
                onChange={(e) => updateField('world', e.target.value)}
                placeholder="Например: древний лес с летающими фонарями"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#20B5A7] text-sm"
              />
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
                const selected = (brief.goalTemplateId || 'collect_and_portal') === tpl.id;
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
              <label className="block text-xs font-bold text-[#263D45]">Что собирает герой</label>
              <input
                type="text"
                value={brief.item}
                onChange={(e) => updateField('item', e.target.value)}
                placeholder="Свой вариант или выбери ниже..."
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] focus:bg-white text-sm"
              />
              <div className="flex flex-wrap gap-1">
                {ITEM_CHIPS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => updateField('item', c)}
                    className="px-2 py-0.5 rounded-lg bg-[#F4F8F7] border border-[#DFE9E7] text-[10px] font-semibold text-[#263D45] cursor-pointer"
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#263D45]">Что мешает на пути</label>
              <input
                type="text"
                value={brief.obstacle}
                onChange={(e) => updateField('obstacle', e.target.value)}
                placeholder="Свой вариант или выбери ниже..."
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] focus:bg-white text-sm"
              />
              <div className="flex flex-wrap gap-1">
                {OBSTACLE_CHIPS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => updateField('obstacle', c)}
                    className="px-2 py-0.5 rounded-lg bg-[#F4F8F7] border border-[#DFE9E7] text-[10px] font-semibold text-[#263D45] cursor-pointer"
                  >
                    {c}
                  </button>
                ))}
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
                {FINALE_CHIPS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => updateField('finale', c)}
                    className="px-2.5 py-1 rounded-lg bg-[#F4F8F7] border border-[#DFE9E7] text-[11px] font-semibold text-[#263D45] cursor-pointer"
                  >
                    + {c}
                  </button>
                ))}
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
                  Осталось заполнить: {missingFields.join(', ')}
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

      {/* Wizard Prev/Next Bar */}
      <div className="flex items-center justify-between gap-2 pt-1">
        <button
          type="button"
          disabled={wizardStep === 0}
          onClick={() => {
            soundFx.playClick();
            setWizardStep((s) => (s > 0 ? ((s - 1) as 0 | 1 | 2) : 0));
          }}
          className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-[#DFE9E7] bg-white text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Назад к шагу</span>
        </button>

        {wizardStep < 2 && (
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setWizardStep((s) => (s < 2 ? ((s + 1) as 0 | 1 | 2) : 2));
            }}
            className="btn-game btn-game-accent min-h-[38px] px-4 py-1.5 text-xs"
          >
            <span>Следующий шаг</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {onReturnToStartScreen && (
        <div className="p-3.5 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/50 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-[#168E86]">
            Закончил править внешность героя? Вернись на стартовый экран — Stage 3 покажет подсказку для обновления промпта.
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
            <span>Вернуться к стартовому экрану (Этап 3)</span>
          </button>
        </div>
      )}
    </div>
  );
}
