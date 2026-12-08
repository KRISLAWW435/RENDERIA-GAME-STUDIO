import { ArrowLeft, Gamepad2 } from 'lucide-react';
import type { Project } from '../../types/project';
import { getProjectDisplayTitle } from '../../utils/projectStatus';
import { soundFx } from '../../utils/soundFx';
import { PlayPreviewStage } from '../game-builder/PlayPreviewStage';

interface StandaloneGamePlayerProps {
  project: Project;
  onExit: () => void;
  exitLabel?: string;
}

/**
 * Clean standalone Play Mode without editor panels, Mark quests, or debug toggles.
 * Never mutates the passed Project record.
 */
export function StandaloneGamePlayer({
  project,
  onExit,
  exitLabel = 'Выйти из игры',
}: StandaloneGamePlayerProps) {
  const title = getProjectDisplayTitle(project);

  return (
    <div
      data-testid="standalone-game-player"
      className="min-h-screen bg-[#0F2127] text-white flex flex-col"
    >
      <header className="border-b border-white/15 bg-[#152B32]/95 px-4 sm:px-6 py-3">
        <div className="max-w-[1280px] mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#20B5A7] text-white flex items-center justify-center shrink-0 shadow-sm">
              <Gamepad2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display font-extrabold text-base sm:text-xl text-white truncate">
                {title}
              </h1>
              <div className="text-xs text-[#9CD7D0] truncate">
                Автор: {project.studentDisplayName} · {project.badgeId}
              </div>
            </div>
          </div>

          <button
            type="button"
            data-testid="standalone-exit-play-btn"
            onClick={() => {
              soundFx.playClick();
              onExit();
            }}
            className="min-h-[44px] px-4 sm:px-5 py-2 rounded-xl bg-white text-[#1B333B] hover:bg-[#EAF8F6] font-display font-extrabold text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer shadow-sm shrink-0"
          >
            <ArrowLeft className="w-4 h-4 text-[#168E86]" />
            <span>{exitLabel}</span>
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-3 sm:p-6">
        <div className="w-full max-w-[1100px] bg-[#162C33] rounded-3xl border border-white/15 p-3 sm:p-5 shadow-2xl">
          <PlayPreviewStage
            project={project}
            activeLevelIndex={0}
            previewTarget="menu"
            allowDebugToggles={false}
            defaultShowSafeZones={false}
          />
        </div>
      </main>
    </div>
  );
}
