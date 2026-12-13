import { AlertTriangle, CheckCircle2, Lock } from 'lucide-react';
import type {
  GameRulesConfig,
  PrimaryGoalConfig,
  Project,
  RunnerLevelConfig,
} from '../../types/project';
import {
  inspectLevelMissionCapabilities,
  resolveCollectibleDisplayTitle,
  resolveNormalizedMissionConfig,
  serializePrimaryGoalConfig,
  validateLevelMission,
} from '../../utils/missionConstructor';
import { soundFx } from '../../utils/soundFx';
import { MissionTaskSvgIcon } from './MissionBriefingOverlay';

interface MissionConstructorPanelProps {
  project: Project;
  level?: RunnerLevelConfig | null;
  rules?: GameRulesConfig | null;
  simplifiedLesson2?: boolean;
  hideBossGoal?: boolean;
  compact?: boolean;
  onChangePrimaryGoal: (nextGoal: PrimaryGoalConfig) => void;
  onJumpToEditorTab?: (tab: 'blocks' | 'bonuses' | 'enemies') => void;
  onConfirmGoal?: () => void;
}

export function MissionConstructorPanel({
  project,
  level,
  rules,
  simplifiedLesson2 = false,
  hideBossGoal = false,
  compact = false,
  onChangePrimaryGoal,
  onJumpToEditorTab,
  onConfirmGoal,
}: MissionConstructorPanelProps) {
  const objectSettings = project.runnerGame.objectSettings;
  const assets = project.assets;
  const normalized = resolveNormalizedMissionConfig(level, rules);
  const capabilities = inspectLevelMissionCapabilities(
    level?.tilemap,
    objectSettings,
    assets,
  );
  const validation = validateLevelMission(
    level?.tilemap,
    level,
    rules,
    objectSettings,
    assets,
  );

  const emitPatch = (
    patch: Partial<{
      collectCount: number;
      collectObjectRef: string;
      enemyGoalMode: 'none' | 'count' | 'all';
      defeatEnemyCount: number;
      defeatBoss: boolean;
      activateAllCheckpoints: boolean;
      collectKey: boolean;
      timerSeconds: number;
    }>,
  ) => {
    soundFx.playClick();
    const nextGoal = serializePrimaryGoalConfig(
      {
        reachPortal: true,
        collectCount: patch.collectCount ?? normalized.collectCount,
        collectObjectRef: patch.collectObjectRef ?? normalized.collectObjectRef,
        enemyGoalMode: patch.enemyGoalMode ?? normalized.enemyGoalMode,
        defeatEnemyCount: patch.defeatEnemyCount ?? normalized.defeatEnemyCount,
        defeatBoss: patch.defeatBoss ?? normalized.defeatBoss,
        activateAllCheckpoints:
          patch.activateAllCheckpoints ?? normalized.activateAllCheckpoints,
        collectKey: patch.collectKey ?? normalized.collectKey,
        timerSeconds: patch.timerSeconds ?? normalized.timerSeconds,
      },
      objectSettings,
      assets,
    );
    onChangePrimaryGoal(nextGoal);
  };

  const collectEnabled = normalized.collectCount > 0;
  const selectedGroupPlacedCount = normalized.collectObjectRef
    ? capabilities.collectibleGroups.find((g) => g.ref === normalized.collectObjectRef)
        ?.count ?? 0
    : capabilities.totalCollectibles;
  const collectDeficit = collectEnabled && selectedGroupPlacedCount < normalized.collectCount;

  const enemyCountDeficit =
    normalized.enemyGoalMode === 'count' &&
    capabilities.defeatableEnemyCount < normalized.defeatEnemyCount;
  const enemyAllDeficit =
    normalized.enemyGoalMode === 'all' && capabilities.defeatableEnemyCount === 0;
  const bossDeficit = normalized.defeatBoss && capabilities.bossCount === 0;
  const checkpointDeficit =
    normalized.activateAllCheckpoints && capabilities.checkpointCount === 0;
  const keyDeficit = normalized.collectKey && capabilities.keyCount === 0;

  return (
    <div className="space-y-3 text-xs" data-testid="mission-constructor-panel">
      {/* Live Mission Summary */}
      <div className="p-3 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/40 space-y-1">
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#168E86]">
          Конструктор миссии игрока
        </div>
        <div
          className="text-xs sm:text-sm font-extrabold text-[#263D45] leading-snug"
          data-testid="mission-constructor-summary"
        >
          {validation.summaryLabel}
        </div>
      </div>

      {/* Section A: Mandatory Portal Completion */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#4C656C] px-0.5">
          А. Обязательное условие завершения
        </div>
        <div className="p-3 rounded-2xl border-2 border-[#20B5A7] bg-white flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/30 flex items-center justify-center shrink-0">
              <MissionTaskSvgIcon kind="portal" className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <div className="font-extrabold text-[#263D45]">
                Добраться до финишного портала
              </div>
              <div className="text-[11px] text-[#4C656C] mt-0.5 leading-snug">
                Портал откроется сразу, как только будут выполнены все выбранные задания ниже.
              </div>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#EAF8F6] text-[#116E67] text-[10px] font-extrabold shrink-0">
            <Lock className="w-3 h-3" />
            <span>Всегда</span>
          </span>
        </div>

        {level?.tilemap && !capabilities.hasPortal && (
          <div className="p-2.5 rounded-xl bg-[#FFF8EB] border border-[#F3C54A] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8A5300] font-bold">
            <span className="inline-flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
              <span>На карте пока не поставлен финишный портал.</span>
            </span>
            {onJumpToEditorTab && (
              <button
                type="button"
                onClick={() => onJumpToEditorTab('blocks')}
                className="px-2.5 py-1 rounded-lg bg-white border border-[#F3C54A] text-[#263D45] font-extrabold hover:bg-[#FFF3CC] cursor-pointer"
              >
                Поставить финиш
              </button>
            )}
          </div>
        )}
      </div>

      {/* Section B: Optional Engine-Verified Tasks */}
      <div className="space-y-2">
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#4C656C] px-0.5">
          Б. Дополнительные обязательные задания
        </div>

        {/* 1. Collect Items */}
        <div
          className={`p-3 rounded-2xl border transition-colors space-y-2.5 ${
            collectEnabled
              ? 'bg-[#F4FBF9] border-[#20B5A7]'
              : 'bg-white border-[#DFE9E7]'
          }`}
        >
          <label className="flex items-start gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              data-testid="mission-toggle-collect"
              checked={collectEnabled}
              onChange={(e) => {
                if (e.target.checked) {
                  const suggested = Math.max(
                    1,
                    Math.min(20, capabilities.totalCollectibles > 0 ? capabilities.totalCollectibles : 3),
                  );
                  emitPatch({ collectCount: suggested, collectObjectRef: '' });
                } else {
                  emitPatch({ collectCount: 0, collectObjectRef: '' });
                }
              }}
              className="mt-0.5 w-4 h-4 accent-[#20B5A7] rounded cursor-pointer shrink-0"
            />
            <span className="w-7 h-7 rounded-lg bg-[#FEF9C3] border border-[#FDE047] flex items-center justify-center shrink-0">
              <MissionTaskSvgIcon kind="collect" className="w-4 h-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="font-extrabold text-[#263D45]">Собрать указанное количество предметов</div>
              <div className="text-[11px] text-[#667D82]">
                Выбери вид предмета и сколько штук нужно найти на уровне.
              </div>
            </div>
          </label>

          {collectEnabled && (
            <div className="pl-2 space-y-2 border-t border-[#D6EFEA] pt-2">
              {!compact && (
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-[#4C656C]">
                    Какой предмет собирать:
                  </label>
                  <select
                    data-testid="mission-collect-ref-select"
                    value={normalized.collectObjectRef}
                    onChange={(e) =>
                      emitPatch({ collectObjectRef: e.target.value })
                    }
                    className="w-full min-h-[34px] px-2.5 py-1 rounded-xl border border-[#DFE9E7] bg-white text-xs font-bold text-[#263D45]"
                  >
                    <option value="">
                      Любые бонусные предметы (на карте: {capabilities.totalCollectibles})
                    </option>
                    {capabilities.collectibleGroups.map((group) => (
                      <option key={group.ref} value={group.ref}>
                        {group.title} (на карте: {group.count})
                      </option>
                    ))}
                    {normalized.collectObjectRef &&
                      !capabilities.collectibleGroups.some(
                        (g) => g.ref === normalized.collectObjectRef,
                      ) && (
                        <option value={normalized.collectObjectRef}>
                          {resolveCollectibleDisplayTitle(
                            normalized.collectObjectRef,
                            objectSettings,
                            assets,
                          )}{' '}
                          (на карте: 0)
                        </option>
                      )}
                  </select>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-[#263D45]">Сколько штук собрать:</span>
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="mission-collect-dec"
                    onClick={() =>
                      emitPatch({ collectCount: Math.max(1, normalized.collectCount - 1) })
                    }
                    className="w-7 h-7 rounded-lg border border-[#DFE9E7] bg-white font-extrabold cursor-pointer"
                  >
                    −
                  </button>
                  <span
                    data-testid="mission-collect-val"
                    className="w-8 text-center font-extrabold tabular-nums text-[#168E86] text-sm"
                  >
                    {normalized.collectCount}
                  </span>
                  <button
                    type="button"
                    data-testid="mission-collect-inc"
                    onClick={() =>
                      emitPatch({ collectCount: Math.min(50, normalized.collectCount + 1) })
                    }
                    className="w-7 h-7 rounded-lg border border-[#DFE9E7] bg-white font-extrabold cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>

              {level?.tilemap && collectDeficit && (
                <div className="p-2 rounded-xl bg-[#FFF8EB] border border-[#F3C54A] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8A5300] font-bold">
                  <span>
                    На карте размещено {selectedGroupPlacedCount} из {normalized.collectCount}. Добавь ещё или уменьши цель.
                  </span>
                  {onJumpToEditorTab && (
                    <button
                      type="button"
                      onClick={() => onJumpToEditorTab('bonuses')}
                      className="px-2.5 py-1 rounded-lg bg-white border border-[#F3C54A] text-[#263D45] font-extrabold hover:bg-[#FFF3CC] cursor-pointer"
                    >
                      Перейти в Бонусы
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* 2. Defeat Enemies */}
        <div
          className={`p-3 rounded-2xl border transition-colors space-y-2.5 ${
            normalized.enemyGoalMode !== 'none'
              ? 'bg-[#FFF5F7] border-[#FB7185]'
              : 'bg-white border-[#DFE9E7]'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <span className="w-7 h-7 rounded-lg bg-[#FFE4E6] border border-[#FDA4AF] flex items-center justify-center shrink-0 mt-0.5">
              <MissionTaskSvgIcon kind="defeat_count" className="w-4 h-4" />
            </span>
            <div className="min-w-0 flex-1 space-y-2">
              <div>
                <div className="font-extrabold text-[#263D45]">Победа над врагами</div>
                <div className="text-[11px] text-[#667D82]">
                  Считаются враги, которых герой может победить (сражение или прыжок сверху).
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'none', label: 'Не нужно' },
                    { id: 'count', label: 'Точное число' },
                    ...(!simplifiedLesson2 ? [{ id: 'all', label: 'Всех на карте' }] : []),
                  ] as Array<{ id: 'none' | 'count' | 'all'; label: string }>
                ).map((mode) => {
                  const active = normalized.enemyGoalMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      data-testid={`mission-enemy-mode-${mode.id}`}
                      onClick={() =>
                        emitPatch({
                          enemyGoalMode: mode.id,
                          defeatEnemyCount:
                            mode.id === 'count'
                              ? Math.max(
                                  1,
                                  Math.min(
                                    20,
                                    normalized.defeatEnemyCount ||
                                      capabilities.defeatableEnemyCount ||
                                      1,
                                  ),
                                )
                              : 0,
                        })
                      }
                      className={`min-h-[32px] px-2 py-1 rounded-xl border text-[11px] font-extrabold cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#E11D48] border-[#E11D48] text-white'
                          : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#FB7185]'
                      }`}
                    >
                      {mode.label}
                    </button>
                  );
                })}
              </div>

              {normalized.enemyGoalMode === 'count' && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="font-bold text-[#263D45]">Сколько врагов победить:</span>
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="mission-enemy-dec"
                      onClick={() =>
                        emitPatch({
                          defeatEnemyCount: Math.max(1, normalized.defeatEnemyCount - 1),
                        })
                      }
                      className="w-7 h-7 rounded-lg border border-[#DFE9E7] bg-white font-extrabold cursor-pointer"
                    >
                      −
                    </button>
                    <span
                      data-testid="mission-enemy-val"
                      className="w-8 text-center font-extrabold tabular-nums text-[#E11D48] text-sm"
                    >
                      {normalized.defeatEnemyCount}
                    </span>
                    <button
                      type="button"
                      data-testid="mission-enemy-inc"
                      onClick={() =>
                        emitPatch({
                          defeatEnemyCount: Math.min(30, normalized.defeatEnemyCount + 1),
                        })
                      }
                      className="w-7 h-7 rounded-lg border border-[#DFE9E7] bg-white font-extrabold cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
              )}

              {normalized.enemyGoalMode === 'all' && level?.tilemap && (
                <div className="text-[11px] font-bold text-[#4C656C]">
                  Побеждаемых врагов на карте: <span className="tabular-nums text-[#263D45]">{capabilities.defeatableEnemyCount}</span>
                  {capabilities.nonDefeatableEnemyCount > 0 && (
                    <span className="text-[#667D82]">
                      {' '}
                      · Неуязвимых врагов ({capabilities.nonDefeatableEnemyCount}) движок не учитывает
                    </span>
                  )}
                </div>
              )}

              {level?.tilemap && (enemyCountDeficit || enemyAllDeficit) && (
                <div className="p-2 rounded-xl bg-[#FFF8EB] border border-[#F3C54A] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8A5300] font-bold">
                  <span>
                    {enemyAllDeficit
                      ? 'На карте пока нет ни одного побеждаемого врага.'
                      : `Нужно победить ${normalized.defeatEnemyCount}, а на карте только ${capabilities.defeatableEnemyCount} побеждаемых.`}
                  </span>
                  {onJumpToEditorTab && (
                    <button
                      type="button"
                      onClick={() => onJumpToEditorTab('enemies')}
                      className="px-2.5 py-1 rounded-lg bg-white border border-[#F3C54A] text-[#263D45] font-extrabold hover:bg-[#FFF3CC] cursor-pointer"
                    >
                      Открыть Врагов
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 3. Defeat Boss (Lesson 3+) */}
        {!simplifiedLesson2 && !hideBossGoal && (
          <div
            className={`p-3 rounded-2xl border transition-colors space-y-2 ${
              normalized.defeatBoss
                ? 'bg-[#FFF7ED] border-[#F97316]'
                : 'bg-white border-[#DFE9E7]'
            }`}
          >
            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                data-testid="mission-toggle-boss"
                checked={normalized.defeatBoss}
                onChange={(e) => emitPatch({ defeatBoss: e.target.checked })}
                className="mt-0.5 w-4 h-4 accent-[#F97316] rounded cursor-pointer shrink-0"
              />
              <span className="w-7 h-7 rounded-lg bg-[#FFEDD5] border border-[#FDBA74] flex items-center justify-center shrink-0">
                <MissionTaskSvgIcon kind="defeat_boss" className="w-4 h-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="font-extrabold text-[#263D45]">Победить босса</div>
                <div className="text-[11px] text-[#667D82]">
                  Сразиться с боссом уровня и одолеть его перед финальным порталом.
                </div>
              </div>
            </label>

            {level?.tilemap && bossDeficit && (
              <div className="p-2 rounded-xl bg-[#FFF8EB] border border-[#F3C54A] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8A5300] font-bold">
                <span>На карте пока не размещён босс.</span>
                {onJumpToEditorTab && (
                  <button
                    type="button"
                    onClick={() => onJumpToEditorTab('enemies')}
                    className="px-2.5 py-1 rounded-lg bg-white border border-[#F3C54A] text-[#263D45] font-extrabold hover:bg-[#FFF3CC] cursor-pointer"
                  >
                    Выбрать босса
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* 4. Activate All Checkpoints (Lesson 3+) */}
        {!simplifiedLesson2 && (
          <div
            className={`p-3 rounded-2xl border transition-colors space-y-2 ${
              normalized.activateAllCheckpoints
                ? 'bg-[#F0FDFA] border-[#14B8A6]'
                : 'bg-white border-[#DFE9E7]'
            }`}
          >
            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                data-testid="mission-toggle-checkpoints"
                checked={normalized.activateAllCheckpoints}
                onChange={(e) =>
                  emitPatch({ activateAllCheckpoints: e.target.checked })
                }
                className="mt-0.5 w-4 h-4 accent-[#14B8A6] rounded cursor-pointer shrink-0"
              />
              <span className="w-7 h-7 rounded-lg bg-[#CCFBF1] border border-[#5EEAD4] flex items-center justify-center shrink-0">
                <MissionTaskSvgIcon kind="checkpoints" className="w-4 h-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="font-extrabold text-[#263D45]">
                  Активировать все контрольные точки
                </div>
                <div className="text-[11px] text-[#667D82]">
                  Игрок должен зажечь каждый чекпоинт на уровне (на карте: {capabilities.checkpointCount}).
                </div>
              </div>
            </label>

            {level?.tilemap && checkpointDeficit && (
              <div className="p-2 rounded-xl bg-[#FFF8EB] border border-[#F3C54A] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8A5300] font-bold">
                <span>На уровне пока нет ни одного чекпоинта.</span>
                {onJumpToEditorTab && (
                  <button
                    type="button"
                    onClick={() => onJumpToEditorTab('bonuses')}
                    className="px-2.5 py-1 rounded-lg bg-white border border-[#F3C54A] text-[#263D45] font-extrabold hover:bg-[#FFF3CC] cursor-pointer"
                  >
                    Добавить чекпоинт
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* 5. Collect Special Key (Lesson 3+) */}
        {!simplifiedLesson2 && (
          <div
            className={`p-3 rounded-2xl border transition-colors space-y-2 ${
              normalized.collectKey
                ? 'bg-[#FEFCE8] border-[#EAB308]'
                : 'bg-white border-[#DFE9E7]'
            }`}
          >
            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                data-testid="mission-toggle-key"
                checked={normalized.collectKey}
                onChange={(e) => emitPatch({ collectKey: e.target.checked })}
                className="mt-0.5 w-4 h-4 accent-[#CA8A04] rounded cursor-pointer shrink-0"
              />
              <span className="w-7 h-7 rounded-lg bg-[#FEF9C3] border border-[#FDE047] flex items-center justify-center shrink-0">
                <MissionTaskSvgIcon kind="key" className="w-4 h-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="font-extrabold text-[#263D45]">Найти специальный ключ</div>
                <div className="text-[11px] text-[#667D82]">
                  Без ключа от портала пройти финиш не получится (на карте: {capabilities.keyCount}).
                </div>
              </div>
            </label>

            {level?.tilemap && keyDeficit && (
              <div className="p-2 rounded-xl bg-[#FFF8EB] border border-[#F3C54A] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8A5300] font-bold">
                <span>На карте пока нет ключа от портала.</span>
                {onJumpToEditorTab && (
                  <button
                    type="button"
                    onClick={() => onJumpToEditorTab('bonuses')}
                    className="px-2.5 py-1 rounded-lg bg-white border border-[#F3C54A] text-[#263D45] font-extrabold hover:bg-[#FFF3CC] cursor-pointer"
                  >
                    Добавить ключ
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* 6. Timer Challenge */}
        <div
          className={`p-3 rounded-2xl border transition-colors space-y-2.5 ${
            normalized.timerSeconds > 0
              ? 'bg-[#F0F9FF] border-[#0284C7]'
              : 'bg-white border-[#DFE9E7]'
          }`}
        >
          <label className="flex items-start gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              data-testid="mission-toggle-timer"
              checked={normalized.timerSeconds > 0}
              onChange={(e) =>
                emitPatch({ timerSeconds: e.target.checked ? 45 : 0 })
              }
              className="mt-0.5 w-4 h-4 accent-[#0284C7] rounded cursor-pointer shrink-0"
            />
            <span className="w-7 h-7 rounded-lg bg-[#E0F2FE] border border-[#7DD3FC] flex items-center justify-center shrink-0">
              <MissionTaskSvgIcon kind="timer" className="w-4 h-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="font-extrabold text-[#263D45]">
                Успеть пройти уровень до окончания таймера
              </div>
              <div className="text-[11px] text-[#667D82]">
                Если время закончится раньше финиша — придётся начать забег заново.
              </div>
            </div>
          </label>

          {normalized.timerSeconds > 0 && (
            <div className="pl-2 border-t border-[#BAE6FD] pt-2 space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {[25, 30, 45, 60, 90].map((secs) => (
                  <button
                    key={secs}
                    type="button"
                    onClick={() => emitPatch({ timerSeconds: secs })}
                    className={`min-h-[30px] px-2.5 rounded-xl border text-[11px] font-extrabold tabular-nums cursor-pointer ${
                      normalized.timerSeconds === secs
                        ? 'bg-[#0284C7] border-[#0284C7] text-white'
                        : 'bg-white border-[#DFE9E7] text-[#263D45]'
                    }`}
                  >
                    {secs} с
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold text-[#4C656C]">Своё время (сек.):</span>
                <input
                  type="number"
                  min={15}
                  max={300}
                  data-testid="mission-timer-input"
                  value={normalized.timerSeconds}
                  onChange={(e) =>
                    emitPatch({
                      timerSeconds: Math.max(15, Math.min(300, Number(e.target.value) || 45)),
                    })
                  }
                  className="w-20 min-h-[32px] px-2.5 py-1 rounded-xl border border-[#DFE9E7] bg-white font-extrabold tabular-nums text-[#263D45]"
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {onConfirmGoal && (
        <button
          type="button"
          data-testid="confirm-level-goal-btn"
          onClick={onConfirmGoal}
          className="w-full min-h-[40px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>Подтвердить цель уровня</span>
        </button>
      )}
    </div>
  );
}
