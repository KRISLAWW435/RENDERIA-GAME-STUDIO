import { LESSON2_MAX_COINS, STAGE_REWARDS } from '../data/rewardsConfig';
import { awardCoinsIdempotent } from '../storage/projectFactory';
import type {
  CoinWallet,
  EnemyProfileConfig,
  GameRulesConfig,
  Lesson2QuestId,
  Lesson2QuestProgressState,
  MarkEmotion,
  PrimaryGoalConfig,
  Project,
  RunnerLevelConfig,
  TilemapCell,
  TilemapLevelData,
} from '../types/project';
import { getEnemyCapabilities } from './enemyCatalog';
import type { LevelEditorLibraryTab } from './levelEditorLibrary';
import {
  analyzePlatformerPassability,
  isGridCellAccessibleFromRoute,
  isHazardOnPlayableRoute,
} from './platformerPassability';
import { getTilemapDecorCells, resolveCellLayerKind } from './tilemapLayers';

export const LEVEL1_MAX_ENEMIES = 1;
export const LEVEL1_FREE_BUILD_MAX_ENEMIES = 3;

export type Lesson2QuestTargetTab = LevelEditorLibraryTab | 'goal' | 'hero';

export interface Lesson2QuestDefinition {
  id: Lesson2QuestId;
  order: number;
  title: string;
  shortTitle: string;
  whatToDo: string;
  whyNeeded: string;
  successPraise: string;
  targetTab: Lesson2QuestTargetTab;
  targetTabLabel: string;
  targetTool?: 'brush' | 'select' | 'playtest';
  rewardCoins: number;
  rewardIdempotencyKey: string;
  rewardReason: string;
}

export const LESSON2_MARK_QUESTS: Lesson2QuestDefinition[] = [
  {
    id: 'q1_route',
    order: 1,
    title: 'Задание 1 · Построй тропинку',
    shortTitle: 'Построй тропинку',
    whatToDo:
      'Построй дорогу минимум из 5 связанных блоков от зелёного старта до жёлтого финиша, чтобы герой мог допрыгнуть до конца.',
    whyNeeded:
      'Без прочной связанной дороги и удобных расстояний между платформами игрок провалится и не сможет пройти уровень.',
    successPraise:
      'Отличная работа! Надёжная тропинка из блоков от старта до финиша держит героя и легко проходится прыжками!',
    targetTab: 'blocks',
    targetTabLabel: 'Блоки',
    targetTool: 'brush',
    rewardCoins: STAGE_REWARDS.m2QuestRoute.amount,
    rewardIdempotencyKey: STAGE_REWARDS.m2QuestRoute.id,
    rewardReason: STAGE_REWARDS.m2QuestRoute.reason,
  },
  {
    id: 'q2_obstacle',
    order: 2,
    title: 'Задание 2 · Добавь препятствие',
    shortTitle: 'Добавь препятствие',
    whatToDo:
      'Выбери препятствие во вкладке «Опасности» и поставь его на игровой маршрут (но не на сам старт или финиш).',
    whyNeeded:
      'Преграды делают маршрут интересным — игроку придётся смотреть вперёд и вовремя нажимать прыжок.',
    successPraise:
      'Здорово! Препятствие стоит прямо на маршруте — теперь твоему герою есть что преодолевать в прыжке!',
    targetTab: 'hazards',
    targetTabLabel: 'Опасности',
    targetTool: 'brush',
    rewardCoins: STAGE_REWARDS.m2QuestObstacle.amount,
    rewardIdempotencyKey: STAGE_REWARDS.m2QuestObstacle.id,
    rewardReason: STAGE_REWARDS.m2QuestObstacle.reason,
  },
  {
    id: 'q3_decor',
    order: 3,
    title: 'Задание 3 · Укрась мир',
    shortTitle: 'Укрась мир',
    whatToDo:
      'Открой вкладку «Декор» и поставь на карту хотя бы одно украшение: дерево, кустик, указатель или кристалл.',
    whyNeeded:
      'Декор не мешает герою идти и не наносит урона, но превращает пустые блоки в настоящий живой игровой мир!',
    successPraise:
      'Очень живо получилось! С декором твой уровень выглядит как настоящая авторская игра!',
    targetTab: 'decor',
    targetTabLabel: 'Декор',
    targetTool: 'brush',
    rewardCoins: STAGE_REWARDS.m2QuestDecor.amount,
    rewardIdempotencyKey: STAGE_REWARDS.m2QuestDecor.id,
    rewardReason: STAGE_REWARDS.m2QuestDecor.reason,
  },
  {
    id: 'q4_collectible',
    order: 4,
    title: 'Задание 4 · Добавь награду',
    shortTitle: 'Добавь награду',
    whatToDo:
      'Перейди во вкладку «Бонусы» и размести монету, ягоду или кристалл там, куда герой сможет допрыгнуть по пути.',
    whyNeeded:
      'Награды подсказывают игроку направление маршрута и радуют при каждом сборе.',
    successPraise:
      'Супер! Награда расположена в доступном месте — игроку обязательно захочется её собрать!',
    targetTab: 'bonuses',
    targetTabLabel: 'Бонусы',
    targetTool: 'brush',
    rewardCoins: STAGE_REWARDS.m2QuestCollectible.amount,
    rewardIdempotencyKey: STAGE_REWARDS.m2QuestCollectible.id,
    rewardReason: STAGE_REWARDS.m2QuestCollectible.reason,
  },
  {
    id: 'q5_enemy',
    order: 5,
    title: 'Задание 5 · Добавь противника',
    shortTitle: 'Добавь противника',
    whatToDo:
      'Открой вкладку «Враги», выбери любого персонажа и поставь ровно одного противника на платформу уровня.',
    whyNeeded:
      'Для первого уровня достаточно одного врага — он станет главным испытанием маршрута и сделает мир живым.',
    successPraise:
      'Классный выбор! Теперь у героя есть первое настоящее испытание на маршруте, и уровень стал по-настоящему живым!',
    targetTab: 'enemies',
    targetTabLabel: 'Враги',
    targetTool: 'brush',
    rewardCoins: STAGE_REWARDS.m2QuestEnemy.amount,
    rewardIdempotencyKey: STAGE_REWARDS.m2QuestEnemy.id,
    rewardReason: STAGE_REWARDS.m2QuestEnemy.reason,
  },
  {
    id: 'q6_goal',
    order: 6,
    title: 'Задание 6 · Выбери цель уровня',
    shortTitle: 'Выбери цель уровня',
    whatToDo:
      'Открой вкладку «Цель уровня», выбери условие победы для игрока и нажми «Подтвердить цель уровня».',
    whyNeeded:
      'Игрок должен чётко понимать, что нужно сделать для победы — добраться до финиша или собрать награды.',
    successPraise:
      'Отлично! Цель уровня настроена — теперь кнопка «Тест игры» открыта! Нажми её, чтобы проверить своё приключение.',
    targetTab: 'goal',
    targetTabLabel: 'Цель уровня',
    targetTool: 'select',
    rewardCoins: STAGE_REWARDS.m2QuestGoal.amount,
    rewardIdempotencyKey: STAGE_REWARDS.m2QuestGoal.id,
    rewardReason: STAGE_REWARDS.m2QuestGoal.reason,
  },
  {
    id: 'q6_playtest',
    order: 7,
    title: 'Задание 7 · Протестируй игру',
    shortTitle: 'Протестируй игру',
    whatToDo:
      'Нажми «Тест игры», подвигайся и попрыгай героем по маршруту, чтобы проверить цель и проходимость уровня!',
    whyNeeded:
      'Настоящий разработчик всегда сам играет в свой уровень и проверяет, что цель работает и нет непроходимых мест.',
    successPraise:
      'Поздравляю! Ты проверил своё приключение в деле — маршрут работает, цель ясна, и первый уровень полностью готов!',
    targetTab: 'goal',
    targetTabLabel: 'Цель уровня',
    targetTool: 'playtest',
    rewardCoins: STAGE_REWARDS.m2QuestPlaytest.amount,
    rewardIdempotencyKey: STAGE_REWARDS.m2QuestPlaytest.id,
    rewardReason: STAGE_REWARDS.m2QuestPlaytest.reason,
  },
];

export function resolveQuestCellKind(
  cell: Pick<TilemapCell, 'ref' | 'category' | 'kind'>,
): NonNullable<TilemapCell['kind']> {
  if (cell.kind) return cell.kind;
  if (cell.category === 'surface' || cell.category === 'platform') return 'solid';
  if (cell.category === 'decor') return 'decor';
  if (cell.ref.includes('spring')) return 'spring';
  if (cell.ref.includes('checkpoint')) return 'checkpoint';
  if (cell.ref.includes(':col:')) return 'collectible';
  if (cell.ref.includes(':enm:') || cell.ref.includes(':enemy:')) return 'enemy';
  if (cell.ref.includes(':obs:') || cell.ref.includes('thorns') || cell.ref.includes('bomb') || cell.ref.includes('meteor')) {
    return 'hazard';
  }
  return 'decor';
}

export const LESSON2_FREE_BUILD_MESSAGE =
  'Отличная работа! Ты выполнил все мои задания и собрал основу своей игры. Но приключение может быть гораздо интереснее! Теперь попробуй самостоятельно расширить свой уровень. Сделай маршрут длиннее, добавь новые платформы, препятствия и сокровища. Перенеси финиш туда, где ты хочешь завершить приключение!';

export function isLesson2FreeBuildUnlocked(project?: Project | null): boolean {
  const q = project?.missions?.['mission-02']?.lesson2Quests;
  if (!q) return false;
  if (q.freeBuildUnlocked) return true;
  return (q.completedIds?.length ?? 0) >= LESSON2_MARK_QUESTS.length;
}

export function getLevel1MaxEnemies(options: {
  levelIndex: number;
  isLesson2: boolean;
  freeBuildUnlocked?: boolean;
  maxEnemiesOverride?: number;
}): number {
  if (typeof options.maxEnemiesOverride === 'number') {
    return options.maxEnemiesOverride;
  }
  if (options.freeBuildUnlocked) {
    return LEVEL1_FREE_BUILD_MAX_ENEMIES;
  }
  return LEVEL1_MAX_ENEMIES;
}

export function countTilemapEnemies(tilemap?: TilemapLevelData | null): number {
  if (!tilemap?.cells) return 0;
  return tilemap.cells.filter((c) => resolveQuestCellKind(c) === 'enemy').length;
}

export function validateEnemyPlacementSupport(
  tilemap: TilemapLevelData | undefined,
  targetCols: number[],
  targetRow: number,
  enemyRef?: string,
  enemyProfile?: Partial<EnemyProfileConfig> | null,
): { allowed: boolean; reason?: string } {
  if (!tilemap) return { allowed: true };
  if (targetRow < 0 || targetRow >= tilemap.rows) {
    return { allowed: false, reason: 'Врага можно ставить только в пределах сетки уровня.' };
  }
  const solidSet = new Set<string>();
  for (const cell of tilemap.cells || []) {
    if (resolveCellLayerKind(cell) === 'solid') {
      solidSet.add(`${Math.floor(cell.col)},${Math.floor(cell.row)}`);
    }
  }
  const overlapsSolid = targetCols.some((c) => solidSet.has(`${Math.floor(c)},${Math.floor(targetRow)}`));
  if (overlapsSolid) {
    return {
      allowed: false,
      reason: 'Нельзя поставить врага внутрь твёрдого блока — выбери свободную клетку над платформой или в воздухе.',
    };
  }
  if (!enemyRef && !enemyProfile) {
    return { allowed: true };
  }
  const canFly = getEnemyCapabilities(enemyRef || '', enemyProfile).canFly;
  if (canFly) {
    return { allowed: true };
  }
  const supportRow = Math.floor(targetRow) + 1;
  const hasSolidBelow =
    supportRow < tilemap.rows &&
    targetCols.every((c) => solidSet.has(`${Math.floor(c)},${supportRow}`));
  if (!hasSolidBelow) {
    return {
      allowed: false,
      reason:
        'Марк: наземных врагов и боссов нельзя ставить в пустоту — поставь его на твёрдую платформу! В воздухе можно размещать только летающих врагов (Летучая мышь, Дрон, Маленький дракон, Ледяной дух, Небесный грифон).',
    };
  }
  return { allowed: true };
}

export function findSupportedGroundEnemyAbove(
  tilemap: TilemapLevelData | undefined,
  col: number,
  row: number,
): TilemapCell | null {
  if (!tilemap?.cells) return null;
  const hasSolidHere = tilemap.cells.some(
    (c) => Math.floor(c.col) === col && Math.floor(c.row) === row && resolveCellLayerKind(c) === 'solid',
  );
  if (!hasSolidHere) return null;
  const enemyAbove = tilemap.cells.find(
    (c) =>
      Math.floor(c.col) === col &&
      Math.floor(c.row) === row - 1 &&
      resolveQuestCellKind(c) === 'enemy',
  );
  if (!enemyAbove) return null;
  const caps = getEnemyCapabilities(enemyAbove.ref, enemyAbove.enemyConfig);
  return caps.canFly ? null : enemyAbove;
}

export function canPlaceEnemyOnLevel(
  tilemap: TilemapLevelData | undefined,
  targetCols: number[],
  targetRow: number,
  options: {
    levelIndex: number;
    isLesson2: boolean;
    freeBuildUnlocked?: boolean;
    maxEnemiesOverride?: number;
    enemyRef?: string;
    enemyProfile?: Partial<EnemyProfileConfig> | null;
  },
): { allowed: boolean; reason?: string } {
  const supportCheck = validateEnemyPlacementSupport(
    tilemap,
    targetCols,
    targetRow,
    options.enemyRef,
    options.enemyProfile,
  );
  if (!supportCheck.allowed) {
    return supportCheck;
  }
  const restrictToLevelCap = options.isLesson2 || options.levelIndex === 0;
  if (!restrictToLevelCap || !tilemap) {
    return { allowed: true };
  }
  const maxEnemies = getLevel1MaxEnemies(options);
  const existingEnemies = (tilemap.cells || []).filter(
    (c) => resolveQuestCellKind(c) === 'enemy',
  );
  // Allow replacing an enemy cell at the exact same coordinates
  const remainingOtherEnemies = existingEnemies.filter(
    (c) => !(c.row === targetRow && targetCols.includes(c.col)),
  );
  if (remainingOtherEnemies.length >= maxEnemies) {
    return {
      allowed: false,
      reason:
        maxEnemies > 1
          ? `На расширенном первом уровне можно разместить до ${maxEnemies} противников — убери или замени одного из текущих, чтобы поставить нового.`
          : 'На первом уровне можно разместить только одного противника — этого достаточно для главного испытания! Чтобы выбрать другого врага, сначала сотри или замени текущего.',
    };
  }
  return { allowed: true };
}

export function canMoveEnemyToCell(
  tilemap: TilemapLevelData | undefined,
  originCol: number,
  originRow: number,
  destCol: number,
  destRow: number,
  options: {
    levelIndex: number;
    isLesson2: boolean;
    freeBuildUnlocked?: boolean;
    maxEnemiesOverride?: number;
    enemyRef?: string;
    enemyProfile?: Partial<EnemyProfileConfig> | null;
  },
): { allowed: boolean; reason?: string } {
  const originCell = (tilemap?.cells || []).find(
    (c) =>
      Math.floor(c.col) === originCol &&
      Math.floor(c.row) === originRow &&
      resolveQuestCellKind(c) === 'enemy',
  );
  const supportCheck = validateEnemyPlacementSupport(
    tilemap,
    [destCol],
    destRow,
    options.enemyRef ?? originCell?.ref,
    options.enemyProfile ?? originCell?.enemyConfig,
  );
  if (!supportCheck.allowed) {
    return supportCheck;
  }
  const restrictToLevelCap = options.isLesson2 || options.levelIndex === 0;
  if (!restrictToLevelCap || !tilemap) {
    return { allowed: true };
  }
  const maxEnemies = getLevel1MaxEnemies(options);
  const otherEnemies = (tilemap.cells || []).filter(
    (c) =>
      resolveQuestCellKind(c) === 'enemy' &&
      !(c.col === originCol && c.row === originRow) &&
      !(c.col === destCol && c.row === destRow),
  );
  if (otherEnemies.length >= maxEnemies) {
    return {
      allowed: false,
      reason:
        maxEnemies > 1
          ? `На расширенном первом уровне можно разместить до ${maxEnemies} противников.`
          : 'На первом уровне можно разместить только одного противника. Сначала убери лишнего врага, чтобы оставить одного.',
    };
  }
  return { allowed: true };
}

export function createDefaultLesson1Goal(): PrimaryGoalConfig {
  return {
    type: 'portal',
    label: 'Добраться до финиша',
  };
}

export function resolveLevelPrimaryGoal(
  level?: RunnerLevelConfig | null,
  gameRules?: GameRulesConfig | null,
): PrimaryGoalConfig {
  if (level?.primaryGoal?.type) {
    return level.primaryGoal;
  }
  if (gameRules?.primaryGoal?.type) {
    return gameRules.primaryGoal;
  }
  return createDefaultLesson1Goal();
}

export function describeLevelGoalForChild(goal: PrimaryGoalConfig): string {
  if (goal.type === 'collect_n') {
    const cnt = Math.max(1, Number(goal.targetCount) || 3);
    return `Собери ${cnt} ${cnt === 1 ? 'предмет' : cnt < 5 ? 'предмета' : 'предметов'} на маршруте, чтобы сразу победить.`;
  }
  if (goal.type === 'collect_and_portal') {
    const cnt = Math.max(1, Number(goal.targetCount) || 3);
    return `Собери минимум ${cnt} ${cnt === 1 ? 'предмет' : cnt < 5 ? 'предмета' : 'предметов'}, а затем доберись до финишного портала.`;
  }
  if (goal.type === 'timed') {
    const secs = Math.max(10, Number(goal.timerSeconds) || 45);
    return `Доберись до финишного портала быстрее чем за ${secs} секунд.`;
  }
  if (goal.type === 'defeat_boss') {
    return 'Победи босса на арене уровня.';
  }
  if (goal.type === 'custom') {
    return goal.customNote?.trim() || goal.label || 'Выполни особую цель уровня и доберись до финиша.';
  }
  return 'Пройди созданный маршрут и доберись до финишного портала.';
}

export function getMission2CoinsEarned(wallet: CoinWallet): number {
  return wallet.transactions
    .filter((tx) => tx.missionId === 'mission-02')
    .reduce((sum, tx) => sum + Math.max(0, tx.amount), 0);
}

export function awardLesson2CoinsWithCap(
  wallet: CoinWallet,
  requestedAmount: number,
  reason: string,
  idempotencyKey: string,
  stepId?: string,
): { wallet: CoinWallet; awarded: number } {
  if (requestedAmount <= 0) {
    return { wallet, awarded: 0 };
  }
  if (wallet.transactions.some((tx) => tx.idempotencyKey === idempotencyKey)) {
    return { wallet, awarded: 0 };
  }
  const alreadyEarned = getMission2CoinsEarned(wallet);
  const remainingRoom = Math.max(0, LESSON2_MAX_COINS - alreadyEarned);
  const grant = Math.min(requestedAmount, remainingRoom);
  if (grant <= 0) {
    return { wallet, awarded: 0 };
  }
  return {
    wallet: awardCoinsIdempotent(wallet, grant, reason, idempotencyKey, 'mission-02', stepId),
    awarded: grant,
  };
}

export interface QuestConditionCheckResult {
  questId: Lesson2QuestId;
  ok: boolean;
  message: string;
  markEmotion: MarkEmotion;
}

export function evaluateLesson2QuestCondition(
  project: Project,
  questId: Lesson2QuestId,
  stateOverride?: Partial<Lesson2QuestProgressState>,
): QuestConditionCheckResult {
  const def = LESSON2_MARK_QUESTS.find((q) => q.id === questId) ?? LESSON2_MARK_QUESTS[0];
  const level1 = project.runnerGame.levels[0];
  const tm = level1?.tilemap;
  const questState: Lesson2QuestProgressState = {
    ...(project.missions['mission-02']?.lesson2Quests ?? { completedIds: [] }),
    ...(stateOverride ?? {}),
  };

  if (!tm || !Array.isArray(tm.cells)) {
    return {
      questId,
      ok: false,
      markEmotion: 'thinking',
      message: 'Карта уровня ещё не создана. Открой редактор уровня и размести первые платформы.',
    };
  }

  const report = analyzePlatformerPassability(tm, level1, {
    gameplay: project.runnerGame?.character?.gameplay,
    scale: project.runnerGame?.character?.scale,
  });
  const cells = tm.cells;

  if (questId === 'q1_route') {
    if (!report.portalReachable || report.status === 'unpassable') {
      return {
        questId,
        ok: false,
        markEmotion: 'concerned',
        message:
          report.issues[0] ||
          'Герой пока не может добраться от старта до финиша. Построй дорогу из блоков между зелёным стартом и жёлтым финишем!',
      };
    }

    const solidKeySet = new Set<string>();
    for (const c of cells) {
      if (resolveQuestCellKind(c) === 'solid') {
        solidKeySet.add(`${Math.floor(c.col)},${Math.floor(c.row)}`);
      }
    }
    const reachableStandSet = new Set(
      report.reachableCells.map((rc) => `${rc.col},${rc.row}`),
    );
    const corridorMin = Math.max(0, report.routeMinCol - 2);
    const corridorMax = Math.min((tm.cols || 48) - 1, report.routeMaxCol + 2);

    // Count connected solid chain strictly among solids that participate in the Start->Finish route
    const routeSupportingSolids = new Set<string>();
    for (const sk of solidKeySet) {
      const [cStr, rStr] = sk.split(',');
      const c = Number(cStr);
      const r = Number(rStr);
      if (c >= corridorMin && c <= corridorMax && reachableStandSet.has(`${c},${r - 1}`)) {
        routeSupportingSolids.add(sk);
      }
    }

    const visitedSolid = new Set<string>();
    let maxRouteConnectedSolids = 0;
    let maxRouteConnectedCols = 0;
    for (const seed of routeSupportingSolids) {
      if (visitedSolid.has(seed)) continue;
      visitedSolid.add(seed);
      const q = [seed];
      let size = 0;
      const colsCovered = new Set<number>();
      while (q.length > 0) {
        const cur = q.shift()!;
        size += 1;
        const [ccStr, rrStr] = cur.split(',');
        const cc = Number(ccStr);
        const rr = Number(rrStr);
        colsCovered.add(cc);
        for (let dc = -1; dc <= 1; dc++) {
          for (let dr = -1; dr <= 1; dr++) {
            if (dc === 0 && dr === 0) continue;
            const nk = `${cc + dc},${rr + dr}`;
            if (solidKeySet.has(nk) && !visitedSolid.has(nk)) {
              visitedSolid.add(nk);
              q.push(nk);
            }
          }
        }
      }
      if (size > maxRouteConnectedSolids) maxRouteConnectedSolids = size;
      if (colsCovered.size > maxRouteConnectedCols) maxRouteConnectedCols = colsCovered.size;
    }

    if (
      report.stats.solidCount < 5 ||
      maxRouteConnectedSolids < 5 ||
      maxRouteConnectedCols < 5
    ) {
      return {
        questId,
        ok: false,
        markEmotion: 'thinking',
        message:
          'Построй дорогу минимум из 5 связанных блоков от зелёного старта к жёлтому финишу во вкладке «Блоки»!',
      };
    }

    return {
      questId,
      ok: true,
      markEmotion: 'celebrating',
      message: def.successPraise,
    };
  }

  if (questId === 'q2_obstacle') {
    const hazardCells = cells.filter((c) => resolveQuestCellKind(c) === 'hazard');
    if (hazardCells.length === 0) {
      return {
        questId,
        ok: false,
        markEmotion: 'thinking',
        message:
          'На карте пока нет препятствий. Открой вкладку «Опасности» и поставь хотя бы одну преграду на маршруте!',
      };
    }
    const onRoute = hazardCells.some((c) => isHazardOnPlayableRoute(tm, c.col, c.row, report));
    if (!onRoute) {
      return {
        questId,
        ok: false,
        markEmotion: 'thinking',
        message:
          'Препятствие поставлено слишком далеко от дороги (или прямо на старт/финиш). Перемести его на платформу вдоль маршрута, чтобы герой мог его перепрыгнуть!',
      };
    }
    return {
      questId,
      ok: true,
      markEmotion: 'approved',
      message: def.successPraise,
    };
  }

  if (questId === 'q3_decor') {
    const decorCells = getTilemapDecorCells(tm);
    if (decorCells.length === 0) {
      return {
        questId,
        ok: false,
        markEmotion: 'thinking',
        message:
          'Пока на уровне нет украшений из вкладки «Декор». Поставь хотя бы один декор (куст, камень, указатель или кристаллы), чтобы оживить мир!',
      };
    }
    return {
      questId,
      ok: true,
      markEmotion: 'happy' as MarkEmotion,
      message: def.successPraise,
    };
  }

  if (questId === 'q4_collectible') {
    const colCells = cells.filter((c) => resolveQuestCellKind(c) === 'collectible');
    if (colCells.length === 0) {
      return {
        questId,
        ok: false,
        markEmotion: 'thinking',
        message:
          'На уровне пока нет наград. Открой «Бонусы» и добавь хотя бы одну монетку или кристалл!',
      };
    }
    const anyAccessible = colCells.some((c) =>
      isGridCellAccessibleFromRoute(tm, c.col, c.row, report),
    );
    if (!anyAccessible) {
      return {
        questId,
        ok: false,
        markEmotion: 'concerned',
        message:
          'Награда лежит в недоступном месте — слишком высоко или внутри блока. Переставь её поближе к платформам маршрута, чтобы герой смог до неё допрыгнуть!',
      };
    }
    return {
      questId,
      ok: true,
      markEmotion: 'celebrating',
      message: def.successPraise,
    };
  }

  if (questId === 'q5_enemy') {
    const enemyCells = cells.filter((c) => resolveQuestCellKind(c) === 'enemy');
    const freeBuildUnlocked = Boolean(
      questState.freeBuildUnlocked ||
        questState.completedIds.length >= LESSON2_MARK_QUESTS.length,
    );
    const maxAllowedEnemies = freeBuildUnlocked
      ? LEVEL1_FREE_BUILD_MAX_ENEMIES
      : LEVEL1_MAX_ENEMIES;
    if (enemyCells.length === 0) {
      return {
        questId,
        ok: false,
        markEmotion: 'thinking',
        message:
          'На уровне пока нет противника. Открой вкладку «Враги», выбери любого врага и поставь одного на платформу!',
      };
    }
    if (enemyCells.length > maxAllowedEnemies) {
      return {
        questId,
        ok: false,
        markEmotion: 'concerned',
        message:
          maxAllowedEnemies > 1
            ? `В режиме свободного строительства на первом уровне можно поставить до ${maxAllowedEnemies} врагов. Убери лишних врагов!`
            : 'На первом уровне должен быть ровно один противник, иначе будет слишком сложно. Убери лишних врагов, чтобы остался один!',
      };
    }
    return {
      questId,
      ok: true,
      markEmotion: 'approved',
      message: def.successPraise,
    };
  }

  if (questId === 'q6_goal') {
    const goal = resolveLevelPrimaryGoal(level1, project.runnerGame.gameRules);
    const goalAlreadyCompleted =
      questState.completedIds.includes('q6_goal') ||
      questState.completedIds.includes('q6_playtest');
    if (!questState.goalConfigured && !goalAlreadyCompleted) {
      return {
        questId,
        ok: false,
        markEmotion: 'thinking',
        message:
          'Открой вкладку «Цель уровня», выбери, как игрок побеждает на уровне, и нажми «Подтвердить цель уровня»!',
      };
    }
    if ((goal.type === 'collect_n' || goal.type === 'collect_and_portal') && (!goal.targetCount || goal.targetCount < 1)) {
      return {
        questId,
        ok: false,
        markEmotion: 'thinking',
        message: 'Укажи количество предметов (минимум 1) во вкладке «Цель уровня»!',
      };
    }
    return {
      questId,
      ok: true,
      markEmotion: 'celebrating',
      message: def.successPraise,
    };
  }

  // q6_playtest
  const step6Tested = Boolean(
    project.missions['mission-02']?.steps?.['m2-s6-level-build']?.interactionData?.level1Tested,
  );
  const step7Tested = Boolean(
    project.missions['mission-02']?.steps?.['m2-s7-items-hazards']?.interactionData?.level1Tested,
  );
  const step8Victory = Boolean(
    project.missions['mission-02']?.steps?.['m2-s8-finish-play']?.interactionData?.level1Victory,
  );
  const launched = Boolean(questState.playtestLaunched || step6Tested || step7Tested || step8Victory);
  const movedOrJumped = Boolean(questState.playtestMovedOrJumped || step8Victory);

  if (!launched) {
    return {
      questId,
      ok: false,
      markEmotion: 'thinking',
      message:
        'Сначала нажми «Тест игры» наверху редактора, чтобы запустить уровень и попробовать пройти его своим героем!',
    };
  }
  if (!movedOrJumped) {
    return {
      questId,
      ok: false,
      markEmotion: 'explaining',
      message:
        'Во время теста нажми стрелки ←/→ (или A/D) и Пробел, чтобы герой реально побежал и прыгнул по маршруту!',
    };
  }
  if (!report.portalReachable) {
    return {
      questId,
      ok: false,
      markEmotion: 'concerned',
      message:
        report.issues[0] ||
        'В маршруте ещё есть преграда без пути: от старта до финишного портала не добраться. Поправь платформы и запусти тест снова!',
    };
  }
  const goal = resolveLevelPrimaryGoal(level1, project.runnerGame.gameRules);
  if (goal.type === 'collect_n' || goal.type === 'collect_and_portal') {
    const req = Math.max(1, Number(goal.targetCount) || 3);
    const accessibleCount = cells.filter(
      (c) =>
        resolveQuestCellKind(c) === 'collectible' &&
        isGridCellAccessibleFromRoute(tm, c.col, c.row, report),
    ).length;
    if (accessibleCount < req) {
      return {
        questId,
        ok: false,
        markEmotion: 'concerned',
        message: `В «Цели уровня» нужно собрать ${req} предметов, а на маршруте доступно только ${accessibleCount}. Добавь ещё награды или уменьши число в цели!`,
      };
    }
  }
  return {
    questId,
    ok: true,
    markEmotion: 'celebrating',
    message: def.successPraise,
  };
}

export function getNormalizedLesson2QuestState(project: Project): Lesson2QuestProgressState {
  const raw = project.missions['mission-02']?.lesson2Quests;
  const completedSet = new Set<Lesson2QuestId>(raw?.completedIds ?? []);
  // Backwards compatibility: legacy saves with completed q6_playtest keep q6_goal unlocked & done
  if (completedSet.has('q6_playtest') && !completedSet.has('q6_goal')) {
    completedSet.add('q6_goal');
  }
  const completedIds = LESSON2_MARK_QUESTS.map((q) => q.id).filter((id) =>
    completedSet.has(id),
  );
  const firstPending =
    LESSON2_MARK_QUESTS.find((q) => !completedSet.has(q.id))?.id ?? 'q6_playtest';
  const activeQuestId =
    raw?.activeQuestId && !completedSet.has(raw.activeQuestId) && LESSON2_MARK_QUESTS.some((q) => q.id === raw.activeQuestId)
      ? raw.activeQuestId
      : firstPending;
  const freeBuildUnlocked = Boolean(
    raw?.freeBuildUnlocked || completedIds.length >= LESSON2_MARK_QUESTS.length,
  );
  const allCompleted = completedIds.length >= LESSON2_MARK_QUESTS.length || freeBuildUnlocked;
  const normalizedCompletedIds = allCompleted
    ? LESSON2_MARK_QUESTS.map((q) => q.id)
    : completedIds;
  return {
    completedIds: normalizedCompletedIds,
    needsRecheckIds: allCompleted
      ? []
      : (raw?.needsRecheckIds ?? []).filter((id) => completedSet.has(id)),
    activeQuestId: allCompleted ? 'q6_playtest' : activeQuestId,
    dismissedPopupQuestId: raw?.dismissedPopupQuestId ?? null,
    editorOnboardingCompleted: Boolean(raw?.editorOnboardingCompleted),
    goalConfigured: Boolean(
      raw?.goalConfigured || completedSet.has('q6_goal') || completedSet.has('q6_playtest'),
    ),
    playtestLaunched: Boolean(raw?.playtestLaunched),
    playtestMovedOrJumped: Boolean(raw?.playtestMovedOrJumped),
    playtestReachedFinish: Boolean(raw?.playtestReachedFinish),
    freeBuildUnlocked,
    freeBuildIntroShown: Boolean(raw?.freeBuildIntroShown),
    freeBuildNeedsRetest: Boolean(raw?.freeBuildNeedsRetest),
    lastFeedback: raw?.lastFeedback,
  };
}

export function canLaunchLesson2Playtest(project: Project): {
  allowed: boolean;
  reason?: string;
  shortReason?: string;
} {
  const state = getNormalizedLesson2QuestState(project);
  if (state.completedIds.includes('q6_goal') || state.completedIds.includes('q6_playtest')) {
    return { allowed: true };
  }
  const current = getCurrentMarkQuest(state);
  const shortReason =
    current.id === 'q6_goal'
      ? 'Выбери цель уровня'
      : `Выполнено ${state.completedIds.length} из 6 заданий`;
  return {
    allowed: false,
    shortReason,
    reason:
      'Сначала выполни задания 1–6 (включая выбор «Цели уровня»), и тогда откроется кнопка «Тест игры».',
  };
}

export function getCurrentMarkQuest(
  state: Lesson2QuestProgressState,
): Lesson2QuestDefinition {
  const nextPending = LESSON2_MARK_QUESTS.find((q) => !state.completedIds.includes(q.id));
  if (nextPending) return nextPending;
  const recheckId = state.needsRecheckIds?.[0];
  if (recheckId) {
    return (
      LESSON2_MARK_QUESTS.find((q) => q.id === recheckId) ??
      LESSON2_MARK_QUESTS[LESSON2_MARK_QUESTS.length - 1]
    );
  }
  return LESSON2_MARK_QUESTS[LESSON2_MARK_QUESTS.length - 1];
}

export function isQuestUnlocked(
  state: Lesson2QuestProgressState,
  questId: Lesson2QuestId,
): boolean {
  const idx = LESSON2_MARK_QUESTS.findIndex((q) => q.id === questId);
  if (idx <= 0) return true;
  if (state.completedIds.includes(questId)) return true;
  const prevId = LESSON2_MARK_QUESTS[idx - 1].id;
  return state.completedIds.includes(prevId);
}

/**
 * Re-evaluates already-completed quests after map edits without stripping earned coins.
 * Any completed quest whose condition is later broken moves into needsRecheckIds.
 */
export function syncLesson2QuestIntegrity(project: Project): Lesson2QuestProgressState {
  const state = getNormalizedLesson2QuestState(project);
  if (
    state.freeBuildUnlocked ||
    state.completedIds.length >= LESSON2_MARK_QUESTS.length
  ) {
    return {
      ...state,
      needsRecheckIds: [],
    };
  }
  const nextRecheck: Lesson2QuestId[] = [];
  for (const id of state.completedIds) {
    const check = evaluateLesson2QuestCondition(project, id, state);
    if (!check.ok) {
      nextRecheck.push(id);
    }
  }
  return {
    ...state,
    needsRecheckIds: nextRecheck,
  };
}

/**
 * Verifies the requested quest (defaults to the active sequential quest),
 * persists completion & idempotent ReCoins reward (strictly capped at 15 for Lesson 2),
 * and unlocks the next sequential quest on success.
 */
export function verifyAndAdvanceLesson2Quest(
  project: Project,
  requestedQuestId?: Lesson2QuestId,
): {
  nextProject: Project;
  result: QuestConditionCheckResult;
  coinsAwarded: number;
  allCompleted: boolean;
} {
  const prevM2 = project.missions['mission-02'] ?? {
    missionId: 'mission-02',
    status: 'in_progress' as const,
    steps: {},
  };
  const state = getNormalizedLesson2QuestState(project);
  const targetQuest = requestedQuestId
    ? LESSON2_MARK_QUESTS.find((q) => q.id === requestedQuestId) ?? getCurrentMarkQuest(state)
    : getCurrentMarkQuest(state);

  if (!isQuestUnlocked(state, targetQuest.id)) {
    const current = getCurrentMarkQuest(state);
    const blockedResult: QuestConditionCheckResult = {
      questId: current.id,
      ok: false,
      markEmotion: 'explaining',
      message: `Сначала выполни «${current.shortTitle}», и сразу откроется следующее задание!`,
    };
    return {
      nextProject: project,
      result: blockedResult,
      coinsAwarded: 0,
      allCompleted: false,
    };
  }

  const check = evaluateLesson2QuestCondition(project, targetQuest.id, state);
  const now = new Date().toISOString();

  if (!check.ok) {
    const nextFeedbackEmotion: MarkEmotion = check.markEmotion;
    const nextQuestState: Lesson2QuestProgressState = {
      ...state,
      activeQuestId: targetQuest.id,
      lastFeedback: {
        questId: targetQuest.id,
        ok: false,
        message: check.message,
        markEmotion: nextFeedbackEmotion,
        coinsAwarded: 0,
        checkedAt: now,
      },
    };
    return {
      nextProject: {
        ...project,
        missions: {
          ...project.missions,
          'mission-02': {
            ...prevM2,
            lesson2Quests: nextQuestState,
          },
        },
      },
      result: check,
      coinsAwarded: 0,
      allCompleted: false,
    };
  }

  // Condition passed! Award ReCoins idempotently (no double award on re-check or already-completed)
  const completedSet = new Set<Lesson2QuestId>(state.completedIds);
  completedSet.add(targetQuest.id);
  const completedIds = LESSON2_MARK_QUESTS.map((q) => q.id).filter((id) =>
    completedSet.has(id),
  );
  const remainingRecheck =
    completedIds.length >= LESSON2_MARK_QUESTS.length
      ? []
      : (state.needsRecheckIds ?? []).filter((id) => id !== targetQuest.id);

  const rewardOutcome = awardLesson2CoinsWithCap(
    project.coins,
    targetQuest.rewardCoins,
    targetQuest.rewardReason,
    targetQuest.rewardIdempotencyKey,
    targetQuest.id,
  );

  const nextPending = LESSON2_MARK_QUESTS.find((q) => !completedSet.has(q.id));
  const nextActiveId = nextPending?.id ?? targetQuest.id;
  const allCompleted = completedIds.length === LESSON2_MARK_QUESTS.length;
  const freeBuildUnlocked = Boolean(state.freeBuildUnlocked || allCompleted);

  const nextQuestState: Lesson2QuestProgressState = {
    ...state,
    completedIds,
    needsRecheckIds: allCompleted ? [] : remainingRecheck,
    activeQuestId: nextActiveId,
    dismissedPopupQuestId: nextPending ? null : targetQuest.id,
    freeBuildUnlocked,
    ...(targetQuest.id === 'q6_playtest' ? { freeBuildNeedsRetest: false } : {}),
    lastFeedback: {
      questId: targetQuest.id,
      ok: true,
      message: check.message,
      markEmotion: check.markEmotion,
      coinsAwarded: rewardOutcome.awarded,
      checkedAt: now,
    },
  };

  // Sync step m2-s6 / m2-s7 telemetry cleanly when route playtest & mandatory quests complete
  const nextSteps = { ...prevM2.steps };
  if (targetQuest.id === 'q6_playtest' || allCompleted) {
    const prevS6 = nextSteps['m2-s6-level-build'] ?? {
      stepId: 'm2-s6-level-build',
      status: 'in_progress' as const,
      completedChecklist: [],
      updatedAt: now,
    };
    nextSteps['m2-s6-level-build'] = {
      ...prevS6,
      status:
        prevS6.status === 'approved'
          ? 'approved'
          : allCompleted
            ? 'self_checked'
            : prevS6.status,
      interactionData: {
        ...(prevS6.interactionData ?? {}),
        level1Built: true,
        level1Tested: true,
      },
      updatedAt: now,
    };

    const prevS7 = nextSteps['m2-s7-items-hazards'] ?? {
      stepId: 'm2-s7-items-hazards',
      status: 'in_progress' as const,
      completedChecklist: [],
      updatedAt: now,
    };
    nextSteps['m2-s7-items-hazards'] = {
      ...prevS7,
      status:
        prevS7.status === 'approved'
          ? 'approved'
          : allCompleted
            ? 'self_checked'
            : prevS7.status,
      interactionData: {
        ...(prevS7.interactionData ?? {}),
        level1Tested: true,
      },
      updatedAt: now,
    };
  }

  const nextCompleted = prevM2.status === 'completed' || allCompleted;
  const nextProject: Project = {
    ...project,
    coins: rewardOutcome.wallet,
    missions: {
      ...project.missions,
      'mission-02': {
        ...prevM2,
        status: nextCompleted ? 'completed' : 'in_progress',
        ...(nextCompleted
          ? { completedAt: prevM2.completedAt || now }
          : {}),
        steps: nextSteps,
        lesson2Quests: nextQuestState,
      },
    },
  };

  return {
    nextProject,
    result: check,
    coinsAwarded: rewardOutcome.awarded,
    allCompleted,
  };
}
