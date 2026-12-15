import { useState } from 'react';
import { ChevronDown, SlidersHorizontal, Trash2, X } from 'lucide-react';
import type {
  DecorPlacementMode,
  EnemyAttackType,
  EnemyBehavior,
  EnemyProfileConfig,
  HazardBehaviorConfig,
  ObjectItemSettings,
  PlatformBehaviorConfig,
  PlatformBehaviorType,
  TilemapCell,
} from '../../types/project';
import {
  DECOR_TRANSFORM_LIMITS,
  inferDefaultDecorPlacement,
} from '../../utils/platformNormalization';
import {
  HAZARD_BEHAVIOR_OPTIONS,
  PLATFORM_BEHAVIOR_OPTIONS,
  buildHazardConfigForType,
  buildPlatformConfigForType,
  resolveCellHazardConfig,
  resolveCellPlatformConfig,
} from '../../utils/cellProperties';
import {
  ENEMY_ATTACK_TYPE_LABELS,
  ENEMY_BEHAVIOR_EXPLANATIONS,
  ENEMY_BEHAVIOR_LABELS,
  ENEMY_TIER_LABELS,
  getEnemyCapabilities,
  resolveConfiguredEnemyProfile,
} from '../../utils/enemyCatalog';
import { SUPPORTED_BONUS_EFFECTS } from '../../utils/lesson3Prompts';

interface SelectedCellInspectorProps {
  cell: TilemapCell;
  kind: NonNullable<TilemapCell['kind']>;
  fallbackTitle: string;
  layer?: 'foreground' | 'decor';
  coexistingLayerLabel?: string;
  objectSettings?: Record<string, ObjectItemSettings>;
  tileSize?: number;
  replaceableVisuals?: Array<{ ref: string; title: string }>;
  onReplaceCellVisual?: (col: number, row: number, nextRef: string) => void;
  onSwitchLayer?: () => void;
  onUpdateCell: (
    col: number,
    row: number,
    updater: (cell: TilemapCell) => TilemapCell,
  ) => void;
  onUpdateObjectSetting?: (ref: string, patch: Partial<ObjectItemSettings>) => void;
  onDeleteCell: (col: number, row: number) => void;
  onClose: () => void;
}

export function SelectedCellInspector({
  cell,
  kind,
  fallbackTitle,
  layer,
  coexistingLayerLabel,
  objectSettings,
  tileSize = 45,
  replaceableVisuals,
  onReplaceCellVisual,
  onSwitchLayer,
  onUpdateCell,
  onUpdateObjectSetting,
  onDeleteCell,
  onClose,
}: SelectedCellInspectorProps) {
  const [techOpen, setTechOpen] = useState(false);

  const isPlatform = kind === 'solid';
  const isHazard = kind === 'hazard';
  const isEnemy = kind === 'enemy';
  const isCollectible = kind === 'collectible';
  const isDecor = kind === 'decor' || layer === 'decor';
  const isCheckpoint = kind === 'checkpoint';

  const platformCfg = isPlatform ? resolveCellPlatformConfig(cell) : null;
  const hazardCfg = isHazard ? resolveCellHazardConfig(cell, fallbackTitle) : null;
  const enemyCfg = isEnemy
    ? resolveConfiguredEnemyProfile(cell.ref, objectSettings, cell.enemyConfig)
    : null;
  const enemyCaps = isEnemy && enemyCfg ? getEnemyCapabilities(cell.ref, enemyCfg) : null;

  const updatePlatform = (nextCfg: PlatformBehaviorConfig) => {
    onUpdateCell(cell.col, cell.row, (prev) => ({
      ...prev,
      platformConfig: nextCfg,
    }));
  };

  const updateHazard = (patch: Partial<HazardBehaviorConfig>) => {
    const base = resolveCellHazardConfig(cell, fallbackTitle);
    const merged: HazardBehaviorConfig = {
      ...base,
      ...patch,
    };
    if (patch.fuseSeconds !== undefined) merged.fuseSec = patch.fuseSeconds;
    if (patch.fuseSec !== undefined) merged.fuseSeconds = patch.fuseSec;
    if (patch.respawnSeconds !== undefined) merged.respawnSec = patch.respawnSeconds;
    if (patch.respawnSec !== undefined) merged.respawnSeconds = patch.respawnSec;
    if (patch.fallIntervalSec !== undefined) merged.respawnSeconds = patch.fallIntervalSec;

    onUpdateCell(cell.col, cell.row, (prev) => ({
      ...prev,
      hazardConfig: merged,
    }));
  };

  const updateEnemy = (patch: Partial<EnemyProfileConfig>) => {
    const current = resolveConfiguredEnemyProfile(cell.ref, objectSettings, cell.enemyConfig);
    const merged: Partial<EnemyProfileConfig> = {
      ...(cell.enemyConfig ?? {}),
      ...patch,
    };
    if (patch.hp !== undefined) {
      merged.maxHp = Math.max(1, patch.hp);
    }
    if (patch.behavior === 'ranged' && current.attackRange < 180 && patch.attackRange === undefined) {
      merged.attackRange = 240;
    }
    onUpdateCell(cell.col, cell.row, (prev) => ({
      ...prev,
      enemyConfig: merged,
    }));
  };

  const hasPlatformTechnicalParams =
    platformCfg?.type === 'moving' ||
    platformCfg?.type === 'breakable' ||
    platformCfg?.type === 'disappearing' ||
    platformCfg?.type === 'sticky';

  const selectedPlatformOption = PLATFORM_BEHAVIOR_OPTIONS.find(
    (opt) => opt.type === platformCfg?.type,
  );
  const selectedHazardOption = HAZARD_BEHAVIOR_OPTIONS.find(
    (opt) => opt.type === (hazardCfg?.type || 'static'),
  );

  return (
    <div
      data-testid="selected-cell-inspector"
      className="pointer-events-auto w-[310px] sm:w-[344px] max-w-[calc(100vw-32px)] max-h-[380px] overflow-y-auto rounded-2xl bg-white/95 border border-[#20B5A7]/50 text-[#263D45] shadow-xl backdrop-blur-sm p-3.5 space-y-2.5"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 border-b border-[#EDF3F2] pb-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-[#168E86]">
            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
            <span>
              {isPlatform
                ? 'Свойства платформы'
                : isHazard
                  ? 'Свойства опасности'
                  : isEnemy
                    ? 'Свойства врага'
                    : isDecor
                      ? 'Слой декора (фон)'
                      : isCheckpoint
                        ? 'Чекпоинт'
                        : 'Выбранный объект'}
            </span>
          </div>
          <div className="text-xs font-extrabold text-[#263D45] truncate mt-0.5">
            {isHazard
              ? hazardCfg?.name || fallbackTitle
              : isEnemy
                ? enemyCfg?.name || fallbackTitle
                : fallbackTitle}{' '}
            <span className="text-[11px] font-mono-code text-[#667D82]">
              ({cell.col + 1}, {cell.row + 1})
            </span>
          </div>
          {coexistingLayerLabel && onSwitchLayer && (
            <button
              type="button"
              onClick={onSwitchLayer}
              className="mt-1 px-2 py-0.5 rounded-lg bg-[#EAF8F6] border border-[#20B5A7]/40 text-[10px] font-extrabold text-[#116E67] hover:bg-[#D8F2EE] cursor-pointer"
            >
              В этой клетке ещё: {coexistingLayerLabel} → выбрать
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onDeleteCell(cell.col, cell.row)}
            title="Удалить только этот объект"
            aria-label="Удалить объект"
            className="p-1.5 rounded-lg bg-[#FFF1EE] hover:bg-[#EF4444] text-[#C64528] hover:text-white border border-[#F28C69]/50 cursor-pointer transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Закрыть панель свойств"
            aria-label="Закрыть свойства"
            className="p-1.5 rounded-lg bg-[#F4F8F7] hover:bg-[#E7F0EE] text-[#4C656C] hover:text-[#263D45] border border-[#DFE9E7] cursor-pointer transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {onReplaceCellVisual &&
        replaceableVisuals &&
        replaceableVisuals.length > 1 &&
        (isPlatform || isHazard || isEnemy || isCollectible || isDecor) && (
          <label
            className="block space-y-1 p-2 rounded-xl bg-[#F4F8F7] border border-[#DFE9E7]"
            data-testid="inspector-visual-replace"
          >
            <span className="text-[11px] font-bold text-[#116E67]">
              Заменить картинку (поведение сохранится)
            </span>
            <select
              aria-label="Заменить картинку объекта"
              value={
                replaceableVisuals.some((item) => item.ref === cell.ref) ? cell.ref : '__current__'
              }
              onChange={(e) => {
                const nextRef = e.target.value;
                if (nextRef && nextRef !== '__current__' && nextRef !== cell.ref) {
                  onReplaceCellVisual(cell.col, cell.row, nextRef);
                }
              }}
              className="w-full min-h-[34px] px-2.5 py-1 rounded-xl bg-white border border-[#DFE9E7] text-xs font-bold text-[#263D45] focus:border-[#20B5A7] outline-none cursor-pointer"
            >
              {!replaceableVisuals.some((item) => item.ref === cell.ref) && (
                <option value="__current__">{fallbackTitle}</option>
              )}
              {replaceableVisuals.map((item) => (
                <option key={item.ref} value={item.ref}>
                  {item.ref.startsWith('blob:') ? `★ ${item.title}` : item.title}
                </option>
              ))}
            </select>
          </label>
        )}

      {/* Platform Contextual Controls */}
      {isPlatform && platformCfg && (
        <div className="space-y-2.5 text-xs">
          <label className="block space-y-1">
            <span className="text-[11px] font-bold text-[#4C656C]">Тип платформы</span>
            <select
              aria-label="Тип платформы"
              value={platformCfg.type}
              onChange={(e) => {
                const nextType = e.target.value as PlatformBehaviorType;
                updatePlatform(buildPlatformConfigForType(nextType, platformCfg));
              }}
              className="w-full min-h-[36px] px-2.5 py-1 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7] text-xs font-bold text-[#263D45] focus:border-[#20B5A7] outline-none cursor-pointer"
            >
              {PLATFORM_BEHAVIOR_OPTIONS.map((opt) => (
                <option key={opt.type} value={opt.type}>
                  {opt.label}
                </option>
              ))}
            </select>
            {selectedPlatformOption && (
              <p className="text-[11px] text-[#667D82] leading-snug">
                {selectedPlatformOption.shortHint}
              </p>
            )}
          </label>

          {/* Moving platform primary parameters */}
          {platformCfg.type === 'moving' && (
            <div className="space-y-2 pt-1.5 border-t border-[#EDF3F2]">
              <div className="space-y-1">
                <span className="text-[11px] font-bold text-[#4C656C]">Направление движения</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'horizontal', label: 'Горизонтально ↔' },
                      { id: 'vertical', label: 'Вертикально ↕' },
                    ] as const
                  ).map((dirOpt) => {
                    const isHoriz =
                      platformCfg.direction === 'horizontal' ||
                      platformCfg.direction === 'left' ||
                      platformCfg.direction === 'right';
                    const active =
                      (dirOpt.id === 'horizontal' && isHoriz) ||
                      (dirOpt.id === 'vertical' && !isHoriz);
                    return (
                      <button
                        key={dirOpt.id}
                        type="button"
                        onClick={() => updatePlatform({ ...platformCfg, direction: dirOpt.id })}
                        className={`min-h-[34px] px-2 rounded-xl border text-[11px] font-bold cursor-pointer ${
                          active
                            ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                            : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                        }`}
                      >
                        {dirOpt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] font-bold text-[#263D45] tabular-nums">
                  <span>Дальность хода</span>
                  <span className="text-[#168E86]">{platformCfg.distanceCells ?? 3} кл.</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={8}
                  step={1}
                  value={platformCfg.distanceCells ?? 3}
                  onChange={(e) =>
                    updatePlatform({ ...platformCfg, distanceCells: Number(e.target.value) })
                  }
                  className="w-full accent-[#20B5A7]"
                />
              </label>
            </div>
          )}

          {/* Breakable primary parameters */}
          {platformCfg.type === 'breakable' && (
            <div className="space-y-2 pt-1.5 border-t border-[#EDF3F2]">
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] font-bold text-[#263D45] tabular-nums">
                  <span>Через сколько ломается</span>
                  <span className="text-[#168E86]">
                    {(platformCfg.breakDelaySec ?? 0.6).toFixed(1)} сек
                  </span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={3}
                  step={0.1}
                  value={platformCfg.breakDelaySec ?? 0.6}
                  onChange={(e) =>
                    updatePlatform({ ...platformCfg, breakDelaySec: Number(e.target.value) })
                  }
                  className="w-full accent-[#F59E0B]"
                />
              </label>
            </div>
          )}

          {/* Disappearing primary parameters */}
          {platformCfg.type === 'disappearing' && (
            <div className="space-y-2 pt-1.5 border-t border-[#EDF3F2]">
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] font-bold text-[#263D45] tabular-nums">
                  <span>Время до исчезновения</span>
                  <span className="text-[#168E86]">
                    {(platformCfg.fadeDelaySec ?? 1.2).toFixed(1)} сек
                  </span>
                </div>
                <input
                  type="range"
                  min={0.3}
                  max={4}
                  step={0.1}
                  value={platformCfg.fadeDelaySec ?? 1.2}
                  onChange={(e) =>
                    updatePlatform({ ...platformCfg, fadeDelaySec: Number(e.target.value) })
                  }
                  className="w-full accent-[#F59E0B]"
                />
              </label>
            </div>
          )}

          {/* Slippery primary parameters */}
          {platformCfg.type === 'slippery' && (
            <div className="space-y-2 pt-1.5 border-t border-[#EDF3F2]">
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] font-bold text-[#263D45] tabular-nums">
                  <span>Сила скольжения</span>
                  <span className="text-[#168E86]">
                    {Math.round((platformCfg.intensity ?? 0.7) * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={1}
                  step={0.05}
                  value={platformCfg.intensity ?? 0.7}
                  onChange={(e) =>
                    updatePlatform({ ...platformCfg, intensity: Number(e.target.value) })
                  }
                  className="w-full accent-[#38BDF8]"
                />
              </label>
            </div>
          )}

          {/* Sticky primary parameters */}
          {platformCfg.type === 'sticky' && (
            <div className="space-y-2 pt-1.5 border-t border-[#EDF3F2]">
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] font-bold text-[#263D45] tabular-nums">
                  <span>Время удержания</span>
                  <span className="text-[#168E86]">
                    {(platformCfg.holdDurationSec ?? 0.8).toFixed(1)} сек
                  </span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={3}
                  step={0.1}
                  value={platformCfg.holdDurationSec ?? 0.8}
                  onChange={(e) =>
                    updatePlatform({ ...platformCfg, holdDurationSec: Number(e.target.value) })
                  }
                  className="w-full accent-[#A855F7]"
                />
              </label>
            </div>
          )}

          {/* Bouncy primary parameters */}
          {platformCfg.type === 'bouncy' && (
            <div className="space-y-2 pt-1.5 border-t border-[#EDF3F2]">
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] font-bold text-[#263D45] tabular-nums">
                  <span>Сила отскока</span>
                  <span className="text-[#168E86]">
                    {(platformCfg.bounceMultiplier ?? 1.4).toFixed(1)}×
                  </span>
                </div>
                <input
                  type="range"
                  min={1.1}
                  max={2.2}
                  step={0.1}
                  value={platformCfg.bounceMultiplier ?? 1.4}
                  onChange={(e) =>
                    updatePlatform({ ...platformCfg, bounceMultiplier: Number(e.target.value) })
                  }
                  className="w-full accent-[#20B5A7]"
                />
              </label>
            </div>
          )}

          {/* Secondary Technical Parameters (Collapsed by Default) */}
          {hasPlatformTechnicalParams && (
            <div className="rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] overflow-hidden">
              <button
                type="button"
                onClick={() => setTechOpen((v) => !v)}
                className="w-full px-2.5 py-1.5 flex items-center justify-between text-[11px] font-bold text-[#4C656C] hover:text-[#263D45] cursor-pointer"
              >
                <span>Технические параметры</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${techOpen ? 'rotate-180' : ''}`}
                />
              </button>
              {techOpen && (
                <div className="px-2.5 pb-2.5 pt-1.5 border-t border-[#EDF3F2] space-y-2">
                  {platformCfg.type === 'moving' && (
                    <label className="block space-y-1">
                      <div className="flex justify-between text-[11px] font-semibold text-[#4C656C] tabular-nums">
                        <span>Скорость движения</span>
                        <span className="text-[#B45309] font-bold">{platformCfg.speedPxSec ?? 75} px/с</span>
                      </div>
                      <input
                        type="range"
                        min={30}
                        max={220}
                        step={5}
                        value={platformCfg.speedPxSec ?? 75}
                        onChange={(e) =>
                          updatePlatform({ ...platformCfg, speedPxSec: Number(e.target.value) })
                        }
                        className="w-full accent-[#F59E0B]"
                      />
                    </label>
                  )}
                  {(platformCfg.type === 'breakable' || platformCfg.type === 'disappearing') && (
                    <label className="block space-y-1">
                      <div className="flex justify-between text-[11px] font-semibold text-[#4C656C] tabular-nums">
                        <span>Время возврата платформы</span>
                        <span className="text-[#B45309] font-bold">
                          {(platformCfg.respawnDelaySec ?? 3).toFixed(1)} сек
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.5}
                        max={10}
                        step={0.5}
                        value={platformCfg.respawnDelaySec ?? 3}
                        onChange={(e) =>
                          updatePlatform({
                            ...platformCfg,
                            respawnDelaySec: Number(e.target.value),
                          })
                        }
                        className="w-full accent-[#F59E0B]"
                      />
                    </label>
                  )}
                  {platformCfg.type === 'sticky' && (
                    <label className="block space-y-1">
                      <div className="flex justify-between text-[11px] font-semibold text-[#4C656C] tabular-nums">
                        <span>Сила прилипания</span>
                        <span className="text-[#7E22CE] font-bold">
                          {Math.round((platformCfg.intensity ?? 0.65) * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.2}
                        max={1}
                        step={0.05}
                        value={platformCfg.intensity ?? 0.65}
                        onChange={(e) =>
                          updatePlatform({ ...platformCfg, intensity: Number(e.target.value) })
                        }
                        className="w-full accent-[#A855F7]"
                      />
                    </label>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Hazard Contextual Controls */}
      {isHazard && hazardCfg && (
        <div className="space-y-2.5 text-xs">
          <label className="block space-y-1">
            <span className="text-[11px] font-bold text-[#4C656C]">Название</span>
            <input
              type="text"
              aria-label="Название опасности"
              value={hazardCfg.name ?? fallbackTitle}
              onChange={(e) => updateHazard({ name: e.target.value })}
              placeholder={fallbackTitle}
              className="w-full min-h-[36px] px-2.5 py-1 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7] text-xs font-bold text-[#263D45] focus:border-[#20B5A7] outline-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-bold text-[#4C656C]">Поведение</span>
            <select
              aria-label="Поведение опасности"
              value={hazardCfg.type || 'static'}
              onChange={(e) => {
                const nextType = e.target.value;
                const nextCfg = buildHazardConfigForType(nextType, hazardCfg);
                onUpdateCell(cell.col, cell.row, (prev) => ({
                  ...prev,
                  hazardConfig: nextCfg,
                }));
              }}
              className="w-full min-h-[36px] px-2.5 py-1 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7] text-xs font-bold text-[#263D45] focus:border-[#20B5A7] outline-none cursor-pointer"
            >
              {HAZARD_BEHAVIOR_OPTIONS.map((opt) => (
                <option key={opt.type} value={opt.type}>
                  {opt.label}
                </option>
              ))}
            </select>
            {selectedHazardOption && (
              <p className="text-[11px] text-[#667D82] leading-snug">
                {selectedHazardOption.shortHint}
              </p>
            )}
          </label>

          {/* Bomb Primary Settings */}
          {hazardCfg.type === 'bomb' && (
            <div className="space-y-2 pt-1.5 border-t border-[#EDF3F2]">
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] font-bold text-[#263D45] tabular-nums">
                  <span>Время до взрыва (активация)</span>
                  <span className="text-[#B45309]">
                    {(hazardCfg.fuseSeconds ?? hazardCfg.fuseSec ?? 1.8).toFixed(1)} сек
                  </span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={6}
                  step={0.2}
                  value={hazardCfg.fuseSeconds ?? hazardCfg.fuseSec ?? 1.8}
                  onChange={(e) => updateHazard({ fuseSeconds: Number(e.target.value) })}
                  className="w-full accent-[#F59E0B]"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] font-bold text-[#263D45] tabular-nums">
                  <span>Радиус взрыва</span>
                  <span className="text-[#C64528]">
                    {(hazardCfg.blastRadiusCells ?? 2).toFixed(1)} кл.
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={5}
                  step={0.5}
                  value={hazardCfg.blastRadiusCells ?? 2}
                  onChange={(e) => updateHazard({ blastRadiusCells: Number(e.target.value) })}
                  className="w-full accent-[#EF4444]"
                />
              </label>
            </div>
          )}

          {/* Falling Meteor Primary Settings */}
          {hazardCfg.type === 'falling_meteor' && (
            <div className="space-y-2 pt-1.5 border-t border-[#EDF3F2]">
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] font-bold text-[#263D45] tabular-nums">
                  <span>Время предупреждения</span>
                  <span className="text-[#B45309]">
                    {(hazardCfg.warningSec ?? 0.65).toFixed(2)} сек
                  </span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={2.5}
                  step={0.05}
                  value={hazardCfg.warningSec ?? 0.65}
                  onChange={(e) => updateHazard({ warningSec: Number(e.target.value) })}
                  className="w-full accent-[#F59E0B]"
                />
              </label>
            </div>
          )}

          {/* Rolling Boulder Primary Settings */}
          {hazardCfg.type === 'rolling_boulder' && (
            <div className="space-y-2 pt-1.5 border-t border-[#EDF3F2]">
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] font-bold text-[#263D45] tabular-nums">
                  <span>Дальность качения (радиус)</span>
                  <span className="text-[#B45309]">{hazardCfg.rollSpanCells ?? 5} кл.</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={12}
                  step={1}
                  value={hazardCfg.rollSpanCells ?? 5}
                  onChange={(e) => updateHazard({ rollSpanCells: Number(e.target.value) })}
                  className="w-full accent-[#F59E0B]"
                />
              </label>
            </div>
          )}

          {/* Secondary Technical Hazard Parameters (Collapsed by Default) */}
          <div className="rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] overflow-hidden">
            <button
              type="button"
              onClick={() => setTechOpen((v) => !v)}
              className="w-full px-2.5 py-1.5 flex items-center justify-between text-[11px] font-bold text-[#4C656C] hover:text-[#263D45] cursor-pointer"
            >
              <span>Технические параметры</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${techOpen ? 'rotate-180' : ''}`}
              />
            </button>
            {techOpen && (
              <div className="px-2.5 pb-2.5 pt-1.5 border-t border-[#EDF3F2] space-y-2">
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-semibold text-[#4C656C] tabular-nums">
                    <span>Урон герою</span>
                    <span className="text-[#C64528] font-bold">{hazardCfg.damage ?? 1} ❤️</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {[1, 2, 3].map((dmg) => (
                      <button
                        key={dmg}
                        type="button"
                        onClick={() => updateHazard({ damage: dmg })}
                        className={`min-h-[28px] rounded-lg border text-[11px] font-bold cursor-pointer ${
                          (hazardCfg.damage ?? 1) === dmg
                            ? 'bg-[#EF4444] border-[#EF4444] text-white'
                            : 'bg-white border-[#DFE9E7] text-[#263D45]'
                        }`}
                      >
                        -{dmg}
                      </button>
                    ))}
                  </div>
                </div>

                {hazardCfg.type === 'bomb' && (
                  <label className="block space-y-1">
                    <div className="flex justify-between text-[11px] font-semibold text-[#4C656C] tabular-nums">
                      <span>Перезарядка</span>
                      <span className="text-[#B45309] font-bold">
                        {(hazardCfg.respawnSeconds ?? hazardCfg.respawnSec ?? 5).toFixed(1)} сек
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={10}
                      step={0.5}
                      value={hazardCfg.respawnSeconds ?? hazardCfg.respawnSec ?? 5}
                      onChange={(e) => updateHazard({ respawnSeconds: Number(e.target.value) })}
                      className="w-full accent-[#F59E0B]"
                    />
                  </label>
                )}

                {hazardCfg.type === 'falling_meteor' && (
                  <>
                    <label className="block space-y-1">
                      <div className="flex justify-between text-[11px] font-semibold text-[#4C656C] tabular-nums">
                        <span>Скорость падения</span>
                        <span className="text-[#B45309] font-bold">
                          {hazardCfg.fallSpeedPxSec ?? 340} px/с
                        </span>
                      </div>
                      <input
                        type="range"
                        min={140}
                        max={680}
                        step={20}
                        value={hazardCfg.fallSpeedPxSec ?? 340}
                        onChange={(e) => updateHazard({ fallSpeedPxSec: Number(e.target.value) })}
                        className="w-full accent-[#F59E0B]"
                      />
                    </label>
                    <label className="block space-y-1">
                      <div className="flex justify-between text-[11px] font-semibold text-[#4C656C] tabular-nums">
                        <span>Пауза между падениями</span>
                        <span className="text-[#B45309] font-bold">
                          {(hazardCfg.fallIntervalSec ?? 3.2).toFixed(1)} сек
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={8}
                        step={0.2}
                        value={hazardCfg.fallIntervalSec ?? 3.2}
                        onChange={(e) => updateHazard({ fallIntervalSec: Number(e.target.value) })}
                        className="w-full accent-[#F59E0B]"
                      />
                    </label>
                  </>
                )}

                {hazardCfg.type === 'rolling_boulder' && (
                  <label className="block space-y-1">
                    <div className="flex justify-between text-[11px] font-semibold text-[#4C656C] tabular-nums">
                      <span>Скорость качения</span>
                      <span className="text-[#B45309] font-bold">
                        {hazardCfg.rollSpeedPxSec ?? 110} px/с
                      </span>
                    </div>
                    <input
                      type="range"
                      min={50}
                      max={320}
                      step={10}
                      value={hazardCfg.rollSpeedPxSec ?? 110}
                      onChange={(e) => updateHazard({ rollSpeedPxSec: Number(e.target.value) })}
                      className="w-full accent-[#F59E0B]"
                    />
                  </label>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Enemy Contextual Controls (per-cell enemyConfig only) */}
      {isEnemy && enemyCfg && enemyCaps && (
        <div className="space-y-2.5 text-xs" data-testid="enemy-cell-inspector">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold ${
                enemyCfg.tier === 'boss'
                  ? 'bg-[#FFF3EF] text-[#C64528] border border-[#F28C69]'
                  : enemyCfg.tier === 'elite'
                    ? 'bg-[#F8F5FD] text-[#6E52B8] border border-[#9679DD]/40'
                    : 'bg-[#F4F8F7] text-[#168E86] border border-[#DFE9E7]'
              }`}
            >
              {ENEMY_TIER_LABELS[enemyCfg.tier || 'normal']}
            </span>
            <span className="px-2 py-0.5 rounded-lg bg-[#EAF8F6] text-[#116E67] border border-[#20B5A7]/30 text-[10px] font-bold">
              {enemyCaps.canFly ? 'Летающий' : 'Наземный'}
            </span>
          </div>

          {enemyCfg.description && (
            <p className="text-[11px] text-[#4C656C] leading-snug">{enemyCfg.description}</p>
          )}

          <label className="block space-y-1">
            <span className="text-[11px] font-bold text-[#4C656C]">Название врага</span>
            <input
              type="text"
              aria-label="Название врага"
              value={enemyCfg.name ?? fallbackTitle}
              onChange={(e) => updateEnemy({ name: e.target.value })}
              placeholder={fallbackTitle}
              className="w-full min-h-[36px] px-2.5 py-1 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7] text-xs font-bold text-[#263D45] focus:border-[#20B5A7] outline-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-bold text-[#4C656C]">Поведение врага</span>
            <select
              aria-label="Поведение врага"
              value={
                enemyCaps.allowedBehaviors.includes(enemyCfg.behavior)
                  ? enemyCfg.behavior
                  : enemyCaps.allowedBehaviors[0]
              }
              onChange={(e) => {
                const nextBehavior = e.target.value as EnemyBehavior;
                updateEnemy({ behavior: nextBehavior });
              }}
              className="w-full min-h-[36px] px-2.5 py-1 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7] text-xs font-bold text-[#263D45] focus:border-[#20B5A7] outline-none cursor-pointer"
            >
              {enemyCaps.allowedBehaviors.map((beh) => (
                <option key={beh} value={beh}>
                  {ENEMY_BEHAVIOR_LABELS[beh]}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-[#667D82] leading-snug">
              {ENEMY_BEHAVIOR_EXPLANATIONS[enemyCfg.behavior]}
            </p>
          </label>

          <label className="block space-y-1 pt-1 border-t border-[#EDF3F2]">
            <div className="flex justify-between text-[11px] font-bold text-[#263D45] tabular-nums">
              <span>Скорость движения</span>
              <span className="text-[#168E86]">{Math.round(enemyCfg.speed ?? 90)} px/с</span>
            </div>
            <input
              type="range"
              aria-label="Скорость врага"
              min={40}
              max={220}
              step={5}
              value={Math.round(enemyCfg.speed ?? 90)}
              onChange={(e) => updateEnemy({ speed: Number(e.target.value) })}
              className="w-full accent-[#20B5A7]"
            />
          </label>

          <label className="block space-y-1">
            <div className="flex justify-between text-[11px] font-bold text-[#263D45] tabular-nums">
              <span>Зона патруля</span>
              <span className="text-[#168E86]">
                {Math.max(2, Math.round((enemyCfg.patrolSpan ?? 135) / Math.max(24, tileSize)))} кл.
              </span>
            </div>
            <input
              type="range"
              aria-label="Зона патруля врага"
              min={2}
              max={10}
              step={1}
              value={Math.min(
                10,
                Math.max(2, Math.round((enemyCfg.patrolSpan ?? 135) / Math.max(24, tileSize))),
              )}
              onChange={(e) =>
                updateEnemy({ patrolSpan: Number(e.target.value) * Math.max(24, tileSize) })
              }
              className="w-full accent-[#20B5A7]"
            />
          </label>

          <label className="block space-y-1">
            <div className="flex justify-between text-[11px] font-bold text-[#263D45] tabular-nums">
              <span>Радиус обнаружения</span>
              <span className="text-[#6E52B8]">
                {Math.max(3, Math.round((enemyCfg.detectRadius ?? 200) / Math.max(24, tileSize)))} кл.
              </span>
            </div>
            <input
              type="range"
              aria-label="Радиус обнаружения героя"
              min={3}
              max={12}
              step={1}
              value={Math.min(
                12,
                Math.max(3, Math.round((enemyCfg.detectRadius ?? 200) / Math.max(24, tileSize))),
              )}
              onChange={(e) =>
                updateEnemy({ detectRadius: Number(e.target.value) * Math.max(24, tileSize) })
              }
              className="w-full accent-[#9679DD]"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-bold text-[#4C656C]">Тип атаки</span>
            <select
              aria-label="Тип атаки врага"
              value={
                enemyCaps.allowedAttackTypes.includes(enemyCfg.attackType)
                  ? enemyCfg.attackType
                  : enemyCaps.allowedAttackTypes[0]
              }
              onChange={(e) =>
                updateEnemy({ attackType: e.target.value as EnemyAttackType })
              }
              className="w-full min-h-[36px] px-2.5 py-1 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7] text-xs font-bold text-[#263D45] focus:border-[#20B5A7] outline-none cursor-pointer"
            >
              {enemyCaps.allowedAttackTypes.map((at) => (
                <option key={at} value={at}>
                  {ENEMY_ATTACK_TYPE_LABELS[at]}
                </option>
              ))}
            </select>
          </label>

          {(enemyCfg.attackType !== 'contact' || enemyCfg.behavior === 'ranged') && (
            <label className="block space-y-1">
              <div className="flex justify-between text-[11px] font-bold text-[#263D45] tabular-nums">
                <span>Перезарядка атаки</span>
                <span className="text-[#B45309]">
                  {(enemyCfg.attackCooldown ?? 1.4).toFixed(1)} сек
                </span>
              </div>
              <input
                type="range"
                aria-label="Перезарядка атаки врага"
                min={0.5}
                max={3.5}
                step={0.1}
                value={enemyCfg.attackCooldown ?? 1.4}
                onChange={(e) => updateEnemy({ attackCooldown: Number(e.target.value) })}
                className="w-full accent-[#F59E0B]"
              />
            </label>
          )}

          {/* Collapsible secondary parameters */}
          <div className="rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] overflow-hidden">
            <button
              type="button"
              onClick={() => setTechOpen((v) => !v)}
              className="w-full px-2.5 py-1.5 flex items-center justify-between text-[11px] font-bold text-[#4C656C] hover:text-[#263D45] cursor-pointer"
            >
              <span>Дополнительные параметры</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${techOpen ? 'rotate-180' : ''}`}
              />
            </button>
            {techOpen && (
              <div className="px-2.5 pb-2.5 pt-1.5 border-t border-[#EDF3F2] space-y-2">
                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px] font-semibold text-[#4C656C] tabular-nums">
                    <span>Здоровье (HP)</span>
                    <span className="text-[#C64528] font-bold">{enemyCfg.hp} HP</span>
                  </div>
                  <input
                    type="range"
                    aria-label="Здоровье врага"
                    min={1}
                    max={enemyCfg.tier === 'boss' ? 25 : 10}
                    step={1}
                    value={enemyCfg.hp}
                    onChange={(e) => updateEnemy({ hp: Number(e.target.value) })}
                    className="w-full accent-[#C64528]"
                  />
                </label>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-semibold text-[#4C656C] tabular-nums">
                    <span>Урон герою</span>
                    <span className="text-[#C64528] font-bold">{enemyCfg.damage ?? 1} ❤️</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {[1, 2, 3].map((dmg) => (
                      <button
                        key={dmg}
                        type="button"
                        onClick={() => updateEnemy({ damage: dmg })}
                        className={`min-h-[28px] rounded-lg border text-[11px] font-bold cursor-pointer ${
                          (enemyCfg.damage ?? 1) === dmg
                            ? 'bg-[#EF4444] border-[#EF4444] text-white'
                            : 'bg-white border-[#DFE9E7] text-[#263D45]'
                        }`}
                      >
                        -{dmg}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px] font-semibold text-[#4C656C] tabular-nums">
                    <span>Награда за победу</span>
                    <span className="text-[#D99B16] font-bold">
                      +{enemyCfg.rewardPoints ?? 25} очк.
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="Награда за врага"
                    min={10}
                    max={300}
                    step={5}
                    value={enemyCfg.rewardPoints ?? 25}
                    onChange={(e) => updateEnemy({ rewardPoints: Number(e.target.value) })}
                    className="w-full accent-[#F3C54A]"
                  />
                </label>
              </div>
            )}
          </div>
        </div>
      )}

      {isCollectible && onUpdateObjectSetting && (
        <div className="space-y-2 text-xs">
          <label className="block space-y-1">
            <span className="text-[11px] font-bold text-[#4C656C]">Что делает этот бонус?</span>
            <select
              aria-label="Эффект бонуса"
              value={objectSettings?.[cell.ref]?.effect || 'points'}
              onChange={(e) =>
                onUpdateObjectSetting(cell.ref, {
                  effect: e.target.value as ObjectItemSettings['effect'],
                })
              }
              className="w-full min-h-[36px] px-2.5 py-1 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7] text-xs font-bold text-[#263D45] focus:border-[#20B5A7] outline-none cursor-pointer"
            >
              {SUPPORTED_BONUS_EFFECTS.map((eff) => (
                <option key={eff.id} value={eff.id}>
                  {eff.title}
                </option>
              ))}
            </select>
          </label>
          <p className="text-[11px] text-[#667D82] leading-snug">
            {
              SUPPORTED_BONUS_EFFECTS.find(
                (eff) => eff.id === (objectSettings?.[cell.ref]?.effect || 'points'),
              )?.description
            }
          </p>
        </div>
      )}

      {!isPlatform && !isHazard && !isEnemy && (
        <div className="space-y-1.5 text-[11px] text-[#4C656C] leading-snug">
          {isCheckpoint && (
            <div className="p-2 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/30 text-[#116E67] font-semibold">
              Точка сохранения: если герой потеряет жизнь, он вернётся к последнему активному чекпоинту с сохранённым счётом и собранными предметами.
            </div>
          )}
          {isDecor &&
            (() => {
              const currentPlacement: DecorPlacementMode =
                cell.decorPlacement ??
                objectSettings?.[cell.ref]?.decorPlacement ??
                inferDefaultDecorPlacement(cell.ref);
              const placementOptions: Array<{
                id: DecorPlacementMode;
                label: string;
                hint: string;
              }> = [
                { id: 'ground', label: 'На земле', hint: 'Автоматически выравнивается по низу клетки' },
                { id: 'platform', label: 'На поверхности платформы', hint: 'Стоит точно на верхнем крае опоры' },
                { id: 'background', label: 'На заднем плане', hint: 'Позади блоков, не удаляет платформы и врагов' },
                { id: 'floating', label: 'Парящий объект', hint: 'Остаётся в воздухе без притяжения к земле' },
              ];
              return (
                <div className="space-y-1.5" data-testid="inspector-decor-placement">
                  <div className="text-[11px] font-bold text-[#4C656C]">
                    Точка привязки декора:
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {placementOptions.map((opt) => {
                      const active = currentPlacement === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            onUpdateCell(cell.col, cell.row, (prev) => ({
                              ...prev,
                              decorPlacement: opt.id,
                            }))
                          }
                          className={`px-2 py-1.5 rounded-xl border text-left text-[11px] font-bold cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                              : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="p-2 rounded-xl bg-[#F4F8F7] border border-[#DFE9E7] text-[#4C656C] font-semibold">
                    {placementOptions.find((o) => o.id === currentPlacement)?.hint}
                  </div>
                  {onUpdateObjectSetting && (
                    <div className="pt-1.5 border-t border-[#EDF3F2] space-y-1.5">
                      <label className="block space-y-1">
                        <div className="flex justify-between text-[11px] font-bold text-[#263D45] tabular-nums">
                          <span>Размер декора</span>
                          <span className="text-[#168E86]">
                            {Math.round((objectSettings?.[cell.ref]?.visualScale ?? 1) * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          aria-label="Размер декора"
                          min={Math.round(DECOR_TRANSFORM_LIMITS.minScale * 100)}
                          max={Math.round(DECOR_TRANSFORM_LIMITS.maxScale * 100)}
                          step={10}
                          value={Math.round((objectSettings?.[cell.ref]?.visualScale ?? 1) * 100)}
                          onChange={(e) =>
                            onUpdateObjectSetting(cell.ref, {
                              visualScale: Number(e.target.value) / 100,
                            })
                          }
                          className="w-full accent-[#20B5A7]"
                        />
                      </label>
                    </div>
                  )}
                </div>
              );
            })()}
          <p>
            Перетащи объект на другую клетку или нажми корзину, чтобы удалить только этот слой.
          </p>
        </div>
      )}
    </div>
  );
}
