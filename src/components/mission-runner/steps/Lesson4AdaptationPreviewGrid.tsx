import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  CheckSquare,
  Monitor,
  Play,
  Smartphone,
  Square,
  Swords,
  Tablet,
} from 'lucide-react';
import {
  resolvePresetAssetDataUrl,
  resolvePresetAssetDataUrlAsync,
} from '../../../assets/starterLibrary';
import { resolveButtonMetrics } from '../../../engine/startScreenLayout';
import { getAllProjectBlobs } from '../../../storage/indexeddb';
import type { Project, RunnerDisplayConfig } from '../../../types/project';
import type { PlaytestDeviceMode } from '../../game-builder/DevicePlaytestFrame';

export type AdaptationPreviewScene = 'level' | 'menu';

export const DEVICE_CHECK_IDS: Record<PlaytestDeviceMode, string> = {
  desktop: 'device-ok-desktop',
  phone: 'device-ok-phone',
  tablet: 'device-ok-tablet',
};

function useProjectPreviewAssets(project: Project) {
  const [blobUrls, setBlobUrls] = useState<Record<string, string>>({});
  const [presetUrls, setPresetUrls] = useState<Record<string, string>>({});
  const cacheRef = useRef<{ projectId: string; map: Record<string, string> }>({
    projectId: '',
    map: {},
  });

  const assetSig = project.assets.map((a) => a.assetId).join('|');

  useEffect(() => {
    let active = true;
    if (cacheRef.current.projectId !== project.projectId) {
      Object.values(cacheRef.current.map).forEach((u) => URL.revokeObjectURL(u));
      cacheRef.current = { projectId: project.projectId, map: {} };
    }
    getAllProjectBlobs(project.projectId)
      .then((records) => {
        if (!active) return;
        const prevMap = cacheRef.current.map;
        const nextMap: Record<string, string> = {};
        const keep = new Set<string>();
        for (const r of records) {
          const k = `blob:${r.assetId}`;
          keep.add(k);
          nextMap[k] = prevMap[k] || URL.createObjectURL(r.blob);
        }
        for (const [oldK, oldU] of Object.entries(prevMap)) {
          if (!keep.has(oldK)) URL.revokeObjectURL(oldU);
        }
        cacheRef.current = { projectId: project.projectId, map: nextMap };
        setBlobUrls(nextMap);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [project.projectId, assetSig]);

  useEffect(() => {
    return () => {
      Object.values(cacheRef.current.map).forEach((u) => URL.revokeObjectURL(u));
      cacheRef.current = { projectId: '', map: {} };
    };
  }, []);

  const cfg = project.runnerGame;
  const candidateRefs = useMemo(
    () =>
      Array.from(
        new Set(
          [
            cfg.levels[0]?.backgroundRef,
            cfg.startScreen.startScreenArtworkRef,
            cfg.startScreen.backgroundRef,
            cfg.character.poses?.idle,
            cfg.character.poses?.runA,
            ...(cfg.character.idleFrames || []).slice(0, 1),
          ].filter((r): r is string => Boolean(r)),
        ),
      ),
    [
      cfg.levels,
      cfg.startScreen.startScreenArtworkRef,
      cfg.startScreen.backgroundRef,
      cfg.character.poses,
      cfg.character.idleFrames,
    ],
  );

  useEffect(() => {
    let active = true;
    const presetRefs = candidateRefs.filter((r) => r.startsWith('preset:'));
    if (presetRefs.length === 0) return;
    Promise.all(
      presetRefs.map(async (ref) => [ref, await resolvePresetAssetDataUrlAsync(ref)] as const),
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
  }, [candidateRefs]);

  const resolveUrl = (ref?: string | null): string => {
    if (!ref) return '';
    if (ref.startsWith('blob:')) return blobUrls[ref] || '';
    if (ref.startsWith('preset:')) return presetUrls[ref] || resolvePresetAssetDataUrl(ref) || '';
    if (ref.startsWith('data:') || ref.startsWith('http://') || ref.startsWith('https://')) {
      return ref;
    }
    return '';
  };

  const levelBgUrl =
    resolveUrl(cfg.levels[0]?.backgroundRef) ||
    resolveUrl(cfg.startScreen.backgroundRef) ||
    resolveUrl(cfg.startScreen.startScreenArtworkRef);

  const startBgUrl =
    resolveUrl(cfg.startScreen.startScreenArtworkRef) ||
    resolveUrl(cfg.startScreen.backgroundRef) ||
    resolveUrl(cfg.levels[0]?.backgroundRef);

  const heroUrl =
    resolveUrl(cfg.character.poses?.idle) ||
    resolveUrl(cfg.character.poses?.runA) ||
    resolveUrl(cfg.character.idleFrames?.[0]);

  return { levelBgUrl, startBgUrl, heroUrl };
}

function getButtonVisuals(displayCfg: Required<RunnerDisplayConfig>) {
  const scale =
    displayCfg.touchButtonScale === 'compact'
      ? 0.85
      : displayCfg.touchButtonScale === 'large'
        ? 1.15
        : 1;
  const opacity =
    displayCfg.touchButtonOpacity === 'light'
      ? 0.62
      : displayCfg.touchButtonOpacity === 'solid'
        ? 1
        : 0.85;
  return { scale, opacity };
}

function MiniTouchOverlay({
  displayCfg,
  hasAttack,
  size = 'mini',
}: {
  displayCfg: Required<RunnerDisplayConfig>;
  hasAttack: boolean;
  size?: 'mini' | 'large';
}) {
  const { scale, opacity } = getButtonVisuals(displayCfg);
  const isRight = displayCfg.touchMoveSide === 'right';
  const isLarge = size === 'large';

  const dpad = (
    <div
      className={`flex items-center gap-0.5 rounded-full bg-slate-950/45 border border-white/45 shadow ${
        isLarge ? 'p-1.5 gap-1' : 'p-0.5'
      }`}
    >
      <span
        className={`rounded-full bg-white/22 border border-white/35 text-white flex items-center justify-center ${
          isLarge ? 'w-10 h-10 sm:w-11 sm:h-11' : 'w-4 h-4'
        }`}
      >
        <ArrowLeft className={isLarge ? 'w-5 h-5 stroke-[2.5]' : 'w-2.5 h-2.5 stroke-[2.8]'} />
      </span>
      <span
        className={`rounded-full bg-white/22 border border-white/35 text-white flex items-center justify-center ${
          isLarge ? 'w-10 h-10 sm:w-11 sm:h-11' : 'w-4 h-4'
        }`}
      >
        <ArrowRight className={isLarge ? 'w-5 h-5 stroke-[2.5]' : 'w-2.5 h-2.5 stroke-[2.8]'} />
      </span>
    </div>
  );

  const jumpBtn = (
    <div
      className={`rounded-full bg-[#20B5A7]/80 border border-white/70 text-white flex flex-col items-center justify-center shadow ${
        isLarge ? 'w-14 h-14 sm:w-[62px] sm:h-[62px]' : 'w-6 h-6'
      }`}
    >
      <ArrowUp className={isLarge ? 'w-5 h-5 stroke-[2.6]' : 'w-3 h-3 stroke-[3]'} />
      {isLarge && <span className="text-[8px] font-extrabold uppercase leading-none">Прыжок</span>}
    </div>
  );

  const atkBtn = hasAttack ? (
    <div
      className={`rounded-full bg-[#F28C69]/85 border border-white/65 text-white flex flex-col items-center justify-center shadow ${
        isLarge ? 'w-12 h-12 sm:w-13 sm:h-13 mb-3' : 'w-5 h-5 mb-1.5'
      }`}
    >
      <Swords className={isLarge ? 'w-4 h-4 stroke-[2.4]' : 'w-2.5 h-2.5 stroke-[2.5]'} />
      {isLarge && <span className="text-[7px] font-extrabold uppercase leading-none">Атака</span>}
    </div>
  ) : null;

  return (
    <div
      data-testid={isLarge ? 'touch-buttons-live-preview-overlay' : undefined}
      style={{ opacity }}
      className={`pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between transition-opacity duration-200 ${
        isLarge ? 'px-5 pb-4' : 'px-2 pb-1.5'
      }`}
    >
      {!isRight ? (
        <>
          <div
            className="origin-bottom-left transition-transform duration-150"
            style={{ transform: `scale(${scale})` }}
          >
            {dpad}
          </div>
          <div
            className="flex items-end gap-1.5 origin-bottom-right transition-transform duration-150"
            style={{ transform: `scale(${scale})` }}
          >
            {atkBtn}
            {jumpBtn}
          </div>
        </>
      ) : (
        <>
          <div
            className="origin-bottom-left transition-transform duration-150"
            style={{ transform: `scale(${scale})` }}
          >
            {atkBtn || <div />}
          </div>
          <div
            className="flex items-end gap-1.5 origin-bottom-right transition-transform duration-150"
            style={{ transform: `scale(${scale})` }}
          >
            {dpad}
            {jumpBtn}
          </div>
        </>
      )}
    </div>
  );
}

interface SingleScreenPreviewProps {
  device: PlaytestDeviceMode;
  scene: AdaptationPreviewScene;
  displayCfg: Required<RunnerDisplayConfig>;
  levelBgUrl: string;
  startBgUrl: string;
  heroUrl: string;
  gameTitle: string;
  buttonText: string;
  btnMetrics: ReturnType<typeof resolveButtonMetrics>;
  hasAttack: boolean;
}

function SingleDeviceViewport({
  device,
  scene,
  displayCfg,
  levelBgUrl,
  startBgUrl,
  heroUrl,
  gameTitle,
  buttonText,
  btnMetrics,
  hasAttack,
}: SingleScreenPreviewProps) {
  const isMenu = scene === 'menu';
  const bgUrl = isMenu ? startBgUrl : levelBgUrl;
  const isSoftMargin = displayCfg.backgroundFit === 'soft-margin';
  const marginPct = isSoftMargin
    ? Math.max(1, Math.min(5, displayCfg.edgeMarginPct || 2))
    : 0;
  const isExact16by9 = device === 'desktop';

  const aspectClass =
    device === 'desktop'
      ? 'aspect-[16/9]'
      : device === 'phone'
        ? 'aspect-[19.5/9]'
        : 'aspect-[4/3]';

  const frameClass =
    device === 'desktop'
      ? 'rounded-lg border-[3px] border-[#334155] bg-[#0B161C]'
      : device === 'phone'
        ? 'rounded-[18px] border-[4px] border-[#334155] bg-[#0B161C]'
        : 'rounded-[14px] border-[5px] border-[#334155] bg-[#0B161C]';

  return (
    <div
      data-testid={`adaptation-mini-preview-${device}`}
      className={`relative w-full ${aspectClass} ${frameClass} overflow-hidden shadow-sm`}
    >
      {/* Unified 2-mode background surface matching fullscreen preview (zero sharp duplicates) */}
      {isSoftMargin ? (
        <div
          className="w-full h-full flex items-center justify-center bg-[#0B161C] transition-[padding] duration-150"
          style={{ padding: `${marginPct}%` }}
        >
          <div className="relative aspect-[16/9] max-w-full max-h-full w-full overflow-hidden rounded-[4px] border border-white/15 bg-[#122026]">
            {bgUrl ? (
              <img
                src={bgUrl}
                alt=""
                className="w-full h-full object-cover object-center"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-b from-[#2A727A] to-[#17464D]" />
            )}
          </div>
        </div>
      ) : (
        <div className="w-full h-full bg-[#0B161C]">
          {bgUrl ? (
            <img
              src={bgUrl}
              alt=""
              className="w-full h-full object-cover object-center"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-b from-[#2B7C85] to-[#1A4D53]" />
          )}
        </div>
      )}

      {/* Subtle 16:9 safe playfield frame guide on Phone/Tablet in level view */}
      {!isMenu && !isExact16by9 && !isSoftMargin && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div
            className={`${
              device === 'phone' ? 'h-full aspect-[16/9]' : 'w-full aspect-[16/9]'
            } border border-dashed border-white/55`}
          />
        </div>
      )}

      {/* Scene Content: Hero standing proportionally OR real-styled Start Screen Title + CTA */}
      {isMenu ? (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1.5 px-2.5 text-center">
          <div
            className={`px-1.5 py-0.5 rounded bg-slate-950/45 text-white font-display font-extrabold leading-tight max-w-[94%] break-words ${
              device === 'tablet' ? 'text-[8.5px]' : device === 'phone' ? 'text-[8.5px]' : 'text-[9.5px]'
            }`}
          >
            {gameTitle || 'Моя игра'}
          </div>
          <div
            style={{
              backgroundColor: btnMetrics.bg,
              color: btnMetrics.fg,
              borderRadius: `${Math.min(btnMetrics.radiusPx, 999)}px`,
              border: btnMetrics.borderCss,
            }}
            className="px-2.5 py-0.5 text-[7.5px] font-extrabold shadow-sm whitespace-nowrap"
          >
            {buttonText || 'Начать игру'}
          </div>
        </div>
      ) : (
        <div className="pointer-events-none absolute inset-x-0 bottom-[14%] flex flex-col items-center">
          {heroUrl ? (
            <img
              src={heroUrl}
              alt=""
              className={`${
                device === 'phone' ? 'h-8' : device === 'tablet' ? 'h-12' : 'h-10'
              } w-auto object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)]`}
            />
          ) : (
            <div
              className={`${
                device === 'phone' ? 'w-5 h-6' : 'w-6 h-8'
              } rounded-md bg-[#14B8A6] border border-white/80 shadow`}
            />
          )}
          <div className="w-[78%] h-1.5 rounded-full bg-slate-950/45 border border-white/25 mt-0.5" />
        </div>
      )}

      {/* Subtle phone island notch for realism */}
      {device === 'phone' && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-1.5 top-1/2 -translate-y-1/2 w-[5px] h-6 rounded-full bg-black/90"
        />
      )}

      {/* Miniature touch controls on Phone / Tablet during level view */}
      {!isMenu &&
        displayCfg.touchControlsEnabled !== false &&
        (device === 'phone' || device === 'tablet') && (
          <MiniTouchOverlay displayCfg={displayCfg} hasAttack={hasAttack} size="mini" />
        )}
    </div>
  );
}

interface Lesson4AdaptationPreviewGridProps {
  project: Project;
  displayCfg: Required<RunnerDisplayConfig>;
  scene: AdaptationPreviewScene;
  onChangeScene: (next: AdaptationPreviewScene) => void;
  checkedIds: string[];
  onToggleCheck: (id: string) => void;
  onLaunchDevice: (device: PlaytestDeviceMode) => void;
}

export function Lesson4AdaptationPreviewGrid({
  project,
  displayCfg,
  scene,
  onChangeScene,
  checkedIds,
  onToggleCheck,
  onLaunchDevice,
}: Lesson4AdaptationPreviewGridProps) {
  const { levelBgUrl, startBgUrl, heroUrl } = useProjectPreviewAssets(project);
  const gameTitle = project.runnerGame.startScreen.title || 'Моя игра';
  const buttonText = project.runnerGame.startScreen.buttonText || 'Начать игру';
  const btnMetrics = useMemo(
    () => resolveButtonMetrics(project.runnerGame.startScreen),
    [project.runnerGame.startScreen],
  );
  const hasAttack = Boolean(
    project.runnerGame.character.poses?.attack ||
      project.runnerGame.character.gameplay?.attacks?.some(
        (a) => a === 'melee' || a === 'ranged',
      ),
  );

  const devices: Array<{
    id: PlaytestDeviceMode;
    title: string;
    ratio: string;
    note: string;
    testBtnLabel: string;
    checkLabel: string;
    icon: typeof Monitor;
  }> = [
    {
      id: 'desktop',
      title: 'Компьютер',
      ratio: '16:9',
      note: 'Родной размер игры',
      testBtnLabel: 'Протестировать на ПК',
      checkLabel: 'На компьютере всё хорошо',
      icon: Monitor,
    },
    {
      id: 'phone',
      title: 'Телефон',
      ratio: '19.5:9',
      note: 'Широкий экран + пальцы',
      testBtnLabel: 'Протестировать на телефоне',
      checkLabel: 'На телефоне всё хорошо',
      icon: Smartphone,
    },
    {
      id: 'tablet',
      title: 'Планшет',
      ratio: '4:3',
      note: 'Высокий экран + пальцы',
      testBtnLabel: 'Протестировать на планшете',
      checkLabel: 'На планшете всё хорошо',
      icon: Tablet,
    },
  ];

  const isBgCover = displayCfg.backgroundFit === 'cover-bleed';
  const safeMarginPct = Math.max(1, Math.min(5, displayCfg.edgeMarginPct || 2));

  return (
    <div
      data-testid="lesson4-adaptation-mini-previews"
      className="rounded-2xl bg-[#F4F8F7] border border-[#CFE2DF] p-3.5 sm:p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs sm:text-sm font-extrabold text-[#263D45]">
            Мини-превью: как игра адаптируется прямо сейчас
          </div>
          <div className="text-[11px] text-[#5B737B]">
            {isBgCover
              ? 'Фон на весь экран — без чёрных полос и дублей, а герой и предметы внутри остаются ровными.'
              : `Маленькие отступы ${safeMarginPct}% по краям — весь кадр 16:9 виден целиком.`}
          </div>
        </div>

        <div className="inline-flex items-center gap-1 rounded-xl bg-white p-1 border border-[#D4E2DF]">
          <button
            type="button"
            data-testid="adaptation-preview-scene-level"
            onClick={() => onChangeScene('level')}
            className={`min-h-[32px] px-3 rounded-lg text-xs font-extrabold cursor-pointer transition-colors ${
              scene === 'level'
                ? 'bg-[#20B5A7] text-white'
                : 'text-[#4C656C] hover:bg-[#F4F8F7]'
            }`}
          >
            Уровень (в игре)
          </button>
          <button
            type="button"
            data-testid="adaptation-preview-scene-menu"
            onClick={() => onChangeScene('menu')}
            className={`min-h-[32px] px-3 rounded-lg text-xs font-extrabold cursor-pointer transition-colors ${
              scene === 'menu'
                ? 'bg-[#20B5A7] text-white'
                : 'text-[#4C656C] hover:bg-[#F4F8F7]'
            }`}
          >
            Стартовая заставка
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
        {devices.map((dev) => {
          const Icon = dev.icon;
          const checkId = DEVICE_CHECK_IDS[dev.id];
          const checked = checkedIds.includes(checkId);
          return (
            <div
              key={dev.id}
              data-testid={`lesson4-device-card-${dev.id}`}
              className={`rounded-2xl bg-white border p-3 flex flex-col justify-between gap-2.5 h-full transition-colors ${
                checked ? 'border-[#20B5A7]' : 'border-[#DFE9E7]'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#263D45]">
                    <Icon className="w-4 h-4 text-[#168E86]" />
                    <span>{dev.title}</span>
                    <span className="text-[10px] font-bold text-[#667D82]">({dev.ratio})</span>
                  </div>
                  {checked && <CheckCircle2 className="w-4 h-4 text-[#20B5A7] shrink-0" />}
                </div>

                {/* Vertical alignment box so 19.5:9, 16:9, and 4:3 look authentic side by side */}
                <div className="h-[132px] sm:h-[144px] flex items-center justify-center rounded-xl bg-[#EEF3F2] p-2">
                  <div className={dev.id === 'tablet' ? 'w-[82%] max-w-[172px]' : 'w-full'}>
                    <SingleDeviceViewport
                      device={dev.id}
                      scene={scene}
                      displayCfg={displayCfg}
                      levelBgUrl={levelBgUrl}
                      startBgUrl={startBgUrl}
                      heroUrl={heroUrl}
                      gameTitle={gameTitle}
                      buttonText={buttonText}
                      btnMetrics={btnMetrics}
                      hasAttack={hasAttack}
                    />
                  </div>
                </div>

                <div className="text-[10px] text-[#667D82] text-center">{dev.note}</div>
              </div>

              <div className="space-y-1.5">
                <button
                  type="button"
                  data-testid={`lesson4-mini-launch-${dev.id}`}
                  onClick={() => onLaunchDevice(dev.id)}
                  className="w-full min-h-[36px] px-2.5 py-1.5 rounded-xl bg-[#263D45] hover:bg-[#192A30] text-white text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Play className="w-3 h-3 fill-current text-[#4EE1D2]" />
                  <span>{dev.testBtnLabel}</span>
                </button>

                <button
                  type="button"
                  data-testid={`lesson4-device-check-${dev.id}`}
                  onClick={() => onToggleCheck(checkId)}
                  className={`w-full min-h-[34px] px-2.5 py-1.5 rounded-xl border text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    checked
                      ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#4C656C] hover:border-[#20B5A7]/60'
                  }`}
                >
                  {checked ? (
                    <CheckSquare className="w-3.5 h-3.5 text-[#20B5A7] shrink-0" />
                  ) : (
                    <Square className="w-3.5 h-3.5 text-[#9AAEB2] shrink-0" />
                  )}
                  <span>{dev.checkLabel}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function TouchButtonsLivePreview({
  project,
  displayCfg,
}: {
  project: Project;
  displayCfg: Required<RunnerDisplayConfig>;
}) {
  const { levelBgUrl, heroUrl } = useProjectPreviewAssets(project);
  const hasAttack = Boolean(
    project.runnerGame.character.poses?.attack ||
      project.runnerGame.character.gameplay?.attacks?.some(
        (a) => a === 'melee' || a === 'ranged',
      ),
  );
  const marginPct =
    displayCfg.backgroundFit === 'soft-margin'
      ? Math.max(1, Math.min(5, displayCfg.edgeMarginPct || 2))
      : 0;

  return (
    <div
      data-testid="lesson4-touch-buttons-preview"
      className="rounded-2xl bg-[#EEF3F2] border border-[#CFE2DF] p-3.5 space-y-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-extrabold text-[#263D45]">
        <span>Живое превью кнопок на телефоне (19.5:9)</span>
        <span className="text-[#168E86]">
          {displayCfg.touchMoveSide === 'right' ? '← → справа' : '← → слева'} ·{' '}
          {displayCfg.touchButtonScale === 'compact'
            ? 'компактные'
            : displayCfg.touchButtonScale === 'large'
              ? 'крупные'
              : 'обычные'}{' '}
          ·{' '}
          {displayCfg.touchButtonOpacity === 'light'
            ? 'лёгкие'
            : displayCfg.touchButtonOpacity === 'solid'
              ? 'чёткие'
              : 'средние'}
        </span>
      </div>

      <div className="relative aspect-[19.5/9] w-full rounded-[22px] border-[5px] border-[#334155] bg-[#0F1B20] overflow-hidden shadow-md">
        <div
          className="w-full h-full flex items-center justify-center transition-[padding] duration-150"
          style={marginPct > 0 ? { padding: `${marginPct}%` } : undefined}
        >
          {levelBgUrl ? (
            <img
              src={levelBgUrl}
              alt=""
              className="w-full h-full object-cover object-center"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-b from-[#2B7C85] to-[#1A4D53]" />
          )}
        </div>

        {/* Hero positioned calmly in the middle so kids see whether buttons overlap the character */}
        <div className="pointer-events-none absolute inset-x-0 bottom-[18%] flex flex-col items-center">
          {heroUrl ? (
            <img
              src={heroUrl}
              alt=""
              className="h-14 sm:h-16 w-auto object-contain drop-shadow-[0_3px_6px_rgba(0,0,0,0.45)]"
            />
          ) : (
            <div className="w-9 h-11 rounded-lg bg-[#14B8A6] border-2 border-white/80 shadow" />
          )}
        </div>

        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 w-[7px] h-10 rounded-full bg-black/90"
        />

        {displayCfg.touchControlsEnabled !== false ? (
          <MiniTouchOverlay displayCfg={displayCfg} hasAttack={hasAttack} size="large" />
        ) : (
          <div className="absolute inset-0 flex items-end justify-center pb-3 pointer-events-none">
            <span className="px-3 py-1 rounded-full bg-slate-950/75 text-white text-[11px] font-bold">
              Сенсорные кнопки сейчас выключены — включи их слева
            </span>
          </div>
        )}
      </div>

      <p className="text-[11px] text-[#5B737B] leading-snug">
        Проверь, чтобы кнопки лежали в нижних углах, не закрывали героя и чтобы до них было удобно дотягиваться большими пальцами!
      </p>
    </div>
  );
}
