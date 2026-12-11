import {
  BACKGROUND_PRESETS,
  CHARACTER_PRESETS,
  OBJECT_PRESETS,
  THEME_PACKS,
  TILE_PRESETS,
} from '../assets/starterLibrary';
import type {
  AssetPurpose,
  AssetRecord,
  LibraryCategoryId,
  PlatformMaterialId,
  PlatformPlacementMode,
  PlatformShapeId,
  PlatformSizeId,
  ProfileLibraryAsset,
  Project,
} from '../types/project';
import { UNASSIGNED_PROFILE_ID } from '../types/project';
import { BUILTIN_ENEMY_CATALOG } from '../utils/enemyCatalog';
import {
  deleteProfileLibraryAssetRecord,
  getAssetBlob,
  getProfileLibraryBlob,
  listProfileLibraryAssetsByOwner,
  saveAssetBlob,
  saveProfileLibraryAssetRecord,
} from './indexeddb';

export interface LibraryCategoryMeta {
  id: LibraryCategoryId;
  title: string;
  shortTitle: string;
  description: string;
  acceptedRoles: string[];
}

export const LIBRARY_CATEGORIES: LibraryCategoryMeta[] = [
  {
    id: 'characters',
    title: 'Персонажи и их анимации',
    shortTitle: 'Персонажи',
    description: 'Главный герой, позы покоя, бега, прыжка и спрайты персонажа',
    acceptedRoles: ['character'],
  },
  {
    id: 'attacks',
    title: 'Атаки и снаряды',
    shortTitle: 'Атаки и снаряды',
    description: 'Позы атаки героя и изображения снарядов / ударов',
    acceptedRoles: ['attack', 'projectile'],
  },
  {
    id: 'platforms',
    title: 'Платформы',
    shortTitle: 'Платформы',
    description: 'Блоки земли, мостики и авторские платформы для уровней',
    acceptedRoles: ['block'],
  },
  {
    id: 'bonuses',
    title: 'Бонусы и предметы',
    shortTitle: 'Бонусы',
    description: 'Монеты, кристаллы, сердца, энергия, ключи и особые награды',
    acceptedRoles: ['collectible'],
  },
  {
    id: 'decorations',
    title: 'Декорации',
    shortTitle: 'Декорации',
    description: 'Украшения фона и окружения без столкновений',
    acceptedRoles: ['decor'],
  },
  {
    id: 'backgrounds',
    title: 'Фоны и панорамы',
    shortTitle: 'Фоны и панорамы',
    description: 'Обычные фоны 16:9 и широкие панорамные миры для уровней',
    acceptedRoles: ['background'],
  },
  {
    id: 'enemies',
    title: 'Враги',
    shortTitle: 'Враги',
    description: 'Противники, патрульные существа и боссы',
    acceptedRoles: ['enemy'],
  },
];

export interface UnifiedLibraryEntry {
  id: string;
  category: LibraryCategoryId;
  title: string;
  tags: string[];
  sourceKind: 'standard' | 'custom';
  ref: string;
  purpose: AssetPurpose;
  materialRole?: ProfileLibraryAsset['materialRole'];
  createdAt: string;
  lastUsedAt?: string;
  statusLabel: string;
  width?: number;
  height?: number;
  hasAlpha?: boolean;
  canDelete: boolean;
  profileAsset?: ProfileLibraryAsset;
  collectibleEffect?: ProfileLibraryAsset['collectibleEffect'];
  collectiblePoints?: number;
  platformStyle?: string;
  platformSize?: PlatformSizeId;
  spanCols?: number;
  widthCells?: number;
  heightCells?: number;
  platformShape?: PlatformShapeId;
  platformMaterial?: PlatformMaterialId;
  platformPlacementMode?: PlatformPlacementMode;
  attackType?: 'melee' | 'ranged';
  aspectPreset?: '21:9' | '4:1' | '8:1';
}

export function getBuiltinStandardLibraryEntries(): UnifiedLibraryEntry[] {
  const entries: UnifiedLibraryEntry[] = [];

  for (const ch of CHARACTER_PRESETS) {
    entries.push({
      id: `std:${ch.id}`,
      category: 'characters',
      title: ch.name,
      tags: ['герой', 'персонаж', 'стандарт', ch.themeId],
      sourceKind: 'standard',
      ref: ch.poses.idle,
      purpose: 'character',
      materialRole: 'character',
      createdAt: '2026-01-01T00:00:00.000Z',
      statusLabel: 'Стандартный набор',
      canDelete: false,
    });
  }

  for (const tp of TILE_PRESETS) {
    const isDecor = tp.category === 'decor';
    const isPlatform = tp.category === 'surface' || tp.category === 'platform';
    if (!isDecor && !isPlatform) continue;
    entries.push({
      id: `std:${tp.ref}`,
      category: isDecor ? 'decorations' : 'platforms',
      title: tp.title,
      tags: [isDecor ? 'декор' : 'платформа', 'тайл', tp.themeId || ''],
      sourceKind: 'standard',
      ref: tp.ref,
      purpose: 'other',
      materialRole: isDecor ? 'decor' : 'block',
      createdAt: '2026-01-01T00:00:00.000Z',
      statusLabel: 'Стандартный набор',
      canDelete: false,
    });
  }

  for (const obj of OBJECT_PRESETS) {
    if (obj.kind === 'collectible') {
      entries.push({
        id: `std:${obj.ref}`,
        category: 'bonuses',
        title: obj.title,
        tags: ['бонус', 'предмет', obj.themeId],
        sourceKind: 'standard',
        ref: obj.ref,
        purpose: 'collectible',
        materialRole: 'collectible',
        createdAt: '2026-01-01T00:00:00.000Z',
        statusLabel: 'Стандартный набор',
        canDelete: false,
        collectibleEffect: 'points',
        collectiblePoints: 5,
      });
    } else if (obj.kind === 'enemy') {
      const catMeta = BUILTIN_ENEMY_CATALOG.find((e) => e.ref === obj.ref);
      entries.push({
        id: `std:${obj.ref}`,
        category: 'enemies',
        title: catMeta?.title || obj.title,
        tags: ['враг', obj.themeId, catMeta?.profile?.behavior || 'patrol'],
        sourceKind: 'standard',
        ref: obj.ref,
        purpose: 'enemy',
        materialRole: 'enemy',
        createdAt: '2026-01-01T00:00:00.000Z',
        statusLabel: 'Стандартный набор',
        canDelete: false,
      });
    }
  }

  for (const bg of BACKGROUND_PRESETS) {
    const worldTitle = THEME_PACKS.find((t) => t.id === bg.themeId)?.title || bg.themeId;
    entries.push({
      id: `std:${bg.ref}`,
      category: 'backgrounds',
      title: `${bg.title} (${worldTitle})`,
      tags: ['фон', 'локация', bg.themeId, worldTitle.toLowerCase()],
      sourceKind: 'standard',
      ref: bg.ref,
      purpose: 'background',
      materialRole: 'background',
      createdAt: '2026-01-01T00:00:00.000Z',
      statusLabel: 'Стандартный набор',
      canDelete: false,
    });
  }

  return entries;
}

export function profileAssetToLibraryEntry(asset: ProfileLibraryAsset): UnifiedLibraryEntry {
  const isPanorama = asset.category === 'backgrounds' && Boolean(asset.aspectPreset);
  const statusLabel = isPanorama
    ? `Панорама ${asset.aspectPreset}`
    : asset.source === 'lesson3-wizard'
      ? 'Создан в Уроке 3'
      : asset.source === 'custom-creator'
        ? 'Создан в редакторе'
        : 'Загружен тобой';

  return {
    id: asset.id,
    category: asset.category,
    title: asset.title,
    tags: asset.tags,
    sourceKind: 'custom',
    ref: `lib:${asset.id}`,
    purpose: asset.purpose,
    materialRole: asset.materialRole,
    createdAt: asset.createdAt,
    lastUsedAt: asset.lastUsedAt,
    statusLabel,
    width: asset.width,
    height: asset.height,
    hasAlpha: asset.hasAlpha,
    canDelete: true,
    profileAsset: asset,
    collectibleEffect: asset.collectibleEffect,
    collectiblePoints: asset.collectiblePoints,
    platformStyle: asset.platformStyle,
    platformSize: asset.platformSize,
    spanCols: asset.spanCols,
    widthCells: asset.widthCells,
    heightCells: asset.heightCells,
    platformShape: asset.platformShape,
    platformMaterial: asset.platformMaterial,
    platformPlacementMode: asset.platformPlacementMode,
    attackType: asset.attackType,
    aspectPreset: asset.aspectPreset,
  };
}

export async function listUnifiedLibraryEntries(
  ownerProfileId?: string | null,
): Promise<UnifiedLibraryEntry[]> {
  const customAssets =
    ownerProfileId && ownerProfileId !== UNASSIGNED_PROFILE_ID
      ? await listProfileLibraryAssetsByOwner(ownerProfileId)
      : [];
  const customEntries = customAssets.map(profileAssetToLibraryEntry);
  const stdEntries = getBuiltinStandardLibraryEntries();
  return [...customEntries, ...stdEntries];
}

export async function saveCustomAssetToLibrary(params: {
  ownerProfileId: string;
  category: LibraryCategoryId;
  title: string;
  tags?: string[];
  purpose: AssetPurpose;
  materialRole?: ProfileLibraryAsset['materialRole'];
  blob: Blob;
  fileName: string;
  width?: number;
  height?: number;
  hasAlpha?: boolean;
  source?: ProfileLibraryAsset['source'];
  collectibleEffect?: ProfileLibraryAsset['collectibleEffect'];
  collectiblePoints?: number;
  platformStyle?: string;
  platformSize?: PlatformSizeId;
  spanCols?: number;
  widthCells?: number;
  heightCells?: number;
  platformShape?: PlatformShapeId;
  platformMaterial?: PlatformMaterialId;
  platformPlacementMode?: PlatformPlacementMode;
  attackType?: 'melee' | 'ranged';
  aspectPreset?: '21:9' | '4:1' | '8:1';
}): Promise<ProfileLibraryAsset> {
  const now = new Date().toISOString();
  const id = `lib_${params.category}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const asset: ProfileLibraryAsset = {
    id,
    ownerProfileId: params.ownerProfileId,
    category: params.category,
    title: params.title.trim() || 'Мой ассет',
    tags: (params.tags || []).map((t) => t.trim()).filter(Boolean),
    purpose: params.purpose,
    materialRole: params.materialRole,
    fileName: params.fileName || `${id}.png`,
    mimeType: params.blob.type || 'image/png',
    size: params.blob.size,
    width: params.width,
    height: params.height,
    hasAlpha: params.hasAlpha,
    source: params.source || 'user-upload',
    createdAt: now,
    lastUsedAt: now,
    collectibleEffect: params.collectibleEffect,
    collectiblePoints: params.collectiblePoints,
    platformStyle: params.platformStyle,
    platformSize: params.platformSize,
    spanCols: params.spanCols,
    widthCells: params.widthCells,
    heightCells: params.heightCells,
    platformShape: params.platformShape,
    platformMaterial: params.platformMaterial,
    platformPlacementMode: params.platformPlacementMode,
    attackType: params.attackType,
    aspectPreset: params.aspectPreset,
  };
  await saveProfileLibraryAssetRecord(asset, params.blob);
  return asset;
}

export async function deleteCustomLibraryAsset(
  ownerProfileId: string,
  assetId: string,
): Promise<void> {
  await deleteProfileLibraryAssetRecord(ownerProfileId, assetId);
}

/**
 * Copies a profile-library asset's blob into the project's local blob store (`STORE_BLOBS`)
 * so that any level using it keeps working even if the child later deletes the item from the Library!
 */
export async function attachLibraryEntryToProject(params: {
  project: Project;
  entry: UnifiedLibraryEntry;
}): Promise<{
  ref: string;
  assetRecord?: AssetRecord;
  entry: UnifiedLibraryEntry;
}> {
  const { project, entry } = params;
  if (entry.sourceKind === 'standard' || !entry.profileAsset) {
    return { ref: entry.ref, entry };
  }

  const ownerId = project.ownerProfileId || entry.profileAsset.ownerProfileId;
  const now = new Date().toISOString();

  // Touch lastUsedAt in the profile library
  const updatedLibMeta: ProfileLibraryAsset = {
    ...entry.profileAsset,
    lastUsedAt: now,
  };
  await saveProfileLibraryAssetRecord(updatedLibMeta);

  // Snapshot blob under a stable project-local assetId so deleting from Library never breaks the project
  const snapAssetId = `proj_${entry.profileAsset.id}`;
  const existingBlob = await getAssetBlob(project.projectId, snapAssetId);
  if (!existingBlob) {
    const libBlobRec = await getProfileLibraryBlob(ownerId, entry.profileAsset.id);
    if (libBlobRec) {
      await saveAssetBlob(
        project.projectId,
        snapAssetId,
        libBlobRec.blob,
        entry.profileAsset.fileName || `${snapAssetId}.png`,
      );
    }
  }

  const mappedRole: AssetRecord['materialRole'] =
    entry.category === 'platforms'
      ? 'block'
      : entry.category === 'bonuses'
        ? 'collectible'
        : entry.category === 'decorations'
          ? 'decor'
          : entry.category === 'enemies'
            ? 'enemy'
            : undefined;

  const assetRecord: AssetRecord = {
    assetId: snapAssetId,
    fileName: entry.profileAsset.fileName,
    mimeType: entry.profileAsset.mimeType,
    size: entry.profileAsset.size,
    width: entry.profileAsset.width,
    height: entry.profileAsset.height,
    hasAlpha: entry.profileAsset.hasAlpha,
    purpose: entry.profileAsset.purpose,
    label: entry.title,
    userLevelMaterial:
      entry.category === 'platforms' ||
      entry.category === 'bonuses' ||
      entry.category === 'decorations' ||
      entry.category === 'enemies',
    materialRole: mappedRole,
    platformSize: entry.profileAsset.platformSize,
    spanCols: entry.profileAsset.spanCols,
    widthCells: entry.profileAsset.widthCells,
    heightCells: entry.profileAsset.heightCells,
    platformShape: entry.profileAsset.platformShape,
    platformMaterial: entry.profileAsset.platformMaterial,
    platformPlacementMode: entry.profileAsset.platformPlacementMode,
    createdAt: now,
  };

  return {
    ref: `blob:${snapAssetId}`,
    assetRecord,
    entry: {
      ...entry,
      lastUsedAt: now,
      profileAsset: updatedLibMeta,
    },
  };
}

export async function resolveLibraryEntryPreviewUrl(
  entry: UnifiedLibraryEntry,
  ownerProfileId?: string | null,
): Promise<string | null> {
  if (entry.sourceKind === 'standard') {
    const { resolvePresetAssetDataUrlAsync } = await import('../assets/starterLibrary');
    return resolvePresetAssetDataUrlAsync(entry.ref);
  }
  const owner = ownerProfileId || entry.profileAsset?.ownerProfileId;
  if (!owner || !entry.profileAsset) return null;
  const blobRec = await getProfileLibraryBlob(owner, entry.profileAsset.id);
  if (!blobRec) return null;
  return URL.createObjectURL(blobRec.blob);
}
