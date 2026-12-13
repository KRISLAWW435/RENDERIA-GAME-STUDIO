import { OBJECT_PRESETS, TILE_PRESETS } from '../assets/starterLibrary';
import type {
  AssetRecord,
  GameRulesConfig,
  ObjectItemSettings,
  PrimaryGoalConfig,
  PrimaryGoalType,
  RunnerLevelConfig,
  TilemapCell,
  TilemapLevelData,
} from '../types/project';
import { resolveConfiguredEnemyProfile } from './enemyCatalog';
import { resolveQuestCellKind } from './lesson2MarkQuests';

export interface NormalizedMissionConfig {
  reachPortal: boolean;
  collectCount: number;
  collectObjectRef: string;
  enemyGoalMode: 'none' | 'count' | 'all';
  defeatEnemyCount: number;
  defeatBoss: boolean;
  activateAllCheckpoints: boolean;
  collectKey: boolean;
  timerSeconds: number;
  legacyType: PrimaryGoalType;
  label: string;
}

export interface CollectibleGroupSummary {
  ref: string;
  title: string;
  count: number;
  effect: 'points' | 'bonus' | 'life' | 'energy' | 'unlock_door';
}

export interface LevelMissionCapabilities {
  hasSpawn: boolean;
  hasPortal: boolean;
  totalCollectibles: number;
  collectibleGroups: CollectibleGroupSummary[];
  defeatableEnemyCount: number;
  nonDefeatableEnemyCount: number;
  bossCount: number;
  checkpointCount: number;
  keyCount: number;
}

export interface MissionValidationIssue {
  code:
    | 'missing_portal'
    | 'insufficient_collectibles'
    | 'insufficient_specific_collectibles'
    | 'insufficient_enemies'
    | 'no_defeatable_enemies'
    | 'missing_boss'
    | 'missing_checkpoints'
    | 'missing_key';
  message: string;
  fixTab: 'blocks' | 'bonuses' | 'enemies' | 'mission';
  fixLabel: string;
}

export interface LevelMissionValidationResult {
  valid: boolean;
  issues: MissionValidationIssue[];
  warnings: MissionValidationIssue[];
  normalized: NormalizedMissionConfig;
  capabilities: LevelMissionCapabilities;
  summaryLabel: string;
}

export interface MissionBriefingTaskItem {
  id: string;
  kind:
    | 'portal'
    | 'collect'
    | 'defeat_count'
    | 'defeat_all'
    | 'defeat_boss'
    | 'checkpoints'
    | 'key'
    | 'timer';
  text: string;
  shortHudLabel: string;
  targetCount?: number;
  collectObjectRef?: string;
}

export function pluralizeRu(n: number, one: string, few: string, many: string): string {
  const abs = Math.abs(Math.floor(n));
  const mod100 = abs % 100;
  const mod10 = abs % 10;
  if (mod100 >= 11 && mod100 <= 14) return many;
  if (mod10 === 1) return one;
  if (mod10 >= 2 && mod10 <= 4) return few;
  return many;
}

export function resolveCollectibleDisplayTitle(
  ref: string,
  objectSettings?: Record<string, ObjectItemSettings>,
  assets?: AssetRecord[],
): string {
  const os = objectSettings?.[ref];
  if (os?.title?.trim()) return os.title.trim();
  if (ref.startsWith('blob:')) {
    const assetId = ref.slice(5);
    const asset = assets?.find((a) => a.assetId === assetId);
    if (asset?.label?.trim()) return asset.label.trim();
    if (asset?.fileName?.trim()) return asset.fileName.replace(/\.[^.]+$/, '');
  }
  const tilePreset = TILE_PRESETS.find((t) => t.ref === ref);
  if (tilePreset?.title) return tilePreset.title;
  const objPreset = OBJECT_PRESETS.find((o) => o.ref === ref);
  if (objPreset?.title) return objPreset.title;
  return 'предмет';
}

export function isKeyCollectibleCell(
  cell: TilemapCell,
  objectSettings?: Record<string, ObjectItemSettings>,
  _assets?: AssetRecord[],
): boolean {
  if (resolveQuestCellKind(cell) !== 'collectible') return false;
  const os = objectSettings?.[cell.ref];
  if (os?.effect === 'unlock_door') return true;
  const lower = cell.ref.toLowerCase();
  return lower.includes(':key') || lower.includes('-key') || lower.includes('key-');
}

export function isEnemyDefeatableCell(
  cell: TilemapCell,
  objectSettings?: Record<string, ObjectItemSettings>,
): boolean {
  if (resolveQuestCellKind(cell) !== 'enemy') return false;
  const profile = resolveConfiguredEnemyProfile(cell.ref, objectSettings, cell.enemyConfig);
  const cellFlag = (cell.enemyConfig as { canDefeat?: boolean } | undefined)?.canDefeat;
  const settingFlag = (objectSettings?.[cell.ref]?.enemyConfig as { canDefeat?: boolean } | undefined)
    ?.canDefeat;
  if (cellFlag === false || settingFlag === false) return false;
  return (Number(profile.hp) || 0) > 0;
}

export function isBossEnemyCell(
  cell: TilemapCell,
  objectSettings?: Record<string, ObjectItemSettings>,
): boolean {
  if (resolveQuestCellKind(cell) !== 'enemy') return false;
  const profile = resolveConfiguredEnemyProfile(cell.ref, objectSettings, cell.enemyConfig);
  return profile.tier === 'boss' || cell.ref.toLowerCase().includes('boss');
}

export function inspectLevelMissionCapabilities(
  tilemap?: TilemapLevelData | null,
  objectSettings?: Record<string, ObjectItemSettings>,
  assets?: AssetRecord[],
): LevelMissionCapabilities {
  const cells = tilemap?.cells ?? [];
  const groupsMap = new Map<string, CollectibleGroupSummary>();
  let totalCollectibles = 0;
  let defeatableEnemyCount = 0;
  let nonDefeatableEnemyCount = 0;
  let bossCount = 0;
  let checkpointCount = 0;
  let keyCount = 0;

  for (const cell of cells) {
    const kind = resolveQuestCellKind(cell);
    if (kind === 'collectible') {
      totalCollectibles += 1;
      const isKey = isKeyCollectibleCell(cell, objectSettings, assets);
      if (isKey) keyCount += 1;
      const os = objectSettings?.[cell.ref];
      const presetTile = TILE_PRESETS.find((t) => t.ref === cell.ref);
      const effect =
        (isKey
          ? 'unlock_door'
          : (os?.effect as CollectibleGroupSummary['effect'] | undefined) ||
            (presetTile?.effect as CollectibleGroupSummary['effect'] | undefined) ||
            'points') as CollectibleGroupSummary['effect'];
      const existing = groupsMap.get(cell.ref);
      if (existing) {
        existing.count += 1;
      } else {
        groupsMap.set(cell.ref, {
          ref: cell.ref,
          title: resolveCollectibleDisplayTitle(cell.ref, objectSettings, assets),
          count: 1,
          effect,
        });
      }
    } else if (kind === 'enemy') {
      if (isEnemyDefeatableCell(cell, objectSettings)) {
        defeatableEnemyCount += 1;
      } else {
        nonDefeatableEnemyCount += 1;
      }
      if (isBossEnemyCell(cell, objectSettings)) {
        bossCount += 1;
      }
    } else if (kind === 'checkpoint') {
      checkpointCount += 1;
    }
  }

  return {
    hasSpawn: Boolean(tilemap?.spawn),
    hasPortal: Boolean(tilemap?.portal),
    totalCollectibles,
    collectibleGroups: Array.from(groupsMap.values()).sort((a, b) => b.count - a.count),
    defeatableEnemyCount,
    nonDefeatableEnemyCount,
    bossCount,
    checkpointCount,
    keyCount,
  };
}

export function resolveNormalizedMissionConfig(
  level?: RunnerLevelConfig | null,
  rules?: GameRulesConfig | null,
): NormalizedMissionConfig {
  const rawGoal =
    level?.primaryGoal && level.primaryGoal.type !== 'custom'
      ? level.primaryGoal
      : rules?.primaryGoal && rules.primaryGoal.type !== 'custom'
        ? rules.primaryGoal
        : undefined;

  const fallbackType: PrimaryGoalType =
    rawGoal?.type ||
    (rules?.goalTemplateId && rules.goalTemplateId !== 'custom'
      ? (rules.goalTemplateId === 'stars_bonus'
          ? 'collect_and_portal'
          : rules.goalTemplateId === 'reach_zone'
            ? 'portal'
            : (rules.goalTemplateId as PrimaryGoalType))
      : 'portal');

  const hasStructuredFields = Boolean(
    rawGoal &&
      (rawGoal.collectCount !== undefined ||
        rawGoal.collectObjectRef !== undefined ||
        rawGoal.enemyGoalMode !== undefined ||
        rawGoal.defeatEnemyCount !== undefined ||
        rawGoal.defeatBoss !== undefined ||
        rawGoal.activateAllCheckpoints !== undefined ||
        rawGoal.collectKey !== undefined ||
        rawGoal.timerSeconds !== undefined),
  );

  let collectCount = 0;
  let collectObjectRef = rawGoal?.collectObjectRef || '';
  let enemyGoalMode: 'none' | 'count' | 'all' = 'none';
  let defeatEnemyCount = 0;
  let defeatBoss = false;
  let activateAllCheckpoints = false;
  let collectKey = false;
  let timerSeconds = 0;

  if (hasStructuredFields && rawGoal) {
    collectCount = Math.max(0, Number(rawGoal.collectCount ?? (fallbackType === 'collect_n' || fallbackType === 'collect_and_portal' ? rawGoal.targetCount ?? rules?.goalTargetCount ?? 5 : 0)) || 0);
    if (collectCount === 0) collectObjectRef = '';
    enemyGoalMode = rawGoal.enemyGoalMode || 'none';
    if (enemyGoalMode === 'count') {
      defeatEnemyCount = Math.max(1, Number(rawGoal.defeatEnemyCount) || 1);
    }
    defeatBoss = Boolean(rawGoal.defeatBoss || fallbackType === 'defeat_boss');
    activateAllCheckpoints = Boolean(rawGoal.activateAllCheckpoints);
    collectKey = Boolean(rawGoal.collectKey);
    timerSeconds =
      Number(rawGoal.timerSeconds) > 0
        ? Math.max(10, Number(rawGoal.timerSeconds))
        : fallbackType === 'timed'
          ? Math.max(15, Number(rules?.timerSeconds) || 45)
          : rules?.timerMode && rules.timerMode !== 'off'
            ? Math.max(10, Number(rules.timerSeconds) || 45)
            : 0;
  } else {
    if (fallbackType === 'collect_n' || fallbackType === 'collect_and_portal') {
      collectCount = Math.max(
        1,
        Number(rawGoal?.targetCount ?? rules?.goalTargetCount ?? 5) || 5,
      );
    }
    if (fallbackType === 'defeat_boss') {
      defeatBoss = true;
    }
    if (fallbackType === 'timed') {
      timerSeconds = Math.max(
        15,
        Number(rawGoal?.timerSeconds ?? rules?.timerSeconds ?? 45) || 45,
      );
    } else if (rules?.timerMode && rules.timerMode !== 'off') {
      timerSeconds = Math.max(10, Number(rules.timerSeconds) || 45);
    }
  }

  const normalized: NormalizedMissionConfig = {
    reachPortal: true,
    collectCount,
    collectObjectRef,
    enemyGoalMode,
    defeatEnemyCount,
    defeatBoss,
    activateAllCheckpoints,
    collectKey,
    timerSeconds,
    legacyType: fallbackType,
    label: '',
  };
  normalized.label = buildPrimaryGoalSummaryLabel(normalized);
  return normalized;
}

export function buildPrimaryGoalSummaryLabel(
  cfg: NormalizedMissionConfig,
  objectSettings?: Record<string, ObjectItemSettings>,
  assets?: AssetRecord[],
): string {
  const parts: string[] = [];
  if (cfg.collectCount > 0) {
    if (cfg.collectObjectRef) {
      const title = resolveCollectibleDisplayTitle(cfg.collectObjectRef, objectSettings, assets);
      parts.push(`собрать ${cfg.collectCount} «${title}»`);
    } else {
      parts.push(
        `собрать ${cfg.collectCount} ${pluralizeRu(cfg.collectCount, 'предмет', 'предмета', 'предметов')}`,
      );
    }
  }
  if (cfg.enemyGoalMode === 'count' && cfg.defeatEnemyCount > 0) {
    parts.push(
      `победить ${cfg.defeatEnemyCount} ${pluralizeRu(cfg.defeatEnemyCount, 'врага', 'врагов', 'врагов')}`,
    );
  } else if (cfg.enemyGoalMode === 'all') {
    parts.push('победить всех врагов');
  }
  if (cfg.defeatBoss) {
    parts.push('победить босса');
  }
  if (cfg.activateAllCheckpoints) {
    parts.push('активировать все чекпоинты');
  }
  if (cfg.collectKey) {
    parts.push('найти специальный ключ');
  }
  if (cfg.timerSeconds > 0) {
    parts.push(`успеть за ${cfg.timerSeconds} сек.`);
  }
  if (parts.length === 0) {
    return 'Добраться до финишного портала';
  }
  const joined = parts.join(', ');
  const cap = joined.charAt(0).toUpperCase() + joined.slice(1);
  return `${cap} и добраться до финишного портала`;
}

export function serializePrimaryGoalConfig(
  cfg: Omit<NormalizedMissionConfig, 'legacyType' | 'label'> & {
    legacyType?: PrimaryGoalType;
  },
  objectSettings?: Record<string, ObjectItemSettings>,
  assets?: AssetRecord[],
): PrimaryGoalConfig {
  const collectCount = Math.max(0, Math.floor(cfg.collectCount || 0));
  const collectObjectRef = collectCount > 0 ? cfg.collectObjectRef || '' : '';
  const enemyGoalMode = cfg.enemyGoalMode || 'none';
  const defeatEnemyCount =
    enemyGoalMode === 'count' ? Math.max(1, Math.floor(cfg.defeatEnemyCount || 1)) : 0;
  const defeatBoss = Boolean(cfg.defeatBoss);
  const activateAllCheckpoints = Boolean(cfg.activateAllCheckpoints);
  const collectKey = Boolean(cfg.collectKey);
  const timerSeconds = cfg.timerSeconds > 0 ? Math.max(10, Math.floor(cfg.timerSeconds)) : 0;

  let derivedType: PrimaryGoalType = 'portal';
  if (defeatBoss && collectCount === 0 && enemyGoalMode === 'none' && !collectKey && !activateAllCheckpoints && timerSeconds === 0) {
    derivedType = 'defeat_boss';
  } else if (collectCount > 0) {
    derivedType = 'collect_and_portal';
  } else if (timerSeconds > 0 && enemyGoalMode === 'none' && !defeatBoss && !collectKey && !activateAllCheckpoints) {
    derivedType = 'timed';
  }

  const normalized: NormalizedMissionConfig = {
    reachPortal: true,
    collectCount,
    collectObjectRef,
    enemyGoalMode,
    defeatEnemyCount,
    defeatBoss,
    activateAllCheckpoints,
    collectKey,
    timerSeconds,
    legacyType: derivedType,
    label: '',
  };
  const label = buildPrimaryGoalSummaryLabel(normalized, objectSettings, assets);

  return {
    type: derivedType,
    reachPortal: true,
    ...(collectCount > 0 ? { targetCount: collectCount, collectCount } : {}),
    ...(collectObjectRef ? { collectObjectRef } : {}),
    enemyGoalMode,
    ...(enemyGoalMode === 'count' ? { defeatEnemyCount } : {}),
    ...(defeatBoss ? { defeatBoss: true } : {}),
    ...(activateAllCheckpoints ? { activateAllCheckpoints: true } : {}),
    ...(collectKey ? { collectKey: true } : {}),
    ...(timerSeconds > 0 ? { timerSeconds } : {}),
    label,
  };
}

export function buildMissionBriefingItems(
  cfg: NormalizedMissionConfig,
  objectSettings?: Record<string, ObjectItemSettings>,
  assets?: AssetRecord[],
  capabilities?: LevelMissionCapabilities,
): MissionBriefingTaskItem[] {
  const items: MissionBriefingTaskItem[] = [];

  if (cfg.collectCount > 0) {
    const targetTitle = cfg.collectObjectRef
      ? resolveCollectibleDisplayTitle(cfg.collectObjectRef, objectSettings, assets)
      : '';
    items.push({
      id: 'collect',
      kind: 'collect',
      targetCount: cfg.collectCount,
      collectObjectRef: cfg.collectObjectRef || undefined,
      text: targetTitle
        ? `Собрать ${cfg.collectCount} «${targetTitle}»`
        : `Собрать ${cfg.collectCount} ${pluralizeRu(cfg.collectCount, 'предмет', 'предмета', 'предметов')}`,
      shortHudLabel: targetTitle ? `${targetTitle}` : 'Предметы',
    });
  }

  if (cfg.enemyGoalMode === 'count' && cfg.defeatEnemyCount > 0) {
    items.push({
      id: 'defeat_count',
      kind: 'defeat_count',
      targetCount: cfg.defeatEnemyCount,
      text: `Победить ${cfg.defeatEnemyCount} ${pluralizeRu(cfg.defeatEnemyCount, 'врага', 'врагов', 'врагов')}`,
      shortHudLabel: 'Враги',
    });
  } else if (cfg.enemyGoalMode === 'all') {
    const total = capabilities?.defeatableEnemyCount;
    items.push({
      id: 'defeat_all',
      kind: 'defeat_all',
      targetCount: total,
      text: total && total > 0 ? `Победить всех врагов (${total})` : 'Победить всех врагов на карте',
      shortHudLabel: 'Все враги',
    });
  }

  if (cfg.defeatBoss) {
    items.push({
      id: 'defeat_boss',
      kind: 'defeat_boss',
      targetCount: 1,
      text: 'Победить босса уровня',
      shortHudLabel: 'Босс',
    });
  }

  if (cfg.activateAllCheckpoints) {
    const cpTotal = capabilities?.checkpointCount;
    items.push({
      id: 'checkpoints',
      kind: 'checkpoints',
      targetCount: cpTotal,
      text:
        cpTotal && cpTotal > 0
          ? `Активировать все контрольные точки (${cpTotal})`
          : 'Активировать все контрольные точки',
      shortHudLabel: 'Чекпоинты',
    });
  }

  if (cfg.collectKey) {
    items.push({
      id: 'key',
      kind: 'key',
      targetCount: 1,
      text: 'Найти специальный ключ от портала',
      shortHudLabel: 'Ключ',
    });
  }

  if (cfg.timerSeconds > 0) {
    items.push({
      id: 'timer',
      kind: 'timer',
      targetCount: cfg.timerSeconds,
      text: `Успеть пройти уровень за ${cfg.timerSeconds} сек.`,
      shortHudLabel: 'Таймер',
    });
  }

  items.push({
    id: 'portal',
    kind: 'portal',
    text:
      items.length > 0
        ? 'Добраться до финишного портала после выполнения всех заданий'
        : 'Добраться до финишного портала',
    shortHudLabel: 'Портал',
  });

  return items;
}

export function validateLevelMission(
  tilemap: TilemapLevelData | undefined | null,
  level?: RunnerLevelConfig | null,
  rules?: GameRulesConfig | null,
  objectSettings?: Record<string, ObjectItemSettings>,
  assets?: AssetRecord[],
): LevelMissionValidationResult {
  const normalized = resolveNormalizedMissionConfig(level, rules);
  const capabilities = inspectLevelMissionCapabilities(tilemap, objectSettings, assets);
  const summaryLabel = buildPrimaryGoalSummaryLabel(normalized, objectSettings, assets);
  const issues: MissionValidationIssue[] = [];
  const warnings: MissionValidationIssue[] = [];

  if (!capabilities.hasPortal) {
    issues.push({
      code: 'missing_portal',
      message: 'На уровне нет финишного портала — поставь финиш, чтобы игрок мог завершить миссию.',
      fixTab: 'blocks',
      fixLabel: 'Поставить финиш',
    });
  }

  if (normalized.collectCount > 0) {
    if (normalized.collectObjectRef) {
      const group = capabilities.collectibleGroups.find(
        (g) => g.ref === normalized.collectObjectRef,
      );
      const placed = group?.count ?? 0;
      const itemTitle = resolveCollectibleDisplayTitle(
        normalized.collectObjectRef,
        objectSettings,
        assets,
      );
      if (placed < normalized.collectCount) {
        issues.push({
          code: 'insufficient_specific_collectibles',
          message: `Нужно собрать ${normalized.collectCount} «${itemTitle}», а на карте размещено только ${placed}. Добавь ещё в библиотеке бонусов или уменьши цель.`,
          fixTab: 'bonuses',
          fixLabel: 'Открыть Бонусы',
        });
      }
    } else if (capabilities.totalCollectibles < normalized.collectCount) {
      issues.push({
        code: 'insufficient_collectibles',
        message: `В цели выбрано собрать ${normalized.collectCount} ${pluralizeRu(normalized.collectCount, 'предмет', 'предмета', 'предметов')}, а на карте пока размещено ${capabilities.totalCollectibles}.`,
        fixTab: 'bonuses',
        fixLabel: 'Открыть Бонусы',
      });
    }
  }

  if (normalized.enemyGoalMode === 'count') {
    if (capabilities.defeatableEnemyCount < normalized.defeatEnemyCount) {
      issues.push({
        code: 'insufficient_enemies',
        message: `В задании нужно победить ${normalized.defeatEnemyCount} ${pluralizeRu(normalized.defeatEnemyCount, 'врага', 'врагов', 'врагов')}, а на карте только ${capabilities.defeatableEnemyCount} побеждаемых.`,
        fixTab: 'enemies',
        fixLabel: 'Открыть Врагов',
      });
    }
  } else if (normalized.enemyGoalMode === 'all') {
    if (capabilities.defeatableEnemyCount === 0) {
      issues.push({
        code: 'no_defeatable_enemies',
        message: 'Включено задание «Победить всех врагов», но на карте пока нет ни одного побеждаемого врага.',
        fixTab: 'enemies',
        fixLabel: 'Открыть Врагов',
      });
    }
  }

  if (normalized.defeatBoss && capabilities.bossCount === 0) {
    issues.push({
      code: 'missing_boss',
      message: 'В миссии выбрана победа над боссом, но на карте пока не размещён босс.',
      fixTab: 'enemies',
      fixLabel: 'Выбрать босса',
    });
  }

  if (normalized.activateAllCheckpoints && capabilities.checkpointCount === 0) {
    issues.push({
      code: 'missing_checkpoints',
      message: 'В миссии выбрана активация чекпоинтов, но на карте нет ни одной контрольной точки.',
      fixTab: 'bonuses',
      fixLabel: 'Добавить чекпоинт',
    });
  }

  if (normalized.collectKey && capabilities.keyCount === 0) {
    issues.push({
      code: 'missing_key',
      message: 'В миссии нужен специальный ключ от портала, но на карте пока не размещён предмет с эффектом ключа.',
      fixTab: 'bonuses',
      fixLabel: 'Добавить ключ',
    });
  }

  return {
    valid: issues.length === 0,
    issues,
    warnings,
    normalized,
    capabilities,
    summaryLabel,
  };
}
