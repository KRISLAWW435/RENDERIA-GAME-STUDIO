import { useState } from 'react';
import { CheckCircle2, Eye, Sparkles, XCircle } from 'lucide-react';
import type { Project } from '../../../types/project';
import { soundFx } from '../../../utils/soundFx';
import { GENERATED_IMAGES } from '../../../utils/spriteAssets';
import { SpriteImage } from '../../common/SpriteImage';

interface QuizQuestion {
  id: string;
  prompt: string;
  options: Array<{ id: string; label: string; isCorrect: boolean }>;
  feedbackCorrect: string;
  feedbackWrong: string;
}

interface DesignDetectiveStepProps {
  questions: QuizQuestion[];
  stepId: string;
  project: Project;
  showScreenComparison?: boolean;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
}

export function DesignDetectiveStep({
  questions,
  stepId,
  project,
  showScreenComparison = true,
  onUpdateProject,
}: DesignDetectiveStepProps) {
  const [highlightZones, setHighlightZones] = useState(false);
  const stepState = project.missions[project.activeMissionId]?.steps?.[stepId];
  const answers = (stepState?.interactionData?.quizAnswers as Record<string, string>) ?? {};

  const firstCorrect =
    questions[0] &&
    questions[0].options.find((o) => o.id === answers[questions[0].id])?.isCorrect;
  const showCallouts = highlightZones || Boolean(firstCorrect);

  const handleAnswer = (q: QuizQuestion, optionId: string, isCorrect: boolean) => {
    if (isCorrect) {
      soundFx.playSuccess();
      setHighlightZones(true);
    } else {
      soundFx.playError();
    }

    onUpdateProject((prev) => {
      const mId = prev.activeMissionId;
      const prevMission = prev.missions[mId] ?? {
        missionId: mId,
        status: 'in_progress',
        steps: {},
      };
      const prevStep = prevMission.steps[stepId] ?? {
        stepId,
        status: 'in_progress',
        completedChecklist: [],
        updatedAt: new Date().toISOString(),
      };
      const nextAnswers = {
        ...((prevStep.interactionData?.quizAnswers as Record<string, string>) ?? {}),
        [q.id]: optionId,
      };
      const allCorrect = questions.every((item) => {
        const picked = nextAnswers[item.id];
        return item.options.find((o) => o.id === picked)?.isCorrect;
      });

      return {
        ...prev,
        missions: {
          ...prev.missions,
          [mId]: {
            ...prevMission,
            steps: {
              ...prevMission.steps,
              [stepId]: {
                ...prevStep,
                status: allCorrect ? 'self_checked' : 'in_progress',
                interactionData: {
                  ...prevStep.interactionData,
                  quizAnswers: nextAnswers,
                },
                updatedAt: new Date().toISOString(),
              },
            },
          },
        },
      };
    });
  };

  return (
    <div className="space-y-5">
      {/* Side-by-side Splash Screen A vs B Comparison */}
      {showScreenComparison && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#667D82]">
              Сравни два варианта стартового экрана:
            </span>
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setHighlightZones((v) => !v);
              }}
              className="min-h-[34px] px-3 py-1 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] text-xs font-bold text-[#168E86] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{showCallouts ? 'Скрыть подсказку зон' : 'Подсветить 3 зоны'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Screen A: Cluttered / unreadable */}
            <div className="rounded-2xl border border-[#DFE9E7] bg-white p-3 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-[#263D45]">Экран A</span>
                <span className="text-[#C64528]">Шумно и непонятно</span>
              </div>
              <div className="relative aspect-video rounded-xl overflow-hidden border border-[#DFE9E7]">
                <img
                  src={GENERATED_IMAGES.caveBackground}
                  alt="Пример перегруженного экрана"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover brightness-110 contrast-125"
                />
                <SpriteImage
                  spriteKey="backup-hero"
                  alt="Герой перекрывает заголовок"
                  className="absolute left-1/2 -translate-x-1/2 top-2 h-36 w-auto opacity-85"
                />
                <div className="absolute inset-x-3 top-6 text-center text-white/80 font-display font-extrabold text-xs drop-shadow">
                  СУПЕР ПРИКЛЮЧЕНИЕ В ПЕЩЕРЕ 2026 НОВАЯ ИГРА ЧАСТЬ 1
                </div>
                <div className="absolute right-2 bottom-2 px-2 py-0.5 bg-[#667D82] text-white/90 text-[10px] rounded">
                  Начать
                </div>
                <div className="absolute left-2 bottom-2 bg-yellow-300/90 text-[9px] text-black px-1.5 py-0.5 rounded font-bold">
                  Правила · Настройки · Звук · Справка · Магазин
                </div>
              </div>
            </div>

            {/* Screen B: Clean Splash Art with Title + Hero + Start Button */}
            <div className="rounded-2xl border-2 border-[#20B5A7] bg-white p-3 space-y-2 shadow-sm">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-[#263D45]">Экран B</span>
                <span className="text-[#168E86]">Чёткая композиция</span>
              </div>
              <div className="relative aspect-video rounded-xl overflow-hidden border border-[#DFE9E7]">
                <img
                  src={GENERATED_IMAGES.gameSplashScene}
                  alt="Пример чистого стартового экрана с героем и роботом"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-black/15 via-black/30 to-[#142930]/75" />

                {/* Hero zone highlight */}
                {showCallouts && (
                  <div className="absolute left-2 bottom-2 top-3 w-[44%] rounded-xl border-2 border-dashed border-[#7AE4D9] pointer-events-none flex items-start p-1.5">
                    <span className="bg-[#20B5A7] text-white text-[10px] font-extrabold px-2 py-0.5 rounded-md shadow">
                      1. Герой
                    </span>
                  </div>
                )}

                {/* Title & Start button on clean right side */}
                <div className="relative z-10 h-full flex flex-col items-end justify-center pr-5 text-right gap-3">
                  <div
                    className={`font-display font-extrabold text-xl text-white drop-shadow max-w-[52%] leading-tight px-2 py-1 rounded-xl transition-all ${
                      showCallouts ? 'ring-2 ring-[#F3C54A] bg-black/25' : ''
                    }`}
                  >
                    {showCallouts && (
                      <span className="block text-[9px] font-extrabold uppercase text-[#F3C54A] tracking-wider mb-0.5">
                        2. Заголовок
                      </span>
                    )}
                    Тайна пещеры
                  </div>
                  <div
                    className={`px-5 py-2 rounded-full bg-[#F3C54A] text-[#263D45] font-display font-extrabold text-xs shadow-lg transition-all ${
                      showCallouts ? 'ring-2 ring-white scale-105' : ''
                    }`}
                  >
                    {showCallouts ? '3. Кнопка: Играть ▶' : 'Начать игру ▶'}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {showCallouts && (
            <div className="rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/40 px-4 py-2.5 text-xs font-semibold text-[#168E86] flex items-center gap-2">
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>
                Главное правило: на старте игрок должен за 2 секунды увидеть <strong>Героя</strong>, <strong>Название</strong> и яркую <strong>Кнопку старта</strong>!
              </span>
            </div>
          )}
        </div>
      )}

      {/* Diagnostic Questions */}
      <div className="space-y-3.5">
        {questions.map((q) => {
          const pickedId = answers[q.id];
          const pickedOpt = q.options.find((o) => o.id === pickedId);

          return (
            <div
              key={q.id}
              className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-4 space-y-3"
            >
              <div className="font-bold text-sm text-[#263D45]">{q.prompt}</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {q.options.map((opt) => {
                  const selected = pickedId === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleAnswer(q, opt.id, opt.isCorrect)}
                      className={`min-h-[44px] px-4 py-2.5 rounded-xl border text-left text-xs font-semibold cursor-pointer transition-colors ${
                        selected
                          ? opt.isCorrect
                            ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#168E86]'
                            : 'bg-[#FFF3EF] border-[#F28C69] text-[#B54325]'
                          : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              {pickedOpt && (
                <div
                  className={`text-xs font-medium flex items-start gap-1.5 ${
                    pickedOpt.isCorrect ? 'text-[#168E86]' : 'text-[#B54325]'
                  }`}
                >
                  {pickedOpt.isCorrect ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span>
                    {pickedOpt.isCorrect ? q.feedbackCorrect : q.feedbackWrong}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
