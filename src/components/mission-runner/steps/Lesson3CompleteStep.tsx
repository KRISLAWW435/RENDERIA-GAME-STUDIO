import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Brain,
  CheckCircle2,
  ChevronDown,
  Coins,
  Gamepad2,
  Home,
  MessageSquareHeart,
  Play,
  Sparkles,
  Star,
  Trophy,
  Wrench,
} from 'lucide-react';
import {
  LESSON3_FINAL_BLITZ_QUESTIONS,
  recordQuizAttempt,
} from '../../../data/lesson3Pedagogy';
import { unlockAchievementOnce } from '../../../storage/projectFactory';
import type { Project } from '../../../types/project';
import { sanitizeIntroStoryText } from '../../../utils/heroPromptBuilder';
import {
  SUPPORTED_BONUS_EFFECTS,
  getMission3CoinsEarned,
} from '../../../utils/lesson3Prompts';
import { soundFx } from '../../../utils/soundFx';
import { getMarkSpriteKey } from '../../../utils/spriteAssets';
import { AssetBlobImage, SpriteImage } from '../../common/SpriteImage';
import { PlayPreviewStage } from '../../game-builder/PlayPreviewStage';
import { MarkReflectionCard } from '../MarkReflectionCard';
import { Lesson3SequentialStage } from './Lesson3SequentialStage';
import { Lesson3TeacherSummaryCard } from './Lesson3TeacherSummaryCard';

interface Lesson3CompleteStepProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onContinueEditing: () => void;
  onGoToStudio: () => void;
  onPlayFullGame?: () => void;
  onStartLesson4?: () => void;
}

function RefThumb({
  projectId,
  assetRef,
  alt,
}: {
  projectId: string;
  assetRef?: string;
  alt: string;
}) {
  if (!assetRef) {
    return (
      <div className="w-full h-full flex items-center justify-center text-[11px] font-bold text-[#667D82]">
        Стандарт
      </div>
    );
  }
  if (assetRef.startsWith('blob:')) {
    return (
      <AssetBlobImage
        projectId={projectId}
        assetId={assetRef.slice(5)}
        alt={alt}
        className="w-full h-full object-contain"
      />
    );
  }
  return (
    <SpriteImage
      spriteKey={assetRef.replace('preset:', '')}
      alt={alt}
      className="w-full h-full object-contain"
    />
  );
}

export function Lesson3CompleteStep({
  project,
  onUpdateProject,
  onContinueEditing,
  onGoToStudio,
  onPlayFullGame,
  onStartLesson4,
}: Lesson3CompleteStepProps) {
  const [playModalOpen, setPlayModalOpen] = useState(false);
  const [reflectionDismissed, setReflectionDismissed] = useState(false);
  const [legacyBlitzOpen, setLegacyBlitzOpen] = useState(false);
  const l3 = project.missions?.['mission-03']?.lesson3;
  const level2 = project.runnerGame.levels[1];
  const [rating, setRating] = useState<1 | 2 | 3 | 4 | 5>(
    l3?.finalLessonFeedback?.rating ?? 5,
  );
  const [likedMost, setLikedMost] = useState(l3?.finalLessonFeedback?.likedMost || '');
  const [hardestPart, setHardestPart] = useState(l3?.finalLessonFeedback?.hardestPart || '');
  const [feedbackSavedToast, setFeedbackSavedToast] = useState(false);

  // Idempotently finalize Lesson 3 completion + level-master badge + CP05 (ReCoins are capped at 15 during Lesson 3 stages)
  useEffect(() => {
    onUpdateProject((prev) => {
      const m3 = prev.missions['mission-03'] ?? {
        missionId: 'mission-03',
        status: 'completed' as const,
        steps: {},
      };
      const alreadyDone =
        m3.status === 'completed' &&
        prev.achievements.some((a) => a.achievementId === 'level-master') &&
        prev.checkpoints.some((c) => c.checkpointId === 'CP05');
      if (alreadyDone) return prev;

      const now = new Date().toISOString();
      const nextAchievements = unlockAchievementOnce(
        prev.achievements,
        'level-master',
        'mission-03',
      );
      const nextCheckpoints = prev.checkpoints.some((c) => c.checkpointId === 'CP05')
        ? prev.checkpoints
        : [
            ...prev.checkpoints,
            {
              checkpointId: 'CP05',
              label: 'Урок 3: Свой игровой мир и Уровень 2',
              missionId: 'mission-03',
              createdAt: now,
            },
          ];

      return {
        ...prev,
        achievements: nextAchievements,
        checkpoints: nextCheckpoints,
        missions: {
          ...prev.missions,
          'mission-03': {
            ...m3,
            status: 'completed',
            completedAt: m3.completedAt || now,
            steps: {
              ...m3.steps,
              'm3-s7-complete': {
                stepId: 'm3-s7-complete',
                status: 'self_checked',
                completedChecklist: [],
                updatedAt: now,
              },
            },
          },
        },
      };
    });
  }, [onUpdateProject]);

  const handleAnswerBlitz = (questionId: string, optionId: string, correctId: string) => {
    if (optionId === correctId) {
      soundFx.playSuccess();
    } else {
      soundFx.playClick();
    }
    onUpdateProject((prev) => {
      const m3 = prev.missions['mission-03'] ?? {
        missionId: 'mission-03',
        status: 'completed' as const,
        steps: {},
      };
      const prevBlitz = m3.lesson3?.finalKnowledgeBlitz || {};
      return {
        ...prev,
        missions: {
          ...prev.missions,
          'mission-03': {
            ...m3,
            lesson3: {
              ...(m3.lesson3 || {}),
              finalKnowledgeBlitz: {
                ...prevBlitz,
                [questionId]: recordQuizAttempt(prevBlitz[questionId], optionId, correctId),
              },
            },
          },
        },
      };
    });
  };

  const handleSaveFinalFeedback = (
    nextRating = rating,
    nextLiked = likedMost,
    nextHardest = hardestPart,
  ) => {
    soundFx.playSuccess();
    onUpdateProject((prev) => {
      const m3 = prev.missions['mission-03'] ?? {
        missionId: 'mission-03',
        status: 'completed' as const,
        steps: {},
      };
      return {
        ...prev,
        missions: {
          ...prev.missions,
          'mission-03': {
            ...m3,
            lesson3: {
              ...(m3.lesson3 || {}),
              finalLessonFeedback: {
                rating: nextRating,
                likedMost: nextLiked.trim() || undefined,
                hardestPart: nextHardest.trim() || undefined,
                updatedAt: new Date().toISOString(),
              },
            },
          },
        },
      };
    });
    setFeedbackSavedToast(true);
    window.setTimeout(() => setFeedbackSavedToast(false), 2400);
  };

  const blitzMap = l3?.finalKnowledgeBlitz || {};
  const blitzSolvedCount = LESSON3_FINAL_BLITZ_QUESTIONS.filter(
    (q) => blitzMap[q.id]?.solved,
  ).length;
  const allBlitzSolved = blitzSolvedCount >= LESSON3_FINAL_BLITZ_QUESTIONS.length;
  const hasFinalFeedback = Boolean(l3?.finalLessonFeedback?.updatedAt);

  const bonusEffectLabel =
    SUPPORTED_BONUS_EFFECTS.find((e) => e.id === (l3?.customBonusEffect || 'points'))
      ?.title || 'Очки';

  const attackLabel =
    l3?.attackType === 'ranged' ? 'Дальний выстрел' : 'Ближний удар';

  const galleryCards = [
    {
      id: 'attack',
      title: 'Атака героя',
      subtitle: attackLabel,
      ref: project.runnerGame.character.poses.attack,
    },
    {
      id: 'platform',
      title: 'Своя платформа',
      subtitle: 'Блок уровня 1×1',
      ref: l3?.customPlatformRef,
    },
    {
      id: 'bonus',
      title: 'Свой бонус',
      subtitle: bonusEffectLabel,
      ref: l3?.customBonusRef,
    },
    {
      id: 'decor',
      title: 'Свой декор',
      subtitle: 'Слой без коллизий',
      ref: l3?.customDecorRef,
    },
    {
      id: 'panorama',
      title: 'Панорама Уровня 2',
      subtitle: l3?.customPanoramaAspect || level2?.panoramicAspectPreset || '4:1',
      ref: l3?.customPanoramaRef || level2?.backgroundRef,
    },
  ];

  return (
    <div
      data-testid="lesson3-complete-step"
      className="rounded-3xl border-2 border-[#20B5A7]/50 bg-gradient-to-br from-[#EAF8F6] via-[#FFFDF7] to-[#F5F2FC] p-5 sm:p-7 space-y-6 shadow-sm"
    >
      {/* Mark Header */}
      <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4">
        <div className="w-28 h-28 rounded-2xl bg-white border-2 border-[#20B5A7]/40 overflow-hidden shrink-0 flex items-end justify-center shadow-xs">
          <SpriteImage
            spriteKey={getMarkSpriteKey('celebrating')}
            alt="Марк поздравляет с завершением Урока 3"
            className="w-full h-full object-contain object-bottom animate-mark-pose"
          />
        </div>
        <div className="flex-1 min-w-0 text-center sm:text-left space-y-2">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[#168E86] inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Урок 3 завершён</span>
          </div>
          <h2 className="font-display font-extrabold text-2xl sm:text-3xl text-[#263D45] leading-snug">
            Твой новый игровой мир готов!
          </h2>
          <p className="text-sm text-[#263D45] leading-relaxed font-medium">
            Ты научил героя атаковать, создал собственные платформу, бонус, декор, широкую панораму, оформил звуковой мир игры и собрал Уровень 2 с сюжетом!
          </p>
        </div>
      </div>

      {/* Reward Readout */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div className="p-4 rounded-2xl bg-[#FFFDF4] border-2 border-[#F3C54A]/85 flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-[#FFF3CC] flex items-center justify-center shrink-0">
            <Coins className="w-6 h-6 text-[#D97706]" />
          </div>
          <div>
            <div className="text-xs font-bold text-[#7D5700]">Награда за Урок 3</div>
            <div className="font-display font-extrabold text-xl text-[#263D45] tabular-nums">
              +{getMission3CoinsEarned(project.coins)} ReCoins · «Мастер уровней»
            </div>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-[#DFE9E7] flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-[#EAF8F6] flex items-center justify-center shrink-0">
            <Trophy className="w-6 h-6 text-[#168E86]" />
          </div>
          <div>
            <div className="text-xs font-bold text-[#667D82]">Всего уровней и копилка</div>
            <div className="font-display font-extrabold text-xl text-[#168E86] tabular-nums">
              {project.runnerGame.levels.length} ур. · {project.coins.balance} ReCoins
            </div>
          </div>
        </div>
      </div>

      {/* 6 Created Deliverables Gallery */}
      <div className="rounded-2xl bg-white border border-[#DFE9E7] p-5 space-y-4">
        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#168E86]">
          <Sparkles className="w-4 h-4 text-[#D99B16]" />
          <span>Твоя галерея ассетов Урока 3</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {galleryCards.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-3.5 flex flex-col items-center text-center gap-2.5"
            >
              <div className="w-full h-32 rounded-xl bg-white border border-[#DFE9E7] p-2 flex items-center justify-center overflow-hidden">
                <RefThumb
                  projectId={project.projectId}
                  assetRef={item.ref}
                  alt={item.title}
                />
              </div>
              <div className="min-w-0 w-full">
                <div className="text-xs sm:text-sm font-extrabold text-[#263D45] truncate">
                  {item.title}
                </div>
                <div className="text-[11px] text-[#667D82] truncate">
                  {item.subtitle}
                </div>
              </div>
            </div>
          ))}

          {/* Card 6: Level 2 + Game Intro Story */}
          <div className="rounded-2xl border border-[#20B5A7]/40 bg-[#F4FBF9] p-4 flex flex-col justify-between gap-2.5 min-h-[180px]">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-[#168E86]">
              <Gamepad2 className="w-5 h-5 shrink-0" />
              <span className="truncate">{level2?.name || 'Уровень 2'}</span>
            </div>
            <p className="text-xs text-[#263D45] line-clamp-5 leading-relaxed">
              {project.runnerGame.introStory?.enabled && project.runnerGame.introStory.text
                ? sanitizeIntroStoryText(project.runnerGame.introStory.text)
                : 'Уровень 2 готов к игре и сохраняет Уровень 1'}
            </p>
          </div>
        </div>
      </div>

      {/* Notice: Sound design & interactive knowledge check moved to Lesson 4 (legacy blitz kept collapsible) */}
      <section
        data-testid="lesson3-final-blitz"
        className="rounded-2xl bg-white border border-[#9679DD]/40 p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <Brain className="w-5 h-5 text-[#6E52B8] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h3 className="font-display font-extrabold text-base sm:text-lg text-[#263D45]">
                Звук и проверка знаний перенесены в Урок 4!
              </h3>
              <p className="text-xs text-[#4C656C] mt-0.5">
                В финальной мастерской тебя ждут 5 игровых испытаний Марка, музыка, озвучка и выпуск готовой игры.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setLegacyBlitzOpen((v) => !v)}
            className="min-h-[36px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:bg-[#F5F2FC] text-xs font-bold text-[#4C656C] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span>
              {legacyBlitzOpen
                ? 'Скрыть доп. вопросы'
                : `Доп. вопросы (${blitzSolvedCount}/${LESSON3_FINAL_BLITZ_QUESTIONS.length})`}
            </span>
            <ChevronDown className={`w-4 h-4 transition-transform ${legacyBlitzOpen ? 'rotate-180' : ''}`} />
          </button>
        </div>

        {legacyBlitzOpen && (
          <div className="space-y-3 pt-2 border-t border-[#EEF4F2]">
            {LESSON3_FINAL_BLITZ_QUESTIONS.map((q) => {
              const rec = blitzMap[q.id];
              const isSolved = Boolean(rec?.solved);
              const hasTriedWrong = Boolean(rec && !rec.solved);
              return (
                <div
                  key={q.id}
                  data-testid={`final-blitz-q-${q.id}`}
                  className={`rounded-2xl border p-3.5 space-y-2.5 ${
                    isSolved
                      ? 'bg-[#F4FBF9] border-[#20B5A7]/50'
                      : hasTriedWrong
                        ? 'bg-[#FFFDF4] border-[#F3C54A]'
                        : 'bg-[#F8FBFA] border-[#DFE9E7]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs sm:text-sm font-extrabold text-[#263D45]">
                      {q.question}
                    </div>
                    <span className="text-[11px] font-bold text-[#6E52B8]">{q.lessonRef}</span>
                  </div>

                  <div className="grid grid-cols-1 gap-1.5">
                    {q.options.map((opt) => {
                      const isSelected = rec?.selectedId === opt.id;
                      const isCorrectOpt = opt.id === q.correctId;
                      const showRight = isSolved && isCorrectOpt;
                      const showHintSelected = isSelected && !isCorrectOpt && !isSolved;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          data-testid={`final-blitz-opt-${q.id}-${opt.id}`}
                          onClick={() => handleAnswerBlitz(q.id, opt.id, q.correctId)}
                          className={`w-full min-h-[40px] px-3 py-2 rounded-xl border text-left text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors ${
                            showRight
                              ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                              : showHintSelected
                                ? 'bg-[#FFF8EB] border-[#D98B14] text-[#6E5109]'
                                : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#9679DD]'
                          }`}
                        >
                          <span className="w-5 h-5 rounded-md bg-[#F2F6F6] text-[11px] font-extrabold text-[#52616B] inline-flex items-center justify-center shrink-0 uppercase">
                            {opt.id}
                          </span>
                          <span className="leading-snug">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {(isSolved || hasTriedWrong) && (
                    <p
                      className={`text-xs font-semibold leading-snug ${
                        isSolved ? 'text-[#116E67]' : 'text-[#8A5B06]'
                      }`}
                    >
                      {isSolved ? q.markSuccessText : q.markHintText}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Final Student Lesson Review (unlocked without blocking on optional legacy blitz) */}
      <Lesson3SequentialStage
        unlocked={true}
        completed={hasFinalFeedback || allBlitzSolved}
        testId="lesson3-complete-feedback-stage"
        lockHint=""
      >
      <section
        data-testid="lesson3-final-feedback-card"
        className="rounded-2xl bg-white border border-[#DFE9E7] p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MessageSquareHeart className="w-5 h-5 text-[#168E86] shrink-0" aria-hidden="true" />
            <div>
              <h3 className="font-display font-extrabold text-base sm:text-lg text-[#263D45]">
                Твоя итоговая оценка Урока 3
              </h3>
              <p className="text-xs text-[#4C656C]">
                Расскажи честно, как прошло занятие — это поможет сделать уроки ещё круче!
              </p>
            </div>
          </div>
          {(l3?.finalLessonFeedback?.updatedAt || feedbackSavedToast) && (
            <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#116E67]">
              <CheckCircle2 className="w-4 h-4" />
              <span>Отзыв сохранён</span>
            </span>
          )}
        </div>

        {/* 1-5 Star Rating */}
        <div className="space-y-1.5">
          <div className="text-xs font-bold text-[#263D45]">
            Насколько понравился Урок 3 (от 1 до 5)?
          </div>
          <div className="flex flex-wrap gap-2">
            {([1, 2, 3, 4, 5] as const).map((starVal) => {
              const active = rating >= starVal;
              return (
                <button
                  key={starVal}
                  type="button"
                  data-testid={`final-rating-${starVal}`}
                  onClick={() => {
                    setRating(starVal);
                    handleSaveFinalFeedback(starVal, likedMost, hardestPart);
                  }}
                  className={`min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#FFFDF4] border-[#F3C54A] text-[#7D5700]'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#667D82]'
                  }`}
                >
                  <Star
                    className={`w-4 h-4 ${
                      active ? 'text-[#D97706] fill-[#F3C54A]' : 'text-[#9EB2B6]'
                    }`}
                  />
                  <span className="tabular-nums">{starVal}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
          <div className="space-y-2">
            <label className="block font-extrabold text-[#263D45]">
              Что больше всего понравилось?
            </label>
            <div className="flex flex-wrap gap-1.5">
              {['Атака героя', 'Бонусы и декор', 'Панорама и музыка', 'Сборка Уровня 2'].map(
                (chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => {
                      setLikedMost(chip);
                      handleSaveFinalFeedback(rating, chip, hardestPart);
                    }}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                      likedMost === chip
                        ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#4C656C]'
                    }`}
                  >
                    {chip}
                  </button>
                ),
              )}
            </div>
            <input
              type="text"
              value={likedMost}
              onChange={(e) => setLikedMost(e.target.value)}
              onBlur={() => handleSaveFinalFeedback(rating, likedMost, hardestPart)}
              placeholder="Или напиши своими словами..."
              className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-xs text-[#263D45]"
            />
          </div>

          <div className="space-y-2">
            <label className="block font-extrabold text-[#263D45]">
              Что было самым трудным?
            </label>
            <div className="flex flex-wrap gap-1.5">
              {['Всё было понятно!', 'Убирать фон в PNG', 'Промпты и генерация', 'Сборка Уровня 2'].map(
                (chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => {
                      setHardestPart(chip);
                      handleSaveFinalFeedback(rating, likedMost, chip);
                    }}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                      hardestPart === chip
                        ? 'bg-[#F5F2FC] border-[#6E52B8] text-[#4B3687]'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#4C656C]'
                    }`}
                  >
                    {chip}
                  </button>
                ),
              )}
            </div>
            <input
              type="text"
              value={hardestPart}
              onChange={(e) => setHardestPart(e.target.value)}
              onBlur={() => handleSaveFinalFeedback(rating, likedMost, hardestPart)}
              placeholder="Если всё легко — так и напиши..."
              className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-xs text-[#263D45]"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            data-testid="save-final-lesson-feedback-btn"
            onClick={() => handleSaveFinalFeedback(rating, likedMost, hardestPart)}
            className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold cursor-pointer"
          >
            Сохранить итоговую оценку
          </button>
        </div>
      </section>
      </Lesson3SequentialStage>

      {/* Non-blocking Lesson 3 Designer Reflection, Teacher Summary & Actions */}
      <Lesson3SequentialStage
        unlocked={true}
        completed={hasFinalFeedback}
        testId="lesson3-complete-summary-stage"
        lockHint=""
      >
      <div className="space-y-5">
      {!reflectionDismissed && (
        <MarkReflectionCard
          project={project}
          trigger="level_completed"
          missionSummary={level2?.primaryGoal?.label}
          onUpdateProject={onUpdateProject}
          onDismiss={() => setReflectionDismissed(true)}
        />
      )}

      {/* Teacher Summary Accordion */}
      <Lesson3TeacherSummaryCard project={project} />

      {/* Actions */}
      <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {onStartLesson4 && (
            <button
              type="button"
              data-testid="lesson3-go-to-lesson4-btn"
              onClick={() => {
                soundFx.playSuccess();
                onStartLesson4();
              }}
              className="btn-game btn-game-primary min-h-[48px] px-6 py-2.5 text-sm whitespace-nowrap shrink-0 justify-center"
            >
              <span>Перейти к Уроку 4</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          )}
          <button
            type="button"
            data-testid="lesson3-finish-play-btn"
            onClick={() => {
              soundFx.playSuccess();
              if (onPlayFullGame) {
                onPlayFullGame();
              } else {
                setPlayModalOpen((v) => !v);
              }
            }}
            className="min-h-[48px] px-5 py-2.5 rounded-2xl border-2 border-[#20B5A7]/50 bg-[#EAF8F6] hover:bg-[#D8F2EE] text-[#116E67] font-display font-extrabold text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current shrink-0" />
            <span>{playModalOpen ? 'Скрыть игру' : 'Посмотреть свою игру'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              onContinueEditing();
            }}
            className="min-h-[46px] px-5 py-2 rounded-2xl border-2 border-[#20B5A7]/50 bg-white hover:bg-[#EAF8F6] text-[#116E67] font-display font-extrabold text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Wrench className="w-4 h-4 shrink-0" />
            <span>Продолжить улучшать</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              onGoToStudio();
            }}
            className="btn-game btn-game-ghost min-h-[46px] px-5 py-2 text-sm whitespace-nowrap shrink-0 justify-center"
          >
            <Home className="w-4 h-4 text-[#168E86] shrink-0" />
            <span>В мою студию</span>
          </button>
        </div>
      </div>
      </div>
      </Lesson3SequentialStage>

      {playModalOpen && (
        <div className="rounded-2xl border border-[#DFE9E7] bg-white p-4">
          <PlayPreviewStage
            project={project}
            activeLevelIndex={1}
            previewTarget="level"
            allowDebugToggles={false}
            defaultShowSafeZones={false}
          />
        </div>
      )}
    </div>
  );
}
