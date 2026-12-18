import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  FileText,
  Home,
  MessageSquareHeart,
  Play,
  Sparkles,
  Star,
  Trophy,
} from 'lucide-react';
import {
  LESSON4_HARDEST_PART_OPTIONS,
  LESSON4_LIKED_MOST_OPTIONS,
  LESSON4_MOOD_OPTIONS,
  LESSON4_RATING_QUESTIONS,
  awardLesson4CompletionReward,
  buildLesson4StudentReportHtml,
  evaluateLesson4RewardEligibility,
  getLesson4State,
  withLesson4State,
} from '../../../data/lesson4Config';
import { LESSON4_MAX_COINS } from '../../../data/rewardsConfig';
import type { Lesson4CourseFeedback, Project } from '../../../types/project';
import { getProjectDisplayTitle } from '../../../utils/projectStatus';
import { soundFx } from '../../../utils/soundFx';
import { getMarkSpriteKey } from '../../../utils/spriteAssets';
import { SpriteImage } from '../../common/SpriteImage';

interface Lesson4ReflectionStepProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onGoToStepId: (stepId: string) => void;
  onPlayGame?: () => void;
  onBackToDashboard: () => void;
}

function RewardFireworks({ active }: { active: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!active || typeof window === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const palette = ['#F3C54A', '#20B5A7', '#9679DD', '#F28C69', '#FFE38E'];
    const particles: Array<{ x: number; y: number; vx: number; vy: number; color: string; alpha: number; r: number }> = [];

    const burst = (bx: number, by: number) => {
      for (let i = 0; i < 28; i++) {
        const a = (Math.PI * 2 * i) / 28 + Math.random() * 0.2;
        const s = 1.6 + Math.random() * 3.2;
        particles.push({
          x: bx,
          y: by,
          vx: Math.cos(a) * s,
          vy: Math.sin(a) * s - 0.8,
          color: palette[i % palette.length],
          alpha: 1,
          r: 2.5 + Math.random() * 2.5,
        });
      }
    };

    burst(canvas.width * 0.25, canvas.height * 0.4);
    burst(canvas.width * 0.5, canvas.height * 0.28);
    burst(canvas.width * 0.75, canvas.height * 0.4);

    let raf = 0;
    const tick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.06;
        p.alpha -= 0.012;
        if (p.alpha <= 0) {
          particles.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (particles.length > 0) {
        raf = window.requestAnimationFrame(tick);
      }
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [active]);

  if (!active) return null;
  return (
    <canvas
      ref={canvasRef}
      width={680}
      height={200}
      className="pointer-events-none absolute inset-0 w-full h-full"
    />
  );
}

export function Lesson4ReflectionStep({
  project,
  onUpdateProject,
  onGoToStepId,
  onPlayGame,
  onBackToDashboard,
}: Lesson4ReflectionStepProps) {
  const l4 = getLesson4State(project);
  const saved = l4.feedback;
  const eligibility = evaluateLesson4RewardEligibility(project);
  const studentName = project.studentFirstName?.trim() || 'Создатель';
  const gameTitle = getProjectDisplayTitle(project);

  const [ratings, setRatings] = useState<Partial<Record<keyof Lesson4CourseFeedback, number>>>({
    enjoyedCreating: saved?.enjoyedCreating,
    tasksClear: saved?.tasksClear,
    editorConvenient: saved?.editorConvenient,
    aiInteresting: saved?.aiInteresting,
    gameDifficulty: saved?.gameDifficulty,
  });
  const [likedMost, setLikedMost] = useState<string[]>(saved?.likedMost || []);
  const [likedMostOther, setLikedMostOther] = useState(saved?.likedMostOther || '');
  const [hardestPart, setHardestPart] = useState<string[]>(saved?.hardestPart || []);
  const [hardestPartOther, setHardestPartOther] = useState(saved?.hardestPartOther || '');
  const [commentImprove, setCommentImprove] = useState(saved?.commentImprove || '');
  const [commentLearned, setCommentLearned] = useState(saved?.commentLearned || '');
  const [commentReplay, setCommentReplay] = useState(saved?.commentReplay || '');
  const [continueMood, setContinueMood] = useState(saved?.continueMood || '');
  const [savedToast, setSavedToast] = useState(false);
  const [celebrating, setCelebrating] = useState(false);

  const buildFeedbackPayload = (): Lesson4CourseFeedback => ({
    enjoyedCreating: ratings.enjoyedCreating,
    tasksClear: ratings.tasksClear,
    editorConvenient: ratings.editorConvenient,
    aiInteresting: ratings.aiInteresting,
    gameDifficulty: ratings.gameDifficulty,
    likedMost,
    likedMostOther: likedMostOther.trim() || undefined,
    hardestPart,
    hardestPartOther: hardestPartOther.trim() || undefined,
    commentImprove: commentImprove.trim() || undefined,
    commentLearned: commentLearned.trim() || undefined,
    commentReplay: commentReplay.trim() || undefined,
    continueMood: continueMood || undefined,
    savedAt: new Date().toISOString(),
  });

  const handleSaveFeedback = () => {
    soundFx.playSuccess();
    const payload = buildFeedbackPayload();
    onUpdateProject((prev) => withLesson4State(prev, { feedback: payload }));
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 2600);
  };

  const toggleChip = (list: string[], setter: (v: string[]) => void, value: string) => {
    soundFx.playClick();
    setter(list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);
  };

  const handleClaimReward = () => {
    const payload = buildFeedbackPayload();
    let awarded = false;
    onUpdateProject((prev) => {
      const withFb = withLesson4State(prev, { feedback: payload });
      const res = awardLesson4CompletionReward(withFb);
      awarded = res.awardedNow;
      return res.project;
    });
    soundFx.playReward();
    if (awarded || eligibility.eligible) {
      setCelebrating(true);
    }
  };

  const handleDownloadReport = () => {
    soundFx.playClick();
    const html = buildLesson4StudentReportHtml(project);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `RENDERIA_report_${(project.badgeId || 'student').replace(/[^a-zA-Z0-9_-]/g, '')}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const isClaimed = eligibility.alreadyClaimed || Boolean(l4.completedAt);

  return (
    <div className="space-y-5" data-testid="lesson4-reflection-step">
      {/* Reward & Graduation Hero Card */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#FFFDF4] via-white to-[#EAF8F6] border-2 border-[#F3C54A]/70 p-5 sm:p-6 space-y-4">
        <RewardFireworks active={celebrating || isClaimed} />
        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center gap-5">
          <div className="w-24 h-24 rounded-3xl bg-white border-2 border-[#F3C54A]/60 shadow-sm overflow-hidden shrink-0">
            <SpriteImage
              spriteKey={getMarkSpriteKey(isClaimed ? 'celebrating' : 'approved')}
              alt="Марк"
              className="w-full h-full object-cover object-top"
            />
          </div>
          <div className="space-y-2 flex-1 min-w-0">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#FFF3CC] border border-[#F3C54A] text-[#7D5700] text-xs font-extrabold coinCelebrateIn">
              <Coins className="w-4 h-4 text-[#D97706]" />
              <span>
                {isClaimed
                  ? `Награда +${LESSON4_MAX_COINS} ReCoins получена!`
                  : `Финальная награда: +${LESSON4_MAX_COINS} ReCoins`}
              </span>
            </div>
            <h2 className="font-display font-extrabold text-xl sm:text-2xl text-[#263D45]">
              {isClaimed
                ? `Поздравляем, ${studentName}! Игра «${gameTitle}» выпущена!`
                : `Почти готово, ${studentName}! Осталось забрать награду`}
            </h2>
            <p className="text-xs sm:text-sm text-[#4C656C]">
              Текущий баланс студии:{' '}
              <strong className="text-[#116E67] tabular-nums">{project.coins.balance} ReCoins</strong>
            </p>
          </div>
        </div>

        {/* Reward Conditions */}
        <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {[
            { label: 'Уровень 1 отмечен пройденным', ok: eligibility.level1Passed, stepId: 'm4-s4-playtest' },
            { label: 'Уровень 2 отмечен пройденным', ok: eligibility.level2Passed, stepId: 'm4-s4-playtest' },
            { label: 'Вопросы геймдизайнера', ok: eligibility.designerQuestionsDone, stepId: 'm4-s6-designer-questions' },
            { label: 'HTML-игра или пакет собраны', ok: eligibility.exportReady, stepId: 'm4-s8-release' },
          ].map((cond) => (
            <button
              key={cond.label}
              type="button"
              disabled={cond.ok}
              onClick={() => onGoToStepId(cond.stepId)}
              className={`rounded-xl border px-3 py-2 text-left text-xs font-extrabold inline-flex items-center gap-1.5 ${
                cond.ok
                  ? 'bg-[#EAF8F6] border-[#20B5A7]/50 text-[#116E67]'
                  : 'bg-[#FFF9E8] border-[#F3C54A] text-[#7D5700] cursor-pointer hover:bg-[#FFF3CC]'
              }`}
            >
              <CheckCircle2 className={`w-4 h-4 shrink-0 ${cond.ok ? 'text-[#20B5A7]' : 'opacity-35'}`} />
              <span>{cond.label}</span>
            </button>
          ))}
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-2.5 pt-1">
          {!isClaimed ? (
            <button
              type="button"
              data-testid="lesson4-claim-reward-btn"
              disabled={!eligibility.eligible}
              onClick={handleClaimReward}
              className="btn-game btn-game-primary min-h-[48px] px-6 py-2.5 text-sm inline-flex items-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Trophy className="w-4 h-4" />
              <span>Получить {LESSON4_MAX_COINS} ReCoins и завершить курс!</span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7] text-xs font-extrabold text-[#116E67]">
              <Sparkles className="w-4 h-4" />
              <span>Урок 4 завершён · достижение «Релиз» открыто</span>
            </span>
          )}
          <button
            type="button"
            onClick={handleDownloadReport}
            className="min-h-[46px] px-4 py-2 rounded-2xl border border-[#DFE9E7] bg-white hover:bg-[#F4F8F7] text-xs font-extrabold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FileText className="w-4 h-4 text-[#168E86]" />
            <span>Скачать отчёт ученика (.html)</span>
          </button>
        </div>
      </section>

      {/* Reflection Form (5 Optional Blocks) */}
      <section className="rounded-3xl bg-white border border-[#DFE9E7] p-5 sm:p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MessageSquareHeart className="w-5 h-5 text-[#168E86]" />
            <div>
              <h3 className="font-display font-extrabold text-base sm:text-lg text-[#263D45]">
                Поделись впечатлениями о создании игры
              </h3>
              <p className="text-xs text-[#4C656C]">
                Отвечать на все вопросы не обязательно — ответы сохранятся в проекте и попадут в отчёт.
              </p>
            </div>
          </div>
          {(saved?.savedAt || savedToast) && (
            <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#116E67]">
              <CheckCircle2 className="w-4 h-4" />
              <span>Ответы сохранены</span>
            </span>
          )}
        </div>

        {/* Block 1: 5-Star Ratings */}
        <div className="space-y-3">
          <h4 className="text-sm font-display font-extrabold text-[#263D45]">
            Блок 1. Оцени от 1 до 5 звёзд
          </h4>
          <div className="space-y-2.5">
            {LESSON4_RATING_QUESTIONS.map((q) => {
              const val = ratings[q.key] || 0;
              return (
                <div
                  key={q.key}
                  className="rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <span className="text-xs font-bold text-[#263D45]">{q.label}</span>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        aria-label={`${q.label}: ${star}`}
                        onClick={() => {
                          soundFx.playClick();
                          setRatings((p) => ({ ...p, [q.key]: star }));
                        }}
                        className="w-9 h-9 rounded-lg hover:bg-[#FFF9E8] inline-flex items-center justify-center cursor-pointer"
                      >
                        <Star
                          className={`w-5 h-5 ${
                            val >= star ? 'text-[#D97706] fill-[#F3C54A]' : 'text-[#B5C6CA]'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Block 2: Liked Most */}
        <div className="space-y-2.5">
          <h4 className="text-sm font-display font-extrabold text-[#263D45]">
            Блок 2. Что понравилось больше всего? (можно выбрать несколько)
          </h4>
          <div className="flex flex-wrap gap-2">
            {LESSON4_LIKED_MOST_OPTIONS.map((opt) => {
              const active = likedMost.includes(opt);
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => toggleChip(likedMost, setLikedMost, opt)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
                    active
                      ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]/50'
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
          <input
            type="text"
            value={likedMostOther}
            onChange={(e) => setLikedMostOther(e.target.value)}
            placeholder="Другое (напиши свой вариант)..."
            className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-xs text-[#263D45]"
          />
        </div>

        {/* Block 3: Hardest Part */}
        <div className="space-y-2.5">
          <h4 className="text-sm font-display font-extrabold text-[#263D45]">
            Блок 3. Что было самым сложным?
          </h4>
          <div className="flex flex-wrap gap-2">
            {LESSON4_HARDEST_PART_OPTIONS.map((opt) => {
              const active = hardestPart.includes(opt);
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => toggleChip(hardestPart, setHardestPart, opt)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
                    active
                      ? 'bg-[#FAF9FE] border-[#6E52B8] text-[#4B3687]'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#9679DD]/50'
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
          <input
            type="text"
            value={hardestPartOther}
            onChange={(e) => setHardestPartOther(e.target.value)}
            placeholder="Другое..."
            className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-xs text-[#263D45]"
          />
        </div>

        {/* Block 4: Free-Text Prompts */}
        <div className="space-y-3">
          <h4 className="text-sm font-display font-extrabold text-[#263D45]">
            Блок 4. Твои мысли
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-bold text-[#263D45]">
                Что ты бы хотел(а) улучшить в своей игре?
              </label>
              <textarea
                rows={3}
                value={commentImprove}
                onChange={(e) => setCommentImprove(e.target.value)}
                className="w-full rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] p-2.5 text-xs text-[#263D45]"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-[#263D45]">
                Чему новому ты научился(лась) за эти 4 урока?
              </label>
              <textarea
                rows={3}
                value={commentLearned}
                onChange={(e) => setCommentLearned(e.target.value)}
                className="w-full rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] p-2.5 text-xs text-[#263D45]"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-[#263D45]">
                Что ты бы сделал(а) по-другому в следующий раз?
              </label>
              <textarea
                rows={3}
                value={commentReplay}
                onChange={(e) => setCommentReplay(e.target.value)}
                className="w-full rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] p-2.5 text-xs text-[#263D45]"
              />
            </div>
          </div>
        </div>

        {/* Block 5: Final Mood */}
        <div className="space-y-2.5">
          <h4 className="text-sm font-display font-extrabold text-[#263D45]">
            Блок 5. Какое у тебя настроение в финале?
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {LESSON4_MOOD_OPTIONS.map((m) => {
              const active = continueMood === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    setContinueMood(m.id);
                  }}
                  className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-left text-xs font-bold inline-flex items-center gap-2 cursor-pointer ${
                    active
                      ? 'bg-[#FFFDF4] border-[#F3C54A] text-[#6E5109]'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#F3C54A]/60'
                  }`}
                >
                  <span className="text-base">{m.emoji}</span>
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#EDF3F2]">
          <button
            type="button"
            data-testid="lesson4-save-feedback-btn"
            onClick={handleSaveFeedback}
            className="min-h-[42px] px-5 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold cursor-pointer"
          >
            Сохранить ответы
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {onPlayGame && (
              <button
                type="button"
                onClick={onPlayGame}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-[#20B5A7]/50 bg-[#EAF8F6] hover:bg-[#D8F2EE] text-xs font-extrabold text-[#116E67] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Играть в свою игру</span>
              </button>
            )}
            <button
              type="button"
              onClick={onBackToDashboard}
              className="btn-game btn-game-ghost min-h-[42px] px-4 py-2 text-xs inline-flex items-center gap-1.5"
            >
              <Home className="w-4 h-4 text-[#168E86]" />
              <span>В мою студию</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
