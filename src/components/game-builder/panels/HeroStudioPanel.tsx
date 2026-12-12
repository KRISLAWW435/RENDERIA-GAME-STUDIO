import { useState } from 'react';
import {
  ChevronDown,
  Footprints,
  Heart,
  Ruler,
  Sparkles,
  Swords,
  Volume2,
  Zap,
} from 'lucide-react';
import { studioAudio } from '../../../audio/audioEngine';
import type { HeroAttackType, Project } from '../../../types/project';
import {
  HERO_LIMITS,
  MELEE_EFFECT_COLORS,
  MELEE_EFFECT_PRESETS,
  MELEE_SOUND_PRESETS,
  clampHeroGameplayConfig,
  computeJumpDistanceCells,
  computeJumpHeightCells,
  computeJumpVelocityForCells,
  resolveEffectiveHeroConfig,
} from '../../../utils/heroConfig';
import { soundFx } from '../../../utils/soundFx';
import { PlayPreviewStage } from '../PlayPreviewStage';
import { CharacterPoseEditorPanel } from './CharacterPoseEditorPanel';

interface HeroStudioPanelProps {
  project: Project;
  activeLevelIndex: number;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onOpenSpriteCutter?: () => void;
  rasterUrls?: Record<string, string>;
  hideCombat?: boolean;
  hidePoseWorkshop?: boolean;
}

const SIZE_PRESETS: Array<{
  id: string;
  label: string;
  hint: string;
  widthCells: number;
  heightCells: number;
}> = [
  { id: 'compact', label: 'Малый (0.7 × 1.3)', hint: 'Проходит в узкие проходы', widthCells: 0.7, heightCells: 1.3 },
  { id: 'standard', label: 'Обычный (0.8 × 1.6)', hint: 'Баланс платформера', widthCells: 0.8, heightCells: 1.6 },
  { id: 'tall', label: 'Крупный (1.0 × 1.85)', hint: 'Заметный герой', widthCells: 1.0, heightCells: 1.85 },
];

export function HeroStudioPanel({
  project,
  activeLevelIndex,
  onUpdateProject,
  onOpenSpriteCutter,
  rasterUrls,
  hideCombat = false,
  hidePoseWorkshop = false,
}: HeroStudioPanelProps) {
  const [poseWorkshopOpen, setPoseWorkshopOpen] = useState(false);

  const activeLevel =
    project.runnerGame.levels[activeLevelIndex] ?? project.runnerGame.levels[0];
  const tileSize = activeLevel?.tilemap?.tileSize || 45;
  const heroCfg = resolveEffectiveHeroConfig(project.runnerGame, activeLevelIndex);

  const updateHeroGameplay = (
    patch: Partial<typeof heroCfg>,
    syncLives?: number,
  ) => {
    onUpdateProject((prev) => {
      const nextRaw = {
        ...(prev.runnerGame.character.gameplay || {}),
        ...heroCfg,
        ...patch,
      };
      const clamped = clampHeroGameplayConfig(
        nextRaw,
        syncLives ?? prev.runnerGame.lives ?? 3,
        tileSize,
        activeLevel?.tilemap,
      );
      const nextLives = syncLives ?? clamped.maxHp ?? prev.runnerGame.lives;
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          lives: nextLives,
          character: {
            ...prev.runnerGame.character,
            gameplay: clamped,
          },
        },
      };
    });
  };

  const toggleAttack = (atk: HeroAttackType) => {
    if (atk === 'stomp') return; // Stomp is always enabled as core platformer ability
    soundFx.playClick();
    const current = new Set(heroCfg.attacks || ['stomp']);
    if (current.has(atk)) {
      current.delete(atk);
    } else {
      current.add(atk);
    }
    current.add('stomp');
    updateHeroGameplay({ attacks: Array.from(current) });
  };

  const jumpHeightCells =
    heroCfg.jumpHeightCells ??
    computeJumpHeightCells(heroCfg.jumpVelocityPxSec ?? 720, tileSize);
  const jumpReachCells = computeJumpDistanceCells(
    heroCfg.moveSpeedPxSec ?? 265,
    heroCfg.jumpVelocityPxSec ?? 720,
    tileSize,
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left: Interactive Live Hero Preview Stage */}
        <div className="xl:col-span-6 space-y-3">
          <div className="p-4 rounded-2xl border border-[#DFE9E7] bg-white space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display font-extrabold text-sm sm:text-base text-[#263D45]">
                  Живой тест героя
                </h3>
                <p className="text-xs text-[#667D82]">
                  Проверь размер, скорость бега, прыжок и атаку прямо на тестовой площадке.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-xl bg-[#EAF8F6] text-[#168E86] text-[11px] font-extrabold tabular-nums">
                Прыжок: {jumpHeightCells.toFixed(1)} кл. вверх · {jumpReachCells.toFixed(1)} кл. вперёд
              </span>
            </div>

            <PlayPreviewStage
              project={project}
              activeLevelIndex={activeLevelIndex}
              previewTarget="level"
              neutralTestMode
              allowDebugToggles={false}
              defaultShowSafeZones={false}
            />
          </div>

          {!hidePoseWorkshop && (
            <div className="rounded-2xl border border-[#DFE9E7] bg-white overflow-hidden">
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setPoseWorkshopOpen((v) => !v);
                }}
                className="w-full px-4 py-3 bg-[#F8FBFA] flex items-center justify-between gap-2 text-xs font-extrabold text-[#263D45] cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#20B5A7]" />
                  <span>Внешность и анимации героя (Idle / Run / Jump / Fall / Attack / Hit / Death)</span>
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-[#667D82] transition-transform ${
                    poseWorkshopOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {poseWorkshopOpen && (
                <div className="p-4 border-t border-[#EDF3F2]">
                  <CharacterPoseEditorPanel
                    project={project}
                    onUpdateProject={onUpdateProject}
                    onOpenSpriteCutter={onOpenSpriteCutter || (() => {})}
                    rasterUrls={rasterUrls}
                    compact
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Hero Gameplay Parameters (Synced 1:1 to Engine & Export) */}
        <div className="xl:col-span-6 space-y-3">
          {/* Size in grid cells */}
          <div className="p-4 rounded-2xl border border-[#DFE9E7] bg-white space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-extrabold text-[#263D45]">
                <Ruler className="w-4 h-4 text-[#20B5A7]" />
                <span>Размер героя на сетке</span>
              </div>
              <span className="text-[11px] font-bold text-[#168E86] tabular-nums">
                {heroCfg.widthCells?.toFixed(2)} × {heroCfg.heightCells?.toFixed(2)} кл.
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {SIZE_PRESETS.map((preset) => {
                const active =
                  Math.abs((heroCfg.widthCells ?? 0.76) - preset.widthCells) < 0.08 &&
                  Math.abs((heroCfg.heightCells ?? 1.56) - preset.heightCells) < 0.08;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      updateHeroGameplay({
                        widthCells: preset.widthCells,
                        heightCells: preset.heightCells,
                      });
                    }}
                    className={`p-2.5 rounded-xl border text-left cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#EAF8F6] border-[#20B5A7] ring-1 ring-[#20B5A7]/30'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7]'
                    }`}
                  >
                    <div className="text-xs font-extrabold text-[#263D45]">{preset.label}</div>
                    <div className="text-[10px] text-[#667D82] mt-0.5">{preset.hint}</div>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <label className="text-xs space-y-1 block">
                <div className="flex justify-between font-bold text-[#263D45] tabular-nums">
                  <span>Ширина (клеток)</span>
                  <span className="text-[#168E86]">{heroCfg.widthCells?.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={HERO_LIMITS.minWidthCells}
                  max={HERO_LIMITS.maxWidthCells}
                  step={0.05}
                  value={heroCfg.widthCells ?? 0.76}
                  onChange={(e) => updateHeroGameplay({ widthCells: Number(e.target.value) })}
                  className="w-full accent-[#20B5A7]"
                />
              </label>

              <label className="text-xs space-y-1 block">
                <div className="flex justify-between font-bold text-[#263D45] tabular-nums">
                  <span>Высота (клеток)</span>
                  <span className="text-[#168E86]">{heroCfg.heightCells?.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={HERO_LIMITS.minHeightCells}
                  max={HERO_LIMITS.maxHeightCells}
                  step={0.05}
                  value={heroCfg.heightCells ?? 1.56}
                  onChange={(e) => updateHeroGameplay({ heightCells: Number(e.target.value) })}
                  className="w-full accent-[#20B5A7]"
                />
              </label>
            </div>
          </div>

          {/* Movement & Jump Physics */}
          <div className="p-4 rounded-2xl border border-[#DFE9E7] bg-white space-y-3">
            <div className="flex items-center gap-2 text-xs font-extrabold text-[#263D45]">
              <Footprints className="w-4 h-4 text-[#9679DD]" />
              <span>Скорость движения и прыжок</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="p-3 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7] text-xs space-y-1.5 block">
                <div className="flex justify-between font-bold text-[#263D45] tabular-nums">
                  <span>Скорость бега</span>
                  <span className="text-[#168E86]">
                    {Math.round(heroCfg.moveSpeedPxSec ?? 265)} px/с
                  </span>
                </div>
                <input
                  type="range"
                  min={HERO_LIMITS.minSpeedPxSec}
                  max={HERO_LIMITS.maxSpeedPxSec}
                  step={5}
                  value={heroCfg.moveSpeedPxSec ?? 265}
                  onChange={(e) =>
                    updateHeroGameplay({ moveSpeedPxSec: Number(e.target.value) })
                  }
                  className="w-full accent-[#20B5A7]"
                />
                <div className="text-[10px] text-[#667D82]">
                  {((heroCfg.moveSpeedPxSec ?? 265) / tileSize).toFixed(1)} клеток в секунду
                </div>
              </label>

              <label className="p-3 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7] text-xs space-y-1.5 block">
                <div className="flex justify-between font-bold text-[#263D45] tabular-nums">
                  <span>Высота прыжка</span>
                  <span className="text-[#6E52B8]">{jumpHeightCells.toFixed(1)} кл.</span>
                </div>
                <input
                  type="range"
                  min={HERO_LIMITS.minJumpHeightCells}
                  max={HERO_LIMITS.maxJumpHeightCells}
                  step={0.1}
                  value={jumpHeightCells}
                  onChange={(e) => {
                    const cells = Number(e.target.value);
                    const nextVel = computeJumpVelocityForCells(cells, tileSize);
                    updateHeroGameplay({
                      jumpHeightCells: cells,
                      jumpVelocityPxSec: nextVel,
                    });
                  }}
                  className="w-full accent-[#9679DD]"
                />
                <div className="text-[10px] text-[#667D82]">
                  Сила отрыва: {Math.round(heroCfg.jumpVelocityPxSec ?? 720)} px/с
                </div>
              </label>
            </div>
          </div>

          {/* Health / Lives */}
          <div className="p-4 rounded-2xl border border-[#DFE9E7] bg-white space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-extrabold text-[#263D45]">
                <Heart className="w-4 h-4 text-[#F25C54]" />
                <span>Запас здоровья (HP / жизни)</span>
              </div>
              <span className="text-xs font-extrabold text-[#B54325] tabular-nums">
                {heroCfg.maxHp ?? 3} ♥
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {[1, 2, 3, 4, 5].map((hp) => (
                <button
                  key={hp}
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    updateHeroGameplay({ maxHp: hp }, hp);
                  }}
                  className={`min-h-[38px] rounded-xl border text-xs font-extrabold cursor-pointer tabular-nums ${
                    (heroCfg.maxHp ?? 3) === hp
                      ? 'bg-[#F25C54] border-[#F25C54] text-white'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#F25C54]'
                  }`}
                >
                  {hp} ♥
                </button>
              ))}
            </div>
          </div>

          {/* Combat Capabilities (Lesson 3 & Studio; hidden in Lesson 2 Basic) */}
          {!hideCombat && (
            <div className="p-4 rounded-2xl border border-[#DFE9E7] bg-white space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-extrabold text-[#263D45]">
                  <Swords className="w-4 h-4 text-[#F28C69]" />
                  <span>Способы атаки героя</span>
                </div>
                <span className="text-[11px] text-[#667D82] font-semibold">
                  Клавиша J / X / F или кнопка «Атака»
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="p-2.5 rounded-xl border border-[#20B5A7]/40 bg-[#EAF8F6] text-xs">
                  <div className="font-extrabold text-[#168E86]">Прыжок сверху ✓</div>
                  <div className="text-[10px] text-[#4C656C] mt-0.5">
                    Базовая способность: всегда включена.
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => toggleAttack('melee')}
                  className={`p-2.5 rounded-xl border text-left cursor-pointer transition-colors ${
                    heroCfg.attacks?.includes('melee')
                      ? 'bg-[#FFF3EF] border-[#F28C69] ring-1 ring-[#F28C69]/35'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#F28C69]'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-extrabold text-[#263D45]">
                    <span>Ближний удар</span>
                    <span>{heroCfg.attacks?.includes('melee') ? '✓' : '+'}</span>
                  </div>
                  <div className="text-[10px] text-[#667D82] mt-0.5">
                    Волна удара перед героем
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => toggleAttack('ranged')}
                  className={`p-2.5 rounded-xl border text-left cursor-pointer transition-colors ${
                    heroCfg.attacks?.includes('ranged')
                      ? 'bg-[#EFF8FF] border-[#38BDF8] ring-1 ring-[#38BDF8]/35'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#38BDF8]'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-extrabold text-[#263D45]">
                    <span>Выстрел (дальний)</span>
                    <span>{heroCfg.attacks?.includes('ranged') ? '✓' : '+'}</span>
                  </div>
                  <div className="text-[10px] text-[#667D82] mt-0.5">
                    Энергетический снаряд вперёд
                  </div>
                </button>
              </div>

              {(heroCfg.attacks?.includes('melee') || heroCfg.attacks?.includes('ranged')) && (
                <div className="pt-2 border-t border-[#EDF3F2] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <label className="space-y-1 block">
                    <div className="flex justify-between font-bold text-[#263D45] tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Zap className="w-3.5 h-3.5 text-[#F59E0B]" />
                        <span>Урон атаки</span>
                      </span>
                      <span>{heroCfg.attackDamage ?? 1} HP</span>
                    </div>
                    <input
                      type="range"
                      min={HERO_LIMITS.minAttackDamage}
                      max={HERO_LIMITS.maxAttackDamage}
                      step={1}
                      value={heroCfg.attackDamage ?? 1}
                      onChange={(e) =>
                        updateHeroGameplay({ attackDamage: Number(e.target.value) })
                      }
                      className="w-full accent-[#F59E0B]"
                    />
                  </label>

                  <label className="space-y-1 block">
                    <div className="flex justify-between font-bold text-[#263D45] tabular-nums">
                      <span>Перезарядка</span>
                      <span>{(heroCfg.attackCooldown ?? 0.45).toFixed(2)} с</span>
                    </div>
                    <input
                      type="range"
                      min={HERO_LIMITS.minAttackCooldown}
                      max={HERO_LIMITS.maxAttackCooldown}
                      step={0.05}
                      value={heroCfg.attackCooldown ?? 0.45}
                      onChange={(e) =>
                        updateHeroGameplay({ attackCooldown: Number(e.target.value) })
                      }
                      className="w-full accent-[#20B5A7]"
                    />
                  </label>
                </div>
              )}

              {heroCfg.attacks?.includes('melee') && (
                <div className="pt-2.5 border-t border-[#EDF3F2] space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-extrabold text-[#263D45] inline-flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#F59E0B]" />
                      <span>Ближний удар: визуальный эффект и звук</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const snd = heroCfg.meleeSoundPreset || 'melee-slash';
                        if (snd === 'none') return;
                        studioAudio.updateConfig({
                          ...project.runnerGame.audio,
                          enabled: true,
                        });
                        studioAudio.playSfx('melee_attack', snd);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#EAF8F6] hover:bg-[#20B5A7] text-[#168E86] hover:text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Volume2 className="w-3 h-3" />
                      <span>Тест звука</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {MELEE_EFFECT_PRESETS.map((eff) => {
                      const active = (heroCfg.meleeEffectType || 'sparks') === eff.id;
                      return (
                        <button
                          key={eff.id}
                          type="button"
                          onClick={() => {
                            soundFx.playClick();
                            updateHeroGameplay({ meleeEffectType: eff.id });
                          }}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                            active
                              ? 'bg-[#FFF3EF] border-[#F28C69] text-[#8E351B]'
                              : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#F28C69]'
                          }`}
                        >
                          {eff.label}
                        </button>
                      );
                    })}
                  </div>

                  {(heroCfg.meleeEffectType || 'sparks') !== 'none' && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-bold text-[#667D82] mr-1">Цвет:</span>
                      {MELEE_EFFECT_COLORS.map((col) => {
                        const active =
                          (heroCfg.meleeEffectColor || '#FACC15').toLowerCase() ===
                          col.hex.toLowerCase();
                        return (
                          <button
                            key={col.id}
                            type="button"
                            onClick={() => {
                              soundFx.playClick();
                              updateHeroGameplay({ meleeEffectColor: col.hex });
                            }}
                            title={col.label}
                            className={`w-6 h-6 rounded-full border-2 cursor-pointer transition-transform ${
                              active ? 'border-[#263D45] scale-110' : 'border-white shadow-xs'
                            }`}
                            style={{ backgroundColor: col.hex }}
                          />
                        );
                      })}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-1.5">
                    {MELEE_SOUND_PRESETS.map((snd) => {
                      const active = (heroCfg.meleeSoundPreset || 'melee-slash') === snd.id;
                      return (
                        <button
                          key={snd.id}
                          type="button"
                          onClick={() => {
                            onUpdateProject((prev) => {
                              const nextRaw = {
                                ...(prev.runnerGame.character.gameplay || {}),
                                ...heroCfg,
                                meleeSoundPreset: snd.id,
                              };
                              const clamped = clampHeroGameplayConfig(
                                nextRaw,
                                prev.runnerGame.lives ?? 3,
                                tileSize,
                                activeLevel?.tilemap,
                              );
                              return {
                                ...prev,
                                runnerGame: {
                                  ...prev.runnerGame,
                                  audio:
                                    snd.id !== 'none'
                                      ? {
                                          ...prev.runnerGame.audio,
                                          sfxPresets: {
                                            ...prev.runnerGame.audio.sfxPresets,
                                            melee_attack: snd.id,
                                          },
                                        }
                                      : prev.runnerGame.audio,
                                  character: {
                                    ...prev.runnerGame.character,
                                    gameplay: clamped,
                                  },
                                },
                              };
                            });
                            if (snd.id !== 'none') {
                              studioAudio.updateConfig({
                                ...project.runnerGame.audio,
                                enabled: true,
                              });
                              studioAudio.playSfx('melee_attack', snd.id);
                            }
                          }}
                          className={`px-2 py-1 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                            active
                              ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                              : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                          }`}
                        >
                          {snd.id !== 'none' && <Volume2 className="w-3 h-3 shrink-0" />}
                          <span>{snd.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
