import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Lock,
  Monitor,
  Smartphone,
  Tablet,
} from 'lucide-react';
import {
  getRunnerDisplayConfig,
  resolveEffectiveBackgroundFit,
} from '../../../data/lesson4Config';
import {
  THEME_PACKS,
  resolvePresetAssetDataUrl,
  resolvePresetAssetDataUrlAsync,
} from '../../../assets/starterLibrary';
import type { PlaytestDeviceMode, Project } from '../../../types/project';
import { soundFx } from '../../../utils/soundFx';
import { AssetBlobImage } from '../../common/SpriteImage';

interface Lesson4AdaptationPreviewGridProps {
  project: Project;
  previewedDevices: PlaytestDeviceMode[];
  confirmedDevices: PlaytestDeviceMode[];
  onPreviewDevice: (device: PlaytestDeviceMode) => void;
  onConfirmDevice: (device: PlaytestDeviceMode) => void;
  onLaunchDeviceModal?: (device: PlaytestDeviceMode, orientation?: 'landscape' | 'portrait') => void;
}

const DEVICE_CARDS: Array<{
  id: PlaytestDeviceMode;
  label: string;
  ratioLabel: string;
  checkGoal: string;
  icon: typeof Monitor;
}> = [
  {
    id: 'desktop',
    label: 'Компьютер',
    ratioLabel: '16:9',
    checkGoal: 'Проверь стартовый экран, описание и уровень на широком экране.',
    icon: Monitor,
  },
  {
    id: 'tablet',
    label: 'Планшет',
    ratioLabel: '4:3',
    checkGoal: 'Убедись, что кнопка старта не съехала, а сенсорные кнопки удобны.',
    icon: Tablet,
  },
  {
    id: 'phone',
    label: 'Телефон',
    ratioLabel: '19.5:9',
    checkGoal: 'Проверь описание, масштаб фона и сенсорные кнопки, чтобы не мешали герою.',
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
  previewedDevices,
  confirmedDevices,
  onPreviewDevice,
  onConfirmDevice,
  onLaunchDeviceModal,
}: Lesson4AdaptationPreviewGridProps) {
  const disp = getRunnerDisplayConfig(project);
  const [activeDevice, setActiveDevice] = useState<PlaytestDeviceMode>('desktop');

  const themePack =
    THEME_PACKS.find((t) => t.id === project.runnerGame.themeId) || THEME_PACKS[0];
  const menuBgRef =
    project.runnerGame.startScreen.startScreenArtworkRef ||
    project.runnerGame.startScreen.backgroundRef ||
    `preset:bg:${themePack.id}`;

  const handleOpenDevicePreview = (deviceId: PlaytestDeviceMode) => {
    soundFx.playClick();
    setActiveDevice(deviceId);
    onPreviewDevice(deviceId);
    onLaunchDeviceModal?.(deviceId, 'landscape');
  };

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
          ? 'Шаг 3 из 3: проверь «Телефон», фон, кнопки и окно «Пауза»'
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
            <li>• На вкладке <strong>«Уровень»</strong> можно настроить масштаб фона отдельно от героя и сразу подобрать удобные <strong>сенсорные кнопки</strong> (сторону, размер, прозрачность и отступы).</li>
            <li>• На вкладке <strong>«Пауза»</strong> убедись, что кнопки не меньше 44px, и подтверди чекбоксы — откроется следующий экран по очереди.</li>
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
                          Экран {card.ratioLabel}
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
            <span>Все три экрана и кнопки проверены — переходи к итогам и коротким вопросам!</span>
          </div>
        )}
      </div>
    </div>
  );
}
