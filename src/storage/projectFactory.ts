import {
  BACKGROUND_PRESETS,
  CHARACTER_PRESETS,
  OBJECT_PRESETS,
  THEME_PACKS,
} from '../assets/starterLibrary';
import type {
  AchievementRecord,
  BuildEventRecord,
  CoinWallet,
  GameRulesConfig,
  Project,
  RunnerGameConfig,
  RunnerLevelConfig,
  StartScreenPipelineState,
  ThemeId,
} from '../types/project';

export function createDefaultGameRules(): GameRulesConfig {
  return {
    goalTemplateId: 'collect_and_portal',
    goalTargetCount: 5,
    timerMode: 'off',
    timerSeconds: 45,
    timeUpOutcome: 'retry',
    bonusRuleId: 'collect_5',
    levelClearBonusPoints: 50,
  };
}

export function createDefaultStartScreenPipeline(): StartScreenPipelineState {
  return {
    compositionChosen: false,
    backgroundPromptCopied: false,
    backgroundReady: false,
    heroPromptCopied: false,
    heroReady: false,
    titleEdited: false,
    buttonEdited: false,
    previewTested: false,
  };
}

export const CURRENT_SCHEMA_VERSION = 2;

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

  return [
    {
      id: `lvl-1-${themeId}`,
      name: bgs[0]?.title || 'Уровень 1',
      themeId,
      backgroundRef: bgs[0]?.ref || 'preset:bg:forest-1',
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
      titleColor: '#FFFFFF',
      titleStyle: 'playful',
      titleScale: 1,
      heroScale: 1,
      buttonScale: 1,
      backgroundRef: levels[0].backgroundRef,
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
      title: 'Тайна волшебного леса',
      genre: 'Приключение',
      hero: 'Исследователь Лиам',
      world: 'Волшебный лес',
      goal: 'Собрать кристаллы и добежать до портала',
      goalTemplateId: 'collect_and_portal',
      obstacle: 'Древние корни и колючки',
      item: 'Волшебные ягоды и кристаллы',
      finale: 'Вход в древний лесной портал',
      visualStyle: 'Stylized 3D',
      moodPalette: 'Светлая и приключенческая',
    },
    runnerGame: createDefaultRunnerGame('forest', 'Тайна волшебного леса'),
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
  const brief = (raw.gameBrief as Project['gameBrief']) || {
    title: 'Моя игра',
    genre: '2D Auto-Runner',
    hero: 'Исследователь',
    world: 'Волшебный мир',
    goal: 'Добежать до портала',
    obstacle: 'Преграды',
    item: 'Кристаллы',
    finale: 'Победа',
    visualStyle: 'Стилизованная графика',
    moodPalette: 'Яркая',
  };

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
    gameRules: rawRunner.gameRules || createDefaultGameRules(),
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

export function normalizeLoadedProject(project: Project): Project {
  const levels = (project.runnerGame?.levels || []).map((lvl) => ({
    ...lvl,
    enemyRefs: Array.isArray(lvl.enemyRefs) ? lvl.enemyRefs : [],
    enemyBehavior: lvl.enemyBehavior || 'patrol',
    collectibleEffect: lvl.collectibleEffect || 'points',
    hazardEffect: lvl.hazardEffect || 'lose_life',
  }));
  return {
    ...project,
    runnerGame: {
      ...project.runnerGame,
      levels,
      gameRules: project.runnerGame?.gameRules || createDefaultGameRules(),
    },
    startScreenPipeline: project.startScreenPipeline || createDefaultStartScreenPipeline(),
  };
}
