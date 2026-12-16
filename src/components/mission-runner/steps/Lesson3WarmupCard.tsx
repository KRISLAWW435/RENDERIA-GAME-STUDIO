import { useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, HelpCircle, Sparkles } from 'lucide-react';
import { LESSON3_STEP_WARMUPS, recordQuizAttempt } from '../../../data/lesson3Pedagogy';
import type { Project } from '../../../types/project';
import { soundFx } from '../../../utils/soundFx';
import { getMarkSpriteKey } from '../../../utils/spriteAssets';
import { SpriteImage } from '../../common/SpriteImage';

interface Lesson3WarmupCardProps {
  project: Project;
  stepId: string;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
}

export function Lesson3WarmupCard({
  project,
  stepId,
  onUpdateProject,
}: Lesson3WarmupCardProps) {
  const question = LESSON3_STEP_WARMUPS[stepId];
  const saved = project.missions?.['mission-03']?.lesson3?.warmupAnswers?.[stepId];
  const [collapsed, setCollapsed] = useState<boolean>(Boolean(saved?.solved));

  if (!question) return null;

  const isSolved = Boolean(saved?.solved);
  const selectedId = saved?.selectedId;

  const handleSelect = (optionId: 'a' | 'b' | 'c') => {
    const isCorrect = optionId === question.correctId;
    if (isCorrect) {
      soundFx.playSuccess();
    } else {
      soundFx.playError();
    }

    onUpdateProject((prev) => {
      const prevM3 = prev.missions['mission-03'] ?? {
        missionId: 'mission-03',
        status: 'in_progress' as const,
        steps: {},
      };
      const prevWarmups = prevM3.lesson3?.warmupAnswers || {};
      const nextRecord = recordQuizAttempt(prevWarmups[stepId], optionId, question.correctId);
      return {
        ...prev,
        missions: {
          ...prev.missions,
          'mission-03': {
            ...prevM3,
            lesson3: {
              ...(prevM3.lesson3 || {}),
              warmupAnswers: {
                ...prevWarmups,
                [stepId]: nextRecord,
              },
            },
          },
        },
      };
    });
  };

  return (
    <section
      data-testid={`lesson3-warmup-card-${stepId}`}
      aria-label="Разминка геймдизайнера от Марка"
      className={`rounded-2xl border-2 p-4 transition-colors ${
        isSolved
          ? 'border-[#20B5A7]/45 bg-[#F4FBF9]'
          : 'border-[#9679DD]/45 bg-[#F8F5FE]'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-12 h-12 rounded-xl bg-white border border-[#DFE9E7] overflow-hidden shrink-0 flex items-end justify-center">
            <SpriteImage
              spriteKey={getMarkSpriteKey(isSolved ? 'celebrating' : 'thinking')}
              alt="Марк"
              className="w-full h-full object-contain object-bottom"
            />
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold text-[#6E52B8]">
              <span className="inline-flex items-center gap-1">
                <HelpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Разминка от Марка · {question.lessonRef}</span>
              </span>
              <span aria-hidden="true" className="text-[#9AB0B5]">·</span>
              <span className="text-[#147D76]">{question.topicLabel}</span>
            </div>
            <h3 className="font-display font-extrabold text-sm sm:text-base text-[#263D45] leading-snug">
              {question.question}
            </h3>
          </div>
        </div>

        {isSolved && (
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setCollapsed((c) => !c);
            }}
            className="min-h-[34px] px-2.5 py-1 rounded-xl border border-[#20B5A7]/40 bg-white text-xs font-extrabold text-[#116E67] inline-flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{collapsed ? 'Показать' : 'Свернуть'}</span>
            {collapsed ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronUp className="w-3.5 h-3.5" />
            )}
          </button>
        )}
      </div>

      {!collapsed && (
        <div className="mt-3.5 space-y-2.5">
          <div className="grid grid-cols-1 gap-2">
            {question.options.map((opt) => {
              const isSelected = selectedId === opt.id;
              const isCorrectOption = opt.id === question.correctId;
              const showRight = isSelected && isCorrectOption;
              const showWrong = isSelected && !isCorrectOption;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`warmup-${stepId}-opt-${opt.id}`}
                  onClick={() => handleSelect(opt.id)}
                  className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border-2 text-left text-xs sm:text-sm font-bold flex items-center gap-2.5 cursor-pointer transition-colors ${
                    showRight
                      ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                      : showWrong
                        ? 'bg-[#FFF8EB] border-[#F3C54A] text-[#6E5109]'
                        : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#9679DD]'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-lg border text-xs font-extrabold flex items-center justify-center shrink-0 uppercase ${
                      showRight
                        ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                        : showWrong
                          ? 'bg-[#F3C54A] border-[#F3C54A] text-[#263746]'
                          : 'bg-[#F8FBFA] border-[#CBD8D7] text-[#263D45]'
                    }`}
                  >
                    {opt.id}
                  </span>
                  <span className="leading-snug">{opt.label}</span>
                </button>
              );
            })}
          </div>

          {selectedId && (
            <div
              data-testid={`warmup-feedback-${stepId}`}
              className={`rounded-xl border p-3 text-xs sm:text-sm font-semibold leading-relaxed flex items-start gap-2 ${
                selectedId === question.correctId
                  ? 'bg-[#EAF8F6] border-[#20B5A7]/50 text-[#116E67]'
                  : 'bg-[#FFF8EB] border-[#F3C54A] text-[#6E5109]'
              }`}
            >
              <Sparkles className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                {selectedId === question.correctId
                  ? question.markSuccessText
                  : question.markHintText}
              </span>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
