import {
  BACKGROUND_PRESETS,
  CHARACTER_PRESETS,
  OBJECT_PRESETS,
  THEME_PACKS,
  getDefaultGroundRefForTheme,
  getDefaultPortalRefForTheme,
} from '../assets/starterLibrary';
import type {
  AchievementRecord,
  BonusGoalConfig,
  BonusRuleId,
  BuildEventRecord,
  CoinWallet,
  GameBrief,
  GameGoalTemplateId,
  GameRulesConfig,
  PoseKey,
  PoseSlotMeta,
  PrimaryGoalConfig,
  PrimaryGoalType,
  Project,
  RunnerCharacterConfig,
  RunnerGameConfig,
  RunnerLevelConfig,
  StartScreenPipelineState,
  ThemeId,
} from '../types/project';
import { createDefaultStartScreenSceneConfig } from '../utils/heroPromptBuilder';

export function buildPrimaryGoalFromLegacy(
  goalTemplateId?: GameGoalTemplateId,
  targetCount = 5,
  timerSeconds = 45,
  customNote?: string,
): PrimaryGoalConfig {
  switch (goalTemplateId) {
    case 'portal':
    case 'reach_zone':
      return { type: 'portal', label: 'Добежать до финишного портала' };
    case 'collect_n':
      return {
        type: 'collect_n',
        targetCount: Math.max(1, targetCount || 5),
        label: `Собрать ${Math.max(1, targetCount || 5)} предметов`,
      };
    case 'timed':
      return {
        type: 'timed',
        timerSeconds: Math.max(15, timerSeconds || 45),
        label: `Добежать до финиша за ${Math.max(15, timerSeconds || 45)} сек.`,
      };
    case 'custom':
      return {
        type: 'custom',
        label: customNote?.trim() || 'Особое задание уровня',
        customNote: customNote || '',
      };
    case 'stars_bonus':
    case 'collect_and_portal':
    default:
      return {
        type: 'collect_and_portal',
        targetCount: Math.max(1, targetCount || 5),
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
  const primaryGoal: PrimaryGoalConfig =
    base.primaryGoal ||
    buildPrimaryGoalFromLegacy(
      base.goalTemplateId,
      base.goalTargetCount,
      base.timerSeconds,
      base.customGoalNote,
    );
  const bonusGoals: BonusGoalConfig[] =
    Array.isArray(base.bonusGoals)
      ? base.bonusGoals
      : buildBonusGoalsFromLegacy(base.bonusRuleId, base.levelClearBonusPoints);

  return {
    ...base,
    primaryGoal,
    bonusGoals,
  };
}

export function primaryGoalToLegacyTemplate(type: PrimaryGoalType): GameGoalTemplateId {
  if (type === 'portal') return 'portal';
  if (type === 'collect_n') return 'collect_n';
  if (type === 'timed') return 'timed';
  if (type === 'custom') return 'custom';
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
    goalTemplateId: brief?.goalTemplateId,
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
  const anyPoseBlob = Object.values(runnerGame.character?.poses || {}).some((p) =>
    p.startsWith('blob:'),
  );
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
      menuMusicId: 'calm',
      gameplayMusicId: themeId === 'space' || themeId === 'cyber' ? 'space' : themeId === 'forest' || themeId === 'clouds' ? 'adventure' : 'mystery',
      sfxPresets: {
        ui_click: 'click-pop',
        game_start: 'start-chime',
        jump: 'jump-boing',
        collect: 'collect-coin',
        obstacle_hit: 'hit-thud',
        life_lost: 'life-down',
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

export function createNewProject(firstName: string, lastName: string): Project {
  const now = new Date().toISOString();
  const cleanFirst = firstName.trim();
  const cleanLast = lastName.trim();
  const displayName = `${cleanFirst} ${cleanLast}`.trim();
  const projectId = generateProjectId();
  const badgeId = generateBadgeId();

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    projectId,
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
  return project.missions[prevMissionId]?.status === 'completed';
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

export function normalizeCharacterPoseWorkflow(
  character?: RunnerCharacterConfig,
): RunnerCharacterConfig {
  const safePoses: Record<PoseKey, string> = {
    idle: character?.poses?.idle || '',
    runA: character?.poses?.runA || '',
    runB: character?.poses?.runB || '',
    jump: character?.poses?.jump || '',
    fall: character?.poses?.fall || '',
  };
  const existingWorkflow = character?.poseWorkflow || {};
  const nextWorkflow: Partial<Record<PoseKey, PoseSlotMeta>> = {};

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

  return {
    presetId: character?.presetId || '',
    name: character?.name || '',
    scale: typeof character?.scale === 'number' ? character.scale : 1,
    baselineOffset: typeof character?.baselineOffset === 'number' ? character.baselineOffset : 0,
    poses: safePoses,
    poseWorkflow: nextWorkflow,
    singlePoseMode: Boolean(character?.singlePoseMode),
    lastPromptSignature: character?.lastPromptSignature,
  };
}

export function normalizeLoadedProject(project: Project): Project {
  const fallbackThemeId = project.runnerGame?.themeId || 'forest';
  const levels = (project.runnerGame?.levels || []).map((lvl) => {
    const lvlTheme = lvl.themeId || fallbackThemeId;
    const hasScene = Boolean(lvl.backgroundRef || lvl.obstacleRefs?.length || lvl.collectibleRefs?.length);
    return {
      ...lvl,
      groundRef: lvl.groundRef || (hasScene ? getDefaultGroundRefForTheme(lvlTheme) : ''),
      portalRef: lvl.portalRef || (hasScene ? getDefaultPortalRefForTheme(lvlTheme) : ''),
      enemyRefs: Array.isArray(lvl.enemyRefs) ? lvl.enemyRefs : [],
      enemyBehavior: lvl.enemyBehavior || 'patrol',
      collectibleEffect: lvl.collectibleEffect || 'points',
      hazardEffect: lvl.hazardEffect || 'lose_life',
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
  const migratedBrief = migrateLegacyBriefGenreAndMood(project.gameBrief);
  const migratedRules = migrateGameRulesToV5(project.runnerGame?.gameRules);

  return {
    ...project,
    schemaVersion: Math.max(project.schemaVersion || 1, CURRENT_SCHEMA_VERSION),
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
      character: normalizeCharacterPoseWorkflow(project.runnerGame?.character),
      gameRules: migrateGameRulesToV5(project.runnerGame?.gameRules),
      objectSettings: project.runnerGame?.objectSettings || {},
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
    experienceMode: project.experienceMode || 'base',
  };
}
