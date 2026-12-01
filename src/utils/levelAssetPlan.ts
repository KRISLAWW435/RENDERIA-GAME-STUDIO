import {
  GROUND_PRESETS,
  OBJECT_PRESETS,
  PORTAL_PRESETS,
  THEME_PACKS,
  getDefaultGroundRefForTheme,
  getDefaultPortalRefForTheme,
} from '../assets/starterLibrary';
import type { ObjectPresetMeta } from '../assets/starterLibrary';
import type { Project, ThemeId } from '../types/project';

export interface Level1AssetPlanTask {
  id: 'hero' | 'collectible' | 'obstacle' | 'ground' | 'portal';
  title: string;
  briefValue: string;
  done: boolean;
  previewRef?: string;
  helperText: string;
}

export interface Level1BonusTask {
  id: 'second_collectible' | 'extra_obstacle' | 'simple_enemy' | 'fall_pose';
  title: string;
  done: boolean;
  helperText: string;
}

export interface Level1AssetPlan {
  themeId: ThemeId;
  themeTitle: string;
  briefItemLabel: string;
  briefObstacleLabel: string;
  recommendedCollectibles: ObjectPresetMeta[];
  recommendedObstacles: ObjectPresetMeta[];
  recommendedEnemies: ObjectPresetMeta[];
  recommendedGrounds: typeof GROUND_PRESETS;
  recommendedPortals: typeof PORTAL_PRESETS;
  mandatoryTasks: Level1AssetPlanTask[];
  bonusTasks: Level1BonusTask[];
  nextContextualHint: string;
  allMandatoryReady: boolean;
}

function tokenizeWords(input: string): string[] {
  return (input || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);
}

function scorePresetMatch(presetTitle: string, briefText: string, themeId: ThemeId, presetThemeId: ThemeId): number {
  let score = presetThemeId === themeId ? 3 : 0;
  const titleNorm = presetTitle.toLowerCase();
  const words = tokenizeWords(briefText);
  for (const w of words) {
    const stem = w.slice(0, Math.max(3, w.length - 1));
    if (titleNorm.includes(stem)) {
      score += 5;
    }
  }
  return score;
}

export function buildLevel1AssetPlan(project: Project): Level1AssetPlan {
  const cfg = project.runnerGame;
  const themeId = cfg.themeId || 'forest';
  const themeMeta = THEME_PACKS.find((t) => t.id === themeId) ?? THEME_PACKS[0];
  const level1 = cfg.levels[0];

  const briefItemLabel = (project.gameBrief.item || '').trim() || 'Золотые монеты или кристаллы';
  const briefObstacleLabel = (project.gameBrief.obstacle || '').trim() || 'Препятствие на трассе';

  const recommendedCollectibles = OBJECT_PRESETS.filter((o) => o.kind === 'collectible')
    .sort(
      (a, b) =>
        scorePresetMatch(b.title, briefItemLabel, themeId, b.themeId) -
        scorePresetMatch(a.title, briefItemLabel, themeId, a.themeId),
    );

  const recommendedObstacles = OBJECT_PRESETS.filter((o) => o.kind === 'obstacle')
    .sort(
      (a, b) =>
        scorePresetMatch(b.title, briefObstacleLabel, themeId, b.themeId) -
        scorePresetMatch(a.title, briefObstacleLabel, themeId, a.themeId),
    );

  const recommendedEnemies = OBJECT_PRESETS.filter((o) => o.kind === 'enemy')
    .sort((a, b) => (b.themeId === themeId ? 1 : 0) - (a.themeId === themeId ? 1 : 0));

  const recommendedGrounds = [...GROUND_PRESETS].sort(
    (a, b) => (b.themeId === themeId ? 1 : 0) - (a.themeId === themeId ? 1 : 0),
  );

  const recommendedPortals = [...PORTAL_PRESETS].sort(
    (a, b) => (b.themeId === themeId ? 1 : 0) - (a.themeId === themeId ? 1 : 0),
  );

  const poses = cfg.character.poses;
  const heroMandatoryReady = Boolean(poses.idle && poses.runA && poses.runB && poses.jump);
  const heroPreviewRef = poses.idle || poses.runA;

  const activeCollectibles = level1?.collectibleRefs || [];
  const activeObstacles = level1?.obstacleRefs || [];
  const activeEnemies = level1?.enemyRefs || [];
  const activeGroundRef = level1?.groundRef || getDefaultGroundRefForTheme(themeId);
  const activePortalRef = level1?.portalRef || getDefaultPortalRefForTheme(themeId);

  const collectibleReady = activeCollectibles.length >= 1;
  const obstacleReady = activeObstacles.length >= 1;
  const groundReady = Boolean(level1?.groundRef || (level1?.backgroundRef && activeGroundRef));
  const portalReady = Boolean(level1?.portalRef || (level1?.backgroundRef && activePortalRef));

  const mandatoryTasks: Level1AssetPlanTask[] = [
    {
      id: 'hero',
      title: 'Главный герой (4 базовые позы)',
      briefValue: (project.gameBrief.hero || '').trim() || cfg.character.name || 'Твой герой из Game Brief',
      done: heroMandatoryReady,
      previewRef: heroPreviewRef,
      helperText: heroMandatoryReady
        ? 'Позы Idle, Run A, Run B и Jump готовы к бегу.'
        : 'Подготовь 4 базовые позы героя на шаге «Подготовь позы своего героя».',
    },
    {
      id: 'collectible',
      title: '1 тип собираемого предмета',
      briefValue: briefItemLabel,
      done: collectibleReady,
      previewRef: activeCollectibles[0] || recommendedCollectibles[0]?.ref,
      helperText: collectibleReady
        ? `Выбрано предметов: ${activeCollectibles.length}.`
        : `По твоему Game Brief подойдёт «${recommendedCollectibles[0]?.title || 'Золотая монета'}» или свой PNG.`,
    },
    {
      id: 'obstacle',
      title: '1 тип препятствия',
      briefValue: briefObstacleLabel,
      done: obstacleReady,
      previewRef: activeObstacles[0] || recommendedObstacles[0]?.ref,
      helperText: obstacleReady
        ? `Выбрано препятствий: ${activeObstacles.length}.`
        : `По твоему Game Brief подойдёт «${recommendedObstacles[0]?.title || 'Препятствие'}» или свой PNG.`,
    },
    {
      id: 'ground',
      title: 'Игровая поверхность / земля',
      briefValue: `Совместима с миром «${themeMeta.title}»`,
      done: groundReady,
      previewRef: activeGroundRef,
      helperText: groundReady
        ? 'Поверхность земли подключена к уровню.'
        : 'Выбери подходящую дорожку для выбранного мира.',
    },
    {
      id: 'portal',
      title: 'Финишный портал',
      briefValue: (project.gameBrief.finale || '').trim() || `Финиш для мира «${themeMeta.title}»`,
      done: portalReady,
      previewRef: activePortalRef,
      helperText: portalReady
        ? 'Финишный портал установлен в конце уровня.'
        : 'Выбери портал, до которого бежит герой.',
    },
  ];

  const secondCollectibleDone = activeCollectibles.length >= 2;
  const extraObstacleDone = activeObstacles.length >= 2;
  const simpleEnemyDone = activeEnemies.length >= 1;
  const fallPoseDone = Boolean(poses.fall);

  const bonusTasks: Level1BonusTask[] = [
    {
      id: 'second_collectible',
      title: 'Бонус: 2-й собираемый предмет с отдельными очками/эффектом',
      done: secondCollectibleDone,
      helperText: 'Добавь второй предмет (например, редкий кристалл или сердечко), чтобы разнообразить сбор.',
    },
    {
      id: 'extra_obstacle',
      title: 'Бонус: дополнительный вид препятствия',
      done: extraObstacleDone,
      helperText: 'Подключи второе препятствие для разнообразия на трассе.',
    },
    {
      id: 'simple_enemy',
      title: 'Бонус: 1 простой враг под выбранный мир',
      done: simpleEnemyDone,
      helperText: `В мире «${themeMeta.title}» отлично подойдёт «${recommendedEnemies[0]?.title || 'Патрульный враг'}».`,
    },
    {
      id: 'fall_pose',
      title: 'Бонус: поза падения / приземления (Fall)',
      done: fallPoseDone,
      helperText: 'Делает приземление после прыжка ещё плавнее (необязательна в базовом маршруте).',
    },
  ];

  let nextContextualHint = '';
  if (!heroMandatoryReady) {
    nextContextualHint = 'Сначала проверь 4 базовые позы героя (Idle, Run A, Run B и Jump).';
  } else if (!collectibleReady) {
    nextContextualHint = `Для первого уровня подготовь один вид предметов («${briefItemLabel}»), которые герой будет собирать.`;
  } else if (!obstacleReady) {
    nextContextualHint = `Теперь выбери одно препятствие («${briefObstacleLabel}»), которое нужно перепрыгнуть.`;
  } else if (!groundReady) {
    nextContextualHint = 'Выбери поверхность, по которой будет бежать герой.';
  } else if (!portalReady) {
    nextContextualHint = 'Добавь портал — это финиш твоего уровня.';
  } else if (!secondCollectibleDone) {
    nextContextualHint = 'Всё обязательное готово! Бонус для быстрых: добавь второй предмет, который принесёт дополнительные очки.';
  } else {
    nextContextualHint = 'Отлично! Нажми «Играть» в Play Preview и проверь уровень в деле.';
  }

  return {
    themeId,
    themeTitle: themeMeta.title,
    briefItemLabel,
    briefObstacleLabel,
    recommendedCollectibles,
    recommendedObstacles,
    recommendedEnemies,
    recommendedGrounds,
    recommendedPortals,
    mandatoryTasks,
    bonusTasks,
    nextContextualHint,
    allMandatoryReady: mandatoryTasks.every((t) => t.done),
  };
}
