import { CheckCircle2, Info, Sparkles, X } from 'lucide-react';
import type { PlatformSizeId } from '../../types/project';
import { PLATFORM_SIZE_OPTIONS } from '../../utils/lesson3Prompts';
import { soundFx } from '../../utils/soundFx';

interface PlatformFormatGuideModalProps {
  isOpen: boolean;
  selectedSizeId?: PlatformSizeId;
  variant?: 'light' | 'dark';
  onClose: () => void;
}

function getFormatDiagramSvg(sizeId: PlatformSizeId): string {
  if (sizeId === '1x1') {
    return `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 92" fill="none">
      <rect x="6" y="8" width="76" height="76" rx="10" fill="#F8FBFA" stroke="#20B5A7" stroke-width="2.2"/>
      <rect x="18" y="20" width="52" height="52" rx="8" fill="#20B5A7" stroke="#0F524C" stroke-width="2"/>
      <rect x="20" y="20" width="48" height="10" rx="4" fill="#5EEAD4"/>
      <text x="44" y="80" text-anchor="middle" font-family="sans-serif" font-size="10" font-weight="700" fill="#168E86">1:1 Профиль</text>
      <path d="M92 46 H118 M112 40 L119 46 L112 52" stroke="#20B5A7" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="132" y="16" width="60" height="60" rx="6" fill="#EAF8F6" stroke="#20B5A7" stroke-width="1.8" stroke-dasharray="4 3"/>
      <rect x="137" y="21" width="50" height="50" rx="6" fill="#20B5A7" stroke="#0F524C" stroke-width="2"/>
      <text x="162" y="87" text-anchor="middle" font-family="sans-serif" font-size="10" font-weight="700" fill="#263D45">1×1 клетка</text>
    </svg>`)}`;
  }
  if (sizeId === '2x1') {
    return `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 92" fill="none">
      <rect x="4" y="18" width="90" height="50" rx="9" fill="#F8FBFA" stroke="#20B5A7" stroke-width="2.2"/>
      <rect x="11" y="29" width="76" height="28" rx="6" fill="#20B5A7" stroke="#0F524C" stroke-width="2"/>
      <rect x="13" y="29" width="72" height="8" rx="4" fill="#5EEAD4"/>
      <text x="49" y="83" text-anchor="middle" font-family="sans-serif" font-size="10" font-weight="700" fill="#168E86">16:9 Широкий</text>
      <path d="M100 43 H118 M112 37 L119 43 L112 49" stroke="#20B5A7" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="126" y="25" width="88" height="40" rx="6" fill="#EAF8F6" stroke="#20B5A7" stroke-width="1.8" stroke-dasharray="4 3"/>
      <line x1="170" y1="25" x2="170" y2="65" stroke="#20B5A7" stroke-width="1.5" stroke-dasharray="3 3"/>
      <rect x="130" y="29" width="80" height="32" rx="6" fill="#20B5A7" stroke="#0F524C" stroke-width="2"/>
      <text x="170" y="83" text-anchor="middle" font-family="sans-serif" font-size="10" font-weight="700" fill="#263D45">2×1 клетки</text>
    </svg>`)}`;
  }
  return `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 92" fill="none">
    <rect x="4" y="27" width="96" height="26" rx="7" fill="#F8FBFA" stroke="#20B5A7" stroke-width="2.2"/>
    <rect x="9" y="32" width="86" height="16" rx="4" fill="#20B5A7" stroke="#0F524C" stroke-width="1.8"/>
    <rect x="11" y="32" width="82" height="5" rx="2.5" fill="#5EEAD4"/>
    <text x="52" y="76" text-anchor="middle" font-family="sans-serif" font-size="10" font-weight="700" fill="#168E86">4:1 Панорама</text>
    <path d="M104 40 H118 M113 35 L119 40 L113 45" stroke="#20B5A7" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="123" y="26" width="93" height="30" rx="5" fill="#EAF8F6" stroke="#20B5A7" stroke-width="1.8" stroke-dasharray="4 3"/>
    <line x1="154" y1="26" x2="154" y2="56" stroke="#20B5A7" stroke-width="1.4" stroke-dasharray="3 3"/>
    <line x1="185" y1="26" x2="185" y2="56" stroke="#20B5A7" stroke-width="1.4" stroke-dasharray="3 3"/>
    <rect x="126" y="29" width="87" height="24" rx="5" fill="#20B5A7" stroke="#0F524C" stroke-width="1.8"/>
    <text x="169" y="76" text-anchor="middle" font-family="sans-serif" font-size="10" font-weight="700" fill="#263D45">3×1 клетки</text>
  </svg>`)}`;
}

export function PlatformFormatGuideModal({
  isOpen,
  selectedSizeId,
  variant = 'light',
  onClose,
}: PlatformFormatGuideModalProps) {
  if (!isOpen) return null;
  const isDark = variant === 'dark';

  return (
    <div
      className="fixed inset-0 z-[90] bg-[#0B1218]/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      data-testid="platform-format-guide-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="platform-format-guide-title"
    >
      <div
        className={`w-full max-w-3xl rounded-3xl border shadow-2xl overflow-hidden my-auto max-h-[92dvh] flex flex-col ${
          isDark
            ? 'bg-[#111A24] border-[#26384B] text-[#F1F5F9]'
            : 'bg-white border-[#DFE9E7] text-[#263D45]'
        }`}
      >
        {/* Header */}
        <div
          className={`px-5 py-4 border-b flex items-center justify-between gap-3 shrink-0 ${
            isDark ? 'bg-[#152230] border-[#26384B]' : 'bg-[#F4FBF9] border-[#DFE9E7]'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#20B5A7]/15 border border-[#20B5A7]/40 text-[#168E86] flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3
                id="platform-format-guide-title"
                className={`font-display font-extrabold text-base sm:text-lg leading-tight ${
                  isDark ? 'text-white' : 'text-[#263D45]'
                }`}
              >
                Как выбрать формат в Google Flow (Nano Banana)?
              </h3>
              <p className={`text-xs mt-0.5 ${isDark ? 'text-[#94A3B8]' : 'text-[#4C656C]'}`}>
                Выбери нужный формат рамки в генераторе до создания картинки — тогда платформа идеально ляжет на клетки игры.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              onClose();
            }}
            className={`min-h-[40px] w-10 rounded-xl border flex items-center justify-center shrink-0 cursor-pointer ${
              isDark
                ? 'bg-[#1C2B3A] border-[#2F455C] text-[#CBD5E1] hover:text-white'
                : 'bg-white border-[#DFE9E7] text-[#4C656C] hover:border-[#20B5A7]'
            }`}
            title="Закрыть"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {/* Nano Banana format switcher visual hint */}
          <div
            className={`rounded-2xl border p-4 space-y-2.5 ${
              isDark ? 'bg-[#0E1722] border-[#26384B]' : 'bg-[#F8FBFA] border-[#DFE9E7]'
            }`}
          >
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#168E86]">
              Где переключить формат в Google Flow / Nano Banana
            </div>
            <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-300' : 'text-[#4C656C]'}`}>
              Перед тем как нажать генерацию, нажми на кнопку выбора соотношения сторон рядом со строкой промпта:
            </p>
            <div className="flex flex-wrap gap-2">
              {PLATFORM_SIZE_OPTIONS.map((opt) => {
                const isSelected = selectedSizeId === opt.id;
                return (
                  <div
                    key={opt.id}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-extrabold inline-flex items-center gap-2 ${
                      isSelected
                        ? 'bg-[#20B5A7] border-[#168E86] text-white'
                        : isDark
                          ? 'bg-[#152230] border-[#2C4157] text-slate-200'
                          : 'bg-white border-[#DFE9E7] text-[#263D45]'
                    }`}
                  >
                    <span>
                      {opt.generationFormatRatio} · {opt.generationFormatName}
                    </span>
                    <span className="opacity-75 font-bold">→ для {opt.ratioLabel}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3 Illustrated Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {PLATFORM_SIZE_OPTIONS.map((opt) => {
              const isSelected = selectedSizeId === opt.id;
              return (
                <div
                  key={opt.id}
                  className={`rounded-2xl border-2 p-3.5 flex flex-col gap-2.5 ${
                    isSelected
                      ? isDark
                        ? 'bg-[#13292D] border-[#20B5A7]'
                        : 'bg-[#EAF8F6] border-[#20B5A7]'
                      : isDark
                        ? 'bg-[#15202C] border-[#26384B]'
                        : 'bg-[#F8FBFA] border-[#DFE9E7]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-extrabold text-[#168E86]">
                        {opt.ratioLabel} · {opt.title}
                      </div>
                      <div
                        className={`font-display font-extrabold text-sm ${
                          isDark ? 'text-white' : 'text-[#263D45]'
                        }`}
                      >
                        {opt.generationFormatRatio} «{opt.generationFormatName}»
                      </div>
                    </div>
                    {isSelected && (
                      <span className="px-2 py-0.5 rounded-lg bg-[#20B5A7] text-white text-[10px] font-extrabold inline-flex items-center gap-1 shrink-0">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Выбрано</span>
                      </span>
                    )}
                  </div>

                  <div className="w-full h-24 rounded-xl bg-white border border-[#DFE9E7] flex items-center justify-center p-1.5 overflow-hidden">
                    <img
                      src={getFormatDiagramSvg(opt.id)}
                      alt={`${opt.generationFormatRatio} ${opt.generationFormatName} для ${opt.ratioLabel}`}
                      className="w-full h-full object-contain"
                    />
                  </div>

                  <p className={`text-xs font-semibold leading-snug ${isDark ? 'text-slate-200' : 'text-[#263D45]'}`}>
                    {opt.generationFormatExplanation}
                  </p>
                  <div
                    className={`rounded-xl border px-2.5 py-2 text-[11px] leading-snug ${
                      isDark
                        ? 'bg-[#0E1722] border-[#25374A] text-slate-300'
                        : 'bg-white border-[#DFE9E7] text-[#4C656C]'
                    }`}
                  >
                    <span className="font-extrabold">Важно: </span>
                    {opt.promptFormatRequirement}.
                  </div>
                </div>
              );
            })}
          </div>

          {/* Important distinction note */}
          <div
            className={`rounded-2xl border p-3.5 flex items-start gap-2.5 text-xs leading-relaxed ${
              isDark
                ? 'bg-[#192330] border-[#4B3F24] text-amber-100'
                : 'bg-[#FFFDF4] border-[#F3C54A] text-[#6E5109]'
            }`}
          >
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#D98B14]" />
            <div>
              <strong>Важно помнить:</strong> формат картинки в генераторе и размер на сетке игры — разные настройки. После загрузки студия сама обрежет лишние прозрачные поля вокруг платформы и покажет, как она выглядит на клетках без растягивания.
            </div>
          </div>
        </div>

        {/* Footer */}
        <div
          className={`px-5 py-3.5 border-t flex justify-end shrink-0 ${
            isDark ? 'bg-[#152230] border-[#26384B]' : 'bg-[#F8FBFA] border-[#DFE9E7]'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              onClose();
            }}
            className="min-h-[42px] px-5 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white font-display font-extrabold text-sm cursor-pointer"
          >
            Понятно, закрыть
          </button>
        </div>
      </div>
    </div>
  );
}
