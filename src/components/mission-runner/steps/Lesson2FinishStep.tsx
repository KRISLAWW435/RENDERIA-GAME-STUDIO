import {
  ArrowRight,
  CheckCircle2,
  Coins,
  Gamepad2,
  Home,
  Palette,
  Play,
  Sparkles,
  Target,
  Trophy,
  Wallet,
  Wrench,
} from 'lucide-react';
import { LESSON2_MAX_COINS } from '../../../data/rewardsConfig';
import { isMissionUnlocked } from '../../../storage/projectFactory';
import type { Project } from '../../../types/project';
import { getMission2CoinsEarned } from '../../../utils/lesson2MarkQuests';
import { buildProjectSummaryHighlights } from '../../../utils/projectStatus';
import { soundFx } from '../../../utils/soundFx';
import { getMarkSpriteKey } from '../../../utils/spriteAssets';
import { AssetBlobImage, SpriteImage } from '../../common/SpriteImage';

interface Lesson2FinishStepProps {
  project: Project;
  onPlayGame: () => void;
  onContinueEditing: () => void;
  onGoToStudio: () => void;
  onStartLesson3?: () => void;
}

export function Lesson2FinishStep({
  project,
  onPlayGame,
  onContinueEditing,
  onGoToStudio,
  onStartLesson3,
}: Lesson2FinishStepProps) {
  const lesson3Unlocked = isMissionUnlocked(project, 'mission-03');
  const summary = buildProjectSummaryHighlights(project);
  const earnedLessonCoins = getMission2CoinsEarned(project.coins);
  const heroRef =
    project.runnerGame.character.poses.idle ||
    project.runnerGame.character.idleFrames?.[0] ||
    project.runnerGame.character.lesson1HeroRef ||
    '';

  const statsChips: string[] = [];
  if (summary.platformsCount > 0) {
    statsChips.push(`Платформ: ${summary.platformsCount}`);
  }
  if (summary.collectiblesCount > 0) {
    statsChips.push(`Сокровищ: ${summary.collectiblesCount}`);
  }
  if (summary.hazardsCount > 0) {
    statsChips.push(`Препятствий: ${summary.hazardsCount}`);
  }
  if (summary.enemiesCount > 0) {
    statsChips.push(`Противников: ${summary.enemiesCount}`);
  }

  return (
    <div
      data-testid="lesson2-finish-step"
      className="rounded-3xl border-2 border-[#20B5A7]/50 bg-gradient-to-br from-[#EAF8F6] via-[#FFFDF7] to-[#F5F2FC] p-5 sm:p-7 space-y-6 shadow-sm"
    >
      {/* Celebratory Header with Mark */}
      <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4">
        <div className="w-24 h-24 rounded-2xl bg-white border-2 border-[#20B5A7]/40 overflow-hidden shrink-0 flex items-end justify-center shadow-xs">
          <SpriteImage
            spriteKey={getMarkSpriteKey('celebrating')}
            alt="Марк поздравляет с завершением Урока 2"
            className="w-full h-full object-contain object-bottom animate-mark-pose"
          />
        </div>

        <div className="flex-1 min-w-0 text-center sm:text-left space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#20B5A7] text-white text-xs font-extrabold">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>Урок завершён</span>
          </div>
          <h2 className="font-display font-extrabold text-2xl sm:text-3xl text-[#263D45] leading-snug">
            Твой первый уровень готов!
          </h2>
          <p className="text-sm text-[#263D45] leading-relaxed font-medium">
            Отличная работа! Ты оживил своего героя, придумал правила игры и построил собственный игровой уровень. Теперь у тебя есть настоящее игровое приключение! Поздравляю с завершением второго урока!
          </p>
        </div>
      </div>

      {/* ReCoins Earned & Wallet */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div className="p-4 rounded-2xl bg-[#FFFDF4] border-2 border-[#F3C54A]/85 flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-[#FFF3CC] flex items-center justify-center shrink-0">
            <Coins className="w-6 h-6 text-[#D97706]" />
          </div>
          <div>
            <div className="text-xs font-bold text-[#7D5700]">Заработано за Урок 2</div>
            <div
              data-testid="lesson2-finish-recoins"
              className="font-display font-extrabold text-xl text-[#263D45] tabular-nums"
            >
              {earnedLessonCoins} / {LESSON2_MAX_COINS} ReCoins
            </div>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-[#DFE9E7] flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-[#EAF8F6] flex items-center justify-center shrink-0">
            <Wallet className="w-6 h-6 text-[#168E86]" />
          </div>
          <div>
            <div className="text-xs font-bold text-[#667D82]">Всего в копилке студии</div>
            <div className="font-display font-extrabold text-xl text-[#168E86] tabular-nums">
              {project.coins.balance} ReCoins
            </div>
          </div>
        </div>
      </div>

      {/* Visual Results Summary Card */}
      <div
        data-testid="lesson2-finish-summary"
        className="p-4 sm:p-5 rounded-2xl bg-white border border-[#DFE9E7] space-y-4"
      >
        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#168E86]">
          <Trophy className="w-4 h-4 text-[#D99B16] shrink-0" />
          <span>Итоги твоей игры</span>
        </div>

        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4">
          <div className="w-20 h-20 rounded-2xl bg-[#F4FBF9] border border-[#C6E8E3] p-2 flex items-center justify-center shrink-0">
            {heroRef ? (
              heroRef.startsWith('blob:') ? (
                <AssetBlobImage
                  projectId={project.projectId}
                  assetId={heroRef.slice(5)}
                  alt={summary.heroName}
                  className="w-full h-full object-contain"
                />
              ) : (
                <SpriteImage
                  spriteKey={heroRef}
                  alt={summary.heroName}
                  className="w-full h-full object-contain"
                />
              )
            ) : (
              <Sparkles className="w-8 h-8 text-[#20B5A7]" />
            )}
          </div>

          <div className="flex-1 min-w-0 space-y-2.5 text-center sm:text-left">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <span className="font-display font-extrabold text-lg text-[#263D45] inline-flex items-center gap-1.5">
                <Gamepad2 className="w-4 h-4 text-[#20B5A7] shrink-0" />
                <span>{summary.gameTitle}</span>
              </span>
              <span className="px-2.5 py-0.5 rounded-lg bg-[#EAF8F6] text-[#168E86] text-xs font-bold">
                Герой: {summary.heroName}
              </span>
              <span className="px-2.5 py-0.5 rounded-lg bg-[#F4F8F7] border border-[#DFE9E7] text-[#263D45] text-xs font-bold">
                Мир: {summary.worldName}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <div className="px-3 py-2 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7] text-[#263D45]">
                <div className="text-[11px] font-bold text-[#667D82]">Уровень</div>
                <div className="font-extrabold truncate">{summary.levelName}</div>
              </div>
              <div className="px-3 py-2 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7] text-[#263D45]">
                <div className="text-[11px] font-bold text-[#667D82] flex items-center gap-1">
                  <Target className="w-3 h-3 text-[#20B5A7]" />
                  <span>Цель игры</span>
                </div>
                <div className="font-extrabold truncate">{summary.primaryGoalLabel}</div>
              </div>
              <div className="px-3 py-2 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7] text-[#263D45]">
                <div className="text-[11px] font-bold text-[#667D82] flex items-center gap-1">
                  <Palette className="w-3 h-3 text-[#9679DD]" />
                  <span>Оформление UI</span>
                </div>
                <div className="font-extrabold truncate">{summary.uiThemeName}</div>
              </div>
            </div>

            {statsChips.length > 0 && (
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5 pt-0.5">
                {statsChips.map((chip) => (
                  <span
                    key={chip}
                    className="px-2.5 py-1 rounded-xl bg-[#F4F8F7] border border-[#DFE9E7] text-[11px] font-bold text-[#263D45] tabular-nums"
                  >
                    {chip}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3 Clear Final Actions */}
      <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-between gap-3 pt-1">
        <button
          type="button"
          data-testid="lesson2-finish-play-btn"
          onClick={() => {
            soundFx.playSuccess();
            onPlayGame();
          }}
          className="btn-game btn-game-primary min-h-[50px] px-6 py-2.5 text-sm sm:text-base justify-center"
        >
          <Play className="w-4 h-4 fill-current shrink-0" />
          <span>Играть в свою игру</span>
        </button>

        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5">
          {lesson3Unlocked && onStartLesson3 && (
            <button
              type="button"
              data-testid="lesson2-finish-lesson3-btn"
              onClick={() => {
                soundFx.playSuccess();
                onStartLesson3();
              }}
              className="btn-game btn-game-lavender min-h-[48px] px-5 py-2 text-sm justify-center"
            >
              <span>Перейти к Уроку 3</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          )}

          <button
            type="button"
            data-testid="lesson2-finish-continue-btn"
            onClick={() => {
              soundFx.playClick();
              onContinueEditing();
            }}
            className="min-h-[48px] px-5 py-2 rounded-2xl border-2 border-[#20B5A7]/50 bg-white hover:bg-[#EAF8F6] text-[#116E67] font-display font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Wrench className="w-4 h-4 shrink-0" />
            <span>Продолжить улучшать игру</span>
          </button>

          <button
            type="button"
            data-testid="lesson2-finish-studio-btn"
            onClick={() => {
              soundFx.playClick();
              onGoToStudio();
            }}
            className="btn-game btn-game-ghost min-h-[48px] px-5 py-2 text-sm justify-center"
          >
            <Home className="w-4 h-4 text-[#168E86] shrink-0" />
            <span>Вернуться в мою студию</span>
          </button>
        </div>
      </div>
    </div>
  );
}
