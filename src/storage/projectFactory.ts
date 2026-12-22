import {
  BACKGROUND_PRESETS,
  CHARACTER_PRESETS,
  OBJECT_PRESETS,
  THEME_PACKS,
  getDefaultGroundRefForTheme,
  getDefaultPortalRefForTheme,
  getDefaultSurfaceTileRefForTheme,
} from '../assets/starterLibrary';
import type {
  AchievementRecord,
  BonusGoalConfig,
  BonusRuleId,
  BuildEventRecord,
  CharacterPoseSlotKey,
  CharacterPosesMap,
  CoinWallet,
  GameBrief,
  GameGoalTemplateId,
  GameIntroStoryConfig,
  GameRulesConfig,
  PlatformerDifficultyPreset,
  PoseKey,
  PoseSlotMeta,
  PrimaryGoalConfig,
  PrimaryGoalType,
  Project,
  RunnerCharacterConfig,
  RunnerGameConfig,
  RunnerLevelConfig,
  SfxEvent,
  StartScreenPipelineState,
  StudentProfile,
  ThemeId,
  TilemapCell,
  TilemapLevelData,
} from '../types/project';
import { clampCharacterSpriteSettings } from '../utils/characterSprites';
import {
  cleanDuplicatedHeroText,
  createDefaultStartScreenSceneConfig,
  isCorruptedHeroDescription,
  resolveHeroAppearance,
  sanitizeIntroStoryText,
  summarizeHeroAppearance,
} from '../utils/heroPromptBuilder';
import { clampHeroGameplayConfig } from '../utils/heroConfig';
import {
  createDefaultGameUiConfig,
  normalizeGameUiConfig,
} from '../utils/gameUiThemes';

export function buildPrimaryGoalFromLegacy(
  goalTemplateId?: GameGoalTemplateId,
  targetCount = 5,
  timerSeconds = 45,
): PrimaryGoalConfig {
  switch (goalTemplateId) {
    case 'portal':
    case 'reach_zone':
    case 'custom':
      return {
        type: 'portal',
        reachPortal: true,
        label: 'Добежать до финишного портала',
      };
    case 'collect_n':
      return {
        type: 'collect_n',
        reachPortal: true,
        targetCount: Math.max(1, targetCount || 5),
        collectCount: Math.max(1, targetCount || 5),
        label: `Собрать ${Math.max(1, targetCount || 5)} предметов и добежать до портала`,
      };
    case 'timed':
      return {
        type: 'timed',
        reachPortal: true,
        timerSeconds: Math.max(15, timerSeconds || 45),
        label: `Добежать до финиша за ${Math.max(15, timerSeconds || 45)} сек.`,
      };
    case 'defeat_boss':
      return {
        type: 'defeat_boss',
        reachPortal: true,
        defeatBoss: true,
        label: 'Победить босса и добежать до портала',
      };
    case 'stars_bonus':
    case 'collect_and_portal':
    default:
      return {
        type: 'collect_and_portal',
        reachPortal: true,
        targetCount: Math.max(1, targetCount || 5),
        collectCount: Math.max(1, targetCount || 5),
        label: `Собрать ${Math.max(1, targetCount || 5)} предметов и добежать до портала`,
      };
  }
}

export function buildBonusGoalsFromLegacy(
  bonusRuleId?: BonusRuleId,
  bonusPoints = 50,
): BonusGoalConfig[] {
  if (!bonusRuleId || bonusRuleId === 'none') return [];
  const pts = Math.max(25, bonusPoints || 50);
  if (bonusRuleId === 'collect_5') {
    return [
      {
        id: 'bg-legacy-col5',
        ruleId: 'collect_n',
        label: 'Собрать 5 предметов за забег',
        targetValue: 5,
        rewardType: 'points',
        rewardPoints: pts,
        enabled: true,
      },
    ];
  }
  if (bonusRuleId === 'collect_10') {
    return [
      {
        id: 'bg-legacy-col10',
        ruleId: 'collect_n',
        label: 'Собрать 10 предметов за забег',
        targetValue: 10,
        rewardType: 'star',
        rewardPoints: pts,
        enabled: true,
      },
    ];
  }
  if (bonusRuleId === 'score_50') {
    return [
      {
        id: 'bg-legacy-score50',
        ruleId: 'score_target',
        label: 'Набрать 50 игровых очков',
        targetValue: 50,
        rewardType: 'points',
        rewardPoints: pts,
        enabled: true,
      },
    ];
  }
  if (bonusRuleId === 'no_damage') {
    return [
      {
        id: 'bg-legacy-nodmg',
        ruleId: 'no_damage',
        label: 'Пройти уровень без потери жизней',
        rewardType: 'star',
        rewardPoints: pts,
        enabled: true,
      },
    ];
  }
  if (bonusRuleId === 'beat_timer') {
    return [
      {
        id: 'bg-legacy-timer',
        ruleId: 'beat_timer',
        label: 'Финишировать с запасом времени',
        targetValue: 10,
        rewardType: 'star',
        rewardPoints: pts,
        enabled: true,
      },
    ];
  }
  return [];
}

export function migrateGameRulesToV5(rules?: GameRulesConfig): GameRulesConfig {
  const base = rules || {
    goalTemplateId: 'collect_and_portal' as GameGoalTemplateId,
    goalTargetCount: 5,
    timerMode: 'off' as const,
    timerSeconds: 45,
    timeUpOutcome: 'retry' as const,
    bonusRuleId: 'collect_5' as BonusRuleId,
    levelClearBonusPoints: 50 as const,
  };
  const rawPrimary = base.primaryGoal;
  const normalizedGoalTemplateId: GameGoalTemplateId =
    base.goalTemplateId === 'custom' ? 'portal' : base.goalTemplateId;
  const primaryGoal: PrimaryGoalConfig =
    rawPrimary && rawPrimary.type !== 'custom'
      ? {
          ...rawPrimary,
          ...(rawPrimary.reachPortal !== undefined ? { reachPortal: rawPrimary.reachPortal } : {}),
        }
      : buildPrimaryGoalFromLegacy(
          normalizedGoalTemplateId,
          base.goalTargetCount,
          base.timerSeconds,
        );
  const bonusGoals: BonusGoalConfig[] =
    Array.isArray(base.bonusGoals)
      ? base.bonusGoals
      : buildBonusGoalsFromLegacy(base.bonusRuleId, base.levelClearBonusPoints);

  return {
    ...base,
    goalTemplateId: normalizedGoalTemplateId,
    primaryGoal,
    bonusGoals,
  };
}

export function primaryGoalToLegacyTemplate(type: PrimaryGoalType): GameGoalTemplateId {
  if (type === 'portal' || type === 'custom') return 'portal';
  if (type === 'collect_n') return 'collect_n';
  if (type === 'timed') return 'timed';
  if (type === 'defeat_boss') return 'defeat_boss';
  return 'collect_and_portal';
}

export function migrateLegacyBriefGenreAndMood(brief: Partial<GameBrief> | undefined): GameBrief {
  const rawGenre = (brief?.genre || '').trim();
  const rawMood = (brief?.moodPalette || '').trim();
  const isAlreadyRunner =
    !rawGenre ||
    rawGenre.toLowerCase() === '2d-раннер' ||
    rawGenre.toLowerCase() === '2d auto-runner' ||
    rawGenre.toLowerCase().includes('раннер');

  let nextMood = rawMood;
  let legacyGenreTag = brief?.legacyGenreTag;

  if (rawGenre && !isAlreadyRunner) {
    legacyGenreTag = legacyGenreTag || rawGenre;
    if (!nextMood || nextMood === 'Яркая' || nextMood === 'Светлая') {
      nextMood = rawGenre;
    } else if (!nextMood.toLowerCase().includes(rawGenre.toLowerCase())) {
      nextMood = `${rawGenre} (${nextMood})`;
    }
  }

  return {
    title: brief?.title || '',
    genre: '2D-раннер',
    gameplayGenre: '2d-auto-runner',
    legacyGenreTag,
    hero: brief?.hero || '',
    heroAppearance: brief?.heroAppearance,
    world: brief?.world || '',
    goal: brief?.goal || '',
    goalTemplateId:
      (brief?.goalTemplateId as string | undefined) === 'custom'
        ? 'portal'
        : brief?.goalTemplateId,
    obstacle: brief?.obstacle || '',
    item: brief?.item || '',
    finale: brief?.finale || '',
    visualStyle: brief?.visualStyle || '',
    moodPalette: nextMood,
    isCustomWorld: brief?.isCustomWorld,
    isCustomGenre: brief?.isCustomGenre,
    isCustomStyle: brief?.isCustomStyle,
    isCustomMood: brief?.isCustomMood,
    collectibleIds: brief?.collectibleIds || [],
    hazardIds: brief?.hazardIds || [],
    enemyIds: brief?.enemyIds || [],
  };
}

export function createDefaultGameRules(): GameRulesConfig {
  return migrateGameRulesToV5({
    goalTemplateId: 'collect_and_portal',
    goalTargetCount: 5,
    timerMode: 'off',
    timerSeconds: 45,
    timeUpOutcome: 'retry',
    bonusRuleId: 'collect_5',
    levelClearBonusPoints: 50,
  });
}

export function createDefaultStartScreenPipeline(): StartScreenPipelineState {
  return {
    activeStage: 1,
    compositionChosen: false,
    compositionQuizPassed: false,
    compositionQuiz1: '',
    compositionQuiz2: '',
    backgroundPromptCopied: false,
    backgroundReady: false,
    heroPromptCopied: false,
    heroPromptCustom: '',
    heroReady: false,
    artworkPromptCopied: false,
    artworkPromptCustom: '',
    artworkReady: false,
    sceneConfig: createDefaultStartScreenSceneConfig(),
    sceneCustomInputs: {},
    titleEdited: false,
    subtitleEdited: false,
    buttonEdited: false,
    placementReviewed: false,
    mishaBuildDone: false,
    previewTested: false,
  };
}

export function hasCustomizedLevels(runnerGame: RunnerGameConfig): boolean {
  const levels = runnerGame.levels || [];
  if (levels.length !== 1 && levels.length !== 3) return true;
  if (Object.keys(runnerGame.objectSettings || {}).length > 0) return true;
  if (runnerGame.startScreen?.backgroundRef?.startsWith('blob:')) return true;
  const anyPoseBlob =
    Object.values(runnerGame.character?.poses || {}).some((p) => p.startsWith('blob:')) ||
    Boolean(runnerGame.character?.idleFrames?.some((p) => p.startsWith('blob:'))) ||
    Boolean(runnerGame.character?.runFrames?.some((p) => p.startsWith('blob:'))) ||
    Boolean(runnerGame.character?.jumpFrames?.some((p) => p.startsWith('blob:'))) ||
    Boolean(runnerGame.character?.fallFrames?.some((p) => p.startsWith('blob:')));
  if (anyPoseBlob) return true;

  const defaultLevels =
    levels.length === 1
      ? buildLesson1TestLevelForTheme(runnerGame.themeId)
      : buildDefaultLevelsForTheme(runnerGame.themeId);
  return levels.some((lvl, idx) => {
    const def = defaultLevels[idx];
    if (!def) return true;
    if (lvl.backgroundRef?.startsWith('blob:')) return true;
    if ([...lvl.obstacleRefs, ...lvl.collectibleRefs, ...(lvl.enemyRefs || [])].some((r) => r.startsWith('blob:'))) {
      return true;
    }
    if (lvl.primaryGoal || (lvl.bonusGoals && lvl.bonusGoals.length > 0)) return true;
    // Empty blank state from createEmptyRunnerGame shouldn't trigger destructive warning
    const isBlankEmpty = !lvl.backgroundRef && lvl.obstacleRefs.length === 0 && lvl.collectibleRefs.length === 0;
    if (isBlankEmpty) return false;
    if (lvl.gameplayMode === 'platformer' || lvl.tilemap) return true;
    return (
      lvl.speedPreset !== def.speedPreset ||
      lvl.jumpPreset !== def.jumpPreset ||
      lvl.density !== def.density ||
      lvl.pattern !== def.pattern ||
      lvl.durationSeconds !== def.durationSeconds ||
      lvl.name !== def.name ||
      lvl.backgroundRef !== def.backgroundRef ||
      (lvl.groundRef && def.groundRef && lvl.groundRef !== def.groundRef) ||
      (lvl.portalRef && def.portalRef && lvl.portalRef !== def.portalRef)
    );
  });
}

export const CURRENT_SCHEMA_VERSION = 7;

export function generateProjectId(): string {
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  const num = Math.floor(1000 + Math.random() * 9000);
  return `RGS-${num}-${rand}`;
}

export function generateBadgeId(): string {
  const num = Math.floor(100 + Math.random() * 900);
  return `#${num}`;
}

export function buildDefaultLevelsForTheme(themeId: ThemeId): RunnerLevelConfig[] {
  const bgs = BACKGROUND_PRESETS.filter((b) => b.themeId === themeId);
  const obs = OBJECT_PRESETS.filter((o) => o.themeId === themeId && o.kind === 'obstacle');
  const cols = OBJECT_PRESETS.filter((o) => o.themeId === themeId && o.kind === 'collectible');
  const themedEnemies = OBJECT_PRESETS.filter((o) => o.themeId === themeId && o.kind === 'enemy');
  const allEnemies = OBJECT_PRESETS.filter((o) => o.kind === 'enemy');
  const defaultEnemy = themedEnemies[0] || allEnemies[0];
  const defaultGroundRef = getDefaultGroundRefForTheme(themeId);
  const defaultPortalRef = getDefaultPortalRefForTheme(themeId);

  return [
    {
      id: `lvl-1-${themeId}`,
      name: bgs[0]?.title || 'Уровень 1',
      themeId,
      backgroundRef: bgs[0]?.ref || 'preset:bg:forest-1',
      groundRef: defaultGroundRef,
      portalRef: defaultPortalRef,
      groundColor: bgs[0]?.groundColor || '#3E6B48',
      groundAccentColor: bgs[0]?.groundAccentColor || '#66B05E',
      obstacleRefs: obs.slice(0, 1).map((o) => o.ref),
      collectibleRefs: cols.slice(0, 1).map((c) => c.ref),
      enemyRefs: [],
      enemyBehavior: 'patrol',
      collectibleEffect: 'points',
      hazardEffect: 'lose_life',
      collectiblePoints: 1,
      speedPreset: 'calm',
      jumpPreset: 'standard',
      density: 'low',
      pattern: 'classic',
      durationSeconds: 24,
      targetScore: 5,
    },
    {
      id: `lvl-2-${themeId}`,
      name: bgs[1]?.title || 'Уровень 2',
      themeId,
      backgroundRef: bgs[1]?.ref || 'preset:bg:forest-2',
      groundRef: defaultGroundRef,
      portalRef: defaultPortalRef,
      groundColor: bgs[1]?.groundColor || '#365C43',
      groundAccentColor: bgs[1]?.groundAccentColor || '#56A36B',
      obstacleRefs: obs.map((o) => o.ref),
      collectibleRefs: cols.map((c) => c.ref),
      enemyRefs: defaultEnemy ? [defaultEnemy.ref] : [],
      enemyBehavior: defaultEnemy?.behavior || 'patrol',
      collectibleEffect: 'points',
      hazardEffect: 'lose_life',
      collectiblePoints: 5,
      speedPreset: 'normal',
      jumpPreset: 'standard',
      density: 'normal',
      pattern: 'waves',
      durationSeconds: 28,
      targetScore: 15,
    },
    {
      id: `lvl-3-${themeId}`,
      name: bgs[2]?.title || 'Уровень 3',
      themeId,
      backgroundRef: bgs[2]?.ref || 'preset:bg:forest-3',
      groundRef: defaultGroundRef,
      portalRef: defaultPortalRef,
      groundColor: bgs[2]?.groundColor || '#2E4944',
      groundAccentColor: bgs[2]?.groundAccentColor || '#38B2AC',
      obstacleRefs: obs.map((o) => o.ref),
      collectibleRefs: cols.map((c) => c.ref),
      enemyRefs: defaultEnemy ? [defaultEnemy.ref] : [],
      enemyBehavior: 'fly',
      collectibleEffect: 'bonus',
      hazardEffect: 'lose_life',
      collectiblePoints: 10,
      speedPreset: 'fast',
      jumpPreset: 'high',
      density: 'normal',
      pattern: 'challenge',
      durationSeconds: 32,
      targetScore: 30,
    },
  ];
}

export function buildLesson1TestLevelForTheme(themeId: ThemeId): RunnerLevelConfig[] {
  return [buildDefaultLevelsForTheme(themeId)[0]];
}

export function buildDefaultPlatformerTilemap(
  themeId: ThemeId = 'forest',
  preset: PlatformerDifficultyPreset = 'easy',
  options?: {
    collectibleRef?: string;
    bonusRef?: string;
    hazardRef?: string;
    enemyRef?: string;
  },
): TilemapLevelData {
  const { topRef, fillRef } = getDefaultSurfaceTileRefForTheme(themeId);
  const cols = 48;
  const rows = 12;
  const tileSize = 45;
  const cells: TilemapCell[] = [];

  const put = (
    col: number,
    row: number,
    ref: string,
    category: TilemapCell['category'],
    kind: TilemapCell['kind'],
  ) => {
    cells.push({ col, row, ref, category, kind });
  };

  // Ground segments with 2-tile navigable gaps over abyss (cols 11..12, 23..24, 37..38)
  for (let c = 0; c < cols; c++) {
    const isPit =
      (c >= 11 && c <= 12) ||
      (c >= 23 && c <= 24) ||
      (c >= 37 && c <= 38);
    if (isPit) continue;
    put(c, 10, topRef, 'surface', 'solid');
    put(c, 11, fillRef, 'surface', 'solid');
  }

  // Raised starter platforms & staircase route
  for (let c = 5; c <= 7; c++) put(c, 7, 'preset:tile:plat-medium', 'platform', 'solid');
  for (let c = 15; c <= 16; c++) put(c, 8, 'preset:tile:plat-steps', 'platform', 'solid');
  for (let c = 18; c <= 20; c++) put(c, 6, 'preset:tile:plat-floating', 'platform', 'solid');
  for (let c = 30; c <= 33; c++) put(c, 5, 'preset:tile:plat-floating', 'platform', 'solid');
  for (let c = 40; c <= 41; c++) put(c, 8, 'preset:tile:plat-small', 'platform', 'solid');

  // Non-blocking decorative props
  put(1, 9, 'preset:tile:decor-sign', 'decor', 'decor');
  put(4, 9, 'preset:tile:decor-plant', 'decor', 'decor');
  put(14, 9, 'preset:tile:decor-rock', 'decor', 'decor');
  put(42, 9, 'preset:tile:decor-crystals', 'decor', 'decor');

  // Collectibles (coins + bonus crystal/star)
  const colRef = options?.collectibleRef || 'preset:col:desert-coin';
  const bonusRef = options?.bonusRef || 'preset:col:forest-crystal';
  [5, 6, 15, 19, 31, 32, 41].forEach((c, idx) => {
    const row =
      c === 6 ? 6 :
      c === 15 ? 7 :
      c === 19 ? 5 :
      c === 31 || c === 32 ? 4 :
      c === 41 ? 7 : 9;
    put(c, row, idx % 3 === 2 ? bonusRef : colRef, 'object', 'collectible');
  });

  // Hazards, spring jump pad, checkpoint flag & optional guard
  const hazRef = options?.hazardRef || 'preset:obs:forest-thorns';
  put(9, 9, hazRef, 'object', 'hazard');
  put(32, 9, hazRef, 'object', 'hazard');
  put(25, 9, 'preset:tile:obj-checkpoint', 'object', 'checkpoint');
  put(28, 9, 'preset:tile:obj-spring', 'object', 'spring');
  if (preset !== 'easy' && options?.enemyRef) {
    put(20, 9, options.enemyRef, 'object', 'enemy');
  }

  return {
    cols,
    rows,
    tileSize,
    cells,
    spawn: { col: 2, row: 9 },
    portal: { col: 44, row: 9 },
    moveSpeedPxSec: preset === 'hard' ? 320 : preset === 'medium' ? 290 : 265,
    jumpVelocityPxSec: preset === 'hard' ? 680 : 720,
    animFps: 10,
    difficultyPreset: preset,
  };
}

export function buildStarterManualPlatformerTilemap(
  themeId: ThemeId = 'forest',
  preset: PlatformerDifficultyPreset = 'easy',
): TilemapLevelData {
  const { topRef, fillRef } = getDefaultSurfaceTileRefForTheme(themeId);
  const cols = 48;
  const rows = 12;
  const tileSize = 45;
  const cells: TilemapCell[] = [];

  const put = (
    col: number,
    row: number,
    ref: string,
    category: TilemapCell['category'],
    kind: TilemapCell['kind'],
  ) => {
    cells.push({ col, row, ref, category, kind });
  };

  // Start terrace (cols 0..3, rows 10..11) — green Start clearly visible on left
  for (let c = 0; c <= 3; c++) {
    put(c, 10, topRef, 'surface', 'solid');
    put(c, 11, fillRef, 'surface', 'solid');
  }

  // Open buildable gap (cols 4..11) so child builds >= 5 connected road blocks themselves

  // Finish terrace (cols 12..16, rows 10..11) — yellow Finish clearly visible on initial screen
  for (let c = 12; c <= 16; c++) {
    put(c, 10, topRef, 'surface', 'solid');
    put(c, 11, fillRef, 'surface', 'solid');
  }

  return {
    cols,
    rows,
    tileSize,
    cells,
    spawn: { col: 2, row: 9 },
    portal: { col: 14, row: 9 },
    moveSpeedPxSec: preset === 'hard' ? 320 : preset === 'medium' ? 290 : 265,
    jumpVelocityPxSec: preset === 'hard' ? 680 : 720,
    animFps: 10,
    difficultyPreset: preset,
  };
}

export function getDefaultBossRefForTheme(themeId: ThemeId): string {
  if (themeId === 'cyber' || themeId === 'space') return 'preset:enemy:boss-cyberlord';
  if (themeId === 'desert' || themeId === 'ice') return 'preset:enemy:boss-titan';
  return 'preset:enemy:boss-forest';
}

export function buildBossArenaPlatformerTilemap(
  themeId: ThemeId = 'forest',
  options?: {
    bossRef?: string;
    collectibleRef?: string;
    hazardRef?: string;
  },
): TilemapLevelData {
  const { topRef, fillRef } = getDefaultSurfaceTileRefForTheme(themeId);
  const cols = 42;
  const rows = 12;
  const tileSize = 45;
  const cells: TilemapCell[] = [];

  const put = (
    col: number,
    row: number,
    ref: string,
    category: TilemapCell['category'],
    kind: TilemapCell['kind'],
  ) => {
    cells.push({ col, row, ref, category, kind });
  };

  // Approach corridor (cols 0..17) with light obstacle & checkpoint before the arena
  for (let c = 0; c < cols; c++) {
    if (c === 9 || c === 10) continue;
    put(c, 10, topRef, 'surface', 'solid');
    put(c, 11, fillRef, 'surface', 'solid');
  }

  // Approach stepping platform + spring + checkpoint
  for (let c = 7; c <= 12; c++) {
    put(c, 7, 'preset:tile:plat-medium', 'platform', 'solid');
  }
  put(16, 9, 'preset:tile:obj-checkpoint', 'object', 'checkpoint');
  put(5, 9, 'preset:tile:obj-spring', 'object', 'spring');

  // Boss arena side balconies (cols 20..23 and 34..37) for dodging & vertical counters
  for (let c = 20; c <= 23; c++) put(c, 7, 'preset:tile:plat-floating', 'platform', 'solid');
  for (let c = 34; c <= 37; c++) put(c, 7, 'preset:tile:plat-floating', 'platform', 'solid');
  for (let c = 27; c <= 30; c++) put(c, 5, 'preset:tile:plat-steps', 'platform', 'solid');

  // Arena collectibles & heal heart
  const colRef = options?.collectibleRef || 'preset:col:forest-crystal';
  put(8, 6, colRef, 'object', 'collectible');
  put(11, 6, colRef, 'object', 'collectible');
  put(21, 6, 'preset:col:bonus-heart', 'object', 'collectible');
  put(28, 4, colRef, 'object', 'collectible');
  put(35, 6, colRef, 'object', 'collectible');

  // Light approach hazard
  const hazRef = options?.hazardRef || 'preset:obs:forest-thorns';
  put(13, 9, hazRef, 'object', 'hazard');

  // Boss placed on wide arena floor
  const bossRef = options?.bossRef || getDefaultBossRefForTheme(themeId);
  put(31, 9, bossRef, 'object', 'enemy');

  return {
    cols,
    rows,
    tileSize,
    cells,
    spawn: { col: 2, row: 9 },
    portal: { col: 39, row: 9 },
    moveSpeedPxSec: 280,
    jumpVelocityPxSec: 730,
    animFps: 10,
    difficultyPreset: 'medium',
  };
}

export function ensureLesson3CampaignLevels(runnerGame: RunnerGameConfig): RunnerLevelConfig[] {
  const existing = runnerGame.levels || [];
  if (existing.length >= 3) return existing;

  const themeId = runnerGame.themeId || 'forest';
  const defaults = buildDefaultLevelsForTheme(themeId);
  const bgs = BACKGROUND_PRESETS.filter((b) => b.themeId === themeId);
  const cols = OBJECT_PRESETS.filter((o) => o.themeId === themeId && o.kind === 'collectible');
  const obs = OBJECT_PRESETS.filter((o) => o.themeId === themeId && o.kind === 'obstacle');
  const themedEnemies = OBJECT_PRESETS.filter((o) => o.themeId === themeId && o.kind === 'enemy');
  const allEnemies = OBJECT_PRESETS.filter((o) => o.kind === 'enemy');
  const normalEnemy = themedEnemies[0] || allEnemies[0];
  const bossRef = getDefaultBossRefForTheme(themeId);

  const lvl1: RunnerLevelConfig = existing[0]
    ? {
        ...existing[0],
        gameplayMode: existing[0].gameplayMode || 'platformer',
        tilemap: existing[0].tilemap || buildDefaultPlatformerTilemap(themeId, 'easy'),
      }
    : {
        ...defaults[0],
        gameplayMode: 'platformer',
        tilemap: buildDefaultPlatformerTilemap(themeId, 'easy'),
      };

  const result: RunnerLevelConfig[] = [lvl1];

  if (existing[1]) {
    result.push({
      ...existing[1],
      gameplayMode: existing[1].gameplayMode || 'platformer',
      tilemap:
        existing[1].tilemap ||
        buildDefaultPlatformerTilemap(themeId, 'medium', {
          collectibleRef: cols[0]?.ref,
          hazardRef: obs[0]?.ref,
          enemyRef: normalEnemy?.ref,
        }),
    });
  } else {
    const bg2 = bgs[1] ?? BACKGROUND_PRESETS[1] ?? BACKGROUND_PRESETS[0];
    const tm2 = buildDefaultPlatformerTilemap(themeId, 'medium', {
      collectibleRef: cols[0]?.ref,
      hazardRef: obs[0]?.ref,
      enemyRef: normalEnemy?.ref,
    });
    result.push({
      ...defaults[1],
      id: `lvl-2-${themeId}-${Date.now()}`,
      name: bg2?.title ? `Уровень 2 · ${bg2.title}` : 'Уровень 2 · Испытание',
      backgroundRef: bg2?.ref || defaults[1].backgroundRef,
      gameplayMode: 'platformer',
      tilemap: tm2,
      collectibleRefs: Array.from(
        new Set(tm2.cells.filter((c) => c.kind === 'collectible').map((c) => c.ref)),
      ),
      obstacleRefs: Array.from(
        new Set(tm2.cells.filter((c) => c.kind === 'hazard').map((c) => c.ref)),
      ),
      enemyRefs: normalEnemy ? [normalEnemy.ref] : [],
      primaryGoal: {
        type: 'collect_and_portal',
        label: 'Собрать кристаллы и дойти до портала',
        targetCount: 5,
      },
    });
  }

  const bg3 = bgs[2] ?? BACKGROUND_PRESETS[2] ?? BACKGROUND_PRESETS[0];
  const tm3 = buildBossArenaPlatformerTilemap(themeId, {
    bossRef,
    collectibleRef: cols[1]?.ref || cols[0]?.ref,
    hazardRef: obs[1]?.ref || obs[0]?.ref,
  });
  result.push({
    ...defaults[2],
    id: `lvl-3-boss-${themeId}-${Date.now()}`,
    name: bg3?.title ? `Уровень 3 · Арена (${bg3.title})` : 'Уровень 3 · Арена босса',
    backgroundRef: bg3?.ref || defaults[2].backgroundRef,
    gameplayMode: 'platformer',
    tilemap: tm3,
    collectibleRefs: Array.from(
      new Set(tm3.cells.filter((c) => c.kind === 'collectible').map((c) => c.ref)),
    ),
    obstacleRefs: Array.from(
      new Set(tm3.cells.filter((c) => c.kind === 'hazard').map((c) => c.ref)),
    ),
    enemyRefs: [bossRef],
    primaryGoal: {
      type: 'defeat_boss',
      label: 'Победить босса уровня',
    },
  });

  return result;
}

/**
 * Safely creates Level 2 for Lesson 3 by deep-cloning Level 1 so Level 1 remains intact,
 * giving Level 2 a distinct ID, name, and optional Lesson 3 panorama/story/assets.
 */
export function ensureLesson3Level2FromLevel1(
  runnerGame: RunnerGameConfig,
  options?: {
    title?: string;
    panoramaRef?: string;
    panoramaAspect?: '21:9' | '4:1' | '8:1';
    introStory?: RunnerLevelConfig['introStory'];
  },
): RunnerLevelConfig[] {
  const existing = runnerGame.levels || [];
  const themeId = runnerGame.themeId || 'forest';
  const defaults = buildDefaultLevelsForTheme(themeId);
  const lvl1: RunnerLevelConfig = existing[0]
    ? {
        ...existing[0],
        gameplayMode: existing[0].gameplayMode || 'platformer',
        tilemap: existing[0].tilemap || buildDefaultPlatformerTilemap(themeId, 'easy'),
      }
    : {
        ...defaults[0],
        gameplayMode: 'platformer',
        tilemap: buildDefaultPlatformerTilemap(themeId, 'easy'),
      };

  if (existing.length >= 2 && existing[1]) {
    const prev2 = existing[1];
    const next2: RunnerLevelConfig = {
      ...prev2,
      ...(options?.title ? { name: options.title } : {}),
      ...(options?.panoramaRef
        ? {
            backgroundRef: options.panoramaRef,
            backgroundScrollMode: 'panorama' as const,
            panoramicAspectPreset: options.panoramaAspect || prev2.panoramicAspectPreset || '4:1',
          }
        : {}),
    };
    return [lvl1, next2, ...existing.slice(2)];
  }

  const baseTm = lvl1.tilemap || buildDefaultPlatformerTilemap(themeId, 'easy');
  const clonedTm: TilemapLevelData = {
    ...baseTm,
    cells: (baseTm.cells || []).map((c) => ({
      ...c,
      ...(c.platformConfig ? { platformConfig: { ...c.platformConfig } } : {}),
      ...(c.hazardConfig ? { hazardConfig: { ...c.hazardConfig } } : {}),
      ...(c.enemyConfig ? { enemyConfig: { ...c.enemyConfig } } : {}),
    })),
    decorCells: (baseTm.decorCells || []).map((c) => ({ ...c })),
    spawn: { ...baseTm.spawn },
    portal: { ...baseTm.portal },
  };

  const lvl2: RunnerLevelConfig = {
    ...lvl1,
    id: `lvl-2-${themeId}-${Date.now()}`,
    name: options?.title || 'Уровень 2 · Новый мир',
    gameplayMode: 'platformer',
    speedPreset: lvl1.speedPreset === 'calm' ? 'normal' : lvl1.speedPreset,
    backgroundRef: options?.panoramaRef || lvl1.backgroundRef,
    backgroundScrollMode: options?.panoramaRef ? 'panorama' : lvl1.backgroundScrollMode,
    panoramicAspectPreset: options?.panoramaAspect || lvl1.panoramicAspectPreset,
    obstacleRefs: [...(lvl1.obstacleRefs || [])],
    collectibleRefs: [...(lvl1.collectibleRefs || [])],
    enemyRefs: [...(lvl1.enemyRefs || [])],
    tilemap: clonedTm,
  };

  return [lvl1, lvl2];
}

export function buildNeutralCharacterTestLevel(
  themeId: ThemeId = 'forest',
  options?: {
    disableJump?: boolean;
    animFps?: number;
  },
): RunnerLevelConfig {
  const cols = 48;
  const rows = 12;
  const tileSize = 45;
  const cells: TilemapCell[] = [];
  for (let c = 0; c < cols; c++) {
    cells.push({
      col: c,
      row: 10,
      ref: 'neutral:ground-top',
      category: 'surface',
      kind: 'solid',
    });
    cells.push({
      col: c,
      row: 11,
      ref: 'neutral:ground-fill',
      category: 'surface',
      kind: 'solid',
    });
  }

  return {
    id: options?.disableJump ? 'neutral-run-check' : 'neutral-final-check',
    name: options?.disableJump ? 'Тестовая площадка бега' : 'Тестовая площадка героя',
    themeId,
    gameplayMode: 'platformer',
    backgroundRef: '',
    groundRef: '',
    portalRef: '',
    groundColor: '#DCE6E4',
    groundAccentColor: '#20B5A7',
    obstacleRefs: [],
    collectibleRefs: [],
    enemyRefs: [],
    collectiblePoints: 1,
    speedPreset: 'normal',
    jumpPreset: 'standard',
    density: 'low',
    pattern: 'classic',
    durationSeconds: 30,
    targetScore: 1,
    tilemap: {
      cols,
      rows,
      tileSize,
      cells,
      spawn: { col: 8, row: 9 },
      portal: { col: 47, row: 9 },
      moveSpeedPxSec: 265,
      jumpVelocityPxSec: 720,
      animFps: options?.animFps || 10,
      difficultyPreset: 'easy',
      neutralTestMode: true,
      disableJump: Boolean(options?.disableJump),
    },
  };
}

export function createDefaultRunnerGame(
  themeId: ThemeId = 'forest',
  title = 'Прыжок через мир',
): RunnerGameConfig {
  const theme = THEME_PACKS.find((t) => t.id === themeId) ?? THEME_PACKS[0];
  const hero =
    CHARACTER_PRESETS.find((c) => c.id === theme.defaultHeroPresetId) ??
    CHARACTER_PRESETS[0];
  const levels = buildDefaultLevelsForTheme(themeId);

  return {
    themeId,
    lives: 3,
    startScreen: {
      layoutPreset: 'hero-right',
      title,
      subtitle: 'Собирай сокровища и перепрыгивай преграды!',
      buttonText: 'Начать игру',
      buttonSkin: 'pill',
      buttonColor: '#F3C54A',
      buttonTextColor: '#263D45',
      buttonOutline: true,
      buttonEffect: 'shadow-3d',
      titleColor: '#FFFFFF',
      titleStyle: 'playful',
      titleFont: 'rubik',
      titleEffect: 'shadow-3d',
      titleBacking: false,
      titleScale: 1,
      subtitleFontSize: 18,
      subtitleColor: '#FFFFFF',
      subtitleFont: 'onest',
      subtitleWeight: '600',
      subtitleItalic: false,
      subtitleEffect: 'soft-shadow',
      subtitleGap: 10,
      heroScale: 1,
      buttonScale: 1,
      backgroundRef: levels[0].backgroundRef,
      backgroundBrightness: 'light',
      decorativeEffects: {
        enabledEffects: [],
        intensity: 0.55,
        speed: 1,
      },
    },
    character: {
      presetId: hero.id,
      name: hero.name,
      scale: 1,
      baselineOffset: 0,
      poses: { ...hero.poses },
    },
    levels,
    audio: {
      enabled: true,
      musicVolume: 0.45,
      sfxVolume: 0.75,
      atmosphereVolume: 0.35,
      musicLoop: true,
      menuMusicId: 'calm',
      gameplayMusicId: themeId === 'space' || themeId === 'cyber' ? 'space' : themeId === 'forest' || themeId === 'clouds' ? 'adventure' : 'mystery',
      atmosphereId: 'none',
      sfxPresets: {
        ui_click: 'click-pop',
        game_start: 'start-chime',
        jump: 'jump-boing',
        shoot: 'shoot-laser',
        melee_attack: 'melee-slash',
        collect: 'collect-coin',
        coin_collect: 'collect-coin',
        obstacle_hit: 'hit-thud',
        player_damage: 'damage-ouch',
        life_lost: 'life-down',
        bomb_warning: 'bomb-beep',
        bomb_explosion: 'bomb-boom',
        enemy_hit: 'enemy-bonk',
        enemy_defeat: 'enemy-poof',
        portal_open: 'portal-whoosh',
        level_complete: 'level-fanfare',
        victory: 'victory-fanfare',
        game_over: 'gameover-soft',
      },
      customAudioMeta: {},
    },
    poster: {
      templateId: 'arcade',
      title,
      slogan: 'Беги, прыгай и открой все 3 уровня!',
      accentColor: theme.accentHex,
    },
    gameRules: createDefaultGameRules(),
    uiConfig: createDefaultGameUiConfig(undefined, themeId),
    display: {
      backgroundFit: 'cover-bleed',
      startScreenFit: 'cover-fill',
      edgeMarginPct: 2,
      touchMoveSide: 'left',
      touchButtonScale: 'normal',
      touchButtonOpacity: 'medium',
      touchControlsEnabled: true,
      deviceBackgroundScope: 'all',
      deviceBackgroundFits: {},
    },
  };
}

export function createEmptyRunnerGame(): RunnerGameConfig {
  const base = createDefaultRunnerGame('forest', '');
  return {
    ...base,
    startScreen: {
      ...base.startScreen,
      title: '',
      subtitle: '',
      backgroundRef: '',
    },
    character: {
      presetId: '',
      name: '',
      scale: 1,
      baselineOffset: 0,
      poses: {
        idle: '',
        runA: '',
        runB: '',
        jump: '',
        fall: '',
      },
    },
    levels: base.levels.slice(0, 1).map((lvl) => ({
      ...lvl,
      backgroundRef: '',
      groundRef: '',
      portalRef: '',
      obstacleRefs: [],
      collectibleRefs: [],
      enemyRefs: [],
    })),
    poster: {
      ...base.poster,
      title: '',
    },
  };
}

export function createStudentProfile(
  firstName: string,
  lastName: string,
  options?: { profileId?: string; badgeId?: string; avatarRef?: string },
): StudentProfile {
  const now = new Date().toISOString();
  const cleanFirst = firstName.trim();
  const cleanLast = lastName.trim();
  const displayName = `${cleanFirst} ${cleanLast}`.trim();
  return {
    profileId:
      options?.profileId ||
      `PRF-${Date.now().toString(36).toUpperCase().slice(-4)}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`,
    firstName: cleanFirst,
    lastName: cleanLast,
    displayName,
    badgeId: options?.badgeId || generateBadgeId(),
    ...(options?.avatarRef ? { avatarRef: options.avatarRef } : {}),
    createdAt: now,
    updatedAt: now,
    activeProjectId: null,
  };
}

export function createNewProject(
  firstName: string,
  lastName: string,
  options?: { ownerProfileId?: string; badgeId?: string },
): Project {
  const now = new Date().toISOString();
  const cleanFirst = firstName.trim();
  const cleanLast = lastName.trim();
  const displayName = `${cleanFirst} ${cleanLast}`.trim();
  const projectId = generateProjectId();
  const badgeId = options?.badgeId || generateBadgeId();

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    projectId,
    ...(options?.ownerProfileId ? { ownerProfileId: options.ownerProfileId } : {}),
    createdAt: now,
    updatedAt: now,
    studentFirstName: cleanFirst,
    studentLastName: cleanLast,
    studentDisplayName: displayName,
    badgeId,
    activeMissionId: 'mission-01',
    activeStepId: 'm1-s1-intro',
    gameBrief: {
      title: '',
      genre: '2D-раннер',
      gameplayGenre: '2d-auto-runner',
      hero: '',
      world: '',
      goal: '',
      obstacle: '',
      item: '',
      finale: '',
      visualStyle: '',
      moodPalette: '',
      collectibleIds: [],
      hazardIds: [],
      enemyIds: [],
    },
    runnerGame: createEmptyRunnerGame(),
    startScreenPipeline: createDefaultStartScreenPipeline(),
    buildEvents: [
      {
        id: `evt-${Date.now()}`,
        label: 'Студия запущена',
        detail: 'Подключена стартовая библиотека тем, 3D-персонажей и звуков.',
        createdAt: now,
      },
    ],
    prompts: [],
    assets: [],
    missions: {
      'mission-01': {
        missionId: 'mission-01',
        status: 'in_progress',
        steps: {
          'm1-s1-intro': {
            stepId: 'm1-s1-intro',
            status: 'in_progress',
            completedChecklist: [],
            updatedAt: now,
          },
        },
      },
      'mission-02': { missionId: 'mission-02', status: 'locked', steps: {} },
      'mission-03': { missionId: 'mission-03', status: 'locked', steps: {} },
      'mission-04': { missionId: 'mission-04', status: 'locked', steps: {} },
    },
    mentorApprovals: [],
    mentorFeedback: [
      {
        id: 'fb-welcome',
        missionId: 'mission-01',
        stepId: 'm1-s1-intro',
        author: 'mark',
        text: `Добро пожаловать в команду, ${displayName}! Твой рабочий бейдж ${badgeId} готов.`,
        createdAt: now,
      },
    ],
    coins: {
      balance: 0,
      transactions: [],
    },
    achievements: [
      {
        achievementId: 'new-employee',
        unlockedAt: now,
        missionId: 'mission-01',
      },
    ],
    reflections: [],
    checkpoints: [
      {
        checkpointId: 'CP01',
        label: 'Регистрация сотрудника',
        missionId: 'mission-01',
        createdAt: now,
      },
    ],
  };
}

export function appendBuildEvent(
  events: BuildEventRecord[],
  label: string,
  detail: string,
): BuildEventRecord[] {
  const next: BuildEventRecord = {
    id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    label,
    detail,
    createdAt: new Date().toISOString(),
  };
  return [next, ...events].slice(0, 25);
}

const V2_TO_V3_ACHIEVEMENT_MAP: Record<string, string> = {
  'first-step': 'new-employee',
  'idea-author': 'idea-ready',
  'hero-creator': 'my-hero',
  'first-project': 'first-design',
  'world-expands': 'level-master',
  'release-master': 'release',
};

export function migrateProjectV2ToV3(raw: Record<string, unknown>): Project {
  const now = new Date().toISOString();
  const displayName = String(raw.studentDisplayName || 'Дизайнер Студии').trim();
  const parts = displayName.split(/\s+/);
  const firstName = String(raw.studentFirstName || parts[0] || displayName);
  const lastName = String(raw.studentLastName || parts.slice(1).join(' ') || 'Студия');
  const brief = migrateLegacyBriefGenreAndMood(
    (raw.gameBrief as Partial<GameBrief>) || {
      title: 'Моя игра',
      genre: 'Приключение',
      hero: 'Исследователь',
      world: 'Волшебный мир',
      goal: 'Добежать до портала',
      obstacle: 'Преграды',
      item: 'Кристаллы',
      finale: 'Победа',
      visualStyle: 'Стилизованная графика',
      moodPalette: '',
    },
  );

  const oldAchievements = Array.isArray(raw.achievements)
    ? (raw.achievements as AchievementRecord[])
    : [];
  const mappedAchievements: AchievementRecord[] = oldAchievements.map((a) => ({
    ...a,
    achievementId: V2_TO_V3_ACHIEVEMENT_MAP[a.achievementId] || a.achievementId,
  }));

  const rawRunner = (raw.runnerGame as RunnerGameConfig) || createDefaultRunnerGame('forest', brief.title || 'Моя игра');
  const runnerGame: RunnerGameConfig = {
    ...rawRunner,
    gameRules: migrateGameRulesToV5(rawRunner.gameRules),
    objectSettings: rawRunner.objectSettings || {},
    uiConfig: normalizeGameUiConfig(rawRunner.uiConfig, rawRunner.themeId),
  };

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    projectId: String(raw.projectId || generateProjectId()),
    createdAt: String(raw.createdAt || now),
    updatedAt: now,
    lastZipExportAt: raw.lastZipExportAt ? String(raw.lastZipExportAt) : undefined,
    studentFirstName: firstName,
    studentLastName: lastName,
    studentDisplayName: `${firstName} ${lastName}`.trim(),
    badgeId: String(raw.badgeId || generateBadgeId()),
    activeMissionId: 'mission-01',
    activeStepId: 'm1-s1-intro',
    gameBrief: brief,
    runnerGame,
    startScreenPipeline: (raw.startScreenPipeline as StartScreenPipelineState) || createDefaultStartScreenPipeline(),
    buildEvents: [
      {
        id: `evt-migrate-${Date.now()}`,
        label: 'Импорт проекта v2.1',
        detail: 'Сохранены имя, ReCoins, достижения и история комментариев из прошлой версии.',
        createdAt: now,
      },
    ],
    prompts: Array.isArray(raw.prompts) ? (raw.prompts as Project['prompts']) : [],
    assets: Array.isArray(raw.assets) ? (raw.assets as Project['assets']) : [],
    missions: {
      'mission-01': { missionId: 'mission-01', status: 'in_progress', steps: {} },
      'mission-02': { missionId: 'mission-02', status: 'locked', steps: {} },
      'mission-03': { missionId: 'mission-03', status: 'locked', steps: {} },
      'mission-04': { missionId: 'mission-04', status: 'locked', steps: {} },
    },
    mentorApprovals: Array.isArray(raw.mentorApprovals)
      ? (raw.mentorApprovals as Project['mentorApprovals'])
      : [],
    mentorFeedback: Array.isArray(raw.mentorFeedback)
      ? (raw.mentorFeedback as Project['mentorFeedback'])
      : [],
    coins: (raw.coins as CoinWallet) || { balance: 0, transactions: [] },
    achievements: mappedAchievements,
    reflections: Array.isArray(raw.reflections)
      ? (raw.reflections as Project['reflections'])
      : [],
    checkpoints: Array.isArray(raw.checkpoints)
      ? (raw.checkpoints as Project['checkpoints'])
      : [],
    migratedFromV2: true,
  };
}

const MISSION_ORDER = ['mission-01', 'mission-02', 'mission-03', 'mission-04'] as const;

export function isMissionUnlocked(project: Project, missionId: string): boolean {
  if (missionId === 'mission-01') return true;
  const progress = project.missions[missionId];
  if (progress?.startedWithStarterKit) return true;
  if (progress?.status === 'in_progress' || progress?.status === 'completed') return true;
  const idx = MISSION_ORDER.indexOf(missionId as (typeof MISSION_ORDER)[number]);
  if (idx <= 0) return true;
  const prevMissionId = MISSION_ORDER[idx - 1];
  const prevProgress = project.missions[prevMissionId];
  if (prevProgress?.status === 'completed') return true;
  if (prevMissionId === 'mission-02' && prevProgress) {
    const q = prevProgress.lesson2Quests;
    const levelVerified = Boolean(
      q?.playtestReachedFinish ||
        prevProgress.steps?.['m2-s7-level-build']?.interactionData?.level1Victory ||
        prevProgress.steps?.['m2-s8-finish-play']?.interactionData?.level1Victory ||
        prevProgress.steps?.['m2-s8-finish-play']?.status === 'approved',
    );
    if (Boolean(q?.freeBuildUnlocked) && levelVerified) return true;
  }
  return false;
}

export function awardCoinsIdempotent(
  wallet: CoinWallet,
  amount: number,
  reason: string,
  idempotencyKey: string,
  missionId?: string,
  stepId?: string,
): CoinWallet {
  if (amount <= 0) return wallet;
  if (wallet.transactions.some((tx) => tx.idempotencyKey === idempotencyKey)) {
    return wallet;
  }
  return {
    balance: wallet.balance + amount,
    transactions: [
      {
        id: `coin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        amount,
        reason,
        missionId,
        stepId,
        idempotencyKey,
        createdAt: new Date().toISOString(),
      },
      ...wallet.transactions,
    ],
  };
}

export function unlockAchievementOnce(
  list: AchievementRecord[],
  achievementId: string,
  missionId?: string,
): AchievementRecord[] {
  if (list.some((item) => item.achievementId === achievementId)) {
    return list;
  }
  return [
    ...list,
    {
      achievementId,
      unlockedAt: new Date().toISOString(),
      missionId,
    },
  ];
}

const POSE_KEYS: PoseKey[] = ['idle', 'runA', 'runB', 'jump', 'fall'];
const EXTRA_POSE_KEYS: Array<'attack' | 'hit' | 'death'> = ['attack', 'hit', 'death'];

export function normalizeCharacterPoseWorkflow(
  character?: RunnerCharacterConfig,
): RunnerCharacterConfig {
  const safePoses: CharacterPosesMap = {
    idle: character?.poses?.idle || '',
    runA: character?.poses?.runA || '',
    runB: character?.poses?.runB || '',
    jump: character?.poses?.jump || '',
    fall: character?.poses?.fall || '',
    ...(character?.poses?.attack ? { attack: character.poses.attack } : {}),
    ...(character?.poses?.hit || character?.poses?.hurt
      ? { hit: character.poses.hit || character.poses.hurt }
      : {}),
    ...(character?.poses?.death ? { death: character.poses.death } : {}),
  };
  const existingWorkflow = character?.poseWorkflow || {};
  const nextWorkflow: Partial<Record<CharacterPoseSlotKey, PoseSlotMeta>> = {};

  for (const slot of POSE_KEYS) {
    const existingMeta = existingWorkflow[slot];
    const ref = safePoses[slot];
    if (existingMeta) {
      nextWorkflow[slot] = { ...existingMeta };
    } else if (ref) {
      if (ref.startsWith('blob:')) {
        nextWorkflow[slot] = {
          status: 'verified',
          source: 'upload',
        };
      } else if (ref.startsWith('preset:char:') && character?.presetId) {
        nextWorkflow[slot] = {
          status: 'verified',
          source: 'studio-preset',
        };
      }
    }
  }
  for (const slot of EXTRA_POSE_KEYS) {
    const existingMeta = existingWorkflow[slot];
    const ref = safePoses[slot];
    if (existingMeta) {
      nextWorkflow[slot] = { ...existingMeta };
    } else if (ref && ref.startsWith('blob:')) {
      nextWorkflow[slot] = {
        status: 'verified',
        source: 'upload',
      };
    }
  }

  const filterFrameRefs = (raw?: unknown): string[] | undefined => {
    if (!Array.isArray(raw)) return undefined;
    const filtered = raw.filter((r): r is string => typeof r === 'string' && r.length > 0);
    return filtered.length > 0 ? filtered : undefined;
  };

  const normalizedIdleFrames = filterFrameRefs(character?.idleFrames);
  const normalizedRunFrames = filterFrameRefs(character?.runFrames);
  const normalizedJumpFrames = filterFrameRefs(character?.jumpFrames);
  const normalizedFallFrames = filterFrameRefs(character?.fallFrames);
  const normalizedAttackFrames = filterFrameRefs(character?.attackFrames);
  const normalizedHitFrames = filterFrameRefs(character?.hitFrames || character?.hurtFrames);
  const normalizedDeathFrames = filterFrameRefs(character?.deathFrames);

  const sanitizeMeta = (v: NonNullable<RunnerCharacterConfig['runVideoMeta']>) => ({
    ...v,
    ...(typeof v.recommendedBgHex === 'string' && v.recommendedBgHex.trim()
      ? { recommendedBgHex: v.recommendedBgHex.trim() }
      : {}),
    ...(typeof v.globalVerticalOffset === 'number'
      ? { globalVerticalOffset: Math.max(-72, Math.min(72, Math.round(v.globalVerticalOffset))) }
      : {}),
    ...(typeof v.appliedGlobalVerticalOffset === 'number'
      ? {
          appliedGlobalVerticalOffset: Math.max(
            -72,
            Math.min(72, Math.round(v.appliedGlobalVerticalOffset)),
          ),
        }
      : {}),
    ...(v.extractionDensity === 'less' ||
    v.extractionDensity === 'standard' ||
    v.extractionDensity === 'more'
      ? { extractionDensity: v.extractionDensity }
      : {}),
    ...(v.bgRemovalMethod === 'photoroom' ||
    v.bgRemovalMethod === 'auto' ||
    v.bgRemovalMethod === 'manual'
      ? { bgRemovalMethod: v.bgRemovalMethod }
      : {}),
    ...(Array.isArray(v.photoroomChecklistIds)
      ? {
          photoroomChecklistIds: v.photoroomChecklistIds.filter(
            (id): id is string => typeof id === 'string' && id.length > 0,
          ),
        }
      : {}),
    ...(v.photoroomChecklistConfirmed !== undefined
      ? { photoroomChecklistConfirmed: Boolean(v.photoroomChecklistConfirmed) }
      : {}),
    ...(Array.isArray(v.manualOffsets)
      ? {
          manualOffsets: v.manualOffsets.map((o) => ({
            dx: Number(o.dx) || 0,
            dy: Number(o.dy) || 0,
          })),
        }
      : {}),
    ...(Array.isArray(v.frameMaskRecords)
      ? {
          frameMaskRecords: v.frameMaskRecords
            .map((rec) => {
              if (!rec || typeof rec !== 'object') return null;
              const rawRec = rec as unknown as Record<string, unknown>;
              const rawSlot =
                typeof rawRec.slotIndex === 'number'
                  ? rawRec.slotIndex
                  : typeof rawRec.frameIndex === 'number'
                    ? rawRec.frameIndex
                    : null;
              if (rawSlot === null) return null;
              return {
                slotIndex: Math.max(0, Math.round(rawSlot)),
                ...(typeof rec.width === 'number' && rec.width > 0
                  ? { width: Math.round(rec.width) }
                  : {}),
                ...(typeof rec.height === 'number' && rec.height > 0
                  ? { height: Math.round(rec.height) }
                  : {}),
                ...(typeof rec.originalAssetId === 'string' && rec.originalAssetId
                  ? { originalAssetId: rec.originalAssetId }
                  : {}),
                ...(typeof rec.autoMaskAssetId === 'string' && rec.autoMaskAssetId
                  ? { autoMaskAssetId: rec.autoMaskAssetId }
                  : {}),
                ...(typeof rec.effectiveMaskAssetId === 'string' && rec.effectiveMaskAssetId
                  ? { effectiveMaskAssetId: rec.effectiveMaskAssetId }
                  : {}),
                ...(typeof rec.manualTouchedAssetId === 'string' && rec.manualTouchedAssetId
                  ? { manualTouchedAssetId: rec.manualTouchedAssetId }
                  : {}),
                hasManualEdits: Boolean(rec.hasManualEdits),
                status:
                  rec.status === 'manual' || rec.status === 'needs_review' || rec.status === 'processed'
                    ? rec.status
                    : undefined,
                reviewReasons: Array.isArray(rec.reviewReasons)
                  ? rec.reviewReasons.filter((r): r is string => typeof r === 'string' && r.length > 0)
                  : undefined,
                ...(rec.bgRemovalSource === 'photoroom' ||
                rec.bgRemovalSource === 'auto' ||
                rec.bgRemovalSource === 'manual'
                  ? { bgRemovalSource: rec.bgRemovalSource }
                  : {}),
                ...(typeof rec.processedAssetId === 'string' && rec.processedAssetId
                  ? { processedAssetId: rec.processedAssetId }
                  : {}),
                ...(typeof rec.processedFileName === 'string' && rec.processedFileName
                  ? { processedFileName: rec.processedFileName }
                  : {}),
                ...(rec.transparentCheckPassed !== undefined
                  ? { transparentCheckPassed: Boolean(rec.transparentCheckPassed) }
                  : {}),
                ...(typeof rec.transparentCheckWarning === 'string' && rec.transparentCheckWarning
                  ? { transparentCheckWarning: rec.transparentCheckWarning }
                  : {}),
              };
            })
            .filter((rec): rec is NonNullable<typeof rec> => rec !== null),
        }
      : {}),
  });

  const normalizedMotionMethods = character?.motionMethods
    ? { ...character.motionMethods }
    : undefined;
  const normalizedMotionVideoMeta = character?.motionVideoMeta
    ? Object.fromEntries(
        Object.entries(character.motionVideoMeta).map(([k, v]) => [k, v ? sanitizeMeta(v) : v]),
      )
    : undefined;
  const normalizedMotionStatuses = character?.motionStatuses
    ? { ...character.motionStatuses }
    : undefined;
  const preservedLesson1HeroRef = character?.lesson1HeroRef || safePoses.idle || undefined;

  return {
    presetId: character?.presetId || '',
    name: character?.name || '',
    scale: typeof character?.scale === 'number' ? character.scale : 1,
    baselineOffset: typeof character?.baselineOffset === 'number' ? character.baselineOffset : 0,
    poses: safePoses,
    ...(preservedLesson1HeroRef ? { lesson1HeroRef: preservedLesson1HeroRef } : {}),
    ...(character?.lesson2Stage ? { lesson2Stage: character.lesson2Stage } : {}),
    ...(character?.idleSidePoseConfirmed !== undefined
      ? { idleSidePoseConfirmed: Boolean(character.idleSidePoseConfirmed) }
      : {}),
    ...(character?.runCheckConfirmed !== undefined
      ? { runCheckConfirmed: Boolean(character.runCheckConfirmed) }
      : {}),
    ...(normalizedIdleFrames ? { idleFrames: normalizedIdleFrames } : {}),
    ...(normalizedRunFrames ? { runFrames: normalizedRunFrames } : {}),
    ...(normalizedJumpFrames ? { jumpFrames: normalizedJumpFrames } : {}),
    ...(normalizedFallFrames ? { fallFrames: normalizedFallFrames } : {}),
    ...(normalizedAttackFrames ? { attackFrames: normalizedAttackFrames } : {}),
    ...(normalizedHitFrames ? { hitFrames: normalizedHitFrames } : {}),
    ...(normalizedDeathFrames ? { deathFrames: normalizedDeathFrames } : {}),
    ...(character?.runVideoMeta ? { runVideoMeta: sanitizeMeta(character.runVideoMeta) } : {}),
    ...(normalizedMotionMethods ? { motionMethods: normalizedMotionMethods } : {}),
    ...(normalizedMotionVideoMeta ? { motionVideoMeta: normalizedMotionVideoMeta } : {}),
    ...(normalizedMotionStatuses ? { motionStatuses: normalizedMotionStatuses } : {}),
    ...(character?.spriteSettings
      ? {
          spriteSettings: clampCharacterSpriteSettings(
            character.spriteSettings,
            character.runVideoMeta?.fps,
          ),
        }
      : {}),
    poseWorkflow: nextWorkflow,
    singlePoseMode: Boolean(character?.singlePoseMode),
    lastPromptSignature: character?.lastPromptSignature,
    ...(character?.gameplay ? { gameplay: clampHeroGameplayConfig(character.gameplay) } : {}),
  };
}

const LEGACY_MISSION2_STEP_MAP: Record<string, string> = {
  'm2-s1-intro': 'm2-s1-intro',
  'm2-s2-prompt': 'm2-s2-video-prompt',
  'm2-s3-poses': 'm2-s5-motion-check',
  'm2-s4b-rules': 'm2-s6-game-setup',
  'm2-s4-level1-gameplay': 'm2-s7-level-build',
  'm2-s6-level-build': 'm2-s7-level-build',
  'm2-s7-items-hazards': 'm2-s7-level-build',
  'm2-s5-sound': 'm2-s8-finish-play',
  'm2-s6-mentor': 'm2-s8-finish-play',
  'm2-s8-finish-play': 'm2-s8-finish-play',
};

const STEP_STATUS_PRIORITY: Record<string, number> = {
  not_started: 0,
  in_progress: 1,
  ready_for_check: 2,
  needs_revision: 3,
  awaiting_mentor: 4,
  self_checked: 5,
  approved: 6,
};

const CURRENT_L2_QUEST_IDS = [
  'q1_route',
  'q2_platforms',
  'q3_decor',
  'q2_obstacle',
  'q4_collectible',
  'q5_enemy',
  'q6_playtest',
] as const;

function normalizeLegacyLesson2Quests(
  raw?: Project['missions'][string]['lesson2Quests'],
  rawMission?: Project['missions'][string],
  gameSetupConfigured?: boolean,
): Project['missions'][string]['lesson2Quests'] {
  if (!raw) return undefined;
  const rawSet = new Set(Array.isArray(raw.completedIds) ? raw.completedIds : []);
  const hasRealVictory = Boolean(
    raw.playtestReachedFinish ||
      rawMission?.steps?.['m2-s7-level-build']?.interactionData?.level1Victory ||
      rawMission?.steps?.['m2-s8-finish-play']?.interactionData?.level1Victory ||
      rawMission?.steps?.['m2-s8-finish-play']?.status === 'approved',
  );
  const hasStep6Done = Boolean(
    gameSetupConfigured ||
      rawMission?.steps?.['m2-s6-game-setup']?.status === 'self_checked' ||
      rawMission?.steps?.['m2-s6-game-setup']?.status === 'approved' ||
      rawMission?.steps?.['m2-s6-game-setup']?.interactionData?.gameSetupConfigured,
  );
  const legacyFullyCompleted = Boolean(
    rawMission?.status === 'completed' &&
      hasRealVictory &&
      (raw.freeBuildUnlocked ||
        rawSet.size >= 7 ||
        rawMission?.steps?.['m2-s8-finish-play']?.status === 'approved'),
  );

  if (legacyFullyCompleted) {
    return {
      ...raw,
      completedIds: [...CURRENT_L2_QUEST_IDS],
      needsRecheckIds: [],
      goalConfigured: true,
      playtestReachedFinish: true,
      editorOnboardingCompleted: Boolean(raw.editorOnboardingCompleted),
      freeBuildUnlocked: true,
    };
  }

  // Otherwise keep only still-valid new quest IDs; never mark Lesson 2 completed without Step 6 + finish victory.
  const validSet = new Set<string>(CURRENT_L2_QUEST_IDS);
  const completed = CURRENT_L2_QUEST_IDS.filter((id) => {
    if (!validSet.has(id) || !rawSet.has(id)) return false;
    if (id === 'q6_playtest' && !hasRealVictory) return false;
    return true;
  });
  const freeBuildUnlocked = Boolean(
    hasStep6Done && hasRealVictory && completed.length >= CURRENT_L2_QUEST_IDS.length,
  );

  return {
    ...raw,
    completedIds: completed,
    ...(freeBuildUnlocked
      ? { needsRecheckIds: [] }
      : {
          needsRecheckIds: (raw.needsRecheckIds ?? []).filter((id) =>
            (completed as readonly string[]).includes(id),
          ),
        }),
    goalConfigured: Boolean(raw.goalConfigured || hasStep6Done),
    playtestReachedFinish: hasRealVictory,
    editorOnboardingCompleted: Boolean(raw.editorOnboardingCompleted),
    freeBuildUnlocked,
  };
}

function migrateLegacyMission2Steps(
  rawMission?: Project['missions'][string],
  gameSetupConfigured?: boolean,
): Project['missions'][string] | undefined {
  if (!rawMission) return undefined;
  const oldSteps = rawMission.steps || {};
  const hasLegacyKeys = Object.keys(oldSteps).some(
    (k) =>
      k === 'm2-s2-prompt' ||
      k === 'm2-s3-poses' ||
      k === 'm2-s4-level1-gameplay' ||
      k === 'm2-s4b-rules' ||
      k === 'm2-s5-sound' ||
      k === 'm2-s6-mentor' ||
      k === 'm2-s6-level-build' ||
      k === 'm2-s7-items-hazards',
  );

  const nextSteps: Project['missions'][string]['steps'] = hasLegacyKeys ? {} : { ...oldSteps };
  if (hasLegacyKeys) {
    for (const [oldId, state] of Object.entries(oldSteps)) {
      const newId = LEGACY_MISSION2_STEP_MAP[oldId] || oldId;
      const prev = nextSteps[newId];
      if (!prev) {
        nextSteps[newId] = {
          ...state,
          stepId: newId,
          interactionData: { ...(state.interactionData || {}) },
          completedChecklist: [...(state.completedChecklist || [])],
        };
      } else {
        const prevRank = STEP_STATUS_PRIORITY[prev.status] ?? 0;
        const nextRank = STEP_STATUS_PRIORITY[state.status] ?? 0;
        nextSteps[newId] = {
          stepId: newId,
          status: nextRank >= prevRank ? state.status : prev.status,
          completedChecklist: Array.from(
            new Set([...(prev.completedChecklist || []), ...(state.completedChecklist || [])]),
          ),
          interactionData: {
            ...(prev.interactionData || {}),
            ...(state.interactionData || {}),
          },
          updatedAt:
            (state.updatedAt || '') > (prev.updatedAt || '') ? state.updatedAt : prev.updatedAt,
        };
      }
    }
  }

  const normalizedQuests = normalizeLegacyLesson2Quests(
    rawMission.lesson2Quests,
    rawMission,
    gameSetupConfigured,
  );
  const hasStep6Done = Boolean(
    gameSetupConfigured ||
      nextSteps['m2-s6-game-setup']?.status === 'self_checked' ||
      nextSteps['m2-s6-game-setup']?.status === 'approved' ||
      nextSteps['m2-s6-game-setup']?.interactionData?.gameSetupConfigured ||
      rawMission.status === 'completed',
  );
  const hasRealVictory = Boolean(
    normalizedQuests?.playtestReachedFinish ||
      nextSteps['m2-s7-level-build']?.interactionData?.level1Victory ||
      nextSteps['m2-s8-finish-play']?.interactionData?.level1Victory ||
      nextSteps['m2-s8-finish-play']?.status === 'approved',
  );
  const resolvedCompleted = Boolean(
    (rawMission.status === 'completed' && hasRealVictory && (normalizedQuests?.freeBuildUnlocked ?? true)) ||
      (hasStep6Done && hasRealVictory && (normalizedQuests?.completedIds.length ?? 0) >= CURRENT_L2_QUEST_IDS.length),
  );
  const resolvedStatus = resolvedCompleted ? 'completed' : 'in_progress';

  if (resolvedCompleted && !nextSteps['m2-s6-game-setup']) {
    nextSteps['m2-s6-game-setup'] = {
      stepId: 'm2-s6-game-setup',
      status: 'self_checked',
      completedChecklist: [],
      interactionData: { gameSetupConfigured: true },
      updatedAt: rawMission.completedAt || new Date().toISOString(),
    };
  }

  return {
    ...rawMission,
    status:
      (rawMission.status === 'locked' || rawMission.status === 'available') && !hasLegacyKeys
        ? rawMission.status
        : resolvedStatus,
    ...(resolvedCompleted
      ? { completedAt: rawMission.completedAt || new Date().toISOString() }
      : { completedAt: undefined }),
    steps: nextSteps,
    ...(normalizedQuests ? { lesson2Quests: normalizedQuests } : {}),
  };
}

const LEGACY_MISSION3_STEP_MAP: Record<string, string> = {
  'm3-s1-intro': 'm3-s0-intro',
  'm3-s2-quiz': 'm3-s0-intro',
  'm3-s3-levels': 'm3-s6-level2',
  'm3-s4-sfx-states': 'm3-s6-level2',
  'm3-s5-playthrough': 'm3-s6-level2',
  'm3-s6-mentor': 'm3-s7-complete',
};

const LEGACY_MISSION4_ACTIVE_STEP_MAP: Record<string, string> = {
  'm4-s1-intro': 'm4-s1-adventure',
  'm4-s2-poster': 'm4-s5-poster',
  'm4-s2-playtest': 'm4-s4-playtest',
  'm4-s3-playtest': 'm4-s4-playtest',
  'm4-s4-sound': 'm4-s2-sound',
  'm4-s4-codelab': 'm4-s8-release',
  'm4-s5-export': 'm4-s8-release',
  'm4-s5-knowledge': 'm4-s6-designer-questions',
  'm4-s6-release': 'm4-s8-release',
  'm4-s6-mentor': 'm4-s8-release',
  'm4-s7-reflection': 'm4-s8-release',
};

function migrateLegacyMission3Steps(
  rawMission?: Project['missions'][string],
): Project['missions'][string] | undefined {
  if (!rawMission) return undefined;
  const oldSteps = rawMission.steps || {};
  const hasLegacyKeys = Object.keys(oldSteps).some((k) => k in LEGACY_MISSION3_STEP_MAP);
  if (!hasLegacyKeys) return rawMission;

  const nextSteps: Project['missions'][string]['steps'] = {};
  for (const [oldId, state] of Object.entries(oldSteps)) {
    const newId = LEGACY_MISSION3_STEP_MAP[oldId] || oldId;
    const prev = nextSteps[newId];
    if (!prev) {
      nextSteps[newId] = {
        ...state,
        stepId: newId,
        interactionData: { ...(state.interactionData || {}) },
        completedChecklist: [...(state.completedChecklist || [])],
      };
    } else {
      const prevRank = STEP_STATUS_PRIORITY[prev.status] ?? 0;
      const nextRank = STEP_STATUS_PRIORITY[state.status] ?? 0;
      nextSteps[newId] = {
        stepId: newId,
        status: nextRank >= prevRank ? state.status : prev.status,
        completedChecklist: Array.from(
          new Set([...(prev.completedChecklist || []), ...(state.completedChecklist || [])]),
        ),
        interactionData: {
          ...(prev.interactionData || {}),
          ...(state.interactionData || {}),
        },
        updatedAt:
          (state.updatedAt || '') > (prev.updatedAt || '') ? state.updatedAt : prev.updatedAt,
      };
    }
  }
  return {
    ...rawMission,
    steps: nextSteps,
  };
}

function repairCorruptedHeroBrief(
  brief: GameBrief,
  pipelineDesign?: Project['startScreenPipeline'],
): GameBrief {
  const rawHero = (brief.hero || '').trim();
  const app = brief.heroAppearance;
  const sanitizedApp = app
    ? {
        ...app,
        ...(app.customCreatureType !== undefined
          ? { customCreatureType: cleanDuplicatedHeroText(app.customCreatureType) }
          : {}),
        ...(app.customRole !== undefined ? { customRole: cleanDuplicatedHeroText(app.customRole) } : {}),
        ...(app.customStandoutDetail !== undefined
          ? { customStandoutDetail: cleanDuplicatedHeroText(app.customStandoutDetail) }
          : {}),
        ...(app.customHairOrHead !== undefined
          ? { customHairOrHead: cleanDuplicatedHeroText(app.customHairOrHead) }
          : {}),
        ...(app.customFaceFeature !== undefined
          ? { customFaceFeature: cleanDuplicatedHeroText(app.customFaceFeature) }
          : {}),
        ...(app.customClothing !== undefined
          ? { customClothing: cleanDuplicatedHeroText(app.customClothing) }
          : {}),
        ...(app.customAccessories !== undefined
          ? { customAccessories: cleanDuplicatedHeroText(app.customAccessories) }
          : {}),
        ...(app.customNotes !== undefined ? { customNotes: cleanDuplicatedHeroText(app.customNotes) } : {}),
      }
    : undefined;

  const corrupted = isCorruptedHeroDescription(rawHero);
  if (!corrupted) {
    return sanitizedApp ? { ...brief, heroAppearance: sanitizedApp } : brief;
  }

  const resolved = resolveHeroAppearance({ ...brief, heroAppearance: sanitizedApp }, pipelineDesign?.heroDesign);
  const autoRebuilt = summarizeHeroAppearance('', resolved).trim();
  const cleanedRaw = cleanDuplicatedHeroText(rawHero).trim();
  const nextHero = autoRebuilt || cleanedRaw;
  const needsReview = !autoRebuilt && (!cleanedRaw || cleanedRaw.length < 2);

  return {
    ...brief,
    ...(sanitizedApp ? { heroAppearance: sanitizedApp } : {}),
    hero: nextHero,
    heroIsAutoSummary: Boolean(autoRebuilt),
    heroNeedsReviewNotice: needsReview,
  };
}

export function getMaxColsForLevel(levelIndex: number): number {
  return levelIndex === 0 ? 64 : 120;
}

export function normalizeLoadedProject(project: Project): Project {
  const fallbackThemeId = project.runnerGame?.themeId || 'forest';
  const legacyLevelStorySource = (project.runnerGame?.levels || []).find(
    (l) => Boolean(l?.introStory && (l.introStory.text?.trim() || l.introStory.title?.trim() || l.introStory.enabled !== undefined)),
  );
  const levels = (project.runnerGame?.levels || []).map((lvl, lvlIdx) => {
    const lvlTheme = lvl.themeId || fallbackThemeId;
    const hasScene = Boolean(lvl.backgroundRef || lvl.obstacleRefs?.length || lvl.collectibleRefs?.length);
    const maxCols = getMaxColsForLevel(lvlIdx);
    const clampedCols = lvl.tilemap
      ? Math.max(24, Math.min(maxCols, Number(lvl.tilemap.cols) || 48))
      : 48;
    const normalizedTilemap: TilemapLevelData | undefined = lvl.tilemap
      ? {
          cols: clampedCols,
          rows: Math.max(8, Math.min(20, Number(lvl.tilemap.rows) || 12)),
          tileSize: Math.max(32, Math.min(72, Number(lvl.tilemap.tileSize) || 45)),
          cells: Array.isArray(lvl.tilemap.cells)
            ? lvl.tilemap.cells
                .filter((c) => c && c.col >= 0 && c.col < clampedCols)
                .map((c) => ({
                  ...c,
                  ...(c.platformConfig ? { platformConfig: { ...c.platformConfig } } : {}),
                  ...(c.hazardConfig ? { hazardConfig: { ...c.hazardConfig } } : {}),
                  ...(c.enemyConfig ? { enemyConfig: { ...c.enemyConfig } } : {}),
                }))
            : [],
          ...(Array.isArray(lvl.tilemap.decorCells)
            ? {
                decorCells: lvl.tilemap.decorCells
                  .filter((c) => c && c.col >= 0 && c.col < clampedCols)
                  .map((c) => ({
                    ...c,
                    category: 'decor' as const,
                    kind: 'decor' as const,
                  })),
              }
            : {}),
          spawn: lvl.tilemap.spawn
            ? {
                col: Math.max(0, Math.min(clampedCols - 1, lvl.tilemap.spawn.col)),
                row: lvl.tilemap.spawn.row,
              }
            : { col: 2, row: 9 },
          portal: lvl.tilemap.portal
            ? {
                col: Math.max(0, Math.min(clampedCols - 1, lvl.tilemap.portal.col)),
                row: lvl.tilemap.portal.row,
              }
            : { col: Math.min(44, clampedCols - 4), row: 9 },
          moveSpeedPxSec: lvl.tilemap.moveSpeedPxSec,
          jumpVelocityPxSec: lvl.tilemap.jumpVelocityPxSec,
          animFps: lvl.tilemap.animFps,
          difficultyPreset: lvl.tilemap.difficultyPreset,
          ...(lvl.tilemap.neutralTestMode ? { neutralTestMode: true } : {}),
          ...(lvl.tilemap.disableJump ? { disableJump: true } : {}),
        }
      : undefined;
    const { introStory: _legacyLevelIntroStory, ...lvlWithoutIntro } = lvl;
    const migratedLevelGoal: PrimaryGoalConfig | undefined =
      lvl.primaryGoal?.type === 'custom'
        ? {
            type: 'portal',
            reachPortal: true,
            label: 'Добежать до финишного портала',
          }
        : lvl.primaryGoal
          ? {
              ...lvl.primaryGoal,
              ...(lvl.primaryGoal.reachPortal !== undefined
                ? { reachPortal: lvl.primaryGoal.reachPortal }
                : {}),
            }
          : undefined;
    return {
      ...lvlWithoutIntro,
      ...(migratedLevelGoal ? { primaryGoal: migratedLevelGoal } : {}),
      gameplayMode: lvl.gameplayMode || (normalizedTilemap ? 'platformer' : 'auto-runner'),
      ...(lvl.backgroundContrast === 'natural' ||
      lvl.backgroundContrast === 'softer' ||
      lvl.backgroundContrast === 'lighter'
        ? { backgroundContrast: lvl.backgroundContrast }
        : {}),
      groundRef: lvl.groundRef || (hasScene ? getDefaultGroundRefForTheme(lvlTheme) : ''),
      portalRef: lvl.portalRef || (hasScene ? getDefaultPortalRefForTheme(lvlTheme) : ''),
      enemyRefs: Array.isArray(lvl.enemyRefs) ? lvl.enemyRefs : [],
      enemyBehavior: lvl.enemyBehavior || 'patrol',
      collectibleEffect: lvl.collectibleEffect || 'points',
      hazardEffect: lvl.hazardEffect || 'lose_life',
      ...(normalizedTilemap ? { tilemap: normalizedTilemap } : {}),
    };
  });
  const sc = project.runnerGame?.startScreen;
  const pipeline = project.startScreenPipeline || createDefaultStartScreenPipeline();
  const isSixStageMigration =
    (project.schemaVersion || 1) < CURRENT_SCHEMA_VERSION &&
    Boolean(
      pipeline.compositionChosen ||
        pipeline.backgroundReady ||
        pipeline.heroReady ||
        pipeline.artworkReady ||
        pipeline.titleEdited ||
        pipeline.buttonEdited ||
        pipeline.mishaBuildDone ||
        sc?.startScreenArtworkRef,
    );
  const inferredMishaDone =
    pipeline.mishaBuildDone ?? Boolean(pipeline.previewTested);
  const inferredQuizDone =
    pipeline.compositionQuizPassed ?? Boolean(pipeline.compositionChosen);
  const rawActive = Number(pipeline.activeStage || 1);
  let migratedStage = rawActive;
  if (isSixStageMigration && !pipeline.placementReviewed) {
    // Preserve previous work from 6-stage schema: if user was on old stage 6 (launch), guide to stage 8 or 7
    if (rawActive === 6) {
      migratedStage = inferredMishaDone ? 8 : 7;
    } else if (rawActive === 5 && pipeline.titleEdited && !pipeline.buttonEdited) {
      migratedStage = 6;
    }
  }
  const safeActiveStage = (
    migratedStage >= 1 && migratedStage <= 8 ? migratedStage : 1
  ) as StartScreenPipelineState['activeStage'];
  const migratedBrief = repairCorruptedHeroBrief(
    migrateLegacyBriefGenreAndMood(project.gameBrief),
    pipeline,
  );
  const migratedRules = migrateGameRulesToV5(project.runnerGame?.gameRules);
  const migratedMission2 = migrateLegacyMission2Steps(
    project.missions?.['mission-02'],
    migratedRules.gameSetupConfigured,
  );
  const migratedMission3 = migrateLegacyMission3Steps(project.missions?.['mission-03']);
  const rawNextM3 = migratedMission3 ?? project.missions?.['mission-03'];
  const sanitizedNextM3 =
    rawNextM3?.lesson3?.storyText
      ? {
          ...rawNextM3,
          lesson3: {
            ...rawNextM3.lesson3,
            storyText: sanitizeIntroStoryText(rawNextM3.lesson3.storyText),
          },
        }
      : rawNextM3;
  const nextMissions = {
    ...project.missions,
    ...(migratedMission2 ? { 'mission-02': migratedMission2 } : {}),
    ...(sanitizedNextM3 ? { 'mission-03': sanitizedNextM3 } : {}),
  };
  let nextActiveStepId = project.activeStepId;
  if (project.activeMissionId === 'mission-02' && LEGACY_MISSION2_STEP_MAP[project.activeStepId]) {
    nextActiveStepId = LEGACY_MISSION2_STEP_MAP[project.activeStepId];
  } else if (
    project.activeMissionId === 'mission-03' &&
    project.activeStepId === 'm3-s5b-sound'
  ) {
    nextActiveStepId = 'm3-s6-level2';
  } else if (
    project.activeMissionId === 'mission-03' &&
    LEGACY_MISSION3_STEP_MAP[project.activeStepId]
  ) {
    nextActiveStepId = LEGACY_MISSION3_STEP_MAP[project.activeStepId];
  } else if (
    project.activeMissionId === 'mission-04' &&
    LEGACY_MISSION4_ACTIVE_STEP_MAP[project.activeStepId]
  ) {
    nextActiveStepId = LEGACY_MISSION4_ACTIVE_STEP_MAP[project.activeStepId];
  }

  const normalizedChar = normalizeCharacterPoseWorkflow(project.runnerGame?.character);
  const isSingleHeroClone = Boolean(
    normalizedChar.poses.idle &&
      normalizedChar.poses.runA === normalizedChar.poses.idle &&
      normalizedChar.poses.runB === normalizedChar.poses.idle &&
      normalizedChar.poses.jump === normalizedChar.poses.idle &&
      normalizedChar.poses.fall === normalizedChar.poses.idle &&
      !normalizedChar.singlePoseMode &&
      !normalizedChar.runFrames?.length &&
      !normalizedChar.jumpFrames?.length &&
      !normalizedChar.fallFrames?.length &&
      !normalizedChar.poseWorkflow?.runA &&
      !normalizedChar.poseWorkflow?.jump &&
      !normalizedChar.poseWorkflow?.fall,
  );
  const legacyM2Confirmed = Boolean(
    nextMissions?.['mission-02']?.steps?.['m2-s5-motion-check']?.interactionData?.posesConfirmed ||
      nextMissions?.['mission-02']?.status === 'completed' ||
      (!isSingleHeroClone &&
        normalizedChar.poses.idle &&
        (normalizedChar.runFrames?.length || (normalizedChar.poses.runA && normalizedChar.poses.runB)) &&
        (normalizedChar.jumpFrames?.length || normalizedChar.poses.jump) &&
        (normalizedChar.fallFrames?.length || normalizedChar.poses.fall)),
  );
  if (
    legacyM2Confirmed &&
    normalizedChar.poses.idle &&
    !normalizedChar.motionStatuses?.idle &&
    !normalizedChar.motionVideoMeta?.idle
  ) {
    normalizedChar.motionStatuses = {
      ...(normalizedChar.motionStatuses || {}),
      idle: 'ready',
    };
  }
  normalizedChar.gameplay = clampHeroGameplayConfig(
    normalizedChar.gameplay,
    project.runnerGame?.lives || 3,
    levels[0]?.tilemap?.tileSize,
    levels[0]?.tilemap,
  );

  return {
    ...project,
    activeStepId: nextActiveStepId,
    missions: nextMissions,
    schemaVersion: Math.max(project.schemaVersion || 1, CURRENT_SCHEMA_VERSION),
    ...(Array.isArray(project.designerReflections)
      ? { designerReflections: project.designerReflections }
      : {}),
    gameBrief: {
      ...migratedBrief,
      collectibleIds:
        migratedBrief.collectibleIds?.length
          ? migratedBrief.collectibleIds
          : (levels[0]?.collectibleRefs || []),
      hazardIds:
        migratedBrief.hazardIds?.length
          ? migratedBrief.hazardIds
          : (levels[0]?.obstacleRefs || []),
      enemyIds:
        migratedBrief.enemyIds?.length
          ? migratedBrief.enemyIds
          : (levels[0]?.enemyRefs || []),
    },
    runnerGame: {
      ...project.runnerGame,
      startScreen: {
        ...sc,
        titleFont: sc?.titleFont || 'rubik',
        titleEffect: sc?.titleEffect || 'shadow-3d',
        titleBacking: sc?.titleBacking ?? false,
        subtitleFontSize: sc?.subtitleFontSize ?? 18,
        subtitleColor: sc?.subtitleColor || '#FFFFFF',
        subtitleFont: sc?.subtitleFont || 'onest',
        subtitleWeight: sc?.subtitleWeight || '600',
        subtitleItalic: sc?.subtitleItalic ?? false,
        subtitleEffect: sc?.subtitleEffect || 'soft-shadow',
        subtitleGap: sc?.subtitleGap ?? 10,
        buttonOutline: sc?.buttonOutline ?? true,
        buttonEffect: sc?.buttonEffect || 'shadow-3d',
        backgroundBrightness: sc?.backgroundBrightness || 'light',
        startScreenArtworkRef: sc?.startScreenArtworkRef || undefined,
        decorativeEffects: {
          enabledEffects: Array.isArray(sc?.decorativeEffects?.enabledEffects)
            ? sc.decorativeEffects.enabledEffects
            : [],
          intensity:
            typeof sc?.decorativeEffects?.intensity === 'number'
              ? sc.decorativeEffects.intensity
              : 0.55,
          speed:
            typeof sc?.decorativeEffects?.speed === 'number'
              ? sc.decorativeEffects.speed
              : 1,
        },
      },
      levels,
      character: normalizedChar,
      audio: {
        enabled: project.runnerGame?.audio?.enabled ?? true,
        musicVolume:
          typeof project.runnerGame?.audio?.musicVolume === 'number'
            ? project.runnerGame.audio.musicVolume
            : 0.45,
        sfxVolume:
          typeof project.runnerGame?.audio?.sfxVolume === 'number'
            ? project.runnerGame.audio.sfxVolume
            : 0.75,
        atmosphereVolume:
          typeof project.runnerGame?.audio?.atmosphereVolume === 'number'
            ? project.runnerGame.audio.atmosphereVolume
            : 0.35,
        musicLoop: project.runnerGame?.audio?.musicLoop ?? true,
        menuMusicId: project.runnerGame?.audio?.menuMusicId || 'calm',
        gameplayMusicId: project.runnerGame?.audio?.gameplayMusicId || 'adventure',
        atmosphereId: project.runnerGame?.audio?.atmosphereId || 'none',
        sfxPresets: {
          ui_click: 'click-pop',
          game_start: 'start-chime',
          jump: 'jump-boing',
          shoot: 'shoot-laser',
          melee_attack: 'melee-slash',
          collect: 'collect-coin',
          coin_collect: 'collect-coin',
          obstacle_hit: 'hit-thud',
          player_damage: 'damage-ouch',
          life_lost: 'life-down',
          bomb_warning: 'bomb-beep',
          bomb_explosion: 'bomb-boom',
          enemy_hit: 'enemy-bonk',
          enemy_defeat: 'enemy-poof',
          portal_open: 'portal-whoosh',
          level_complete: 'level-fanfare',
          victory: 'victory-fanfare',
          game_over: 'gameover-soft',
          ...((project.runnerGame?.audio?.sfxPresets || {}) as Partial<Record<SfxEvent, string>>),
        },
        customAudioMeta: project.runnerGame?.audio?.customAudioMeta || {},
      },
      gameRules: migratedRules,
      objectSettings: project.runnerGame?.objectSettings || {},
      uiConfig: normalizeGameUiConfig(
        project.runnerGame?.uiConfig,
        project.runnerGame?.themeId,
      ),
      display: {
        backgroundFit:
          project.runnerGame?.display?.backgroundFit === 'soft-margin'
            ? 'soft-margin'
            : 'cover-bleed',
        startScreenFit:
          project.runnerGame?.display?.startScreenFit === 'ambient-fill'
            ? 'ambient-fill'
            : project.runnerGame?.display?.startScreenFit === 'cover-fill'
              ? 'cover-fill'
              : project.runnerGame?.display?.backgroundFit === 'soft-margin'
                ? 'ambient-fill'
                : 'cover-fill',
        edgeMarginPct:
          typeof project.runnerGame?.display?.edgeMarginPct === 'number' &&
          Number.isFinite(project.runnerGame.display.edgeMarginPct)
            ? Math.max(1, Math.min(5, Math.round(project.runnerGame.display.edgeMarginPct)))
            : 2,
        touchMoveSide:
          project.runnerGame?.display?.touchMoveSide === 'right' ? 'right' : 'left',
        touchButtonScale:
          project.runnerGame?.display?.touchButtonScale === 'compact' ||
          project.runnerGame?.display?.touchButtonScale === 'large'
            ? project.runnerGame.display.touchButtonScale
            : 'normal',
        touchButtonOpacity:
          project.runnerGame?.display?.touchButtonOpacity === 'light' ||
          project.runnerGame?.display?.touchButtonOpacity === 'solid'
            ? project.runnerGame.display.touchButtonOpacity
            : 'medium',
        touchControlsEnabled: project.runnerGame?.display?.touchControlsEnabled !== false,
        deviceBackgroundScope:
          project.runnerGame?.display?.deviceBackgroundScope === 'per-device' ? 'per-device' : 'all',
        deviceBackgroundFits: (() => {
          const rawFits = project.runnerGame?.display?.deviceBackgroundFits;
          const out: Partial<Record<'desktop' | 'phone' | 'tablet', 'cover-bleed' | 'soft-margin'>> = {};
          if (!rawFits) return out;
          for (const k of ['desktop', 'phone', 'tablet'] as const) {
            if (rawFits[k] === 'cover-bleed' || rawFits[k] === 'soft-margin') {
              out[k] = rawFits[k];
            }
          }
          return out;
        })(),
        ...(typeof project.runnerGame?.display?.backgroundScale === 'number'
          ? { backgroundScale: project.runnerGame.display.backgroundScale }
          : {}),
        ...(project.runnerGame?.display?.deviceBackgroundScales
          ? { deviceBackgroundScales: project.runnerGame.display.deviceBackgroundScales }
          : {}),
        ...(typeof project.runnerGame?.display?.introBackgroundScale === 'number'
          ? { introBackgroundScale: project.runnerGame.display.introBackgroundScale }
          : {}),
        ...(project.runnerGame?.display?.deviceIntroBgScales
          ? { deviceIntroBgScales: project.runnerGame.display.deviceIntroBgScales }
          : {}),
        ...(typeof project.runnerGame?.display?.levelBackgroundScale === 'number'
          ? { levelBackgroundScale: project.runnerGame.display.levelBackgroundScale }
          : {}),
        ...(project.runnerGame?.display?.deviceLevelBgScales
          ? { deviceLevelBgScales: project.runnerGame.display.deviceLevelBgScales }
          : {}),
        ...(typeof project.runnerGame?.display?.modalScale === 'number'
          ? { modalScale: project.runnerGame.display.modalScale }
          : {}),
        ...(project.runnerGame?.display?.deviceModalScales
          ? { deviceModalScales: project.runnerGame.display.deviceModalScales }
          : {}),
        ...(project.runnerGame?.display?.deviceStartScreenOverrides
          ? { deviceStartScreenOverrides: project.runnerGame.display.deviceStartScreenOverrides }
          : {}),
        ...(project.runnerGame?.display?.deviceIntroOverrides
          ? { deviceIntroOverrides: project.runnerGame.display.deviceIntroOverrides }
          : {}),
        ...(project.runnerGame?.display?.deviceTouchOverrides
          ? { deviceTouchOverrides: project.runnerGame.display.deviceTouchOverrides }
          : {}),
      },
      ...(() => {
        const existingIntro = project.runnerGame?.introStory;
        const legacyL3 = nextMissions?.['mission-03']?.lesson3;
        const legacyLvlStory = legacyLevelStorySource?.introStory;
        let migratedIntroStory: GameIntroStoryConfig | undefined;
        if (existingIntro) {
          migratedIntroStory = {
            enabled: Boolean(existingIntro.enabled),
            title: existingIntro.title || '',
            text: sanitizeIntroStoryText(existingIntro.text || ''),
            ...(existingIntro.backgroundAssetId
              ? { backgroundAssetId: existingIntro.backgroundAssetId }
              : {}),
            ...(existingIntro.panelContrast
              ? { panelContrast: existingIntro.panelContrast }
              : legacyL3?.storyPanelContrast
                ? { panelContrast: legacyL3.storyPanelContrast }
                : {}),
            ...(existingIntro.storyThemeId
              ? { storyThemeId: existingIntro.storyThemeId }
              : legacyL3?.storyThemeId
                ? { storyThemeId: legacyL3.storyThemeId }
                : {}),
            ...(existingIntro.panelPosition
              ? { panelPosition: existingIntro.panelPosition }
              : legacyL3?.storyPanelPosition
                ? { panelPosition: legacyL3.storyPanelPosition }
                : {}),
            ...(existingIntro.panelVerticalAlign
              ? { panelVerticalAlign: existingIntro.panelVerticalAlign }
              : {}),
            ...(typeof existingIntro.panelOffsetY === 'number' && Number.isFinite(existingIntro.panelOffsetY)
              ? { panelOffsetY: existingIntro.panelOffsetY }
              : {}),
            ...(typeof existingIntro.panelScale === 'number' && Number.isFinite(existingIntro.panelScale)
              ? { panelScale: existingIntro.panelScale }
              : {}),
            ...(existingIntro.storyDirection
              ? { storyDirection: existingIntro.storyDirection }
              : {}),
            ...(existingIntro.voiceEnabled !== undefined
              ? { voiceEnabled: Boolean(existingIntro.voiceEnabled) }
              : {}),
            ...(existingIntro.voiceSource
              ? { voiceSource: existingIntro.voiceSource }
              : {}),
            ...(existingIntro.voiceName
              ? { voiceName: existingIntro.voiceName }
              : {}),
            ...(existingIntro.voiceLang
              ? { voiceLang: existingIntro.voiceLang }
              : {}),
            ...(typeof existingIntro.voiceRate === 'number' && Number.isFinite(existingIntro.voiceRate)
              ? { voiceRate: Math.max(0.75, Math.min(1.25, existingIntro.voiceRate)) }
              : {}),
            ...(existingIntro.audioAssetId
              ? { audioAssetId: existingIntro.audioAssetId }
              : {}),
            ...(existingIntro.audioFileName
              ? { audioFileName: existingIntro.audioFileName }
              : {}),
            ...(typeof existingIntro.audioDurationSec === 'number' && Number.isFinite(existingIntro.audioDurationSec)
              ? { audioDurationSec: existingIntro.audioDurationSec }
              : {}),
            ...(typeof existingIntro.audioSizeBytes === 'number' && Number.isFinite(existingIntro.audioSizeBytes)
              ? { audioSizeBytes: existingIntro.audioSizeBytes }
              : {}),
            ...(existingIntro.audioMimeType
              ? { audioMimeType: existingIntro.audioMimeType }
              : {}),
            ...(existingIntro.audioUpdatedAt
              ? { audioUpdatedAt: existingIntro.audioUpdatedAt }
              : {}),
            ...(existingIntro.audioStoryTextSnapshot !== undefined
              ? { audioStoryTextSnapshot: existingIntro.audioStoryTextSnapshot }
              : {}),
          };
        } else if (
          legacyLvlStory ||
          legacyL3?.storyText?.trim() ||
          legacyL3?.storyTitle?.trim() ||
          legacyL3?.storyEnabled !== undefined
        ) {
          const fallbackBg =
            legacyLvlStory?.backgroundAssetId ||
            legacyL3?.storyBackgroundAssetId ||
            (legacyLevelStorySource?.backgroundRef &&
            legacyLevelStorySource.backgroundRef !== levels[0]?.backgroundRef
              ? legacyLevelStorySource.backgroundRef
              : undefined);
          migratedIntroStory = {
            enabled: legacyLvlStory?.enabled ?? legacyL3?.storyEnabled ?? true,
            title:
              legacyLvlStory?.title?.trim() ||
              legacyL3?.storyTitle?.trim() ||
              'Начало приключения',
            text: sanitizeIntroStoryText(legacyLvlStory?.text || legacyL3?.storyText || ''),
            ...(fallbackBg ? { backgroundAssetId: fallbackBg } : {}),
            ...(legacyL3?.storyPanelContrast
              ? { panelContrast: legacyL3.storyPanelContrast }
              : {}),
            ...(legacyL3?.storyThemeId
              ? { storyThemeId: legacyL3.storyThemeId }
              : {}),
            ...(legacyL3?.storyPanelPosition
              ? { panelPosition: legacyL3.storyPanelPosition }
              : {}),
            ...(legacyLvlStory?.presetId || legacyL3?.storyPresetId
              ? { storyDirection: legacyLvlStory?.presetId || legacyL3?.storyPresetId }
              : {}),
            ...(legacyL3?.storyVoiceEnabled !== undefined
              ? { voiceEnabled: Boolean(legacyL3.storyVoiceEnabled) }
              : {}),
            ...(legacyL3?.storyVoiceSource
              ? { voiceSource: legacyL3.storyVoiceSource }
              : {}),
            ...(legacyL3?.storyVoiceName
              ? { voiceName: legacyL3.storyVoiceName }
              : {}),
            ...(legacyL3?.storyVoiceLang
              ? { voiceLang: legacyL3.storyVoiceLang }
              : {}),
            ...(typeof legacyL3?.storyVoiceRate === 'number' && Number.isFinite(legacyL3.storyVoiceRate)
              ? { voiceRate: Math.max(0.75, Math.min(1.25, legacyL3.storyVoiceRate)) }
              : {}),
            ...(legacyL3?.storyAudioAssetId
              ? { audioAssetId: legacyL3.storyAudioAssetId }
              : {}),
            ...(legacyL3?.storyAudioFileName
              ? { audioFileName: legacyL3.storyAudioFileName }
              : {}),
            ...(typeof legacyL3?.storyAudioDurationSec === 'number' && Number.isFinite(legacyL3.storyAudioDurationSec)
              ? { audioDurationSec: legacyL3.storyAudioDurationSec }
              : {}),
            ...(typeof legacyL3?.storyAudioSizeBytes === 'number' && Number.isFinite(legacyL3.storyAudioSizeBytes)
              ? { audioSizeBytes: legacyL3.storyAudioSizeBytes }
              : {}),
            ...(legacyL3?.storyAudioMimeType
              ? { audioMimeType: legacyL3.storyAudioMimeType }
              : {}),
            ...(legacyL3?.storyAudioUpdatedAt
              ? { audioUpdatedAt: legacyL3.storyAudioUpdatedAt }
              : {}),
            ...(legacyL3?.storyAudioTextSnapshot !== undefined
              ? { audioStoryTextSnapshot: legacyL3.storyAudioTextSnapshot }
              : {}),
          };
        }
        return migratedIntroStory ? { introStory: migratedIntroStory } : {};
      })(),
    },
    startScreenPipeline: {
      ...createDefaultStartScreenPipeline(),
      ...pipeline,
      activeStage: safeActiveStage,
      compositionQuizPassed: inferredQuizDone,
      compositionQuiz1: pipeline.compositionQuiz1 || (inferredQuizDone ? 'title_btn' : ''),
      compositionQuiz2: pipeline.compositionQuiz2 || (inferredQuizDone ? 'zones' : ''),
      artworkReady: pipeline.artworkReady ?? Boolean(sc?.startScreenArtworkRef),
      sceneConfig: {
        ...createDefaultStartScreenSceneConfig(),
        ...(pipeline.sceneConfig || {}),
      },
      sceneCustomInputs: pipeline.sceneCustomInputs || {},
      placementReviewed: pipeline.placementReviewed ?? false,
      migratedFromSixStage: pipeline.migratedFromSixStage ?? isSixStageMigration,
      mishaBuildDone: inferredMishaDone,
    },
    ...(project.lesson3ReviewReflection
      ? {
          lesson3ReviewReflection: {
            abilities: Array.isArray(project.lesson3ReviewReflection.abilities)
              ? project.lesson3ReviewReflection.abilities.filter(
                  (item): item is string => typeof item === 'string',
                )
              : [],
            ...(typeof project.lesson3ReviewReflection.abilitiesCustom === 'string'
              ? { abilitiesCustom: project.lesson3ReviewReflection.abilitiesCustom }
              : {}),
            ...(typeof project.lesson3ReviewReflection.likedMost === 'string'
              ? { likedMost: project.lesson3ReviewReflection.likedMost }
              : {}),
            ...(typeof project.lesson3ReviewReflection.likedMostCustom === 'string'
              ? { likedMostCustom: project.lesson3ReviewReflection.likedMostCustom }
              : {}),
            ...(typeof project.lesson3ReviewReflection.hardestPart === 'string'
              ? { hardestPart: project.lesson3ReviewReflection.hardestPart }
              : {}),
            ...(typeof project.lesson3ReviewReflection.hardestPartCustom === 'string'
              ? { hardestPartCustom: project.lesson3ReviewReflection.hardestPartCustom }
              : {}),
            ...(typeof project.lesson3ReviewReflection.updatedAt === 'string'
              ? { updatedAt: project.lesson3ReviewReflection.updatedAt }
              : {}),
          },
        }
      : {}),
    experienceMode: project.experienceMode || 'base',
  };
}
