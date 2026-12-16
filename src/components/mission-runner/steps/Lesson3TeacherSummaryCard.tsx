import { useState } from 'react';
import { ChevronDown, ChevronUp, ClipboardList, GraduationCap } from 'lucide-react';
import {
  LESSON3_FEEDBACK_DIFFICULTIES,
  LESSON3_FEEDBACK_MOODS,
  buildLesson3TeacherSummary,
} from '../../../data/lesson3Pedagogy';
import type { Project } from '../../../types/project';
import { soundFx } from '../../../utils/soundFx';

interface Lesson3TeacherSummaryCardProps {
  project: Project;
}

export function Lesson3TeacherSummaryCard({ project }: Lesson3TeacherSummaryCardProps) {
  const [open, setOpen] = useState(false);
  const summary = buildLesson3TeacherSummary(project);
  const l3 = project.missions?.['mission-03']?.lesson3;
  const level2Refl = l3?.level2Reflection;
  const finalFeedback = l3?.finalLessonFeedback;

  const getMoodLabel = (mood?: 'great' | 'ok' | 'tired') =>
    (mood && LESSON3_FEEDBACK_MOODS.find((m) => m.id === mood)?.label) || '—';
  const getDiffLabel = (diff?: 'easy' | 'normal' | 'hard') =>
    (diff && LESSON3_FEEDBACK_DIFFICULTIES.find((d) => d.id === diff)?.label) || '—';

  return (
    <section
      data-testid="lesson3-teacher-summary"
      className="rounded-2xl border border-[#CBD8D7] bg-white p-4 sm:p-5 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#F5F2FC] text-[#6E52B8] flex items-center justify-center shrink-0">
            <GraduationCap className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h4 className="font-display font-extrabold text-sm sm:text-base text-[#263D45]">
              Сводка ответов и трудностей ученика (для учителя)
            </h4>
            <p className="text-xs text-[#52616B]">
              Точные знания: {summary.totalSolved}/{summary.totalQuestions} · с 1-й попытки: {summary.totalFirstTry} · оценок по шагам: {summary.feedbackCount}/9
            </p>
          </div>
        </div>

        <button
          type="button"
          data-testid="toggle-teacher-summary-btn"
          onClick={() => {
            soundFx.playClick();
            setOpen((v) => !v);
          }}
          className="min-h-[40px] px-4 py-2 rounded-xl border border-[#CBD8D7] bg-[#F8FBFA] hover:border-[#6E52B8] text-xs font-extrabold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <ClipboardList className="w-4 h-4 text-[#6E52B8]" aria-hidden="true" />
          <span>{open ? 'Свернуть сводку' : 'Открыть сводку'}</span>
          {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      </div>

      {open && (
        <div className="pt-3 border-t border-[#EDF3F2] space-y-4">
          {/* Knowledge Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] p-3">
              <div className="text-[11px] font-bold text-[#52616B]">Шаг 1 · Повторение терминов</div>
              <div className="text-base font-extrabold text-[#263D45] mt-0.5 tabular-nums">
                {summary.recallSolved}/{summary.recallTotal} решено
              </div>
              <div className="text-[11px] text-[#116E67] font-bold">
                С 1-й попытки: {summary.recallFirstTry}
              </div>
            </div>
            <div className="rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] p-3">
              <div className="text-[11px] font-bold text-[#52616B]">Шаги 2–8 · Разминки между задачами</div>
              <div className="text-base font-extrabold text-[#263D45] mt-0.5 tabular-nums">
                {summary.warmupSolved}/{summary.warmupTotal} решено
              </div>
              <div className="text-[11px] text-[#116E67] font-bold">
                С 1-й попытки: {summary.warmupFirstTry}
              </div>
            </div>
            <div className="rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] p-3">
              <div className="text-[11px] font-bold text-[#52616B]">Шаг 9 · Финальный блиц</div>
              <div className="text-base font-extrabold text-[#263D45] mt-0.5 tabular-nums">
                {summary.blitzSolved}/{summary.blitzTotal} решено
              </div>
              <div className="text-[11px] text-[#116E67] font-bold">
                С 1-й попытки: {summary.blitzFirstTry}
              </div>
            </div>
          </div>

          {/* Trouble Topics */}
          {summary.troubleTopics.length > 0 && (
            <div className="rounded-xl border border-[#F3C54A]/80 bg-[#FFF8EB] p-3 space-y-1">
              <div className="text-xs font-extrabold text-[#6E5109]">
                Вопросы, где потребовалась подсказка Марка (стоит повторить устно):
              </div>
              <ul className="list-disc pl-5 text-xs text-[#4C3A0D] space-y-0.5">
                {summary.troubleTopics.map((topic) => (
                  <li key={topic}>{topic}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Step Feedback Matrix */}
          {summary.stepFeedbackRows.length > 0 ? (
            <div className="space-y-1.5">
              <div className="text-xs font-extrabold text-[#263D45]">
                Самооценка ученика по шагам:
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {summary.stepFeedbackRows.map((row) => (
                  <div
                    key={row.stepId}
                    className={`rounded-xl border p-2.5 text-xs space-y-0.5 ${
                      row.record.difficulty === 'hard'
                        ? 'bg-[#FFF8EB] border-[#F3C54A]'
                        : 'bg-[#F8FBFA] border-[#DFE9E7]'
                    }`}
                  >
                    <div className="font-extrabold text-[#263D45] truncate">{row.stepTitle}</div>
                    <div className="text-[#4C656C]">
                      {getDiffLabel(row.record.difficulty)} · {getMoodLabel(row.record.mood)}
                    </div>
                    {row.record.topicTag && (
                      <div className="font-bold text-[#8A5B06]">Трудность: {row.record.topicTag}</div>
                    )}
                    {row.record.note?.trim() && (
                      <div className="text-[#263D45] italic pt-0.5">«{row.record.note.trim()}»</div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-xs text-[#667D82]">
              Ученик ещё не отметил настроение и сложность на карточках шагов.
            </p>
          )}

          {/* Reflections */}
          {(level2Refl && !level2Refl.skipped) || finalFeedback ? (
            <div className="rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] p-3 space-y-1.5 text-xs text-[#263D45]">
              <div className="font-extrabold text-[#4B3687]">Текстовые ответы ученика:</div>
              {level2Refl?.diffFromLevel1 && (
                <div>
                  <strong>Отличие Уровня 2 от Уровня 1:</strong> {level2Refl.diffFromLevel1}
                </div>
              )}
              {level2Refl?.nextImprovement && (
                <div>
                  <strong>Что ещё хочется улучшить:</strong> {level2Refl.nextImprovement}
                </div>
              )}
              {finalFeedback && (
                <div>
                  <strong>Оценка Урока 3:</strong> {finalFeedback.rating}/5
                  {finalFeedback.likedMost ? ` · Понравилось: ${finalFeedback.likedMost}` : ''}
                  {finalFeedback.hardestPart ? ` · Сложно: ${finalFeedback.hardestPart}` : ''}
                </div>
              )}
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
