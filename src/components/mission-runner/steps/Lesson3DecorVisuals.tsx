import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Grid,
  HelpCircle,
  Layers,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { getBuiltinMeleeAudioMap, getBuiltinShootAudioMap } from '../../../audio/audioEngine';
import {
  getDefaultGroundRefForTheme,
  getDefaultPortalRefForTheme,
  getDefaultSurfaceTileRefForTheme,
  resolvePresetAssetDataUrl,
  resolvePresetAssetDataUrlAsync,
} from '../../../assets/starterLibrary';
import {
  createRunnerEngineInstance,
  type RunnerEngineInstance,
  type RunnerEngineSnapshot,
} from '../../../engine/gameRuntime';
import { LOGICAL_STAGE_HEIGHT, LOGICAL_STAGE_WIDTH } from '../../../engine/startScreenLayout';
import { getAllProjectBlobs } from '../../../storage/indexeddb';
import type {
  DecorPlacementMode,
  Project,
  RunnerGameConfig,
  TilemapCell,
} from '../../../types/project';
import { getBuiltinEnemyFrameRefs } from '../../../utils/enemySprites';
import { inferThemeIdFromWorld } from '../../../utils/levelEditorLibrary';
import { soundFx } from '../../../utils/soundFx';
import { SpriteImage } from '../../common/SpriteImage';

export function DecorPurposeCompareCards() {
  const [quizAnswer, setQuizAnswer] = useState<'pass' | 'block' | null>(null);

  return (
    <section
      data-testid="lesson3-decor-purpose-intro"
      className="rounded-3xl border border-[#DFE9E7] bg-white p-5 sm:p-6 space-y-4"
    >
      <div className="space-y-1.5">
        <div className="text-sm font-extrabold text-[#168E86]">
          Часть 1 · Назначение декора
        </div>
        <h3 className="font-display font-extrabold text-xl text-[#263D45]">
          Зачем нужен декор и чем он отличается от препятствия?
        </h3>
        <p className="text-[15px] sm:text-base text-[#4C656C] leading-relaxed">
          Декор украшает игровой мир и делает локацию живой. Но самое важное правило: декор
          никогда не перекрывает дорогу и не превращается в препятствие — герой свободно проходит
          мимо него!
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-[#20B5A7]/50 bg-[#F0FBF9] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-block px-2.5 py-0.5 rounded-lg bg-[#20B5A7] text-white text-xs font-extrabold">
              Слой декора
            </span>
            <span className="text-xs font-bold text-[#168E86]">Прозрачен для движения</span>
          </div>
          <div className="aspect-video rounded-xl border border-[#B7D1CD] bg-white overflow-hidden">
            <SpriteImage
              spriteKey="decor-compare-decor"
              alt="Один и тот же объект как декор: герой свободно проходит мимо"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="space-y-1">
            <div className="font-display font-extrabold text-base text-[#263D45]">
              Украшение без столкновений
            </div>
            <p className="text-sm text-[#4C656C] leading-snug">
              Кристалл, куст или колонна стоят на слое декора: герой пробегает мимо, не упирается и
              не теряет скорость.
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-[#F28C69]/60 bg-[#FFF8F6] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-block px-2.5 py-0.5 rounded-lg bg-[#E1583E] text-white text-xs font-extrabold">
              Твёрдый блок / препятствие
            </span>
            <span className="text-xs font-bold text-[#B54325]">Блокирует путь</span>
          </div>
          <div className="aspect-video rounded-xl border border-[#F28C69]/40 bg-white overflow-hidden">
            <SpriteImage
              spriteKey="decor-compare-obstacle"
              alt="Тот же объект как препятствие: останавливает героя и мешает пути"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="space-y-1">
            <div className="font-display font-extrabold text-base text-[#263D45]">
              Стена или ловушка на пути
            </div>
            <p className="text-sm text-[#4C656C] leading-snug">
              Если тот же объект поставить как препятствие, игрок упрётся в него или споткнётся.
              Поэтому украшения всегда ставятся на отдельный слой декора.
            </p>
          </div>
        </div>
      </div>

      {/* Pedagogical micro-check */}
      <div className="rounded-2xl border border-[#DFE9E7] bg-[#F4F8F7] p-4 space-y-2.5">
        <div className="inline-flex items-center gap-2 font-display font-extrabold text-[15px] text-[#263D45]">
          <HelpCircle className="w-4 h-4 text-[#168E86] shrink-0" />
          <span>
            Проверь себя: если поставить красивый фонарь или дерево на слой декора, сможет ли герой
            пробежать мимо без остановки?
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              soundFx.playSuccess();
              setQuizAnswer('pass');
            }}
            className={`min-h-[40px] px-4 py-2 rounded-xl border text-sm font-bold cursor-pointer transition-colors ${
              quizAnswer === 'pass'
                ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
            }`}
          >
            Да, декор не мешает движению
          </button>
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setQuizAnswer('block');
            }}
            className={`min-h-[40px] px-4 py-2 rounded-xl border text-sm font-bold cursor-pointer transition-colors ${
              quizAnswer === 'block'
                ? 'bg-[#FFF3EF] border-[#F28C69] text-[#B54325]'
                : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#F28C69]'
            }`}
          >
            Нет, герой упрётся в него как в стену
          </button>
        </div>
        {quizAnswer && (
          <div
            className={`p-3 rounded-xl border text-sm leading-relaxed ${
              quizAnswer === 'pass'
                ? 'bg-[#EAF8F6] border-[#20B5A7]/50 text-[#135954]'
                : 'bg-[#FFFDF4] border-[#F3C54A] text-[#5C4408]'
            }`}
          >
            {quizAnswer === 'pass' ? (
              <span>
                <strong>Точно!</strong> Декор живёт на отдельном слое без столкновений — он делает
                мир красивым и оставляет дорогу свободной.
              </span>
            ) : (
              <span>
                <strong>Не совсем!</strong> В стену упираются только твёрдые блоки и платформы.
                Декор пропускает героя свободно!
              </span>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

interface DecorTestMiniStageProps {
  project: Project;
  decorRef?: string;
  decorTitle: string;
  decorPlacement: DecorPlacementMode;
  onChangeDecorPlacement?: (placement: DecorPlacementMode) => void;
  onTestedOnGrid?: () => void;
}

const PLACEMENT_OPTIONS: Array<{ id: DecorPlacementMode; label: string }> = [
  { id: 'ground', label: 'На земле' },
  { id: 'platform', label: 'На платформе' },
  { id: 'floating', label: 'В воздухе' },
  { id: 'background', label: 'На заднем плане' },
];

export function DecorTestMiniStage({
  project,
  decorRef,
  decorTitle,
  decorPlacement,
  onChangeDecorPlacement,
  onTestedOnGrid,
}: DecorTestMiniStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<RunnerEngineInstance | null>(null);
  const testedReportedRef = useRef(false);
  const hasMountedConfigEffectRef = useRef(false);

  const [blobUrls, setBlobUrls] = useState<Record<string, string>>({});
  const [presetUrls, setPresetUrls] = useState<Record<string, string>>({});
  const blobCacheRef = useRef<{ projectId: string; map: Record<string, string> }>({
    projectId: '',
    map: {},
  });

  const [snap, setSnap] = useState<RunnerEngineSnapshot | null>(null);
  const [showGridGuide, setShowGridGuide] = useState(true);
  const [passedDecor, setPassedDecor] = useState(false);

  const latestDecorPropsRef = useRef({
    decorRef,
    onTestedOnGrid,
  });
  latestDecorPropsRef.current = {
    decorRef,
    onTestedOnGrid,
  };

  const activeThemeId =
    project.runnerGame.levels[0]?.themeId ||
    inferThemeIdFromWorld(project.gameBrief.world || '');

  const assetIdsSignature = useMemo(
    () => project.assets.map((a) => `${a.assetId}:${a.size}:${a.createdAt}`).join('|'),
    [project.assets],
  );

  // Load project blobs so hero & uploaded decor PNG render inside the real canvas grid
  useEffect(() => {
    let active = true;
    getAllProjectBlobs(project.projectId)
      .then((records) => {
        if (!active) return;
        const prevMap = blobCacheRef.current.map;
        const nextMap: Record<string, string> = {};
        const keepKeys = new Set<string>();
        for (const r of records) {
          const key = `blob:${r.assetId}`;
          keepKeys.add(key);
          nextMap[key] = prevMap[key] || URL.createObjectURL(r.blob);
        }
        for (const [k, u] of Object.entries(prevMap)) {
          if (!keepKeys.has(k)) URL.revokeObjectURL(u);
        }
        blobCacheRef.current = { projectId: project.projectId, map: nextMap };
        setBlobUrls(nextMap);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [project.projectId, assetIdsSignature]);

  useEffect(() => {
    return () => {
      Object.values(blobCacheRef.current.map).forEach((u) => URL.revokeObjectURL(u));
      blobCacheRef.current = { projectId: '', map: {} };
    };
  }, []);

  const miniConfig = useMemo<RunnerGameConfig>(() => {
    const baseCfg = project.runnerGame;
    const baseLvl = baseCfg.levels[0];
    const theme = baseLvl?.themeId || activeThemeId;
    const surfaceSet = getDefaultSurfaceTileRefForTheme(theme);
    const groundTileRef =
      baseLvl?.tilemap?.cells.find((c) => c.kind === 'solid')?.ref ||
      surfaceSet.topRef ||
      'preset:tile:grass';
    const bgRef = baseLvl?.backgroundRef || `preset:bg:${theme}-1`;
    const portalRef = baseLvl?.portalRef || getDefaultPortalRefForTheme(theme);
    const groundRef = baseLvl?.groundRef || getDefaultGroundRefForTheme(theme);

    const cols = 21;
    const rows = 12;
    const cells: TilemapCell[] = [];
    for (let c = 0; c < cols; c++) {
      cells.push({
        col: c,
        row: 10,
        ref: groundTileRef,
        category: 'surface',
        kind: 'solid',
      });
      cells.push({
        col: c,
        row: 11,
        ref: surfaceSet.fillRef || groundTileRef,
        category: 'surface',
        kind: 'solid',
      });
    }
    // Optional upper platform so 'platform' placement also sits right on a real grid surface
    for (let c = 11; c <= 14; c++) {
      cells.push({
        col: c,
        row: 8,
        ref: groundTileRef,
        category: 'platform',
        kind: 'solid',
      });
    }

    const decorCells: TilemapCell[] = [];
    if (decorRef) {
      if (decorPlacement === 'platform') {
        decorCells.push({
          col: 12,
          row: 7,
          ref: decorRef,
          category: 'decor',
          kind: 'decor',
          decorPlacement,
        });
        decorCells.push({
          col: 7,
          row: 9,
          ref: decorRef,
          category: 'decor',
          kind: 'decor',
          decorPlacement: 'ground',
        });
      } else if (decorPlacement === 'floating') {
        decorCells.push({
          col: 7,
          row: 7,
          ref: decorRef,
          category: 'decor',
          kind: 'decor',
          decorPlacement,
        });
      } else {
        decorCells.push({
          col: 7,
          row: 9,
          ref: decorRef,
          category: 'decor',
          kind: 'decor',
          decorPlacement,
        });
        decorCells.push({
          col: 12,
          row: 7,
          ref: decorRef,
          category: 'decor',
          kind: 'decor',
          decorPlacement,
        });
      }
    }

    const curSettings = decorRef ? baseCfg.objectSettings?.[decorRef] : undefined;

    const stagePrimaryGoal = {
      type: 'portal' as const,
      label: 'Пройти мимо декора до портала',
      reachPortal: true,
      collectKey: false,
    };

    return {
      ...baseCfg,
      gameplayMode: 'platformer',
      audio: {
        ...baseCfg.audio,
        menuMusicId: 'none',
        gameplayMusicId: 'none',
        atmosphereId: 'none',
      },
      gameRules: {
        goalTemplateId: 'portal',
        goalTargetCount: 0,
        timerMode: 'off',
        timerSeconds: 0,
        timeUpOutcome: 'retry',
        bonusRuleId: 'none',
        levelClearBonusPoints: 0,
        primaryGoal: stagePrimaryGoal,
        bonusGoals: [],
      },
      objectSettings: {
        ...(baseCfg.objectSettings || {}),
        ...(decorRef
          ? {
              [decorRef]: {
                ...curSettings,
                title: decorTitle || curSettings?.title || 'Декор',
                decorPlacement,
              },
            }
          : {}),
      },
      levels: [
        {
          id: 'decor-mini-test',
          name: 'Проверка декора на сетке',
          themeId: theme,
          gameplayMode: 'platformer',
          backgroundRef: bgRef,
          groundRef,
          portalRef,
          groundColor: baseLvl?.groundColor || '#3E6B48',
          groundAccentColor: baseLvl?.groundAccentColor || '#66B05E',
          obstacleRefs: [],
          collectibleRefs: [],
          enemyRefs: [],
          speedPreset: 'normal',
          jumpPreset: baseLvl?.jumpPreset || 'standard',
          durationSeconds: 30,
          density: 'low',
          pattern: 'classic',
          targetScore: 0,
          collectiblePoints: 5,
          primaryGoal: stagePrimaryGoal,
          tilemap: {
            cols,
            rows,
            tileSize: 45,
            cells,
            decorCells,
            spawn: { col: 2, row: 9 },
            portal: { col: 18, row: 9 },
          },
        },
      ],
    };
  }, [project.runnerGame, activeThemeId, decorRef, decorTitle, decorPlacement]);

  useEffect(() => {
    let active = true;
    const lvl = miniConfig.levels[0];
    const ch = miniConfig.character;
    const rawRefs = [
      ch.gameplay?.projectileSpriteRef,
      ...Object.values(ch.poses),
      ...(ch.idleFrames || []),
      ...(ch.runFrames || []),
      ...(ch.jumpFrames || []),
      ...(ch.fallFrames || []),
      ...(ch.attackFrames || []),
      ...(ch.hitFrames || ch.hurtFrames || []),
      ...(ch.deathFrames || []),
      lvl.backgroundRef,
      lvl.groundRef,
      lvl.portalRef,
      ...(lvl.tilemap?.cells.map((c) => c.ref) || []),
    ];
    const expanded = rawRefs.flatMap((r) => {
      if (!r || !r.startsWith('preset:enemy:')) return [];
      const f = getBuiltinEnemyFrameRefs(r);
      return f ? [...f.idle, ...f.run, ...f.attack, ...f.hit, ...f.death] : [];
    });
    const presetRefs = Array.from(
      new Set([...rawRefs, ...expanded].filter((r): r is string => Boolean(r && r.startsWith('preset:')))),
    );
    if (!presetRefs.length) return;
    Promise.all(
      presetRefs.map(async (r) => [r, await resolvePresetAssetDataUrlAsync(r)] as const),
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
  }, [miniConfig]);

  const assetUrlMap = useMemo(() => {
    const map: Record<string, string> = { ...blobUrls };
    const lvl = miniConfig.levels[0];
    const ch = miniConfig.character;
    const refs = [
      ...Object.values(ch.poses),
      ...(ch.idleFrames || []),
      ...(ch.runFrames || []),
      ...(ch.jumpFrames || []),
      ...(ch.fallFrames || []),
      lvl.backgroundRef,
      lvl.groundRef,
      lvl.portalRef,
      ...(lvl.tilemap?.cells.map((c) => c.ref) || []),
    ];
    for (const ref of refs) {
      if (ref && ref.startsWith('preset:')) {
        map[ref] = presetUrls[ref] || resolvePresetAssetDataUrl(ref);
      }
    }
    return map;
  }, [blobUrls, presetUrls, miniConfig]);

  const audioMap = useMemo(
    () => ({
      ...getBuiltinShootAudioMap(),
      ...getBuiltinMeleeAudioMap(),
      ...blobUrls,
    }),
    [blobUrls],
  );

  useEffect(() => {
    if (!canvasRef.current) return;
    const engine = createRunnerEngineInstance({
      canvas: canvasRef.current,
      config: miniConfig,
      assetUrls: assetUrlMap,
      customAudioData: audioMap,
      initialState: 'playing',
      initialLevelIndex: 0,
      useExternalThemedHud: true,
      requireFocusForKeyboard: true,
      onStateChange: (nextSnap) => {
        setSnap(nextSnap);
        const { decorRef: curDecorRef, onTestedOnGrid: reportTested } =
          latestDecorPropsRef.current;
        // Decor placed around col 7 (~35% progress) -> confirm free passage!
        if (
          curDecorRef &&
          (nextSnap.progress >= 0.34 ||
            nextSnap.mode === 'victory' ||
            nextSnap.mode === 'levelComplete')
        ) {
          setPassedDecor(true);
          if (!testedReportedRef.current) {
            testedReportedRef.current = true;
            reportTested?.();
          }
        }
      },
    });
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.projectId]);

  useEffect(() => {
    engineRef.current?.updateConfig(miniConfig, assetUrlMap, audioMap);
  }, [miniConfig, assetUrlMap, audioMap]);

  useEffect(() => {
    if (!hasMountedConfigEffectRef.current) {
      hasMountedConfigEffectRef.current = true;
      return;
    }
    setPassedDecor(false);
    testedReportedRef.current = false;
    if (engineRef.current) {
      engineRef.current.updateConfig(miniConfig, assetUrlMap, audioMap);
      engineRef.current.startGame(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [decorRef, decorPlacement]);

  const handleStartOrRestart = () => {
    soundFx.playClick();
    setPassedDecor(false);
    engineRef.current?.startGame(0);
    canvasRef.current?.focus({ preventScroll: true });
  };

  const ensurePlayingThenControl = (dir: 'left' | 'right', active: boolean) => {
    if (active) {
      canvasRef.current?.focus({ preventScroll: true });
      if (snap?.mode === 'paused') {
        engineRef.current?.togglePause();
      } else if (snap?.mode !== 'playing') {
        setPassedDecor(false);
        engineRef.current?.startGame(0);
      }
    }
    engineRef.current?.setControl?.(dir, active);
  };

  const ensurePlayingThenJump = () => {
    canvasRef.current?.focus({ preventScroll: true });
    if (snap?.mode === 'paused') {
      engineRef.current?.togglePause();
    } else if (snap?.mode !== 'playing') {
      setPassedDecor(false);
      engineRef.current?.startGame(0);
    }
    engineRef.current?.jump();
  };

  const isPlaying = !snap || snap.mode === 'playing';
  const isFinished = snap?.mode === 'victory' || snap?.mode === 'levelComplete';

  return (
    <section
      data-testid="lesson3-decor-mini-stage"
      className="rounded-3xl border border-[#DFE9E7] bg-white p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="text-sm font-extrabold text-[#168E86]">
            Часть 4 · Проверка на сетке уровня
          </div>
          <h3 className="font-display font-extrabold text-xl text-[#263D45]">
            Посмотри, как твой декор смотрится на уровне!
          </h3>
          <p className="text-[15px] text-[#4C656C] leading-snug">
            Проведи героя мимо твоего декора и убедись, что масштаб подходит к миру, а столкновений
            нет.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowGridGuide((v) => !v)}
            className={`min-h-[42px] px-3.5 py-2 rounded-xl border text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer ${
              showGridGuide
                ? 'bg-[#EAF8F6] border-[#20B5A7]/60 text-[#135954]'
                : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#4C656C]'
            }`}
          >
            <Grid className="w-4 h-4" />
            <span>{showGridGuide ? 'Сетка: вкл' : 'Сетка: выкл'}</span>
          </button>

          <button
            type="button"
            onClick={handleStartOrRestart}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-[#DFE9E7] bg-[#F4F8F7] hover:border-[#20B5A7] hover:bg-[#EAF8F6] text-sm font-extrabold text-[#263D45] inline-flex items-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4 text-[#168E86]" />
            <span>{isPlaying || isFinished ? 'Пройти ещё раз' : 'Запустить проверку'}</span>
          </button>
        </div>
      </div>

      {!decorRef && (
        <div className="p-3.5 rounded-2xl bg-[#FFFDF4] border border-[#F3C54A]/80 text-sm text-[#5C4408] flex items-start gap-2.5">
          <Sparkles className="w-4 h-4 text-[#D98B14] shrink-0 mt-0.5" />
          <span>
            <strong>Сцена на сетке уже готова.</strong> Как только загрузишь свой прозрачный PNG
            декора в части 3, он автоматически появится прямо на этих клетках.
          </span>
        </div>
      )}

      <div className="space-y-3">
          {/* Layer info + placement preview switcher */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[#F4F8F7] border border-[#DFE9E7]">
            <div className="flex flex-wrap items-center gap-3 text-sm font-bold text-[#263D45]">
              <span className="inline-flex items-center gap-1.5 text-[#168E86]">
                <Layers className="w-4 h-4" />
                <span>Слой: Декор</span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#135954]">
                <ShieldCheck className="w-4 h-4 text-[#20B5A7]" />
                <span>Коллизия: нет (проход свободен)</span>
              </span>
            </div>

            {onChangeDecorPlacement && (
              <div className="flex flex-wrap items-center gap-1.5">
                {PLACEMENT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      onChangeDecorPlacement(opt.id);
                    }}
                    className={`min-h-[34px] px-3 py-1 rounded-xl border text-xs font-extrabold cursor-pointer transition-colors ${
                      decorPlacement === opt.id
                        ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                        : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Canvas stage with optional subtle tile-grid overlay */}
          <div className="relative rounded-2xl overflow-hidden border border-[#DFE9E7] bg-[#0F172A]">
            <canvas
              ref={canvasRef}
              tabIndex={0}
              width={LOGICAL_STAGE_WIDTH}
              height={LOGICAL_STAGE_HEIGHT}
              className="w-full h-auto block aspect-video outline-none cursor-pointer"
              onClick={() => {
                if (!isPlaying) handleStartOrRestart();
              }}
            />

            {showGridGuide && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-25"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, rgba(255,255,255,0.45) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.45) 1px, transparent 1px)',
                  backgroundSize: '4.6875% 8.3333%',
                }}
              />
            )}

            {!isPlaying && (
              <div className="absolute inset-0 bg-[#0F172A]/45 backdrop-blur-[1px] flex flex-col items-center justify-center p-4 text-center gap-3">
                <div className="px-4 py-2.5 rounded-2xl bg-white/95 border border-[#DFE9E7] shadow-sm max-w-md space-y-1">
                  <div className="font-display font-extrabold text-base text-[#263D45]">
                    {isFinished
                      ? 'Проверка пройдена! Декор не мешает герою.'
                      : `Проверка декора «${decorTitle}»`}
                  </div>
                  <p className="text-sm text-[#4C656C]">
                    {isFinished
                      ? 'Можешь протестировать ещё раз или поменять положение на сетке.'
                      : 'Нажми «Запустить» и пробеги героем прямо мимо своего декора.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleStartOrRestart}
                  className="min-h-[46px] px-6 py-2.5 rounded-2xl bg-[#20B5A7] hover:bg-[#168E86] text-white font-display font-extrabold text-base inline-flex items-center gap-2 shadow-md cursor-pointer"
                >
                  {isFinished ? <RotateCcw className="w-5 h-5" /> : <Play className="w-5 h-5" />}
                  <span>{isFinished ? 'Пройти ещё раз' : 'Запустить проверку'}</span>
                </button>
              </div>
            )}
          </div>

          {passedDecor && (
            <div
              data-testid="lesson3-decor-passed-banner"
              className="p-3.5 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/50 text-sm font-bold text-[#135954] flex items-center gap-2.5"
            >
              <CheckCircle2 className="w-5 h-5 text-[#168E86] shrink-0" />
              <span>
                Отлично! Герой свободно прошёл мимо декора «{decorTitle}» — столкновений нет, путь
                полностью открыт.
              </span>
            </div>
          )}

          {/* On-screen + keyboard controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onPointerDown={() => ensurePlayingThenControl('left', true)}
                onPointerUp={() => ensurePlayingThenControl('left', false)}
                onPointerLeave={() => ensurePlayingThenControl('left', false)}
                onPointerCancel={() => ensurePlayingThenControl('left', false)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] active:bg-[#EAF8F6] text-sm font-extrabold text-[#263D45] inline-flex items-center gap-1.5 select-none cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Влево</span>
              </button>
              <button
                type="button"
                onPointerDown={() => ensurePlayingThenControl('right', true)}
                onPointerUp={() => ensurePlayingThenControl('right', false)}
                onPointerLeave={() => ensurePlayingThenControl('right', false)}
                onPointerCancel={() => ensurePlayingThenControl('right', false)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] active:bg-[#EAF8F6] text-sm font-extrabold text-[#263D45] inline-flex items-center gap-1.5 select-none cursor-pointer"
              >
                <span>Вправо</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={ensurePlayingThenJump}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] active:scale-[0.98] text-white text-sm font-extrabold inline-flex items-center gap-1.5 select-none cursor-pointer"
              >
                <ArrowUp className="w-4 h-4" />
                <span>Прыжок</span>
              </button>
            </div>

            <div className="text-sm text-[#667D82] font-medium">
              Нажми на сцену или кнопки, чтобы управлять: ← → / A D и Пробел
            </div>
          </div>
        </div>
    </section>
  );
}
