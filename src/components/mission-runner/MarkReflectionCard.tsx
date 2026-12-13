import { useEffect, useState } from 'react';
import { CheckCircle2, MessageCircle, Send, Sparkles, X } from 'lucide-react';
import type { DesignerReflectionTrigger, Project } from '../../types/project';
import {
  LESSON3_DESIGNER_PROMPTS,
  generateMarkReflectionFeedback,
  upsertDesignerReflection,
} from '../../utils/markReflections';
import { soundFx } from '../../utils/soundFx';
import { getMarkSpriteKey } from '../../utils/spriteAssets';
import { SpriteImage } from '../common/SpriteImage';

interface MarkReflectionCardProps {
  project: Project;
  trigger: DesignerReflectionTrigger;
  missionSummary?: string;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onDismiss?: () => void;
}

export function MarkReflectionCard({
  project,
  trigger,
  missionSummary,
  onUpdateProject,
  onDismiss,
}: MarkReflectionCardProps) {
  const prompt = LESSON3_DESIGNER_PROMPTS[trigger];
  const existing = project.designerReflections?.find((r) => r.trigger === trigger);

  const [selectedOptionId, setSelectedOptionId] = useState<string>(
    existing?.selectedOptionId || '',
  );
  const [answerText, setAnswerText] = useState<string>(existing?.answerText || '');
  const [editing, setEditing] = useState<boolean>(!existing);

  useEffect(() => {
    setSelectedOptionId(existing?.selectedOptionId || '');
    setAnswerText(existing?.answerText || '');
    setEditing(!existing);
  }, [trigger, existing?.id, existing?.selectedOptionId, existing?.answerText]);

  const canSubmit =
    prompt.format === 'short-text'
      ? answerText.trim().length >= 2
      : selectedOptionId.length > 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    const selectedOptionLabel = prompt.options?.find(
      (opt) => opt.id === selectedOptionId,
    )?.label;

    const feedback = generateMarkReflectionFeedback({
      trigger,
      selectedOptionId: selectedOptionId || undefined,
      selectedOptionLabel,
      answerText: answerText.trim() || undefined,
      missionSummary,
    });

    const entry = {
      id: existing?.id || `dref-${trigger}-${Date.now()}`,
      trigger,
      missionId: project.activeMissionId || 'mission-03',
      format: prompt.format,
      question: prompt.question,
      selectedOptionId: selectedOptionId || undefined,
      selectedOptionLabel,
      answerText: answerText.trim() || undefined,
      markFeedback: feedback,
      createdAt: new Date().toISOString(),
    };

    soundFx.playSuccess();
    onUpdateProject((prev) => ({
      ...prev,
      designerReflections: upsertDesignerReflection(prev.designerReflections, entry),
    }));
    setEditing(false);
  };

  return (
    <div
      data-testid={`mark-reflection-card-${trigger}`}
      className="rounded-2xl border border-[#9679DD]/45 bg-gradient-to-r from-[#F9F6FF] via-white to-[#F4FBF9] p-4 shadow-xs space-y-3"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-12 h-12 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/35 overflow-hidden shrink-0 flex items-end justify-center">
            <SpriteImage
              spriteKey={getMarkSpriteKey(existing && !editing ? 'celebrating' : 'thinking')}
              alt="Марк спрашивает про твоё решение"
              className="w-full h-full object-contain object-bottom"
            />
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#6E52B8]">
              <MessageCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{prompt.badge}</span>
            </div>
            <h4 className="font-display font-extrabold text-sm sm:text-base text-[#263D45] leading-snug">
              {prompt.question}
            </h4>
          </div>
        </div>

        {onDismiss && (
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              onDismiss();
            }}
            aria-label="Скрыть вопрос Марка"
            className="p-1.5 rounded-xl bg-white border border-[#DFE9E7] text-[#667D82] hover:text-[#263D45] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {!editing && existing ? (
        <div className="space-y-2.5">
          <div className="p-3 rounded-xl bg-white border border-[#DFE9E7] text-xs space-y-1">
            {existing.selectedOptionLabel && (
              <div className="font-bold text-[#263D45]">
                Твой выбор: <span className="text-[#6E52B8]">{existing.selectedOptionLabel}</span>
              </div>
            )}
            {existing.answerText && (
              <div className="text-[#4C656C]">«{existing.answerText}»</div>
            )}
          </div>

          <div
            data-testid={`mark-reflection-feedback-${trigger}`}
            className="p-3 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/40 flex items-start gap-2 text-xs text-[#116E67] font-bold leading-relaxed"
          >
            <Sparkles className="w-4 h-4 text-[#168E86] shrink-0 mt-0.5" />
            <span>{existing.markFeedback}</span>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="min-h-[34px] px-3 py-1 rounded-xl border border-[#DFE9E7] bg-white text-xs font-bold text-[#4C656C] hover:text-[#263D45] cursor-pointer"
            >
              Изменить ответ
            </button>
            {onDismiss && (
              <button
                type="button"
                onClick={onDismiss}
                className="min-h-[34px] px-3.5 py-1 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Понятно, идём дальше</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-2.5">
          {prompt.options && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {prompt.options.map((opt) => {
                const selected = selectedOptionId === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`reflection-option-${opt.id}`}
                    onClick={() => {
                      soundFx.playClick();
                      setSelectedOptionId(opt.id);
                    }}
                    className={`p-2.5 rounded-xl border text-left text-xs font-bold cursor-pointer transition-colors ${
                      selected
                        ? 'bg-[#F5F2FC] border-[#6E52B8] text-[#4C348F] ring-1 ring-[#6E52B8]/30'
                        : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#9679DD]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}

          {(prompt.format === 'short-text' || prompt.format === 'choice-with-why') && (
            <textarea
              rows={2}
              data-testid={`reflection-text-${trigger}`}
              value={answerText}
              onChange={(e) => setAnswerText(e.target.value)}
              placeholder={prompt.whyPlaceholder || prompt.placeholder || 'Напиши пару слов...'}
              className="w-full px-3 py-2 rounded-xl border border-[#DFE9E7] bg-white text-xs sm:text-sm text-[#263D45] focus:outline-none focus:ring-2 focus:ring-[#9679DD]"
            />
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            {onDismiss ? (
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  onDismiss();
                }}
                className="min-h-[34px] px-3 py-1 rounded-xl text-xs font-bold text-[#667D82] hover:text-[#263D45] cursor-pointer"
              >
                Пропустить пока
              </button>
            ) : (
              <span />
            )}

            <button
              type="submit"
              data-testid={`reflection-submit-${trigger}`}
              disabled={!canSubmit}
              className="min-h-[36px] px-4 py-1.5 rounded-xl bg-[#6E52B8] hover:bg-[#5B40A3] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Ответить Марку</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
