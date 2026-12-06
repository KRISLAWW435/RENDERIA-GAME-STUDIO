import { useMemo, useState, type ReactNode } from 'react';
import {
  ChevronDown,
  Layers,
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
  Project,
  RunnerLevelConfig,
  TileCategory,
  TilemapCell,
} from '../../types/project';
import { BUILTIN_ENEMY_CATALOG, resolveConfiguredEnemyProfile } from '../../utils/enemyCatalog';
import { clampHeroGameplayConfig } from '../../utils/heroConfig';
import { getWorldTitle, inferThemeIdFromWorld } from '../../utils/levelEditorLibrary';
import { soundFx } from '../../utils/soundFx';
import { GameRulesStep } from '../mission-runner/steps/GameRulesStep';
import {
  CustomObjectCreatorModal,
  type CustomMaterialCategory,
} from './CustomObjectCreatorModal';
import { TilemapEditor } from './TilemapEditor';
import { EnemyStudioPanel } from './panels/EnemyStudioPanel';
import { HeroStudioPanel } from './panels/HeroStudioPanel';

export type StudioSectionTab = 'level' | 'hero' | 'enemies' | 'rules';

export type StudioMode = 'lesson2-basic' | 'lesson3-full' | 'builder-studio';

interface UnifiedStudioViewProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  activeLevelIdx: number;
  onActiveLevelChange: (idx: number) => void;
  mode: StudioMode;
  lesson2Stage?: 'level-build' | 'items-hazards' | 'finish-play';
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
];

export function UnifiedStudioView({
  project,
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
}: UnifiedStudioViewProps) {
  const isLesson2 = mode === 'lesson2-basic';
  const [activeTab, setActiveTab] = useState<StudioSectionTab>(() =>
    isLesson2 && initialTab === 'enemies' ? 'level' : initialTab,
  );
  const [worldDrawerOpen, setWorldDrawerOpen] = useState(false);

  const [creatorOpen, setCreatorOpen] = useState(false);
  const [creatorCategory, setCreatorCategory] = useState<CustomMaterialCategory>('block');
  const [externalBrush, setExternalBrush] = useState<{
    ref: string;
    category: TileCategory;
    kind: NonNullable<TilemapCell['kind']>;
    title: string;
    nonce: number;
  } | null>(null);

  const cfg = project.runnerGame;
  const safeLevelIdx = Math.min(Math.max(0, activeLevelIdx), Math.max(0, cfg.levels.length - 1));
  const currentLevel = cfg.levels[safeLevelIdx] ?? cfg.levels[0];

  const effectiveTab: StudioSectionTab =
    isLesson2 && activeTab === 'enemies' ? 'level' : activeTab;

  const visibleTabs = useMemo(
    () => STUDIO_TABS.filter((tab) => !(isLesson2 && tab.id === 'enemies')),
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
      return {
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
    });
    onLevelEdited?.();
  };

  const openCreatorModal = (cat: CustomMaterialCategory = 'collectible') => {
    setCreatorCategory(isLesson2 && cat === 'enemy' ? 'hazard' : cat);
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
      {/* Lesson 2 Clear Instruction Banner */}
      {isLesson2 && (
        <div className="p-3.5 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/45 flex items-start gap-2.5">
          <Sparkles className="w-5 h-5 text-[#168E86] shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm font-bold text-[#1B3A40] leading-snug">
            Построй первый игровой маршрут! Игрок должен пройти от старта до финиша. Это первый уровень твоей игры, поэтому сделай его интересным, но лёгким.
          </div>
        </div>
      )}

      {/* Single Unified 4-Tab Studio Switcher (Preserves all map & scroll state across tabs) */}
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

      {/* SECTION 1: LEVEL EDITOR (Kept mounted across tab switches so tilemap/scroll/undo never reset!) */}
      <div className={effectiveTab === 'level' ? 'block space-y-3' : 'hidden'}>
        {!isLesson2 && levelManagerBar}

        <TilemapEditor
          project={project}
          level={currentLevel}
          levelIndex={safeLevelIdx}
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
          onUploadCustomTile={onUploadCustomTile}
          onOpenCustomCreator={openCreatorModal}
          externalBrushSelection={externalBrush}
          simplifiedLesson2={isLesson2}
          lesson2Focus={lesson2Stage}
          defaultFullscreen={false}
          hideBackButtonInFullscreen={false}
          onPlayTestRequest={onPlayTestRequest}
          onPlayTested={onPlayTested}
          onLevelCompleted={onLevelCompleted}
          onSaveRequest={() => onLevelEdited?.()}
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

      {/* Shared Custom Object / Enemy / Boss Creator Modal */}
      <CustomObjectCreatorModal
        isOpen={creatorOpen}
        project={project}
        worldTitle={worldTitle}
        initialCategory={creatorCategory}
        onClose={() => setCreatorOpen(false)}
        onCreated={({ assetRecord, ref, category, enemyProfile }) => {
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
              assets: [assetRecord, ...prev.assets],
              runnerGame: {
                ...prev.runnerGame,
                levels: nextLevels,
                objectSettings: {
                  ...(prev.runnerGame.objectSettings ?? {}),
                  [ref]: {
                    ...(prev.runnerGame.objectSettings?.[ref] ?? {}),
                    title: assetRecord.label,
                    ...(resolvedEnemyProfile ? { enemyConfig: resolvedEnemyProfile } : {}),
                  },
                },
              },
              buildEvents: appendBuildEvent(
                prev.buildEvents,
                'Создан свой объект',
                `Добавлен «${assetRecord.label}» в «Мои материалы».`,
              ),
            };
          });

          setExternalBrush({
            ref,
            category: tileCategory,
            kind: tileKind,
            title: assetRecord.label,
            nonce: Date.now(),
          });
          onLevelEdited?.();
          if (category !== 'enemy') {
            setActiveTab('level');
          } else {
            // Also jump straight to level with enemy brush active so child can place right away
            setActiveTab('level');
          }
        }}
      />
    </div>
  );
}
