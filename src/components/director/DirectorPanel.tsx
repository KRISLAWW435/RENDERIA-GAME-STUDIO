import { useState } from 'react';
import {
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Lightbulb,
  Sparkles,
  Square,
} from 'lucide-react';
import type { MarkEmotion } from '../../types/project';
import { soundFx } from '../../utils/soundFx';
import { GENERATED_IMAGES, getMarkSpriteKey } from '../../utils/spriteAssets';
import { SpriteImage } from '../common/SpriteImage';

export interface DirectorChecklistItem {
  id: string;
  label: string;
  done: boolean;
  manual?: boolean;
}

interface DirectorPanelProps {
  emotion: MarkEmotion;
  message: string;
  taskTitle?: string;
  checklistItems?: DirectorChecklistItem[];
  onToggleChecklistItem?: (id: string) => void;
  hintText?: string;
  fastFinisherTask?: string;
  contextLabel?: string;
  revisionFeedback?: string;
}

export function DirectorPanel({
  emotion,
  message,
  taskTitle,
  checklistItems = [],
  onToggleChecklistItem,
  hintText,
  fastFinisherTask,
  contextLabel = 'Директор студии',
  revisionFeedback,
}: DirectorPanelProps) {
  const [hintOpen, setHintOpen] = useState(false);

  const doneCount = checklistItems.filter((c) => c.done).length;
  const totalCount = checklistItems.length;
  const allDone = totalCount > 0 && doneCount === totalCount;

  return (
    <aside
      aria-label="Панель директора студии Марка"
      className="bg-white rounded-3xl border-2 border-[#20B5A7]/35 shadow-[0_12px_32px_rgba(38,61,69,0.08)] p-5 flex flex-col gap-4"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="font-display font-extrabold text-xl text-[#263D45] leading-tight">
            Марк
          </div>
          <div className="text-xs font-bold text-[#168E86]">{contextLabel}</div>
        </div>
        {totalCount > 0 ? (
          <span
            title="Выполнено пунктов в чек-листе шага"
            className={`text-xs font-extrabold px-2.5 py-1 rounded-xl border tabular-nums ${
              allDone
                ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#168E86]'
                : 'bg-[#FFF9E8] border-[#F3C54A] text-[#6E5109]'
            }`}
          >
            {allDone ? 'Чек-лист ✓' : `Чек-лист: ${doneCount}/${totalCount}`}
          </span>
        ) : (
          <span className="text-[11px] font-bold text-[#667D82] bg-[#F4F8F7] border border-[#DFE9E7] px-2.5 py-1 rounded-xl">
            RENDERIA
          </span>
        )}
      </div>

      {/* Mark 3D Visual: 1:1 Transparent Mark over Locally Dimmed Studio Backdrop */}
      <div className="relative aspect-square w-full max-w-[236px] mx-auto rounded-2xl border border-[#DFE9E7] overflow-hidden flex items-end justify-center bg-[#182B31]">
        <img
          src={GENERATED_IMAGES.studioBackground}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-55 pointer-events-none select-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[#102127]/35 pointer-events-none"
        />
        <div
          key={emotion}
          className="relative z-10 animate-mark-pose w-[94%] h-[94%] flex items-end justify-center"
        >
          <SpriteImage
            spriteKey={getMarkSpriteKey(emotion)}
            alt={`Марк — ${emotion}`}
            className="w-full h-full object-contain object-bottom drop-shadow-[0_10px_18px_rgba(8,20,24,0.42)] select-none"
          />
        </div>
      </div>

      {/* Prominent Highlighted "Твоё задание" Card */}
      <div className="rounded-2xl bg-[#EAF8F6] border-2 border-[#20B5A7]/50 p-4 space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-[#168E86]">
          <ClipboardList className="w-4 h-4" />
          <span>Твоё задание</span>
        </div>
        {taskTitle && (
          <div className="font-display font-extrabold text-sm text-[#263D45] leading-snug">
            {taskTitle}
          </div>
        )}
        <p className="text-xs sm:text-sm text-[#263D45] leading-relaxed whitespace-pre-line">{message}</p>
        {revisionFeedback && (
          <div className="rounded-xl bg-[#FFF3EF] border border-[#F28C69] p-2.5 text-xs text-[#9D371B] space-y-0.5">
            <div className="font-extrabold">Комментарий наставника (нужно доработать):</div>
            <div>{revisionFeedback}</div>
          </div>
        )}
      </div>

      {/* Live Interactive + Automatic Checklist inside Mark's Card */}
      {checklistItems.length > 0 && (
        <div className="rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] p-3.5 space-y-2">
          <div className="flex items-center justify-between text-[11px] font-extrabold text-[#667D82]">
            <span>Чек-лист шага</span>
            <span className={allDone ? 'text-[#168E86]' : 'text-[#263D45]'}>
              {doneCount} из {totalCount}
            </span>
          </div>
          <div className="space-y-1.5">
            {checklistItems.map((item) => {
              const interactive = Boolean(item.manual && onToggleChecklistItem);
              if (interactive) {
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      onToggleChecklistItem?.(item.id);
                    }}
                    className={`w-full px-2.5 py-2 rounded-xl border text-left text-xs font-semibold flex items-start gap-2 cursor-pointer transition-colors ${
                      item.done
                        ? 'bg-[#EAF8F6] border-[#20B5A7]/60 text-[#168E86]'
                        : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                    }`}
                  >
                    {item.done ? (
                      <CheckSquare className="w-4 h-4 shrink-0 text-[#20B5A7] mt-0.5" />
                    ) : (
                      <Square className="w-4 h-4 shrink-0 text-[#9AAEB2] mt-0.5" />
                    )}
                    <span className="leading-snug">{item.label}</span>
                  </button>
                );
              }
              return (
                <div
                  key={item.id}
                  className={`px-2.5 py-2 rounded-xl border text-xs font-semibold flex items-start gap-2 ${
                    item.done
                      ? 'bg-[#EAF8F6] border-[#20B5A7]/50 text-[#168E86]'
                      : 'bg-white border-[#DFE9E7] text-[#667D82]'
                  }`}
                >
                  <CheckCircle2
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      item.done ? 'text-[#20B5A7]' : 'text-[#CBD5E1]'
                    }`}
                  />
                  <span className="leading-snug">{item.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Collapsible Hint */}
      {hintText && (
        <div>
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setHintOpen((v) => !v);
            }}
            className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-[#FFF9E8] hover:bg-[#FDF2CE] border border-[#F3C54A]/60 text-[#5D4408] font-semibold text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <Lightbulb className="w-4 h-4 text-[#D99B16]" />
              <span>Подсказка от Марка</span>
            </span>
            {hintOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {hintOpen && (
            <div className="mt-2 p-3 rounded-xl bg-[#FFFDF5] border border-[#F3C54A]/40 text-xs text-[#4C3A0D] leading-relaxed">
              {hintText}
            </div>
          )}
        </div>
      )}

      {fastFinisherTask && (
        <div className="rounded-2xl bg-[#F5F2FC] border border-[#9679DD]/30 p-3">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#6E52B8] mb-0.5">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Бонусное задание от Марка:</span>
          </div>
          <p className="text-xs text-[#43346D] leading-relaxed">{fastFinisherTask}</p>
        </div>
      )}
    </aside>
  );
}
