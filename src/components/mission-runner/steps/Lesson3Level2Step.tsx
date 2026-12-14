import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Crown,
  FolderOpen,
  Layers,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  appendBuildEvent,
  ensureLesson3CampaignLevels,
  ensureLesson3Level2FromLevel1,
} from '../../../storage/projectFactory';
import type {
  DesignerReflectionTrigger,
  Lesson3QuestId,
  LibraryCategoryId,
  Project,
  RunnerLevelConfig,
  SaveStatus,
  TileCategory,
  TilemapCell,
} from '../../../types/project';
import { resolveEffectiveHeroConfig } from '../../../utils/heroConfig';
import { LESSON3_LEVEL2_QUESTS } from '../../../utils/lesson3Prompts';
import { resolveNormalizedMissionConfig } from '../../../utils/missionConstructor';
import { analyzePlatformerPassability } from '../../../utils/platformerPassability';
import { soundFx } from '../../../utils/soundFx';
import { getMarkSpriteKey } from '../../../utils/spriteAssets';
import { SpriteImage } from '../../common/SpriteImage';
import {
  CustomObjectCreatorModal,
  type CustomMaterialCategory,
} from '../../game-builder/CustomObjectCreatorModal';
import { TilemapEditor } from '../../game-builder/TilemapEditor';
import { UnifiedAssetLibraryModal } from '../../library/UnifiedAssetLibraryModal';
import { MarkReflectionCard } from '../MarkReflectionCard';

interface Lesson3Level2StepProps {
  project: Project;
  saveStatus?: SaveStatus;
  onSaveProjectNow?: () => Promise<void> | void;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
}

export function Lesson3Level2Step({
  project,
  saveStatus,
  onSaveProjectNow,
  onUpdateProject,
}: Lesson3Level2StepProps) {
  const l3 = project.missions?.['mission-03']?.lesson3;
  const level2 = project.runnerGame.levels[1];
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryCategory, setLibraryCategory] = useState<LibraryCategoryId>('platforms');
  const [customCreatorOpen, setCustomCreatorOpen] = useState(false);
  const [customCreatorCategory, setCustomCreatorCategory] =
    useState<CustomMaterialCategory>('block');
  const [externalBrush, setExternalBrush] = useState<{
    ref: string;
    category: TileCategory;
    kind: NonNullable<TilemapCell['kind']>;
    title: string;
    brushSpanCols?: number;
    nonce: number;
  } | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [activeReflectionTrigger, setActiveReflectionTrigger] =
    useState<DesignerReflectionTrigger | null>(null);
  const [dismissedReflections, setDismissedReflections] = useState<
    Record<string, boolean>
  >({});

  const savedReflectionTriggers = useMemo(
    () => new Set((project.designerReflections ?? []).map((r) => r.trigger)),
    [project.designerReflections],
  );

  const maybeOpenReflection = (trigger: DesignerReflectionTrigger) => {
    if (savedReflectionTriggers.has(trigger) || dismissedReflections[trigger]) return;
    setActiveReflectionTrigger((prev) => prev || trigger);
  };

  // Ensure Level 2 exists safely via deep clone of Level 1 without overwriting Level 1
  useEffect(() => {
    if (project.runnerGame.levels.length >= 2 && project.runnerGame.levels[1]) return;
    onUpdateProject((prev) => {
      if (prev.runnerGame.levels.length >= 2 && prev.runnerGame.levels[1]) {
        return prev;
      }
      const prevM3 = prev.missions['mission-03'] ?? {
        missionId: 'mission-03',
        status: 'in_progress' as const,
        steps: {},
      };
      const ensured = ensureLesson3Level2FromLevel1(prev.runnerGame, {
        panoramaRef: prevM3.lesson3?.customPanoramaRef,
        panoramaAspect: prevM3.lesson3?.customPanoramaAspect,
      });
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          levels: ensured,
        },
        missions: {
          ...prev.missions,
          'mission-03': {
            ...prevM3,
            lesson3: {
              ...(prevM3.lesson3 || {}),
              level2Created: true,
            },
          },
        },
      };
    });
  }, [onUpdateProject, project.runnerGame.levels]);

  const questEval = useMemo(() => {
    const cells = level2?.tilemap?.cells ?? [];
    const decorCells = level2?.tilemap?.decorCells ?? [];
    const customPlatformDone = Boolean(
      l3?.customPlatformRef
        ? cells.some((c) => c.ref === l3.customPlatformRef)
        : cells.some((c) => c.kind === 'solid' || c.category === 'platform'),
    );
    const customBonusDone = Boolean(
      l3?.customBonusRef
        ? cells.some((c) => c.ref === l3.customBonusRef)
        : cells.some((c) => c.kind === 'collectible'),
    );
    const customDecorDone = Boolean(
      l3?.customDecorRef
        ? decorCells.some((c) => c.ref === l3.customDecorRef) ||
            cells.some((c) => c.ref === l3.customDecorRef)
        : decorCells.length > 0 || cells.some((c) => c.kind === 'decor'),
    );
    const panoramaDone = Boolean(
      l3?.customPanoramaRef
        ? level2?.backgroundRef === l3.customPanoramaRef
        : level2?.backgroundScrollMode === 'panorama' || Boolean(level2?.backgroundRef),
    );
    const heroCfg = resolveEffectiveHeroConfig(project.runnerGame, 1);
    const passReport = level2?.tilemap
      ? analyzePlatformerPassability(level2.tilemap, level2, { gameplay: heroCfg })
      : null;
    const routeDone = Boolean(passReport?.portalReachable);
    const playtestDone = Boolean(l3?.level2Verified);

    const statusById: Record<Lesson3QuestId, boolean> = {
      l3_q1_platform: customPlatformDone,
      l3_q2_bonus: customBonusDone,
      l3_q3_decor: customDecorDone,
      l3_q4_panorama: panoramaDone,
      l3_q5_route: routeDone,
      l3_q6_playtest: playtestDone,
    };
    const completedIds = LESSON3_LEVEL2_QUESTS.filter((q) => statusById[q.id]).map(
      (q) => q.id,
    );
    const activeQuest =
      LESSON3_LEVEL2_QUESTS.find((q) => !statusById[q.id]) ??
      LESSON3_LEVEL2_QUESTS[LESSON3_LEVEL2_QUESTS.length - 1];

    return {
      statusById,
      completedIds,
      allCompleted: completedIds.length === LESSON3_LEVEL2_QUESTS.length,
      activeQuest,
      passReport,
    };
  }, [level2, l3, project.runnerGame]);

  const handleUpdateLevel2 = (
    patch: Partial<RunnerLevelConfig>,
    eventLabel?: string,
    eventDetail?: string,
  ) => {
    if (patch.primaryGoal) {
      maybeOpenReflection('mission_configured');
    } else if (patch.tilemap) {
      const prevCount = level2?.tilemap?.cells?.length ?? 0;
      const nextCount = patch.tilemap.cells?.length ?? 0;
      const interactivePlaced = (patch.tilemap.cells ?? []).filter(
        (c) =>
          c.kind === 'collectible' ||
          c.kind === 'enemy' ||
          c.kind === 'checkpoint',
      ).length;
      if (nextCount > prevCount && interactivePlaced >= 2) {
        maybeOpenReflection('objects_placed');
      }
    }
    onUpdateProject((prev) => {
      const nextLevels = prev.runnerGame.levels.map((lvl, idx) =>
        idx === 1 ? { ...lvl, ...patch } : lvl,
      );
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          levels: nextLevels,
        },
        ...(eventLabel
          ? { buildEvents: appendBuildEvent(prev.buildEvents, eventLabel, eventDetail || '') }
          : {}),
      };
    });
  };

  const handleCheckActiveQuest = () => {
    const q = questEval.activeQuest;
    const ok = questEval.statusById[q.id];
    if (ok) {
      soundFx.playSuccess();
      setFeedbackMsg(`Готово: «${q.title}»!`);
    } else {
      soundFx.playClick();
      setFeedbackMsg(q.hint);
    }
  };

  const handleAddBossLevel3 = () => {
    soundFx.playSuccess();
    onUpdateProject((prev) => ({
      ...prev,
      runnerGame: {
        ...prev.runnerGame,
        levels: ensureLesson3CampaignLevels(prev.runnerGame),
      },
      buildEvents: appendBuildEvent(
        prev.buildEvents,
        'Добавлен Уровень 3 · Арена босса',
        'Уровни 1 и 2 сохранены без изменений.',
      ),
    }));
  };

  if (!level2) {
    return (
      <div className="p-6 rounded-2xl border border-[#DFE9E7] bg-white text-sm text-[#4C656C]">
        Подготавливаем Уровень 2...
      </div>
    );
  }

  return (
    <div className="space-y-4" data-testid="lesson3-level2-step">
      {/* 1-Step-at-a-Time Guided Mark Quest Bar */}
      <div className="rounded-3xl border border-[#20B5A7]/45 bg-gradient-to-r from-[#F4FBF9] via-white to-[#F7F4FD] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-extrabold text-[#168E86]">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>
              Сборка Уровня 2 · Выполнено {questEval.completedIds.length} из{' '}
              {LESSON3_LEVEL2_QUESTS.length}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {LESSON3_LEVEL2_QUESTS.map((q) => {
              const done = questEval.statusById[q.id];
              const isCurrent = questEval.activeQuest.id === q.id && !questEval.allCompleted;
              return (
                <span
                  key={q.id}
                  title={q.title}
                  className={`w-7 h-7 rounded-lg text-xs font-extrabold flex items-center justify-center tabular-nums ${
                    done
                      ? 'bg-[#20B5A7] text-white'
                      : isCurrent
                        ? 'bg-[#6E52B8] text-white'
                        : 'bg-[#EEF4F3] text-[#667D82]'
                  }`}
                >
                  {done ? '✓' : q.order}
                </span>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3.5 rounded-2xl bg-white border border-[#DFE9E7] p-3.5">
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/30 overflow-hidden shrink-0 flex items-end justify-center">
            <SpriteImage
              spriteKey={getMarkSpriteKey(questEval.allCompleted ? 'celebrating' : 'explaining')}
              alt="Марк помогает собрать Уровень 2"
              className="w-full h-full object-contain object-bottom"
            />
          </div>

          <div className="flex-1 min-w-0 space-y-1">
            <div className="font-display font-extrabold text-sm sm:text-base text-[#263D45]">
              {questEval.allCompleted
                ? 'Уровень 2 собран и проверен!'
                : `Задание ${questEval.activeQuest.order}: ${questEval.activeQuest.title}`}
            </div>
            <p className="text-xs text-[#4C656C] leading-snug">
              {questEval.allCompleted
                ? 'Уровень 1 остался без изменений, а Уровень 2 полностью готов к игре!'
                : questEval.activeQuest.markPrompt}
            </p>
            {feedbackMsg && (
              <p className="text-xs font-bold text-[#168E86]">{feedbackMsg}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!questEval.allCompleted && (
              <button
                type="button"
                onClick={handleCheckActiveQuest}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer"
              >
                Проверить шаг
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setLibraryCategory('platforms');
                setLibraryOpen(true);
              }}
              className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5 text-[#168E86]" />
              <span>Библиотека</span>
            </button>

            {questEval.allCompleted && project.runnerGame.levels.length < 3 && (
              <button
                type="button"
                onClick={handleAddBossLevel3}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-[#9679DD]/50 bg-[#F5F2FC] hover:bg-[#EAE2FB] text-xs font-extrabold text-[#6E52B8] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Crown className="w-3.5 h-3.5" />
                <span>Добавить Уровень 3 (Босс)</span>
              </button>
            )}
          </div>
        </div>

        {/* Quick-Apply Created Custom Assets Strip */}
        {(l3?.customPlatformRef || l3?.customBonusRef || l3?.customDecorRef || l3?.customPanoramaRef) && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-[#667D82]">Твои новинки:</span>
            {l3?.customPlatformRef && (
              <button
                type="button"
                onClick={() => {
                  const assetMeta = project.assets.find(
                    (a) => `blob:${a.assetId}` === l3.customPlatformRef,
                  );
                  const spanCols =
                    assetMeta?.spanCols ||
                    assetMeta?.widthCells ||
                    (l3.customPlatformSize === '3x1' ? 3 : l3.customPlatformSize === '2x1' ? 2 : 1);
                  setExternalBrush({
                    ref: l3.customPlatformRef!,
                    category: 'platform',
                    kind: 'solid',
                    title: assetMeta?.label || 'Моя платформа',
                    brushSpanCols: spanCols,
                    nonce: Date.now(),
                  });
                }}
                className="min-h-[34px] px-3 py-1 rounded-lg border border-[#DFE9E7] bg-white hover:border-[#20B5A7] font-bold text-[#263D45] cursor-pointer"
              >
                Взять свою платформу
              </button>
            )}
            {l3?.customBonusRef && (
              <button
                type="button"
                onClick={() =>
                  setExternalBrush({
                    ref: l3.customBonusRef!,
                    category: 'object',
                    kind: 'collectible',
                    title: 'Мой бонус',
                    nonce: Date.now(),
                  })
                }
                className="min-h-[34px] px-3 py-1 rounded-lg border border-[#DFE9E7] bg-white hover:border-[#20B5A7] font-bold text-[#263D45] cursor-pointer"
              >
                Взять свой бонус
              </button>
            )}
            {l3?.customDecorRef && (
              <button
                type="button"
                onClick={() =>
                  setExternalBrush({
                    ref: l3.customDecorRef!,
                    category: 'decor',
                    kind: 'decor',
                    title: 'Мой декор',
                    nonce: Date.now(),
                  })
                }
                className="min-h-[34px] px-3 py-1 rounded-lg border border-[#DFE9E7] bg-white hover:border-[#20B5A7] font-bold text-[#263D45] cursor-pointer"
              >
                Взять свой декор
              </button>
            )}
            {l3?.customPanoramaRef && level2.backgroundRef !== l3.customPanoramaRef && (
              <button
                type="button"
                onClick={() =>
                  handleUpdateLevel2({
                    backgroundRef: l3.customPanoramaRef,
                    backgroundScrollMode: 'panorama',
                    panoramicAspectPreset: l3.customPanoramaAspect || '4:1',
                  })
                }
                className="min-h-[34px] px-3 py-1 rounded-lg border border-[#9679DD]/50 bg-[#F5F2FC] font-bold text-[#6E52B8] cursor-pointer"
              >
                Поставить свою панораму фоном
              </button>
            )}
          </div>
        )}
      </div>

      {/* Non-blocking single-question Mark reflection card */}
      {activeReflectionTrigger && (
        <MarkReflectionCard
          project={project}
          trigger={activeReflectionTrigger}
          missionSummary={
            resolveNormalizedMissionConfig(level2, project.runnerGame.gameRules)
              .label
          }
          onUpdateProject={onUpdateProject}
          onDismiss={() => {
            setDismissedReflections((prev) => ({
              ...prev,
              [activeReflectionTrigger]: true,
            }));
            setActiveReflectionTrigger(null);
          }}
        />
      )}

      {/* Embedded TilemapEditor Locked to Level 2 (preserves Level 1) */}
      <div className="rounded-3xl border border-[#DFE9E7] bg-white p-2 sm:p-3">
        <div className="px-2 pb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#667D82]">
          <span className="inline-flex items-center gap-1.5 font-bold text-[#263D45]">
            <Layers className="w-4 h-4 text-[#168E86]" />
            <span>Редактируешь: {level2.name} (Уровень 1 надёжно сохранён)</span>
          </span>
          {questEval.allCompleted ? (
            <span className="inline-flex items-center gap-1 font-bold text-[#168E86]">
              <CheckCircle2 className="w-4 h-4" />
              <span>Уровень 2 проверен</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-[#667D82]">
              <Sparkles className="w-3.5 h-3.5 text-[#6E52B8]" />
              <span>Запусти игру в редакторе и пройди уровень с атакой</span>
            </span>
          )}
        </div>

        <TilemapEditor
          project={project}
          level={level2}
          levelIndex={1}
          onUpdateLevel={handleUpdateLevel2}
          onUpdateProject={onUpdateProject}
          saveStatus={saveStatus}
          onSaveRequest={onSaveProjectNow}
          externalBrushSelection={externalBrush}
          onOpenAssetLibrary={(cat) => {
            setLibraryCategory(cat);
            setLibraryOpen(true);
          }}
          onOpenCustomCreator={(cat) => {
            setCustomCreatorCategory(cat || 'block');
            setCustomCreatorOpen(true);
          }}
          onPlayTested={() => {
            maybeOpenReflection('first_playtest');
          }}
          onPlayProgressExtra={(info) => {
            if (info.completed) {
              if (
                !savedReflectionTriggers.has('level_completed') &&
                !dismissedReflections.level_completed
              ) {
                setActiveReflectionTrigger('level_completed');
              }
            }
            if (!info.completed && !info.attacked) return;
            onUpdateProject((prev) => {
              const prevM3 = prev.missions['mission-03'] ?? {
                missionId: 'mission-03',
                status: 'in_progress' as const,
                steps: {},
              };
              const prevL3 = prevM3.lesson3 || {};
              const nextVerified = Boolean(prevL3.level2Verified || info.completed);
              const nextAttackTested = Boolean(
                prevL3.attackTestedInSandbox || info.attacked,
              );
              if (
                nextVerified === Boolean(prevL3.level2Verified) &&
                nextAttackTested === Boolean(prevL3.attackTestedInSandbox)
              ) {
                return prev;
              }
              return {
                ...prev,
                missions: {
                  ...prev.missions,
                  'mission-03': {
                    ...prevM3,
                    lesson3: {
                      ...prevL3,
                      level2Verified: nextVerified,
                      attackTestedInSandbox: nextAttackTested,
                    },
                  },
                },
              };
            });
          }}
        />
      </div>

      <CustomObjectCreatorModal
        isOpen={customCreatorOpen}
        project={project}
        worldTitle={project.gameBrief.world || 'Игровой мир'}
        initialCategory={customCreatorCategory}
        onClose={() => setCustomCreatorOpen(false)}
        onCreated={({ ref, assetRecord, backupRecord, category, collectibleEffect, enemyProfile }) => {
          const tileCategory: TileCategory =
            category === 'block'
              ? 'platform'
              : category === 'decor'
                ? 'decor'
                : 'object';
          const tileKind: TilemapCell['kind'] =
            category === 'block'
              ? 'solid'
              : category === 'decor'
                ? 'decor'
                : category === 'collectible'
                  ? 'collectible'
                  : category === 'enemy'
                    ? 'enemy'
                    : 'hazard';
          onUpdateProject((prev) => ({
            ...prev,
            assets: backupRecord ? [assetRecord, backupRecord, ...prev.assets] : [assetRecord, ...prev.assets],
            runnerGame: {
              ...prev.runnerGame,
              objectSettings: {
                ...(prev.runnerGame.objectSettings ?? {}),
                [ref]: {
                  ...(prev.runnerGame.objectSettings?.[ref] ?? {}),
                  title: assetRecord.label,
                  visualScale: assetRecord.visualScale ?? 1,
                  visualOffsetX: assetRecord.visualOffsetX ?? 0,
                  visualOffsetY: assetRecord.visualOffsetY ?? 0,
                  surfaceOffsetPx: assetRecord.surfaceOffsetPx ?? 0,
                  ...(assetRecord.decorPlacement ? { decorPlacement: assetRecord.decorPlacement } : {}),
                  ...(collectibleEffect ? { effect: collectibleEffect } : {}),
                  ...(enemyProfile ? { enemyConfig: enemyProfile } : {}),
                },
              },
            },
          }));
          setExternalBrush({
            ref,
            category: tileCategory,
            kind: tileKind,
            title: assetRecord.label,
            brushSpanCols:
              tileKind === 'solid' ? assetRecord.spanCols || assetRecord.widthCells || 1 : undefined,
            nonce: Date.now(),
          });
        }}
      />

      <UnifiedAssetLibraryModal
        isOpen={libraryOpen}
        project={project}
        initialCategory={libraryCategory}
        selectionMode
        selectionButtonLabel="Взять на Уровень 2"
        onClose={() => setLibraryOpen(false)}
        onSelectEntry={({ ref, assetRecord, entry }) => {
          setLibraryOpen(false);
          if (entry.category === 'backgrounds') {
            handleUpdateLevel2({
              backgroundRef: ref,
              backgroundScrollMode: entry.aspectPreset ? 'panorama' : level2.backgroundScrollMode,
              ...(entry.aspectPreset ? { panoramicAspectPreset: entry.aspectPreset } : {}),
            });
            return;
          }
          onUpdateProject((prev) => ({
            ...prev,
            assets: assetRecord
              ? [assetRecord, ...prev.assets.filter((a) => a.assetId !== assetRecord.assetId)]
              : prev.assets,
            runnerGame: {
              ...prev.runnerGame,
              objectSettings: {
                ...(prev.runnerGame.objectSettings ?? {}),
                [ref]: {
                  ...(prev.runnerGame.objectSettings?.[ref] ?? {}),
                  title: entry.title,
                  ...(entry.collectibleEffect ? { effect: entry.collectibleEffect } : {}),
                },
              },
            },
          }));
          if (entry.category === 'platforms') {
            const spanCols =
              entry.spanCols ||
              entry.widthCells ||
              assetRecord?.spanCols ||
              assetRecord?.widthCells ||
              (entry.platformSize === '3x1' ? 3 : entry.platformSize === '2x1' ? 2 : 1);
            setExternalBrush({
              ref,
              category: 'platform',
              kind: 'solid',
              title: entry.title,
              brushSpanCols: spanCols,
              nonce: Date.now(),
            });
          } else if (entry.category === 'bonuses') {
            setExternalBrush({ ref, category: 'object', kind: 'collectible', title: entry.title, nonce: Date.now() });
          } else if (entry.category === 'decorations') {
            setExternalBrush({ ref, category: 'decor', kind: 'decor', title: entry.title, nonce: Date.now() });
          } else if (entry.category === 'enemies') {
            setExternalBrush({ ref, category: 'object', kind: 'enemy', title: entry.title, nonce: Date.now() });
          }
        }}
      />
    </div>
  );
}
