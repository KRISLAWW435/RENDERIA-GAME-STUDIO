import { CheckCircle2, Sparkles, XCircle } from 'lucide-react';
import { LESSON3_PNG_CHECK_QUESTION, recordQuizAttempt } from '../../../data/lesson3Pedagogy';
import type { Project } from '../../../types/project';
import { soundFx } from '../../../utils/soundFx';
import { SpriteImage } from '../../common/SpriteImage';

interface PngTransparencyMiniLessonProps {
  project?: Project;
  onUpdateProject?: (updater: (prev: Project) => Project) => void;
}

export function PngTransparencyMiniLesson({
  project,
  onUpdateProject,
}: PngTransparencyMiniLessonProps = {}) {
  const saved = project?.missions?.['mission-03']?.lesson3?.pngMiniQuiz;
  const selectedId = saved?.selectedId;
  const isSolved = Boolean(saved?.solved);

  const handleAnswer = (optId: 'a' | 'b' | 'c') => {
    if (!onUpdateProject) return;
    if (optId === LESSON3_PNG_CHECK_QUESTION.correctId) {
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
      return {
        ...prev,
        missions: {
          ...prev.missions,
          'mission-03': {
            ...prevM3,
            lesson3: {
              ...(prevM3.lesson3 || {}),
              pngMiniQuiz: recordQuizAttempt(
                prevM3.lesson3?.pngMiniQuiz,
                optId,
                LESSON3_PNG_CHECK_QUESTION.correctId,
              ),
            },
          },
        },
      };
    });
  };

  return (
    <section
      data-testid="png-transparency-mini-lesson"
      className="rounded-2xl border border-[#CBD8D7] bg-white p-4 sm:p-5 space-y-4"
    >
      <div className="space-y-1">
        <h4 className="font-display font-extrabold text-base text-[#263D45]">
          Запомни: что такое формат PNG и зачем он нужен игре?
        </h4>
        <p className="text-xs sm:text-sm text-[#4C656C] leading-relaxed">
          Картинки бывают разных форматов (например, JPG или WebP), но в играх мы удаляем фон и
          сохраняем спрайт в формате <strong>PNG</strong> — именно он умеет сохранять{' '}
          <strong>прозрачный фон</strong> (в PhotoRoom это серо-белая клеточка вокруг героя).
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* JPG bad example */}
        <div className="rounded-xl border-2 border-[#E57352]/50 bg-[#FFF6F3] p-3 flex items-center gap-3">
          <div className="relative w-24 h-20 rounded-lg overflow-hidden border border-[#DFE9E7] bg-gradient-to-b from-[#72B6DF] to-[#4A91BD] flex items-center justify-center shrink-0">
            <div className="w-14 h-14 bg-white shadow-xs flex items-center justify-center rounded-[2px]">
              <SpriteImage
                spriteKey="backup-hero"
                alt="JPG с белым квадратом"
                className="w-11 h-11 object-contain"
              />
            </div>
          </div>
          <div className="min-w-0 space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-[#A8381B]">
              <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>JPG (плохо для спрайта)</span>
            </div>
            <p className="text-xs text-[#4C656C] leading-snug">
              Закрывает небо и уровень белым квадратом вокруг героя.
            </p>
          </div>
        </div>

        {/* PNG good example */}
        <div className="rounded-xl border-2 border-[#20B5A7]/60 bg-[#F4FBF9] p-3 flex items-center gap-3">
          <div
            className="relative w-24 h-20 rounded-lg overflow-hidden border border-[#20B5A7]/50 flex items-center justify-center shrink-0"
            style={{
              backgroundImage:
                'linear-gradient(45deg, #E2E8F0 25%, transparent 25%), linear-gradient(-45deg, #E2E8F0 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #E2E8F0 75%), linear-gradient(-45deg, transparent 75%, #E2E8F0 75%)',
              backgroundSize: '14px 14px',
              backgroundPosition: '0 0, 0 7px, 7px -7px, -7px 0',
              backgroundColor: '#FFFFFF',
            }}
          >
            <SpriteImage
              spriteKey="backup-hero"
              alt="Прозрачный PNG"
              className="w-14 h-14 object-contain drop-shadow"
            />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-[#116E67]">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>PNG (клеточка = прозрачно)</span>
            </div>
            <p className="text-xs text-[#4C656C] leading-snug">
              Белого квадрата нет — сквозь клеточку виден твой игровой мир!
            </p>
          </div>
        </div>
      </div>

      {onUpdateProject && (
        <div
          data-testid="png-mini-check-quiz"
          className={`rounded-xl border p-3.5 space-y-2.5 ${
            isSolved
              ? 'border-[#20B5A7]/50 bg-[#F4FBF9]'
              : 'border-[#9679DD]/40 bg-[#F8F5FE]'
          }`}
        >
          <div className="text-xs sm:text-sm font-extrabold text-[#263D45]">
            Быстрая проверка: {LESSON3_PNG_CHECK_QUESTION.question}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {LESSON3_PNG_CHECK_QUESTION.options.map((opt) => {
              const chosen = selectedId === opt.id;
              const isRight = chosen && opt.id === LESSON3_PNG_CHECK_QUESTION.correctId;
              const isWrong = chosen && opt.id !== LESSON3_PNG_CHECK_QUESTION.correctId;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`png-mini-opt-${opt.id}`}
                  onClick={() => handleAnswer(opt.id)}
                  className={`min-h-[42px] px-3 py-2 rounded-xl border-2 text-left text-xs font-bold flex items-start gap-2 cursor-pointer transition-colors ${
                    isRight
                      ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                      : isWrong
                        ? 'bg-[#FFF8EB] border-[#F3C54A] text-[#6E5109]'
                        : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#9679DD]'
                  }`}
                >
                  <span className="uppercase font-extrabold shrink-0">{opt.id}.</span>
                  <span className="leading-snug">{opt.label}</span>
                </button>
              );
            })}
          </div>
          {selectedId && (
            <div
              className={`rounded-xl px-3 py-2 text-xs font-semibold flex items-start gap-2 ${
                selectedId === LESSON3_PNG_CHECK_QUESTION.correctId
                  ? 'bg-[#EAF8F6] text-[#116E67]'
                  : 'bg-[#FFF8EB] text-[#6E5109]'
              }`}
            >
              <Sparkles className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                {selectedId === LESSON3_PNG_CHECK_QUESTION.correctId
                  ? LESSON3_PNG_CHECK_QUESTION.markSuccessText
                  : LESSON3_PNG_CHECK_QUESTION.markHintText}
              </span>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

