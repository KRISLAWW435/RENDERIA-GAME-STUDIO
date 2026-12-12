import { useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  Move,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { SpriteNormalizationMeta } from '../../../types/project';
import { AssetBlobImage, SpriteImage } from '../../common/SpriteImage';
import {
  downloadCharacterSpriteRef,
  sanitizeDownloadBaseName,
} from '../../../utils/assetDownload';
import { PHOTOROOM_URL, type JumpPosePngInspection } from '../../../utils/photoroomFramePipeline';
import { soundFx } from '../../../utils/soundFx';
import { NormalizedSpritePreview } from './NormalizedSpritePreview';

export type JumpCreationMode = 'ai' | 'own';

export interface JumpPoseStageProps {
  projectId: string;
  characterName: string;
  idleRef: string;
  jumpPrompt: string;
  bgColorHex: string;
  promptCopied: boolean;
  jumpFrames: string[];
  jumpReady: boolean;
  isUploading: boolean;
  uploadError: { message: string; recommendation?: string } | null;
  frameInspections: Partial<Record<1 | 2, JumpPosePngInspection>>;
  editingFromFinalCheck: boolean;
  allFourReady: boolean;
  contrastBgSelector: ReactNode;
  markQuestionCard: ReactNode;
  onCopyPrompt: () => void;
  onDownloadIdleRef: () => void;
  onDownloadJumpFrame?: (frameRef: string, slot: 1 | 2) => void;
  onUploadFrame: (slot: 1 | 2, file: File) => void | Promise<void>;
  onRemoveSecondFrame: () => void;
  onClearError: () => void;
  onBack: () => void;
  onContinue: () => void;
  frameMetas?: Array<SpriteNormalizationMeta | undefined>;
  virtualSize?: number;
  characterScale?: number;
  onOpenFrameAlignment?: (frameIndex: number) => void;
}

function bgSurfaceClass(mode: 'checker' | 'light' | 'dark'): string {
  if (mode === 'light') return 'bg-white';
  if (mode === 'dark') return 'bg-[#1D2D34]';
  return 'bg-[linear-gradient(45deg,#EAF0EF_25%,transparent_25%),linear-gradient(-45deg,#EAF0EF_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#EAF0EF_75%),linear-gradient(-45deg,transparent_75%,#EAF0EF_75%)] bg-[length:16px_16px] bg-[position:0_0,0_8px,8px_-8px,-8px_0px] bg-white';
}

function FrameSpritePreview({
  projectId,
  spriteRef,
  alt,
  className,
}: {
  projectId: string;
  spriteRef: string;
  alt: string;
  className?: string;
}) {
  if (!spriteRef) return null;
  if (spriteRef.startsWith('blob:')) {
    return (
      <AssetBlobImage
        projectId={projectId}
        assetId={spriteRef.slice(5)}
        alt={alt}
        className={className}
      />
    );
  }
  return (
    <SpriteImage
      spriteKey={spriteRef.replace('preset:', '')}
      alt={alt}
      className={className}
    />
  );
}

function JumpPoseGuideIllustration() {
  return (
    <svg
      viewBox="0 0 280 210"
      className="w-full max-w-[270px] h-auto select-none"
      role="img"
      aria-label="Пример позы прыжка: герой в воздухе, ноги согнуты в коленях и подняты, ступни видны раздельно"
    >
      <defs>
        <linearGradient id="jumpSkyBg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#EFFAF8" />
          <stop offset="100%" stopColor="#FFFFFF" />
        </linearGradient>
      </defs>
      <rect
        x="4"
        y="4"
        width="272"
        height="202"
        rx="18"
        fill="url(#jumpSkyBg)"
        stroke="#CBE3DF"
        strokeWidth="2"
      />

      <line
        x1="28"
        y1="176"
        x2="252"
        y2="176"
        stroke="#99BEB9"
        strokeWidth="2.5"
        strokeDasharray="6 5"
      />
      <text x="140" y="193" textAnchor="middle" fontSize="10" fontWeight="700" fill="#5D787E">
        Земля остаётся внизу — герой в воздухе
      </text>

      <path
        d="M52 150 L52 94"
        stroke="#20B5A7"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray="4 4"
      />
      <path
        d="M46 102 L52 92 L58 102"
        fill="none"
        stroke="#20B5A7"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      <path d="M126 78 L98 62" stroke="#1C6F6B" strokeWidth="10" strokeLinecap="round" />
      <circle cx="140" cy="46" r="18" fill="#20B5A7" stroke="#164E4C" strokeWidth="2.5" />
      <circle cx="149" cy="43" r="3" fill="#FFFFFF" />
      <circle cx="150" cy="43" r="1.4" fill="#164E4C" />
      <path d="M128 32 Q144 22 157 34" fill="none" stroke="#F3C54A" strokeWidth="5" strokeLinecap="round" />

      <rect
        x="125"
        y="65"
        width="26"
        height="40"
        rx="11"
        transform="rotate(8 138 85)"
        fill="#279A90"
        stroke="#164E4C"
        strokeWidth="2.5"
      />

      <path d="M144 74 L173 60" stroke="#279A90" strokeWidth="10" strokeLinecap="round" />
      <circle cx="176" cy="59" r="5" fill="#F9D5B5" stroke="#164E4C" strokeWidth="2" />
      <circle cx="96" cy="61" r="5" fill="#F9D5B5" stroke="#164E4C" strokeWidth="2" />

      <path
        d="M128 103 L108 124 L95 142"
        fill="none"
        stroke="#1A5F5C"
        strokeWidth="11"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <ellipse cx="96" cy="146" rx="11" ry="5.5" fill="#F3C54A" stroke="#164E4C" strokeWidth="2" />

      <path
        d="M143 102 L166 116 L154 140"
        fill="none"
        stroke="#263D45"
        strokeWidth="11"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <ellipse cx="159" cy="143" rx="11" ry="5.5" fill="#F3C54A" stroke="#164E4C" strokeWidth="2" />

      <line x1="169" y1="115" x2="210" y2="105" stroke="#E06B47" strokeWidth="1.5" />
      <rect x="182" y="88" width="84" height="22" rx="6" fill="#FFF3EE" stroke="#E06B47" strokeWidth="1.2" />
      <text x="224" y="102" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#9A3314">
        Колени согнуты
      </text>

      <line x1="164" y1="145" x2="205" y2="152" stroke="#168E86" strokeWidth="1.5" />
      <rect x="180" y="141" width="86" height="22" rx="6" fill="#EAF8F6" stroke="#20B5A7" strokeWidth="1.2" />
      <text x="223" y="155" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#146B65">
        Ступни раздельно
      </text>
    </svg>
  );
}

export function JumpPoseStage({
  projectId,
  characterName,
  idleRef,
  jumpPrompt,
  bgColorHex,
  promptCopied,
  jumpFrames,
  jumpReady,
  isUploading,
  uploadError,
  frameInspections,
  editingFromFinalCheck,
  allFourReady,
  contrastBgSelector,
  markQuestionCard,
  onCopyPrompt,
  onDownloadIdleRef,
  onDownloadJumpFrame,
  onUploadFrame,
  onRemoveSecondFrame,
  onClearError,
  onBack,
  onContinue,
  frameMetas = [],
  virtualSize = 128,
  characterScale = 1,
  onOpenFrameAlignment,
}: JumpPoseStageProps) {
  const [creationMode, setCreationMode] = useState<JumpCreationMode>('ai');
  const [bgMode, setBgMode] = useState<'checker' | 'light' | 'dark'>('checker');
  const [previewPlaying, setPreviewPlaying] = useState(true);
  const [activePreviewSlot, setActivePreviewSlot] = useState<0 | 1>(0);
  const [bobOffsetPx, setBobOffsetPx] = useState(-10);
  const [isDragging, setIsDragging] = useState(false);

  const frame1InputRef = useRef<HTMLInputElement>(null);
  const frame2InputRef = useRef<HTMLInputElement>(null);

  const frame1Ref = jumpFrames[0] || '';
  const frame2Ref = jumpFrames[1] || '';
  const hasFrame1 = Boolean(frame1Ref);
  const hasFrame2 = Boolean(frame2Ref);

  useEffect(() => {
    if (!hasFrame2) {
      setActivePreviewSlot(0);
    }
  }, [hasFrame2]);

  useEffect(() => {
    if (!hasFrame1 || !previewPlaying) return;
    let tick = 0;
    const intervalMs = hasFrame2 ? 170 : 90;
    const timer = window.setInterval(() => {
      tick += 1;
      if (hasFrame2) {
        setActivePreviewSlot((prev) => (prev === 0 ? 1 : 0));
      }
      const phase = (tick * intervalMs) / 1000;
      const lift = Math.round(Math.sin(phase * 3.4) * 9 - 10);
      setBobOffsetPx(lift);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [hasFrame1, hasFrame2, previewPlaying]);

  const handleDropZone = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void onUploadFrame(1, file);
    }
  };

  const insp1 = frameInspections[1];
  const insp2 = frameInspections[2];

  const qualityChecks = insp1
    ? [
        {
          label: 'Прозрачность фона',
          ok: insp1.hasTransparency,
        },
        {
          label: 'Нет остатков фона по краям',
          ok: insp1.borderClean,
        },
        {
          label: 'Детали не обрезаны у краёв',
          ok: !insp1.isClipped,
        },
        {
          label: 'Нет прозрачных отверстий внутри героя',
          ok: !insp1.hasInteriorHoles,
        },
        {
          label: 'Контур без светлого ореола',
          ok: !insp1.hasContourHalo,
        },
      ]
    : [];

  return (
    <div className="space-y-5" data-testid="jump-pose-stage">
      {/* Header banner */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/35 space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display font-extrabold text-xl text-[#263D45]">
            Создадим позу прыжка!
          </h2>
          <span className="text-xs font-bold text-[#168E86]">
            Одна статичная PNG-поза · Второй кадр необязателен
          </span>
        </div>
        <p className="text-xs sm:text-sm text-[#4C656C] leading-relaxed">
          Используй своего героя из предыдущих шагов и подготовь отдельную картинку, на которой он находится в воздухе во время прыжка. Тебе нужна только одна картинка PNG — не видео и не последовательность кадров.
        </p>
      </div>

      {/* Step 1: Покажи, как твой герой прыгает */}
      <section
        data-testid="jump-step-1"
        className="p-4 sm:p-5 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-4"
      >
        <div className="flex items-center gap-2.5">
          <span className="w-7 h-7 rounded-lg bg-[#20B5A7] text-white font-display font-extrabold text-sm flex items-center justify-center shrink-0">
            1
          </span>
          <h3 className="font-display font-extrabold text-base text-[#263D45]">
            Шаг 1. Как должна выглядеть поза прыжка
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[270px_1fr] gap-4 items-center">
          <div className="flex justify-center">
            <JumpPoseGuideIllustration />
          </div>

          <div className="space-y-3">
            <p className="text-xs sm:text-sm text-[#263D45] leading-relaxed font-semibold">
              Сейчас создадим позу прыжка. Представь, что герой уже оторвался от земли и поднимает ноги вверх. Согни колени, подними ступни — так игрок сразу поймёт, что персонаж находится в воздухе.
            </p>

            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#4C656C]">
              <li className="p-2.5 rounded-xl bg-white border border-[#DFE9E7] flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#20B5A7] shrink-0 mt-0.5" />
                <span>Вид сбоку вправо, как на шаге Idle.</span>
              </li>
              <li className="p-2.5 rounded-xl bg-white border border-[#DFE9E7] flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#20B5A7] shrink-0 mt-0.5" />
                <span>Обе ноги согнуты в коленях и подняты.</span>
              </li>
              <li className="p-2.5 rounded-xl bg-white border border-[#DFE9E7] flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#20B5A7] shrink-0 mt-0.5" />
                <span>Ступни не касаются земли и хорошо читаются.</span>
              </li>
              <li className="p-2.5 rounded-xl bg-white border border-[#DFE9E7] flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#20B5A7] shrink-0 mt-0.5" />
                <span>Вокруг героя есть свободное место, ничто не обрезано.</span>
              </li>
            </ul>

            <div className="p-3 rounded-xl bg-[#FFFDF4] border border-[#F3C54A]/80 text-xs sm:text-sm font-bold text-[#6E5109]">
              «Мне не нужно делать целое видео. Мне нужно нарисовать один момент, по которому игрок поймёт, что мой герой прыгает».
            </div>
          </div>
        </div>
      </section>

      {/* Step 2: Промпт для статичной картинки или своя поза */}
      <section
        data-testid="jump-step-2"
        className="p-4 sm:p-5 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-lg bg-[#20B5A7] text-white font-display font-extrabold text-sm flex items-center justify-center shrink-0">
              2
            </span>
            <h3 className="font-display font-extrabold text-base text-[#263D45]">
              Шаг 2. Создай или подготовь картинку прыжка
            </h3>
          </div>

          <div className="inline-flex rounded-xl bg-white border border-[#DFE9E7] p-1 gap-1">
            <button
              type="button"
              data-testid="jump-mode-ai"
              onClick={() => {
                soundFx.playClick();
                setCreationMode('ai');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer transition-colors whitespace-nowrap ${
                creationMode === 'ai'
                  ? 'bg-[#20B5A7] text-white'
                  : 'text-[#4C656C] hover:bg-[#F4F8F7]'
              }`}
            >
              Вариант А: Сгенерировать картинку
            </button>
            <button
              type="button"
              data-testid="jump-mode-own"
              onClick={() => {
                soundFx.playClick();
                setCreationMode('own');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer transition-colors whitespace-nowrap ${
                creationMode === 'own'
                  ? 'bg-[#20B5A7] text-white'
                  : 'text-[#4C656C] hover:bg-[#F4F8F7]'
              }`}
            >
              Вариант Б: Загрузить свою позу
            </button>
          </div>
        </div>

        {creationMode === 'ai' ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#20B5A7]" />
                <span className="font-display font-extrabold text-sm text-[#263D45]">
                  Промпт для статичной картинки прыжка (фон {bgColorHex})
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {idleRef && (
                  <button
                    type="button"
                    data-testid="jump-download-hero-btn"
                    onClick={() => {
                      soundFx.playClick();
                      onDownloadIdleRef();
                    }}
                    className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-white border border-[#DFE9E7] hover:border-[#20B5A7] text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5 text-[#168E86]" />
                    <span>Скачать позу героя</span>
                  </button>
                )}

                <button
                  type="button"
                  data-testid="jump-copy-prompt-btn"
                  onClick={() => {
                    soundFx.playClick();
                    onCopyPrompt();
                  }}
                  className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#20B5A7] hover:bg-[#199D91] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  {promptCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{promptCopied ? 'Промпт скопирован!' : 'Скопировать промпт'}</span>
                </button>
              </div>
            </div>

            {contrastBgSelector}

            <pre
              data-testid="jump-prompt-text"
              className="p-3.5 rounded-xl bg-white border border-[#DFE9E7] text-xs text-[#263D45] whitespace-pre-wrap font-sans leading-relaxed"
            >
              {jumpPrompt}
            </pre>

            <p className="text-[11px] text-[#4C656C] leading-relaxed">
              Прикрепи скачанную позу героя в редакторе или генераторе картинок и вставь этот промпт. Получится одна статичная PNG-картинка прыжка для героя «{characterName || 'Герой'}».
            </p>
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-white border border-[#DFE9E7] space-y-2">
            <div className="flex items-start gap-2.5">
              <ImageIcon className="w-5 h-5 text-[#20B5A7] shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <div className="text-xs sm:text-sm font-extrabold text-[#263D45]">
                  Своя картинка прыжка
                </div>
                <p className="text-xs text-[#4C656C] leading-relaxed">
                  Если ты нарисовал героя сам или уже подготовил картинку прыжка в любом редакторе: убедись, что персонаж смотрит вправо, целиком влезает в изображение и ноги согнуты. Если фон ещё остался — удали его в PhotoRoom на Шаге 3 и загрузи прозрачный PNG ниже.
                </p>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Step 3: Загрузи позу прыжка + PhotoRoom */}
      <section
        data-testid="jump-step-3"
        className="p-4 sm:p-5 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-lg bg-[#20B5A7] text-white font-display font-extrabold text-sm flex items-center justify-center shrink-0">
              3
            </span>
            <div>
              <h3 className="font-display font-extrabold text-base text-[#263D45]">
                Загрузи позу прыжка
              </h3>
              <p className="text-xs text-[#4C656C]">
                Выбери PNG-картинку своего героя в прыжке. На ней персонаж должен быть полностью виден и находиться в воздухе.
              </p>
            </div>
          </div>
        </div>

        {uploadError && (
          <div
            data-testid="jump-upload-error"
            className="p-3.5 rounded-xl bg-[#FFF3EE] border border-[#E06B47] text-xs sm:text-sm text-[#9A3314] space-y-1.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2 font-bold">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{uploadError.message}</span>
              </div>
              <button
                type="button"
                onClick={onClearError}
                className="text-xs font-bold underline cursor-pointer shrink-0"
              >
                Скрыть
              </button>
            </div>
            {uploadError.recommendation && (
              <p className="text-xs text-[#7D290F] pl-6 leading-relaxed">
                Совет: {uploadError.recommendation}
              </p>
            )}
          </div>
        )}

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDropZone}
          className={`p-5 rounded-2xl border-2 border-dashed transition-colors flex flex-wrap items-center justify-between gap-4 ${
            isDragging
              ? 'border-[#20B5A7] bg-[#EAF8F6]'
              : 'border-[#CBE0DC] bg-white'
          }`}
        >
          <input
            ref={frame1InputRef}
            data-testid="jump-pose-frame1-input"
            type="file"
            accept=".png,image/png"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void onUploadFrame(1, f);
            }}
          />

          <div className="space-y-1 max-w-xl">
            <div className="text-sm font-extrabold text-[#263D45]">
              {hasFrame1
                ? 'Поза прыжка (PNG) загружена'
                : 'Выбери PNG-картинку позы прыжка'}
            </div>
            <p className="text-xs text-[#667D82]">
              Принимается только PNG с прозрачным фоном (JPG, JPEG, MP4 и MOV отклоняются автоматически). Перетащи файл сюда или нажми кнопку справа.
            </p>
          </div>

          <button
            type="button"
            disabled={isUploading}
            data-testid="jump-upload-frame1-btn"
            onClick={() => frame1InputRef.current?.click()}
            className="btn-game btn-game-primary min-h-[44px] px-4 py-2 text-xs sm:text-sm inline-flex items-center gap-2 shrink-0 whitespace-nowrap"
          >
            {isUploading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Проверяем PNG…</span>
              </>
            ) : (
              <>
                <Upload className="w-4 h-4" />
                <span>{hasFrame1 ? 'Заменить PNG прыжка' : 'Загрузить PNG прыжка'}</span>
              </>
            )}
          </button>
        </div>

        {/* PhotoRoom instruction box (visible before & after upload) */}
        <div
          data-testid="jump-photoroom-guide"
          className="p-4 rounded-xl bg-white border border-[#DFE9E7] flex flex-wrap items-center justify-between gap-3"
        >
          <div className="space-y-1 max-w-2xl">
            <div className="text-xs sm:text-sm font-extrabold text-[#263D45]">
              Нужно убрать фон?
            </div>
            <p className="text-xs text-[#4C656C] leading-relaxed">
              Открой PhotoRoom, загрузи свою картинку и удали фон. Затем скачай изображение в формате PNG с прозрачным фоном и вернись сюда.
            </p>
          </div>

          <a
            href={PHOTOROOM_URL}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="jump-photoroom-link"
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#168E86] hover:bg-[#12756E] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 shrink-0 whitespace-nowrap"
          >
            <ExternalLink className="w-4 h-4" />
            <span>Открыть PhotoRoom</span>
          </a>
        </div>
      </section>

      {/* Step 4: Проверь позу прыжка */}
      <section
        data-testid="jump-step-4"
        className="p-4 sm:p-5 rounded-2xl bg-white border border-[#DFE9E7] space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-lg bg-[#20B5A7] text-white font-display font-extrabold text-sm flex items-center justify-center shrink-0">
              4
            </span>
            <h3 className="font-display font-extrabold text-base text-[#263D45]">
              Шаг 4. Проверь позу прыжка на 3 фонах
            </h3>
          </div>

          <div className="inline-flex rounded-lg bg-[#F4F8F7] border border-[#DFE9E7] p-0.5 text-[11px] font-bold">
            {(['checker', 'light', 'dark'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                data-testid={`jump-bg-${mode}`}
                onClick={() => {
                  soundFx.playClick();
                  setBgMode(mode);
                }}
                className={`px-2.5 py-1 rounded-md cursor-pointer ${
                  bgMode === mode ? 'bg-white text-[#168E86] shadow-2xs' : 'text-[#667D82]'
                }`}
              >
                {mode === 'checker' ? 'Шахматный' : mode === 'light' ? 'Светлый' : 'Тёмный'}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
          {/* Contrast + Airborne Lift Preview */}
          <div className="space-y-2.5 flex flex-col">
            <div
              data-testid="jump-preview-stage"
              className={`relative h-56 rounded-2xl border border-[#DFE9E7] flex flex-col items-center justify-center p-4 overflow-hidden ${bgSurfaceClass(bgMode)}`}
            >
              {hasFrame1 ? (
                <>
                  <div
                    className="transition-transform duration-150 flex items-center justify-center w-full"
                    style={{
                      transform: previewPlaying ? `translateY(${bobOffsetPx}px)` : 'translateY(-8px)',
                    }}
                  >
                    <NormalizedSpritePreview
                      projectId={projectId}
                      frameRefs={hasFrame2 ? [frame1Ref, frame2Ref] : [frame1Ref]}
                      frameMetas={frameMetas}
                      animState="jump"
                      virtualSize={virtualSize}
                      characterScale={characterScale}
                      bgMode={bgMode}
                      showGroundLine={false}
                      activeIndexOverride={hasFrame2 && activePreviewSlot === 1 ? 1 : 0}
                      width={260}
                      height={160}
                      className="max-h-40 w-auto block"
                    />
                  </div>
                  <div className="absolute bottom-3 left-6 right-6 border-t-2 border-dashed border-[#20B5A7]/50 text-center pt-1">
                    <span
                      className={`text-[10px] font-bold ${
                        bgMode === 'dark' ? 'text-[#CBE6E2]' : 'text-[#5C777D]'
                      }`}
                    >
                      Линия земли (герой в воздухе)
                    </span>
                  </div>
                </>
              ) : (
                <div className="text-center text-xs text-[#667D82] px-4">
                  Загрузи PNG позы прыжка на Шаге 3 — здесь сразу появится проверка на шахматном, светлом и тёмном фоне.
                </div>
              )}
            </div>

            {hasFrame1 && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    setPreviewPlaying((v) => !v);
                  }}
                  className="min-h-[34px] px-3 py-1 rounded-lg bg-[#F4F8F7] hover:bg-[#EAF8F6] border border-[#DFE9E7] font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {previewPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>
                    {previewPlaying
                      ? hasFrame2
                        ? 'Пауза анимации (2 кадра)'
                        : 'Пауза полёта'
                      : 'Показать в движении'}
                  </span>
                </button>

                <span className="text-[11px] font-bold text-[#168E86]">
                  {hasFrame2
                    ? 'Цикл из 2 PNG-кадров активен'
                    : 'Статичный PNG для прыжка готов'}
                </span>
              </div>
            )}
          </div>

          {/* Frame 1 status, quality checks, and Optional Frame 2 */}
          <div className="space-y-3 flex flex-col justify-between">
            <div className="p-3.5 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#263D45]">
                  Основная поза прыжка (PNG)
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {hasFrame1 ? (
                    <>
                      {onOpenFrameAlignment && (
                        <button
                          type="button"
                          data-testid="jump-align-frame1-btn"
                          onClick={() => {
                            soundFx.playClick();
                            onOpenFrameAlignment(0);
                          }}
                          className={`min-h-[30px] px-2.5 py-1 rounded-lg border text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer ${
                            frameMetas[0] &&
                            ((frameMetas[0].offsetX ?? 0) !== 0 ||
                              (frameMetas[0].offsetY ?? 0) !== 0 ||
                              Math.abs((frameMetas[0].scale ?? 1) - 1) > 0.001)
                              ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#146B65]'
                              : 'bg-white border-[#CBE0DC] hover:border-[#20B5A7] text-[#168E86]'
                          }`}
                        >
                          <Move className="w-3 h-3" />
                          <span>Подогнать кадр</span>
                        </button>
                      )}
                      <button
                        type="button"
                        data-testid="jump-download-frame1-btn"
                        onClick={() => {
                          soundFx.playClick();
                          if (onDownloadJumpFrame) {
                            onDownloadJumpFrame(frame1Ref, 1);
                          } else {
                            void downloadCharacterSpriteRef(
                              projectId,
                              frame1Ref,
                              `${sanitizeDownloadBaseName(characterName)}_jump_1.png`,
                            );
                          }
                        }}
                        className="min-h-[30px] px-2.5 py-1 rounded-lg bg-white border border-[#DFE9E7] hover:border-[#20B5A7] text-[11px] font-bold text-[#263D45] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Download className="w-3 h-3 text-[#168E86]" />
                        <span>Скачать PNG прыжка</span>
                      </button>
                      <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#168E86]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Готово</span>
                      </span>
                    </>
                  ) : (
                    <span className="text-[11px] font-bold text-[#667D82]">
                      Ожидает PNG
                    </span>
                  )}
                </div>
              </div>

              {insp1 && (
                <div className="text-[11px] text-[#4C656C] space-y-2">
                  <div className="tabular-nums">
                    Размер: {insp1.width}×{insp1.height}px · Прозрачность:{' '}
                    {Math.round(insp1.transparentRatio * 100)}%
                  </div>

                  <ul className="space-y-1">
                    {qualityChecks.map((qc) => (
                      <li
                        key={qc.label}
                        className={`flex items-center gap-1.5 ${
                          qc.ok ? 'text-[#168E86]' : 'text-[#9A3314] font-semibold'
                        }`}
                      >
                        {qc.ok ? (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>{qc.label}</span>
                      </li>
                    ))}
                  </ul>

                  {insp1.warningMessage && (
                    <div className="p-2 rounded-lg bg-[#FFF9E8] border border-[#F3C54A] text-[#6E5109]">
                      <div>{insp1.warningMessage}</div>
                      {insp1.recommendation && (
                        <div className="text-[10px] mt-0.5">{insp1.recommendation}</div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Optional 2nd frame section */}
            <div
              data-testid="jump-optional-frame2-section"
              className="p-3.5 rounded-xl bg-[#F8FBFA] border border-dashed border-[#CBE0DC] space-y-2.5"
            >
              <input
                ref={frame2InputRef}
                data-testid="jump-pose-frame2-input"
                type="file"
                accept=".png,image/png"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) void onUploadFrame(2, f);
                }}
              />

              <div>
                <div className="text-xs font-extrabold text-[#263D45]">
                  Второй кадр прыжка (необязательно)
                </div>
                <div className="text-[11px] text-[#667D82]">
                  Можно пропустить — игра отлично работает и с одной PNG-позой.
                </div>
              </div>

              {hasFrame2 ? (
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <div
                    className={`w-16 h-16 rounded-xl border border-[#DFE9E7] flex items-center justify-center p-1 overflow-hidden ${bgSurfaceClass(bgMode)}`}
                  >
                    <FrameSpritePreview
                      projectId={projectId}
                      spriteRef={frame2Ref}
                      alt="Второй кадр прыжка"
                      className="max-h-14 w-auto object-contain"
                    />
                  </div>
                  <div className="flex-1 min-w-[140px] space-y-1">
                    {insp2 ? (
                      <div className="text-[11px] text-[#4C656C] tabular-nums">
                        Кадр 2: {insp2.width}×{insp2.height}px
                      </div>
                    ) : (
                      <div className="text-[11px] text-[#168E86] font-bold">
                        Второй кадр подключён
                      </div>
                    )}
                    <div className="flex flex-wrap gap-1.5">
                      {onOpenFrameAlignment && (
                        <button
                          type="button"
                          data-testid="jump-align-frame2-btn"
                          onClick={() => {
                            soundFx.playClick();
                            onOpenFrameAlignment(1);
                          }}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer ${
                            frameMetas[1] &&
                            ((frameMetas[1].offsetX ?? 0) !== 0 ||
                              (frameMetas[1].offsetY ?? 0) !== 0 ||
                              Math.abs((frameMetas[1].scale ?? 1) - 1) > 0.001)
                              ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#146B65]'
                              : 'bg-white border-[#CBE0DC] hover:border-[#20B5A7] text-[#168E86]'
                          }`}
                        >
                          <Move className="w-3 h-3" />
                          <span>Подогнать к 1-му кадру</span>
                        </button>
                      )}
                      <button
                        type="button"
                        data-testid="jump-download-frame2-btn"
                        onClick={() => {
                          soundFx.playClick();
                          if (onDownloadJumpFrame) {
                            onDownloadJumpFrame(frame2Ref, 2);
                          } else {
                            void downloadCharacterSpriteRef(
                              projectId,
                              frame2Ref,
                              `${sanitizeDownloadBaseName(characterName)}_jump_2.png`,
                            );
                          }
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white border border-[#DFE9E7] hover:border-[#20B5A7] text-[11px] font-bold text-[#263D45] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Download className="w-3 h-3 text-[#168E86]" />
                        <span>Скачать 2-й кадр</span>
                      </button>
                      <button
                        type="button"
                        disabled={isUploading}
                        onClick={() => frame2InputRef.current?.click()}
                        className="px-2.5 py-1 rounded-lg bg-white border border-[#DFE9E7] hover:border-[#20B5A7] text-[11px] font-bold text-[#263D45] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Заменить 2-й кадр</span>
                      </button>
                      <button
                        type="button"
                        data-testid="jump-remove-frame2-btn"
                        onClick={() => {
                          soundFx.playClick();
                          onRemoveSecondFrame();
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#FFF3EE] border border-[#E06B47]/50 hover:bg-[#FFE5DB] text-[11px] font-bold text-[#9A3314] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Удалить 2-й кадр</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={!hasFrame1 || isUploading}
                  data-testid="jump-add-frame2-btn"
                  onClick={() => frame2InputRef.current?.click()}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white hover:bg-[#EAF8F6] border border-[#20B5A7]/50 text-xs font-extrabold text-[#168E86] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Добавить второй кадр (необязательно)</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {markQuestionCard}

      {/* Navigation Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#EDF3F2]">
        <button
          type="button"
          onClick={() => {
            soundFx.playClick();
            onBack();
          }}
          className="btn-game btn-game-ghost min-h-[44px] px-4 py-2 text-sm"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Назад к проверке бега</span>
        </button>

        <button
          type="button"
          disabled={!jumpReady || !hasFrame1}
          data-testid="jump-continue-btn"
          onClick={() => {
            soundFx.playSuccess();
            onContinue();
          }}
          className="btn-game btn-game-primary min-h-[46px] px-5 py-2.5 text-sm disabled:opacity-45 disabled:cursor-not-allowed"
        >
          <span>
            {editingFromFinalCheck && allFourReady
              ? 'Вернуться к финальной проверке'
              : 'Перейти к позе падения'}
          </span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
