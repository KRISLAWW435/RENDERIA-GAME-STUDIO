import { useEffect, useRef, type ReactNode } from 'react';
import { CheckCircle2, Lock } from 'lucide-react';

interface Lesson3SequentialStageProps {
  unlocked: boolean;
  completed?: boolean;
  lockHint?: string;
  testId?: string;
  children: ReactNode;
}

/**
 * Последовательно открывает этапы внутри шагов Урока 3:
 * пока предыдущее задание не выполнено, следующий блок визуально приглушён,
 * недоступен для нажатия и подсвечивает короткую подсказку.
 */
export function Lesson3SequentialStage({
  unlocked,
  completed = false,
  lockHint = 'Сначала выполни задание выше — тогда этот этап откроется ярко!',
  testId,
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
      className="relative space-y-2.5 transition-opacity duration-200"
    >
      {!unlocked && (
        <div
          data-testid={testId ? `${testId}-lock-hint` : undefined}
          className="rounded-2xl border border-[#CBD8D7] bg-[#F4F8F7] px-4 py-2.5 flex items-center gap-2.5 text-xs sm:text-sm font-bold text-[#4C656C]"
        >
          <Lock className="w-4 h-4 text-[#6E52B8] shrink-0" aria-hidden="true" />
          <span>{lockHint}</span>
        </div>
      )}

      {unlocked && completed && testId && (
        <span className="sr-only" data-testid={`${testId}-done-sr`}>
          Этап выполнен
        </span>
      )}

      <div
        ref={lockedBodyRef}
        aria-disabled={!unlocked}
        className={
          unlocked
            ? 'transition-opacity duration-200'
            : 'opacity-45 pointer-events-none select-none transition-opacity duration-200'
        }
      >
        {children}
      </div>

      {unlocked && completed && (
        <div className="sr-only" aria-hidden="true">
          <CheckCircle2 />
        </div>
      )}
    </div>
  );
}
