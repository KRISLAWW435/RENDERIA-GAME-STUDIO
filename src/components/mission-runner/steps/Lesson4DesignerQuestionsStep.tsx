import { Check, CheckCircle2, HeartHandshake, MessageSquareText, Sparkles } from 'lucide-react';
import {
  LESSON4_DESIGNER_CHILD_EMOTIONS,
  LESSON4_DESIGNER_DIFFICULTY_OPTIONS,
  LESSON4_DESIGNER_MINI_Q1,
  LESSON4_DESIGNER_MINI_Q2,
  LESSON4_DESIGNER_WRITTEN_FIELDS,
  LESSON4_GRAYBOX_FAVORITE_PARTS,
  LESSON4_GRAYBOX_TAKEAWAYS,
  evaluateLesson4DesignerAnswers,
  getLesson4State,
  isDesignerFieldAnswered,
  withLesson4State,
} from '../../../data/lesson4Config';
import type { Lesson4DesignerAnswers, Project } from '../../../types/project';
import { soundFx } from '../../../utils/soundFx';
import { Lesson3SequentialStage } from './Lesson3SequentialStage';

interface Lesson4DesignerQuestionsStepProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
}

export function Lesson4DesignerQuestionsStep({
  project,
  onUpdateProject,
}: Lesson4DesignerQuestionsStepProps) {
  const l4 = getLesson4State(project);
  const ans = l4.designerAnswers ?? {};
  const summary = evaluateLesson4DesignerAnswers(l4);

  const patchAnswers = (delta: Partial<Lesson4DesignerAnswers>) => {
    const now = new Date().toISOString();
    onUpdateProject((prev) =>
      withLesson4State(prev, (prevL4) => ({
        designerAnswers: {
          ...(prevL4.designerAnswers ?? {}),
          ...delta,
          savedAt: now,
        },
      })),
    );
  };

  const toggleQuickOption = (fieldKey: string, optionLabel: string) => {
    soundFx.playClick();
    const now = new Date().toISOString();
    onUpdateProject((prev) =>
      withLesson4State(prev, (prevL4) => {
        const prevAns = prevL4.designerAnswers ?? {};
        const prevQuick = prevAns.quickChoices ?? {};
        const currentList = prevQuick[fieldKey] ?? [];
        const exists = currentList.includes(optionLabel);
        const nextList = exists
          ? currentList.filter((item) => item !== optionLabel)
          : [...currentList, optionLabel];
        return {
          designerAnswers: {
            ...prevAns,
            quickChoices: {
              ...prevQuick,
              [fieldKey]: nextList,
            },
            savedAt: now,
          },
        };
      }),
    );
  };

  const renderMiniQuestion = (
    num: 1 | 2,
    def: typeof LESSON4_DESIGNER_MINI_Q1 | typeof LESSON4_DESIGNER_MINI_Q2,
    fieldKey: 'miniQ1Choice' | 'miniQ2Choice',
  ) => {
    const chosenId = ans[fieldKey];
    const chosenOpt = def.options.find((o) => o.id === chosenId);
    const isCorrect = Boolean(chosenOpt?.correct);
    const imgSrc = `${import.meta.env.BASE_URL}${def.imagePath}`;

    return (
      <section className="rounded-3xl bg-white border border-[#DFE9E7] p-4 sm:p-5 space-y-3 h-full flex flex-col">
        <div className="flex items-start gap-3.5">
          <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden border border-[#DFE9E7] bg-[#F4F8F7] shrink-0">
            <img
              src={imgSrc}
              alt={def.question}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-start justify-between gap-2">
              <span className="inline-block px-2 py-0.5 rounded-lg bg-[#EAF8F6] text-[#116E67] text-[10.5px] font-extrabold">
                Разминка {num}
              </span>
              {isCorrect && (
                <CheckCircle2 className="w-5 h-5 text-[#20B5A7] shrink-0" />
              )}
            </div>
            <h3 className="font-display font-extrabold text-sm sm:text-[15px] text-[#263D45] leading-snug">
              {def.question}
            </h3>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-auto">
          {def.options.map((opt) => {
            const selected = chosenId === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                data-testid={`lesson4-mini-q${num}-${opt.id}`}
                onClick={() => {
                  if (opt.correct) soundFx.playSuccess();
                  else soundFx.playClick();
                  patchAnswers({ [fieldKey]: opt.id });
                }}
                className={`min-h-[44px] px-3 py-2 rounded-xl border text-left text-xs font-bold cursor-pointer transition-colors ${
                  selected
                    ? opt.correct
                      ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                      : 'bg-[#FFF2EC] border-[#F28C69] text-[#9B3B1E]'
                    : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]/50'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {chosenOpt && (
          <div
            className={`text-xs font-semibold rounded-xl px-3 py-2 ${
              chosenOpt.correct
                ? 'bg-[#EAF8F6] text-[#116E67]'
                : 'bg-[#FFF9E8] text-[#6E5109]'
            }`}
          >
            {chosenOpt.hint}
          </div>
        )}
      </section>
    );
  };

  return (
    <div className="space-y-5" data-testid="lesson4-designer-questions-step">
      {/* Progress Banner */}
      <div
        className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
          summary.allComplete
            ? 'bg-[#EAF8F6] border-[#20B5A7]/50 text-[#116E67]'
            : 'bg-[#FFFDF4] border-[#F3C54A]/65 text-[#6E5109]'
        }`}
      >
        <div className="flex items-center gap-2.5">
          {summary.allComplete ? (
            <CheckCircle2 className="w-5 h-5 text-[#20B5A7] shrink-0" />
          ) : (
            <MessageSquareText className="w-5 h-5 text-[#D97706] shrink-0" />
          )}
          <span className="text-xs sm:text-sm font-extrabold">
            {summary.allComplete
              ? 'Отлично! Все итоги геймдизайнера сохранены — ты настоящий создатель игр!'
              : `Разминка: ${(summary.miniQ1Correct ? 1 : 0) + (summary.miniQ2Correct ? 1 : 0)}/2 · Итоговые вопросы: ${summary.writtenCompleted}/${summary.writtenTotal} (можно выбирать быстрые ответы!)`}
          </span>
        </div>
      </div>

      {/* 2 Quick Illustrated Warm-up Mini-Questions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        {renderMiniQuestion(1, LESSON4_DESIGNER_MINI_Q1, 'miniQ1Choice')}
        <Lesson3SequentialStage
          subtleLocked
          testId="lesson4-designer-stage-mini-q2"
          unlocked={summary.miniQ1Correct || summary.miniQ2Correct}
          completed={summary.miniQ2Correct}
          lockHint="Сначала правильно ответь на Разминку 1 — тогда откроется второй вопрос!"
        >
          {renderMiniQuestion(2, LESSON4_DESIGNER_MINI_Q2, 'miniQ2Choice')}
        </Lesson3SequentialStage>
      </div>

      {/* Optional reminder from Step 4 Experiment ("no design") */}
      {(l4.grayboxMainTakeaway || l4.grayboxFavoriteParts?.length || l4.grayboxReflectionText?.trim()) && (
        <section
          data-testid="lesson4-designer-graybox-recall"
          className="rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/35 p-4 text-xs text-[#263D45] space-y-1.5"
        >
          <div className="font-extrabold text-[#116E67]">
            Твой вывод из эксперимента «Игра без дизайна»:
          </div>
          {l4.grayboxMainTakeaway && (
            <div>
              {LESSON4_GRAYBOX_TAKEAWAYS.find((t) => t.id === l4.grayboxMainTakeaway)?.title || l4.grayboxMainTakeaway}
            </div>
          )}
          {l4.grayboxFavoriteParts && l4.grayboxFavoriteParts.length > 0 && (
            <div className="text-[#168E86] font-semibold">
              Больше всего нравится:{' '}
              {l4.grayboxFavoriteParts
                .map((id) => LESSON4_GRAYBOX_FAVORITE_PARTS.find((p) => p.id === id)?.label || id)
                .join(', ')}
            </div>
          )}
          {l4.grayboxReflectionText?.trim() && (
            <div className="text-[#355059] italic">«{l4.grayboxReflectionText.trim()}»</div>
          )}
        </section>
      )}

      {/* Visual Quick-Pick Reflection Grid (7 illustrated cards, minimal typing!) */}
      <Lesson3SequentialStage
        subtleLocked
        testId="lesson4-designer-stage-written"
        unlocked={
          (summary.miniQ1Correct && summary.miniQ2Correct) ||
          summary.writtenCompleted > 0
        }
        completed={summary.writtenCompleted === summary.writtenTotal}
        lockHint="Сначала ответь правильно на оба вопроса разминки — тогда откроются итоговые вопросы с картинками!"
      >
        <section className="rounded-3xl bg-white border border-[#DFE9E7] p-5 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Sparkles className="w-5 h-5 text-[#20B5A7] shrink-0 mt-0.5" />
              <div>
                <h3 className="font-display font-extrabold text-base sm:text-lg text-[#263D45]">
                  Подведём итоги твоего приключения!
                </h3>
                <p className="text-xs text-[#5B737B] mt-0.5">
                  Просто нажимай на подходящие варианты ответа. Писать много не нужно — поле для своих слов по желанию!
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-xl bg-[#F4FBF9] border border-[#20B5A7]/35 text-[11px] font-extrabold text-[#116E67]">
              Готово: {summary.writtenCompleted} из {summary.writtenTotal}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {LESSON4_DESIGNER_WRITTEN_FIELDS.map((field, idx) => {
              const value = ans[field.key] || '';
              const selectedPicks = ans.quickChoices?.[field.key] ?? [];
              const done = isDesignerFieldAnswered(ans, field);
              const imgSrc = `${import.meta.env.BASE_URL}${field.imagePath}`;
              const isLastOdd =
                idx === LESSON4_DESIGNER_WRITTEN_FIELDS.length - 1 &&
                LESSON4_DESIGNER_WRITTEN_FIELDS.length % 2 === 1;

              return (
                <article
                  key={field.key}
                  data-testid={`lesson4-designer-stage-${field.key}`}
                  className={`rounded-2xl border-2 p-4 flex flex-col gap-3 transition-colors ${
                    isLastOdd ? 'md:col-span-2' : ''
                  } ${
                    done
                      ? 'bg-[#F4FBF9] border-[#20B5A7]/50'
                      : 'bg-[#F8FBFA] border-[#DFE9E7]'
                  }`}
                >
                  {/* Illustration + Question */}
                  <div className="flex items-start gap-3">
                    <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden border border-white shadow-sm bg-white shrink-0">
                      <img
                        src={imgSrc}
                        alt={field.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="font-display font-extrabold text-xs sm:text-sm text-[#263D45] leading-snug">
                          {field.title}
                        </h4>
                        {done && (
                          <CheckCircle2 className="w-4 h-4 text-[#20B5A7] shrink-0 mt-0.5" />
                        )}
                      </div>
                      <p className="text-[11px] text-[#5B737B] leading-snug">
                        {field.hint}
                      </p>
                    </div>
                  </div>

                  {/* Quick Tap-to-Select Answer Pills */}
                  <div className="flex flex-wrap gap-1.5">
                    {field.quickOptions.map((optLabel) => {
                      const active = selectedPicks.includes(optLabel);
                      return (
                        <button
                          key={optLabel}
                          type="button"
                          data-testid={`lesson4-designer-pick-${field.key}`}
                          onClick={() => toggleQuickOption(field.key, optLabel)}
                          className={`min-h-[34px] px-2.5 py-1 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-all ${
                            active
                              ? 'bg-[#20B5A7] border-[#168E86] text-white shadow-sm'
                              : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]/60 hover:bg-[#EAF8F6]/50'
                          }`}
                        >
                          {active && <Check className="w-3 h-3 stroke-[3] shrink-0" />}
                          <span>{optLabel}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Optional Short Note (no long essay required!) */}
                  <div className="mt-auto pt-1">
                    <input
                      id={`designer-${field.key}`}
                      data-testid={`lesson4-designer-${field.key}`}
                      type="text"
                      value={value}
                      onChange={(e) => patchAnswers({ [field.key]: e.target.value })}
                      placeholder={field.placeholder}
                      className="w-full min-h-[38px] rounded-xl border border-[#DFE9E7] bg-white px-3 py-1.5 text-xs text-[#263D45] placeholder:text-[#8CA0A6] focus:outline-none focus:border-[#20B5A7]"
                    />
                  </div>
                </article>
              );
            })}
          </div>

          {/* Self-rated difficulty with clear words + Child mood/emotion selector */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div
              data-testid="lesson4-designer-difficulty-card"
              className="rounded-2xl bg-[#FFFDF4] border border-[#F3C54A]/65 p-4 space-y-3"
            >
              <div>
                <div className="text-xs sm:text-sm font-extrabold text-[#263D45]">
                  Каким по сложности было создание твоей игры?
                </div>
                <div className="text-[11px] text-[#6E5109] mt-0.5">
                  Выбери подходящее описание — от самого лёгкого до настоящего испытания.
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {LESSON4_DESIGNER_DIFFICULTY_OPTIONS.map((item) => {
                  const active = ans.selfDifficultyRating === item.num;
                  return (
                    <button
                      key={item.num}
                      type="button"
                      data-testid={`lesson4-designer-difficulty-${item.num}`}
                      onClick={() => {
                        soundFx.playClick();
                        patchAnswers({ selfDifficultyRating: item.num });
                      }}
                      className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#F3C54A] border-[#D99B16] text-[#263D45] shadow-sm'
                          : 'bg-white border-[#DFE9E7] text-[#4C656C] hover:border-[#F3C54A]'
                      }`}
                    >
                      <span>{item.emoji}</span>
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
              {ans.selfDifficultyRating && (
                <div className="rounded-xl bg-white/80 border border-[#F3C54A]/40 px-3 py-2 text-[11px] font-semibold text-[#6E5109]">
                  {LESSON4_DESIGNER_DIFFICULTY_OPTIONS.find(
                    (d) => d.num === ans.selfDifficultyRating,
                  )?.note || 'Спасибо за твою оценку!'}
                </div>
              )}
            </div>

            <div
              data-testid="lesson4-designer-emotion-card"
              className="rounded-2xl bg-[#F4FBF9] border border-[#20B5A7]/45 p-4 space-y-3"
            >
              <div className="flex items-start gap-2">
                <HeartHandshake className="w-4 h-4 text-[#20B5A7] shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs sm:text-sm font-extrabold text-[#263D45]">
                    Твоя эмоция после создания игры
                  </div>
                  <div className="text-[11px] text-[#4C656C] mt-0.5">
                    Поставь себе смайлик-настроение — как ты себя чувствуешь как автор игры?
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {LESSON4_DESIGNER_CHILD_EMOTIONS.map((item) => {
                  const active = ans.childEmotion === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-testid={`lesson4-designer-emotion-${item.id}`}
                      onClick={() => {
                        soundFx.playSuccess();
                        patchAnswers({ childEmotion: item.id });
                      }}
                      className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#20B5A7] border-[#168E86] text-white shadow-sm'
                          : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]/60'
                      }`}
                    >
                      <span>{item.emoji}</span>
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
              {ans.childEmotion && (
                <div className="rounded-xl bg-white/85 border border-[#20B5A7]/30 px-3 py-2 text-[11px] font-semibold text-[#116E67]">
                  {LESSON4_DESIGNER_CHILD_EMOTIONS.find((e) => e.id === ans.childEmotion)
                    ?.note || 'Отличное настроение!'}
                </div>
              )}
            </div>
          </div>
        </section>
      </Lesson3SequentialStage>
    </div>
  );
}
