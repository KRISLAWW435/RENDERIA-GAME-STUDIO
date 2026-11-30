import { Award, CheckCircle2, Clock, Flag, Sparkles, Star, Target } from 'lucide-react';
import { createDefaultGameRules } from '../../../storage/projectFactory';
import type {
  BonusRuleId,
  GameGoalTemplateId,
  GameRulesConfig,
  Project,
  TimerMode,
} from '../../../types/project';
import { soundFx } from '../../../utils/soundFx';

export const GOAL_TEMPLATES: Array<{
  id: GameGoalTemplateId;
  title: string;
  description: string;
  briefGoalText: string;
  badge: string;
}> = [
  {
    id: 'portal',
    title: 'Добежать до портала',
    description: 'Пройди уровень от старта до светящегося портала финиша.',
    briefGoalText: 'Добежать до финишного портала',
    badge: 'Финиш',
  },
  {
    id: 'collect_n',
    title: 'Собрать N предметов',
    description: 'Уровень сразу засчитывается, как только собрано нужное число наград!',
    briefGoalText: 'Собрать нужное количество сокровищ',
    badge: 'Сбор',
  },
  {
    id: 'collect_and_portal',
    title: 'Собрать сокровища и дойти до портала',
    description: 'Собирай кристаллы по дороге и финишируй у портала.',
    briefGoalText: 'Собрать кристаллы и добежать до портала',
    badge: 'Классика',
  },
  {
    id: 'timed',
    title: 'Успеть до конца таймера',
    description: 'Беги быстро и доберись до финиша, пока не кончилось время!',
    briefGoalText: 'Успеть добежать до финиша за время',
    badge: 'На время',
  },
  {
    id: 'stars_bonus',
    title: 'Добежать и выполнить звёздное условие',
    description: 'Дойди до портала и заработай ★ бонусную звезду за мастерство.',
    briefGoalText: 'Дойти до финиша и открыть бонусную звезду',
    badge: 'Звезда ★',
  },
  {
    id: 'reach_zone',
    title: 'Открыть финальную зону',
    description: 'Преодолей преграды и доберись до безопасной локации в конце пути.',
    briefGoalText: 'Преодолеть преграды и открыть финальную зону',
    badge: 'Приключение',
  },
  {
    id: 'custom',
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

const BONUS_RULES: Array<{ id: BonusRuleId; title: string; detail: string }> = [
  { id: 'collect_5', title: 'Собери 5+ предметов', detail: 'Звезда ★ за 5 или больше собранных предметов' },
  { id: 'collect_10', title: 'Собери 10+ предметов', detail: 'Звезда ★ для внимательных собирателей' },
  { id: 'score_50', title: 'Набери 50+ очков', detail: 'Звезда ★ за высокий игровой счёт' },
  { id: 'no_damage', title: 'Пройди без потери жизней', detail: 'Звезда ★ за идеальный забег без столкновений' },
  { id: 'beat_timer', title: 'Финишируй быстрее 30с', detail: 'Звезда ★ за скоростное прохождение' },
];

const CLEAR_BONUS_OPTIONS: Array<0 | 50 | 100 | 150> = [0, 50, 100, 150];

interface GameRulesStepProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  compact?: boolean;
}

export function GameRulesStep({ project, onUpdateProject, compact = false }: GameRulesStepProps) {
  const rules: GameRulesConfig = project.runnerGame.gameRules || createDefaultGameRules();

  const patchRules = (patch: Partial<GameRulesConfig>, syncBriefGoal?: string) => {
    onUpdateProject((prev) => {
      const current = prev.runnerGame.gameRules || createDefaultGameRules();
      const nextRules = { ...current, ...patch };
      return {
        ...prev,
        gameBrief:
          syncBriefGoal !== undefined
            ? {
                ...prev.gameBrief,
                goalTemplateId: nextRules.goalTemplateId,
                goal: syncBriefGoal || prev.gameBrief.goal,
              }
            : {
                ...prev.gameBrief,
                goalTemplateId: nextRules.goalTemplateId,
              },
        runnerGame: {
          ...prev.runnerGame,
          gameRules: nextRules,
        },
      };
    });
  };

  return (
    <div className="space-y-5">
      {/* 1. Goal Templates */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-extrabold text-[#263D45]">
          <Target className="w-4 h-4 text-[#20B5A7]" />
          <span>1. Главная цель уровня (шаблон правил):</span>
        </div>
        <div className={`grid gap-2.5 ${compact ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'}`}>
          {GOAL_TEMPLATES.map((tpl) => {
            const selected = rules.goalTemplateId === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  const patch: Partial<GameRulesConfig> = { goalTemplateId: tpl.id };
                  if (tpl.id === 'timed' && rules.timerMode === 'off') {
                    patch.timerMode = '45';
                    patch.timerSeconds = 45;
                  }
                  patchRules(
                    patch,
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
                <div className="font-display font-extrabold text-xs text-[#263D45]">
                  {tpl.title}
                </div>
                <p className="text-[11px] text-[#667D82] mt-1 leading-snug">{tpl.description}</p>
              </button>
            );
          })}
        </div>

        {(rules.goalTemplateId === 'collect_n' || rules.goalTemplateId === 'collect_and_portal') && (
          <div className="p-3 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7] flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-bold text-[#263D45]">
              Сколько предметов нужно собрать на уровне:
            </span>
            <div className="flex items-center gap-2">
              {[3, 5, 8, 10].map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    patchRules({ goalTargetCount: cnt });
                  }}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-bold border cursor-pointer ${
                    rules.goalTargetCount === cnt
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

        {rules.goalTemplateId === 'custom' && (
          <div className="p-3 rounded-xl bg-[#F8F5FD] border border-[#9679DD]/35 space-y-1.5">
            <label className="block text-xs font-bold text-[#263D45]">
              Напиши свой вариант цели игры:
            </label>
            <input
              type="text"
              value={rules.customGoalNote || ''}
              onChange={(e) => {
                const txt = e.target.value;
                patchRules({ customGoalNote: txt }, txt);
              }}
              placeholder="Например: собрать 7 ключей и разбудить дракона"
              className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-white text-sm text-[#263D45]"
            />
          </div>
        )}
      </div>

      {/* 2. Level Timer */}
      <div className="p-4 rounded-2xl border border-[#DFE9E7] bg-white space-y-3">
        <div className="flex items-center gap-2 text-xs font-extrabold text-[#263D45]">
          <Clock className="w-4 h-4 text-[#F28C69]" />
          <span>2. Таймер уровня (по желанию):</span>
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
                  patchRules({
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
                    patchRules({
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
                  patchRules({ timeUpOutcome: 'retry' });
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
                  patchRules({ timeUpOutcome: 'finish' });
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

      {/* 3. Bonus Star & Level Clear Game Points */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 rounded-2xl border border-[#DFE9E7] bg-white space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-extrabold text-[#263D45]">
            <Star className="w-4 h-4 text-[#D99B16]" />
            <span>3. Условие для бонусной звезды ★ в игре:</span>
          </div>
          <div className="space-y-1.5">
            {BONUS_RULES.map((br) => {
              const active = rules.bonusRuleId === br.id;
              return (
                <button
                  key={br.id}
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    patchRules({ bonusRuleId: br.id });
                  }}
                  className={`w-full px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#FFF9E8] border-[#F3C54A] text-[#5D4408]'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#F3C54A]'
                  }`}
                >
                  <div className="font-bold text-xs">{br.title}</div>
                  <div className="text-[11px] opacity-80">{br.detail}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-4 rounded-2xl border border-[#DFE9E7] bg-white space-y-3 flex flex-col justify-between">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-extrabold text-[#263D45]">
              <Flag className="w-4 h-4 text-[#9679DD]" />
              <span>4. Бонусные игровые очки за финиш уровня:</span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {CLEAR_BONUS_OPTIONS.map((pts) => (
                <button
                  key={pts}
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    patchRules({ levelClearBonusPoints: pts });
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
          </div>

          <div className="p-3 rounded-xl bg-[#F4F8F7] border border-[#DFE9E7] text-xs text-[#667D82] leading-relaxed flex items-start gap-2">
            <Award className="w-4 h-4 text-[#20B5A7] shrink-0 mt-0.5" />
            <span>
              <strong>Игровые очки</strong> начисляются внутри самой игры на экране победы. Это
              игровая награда для игрока, а не валюта студии ReCoins!
            </span>
          </div>
        </div>
      </div>

      <div className="p-3.5 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/35 flex items-center gap-2.5 text-xs text-[#168E86] font-semibold">
        <Sparkles className="w-4 h-4 shrink-0" />
        <span>
          Правила сразу применяются в окне Play Preview и попадут в автономный HTML-файл твоей игры.
        </span>
      </div>
    </div>
  );
}
