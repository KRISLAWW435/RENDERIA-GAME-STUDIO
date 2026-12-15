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
      desc: 'Даёт очки, восстанавливает жизнь, ускоряет героя или открывает путь к порталу.',
      img: coinUrl,
      cardClass: 'bg-[#F0FBF9] border-[#20B5A7]/50',
      badgeClass: 'bg-[#20B5A7] text-white',
      ringClass: 'border-[#20B5A7]/40 bg-white',
    },
    {
      id: 'decor',
      badge: 'Декор',
      title: 'Украшение без игрового эффекта',
      desc: 'Делает мир красивым. Герой проходит мимо и ничего не подбирает.',
      img: decorUrl,
      cardClass: 'bg-[#F8FBFA] border-[#B7D1CD]',
      badgeClass: 'bg-[#4E7E4C] text-white',
      ringClass: 'border-[#B7D1CD] bg-white',
    },
    {
      id: 'hazard',
      badge: 'Опасность',
      title: 'Объект, которого нужно избегать',
      desc: 'Шипы, ловушки или бомбы, которые мешают герою и забирают жизнь.',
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
          Часть 1 · Что такое бонус?
        </div>
        <h3 className="font-display font-extrabold text-xl text-[#263D45]">
          Чем бонус отличается от декора и опасности?
        </h3>
        <p className="text-[15px] sm:text-base text-[#4C656C] leading-relaxed">
          В игре предметы делятся по своей роли. Бонус — это предмет, который игрок подбирает и
          сразу получает полезный эффект или награду.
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

      {/* Pedagogical micro-check */}
      <div className="rounded-2xl border border-[#DFE9E7] bg-[#F4F8F7] p-4 space-y-2.5">
        <div className="inline-flex items-center gap-2 font-display font-extrabold text-[15px] text-[#263D45]">
          <HelpCircle className="w-4 h-4 text-[#168E86] shrink-0" />
          <span>
            Мини-вопрос: если цветок в игре ничего не даёт и герой просто пробегает мимо — это бонус или декор?
          </span>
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
            Это декор (украшение без эффекта)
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
            Это всегда бонус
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
                <strong>Верно!</strong> Пока предмет просто украшает мир и не даёт награды — это
                декор. Бонусом предмет становится, когда ты задаёшь ему игровое действие!
              </span>
            ) : (
              <span>
                <strong>Почти!</strong> Если предмет нельзя подобрать и он не меняет показатели
                героя — это декор. А бонус всегда даёт награду: очки, жизнь, ускорение или ключ.
              </span>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

/**
 * Compact interactive/animated visual demonstration of a single bonus action
 * so the child immediately sees how each of the 4 mechanics behaves in gameplay.
 */
export function BonusActionDemoPreview({
  effectId,
  points = 5,
  active = false,
}: {
  effectId: SupportedBonusEffectId;
  points?: 1 | 5 | 10;
  active?: boolean;
}) {
  const starUrl = useResolvedPresetUrl('preset:col:space-star');
  const heartUrl = useResolvedPresetUrl('preset:col:bonus-heart');
  const boltUrl = useResolvedPresetUrl('preset:col:space-orb');
  const keyUrl = useResolvedPresetUrl('preset:col:gold-key');

  const [stepPhase, setStepPhase] = useState<'before' | 'after'>('before');

  useEffect(() => {
    const interval = window.setInterval(() => {
      setStepPhase((p) => (p === 'before' ? 'after' : 'before'));
    }, active ? 1350 : 2100);
    return () => window.clearInterval(interval);
  }, [active]);

  const isAfter = stepPhase === 'after';

  if (effectId === 'points') {
    const afterScore = 10 + points;
    return (
      <div
        data-testid="bonus-action-demo-points"
        className="rounded-xl border border-[#DFE9E7] bg-white px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
      >
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#FFFDF4] border border-[#F3C54A]/60 flex items-center justify-center p-1 shrink-0">
            {starUrl ? (
              <img src={starUrl} alt="Очки" className="w-full h-full object-contain" />
            ) : (
              <Sparkles className="w-4 h-4 text-[#D98B14]" />
            )}
          </div>
          <span className="font-bold text-[#4C656C] truncate">
            {isAfter ? `Подобрано! +${points}` : 'Герой касается бонуса'}
          </span>
        </div>
        <div className="font-display font-extrabold text-sm tabular-nums shrink-0 transition-all">
          <span className="text-[#667D82]">10</span>
          <span className="mx-1 text-[#20B5A7]">→</span>
          <span className={isAfter ? 'text-[#D98B14] scale-110 inline-block' : 'text-[#263D45]'}>
            {isAfter ? afterScore : '10'}
          </span>
        </div>
      </div>
    );
  }

  if (effectId === 'life') {
    return (
      <div
        data-testid="bonus-action-demo-life"
        className="rounded-xl border border-[#DFE9E7] bg-white px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
      >
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#FFF2F4] border border-[#FDA4AF]/70 flex items-center justify-center p-1 shrink-0">
            {heartUrl ? (
              <img src={heartUrl} alt="Жизнь" className="w-full h-full object-contain" />
            ) : (
              <Heart className="w-4 h-4 text-[#E1583E]" />
            )}
          </div>
          <span className="font-bold text-[#4C656C] truncate">
            {isAfter ? '+1 жизнь (до макс.)' : 'Было 2 жизни из 3'}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <Heart className="w-4 h-4 text-[#E1583E] fill-[#E1583E]" />
          <Heart className="w-4 h-4 text-[#E1583E] fill-[#E1583E]" />
          <Heart
            className={`w-4 h-4 transition-all ${
              isAfter ? 'text-[#E1583E] fill-[#E1583E] scale-110' : 'text-[#CBD5E1]'
            }`}
          />
        </div>
      </div>
    );
  }

  if (effectId === 'energy') {
    return (
      <div
        data-testid="bonus-action-demo-energy"
        className="rounded-xl border border-[#DFE9E7] bg-white px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
      >
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#F0F9FF] border border-[#7DD3FC]/70 flex items-center justify-center p-1 shrink-0">
            {boltUrl ? (
              <img src={boltUrl} alt="Ускорение" className="w-full h-full object-contain" />
            ) : (
              <Zap className="w-4 h-4 text-[#0284C7]" />
            )}
          </div>
          <span className="font-bold text-[#4C656C] truncate">
            {isAfter ? 'Быстрее бег + выше прыжок!' : 'Обычная скорость'}
          </span>
        </div>
        <span
          className={`font-display font-extrabold text-xs tabular-nums shrink-0 px-2 py-1 rounded-lg transition-colors ${
            isAfter ? 'bg-[#E0F2FE] text-[#0369A1]' : 'bg-[#F4F8F7] text-[#667D82]'
          }`}
        >
          {isAfter ? '⚡ 6.0с' : '1×'}
        </span>
      </div>
    );
  }

  return (
    <div
      data-testid="bonus-action-demo-unlock_door"
      className="rounded-xl border border-[#DFE9E7] bg-white px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
    >
      <div className="flex items-center gap-2 min-w-0">
        <div className="w-8 h-8 rounded-lg bg-[#EAF8F6] border border-[#20B5A7]/50 flex items-center justify-center p-1 shrink-0">
          {keyUrl ? (
            <img src={keyUrl} alt="Ключ" className="w-full h-full object-contain" />
          ) : (
            <KeyRound className="w-4 h-4 text-[#168E86]" />
          )}
        </div>
        <span className="font-bold text-[#4C656C] truncate">
          {isAfter ? 'Портал открыт!' : 'Портал под замком'}
        </span>
      </div>
      <span
        className={`inline-flex items-center gap-1 font-display font-extrabold text-xs shrink-0 px-2 py-1 rounded-lg transition-colors ${
          isAfter ? 'bg-[#EAF8F6] text-[#168E86]' : 'bg-[#FFFDF4] text-[#8A6108]'
        }`}
      >
        {isAfter ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
        <span>{isAfter ? 'Выход' : 'Замок'}</span>
      </span>
    </div>
  );
}

export function BonusBgRemovalComparison({
  previewSrc,
  objectLabel = 'бонус',
}: {
  previewSrc?: string;
  objectLabel?: string;
}) {
  const fallbackCrystal = useResolvedPresetUrl('preset:col:forest-crystal');
  const imgSrc = previewSrc || fallbackCrystal;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <div className="rounded-2xl border border-[#F28C69]/50 bg-[#FFF8F6] p-3.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-extrabold uppercase tracking-wide text-[#B54325]">
            Белый фон до удаления
          </span>
          <span className="text-xs font-bold text-[#B54325]">Белый квадрат</span>
        </div>
        <div className="h-28 rounded-xl bg-gradient-to-b from-[#BCEEE7] to-[#D9F4D8] border border-[#DFE9E7] flex items-center justify-center p-3">
          <div className="w-20 h-20 bg-white border border-slate-200 shadow-xs flex items-center justify-center p-2">
            {imgSrc && (
              <img src={imgSrc} alt="Белый фон до удаления" className="w-full h-full object-contain" />
            )}
          </div>
        </div>
        <p className="text-sm text-[#667D82] leading-snug">
          Вокруг предмета остаётся белый прямоугольник, который перекрывает фон уровня.
        </p>
      </div>

      <div className="rounded-2xl border border-[#20B5A7]/50 bg-[#F0FBF9] p-3.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-extrabold uppercase tracking-wide text-[#168E86]">
            Прозрачный PNG после удаления
          </span>
          <span className="text-xs font-bold text-[#168E86]">Без фона</span>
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
                alt="Прозрачный PNG после удаления"
                className="w-full h-full object-contain drop-shadow-sm"
              />
            )}
          </div>
        </div>
        <p className="text-sm text-[#168E86] leading-snug">
          Клеточка показывает прозрачность — в игре виден только сам {objectLabel}!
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

function getDemoBonusPresetRef(effect: SupportedBonusEffectId): string {
  switch (effect) {
    case 'life':
      return 'preset:col:bonus-heart';
    case 'energy':
      return 'preset:col:forest-crystal';
    case 'unlock_door':
      return 'preset:col:gold-key';
    default:
      return 'preset:col:space-star';
  }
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
  const hasMountedConfigEffectRef = useRef(false);

  const [blobUrls, setBlobUrls] = useState<Record<string, string>>({});
  const [presetUrls, setPresetUrls] = useState<Record<string, string>>({});
  const blobCacheRef = useRef<{ projectId: string; map: Record<string, string> }>({
    projectId: '',
    map: {},
  });

  const [snap, setSnap] = useState<RunnerEngineSnapshot | null>(null);
  const [pickupBanner, setPickupBanner] = useState<string>('');
  const prevCollectedRef = useRef(0);

  const latestBonusPropsRef = useRef({
    bonusRef,
    bonusEffect,
    bonusPoints,
    onTestedPickup,
  });
  latestBonusPropsRef.current = {
    bonusRef,
    bonusEffect,
    bonusPoints,
    onTestedPickup,
  };

  const effectiveStageBonusRef = bonusRef || getDemoBonusPresetRef(bonusEffect);
  const isUsingDemoBonus = !bonusRef;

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

    cells.push({
      col: 6,
      row: 9,
      ref: effectiveStageBonusRef,
      category: 'object',
      kind: 'collectible',
    });
    if (bonusEffect !== 'unlock_door') {
      cells.push({
        col: 10,
        row: 7,
        ref: effectiveStageBonusRef,
        category: 'object',
        kind: 'collectible',
      });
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
    const stagePrimaryGoal = {
      type: 'portal' as const,
      label:
        bonusEffect === 'unlock_door'
          ? 'Найти ключ и открыть портал'
          : 'Добраться до портала',
      reachPortal: true,
      collectKey: bonusEffect === 'unlock_door',
    };

    return {
      ...baseCfg,
      gameplayMode: 'platformer',
      lives: baseMaxLives,
      startLives,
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
        [effectiveStageBonusRef]: {
          ...currentSettings,
          title: bonusTitle || currentSettings?.title || 'Бонус',
          effect: bonusEffect,
          points: effectivePoints,
          energyDurationSec: 6,
        },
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
          collectibleRefs: [effectiveStageBonusRef],
          enemyRefs: [],
          speedPreset: 'normal',
          jumpPreset: baseLvl?.jumpPreset || 'standard',
          durationSeconds: 30,
          density: 'low',
          pattern: 'classic',
          targetScore: 10,
          collectibleEffect: bonusEffect,
          collectiblePoints: effectivePoints,
          primaryGoal: stagePrimaryGoal,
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
  }, [
    project.runnerGame,
    activeThemeId,
    bonusRef,
    effectiveStageBonusRef,
    bonusTitle,
    bonusEffect,
    bonusPoints,
  ]);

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

  // Mount Canvas engine once for the mini-stage and auto-start in playing state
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
        const {
          bonusRef: curBonusRef,
          bonusEffect: curEffect,
          bonusPoints: curPoints,
          onTestedPickup: reportTested,
        } = latestBonusPropsRef.current;

        if (nextSnap.collectedCount > prevCollectedRef.current) {
          prevCollectedRef.current = nextSnap.collectedCount;
          if (curBonusRef && !testedReportedRef.current) {
            testedReportedRef.current = true;
            reportTested?.();
          }
          const suffix = curBonusRef
            ? ''
            : ' (демо-пример — загрузи свой PNG в части 4, чтобы проверить именно его)';
          if (curEffect === 'life') {
            setPickupBanner(
              `Бонус подобран! Жизни: ${nextSnap.lives}/${nextSnap.maxLives} (+1 жизнь, не выше максимума)${suffix}.`,
            );
          } else if (curEffect === 'energy') {
            setPickupBanner(
              `Бонус подобран! Включилось ускорение героя на 6 секунд${suffix}.`,
            );
          } else if (curEffect === 'unlock_door') {
            setPickupBanner(
              `Ключ собран! Финишный портал теперь открыт — можно бежать к финишу${suffix}!`,
            );
          } else if (curEffect === 'bonus') {
            setPickupBanner(
              `Редкая награда подобрана! Счёт: ${nextSnap.score} (удвоенные очки)${suffix}.`,
            );
          } else {
            setPickupBanner(
              `Бонус подобран! Игрок получил +${curPoints} очк. · Счёт: ${nextSnap.score}${suffix}.`,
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

  // Restart mini-stage cleanly whenever bonus PNG, effect, or points change after initial mount
  useEffect(() => {
    if (!hasMountedConfigEffectRef.current) {
      hasMountedConfigEffectRef.current = true;
      return;
    }
    prevCollectedRef.current = 0;
    testedReportedRef.current = false;
    setPickupBanner('');
    if (engineRef.current) {
      engineRef.current.updateConfig(miniConfig, assetUrlMap, audioMap);
      engineRef.current.startGame(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bonusRef, bonusEffect, bonusPoints]);

  const handleStartOrRestart = () => {
    soundFx.playClick();
    prevCollectedRef.current = 0;
    setPickupBanner('');
    engineRef.current?.startGame(0);
    canvasRef.current?.focus({ preventScroll: true });
  };

  const ensurePlayingThenControl = (dir: 'left' | 'right', active: boolean) => {
    if (active) {
      canvasRef.current?.focus({ preventScroll: true });
      if (snap?.mode === 'paused') {
        engineRef.current?.togglePause();
      } else if (snap?.mode !== 'playing') {
        prevCollectedRef.current = 0;
        setPickupBanner('');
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
      prevCollectedRef.current = 0;
      setPickupBanner('');
      engineRef.current?.startGame(0);
    }
    engineRef.current?.jump();
  };

  const isPlaying = !snap || snap.mode === 'playing';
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
          className="min-h-[42px] px-4 py-2 rounded-xl border border-[#DFE9E7] bg-[#F4F8F7] hover:border-[#20B5A7] hover:bg-[#EAF8F6] text-sm font-extrabold text-[#263D45] inline-flex items-center gap-2 cursor-pointer"
        >
          <RotateCcw className="w-4 h-4 text-[#168E86]" />
          <span>{isPlaying || isFinished ? 'Попробовать ещё раз' : 'Запустить проверку'}</span>
        </button>
      </div>

      {isUsingDemoBonus && (
        <div className="p-3.5 rounded-2xl bg-[#FFFDF4] border border-[#F3C54A]/80 text-sm text-[#5C4408] flex items-start gap-2.5">
          <Sparkles className="w-4 h-4 text-[#D98B14] shrink-0 mt-0.5" />
          <span>
            <strong>Сцена уже запущена с временным примером.</strong> Можешь прямо сейчас
            подвигать героя и проверить действие бонуса, а как только загрузишь свой PNG в части 4,
            он автоматически появится на месте этого предмета.
          </span>
        </div>
      )}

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
              <span>Нажми на сцену или кнопки, чтобы управлять: ← → / A D и Пробел</span>
            </div>
          </div>
        </div>
    </section>
  );
}
