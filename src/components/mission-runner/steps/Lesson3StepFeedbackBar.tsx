import { CheckCircle2, Lock, MessageSquareHeart } from 'lucide-react';
import {
  LESSON3_FEEDBACK_DIFFICULTIES,
  LESSON3_FEEDBACK_ISSUE_TAGS,
  LESSON3_FEEDBACK_MOODS,
  isLesson3StepFeedbackComplete,
} from '../../../data/lesson3Pedagogy';
import type { Lesson3StepFeedbackRecord, Project } from '../../../types/project';
import { soundFx } from '../../../utils/soundFx';

interface Lesson3StepFeedbackBarProps {
  project: Project;
  stepId: string;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  locked?: boolean;
  lockHint?: string;
}

export function Lesson3StepFeedbackBar({
  project,
  stepId,
  onUpdateProject,
  locked = false,
  lockHint = 'Сначала заверши задания этого шага выше — затем отметь, как он прошёл!',
}: Lesson3StepFeedbackBarProps) {
  const existing = project.missions?.['mission-03']?.lesson3?.stepFeedback?.[stepId];
  const isComplete = isLesson3StepFeedbackComplete(project, stepId);

  const updateFeedback = (patch: Partial<Lesson3StepFeedbackRecord>) => {
    if (locked) return;
    onUpdateProject((prev) => {
      const prevM3 = prev.missions['mission-03'] ?? {
        missionId: 'mission-03',
        status: 'in_progress' as const,
        steps: {},
      };
      const prevMap = prevM3.lesson3?.stepFeedback || {};
      const current: Lesson3StepFeedbackRecord = prevMap[stepId] ?? {
        updatedAt: new Date().toISOString(),
      };
      const next: Lesson3StepFeedbackRecord = {
        ...current,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      return {
        ...prev,
        missions: {
          ...prev.missions,
          'mission-03': {
            ...prevM3,
            lesson3: {
              ...(prevM3.lesson3 || {}),
              stepFeedback: {
                ...prevMap,
                [stepId]: next,
              },
            },
          },
        },
      };
    });
  };

  return (
    <section
      data-testid={`lesson3-step-feedback-${stepId}`}
      aria-label="Как прошёл этот шаг?"
      aria-disabled={locked}
      className={`rounded-2xl border-2 p-4 sm:p-5 space-y-3.5 transition-opacity ${
        locked
          ? 'border-[#CBD8D7] bg-[#F4F8F7] opacity-45 pointer-events-none select-none'
          : isComplete
            ? 'border-[#20B5A7]/50 bg-[#F4FBF9]'
            : 'border-[#9679DD]/45 bg-[#F8F5FE]'
      }`}
    >
      {locked && (
        <div className="flex items-center gap-2 text-xs font-extrabold text-[#4C656C]">
          <Lock className="w-4 h-4 text-[#6E52B8] shrink-0" aria-hidden="true" />
          <span>{lockHint}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm sm:text-base font-extrabold text-[#263D45]">
          <MessageSquareHeart className="w-4 h-4 text-[#6E52B8] shrink-0" aria-hidden="true" />
          <span>Как прошёл этот шаг?</span>
        </div>
        {isComplete ? (
          <span
            data-testid={`step-feedback-done-${stepId}`}
            className="inline-flex items-center gap-1 text-xs font-extrabold text-[#116E67]"
          >
            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Выбрано ✓</span>
          </span>
        ) : (
          <span className="text-xs font-bold text-[#6E52B8]">
            Выбери настроение и сложность, чтобы перейти дальше
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {/* Mood */}
        <div className="space-y-1.5">
          <div className="text-xs font-bold text-[#4C656C]">Настроение сейчас:</div>
          <div className="flex flex-wrap gap-2">
            {LESSON3_FEEDBACK_MOODS.map((m) => {
              const active = existing?.mood === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  disabled={locked}
                  data-testid={`step-mood-${stepId}-${m.id}`}
                  onClick={() => {
                    soundFx.playClick();
                    updateFeedback({ mood: m.id });
                  }}
                  className={`min-h-[40px] px-3.5 py-1.5 rounded-xl border-2 text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                      : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                  }`}
                >
                  <span aria-hidden="true">{m.emoji}</span>
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Difficulty */}
        <div className="space-y-1.5">
          <div className="text-xs font-bold text-[#4C656C]">Насколько было понятно и легко:</div>
          <div className="flex flex-wrap gap-2">
            {LESSON3_FEEDBACK_DIFFICULTIES.map((d) => {
              const active = existing?.difficulty === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  disabled={locked}
                  data-testid={`step-difficulty-${stepId}-${d.id}`}
                  onClick={() => {
                    soundFx.playClick();
                    updateFeedback({ difficulty: d.id });
                  }}
                  className={`min-h-[40px] px-3.5 py-1.5 rounded-xl border-2 text-xs sm:text-sm font-extrabold cursor-pointer transition-colors ${
                    active
                      ? d.id === 'hard'
                        ? 'bg-[#FFF8EB] border-[#F3C54A] text-[#6E5109]'
                        : 'bg-[#F5F2FC] border-[#6E52B8] text-[#4B3687]'
                      : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#9679DD]'
                  }`}
                >
                  {d.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Optional issue tag when child marks hard or already tagged */}
      {(existing?.difficulty === 'hard' || existing?.topicTag) && (
        <div className="space-y-2 pt-2 border-t border-[#E6EFEF]">
          <div className="text-xs font-bold text-[#6E5109]">
            Что вызвало сложность? (по желанию):
          </div>
          <div className="flex flex-wrap gap-1.5">
            {LESSON3_FEEDBACK_ISSUE_TAGS.map((tag) => {
              const active = existing?.topicTag === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  disabled={locked}
                  onClick={() => {
                    soundFx.playClick();
                    updateFeedback({ topicTag: active ? undefined : tag });
                  }}
                  className={`min-h-[34px] px-3 py-1 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#FFF8EB] border-[#D98B14] text-[#6E5109]'
                      : 'bg-white border-[#DFE9E7] text-[#4C656C] hover:border-[#D98B14]'
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Optional text comment */}
      <div className="space-y-1.5 pt-1 border-t border-[#E6EFEF]">
        <label
          htmlFor={`step-note-input-${stepId}`}
          className="block text-xs font-bold text-[#4C656C]"
        >
          Можешь дописать пару слов о шаге (по желанию):
        </label>
        <input
          id={`step-note-input-${stepId}`}
          type="text"
          disabled={locked}
          data-testid={`step-note-${stepId}`}
          value={existing?.note || ''}
          onChange={(e) => updateFeedback({ note: e.target.value })}
          placeholder="Например: получилось с первого раза, или немного запутался с фоном..."
          className="w-full min-h-[40px] px-3.5 py-2 rounded-xl border border-[#CBD8D7] bg-white text-xs sm:text-sm text-[#263D45] focus:outline-none focus:border-[#6E52B8]"
        />
      </div>
    </section>
  );
}

