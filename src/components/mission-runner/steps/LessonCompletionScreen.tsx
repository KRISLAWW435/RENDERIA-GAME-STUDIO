import {
  CheckCircle2,
  Coins,
  Download,
  Home,
  Sparkles,
  Trophy,
  Wallet,
} from 'lucide-react';
import { LESSON2_MAX_COINS } from '../../../data/rewardsConfig';
import type { Project } from '../../../types/project';
import { getMission2CoinsEarned } from '../../../utils/lesson2MarkQuests';
import {
  buildProjectSummaryHighlights,
  getProjectEarnedCoinsForMission,
} from '../../../utils/projectStatus';
import { soundFx } from '../../../utils/soundFx';
import { getMarkSpriteKey } from '../../../utils/spriteAssets';
import { SpriteImage } from '../../common/SpriteImage';

interface LessonCompletionScreenProps {
  project: Project;
  missionId?: string;
  onContinueCreating: () => void;
  onGoToStudio: () => void;
  onExportZip?: () => void;
  variant?: 'modal' | 'embedded';
}

const LESSON_COMPLETION_COPY: Record<
  string,
  { badge: string; title: string; message: string; learnedNote: string }
> = {
  'mission-01': {
    badge: 'Урок завершён',
    title: 'Ты прошёл Урок 1!',
    message:
      'Отличная работа! Ты придумал мир и героя, собрал выразительный стартовый экран и запустил свой первый тестовый уровень.',
    learnedNote:
      'Ты научился планировать игру, выделять чистые зоны на обложке и проверять прозрачность спрайта.',
  },
  'mission-02': {
    badge: 'Урок завершён',
    title: 'Поздравляю! Урок 2 завершён',
    message:
      'Отличная работа! Ты создал свою первую игру и успешно завершил урок. Теперь ты можешь самостоятельно улучшать её, добавлять новые испытания и придумывать собственные уровни.',
    learnedNote:
      'Ты оживил героя, построил игровой маршрут с препятствиями и наградами, задал цель победы и проверил уровень в игре.',
  },
  'mission-03': {
    badge: 'Урок завершён',
    title: 'Урок 3 завершён!',
    message:
      'Отличная работа! Ты создал атаку героя, авторские платформу, бонус, декор, широкую панораму и собрал Уровень 2 с сюжетом.',
    learnedNote:
      'Ты научился проектировать собственный игровой мир, настраивать действия бонусов и проверять новый уровень в игре.',
  },
  'mission-04': {
    badge: 'Урок завершён',
    title: 'Твоя игра готова и выпущена!',
    message:
      'Поздравляем! Ты проверил уровни, добавил звук, прошёл испытания Марка, собрал полную игру и подготовил её к запуску и сохранению.',
    learnedNote:
      'Ты научился тестировать игру, исправлять ошибки, оформлять звук и собирать готовый релиз.',
  },
};

export function LessonCompletionScreen({
  project,
  missionId = 'mission-02',
  onContinueCreating,
  onGoToStudio,
  onExportZip,
  variant = 'embedded',
}: LessonCompletionScreenProps) {
  const copy =
    LESSON_COMPLETION_COPY[missionId] ?? LESSON_COMPLETION_COPY['mission-02'];
  const summary = buildProjectSummaryHighlights(project);
  const earnedLessonCoins =
    missionId === 'mission-02'
      ? getMission2CoinsEarned(project.coins)
      : getProjectEarnedCoinsForMission(project, missionId);

  const createdChips: string[] = [
    `Игра «${summary.gameTitle}»`,
    `Герой: ${summary.heroName}`,
    `Мир: ${summary.worldName}`,
  ];
  if (summary.platformsCount > 0) {
    createdChips.push(`Платформ: ${summary.platformsCount}`);
  }
  if (summary.collectiblesCount > 0) {
    createdChips.push(`Наград: ${summary.collectiblesCount}`);
  }
  if (summary.hazardsCount + summary.enemiesCount > 0) {
    createdChips.push(
      `Испытаний: ${summary.hazardsCount + summary.enemiesCount}`,
    );
  }

  return (
    <div
      data-testid="lesson-completion-screen"
      className={
        variant === 'modal'
          ? 'space-y-4'
          : 'rounded-3xl border-2 border-[#20B5A7]/50 bg-gradient-to-br from-[#EAF8F6] via-[#FFFDF7] to-[#F5F2FC] p-5 sm:p-6 space-y-5 shadow-sm'
      }
    >
      {/* Mark Header & Status */}
      <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4">
        <div className="w-20 h-20 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/40 overflow-hidden shrink-0 flex items-end justify-center shadow-xs">
          <SpriteImage
            spriteKey={getMarkSpriteKey('celebrating')}
            alt="Марк поздравляет с завершением урока"
            className="w-full h-full object-contain object-bottom animate-mark-pose"
          />
        </div>

        <div className="flex-1 min-w-0 text-center sm:text-left space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#20B5A7] text-white text-xs font-extrabold">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>{copy.badge}</span>
          </div>
          <h3 className="font-display font-extrabold text-xl sm:text-2xl text-[#263D45] leading-snug">
            {copy.title}
          </h3>
          <p className="text-xs sm:text-sm text-[#4C656C] leading-relaxed">
            {copy.message}
          </p>
        </div>
      </div>

      {/* Earned ReCoins Card */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="p-3.5 rounded-2xl bg-[#FFFDF4] border-2 border-[#F3C54A]/80 flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#FFF3CC] flex items-center justify-center shrink-0">
            <Coins className="w-6 h-6 text-[#D97706]" />
          </div>
          <div>
            <div className="text-[11px] font-bold text-[#7D5700]">
              Заработано за урок
            </div>
            <div className="font-display font-extrabold text-lg text-[#263D45] tabular-nums">
              {missionId === 'mission-02'
                ? `${earnedLessonCoins} / ${LESSON2_MAX_COINS} ReCoins`
                : `${earnedLessonCoins} ReCoins`}
            </div>
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#EAF8F6] flex items-center justify-center shrink-0">
            <Wallet className="w-6 h-6 text-[#168E86]" />
          </div>
          <div>
            <div className="text-[11px] font-bold text-[#667D82]">
              Всего в копилке
            </div>
            <div className="font-display font-extrabold text-lg text-[#168E86] tabular-nums">
              {project.coins.balance} ReCoins
            </div>
          </div>
        </div>
      </div>

      {/* What was built & learned */}
      <div className="p-4 rounded-2xl bg-white border border-[#DFE9E7] space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-extrabold text-[#263D45]">
          <Trophy className="w-4 h-4 text-[#D99B16] shrink-0" />
          <span>Что ты создал и чему научился:</span>
        </div>
        <p className="text-xs text-[#4C656C] leading-relaxed">{copy.learnedNote}</p>
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {createdChips.map((chip) => (
            <span
              key={chip}
              className="px-2.5 py-1 rounded-xl bg-[#F4F8F7] border border-[#DFE9E7] text-[11px] font-bold text-[#263D45]"
            >
              {chip}
            </span>
          ))}
        </div>
      </div>

      {/* Clear Two Main Actions + Optional ZIP */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
        <button
          type="button"
          data-testid="lesson-completion-to-studio-btn"
          onClick={() => {
            soundFx.playClick();
            onGoToStudio();
          }}
          className="btn-game btn-game-ghost min-h-[44px] px-4 py-2 text-xs sm:text-sm"
        >
          <Home className="w-4 h-4 text-[#168E86]" />
          <span>В мою студию</span>
        </button>

        <div className="flex flex-wrap items-center gap-2 ml-auto">
          {onExportZip && (
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                onExportZip();
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[#DFE9E7] bg-white hover:border-[#20B5A7] text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4 text-[#168E86]" />
              <span>Скачать ZIP</span>
            </button>
          )}

          <button
            type="button"
            data-testid="free-build-start-btn"
            onClick={() => {
              soundFx.playSuccess();
              onContinueCreating();
            }}
            className="btn-game btn-game-primary min-h-[44px] px-5 py-2 text-xs sm:text-sm"
          >
            <Sparkles className="w-4 h-4" />
            <span>Продолжить создавать</span>
          </button>
        </div>
      </div>
    </div>
  );
}
