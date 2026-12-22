import { useState } from 'react';
import {
  CheckCircle2,
  HelpCircle,
  Lightbulb,
  Monitor,
  Smartphone,
  Sparkles,
  Tablet,
} from 'lucide-react';
import {
  LESSON4_ADAPTATION_QUIZ_QUESTIONS,
  evaluateLesson4AdaptationQuiz,
} from '../../../data/lesson4Config';
import type { PlaytestDeviceMode } from '../../../types/project';
import { soundFx } from '../../../utils/soundFx';

interface Lesson4AdaptationWrapUpQuizProps {
  confirmedDevices: PlaytestDeviceMode[];
  answers?: Record<string, string[]>;
  quizPassed: boolean;
  onUpdateAnswers: (nextAnswers: Record<string, string[]>, passed: boolean) => void;
}

const SUMMARY_DEVICES: Array<{
  id: PlaytestDeviceMode;
  label: string;
  ratio: string;
  icon: typeof Monitor;
}> = [
  { id: 'desktop', label: 'Компьютер', ratio: '16:9', icon: Monitor },
  { id: 'tablet', label: 'Планшет', ratio: '4:3', icon: Tablet },
  { id: 'phone', label: 'Телефон', ratio: '19.5:9', icon: Smartphone },
];

export function Lesson4AdaptationWrapUpQuiz({
  confirmedDevices,
  answers = {},
  quizPassed,
  onUpdateAnswers,
}: Lesson4AdaptationWrapUpQuizProps) {
  const [showFeedback, setShowFeedback] = useState(quizPassed);
  const evaluation = evaluateLesson4AdaptationQuiz(answers);

  const handleToggleOption = (questionId: string, optionId: string) => {
    soundFx.playClick();
    const current = new Set(answers[questionId] || []);
    if (current.has(optionId)) {
      current.delete(optionId);
    } else {
      current.add(optionId);
    }
    const nextAnswers: Record<string, string[]> = {
      ...answers,
      [questionId]: Array.from(current),
    };
    const nextEval = evaluateLesson4AdaptationQuiz(nextAnswers);
    onUpdateAnswers(nextAnswers, nextEval.allPassed);
    if (nextEval.allPassed) {
      setShowFeedback(true);
    }
  };

  const handleCheckAnswers = () => {
    setShowFeedback(true);
    if (evaluation.allPassed) {
      soundFx.playSuccess();
      onUpdateAnswers(answers, true);
    } else {
      soundFx.playClick();
      onUpdateAnswers(answers, false);
    }
  };

  return (
    <div className="space-y-5" data-testid="lesson4-part2-wrapup-quiz">
      {/* Kid-friendly explanation of what they did & why it matters */}
      <section
        data-testid="lesson4-adaptation-summary"
        className="rounded-3xl bg-gradient-to-br from-[#EAF8F6] via-white to-[#FFFDF4] border-2 border-[#20B5A7]/35 p-5 sm:p-6 space-y-4"
      >
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#168E86]">
            <Sparkles className="w-4 h-4" />
            <span>Что ты только что сделал(а)</span>
          </div>
          <h2 className="font-display font-extrabold text-xl text-[#263D45]">
            Ты адаптировал(а) свою игру для настоящих устройств!
          </h2>
          <p className="text-sm text-[#4C656C] leading-relaxed">
            У разных людей разные экраны: широкий монитор, планшет и вытянутый телефон. Ты проверил(а), как игра смотрится на каждом из них, чтобы в неё было приятно играть всем.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {SUMMARY_DEVICES.map((dev) => {
            const Icon = dev.icon;
            const done = confirmedDevices.includes(dev.id);
            return (
              <div
                key={dev.id}
                className={`px-3 py-1.5 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 ${
                  done
                    ? 'bg-[#EAF8F6] border-[#20B5A7]/50 text-[#116E67]'
                    : 'bg-white border-[#DFE9E7] text-[#667D82]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>
                  {dev.label} {dev.ratio}
                </span>
                {done && <CheckCircle2 className="w-3.5 h-3.5 text-[#20B5A7]" />}
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-[#365057] leading-relaxed">
          <div className="rounded-2xl bg-white border border-[#DFE9E7] p-3.5 space-y-1">
            <div className="font-display font-extrabold text-sm text-[#263D45]">
              Фон — отдельно от героя
            </div>
            <p>
              Фон можно подгонять под размер экрана, а герой, платформы и кнопки остаются удобного размера — всегда видно, куда прыгать.
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-[#DFE9E7] p-3.5 space-y-1">
            <div className="font-display font-extrabold text-sm text-[#263D45]">
              Удобные пальцы на телефоне
            </div>
            <p>
              Сенсорные кнопки стоят в углах, не закрывают героя и не становятся меньше 44px, чтобы игрок не промахивался.
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-[#DFE9E7] p-3.5 space-y-1">
            <div className="font-display font-extrabold text-sm text-[#263D45]">
              Всё сохранится в игре
            </div>
            <p>
              Когда ты скачаешь свою игру, эти настройки перенесутся в неё по-настоящему — её можно открыть на телефоне и планшете!
            </p>
          </div>
        </div>
      </section>

      {/* Easy checkbox mini-quiz */}
      <section
        data-testid="lesson4-adaptation-quiz"
        className="rounded-3xl bg-white border border-[#DFE9E7] p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#168E86]">
              <HelpCircle className="w-4 h-4" />
              <span>Короткие вопросы</span>
            </div>
            <h3 className="font-display font-extrabold text-lg sm:text-xl text-[#263D45]">
              Проверь себя перед финальным прохождением
            </h3>
            <p className="text-xs sm:text-sm text-[#4C656C]">
              Отметь галочками правильные ответы на 3 лёгких вопроса — и откроется Часть 3!
            </p>
          </div>

          <span
            data-testid="lesson4-quiz-progress"
            className={`px-3 py-1.5 rounded-xl border text-xs font-extrabold shrink-0 ${
              evaluation.allPassed
                ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                : 'bg-[#F4F8F7] border-[#DFE9E7] text-[#4C656C]'
            }`}
          >
            Верно: {evaluation.passedCount} из {evaluation.totalCount}
          </span>
        </div>

        <div className="space-y-4">
          {LESSON4_ADAPTATION_QUIZ_QUESTIONS.map((q, qIdx) => {
            const selectedSet = new Set(answers[q.id] || []);
            const status = evaluation.byQuestion[q.id];
            const showQuestionOk = showFeedback && status.passed;
            const showQuestionHint = showFeedback && !status.passed;

            return (
              <div
                key={q.id}
                data-testid={`lesson4-quiz-q-${q.id}`}
                className={`rounded-2xl border-2 p-4 space-y-3 transition-colors ${
                  showQuestionOk
                    ? 'border-[#20B5A7]/60 bg-[#F2FBF9]'
                    : showQuestionHint
                      ? 'border-[#F3C54A] bg-[#FFFDF4]'
                      : 'border-[#DFE9E7] bg-[#F8FBFA]'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="font-display font-extrabold text-sm sm:text-base text-[#263D45]">
                      {qIdx + 1}. {q.question}
                    </div>
                    <div className="text-xs font-semibold text-[#667D82]">{q.helperText}</div>
                  </div>
                  {showQuestionOk && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#EAF8F6] border border-[#20B5A7]/50 text-[#116E67] text-[11px] font-extrabold shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#20B5A7]" />
                      <span>Правильно!</span>
                    </span>
                  )}
                </div>

                <div className="space-y-2">
                  {q.options.map((opt) => {
                    const checked = selectedSet.has(opt.id);
                    return (
                      <label
                        key={opt.id}
                        data-testid={`lesson4-quiz-opt-${q.id}-${opt.id}`}
                        className={`flex items-start gap-3 rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm font-semibold cursor-pointer transition-colors ${
                          checked
                            ? 'border-[#20B5A7] bg-[#EAF8F6] text-[#116E67]'
                            : 'border-[#DFE9E7] bg-white text-[#263D45] hover:border-[#20B5A7]/50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleOption(q.id, opt.id)}
                          className="mt-0.5 w-4 h-4 accent-[#20B5A7] shrink-0 cursor-pointer"
                        />
                        <span className="leading-snug">{opt.label}</span>
                      </label>
                    );
                  })}
                </div>

                {showQuestionHint && (
                  <div
                    data-testid={`lesson4-quiz-hint-${q.id}`}
                    className="rounded-xl bg-[#FFF6DC] border border-[#F3C54A]/70 px-3 py-2 text-xs text-[#6E5109] font-semibold flex items-start gap-2"
                  >
                    <Lightbulb className="w-4 h-4 text-[#C68A00] shrink-0 mt-0.5" />
                    <span>
                      {status.hasSelection
                        ? `Пока не совсем точно. Подсказка: ${q.hint}`
                        : `Отметь ответ выше. Подсказка: ${q.hint}`}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          {evaluation.allPassed && quizPassed ? (
            <div
              data-testid="lesson4-quiz-passed-banner"
              className="rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/50 px-4 py-2.5 text-xs sm:text-sm font-extrabold text-[#116E67] inline-flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 text-[#20B5A7] shrink-0" />
              <span>Отлично! Все ответы верные — теперь можешь перейти к Части 3.</span>
            </div>
          ) : (
            <button
              type="button"
              data-testid="lesson4-check-quiz-btn"
              onClick={handleCheckAnswers}
              className="min-h-[42px] px-5 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#19998D] text-white text-xs sm:text-sm font-extrabold cursor-pointer transition-colors"
            >
              Проверить ответы
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
