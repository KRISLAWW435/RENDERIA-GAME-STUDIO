import { useState } from 'react';
import { ChevronDown, SlidersHorizontal, Trash2, X } from 'lucide-react';
import type {
  HazardBehaviorConfig,
  PlatformBehaviorConfig,
  PlatformBehaviorType,
  TilemapCell,
} from '../../types/project';
import {
  HAZARD_BEHAVIOR_OPTIONS,
  PLATFORM_BEHAVIOR_OPTIONS,
  buildHazardConfigForType,
  buildPlatformConfigForType,
  resolveCellHazardConfig,
  resolveCellPlatformConfig,
} from '../../utils/cellProperties';

interface SelectedCellInspectorProps {
  cell: TilemapCell;
  kind: NonNullable<TilemapCell['kind']>;
  fallbackTitle: string;
  layer?: 'foreground' | 'decor';
  coexistingLayerLabel?: string;
  onSwitchLayer?: () => void;
  onUpdateCell: (
    col: number,
    row: number,
    updater: (cell: TilemapCell) => TilemapCell,
  ) => void;
  onDeleteCell: (col: number, row: number) => void;
  onClose: () => void;
}

export function SelectedCellInspector({
  cell,
  kind,
  fallbackTitle,
  layer,
  coexistingLayerLabel,
  onSwitchLayer,
  onUpdateCell,
  onDeleteCell,
  onClose,
}: SelectedCellInspectorProps) {
  const [techOpen, setTechOpen] = useState(false);

  const isPlatform = kind === 'solid';
  const isHazard = kind === 'hazard';
  const isDecor = kind === 'decor' || layer === 'decor';
  const isCheckpoint = kind === 'checkpoint';

  const platformCfg = isPlatform ? resolveCellPlatformConfig(cell) : null;
  const hazardCfg = isHazard ? resolveCellHazardConfig(cell, fallbackTitle) : null;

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
      className="pointer-events-auto w-[310px] sm:w-[344px] max-w-[calc(100vw-32px)] max-h-[360px] overflow-y-auto rounded-2xl bg-white/95 border border-[#20B5A7]/50 text-[#263D45] shadow-xl backdrop-blur-sm p-3.5 space-y-2.5"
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
                  : isDecor
                    ? 'Слой декора (фон)'
                    : isCheckpoint
                      ? 'Чекпоинт'
                      : 'Выбранный объект'}
            </span>
          </div>
          <div className="text-xs font-extrabold text-[#263D45] truncate mt-0.5">
            {isHazard ? hazardCfg?.name || fallbackTitle : fallbackTitle}{' '}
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

      {!isPlatform && !isHazard && (
        <div className="space-y-1.5 text-[11px] text-[#4C656C] leading-snug">
          {isCheckpoint && (
            <div className="p-2 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/30 text-[#116E67] font-semibold">
              Точка сохранения: если герой потеряет жизнь, он вернётся к последнему активному чекпоинту с сохранённым счётом и собранными предметами.
            </div>
          )}
          {isDecor && (
            <div className="p-2 rounded-xl bg-[#F4F8F7] border border-[#DFE9E7] text-[#4C656C] font-semibold">
              Декор находится на заднем слое: не мешает герою и врагам и не заменяет игровые объекты.
            </div>
          )}
          <p>
            Перетащи объект на другую клетку или нажми корзину, чтобы удалить только этот слой.
          </p>
        </div>
      )}
    </div>
  );
}
