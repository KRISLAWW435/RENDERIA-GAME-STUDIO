import { useEffect, useMemo, useRef, useState } from 'react';
import { Award, CheckCircle2, Download, Sparkles, Star, Trophy, Wallet } from 'lucide-react';
import { ACHIEVEMENTS } from '../../../data/achievements';
import type { Project } from '../../../types/project';
import { soundFx } from '../../../utils/soundFx';
import { SpriteImage } from '../../common/SpriteImage';

interface LessonCompletionCelebrationProps {
  project: Project;
  onCompleteCelebration?: () => void;
  onExportZip?: () => void;
  mode?: 'stage8' | 'mentor-approved';
}

interface QuizQuestion {
  id: string;
  question: string;
  options: Array<{ id: string; label: string; isCorrect: boolean }>;
  hint: string;
  correctNote: string;
}

const CONSOLIDATION_QUESTIONS: QuizQuestion[] = [
  {
    id: 'q1',
    question: '1. Зачем на этапе 1 мы оставляем спокойную зону для названия и кнопки?',
    options: [
      { id: 'a', label: 'Чтобы текст и кнопка не перекрывали героя и легко читались', isCorrect: true },
      { id: 'b', label: 'Чтобы скрыть кнопку «Начать игру» в углу экрана', isCorrect: false },
    ],
    hint: 'Подумай, что игрок должен сразу увидеть и прочитать на стартовом экране!',
    correctNote: 'Точно! Чистые зоны делают заставку аккуратной и понятной с первой секунды.',
  },
  {
    id: 'q2',
    question: '2. Зачем герою на этапе 3 нужен прозрачный фон (Alpha PNG)?',
    options: [
      { id: 'a', label: 'Чтобы герой бежал и прыгал в уровне без белого квадрата вокруг себя', isCorrect: true },
      { id: 'b', label: 'Чтобы заставка стала чёрно-белой', isCorrect: false },
    ],
    hint: 'Вспомни, почему белый прямоугольник мешает на фоне леса или космоса.',
    correctNote: 'Верно! С прозрачным фоном спрайт аккуратно смотрится в любом мире.',
  },
  {
    id: 'q3',
    question: '3. Чем цельная заставка (этап 4) отличается от игрового фона уровня (этап 2)?',
    options: [
      { id: 'a', label: 'На фоновом уровне бегает спрайт героя, а на заставке герой уже вписан в арт-сцену', isCorrect: true },
      { id: 'b', label: 'Ничем, это две одинаковые картинки без отличий', isCorrect: false },
    ],
    hint: 'В игре мы управляем отдельным спрайтом на чистом фоне, а обложка — это парадная сцена!',
    correctNote: 'Отлично! Так работают настоящие инди-студии.',
  },
];

function CelebrationFireworks({ active }: { active: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!active || typeof window === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    interface Particle {
      x: number;
      y: number;
      vx: number;
      vy: number;
      color: string;
      alpha: number;
      size: number;
    }

    const palette = ['#F3C54A', '#20B5A7', '#9679DD', '#F28C69', '#7AE4D9', '#FFFFFF'];
    const particles: Particle[] = [];

    const spawnBurst = (bx: number, by: number) => {
      for (let i = 0; i < 24; i++) {
        const angle = (Math.PI * 2 * i) / 24 + Math.random() * 0.2;
        const spd = 1.4 + Math.random() * 2.8;
        particles.push({
          x: bx,
          y: by,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd,
          color: palette[i % palette.length],
          alpha: 1,
          size: 2.2 + Math.random() * 2.2,
        });
      }
    };

    const W = canvas.width;
    const H = canvas.height;
    spawnBurst(W * 0.24, H * 0.34);
    spawnBurst(W * 0.76, H * 0.3);

    let timer = 0;
    let rafId = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      timer += dt;

      if (timer > 1.35 && particles.length < 70) {
        timer = 0;
        spawnBurst(80 + Math.random() * (W - 160), 40 + Math.random() * (H * 0.48));
      }

      ctx.clearRect(0, 0, W, H);
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.045;
        p.alpha -= dt * 0.65;
        if (p.alpha <= 0) {
          particles.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [active]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      width={720}
      height={240}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-90"
    />
  );
}

export function LessonCompletionCelebration({
  project,
  onCompleteCelebration,
  onExportZip,
  mode = 'stage8',
}: LessonCompletionCelebrationProps) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [celebratedNotified, setCelebratedNotified] = useState(
    Boolean(project.startScreenPipeline?.celebrationCompleted),
  );
  const [walletDropStep, setWalletDropStep] = useState<number>(0);

  const allCorrect = CONSOLIDATION_QUESTIONS.every((q) => {
    const picked = answers[q.id];
    return q.options.some((opt) => opt.id === picked && opt.isCorrect);
  });

  const lesson1EarnedCoins = useMemo(() => {
    const m1Sum = project.coins.transactions
      .filter((tx) => tx.missionId === 'mission-01')
      .reduce((sum, tx) => sum + tx.amount, 0);
    return m1Sum > 0 ? m1Sum : project.coins.balance;
  }, [project.coins.balance, project.coins.transactions]);

  const unlockedAchievements = useMemo(() => {
    const ids = new Set(project.achievements.map((a) => a.achievementId));
    return ACHIEVEMENTS.filter((def) => ids.has(def.id));
  }, [project.achievements]);

  useEffect(() => {
    if (!allCorrect) return;
    if (!celebratedNotified) {
      setCelebratedNotified(true);
      soundFx.playReward();
      onCompleteCelebration?.();
    }
    const t1 = window.setTimeout(() => setWalletDropStep(1), 160);
    const t2 = window.setTimeout(() => setWalletDropStep(2), 420);
    const t3 = window.setTimeout(() => setWalletDropStep(3), 700);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [allCorrect, celebratedNotified, onCompleteCelebration]);

  const level1 = project.runnerGame.levels[0];
  const completedTasks = [
    {
      label: 'Выбрана композиция стартового экрана (Этап 1)',
      done: Boolean(project.startScreenPipeline?.compositionChosen),
    },
    {
      label: 'Подготовлен бесшовный фон уровня (Этап 2)',
      done: Boolean(project.startScreenPipeline?.backgroundReady),
    },
    {
      label: 'Проверен герой с прозрачным фоном (Этап 3)',
      done: Boolean(project.startScreenPipeline?.heroReady),
    },
    {
      label: 'Собрана цельная заставка 16:9 и настроен заголовок с кнопкой (Этапы 4–6)',
      done: Boolean(
        project.startScreenPipeline?.artworkReady &&
          project.startScreenPipeline?.titleEdited &&
          project.startScreenPipeline?.buttonEdited,
      ),
    },
    {
      label: 'Элементы размещены на холсте и первый тестовый уровень запущен (Этапы 7–8)',
      done: Boolean(
        project.startScreenPipeline?.placementReviewed &&
          project.startScreenPipeline?.mishaBuildDone &&
          level1,
      ),
    },
  ];

  return (
    <div className="relative overflow-hidden rounded-3xl border-2 border-[#20B5A7]/50 bg-gradient-to-br from-[#EAF8F6] via-[#FFFDF7] to-[#F5F2FC] p-5 sm:p-6 space-y-5 shadow-sm">
      <CelebrationFireworks active={allCorrect || mode === 'mentor-approved'} />

      <div className="relative z-10 flex flex-col sm:flex-row items-center gap-4">
        <div className="w-24 h-24 rounded-2xl bg-white/95 border border-[#20B5A7]/30 flex items-end justify-center overflow-hidden shrink-0 shadow-xs">
          <SpriteImage
            spriteKey="mark-celebrating"
            alt="Марк поздравляет с завершением урока"
            className="w-full h-full object-contain object-bottom"
          />
        </div>
        <div className="flex-1 text-center sm:text-left space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#20B5A7] text-white text-[11px] font-extrabold">
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              {mode === 'mentor-approved'
                ? 'Урок 1 официально принят!'
                : 'Финал Урока 1 · Проверка знаний'}
            </span>
          </div>
          <h3 className="font-display font-extrabold text-xl text-[#263D45]">
            Отличная работа, {project.student.firstName}! Твой старт и тестовый уровень ожили
          </h3>
          <p className="text-xs sm:text-sm text-[#4C656C] leading-relaxed">
            Марк: «Ты прошёл все 8 этапов дизайна заставки и собрал свой первый играбельный уровень! Ответь на 3 коротких вопроса, чтобы закрепить опыт и открыть праздничный салют».
          </p>
        </div>
      </div>

      {/* 1. Completed Tasks Checklist */}
      <div className="relative z-10 p-4 rounded-2xl bg-white/95 border border-[#DFE9E7] space-y-2">
        <div className="text-xs font-extrabold text-[#263D45]">Выполненные задачи Урока 1:</div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {completedTasks.map((t) => (
            <div
              key={t.label}
              className={`p-2.5 rounded-xl border text-xs flex items-start gap-2 ${
                t.done
                  ? 'bg-[#EAF8F6] border-[#20B5A7]/40 text-[#168E86] font-semibold'
                  : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#667D82]'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{t.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* 2. Quick 3-question consolidation mini-quiz */}
      <div className="relative z-10 p-4 rounded-2xl bg-white/95 border border-[#DFE9E7] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-extrabold text-[#263D45]">
            Короткий квиз на закрепление (3 вопроса):
          </div>
          <span className="text-[11px] font-bold text-[#168E86]">
            {allCorrect
              ? 'Все 3 ответа верные!'
              : `Отвечено верно: ${
                  CONSOLIDATION_QUESTIONS.filter((q) =>
                    q.options.some((o) => o.id === answers[q.id] && o.isCorrect),
                  ).length
                } из 3`}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          {CONSOLIDATION_QUESTIONS.map((q) => {
            const picked = answers[q.id];
            const pickedOpt = q.options.find((o) => o.id === picked);
            return (
              <div
                key={q.id}
                className="p-3 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-2 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="text-xs font-bold text-[#263D45] leading-snug">{q.question}</div>
                  <div className="space-y-1.5">
                    {q.options.map((opt) => {
                      const active = picked === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            if (opt.isCorrect) soundFx.playSuccess();
                            else soundFx.playError();
                            setAnswers((prev) => ({ ...prev, [q.id]: opt.id }));
                          }}
                          className={`w-full text-left px-2.5 py-2 rounded-lg border text-[11px] font-semibold leading-snug cursor-pointer transition-colors ${
                            active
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
                </div>

                {pickedOpt && (
                  <div
                    className={`text-[11px] font-semibold leading-snug ${
                      pickedOpt.isCorrect ? 'text-[#168E86]' : 'text-[#B54325]'
                    }`}
                  >
                    {pickedOpt.isCorrect ? q.correctNote : q.hint}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. Celebration Wallet + Achievements Showcase when quiz passed or mentor approved */}
      {(allCorrect || mode === 'mentor-approved') && (
        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <div className="lg:col-span-6 p-4 rounded-2xl bg-white border-2 border-[#F3C54A] space-y-3 flex flex-col justify-between">
            <div className="space-y-1">
              <div className="text-xs font-extrabold text-[#B45309] flex items-center gap-1.5">
                <Trophy className="w-4 h-4 text-[#D99B16]" />
                <span>Ура! Квиз пройден — заглянем в твой кошелёк!</span>
              </div>
              <p className="text-[11px] text-[#4C656C]">
                Всего за Урок 1 предусмотрено 15 ReCoins (бриф, герой и финальная проверка наставника). Новые монеты сверх лимита здесь не начисляются.
              </p>
            </div>

            <div className="p-3 rounded-2xl bg-gradient-to-r from-[#FFF9E8] to-[#EAF8F6] border border-[#F3C54A]/60 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <div className="relative flex items-center -space-x-2">
                  {[0, 1, 2].map((idx) => (
                    <div
                      key={idx}
                      className={`w-12 h-12 rounded-full transition-all duration-500 motion-reduce:transition-none ${
                        walletDropStep > idx
                          ? 'translate-y-0 opacity-100 scale-100'
                          : '-translate-y-3 opacity-70 scale-90'
                      }`}
                    >
                      <SpriteImage
                        spriteKey="recoin"
                        alt="Монета ReCoin"
                        className="w-12 h-12 object-contain drop-shadow-xs"
                      />
                    </div>
                  ))}
                </div>
                <div>
                  <div className="text-[11px] font-bold text-[#6E500B]">За Урок 1 заработано</div>
                  <div className="font-display font-extrabold text-lg text-[#263D45] tabular-nums">
                    {lesson1EarnedCoins} ReCoins
                  </div>
                </div>
              </div>

              <div className="px-3.5 py-2 rounded-xl bg-white border border-[#DFE9E7] text-right shrink-0">
                <div className="text-[10px] font-bold text-[#667D82] inline-flex items-center gap-1">
                  <Wallet className="w-3 h-3 text-[#20B5A7]" />
                  <span>Текущий баланс</span>
                </div>
                <div className="font-display font-extrabold text-xl text-[#168E86] tabular-nums">
                  {project.coins.balance}
                </div>
              </div>
            </div>

            {onExportZip && (
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  onExportZip();
                }}
                className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white font-display font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Сохранить проект в ZIP</span>
              </button>
            )}
          </div>

          <div className="lg:col-span-6 p-4 rounded-2xl bg-white border border-[#DFE9E7] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#263D45] flex items-center gap-1.5">
                <Award className="w-4 h-4 text-[#9679DD]" />
                <span>Твои открытые достижения ({unlockedAchievements.length})</span>
              </span>
            </div>

            {unlockedAchievements.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {unlockedAchievements.map((ach) => (
                  <div
                    key={ach.id}
                    className="p-2.5 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7] flex items-center gap-2.5"
                  >
                    {ach.spriteKey ? (
                      <SpriteImage
                        spriteKey={ach.spriteKey}
                        alt={ach.title}
                        className="w-9 h-9 object-contain shrink-0"
                      />
                    ) : (
                      <div
                        className="w-9 h-9 rounded-lg flex items-center justify-center text-white shrink-0"
                        style={{ backgroundColor: ach.accentColor }}
                      >
                        <Star className="w-4 h-4" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-[#263D45] leading-tight">
                        {ach.title}
                      </div>
                      <div className="text-[10px] text-[#667D82] leading-snug mt-0.5">
                        {ach.description}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#667D82]">
                Заверши проверку у наставника, чтобы открыть значок «Первый дизайн».
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
