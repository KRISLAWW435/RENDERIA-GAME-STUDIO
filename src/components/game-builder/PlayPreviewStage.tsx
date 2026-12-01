import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Eye, Pause, Play, RotateCcw } from 'lucide-react';
import {
  resolvePresetAssetDataUrl,
  resolvePresetAssetDataUrlAsync,
} from '../../assets/starterLibrary';
import {
  createRunnerEngineInstance,
  type RunnerEngineInstance,
  type RunnerEngineSnapshot,
} from '../../engine/gameRuntime';
import { getAllProjectBlobs } from '../../storage/indexeddb';
import type { Project } from '../../types/project';

interface PlayPreviewStageProps {
  project: Project;
  activeLevelIndex: number;
  previewTarget: 'menu' | 'level';
  allowDebugToggles?: boolean;
  defaultShowSafeZones?: boolean;
  onModeChange?: (isPlaying: boolean) => void;
  onPlayTested?: () => void;
}

export function PlayPreviewStage({
  project,
  activeLevelIndex,
  previewTarget,
  allowDebugToggles = true,
  defaultShowSafeZones = true,
  onModeChange,
  onPlayTested,
}: PlayPreviewStageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<RunnerEngineInstance | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [showSafeZones, setShowSafeZones] = useState(defaultShowSafeZones);
  const [showHitboxes, setShowHitboxes] = useState(false);
  const [blobUrls, setBlobUrls] = useState<Record<string, string>>({});
  const [blobsLoaded, setBlobsLoaded] = useState(false);
  const [presetUrls, setPresetUrls] = useState<Record<string, string>>({});
  const [snap, setSnap] = useState<RunnerEngineSnapshot>({
    mode: 'menu',
    levelIndex: 0,
    totalLevels: project.runnerGame.levels.length,
    levelName: project.runnerGame.levels[0]?.name || 'Уровень 1',
    score: 0,
    lives: project.runnerGame.lives,
    maxLives: project.runnerGame.lives,
    progress: 0,
    collectedCount: 0,
    bonusPoints: 0,
    earnedStar: false,
    timeRemaining: null,
    timeElapsed: 0,
    timeUp: false,
  });

  useEffect(() => {
    setShowSafeZones(defaultShowSafeZones);
    if (!allowDebugToggles) {
      setShowHitboxes(false);
    }
  }, [defaultShowSafeZones, allowDebugToggles]);

  // Load Blob object URLs from IndexedDB when assets change
  useEffect(() => {
    let active = true;
    const created: string[] = [];
    setBlobsLoaded(false);
    getAllProjectBlobs(project.projectId)
      .then((records) => {
        if (!active) return;
        const map: Record<string, string> = {};
        for (const r of records) {
          const url = URL.createObjectURL(r.blob);
          created.push(url);
          map[`blob:${r.assetId}`] = url;
        }
        setBlobUrls(map);
        setBlobsLoaded(true);
      })
      .catch(() => {
        if (active) setBlobsLoaded(true);
      });

    return () => {
      active = false;
      created.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [project.projectId, project.assets.length]);

  // Resolve high-resolution raster preset URLs asynchronously
  useEffect(() => {
    let active = true;
    const cfg = project.runnerGame;
    const presetRefs = Array.from(
      new Set(
        [
          cfg.startScreen.backgroundRef,
          ...Object.values(cfg.character.poses),
          ...cfg.levels.flatMap((l) => [
            l.backgroundRef,
            ...l.obstacleRefs,
            ...l.collectibleRefs,
            ...(l.enemyRefs || []),
          ]),
        ].filter((r): r is string => Boolean(r && r.startsWith('preset:'))),
      ),
    );
    if (presetRefs.length === 0) return;

    Promise.all(
      presetRefs.map(async (ref) => {
        const url = await resolvePresetAssetDataUrlAsync(ref);
        return [ref, url] as const;
      }),
    )
      .then((pairs) => {
        if (!active) return;
        setPresetUrls((prev) => {
          const next = { ...prev };
          for (const [k, v] of pairs) {
            if (v) next[k] = v;
          }
          return next;
        });
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [project.runnerGame]);

  const assetUrlMap = useMemo(() => {
    const map: Record<string, string> = { ...blobUrls };
    const cfg = project.runnerGame;
    const refs = [
      cfg.startScreen.backgroundRef,
      ...Object.values(cfg.character.poses),
      ...cfg.levels.flatMap((l) => [
        l.backgroundRef,
        ...l.obstacleRefs,
        ...l.collectibleRefs,
        ...(l.enemyRefs || []),
      ]),
    ];
    for (const ref of refs) {
      if (ref && ref.startsWith('preset:')) {
        map[ref] = presetUrls[ref] || resolvePresetAssetDataUrl(ref);
      }
    }
    return map;
  }, [blobUrls, presetUrls, project.runnerGame]);

  // Verify explicitly that uploaded user assets exist (never silently mask broken blob refs)
  const missingUserAssets = useMemo(() => {
    if (!blobsLoaded) return [];
    const missing: string[] = [];
    const bgRef = project.runnerGame.startScreen.backgroundRef;
    const heroRef = project.runnerGame.character.poses.idle;
    if (bgRef?.startsWith('blob:') && !blobUrls[bgRef]) {
      missing.push('файл фона стартового экрана');
    }
    if (heroRef?.startsWith('blob:') && !blobUrls[heroRef]) {
      missing.push('файл спрайта героя');
    }
    return missing;
  }, [blobsLoaded, blobUrls, project.runnerGame.startScreen.backgroundRef, project.runnerGame.character.poses.idle]);

  // Mount Canvas 2D engine once per project
  useEffect(() => {
    if (!canvasRef.current) return;
    const engine = createRunnerEngineInstance({
      canvas: canvasRef.current,
      config: project.runnerGame,
      assetUrls: assetUrlMap,
      customAudioData: blobUrls,
      initialState: 'menu',
      initialLevelIndex: activeLevelIndex,
      showHitboxes,
      onStateChange: (nextSnap) => {
        setSnap(nextSnap);
        const playing = nextSnap.mode === 'playing';
        setIsPlaying(playing);
        onModeChange?.(playing);
      },
    });
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.projectId]);

  // Sync live config changes without restarting loop
  useEffect(() => {
    engineRef.current?.updateConfig(project.runnerGame, assetUrlMap, blobUrls);
  }, [project.runnerGame, assetUrlMap, blobUrls]);

  useEffect(() => {
    if (snap.mode === 'menu') {
      engineRef.current?.selectLevelPreview(activeLevelIndex);
    }
  }, [activeLevelIndex, snap.mode]);

  useEffect(() => {
    engineRef.current?.setShowHitboxes(showHitboxes);
  }, [showHitboxes]);

  const cfg = project.runnerGame;
  const sc = cfg.startScreen;
  const btnBg = sc.buttonColor || '#F3C54A';
  const btnFg = sc.buttonTextColor || '#263D45';
  const btnSkinClass =
    sc.buttonSkin === 'pill'
      ? 'rounded-full'
      : sc.buttonSkin === 'chunky'
        ? 'rounded-2xl border-2 border-black/15'
        : sc.buttonSkin === 'square'
          ? 'rounded-md'
          : 'rounded-xl';

  return (
    <div className="space-y-3">
      {missingUserAssets.length > 0 && (
        <div className="p-3 rounded-2xl bg-[#FFF3EF] border border-[#F28C69] text-xs text-[#8E351B] flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 text-[#C64528]" />
          <span>
            Не найден {missingUserAssets.join(' и ')} в хранилище проекта. Пожалуйста, выбери или загрузи изображение заново.
          </span>
        </div>
      )}

      {/* Stage Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onPlayTested?.();
              engineRef.current?.startGame(previewTarget === 'level' ? activeLevelIndex : 0);
            }}
            className="btn-game btn-game-primary min-h-[42px] px-4 py-2 text-sm"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>{isPlaying ? 'Перезапустить' : 'Запустить игру (Play)'}</span>
          </button>

          {(snap.mode === 'playing' || snap.mode === 'paused') && (
            <button
              type="button"
              onClick={() => engineRef.current?.togglePause()}
              className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-white hover:bg-[#F4F8F7] text-[#263D45] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Pause className="w-4 h-4" />
              <span>{snap.mode === 'paused' ? 'Продолжить' : 'Пауза'}</span>
            </button>
          )}

          {snap.mode !== 'menu' && (
            <button
              type="button"
              onClick={() => {
                engineRef.current?.destroy();
                if (canvasRef.current) {
                  engineRef.current = createRunnerEngineInstance({
                    canvas: canvasRef.current,
                    config: project.runnerGame,
                    assetUrls: assetUrlMap,
                    customAudioData: blobUrls,
                    initialState: 'menu',
                    initialLevelIndex: activeLevelIndex,
                    showHitboxes,
                    onStateChange: (nextSnap) => {
                      setSnap(nextSnap);
                      const playing = nextSnap.mode === 'playing';
                      setIsPlaying(playing);
                      onModeChange?.(playing);
                    },
                  });
                }
              }}
              className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-white hover:bg-[#F4F8F7] text-[#667D82] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>В меню</span>
            </button>
          )}
        </div>

        {allowDebugToggles && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowSafeZones((v) => !v)}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                showSafeZones
                  ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#168E86]'
                  : 'bg-white border-[#DFE9E7] text-[#667D82]'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Safe Zones</span>
            </button>

            <button
              type="button"
              onClick={() => setShowHitboxes((v) => !v)}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                showHitboxes
                  ? 'bg-[#FFF3EF] border-[#F28C69] text-[#B54325]'
                  : 'bg-white border-[#DFE9E7] text-[#667D82]'
              }`}
            >
              Хитбоксы
            </button>
          </div>
        )}
      </div>

      {/* 16:9 Canvas Stage */}
      <div className="relative aspect-video w-full rounded-2xl overflow-hidden border-2 border-[#DFE9E7] bg-[#1D2D34] shadow-md">
        <canvas ref={canvasRef} width={960} height={540} className="w-full h-full block" />

        {/* Safe zone guidelines in menu edit mode */}
        {snap.mode === 'menu' && showSafeZones && (
          <div className="pointer-events-none absolute inset-6 border-2 border-dashed border-white/45 rounded-xl" />
        )}

        {/* Start Screen HTML Button (matches buttonSkin, outline, colors & scale 1:1 with htmlExport.ts) */}
        {snap.mode === 'menu' && (
          <div
            className={`absolute z-10 ${
              sc.layoutPreset === 'hero-center'
                ? 'left-1/2 -translate-x-1/2 bottom-8'
                : sc.layoutPreset === 'hero-bottom'
                  ? 'right-10 bottom-9'
                  : sc.layoutPreset === 'hero-left'
                    ? 'right-12 bottom-10'
                    : 'left-12 bottom-10'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                onPlayTested?.();
                engineRef.current?.startGame(0);
              }}
              style={{
                transform: `scale(${sc.buttonScale})`,
                backgroundColor: btnBg,
                color: btnFg,
                boxShadow: '0 5px 0 rgba(25, 42, 48, 0.34)',
              }}
              className={`px-7 py-3 font-display font-extrabold text-base cursor-pointer transition-transform hover:brightness-105 ${btnSkinClass} ${
                sc.buttonOutline ? 'ring-2 ring-white/85' : ''
              }`}
            >
              {sc.buttonText || 'Начать игру'}
            </button>
          </div>
        )}

        {/* State Overlays */}
        {(snap.mode === 'paused' ||
          snap.mode === 'levelComplete' ||
          snap.mode === 'gameOver' ||
          snap.mode === 'victory') && (
          <div className="absolute inset-0 z-20 bg-[#1B2C33]/78 flex flex-col items-center justify-center p-6 text-center text-white gap-3">
            <h3 className="font-display font-extrabold text-2xl sm:text-3xl">
              {snap.mode === 'paused'
                ? 'Пауза'
                : snap.mode === 'levelComplete'
                  ? 'Уровень пройден!'
                  : snap.mode === 'gameOver'
                    ? snap.timeUp
                      ? 'Время вышло!'
                      : 'Попробуй ещё раз!'
                    : 'Победа! Все уровни пройдены!'}
            </h3>
            {snap.mode === 'paused' ? (
              <div className="space-y-1">
                <p className="text-sm text-[#E4F4F2]">
                  {snap.levelName} · Игровые очки: {snap.score}
                </p>
                {snap.primaryGoalLabel && (
                  <p className="text-xs text-[#C7F2EC]">Цель: {snap.primaryGoalLabel}</p>
                )}
              </div>
            ) : (
              <div className="bg-white/10 border border-white/20 rounded-2xl px-5 py-3 text-sm text-[#E4F4F2] space-y-1.5 max-w-md">
                {snap.levelCompleteReason && (
                  <div className="font-bold text-[#F3C54A]">{snap.levelCompleteReason}</div>
                )}
                <div>
                  Игровые очки: <strong>{snap.score}</strong> · Предметов собрано:{' '}
                  <strong>{snap.collectedCount}</strong>
                </div>
                {(snap.mode === 'levelComplete' || snap.mode === 'victory') && (
                  <div className="text-xs text-[#C7F2EC]">
                    Бонус уровня: +{snap.bonusPoints} игр. очков
                    {snap.earnedStar ? ' · ★ Бонусная звезда выполнена!' : ''}
                    {snap.timeElapsed > 0 ? ` · Время: ${snap.timeElapsed}с` : ''}
                  </div>
                )}
                {snap.bonusGoalsResults && snap.bonusGoalsResults.length > 0 && (
                  <div className="pt-1.5 border-t border-white/15 space-y-1 text-left text-xs">
                    {snap.bonusGoalsResults.map((bg, i) => (
                      <div
                        key={i}
                        className={`flex items-center justify-between gap-2 ${
                          bg.achieved ? 'text-[#A6F4C5] font-semibold' : 'text-white/70'
                        }`}
                      >
                        <span>
                          {bg.isNote ? '•' : bg.achieved ? '✓' : '○'} {bg.label}
                        </span>
                        {bg.achieved && bg.rewardPoints > 0 && (
                          <span>+{bg.rewardPoints} очк.</span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                if (snap.mode === 'paused') engineRef.current?.togglePause();
                else if (snap.mode === 'levelComplete') engineRef.current?.nextLevel();
                else engineRef.current?.startGame(0);
              }}
              className="min-h-[46px] px-7 py-2.5 rounded-full bg-[#F3C54A] hover:bg-[#F7D166] text-[#263D45] font-display font-extrabold text-sm shadow-lg cursor-pointer"
            >
              {snap.mode === 'paused'
                ? 'Продолжить'
                : snap.mode === 'levelComplete'
                  ? 'Следующий уровень →'
                  : 'Сыграть снова'}
            </button>
          </div>
        )}
      </div>

      {/* Touch & Keyboard Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-[#667D82]">
          Управление: <strong>Пробел</strong> или <strong>Стрелка вверх</strong> — прыжок ·{' '}
          <strong>Esc</strong> — пауза
        </div>
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            engineRef.current?.jump();
          }}
          disabled={!isPlaying}
          className="min-h-[48px] px-8 py-2.5 rounded-2xl bg-[#20B5A7] hover:bg-[#168E86] disabled:opacity-45 text-white font-display font-extrabold text-sm touch-none select-none cursor-pointer shadow-sm"
        >
          ПРЫЖОК (Touch / Click)
        </button>
      </div>
    </div>
  );
}
