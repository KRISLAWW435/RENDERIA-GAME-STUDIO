import { Eraser, ExternalLink, Info, Sparkles } from 'lucide-react';

export interface PlatformFormatHelpInfo {
  sizeLabel: string;
  formatRatio: string;
  formatName: string;
  explanation: string;
  onOpenFormatGuide?: () => void;
}

export interface AssetBackgroundHelpProps {
  /** Subject label tailored subtly to context while keeping unified wording */
  objectLabel?: string;
  /** Light theme (Lesson 3 / Lesson 1 / LevelWorkspace) vs Dark theme (CustomObjectCreatorModal) */
  variant?: 'light' | 'dark';
  /** Optional compact density for tight drawers/panels */
  compact?: boolean;
  /** Optional click handler to open built-in white background remover as backup */
  onOpenBuiltInRemover?: () => void;
  /** Optional platform format guidance shown inside the Google Flow card & steps */
  platformFormatInfo?: PlatformFormatHelpInfo;
}

export const GOOGLE_FLOW_URL = 'https://labs.google/fx/tools/flow';
export const GOOGLE_FLOW_HELP_URL = 'https://support.google.com/flow/answer/16353333';
export const PHOTOROOM_REMOVER_URL = 'https://www.photoroom.com/tools/background-remover';

const BACKGROUND_REMOVAL_STEPS = [
  'Скопируй промпт для своего объекта.',
  'Открой Google Flow и создай изображение.',
  'Скачай получившуюся картинку на компьютер.',
  'Открой PhotoRoom по кнопке рядом.',
  'Загрузи скачанную картинку в PhotoRoom — сервис уберёт фон и покажет фон в клеточку.',
  'Скачай результат в формате PNG (с прозрачным фоном).',
  'Вернись сюда и загрузи готовый PNG в игру.',
];

export function AssetBackgroundHelp({
  objectLabel,
  variant = 'light',
  compact = false,
  onOpenBuiltInRemover,
  platformFormatInfo,
}: AssetBackgroundHelpProps) {
  const isDark = variant === 'dark';

  return (
    <section
      data-testid="asset-background-help"
      aria-label="Инструкция по удалению фона"
      className={`rounded-2xl border ${
        compact ? 'p-3.5 space-y-2.5' : 'p-4 sm:p-5 space-y-3.5'
      } ${
        isDark
          ? 'bg-[#121D29] border-[#2C4459] text-slate-100'
          : 'bg-[#F7F4FD] border-[#9679DD]/35 text-[#263D45]'
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="space-y-1 min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span
              className={`w-7 h-7 rounded-xl inline-flex items-center justify-center shrink-0 ${
                isDark
                  ? 'bg-[#7C3AED]/25 text-[#C4B5FD]'
                  : 'bg-[#EDE6FA] text-[#6E52B8]'
              }`}
            >
              <Eraser className="w-4 h-4" />
            </span>
            <h4
              className={`font-display font-extrabold ${
                compact ? 'text-sm' : 'text-base'
              } ${isDark ? 'text-white' : 'text-[#263D45]'}`}
            >
              Перед добавлением в игру удали фон!
            </h4>
          </div>
          <p
            className={`text-xs sm:text-sm leading-relaxed ${
              isDark ? 'text-slate-300' : 'text-[#4C656C]'
            }`}
          >
            Чтобы {objectLabel ? `добавленный объект (${objectLabel})` : 'твой объект'} красиво
            ложился поверх игрового мира, вокруг него должен быть прозрачный фон. Сначала создай
            изображение, затем удали фон и загрузи готовый PNG.
          </p>
        </div>
      </div>

      {/* Explicit Tool Role Cards + Direct Action Buttons */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-3">
        <div
          className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 ${
            isDark
              ? 'bg-[#0F1823] border-[#243B4D]'
              : 'bg-white border-[#DFE9E7]'
          }`}
        >
          <div className="space-y-1.5">
            <div
              className={`text-xs font-extrabold ${
                isDark ? 'text-[#5EEAD4]' : 'text-[#168E86]'
              }`}
            >
              1. Создание и редактирование картинки
            </div>
            <div
              className={`text-xs leading-snug ${
                isDark ? 'text-slate-300' : 'text-[#4C656C]'
              }`}
            >
              Google Flow создаёт изображение по твоему промпту на чистом однотонном фоне.
            </div>
            {platformFormatInfo && (
              <div
                data-testid="asset-help-platform-format"
                className={`rounded-lg border px-2.5 py-2 text-[11px] leading-snug space-y-1 ${
                  isDark
                    ? 'bg-[#12232B] border-[#20B5A7]/40 text-[#CCFBF1]'
                    : 'bg-[#F4FBF9] border-[#20B5A7]/35 text-[#263D45]'
                }`}
              >
                <div className="font-extrabold text-[#168E86]">
                  Формат в Nano Banana для {platformFormatInfo.sizeLabel}:{' '}
                  {platformFormatInfo.formatRatio} · {platformFormatInfo.formatName}
                </div>
                <div>{platformFormatInfo.explanation}</div>
                {platformFormatInfo.onOpenFormatGuide && (
                  <button
                    type="button"
                    onClick={platformFormatInfo.onOpenFormatGuide}
                    className={`font-extrabold underline cursor-pointer ${
                      isDark ? 'text-[#5EEAD4]' : 'text-[#168E86]'
                    }`}
                  >
                    Как выбрать формат?
                  </button>
                )}
              </div>
            )}
          </div>
          <a
            href={GOOGLE_FLOW_URL}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="asset-help-google-flow-link"
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 text-center leading-tight transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>Создать изображение в Google Flow</span>
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          </a>
        </div>

        <div
          className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 ${
            isDark
              ? 'bg-[#0F1823] border-[#243B4D]'
              : 'bg-white border-[#DFE9E7]'
          }`}
        >
          <div className="space-y-1">
            <div
              className={`text-xs font-extrabold ${
                isDark ? 'text-[#C4B5FD]' : 'text-[#6E52B8]'
              }`}
            >
              2. Удаление фона → прозрачный PNG
            </div>
            <div
              className={`text-xs leading-snug ${
                isDark ? 'text-slate-300' : 'text-[#4C656C]'
              }`}
            >
              PhotoRoom убирает фон и сохраняет прозрачный PNG (вокруг объекта будет клеточка).
            </div>
          </div>
          <a
            href={PHOTOROOM_REMOVER_URL}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="asset-help-photoroom-link"
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#7D60C5] hover:bg-[#6A4DB3] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 text-center leading-tight transition-colors"
          >
            <Eraser className="w-3.5 h-3.5 shrink-0" />
            <span>Удалить фон в PhotoRoom</span>
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          </a>
        </div>
      </div>

      {/* Always-open 7-step instructions */}
      <div
        className={`rounded-xl border p-3.5 space-y-2.5 ${
          isDark
            ? 'bg-[#0E1620] border-[#223548]'
            : 'bg-white border-[#9679DD]/25'
        }`}
      >
        <div
          className={`text-xs sm:text-sm font-extrabold ${
            isDark ? 'text-[#C4B5FD]' : 'text-[#5B3FA8]'
          }`}
        >
          Пошаговая инструкция (7 простых шагов):
        </div>
        <ol
          className={`grid gap-2 text-xs ${
            compact
              ? 'grid-cols-1'
              : 'grid-cols-[repeat(auto-fit,minmax(240px,1fr))]'
          }`}
        >
          {BACKGROUND_REMOVAL_STEPS.map((stepText, idx) => {
            const displayStepText =
              idx === 1 && platformFormatInfo
                ? `Открой Google Flow, выбери формат ${platformFormatInfo.formatRatio} «${platformFormatInfo.formatName}» и создай изображение.`
                : stepText;
            return (
              <li
                key={stepText}
                className={`p-2.5 rounded-xl border leading-snug flex items-start gap-2.5 ${
                  isDark
                    ? 'bg-[#131F2D] border-[#263C52] text-slate-200'
                    : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                }`}
              >
                <span
                  className={`w-6 h-6 rounded-lg text-[11px] font-extrabold inline-flex items-center justify-center shrink-0 tabular-nums ${
                    isDark
                      ? 'bg-[#7C3AED]/30 text-[#DDD6FE]'
                      : 'bg-[#EDE6FA] text-[#5B3FA8]'
                  }`}
                >
                  {idx + 1}
                </span>
                <span className="font-semibold pt-0.5">{displayStepText}</span>
              </li>
            );
          })}
        </ol>

        {onOpenBuiltInRemover && (
          <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
            <span
              className={`text-[11px] ${
                isDark ? 'text-slate-400' : 'text-[#667D82]'
              }`}
            >
              Уже есть картинка на ровном белом фоне? Можно убрать фон и прямо в студии.
            </span>
            <button
              type="button"
              onClick={onOpenBuiltInRemover}
              className={`px-3 py-1.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                isDark
                  ? 'border-[#334155] bg-[#162333] hover:border-[#20B5A7] text-slate-200'
                  : 'border-[#9679DD]/40 bg-[#F8F5FD] hover:bg-[#EFE8FC] text-[#5B3FA8]'
              }`}
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>Убрать фон в студии</span>
            </button>
          </div>
        )}
      </div>

      {/* Honest 18+ Google Flow Age Notice */}
      <div
        className={`rounded-xl border px-3 py-2 text-[11px] leading-snug flex items-start gap-2 ${
          isDark
            ? 'bg-[#192330] border-[#4B3F24] text-amber-200/90'
            : 'bg-[#FFF9E8] border-[#F3C54A]/70 text-[#6E5109]'
        }`}
      >
        <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#D98B14]" />
        <div className="space-y-0.5">
          <span>
            <strong>Возрастное ограничение Google Flow:</strong> по правилам Google доступ к Flow
            зависит от региона и аккаунта и обычно открывается пользователям от 18 лет. Если тебе
            меньше 18, попроси взрослого или наставника создать картинку под своим аккаунтом — или
            используй встроенные ассеты библиотеки.{' '}
          </span>
          <a
            href={GOOGLE_FLOW_HELP_URL}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="asset-help-flow-rules-link"
            className={`font-extrabold underline inline-flex items-center gap-0.5 ${
              isDark ? 'text-amber-300' : 'text-[#9A6300]'
            }`}
          >
            <span>Правила Google Flow</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>
    </section>
  );
}
