import { useState } from 'react';
import { Code2, Lock, SlidersHorizontal, Terminal, X } from 'lucide-react';
import { CODE_LAB_SNIPPETS } from '../../engine/gameRuntime';
import { appendBuildEvent } from '../../storage/projectFactory';
import type { DensityPreset, JumpPreset, Project, SpeedPreset } from '../../types/project';
import { analyzeLevelBalance } from '../../utils/balanceCheck';
import { soundFx } from '../../utils/soundFx';

interface CodeLabModalProps {
  isOpen: boolean;
  project: Project;
  onClose: () => void;
  onUpdateProject?: (updater: (prev: Project) => Project) => void;
}

export function CodeLabModal({ isOpen, project, onClose, onUpdateProject }: CodeLabModalProps) {
  const [selectedLevelIdx, setSelectedLevelIdx] = useState(0);
  if (!isOpen) return null;

  const cfg = project.runnerGame;
  const safeIdx = Math.min(selectedLevelIdx, Math.max(0, cfg.levels.length - 1));
  const activeLevel = cfg.levels[safeIdx];
  const balanceReport = activeLevel ? analyzeLevelBalance(activeLevel) : null;

  const updateActiveLevel = (
    patch: Partial<{ speedPreset: SpeedPreset; jumpPreset: JumpPreset; density: DensityPreset; durationSeconds: number }>,
    detail: string,
  ) => {
    if (!onUpdateProject || !activeLevel) return;
    soundFx.playClick();
    onUpdateProject((prev) => ({
      ...prev,
      runnerGame: {
        ...prev.runnerGame,
        levels: prev.runnerGame.levels.map((l, idx) => (idx === safeIdx ? { ...l, ...patch } : l)),
      },
      buildEvents: appendBuildEvent(prev.buildEvents, `Parameter Lab · ${activeLevel.name}`, detail),
    }));
  };

  const safeConfigSnapshot = {
    themeId: cfg.themeId,
    lives: cfg.lives,
    startScreen: {
      title: cfg.startScreen.title,
      layoutPreset: cfg.startScreen.layoutPreset,
      titleFont: cfg.startScreen.titleFont || 'rubik',
      titleEffect: cfg.startScreen.titleEffect || 'shadow-3d',
      titleColor: cfg.startScreen.titleColor,
      titleBacking: Boolean(cfg.startScreen.titleBacking),
      buttonText: cfg.startScreen.buttonText,
      buttonSkin: cfg.startScreen.buttonSkin,
      buttonColor: cfg.startScreen.buttonColor,
      buttonOutline: Boolean(cfg.startScreen.buttonOutline),
    },
    character: {
      name: cfg.character.name,
      scale: cfg.character.scale,
      posesConnected: Object.keys(cfg.character.poses),
    },
    levels: cfg.levels.map((l) => ({
      name: l.name,
      speedPreset: l.speedPreset,
      jumpPreset: l.jumpPreset,
      density: l.density,
      pattern: l.pattern,
      durationSeconds: l.durationSeconds,
      collectibleRefs: l.collectibleRefs,
      obstacleRefs: l.obstacleRefs,
      enemyRefs: l.enemyRefs || [],
      collectiblePoints: l.collectiblePoints,
    })),
    audio: {
      enabled: cfg.audio.enabled,
      menuMusicId: cfg.audio.menuMusicId,
      gameplayMusicId: cfg.audio.gameplayMusicId,
      musicVolume: cfg.audio.musicVolume,
      sfxVolume: cfg.audio.sfxVolume,
    },
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#1B2E35]/55 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="codelab-title"
    >
      <div className="w-full max-w-5xl max-h-[92vh] overflow-y-auto bg-white rounded-3xl border border-[#DFE9E7] shadow-2xl">
        <div className="px-6 py-4 border-b border-[#DFE9E7] flex items-center justify-between gap-4 sticky top-0 bg-white z-10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#F0EBFC] text-[#6E52B8] flex items-center justify-center">
              <Code2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 id="codelab-title" className="font-display font-extrabold text-lg text-[#263D45]">
                  Code Lab · Под капотом игры
                </h2>
                <span className="text-xs font-semibold text-[#667D82] inline-flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5" />
                  Код — только чтение
                </span>
              </div>
              <p className="text-xs text-[#667D82]">
                Движок исполняет этот код автоматически, а безопасные игровые параметры ты можешь менять в Parameter Lab.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-xl hover:bg-[#F4F8F7] flex items-center justify-center text-[#667D82] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Real Engine Code Snippets (strictly read-only, no edit/copy controls) */}
          <div className="lg:col-span-7 space-y-4">
            <div className="text-xs font-bold text-[#263D45]">
              Реальные модули движка RENDERIA 2D Auto-Runner:
            </div>
            {CODE_LAB_SNIPPETS.map((snip) => (
              <div
                key={snip.id}
                className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] overflow-hidden"
              >
                <div className="px-4 py-3 border-b border-[#DFE9E7] bg-white">
                  <div className="font-display font-extrabold text-sm text-[#263D45]">
                    {snip.title}
                  </div>
                  <p className="text-xs text-[#667D82] mt-0.5 leading-relaxed">
                    {snip.explanation}
                  </p>
                </div>
                <pre className="p-4 text-xs font-mono-code text-[#263D45] overflow-x-auto leading-relaxed select-none">
                  {snip.code}
                </pre>
              </div>
            ))}
          </div>

          {/* Right: Safe Parameter Lab + Live Project Config + Real Build Events */}
          <div className="lg:col-span-5 space-y-4">
            {onUpdateProject && activeLevel && balanceReport && (
              <div className="rounded-2xl border-2 border-[#20B5A7]/35 bg-[#F8FCFB] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-display font-extrabold text-sm text-[#263D45]">
                    <SlidersHorizontal className="w-4 h-4 text-[#20B5A7]" />
                    <span>Parameter Lab · Безопасные настройки</span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold ${
                      balanceReport.status === 'easy'
                        ? 'bg-[#EAF8F6] text-[#168E86]'
                        : balanceReport.status === 'challenging'
                          ? 'bg-[#FFF9E8] text-[#8E620C]'
                          : 'bg-[#FFF3EF] text-[#B54325]'
                    }`}
                  >
                    {balanceReport.label}
                  </span>
                </div>

                {cfg.levels.length > 1 && (
                  <div className="flex flex-wrap gap-1.5">
                    {cfg.levels.map((lvl, idx) => (
                      <button
                        key={lvl.id}
                        type="button"
                        onClick={() => setSelectedLevelIdx(idx)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                          safeIdx === idx
                            ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                            : 'bg-white border-[#DFE9E7] text-[#263D45]'
                        }`}
                      >
                        Ур. {idx + 1}
                      </button>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-2.5 text-xs">
                  <div>
                    <div className="text-[11px] font-bold text-[#667D82] mb-1">Скорость уровня</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'calm', label: 'Спокойно' },
                          { id: 'normal', label: 'Норма' },
                          { id: 'fast', label: 'Быстро' },
                        ] as Array<{ id: SpeedPreset; label: string }>
                      ).map((sp) => (
                        <button
                          key={sp.id}
                          type="button"
                          onClick={() => updateActiveLevel({ speedPreset: sp.id }, `Скорость → ${sp.label}`)}
                          className={`py-1.5 rounded-lg border font-bold cursor-pointer ${
                            activeLevel.speedPreset === sp.id
                              ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                              : 'bg-white border-[#DFE9E7] text-[#263D45]'
                          }`}
                        >
                          {sp.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-bold text-[#667D82] mb-1">Высота прыжка</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'low', label: 'Низкий' },
                          { id: 'standard', label: 'Стандарт' },
                          { id: 'high', label: 'Высокий' },
                        ] as Array<{ id: JumpPreset; label: string }>
                      ).map((jp) => (
                        <button
                          key={jp.id}
                          type="button"
                          onClick={() => updateActiveLevel({ jumpPreset: jp.id }, `Прыжок → ${jp.label}`)}
                          className={`py-1.5 rounded-lg border font-bold cursor-pointer ${
                            activeLevel.jumpPreset === jp.id
                              ? 'bg-[#9679DD] border-[#9679DD] text-white'
                              : 'bg-white border-[#DFE9E7] text-[#263D45]'
                          }`}
                        >
                          {jp.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-bold text-[#667D82] mb-1">Плотность препятствий</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'low', label: 'Мало' },
                          { id: 'normal', label: 'Обычно' },
                          { id: 'high', label: 'Много' },
                        ] as Array<{ id: DensityPreset; label: string }>
                      ).map((dp) => (
                        <button
                          key={dp.id}
                          type="button"
                          onClick={() => updateActiveLevel({ density: dp.id }, `Плотность → ${dp.label}`)}
                          className={`py-1.5 rounded-lg border font-bold cursor-pointer ${
                            activeLevel.density === dp.id
                              ? 'bg-[#263D45] border-[#263D45] text-white'
                              : 'bg-white border-[#DFE9E7] text-[#263D45]'
                          }`}
                        >
                          {dp.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="block">
                      <div className="flex justify-between text-[11px] font-bold text-[#263D45] tabular-nums mb-1">
                        <span>Длина уровня</span>
                        <span>{activeLevel.durationSeconds}с</span>
                      </div>
                      <input
                        type="range"
                        min={18}
                        max={45}
                        value={activeLevel.durationSeconds}
                        onChange={(e) =>
                          updateActiveLevel(
                            { durationSeconds: Number(e.target.value) },
                            `Длина → ${e.target.value} сек`,
                          )
                        }
                        className="w-full accent-[#20B5A7]"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between text-[11px] font-bold text-[#263D45] tabular-nums mb-1">
                        <span>Жизни</span>
                        <span>{cfg.lives} ❤️</span>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={5}
                        value={cfg.lives}
                        onChange={(e) => {
                          const lives = Number(e.target.value);
                          onUpdateProject((prev) => ({
                            ...prev,
                            runnerGame: { ...prev.runnerGame, lives },
                          }));
                        }}
                        className="w-full accent-[#F28C69]"
                      />
                    </label>
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-white border border-[#DFE9E7] text-[11px] text-[#4B6369] space-y-1.5">
                  <div>
                    Прыжок: <strong>{balanceReport.jumpHeightPx} px</strong> вверх · длина{' '}
                    <strong>{balanceReport.jumpReachPx} px</strong> · интервал{' '}
                    <strong>{balanceReport.effectiveGapPx} px</strong>
                  </div>
                  <p>{balanceReport.explanation}</p>
                  {balanceReport.status !== 'easy' && balanceReport.suggestions.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {balanceReport.suggestions.map((sug) => (
                        <button
                          key={sug.id}
                          type="button"
                          onClick={() => updateActiveLevel(sug.patch, `Автобаланс: ${sug.label}`)}
                          className="px-2 py-1 rounded-lg bg-[#EAF8F6] hover:bg-[#20B5A7] text-[#168E86] hover:text-white font-bold transition-colors cursor-pointer"
                        >
                          {sug.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] overflow-hidden">
              <div className="px-4 py-3 border-b border-[#DFE9E7] bg-white">
                <div className="font-display font-extrabold text-sm text-[#263D45]">
                  Текущие параметры твоей игры (JSON)
                </div>
                <p className="text-xs text-[#667D82]">
                  Обновляется автоматически после каждого выбора в конструкторе и Parameter Lab
                </p>
              </div>
              <pre className="p-4 text-[11px] font-mono-code text-[#168E86] overflow-x-auto max-h-64 select-none">
                {JSON.stringify(safeConfigSnapshot, null, 2)}
              </pre>
            </div>

            <div className="rounded-2xl border border-[#DFE9E7] bg-white p-4 space-y-3">
              <div className="flex items-center gap-2 font-display font-extrabold text-sm text-[#263D45]">
                <Terminal className="w-4 h-4 text-[#20B5A7]" />
                <span>Журнал сборки движка</span>
              </div>
              <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                {project.buildEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-2.5 rounded-xl bg-[#F4F8F7] border border-[#DFE9E7] text-xs space-y-0.5"
                  >
                    <div className="flex items-center justify-between font-bold text-[#263D45]">
                      <span>{ev.label}</span>
                      <span className="text-[10px] text-[#667D82] tabular-nums font-normal">
                        {new Date(ev.createdAt).toLocaleTimeString('ru-RU', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <div className="text-[#667D82]">{ev.detail}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

