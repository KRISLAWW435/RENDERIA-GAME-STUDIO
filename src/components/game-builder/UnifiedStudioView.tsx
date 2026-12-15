import { useMemo, useState, type ReactNode } from 'react';
import {
  ChevronDown,
  Layers,
  Palette,
  ShieldCheck,
  Skull,
  Sparkles,
  User,
} from 'lucide-react';
import {
  appendBuildEvent,
  unlockAchievementOnce,
} from '../../storage/projectFactory';
import type {
  AssetPurpose,
  EnemyAttackType,
  LibraryCategoryId,
  Project,
  RunnerLevelConfig,
  SaveStatus,
  TileCategory,
  TilemapCell,
} from '../../types/project';
import { BUILTIN_ENEMY_CATALOG, resolveConfiguredEnemyProfile } from '../../utils/enemyCatalog';
import { clampHeroGameplayConfig, resolveEffectiveHeroConfig } from '../../utils/heroConfig';
import { syncLesson2QuestIntegrity } from '../../utils/lesson2MarkQuests';
import { isLesson2Completed } from '../../utils/projectStatus';
import { getWorldTitle, inferThemeIdFromWorld } from '../../utils/levelEditorLibrary';
import { soundFx } from '../../utils/soundFx';
import { GameRulesStep } from '../mission-runner/steps/GameRulesStep';
import {
  CustomObjectCreatorModal,
  type CustomMaterialCategory,
} from './CustomObjectCreatorModal';
import { clampCharacterScale } from '../common/CharacterScaleControl';
import { UnifiedAssetLibraryModal } from '../library/UnifiedAssetLibraryModal';
import { TilemapEditor } from './TilemapEditor';
import { EnemyStudioPanel } from './panels/EnemyStudioPanel';
import { GameUiStudioPanel } from './panels/GameUiStudioPanel';
import { HeroStudioPanel } from './panels/HeroStudioPanel';

export type StudioSectionTab = 'level' | 'hero' | 'enemies' | 'rules' | 'ui-theme';

export type StudioMode = 'lesson2-basic' | 'lesson3-full' | 'builder-studio';

interface UnifiedStudioViewProps {
  project: Project;
  saveStatus?: SaveStatus;
  onSaveProjectNow?: () => Promise<void> | void;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  activeLevelIdx: number;
  onActiveLevelChange: (idx: number) => void;
  mode: StudioMode;
  lesson2Stage?: 'game-setup' | 'level-build' | 'items-hazards' | 'finish-play';
  rasterUrls?: Record<string, string>;
  initialTab?: StudioSectionTab;
  levelManagerBar?: ReactNode;
  worldCustomizeDrawer?: ReactNode;
  alphaWarningBanner?: ReactNode;
  onUploadCustomTile?: (
    file: File,
    category: TileCategory,
    purposeOverride?: AssetPurpose,
  ) => Promise<string | null>;
  onLevelEdited?: () => void;
  onPlayTestRequest?: () => void;
  onPlayTested?: () => void;
  onLevelCompleted?: () => void;
  onOpenSpriteCutter?: () => void;
  onContinueCreating?: () => void;
  onGoToStudio?: () => void;
  onLesson2CompletedGoToStep8?: () => void;
}

const STUDIO_TABS: Array<{
  id: StudioSectionTab;
  label: string;
  shortDesc: string;
  icon: typeof Layers;
}> = [
  { id: 'level', label: '1. Уровень', shortDesc: 'Сетка, платформы и объекты', icon: Layers },
  { id: 'hero', label: '2. Герой', shortDesc: 'Размер, бег, прыжок и атака', icon: User },
  { id: 'enemies', label: '3. Противники', shortDesc: 'Обычные, усиленные и боссы', icon: Skull },
  { id: 'rules', label: '4. Правила игры', shortDesc: 'Цель уровня, жизни и бонусы', icon: ShieldCheck },
  { id: 'ui-theme', label: '5. Интерфейс игры', shortDesc: 'Темы HUD, монеты, пауза и победа', icon: Palette },
];

export function UnifiedStudioView({
  project,
  saveStatus,
  onSaveProjectNow,
  onUpdateProject,
  activeLevelIdx,
  onActiveLevelChange,
  mode,
  lesson2Stage,
  rasterUrls,
  initialTab = 'level',
  levelManagerBar,
  worldCustomizeDrawer,
  alphaWarningBanner,
  onUploadCustomTile,
  onLevelEdited,
  onPlayTestRequest,
  onPlayTested,
  onLevelCompleted,
  onOpenSpriteCutter,
  onContinueCreating,
  onGoToStudio,
  onLesson2CompletedGoToStep8,
}: UnifiedStudioViewProps) {
  const isLesson2 = mode === 'lesson2-basic';
  const lesson2Done = isLesson2 && isLesson2Completed(project);
  const [activeTab, setActiveTab] = useState<StudioSectionTab>(() =>
    isLesson2 ? 'level' : initialTab,
  );
  const [worldDrawerOpen, setWorldDrawerOpen] = useState(false);
  const [fullscreenNonce, setFullscreenNonce] = useState(0);

  const [creatorOpen, setCreatorOpen] = useState(false);
  const [creatorCategory, setCreatorCategory] = useState<CustomMaterialCategory>('block');
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryCategory, setLibraryCategory] = useState<LibraryCategoryId>('platforms');
  const [externalBrush, setExternalBrush] = useState<{
    ref: string;
    category: TileCategory;
    kind: NonNullable<TilemapCell['kind']>;
    title: string;
    brushSpanCols?: number;
    nonce: number;
  } | null>(null);

  const cfg = project.runnerGame;
  const safeLevelIdx = Math.min(Math.max(0, activeLevelIdx), Math.max(0, cfg.levels.length - 1));
  const currentLevel = cfg.levels[safeLevelIdx] ?? cfg.levels[0];

  const effectiveTab: StudioSectionTab = isLesson2 ? 'level' : activeTab;

  const visibleTabs = useMemo(
    () =>
      isLesson2
        ? STUDIO_TABS.filter((tab) => tab.id === 'level')
        : STUDIO_TABS,
    [isLesson2],
  );

  const worldTitle = useMemo(() => {
    const theme = currentLevel?.themeId || inferThemeIdFromWorld(project.gameBrief.world, 'forest');
    return getWorldTitle(theme, project.gameBrief.isCustomWorld ? project.gameBrief.world : undefined);
  }, [currentLevel?.themeId, project.gameBrief.isCustomWorld, project.gameBrief.world]);

  if (!currentLevel) return null;

  const updateCurrentLevel = (
    patch: Partial<RunnerLevelConfig>,
    eventLabel?: string,
    eventDetail?: string,
  ) => {
    onUpdateProject((prev) => {
      const nextLevels = prev.runnerGame.levels.map((lvl, i) =>
        i === safeLevelIdx ? { ...lvl, ...patch } : lvl,
      );
      let nextAch = prev.achievements;
      if (nextLevels.length >= 3) {
        const distinctBgs = new Set(nextLevels.map((l) => l.backgroundRef));
        if (distinctBgs.size >= 3) {
          nextAch = unlockAchievementOnce(nextAch, 'level-master', 'mission-03');
        }
      }
      const nextProject: Project = {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          levels: nextLevels,
        },
        achievements: nextAch,
        buildEvents:
          eventLabel && eventDetail
            ? appendBuildEvent(prev.buildEvents, eventLabel, eventDetail)
            : prev.buildEvents,
      };
      if (!isLesson2) return nextProject;
      const syncedQuests = syncLesson2QuestIntegrity(nextProject);
      const shouldFlagFreeBuildRetest = Boolean(
        syncedQuests.freeBuildUnlocked && (patch.tilemap || patch.primaryGoal),
      );
      const prevM2 = nextProject.missions['mission-02'] ?? {
        missionId: 'mission-02',
        status: 'in_progress' as const,
        steps: {},
      };
      return {
        ...nextProject,
        missions: {
          ...nextProject.missions,
          'mission-02': {
            ...prevM2,
            lesson2Quests: shouldFlagFreeBuildRetest
              ? { ...syncedQuests, freeBuildNeedsRetest: true }
              : syncedQuests,
          },
        },
      };
    });
    onLevelEdited?.();
  };

  const openCreatorModal = (cat: CustomMaterialCategory = 'collectible') => {
    setCreatorCategory(cat);
    setCreatorOpen(true);
  };

  const handlePlaceEnemyOnLevel = (ref: string, title: string) => {
    setExternalBrush({
      ref,
      category: 'object',
      kind: 'enemy',
      title,
      nonce: Date.now(),
    });
    setActiveTab('level');
  };

  return (
    <div className="space-y-3" data-testid="unified-studio-root">
      {/* Lesson 2 Clear Step 6 Start Screen / Instruction Banner */}
      {isLesson2 && (
        <div
          data-testid="lesson2-step6-intro"
          className="p-4 sm:p-5 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/45 space-y-3.5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <Sparkles className="w-5 h-5 text-[#168E86] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="font-display font-extrabold text-sm sm:text-base text-[#1B3A40] leading-snug">
                  {lesson2Done
                    ? 'Урок завершён · Режим свободного строительства'
                    : lesson2Stage === 'items-hazards'
                      ? 'Добавь сокровища и простые преграды!'
                      : 'Построй свой первый игровой маршрут!'}
                </h3>
                <p className="text-xs sm:text-sm font-medium text-[#264D53] leading-relaxed">
                  {lesson2Done
                    ? 'Обязательные задания урока уже выполнены! Теперь можно свободно развивать игру, добавлять новые испытания и придумывать уровни.'
                    : lesson2Stage === 'items-hazards'
                      ? 'Размести на маршруте монетки и до 3 простых препятствий, а затем нажми «Тест игры», чтобы проверить весь путь.'
                      : 'Создай путь от старта до финиша. Размести платформы, добавь несколько препятствий и проверь, сможет ли твой герой пройти весь маршрут.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setActiveTab('level');
                setFullscreenNonce((n) => n + 1);
              }}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 shadow-xs"
            >
              <span>Открыть редактор на весь экран</span>
            </button>
          </div>

          {!lesson2Done && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                <div className="px-3 py-2 rounded-xl bg-white/90 border border-[#20B5A7]/25 text-[#263D45]">
                  <strong className="text-[#168E86]">Что делаем:</strong> строим путь из платформ разной высоты и длины от старта до портала.
                </div>
                <div className="px-3 py-2 rounded-xl bg-white/90 border border-[#20B5A7]/25 text-[#263D45]">
                  <strong className="text-[#168E86]">Зачем:</strong> герой проверит прыжки по твоему маршруту в реальной игре.
                </div>
                <div className="px-3 py-2 rounded-xl bg-white/90 border border-[#20B5A7]/25 text-[#263D45]">
                  <strong className="text-[#168E86]">С чего начать:</strong> выбери платформу справа и рисуй «Кистью» или двигай блоки «Выбором».
                </div>
              </div>

              <ol className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  '1. Старт.',
                  '2. Платформы и препятствия.',
                  '3. Финишный портал.',
                  '4. Проверка игры.',
                ].map((stepLabel) => (
                  <li
                    key={stepLabel}
                    className="px-3 py-2 rounded-xl bg-white/85 border border-[#20B5A7]/30 text-xs font-extrabold text-[#1B3A40] leading-tight"
                  >
                    {stepLabel}
                  </li>
                ))}
              </ol>
            </>
          )}
        </div>
      )}

      {/* Single Unified Studio Switcher (Hidden in streamlined Lesson 2 where only Level Editor is active) */}
      {visibleTabs.length > 1 && (
        <div className="bg-white rounded-2xl border border-[#DFE9E7] p-2 flex flex-wrap items-center justify-between gap-2 shadow-2xs">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="tablist"
            aria-label="Разделы студии игры"
          >
            {visibleTabs.map((tab) => {
              const Icon = tab.icon;
              const active = effectiveTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-studio-tab={tab.id}
                  onClick={() => {
                    soundFx.playClick();
                    setActiveTab(tab.id);
                  }}
                  className={`min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer transition-all whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#20B5A7] border-[#20B5A7] text-white shadow-xs'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="hidden lg:flex items-center gap-2 pr-2 text-[11px] font-semibold text-[#667D82]">
            <span>
              {visibleTabs.find((t) => t.id === effectiveTab)?.shortDesc}
            </span>
          </div>
        </div>
      )}

      {/* SECTION 1: LEVEL EDITOR (Kept mounted across tab switches so tilemap/scroll/undo never reset!) */}
      <div className={effectiveTab === 'level' ? 'block space-y-3' : 'hidden'}>
        {!isLesson2 && levelManagerBar}

        <TilemapEditor
          project={project}
          level={currentLevel}
          levelIndex={safeLevelIdx}
          onSelectLevelIndex={onActiveLevelChange}
          onUpdateLevel={(patch, label, detail) => updateCurrentLevel(patch, label, detail)}
          onUpdateLives={(lives) =>
            onUpdateProject((prev) => ({
              ...prev,
              runnerGame: {
                ...prev.runnerGame,
                lives,
                character: {
                  ...prev.runnerGame.character,
                  gameplay: clampHeroGameplayConfig(
                    {
                      ...(prev.runnerGame.character.gameplay || {}),
                      maxHp: lives,
                    },
                    lives,
                  ),
                },
              },
            }))
          }
          onUpdateHeroConfig={(patch) =>
            onUpdateProject((prev) => {
              const prevLevels = prev.runnerGame.levels;
              const targetLevel = prevLevels[safeLevelIdx] ?? prevLevels[0];
              const ts = targetLevel?.tilemap?.tileSize || 45;
              const nextScale =
                patch.scale !== undefined
                  ? clampCharacterScale(patch.scale)
                  : prev.runnerGame.character.scale;
              const nextGameplay = patch.gameplay
                ? clampHeroGameplayConfig(
                    {
                      ...(prev.runnerGame.character.gameplay || {}),
                      ...patch.gameplay,
                    },
                    prev.runnerGame.lives,
                    ts,
                    targetLevel?.tilemap,
                  )
                : prev.runnerGame.character.gameplay;
              const nextLives =
                nextGameplay && patch.gameplay?.maxHp !== undefined
                  ? nextGameplay.maxHp
                  : prev.runnerGame.lives;
              const nextLevels =
                nextGameplay && targetLevel?.tilemap
                  ? prevLevels.map((lvl, idx) =>
                      idx === safeLevelIdx && lvl.tilemap
                        ? {
                            ...lvl,
                            tilemap: {
                              ...lvl.tilemap,
                              moveSpeedPxSec: nextGameplay.moveSpeedPxSec,
                              jumpVelocityPxSec: nextGameplay.jumpVelocityPxSec,
                            },
                          }
                        : lvl,
                    )
                  : prevLevels;
              return {
                ...prev,
                runnerGame: {
                  ...prev.runnerGame,
                  lives: nextLives,
                  levels: nextLevels,
                  character: {
                    ...prev.runnerGame.character,
                    scale: nextScale,
                    gameplay: nextGameplay,
                  },
                },
              };
            })
          }
          onUploadCustomTile={onUploadCustomTile}
          onOpenCustomCreator={openCreatorModal}
          onOpenAssetLibrary={(cat) => {
            setLibraryCategory(cat);
            setLibraryOpen(true);
          }}
          externalBrushSelection={externalBrush}
          simplifiedLesson2={isLesson2}
          lesson2Focus={lesson2Stage}
          defaultFullscreen={isLesson2 && lesson2Stage === 'level-build'}
          fullscreenRequestNonce={fullscreenNonce}
          hideBackButtonInFullscreen={false}
          onPlayTestRequest={onPlayTestRequest}
          onPlayTested={onPlayTested}
          onLevelCompleted={onLevelCompleted}
          saveStatus={saveStatus}
          onSaveRequest={() => {
            onLevelEdited?.();
            return onSaveProjectNow?.();
          }}
          onUpdateProject={onUpdateProject}
          onOpenUiTheme={() => setActiveTab('ui-theme')}
          onContinueCreating={onContinueCreating}
          onGoToStudio={onGoToStudio}
          onLesson2CompletedGoToStep8={onLesson2CompletedGoToStep8}
        />

        {alphaWarningBanner}

        {worldCustomizeDrawer && (
          <div className="rounded-2xl border border-[#DFE9E7] bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => setWorldDrawerOpen((v) => !v)}
              className="w-full px-4 py-3 bg-[#F8FBFA] flex items-center justify-between gap-2 text-xs font-extrabold text-[#4C656C] cursor-pointer"
            >
              <span>Оформление мира (фон неба, тема и вид портала)</span>
              <ChevronDown
                className={`w-4 h-4 text-[#667D82] transition-transform ${
                  worldDrawerOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
            {worldDrawerOpen && (
              <div className="p-4 border-t border-[#EDF3F2] space-y-4">
                {worldCustomizeDrawer}
              </div>
            )}
          </div>
        )}
      </div>

      {/* SECTION 2: HERO */}
      {effectiveTab === 'hero' && (
        <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-3 sm:p-4">
          <HeroStudioPanel
            project={project}
            activeLevelIndex={safeLevelIdx}
            onUpdateProject={(updater) => {
              onUpdateProject(updater);
              onLevelEdited?.();
            }}
            onOpenSpriteCutter={onOpenSpriteCutter}
            rasterUrls={rasterUrls}
            hideCombat={isLesson2}
          />
        </div>
      )}

      {/* SECTION 3: ENEMIES & BOSSES (Hidden in Lesson 2) */}
      {!isLesson2 && effectiveTab === 'enemies' && (
        <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-3 sm:p-4">
          <EnemyStudioPanel
            project={project}
            onUpdateProject={(updater) => {
              onUpdateProject(updater);
              onLevelEdited?.();
            }}
            onPlaceEnemyOnLevel={handlePlaceEnemyOnLevel}
            onOpenCreateEnemyModal={() => openCreatorModal('enemy')}
          />
        </div>
      )}

      {/* SECTION 4: GAME RULES */}
      {effectiveTab === 'rules' && (
        <div className="rounded-2xl border border-[#DFE9E7] bg-white p-4">
          <GameRulesStep
            compact
            hideBossGoal={isLesson2}
            project={project}
            onUpdateProject={(updater) => {
              onUpdateProject(updater);
              onLevelEdited?.();
            }}
          />
        </div>
      )}

      {/* SECTION 5: GAME UI THEME */}
      {effectiveTab === 'ui-theme' && (
        <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-3 sm:p-4">
          <GameUiStudioPanel
            project={project}
            activeLevelIdx={safeLevelIdx}
            onUpdateProject={(updater) => {
              onUpdateProject(updater);
              onLevelEdited?.();
            }}
          />
        </div>
      )}

      {/* Shared Custom Object / Enemy / Boss Creator Modal */}
      <CustomObjectCreatorModal
        isOpen={creatorOpen}
        project={project}
        worldTitle={worldTitle}
        initialCategory={creatorCategory}
        onClose={() => setCreatorOpen(false)}
        onCreated={({ assetRecord, backupRecord, ref, category, enemyProfile, collectibleEffect }) => {
          const tileCategory: TileCategory =
            category === 'block' ? 'platform' : category === 'decor' ? 'decor' : 'object';
          const tileKind: NonNullable<TilemapCell['kind']> =
            category === 'block'
              ? 'solid'
              : category === 'collectible'
                ? 'collectible'
                : category === 'hazard'
                  ? 'hazard'
                  : category === 'enemy'
                    ? 'enemy'
                    : 'decor';

          const baseEnemy = BUILTIN_ENEMY_CATALOG[0];
          const resolvedEnemyProfile =
            category === 'enemy'
              ? resolveConfiguredEnemyProfile(ref, project.runnerGame.objectSettings, {
                  ...baseEnemy.profile,
                  ...(enemyProfile || {}),
                  name: enemyProfile?.name || assetRecord.label,
                  attackType: (enemyProfile?.attackType || 'contact') as EnemyAttackType,
                })
              : undefined;

          onUpdateProject((prev) => {
            const nextLevels = prev.runnerGame.levels.map((lvl, idx) => {
              if (idx !== safeLevelIdx) return lvl;
              if (tileKind === 'collectible') {
                return { ...lvl, collectibleRefs: [...lvl.collectibleRefs, ref] };
              }
              if (tileKind === 'hazard') {
                return { ...lvl, obstacleRefs: [...lvl.obstacleRefs, ref] };
              }
              if (tileKind === 'enemy') {
                return { ...lvl, enemyRefs: [...(lvl.enemyRefs ?? []), ref] };
              }
              return lvl;
            });

            return {
              ...prev,
              assets: backupRecord ? [assetRecord, backupRecord, ...prev.assets] : [assetRecord, ...prev.assets],
              runnerGame: {
                ...prev.runnerGame,
                levels: nextLevels,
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
                    ...(resolvedEnemyProfile ? { enemyConfig: resolvedEnemyProfile } : {}),
                  },
                },
              },
              buildEvents: appendBuildEvent(
                prev.buildEvents,
                'Создан свой объект',
                `Добавлен «${assetRecord.label}» в «Мои материалы» и библиотеку.`,
              ),
            };
          });

          setExternalBrush({
            ref,
            category: tileCategory,
            kind: tileKind,
            title: assetRecord.label,
            brushSpanCols:
              tileKind === 'solid' ? assetRecord.spanCols || assetRecord.widthCells || 1 : undefined,
            nonce: Date.now(),
          });
          onLevelEdited?.();
          setActiveTab('level');
        }}
      />

      <UnifiedAssetLibraryModal
        isOpen={libraryOpen}
        project={project}
        initialCategory={libraryCategory}
        selectionMode
        selectionButtonLabel="Использовать в уровне"
        onClose={() => setLibraryOpen(false)}
        onSelectEntry={({ ref, assetRecord, entry }) => {
          onUpdateProject((prev) => {
            const nextAssets = assetRecord
              ? [assetRecord, ...prev.assets.filter((a) => a.assetId !== assetRecord.assetId)]
              : prev.assets;

            if (entry.category === 'backgrounds') {
              const nextLevels = prev.runnerGame.levels.map((lvl, idx) =>
                idx === safeLevelIdx
                  ? {
                      ...lvl,
                      backgroundRef: ref,
                      backgroundScrollMode: entry.aspectPreset ? ('panorama' as const) : lvl.backgroundScrollMode,
                      ...(entry.aspectPreset ? { panoramicAspectPreset: entry.aspectPreset } : {}),
                    }
                  : lvl,
              );
              return {
                ...prev,
                assets: nextAssets,
                runnerGame: { ...prev.runnerGame, levels: nextLevels },
              };
            }

            if (entry.category === 'characters') {
              return {
                ...prev,
                assets: nextAssets,
                runnerGame: {
                  ...prev.runnerGame,
                  character: {
                    ...prev.runnerGame.character,
                    poses: { ...prev.runnerGame.character.poses, idle: ref },
                  },
                },
              };
            }

            if (entry.category === 'attacks') {
              return {
                ...prev,
                assets: nextAssets,
                runnerGame: {
                  ...prev.runnerGame,
                  character: {
                    ...prev.runnerGame.character,
                    ...(entry.materialRole === 'projectile'
                      ? {
                          gameplay: {
                            ...resolveEffectiveHeroConfig(prev.runnerGame, safeLevelIdx),
                            projectileSpriteRef: ref,
                            projectileTitle: entry.title,
                          },
                        }
                      : {
                          poses: { ...prev.runnerGame.character.poses, attack: ref },
                          attackFrames: [ref],
                        }),
                  },
                },
              };
            }

            const nextLevels = prev.runnerGame.levels.map((lvl, idx) => {
              if (idx !== safeLevelIdx) return lvl;
              if (entry.category === 'bonuses' && !lvl.collectibleRefs.includes(ref)) {
                return { ...lvl, collectibleRefs: [...lvl.collectibleRefs, ref] };
              }
              if (entry.category === 'enemies' && !(lvl.enemyRefs || []).includes(ref)) {
                return { ...lvl, enemyRefs: [...(lvl.enemyRefs || []), ref] };
              }
              return lvl;
            });

            return {
              ...prev,
              assets: nextAssets,
              runnerGame: {
                ...prev.runnerGame,
                levels: nextLevels,
                objectSettings: {
                  ...(prev.runnerGame.objectSettings ?? {}),
                  [ref]: {
                    ...(prev.runnerGame.objectSettings?.[ref] ?? {}),
                    title: entry.title,
                    ...(entry.collectibleEffect ? { effect: entry.collectibleEffect } : {}),
                  },
                },
              },
            };
          });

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
          onLevelEdited?.();
          setActiveTab('level');
        }}
      />
    </div>
  );
}
