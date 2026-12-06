import {
  GROUND_PRESETS,
  OBJECT_PRESETS,
  PORTAL_PRESETS,
  THEME_PACKS,
  TILE_PRESETS,
} from '../assets/starterLibrary';
import type {
  AssetRecord,
  ThemeId,
  TileCategory,
  TilemapCell,
} from '../types/project';

export type LevelEditorLibraryTab =
  | 'blocks'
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
    label: 'Блоки',
    emptyHint: 'Для этого мира нет блоков. Включи «Все миры», чтобы увидеть все блоки.',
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
      'Здесь появятся только твои собственные PNG для уровня (блоки, бонусы, преграды, враги). Загрузи картинку кнопкой выше!',
  },
];

export interface LevelEditorCatalogItem {
  ref: string;
  category: TileCategory;
  kind: NonNullable<TilemapCell['kind']>;
  title: string;
  roleLabel: string;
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
  'preset:tile:grass': 'Трава и земля',
  'preset:tile:forest-grass-top': 'Трава и земля',
  'preset:tile:dirt': 'Земля',
  'preset:tile:forest-dirt-fill': 'Земля',
  'preset:tile:stone': 'Каменный блок',
  'preset:tile:ice': 'Ледяной блок',
  'preset:tile:wood': 'Деревянный мост',
  'preset:tile:plat-small': 'Кирпичный блок',
  'preset:tile:plat-medium': 'Средняя платформа',
  'preset:tile:plat-long': 'Длинный мостик',
  'preset:tile:plat-steps': 'Каменные ступени',
  'preset:tile:plat-floating': 'Парящая платформа',
};

const UNIVERSAL_BLOCK_REFS = new Set([
  'preset:tile:stone',
  'preset:tile:wood',
]);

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
}): Record<LevelEditorLibraryTab, LevelEditorCatalogItem[]> {
  const { themeId, showAllWorlds, assets, customWorldName } = params;
  const isCastleWorld = /замок|castle|подзем/i.test(customWorldName || '');

  const blocks: LevelEditorCatalogItem[] = [];
  const bonuses: LevelEditorCatalogItem[] = [];
  const hazards: LevelEditorCatalogItem[] = [];
  const enemies: LevelEditorCatalogItem[] = [];

  const seenBlocks = new Set<string>();
  const seenBonuses = new Set<string>();
  const seenHazards = new Set<string>();
  const seenEnemies = new Set<string>();

  const matchesWorld = (itemTheme?: ThemeId, isUniversal = false) =>
    showAllWorlds || isUniversal || !itemTheme || itemTheme === themeId;

  for (const tile of TILE_PRESETS) {
    if (tile.category === 'surface' || tile.category === 'platform' || tile.category === 'decor') {
      const universalBlock = UNIVERSAL_BLOCK_REFS.has(tile.ref);
      const effectiveTheme = isCastleWorld && tile.ref === 'preset:tile:grass' ? 'forest' : tile.themeId;
      if (!matchesWorld(effectiveTheme, universalBlock)) continue;
      if (seenBlocks.has(tile.ref)) continue;
      seenBlocks.add(tile.ref);
      blocks.push({
        ref: tile.ref,
        category: tile.category,
        kind: tile.kind,
        title: TILE_DISPLAY_TITLES[tile.ref] || tile.title,
        roleLabel:
          tile.category === 'decor'
            ? 'Декор (фон)'
            : tile.category === 'platform'
              ? 'Платформа'
              : 'Поверхность',
        themeIds: tile.themeId ? [tile.themeId] : undefined,
        brushSpanCols: tile.brushSpanCols,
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
        title: tile.title,
        roleLabel:
          tile.kind === 'spring'
            ? 'Пружина-батут'
            : tile.kind === 'checkpoint'
              ? 'Контрольная точка'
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
      hazards.push({
        ref: tile.ref,
        category: 'object',
        kind: 'hazard',
        title: tile.title,
        roleLabel: 'Опасная преграда',
        themeIds: itemTheme ? [itemTheme] : undefined,
      });
    } else if (tile.kind === 'enemy') {
      const objMeta = OBJECT_PRESETS.find((o) => o.ref === tile.ref);
      const itemTheme = tile.themeId ?? objMeta?.themeId;
      if (!matchesWorld(itemTheme)) continue;
      if (seenEnemies.has(tile.ref)) continue;
      seenEnemies.add(tile.ref);
      enemies.push({
        ref: tile.ref,
        category: 'object',
        kind: 'enemy',
        title: tile.title,
        roleLabel:
          tile.behavior === 'fly'
            ? 'Летающий враг'
            : tile.behavior === 'guard'
              ? 'Страж'
              : 'Патрульный враг',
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
            : obj.effect === 'bonus'
              ? 'Редкий бонус'
              : 'Монета / очки',
        themeIds: [obj.themeId],
      });
    } else if (obj.kind === 'obstacle') {
      if (seenHazards.has(obj.ref)) continue;
      seenHazards.add(obj.ref);
      hazards.push({
        ref: obj.ref,
        category: 'object',
        kind: 'hazard',
        title: obj.title,
        roleLabel: obj.effect === 'lose_points' ? 'Минус очки' : 'Опасная преграда',
        themeIds: [obj.themeId],
      });
    } else if (obj.kind === 'enemy') {
      if (seenEnemies.has(obj.ref)) continue;
      seenEnemies.add(obj.ref);
      enemies.push({
        ref: obj.ref,
        category: 'object',
        kind: 'enemy',
        title: obj.title,
        roleLabel:
          obj.behavior === 'fly'
            ? 'Летающий враг'
            : obj.behavior === 'guard'
              ? 'Страж'
              : 'Патрульный враг',
        themeIds: [obj.themeId],
      });
    }
  }

  const seenMaterials = new Set<string>();
  const myMaterials: LevelEditorCatalogItem[] = [];
  for (const asset of assets) {
    if (!isUserLevelMaterialAsset(asset)) continue;
    const ref = `blob:${asset.assetId}`;
    if (seenMaterials.has(ref)) continue;
    seenMaterials.add(ref);
    const kind: NonNullable<TilemapCell['kind']> =
      asset.purpose === 'collectible'
        ? 'collectible'
        : asset.purpose === 'enemy'
          ? 'enemy'
          : asset.purpose === 'obstacle' || asset.purpose === 'hazard'
            ? 'hazard'
            : 'solid';
    const category: TileCategory = kind === 'solid' ? 'platform' : 'object';
    const roleLabel =
      kind === 'collectible'
        ? 'Мой бонус'
        : kind === 'enemy'
          ? 'Мой враг'
          : kind === 'hazard'
            ? 'Моя опасность'
            : 'Мой блок';
    myMaterials.push({
      ref,
      category,
      kind,
      title: asset.label || asset.fileName.replace(/\.[^.]+$/, '') || 'Мой элемент',
      roleLabel,
    });
  }

  return {
    blocks,
    bonuses,
    hazards,
    enemies,
    'my-materials': myMaterials,
  };
}
