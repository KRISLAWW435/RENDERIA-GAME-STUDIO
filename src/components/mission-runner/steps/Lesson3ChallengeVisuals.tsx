import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, MousePointer2, Pause, Play, RotateCcw } from 'lucide-react';
import {
  resolvePresetAssetDataUrl,
  resolvePresetAssetDataUrlAsync,
} from '../../../assets/starterLibrary';
import { soundFx } from '../../../utils/soundFx';
import { AssetBlobImage, SpriteImage } from '../../common/SpriteImage';

export function ChallengeRefMedia({
  projectId,
  assetRef,
  fallbackSpriteKey,
  alt,
  className = '',
}: {
  projectId: string;
  assetRef?: string;
  fallbackSpriteKey: string;
  alt: string;
  className?: string;
}) {
  const [presetUrl, setPresetUrl] = useState<string>(() =>
    assetRef?.startsWith('preset:') ? resolvePresetAssetDataUrl(assetRef) : '',
  );

  useEffect(() => {
    let active = true;
    if (!assetRef || !assetRef.startsWith('preset:')) {
      setPresetUrl('');
      return;
    }
    void resolvePresetAssetDataUrlAsync(assetRef)
      .then((url) => {
        if (active && url) setPresetUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [assetRef]);

  if (assetRef?.startsWith('blob:')) {
    return (
      <AssetBlobImage
        projectId={projectId}
        assetId={assetRef.slice(5)}
        alt={alt}
        className={className}
      />
    );
  }

  if (assetRef?.startsWith('preset:') && presetUrl) {
    return (
      <img
        src={presetUrl}
        alt={alt}
        referrerPolicy="no-referrer"
        className={className}
      />
    );
  }

  return <SpriteImage spriteKey={fallbackSpriteKey} alt={alt} className={className} />;
}

// =============================================================================
// 1. Испытание 1 — Анимация сборки стартового меню и запуска игры (3–5 сек)
// =============================================================================

interface Challenge1StartMenuDemoProps {
  projectId: string;
  bgRef?: string;
  levelBgRef?: string;
  heroRef?: string;
  platformRef?: string;
  portalRef?: string;
  gameTitle: string;
  justCompletedKey: number;
}

const C1_DURATION_MS = 4000;

export function Challenge1StartMenuDemo({
  projectId,
  bgRef,
  levelBgRef,
  heroRef,
  platformRef,
  portalRef,
  gameTitle,
  justCompletedKey,
}: Challenge1StartMenuDemoProps) {
  const [elapsedMs, setElapsedMs] = useState<number>(C1_DURATION_MS);
  const [playing, setPlaying] = useState<boolean>(false);
  const rafRef = useRef<number | null>(null);
  const startTsRef = useRef<number>(0);

  const startFromBeginning = () => {
    setElapsedMs(0);
    setPlaying(true);
    startTsRef.current = performance.now();
  };

  useEffect(() => {
    if (justCompletedKey > 0) {
      startFromBeginning();
    }
  }, [justCompletedKey]);

  useEffect(() => {
    if (!playing) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return;
    }

    startTsRef.current = performance.now() - elapsedMs;
    const tick = (now: number) => {
      const next = Math.min(C1_DURATION_MS, now - startTsRef.current);
      setElapsedMs(next);
      if (next >= C1_DURATION_MS) {
        setPlaying(false);
        rafRef.current = null;
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);

  const phase =
    elapsedMs < 650
      ? 1
      : elapsedMs < 1300
        ? 2
        : elapsedMs < 1950
          ? 3
          : elapsedMs < 2550
            ? 4
            : elapsedMs < 3250
              ? 5
              : 6;

  const phaseLabels: Record<number, string> = {
    1: '1. Появляется фон мира',
    2: '2. Появляется название игры',
    3: '3. Появляется главный герой',
    4: '4. Появляется кнопка PLAY',
    5: '5. Игрок нажимает кнопку PLAY',
    6: '6. Открывается первый уровень игры',
  };

  const showBg = elapsedMs >= 80;
  const showTitle = elapsedMs >= 650;
  const showHero = elapsedMs >= 1300;
  const showPlayBtn = elapsedMs >= 1950;
  const showCursor = elapsedMs >= 2450 && elapsedMs < 3300;
  const isClickingPlay = elapsedMs >= 2850 && elapsedMs < 3250;
  const showGameScreen = elapsedMs >= 3250;

  return (
    <div
      data-testid="c1-start-demo"
      className="rounded-2xl border border-[#CBD8D7] bg-[#F8FBFA] p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <div className="text-sm font-extrabold text-[#263746]">
            Как меню запускает твою игру
          </div>
          <div className="text-sm font-semibold text-[#147D76]" data-testid="c1-demo-phase-label">
            {phaseLabels[phase]}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="c1-demo-toggle-btn"
            onClick={() => {
              soundFx.playClick();
              if (playing) {
                setPlaying(false);
              } else if (elapsedMs >= C1_DURATION_MS) {
                startFromBeginning();
              } else {
                setPlaying(true);
              }
            }}
            className="min-h-[36px] px-3 py-1.5 rounded-xl border border-[#CBD8D7] bg-white hover:border-[#20B5A7] text-sm font-bold text-[#263746] inline-flex items-center gap-1.5 cursor-pointer"
          >
            {playing ? (
              <>
                <Pause className="w-4 h-4 text-[#147D76]" />
                <span>Остановить</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4 text-[#147D76]" />
                <span>Смотреть</span>
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="c1-demo-replay-btn"
            onClick={() => {
              soundFx.playClick();
              startFromBeginning();
            }}
            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/50 hover:bg-[#D5F2EE] text-sm font-extrabold text-[#116E67] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Повторить</span>
          </button>
        </div>
      </div>

      {/* Stage Viewport */}
      <div className="relative h-52 sm:h-56 w-full rounded-xl overflow-hidden border border-[#CBD8D7] bg-[#16272D]">
        {/* Start Screen Layer */}
        <div
          className={`absolute inset-0 transition-opacity duration-500 ${
            showGameScreen ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
          {/* 1. Background */}
          <div
            className={`absolute inset-0 transition-opacity duration-500 ${
              showBg ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <ChallengeRefMedia
              projectId={projectId}
              assetRef={bgRef || levelBgRef}
              fallbackSpriteKey="world-forest"
              alt="Фон стартового экрана"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0D1E22]/75 via-[#0D1E22]/25 to-[#0D1E22]/30" />
          </div>

          <div className="relative z-10 h-full px-5 sm:px-7 py-4 flex items-center justify-between gap-4">
            <div className="space-y-3 max-w-[62%]">
              {/* 2. Title */}
              <div
                className={`transition-all duration-500 ${
                  showTitle ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'
                }`}
              >
                <div className="font-display font-extrabold text-xl sm:text-2xl text-white drop-shadow-md leading-tight">
                  {gameTitle}
                </div>
              </div>

              {/* 4. PLAY Button + 5. Cursor Activation */}
              <div
                className={`relative inline-flex items-center transition-all duration-400 ${
                  showPlayBtn ? 'opacity-100 scale-100' : 'opacity-0 scale-90'
                }`}
              >
                <span
                  className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#F3C54A] border-2 border-[#D99B16] font-display font-extrabold text-base text-[#263746] shadow-md transition-transform duration-200 ${
                    isClickingPlay ? 'scale-95 bg-[#FFD562]' : 'scale-100'
                  }`}
                >
                  <Play className="w-4 h-4 fill-[#263746]" />
                  <span>PLAY</span>
                </span>

                {showCursor && (
                  <div
                    className={`absolute transition-all duration-400 pointer-events-none ${
                      isClickingPlay
                        ? 'left-11 top-5 scale-90'
                        : 'left-20 top-9 scale-100'
                    }`}
                  >
                    <MousePointer2 className="w-6 h-6 text-white fill-[#263746] drop-shadow-md" />
                  </div>
                )}
              </div>
            </div>

            {/* 3. Hero */}
            <div
              className={`transition-all duration-500 shrink-0 ${
                showHero ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
              }`}
            >
              <ChallengeRefMedia
                projectId={projectId}
                assetRef={heroRef}
                fallbackSpriteKey="backup-hero"
                alt="Герой на стартовом экране"
                className="w-24 h-24 sm:w-28 sm:h-28 object-contain drop-shadow-lg"
              />
            </div>
          </div>
        </div>

        {/* 6. Transition to Game Level */}
        <div
          className={`absolute inset-0 transition-opacity duration-500 ${
            showGameScreen ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          <ChallengeRefMedia
            projectId={projectId}
            assetRef={levelBgRef || bgRef}
            fallbackSpriteKey="world-forest"
            alt="Игровой уровень"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-black/20" />
          <div className="absolute top-3 left-3 px-3 py-1 rounded-lg bg-[#EAF8F6]/95 border border-[#20B5A7] text-sm font-extrabold text-[#116E67] flex items-center gap-1.5 shadow-xs">
            <CheckCircle2 className="w-4 h-4 text-[#147D76]" />
            <span>Игра запущена: Уровень 1</span>
          </div>
          <div className="absolute inset-x-0 bottom-0 h-10 flex overflow-hidden">
            {Array.from({ length: 12 }).map((_, idx) => (
              <div key={idx} className="flex-1 h-full overflow-hidden">
                <ChallengeRefMedia
                  projectId={projectId}
                  assetRef={platformRef}
                  fallbackSpriteKey="tile-grass"
                  alt=""
                  className="w-full h-full object-cover"
                />
              </div>
            ))}
          </div>
          <div className="absolute left-10 bottom-9">
            <ChallengeRefMedia
              projectId={projectId}
              assetRef={heroRef}
              fallbackSpriteKey="backup-hero"
              alt="Герой на уровне"
              className="w-16 h-16 object-contain drop-shadow"
            />
          </div>
          <div className="absolute right-8 bottom-9">
            <ChallengeRefMedia
              projectId={projectId}
              assetRef={portalRef}
              fallbackSpriteKey="portal-forest"
              alt="Портал"
              className="w-16 h-20 object-contain drop-shadow"
            />
          </div>
        </div>
      </div>

      {/* Subtle Progress Bar */}
      <div className="w-full h-1.5 rounded-full bg-[#E4ECEB] overflow-hidden">
        <div
          className="h-full bg-[#20B5A7] transition-[width] duration-75"
          style={{ width: `${Math.round((elapsedMs / C1_DURATION_MS) * 100)}%` }}
        />
      </div>
    </div>
  );
}

// =============================================================================
// 2. Испытание 2 — Сравнение: Режим 1 (Один кадр) vs Режим 2 (Несколько кадров)
// =============================================================================

interface Challenge2SpriteModeDemoProps {
  projectId: string;
  heroIdleRef?: string;
  heroRunFrames: string[];
  heroRunFallbackRef?: string;
  justCompletedKey: number;
}

const C2_LOOP_MS = 3400;

export function Challenge2SpriteModeDemo({
  projectId,
  heroIdleRef,
  heroRunFrames,
  heroRunFallbackRef,
  justCompletedKey,
}: Challenge2SpriteModeDemoProps) {
  const [mode, setMode] = useState<'single' | 'multi'>('single');
  const [playing, setPlaying] = useState<boolean>(true);
  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const rafRef = useRef<number | null>(null);
  const startTsRef = useRef<number>(0);

  const runSequence = useMemo(() => {
    const validRun = heroRunFrames.filter(Boolean);
    if (validRun.length >= 2) {
      return { frames: validRun.slice(0, 6), hasRealMulti: true };
    }
    if (heroRunFallbackRef && heroIdleRef && heroRunFallbackRef !== heroIdleRef) {
      return { frames: [heroIdleRef, heroRunFallbackRef], hasRealMulti: true };
    }
    const singleRef = heroRunFallbackRef || heroIdleRef;
    return {
      frames: [singleRef, singleRef, singleRef, singleRef],
      hasRealMulti: false,
    };
  }, [heroIdleRef, heroRunFrames, heroRunFallbackRef]);

  useEffect(() => {
    if (justCompletedKey > 0) {
      setElapsedMs(0);
      setPlaying(true);
    }
  }, [justCompletedKey]);

  useEffect(() => {
    if (!playing) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return;
    }

    startTsRef.current = performance.now() - elapsedMs;
    const tick = (now: number) => {
      const next = (now - startTsRef.current) % C2_LOOP_MS;
      setElapsedMs(next);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);

  const progress = elapsedMs / C2_LOOP_MS; // 0..1
  const xPercent = 8 + progress * 74; // 8% -> 82%
  const frameIndex = Math.floor(elapsedMs / 160) % runSequence.frames.length;
  const activeFrameRef =
    mode === 'single' ? heroIdleRef : runSequence.frames[frameIndex];

  // Subtle stride tilt when only 1 frame exists in sample project so difference is clear
  const multiMotionClass =
    mode === 'multi' && !runSequence.hasRealMulti
      ? frameIndex % 4 === 1
        ? '-translate-y-1 rotate-3'
        : frameIndex % 4 === 2
          ? '-translate-y-1.5 scale-[1.03]'
          : frameIndex % 4 === 3
            ? 'rotate-1'
            : ''
      : '';

  return (
    <div
      data-testid="c2-sprite-comparison-demo"
      className="rounded-2xl border border-[#CBD8D7] bg-[#F8FBFA] p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <div className="text-sm font-extrabold text-[#263746]">
            Сравни: один кадр или несколько кадров
          </div>
          <p className="text-sm text-[#52616B]">
            {mode === 'single'
              ? 'Режим 1: герой двигается по уровню, но изображение не меняется.'
              : 'Режим 2: тот же герой двигается, а кадры бега сменяются друг за другом.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="c2-sim-toggle-btn"
            onClick={() => {
              soundFx.playClick();
              setPlaying((p) => !p);
            }}
            className="min-h-[36px] px-3 py-1.5 rounded-xl border border-[#CBD8D7] bg-white hover:border-[#20B5A7] text-sm font-bold text-[#263746] inline-flex items-center gap-1.5 cursor-pointer"
          >
            {playing ? (
              <>
                <Pause className="w-4 h-4 text-[#147D76]" />
                <span>Остановить</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4 text-[#147D76]" />
                <span>Запустить</span>
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="c2-sim-replay-btn"
            onClick={() => {
              soundFx.playClick();
              setElapsedMs(0);
              setPlaying(true);
            }}
            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/50 hover:bg-[#D5F2EE] text-sm font-extrabold text-[#116E67] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Повторить</span>
          </button>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          data-testid="c2-sim-mode-single"
          onClick={() => {
            soundFx.playClick();
            setMode('single');
          }}
          className={`min-h-[38px] px-3.5 py-1.5 rounded-xl border-2 text-sm font-extrabold cursor-pointer transition-colors ${
            mode === 'single'
              ? 'bg-[#FFF8EB] border-[#D98B14] text-[#6E5109]'
              : 'bg-white border-[#CBD8D7] text-[#263746] hover:border-[#D98B14]'
          }`}
        >
          Режим 1. Один кадр
        </button>

        <button
          type="button"
          data-testid="c2-sim-mode-multi"
          onClick={() => {
            soundFx.playClick();
            setMode('multi');
          }}
          className={`min-h-[38px] px-3.5 py-1.5 rounded-xl border-2 text-sm font-extrabold cursor-pointer transition-colors ${
            mode === 'multi'
              ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
              : 'bg-white border-[#CBD8D7] text-[#263746] hover:border-[#20B5A7]'
          }`}
        >
          Режим 2. Несколько кадров
        </button>
      </div>

      {/* Motion Track */}
      <div className="relative h-36 w-full rounded-xl overflow-hidden border border-[#CBD8D7] bg-gradient-to-b from-[#E8F5FA] to-[#F4FBF9]">
        <div className="absolute top-2.5 left-3 px-2.5 py-0.5 rounded-lg bg-white/95 border border-[#CBD8D7] text-xs font-extrabold text-[#263746]">
          {mode === 'single'
            ? 'Поза: один статичный кадр'
            : `Кадр бега #${frameIndex + 1} из ${runSequence.frames.length}`}
        </div>

        <div
          className="absolute bottom-7 transition-none"
          style={{ left: `${xPercent}%` }}
        >
          <div className={`transition-transform duration-75 ${multiMotionClass}`}>
            <ChallengeRefMedia
              projectId={projectId}
              assetRef={activeFrameRef}
              fallbackSpriteKey="backup-hero"
              alt="Сравнение анимации героя"
              className="w-16 h-16 object-contain"
            />
          </div>
        </div>

        {/* Ground Track */}
        <div className="absolute inset-x-0 bottom-0 h-7 bg-[#6EA853] border-t-2 border-[#4B7E35]" />
      </div>
    </div>
  );
}

// =============================================================================
// 3. Испытание 3 — Анимация проблемного и исправленного маршрута
// =============================================================================

interface Challenge3RouteSimulationProps {
  projectId: string;
  heroRef?: string;
  hazardRef?: string;
  portalRef?: string;
  solved: boolean;
  selectedAnswers: string[];
  justSolvedKey: number;
}

const C3_DURATION_MS = 4600;

export function Challenge3RouteSimulation({
  projectId,
  heroRef,
  hazardRef,
  portalRef,
  solved,
  selectedAnswers,
  justSolvedKey,
}: Challenge3RouteSimulationProps) {
  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const [playing, setPlaying] = useState<boolean>(true);
  const rafRef = useRef<number | null>(null);
  const startTsRef = useRef<number>(0);

  const hasBridge = solved && selectedAnswers.includes('add_platform');
  const hasShortenedGap = solved && !hasBridge && selectedAnswers.includes('shorten_gap');

  useEffect(() => {
    setElapsedMs(0);
    setPlaying(true);
  }, [solved, justSolvedKey]);

  useEffect(() => {
    if (!playing) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return;
    }

    startTsRef.current = performance.now() - elapsedMs;
    const tick = (now: number) => {
      const raw = now - startTsRef.current;
      if (solved) {
        // Play fixed route smoothly once and settle on the victory state until user replays
        if (raw >= C3_DURATION_MS) {
          setElapsedMs(C3_DURATION_MS);
          setPlaying(false);
          rafRef.current = null;
          return;
        }
        setElapsedMs(raw);
      } else {
        // Before solving: smooth calm loop of broken route with brief pause at start
        setElapsedMs(raw % C3_DURATION_MS);
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, solved]);

  const t = Math.max(0, Math.min(1, elapsedMs / C3_DURATION_MS));

  // Compute hero x% and bottomOffset(px) on scene (platforms top = bottom 40px)
  let heroX = 8;
  let heroBottom = 40;
  let statusText = '1. Герой стоит на старте';
  let dangerFlash = false;
  let victoryReached = false;

  if (!solved) {
    // Broken route: stand -> run to edge -> jump -> fall short into chasm (and highlight spike danger on landing platform)
    if (t < 0.14) {
      heroX = 8;
      heroBottom = 40;
      statusText = '1. Герой стоит на стартовой платформе';
    } else if (t < 0.36) {
      const p = (t - 0.14) / 0.22;
      heroX = 8 + p * 17; // 8 -> 25
      heroBottom = 40;
      statusText = '2. Герой разгоняется и подходит к пропасти';
    } else if (t < 0.62) {
      const p = (t - 0.36) / 0.26;
      heroX = 25 + p * 18; // 25 -> 43
      heroBottom = 40 + Math.sin(p * Math.PI) * 58;
      statusText = '3. Прыжок через широкую пропасть...';
    } else {
      const p = Math.min(1, (t - 0.62) / 0.24);
      heroX = 43 + p * 4;
      heroBottom = 40 - p * 54; // drops below screen edge smoothly
      dangerFlash = true;
      statusText = '4. Герой не долетает до платформы, а впереди ещё и шип!';
    }
  } else if (hasBridge) {
    // Fixed with middle platform + removed spike: stand -> run -> hop onto bridge -> hop onto finish -> walk to portal
    if (t < 0.1) {
      heroX = 8;
      heroBottom = 40;
      statusText = '1. Добавлена платформа и убран шип!';
    } else if (t < 0.28) {
      const p = (t - 0.1) / 0.18;
      heroX = 8 + p * 16; // 8 -> 24
      heroBottom = 40;
      statusText = '2. Герой начинает движение';
    } else if (t < 0.5) {
      const p = (t - 0.28) / 0.22;
      heroX = 24 + p * 22; // 24 -> 46 (middle bridge)
      heroBottom = 40 + Math.sin(p * Math.PI) * 48;
      statusText = '3. Перепрыгивает на промежуточную платформу';
    } else if (t < 0.74) {
      const p = (t - 0.5) / 0.24;
      heroX = 46 + p * 22; // 46 -> 68 (finish platform)
      heroBottom = 40 + Math.sin(p * Math.PI) * 48;
      statusText = '4. Безопасно приземляется на финишную платформу';
    } else {
      const p = Math.min(1, (t - 0.74) / 0.18);
      heroX = 68 + p * 15; // 68 -> 83 (portal)
      heroBottom = 40;
      victoryReached = t >= 0.9;
      statusText = victoryReached
        ? '5. Герой добрался до финиша!'
        : '5. Идёт к порталу';
    }
  } else {
    // Fixed with shortened gap (hasShortenedGap) + removed spike
    if (t < 0.1) {
      heroX = 8;
      heroBottom = 40;
      statusText = '1. Платформы сближены и шип убран!';
    } else if (t < 0.34) {
      const p = (t - 0.1) / 0.24;
      heroX = 8 + p * 21; // 8 -> 29
      heroBottom = 40;
      statusText = '2. Герой разгоняется к краю';
    } else if (t < 0.68) {
      const p = (t - 0.34) / 0.34;
      heroX = 29 + p * 28; // 29 -> 57 (closer finish platform)
      heroBottom = 40 + Math.sin(p * Math.PI) * 56;
      statusText = '3. Уверенный прыжок через пропасть!';
    } else {
      const p = Math.min(1, (t - 0.68) / 0.22);
      heroX = 57 + p * 23; // 57 -> 80 (portal)
      heroBottom = 40;
      victoryReached = t >= 0.88;
      statusText = victoryReached
        ? '4. Герой безопасно добрался до финиша!'
        : '4. Идёт к порталу';
    }
  }

  return (
    <div
      data-testid="c3-route-simulation"
      className="rounded-2xl border border-[#CBD8D7] bg-gradient-to-b from-[#DCEFF7] via-[#EDF7FA] to-[#E6F1EC] p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <div className="text-sm font-extrabold text-[#263746]">
            {solved ? 'Исправленный маршрут' : 'Проблемный участок уровня'}
          </div>
          <div className="text-sm font-bold text-[#147D76]" data-testid="c3-sim-status">
            {statusText}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="c3-sim-toggle-btn"
            onClick={() => {
              soundFx.playClick();
              if (playing) {
                setPlaying(false);
              } else if (solved && elapsedMs >= C3_DURATION_MS) {
                setElapsedMs(0);
                setPlaying(true);
              } else {
                setPlaying(true);
              }
            }}
            className="min-h-[36px] px-3 py-1.5 rounded-xl border border-[#CBD8D7] bg-white hover:border-[#20B5A7] text-sm font-bold text-[#263746] inline-flex items-center gap-1.5 cursor-pointer"
          >
            {playing ? (
              <>
                <Pause className="w-4 h-4 text-[#147D76]" />
                <span>Остановить</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4 text-[#147D76]" />
                <span>Смотреть</span>
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="c3-sim-replay-btn"
            onClick={() => {
              soundFx.playClick();
              setElapsedMs(0);
              setPlaying(true);
            }}
            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/50 hover:bg-[#D5F2EE] text-sm font-extrabold text-[#116E67] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Посмотреть ещё раз</span>
          </button>
        </div>
      </div>

      {/* Stage Canvas */}
      <div className="relative h-48 sm:h-52 w-full rounded-xl overflow-hidden border border-[#CBD8D7] bg-gradient-to-b from-[#D5EEF8] to-[#EEF7F5]">
        {/* Victory overlay banner */}
        {victoryReached && (
          <div
            data-testid="c3-sim-victory-banner"
            className="absolute top-3 left-3 z-20 px-3 py-1.5 rounded-xl bg-[#EAF8F6] border border-[#20B5A7] text-sm font-extrabold text-[#116E67] flex items-center gap-1.5 shadow-xs"
          >
            <CheckCircle2 className="w-4 h-4 text-[#147D76]" />
            <span>Маршрут пройден!</span>
          </div>
        )}

        {/* Hazard warning badge when broken */}
        {!solved && dangerFlash && (
          <div className="absolute top-3 right-3 z-20 px-3 py-1 rounded-xl bg-[#FFF8EB] border border-[#F3C54A] text-xs sm:text-sm font-extrabold text-[#6E5109]">
            Пропасть слишком широкая + шип!
          </div>
        )}

        {/* Start Platform (left 0% -> 29%) */}
        <div className="absolute left-0 bottom-0 w-[29%] h-10 rounded-tr-xl bg-[#6EA853] border-t-2 border-r-2 border-[#4B7E35] flex items-center justify-center text-xs font-extrabold text-white">
          Старт
        </div>

        {/* Optional Bridge Platform (when add_platform solved) */}
        {hasBridge && (
          <div
            data-testid="c3-sim-bridge-platform"
            className="absolute left-[41%] bottom-0 w-[16%] h-10 rounded-t-xl bg-[#6EA853] border-2 border-[#4B7E35] flex items-center justify-center text-xs font-extrabold text-white shadow-xs"
          >
            Мостик
          </div>
        )}

        {/* Finish Platform (closer when shorten_gap, far right otherwise) */}
        <div
          className={`absolute right-0 bottom-0 h-10 rounded-tl-xl bg-[#6EA853] border-t-2 border-l-2 border-[#4B7E35] flex items-center justify-center text-xs font-extrabold text-white transition-all duration-300 ${
            hasShortenedGap ? 'w-[50%]' : 'w-[30%]'
          }`}
        >
          Финишная зона
        </div>

        {/* Spike on landing edge (only visible BEFORE fix) */}
        {!solved && (
          <div
            data-testid="c3-sim-edge-spike"
            className="absolute bottom-10 right-[23%] flex flex-col items-center"
          >
            <ChallengeRefMedia
              projectId={projectId}
              assetRef={hazardRef}
              fallbackSpriteKey="obj-spike"
              alt="Шип на месте приземления"
              className="w-9 h-9 object-contain"
            />
          </div>
        )}

        {/* Finish Portal */}
        <div className="absolute bottom-10 right-4 sm:right-6">
          <ChallengeRefMedia
            projectId={projectId}
            assetRef={portalRef}
            fallbackSpriteKey="portal-forest"
            alt="Портал"
            className="w-12 h-16 sm:w-14 sm:h-18 object-contain"
          />
        </div>

        {/* Animated Hero */}
        <div
          className="absolute z-10"
          style={{
            left: `${heroX}%`,
            bottom: `${heroBottom}px`,
            transform: 'translateX(-50%)',
          }}
        >
          <ChallengeRefMedia
            projectId={projectId}
            assetRef={heroRef}
            fallbackSpriteKey="backup-hero"
            alt="Герой на маршруте"
            className="w-12 h-12 sm:w-14 sm:h-14 object-contain"
          />
        </div>
      </div>
    </div>
  );
}
