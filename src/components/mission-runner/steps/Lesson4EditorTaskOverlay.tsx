import { useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, ClipboardList, ArrowLeft } from 'lucide-react';
import { getMarkSpriteKey } from '../../../utils/spriteAssets';
import { SpriteImage } from '../../common/SpriteImage';
import { soundFx } from '../../../utils/soundFx';

interface Lesson4EditorTaskOverlayProps {
  badgeLabel: string;
  title: string;
  steps: string[];
  hint: string;
  statusLabel: string;
  isCompleted: boolean;
  returnButtonLabel?: string;
  onReturnToLesson: () => void;
}

export function Lesson4EditorTaskOverlay({
  badgeLabel,
  title,
  steps,
  hint,
  statusLabel,
  isCompleted,
  returnButtonLabel,
  onReturnToLesson,
}: Lesson4EditorTaskOverlayProps) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div
      data-testid="lesson4-editor-task-overlay"
      className="fixed top-14 left-3 z-[45] pointer-events-none max-w-[300px] w-[calc(100vw-1.5rem)]"
    >
      {collapsed ? (
        <button
          type="button"
          onClick={() => {
            soundFx.playClick();
            setCollapsed(false);
          }}
          className="pointer-events-auto inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-white/92 backdrop-blur-md border border-[#20B5A7]/60 shadow-lg text-xs font-extrabold text-[#263D45] hover:bg-white cursor-pointer"
        >
          {isCompleted ? (
            <CheckCircle2 className="w-4 h-4 text-[#20B5A7] shrink-0" />
          ) : (
            <ClipboardList className="w-4 h-4 text-[#168E86] shrink-0" />
          )}
          <span className="truncate">{title}</span>
          <ChevronDown className="w-3.5 h-3.5 text-[#667D82] shrink-0" />
        </button>
      ) : (
        <div className="pointer-events-auto rounded-2xl bg-white/90 backdrop-blur-md border border-[#20B5A7]/50 shadow-xl p-3.5 space-y-2.5 text-[#263D45]">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/30 overflow-hidden shrink-0">
                <SpriteImage
                  spriteKey={getMarkSpriteKey(isCompleted ? 'approved' : 'explaining')}
                  alt="Марк"
                  className="w-full h-full object-cover object-top"
                />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-extrabold uppercase tracking-wide text-[#168E86]">
                  {badgeLabel}
                </div>
                <div className="text-xs font-display font-extrabold leading-tight truncate">
                  {title}
                </div>
              </div>
            </div>
            <button
              type="button"
              aria-label="Свернуть подсказку"
              onClick={() => {
                soundFx.playClick();
                setCollapsed(true);
              }}
              className="w-7 h-7 rounded-lg hover:bg-[#EAF1F0] inline-flex items-center justify-center text-[#667D82] shrink-0 cursor-pointer"
            >
              <ChevronUp className="w-4 h-4" />
            </button>
          </div>

          <div
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-extrabold ${
              isCompleted
                ? 'bg-[#EAF8F6] text-[#116E67] border border-[#20B5A7]/40'
                : 'bg-[#FFF9E8] text-[#7D5700] border border-[#F3C54A]/60'
            }`}
          >
            {isCompleted && <CheckCircle2 className="w-3.5 h-3.5 text-[#20B5A7]" />}
            <span>{statusLabel}</span>
          </div>

          <ol className="space-y-1 text-[11px] text-[#355059] pl-4 list-decimal leading-snug">
            {steps.map((line, idx) => (
              <li key={idx}>{line}</li>
            ))}
          </ol>

          <p className="text-[10px] text-[#5B737B] bg-[#F4F8F7] rounded-xl px-2.5 py-1.5 leading-snug">
            {hint}
          </p>

          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              onReturnToLesson();
            }}
            className={`w-full min-h-[34px] px-3 py-1.5 rounded-xl text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              isCompleted
                ? 'bg-[#20B5A7] hover:bg-[#168E86] text-white'
                : 'bg-[#F4F8F7] hover:bg-[#EAF1F0] border border-[#DFE9E7] text-[#263D45]'
            }`}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>
              {returnButtonLabel || (isCompleted ? 'Готово — вернуться в урок' : 'Я проверил уровень')}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
