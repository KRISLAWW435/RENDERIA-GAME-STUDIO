import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Heart,
  HelpCircle,
  KeyRound,
  Lock,
  Play,
  RotateCcw,
  Sparkles,
  Unlock,
  Zap,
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
import type { Project, RunnerGameConfig, TilemapCell } from '../../../types/project';
import { getBuiltinEnemyFrameRefs } from '../../../utils/enemySprites';
import type { SupportedBonusEffectId } from '../../../utils/lesson3Prompts';
import { inferThemeIdFromWorld } from '../../../utils/levelEditorLibrary';
import { soundFx } from '../../../utils/soundFx';

export function useResolvedPresetUrl(ref?: string): string {
  const [url, setUrl] = useState<string>(() =>
    ref && ref.startsWith('preset:') ? resolvePresetAssetDataUrl(ref) : '',
  );

  useEffect(() => {
    let active = true;
    if (!ref || !ref.startsWith('preset:')) {
      setUrl('');
      return;
    }
    setUrl(resolvePresetAssetDataUrl(ref));
    resolvePresetAssetDataUrlAsync(ref)
      .then((resolved) => {
        if (active && resolved) setUrl(resolved);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [ref]);

  return url;
}

export function BonusConceptCompareCards() {
  const coinUrl = useResolvedPresetUrl('preset:col:desert-coin');
  const decorUrl = useResolvedPresetUrl('preset:tile:decor-glow');
  const hazardUrl = useResolvedPresetUrl('preset:obs:forest-thorns');

  const [quizAnswer, setQuizAnswer] = useState<'yes' | 'no' | null>(null);

  const cards = [
    {
      id: 'bonus',
      badge: 'Бонус',
      title: 'Можно подобрать и получить награду',
      desc: 'Даёт очки, восстанавливает жизнь, ускоряет героя или открывает портал.',
      img: coinUrl,
      cardClass: 'bg-[#F0FBF9] border-[#20B5A7]/50',
      badgeClass: 'bg-[#20B5A7] text-white',
      ringClass: 'border-[#20B5A7]/40 bg-white',
    },
    {
      id: 'decor',
      badge: 'Декор',
      title: 'Украшает мир, без награды',
      desc: 'Оживляет уровень на фоне. Герой проходит мимо и ничего не подбирает.',
      img: decorUrl,
      cardClass: 'bg-[#F8FBFA] border-[#B7D1CD]',
      badgeClass: 'bg-[#4E7E4C] text-white',
      ringClass: 'border-[#B7D1CD] bg-white',
    },
    {
      id: 'hazard',
      badge: 'Опасность',
      title: 'Мешает или забирает жизнь',
      desc: 'Шипы, ловушки или бомбы, которых герой должен избегать на уровне.',
      img: hazardUrl,
      cardClass: 'bg-[#FFF5F2] border-[#F28C69]/60',
      badgeClass: 'bg-[#E1583E] text-white',
      ringClass: 'border-[#F28C69]/50 bg-white',
    },
  ];

  return (
    <section
      data-testid="lesson3-bonus-concept-intro"
      className="rounded-3xl border border-[#DFE9E7] bg-white p-5 sm:p-6 space-y-4"
    >
      <div className="space-y-1.5">
        <div className="text-sm font-extrabold text-[#168E86]">
          Что такое игровой бонус?
        </div>
        <p className="text-[15px] sm:text-base text-[#263D45] leading-relaxed">
          Бонус — это предмет, который игрок может подобрать и получить за это награду: очки,
          жизнь, ускорение или возможность открыть портал.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {cards.map((card) => (
          <div
            key={card.id}
            className={`rounded-2xl border p-4 flex items-start gap-3.5 ${card.cardClass}`}
          >
            <div
              className={`w-16 h-16 rounded-2xl border shrink-0 flex items-center justify-center p-2 shadow-xs ${card.ringClass}`}
            >
              {card.img ? (
                <img
                  src={card.img}
                  alt={card.badge}
                  className="w-full h-full object-contain"
                />
              ) : (
                <Sparkles className="w-6 h-6 text-[#20B5A7]" />
              )}
            </div>
            <div className="space-y-1 min-w-0">
              <span
                className={`inline-block px-2.5 py-0.5 rounded-lg text-xs font-extrabold ${card.badgeClass}`}
              >
                {card.badge}
              </span>
              <div className="font-display font-extrabold text-[15px] text-[#263D45] leading-snug">
                {card.title}
              </div>
              <p className="text-sm text-[#4C656C] leading-snug">{card.desc}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Pedagogical micro-check: appearance != behavior */}
      <div className="rounded-2xl border border-[#DFE9E7] bg-[#F4F8F7] p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 font-display font-extrabold text-[15px] text-[#263D45]">
            <HelpCircle className="w-4 h-4 text-[#168E86] shrink-0" />
            <span>
              Мини-вопрос: может ли сердечко или кристалл быть обычным украшением, а не бонусом?
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              soundFx.playSuccess();
              setQuizAnswer('yes');
            }}
            className={`min-h-[40px] px-4 py-2 rounded-xl border text-sm font-bold cursor-pointer transition-colors ${
              quizAnswer === 'yes'
                ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
            }`}
          >
            Да, если так настроит разработчик
          </button>
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setQuizAnswer('no');
            }}
            className={`min-h-[40px] px-4 py-2 rounded-xl border text-sm font-bold cursor-pointer transition-colors ${
              quizAnswer === 'no'
                ? 'bg-[#FFF3EF] border-[#F28C69] text-[#B54325]'
                : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#F28C69]'
            }`}
          >
            Нет, картинка сама всё решает
          </button>
        </div>
        {quizAnswer && (
          <div
            className={`p-3 rounded-xl border text-sm leading-relaxed ${
              quizAnswer === 'yes'
                ? 'bg-[#EAF8F6] border-[#20B5A7]/50 text-[#135954]'
                : 'bg-[#FFFDF4] border-[#F3C54A] text-[#5C4408]'
            }`}
          >
            {quizAnswer === 'yes' ? (
              <span>
                <strong>Верно!</strong> Картинка сама по себе ничего не делает — действие бонуса
                в игре задаёшь ты как разработчик.
              </span>
            ) : (
              <span>
                <strong>Почти!</strong> На самом деле картинка сама по себе — это просто внешний
                вид. Предмет становится бонусом, только когда разработчик задаёт ему действие!
              </span>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

export function BonusBgRemovalComparison({
  previewSrc,
}: {
  previewSrc?: string;
}) {
  const fallbackCrystal = useResolvedPresetUrl('preset:col:forest-crystal');
  const imgSrc = previewSrc || fallbackCrystal;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <div className="rounded-2xl border border-[#F28C69]/50 bg-[#FFF8F6] p-3.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-extrabold uppercase tracking-wide text-[#B54325]">
            До удаления фона
          </span>
          <span className="text-xs font-bold text-[#B54325]">Белый квадрат</span>
        </div>
        <div className="h-28 rounded-xl bg-gradient-to-b from-[#BCEEE7] to-[#D9F4D8] border border-[#DFE9E7] flex items-center justify-center p-3">
          <div className="w-20 h-20 bg-white border border-slate-200 shadow-xs flex items-center justify-center p-2">
            {imgSrc && (
              <img src={imgSrc} alt="До удаления фона" className="w-full h-full object-contain" />
            )}
          </div>
        </div>
        <p className="text-sm text-[#667D82] leading-snug">
          Вокруг предмета виден белый прямоугольник, который перекрывает фон уровня.
        </p>
      </div>

      <div className="rounded-2xl border border-[#20B5A7]/50 bg-[#F0FBF9] p-3.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-extrabold uppercase tracking-wide text-[#168E86]">
            После удаления фона
          </span>
          <span className="text-xs font-bold text-[#168E86]">Прозрачный PNG</span>
        </div>
        <div
          className="h-28 rounded-xl border border-[#B7D1CD] flex items-center justify-center p-3"
          style={{
            backgroundImage:
              'linear-gradient(45deg, #E2EFEF 25%, transparent 25%), linear-gradient(-45deg, #E2EFEF 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #E2EFEF 75%), linear-gradient(-45deg, transparent 75%, #E2EFEF 75%)',
            backgroundSize: '18px 18px',
            backgroundPosition: '0 0, 0 9px, 9px -9px, -9px 0',
            backgroundColor: '#FFFFFF',
          }}
        >
          <div className="w-20 h-20 flex items-center justify-center p-1">
            {imgSrc && (
              <img
                src={imgSrc}
                alt="После удаления фона"
                className="w-full h-full object-contain drop-shadow-sm"
              />
            )}
          </div>
        </div>
        <p className="text-sm text-[#168E86] leading-snug">
          Клеточка показывает прозрачность — в игре останется только сам предмет!
        </p>
      </div>
    </div>
  );
}

interface BonusTestMiniStageProps {
  project: Project;
  bonusRef?: string;
  bonusTitle: string;
  bonusEffect: SupportedBonusEffectId;
  bonusPoints: 1 | 5 | 10;
  onTestedPickup?: () => void;
}

export function BonusTestMiniStage({
  project,
  bonusRef,
  bonusTitle,
  bonusEffect,
  bonusPoints,
  onTestedPickup,
}: BonusTestMiniStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<RunnerEngineInstance | null>(null);
  const testedReportedRef = useRef(false);

  const [blobUrls, setBlobUrls] = useState<Record<string, string>>({});
  const [presetUrls, setPresetUrls] = useState<Record<string, string>>({});
  const blobCacheRef = useRef<{ projectId: string; map: Record<string, string> }>({
    projectId: '',
    map: {},
  });

  const [snap, setSnap] = useState<RunnerEngineSnapshot | null>(null);
  const [pickupBanner, setPickupBanner] = useState<string>('');
  const prevCollectedRef = useRef(0);

  const activeThemeId =
    project.runnerGame.levels[0]?.themeId ||
    inferThemeIdFromWorld(project.gameBrief.world || '');

  const assetIdsSignature = useMemo(
    () => project.assets.map((a) => `${a.assetId}:${a.size}:${a.createdAt}`).join('|'),
    [project.assets],
  );

  // Load project blobs so hero & custom bonus PNGs render accurately inside canvas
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

    const cols = 22;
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
    // Gentle elevated step so hero can either pick up on ground or jump onto a platform
    for (let c = 8; c <= 11; c++) {
      cells.push({
        col: c,
        row: 8,
        ref: groundTileRef,
        category: 'platform',
        kind: 'solid',
      });
    }

    if (bonusRef) {
      cells.push({
        col: 6,
        row: 9,
        ref: bonusRef,
        category: 'object',
        kind: 'collectible',
      });
      if (bonusEffect !== 'unlock_door') {
        cells.push({
          col: 10,
          row: 7,
          ref: bonusRef,
          category: 'object',
          kind: 'collectible',
        });
      }
    }

    const baseMaxLives = Math.max(
      2,
      baseCfg.character.gameplay?.maxHp || baseCfg.lives || 3,
    );
    const startLives =
      bonusEffect === 'life' ? Math.max(1, baseMaxLives - 1) : baseMaxLives;

    const currentSettings = bonusRef ? baseCfg.objectSettings?.[bonusRef] : undefined;
    const rawPts = currentSettings?.points;
    const fallbackPts: 1 | 5 | 10 = rawPts === 1 || rawPts === 10 ? rawPts : 5;
    const effectivePoints: 1 | 5 | 10 = bonusEffect === 'points' ? bonusPoints : fallbackPts;

    return {
      ...baseCfg,
      gameplayMode: 'platformer',
      lives: baseMaxLives,
      startLives,
      objectSettings: {
        ...(baseCfg.objectSettings || {}),
        ...(bonusRef
          ? {
              [bonusRef]: {
                ...currentSettings,
                title: bonusTitle || currentSettings?.title || 'Бонус',
                effect: bonusEffect,
                points: effectivePoints,
                energyDurationSec: 6,
              },
            }
          : {}),
      },
      levels: [
        {
          id: 'bonus-mini-test',
          name: 'Проверка бонуса',
          themeId: theme,
          gameplayMode: 'platformer',
          backgroundRef: bgRef,
          groundRef,
          portalRef,
          groundColor: baseLvl?.groundColor || '#3E6B48',
          groundAccentColor: baseLvl?.groundAccentColor || '#66B05E',
          obstacleRefs: [],
          collectibleRefs: bonusRef ? [bonusRef] : [],
          enemyRefs: [],
          speedPreset: 'normal',
          jumpPreset: baseLvl?.jumpPreset || 'standard',
          durationSeconds: 30,
          density: 'low',
          pattern: 'classic',
          targetScore: 10,
          collectibleEffect: bonusEffect,
          collectiblePoints: effectivePoints,
          primaryGoal: {
            type: 'portal',
            label: bonusEffect === 'unlock_door' ? 'Найти ключ и открыть портал' : 'Добраться до портала',
            reachPortal: true,
            collectKey: bonusEffect === 'unlock_door',
          },
          tilemap: {
            cols,
            rows,
            tileSize: 45,
            cells,
            decorCells: [],
            spawn: { col: 2, row: 9 },
            portal: { col: 18, row: 9 },
          },
        },
      ],
    };
  }, [project.runnerGame, activeThemeId, bonusRef, bonusTitle, bonusEffect, bonusPoints]);

  // Resolve preset URLs used in mini-scene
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
      ...lvl.collectibleRefs,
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
      ...lvl.collectibleRefs,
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

  // Mount Canvas engine once for the mini-stage
  useEffect(() => {
    if (!canvasRef.current) return;
    const engine = createRunnerEngineInstance({
      canvas: canvasRef.current,
      config: miniConfig,
      assetUrls: assetUrlMap,
      customAudioData: audioMap,
      initialState: 'menu',
      initialLevelIndex: 0,
      useExternalThemedHud: true,
      onStateChange: (nextSnap) => {
        setSnap(nextSnap);
        if (nextSnap.collectedCount > prevCollectedRef.current) {
          prevCollectedRef.current = nextSnap.collectedCount;
          if (!testedReportedRef.current) {
            testedReportedRef.current = true;
            onTestedPickup?.();
          }
          if (bonusEffect === 'life') {
            setPickupBanner(
              `Бонус подобран! Жизни: ${nextSnap.lives}/${nextSnap.maxLives} (+1 жизнь, не выше максимума).`,
            );
          } else if (bonusEffect === 'energy') {
            setPickupBanner(
              'Бонус подобран! Включилось ускорение героя на 6 секунд.',
            );
          } else if (bonusEffect === 'unlock_door') {
            setPickupBanner(
              'Ключ собран! Финишный портал теперь открыт — можно бежать к финишу!',
            );
          } else if (bonusEffect === 'bonus') {
            setPickupBanner(
              `Редкая награда подобрана! Счёт: ${nextSnap.score} (удвоенные очки!).`,
            );
          } else {
            setPickupBanner(
              `Бонус подобран! Игрок получил +${bonusPoints} очк. · Счёт: ${nextSnap.score}.`,
            );
          }
        }
        if (nextSnap.mode === 'victory' || nextSnap.mode === 'levelComplete') {
          setPickupBanner('Уровень пройден! Нажми «Попробовать ещё раз», чтобы проверить снова.');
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

  // Reset feedback banner when bonus config changes
  useEffect(() => {
    prevCollectedRef.current = 0;
    setPickupBanner('');
    if (engineRef.current && snap?.mode === 'playing') {
      engineRef.current.startGame(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bonusRef, bonusEffect, bonusPoints]);

  const handleStartOrRestart = () => {
    soundFx.playClick();
    prevCollectedRef.current = 0;
    setPickupBanner('');
    engineRef.current?.startGame(0);
    canvasRef.current?.focus();
  };

  const ensurePlayingThenControl = (dir: 'left' | 'right', active: boolean) => {
    if (active && snap?.mode !== 'playing') {
      prevCollectedRef.current = 0;
      setPickupBanner('');
      engineRef.current?.startGame(0);
    }
    engineRef.current?.setControl?.(dir, active);
  };

  const ensurePlayingThenJump = () => {
    if (snap?.mode !== 'playing') {
      prevCollectedRef.current = 0;
      setPickupBanner('');
      engineRef.current?.startGame(0);
    }
    engineRef.current?.jump();
  };

  const isPlaying = snap?.mode === 'playing';
  const isFinished = snap?.mode === 'victory' || snap?.mode === 'levelComplete';
  const livesNow = snap?.lives ?? miniConfig.startLives ?? miniConfig.lives;
  const maxLivesNow = snap?.maxLives ?? miniConfig.lives;
  const speedLeft = snap?.energyBoostSec ?? 0;
  const keysCur = snap?.keysCollectedCount ?? 0;
  const keysReq = snap?.keysRequiredCount ?? (bonusEffect === 'unlock_door' ? 1 : 0);

  return (
    <section
      data-testid="lesson3-bonus-mini-stage"
      className="rounded-3xl border border-[#DFE9E7] bg-white p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="text-sm font-extrabold text-[#168E86]">
            Часть 5 · Проверка в игровой сцене
          </div>
          <h3 className="font-display font-extrabold text-xl text-[#263D45]">
            Попробуй свою награду в действии!
          </h3>
          <p className="text-[15px] text-[#4C656C] leading-snug">
            Подведи героя к созданному бонусу и посмотри, как меняется счёт, жизни, скорость или замок портала.
          </p>
        </div>

        <button
          type="button"
          onClick={handleStartOrRestart}
          disabled={!bonusRef}
          className="min-h-[42px] px-4 py-2 rounded-xl border border-[#DFE9E7] bg-[#F4F8F7] hover:border-[#20B5A7] hover:bg-[#EAF8F6] text-sm font-extrabold text-[#263D45] inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
        >
          <RotateCcw className="w-4 h-4 text-[#168E86]" />
          <span>{isPlaying || isFinished ? 'Попробовать ещё раз' : 'Запустить проверку'}</span>
        </button>
      </div>

      {!bonusRef ? (
        <div className="rounded-2xl border border-dashed border-[#B7D1CD] bg-[#F8FBFA] p-6 text-center space-y-2">
          <Sparkles className="w-8 h-8 text-[#20B5A7] mx-auto" />
          <div className="font-display font-extrabold text-base text-[#263D45]">
            Сначала выбери готовый бонус или загрузи свой PNG выше
          </div>
          <p className="text-sm text-[#667D82]">
            Как только предмет появится в мастерской, здесь откроется живая мини-сцена с твоим героем.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Live mini-HUD bar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 rounded-2xl bg-[#F4F8F7] border border-[#DFE9E7]">
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[#263D45]">
                <Sparkles className="w-4 h-4 text-[#D98B14]" />
                <span>Очки: {snap?.score ?? 0}</span>
              </div>
              <div className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[#263D45]">
                <Heart className="w-4 h-4 text-[#E1583E] fill-[#E1583E]" />
                <span>
                  Жизни: {livesNow}/{maxLivesNow}
                </span>
                {bonusEffect === 'life' && !snap?.collectedCount && (
                  <span className="text-xs font-bold text-[#168E86] bg-[#EAF8F6] px-2 py-0.5 rounded-md">
                    Стартуем с {livesNow}/{maxLivesNow}, чтобы проверить лечение
                  </span>
                )}
              </div>
              {speedLeft > 0 && (
                <div className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[#0369A1] bg-[#E0F2FE] px-2.5 py-0.5 rounded-lg">
                  <Zap className="w-4 h-4" />
                  <span>Ускорение: {speedLeft.toFixed(1)}с</span>
                </div>
              )}
              {bonusEffect === 'unlock_door' && (
                <div
                  className={`inline-flex items-center gap-1.5 text-sm font-extrabold px-2.5 py-0.5 rounded-lg ${
                    keysCur >= Math.max(1, keysReq)
                      ? 'bg-[#EAF8F6] text-[#168E86]'
                      : 'bg-[#FFFDF4] text-[#8A6108] border border-[#F3C54A]/70'
                  }`}
                >
                  {keysCur >= Math.max(1, keysReq) ? (
                    <>
                      <Unlock className="w-4 h-4" />
                      <span>Портал открыт!</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-4 h-4" />
                      <span>Портал закрыт — подбери ключ</span>
                    </>
                  )}
                </div>
              )}
            </div>
            <div className="text-xs font-bold text-[#667D82]">
              Подобрано: {snap?.collectedCount ?? 0}
            </div>
          </div>

          {/* Canvas stage */}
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

            {!isPlaying && (
              <div className="absolute inset-0 bg-[#0F172A]/45 backdrop-blur-[1px] flex flex-col items-center justify-center p-4 text-center gap-3">
                <div className="px-4 py-2 rounded-2xl bg-white/95 border border-[#DFE9E7] shadow-sm max-w-md space-y-1">
                  <div className="font-display font-extrabold text-base text-[#263D45]">
                    {isFinished ? 'Отлично! Проверка пройдена!' : `Проверка бонуса «${bonusTitle}»`}
                  </div>
                  <p className="text-sm text-[#4C656C]">
                    {isFinished
                      ? 'Хочешь пробежать и проверить эффект ещё раз?'
                      : 'Нажми «Запустить» и подойди героем к предмету.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleStartOrRestart}
                  className="min-h-[46px] px-6 py-2.5 rounded-2xl bg-[#20B5A7] hover:bg-[#168E86] text-white font-display font-extrabold text-base inline-flex items-center gap-2 shadow-md cursor-pointer"
                >
                  {isFinished ? <RotateCcw className="w-5 h-5" /> : <Play className="w-5 h-5" />}
                  <span>{isFinished ? 'Попробовать ещё раз' : 'Запустить проверку'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Live pickup feedback */}
          {pickupBanner && (
            <div className="p-3.5 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/50 text-sm font-bold text-[#135954] flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-[#168E86] shrink-0" />
              <span>{pickupBanner}</span>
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

            <div className="text-sm text-[#667D82] font-medium inline-flex items-center gap-1.5">
              {bonusEffect === 'unlock_door' && <KeyRound className="w-4 h-4 text-[#168E86]" />}
              <span>Управление: стрелки ← → или A / D, прыжок — Пробел</span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
