import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Compass, Sparkles, X } from 'lucide-react';

export const LEVEL_EDITOR_TOUR_STORAGE_KEY = 'renderia-level-editor-tour-v1';

export interface LevelEditorTourStep {
  id: string;
  target: 'canvas' | 'library' | 'tool-brush' | 'tool-select' | 'tool-hand' | 'playtest-btn';
  title: string;
  description: string;
  placement: 'center' | 'left' | 'bottom';
}

export const LEVEL_EDITOR_TOUR_STEPS: LevelEditorTourStep[] = [
  {
    id: 'step-canvas',
    target: 'canvas',
    title: 'Рабочее поле уровня',
    description:
      'Это игровое поле твоего уровня! Здесь есть зелёный старт героя, платформы разной высоты, облака и финишный портал справа.',
    placement: 'center',
  },
  {
    id: 'step-library',
    target: 'library',
    title: 'Библиотека объектов',
    description:
      'Справа находится библиотека: выбирай блоки тропинки, опасности, декор, бонусы, врагов, вкладку «Цель уровня» и «Мои материалы».',
    placement: 'left',
  },
  {
    id: 'step-brush',
    target: 'tool-brush',
    title: 'Кисть — строй уровень',
    description:
      'Выбери «Кисть», нажми на клетку или проведи мышкой по полю, чтобы рисовать платформы, монеты и преграды.',
    placement: 'bottom',
  },
  {
    id: 'step-select',
    target: 'tool-select',
    title: 'Выбор и перемещение',
    description:
      'Включи «Выбор», нажми на любой блок, старт или портал — перетащи его на новое место или настрой свойства сверху.',
    placement: 'bottom',
  },
  {
    id: 'step-hand',
    target: 'tool-hand',
    title: 'Рука — двигай карту',
    description:
      'Выбери «Руку» (или зажми Пробел) и потяни поле, либо нажми на мини-карту внизу, чтобы быстро перейти к финишу.',
    placement: 'bottom',
  },
  {
    id: 'step-playtest',
    target: 'playtest-btn',
    title: 'Сохрани и проверь игру',
    description:
      'Нажимай «Сохранить», чтобы не потерять прогресс. Когда выполнишь задания и выберешь цель уровня — жми «Тест игры»!',
    placement: 'bottom',
  },
];

interface TargetRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface LevelEditorOnboardingProps {
  open: boolean;
  containerRef: React.RefObject<HTMLDivElement | null>;
  onClose: (completed: boolean) => void;
}

export const LevelEditorOnboarding: React.FC<LevelEditorOnboardingProps> = ({
  open,
  containerRef,
  onClose,
}) => {
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<TargetRect | null>(null);
  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));

  useEffect(() => {
    if (open) {
      setStepIndex(0);
    }
  }, [open]);

  const currentStep = LEVEL_EDITOR_TOUR_STEPS[stepIndex] ?? LEVEL_EDITOR_TOUR_STEPS[0];

  useEffect(() => {
    if (!open || typeof window === 'undefined') return;

    const measure = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
      const root = containerRef.current ?? document;
      const el = root.querySelector(`[data-tour-target="${currentStep.target}"]`) as HTMLElement | null;
      if (!el) {
        setTargetRect(null);
        return;
      }
      const rect = el.getBoundingClientRect();
      if (rect.width <= 4 || rect.height <= 4) {
        setTargetRect(null);
        return;
      }
      const pad = currentStep.target === 'canvas' ? 0 : 6;
      setTargetRect({
        left: Math.max(4, rect.left - pad),
        top: Math.max(4, rect.top - pad),
        width: Math.min(window.innerWidth - 8, rect.width + pad * 2),
        height: Math.min(window.innerHeight - 8, rect.height + pad * 2),
      });
    };

    measure();
    const raf = window.requestAnimationFrame(measure);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [open, currentStep.target, containerRef]);

  const cardStyle = useMemo<React.CSSProperties>(() => {
    const cardW = Math.min(368, Math.max(280, viewport.width - 24));
    const cardH = 236;
    const margin = 16;

    if (!targetRect || currentStep.placement === 'center') {
      return {
        width: cardW,
        left: Math.max(margin, Math.round((viewport.width - cardW) / 2)),
        top: Math.max(margin, Math.round((viewport.height - cardH) / 2)),
      };
    }

    if (currentStep.placement === 'left') {
      const preferredLeft = targetRect.left - cardW - 18;
      const left =
        preferredLeft >= margin
          ? preferredLeft
          : Math.max(margin, Math.round((viewport.width - cardW) / 2));
      const top = Math.max(
        margin,
        Math.min(viewport.height - cardH - margin, Math.round(targetRect.top + 28)),
      );
      return { width: cardW, left, top };
    }

    // bottom placement
    const belowTop = targetRect.top + targetRect.height + 14;
    const fitsBelow = belowTop + cardH <= viewport.height - margin;
    const top = fitsBelow
      ? belowTop
      : Math.max(margin, targetRect.top - cardH - 14);
    const centerLeft = targetRect.left + targetRect.width / 2 - cardW / 2;
    const left = Math.max(margin, Math.min(viewport.width - cardW - margin, Math.round(centerLeft)));
    return { width: cardW, left, top };
  }, [targetRect, currentStep.placement, viewport.width, viewport.height]);

  if (!open) return null;

  const isFirst = stepIndex === 0;
  const isLast = stepIndex === LEVEL_EDITOR_TOUR_STEPS.length - 1;

  return (
    <div
      className="fixed inset-0 z-[75]"
      role="dialog"
      aria-modal="true"
      aria-label="Обучение работе в редакторе уровней"
      data-testid="level-editor-onboarding"
    >
      {/* Dimmed backdrop when target spotlight isn't mounted */}
      {!targetRect && <div className="fixed inset-0 bg-[#14282E]/55 backdrop-blur-[1px]" />}

      {/* Spotlight ring cutout */}
      {targetRect && (
        <div
          className="fixed pointer-events-none rounded-2xl border-2 border-[#20B5A7] transition-all duration-200"
          style={{
            left: targetRect.left,
            top: targetRect.top,
            width: targetRect.width,
            height: targetRect.height,
            boxShadow: '0 0 0 9999px rgba(20, 40, 46, 0.56), 0 0 24px rgba(32, 181, 167, 0.45)',
          }}
        />
      )}

      {/* Floating onboarding guide card */}
      <div
        className="fixed rounded-2xl bg-white border border-[#DFE9E7] text-[#263D45] p-5 shadow-2xl transition-all duration-200"
        style={cardStyle}
      >
        <div className="flex items-start justify-between gap-2 mb-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-[#E9F8F6] text-[#168E86] flex items-center justify-center shrink-0">
              {isLast ? <Sparkles className="w-4 h-4" /> : <Compass className="w-4 h-4" />}
            </span>
            <div className="min-w-0">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#168E86] tabular-nums">
                Шаг {stepIndex + 1} из {LEVEL_EDITOR_TOUR_STEPS.length}
              </div>
              <h3 className="font-display font-extrabold text-base text-[#263D45] leading-snug">
                {currentStep.title}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onClose(false)}
            aria-label="Пропустить обучение"
            className="p-1.5 rounded-xl bg-[#F4F8F7] text-[#4C656C] hover:text-[#263D45] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs sm:text-sm text-[#4C656C] leading-relaxed mb-4">
          {currentStep.description}
        </p>

        {/* Progress dots */}
        <div className="flex items-center gap-1.5 mb-4">
          {LEVEL_EDITOR_TOUR_STEPS.map((st, idx) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setStepIndex(idx)}
              aria-label={`Перейти к шагу ${idx + 1}`}
              className={`h-2 rounded-full transition-all cursor-pointer ${
                idx === stepIndex
                  ? 'w-6 bg-[#20B5A7]'
                  : idx < stepIndex
                    ? 'w-2 bg-[#7EDBD1]'
                    : 'w-2 bg-[#DCE8E5]'
              }`}
            />
          ))}
        </div>

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onClose(false)}
            className="min-h-[38px] px-2.5 py-1.5 rounded-xl text-xs font-bold text-[#6E858C] hover:text-[#263D45] hover:bg-[#F4F8F7] cursor-pointer whitespace-nowrap shrink-0"
          >
            Пропустить
          </button>

          <div className="flex items-center gap-2">
            {!isFirst && (
              <button
                type="button"
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#F4F8F7] hover:bg-[#E8F1EF] border border-[#DFE9E7] text-[#263D45] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Назад</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (isLast) {
                  onClose(true);
                } else {
                  setStepIndex((i) => Math.min(LEVEL_EDITOR_TOUR_STEPS.length - 1, i + 1));
                }
              }}
              className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#20B5A7] hover:bg-[#199C90] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>{isLast ? 'Начать строить!' : 'Далее'}</span>
              {!isLast && <ArrowRight className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
