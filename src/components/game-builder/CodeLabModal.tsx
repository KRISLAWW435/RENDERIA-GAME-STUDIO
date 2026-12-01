import { Code2, Lock, Terminal, X } from 'lucide-react';
import { CODE_LAB_SNIPPETS } from '../../engine/gameRuntime';
import type { Project } from '../../types/project';

interface CodeLabModalProps {
  isOpen: boolean;
  project: Project;
  onClose: () => void;
}

export function CodeLabModal({ isOpen, project, onClose }: CodeLabModalProps) {
  if (!isOpen) return null;

  const cfg = project.runnerGame;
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
      collectibleRefs: l.collectibleRefs,
      obstacleRefs: l.obstacleRefs,
      enemyRefs: l.enemyRefs || [],
      collectiblePoints: l.collectiblePoints,
    })),
    audio: {
      enabled: cfg.audio.enabled,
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
                  Только чтение
                </span>
              </div>
              <p className="text-xs text-[#667D82]">
                Ты задаёшь визуальные и игровые параметры; движок применяет их с помощью этого кода.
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
          {/* Left: Real Engine Code Snippets (no edit/copy controls) */}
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

          {/* Right: Live Project Config + Real Build Events */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] overflow-hidden">
              <div className="px-4 py-3 border-b border-[#DFE9E7] bg-white">
                <div className="font-display font-extrabold text-sm text-[#263D45]">
                  Текущие параметры твоей игры (JSON)
                </div>
                <p className="text-xs text-[#667D82]">
                  Обновляется автоматически после каждого твоего выбора в редакторе
                </p>
              </div>
              <pre className="p-4 text-[11px] font-mono-code text-[#168E86] overflow-x-auto max-h-72 select-none">
                {JSON.stringify(safeConfigSnapshot, null, 2)}
              </pre>
            </div>

            <div className="rounded-2xl border border-[#DFE9E7] bg-white p-4 space-y-3">
              <div className="flex items-center gap-2 font-display font-extrabold text-sm text-[#263D45]">
                <Terminal className="w-4 h-4 text-[#20B5A7]" />
                <span>Журнал сборки движка</span>
              </div>
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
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
