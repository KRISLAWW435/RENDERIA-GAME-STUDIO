import { useEffect } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { Project } from '../../types/project';
import { soundFx } from '../../utils/soundFx';
import { PlayPreviewStage } from '../game-builder/PlayPreviewStage';

interface StandaloneGamePlayerProps {
  project: Project;
  onExit: () => void;
  exitLabel?: string;
}

/**
 * Clean full-viewport standalone Play Mode without headers, frames, editor panels, or control hints.
 * Never mutates the passed Project record.
 */
export function StandaloneGamePlayer({
  project,
  onExit,
  exitLabel = 'Выйти из игры',
}: StandaloneGamePlayerProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.fullscreenElement) {
        onExit();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onExit]);

  const handleExitClick = () => {
    soundFx.playClick();
    if (typeof document !== 'undefined' && document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => {});
    }
    onExit();
  };

  return (
    <div
      data-testid="standalone-game-player"
      className="fixed inset-0 z-50 w-screen h-[100dvh] bg-[#091318] text-white overflow-hidden flex items-center justify-center"
    >
      <PlayPreviewStage
        project={project}
        activeLevelIndex={0}
        previewTarget="menu"
        standaloneFullscreen
        allowDebugToggles={false}
        defaultShowSafeZones={false}
      />

      <button
        type="button"
        data-testid="standalone-exit-play-btn"
        onClick={handleExitClick}
        className="fixed bottom-3 right-3 z-30 min-h-[38px] px-3.5 py-1.5 rounded-xl bg-slate-950/70 hover:bg-slate-900/95 border border-white/25 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer backdrop-blur-xs shadow-lg"
      >
        <ArrowLeft className="w-3.5 h-3.5 text-[#7AE4D9]" />
        <span>{exitLabel}</span>
      </button>
    </div>
  );
}
