import { CheckCircle2, MessageSquareText, Sparkles } from 'lucide-react';
import {
  LESSON4_DESIGNER_MINI_Q1,
  LESSON4_DESIGNER_MINI_Q2,
  LESSON4_DESIGNER_WRITTEN_FIELDS,
  LESSON4_GRAYBOX_FAVORITE_PARTS,
  LESSON4_GRAYBOX_TAKEAWAYS,
  evaluateLesson4DesignerAnswers,
  getLesson4State,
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

  const renderMiniQuestion = (
    num: 1 | 2,
    def: typeof LESSON4_DESIGNER_MINI_Q1 | typeof LESSON4_DESIGNER_MINI_Q2,
    fieldKey: 'miniQ1Choice' | 'miniQ2Choice',
  ) => {
    const chosenId = ans[fieldKey];
    const chosenOpt = def.options.find((o) => o.id === chosenId);
    const isCorrect = Boolean(chosenOpt?.correct);

    return (
      <section className="rounded-3xl bg-white border border-[#DFE9E7] p-5 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-display font-extrabold text-sm sm:text-base text-[#263D45] leading-snug">
            Разминка {num}. {def.question}
          </h3>
          {isCorrect && (
            <CheckCircle2 className="w-5 h-5 text-[#20B5A7] shrink-0" />
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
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
                className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-left text-xs font-bold cursor-pointer transition-colors ${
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
              ? 'Здорово! Все ответы геймдизайнера сохранены!'
              : `Разминка: ${(summary.miniQ1Correct ? 1 : 0) + (summary.miniQ2Correct ? 1 : 0)}/2 · Письменные ответы: ${summary.writtenCompleted}/${summary.writtenTotal}`}
          </span>
        </div>
      </div>

      {/* 2 Quick Warm-up Mini-Questions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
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

      {/* Written Reflection Cards */}
      <Lesson3SequentialStage
        subtleLocked
        testId="lesson4-designer-stage-written"
        unlocked={
          (summary.miniQ1Correct && summary.miniQ2Correct) ||
          summary.writtenCompleted > 0
        }
        completed={summary.writtenCompleted === summary.writtenTotal}
        lockHint="Сначала ответь правильно на оба вопроса разминки — тогда откроются письменные вопросы!"
      >
      <section className="rounded-3xl bg-white border border-[#DFE9E7] p-5 space-y-5">
        <div className="flex items-start gap-2.5">
          <Sparkles className="w-5 h-5 text-[#20B5A7] shrink-0 mt-0.5" />
          <div>
            <h3 className="font-display font-extrabold text-base text-[#263D45]">
              Расскажи своими словами о своей игре
            </h3>
            <p className="text-xs text-[#5B737B] mt-0.5">
              Все ответы сохраняются автоматически и попадут в твой итоговый отчёт ученика.
            </p>
          </div>
        </div>

        <div className="space-y-4">
          {LESSON4_DESIGNER_WRITTEN_FIELDS.map((field, idx) => {
            const value = ans[field.key] || '';
            const trimmedLen = value.trim().length;
            const done = trimmedLen >= field.minChars;
            const prevField = idx > 0 ? LESSON4_DESIGNER_WRITTEN_FIELDS[idx - 1] : null;
            const prevDone = prevField
              ? (ans[prevField.key] || '').trim().length >= prevField.minChars
              : true;
            const fieldUnlocked =
              idx === 0 ||
              prevDone ||
              trimmedLen > 0;
            return (
              <Lesson3SequentialStage
                key={field.key}
                subtleLocked
                testId={`lesson4-designer-stage-${field.key}`}
                unlocked={fieldUnlocked}
                completed={done}
                lockHint={`Сначала напиши ответ на вопрос ${idx} выше — тогда откроется этот вопрос!`}
              >
              <div
                className={`rounded-2xl border p-4 space-y-2 transition-colors ${
                  done ? 'bg-[#F6FCFB] border-[#20B5A7]/45' : 'bg-[#F8FBFA] border-[#DFE9E7]'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <label
                    htmlFor={`designer-${field.key}`}
                    className="text-xs sm:text-sm font-extrabold text-[#263D45]"
                  >
                    {field.title}
                  </label>
                  <span
                    className={`text-[11px] font-bold ${
                      done ? 'text-[#116E67]' : 'text-[#667D82]'
                    }`}
                  >
                    {done ? 'Готово ✓' : `ещё ~${Math.max(1, field.minChars - trimmedLen)} симв.`}
                  </span>
                </div>
                <textarea
                  id={`designer-${field.key}`}
                  data-testid={`lesson4-designer-${field.key}`}
                  value={value}
                  onChange={(e) => patchAnswers({ [field.key]: e.target.value })}
                  placeholder={field.placeholder}
                  rows={2}
                  className="w-full rounded-xl border border-[#DFE9E7] bg-white px-3 py-2 text-xs sm:text-sm text-[#263D45] focus:outline-none focus:border-[#20B5A7]"
                />
                <div className="text-[11px] text-[#667D82]">{field.hint}</div>
              </div>
              </Lesson3SequentialStage>
            );
          })}
        </div>

        {/* Self-rated difficulty 1-5 */}
        <Lesson3SequentialStage
          subtleLocked
          testId="lesson4-designer-stage-rating"
          unlocked={summary.writtenCompleted === summary.writtenTotal || summary.difficultyRated}
          completed={summary.difficultyRated}
          lockHint="Ответь на все 5 вопросов выше — тогда откроется итоговая оценка сложности!"
        >
        <div className="rounded-2xl bg-[#FFFDF4] border border-[#F3C54A]/55 p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs sm:text-sm font-extrabold text-[#263D45]">
              Насколько сложно было создавать свою игру?
            </div>
            <div className="text-[11px] text-[#6E5109]">
              1 — совсем легко · 5 — настоящее испытание!
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {[1, 2, 3, 4, 5].map((num) => {
              const active = ans.selfDifficultyRating === num;
              return (
                <button
                  key={num}
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    patchAnswers({ selfDifficultyRating: num });
                  }}
                  className={`w-10 h-10 rounded-xl border text-sm font-extrabold cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#F3C54A] border-[#D99B16] text-[#263D45]'
                      : 'bg-white border-[#DFE9E7] text-[#4C656C] hover:border-[#F3C54A]'
                  }`}
                >
                  {num}
                </button>
              );
            })}
          </div>
        </div>
        </Lesson3SequentialStage>
      </section>
      </Lesson3SequentialStage>
    </div>
  );
}
