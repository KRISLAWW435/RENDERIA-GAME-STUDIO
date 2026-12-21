import { useEffect, useRef, type ReactNode } from 'react';
import { CheckCircle2, Lock } from 'lucide-react';

interface Lesson3SequentialStageProps {
  unlocked: boolean;
  completed?: boolean;
  lockHint?: string;
  testId?: string;
  subtleLocked?: boolean;
  children: ReactNode;
}

/**
 * Последовательно открывает этапы внутри шагов Уроков 3 и 4:
 * пока предыдущее задание не выполнено, следующий блок визуально приглушён,
 * недоступен для нажатия и подсвечивает короткую подсказку.
 */
export function Lesson3SequentialStage({
  unlocked,
  completed = false,
  lockHint = 'Сначала выполни задание выше — тогда этот этап откроется ярко!',
  testId,
  subtleLocked = false,
  children,
}: Lesson3SequentialStageProps) {
  const lockedBodyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = lockedBodyRef.current;
    if (!el) return;
    if (!unlocked) {
      el.setAttribute('inert', '');
    } else {
      el.removeAttribute('inert');
    }
  }, [unlocked]);

  return (
    <div
      data-testid={testId}
      data-stage-unlocked={unlocked ? 'true' : 'false'}
      data-stage-completed={completed ? 'true' : 'false'}
      className="relative space-y-2.5 transition-all duration-300"
    >
      {!unlocked && (
        <div
          data-testid={testId ? `${testId}-lock-hint` : undefined}
          className={`rounded-2xl border px-4 py-2.5 flex items-center gap-2.5 text-xs sm:text-sm font-bold ${
            subtleLocked
              ? 'border-[#C9D6D5] bg-[#EEF3F2] text-[#4C656C] shadow-xs'
              : 'border-[#CBD8D7] bg-[#F4F8F7] text-[#4C656C]'
          }`}
        >
          <Lock
            className={`w-4 h-4 shrink-0 ${subtleLocked ? 'text-[#667D82]' : 'text-[#6E52B8]'}`}
            aria-hidden="true"
          />
          <span>{lockHint}</span>
        </div>
      )}

      {unlocked && completed && testId && (
        <span className="sr-only" data-testid={`${testId}-done-sr`}>
          Этап выполнен
        </span>
      )}

      <div className="relative">
        <div
          ref={lockedBodyRef}
          aria-disabled={!unlocked}
          className={
            unlocked
              ? 'opacity-100 grayscale-0 transition-all duration-300'
              : subtleLocked
                ? 'opacity-35 grayscale pointer-events-none select-none max-h-[260px] overflow-hidden transition-all duration-300'
                : 'opacity-45 pointer-events-none select-none transition-opacity duration-200'
          }
        >
          {children}
        </div>
        {!unlocked && subtleLocked && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-20 rounded-b-3xl bg-gradient-to-t from-[#F4F8F7] via-[#F4F8F7]/85 to-transparent"
          />
        )}
      </div>

      {unlocked && completed && (
        <div className="sr-only" aria-hidden="true">
          <CheckCircle2 />
        </div>
      )}
    </div>
  );
}
