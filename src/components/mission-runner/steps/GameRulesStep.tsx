import { useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  Flag,
  Layers,
  Plus,
  Sparkles,
  Star,
  Target,
  Trash2,
} from 'lucide-react';
import {
  buildPrimaryGoalFromLegacy,
  createDefaultGameRules,
  migrateGameRulesToV5,
  primaryGoalToLegacyTemplate,
} from '../../../storage/projectFactory';
import type {
  BonusGoalConfig,
  BonusGoalRuleId,
  GameGoalTemplateId,
  GameRulesConfig,
  PrimaryGoalConfig,
  PrimaryGoalType,
  Project,
  TimerMode,
} from '../../../types/project';
import { clampHeroGameplayConfig } from '../../../utils/heroConfig';
import { soundFx } from '../../../utils/soundFx';

export const GOAL_TEMPLATES: Array<{
  id: GameGoalTemplateId;
  primaryType: PrimaryGoalType;
  title: string;
  description: string;
  briefGoalText: string;
  badge: string;
}> = [
  {
    id: 'portal',
    primaryType: 'portal',
    title: 'Добежать до портала',
    description: 'Пройди уровень от старта до светящегося портала финиша.',
    briefGoalText: 'Добежать до финишного портала',
    badge: 'Финиш',
  },
  {
    id: 'collect_n',
    primaryType: 'collect_n',
    title: 'Собрать N предметов',
    description: 'Уровень засчитывается, как только собрано нужное число наград!',
    briefGoalText: 'Собрать нужное количество сокровищ',
    badge: 'Сбор',
  },
  {
    id: 'collect_and_portal',
    primaryType: 'collect_and_portal',
    title: 'Собрать сокровища и дойти до портала',
    description: 'Сначала собери нужное число наград, затем коснись финишного портала.',
    briefGoalText: 'Собрать сокровища и добежать до портала',
    badge: 'Классика',
  },
  {
    id: 'timed',
    primaryType: 'timed',
    title: 'Успеть до конца таймера',
    description: 'Беги быстро и доберись до финиша, пока не кончилось время!',
    briefGoalText: 'Успеть добежать до финиша за время',
    badge: 'На время',
  },
  {
    id: 'defeat_boss',
    primaryType: 'defeat_boss',
    title: 'Победить босса',
    description: 'Уровень засчитывается, когда ты победишь финального босса уровня!',
    briefGoalText: 'Победить босса уровня',
    badge: 'Босс',
  },
  {
    id: 'custom',
    primaryType: 'custom',
    title: 'Свой вариант цели',
    description: 'Напиши свою особую цель игры для экрана паспорта и старта.',
    briefGoalText: '',
    badge: 'Свой',
  },
];

const TIMER_MODES: Array<{ id: TimerMode; label: string; seconds: number }> = [
  { id: 'off', label: 'Без таймера', seconds: 45 },
  { id: '30', label: '30 сек', seconds: 30 },
  { id: '45', label: '45 сек', seconds: 45 },
  { id: '60', label: '60 сек', seconds: 60 },
  { id: 'custom', label: 'Своё время', seconds: 50 },
];

const BONUS_GOAL_TYPES: Array<{
  ruleId: BonusGoalRuleId;
  title: string;
  defaultLabel: string;
  needsTarget?: boolean;
  targetHint?: string;
  defaultTarget?: number;
}> = [
  {
    ruleId: 'collect_n',
    title: 'Собрать больше предметов',
    defaultLabel: 'Собрать 8 предметов за забег',
    needsTarget: true,
    targetHint: 'Сколько предметов:',
    defaultTarget: 8,
  },
  {
    ruleId: 'no_damage',
    title: 'Пройти без потери жизней',
    defaultLabel: 'Пройти уровень без единого столкновения',
  },
  {
    ruleId: 'beat_timer',
    title: 'Уложиться быстрее N сек.',
    defaultLabel: 'Финишировать быстрее 25 секунд',
    needsTarget: true,
    targetHint: 'Макс. секунд:',
    defaultTarget: 25,
  },
  {
    ruleId: 'collect_rare',
    title: 'Найти редкий бонус (кристалл / сундук)',
    defaultLabel: 'Найти хотя бы 1 редкий предмет',
    needsTarget: true,
    targetHint: 'Минимум шт.:',
    defaultTarget: 1,
  },
  {
    ruleId: 'score_target',
    title: 'Набрать N игровых очков',
    defaultLabel: 'Набрать 60 игровых очков',
    needsTarget: true,
    targetHint: 'Цель очков:',
    defaultTarget: 60,
  },
  {
    ruleId: 'avoid_hazard',
    title: 'Почти без ошибок (не больше N)',
    defaultLabel: 'Задеть не больше 1 препятствия',
    needsTarget: true,
    targetHint: 'Макс. касаний:',
    defaultTarget: 1,
  },
];

const CLEAR_BONUS_OPTIONS: Array<0 | 50 | 100 | 150> = [0, 50, 100, 150];
const BONUS_REWARD_POINTS = [25, 50, 75, 100] as const;

interface GameRulesStepProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  compact?: boolean;
  hideBossGoal?: boolean;
  onConfirmInteraction?: () => void;
  rulesConfirmed?: boolean;
}

export function GameRulesStep({
  project,
  onUpdateProject,
  compact = false,
  hideBossGoal = false,
  onConfirmInteraction,
  rulesConfirmed = false,
}: GameRulesStepProps) {
  const [scope, setScope] = useState<string>('global');
  const rules: GameRulesConfig = migrateGameRulesToV5(
    project.runnerGame.gameRules || createDefaultGameRules(),
  );
  const levels = project.runnerGame.levels || [];
  const activeLevel = scope === 'global' ? null : levels.find((l) => l.id === scope) || null;

  const currentPrimaryGoal: PrimaryGoalConfig =
    activeLevel?.primaryGoal ||
    rules.primaryGoal ||
    buildPrimaryGoalFromLegacy(
      rules.goalTemplateId,
      rules.goalTargetCount,
      rules.timerSeconds,
      rules.customGoalNote,
    );

  const currentBonusGoals: BonusGoalConfig[] =
    activeLevel?.bonusGoals ?? rules.bonusGoals ?? [];

  const updateScopedGoals = (
    nextPrimary: PrimaryGoalConfig,
    nextBonuses: BonusGoalConfig[],
    syncBriefGoal?: string,
  ) => {
    onUpdateProject((prev) => {
      const currentRules = migrateGameRulesToV5(
        prev.runnerGame.gameRules || createDefaultGameRules(),
      );
      if (scope !== 'global') {
        return {
          ...prev,
          runnerGame: {
            ...prev.runnerGame,
            levels: prev.runnerGame.levels.map((lvl) =>
              lvl.id === scope
                ? { ...lvl, primaryGoal: nextPrimary, bonusGoals: nextBonuses }
                : lvl,
            ),
          },
        };
      }
      const nextTemplate = primaryGoalToLegacyTemplate(nextPrimary.type);
      const nextRules: GameRulesConfig = {
        ...currentRules,
        goalTemplateId: nextTemplate,
        goalTargetCount: nextPrimary.targetCount ?? currentRules.goalTargetCount,
        timerSeconds: nextPrimary.timerSeconds ?? currentRules.timerSeconds,
        timerMode:
          nextPrimary.type === 'timed' && currentRules.timerMode === 'off'
            ? '45'
            : currentRules.timerMode,
        customGoalNote:
          nextPrimary.type === 'custom'
            ? nextPrimary.customNote || nextPrimary.label
            : currentRules.customGoalNote,
        primaryGoal: nextPrimary,
        bonusGoals: nextBonuses,
      };
      return {
        ...prev,
        gameBrief:
          syncBriefGoal !== undefined
            ? {
                ...prev.gameBrief,
                goalTemplateId: nextTemplate,
                goal: syncBriefGoal || prev.gameBrief.goal,
              }
            : {
                ...prev.gameBrief,
                goalTemplateId: nextTemplate,
              },
        runnerGame: {
          ...prev.runnerGame,
          gameRules: nextRules,
        },
      };
    });
    onConfirmInteraction?.();
  };

  const patchGlobalRules = (patch: Partial<GameRulesConfig>) => {
    onUpdateProject((prev) => {
      const current = migrateGameRulesToV5(
        prev.runnerGame.gameRules || createDefaultGameRules(),
      );
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          gameRules: { ...current, ...patch },
        },
      };
    });
    onConfirmInteraction?.();
  };

  const handleAddBonusGoal = () => {
    soundFx.playClick();
    const usedIds = new Set(currentBonusGoals.map((b) => b.ruleId));
    const nextTpl = BONUS_GOAL_TYPES.find((t) => !usedIds.has(t.ruleId)) || BONUS_GOAL_TYPES[0];
    const newGoal: BonusGoalConfig = {
      id: `bg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ruleId: nextTpl.ruleId,
      label: nextTpl.defaultLabel,
      targetValue: nextTpl.defaultTarget,
      rewardType: currentBonusGoals.length === 0 ? 'star' : 'points',
      rewardPoints: 50,
      enabled: true,
    };
    updateScopedGoals(currentPrimaryGoal, [...currentBonusGoals, newGoal]);
  };

  const handleResetLevelToGlobal = () => {
    if (!activeLevel) return;
    soundFx.playClick();
    onUpdateProject((prev) => ({
      ...prev,
      runnerGame: {
        ...prev.runnerGame,
        levels: prev.runnerGame.levels.map((lvl) => {
          if (lvl.id !== activeLevel.id) return lvl;
          const copy = { ...lvl };
          delete copy.primaryGoal;
          delete copy.bonusGoals;
          return copy;
        }),
      },
    }));
  };

  return (
    <div className="space-y-5">
      {/* Level Scope Selector */}
      {levels.length > 0 && (
        <div className="p-3 rounded-2xl bg-[#F4F8F7] border border-[#DFE9E7] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-extrabold text-[#263D45]">
            <Layers className="w-4 h-4 text-[#20B5A7]" />
            <span>Для какого уровня настраиваем цели:</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setScope('global');
              }}
              className={`px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
                scope === 'global'
                  ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                  : 'bg-white border-[#DFE9E7] text-[#263D45]'
              }`}
            >
              Общие для всех
            </button>
            {levels.map((lvl, idx) => {
              const hasOverride = Boolean(lvl.primaryGoal || lvl.bonusGoals);
              return (
                <button
                  key={lvl.id}
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    setScope(lvl.id);
                  }}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer inline-flex items-center gap-1 ${
                    scope === lvl.id
                      ? 'bg-[#9679DD] border-[#9679DD] text-white'
                      : 'bg-white border-[#DFE9E7] text-[#263D45]'
                  }`}
                >
                  <span>Ур. {idx + 1}</span>
                  {hasOverride && <span className="text-[10px] opacity-85">•</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {activeLevel && (
        <div className="p-3 rounded-xl bg-[#F8F5FD] border border-[#9679DD]/35 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-[#6E52B8]">
            Настройка правил только для «{activeLevel.name}»
            {!activeLevel.primaryGoal && !activeLevel.bonusGoals
              ? ' (сейчас используются общие правила)'
              : ' (заданы свои правила уровня)'}
          </span>
          {(activeLevel.primaryGoal || activeLevel.bonusGoals) && (
            <button
              type="button"
              onClick={handleResetLevelToGlobal}
              className="px-2.5 py-1 rounded-lg bg-white border border-[#9679DD]/40 text-[11px] font-bold text-[#6E52B8] cursor-pointer"
            >
              Вернуть общие правила
            </button>
          )}
        </div>
      )}

      {/* 1. Primary Goal: Как пройти уровень? */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-extrabold text-[#263D45]">
          <Target className="w-4 h-4 text-[#20B5A7]" />
          <span>1. Как пройти уровень? (1 обязательная главная цель):</span>
        </div>
        <div
          className={`grid gap-2.5 ${
            compact ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
          }`}
        >
          {GOAL_TEMPLATES.filter((tpl) => !(hideBossGoal && tpl.id === 'defeat_boss')).map((tpl) => {
            const selected = currentPrimaryGoal.type === tpl.primaryType;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  const nextPrimary = buildPrimaryGoalFromLegacy(
                    tpl.id,
                    currentPrimaryGoal.targetCount ?? rules.goalTargetCount ?? 5,
                    currentPrimaryGoal.timerSeconds ?? rules.timerSeconds ?? 45,
                    currentPrimaryGoal.customNote ?? rules.customGoalNote,
                  );
                  updateScopedGoals(
                    nextPrimary,
                    currentBonusGoals,
                    tpl.id === 'custom' ? undefined : tpl.briefGoalText,
                  );
                }}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer relative ${
                  selected
                    ? 'border-[#20B5A7] bg-[#EAF8F6] ring-2 ring-[#20B5A7]/25'
                    : 'border-[#DFE9E7] bg-white hover:border-[#20B5A7]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-[#F4F8F7] text-[#168E86] border border-[#DFE9E7]">
                    {tpl.badge}
                  </span>
                  {selected && <CheckCircle2 className="w-4 h-4 text-[#20B5A7]" />}
                </div>
                <div className="font-display font-extrabold text-xs text-[#263D45]">{tpl.title}</div>
                <p className="text-[11px] text-[#667D82] mt-1 leading-snug">{tpl.description}</p>
              </button>
            );
          })}
        </div>

        {(currentPrimaryGoal.type === 'collect_n' ||
          currentPrimaryGoal.type === 'collect_and_portal') && (
          <div className="p-3 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7] flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-bold text-[#263D45]">
              Сколько предметов нужно собрать для победы:
            </span>
            <div className="flex items-center gap-2">
              {[3, 5, 8, 10].map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    const nextPrimary: PrimaryGoalConfig = {
                      ...currentPrimaryGoal,
                      targetCount: cnt,
                      label:
                        currentPrimaryGoal.type === 'collect_n'
                          ? `Собрать ${cnt} предметов`
                          : `Собрать ${cnt} предметов и добежать до портала`,
                    };
                    updateScopedGoals(nextPrimary, currentBonusGoals);
                  }}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-bold border cursor-pointer ${
                    (currentPrimaryGoal.targetCount ?? 5) === cnt
                      ? 'bg-[#20B5A7] text-white border-[#20B5A7]'
                      : 'bg-white text-[#263D45] border-[#DFE9E7]'
                  }`}
                >
                  {cnt} шт.
                </button>
              ))}
            </div>
          </div>
        )}

        {currentPrimaryGoal.type === 'timed' && (
          <div className="p-3 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7] flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-bold text-[#263D45]">
              Сколько секунд даётся на прохождение:
            </span>
            <div className="flex items-center gap-2">
              {[25, 35, 45, 60].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    const nextPrimary: PrimaryGoalConfig = {
                      ...currentPrimaryGoal,
                      timerSeconds: sec,
                      label: `Добежать до финиша за ${sec} сек.`,
                    };
                    updateScopedGoals(nextPrimary, currentBonusGoals);
                  }}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-bold border cursor-pointer ${
                    (currentPrimaryGoal.timerSeconds ?? 45) === sec
                      ? 'bg-[#20B5A7] text-white border-[#20B5A7]'
                      : 'bg-white text-[#263D45] border-[#DFE9E7]'
                  }`}
                >
                  {sec} сек.
                </button>
              ))}
            </div>
          </div>
        )}

        {currentPrimaryGoal.type === 'custom' && (
          <div className="p-3 rounded-xl bg-[#F8F5FD] border border-[#9679DD]/35 space-y-1.5">
            <label className="block text-xs font-bold text-[#263D45]">
              Напиши свой вариант главной цели уровня:
            </label>
            <input
              type="text"
              value={currentPrimaryGoal.customNote || currentPrimaryGoal.label || ''}
              onChange={(e) => {
                const txt = e.target.value;
                updateScopedGoals(
                  {
                    type: 'custom',
                    label: txt || 'Особое задание уровня',
                    customNote: txt,
                  },
                  currentBonusGoals,
                  txt,
                );
              }}
              placeholder="Например: собрать 7 ключей и разбудить дракона"
              className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-white text-sm text-[#263D45]"
            />
          </div>
        )}
      </div>

      {/* 2. Global Timer Controls */}
      <div className="p-4 rounded-2xl border border-[#DFE9E7] bg-white space-y-3">
        <div className="flex items-center gap-2 text-xs font-extrabold text-[#263D45]">
          <Clock className="w-4 h-4 text-[#F28C69]" />
          <span>2. Общий таймер игры (по желанию):</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {TIMER_MODES.map((tm) => {
            const active = rules.timerMode === tm.id;
            return (
              <button
                key={tm.id}
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  patchGlobalRules({
                    timerMode: tm.id,
                    timerSeconds: tm.id === 'custom' ? rules.timerSeconds : tm.seconds,
                  });
                }}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
                  active
                    ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                    : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                }`}
              >
                {tm.label}
              </button>
            );
          })}
        </div>

        {rules.timerMode !== 'off' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            {rules.timerMode === 'custom' && (
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-[#667D82]">Секунд:</span>
                <input
                  type="number"
                  min={15}
                  max={180}
                  value={rules.timerSeconds}
                  onChange={(e) =>
                    patchGlobalRules({
                      timerSeconds: Math.max(15, Math.min(180, Number(e.target.value) || 45)),
                    })
                  }
                  className="w-24 min-h-[36px] px-3 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-sm font-bold text-[#263D45]"
                />
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-[#667D82]">Когда время кончится:</span>
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  patchGlobalRules({ timeUpOutcome: 'retry' });
                }}
                className={`px-3 py-1 rounded-lg border text-xs font-bold cursor-pointer ${
                  rules.timeUpOutcome === 'retry'
                    ? 'bg-[#FFF3EF] border-[#F28C69] text-[#B54325]'
                    : 'bg-white border-[#DFE9E7] text-[#667D82]'
                }`}
              >
                Попробовать снова
              </button>
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  patchGlobalRules({ timeUpOutcome: 'finish' });
                }}
                className={`px-3 py-1 rounded-lg border text-xs font-bold cursor-pointer ${
                  rules.timeUpOutcome === 'finish'
                    ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#168E86]'
                    : 'bg-white border-[#DFE9E7] text-[#667D82]'
                }`}
              >
                Завершить с очками
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 2.5 Hero Lives & Lose Conditions */}
      <div className="p-4 rounded-2xl border border-[#DFE9E7] bg-white space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-extrabold text-[#263D45]">
            Жизни героя и условие поражения:
          </span>
          <div className="flex items-center gap-1.5">
            {[1, 2, 3, 4, 5].map((hpVal) => {
              const curLives = project.runnerGame.character.gameplay?.maxHp ?? project.runnerGame.lives ?? 3;
              return (
                <button
                  key={hpVal}
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    onUpdateProject((prev) => ({
                      ...prev,
                      runnerGame: {
                        ...prev.runnerGame,
                        lives: hpVal,
                        character: {
                          ...prev.runnerGame.character,
                          gameplay: clampHeroGameplayConfig(
                            {
                              ...(prev.runnerGame.character.gameplay || {}),
                              maxHp: hpVal,
                            },
                            hpVal,
                          ),
                        },
                      },
                    }));
                    onConfirmInteraction?.();
                  }}
                  className={`min-h-[34px] px-3 rounded-lg border text-xs font-bold cursor-pointer ${
                    curLives === hpVal
                      ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                  }`}
                >
                  {hpVal} ♥
                </button>
              );
            })}
          </div>
        </div>
        <p className="text-[11px] text-[#667D82]">
          Поражение наступает, когда у героя заканчиваются все жизни (от шипов, врагов или падения в пропасть)
          {rules.timerMode !== 'off' && rules.timeUpOutcome === 'retry'
            ? ' или заканчивается таймер уровня.'
            : '.'}
        </p>
      </div>

      {/* 3. Dynamic Bonus Goals List + Clear Bonus */}
      <div className="p-4 rounded-2xl border border-[#DFE9E7] bg-white space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 text-xs font-extrabold text-[#263D45]">
              <Star className="w-4 h-4 text-[#D99B16]" />
              <span>3. Хочешь усложнить? Добавь бонусные задания</span>
            </div>
            <p className="text-[11px] text-[#667D82] mt-0.5">
              Бонусные цели не мешают пройти уровень, но дают ★ звезду или дополнительные игровые очки!
            </p>
          </div>
          <button
            type="button"
            onClick={handleAddBonusGoal}
            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#FFF9E8] hover:bg-[#F3C54A]/35 border border-[#F3C54A] text-xs font-extrabold text-[#5D4408] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Добавить дополнительную цель</span>
          </button>
        </div>

        {currentBonusGoals.length === 0 ? (
          <div className="p-3 rounded-xl bg-[#F8FBFA] border border-dashed border-[#DFE9E7] text-xs text-[#667D82]">
            Пока нет дополнительных целей. Нажми кнопку выше, чтобы добавить бонусное испытание!
          </div>
        ) : (
          <div className="space-y-2.5">
            {currentBonusGoals.map((bg, idx) => {
              const meta =
                BONUS_GOAL_TYPES.find((t) => t.ruleId === bg.ruleId) || BONUS_GOAL_TYPES[0];
              const updateItem = (partial: Partial<BonusGoalConfig>) => {
                const nextList = currentBonusGoals.map((item) =>
                  item.id === bg.id ? { ...item, ...partial } : item,
                );
                updateScopedGoals(currentPrimaryGoal, nextList);
              };
              const removeItem = () => {
                soundFx.playClick();
                updateScopedGoals(
                  currentPrimaryGoal,
                  currentBonusGoals.filter((item) => item.id !== bg.id),
                );
              };

              return (
                <div
                  key={bg.id}
                  className="p-3 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] space-y-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-extrabold text-[#263D45]">
                      Бонус-цель #{idx + 1}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => updateItem({ enabled: bg.enabled === false })}
                        className={`px-2 py-0.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                          bg.enabled !== false
                            ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#168E86]'
                            : 'bg-white border-[#DFE9E7] text-[#667D82]'
                        }`}
                      >
                        {bg.enabled !== false ? 'Активна' : 'Отключена'}
                      </button>
                      <button
                        type="button"
                        onClick={removeItem}
                        aria-label="Удалить дополнительную цель"
                        className="p-1.5 rounded-lg bg-white border border-[#DFE9E7] hover:border-[#F28C69] text-[#B54325] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <select
                      aria-label="Условие дополнительной цели"
                      value={bg.ruleId}
                      onChange={(e) => {
                        const nextRule = e.target.value as BonusGoalRuleId;
                        const nextMeta =
                          BONUS_GOAL_TYPES.find((t) => t.ruleId === nextRule) || BONUS_GOAL_TYPES[0];
                        updateItem({
                          ruleId: nextRule,
                          label: nextMeta.defaultLabel,
                          targetValue: nextMeta.defaultTarget,
                        });
                      }}
                      className="min-h-[36px] px-2.5 py-1 rounded-xl border border-[#DFE9E7] bg-white font-bold text-[#263D45]"
                    >
                      {BONUS_GOAL_TYPES.map((t) => (
                        <option key={t.ruleId} value={t.ruleId}>
                          {t.title}
                        </option>
                      ))}
                    </select>

                    <input
                      type="text"
                      value={bg.label}
                      onChange={(e) => updateItem({ label: e.target.value })}
                      placeholder="Название бонусного задания..."
                      className="min-h-[36px] px-2.5 py-1 rounded-xl border border-[#DFE9E7] bg-white font-semibold text-[#263D45]"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    {meta.needsTarget && (
                      <label className="flex items-center gap-1.5 font-semibold text-[#667D82]">
                        <span>{meta.targetHint || 'Число:'}</span>
                        <input
                          type="number"
                          min={1}
                          max={999}
                          value={bg.targetValue ?? meta.defaultTarget ?? 5}
                          onChange={(e) =>
                            updateItem({ targetValue: Math.max(1, Number(e.target.value) || 1) })
                          }
                          className="w-16 min-h-[32px] px-2 rounded-lg border border-[#DFE9E7] bg-white text-[#263D45] font-bold"
                        />
                      </label>
                    )}

                    <div className="flex items-center gap-1.5">
                      <span className="text-[#667D82] font-semibold">Награда:</span>
                      <button
                        type="button"
                        onClick={() => updateItem({ rewardType: 'star' })}
                        className={`px-2 py-1 rounded-lg border font-bold cursor-pointer ${
                          bg.rewardType === 'star'
                            ? 'bg-[#FFF9E8] border-[#F3C54A] text-[#5D4408]'
                            : 'bg-white border-[#DFE9E7] text-[#667D82]'
                        }`}
                      >
                        ★ Звезда
                      </button>
                      <button
                        type="button"
                        onClick={() => updateItem({ rewardType: 'points' })}
                        className={`px-2 py-1 rounded-lg border font-bold cursor-pointer ${
                          bg.rewardType === 'points'
                            ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#168E86]'
                            : 'bg-white border-[#DFE9E7] text-[#667D82]'
                        }`}
                      >
                        Игровые очки
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      {BONUS_REWARD_POINTS.map((pts) => (
                        <button
                          key={pts}
                          type="button"
                          onClick={() => updateItem({ rewardPoints: pts })}
                          className={`px-2 py-1 rounded-lg border font-bold cursor-pointer tabular-nums ${
                            bg.rewardPoints === pts
                              ? 'bg-[#9679DD] border-[#9679DD] text-white'
                              : 'bg-white border-[#DFE9E7] text-[#263D45]'
                          }`}
                        >
                          +{pts}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 4. Level Clear Game Points & ReCoins Separation Notice */}
      <div className="p-4 rounded-2xl border border-[#DFE9E7] bg-white space-y-3">
        <div className="flex items-center gap-2 text-xs font-extrabold text-[#263D45]">
          <Flag className="w-4 h-4 text-[#9679DD]" />
          <span>4. Базовая награда игровыми очками за финиш уровня:</span>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {CLEAR_BONUS_OPTIONS.map((pts) => (
            <button
              key={pts}
              type="button"
              onClick={() => {
                soundFx.playClick();
                patchGlobalRules({ levelClearBonusPoints: pts });
              }}
              className={`min-h-[42px] rounded-xl border text-xs font-extrabold cursor-pointer ${
                rules.levelClearBonusPoints === pts
                  ? 'bg-[#9679DD] border-[#9679DD] text-white'
                  : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#9679DD]'
              }`}
            >
              {pts === 0 ? 'Без бонуса' : `+${pts} очк.`}
            </button>
          ))}
        </div>

        <div className="p-3 rounded-xl bg-[#F4F8F7] border border-[#DFE9E7] text-xs text-[#667D82] leading-relaxed flex items-start gap-2">
          <Award className="w-4 h-4 text-[#20B5A7] shrink-0 mt-0.5" />
          <span>
            <strong>Игровые очки</strong> и ★ звёзды начисляются внутри самой игры на экране победы.
            Это награда для игрока, а не валюта студии ReCoins!
          </span>
        </div>
      </div>

      <div className="p-3.5 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/35 flex flex-wrap items-center justify-between gap-2.5 text-xs text-[#168E86] font-semibold">
        <div className="flex items-center gap-2.5 flex-1 min-w-[200px]">
          <Sparkles className="w-4 h-4 shrink-0" />
          <span>
            Главная цель и все бонусные задания сразу работают в Play Preview и сохраняются в автономный HTML-файл твоей игры.
          </span>
        </div>
        {onConfirmInteraction && (
          <button
            type="button"
            onClick={() => {
              soundFx.playSuccess();
              onConfirmInteraction();
            }}
            className={`min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer inline-flex items-center gap-1.5 shrink-0 ${
              rulesConfirmed
                ? 'bg-[#20B5A7] text-white'
                : 'bg-white border border-[#20B5A7] text-[#168E86] hover:bg-[#20B5A7] hover:text-white'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{rulesConfirmed ? 'Правила подтверждены ✓' : 'Применить и подтвердить правила'}</span>
          </button>
        )}
      </div>
    </div>
  );
}
