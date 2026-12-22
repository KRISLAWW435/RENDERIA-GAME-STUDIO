import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Eye,
  Hand,
  Lock,
  Monitor,
  SlidersHorizontal,
  Smartphone,
  Swords,
  Tablet,
} from 'lucide-react';
import {
  LESSON4_ADAPTATION_BG_REASONS,
  LESSON4_TOUCH_CHOICE_REASONS,
  LESSON4_TOUCH_SCALE_OPTIONS,
  getRunnerDisplayConfig,
  resolveEffectiveBackgroundFit,
  resolveEffectiveTouchLayoutForDevice,
} from '../../../data/lesson4Config';
import {
  THEME_PACKS,
  resolvePresetAssetDataUrl,
  resolvePresetAssetDataUrlAsync,
} from '../../../assets/starterLibrary';
import type {
  Lesson4ProgressState,
  PlaytestDeviceMode,
  Project,
  RunnerBackgroundFitMode,
  RunnerDisplayConfig,
} from '../../../types/project';
import { soundFx } from '../../../utils/soundFx';
import { AssetBlobImage } from '../../common/SpriteImage';
import { PlayPreviewStage, type PlayPreviewControlsApi } from '../../game-builder/PlayPreviewStage';

interface Lesson4AdaptationPreviewGridProps {
  project: Project;
  part: 1 | 2;
  previewedDevices: PlaytestDeviceMode[];
  confirmedDevices: PlaytestDeviceMode[];
  bgChoiceReason?: string;
  touchChoiceReason?: string;
  touchLiveTested?: boolean;
  touchTestChecks?: Lesson4ProgressState['touchTestChecks'];
  onUpdateDisplay: (patch: Partial<RunnerDisplayConfig>) => void;
  onSelectBgChoiceReason?: (reasonId: string) => void;
  onSelectTouchChoiceReason?: (reasonId: string) => void;
  onPreviewDevice: (device: PlaytestDeviceMode) => void;
  onConfirmDevice: (device: PlaytestDeviceMode) => void;
  onLaunchDeviceModal?: (device: PlaytestDeviceMode, orientation?: 'landscape' | 'portrait') => void;
  onTouchTestAction?: (action: 'move' | 'jump' | 'attack') => void;
  onConfirmTouchConvenient?: () => void;
}

const DEVICE_CARDS: Array<{
  id: PlaytestDeviceMode;
  label: string;
  ratioLabel: string;
  portraitRatioLabel?: string;
  hint: string;
  checkGoal: string;
  icon: typeof Monitor;
}> = [
  {
    id: 'desktop',
    label: 'Компьютер',
    ratioLabel: '16:9',
    hint: 'Широкий экран для игры с клавиатуры',
    checkGoal: 'Проверь стартовый экран, описание и уровень на широком экране.',
    icon: Monitor,
  },
  {
    id: 'tablet',
    label: 'Планшет',
    ratioLabel: '4:3',
    portraitRatioLabel: '3:4',
    hint: 'Экран 4:3 и 3:4 — края по бокам становятся ближе',
    checkGoal: 'Убедись, что кнопка старта и заголовок не съехали вбок.',
    icon: Tablet,
  },
  {
    id: 'phone',
    label: 'Телефон',
    ratioLabel: '19.5:9',
    portraitRatioLabel: '9:19.5',
    hint: 'Вытянутый экран + сенсорные кнопки',
    checkGoal: 'Проверь, не упало ли описание вниз и не мешают ли кнопки герою.',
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
  const [presetUrl, setPresetUrl] = useState<string>(() =>
    assetRef.startsWith('preset:') ? resolvePresetAssetDataUrl(assetRef) : assetRef,
  );

  useEffect(() => {
    if (!assetRef.startsWith('preset:')) {
      setPresetUrl(assetRef);
      return;
    }
    let active = true;
    setPresetUrl(resolvePresetAssetDataUrl(assetRef));
    resolvePresetAssetDataUrlAsync(assetRef)
      .then((url) => {
        if (active && url) setPresetUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [assetRef]);

  if (assetRef.startsWith('blob:') && !assetRef.startsWith('blob:http')) {
    return (
      <AssetBlobImage
        projectId={projectId}
        assetId={assetRef.slice(5)}
        alt={alt}
        className={className}
      />
    );
  }

  return (
    <img
      src={presetUrl || assetRef}
      alt={alt}
      referrerPolicy="no-referrer"
      className={className}
    />
  );
}

export function Lesson4AdaptationPreviewGrid({
  project,
  part,
  previewedDevices,
  confirmedDevices,
  bgChoiceReason = '',
  touchChoiceReason = '',
  touchLiveTested = false,
  touchTestChecks,
  onUpdateDisplay,
  onSelectBgChoiceReason,
  onSelectTouchChoiceReason,
  onPreviewDevice,
  onConfirmDevice,
  onLaunchDeviceModal,
  onTouchTestAction,
  onConfirmTouchConvenient,
}: Lesson4AdaptationPreviewGridProps) {
  const disp = getRunnerDisplayConfig(project);
  const [activeDevice, setActiveDevice] = useState<PlaytestDeviceMode>('desktop');
  const [bgCompareDevice, setBgCompareDevice] = useState<PlaytestDeviceMode>('phone');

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

  const effectiveBgTarget = disp.deviceBackgroundScope === 'per-device' ? bgCompareDevice : activeDevice;
  const effectiveActiveFit = resolveEffectiveBackgroundFit(disp, effectiveBgTarget);
  const perDeviceMode = disp.deviceBackgroundScope === 'per-device';

  const handleOpenDevicePreview = (deviceId: PlaytestDeviceMode) => {
    soundFx.playClick();
    setActiveDevice(deviceId);
    onPreviewDevice(deviceId);
    onLaunchDeviceModal?.(deviceId, 'landscape');
  };

  const handleSelectBackgroundFit = (mode: RunnerBackgroundFitMode) => {
    soundFx.playClick();
    const startFit = mode === 'soft-margin' ? 'ambient-fill' : 'cover-fill';
    if (perDeviceMode) {
      onUpdateDisplay({
        deviceBackgroundFits: {
          ...disp.deviceBackgroundFits,
          [bgCompareDevice]: mode,
        },
        ...(bgCompareDevice === 'desktop'
          ? { backgroundFit: mode, startScreenFit: startFit }
          : {}),
      });
    } else {
      onUpdateDisplay({
        backgroundFit: mode,
        startScreenFit: startFit,
      });
    }
  };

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
    const nextSequentialDevice: PlaytestDeviceMode | null = !confirmedDevices.includes('desktop')
      ? 'desktop'
      : !confirmedDevices.includes('tablet')
        ? 'tablet'
        : !confirmedDevices.includes('phone')
          ? 'phone'
          : null;
    const nextSequentialTitle =
      nextSequentialDevice === 'desktop'
        ? 'Шаг 1 из 3: нажми «Открыть предпросмотр» на карточке «Компьютер»'
        : nextSequentialDevice === 'tablet'
          ? 'Шаг 2 из 3: теперь открой и проверь «Планшет»'
          : nextSequentialDevice === 'phone'
            ? 'Шаг 3 из 3: проверь «Телефон», фон и окно «Пауза»'
            : 'Все 3 экрана проверены по порядку ✓';

    return (
      <div className="space-y-5" data-testid="lesson4-part1-screens">
        {/* Heading + Sequential Task Banner */}
        <div className="rounded-3xl bg-white border border-[#DFE9E7] p-5 space-y-4">
          <div className="space-y-1.5">
            <h2 className="font-display font-extrabold text-xl text-[#263D45]">
              1. Проверь игру по очереди на трёх экранах
            </h2>
            <p className="text-sm text-[#4C656C] leading-relaxed">
              Сейчас проходить игру до конца не нужно — твоя задача проверить, <strong>как всё выглядит и удобно ли нажимать кнопки</strong>. Иди строго по шагам: <strong>Компьютер → Планшет → Телефон</strong>. В каждом предпросмотре просмотри 4 экрана: <strong>Старт</strong>, <strong>Описание</strong>, <strong>Уровень</strong> и <strong>Паузу</strong>.
            </p>
          </div>

          <div
            data-testid="lesson4-sequential-guide"
            className={`rounded-2xl border px-4 py-3 text-xs space-y-2 ${
              all3Confirmed
                ? 'bg-[#EAF8F6] border-[#20B5A7]/45 text-[#116E67]'
                : 'bg-[#F4FBF9] border-[#20B5A7]/35 text-[#263D45]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-extrabold text-[#116E67]">
                Что делать сейчас: {nextSequentialTitle}
              </div>
              <div className="flex items-center gap-1.5 text-[11px] font-extrabold">
                {DEVICE_CARDS.map((stepCard, sIdx) => {
                  const done = confirmedDevices.includes(stepCard.id);
                  const current = nextSequentialDevice === stepCard.id;
                  return (
                    <span
                      key={stepCard.id}
                      className={`px-2 py-0.5 rounded-lg border ${
                        done
                          ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                          : current
                            ? 'bg-white border-[#20B5A7] text-[#116E67]'
                            : 'bg-white/70 border-[#DFE9E7] text-[#80959A]'
                      }`}
                    >
                      {sIdx + 1}. {stepCard.label} {done ? '✓' : ''}
                    </span>
                  );
                })}
              </div>
            </div>
            <ul className="space-y-0.5 text-[#3D555C] leading-relaxed">
              <li>• На <strong>Планшете 4:3</strong> и <strong>Телефоне 19.5:9</strong> проверь, не обрезался ли заголовок и помещается ли описание без сползания вниз.</li>
              <li>• На вкладке <strong>«Старт»</strong> и <strong>«Уровень»</strong> при необходимости увеличь или уменьши фон и открой вкладку <strong>«Пауза»</strong>, чтобы кнопки были не меньше 44px и по ним легко было попасть пальцем.</li>
              <li>• Подтверди чекбоксы в боковой панели предпросмотра — откроется следующий экран по очереди.</li>
            </ul>
          </div>

          {/* 3 Proportional Device Cards — strict sequence Desktop -> Tablet -> Phone */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {DEVICE_CARDS.map((card, cardIdx) => {
              const Icon = card.icon;
              const isSelected = activeDevice === card.id;
              const isPreviewed = previewedDevices.includes(card.id);
              const isConfirmed = confirmedDevices.includes(card.id);
              const isLockedByOrder =
                (card.id === 'tablet' && !confirmedDevices.includes('desktop')) ||
                (card.id === 'phone' && !confirmedDevices.includes('tablet'));
              const isCurrentStep = nextSequentialDevice === card.id;
              const statusLabel = isConfirmed
                ? 'Проверено ✓'
                : isLockedByOrder
                  ? `Закрыто · Шаг ${cardIdx + 1}`
                  : isSelected
                    ? 'Просматривается'
                    : isPreviewed
                      ? 'Просмотрено'
                      : 'Не проверено';

              const cardFit = resolveEffectiveBackgroundFit(disp, card.id);

              return (
                <div
                  key={card.id}
                  data-testid={`lesson4-device-card-${card.id}`}
                  className={`rounded-2xl border-2 p-4 flex flex-col justify-between gap-3 transition-colors ${
                    isLockedByOrder
                      ? 'border-[#CFD8D6] bg-[#EAEFEF] opacity-60 grayscale-[55%]'
                      : isCurrentStep
                        ? 'border-[#20B5A7] bg-[#F2FBF9] shadow-[0_6px_20px_rgba(32,181,167,0.14)]'
                        : isConfirmed
                          ? 'border-[#20B5A7]/50 bg-[#F8FBFA]'
                          : 'border-[#DFE9E7] bg-white'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                            isLockedByOrder
                              ? 'bg-[#DDE5E4] text-[#7D9297]'
                              : 'bg-[#EAF8F6] text-[#168E86]'
                          }`}
                        >
                          {isLockedByOrder ? (
                            <Lock className="w-4 h-4 text-[#6B7E83]" />
                          ) : (
                            <Icon className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="font-display font-extrabold text-sm text-[#263D45] truncate">
                            {cardIdx + 1}. {card.label}
                          </div>
                          <div className="text-[11px] font-bold text-[#667D82]">
                            Экран {card.ratioLabel} ·{' '}
                            {cardFit === 'soft-margin' ? 'Весь фон' : 'На весь экран'}
                          </div>
                        </div>
                      </div>
                      <span
                        data-testid={`lesson4-device-status-${card.id}`}
                        className={`px-2 py-0.5 rounded-lg text-[11px] font-extrabold shrink-0 ${
                          isConfirmed
                            ? 'bg-[#EAF8F6] text-[#116E67] border border-[#20B5A7]/45'
                            : isLockedByOrder
                              ? 'bg-[#DDE5E4] text-[#6B7E83] border border-[#C6D1CF]'
                              : isCurrentStep || isSelected || isPreviewed
                                ? 'bg-[#FFF9E8] text-[#8B5E00] border border-[#F3C54A]/65'
                                : 'bg-[#F4F8F7] text-[#667D82] border border-[#DFE9E7]'
                        }`}
                      >
                        {statusLabel}
                      </span>
                    </div>

                    {/* Proportional Visual Silhouette */}
                    <div
                      className={`h-20 rounded-xl bg-[#102027] flex items-center justify-center p-2.5 overflow-hidden ${
                        isLockedByOrder ? 'opacity-50' : ''
                      }`}
                    >
                      <div
                        className={`relative rounded-lg border border-white/25 overflow-hidden flex items-center justify-center bg-[#182E38] ${
                          card.id === 'desktop'
                            ? 'w-[106px] h-[60px]'
                            : card.id === 'tablet'
                              ? 'w-[80px] h-[60px]'
                              : 'w-[126px] h-[58px]'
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

                    <p className="text-xs text-[#263D45] font-semibold leading-snug">
                      {card.checkGoal}
                    </p>
                  </div>

                  <div className="space-y-2">
                    <button
                      type="button"
                      data-testid={`lesson4-preview-${card.id}-btn`}
                      disabled={isLockedByOrder}
                      onClick={() => handleOpenDevicePreview(card.id)}
                      className={`w-full min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors ${
                        isLockedByOrder
                          ? 'bg-[#E7EFED] text-[#82979C] cursor-not-allowed'
                          : isCurrentStep
                            ? 'bg-[#20B5A7] hover:bg-[#19998D] text-white cursor-pointer shadow-sm'
                            : isSelected
                              ? 'bg-[#263D45] hover:bg-[#192B31] text-white cursor-pointer'
                              : 'bg-[#20B5A7] hover:bg-[#19998D] text-white cursor-pointer'
                      }`}
                    >
                      {isLockedByOrder ? (
                        <>
                          <Lock className="w-3.5 h-3.5" />
                          <span>
                            {card.id === 'tablet'
                              ? 'Сначала проверь «Компьютер»'
                              : 'Сначала проверь «Планшет»'}
                          </span>
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5" />
                          <span>
                            {isCurrentStep ? 'Открыть и проверить сейчас' : 'Открыть предпросмотр'}
                          </span>
                        </>
                      )}
                    </button>

                    {isLockedByOrder ? (
                      <div
                        data-testid={`lesson4-confirm-${card.id}-locked`}
                        className="w-full min-h-[36px] px-3 py-1.5 rounded-xl border border-[#CFD8D6] bg-[#DDE5E4] text-[#6B7E83] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-not-allowed"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        <span>Откроется после шага {cardIdx}</span>
                      </div>
                    ) : (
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
                              : 'Откроется после предпросмотра'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {all3Confirmed && (
            <div className="rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/40 px-4 py-2.5 flex items-center gap-2 text-xs font-extrabold text-[#116E67]">
              <CheckCircle2 className="w-4 h-4 text-[#20B5A7] shrink-0" />
              <span>Все три экрана проверены — выбери настройку фона ниже и переходи ко второй части.</span>
            </div>
          )}
        </div>

        {/* Comparison: How Background Adapts (+ Pros / - Cons + Student Choice Reflection) */}
        <div className="rounded-3xl bg-white border border-[#DFE9E7] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display font-extrabold text-base sm:text-lg text-[#263D45]">
                Как показывать фон, если экран другой формы?
              </h3>
              <p className="text-xs text-[#4C656C] mt-0.5">
                Размер героя и платформ не меняется. Поменяться могут только края картинки — сравни плюсы и минусы двух способов:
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
                Отдельно по экранам
              </button>
            </div>
          </div>

          {perDeviceMode && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-bold text-[#4C656C]">Настраиваю сейчас для:</span>
              {DEVICE_CARDS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setBgCompareDevice(d.id)}
                  className={`px-3 py-1 rounded-xl border text-xs font-extrabold cursor-pointer ${
                    bgCompareDevice === d.id
                      ? 'bg-[#263D45] border-[#263D45] text-white'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#4C656C]'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Option A — Fill Entire Screen */}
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
                  Вариант А. Заполнить весь экран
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
                  assetRef={menuBgRef}
                  alt="Вариант А — заполнить экран"
                  className="w-full h-full object-cover object-center"
                />
              </div>

              <div className="space-y-1 text-xs leading-relaxed">
                <p className="text-[#116E67] font-bold">
                  + Плюс: картинка на весь экран без рамок по краям, как в настоящих мобильных играх.
                </p>
                <p className="text-[#9B4D2B]">
                  − Минус: часть фона сбоку или сверху обрезается — лучше сдвинуть текст и кнопку ближе к центру.
                </p>
              </div>
            </button>

            {/* Option B — Show Full Artwork */}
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
                  Вариант Б. Показать весь фон целиком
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
                  assetRef={menuBgRef}
                  alt=""
                  className="absolute inset-0 w-full h-full object-cover scale-150 blur-xl opacity-75 pointer-events-none"
                />
                <div className="relative z-10 h-full aspect-video rounded-md overflow-hidden border border-white/30 shadow-md">
                  <ArtworkThumb
                    projectId={project.projectId}
                    assetRef={menuBgRef}
                    alt="Вариант Б — показать весь фон"
                    className="w-full h-full object-contain"
                  />
                </div>
              </div>

              <div className="space-y-1 text-xs leading-relaxed">
                <p className="text-[#116E67] font-bold">
                  + Плюс: видна абсолютно вся заставка до последних деталей, ничего не срежется.
                </p>
                <p className="text-[#9B4D2B]">
                  − Минус: по бокам или сверху появляется мягкая размытая рамка вокруг сцены.
                </p>
              </div>
            </button>
          </div>

          {/* Designer Choice Question */}
          {onSelectBgChoiceReason && (
            <div className="pt-2 border-t border-[#DFE9E7] space-y-2.5" data-testid="lesson4-bg-choice-question">
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#168E86]">
                Выбери, что больше подходит по твоему выбору
              </div>
              <div className="grid grid-cols-1 gap-2">
                {LESSON4_ADAPTATION_BG_REASONS.map((reason) => {
                  const chosen = bgChoiceReason === reason.id;
                  return (
                    <button
                      key={reason.id}
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        onSelectBgChoiceReason(reason.id);
                      }}
                      className={`rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                        chosen
                          ? 'border-[#20B5A7] bg-[#EAF8F6] text-[#116E67]'
                          : 'border-[#DFE9E7] bg-[#F8FBFA] text-[#3D555C] hover:border-[#20B5A7]/50'
                      }`}
                    >
                      <span>{reason.label}</span>
                      {chosen && <CheckCircle2 className="w-4 h-4 text-[#20B5A7] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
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
  const effectivePhoneTouch = resolveEffectiveTouchLayoutForDevice(project.runnerGame.display, 'phone');
  const touchScaleVal =
    effectivePhoneTouch.touchButtonScale === 'large'
      ? 1.18
      : effectivePhoneTouch.touchButtonScale === 'compact'
        ? 0.92
        : 1;

  return (
    <div className="space-y-5" data-testid="lesson4-part2-controls">
      <div className="rounded-3xl bg-white border border-[#DFE9E7] p-5 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5 max-w-2xl">
            <h2 className="font-display font-extrabold text-xl text-[#263D45]">
              2. Проверь сенсорные кнопки для телефона и планшета
            </h2>
            <p className="text-sm text-[#4C656C] leading-relaxed">
              На телефоне игрок управляет большими пальцами. Реши сам(а), с какой стороны удобнее бегать и какого размера должны быть кнопки, чтобы точно попадать и не закрывать героя.
            </p>
          </div>

          {onLaunchDeviceModal && (
            <button
              type="button"
              data-testid="lesson4-open-touch-test-btn"
              onClick={() => onLaunchDeviceModal('phone', 'landscape')}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#263D45] hover:bg-[#192B31] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <SlidersHorizontal className="w-4 h-4 text-[#7AE4D9]" />
              <span>Крупный макет: подвинуть кнопки</span>
            </button>
          )}
        </div>

        {/* 2 Visual Diagram Cards for Button Side with Pros / Cons */}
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

              <div className="space-y-0.5 text-xs">
                <p className="text-[#116E67] font-bold">
                  + Плюс: привычно как на джойстике и в большинстве мобильных игр.
                </p>
                <p className="text-[#667D82]">
                  − Минус: тем, кто привык рулить правой рукой, сначала может быть непривычно.
                </p>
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

              <div className="space-y-0.5 text-xs">
                <p className="text-[#116E67] font-bold">
                  + Плюс: удобно тем, кому легче рулить правой рукой и прыгать левой.
                </p>
                <p className="text-[#667D82]">
                  − Минус: отличается от классического геймпада, игрокам понадобится секунда, чтобы привыкнуть.
                </p>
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
          <p className="text-xs text-[#667D82]">
            Критический минимум сенсорной кнопки — 44px: меньше делать нельзя, иначе на телефоне и планшете игрок будет промахиваться пальцем.
          </p>
          {!hasAttack && (
            <p className="text-xs text-[#667D82]" data-testid="lesson4-no-attack-note">
              У твоего героя сейчас нет атаки — кнопка удара скрыта, чтобы не занимать экран.
            </p>
          )}
        </div>

        {/* Designer Choice Question */}
        {onSelectTouchChoiceReason && (
          <div className="pt-2 border-t border-[#DFE9E7] space-y-2.5" data-testid="lesson4-touch-choice-question">
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#168E86]">
              Выбери, что больше подходит по твоему выбору
            </div>
            <div className="grid grid-cols-1 gap-2">
              {LESSON4_TOUCH_CHOICE_REASONS.map((reason) => {
                const chosen = touchChoiceReason === reason.id;
                return (
                  <button
                    key={reason.id}
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      onSelectTouchChoiceReason(reason.id);
                    }}
                    className={`rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                      chosen
                        ? 'border-[#20B5A7] bg-[#EAF8F6] text-[#116E67]'
                        : 'border-[#DFE9E7] bg-[#F8FBFA] text-[#3D555C] hover:border-[#20B5A7]/50'
                    }`}
                  >
                    <span>{reason.label}</span>
                    {chosen && <CheckCircle2 className="w-4 h-4 text-[#20B5A7] shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}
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
              <span>Проверь кнопки в деле</span>
            </div>
            <p className="text-xs text-white/80 mt-0.5">
              Нажми движение и прыжок прямо на экране ниже — или открой крупный макет, чтобы точно сдвинуть отступы кнопок.
            </p>
          </div>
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

            {/* Live Overlaid Multi-Touch Controls matching chosen layout, scale & offsets */}
            <div
              data-testid="inline-touch-pad-test"
              style={{
                paddingLeft: `${effectivePhoneTouch.touchButtonSidePx}px`,
                paddingRight: `${effectivePhoneTouch.touchButtonSidePx}px`,
                paddingBottom: `${effectivePhoneTouch.touchButtonBottomPx}px`,
              }}
              className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex items-end justify-between"
            >
              {effectivePhoneTouch.touchMoveSide === 'right' ? (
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
