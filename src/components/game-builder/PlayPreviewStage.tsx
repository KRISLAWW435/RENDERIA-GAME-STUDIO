import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Eye,
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Smartphone,
  X,
} from 'lucide-react';
import {
  THEME_PACKS,
  resolvePresetAssetDataUrl,
  resolvePresetAssetDataUrlAsync,
} from '../../assets/starterLibrary';
import { getBuiltinEnemyFrameRefs } from '../../utils/enemySprites';
import {
  createRunnerEngineInstance,
  type RunnerAssetStatus,
  type RunnerEngineInstance,
  type RunnerEngineSnapshot,
} from '../../engine/gameRuntime';
import {
  LOGICAL_STAGE_HEIGHT,
  LOGICAL_STAGE_WIDTH,
  computeStartScreenZones,
  resolveButtonMetrics,
} from '../../engine/startScreenLayout';
import { getAllProjectBlobs } from '../../storage/indexeddb';
import {
  resolveEffectiveBackgroundFit,
  resolveEffectiveBackgroundScaleForDevice,
  resolveEffectiveIntroLayoutForDevice,
  resolveEffectiveModalScaleForDevice,
  resolveEffectiveScreenBgScaleForDevice,
  resolveEffectiveStartScreenForDevice,
} from '../../data/lesson4Config';
import type { PlaytestDeviceMode, Project } from '../../types/project';
import { introVoice } from '../../audio/introVoiceEngine';
import { getBuiltinMeleeAudioMap, getBuiltinShootAudioMap } from '../../audio/audioEngine';
import { resolveGameIntroVisualStyle } from '../../utils/gameIntroTheme';
import { normalizeGameUiConfig, resolveGameUiTokens } from '../../utils/gameUiThemes';
import { describeLevelGoalForChild, resolveLevelPrimaryGoal } from '../../utils/lesson2MarkQuests';
import { GameIntroOverlay, IntroBackdropLayer } from './GameIntroOverlay';
import { GameUiStageOverlay } from './GameUiStageOverlay';
import { MissionBriefingOverlay } from './MissionBriefingOverlay';

export interface PlayPreviewControlsApi {
  setControl: (dir: 'left' | 'right', active: boolean) => void;
  jump: () => void;
  attack: () => void;
  togglePause: () => void;
}

interface PlayPreviewStageProps {
  project: Project;
  activeLevelIndex: number;
  previewTarget: 'menu' | 'level';
  allowDebugToggles?: boolean;
  defaultShowSafeZones?: boolean;
  autoStartLevel?: boolean;
  neutralTestMode?: boolean;
  disableJump?: boolean;
  fullscreenOnly?: boolean;
  editorPlaytestMinimal?: boolean;
  standaloneFullscreen?: boolean;
  fillContainer?: boolean;
  deviceMode?: PlaytestDeviceMode;
  hideToolbarControls?: boolean;
  hideBottomControls?: boolean;
  suppressPortraitOverlay?: boolean;
  previewPhaseCommand?: { phase: 'menu' | 'intro' | 'level' | 'pause'; nonce: number } | null;
  onLaunchPhaseChange?: (phase: 'menu' | 'intro' | 'level') => void;
  onControlsApiReady?: (api: PlayPreviewControlsApi | null) => void;
  onExitEditorPlaytest?: () => void;
  onCloseFullscreen?: () => void;
  onModeChange?: (isPlaying: boolean) => void;
  onPlayTested?: () => void;
  onLevelCompleted?: () => void;
  onEngineSnapshot?: (snap: RunnerEngineSnapshot) => void;
  onPlayProgress?: (info: {
    moved: boolean;
    jumped: boolean;
    attacked?: boolean;
    enemyHit?: boolean;
    completed: boolean;
  }) => void;
  onReturnToArtwork?: () => void;
  showIntroStory?: boolean;
  introVoicePreviewEnabled?: boolean;
  prototypeMode?: boolean;
}

function tryLockLandscapeOrientation() {
  try {
    const ori = screen.orientation as unknown as {
      lock?: (mode: string) => Promise<void>;
    };
    if (ori && typeof ori.lock === 'function') {
      void ori.lock('landscape').catch(() => {});
    }
  } catch {
    // Ignore unsupported desktop/iOS orientation lock
  }
}

export function PlayPreviewStage({
  project,
  activeLevelIndex,
  previewTarget,
  allowDebugToggles = true,
  defaultShowSafeZones = true,
  autoStartLevel = false,
  neutralTestMode = false,
  disableJump = false,
  fullscreenOnly = false,
  editorPlaytestMinimal = false,
  standaloneFullscreen = false,
  fillContainer = false,
  deviceMode,
  hideToolbarControls = false,
  hideBottomControls = false,
  suppressPortraitOverlay = false,
  previewPhaseCommand = null,
  onLaunchPhaseChange,
  onControlsApiReady,
  onExitEditorPlaytest,
  onCloseFullscreen,
  onModeChange,
  onPlayTested,
  onLevelCompleted,
  onEngineSnapshot,
  onPlayProgress,
  onReturnToArtwork,
  showIntroStory = true,
  introVoicePreviewEnabled = true,
  prototypeMode = false,
}: PlayPreviewStageProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<RunnerEngineInstance | null>(null);
  const onLevelCompletedRef = useRef(onLevelCompleted);
  onLevelCompletedRef.current = onLevelCompleted;
  const onEngineSnapshotRef = useRef(onEngineSnapshot);
  onEngineSnapshotRef.current = onEngineSnapshot;
  const onControlsApiReadyRef = useRef(onControlsApiReady);
  onControlsApiReadyRef.current = onControlsApiReady;
  const onPlayProgressRef = useRef(onPlayProgress);
  onPlayProgressRef.current = onPlayProgress;
  const onLaunchPhaseChangeRef = useRef(onLaunchPhaseChange);
  onLaunchPhaseChangeRef.current = onLaunchPhaseChange;
  const levelCompletedFiredRef = useRef(false);
  const lastProgressKeyRef = useRef('');
  const launchInProgressRef = useRef(false);
  const lastLaunchAtRef = useRef(0);
  const [introScreenOpen, setIntroScreenOpen] = useState(false);
  const [missionBriefingOpen, setMissionBriefingOpen] = useState(false);
  const [briefingLevelIndex, setBriefingLevelIndex] = useState(0);
  const [levelSelectOpen, setLevelSelectOpen] = useState(false);
  const [levelSelectContext, setLevelSelectContext] = useState<'menu' | 'ingame'>('menu');

  const [stageScale, setStageScale] = useState(1);
  const [fillStageBox, setFillStageBox] = useState<{ width: number; height: number } | null>(null);
  const [containerBounds, setContainerBounds] = useState<{ width: number; height: number } | null>(null);
  const [containerAspect, setContainerAspect] = useState<'wider' | 'taller' | 'exact'>('exact');
  const effectiveBgFit = resolveEffectiveBackgroundFit(project.runnerGame?.display, deviceMode);
  const menuBgScale = resolveEffectiveScreenBgScaleForDevice(project.runnerGame?.display, deviceMode, 'menu');
  const introBgScale = resolveEffectiveScreenBgScaleForDevice(project.runnerGame?.display, deviceMode, 'intro');
  const levelBgScale = resolveEffectiveScreenBgScaleForDevice(project.runnerGame?.display, deviceMode, 'level');
  const effectiveBgScale = resolveEffectiveBackgroundScaleForDevice(project.runnerGame?.display, deviceMode);
  const effectiveModalScale = resolveEffectiveModalScaleForDevice(project.runnerGame?.display, deviceMode);
  const effectiveStartScreen = useMemo(
    () =>
      resolveEffectiveStartScreenForDevice(
        project.runnerGame.startScreen,
        project.runnerGame.display,
        deviceMode,
      ),
    [project.runnerGame.startScreen, project.runnerGame.display, deviceMode],
  );
  const effectiveRunnerConfig = useMemo(
    () =>
      effectiveStartScreen === project.runnerGame.startScreen
        ? project.runnerGame
        : { ...project.runnerGame, startScreen: effectiveStartScreen },
    [project.runnerGame, effectiveStartScreen],
  );
  const [isFullscreenPlay, setIsFullscreenPlay] = useState(fullscreenOnly);
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);
  const [portraitDismissed, setPortraitDismissed] = useState(false);
  const [isPlaying, setIsPlaying] = useState(autoStartLevel);
  const [showSafeZones, setShowSafeZones] = useState(defaultShowSafeZones);
  const [showHitboxes, setShowHitboxes] = useState(false);
  const [blobUrls, setBlobUrls] = useState<Record<string, string>>({});
  const [blobsLoaded, setBlobsLoaded] = useState(false);
  const [blobReloadNonce, setBlobReloadNonce] = useState(0);
  const [presetUrls, setPresetUrls] = useState<Record<string, string>>({});
  const [assetStatus, setAssetStatus] = useState<RunnerAssetStatus>({
    startArtworkRef: project.runnerGame.startScreen.startScreenArtworkRef || '',
    startArtworkStatus: project.runnerGame.startScreen.startScreenArtworkRef ? 'unresolved' : 'none',
  });
  const [snap, setSnap] = useState<RunnerEngineSnapshot>({
    mode: autoStartLevel ? 'playing' : 'menu',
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

  // Measure 16:9 stage container width so DOM CTA overlay matches 960x540 Canvas coordinates 1:1
  // When fillContainer is true, compute the exact inscribed 16:9 box from containerRef so ultra-wide/tall screens never stretch the canvas.
  useEffect(() => {
    const targetEl = fillContainer || standaloneFullscreen ? containerRef.current : stageRef.current;
    if (!targetEl) return;
    const updateScale = () => {
      const cw = targetEl.clientWidth;
      const ch = targetEl.clientHeight;
      const targetRatio = LOGICAL_STAGE_WIDTH / LOGICAL_STAGE_HEIGHT;
      if (fillContainer || standaloneFullscreen) {
        if (cw > 0 && ch > 0) {
          setContainerBounds((prev) =>
            prev && prev.width === cw && prev.height === ch ? prev : { width: cw, height: ch },
          );
          const ratio = cw / ch;
          setContainerAspect(
            ratio > targetRatio + 0.02
              ? 'wider'
              : ratio < targetRatio - 0.02
                ? 'taller'
                : 'exact',
          );
        }
      }
      if (fillContainer) {
        if (cw > 0 && ch > 0) {
          const disp = project.runnerGame?.display;
          const isSoftMargin = effectiveBgFit === 'soft-margin';
          const bgMargin = isSoftMargin
            ? Math.max(1, Math.min(5, typeof disp?.edgeMarginPct === 'number' ? disp.edgeMarginPct : 2))
            : 0;
          const availW = Math.max(100, cw * (1 - (bgMargin * 2) / 100));
          const availH = Math.max(100, ch * (1 - (bgMargin * 2) / 100));

          // Strict uncropped 16:9 contain stage: Hero, Platforms, Obstacles, UI & Title NEVER zoom or get cropped!
          let w = availW;
          let h = availW / targetRatio;
          if (h > availH) {
            h = availH;
            w = availH * targetRatio;
          }
          const nextW = Math.floor(w);
          const nextH = Math.floor(h);
          setFillStageBox((prev) =>
            prev && prev.width === nextW && prev.height === nextH
              ? prev
              : { width: nextW, height: nextH },
          );
          setStageScale(w / LOGICAL_STAGE_WIDTH);
        }
      } else {
        setFillStageBox(null);
        const w = stageRef.current?.clientWidth || 0;
        if (w > 0) setStageScale(w / LOGICAL_STAGE_WIDTH);
      }
    };
    updateScale();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateScale);
      ro.observe(targetEl);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateScale);
    return () => window.removeEventListener('resize', updateScale);
  }, [
    fillContainer,
    standaloneFullscreen,
    isFullscreenPlay,
    effectiveBgFit,
    project.runnerGame?.display?.edgeMarginPct,
  ]);

  // Sync Escape key & native browser fullscreen exit
  useEffect(() => {
    if (!isFullscreenPlay) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (fullscreenOnly && onCloseFullscreen) {
          onCloseFullscreen();
        } else {
          setIsFullscreenPlay(false);
        }
        if (document.fullscreenElement && document.fullscreenElement === containerRef.current && document.exitFullscreen) {
          void document.exitFullscreen().catch(() => {});
        }
      }
    };
    const onFsChange = () => {
      // Only handle native exit if native fullscreen was actually active
      if (!document.fullscreenElement && containerRef.current?.dataset.nativeFs === '1') {
        containerRef.current.dataset.nativeFs = '0';
        if (fullscreenOnly && onCloseFullscreen) {
          onCloseFullscreen();
        } else {
          setIsFullscreenPlay(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, [isFullscreenPlay, fullscreenOnly, onCloseFullscreen]);

  // Detect portrait phone orientation -> suggest horizontal landscape play
  useEffect(() => {
    const checkOrientation = () => {
      const portraitPhone = window.innerWidth < 768 && window.innerHeight > window.innerWidth;
      setIsPortraitMobile(portraitPhone);
      if (!portraitPhone) setPortraitDismissed(false);
    };
    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);
    return () => {
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
    };
  }, []);

  const assetIdsSignature = project.assets.map((a) => a.assetId).join('|');
  const introAudioAssetId = project.runnerGame.introStory?.audioAssetId || '';
  const audioTracksSignature = `${project.runnerGame.audio?.menuMusicId || ''}|${project.runnerGame.audio?.gameplayMusicId || ''}`;
  const blobUrlCacheRef = useRef<{ projectId: string; map: Record<string, string> }>({
    projectId: '',
    map: {},
  });

  // Load Blob object URLs from IndexedDB when assets change or retry triggered, preserving existing URLs
  useEffect(() => {
    let active = true;
    setBlobsLoaded(false);
    if (blobUrlCacheRef.current.projectId !== project.projectId) {
      Object.values(blobUrlCacheRef.current.map).forEach((u) => URL.revokeObjectURL(u));
      blobUrlCacheRef.current = { projectId: project.projectId, map: {} };
    }
    getAllProjectBlobs(project.projectId)
      .then((records) => {
        if (!active) return;
        const prevMap = blobUrlCacheRef.current.map;
        const nextMap: Record<string, string> = {};
        const keepKeys = new Set<string>();
        for (const r of records) {
          const key = `blob:${r.assetId}`;
          keepKeys.add(key);
          nextMap[key] = prevMap[key] || URL.createObjectURL(r.blob);
        }
        for (const [oldKey, oldUrl] of Object.entries(prevMap)) {
          if (!keepKeys.has(oldKey)) {
            URL.revokeObjectURL(oldUrl);
          }
        }
        blobUrlCacheRef.current = { projectId: project.projectId, map: nextMap };
        setBlobUrls(nextMap);
        setBlobsLoaded(true);
      })
      .catch(() => {
        if (active) setBlobsLoaded(true);
      });

    return () => {
      active = false;
    };
  }, [project.projectId, assetIdsSignature, introAudioAssetId, audioTracksSignature, blobReloadNonce]);

  useEffect(() => {
    return () => {
      Object.values(blobUrlCacheRef.current.map).forEach((u) => URL.revokeObjectURL(u));
      blobUrlCacheRef.current = { projectId: '', map: {} };
    };
  }, []);

  // Resolve high-resolution raster preset URLs asynchronously
  useEffect(() => {
    let active = true;
    const cfg = project.runnerGame;
    const rawRefs = [
      cfg.startScreen.startScreenArtworkRef,
      cfg.startScreen.backgroundRef,
      cfg.introStory?.backgroundAssetId,
      cfg.character.gameplay?.projectileSpriteRef,
      ...Object.values(cfg.character.poses),
      ...(cfg.character.idleFrames || []),
      ...(cfg.character.runFrames || []),
      ...(cfg.character.jumpFrames || []),
      ...(cfg.character.fallFrames || []),
      ...(cfg.character.attackFrames || []),
      ...(cfg.character.hitFrames || cfg.character.hurtFrames || []),
      ...(cfg.character.deathFrames || []),
      ...cfg.levels.flatMap((l) => [
        l.backgroundRef,
        l.groundRef,
        l.portalRef,
        ...l.obstacleRefs,
        ...l.collectibleRefs,
        ...(l.enemyRefs || []),
        ...(l.tilemap?.cells?.map((c) => c.ref) || []),
        ...(l.tilemap?.decorCells?.map((c) => c.ref) || []),
      ]),
    ];
    const expandedEnemyRefs = rawRefs.flatMap((r) => {
      if (!r || !r.startsWith('preset:enemy:')) return [];
      const f = getBuiltinEnemyFrameRefs(r);
      return f ? [...f.idle, ...f.run, ...f.attack, ...f.hit, ...f.death] : [];
    });
    const presetRefs = Array.from(
      new Set(
        [...rawRefs, ...expandedEnemyRefs].filter((r): r is string =>
          Boolean(r && r.startsWith('preset:')),
        ),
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
    const rawRefs = [
      cfg.startScreen.startScreenArtworkRef,
      cfg.startScreen.backgroundRef,
      cfg.introStory?.backgroundAssetId,
      cfg.character.gameplay?.projectileSpriteRef,
      ...Object.values(cfg.character.poses),
      ...(cfg.character.idleFrames || []),
      ...(cfg.character.runFrames || []),
      ...(cfg.character.jumpFrames || []),
      ...(cfg.character.fallFrames || []),
      ...(cfg.character.attackFrames || []),
      ...(cfg.character.hitFrames || cfg.character.hurtFrames || []),
      ...(cfg.character.deathFrames || []),
      ...cfg.levels.flatMap((l) => [
        l.backgroundRef,
        l.groundRef,
        l.portalRef,
        ...l.obstacleRefs,
        ...l.collectibleRefs,
        ...(l.enemyRefs || []),
        ...(l.tilemap?.cells?.map((c) => c.ref) || []),
        ...(l.tilemap?.decorCells?.map((c) => c.ref) || []),
      ]),
    ];
    const refs = [
      ...rawRefs,
      ...rawRefs.flatMap((r) => {
        if (!r || !r.startsWith('preset:enemy:')) return [];
        const f = getBuiltinEnemyFrameRefs(r);
        return f ? [...f.idle, ...f.run, ...f.attack, ...f.hit, ...f.death] : [];
      }),
    ];
    for (const ref of refs) {
      if (ref && ref.startsWith('preset:')) {
        map[ref] = presetUrls[ref] || resolvePresetAssetDataUrl(ref);
      }
    }
    return map;
  }, [blobUrls, presetUrls, project.runnerGame]);

  // Proportionally enlarged ambient background behind the crisp 16:9 stage on non-16:9 screens
  const ambientBgUrl = useMemo(() => {
    if (!fillContainer && !standaloneFullscreen) return '';
    const cfg = project.runnerGame;
    const refs: (string | undefined)[] =
      introScreenOpen && snap.mode === 'menu'
        ? [
            cfg.introStory?.backgroundAssetId,
            cfg.startScreen.startScreenArtworkRef,
            cfg.startScreen.backgroundRef,
          ]
        : snap.mode === 'menu'
          ? [cfg.startScreen.startScreenArtworkRef, cfg.startScreen.backgroundRef]
          : [
              cfg.levels[snap.levelIndex]?.backgroundRef,
              cfg.startScreen.backgroundRef,
              cfg.startScreen.startScreenArtworkRef,
            ];
    for (const ref of refs) {
      if (ref && assetUrlMap[ref]) return assetUrlMap[ref];
    }
    return '';
  }, [
    assetUrlMap,
    fillContainer,
    introScreenOpen,
    project.runnerGame,
    snap.levelIndex,
    snap.mode,
    standaloneFullscreen,
  ]);

  // Verify explicitly that uploaded user assets exist (never silently mask broken blob refs)
  const missingUserAssets = useMemo(() => {
    if (!blobsLoaded) return [];
    const missing: string[] = [];
    const artworkRef = project.runnerGame.startScreen.startScreenArtworkRef;
    const bgRef = project.runnerGame.startScreen.backgroundRef;
    const heroRef = project.runnerGame.character.poses.idle;
    if (artworkRef?.startsWith('blob:') && !blobUrls[artworkRef]) {
      missing.push('файл цельной заставки');
    }
    if (bgRef?.startsWith('blob:') && !blobUrls[bgRef]) {
      missing.push('файл фона игрового мира');
    }
    if (heroRef?.startsWith('blob:') && !blobUrls[heroRef]) {
      missing.push('файл спрайта героя');
    }
    const runFramesMissing = (project.runnerGame.character.runFrames || []).some(
      (ref) => ref.startsWith('blob:') && !blobUrls[ref],
    );
    if (runFramesMissing) {
      missing.push('кадры анимации бега');
    }
    const jumpFramesMissing = (project.runnerGame.character.jumpFrames || []).some(
      (ref) => ref.startsWith('blob:') && !blobUrls[ref],
    );
    if (jumpFramesMissing) {
      missing.push('позу прыжка (PNG)');
    }
    const fallFramesMissing = (project.runnerGame.character.fallFrames || []).some(
      (ref) => ref.startsWith('blob:') && !blobUrls[ref],
    );
    if (fallFramesMissing) {
      missing.push('позу падения (PNG)');
    }
    const idleFramesMissing = (project.runnerGame.character.idleFrames || []).some(
      (ref) => ref.startsWith('blob:') && !blobUrls[ref],
    );
    if (idleFramesMissing) {
      missing.push('кадры ожидания');
    }
    const attackFramesMissing = (project.runnerGame.character.attackFrames || []).some(
      (ref) => ref.startsWith('blob:') && !blobUrls[ref],
    );
    if (attackFramesMissing) {
      missing.push('кадры атаки (PNG)');
    }
    const hitFramesMissing = (
      project.runnerGame.character.hitFrames ||
      project.runnerGame.character.hurtFrames ||
      []
    ).some((ref) => ref.startsWith('blob:') && !blobUrls[ref]);
    if (hitFramesMissing) {
      missing.push('кадры получения урона (PNG)');
    }
    const deathFramesMissing = (project.runnerGame.character.deathFrames || []).some(
      (ref) => ref.startsWith('blob:') && !blobUrls[ref],
    );
    if (deathFramesMissing) {
      missing.push('кадры поражения (PNG)');
    }
    const projRef = project.runnerGame.character.gameplay?.projectileSpriteRef;
    if (projRef?.startsWith('blob:') && !blobUrls[projRef]) {
      missing.push('спрайт снаряда (PNG)');
    }
    return missing;
  }, [
    blobsLoaded,
    blobUrls,
    project.runnerGame.startScreen.startScreenArtworkRef,
    project.runnerGame.startScreen.backgroundRef,
    project.runnerGame.character.poses.idle,
    project.runnerGame.character.idleFrames,
    project.runnerGame.character.runFrames,
    project.runnerGame.character.jumpFrames,
    project.runnerGame.character.fallFrames,
    project.runnerGame.character.attackFrames,
    project.runnerGame.character.hitFrames,
    project.runnerGame.character.hurtFrames,
    project.runnerGame.character.deathFrames,
    project.runnerGame.character.gameplay?.projectileSpriteRef,
  ]);

  const engineAudioMap = useMemo(
    () => ({
      ...getBuiltinShootAudioMap(),
      ...getBuiltinMeleeAudioMap(),
      ...blobUrls,
    }),
    [blobUrls],
  );

  // Mount Canvas 2D engine once per project
  useEffect(() => {
    if (!canvasRef.current) return;
    const engine = createRunnerEngineInstance({
      canvas: canvasRef.current,
      bgCanvas: fillContainer || standaloneFullscreen ? bgCanvasRef.current : null,
      bgDisplayConfig: {
        bgFit: effectiveBgFit,
        menuBgScale,
        levelBgScale,
        edgeMarginPct: project.runnerGame?.display?.edgeMarginPct ?? 2,
      },
      config: effectiveRunnerConfig,
      assetUrls: assetUrlMap,
      customAudioData: engineAudioMap,
      initialState: autoStartLevel ? 'playing' : 'menu',
      initialLevelIndex: activeLevelIndex,
      autoStartMenuAudio:
        Boolean(fillContainer || standaloneFullscreen || fullscreenOnly) &&
        !autoStartLevel &&
        !prototypeMode,
      showHitboxes,
      prototypeMode,
      allowPhysicsDiagnostics: allowDebugToggles,
      useExternalThemedHud: !neutralTestMode,
      onStateChange: (nextSnap) => {
        setSnap(nextSnap);
        onEngineSnapshotRef.current?.(nextSnap);
        const playing = nextSnap.mode === 'playing';
        setIsPlaying(playing);
        onModeChange?.(playing);
        const isCompletedState =
          nextSnap.mode === 'levelComplete' || nextSnap.mode === 'victory';
        if (nextSnap.mode === 'playing' || nextSnap.mode === 'menu') {
          levelCompletedFiredRef.current = false;
        } else if (isCompletedState && !levelCompletedFiredRef.current) {
          levelCompletedFiredRef.current = true;
          onLevelCompletedRef.current?.();
        }
        const attacked = Boolean((nextSnap.attackCount ?? 0) > 0);
        const enemyHit = Boolean((nextSnap.enemyHitCount ?? 0) > 0);
        const progKey = `${Boolean(nextSnap.heroMoved)}:${Boolean(nextSnap.heroJumped)}:${attacked}:${enemyHit}:${isCompletedState}`;
        if (
          (nextSnap.heroMoved || nextSnap.heroJumped || attacked || enemyHit || isCompletedState) &&
          progKey !== lastProgressKeyRef.current
        ) {
          lastProgressKeyRef.current = progKey;
          onPlayProgressRef.current?.({
            moved: Boolean(nextSnap.heroMoved),
            jumped: Boolean(nextSnap.heroJumped),
            attacked,
            enemyHit,
            completed: isCompletedState,
          });
        }
      },
      onAssetStatusChange: (nextAssetStatus) => {
        setAssetStatus(nextAssetStatus);
      },
    });
    engineRef.current = engine;
    onControlsApiReadyRef.current?.({
      setControl: (dir, active) => engine.setControl?.(dir, active),
      jump: () => engine.jump(),
      attack: () => engine.attack?.(),
      togglePause: () => engine.togglePause(),
    });
    const unsubVoiceDuck = introVoice.subscribe((voiceSt) => {
      engine.setMusicDucked?.(voiceSt === 'speaking');
    });
    return () => {
      unsubVoiceDuck();
      onControlsApiReadyRef.current?.(null);
      introVoice.stop();
      engine.destroy();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.projectId]);

  // Sync live config changes without restarting loop
  useEffect(() => {
    engineRef.current?.updateConfig(effectiveRunnerConfig, assetUrlMap, engineAudioMap);
  }, [effectiveRunnerConfig, assetUrlMap, engineAudioMap]);

  useEffect(() => {
    if (snap.mode === 'menu') {
      engineRef.current?.selectLevelPreview(activeLevelIndex);
    }
  }, [activeLevelIndex, snap.mode]);

  useEffect(() => {
    engineRef.current?.setShowHitboxes(showHitboxes);
  }, [showHitboxes]);

  useEffect(() => {
    engineRef.current?.setPrototypeMode?.(prototypeMode);
  }, [prototypeMode]);

  useEffect(() => {
    engineRef.current?.setBgDisplayConfig?.({
      bgFit: effectiveBgFit,
      menuBgScale,
      levelBgScale,
      edgeMarginPct: project.runnerGame?.display?.edgeMarginPct ?? 2,
    });
  }, [
    effectiveBgFit,
    menuBgScale,
    levelBgScale,
    project.runnerGame?.display?.edgeMarginPct,
  ]);

  // Sync launch phase & reset rapid-click lock when mode changes
  useEffect(() => {
    if (snap.mode === 'menu') {
      launchInProgressRef.current = false;
      onLaunchPhaseChangeRef.current?.(introScreenOpen ? 'intro' : 'menu');
    } else {
      if (introScreenOpen) setIntroScreenOpen(false);
      if (missionBriefingOpen) setMissionBriefingOpen(false);
      onLaunchPhaseChangeRef.current?.('level');
    }
  }, [snap.mode, introScreenOpen, missionBriefingOpen]);

  // Allow Lesson 3 Launch Sequence Preview to jump to Menu / Intro / Level 1 on demand
  useEffect(() => {
    if (!previewPhaseCommand) return;
    if (previewPhaseCommand.phase === 'menu') {
      introVoice.stop();
      setIntroScreenOpen(false);
      setMissionBriefingOpen(false);
      setLevelSelectOpen(false);
      launchInProgressRef.current = false;
      if (snap.mode !== 'menu') {
        engineRef.current?.returnToMenu();
      }
      return;
    }
    if (previewPhaseCommand.phase === 'intro') {
      launchInProgressRef.current = false;
      setMissionBriefingOpen(false);
      setLevelSelectOpen(false);
      if (snap.mode !== 'menu') {
        engineRef.current?.returnToMenu();
      }
      setIntroScreenOpen(true);
      return;
    }
    if (previewPhaseCommand.phase === 'level') {
      introVoice.stop();
      setIntroScreenOpen(false);
      setMissionBriefingOpen(false);
      setLevelSelectOpen(false);
      launchInProgressRef.current = false;
      if (snap.mode === 'paused') {
        engineRef.current?.togglePause();
      } else {
        engineRef.current?.startGame(0);
      }
      return;
    }
    if (previewPhaseCommand.phase === 'pause') {
      introVoice.stop();
      setIntroScreenOpen(false);
      setMissionBriefingOpen(false);
      setLevelSelectOpen(false);
      launchInProgressRef.current = false;
      if (engineRef.current?.pauseGame) {
        engineRef.current.pauseGame();
      } else {
        if (snap.mode !== 'playing' && snap.mode !== 'paused') {
          engineRef.current?.startGame(0);
        }
        engineRef.current?.togglePause();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewPhaseCommand?.nonce]);

  const cfg = effectiveRunnerConfig;
  const sc = cfg.startScreen;
  const activeLevel = cfg.levels[activeLevelIndex] || cfg.levels[0];
  const hasMultipleLevels = cfg.levels.length > 1 && !neutralTestMode;
  const uiTokens = useMemo(
    () => resolveGameUiTokens(normalizeGameUiConfig(cfg.uiConfig)),
    [cfg.uiConfig],
  );
  const isPlatformerMode =
    snap.mode === 'menu'
      ? activeLevel?.gameplayMode === 'platformer'
      : (snap.gameplayMode || activeLevel?.gameplayMode) === 'platformer';
  const zones = useMemo(() => computeStartScreenZones(sc), [sc]);
  const btnMetrics = useMemo(() => resolveButtonMetrics(sc), [sc]);
  const cropXLogical =
    fillContainer &&
    fillStageBox &&
    containerBounds &&
    fillStageBox.width > containerBounds.width &&
    stageScale > 0
      ? (fillStageBox.width - containerBounds.width) / 2 / stageScale
      : 0;
  const cropYLogical =
    fillContainer &&
    fillStageBox &&
    containerBounds &&
    fillStageBox.height > containerBounds.height &&
    stageScale > 0
      ? (fillStageBox.height - containerBounds.height) / 2 / stageScale
      : 0;

  const hasArtworkError =
    !neutralTestMode &&
    (missingUserAssets.length > 0 ||
      (blobsLoaded &&
        Boolean(sc.startScreenArtworkRef) &&
        assetStatus.startArtworkStatus === 'error'));

  const isArtworkLoading =
    snap.mode === 'menu' &&
    Boolean(sc.startScreenArtworkRef) &&
    !hasArtworkError &&
    (!blobsLoaded ||
      assetStatus.startArtworkStatus === 'loading' ||
      assetStatus.startArtworkStatus === 'unresolved');

  const handleRetryConnect = () => {
    setBlobReloadNonce((n) => n + 1);
    engineRef.current?.reloadAssets();
  };

  const commitStartLevel = (levelIdx = 0) => {
    const now = Date.now();
    if (snap.mode === 'menu') {
      if (launchInProgressRef.current) return;
      launchInProgressRef.current = true;
    } else if (now - lastLaunchAtRef.current < 250) {
      return;
    }
    lastLaunchAtRef.current = now;
    introVoice.stop();
    setIntroScreenOpen(false);
    setMissionBriefingOpen(false);
    setLevelSelectOpen(false);
    tryLockLandscapeOrientation();
    onPlayTested?.();
    engineRef.current?.startGame(levelIdx);
    canvasRef.current?.focus({ preventScroll: true });
  };

  const openMissionBriefingOrStart = (levelIdx = 0) => {
    setLevelSelectOpen(false);
    if (!neutralTestMode && !autoStartLevel && cfg.levels[levelIdx]) {
      setIntroScreenOpen(false);
      setBriefingLevelIndex(levelIdx);
      setMissionBriefingOpen(true);
      return;
    }
    commitStartLevel(levelIdx);
  };

  const handleLaunch = (levelIdx = 0) => {
    engineRef.current?.unlockAudio?.();
    const isFromMenu = snap.mode === 'menu';
    const intro = cfg.introStory;
    const hasEnabledIntro = Boolean(
      showIntroStory &&
        !prototypeMode &&
        !neutralTestMode &&
        !autoStartLevel &&
        intro?.enabled &&
        (intro.text?.trim() || intro.title?.trim()),
    );
    if (isFromMenu && previewTarget === 'menu' && levelIdx === 0 && hasEnabledIntro) {
      if (introScreenOpen || missionBriefingOpen || launchInProgressRef.current) return;
      tryLockLandscapeOrientation();
      setBriefingLevelIndex(0);
      setIntroScreenOpen(true);
      return;
    }
    if (isFromMenu && !prototypeMode && !neutralTestMode && !autoStartLevel) {
      if (missionBriefingOpen || launchInProgressRef.current) return;
      tryLockLandscapeOrientation();
      openMissionBriefingOrStart(levelIdx);
      return;
    }
    commitStartLevel(levelIdx);
  };

  const enterFullscreenTest = () => {
    engineRef.current?.unlockAudio?.();
    tryLockLandscapeOrientation();
    setIsFullscreenPlay(true);
    const el = containerRef.current;
    if (el && el.requestFullscreen) {
      void el
        .requestFullscreen()
        .then(() => {
          if (containerRef.current) containerRef.current.dataset.nativeFs = '1';
        })
        .catch(() => {});
    }
  };

  const exitFullscreenTest = () => {
    if (containerRef.current) containerRef.current.dataset.nativeFs = '0';
    if (document.fullscreenElement && document.fullscreenElement === containerRef.current && document.exitFullscreen) {
      void document.exitFullscreen().catch(() => {});
    }
    if (fullscreenOnly && onCloseFullscreen) {
      onCloseFullscreen();
    } else {
      setIsFullscreenPlay(false);
    }
  };

  return (
    <div
      ref={containerRef}
      onPointerDownCapture={() => engineRef.current?.unlockAudio?.()}
      className={
        fillContainer
          ? 'relative w-full h-full flex items-center justify-center bg-[#091318] overflow-hidden'
          : standaloneFullscreen
            ? 'relative w-full h-full flex items-center justify-center bg-[#091318] overflow-hidden'
            : editorPlaytestMinimal
              ? 'w-full h-full flex flex-col items-center justify-center'
              : isFullscreenPlay
                ? 'fixed inset-0 z-50 bg-[#0E1B20] flex flex-col items-center justify-center p-2 sm:p-4 gap-2.5'
                : 'space-y-3'
      }
    >
      {/* Adaptive backdrop fallback when background canvas isn't active */}
      {(() => {
        if (prototypeMode || !(fillContainer || standaloneFullscreen) || containerAspect === 'exact') {
          return null;
        }
        const isSmallMargin = effectiveBgFit === 'soft-margin';
        const themePack = THEME_PACKS.find((t) => t.id === project.runnerGame.themeId) || THEME_PACKS[0];
        const activeBgScale =
          introScreenOpen && snap.mode === 'menu'
            ? introBgScale
            : snap.mode === 'menu'
              ? menuBgScale
              : levelBgScale;
        const showMatchingBackdrop = Boolean(ambientBgUrl) && (isSmallMargin || activeBgScale < 1 || snap.mode !== 'menu');
        return (
          <div
            aria-hidden="true"
            data-testid="ambient-stage-backdrop"
            style={{
              background: isSmallMargin
                ? `radial-gradient(circle at 50% 45%, ${themePack.accentHex} 0%, ${themePack.groundColor} 58%, ${uiTokens.panelBg} 100%)`
                : '#0B161C',
            }}
            className="pointer-events-none absolute inset-0 overflow-hidden z-0"
          >
            {showMatchingBackdrop && (
              <>
                <img
                  src={ambientBgUrl}
                  alt=""
                  className={
                    isSmallMargin
                      ? 'w-full h-full object-cover object-center scale-150 blur-3xl opacity-75 saturate-110'
                      : 'w-full h-full object-cover object-center scale-125 blur-2xl opacity-85'
                  }
                />
                <div
                  className="absolute inset-0"
                  style={{
                    background: isSmallMargin ? 'rgba(20, 42, 52, 0.22)' : 'rgba(9, 19, 24, 0.22)',
                  }}
                />
              </>
            )}
          </div>
        );
      })()}
      {(fillContainer || standaloneFullscreen) && (
        <canvas
          ref={bgCanvasRef}
          data-testid="stage-bg-canvas"
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 w-full h-full z-[1] ${prototypeMode ? 'hidden' : ''}`}
        />
      )}
      {(fillContainer || standaloneFullscreen) &&
        !prototypeMode &&
        introScreenOpen &&
        snap.mode === 'menu' &&
        (() => {
          const introBgRef =
            cfg.introStory?.backgroundAssetId ||
            activeLevel?.backgroundRef ||
            sc.backgroundRef ||
            'preset:bg:forest';
          const introVisual = resolveGameIntroVisualStyle(
            cfg.uiConfig,
            activeLevel?.themeId || cfg.themeId || 'forest',
            cfg.introStory?.panelContrast || 'medium',
            cfg.introStory?.storyThemeId,
            resolveEffectiveIntroLayoutForDevice(project, deviceMode).panelPosition,
          );
          return (
            <div
              aria-hidden="true"
              data-testid="intro-external-backdrop"
              className="pointer-events-none absolute inset-0 z-[5] overflow-hidden"
            >
              <IntroBackdropLayer
                projectId={project.projectId}
                bgRef={introBgRef}
                preloadedBlobUrl={introBgRef ? assetUrlMap[introBgRef] : undefined}
                bgScale={introBgScale}
                bgFit={effectiveBgFit}
                edgeMarginPct={project.runnerGame?.display?.edgeMarginPct ?? 2}
              />
              <div
                className="absolute inset-0"
                style={{ background: introVisual.scrimGradientCss }}
              />
              <span
                className="absolute top-[14%] left-[14%] w-2 h-2 rounded-full animate-pulse opacity-55 blur-[0.5px]"
                style={{ backgroundColor: introVisual.moteColor }}
              />
              <span
                className="absolute top-[20%] right-[18%] w-2.5 h-2.5 rounded-full animate-pulse opacity-45 blur-[1px]"
                style={{ backgroundColor: introVisual.moteColor, animationDelay: '650ms' }}
              />
            </div>
          );
        })()}
      {isFullscreenPlay && !editorPlaytestMinimal && !standaloneFullscreen && !fillContainer && (
        <div className="w-full max-w-[min(96vw,calc((100dvh-130px)*16/9))] flex flex-wrap items-center justify-between gap-2 text-white">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-display font-extrabold text-sm sm:text-base truncate">
              {sc.title || 'Тест игры 16:9'}
            </span>
            <span className="text-xs text-[#9CD7D0] hidden sm:inline">
              · {snap.mode === 'menu' ? 'Стартовый экран' : snap.levelName}
            </span>
          </div>
          <button
            type="button"
            onClick={exitFullscreenTest}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Minimize2 className="w-4 h-4" />
            <span>Вернуться в редактор</span>
          </button>
        </div>
      )}

      {!isFullscreenPlay && !standaloneFullscreen && hasArtworkError && (
        <div className="p-3.5 rounded-2xl bg-[#FFF3EF] border border-[#F28C69] text-xs text-[#8E351B] flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-start gap-2 min-w-[200px] flex-1">
            <AlertTriangle className="w-4 h-4 shrink-0 text-[#C64528] mt-0.5" />
            <div>
              <div className="font-extrabold text-[#B54325]">Не удалось подключить заставку</div>
              <div className="text-[11px] mt-0.5">
                {missingUserAssets.length > 0
                  ? `Не найден ${missingUserAssets.join(', ')} в локальном хранилище проекта.`
                  : 'Изображение цельной заставки не удалось декодировать для игрового экрана.'}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRetryConnect}
              className="min-h-[34px] px-3 py-1 rounded-xl bg-white border border-[#F28C69] text-[#B54325] font-bold cursor-pointer"
            >
              Повторить подключение
            </button>
            {onReturnToArtwork && (
              <button
                type="button"
                onClick={onReturnToArtwork}
                className="min-h-[34px] px-3 py-1 rounded-xl bg-[#B54325] text-white font-bold cursor-pointer"
              >
                Вернуться к изображению
              </button>
            )}
          </div>
        </div>
      )}

      {/* Stage Controls (hidden in minimal editor playtest, standalone fullscreen, or embedded Lesson 3 launch preview) */}
      {!editorPlaytestMinimal && !standaloneFullscreen && !fillContainer && !hideToolbarControls && (
      <div
        className={
          isFullscreenPlay
            ? 'w-full max-w-[min(96vw,calc((100dvh-130px)*16/9))] flex flex-wrap items-center justify-between gap-2'
            : 'flex flex-wrap items-center justify-between gap-2'
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleLaunch(previewTarget === 'level' ? activeLevelIndex : 0)}
            className="btn-game btn-game-primary min-h-[42px] px-4 py-2 text-sm whitespace-nowrap shrink-0"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>{isPlaying ? 'Перезапустить' : 'Запустить игру (Play)'}</span>
          </button>

          {!isFullscreenPlay && (
            <button
              type="button"
              onClick={enterFullscreenTest}
              className="min-h-[42px] px-4 py-2 rounded-xl border-2 border-[#20B5A7] bg-[#EAF8F6] hover:bg-[#D8F2EE] text-[#116E67] font-display font-extrabold text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Maximize2 className="w-4 h-4" />
              <span>Тестировать во весь экран</span>
            </button>
          )}

          {(snap.mode === 'playing' || snap.mode === 'paused') && (
            <button
              type="button"
              onClick={() => engineRef.current?.togglePause()}
              className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-white hover:bg-[#F4F8F7] text-[#263D45] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Pause className="w-4 h-4" />
              <span>{snap.mode === 'paused' ? 'Продолжить' : 'Пауза'}</span>
            </button>
          )}

          {snap.mode !== 'menu' && !neutralTestMode && (
            <button
              type="button"
              onClick={() => {
                setLevelSelectOpen(false);
                engineRef.current?.returnToMenu();
              }}
              className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-white hover:bg-[#F4F8F7] text-[#4C656C] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Вернуться на стартовый экран</span>
            </button>
          )}

          {hasMultipleLevels && (
            <button
              type="button"
              data-testid="stage-level-select-btn"
              onClick={() => {
                setLevelSelectContext(snap.mode === 'menu' ? 'menu' : 'ingame');
                setLevelSelectOpen(true);
              }}
              className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#20B5A7]/50 bg-[#EAF8F6] hover:bg-[#D8F2EE] text-[#116E67] font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Выбор уровня</span>
            </button>
          )}
        </div>

        {allowDebugToggles && !neutralTestMode && !isFullscreenPlay && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowSafeZones((v) => !v)}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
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
              className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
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
      )}

      {/* Visible-viewport pinned level select button during full-bleed menu cover */}
      {(fillContainer || standaloneFullscreen) &&
        snap.mode === 'menu' &&
        hasMultipleLevels &&
        !introScreenOpen &&
        !missionBriefingOpen &&
        !levelSelectOpen && (
          <div className="pointer-events-auto absolute top-3 right-3.5 z-30">
            <button
              type="button"
              data-testid="menu-level-select-btn"
              onClick={() => {
                setLevelSelectContext('menu');
                setLevelSelectOpen(true);
              }}
              style={
                prototypeMode
                  ? {
                      background: '#E2E8F0',
                      color: '#0F172A',
                      border: '2px solid #64748B',
                      fontFamily: 'Onest, sans-serif',
                    }
                  : {
                      background: uiTokens.panelBg,
                      color: uiTokens.panelText,
                      border: `2px solid ${uiTokens.accentColor}`,
                      boxShadow: '0 8px 22px rgba(0,0,0,0.32)',
                      fontFamily: 'Rubik, Onest, sans-serif',
                    }
              }
              className={
                prototypeMode
                  ? 'px-3 py-1.5 rounded-md text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer'
                  : 'px-3.5 py-1.5 rounded-2xl text-[11px] sm:text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-transform hover:scale-[1.03] active:scale-[0.98]'
              }
            >
              <Layers className="w-3.5 h-3.5" style={{ color: prototypeMode ? '#334155' : uiTokens.accentColor }} />
              <span>Выбор уровня ({cfg.levels.length})</span>
            </button>
          </div>
        )}

      {/* 16:9 Canvas Stage */}
      <div
        ref={stageRef}
        style={
          fillContainer && fillStageBox
            ? { width: `${fillStageBox.width}px`, height: `${fillStageBox.height}px` }
            : undefined
        }
        className={
          fillContainer
            ? `relative z-10 shrink-0 overflow-hidden select-none ${
                prototypeMode ? 'bg-[#091318]' : 'bg-transparent'
              }`
            : standaloneFullscreen
              ? `relative z-10 aspect-video w-[min(100vw,calc(100dvh*16/9))] h-[min(100dvh,calc(100vw*9/16))] max-w-full max-h-full overflow-hidden select-none ${
                  prototypeMode ? 'bg-[#091318]' : 'bg-transparent'
                }`
              : editorPlaytestMinimal
                ? 'relative aspect-video w-full max-w-[min(98vw,calc((100dvh-28px)*16/9))] rounded-2xl overflow-hidden border border-white/15 bg-[#1D2D34] shadow-2xl select-none'
                : isFullscreenPlay
                  ? 'relative aspect-video w-full max-w-[min(96vw,calc((100dvh-130px)*16/9))] rounded-2xl overflow-hidden border-2 border-white/25 bg-[#1D2D34] shadow-2xl select-none'
                  : 'relative aspect-video w-full rounded-2xl overflow-hidden border-2 border-[#DFE9E7] bg-[#1D2D34] shadow-md select-none'
        }
      >
        {editorPlaytestMinimal && onExitEditorPlaytest && (snap.mode === 'playing' || snap.mode === 'paused') && (
          <div className="absolute bottom-3 right-3 z-25 flex items-center gap-1.5">
            {hasMultipleLevels && (
              <button
                type="button"
                data-testid="playtest-level-select-btn"
                onClick={() => {
                  setLevelSelectContext('ingame');
                  setLevelSelectOpen(true);
                }}
                className="min-h-[34px] px-3 py-1.5 rounded-xl bg-slate-950/78 hover:bg-slate-900/95 border border-white/25 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer backdrop-blur-xs shadow-lg"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Уровни</span>
              </button>
            )}
            {allowDebugToggles && (
              <button
                type="button"
                data-testid="playtest-hitboxes-btn"
                onClick={() => setShowHitboxes((v) => !v)}
                className={`min-h-[34px] px-3 py-1.5 rounded-xl border text-xs font-extrabold cursor-pointer backdrop-blur-xs shadow-lg ${
                  showHitboxes
                    ? 'bg-[#FFF3EF] border-[#F28C69] text-[#B54325]'
                    : 'bg-slate-950/78 hover:bg-slate-900/95 border-white/25 text-white/90'
                }`}
              >
                Хитбоксы
              </button>
            )}
            <button
              type="button"
              data-testid="exit-playtest-btn"
              onClick={onExitEditorPlaytest}
              title="Выйти из теста (Esc)"
              className="min-h-[34px] px-3 py-1.5 rounded-xl bg-slate-950/78 hover:bg-slate-900/95 border border-white/25 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer backdrop-blur-xs shadow-lg"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              <span>Выйти из теста</span>
            </button>
          </div>
        )}
        <canvas
          ref={canvasRef}
          width={LOGICAL_STAGE_WIDTH}
          height={LOGICAL_STAGE_HEIGHT}
          tabIndex={0}
          onPointerDown={() => canvasRef.current?.focus({ preventScroll: true })}
          style={
            (fillContainer || standaloneFullscreen) &&
            !prototypeMode &&
            containerAspect === 'wider' &&
            snap.mode !== 'menu' &&
            !introScreenOpen &&
            effectiveBgFit === 'cover-bleed'
              ? {
                  maskImage:
                    'linear-gradient(to right, transparent 0px, black 18px, black calc(100% - 18px), transparent 100%)',
                  WebkitMaskImage:
                    'linear-gradient(to right, transparent 0px, black 18px, black calc(100% - 18px), transparent 100%)',
                }
              : undefined
          }
          className={`w-full h-full block object-contain touch-none select-none outline-none focus-visible:ring-2 focus-visible:ring-[#20B5A7] ${
            (fillContainer || standaloneFullscreen) && !prototypeMode && introScreenOpen && snap.mode === 'menu'
              ? 'opacity-0 pointer-events-none'
              : ''
          }`}
        />

        {/* Safe zone guidelines in menu edit mode */}
        {snap.mode === 'menu' && showSafeZones && (
          <div
            className="pointer-events-none absolute border-2 border-dashed border-white/45 rounded-xl z-10"
            style={{
              left: `${(40 / LOGICAL_STAGE_WIDTH) * 100}%`,
              top: `${(32 / LOGICAL_STAGE_HEIGHT) * 100}%`,
              right: `${(40 / LOGICAL_STAGE_WIDTH) * 100}%`,
              bottom: `${(32 / LOGICAL_STAGE_HEIGHT) * 100}%`,
            }}
          />
        )}

        {/* Loading Artwork Indicator (no silent gradient masking) */}
        {isArtworkLoading && (
          <div className="pointer-events-none absolute top-3 right-3 z-20 px-3 py-1.5 rounded-xl bg-[#142228]/85 text-white text-[11px] font-bold inline-flex items-center gap-1.5">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#7AE4D9]" />
            <span>Подключаем цельную заставку...</span>
          </div>
        )}

        {/* Explicit Error Overlay on Menu instead of wrong pale fallback */}
        {snap.mode === 'menu' && hasArtworkError && (
          <div className="absolute inset-0 z-25 bg-[#1B2C33]/90 text-white flex flex-col items-center justify-center p-5 text-center gap-2.5">
            <AlertTriangle className="w-8 h-8 text-[#F28C69]" />
            <div className="font-display font-extrabold text-base">
              Не удалось подключить заставку
            </div>
            <p className="text-xs text-[#D7ECE9] max-w-sm">
              {missingUserAssets.length > 0
                ? `В хранилище не найден ${missingUserAssets.join(', ')}. Попробуй переподключить или выбрать заставку заново.`
                : 'Картинка стартовой сцены не загрузилась в игровой Canvas.'}
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleRetryConnect}
                className="px-4 py-1.5 rounded-xl bg-white text-[#263D45] text-xs font-extrabold cursor-pointer"
              >
                Повторить подключение
              </button>
              {onReturnToArtwork && (
                <button
                  type="button"
                  onClick={onReturnToArtwork}
                  className="px-4 py-1.5 rounded-xl bg-[#F3C54A] text-[#263D45] text-xs font-extrabold cursor-pointer"
                >
                  Вернуться к изображению
                </button>
              )}
            </div>
          </div>
        )}

        {/* Start Screen HTML Button inside 960x540 Scaled Layer (hidden while external intro backdrop renders) */}
        {snap.mode === 'menu' && !((fillContainer || standaloneFullscreen) && !prototypeMode && introScreenOpen) && (() => {
          const halfBtnW = btnMetrics.estimatedWidth / 2;
          const halfBtnH = btnMetrics.estimatedHeight / 2;
          const minBx = Math.min(LOGICAL_STAGE_WIDTH / 2, cropXLogical + halfBtnW + 14);
          const maxBx = Math.max(LOGICAL_STAGE_WIDTH / 2, LOGICAL_STAGE_WIDTH - cropXLogical - halfBtnW - 14);
          const minBy = Math.min(LOGICAL_STAGE_HEIGHT / 2, cropYLogical + halfBtnH + 12);
          const maxBy = Math.max(LOGICAL_STAGE_HEIGHT / 2, LOGICAL_STAGE_HEIGHT - cropYLogical - halfBtnH - 12);
          const safeBtnCx = Math.round(Math.max(minBx, Math.min(maxBx, zones.buttonCenterX)));
          const safeBtnCy = Math.round(Math.max(minBy, Math.min(maxBy, zones.buttonCenterY)));
          return (
          <div
            className="pointer-events-none absolute top-0 left-0 z-10"
            style={{
              width: `${LOGICAL_STAGE_WIDTH}px`,
              height: `${LOGICAL_STAGE_HEIGHT}px`,
              transform: `scale(${stageScale})`,
              transformOrigin: 'top left',
            }}
          >
            <div
              className="pointer-events-auto"
              style={{
                position: 'absolute',
                left: `${safeBtnCx}px`,
                top: `${safeBtnCy}px`,
                transform: 'translate(-50%, -50%)',
                transformOrigin: 'center center',
              }}
            >
              <div
                style={{
                  transform: `scale(${btnMetrics.scale})`,
                  transformOrigin: zones.buttonSlotStyle.transformOrigin,
                }}
              >
                <button
                  type="button"
                  onClick={() => handleLaunch(0)}
                  style={
                    prototypeMode
                      ? {
                          backgroundColor: '#14B8A6',
                          color: '#FFFFFF',
                          fontSize: '20px',
                          lineHeight: '1.2',
                          padding: '12px 28px',
                          borderRadius: '6px',
                          border: '2px solid #0F766E',
                          fontFamily: 'Onest, sans-serif',
                          fontWeight: 700,
                        }
                      : {
                          backgroundColor: btnMetrics.bg,
                          color: btnMetrics.fg,
                          fontSize: `${btnMetrics.fontSizePx}px`,
                          lineHeight: '1.2',
                          padding: btnMetrics.paddingCss,
                          maxWidth: `${btnMetrics.maxWidthPx}px`,
                          borderRadius: `${btnMetrics.radiusPx}px`,
                          border: btnMetrics.borderCss,
                          boxShadow: btnMetrics.boxShadowCss,
                          fontFamily: 'Rubik, Onest, sans-serif',
                          fontWeight: 800,
                          whiteSpace: 'normal',
                          textAlign: 'center',
                          overflowWrap: 'anywhere',
                        }
                  }
                  className="cursor-pointer transition-[filter,transform] hover:brightness-105 active:translate-y-[3px]"
                >
                  {prototypeMode ? 'Запустить блоки' : sc.buttonText || 'Начать игру'}
                </button>
              </div>
            </div>

            {!(fillContainer || standaloneFullscreen) &&
              hasMultipleLevels &&
              !introScreenOpen &&
              !missionBriefingOpen &&
              !levelSelectOpen && (
                <div
                  className="pointer-events-auto"
                  style={{ position: 'absolute', top: '16px', right: '20px' }}
                >
                <button
                  type="button"
                  data-testid="menu-level-select-btn"
                  onClick={() => {
                    setLevelSelectContext('menu');
                    setLevelSelectOpen(true);
                  }}
                  style={
                    prototypeMode
                      ? {
                          background: '#E2E8F0',
                          color: '#0F172A',
                          border: '2px solid #64748B',
                          fontFamily: 'Onest, sans-serif',
                        }
                      : {
                          background: uiTokens.panelBg,
                          color: uiTokens.panelText,
                          border: `2px solid ${uiTokens.accentColor}`,
                          boxShadow: '0 8px 22px rgba(0,0,0,0.32)',
                          fontFamily: 'Rubik, Onest, sans-serif',
                        }
                  }
                  className={
                    prototypeMode
                      ? 'px-3.5 py-1.5 rounded-md text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer'
                      : 'px-4 py-2 rounded-2xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-transform hover:scale-[1.03] active:scale-[0.98]'
                  }
                >
                  <Layers className="w-3.5 h-3.5" style={{ color: prototypeMode ? '#334155' : uiTokens.accentColor }} />
                  <span>Выбор уровня ({cfg.levels.length})</span>
                </button>
              </div>
            )}
          </div>
          );
        })()}

        {/* Portrait Mobile Landscape Recommendation Overlay */}
        {isPortraitMobile && !portraitDismissed && !suppressPortraitOverlay && (
          <div className="absolute inset-0 z-30 bg-[#1B2C33]/88 text-white flex flex-col items-center justify-center p-5 text-center gap-2.5">
            <Smartphone className="w-8 h-8 text-[#F3C54A] rotate-90" />
            <div className="font-display font-extrabold text-sm sm:text-base max-w-xs">
              Поверни телефон горизонтально, чтобы играть
            </div>
            <p className="text-[11px] text-[#D7ECE9] max-w-xs">
              Игра создана в широком формате 16:9 — в горизонтальном положении экран и прыжки удобнее.
            </p>
            <button
              type="button"
              onClick={() => setPortraitDismissed(true)}
              className="mt-1 px-4 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-xs font-bold text-white cursor-pointer"
            >
              Продолжить так
            </button>
          </div>
        )}

        {/* Unified Themed HUD + Pause/Victory/Defeat Overlays inside 960x540 Scaled Layer */}
        {!neutralTestMode && (
          <GameUiStageOverlay
            uiConfig={project.runnerGame.uiConfig}
            snap={snap}
            stageScale={stageScale}
            cropXLogical={cropXLogical}
            cropYLogical={cropYLogical}
            overlayModalScale={effectiveModalScale}
            levels={
              hasMultipleLevels
                ? cfg.levels.map((lvl, idx) => ({
                    id: lvl.id,
                    name: lvl.name || `Уровень ${idx + 1}`,
                  }))
                : undefined
            }
            suppressPauseOverlay={introScreenOpen || missionBriefingOpen || levelSelectOpen}
            neutralPrototypeMode={prototypeMode}
            onTogglePause={() => {
              engineRef.current?.togglePause();
              canvasRef.current?.focus({ preventScroll: true });
            }}
            onContinue={() => {
              engineRef.current?.togglePause();
              canvasRef.current?.focus({ preventScroll: true });
            }}
            onRestartLevel={() => {
              if (engineRef.current?.restartCurrentLevel) {
                engineRef.current.restartCurrentLevel();
              } else {
                engineRef.current?.startGame(snap.levelIndex);
              }
              canvasRef.current?.focus({ preventScroll: true });
            }}
            onNextLevel={() => {
              engineRef.current?.nextLevel();
              canvasRef.current?.focus({ preventScroll: true });
            }}
            onRestartGame={() => {
              engineRef.current?.startGame(previewTarget === 'level' ? activeLevelIndex : 0);
              canvasRef.current?.focus({ preventScroll: true });
            }}
            onReturnToMenu={() => {
              introVoice.stop();
              setIntroScreenOpen(false);
              setMissionBriefingOpen(false);
              setLevelSelectOpen(false);
              launchInProgressRef.current = false;
              engineRef.current?.returnToMenu();
            }}
            onOpenLevelSelect={
              hasMultipleLevels
                ? () => {
                    setLevelSelectContext(snap.mode === 'menu' ? 'menu' : 'ingame');
                    setLevelSelectOpen(true);
                  }
                : undefined
            }
            onExitEditorPlaytest={onExitEditorPlaytest}
          />
        )}

        {/* Cinematic Game Opening Story Screen (Main Menu PLAY -> Intro -> Mission Briefing -> Level 1) */}
        {introScreenOpen && snap.mode === 'menu' && (
          <GameIntroOverlay
            project={project}
            stageScale={stageScale}
            cropXLogical={cropXLogical}
            cropYLogical={cropYLogical}
            deviceMode={deviceMode}
            bgScale={introBgScale}
            bgFit={effectiveBgFit}
            edgeMarginPct={project.runnerGame?.display?.edgeMarginPct ?? 2}
            hideInternalBackdrop={Boolean((fillContainer || standaloneFullscreen) && !prototypeMode)}
            audioUrlMap={blobUrls}
            voicePreviewEnabled={introVoicePreviewEnabled}
            onSkip={() => openMissionBriefingOrStart(0)}
            onStartAdventure={() => openMissionBriefingOrStart(0)}
          />
        )}

        {/* Pre-Level "ТВОЯ МИССИЯ" Briefing Card */}
        {missionBriefingOpen && snap.mode === 'menu' && (
          <MissionBriefingOverlay
            project={project}
            levelIndex={briefingLevelIndex}
            stageScale={stageScale}
            onStart={() => commitStartLevel(briefingLevelIndex)}
            onSkip={() => commitStartLevel(briefingLevelIndex)}
          />
        )}

        {/* Level Select Modal inside 960x540 Scaled Layer */}
        {hasMultipleLevels && levelSelectOpen && (
          <div
            data-testid="level-select-modal"
            className="absolute top-0 left-0 z-35 pointer-events-auto flex items-center justify-center p-6"
            style={{
              width: `${LOGICAL_STAGE_WIDTH}px`,
              height: `${LOGICAL_STAGE_HEIGHT}px`,
              transform: `scale(${stageScale})`,
              transformOrigin: 'top left',
              background:
                'radial-gradient(circle at 50% 35%, rgba(16,44,52,0.74) 0%, rgba(10,22,28,0.9) 100%)',
            }}
          >
            <div
              className="w-full max-w-[680px] max-h-[470px] rounded-3xl p-5 flex flex-col gap-3.5 shadow-2xl"
              style={{
                background: uiTokens.panelBg,
                color: uiTokens.panelText,
                border: `2px solid ${uiTokens.accentColor}`,
              }}
            >
              <div
                className="flex items-start justify-between gap-3 pb-3"
                style={{ borderBottom: `1px solid ${uiTokens.secondaryBorder}` }}
              >
                <div>
                  <div
                    className="text-[11px] font-extrabold uppercase tracking-wider"
                    style={{ color: uiTokens.accentColor }}
                  >
                    Карта приключения
                  </div>
                  <h3 className="font-display font-extrabold text-2xl leading-tight mt-0.5">
                    Выбор уровня
                  </h3>
                </div>
                <button
                  type="button"
                  data-testid="close-level-select-btn"
                  onClick={() => setLevelSelectOpen(false)}
                  aria-label="Закрыть выбор уровня"
                  className="min-h-[34px] px-3 py-1 rounded-xl text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                  style={{
                    background: 'rgba(255,255,255,0.12)',
                    color: uiTokens.panelText,
                    border: `1px solid ${uiTokens.secondaryBorder}`,
                  }}
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Закрыть</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 overflow-y-auto pr-1">
                {cfg.levels.map((lvl, idx) => {
                  const goalLabel = describeLevelGoalForChild(
                    resolveLevelPrimaryGoal(lvl, cfg.gameRules),
                  );
                  const isCurrent = snap.mode !== 'menu' && snap.levelIndex === idx;
                  return (
                    <div
                      key={lvl.id || `level-opt-${idx}`}
                      data-testid={`level-select-item-${idx}`}
                      className="rounded-2xl p-3.5 flex flex-col justify-between gap-2.5"
                      style={{
                        background: isCurrent
                          ? 'rgba(32,181,167,0.16)'
                          : 'rgba(15,23,42,0.28)',
                        border: `1.5px solid ${isCurrent ? uiTokens.accentColor : uiTokens.secondaryBorder}`,
                      }}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="text-[11px] font-extrabold uppercase tracking-wider"
                            style={{ color: uiTokens.accentColor }}
                          >
                            Уровень {idx + 1}
                          </span>
                          {isCurrent && (
                            <span
                              className="px-2 py-0.5 rounded-full text-[10px] font-extrabold"
                              style={{
                                background: uiTokens.accentColor,
                                color: uiTokens.accentText,
                              }}
                            >
                              Сейчас открыт
                            </span>
                          )}
                        </div>
                        <div className="font-display font-extrabold text-base leading-snug">
                          {lvl.name || `Уровень ${idx + 1}`}
                        </div>
                        <p className="text-xs opacity-85 leading-snug">{goalLabel}</p>
                      </div>

                      <button
                        type="button"
                        data-testid={`level-select-play-${idx}`}
                        onClick={() => {
                          if (levelSelectContext === 'menu') {
                            openMissionBriefingOrStart(idx);
                          } else {
                            commitStartLevel(idx);
                          }
                        }}
                        className="w-full min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-transform hover:scale-[1.01]"
                        style={{
                          background: uiTokens.accentColor,
                          color: uiTokens.accentText,
                        }}
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>{isCurrent ? 'Пройти ещё раз' : 'Играть уровень'}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Touch & Keyboard Controls (hidden in minimal editor playtest, standalone fullscreen, or device mockup mode) */}
      {!editorPlaytestMinimal && !standaloneFullscreen && !hideBottomControls && (
      <div
        className={
          isFullscreenPlay
            ? 'w-full max-w-[min(96vw,calc((100dvh-130px)*16/9))] flex flex-wrap items-center justify-between gap-3 text-white'
            : 'flex flex-wrap items-center justify-between gap-3'
        }
      >
        <div className={isFullscreenPlay ? 'text-xs text-[#C7DCDD]' : 'text-xs text-[#667D82]'}>
          {isPlatformerMode ? (
            disableJump ? (
              <>
                Управление: <strong>A / D</strong> или <strong>← / →</strong> — движение вправо и влево ·{' '}
                <strong>P</strong> — пауза
              </>
            ) : (
              <>
                Управление: <strong>A / D</strong> или <strong>← / →</strong> — движение ·{' '}
                <strong>Пробел / ↑</strong> — прыжок
                {snap.hasHeroAttack && (
                  <>
                    {' '}· <strong>J / X / F</strong> — атака
                  </>
                )}{' '}
                · <strong>P</strong> — пауза
              </>
            )
          ) : (
            <>
              Управление: <strong>Пробел</strong>, <strong>Стрелка вверх</strong> или{' '}
              <strong>тап по экрану</strong> — прыжок · <strong>P</strong> — пауза
            </>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 ml-auto">
          {isPlatformerMode && (
            <>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  engineRef.current?.setControl?.('left', true);
                }}
                onPointerUp={() => engineRef.current?.setControl?.('left', false)}
                onPointerLeave={() => engineRef.current?.setControl?.('left', false)}
                onPointerCancel={() => engineRef.current?.setControl?.('left', false)}
                disabled={!isPlaying}
                className="min-h-[48px] min-w-[84px] px-4 py-2.5 rounded-2xl border border-[#BBD8D4] bg-white hover:bg-[#EAF8F6] disabled:opacity-45 text-[#1F373F] font-display font-extrabold text-sm touch-none select-none cursor-pointer shadow-sm whitespace-nowrap shrink-0"
              >
                ← Влево
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  engineRef.current?.setControl?.('right', true);
                }}
                onPointerUp={() => engineRef.current?.setControl?.('right', false)}
                onPointerLeave={() => engineRef.current?.setControl?.('right', false)}
                onPointerCancel={() => engineRef.current?.setControl?.('right', false)}
                disabled={!isPlaying}
                className="min-h-[48px] min-w-[84px] px-4 py-2.5 rounded-2xl border border-[#BBD8D4] bg-white hover:bg-[#EAF8F6] disabled:opacity-45 text-[#1F373F] font-display font-extrabold text-sm touch-none select-none cursor-pointer shadow-sm whitespace-nowrap shrink-0"
              >
                Вправо →
              </button>
            </>
          )}
          {!disableJump && (
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                engineRef.current?.jump();
              }}
              disabled={!isPlaying}
              className="min-h-[48px] px-7 py-2.5 rounded-2xl bg-[#20B5A7] hover:bg-[#168E86] disabled:opacity-45 text-white font-display font-extrabold text-sm touch-none select-none cursor-pointer shadow-sm whitespace-nowrap shrink-0"
            >
              {isPlatformerMode ? 'ПРЫЖОК' : 'ПРЫЖОК (Touch / Click)'}
            </button>
          )}
          {snap.hasHeroAttack && (
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                engineRef.current?.attack?.();
              }}
              disabled={!isPlaying}
              className="min-h-[48px] px-5 py-2.5 rounded-2xl bg-[#F28C69] hover:bg-[#E0744F] disabled:opacity-45 text-white font-display font-extrabold text-sm touch-none select-none cursor-pointer shadow-sm whitespace-nowrap shrink-0"
            >
              АТАКА
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              engineRef.current?.togglePause();
              canvasRef.current?.focus({ preventScroll: true });
            }}
            disabled={snap.mode !== 'playing' && snap.mode !== 'paused'}
            className="min-h-[48px] px-4 py-2.5 rounded-2xl border border-[#BBD8D4] bg-white hover:bg-[#F4F8F7] disabled:opacity-45 text-[#1F373F] font-display font-extrabold text-sm inline-flex items-center gap-1.5 touch-none select-none cursor-pointer shadow-sm whitespace-nowrap shrink-0"
          >
            <Pause className="w-4 h-4" />
            <span>{snap.mode === 'paused' ? 'Продолжить' : 'Пауза'}</span>
          </button>
        </div>
      </div>
      )}
    </div>
  );
}
