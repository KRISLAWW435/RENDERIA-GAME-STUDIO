import { useCallback, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Crown,
  FolderOpen,
  Play,
  Plus,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import {
  getLesson4State,
  updateLevelTestRecord,
  withLesson4State,
} from '../../../data/lesson4Config';
import type { RunnerEngineSnapshot } from '../../../engine/gameRuntime';
import { ensureLesson3CampaignLevels } from '../../../storage/projectFactory';
import type { EnemyAttackType, PrimaryGoalConfig, Project, RunnerLevelConfig, SaveStatus } from '../../../types/project';
import { BUILTIN_ENEMY_CATALOG, resolveConfiguredEnemyProfile } from '../../../utils/enemyCatalog';
import {
  LEVEL2_LENGTH_PRESETS,
  resizeLevel2TilemapCols,
  resolveLevel2LengthPresetId,
} from '../../../utils/lesson3Prompts';
import { soundFx } from '../../../utils/soundFx';
import { SpriteImage } from '../../common/SpriteImage';
import { CustomObjectCreatorModal } from '../../game-builder/CustomObjectCreatorModal';
import { PlayPreviewStage } from '../../game-builder/PlayPreviewStage';
import { TilemapEditor } from '../../game-builder/TilemapEditor';
import { UnifiedAssetLibraryModal } from '../../library/UnifiedAssetLibraryModal';
import { Lesson4EditorTaskOverlay } from './Lesson4EditorTaskOverlay';

interface Lesson4BossLevelStepProps {
  project: Project;
  saveStatus?: SaveStatus;
  onSaveProjectNow?: () => Promise<void> | void;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onGoToStepId: (stepId: string) => void;
}

const FINAL_GOAL_OPTIONS: Array<{ id: PrimaryGoalConfig['type']; title: string; desc: string }> = [
  { id: 'defeat_boss', title: 'Победить босса', desc: 'Классическая финальная битва (рекомендуем)' },
  { id: 'portal', title: 'Добежать до портала', desc: 'Прорваться мимо босса и испытаний к выходу' },
  { id: 'collect_and_portal', title: 'Собрать предметы и выйти', desc: 'Собрать артефакты и открыть финальный портал' },
];

export function Lesson4BossLevelStep({
  project,
  saveStatus = 'saved',
  onSaveProjectNow,
  onUpdateProject,
  onGoToStepId,
}: Lesson4BossLevelStepProps) {
  const l4 = getLesson4State(project);
  const level3 = project.runnerGame.levels[2];
  const [editorOpen, setEditorOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [creatorOpen, setCreatorOpen] = useState(false);
  const [testOpen, setTestOpen] = useState(false);
  const passedRef = useRef(false);

  const bosses = useMemo(
    () => BUILTIN_ENEMY_CATALOG.filter((e) => e.tier === 'boss'),
    [],
  );

  const activeBossRef = useMemo(() => {
    if (!level3) return '';
    const bossRefs = new Set(bosses.map((b) => b.ref));
    const inCells = level3.tilemap?.cells?.find((c) => c.kind === 'enemy' && bossRefs.has(c.ref));
    if (inCells) return inCells.ref;
    return level3.enemyRefs?.find((r) => bossRefs.has(r)) || '';
  }, [level3, bosses]);

  const handleCreateLevel3 = () => {
    soundFx.playSuccess();
    onUpdateProject((prev) => {
      const nextLevels = ensureLesson3CampaignLevels(prev.runnerGame);
      const next = withLesson4State(prev, { level3Created: true, level3Skipped: false });
      return {
        ...next,
        runnerGame: {
          ...next.runnerGame,
          levels: nextLevels,
        },
      };
    });
  };

  const handleSkip = () => {
    soundFx.playClick();
    onUpdateProject((prev) => withLesson4State(prev, { level3Skipped: true }));
    onGoToStepId('m4-s4-sound');
  };

  const updateLevel3 = useCallback(
    (patch: Partial<RunnerLevelConfig>) => {
      onUpdateProject((prev) => {
        const nextLevels = [...(prev.runnerGame.levels || [])];
        if (!nextLevels[2]) return prev;
        nextLevels[2] = { ...nextLevels[2], ...patch };
        return {
          ...prev,
          runnerGame: {
            ...prev.runnerGame,
            levels: nextLevels,
          },
        };
      });
    },
    [onUpdateProject],
  );

  const handleSelectLength = (cols: number) => {
    if (!level3?.tilemap) return;
    soundFx.playClick();
    const resized = resizeLevel2TilemapCols(
      level3.tilemap,
      cols,
      level3.themeId || project.runnerGame.themeId || 'forest',
    );
    updateLevel3({ tilemap: resized });
  };

  const handleSelectBoss = (bossRef: string) => {
    if (!level3) return;
    const bossDef = bosses.find((b) => b.ref === bossRef);
    if (!bossDef) return;
    soundFx.playSuccess();
    const bossRefSet = new Set(bosses.map((b) => b.ref));
    const tm = level3.tilemap;
    let nextTilemap = tm;
    if (tm) {
      const existingBossCell = tm.cells.find((c) => c.kind === 'enemy' && bossRefSet.has(c.ref));
      const filtered = tm.cells.filter((c) => !(c.kind === 'enemy' && bossRefSet.has(c.ref)));
      const col = existingBossCell ? existingBossCell.col : Math.max(8, tm.cols - 8);
      const row = existingBossCell ? existingBossCell.row : Math.max(1, tm.rows - 3);
      nextTilemap = {
        ...tm,
        cells: [
          ...filtered,
          {
            col,
            row,
            ref: bossDef.ref,
            category: 'object',
            kind: 'enemy',
          },
        ],
      };
    }
    const nextEnemyRefs = Array.from(
      new Set([...(level3.enemyRefs || []).filter((r) => !bossRefSet.has(r)), bossDef.ref]),
    );
    updateLevel3({
      tilemap: nextTilemap,
      enemyRefs: nextEnemyRefs,
    });
  };

  const handleSelectGoal = (goalType: PrimaryGoalConfig['type']) => {
    soundFx.playClick();
    const nextGoal: PrimaryGoalConfig =
      goalType === 'defeat_boss'
        ? { type: 'defeat_boss', label: 'Победить босса уровня' }
        : goalType === 'collect_and_portal'
          ? { type: 'collect_and_portal', label: 'Собрать предметы и дойти до портала', targetCount: 5 }
          : { type: 'portal', reachPortal: true, label: 'Добежать до финишного портала' };
    updateLevel3({ primaryGoal: nextGoal });
  };

  const recordL3Pass = useCallback(() => {
    soundFx.playSuccess();
    onUpdateProject((prev) =>
      withLesson4State(prev, (prevL4) => ({
        level3Test: updateLevelTestRecord(prevL4.level3Test, 'passed'),
      })),
    );
  }, [onUpdateProject]);

  const handleSnapshot = useCallback(
    (snap: RunnerEngineSnapshot) => {
      if (snap.levelIndex === 2 && (snap.mode === 'levelComplete' || snap.mode === 'victory')) {
        if (!passedRef.current) {
          passedRef.current = true;
          recordL3Pass();
        }
      }
    },
    [recordL3Pass],
  );

  const lengthPresetId = resolveLevel2LengthPresetId(level3?.tilemap?.cols);
  const currentGoalType = level3?.primaryGoal?.type || 'defeat_boss';

  return (
    <div className="space-y-5" data-testid="lesson4-boss-level-step">
      {/* Optional Badge Banner */}
      <div className="rounded-2xl bg-[#FAF9FE] border border-[#9679DD]/45 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <Crown className="w-5 h-5 text-[#6E52B8] shrink-0 mt-0.5" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 rounded-lg bg-[#EFEAFB] text-[#4B3687] text-[10px] font-extrabold uppercase">
                Дополнительно
              </span>
              <span className="text-xs sm:text-sm font-extrabold text-[#263D45]">
                Свободная мастерская — не влияет на завершение курса и 15 ReCoins
              </span>
            </div>
            <p className="text-xs text-[#5B737B] mt-0.5">
              Уровни 1 и 2 останутся в полной безопасности. Можешь создать финальную арену с боссом или сразу перейти к звуку.
            </p>
          </div>
        </div>
        <button
          type="button"
          data-testid="lesson4-skip-boss-btn"
          onClick={handleSkip}
          className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white border border-[#9679DD]/40 hover:bg-[#EFEAFB] text-xs font-extrabold text-[#4B3687] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <span>{level3 ? 'Перейти к звуку' : 'Пропустить шаг'}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {!level3 ? (
        <section className="rounded-3xl bg-white border border-dashed border-[#9679DD]/55 p-6 sm:p-8 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-[#EFEAFB] text-[#6E52B8] inline-flex items-center justify-center mx-auto">
            <Sparkles className="w-7 h-7" />
          </div>
          <div className="max-w-lg mx-auto space-y-1.5">
            <h3 className="font-display font-extrabold text-xl text-[#263D45]">
              Хочешь добавить битву с боссом?
            </h3>
            <p className="text-xs sm:text-sm text-[#4C656C] leading-relaxed">
              Мы подготовим готовую арену Уровня 3 с выбранным боссом, а ты сможешь изменить её длину, украсить своими материалами и доработать в редакторе на весь экран.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              data-testid="lesson4-create-boss-level-btn"
              onClick={handleCreateLevel3}
              className="btn-game btn-game-primary min-h-[48px] px-6 py-2.5 text-sm inline-flex items-center gap-2"
            >
              <Crown className="w-4 h-4" />
              <span>Создать Уровень 3 с боссом</span>
            </button>
            <button
              type="button"
              onClick={handleSkip}
              className="btn-game btn-game-ghost min-h-[48px] px-5 py-2.5 text-sm"
            >
              Пропустить и перейти к звуку
            </button>
          </div>
        </section>
      ) : (
        <div className="space-y-4">
          {/* Boss Picker */}
          <section className="rounded-3xl bg-white border border-[#DFE9E7] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display font-extrabold text-base text-[#263D45]">
                1. Выбери босса финального уровня
              </h3>
              {l4.level3Test?.passed && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#EAF8F6] text-[#116E67] text-xs font-extrabold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Уровень 3 пройден ✓</span>
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {bosses.map((boss) => {
                const selected = activeBossRef === boss.ref;
                return (
                  <button
                    key={boss.id}
                    type="button"
                    onClick={() => handleSelectBoss(boss.ref)}
                    className={`rounded-2xl border p-3.5 text-left transition-colors cursor-pointer flex items-start gap-3 ${
                      selected
                        ? 'bg-[#FAF9FE] border-[#6E52B8] ring-2 ring-[#9679DD]/25'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#9679DD]'
                    }`}
                  >
                    <div className="w-14 h-14 rounded-xl bg-white border border-[#DFE9E7] p-1 shrink-0">
                      <SpriteImage
                        spriteKey={boss.ref.replace('preset:', '')}
                        alt={boss.title}
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="text-xs font-display font-extrabold text-[#263D45]">
                        {boss.title}
                      </div>
                      <p className="text-[11px] text-[#5B737B] line-clamp-2 leading-snug">
                        {boss.description}
                      </p>
                      <div className="text-[10px] font-bold text-[#6E52B8]">
                        HP: {boss.profile.hp} · Скорость: {boss.profile.speed}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Length & Final Goal */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="rounded-3xl bg-white border border-[#DFE9E7] p-5 space-y-3">
              <h3 className="font-display font-extrabold text-base text-[#263D45]">
                2. Длина уровня
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {LEVEL2_LENGTH_PRESETS.map((preset) => {
                  const active = lengthPresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectLength(preset.cols)}
                      className={`rounded-2xl border p-3 text-left cursor-pointer ${
                        active
                          ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                          : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]/50'
                      }`}
                    >
                      <div className="text-xs font-extrabold">{preset.title}</div>
                      <div className="text-[10px] opacity-80 mt-0.5">{preset.cols} клеток</div>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="rounded-3xl bg-white border border-[#DFE9E7] p-5 space-y-3">
              <h3 className="font-display font-extrabold text-base text-[#263D45]">
                3. Цель финала
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {FINAL_GOAL_OPTIONS.map((opt) => {
                  const active = currentGoalType === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectGoal(opt.id)}
                      className={`rounded-2xl border p-3 text-left cursor-pointer ${
                        active
                          ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                          : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]/50'
                      }`}
                    >
                      <div className="text-xs font-extrabold">{opt.title}</div>
                      <div className="text-[10px] opacity-80 mt-0.5 leading-snug">{opt.desc}</div>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Actions */}
          <section className="rounded-3xl bg-white border border-[#DFE9E7] p-5 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              data-testid="lesson4-edit-level-3-btn"
              onClick={() => {
                soundFx.playClick();
                setEditorOpen(true);
              }}
              className="btn-game btn-game-primary min-h-[44px] px-5 py-2 text-xs inline-flex items-center gap-1.5"
            >
              <Wrench className="w-4 h-4" />
              <span>Открыть редактор на весь экран</span>
            </button>
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                passedRef.current = false;
                setTestOpen(true);
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[#20B5A7]/50 bg-[#EAF8F6] hover:bg-[#D8F2EE] text-xs font-extrabold text-[#116E67] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Проверить Уровень 3</span>
            </button>
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setLibraryOpen(true);
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:bg-[#EAF1F0] text-xs font-extrabold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FolderOpen className="w-4 h-4 text-[#168E86]" />
              <span>Мои материалы</span>
            </button>
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setCreatorOpen(true);
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[#9679DD]/40 bg-[#FAF9FE] hover:bg-[#EFEAFB] text-xs font-extrabold text-[#4B3687] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Свой объект / враг</span>
            </button>
          </section>
        </div>
      )}

      {/* Fullscreen Editor */}
      {editorOpen && level3 && (
        <TilemapEditor
          project={project}
          level={level3}
          levelIndex={2}
          defaultFullscreen={true}
          lesson3Level2Mode={true}
          saveStatus={saveStatus}
          onSaveRequest={onSaveProjectNow}
          onUpdateProject={onUpdateProject}
          onUpdateLevel={(patch) => updateLevel3(patch)}
          onExitFullscreen={() => setEditorOpen(false)}
          onLevelCompleted={recordL3Pass}
          onPlaytestSessionEnded={({ completed }) => {
            if (completed) recordL3Pass();
          }}
          taskOverlay={
            <Lesson4EditorTaskOverlay
              badgeLabel="Дополнительно · Босс"
              title="Собери Уровень 3"
              steps={[
                'Укрась арену своими платформами и декором.',
                'Проверь, что босс стоит на удобной площадке.',
                'Протестируй битву кнопкой «Тест игры».',
              ]}
              hint="Свободное творчество — строгих правил нет!"
              statusLabel={l4.level3Test?.passed ? 'Уровень 3 пройден ✓' : 'Готов к доработке'}
              isCompleted={Boolean(l4.level3Test?.passed)}
              returnButtonLabel="Вернуться в урок"
              onReturnToLesson={() => setEditorOpen(false)}
            />
          }
        />
      )}

      {/* Test Play Modal */}
      {testOpen && level3 && (
        <div className="fixed inset-0 z-50 bg-[#102026]/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6">
          <div className="bg-white rounded-3xl border border-[#DFE9E7] shadow-2xl w-full max-w-5xl overflow-hidden flex flex-col max-h-[92dvh]">
            <div className="px-4 py-3 border-b border-[#DFE9E7] flex items-center justify-between bg-[#F8FBFA]">
              <span className="text-sm font-display font-extrabold text-[#263D45]">
                Тест: {level3.name || 'Уровень 3 · Арена босса'}
              </span>
              <button
                type="button"
                onClick={() => setTestOpen(false)}
                className="min-h-[34px] px-3 py-1 rounded-xl bg-[#263D45] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Закрыть</span>
              </button>
            </div>
            <div className="p-3 sm:p-4 overflow-auto">
              <PlayPreviewStage
                project={project}
                activeLevelIndex={2}
                previewTarget="level"
                autoStartLevel={true}
                allowDebugToggles={false}
                defaultShowSafeZones={false}
                showIntroStory={false}
                onEngineSnapshot={handleSnapshot}
              />
            </div>
          </div>
        </div>
      )}

      {/* Existing Asset Library Modal */}
      <UnifiedAssetLibraryModal
        isOpen={libraryOpen}
        project={project}
        onClose={() => setLibraryOpen(false)}
      />

      {/* Existing Custom Object Creator Modal */}
      <CustomObjectCreatorModal
        isOpen={creatorOpen}
        project={project}
        worldTitle={project.gameBrief.world || 'Мой мир'}
        initialCategory="enemy"
        onClose={() => setCreatorOpen(false)}
        onCreated={({ assetRecord, backupRecord, ref, category, enemyProfile, collectibleEffect }) => {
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
            const exists = prev.assets.some((a) => a.assetId === assetRecord.assetId);
            const nextAssets = exists
              ? prev.assets
              : backupRecord
                ? [assetRecord, backupRecord, ...prev.assets]
                : [assetRecord, ...prev.assets];
            const nextLevels = prev.runnerGame.levels.map((lvl, idx) => {
              if (idx !== 2) return lvl;
              if (category === 'enemy') {
                return { ...lvl, enemyRefs: Array.from(new Set([...(lvl.enemyRefs ?? []), ref])) };
              }
              if (category === 'collectible') {
                return { ...lvl, collectibleRefs: Array.from(new Set([...(lvl.collectibleRefs ?? []), ref])) };
              }
              if (category === 'hazard') {
                return { ...lvl, obstacleRefs: Array.from(new Set([...(lvl.obstacleRefs ?? []), ref])) };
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
            };
          });
          setCreatorOpen(false);
        }}
      />
    </div>
  );
}
