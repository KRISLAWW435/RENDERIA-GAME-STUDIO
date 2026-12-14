import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  Gamepad2,
  Home,
  Play,
  Sparkles,
  Trophy,
  Wrench,
} from 'lucide-react';
import {
  awardCoinsIdempotent,
  unlockAchievementOnce,
} from '../../../storage/projectFactory';
import type { Project } from '../../../types/project';
import { SUPPORTED_BONUS_EFFECTS } from '../../../utils/lesson3Prompts';
import { soundFx } from '../../../utils/soundFx';
import { getMarkSpriteKey } from '../../../utils/spriteAssets';
import { AssetBlobImage, SpriteImage } from '../../common/SpriteImage';
import { PlayPreviewStage } from '../../game-builder/PlayPreviewStage';
import { MarkReflectionCard } from '../MarkReflectionCard';

interface Lesson3CompleteStepProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onContinueEditing: () => void;
  onGoToStudio: () => void;
  onPlayFullGame?: () => void;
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
}: Lesson3CompleteStepProps) {
  const [playModalOpen, setPlayModalOpen] = useState(false);
  const [reflectionDismissed, setReflectionDismissed] = useState(false);
  const l3 = project.missions?.['mission-03']?.lesson3;
  const level2 = project.runnerGame.levels[1];

  // Idempotently finalize Lesson 3 completion + award +20 ReCoins + level-master badge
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
        prev.coins.transactions.some((t) => t.idempotencyKey === 'lesson3-complete-reward');
      if (alreadyDone) return prev;

      const now = new Date().toISOString();
      const nextCoins = awardCoinsIdempotent(
        prev.coins,
        20,
        'Завершение Урока 3 · Свой игровой мир и Уровень 2',
        'lesson3-complete-reward',
        'mission-03',
        'm3-s7-complete',
      );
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
        coins: nextCoins,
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
              +20 ReCoins · «Мастер уровней»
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
                ? project.runnerGame.introStory.text
                : 'Уровень 2 готов к игре и сохраняет Уровень 1'}
            </p>
          </div>
        </div>
      </div>

      {/* Non-blocking Lesson 3 Designer Reflection */}
      {!reflectionDismissed && (
        <MarkReflectionCard
          project={project}
          trigger="level_completed"
          missionSummary={level2?.primaryGoal?.label}
          onUpdateProject={onUpdateProject}
          onDismiss={() => setReflectionDismissed(true)}
        />
      )}

      {/* Actions */}
      <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-between gap-3">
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
          className="btn-game btn-game-primary min-h-[48px] px-6 py-2.5 text-sm whitespace-nowrap shrink-0 justify-center"
        >
          <Play className="w-4 h-4 fill-current shrink-0" />
          <span>{playModalOpen ? 'Скрыть игру' : 'Посмотреть свою игру'}</span>
        </button>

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
