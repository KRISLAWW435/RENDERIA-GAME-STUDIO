import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Eye,
  Hand,
  Maximize2,
  Monitor,
  Palette,
  Play,
  RotateCw,
  Smartphone,
  Sparkles,
  Swords,
  Tablet,
} from 'lucide-react';
import {
  LESSON4_TOUCH_SCALE_OPTIONS,
  getRunnerDisplayConfig,
  resolveEffectiveBackgroundFit,
} from '../../../data/lesson4Config';
import { THEME_PACKS } from '../../../assets/starterLibrary';
import type {
  Lesson4ProgressState,
  PlaytestDeviceMode,
  Project,
  RunnerBackgroundFitMode,
  RunnerDisplayConfig,
} from '../../../types/project';
import { getProjectDisplayTitle } from '../../../utils/projectStatus';
import { soundFx } from '../../../utils/soundFx';
import { AssetBlobImage, SpriteImage } from '../../common/SpriteImage';
import { PlayPreviewStage, type PlayPreviewControlsApi } from '../../game-builder/PlayPreviewStage';

interface Lesson4AdaptationPreviewGridProps {
  project: Project;
  part: 1 | 2;
  previewedDevices: PlaytestDeviceMode[];
  confirmedDevices: PlaytestDeviceMode[];
  touchLiveTested?: boolean;
  touchTestChecks?: Lesson4ProgressState['touchTestChecks'];
  onUpdateDisplay: (patch: Partial<RunnerDisplayConfig>) => void;
  onPreviewDevice: (device: PlaytestDeviceMode) => void;
  onConfirmDevice: (device: PlaytestDeviceMode) => void;
  onLaunchDeviceModal?: (device: PlaytestDeviceMode, orientation?: 'landscape' | 'portrait') => void;
  onTouchTestAction?: (action: 'move' | 'jump' | 'attack') => void;
  onConfirmTouchConvenient?: () => void;
  onOpenStartScreenEditor?: () => void;
}

const DEVICE_CARDS: Array<{
  id: PlaytestDeviceMode;
  label: string;
  ratioLabel: string;
  portraitRatioLabel?: string;
  hint: string;
  icon: typeof Monitor;
}> = [
  {
    id: 'desktop',
    label: 'Компьютер',
    ratioLabel: '16:9',
    hint: 'Широкий экран для игры с клавиатуры',
    icon: Monitor,
  },
  {
    id: 'tablet',
    label: 'Планшет',
    ratioLabel: '4:3',
    portraitRatioLabel: '3:4',
    hint: 'Проверь горизонтальный (4:3) и вертикальный (3:4) виды',
    icon: Tablet,
  },
  {
    id: 'phone',
    label: 'Телефон',
    ratioLabel: '19.5:9',
    portraitRatioLabel: '9:19.5',
    hint: 'Широкий экран смартфона + сенсорные кнопки',
    icon: Smartphone,
  },
];

function ArtworkThumb({
  projectId,
  assetRef,
  alt,
  className,
}: {
  projectId: string;
  assetRef: string;
  alt: string;
  className: string;
}) {
  if (assetRef.startsWith('blob:')) {
    return (
      <AssetBlobImage
        projectId={projectId}
        assetId={assetRef}
        alt={alt}
        className={className}
      />
    );
  }
  return (
    <SpriteImage
      spriteKey={assetRef.replace(/^preset:/, '')}
      alt={alt}
      className={className}
    />
  );
}

export function Lesson4AdaptationPreviewGrid({
  project,
  part,
  previewedDevices,
  confirmedDevices,
  touchLiveTested = false,
  touchTestChecks,
  onUpdateDisplay,
  onPreviewDevice,
  onConfirmDevice,
  onLaunchDeviceModal,
  onTouchTestAction,
  onConfirmTouchConvenient,
  onOpenStartScreenEditor,
}: Lesson4AdaptationPreviewGridProps) {
  const disp = getRunnerDisplayConfig(project);
  const [activeDevice, setActiveDevice] = useState<PlaytestDeviceMode>('desktop');
  const [sceneMode, setSceneMode] = useState<'menu' | 'level'>('menu');
  const [deviceOrientations, setDeviceOrientations] = useState<
    Record<'tablet' | 'phone', 'landscape' | 'portrait'>
  >({
    tablet: 'landscape',
    phone: 'landscape',
  });
  const [portraitInlineDismissed, setPortraitInlineDismissed] = useState(false);

  // Part 2 inline multi-touch testing refs & state
  const inlineControlsApiRef = useRef<PlayPreviewControlsApi | null>(null);
  const inlineDpadRef = useRef<HTMLDivElement>(null);
  const inlineDpadPtrRef = useRef<number | null>(null);
  const inlineJumpPtrRef = useRef<number | null>(null);
  const inlineAttackPtrRef = useRef<number | null>(null);
  const [inlineDir, setInlineDir] = useState<'left' | 'right' | null>(null);
  const [inlineJumpPressed, setInlineJumpPressed] = useState(false);
  const [inlineAttackPressed, setInlineAttackPressed] = useState(false);

  useEffect(() => {
    return () => {
      inlineControlsApiRef.current?.setControl('left', false);
      inlineControlsApiRef.current?.setControl('right', false);
    };
  }, []);

  const hasAttack = Boolean(
    project.runnerGame.character.poses?.attack ||
      project.runnerGame.character.gameplay?.attacks?.some(
        (a) => a === 'melee' || a === 'ranged',
      ),
  );

  const themePack =
    THEME_PACKS.find((t) => t.id === project.runnerGame.themeId) || THEME_PACKS[0];
  const heroSpriteRef =
    project.runnerGame.character.poses?.idle ||
    project.runnerGame.character.lesson1HeroRef ||
    'preset:char:explorer:idle';
  const menuBgRef =
    project.runnerGame.startScreen.startScreenArtworkRef ||
    project.runnerGame.startScreen.backgroundRef ||
    `preset:bg:${themePack.id}`;
  const levelBgRef =
    project.runnerGame.levels?.[0]?.backgroundRef ||
    project.runnerGame.startScreen.backgroundRef ||
    `preset:bg:${themePack.id}`;
  const comparisonBgRef = sceneMode === 'menu' ? menuBgRef : levelBgRef;
  const gameTitle = getProjectDisplayTitle(project);

  const activeOrientation =
    activeDevice === 'desktop' ? 'landscape' : deviceOrientations[activeDevice];
  const effectiveActiveFit = resolveEffectiveBackgroundFit(disp, activeDevice);
  const perDeviceMode = disp.deviceBackgroundScope === 'per-device';

  const handleSelectDevice = (deviceId: PlaytestDeviceMode) => {
    soundFx.playClick();
    setActiveDevice(deviceId);
    setPortraitInlineDismissed(false);
    onPreviewDevice(deviceId);
  };

  const handleSelectBackgroundFit = (mode: RunnerBackgroundFitMode) => {
    soundFx.playClick();
    const startFit = mode === 'soft-margin' ? 'ambient-fill' : 'cover-fill';
    if (perDeviceMode) {
      onUpdateDisplay({
        deviceBackgroundFits: {
          ...disp.deviceBackgroundFits,
          [activeDevice]: mode,
        },
        ...(activeDevice === 'desktop' ? { backgroundFit: mode, startScreenFit: startFit } : {}),
      });
    } else {
      onUpdateDisplay({
        backgroundFit: mode,
        startScreenFit: startFit,
      });
    }
  };

  const toggleOrientation = (target: 'tablet' | 'phone') => {
    soundFx.playClick();
    setPortraitInlineDismissed(false);
    setDeviceOrientations((prev) => ({
      ...prev,
      [target]: prev[target] === 'landscape' ? 'portrait' : 'landscape',
    }));
  };

  // Proportional preview container class for Part 1 live game stage
  const previewFrameContainerStyle: React.CSSProperties =
    activeDevice === 'desktop'
      ? { width: '100%', maxWidth: '680px', aspectRatio: '16 / 9' }
      : activeDevice === 'tablet'
        ? activeOrientation === 'landscape'
          ? { width: '100%', maxWidth: '520px', aspectRatio: '4 / 3' }
          : { width: '100%', maxWidth: '330px', aspectRatio: '3 / 4' }
        : activeOrientation === 'landscape'
          ? { width: '100%', maxWidth: '660px', aspectRatio: '19.5 / 9' }
          : { width: '100%', maxWidth: '250px', aspectRatio: '9 / 19.5' };

  const showPhonePortraitGuard =
    activeDevice === 'phone' && activeOrientation === 'portrait' && !portraitInlineDismissed;

  // Inline multi-touch handlers for Part 2
  const setInlineMove = (next: 'left' | 'right' | null) => {
    setInlineDir((prev) => {
      if (prev === next) return prev;
      if (prev) inlineControlsApiRef.current?.setControl(prev, false);
      if (next) inlineControlsApiRef.current?.setControl(next, true);
      return next;
    });
  };

  const resolveInlineDir = (clientX: number): 'left' | 'right' => {
    const el = inlineDpadRef.current;
    if (!el) return 'left';
    const rect = el.getBoundingClientRect();
    return clientX < rect.left + rect.width / 2 ? 'left' : 'right';
  };

  if (part === 1) {
    const all3Confirmed =
      confirmedDevices.includes('desktop') &&
      confirmedDevices.includes('tablet') &&
      confirmedDevices.includes('phone');

    return (
      <div className="space-y-5" data-testid="lesson4-part1-screens">
        {/* Heading + Subtitle */}
        <div className="rounded-3xl bg-white border border-[#DFE9E7] p-5 space-y-4">
          <div className="space-y-1.5">
            <h2 className="font-display font-extrabold text-xl text-[#263D45]">
              1. Как твоя игра выглядит на разных экранах?
            </h2>
            <p className="text-sm text-[#4C656C] leading-relaxed">
              Открой свою игру на разных экранах. Проверь, хорошо ли виден герой, не обрезалось ли название и не исчезли ли важные части игрового мира.
            </p>
            <p className="text-xs text-[#667D82]">
              Внизу работает симуляция экранов в браузере, чтобы ты заранее увидел границы. На настоящем телефоне дополнительно включаются реальные сенсорные кнопки.
            </p>
          </div>

          {/* 3 Proportional Device Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {DEVICE_CARDS.map((card) => {
              const Icon = card.icon;
              const isSelected = activeDevice === card.id;
              const isPreviewed = previewedDevices.includes(card.id);
              const isConfirmed = confirmedDevices.includes(card.id);
              const statusLabel = isConfirmed
                ? 'Проверено ✓'
                : isSelected
                  ? 'Просматривается'
                  : isPreviewed
                    ? 'Просмотрено'
                    : 'Не проверено';

              const cardFit = resolveEffectiveBackgroundFit(disp, card.id);
              const orientForCard =
                card.id === 'desktop' ? 'landscape' : deviceOrientations[card.id];
              const cardRatioText =
                orientForCard === 'portrait' && card.portraitRatioLabel
                  ? card.portraitRatioLabel
                  : card.ratioLabel;

              return (
                <div
                  key={card.id}
                  data-testid={`lesson4-device-card-${card.id}`}
                  className={`rounded-2xl border-2 p-4 flex flex-col justify-between gap-3 transition-colors ${
                    isSelected
                      ? 'border-[#20B5A7] bg-[#F2FBF9]'
                      : isConfirmed
                        ? 'border-[#20B5A7]/50 bg-[#F8FBFA]'
                        : 'border-[#DFE9E7] bg-white'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-[#EAF8F6] text-[#168E86] flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="font-display font-extrabold text-sm text-[#263D45] truncate">
                            {card.label}
                          </div>
                          <div className="text-[11px] font-bold text-[#667D82]">
                            Экран {cardRatioText} ·{' '}
                            {cardFit === 'soft-margin' ? 'Весь фон' : 'На весь экран'}
                          </div>
                        </div>
                      </div>
                      <span
                        data-testid={`lesson4-device-status-${card.id}`}
                        className={`px-2 py-0.5 rounded-lg text-[11px] font-extrabold shrink-0 ${
                          isConfirmed
                            ? 'bg-[#EAF8F6] text-[#116E67] border border-[#20B5A7]/45'
                            : isSelected || isPreviewed
                              ? 'bg-[#FFF9E8] text-[#8B5E00] border border-[#F3C54A]/65'
                              : 'bg-[#F4F8F7] text-[#667D82] border border-[#DFE9E7]'
                        }`}
                      >
                        {statusLabel}
                      </span>
                    </div>

                    {/* Proportional Visual Silhouette */}
                    <div className="h-20 rounded-xl bg-[#102027] flex items-center justify-center p-2.5 overflow-hidden">
                      <div
                        className={`relative rounded-lg border border-white/25 overflow-hidden flex items-center justify-center bg-[#182E38] ${
                          card.id === 'desktop'
                            ? 'w-[106px] h-[60px]'
                            : card.id === 'tablet'
                              ? orientForCard === 'landscape'
                                ? 'w-[80px] h-[60px]'
                                : 'w-[45px] h-[60px]'
                              : orientForCard === 'landscape'
                                ? 'w-[126px] h-[58px]'
                                : 'w-[30px] h-[64px]'
                        }`}
                      >
                        <ArtworkThumb
                          projectId={project.projectId}
                          assetRef={menuBgRef}
                          alt={card.label}
                          className={`w-full h-full ${
                            cardFit === 'soft-margin' ? 'object-contain' : 'object-cover'
                          }`}
                        />
                      </div>
                    </div>

                    <p className="text-xs text-[#4C656C] leading-snug">{card.hint}</p>
                  </div>

                  <div className="space-y-2">
                    <button
                      type="button"
                      data-testid={`lesson4-preview-${card.id}-btn`}
                      onClick={() => handleSelectDevice(card.id)}
                      className={`w-full min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[#263D45] text-white'
                          : 'bg-[#20B5A7] hover:bg-[#19998D] text-white'
                      }`}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Открыть предпросмотр</span>
                    </button>

                    <button
                      type="button"
                      data-testid={`lesson4-confirm-${card.id}-btn`}
                      disabled={!isPreviewed && !isConfirmed}
                      onClick={() => {
                        soundFx.playSuccess();
                        onConfirmDevice(card.id);
                      }}
                      className={`w-full min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                        isConfirmed
                          ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67] cursor-default'
                          : isPreviewed
                            ? 'bg-white hover:bg-[#EAF8F6] border-[#20B5A7]/60 text-[#116E67] cursor-pointer'
                            : 'bg-[#F4F8F7] border-[#DFE9E7] text-[#9EB2B6] cursor-not-allowed'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        {isConfirmed
                          ? 'Экран проверен ✓'
                          : isPreviewed
                            ? 'Подтвердить: всё видно хорошо'
                            : 'Сначала открой предпросмотр'}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {all3Confirmed && (
            <div className="rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/40 px-4 py-2.5 flex items-center gap-2 text-xs font-extrabold text-[#116E67]">
              <CheckCircle2 className="w-4 h-4 text-[#20B5A7] shrink-0" />
              <span>Все три экрана проверены — переходи ко второй части или проверь настройки фона ниже.</span>
            </div>
          )}
        </div>

        {/* Live Real-Game Adaptive Preview Frame */}
        <div
          data-testid="lesson4-live-device-stage"
          className="rounded-3xl bg-[#0E1C22] border border-[#253C46] p-4 sm:p-5 space-y-3 text-white"
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-extrabold text-[#7AE4D9] uppercase tracking-wider">
                Живой предпросмотр ·{' '}
                {DEVICE_CARDS.find((d) => d.id === activeDevice)?.label}
              </span>
              {activeDevice !== 'desktop' && (
                <button
                  type="button"
                  data-testid="lesson4-toggle-orientation-btn"
                  onClick={() => toggleOrientation(activeDevice)}
                  className="min-h-[32px] px-2.5 py-1 rounded-xl bg-white/10 hover:bg-white/20 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>
                    {activeDevice === 'tablet'
                      ? activeOrientation === 'landscape'
                        ? '4:3 (горизонтально)'
                        : '3:4 (вертикально)'
                      : activeOrientation === 'landscape'
                        ? '19.5:9 (горизонтально)'
                        : '9:19.5 (вертикально)'}
                  </span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl bg-white/10 p-0.5 border border-white/15">
                <button
                  type="button"
                  data-testid="lesson4-scene-menu-btn"
                  onClick={() => {
                    soundFx.playClick();
                    setSceneMode('menu');
                  }}
                  className={`min-h-[30px] px-3 py-1 rounded-lg text-xs font-extrabold cursor-pointer ${
                    sceneMode === 'menu' ? 'bg-[#20B5A7] text-white' : 'text-white/75 hover:text-white'
                  }`}
                >
                  Стартовая заставка
                </button>
                <button
                  type="button"
                  data-testid="lesson4-scene-level-btn"
                  onClick={() => {
                    soundFx.playClick();
                    setSceneMode('level');
                  }}
                  className={`min-h-[30px] px-3 py-1 rounded-lg text-xs font-extrabold cursor-pointer ${
                    sceneMode === 'level' ? 'bg-[#20B5A7] text-white' : 'text-white/75 hover:text-white'
                  }`}
                >
                  Уровень
                </button>
              </div>

              {onLaunchDeviceModal && (
                <button
                  type="button"
                  data-testid="lesson4-open-device-fullscreen-btn"
                  onClick={() => onLaunchDeviceModal(activeDevice, activeOrientation)}
                  className="min-h-[32px] px-3 py-1 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Открыть крупно</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex justify-center items-center py-2">
            <div
              data-testid={`lesson4-preview-frame-${activeDevice}`}
              style={previewFrameContainerStyle}
              className="relative rounded-2xl overflow-hidden border-[3px] border-[#425863] bg-[#091318] shadow-2xl transition-all duration-200"
            >
              {showPhonePortraitGuard ? (
                <div
                  data-testid="lesson4-portrait-rotate-guard"
                  className="absolute inset-0 z-20 bg-[#102028] flex flex-col items-center justify-center p-5 text-center gap-3"
                >
                  <RotateCw className="w-8 h-8 text-[#4EE1D2]" />
                  <div className="font-display font-extrabold text-sm leading-snug">
                    Поверни телефон горизонтально, чтобы играть
                  </div>
                  <p className="text-[11px] text-white/75 leading-relaxed">
                    В вертикальном положении широкий уровень 16:9 не растягивается, а ждёт горизонтального поворота.
                  </p>
                  <div className="flex flex-col gap-1.5 w-full">
                    <button
                      type="button"
                      onClick={() => toggleOrientation('phone')}
                      className="min-h-[36px] px-3 rounded-xl bg-[#20B5A7] text-white text-xs font-extrabold cursor-pointer"
                    >
                      Повернуть 19.5:9
                    </button>
                    <button
                      type="button"
                      onClick={() => setPortraitInlineDismissed(true)}
                      className="min-h-[32px] px-3 rounded-xl bg-white/10 text-white/85 text-[11px] font-bold cursor-pointer"
                    >
                      Посмотреть вертикально
                    </button>
                  </div>
                </div>
              ) : (
                <PlayPreviewStage
                  key={`${activeDevice}-${sceneMode}-${activeOrientation}`}
                  project={project}
                  activeLevelIndex={0}
                  previewTarget={sceneMode}
                  autoStartLevel={sceneMode === 'level'}
                  allowDebugToggles={false}
                  defaultShowSafeZones={false}
                  fillContainer={true}
                  deviceMode={activeDevice}
                  hideToolbarControls={true}
                  hideBottomControls={true}
                  suppressPortraitOverlay={true}
                  standaloneFullscreen={false}
                />
              )}
            </div>
          </div>
        </div>

        {/* Side-by-Side Visual Comparison: Option A vs Option B using Student's REAL Artwork */}
        <div className="rounded-3xl bg-white border border-[#DFE9E7] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display font-extrabold text-base sm:text-lg text-[#263D45]">
                Как показывать фон, если экран другой формы?
              </h3>
              <p className="text-xs text-[#4C656C] mt-0.5">
                Эта настройка меняет только фон по краям — размер героя, платформы и физика остаются одинаковыми.
              </p>
            </div>
            <div className="inline-flex rounded-xl bg-[#F4F8F7] border border-[#DFE9E7] p-0.5">
              <button
                type="button"
                data-testid="lesson4-bg-scope-all"
                onClick={() => {
                  soundFx.playClick();
                  onUpdateDisplay({ deviceBackgroundScope: 'all' });
                }}
                className={`min-h-[32px] px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                  !perDeviceMode ? 'bg-[#20B5A7] text-white' : 'text-[#4C656C] hover:text-[#263D45]'
                }`}
              >
                Для всех экранов
              </button>
              <button
                type="button"
                data-testid="lesson4-bg-scope-per-device"
                onClick={() => {
                  soundFx.playClick();
                  onUpdateDisplay({ deviceBackgroundScope: 'per-device' });
                }}
                className={`min-h-[32px] px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                  perDeviceMode ? 'bg-[#20B5A7] text-white' : 'text-[#4C656C] hover:text-[#263D45]'
                }`}
              >
                Отдельно для {DEVICE_CARDS.find((d) => d.id === activeDevice)?.label}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Вариант А — Заполнить экран */}
            <button
              type="button"
              data-testid="lesson4-bgfit-cover"
              onClick={() => handleSelectBackgroundFit('cover-bleed')}
              className={`rounded-2xl border-2 p-4 text-left space-y-3 cursor-pointer transition-all ${
                effectiveActiveFit === 'cover-bleed'
                  ? 'border-[#20B5A7] bg-[#EAF8F6] shadow-sm'
                  : 'border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7]/55'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display font-extrabold text-sm text-[#263D45]">
                  Вариант А. Заполнить экран
                </span>
                {effectiveActiveFit === 'cover-bleed' && (
                  <span className="px-2 py-0.5 rounded-lg bg-[#20B5A7] text-white text-[11px] font-extrabold">
                    Выбрано
                  </span>
                )}
              </div>

              <div className="aspect-[19.5/9] w-full rounded-xl overflow-hidden border border-[#253C46]/25 bg-[#102028] relative">
                <ArtworkThumb
                  projectId={project.projectId}
                  assetRef={comparisonBgRef}
                  alt="Вариант А — заполнить экран"
                  className="w-full h-full object-cover object-center"
                />
              </div>

              <p className="text-xs text-[#3D555C] leading-relaxed">
                Фон занимает всю площадь экрана. Если пропорции не совпадают, часть фоновой картинки может скрыться по краям.
              </p>
            </button>

            {/* Вариант Б — Показать весь фон */}
            <button
              type="button"
              data-testid="lesson4-bgfit-soft"
              onClick={() => handleSelectBackgroundFit('soft-margin')}
              className={`rounded-2xl border-2 p-4 text-left space-y-3 cursor-pointer transition-all ${
                effectiveActiveFit === 'soft-margin'
                  ? 'border-[#20B5A7] bg-[#EAF8F6] shadow-sm'
                  : 'border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7]/55'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display font-extrabold text-sm text-[#263D45]">
                  Вариант Б. Показать весь фон
                </span>
                {effectiveActiveFit === 'soft-margin' && (
                  <span className="px-2 py-0.5 rounded-lg bg-[#20B5A7] text-white text-[11px] font-extrabold">
                    Выбрано
                  </span>
                )}
              </div>

              <div
                className="aspect-[19.5/9] w-full rounded-xl overflow-hidden border border-[#253C46]/25 relative flex items-center justify-center p-1.5"
                style={{
                  background: `radial-gradient(circle at 50% 45%, ${themePack.accentHex} 0%, ${themePack.groundColor} 65%, #16303A 100%)`,
                }}
              >
                <ArtworkThumb
                  projectId={project.projectId}
                  assetRef={comparisonBgRef}
                  alt=""
                  className="absolute inset-0 w-full h-full object-cover scale-150 blur-xl opacity-75 pointer-events-none"
                />
                <div className="relative z-10 h-full aspect-video rounded-md overflow-hidden border border-white/30 shadow-md">
                  <ArtworkThumb
                    projectId={project.projectId}
                    assetRef={comparisonBgRef}
                    alt="Вариант Б — показать весь фон"
                    className="w-full h-full object-contain"
                  />
                </div>
              </div>

              <p className="text-xs text-[#3D555C] leading-relaxed">
                Вся картинка остаётся видимой. Если экран шире или выше изображения, свободное пространство заполняется подходящим фоном без чёрных полос.
              </p>
            </button>
          </div>
        </div>

        {/* Start Screen Card */}
        <div
          data-testid="lesson4-startscreen-card"
          className="rounded-3xl bg-[#F8FBFA] border border-[#DFE9E7] p-5 flex flex-wrap items-center justify-between gap-4"
        >
          <div className="flex items-center gap-4 min-w-[240px] flex-1">
            <div className="w-28 aspect-video rounded-xl overflow-hidden border border-[#DFE9E7] bg-[#14252C] relative shrink-0 flex items-center justify-center">
              <ArtworkThumb
                projectId={project.projectId}
                assetRef={menuBgRef}
                alt={gameTitle}
                className="w-full h-full object-cover"
              />
              <ArtworkThumb
                projectId={project.projectId}
                assetRef={heroSpriteRef}
                alt="Герой"
                className="absolute bottom-1 w-8 h-8 object-contain drop-shadow"
              />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#168E86]">
                <Palette className="w-3.5 h-3.5" />
                <span>Стартовый экран · {gameTitle}</span>
              </div>
              <h3 className="font-display font-extrabold text-base sm:text-lg text-[#263D45]">
                Проверь главное меню
              </h3>
              <p className="text-xs sm:text-sm text-[#4C656C] leading-relaxed">
                Посмотри, хорошо ли расположены название игры, герой и кнопка PLAY
              </p>
            </div>
          </div>

          {onOpenStartScreenEditor && (
            <button
              type="button"
              data-testid="lesson4-edit-start-screen-btn"
              onClick={() => {
                soundFx.playClick();
                onOpenStartScreenEditor();
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-white hover:bg-[#EAF8F6] border border-[#20B5A7]/50 text-[#116E67] text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-[#20B5A7]" />
              <span>Изменить стартовую заставку</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // PART 2: Touch Controls Configuration & Live Test
  const movedDone = Boolean(touchTestChecks?.moved);
  const jumpedDone = Boolean(touchTestChecks?.jumped);
  const attackedDone = Boolean(touchTestChecks?.attacked);
  const convenientDone = Boolean(touchLiveTested && touchTestChecks?.convenient);
  const touchButtonsTestedEnough = movedDone && jumpedDone && (!hasAttack || attackedDone);
  const touchScaleVal = disp.touchButtonScale === 'large' ? 1.18 : 1;

  return (
    <div className="space-y-5" data-testid="lesson4-part2-controls">
      <div className="rounded-3xl bg-white border border-[#DFE9E7] p-5 space-y-5">
        <div className="space-y-1.5">
          <h2 className="font-display font-extrabold text-xl text-[#263D45]">
            2. Проверь управление на телефоне и планшете
          </h2>
          <p className="text-sm text-[#4C656C] leading-relaxed">
            На компьютере герой управляется клавиатурой, а на телефоне или планшете — касанием экрана. Проверь, удобно ли нажимать кнопки и не закрывают ли они игровую сцену.
          </p>
        </div>

        {/* 2 Visual Diagram Cards for Button Side */}
        <div className="space-y-2.5">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[#168E86]">
            Выбери расположение кнопок
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Option A: Left movement, Right actions */}
            <button
              type="button"
              data-testid="lesson4-touch-side-left"
              onClick={() => {
                soundFx.playClick();
                onUpdateDisplay({ touchMoveSide: 'left', touchControlsEnabled: true });
              }}
              className={`rounded-2xl border-2 p-4 text-left space-y-3 cursor-pointer transition-all ${
                disp.touchMoveSide === 'left'
                  ? 'border-[#20B5A7] bg-[#EAF8F6] shadow-sm'
                  : 'border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7]/50'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="font-display font-extrabold text-sm text-[#263D45] leading-snug">
                  Вариант А — управление слева, действия справа (рекомендуется)
                </span>
                {disp.touchMoveSide === 'left' && (
                  <span className="px-2 py-0.5 rounded-lg bg-[#20B5A7] text-white text-[11px] font-extrabold shrink-0">
                    Выбрано
                  </span>
                )}
              </div>

              <div className="relative aspect-[19.5/9] rounded-xl overflow-hidden bg-[#12242C] border border-white/20">
                <ArtworkThumb
                  projectId={project.projectId}
                  assetRef={levelBgRef}
                  alt=""
                  className="w-full h-full object-cover opacity-85"
                />
                <div className="absolute inset-0 flex items-center justify-center">
                  <ArtworkThumb
                    projectId={project.projectId}
                    assetRef={heroSpriteRef}
                    alt="Герой"
                    className="w-12 h-12 object-contain drop-shadow-md"
                  />
                </div>
                <div className="absolute inset-x-2.5 bottom-2 flex items-end justify-between">
                  <div className="px-2 py-1 rounded-full bg-slate-950/65 border border-white/40 text-white text-[11px] font-extrabold">
                    ← →
                  </div>
                  <div className="flex items-end gap-1.5">
                    {hasAttack && (
                      <div className="w-8 h-8 rounded-full bg-[#F28C69]/90 border border-white/60 text-white text-[9px] font-extrabold flex items-center justify-center mb-1.5">
                        Удар
                      </div>
                    )}
                    <div className="w-10 h-10 rounded-full bg-[#20B5A7]/90 border border-white/70 text-white text-[9px] font-extrabold flex items-center justify-center">
                      Прыг
                    </div>
                  </div>
                </div>
              </div>
            </button>

            {/* Option B: Right movement, Left actions */}
            <button
              type="button"
              data-testid="lesson4-touch-side-right"
              onClick={() => {
                soundFx.playClick();
                onUpdateDisplay({ touchMoveSide: 'right', touchControlsEnabled: true });
              }}
              className={`rounded-2xl border-2 p-4 text-left space-y-3 cursor-pointer transition-all ${
                disp.touchMoveSide === 'right'
                  ? 'border-[#20B5A7] bg-[#EAF8F6] shadow-sm'
                  : 'border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7]/50'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="font-display font-extrabold text-sm text-[#263D45] leading-snug">
                  Вариант Б — управление справа, действия слева
                </span>
                {disp.touchMoveSide === 'right' && (
                  <span className="px-2 py-0.5 rounded-lg bg-[#20B5A7] text-white text-[11px] font-extrabold shrink-0">
                    Выбрано
                  </span>
                )}
              </div>

              <div className="relative aspect-[19.5/9] rounded-xl overflow-hidden bg-[#12242C] border border-white/20">
                <ArtworkThumb
                  projectId={project.projectId}
                  assetRef={levelBgRef}
                  alt=""
                  className="w-full h-full object-cover opacity-85"
                />
                <div className="absolute inset-0 flex items-center justify-center">
                  <ArtworkThumb
                    projectId={project.projectId}
                    assetRef={heroSpriteRef}
                    alt="Герой"
                    className="w-12 h-12 object-contain drop-shadow-md"
                  />
                </div>
                <div className="absolute inset-x-2.5 bottom-2 flex items-end justify-between">
                  <div className="flex items-end gap-1.5">
                    <div className="w-10 h-10 rounded-full bg-[#20B5A7]/90 border border-white/70 text-white text-[9px] font-extrabold flex items-center justify-center">
                      Прыг
                    </div>
                    {hasAttack && (
                      <div className="w-8 h-8 rounded-full bg-[#F28C69]/90 border border-white/60 text-white text-[9px] font-extrabold flex items-center justify-center mb-1.5">
                        Удар
                      </div>
                    )}
                  </div>
                  <div className="px-2 py-1 rounded-full bg-slate-950/65 border border-white/40 text-white text-[11px] font-extrabold">
                    ← →
                  </div>
                </div>
              </div>
            </button>
          </div>
        </div>

        {/* 2 Clean Size Options */}
        <div className="space-y-2">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[#168E86]">
            Выбери размер кнопок
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {LESSON4_TOUCH_SCALE_OPTIONS.map((opt) => {
              const selected =
                opt.id === 'normal'
                  ? disp.touchButtonScale !== 'large'
                  : disp.touchButtonScale === 'large';
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`lesson4-touch-scale-${opt.id}`}
                  onClick={() => {
                    soundFx.playClick();
                    onUpdateDisplay({ touchButtonScale: opt.id });
                  }}
                  className={`rounded-2xl border-2 px-4 py-3 text-left flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                    selected
                      ? 'border-[#20B5A7] bg-[#EAF8F6] text-[#116E67]'
                      : 'border-[#DFE9E7] bg-[#F8FBFA] text-[#263D45] hover:border-[#20B5A7]/50'
                  }`}
                >
                  <div>
                    <div className="font-display font-extrabold text-sm">{opt.label}</div>
                    <div className="text-xs opacity-80">{opt.desc}</div>
                  </div>
                  {selected && <CheckCircle2 className="w-5 h-5 text-[#20B5A7] shrink-0" />}
                </button>
              );
            })}
          </div>
          {!hasAttack && (
            <p className="text-xs text-[#667D82]" data-testid="lesson4-no-attack-note">
              У твоего героя сейчас нет атаки — кнопка удара скрыта, чтобы не занимать экран.
            </p>
          )}
        </div>
      </div>

      {/* Interactive Live Multi-Touch Sandbox on Real Game */}
      <div
        data-testid="lesson4-touch-live-stage"
        className="rounded-3xl bg-[#0E1C22] border border-[#253C46] p-4 sm:p-5 space-y-4 text-white"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#4EE1D2] uppercase tracking-wider">
              <Hand className="w-3.5 h-3.5" />
              <span>Живой тест сенсорных кнопок</span>
            </div>
            <p className="text-xs text-white/80 mt-0.5">
              Нажимай кнопки прямо на экране ниже — можно удерживать движение и одновременно прыгать!
            </p>
          </div>
          {onLaunchDeviceModal && (
            <button
              type="button"
              data-testid="lesson4-open-touch-test-btn"
              onClick={() => onLaunchDeviceModal('phone', 'landscape')}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Smartphone className="w-3.5 h-3.5 text-[#4EE1D2]" />
              <span>Открыть на макете телефона</span>
            </button>
          )}
        </div>

        <div className="flex justify-center">
          <div className="relative w-full max-w-[660px] aspect-[19.5/9] rounded-2xl overflow-hidden border-[3px] border-[#425863] bg-[#091318] shadow-2xl">
            <PlayPreviewStage
              project={project}
              activeLevelIndex={0}
              previewTarget="level"
              autoStartLevel={true}
              allowDebugToggles={false}
              defaultShowSafeZones={false}
              fillContainer={true}
              deviceMode="phone"
              hideToolbarControls={true}
              hideBottomControls={true}
              suppressPortraitOverlay={true}
              onControlsApiReady={(api) => {
                inlineControlsApiRef.current = api;
              }}
            />

            {/* Live Overlaid Multi-Touch Controls matching chosen layout & scale */}
            <div
              data-testid="inline-touch-pad-test"
              className="pointer-events-none absolute inset-x-0 bottom-0 z-30 px-5 pb-4 flex items-end justify-between"
            >
              {disp.touchMoveSide === 'right' ? (
                <>
                  <div
                    className="flex items-end gap-2.5 origin-bottom-left"
                    style={{ transform: `scale(${touchScaleVal})` }}
                  >
                    <button
                      type="button"
                      data-testid="inline-touch-jump-btn"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        inlineJumpPtrRef.current = e.pointerId;
                        e.currentTarget.setPointerCapture?.(e.pointerId);
                        setInlineJumpPressed(true);
                        inlineControlsApiRef.current?.jump();
                        onTouchTestAction?.('jump');
                      }}
                      onPointerUp={(e) => {
                        if (inlineJumpPtrRef.current !== null && e.pointerId !== inlineJumpPtrRef.current) return;
                        inlineJumpPtrRef.current = null;
                        setInlineJumpPressed(false);
                      }}
                      onPointerCancel={() => {
                        inlineJumpPtrRef.current = null;
                        setInlineJumpPressed(false);
                      }}
                      className={`pointer-events-auto w-14 h-14 sm:w-16 sm:h-16 rounded-full border-2 flex flex-col items-center justify-center text-white touch-none select-none cursor-pointer ${
                        inlineJumpPressed
                          ? 'bg-[#20B5A7] border-white scale-90'
                          : 'bg-[#20B5A7]/65 border-white/65'
                      }`}
                    >
                      <ArrowUp className="w-5 h-5" />
                      <span className="text-[9px] font-extrabold">ПРЫЖОК</span>
                    </button>
                    {hasAttack && (
                      <button
                        type="button"
                        data-testid="inline-touch-attack-btn"
                        onPointerDown={(e) => {
                          e.preventDefault();
                          inlineAttackPtrRef.current = e.pointerId;
                          e.currentTarget.setPointerCapture?.(e.pointerId);
                          setInlineAttackPressed(true);
                          inlineControlsApiRef.current?.attack();
                          onTouchTestAction?.('attack');
                        }}
                        onPointerUp={(e) => {
                          if (inlineAttackPtrRef.current !== null && e.pointerId !== inlineAttackPtrRef.current) return;
                          inlineAttackPtrRef.current = null;
                          setInlineAttackPressed(false);
                        }}
                        onPointerCancel={() => {
                          inlineAttackPtrRef.current = null;
                          setInlineAttackPressed(false);
                        }}
                        className={`pointer-events-auto mb-3 w-12 h-12 rounded-full border-2 flex flex-col items-center justify-center text-white touch-none select-none cursor-pointer ${
                          inlineAttackPressed
                            ? 'bg-[#F28C69] border-white scale-90'
                            : 'bg-[#F28C69]/70 border-white/60'
                        }`}
                      >
                        <Swords className="w-4 h-4" />
                        <span className="text-[8px] font-extrabold">АТАКА</span>
                      </button>
                    )}
                  </div>

                  <div
                    ref={inlineDpadRef}
                    data-testid="inline-touch-dpad"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      inlineDpadPtrRef.current = e.pointerId;
                      e.currentTarget.setPointerCapture?.(e.pointerId);
                      setInlineMove(resolveInlineDir(e.clientX));
                      onTouchTestAction?.('move');
                    }}
                    onPointerMove={(e) => {
                      if (inlineDpadPtrRef.current !== null && e.pointerId !== inlineDpadPtrRef.current) return;
                      if (inlineDir === null) return;
                      setInlineMove(resolveInlineDir(e.clientX));
                    }}
                    onPointerUp={(e) => {
                      if (inlineDpadPtrRef.current !== null && e.pointerId !== inlineDpadPtrRef.current) return;
                      inlineDpadPtrRef.current = null;
                      setInlineMove(null);
                    }}
                    onPointerCancel={() => {
                      inlineDpadPtrRef.current = null;
                      setInlineMove(null);
                    }}
                    className="pointer-events-auto flex items-center gap-1 p-1.5 rounded-full bg-slate-950/45 border border-white/40 origin-bottom-right touch-none select-none cursor-pointer"
                    style={{ transform: `scale(${touchScaleVal})` }}
                  >
                    <div
                      className={`w-11 h-11 rounded-full flex items-center justify-center border ${
                        inlineDir === 'left'
                          ? 'bg-[#20B5A7] border-white text-white'
                          : 'bg-white/20 border-white/30 text-white'
                      }`}
                    >
                      <ArrowLeft className="w-5 h-5" />
                    </div>
                    <div
                      className={`w-11 h-11 rounded-full flex items-center justify-center border ${
                        inlineDir === 'right'
                          ? 'bg-[#20B5A7] border-white text-white'
                          : 'bg-white/20 border-white/30 text-white'
                      }`}
                    >
                      <ArrowRight className="w-5 h-5" />
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div
                    ref={inlineDpadRef}
                    data-testid="inline-touch-dpad"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      inlineDpadPtrRef.current = e.pointerId;
                      e.currentTarget.setPointerCapture?.(e.pointerId);
                      setInlineMove(resolveInlineDir(e.clientX));
                      onTouchTestAction?.('move');
                    }}
                    onPointerMove={(e) => {
                      if (inlineDpadPtrRef.current !== null && e.pointerId !== inlineDpadPtrRef.current) return;
                      if (inlineDir === null) return;
                      setInlineMove(resolveInlineDir(e.clientX));
                    }}
                    onPointerUp={(e) => {
                      if (inlineDpadPtrRef.current !== null && e.pointerId !== inlineDpadPtrRef.current) return;
                      inlineDpadPtrRef.current = null;
                      setInlineMove(null);
                    }}
                    onPointerCancel={() => {
                      inlineDpadPtrRef.current = null;
                      setInlineMove(null);
                    }}
                    className="pointer-events-auto flex items-center gap-1 p-1.5 rounded-full bg-slate-950/45 border border-white/40 origin-bottom-left touch-none select-none cursor-pointer"
                    style={{ transform: `scale(${touchScaleVal})` }}
                  >
                    <div
                      className={`w-11 h-11 rounded-full flex items-center justify-center border ${
                        inlineDir === 'left'
                          ? 'bg-[#20B5A7] border-white text-white'
                          : 'bg-white/20 border-white/30 text-white'
                      }`}
                    >
                      <ArrowLeft className="w-5 h-5" />
                    </div>
                    <div
                      className={`w-11 h-11 rounded-full flex items-center justify-center border ${
                        inlineDir === 'right'
                          ? 'bg-[#20B5A7] border-white text-white'
                          : 'bg-white/20 border-white/30 text-white'
                      }`}
                    >
                      <ArrowRight className="w-5 h-5" />
                    </div>
                  </div>

                  <div
                    className="flex items-end gap-2.5 origin-bottom-right"
                    style={{ transform: `scale(${touchScaleVal})` }}
                  >
                    {hasAttack && (
                      <button
                        type="button"
                        data-testid="inline-touch-attack-btn"
                        onPointerDown={(e) => {
                          e.preventDefault();
                          inlineAttackPtrRef.current = e.pointerId;
                          e.currentTarget.setPointerCapture?.(e.pointerId);
                          setInlineAttackPressed(true);
                          inlineControlsApiRef.current?.attack();
                          onTouchTestAction?.('attack');
                        }}
                        onPointerUp={(e) => {
                          if (inlineAttackPtrRef.current !== null && e.pointerId !== inlineAttackPtrRef.current) return;
                          inlineAttackPtrRef.current = null;
                          setInlineAttackPressed(false);
                        }}
                        onPointerCancel={() => {
                          inlineAttackPtrRef.current = null;
                          setInlineAttackPressed(false);
                        }}
                        className={`pointer-events-auto mb-3 w-12 h-12 rounded-full border-2 flex flex-col items-center justify-center text-white touch-none select-none cursor-pointer ${
                          inlineAttackPressed
                            ? 'bg-[#F28C69] border-white scale-90'
                            : 'bg-[#F28C69]/70 border-white/60'
                        }`}
                      >
                        <Swords className="w-4 h-4" />
                        <span className="text-[8px] font-extrabold">АТАКА</span>
                      </button>
                    )}
                    <button
                      type="button"
                      data-testid="inline-touch-jump-btn"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        inlineJumpPtrRef.current = e.pointerId;
                        e.currentTarget.setPointerCapture?.(e.pointerId);
                        setInlineJumpPressed(true);
                        inlineControlsApiRef.current?.jump();
                        onTouchTestAction?.('jump');
                      }}
                      onPointerUp={(e) => {
                        if (inlineJumpPtrRef.current !== null && e.pointerId !== inlineJumpPtrRef.current) return;
                        inlineJumpPtrRef.current = null;
                        setInlineJumpPressed(false);
                      }}
                      onPointerCancel={() => {
                        inlineJumpPtrRef.current = null;
                        setInlineJumpPressed(false);
                      }}
                      className={`pointer-events-auto w-14 h-14 sm:w-16 sm:h-16 rounded-full border-2 flex flex-col items-center justify-center text-white touch-none select-none cursor-pointer ${
                        inlineJumpPressed
                          ? 'bg-[#20B5A7] border-white scale-90'
                          : 'bg-[#20B5A7]/65 border-white/65'
                      }`}
                    >
                      <ArrowUp className="w-5 h-5" />
                      <span className="text-[9px] font-extrabold">ПРЫЖОК</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Live Action Status + Confirm Convenient */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className={`px-2.5 py-1 rounded-lg border font-bold ${
                movedDone
                  ? 'bg-[#20B5A7]/25 border-[#4EE1D2]/60 text-[#B8F5ED]'
                  : 'bg-white/5 border-white/15 text-white/65'
              }`}
            >
              Движение ← → {movedDone ? '✓' : ''}
            </span>
            <span
              className={`px-2.5 py-1 rounded-lg border font-bold ${
                jumpedDone
                  ? 'bg-[#20B5A7]/25 border-[#4EE1D2]/60 text-[#B8F5ED]'
                  : 'bg-white/5 border-white/15 text-white/65'
              }`}
            >
              Прыжок {jumpedDone ? '✓' : ''}
            </span>
            {hasAttack && (
              <span
                className={`px-2.5 py-1 rounded-lg border font-bold ${
                  attackedDone
                    ? 'bg-[#20B5A7]/25 border-[#4EE1D2]/60 text-[#B8F5ED]'
                    : 'bg-white/5 border-white/15 text-white/65'
                }`}
              >
                Атака {attackedDone ? '✓' : ''}
              </span>
            )}
          </div>

          <button
            type="button"
            data-testid="lesson4-confirm-touch-btn"
            disabled={!touchButtonsTestedEnough && !convenientDone}
            onClick={() => {
              soundFx.playSuccess();
              onConfirmTouchConvenient?.();
            }}
            className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 transition-colors ${
              convenientDone
                ? 'bg-[#20B5A7] text-white cursor-default'
                : touchButtonsTestedEnough
                  ? 'bg-[#F3C54A] hover:bg-[#F7D166] text-[#263D45] cursor-pointer'
                  : 'bg-white/10 text-white/45 cursor-not-allowed'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>
              {convenientDone
                ? 'Управление удобно и проверено ✓'
                : touchButtonsTestedEnough
                  ? 'Подтвердить: кнопки удобны и не закрывают сцену'
                  : 'Сначала нажми движение и прыжок на сцене'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
