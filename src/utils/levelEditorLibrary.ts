import {
  GROUND_PRESETS,
  OBJECT_PRESETS,
  PORTAL_PRESETS,
  THEME_PACKS,
  TILE_PRESETS,
} from '../assets/starterLibrary';
import type {
  AssetRecord,
  EnemyMovementType,
  EnemyProfileConfig,
  HazardBehaviorConfig,
  PlatformBehaviorConfig,
  ThemeId,
  TileCategory,
  TilemapCell,
} from '../types/project';
import {
  BUILTIN_ENEMY_CATALOG,
  ENEMY_ATTACK_TYPE_LABELS,
  ENEMY_BEHAVIOR_EXPLANATIONS,
  ENEMY_BEHAVIOR_LABELS,
  ENEMY_MOVEMENT_BADGES,
  ENEMY_TIER_LABELS,
  getEnemyCapabilities,
  getEnemyMovementType,
  resolveConfiguredEnemyProfile,
} from './enemyCatalog';
import { resolveCanonicalEnemyRef } from './enemySprites';
import {
  PLATFORM_SETS,
  getPlatformSetsForWorld,
  resolvePlatformSetIdFromRef,
} from './platformSets';

export type LevelEditorLibraryTab =
  | 'blocks'
  | 'decor'
  | 'bonuses'
  | 'hazards'
  | 'enemies'
  | 'my-materials';

export interface LevelEditorTabMeta {
  id: LevelEditorLibraryTab;
  label: string;
  emptyHint: string;
}

export const LEVEL_EDITOR_TABS: LevelEditorTabMeta[] = [
  {
    id: 'blocks',
    label: 'Наборы платформ',
    emptyHint: 'Для этого мира нет подходящих наборов платформ. Включи «Все миры», чтобы увидеть остальные.',
  },
  {
    id: 'decor',
    label: 'Декор',
    emptyHint: 'Для этого мира пока нет декораций. Включи «Все миры» или загрузи свой декор в «Мои материалы».',
  },
  {
    id: 'bonuses',
    label: 'Бонусы',
    emptyHint: 'Для этого мира пока нет бонусов. Включи «Все миры» для полного набора.',
  },
  {
    id: 'hazards',
    label: 'Опасности',
    emptyHint: 'Для этого мира пока нет преград. Включи «Все миры» для полного набора.',
  },
  {
    id: 'enemies',
    label: 'Враги',
    emptyHint: 'Для этого мира пока нет врагов. Включи «Все миры» для полного набора.',
  },
  {
    id: 'my-materials',
    label: 'Мои материалы',
    emptyHint:
      'Здесь появятся твои собственные объекты, декор и враги, созданные с помощью ИИ или загруженные как PNG.',
  },
];

export interface LevelEditorCatalogItem {
  ref: string;
  category: TileCategory;
  kind: NonNullable<TilemapCell['kind']>;
  title: string;
  roleLabel: string;
  description?: string;
  tooltipText?: string;
  isPlatformSet?: boolean;
  obstacleTier?: 'simple' | 'advanced';
  defaultPlatformConfig?: PlatformBehaviorConfig;
  defaultHazardConfig?: HazardBehaviorConfig;
  enemyTier?: 'normal' | 'elite' | 'boss';
  enemyMovementType?: EnemyMovementType;
  enemyCanFly?: boolean;
  enemyStats?: EnemyProfileConfig;
  themeIds?: ThemeId[];
  brushSpanCols?: number;
}

export function getWorldTitle(themeId: ThemeId, customWorldName?: string): string {
  const custom = (customWorldName || '').trim();
  if (custom) return custom;
  return THEME_PACKS.find((t) => t.id === themeId)?.title ?? 'Волшебный лес';
}

export function inferThemeIdFromWorld(
  world: string | undefined,
  fallback: ThemeId = 'forest',
): ThemeId {
  const norm = (world || '').trim().toLowerCase();
  if (!norm) return fallback;
  if (norm.includes('лес') || norm.includes('forest')) return 'forest';
  if (norm.includes('замок') || norm.includes('castle') || norm.includes('подзем')) return 'forest';
  if (norm.includes('косм') || norm.includes('space') || norm.includes('орбит')) return 'space';
  if (norm.includes('пуст') || norm.includes('desert') || norm.includes('дюны') || norm.includes('каньон')) return 'desert';
  if (norm.includes('подвод') || norm.includes('океан') || norm.includes('риф') || norm.includes('underwater')) return 'underwater';
  if (norm.includes('кибер') || norm.includes('cyber') || norm.includes('неон')) return 'cyber';
  if (norm.includes('лед') || norm.includes('лёд') || norm.includes('снег') || norm.includes('ice')) return 'ice';
  if (norm.includes('облак') || norm.includes('cloud') || norm.includes('неб')) return 'clouds';
  return fallback;
}

const TECHNICAL_ID_PREFIXES = [
  'orig-',
  'run-orig-',
  'run-automask-',
  'run-effmask-',
  'run-touchmask-',
  'run-photoroom-',
  'idle-frame-',
  'jump-frame-',
  'fall-frame-',
  'pose-',
  'poster-',
  'startscreen-',
];

export function isWorkshopTechnicalAsset(asset: AssetRecord): boolean {
  if (asset.internalWorkshopOnly) return true;
  if (
    asset.purpose === 'video' ||
    asset.purpose === 'poster' ||
    asset.purpose === 'preview' ||
    asset.purpose === 'audio' ||
    asset.purpose === 'character'
  ) {
    return true;
  }
  if (
    asset.mimeType.startsWith('video/') ||
    asset.mimeType.startsWith('audio/')
  ) {
    return true;
  }
  const idLower = (asset.assetId || '').toLowerCase();
  const fileLower = (asset.fileName || '').toLowerCase();
  const labelLower = (asset.label || '').trim().toLowerCase();
  if (TECHNICAL_ID_PREFIXES.some((prefix) => idLower.startsWith(prefix))) {
    return true;
  }
  if (
    idLower.includes('automask') ||
    idLower.includes('effmask') ||
    idLower.includes('touchmask') ||
    fileLower.includes('_mask') ||
    fileLower.includes('-mask') ||
    labelLower === 'mask' ||
    labelLower.startsWith('маска')
  ) {
    return true;
  }
  return false;
}

export function isUserLevelMaterialAsset(asset: AssetRecord): boolean {
  if (isWorkshopTechnicalAsset(asset)) return false;
  if (asset.userLevelMaterial === true) return true;
  if (
    asset.purpose === 'collectible' ||
    asset.purpose === 'obstacle' ||
    asset.purpose === 'hazard' ||
    asset.purpose === 'enemy'
  ) {
    return true;
  }
  return false;
}

const TILE_DISPLAY_TITLES: Record<string, string> = {
  'preset:tile:grass': 'Земля и трава',
  'preset:tile:forest-grass-top': 'Земля и трава',
  'preset:tile:dirt': 'Земля',
  'preset:tile:forest-dirt-fill': 'Земля',
  'preset:tile:stone': 'Каменные платформы',
  'preset:tile:ice': 'Ледяные платформы',
  'preset:tile:wood': 'Деревянные мостики',
  'preset:tile:plat-small': 'Каменные платформы',
  'preset:tile:plat-medium': 'Земля и трава',
  'preset:tile:plat-long': 'Деревянные мостики',
  'preset:tile:plat-steps': 'Каменные ступени',
  'preset:tile:plat-floating': 'Парящая платформа',
  'preset:tile:cloud-short': 'Неподвижное облако',
  'preset:tile:cloud-long': 'Неподвижное облако',
  'preset:tile:cloud-puff': 'Неподвижное облако',
  'preset:tile:cloud-moving': 'Движущееся облако',
};

const EXCLUDED_STANDARD_DECOR_REFS = new Set([
  'preset:tile:decor-glow',
  'preset:tile:decor-lantern',
]);

const SIMPLE_HAZARD_REFS = new Set([
  'preset:obs:forest-thorns',
  'preset:obs:forest-roots',
  'preset:obs:desert-cactus',
  'preset:obs:ice-spike',
  'preset:obs:underwater-coral',
  'preset:tile:forest-thorns',
]);

function inferDefaultHazardConfig(ref: string): HazardBehaviorConfig | undefined {
  if (ref.includes('forest-bomb') || ref.includes('space-mine')) {
    return {
      type: 'bomb',
      fuseSeconds: 1.8,
      blastRadiusCells: 2,
      respawnSeconds: 5,
    };
  }
  if (ref.includes('space-meteor')) {
    return {
      type: 'falling_meteor',
      fallSpeedPxSec: 340,
      respawnSeconds: 3.5,
    };
  }
  if (ref.includes('desert-rock')) {
    return {
      type: 'rolling_boulder',
      rollSpeedPxSec: 110,
      rollSpanCells: 5,
    };
  }
  if (ref.includes('forest-roots')) {
    return { type: 'roots' };
  }
  return undefined;
}

const UNIVERSAL_BONUS_REFS = new Set([
  'preset:col:desert-coin',
  'preset:col:silver-coin',
  'preset:col:bonus-heart',
]);

export function resolvePaletteItemTitle(
  ref: string,
  assets: AssetRecord[] = [],
): string {
  if (!ref) return 'Элемент';
  if (ref.startsWith('blob:')) {
    const id = ref.slice(5);
    return assets.find((a) => a.assetId === id)?.label || 'Свой элемент';
  }
  if (ref.startsWith('preset:tile:set:')) {
    const setId = resolvePlatformSetIdFromRef(ref);
    const setMeta = setId ? PLATFORM_SETS.find((s) => s.id === setId) : undefined;
    if (setMeta) return setMeta.title;
  }
  const canonicalEnemyRef = resolveCanonicalEnemyRef(ref);
  const enemy = BUILTIN_ENEMY_CATALOG.find((e) => e.ref === canonicalEnemyRef);
  if (enemy) return enemy.title;
  if (TILE_DISPLAY_TITLES[ref]) return TILE_DISPLAY_TITLES[ref];
  const tile = TILE_PRESETS.find((t) => t.ref === ref);
  if (tile) return tile.title;
  const obj = OBJECT_PRESETS.find((o) => o.ref === ref);
  if (obj) return obj.title;
  const ground = GROUND_PRESETS.find((g) => g.ref === ref);
  if (ground) return ground.title;
  const portal = PORTAL_PRESETS.find((p) => p.ref === ref);
  if (portal) return portal.title;
  return 'Элемент';
}

export function buildLevelEditorCatalog(params: {
  themeId: ThemeId;
  showAllWorlds: boolean;
  assets: AssetRecord[];
  customWorldName?: string;
  objectSettings?: Record<string, import('../types/project').ObjectItemSettings>;
  simplifiedLesson2?: boolean;
  prioritizeUserMaterials?: boolean;
}): Record<LevelEditorLibraryTab, LevelEditorCatalogItem[]> {
  const {
    themeId,
    showAllWorlds,
    assets,
    customWorldName,
    objectSettings,
    simplifiedLesson2 = false,
    prioritizeUserMaterials = false,
  } = params;
  const isCastleWorld = /замок|castle|подзем/i.test(customWorldName || '');

  const blocks: LevelEditorCatalogItem[] = [];
  const decor: LevelEditorCatalogItem[] = [];
  const bonuses: LevelEditorCatalogItem[] = [];
  const hazards: LevelEditorCatalogItem[] = [];
  const enemies: LevelEditorCatalogItem[] = [];

  const seenBlocks = new Set<string>();
  const seenDecor = new Set<string>();
  const seenBonuses = new Set<string>();
  const seenHazards = new Set<string>();
  const seenEnemies = new Set<string>();

  const matchesWorld = (itemTheme?: ThemeId, isUniversal = false) =>
    showAllWorlds || isUniversal || !itemTheme || itemTheme === themeId;

  // 1. Cohesive SVG Autotile Platform Sets (world-matched by default)
  const effectiveThemeForSets: ThemeId = isCastleWorld ? 'forest' : themeId;
  const platformSets = getPlatformSetsForWorld(effectiveThemeForSets, showAllWorlds);
  for (const pSet of platformSets) {
    if (seenBlocks.has(pSet.ref)) continue;
    seenBlocks.add(pSet.ref);
    blocks.push({
      ref: pSet.ref,
      category: 'surface',
      kind: 'solid',
      title: pSet.title,
      roleLabel: pSet.id === 'cloud' ? 'Статичная платформа' : 'Авто-платформа',
      description: pSet.description,
      isPlatformSet: true,
      themeIds: pSet.themes,
    });
  }

  // Exactly 2 cloud platform variants: Static cloud + Moving cloud (auto-tiling forms size)
  if (!seenBlocks.has('preset:tile:set:cloud')) {
    const cloudSet = PLATFORM_SETS.find((s) => s.id === 'cloud');
    if (cloudSet) {
      seenBlocks.add(cloudSet.ref);
      blocks.push({
        ref: cloudSet.ref,
        category: 'surface',
        kind: 'solid',
        title: 'Неподвижное облако',
        roleLabel: 'Статичная платформа',
        description: cloudSet.description,
        isPlatformSet: true,
        themeIds: cloudSet.themes,
      });
    }
  }
  if (!seenBlocks.has('preset:tile:cloud-moving')) {
    seenBlocks.add('preset:tile:cloud-moving');
    blocks.push({
      ref: 'preset:tile:cloud-moving',
      category: 'platform',
      kind: 'solid',
      title: 'Движущееся облако',
      roleLabel: 'Двигается до 3 кл.',
      description: 'Соседние клетки соединяются в одно цельное облако и двигаются вместе',
      isPlatformSet: true,
      defaultPlatformConfig: {
        type: 'moving',
        direction: 'vertical',
        distanceCells: 3,
        speedPxSec: 75,
      },
      themeIds: ['clouds', 'forest', 'ice'],
    });
  }

  // Non-blocking decorative elements belong exclusively in dedicated "Декор" tab
  for (const tile of TILE_PRESETS) {
    if (tile.category === 'decor') {
      if (EXCLUDED_STANDARD_DECOR_REFS.has(tile.ref)) continue;
      if (!matchesWorld(tile.themeId, !tile.themeId)) continue;
      if (seenDecor.has(tile.ref)) continue;
      seenDecor.add(tile.ref);
      decor.push({
        ref: tile.ref,
        category: 'decor',
        kind: 'decor',
        title: tile.title,
        roleLabel:
          tile.ref.includes('decor-crystals') ? 'Воздушный декор' : 'Наземный декор',
        themeIds: tile.themeId ? [tile.themeId] : undefined,
      });
    } else if (
      tile.kind === 'collectible' ||
      tile.kind === 'spring' ||
      tile.kind === 'checkpoint'
    ) {
      const objMeta = OBJECT_PRESETS.find((o) => o.ref === tile.ref);
      const itemTheme = tile.themeId ?? objMeta?.themeId;
      const isUniversalBonus = UNIVERSAL_BONUS_REFS.has(tile.ref) || !itemTheme;
      if (!matchesWorld(itemTheme, isUniversalBonus)) continue;
      if (seenBonuses.has(tile.ref)) continue;
      seenBonuses.add(tile.ref);
      bonuses.push({
        ref: tile.ref,
        category: 'object',
        kind: tile.kind,
        title: tile.kind === 'checkpoint' ? 'Чекпоинт' : tile.title,
        roleLabel:
          tile.kind === 'spring'
            ? 'Пружина-батут'
            : tile.kind === 'checkpoint'
              ? 'Точка сохранения'
              : tile.effect === 'life'
                ? '+1 жизнь'
                : tile.effect === 'bonus'
                  ? 'Редкий бонус'
                  : 'Монета / очки',
        themeIds: itemTheme ? [itemTheme] : undefined,
      });
    } else if (tile.kind === 'hazard') {
      const objMeta = OBJECT_PRESETS.find((o) => o.ref === tile.ref);
      const itemTheme = tile.themeId ?? objMeta?.themeId;
      if (!matchesWorld(itemTheme)) continue;
      if (seenHazards.has(tile.ref)) continue;
      seenHazards.add(tile.ref);
      const tier = SIMPLE_HAZARD_REFS.has(tile.ref) ? 'simple' : 'advanced';
      hazards.push({
        ref: tile.ref,
        category: 'object',
        kind: 'hazard',
        title: tile.title,
        roleLabel: tier === 'simple' ? 'Простая преграда' : 'Особая преграда',
        obstacleTier: tier,
        defaultHazardConfig: inferDefaultHazardConfig(tile.ref),
        themeIds: itemTheme ? [itemTheme] : undefined,
      });
    }
  }

  for (const obj of OBJECT_PRESETS) {
    const isUniversalBonus = obj.kind === 'collectible' && UNIVERSAL_BONUS_REFS.has(obj.ref);
    if (!matchesWorld(obj.themeId, isUniversalBonus)) continue;
    if (obj.kind === 'collectible') {
      if (seenBonuses.has(obj.ref)) continue;
      seenBonuses.add(obj.ref);
      bonuses.push({
        ref: obj.ref,
        category: 'object',
        kind: 'collectible',
        title: obj.title,
        roleLabel:
          obj.effect === 'life'
            ? '+1 жизнь'
            : obj.effect === 'energy'
              ? 'Ускорение 6с'
              : obj.effect === 'unlock_door'
                ? 'Ключ портала'
                : obj.effect === 'bonus'
                  ? 'Редкий бонус'
                  : 'Монета / очки',
        themeIds: [obj.themeId],
      });
    } else if (obj.kind === 'obstacle') {
      if (seenHazards.has(obj.ref)) continue;
      seenHazards.add(obj.ref);
      const tier = SIMPLE_HAZARD_REFS.has(obj.ref) ? 'simple' : 'advanced';
      hazards.push({
        ref: obj.ref,
        category: 'object',
        kind: 'hazard',
        title: obj.title,
        roleLabel:
          obj.effect === 'lose_points'
            ? 'Минус очки'
            : tier === 'simple'
              ? 'Простая преграда'
              : obj.subtype === 'bomb'
                ? 'Таймер взрыва'
                : 'Особая преграда',
        obstacleTier: tier,
        defaultHazardConfig: inferDefaultHazardConfig(obj.ref),
        themeIds: [obj.themeId],
      });
    }
  }

  if (simplifiedLesson2) {
    hazards.sort((a, b) => {
      const aRank = a.obstacleTier === 'simple' ? 0 : 1;
      const bRank = b.obstacleTier === 'simple' ? 0 : 1;
      return aRank - bRank;
    });
  }

  // Unified built-in PNG enemies & bosses (deduplicated strictly by ref)
  for (const enemyDef of BUILTIN_ENEMY_CATALOG) {
    const isBoss = enemyDef.tier === 'boss';
    const matchesEnemyWorld =
      showAllWorlds || isBoss || enemyDef.themes.includes(effectiveThemeForSets);
    if (!matchesEnemyWorld) continue;
    if (seenEnemies.has(enemyDef.ref)) continue;
    seenEnemies.add(enemyDef.ref);
    const resolved = resolveConfiguredEnemyProfile(enemyDef.ref, objectSettings);
    const atkLabel = ENEMY_ATTACK_TYPE_LABELS[resolved.attackType];
    const behLabel = ENEMY_BEHAVIOR_LABELS[resolved.behavior];
    const moveType = getEnemyMovementType(enemyDef.ref, resolved);
    const moveBadge = ENEMY_MOVEMENT_BADGES[moveType];
    enemies.push({
      ref: enemyDef.ref,
      category: 'object',
      kind: 'enemy',
      title: resolved.name || enemyDef.title,
      roleLabel: `${moveBadge} · ${atkLabel} · ${behLabel}`,
      description: resolved.description || enemyDef.description,
      enemyTier: resolved.tier || enemyDef.tier,
      enemyMovementType: moveType,
      enemyCanFly: enemyDef.canFly,
      enemyStats: resolved,
      themeIds: enemyDef.themes,
    });
  }

  const seenMaterials = new Set<string>();
  const myMaterials: LevelEditorCatalogItem[] = [];
  for (const asset of assets) {
    if (!isUserLevelMaterialAsset(asset)) continue;
    const ref = `blob:${asset.assetId}`;
    if (seenMaterials.has(ref)) continue;
    seenMaterials.add(ref);
    const role = asset.materialRole;
    const kind: NonNullable<TilemapCell['kind']> =
      role === 'collectible' || asset.purpose === 'collectible'
        ? 'collectible'
        : role === 'enemy' || asset.purpose === 'enemy'
          ? 'enemy'
          : role === 'hazard' || asset.purpose === 'obstacle' || asset.purpose === 'hazard'
            ? 'hazard'
            : role === 'decor'
              ? 'decor'
              : 'solid';
    const category: TileCategory =
      kind === 'solid' ? 'platform' : kind === 'decor' ? 'decor' : 'object';
    const customEnemyProfile: EnemyProfileConfig | undefined =
      kind === 'enemy'
        ? resolveConfiguredEnemyProfile(ref, objectSettings, {
            name: asset.enemyProfile?.name || asset.label || 'Мой враг',
            description: asset.enemyProfile?.description || 'Собственный ИИ-враг',
            tier: asset.enemyProfile?.tier || 'normal',
            movementType: asset.enemyProfile?.movementType,
            hp: asset.enemyProfile?.hp ?? 1,
            maxHp: asset.enemyProfile?.hp ?? 1,
            speed: asset.enemyProfile?.speed ?? 90,
            damage: asset.enemyProfile?.damage ?? 1,
            detectRadius: asset.enemyProfile?.detectRadius ?? 220,
            attackRange:
              asset.enemyProfile?.attackRange ??
              (asset.enemyProfile?.behavior === 'ranged' ? 240 : 52),
            attackType:
              asset.enemyProfile?.attackType ??
              (asset.enemyProfile?.behavior === 'ranged' ? 'ranged' : 'melee'),
            behavior: asset.enemyProfile?.behavior ?? 'patrol',
            patrolSpan: asset.enemyProfile?.patrolSpan ?? 140,
            attackCooldown: asset.enemyProfile?.attackCooldown ?? 1.5,
            rewardPoints: asset.enemyProfile?.rewardPoints ?? 35,
            customFrames: asset.enemyProfile?.customFrames,
          })
        : undefined;
    const customEnemyCaps =
      kind === 'enemy' && customEnemyProfile
        ? getEnemyCapabilities(ref, customEnemyProfile)
        : undefined;
    const platformSpanCols =
      kind === 'solid'
        ? Math.max(
            1,
            Math.min(
              3,
              Number(asset.spanCols || asset.widthCells) ||
                (asset.platformSize === '3x1' ? 3 : asset.platformSize === '2x1' ? 2 : 1),
            ),
          )
        : 1;
    const platformSizeTag =
      asset.platformSize || (platformSpanCols === 3 ? '3x1' : platformSpanCols === 2 ? '2x1' : '1x1');
    const platformModeLabel =
      platformSpanCols > 1 || asset.platformPlacementMode === 'single'
        ? 'Цельная платформа'
        : 'Модульный блок';

    const roleLabel =
      kind === 'collectible'
        ? 'Мой бонус'
        : kind === 'enemy'
          ? `${ENEMY_MOVEMENT_BADGES[customEnemyCaps?.movementType || 'ground']} · ${ENEMY_TIER_LABELS[customEnemyProfile?.tier || 'normal']}`
          : kind === 'hazard'
            ? 'Моя опасность'
            : kind === 'decor'
              ? 'Моя декорация'
              : `${platformSizeTag.replace('x', '×')} · ${platformModeLabel}`;
    const catalogItem: LevelEditorCatalogItem = {
      ref,
      category,
      kind,
      title: asset.label || asset.fileName.replace(/\.[^.]+$/, '') || 'Мой элемент',
      roleLabel,
      description: asset.enemyProfile?.description,
      ...(kind === 'solid' ? { brushSpanCols: platformSpanCols } : {}),
      enemyTier: customEnemyProfile?.tier,
      enemyMovementType: customEnemyCaps?.movementType,
      enemyCanFly: customEnemyCaps?.canFly,
      enemyStats: customEnemyProfile,
    };
    myMaterials.push(catalogItem);

    if (kind === 'solid' && !seenBlocks.has(ref)) {
      seenBlocks.add(ref);
      blocks.push(catalogItem);
    } else if (kind === 'decor' && !seenDecor.has(ref)) {
      seenDecor.add(ref);
      decor.push(catalogItem);
    } else if (kind === 'collectible' && !seenBonuses.has(ref)) {
      seenBonuses.add(ref);
      bonuses.push(catalogItem);
    } else if (kind === 'hazard' && !seenHazards.has(ref)) {
      seenHazards.add(ref);
      hazards.push(catalogItem);
    } else if (kind === 'enemy' && !seenEnemies.has(ref)) {
      seenEnemies.add(ref);
      enemies.push(catalogItem);
    }
  }

  const withTooltips = (items: LevelEditorCatalogItem[]): LevelEditorCatalogItem[] => {
    const ordered = prioritizeUserMaterials
      ? [
          ...items.filter((item) => item.ref.startsWith('blob:')),
          ...items.filter((item) => !item.ref.startsWith('blob:')),
        ]
      : items;
    return ordered.map((item) => ({
      ...item,
      tooltipText: buildCatalogItemTooltip(item),
    }));
  };

  return {
    blocks: withTooltips(blocks),
    decor: withTooltips(decor),
    bonuses: withTooltips(bonuses),
    hazards: withTooltips(hazards),
    enemies: withTooltips(enemies),
    'my-materials': withTooltips(myMaterials),
  };
}

export function buildCatalogItemTooltip(item: LevelEditorCatalogItem): string {
  if (item.kind === 'solid') {
    const isMovingDefault =
      item.defaultPlatformConfig?.type === 'moving' || item.ref === 'preset:tile:cloud-moving';
    const spanNote =
      item.brushSpanCols && item.brushSpanCols > 1
        ? ` Размер: цельная платформа ${item.brushSpanCols}×1 (ставится целиком и не растягивается).`
        : '';
    const purpose = isMovingDefault
      ? 'Движущаяся платформа: перевозит героя по воздуху в выбранную сторону.'
      : 'Твёрдая платформа: опора и земля, по которой герой бегает и с которой прыгает.';
    return `${item.title}. ${purpose}${spanNote} Коллизия: твёрдая (герой стоит сверху, не проходит сквозь блок). Настройка на карте: выбери клетку инструментом «Выбор» — можно сделать обычной, движущейся, разрушающейся, исчезающей, скользкой, липкой или пружинящей.`;
  }

  if (item.kind === 'decor') {
    return `${item.title}. Украшение уровня для атмосферы на заднем фоне. Коллизия: нет (герой и враги свободно проходят мимо и не застревают). Настройка на карте: можно перенести или удалить отдельно от платформ.`;
  }

  if (item.kind === 'spring') {
    return `${item.title}. Пружина-батут: высоко подбрасывает героя вверх без нажатия прыжка. Коллизия: срабатывает при касании сверху. Настройка на карте: перенос и удаление.`;
  }

  if (item.kind === 'checkpoint') {
    return `${item.title}. Флаг сохранения прогресса: при касании запоминает место, и после потери жизни герой появится здесь, а не в начале. Коллизия: не мешает движению, срабатывает при касании.`;
  }

  if (item.kind === 'collectible') {
    const effectDesc =
      item.roleLabel.includes('+1')
        ? 'восстанавливает +1 сердце (жизнь) героя'
        : item.roleLabel.includes('Редкий')
          ? 'даёт редкие бонусные очки и засчитывается в цели сбора'
          : 'добавляет очки и засчитывается в цель сбора предметов';
    return `${item.title}. Бонусный предмет: ${effectDesc}. Коллизия: не преграждает путь, исчезает при сборе героем.`;
  }

  if (item.kind === 'hazard') {
    const hType = item.defaultHazardConfig?.type || 'static';
    const behaviorText =
      hType === 'bomb'
        ? 'мигает при приближении героя и взрывается по таймеру'
        : hType === 'falling_meteor'
          ? 'предупреждает о падении сверху и срывается вниз'
          : hType === 'rolling_boulder'
            ? 'катится по площадке туда-обратно между препятствиями'
            : 'наносит урон герою при касании';
    return `${item.title}. Опасность: ${behaviorText}. Коллизия: при касании отнимает жизнь или очки. Настройка на карте: нажми «Выбор» и кликни по объекту, чтобы изменить имя, поведение, урон и скорость.`;
  }

  if (item.kind === 'enemy') {
    const st = item.enemyStats;
    const behExplain = st?.behavior
      ? ENEMY_BEHAVIOR_EXPLANATIONS[st.behavior]
      : 'Патрулирует участок и атакует героя при встрече.';
    const statsSummary = st
      ? `${st.hp} HP, урон ${st.damage}, атака: ${ENEMY_ATTACK_TYPE_LABELS[st.attackType]}`
      : 'противник уровня';
    const placementHint = item.enemyCanFly
      ? 'Размещение: воздушный враг — можно ставить прямо в воздух или над платформой.'
      : item.enemyMovementType === 'boss'
        ? 'Размещение: босс — ставится на просторную твёрдую платформу или арену.'
        : 'Размещение: наземный враг — ставится на клетку над твёрдой платформой.';
    return `${item.title} (${statsSummary}). ${behExplain} ${placementHint} Коллизия: герой получает урон сбоку, но может победить врага прыжком сверху или атакой.`;
  }

  return `${item.title}. ${item.description || item.roleLabel}.`;
}
