import {
  BACKGROUND_PRESETS,
  CHARACTER_PRESETS,
  OBJECT_PRESETS,
  THEME_PACKS,
  TILE_PRESETS,
} from '../assets/starterLibrary';
import {
  ATMOSPHERE_PRESETS,
  MUSIC_PRESETS,
  SFX_LIBRARY_CATALOG,
} from '../audio/audioEngine';
import type {
  AssetPurpose,
  AssetRecord,
  AudioSubcategory,
  DecorPlacementMode,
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
  {
    id: 'audio',
    title: 'Звуки и музыка',
    shortTitle: 'Звуки и музыка',
    description: 'Музыкальные темы, звуковые эффекты, атмосфера и озвучка для игры',
    acceptedRoles: ['audio'],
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
  decorPlacement?: DecorPlacementMode;
  visualScale?: number;
  visualOffsetX?: number;
  visualOffsetY?: number;
  surfaceOffsetPx?: number;
  originalAssetId?: string;
  attackType?: 'melee' | 'ranged';
  aspectPreset?: '21:9' | '4:1' | '8:1';
  audioSubcategory?: AudioSubcategory;
  audioDurationSec?: number;
  audioTargetRole?: string;
  audioFormatLabel?: string;
  mimeType?: string;
  size?: number;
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

  for (const track of MUSIC_PRESETS) {
    entries.push({
      id: `std:audio:music:${track.id}`,
      category: 'audio',
      title: track.title,
      tags: ['музыка', 'тема', track.mood.toLowerCase()],
      sourceKind: 'standard',
      ref: `preset:audio:music:${track.id}`,
      purpose: 'audio',
      materialRole: 'audio',
      createdAt: '2026-01-01T00:00:00.000Z',
      statusLabel: 'Стандартная музыка',
      canDelete: false,
      audioSubcategory: 'music',
      audioTargetRole: `Музыка · ${track.mood}`,
      audioFormatLabel: 'Встроенная',
    });
  }

  for (const atmo of ATMOSPHERE_PRESETS) {
    if (atmo.id === 'none') continue;
    entries.push({
      id: `std:audio:atmo:${atmo.id}`,
      category: 'audio',
      title: `Атмосфера: ${atmo.title}`,
      tags: ['атмосфера', 'фон', atmo.title.toLowerCase()],
      sourceKind: 'standard',
      ref: `preset:audio:atmo:${atmo.id}`,
      purpose: 'audio',
      materialRole: 'audio',
      createdAt: '2026-01-01T00:00:00.000Z',
      statusLabel: 'Стандартная атмосфера',
      canDelete: false,
      audioSubcategory: 'atmosphere',
      audioTargetRole: atmo.description,
      audioFormatLabel: 'Встроенная',
    });
  }

  for (const item of SFX_LIBRARY_CATALOG) {
    if (item.category === 'atmosphere') continue;
    entries.push({
      id: `std:audio:sfx:${item.id}`,
      category: 'audio',
      title: item.title,
      tags: ['эффект', 'звук', item.category, item.purpose.toLowerCase()],
      sourceKind: 'standard',
      ref: `preset:audio:sfx:${item.event}:${item.presetId}`,
      purpose: 'audio',
      materialRole: 'audio',
      createdAt: '2026-01-01T00:00:00.000Z',
      statusLabel: 'Звуковой эффект',
      canDelete: false,
      audioSubcategory: 'sfx',
      audioTargetRole: item.purpose,
      audioFormatLabel: item.title.includes('.mp3') ? 'MP3' : 'Встроенный',
    });
  }

  return entries;
}

function inferAudioFormatLabel(fileName?: string, mimeType?: string): string {
  const lower = (fileName || '').toLowerCase();
  if (lower.endsWith('.wav') || mimeType === 'audio/wav' || mimeType === 'audio/x-wav') {
    return 'WAV';
  }
  if (lower.endsWith('.mp3') || mimeType === 'audio/mpeg' || mimeType === 'audio/mp3') {
    return 'MP3';
  }
  return 'Аудио';
}

export function profileAssetToLibraryEntry(asset: ProfileLibraryAsset): UnifiedLibraryEntry {
  const isPanorama = asset.category === 'backgrounds' && Boolean(asset.aspectPreset);
  const statusLabel = isPanorama
    ? `Панорама ${asset.aspectPreset}`
    : asset.category === 'audio'
      ? asset.audioSubcategory === 'music'
        ? 'Своя музыка'
        : asset.audioSubcategory === 'atmosphere'
          ? 'Своя атмосфера'
          : asset.audioSubcategory === 'voice'
            ? 'Голос / озвучка'
            : 'Свой звуковой эффект'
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
    decorPlacement: asset.decorPlacement,
    visualScale: asset.visualScale,
    visualOffsetX: asset.visualOffsetX,
    visualOffsetY: asset.visualOffsetY,
    surfaceOffsetPx: asset.surfaceOffsetPx,
    originalAssetId: asset.originalAssetId,
    attackType: asset.attackType,
    aspectPreset: asset.aspectPreset,
    audioSubcategory: asset.audioSubcategory,
    audioDurationSec: asset.audioDurationSec,
    audioTargetRole: asset.audioTargetRole,
    audioFormatLabel:
      asset.category === 'audio'
        ? inferAudioFormatLabel(asset.fileName, asset.mimeType)
        : undefined,
    mimeType: asset.mimeType,
    size: asset.size,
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
  decorPlacement?: DecorPlacementMode;
  visualScale?: number;
  visualOffsetX?: number;
  visualOffsetY?: number;
  surfaceOffsetPx?: number;
  originalAssetId?: string;
  attackType?: 'melee' | 'ranged';
  aspectPreset?: '21:9' | '4:1' | '8:1';
  audioSubcategory?: AudioSubcategory;
  audioDurationSec?: number;
  audioTargetRole?: string;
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
    mimeType: params.blob.type || (params.category === 'audio' ? 'audio/mpeg' : 'image/png'),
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
    decorPlacement: params.decorPlacement,
    visualScale: params.visualScale,
    visualOffsetX: params.visualOffsetX,
    visualOffsetY: params.visualOffsetY,
    surfaceOffsetPx: params.surfaceOffsetPx,
    originalAssetId: params.originalAssetId,
    attackType: params.attackType,
    aspectPreset: params.aspectPreset,
    audioSubcategory: params.audioSubcategory,
    audioDurationSec: params.audioDurationSec,
    audioTargetRole: params.audioTargetRole,
  };
  await saveProfileLibraryAssetRecord(asset, params.blob);
  return asset;
}

export async function replaceCustomLibraryAudioBlob(params: {
  ownerProfileId: string;
  asset: ProfileLibraryAsset;
  blob: Blob;
  fileName: string;
  audioDurationSec?: number;
}): Promise<ProfileLibraryAsset> {
  const now = new Date().toISOString();
  const nextAsset: ProfileLibraryAsset = {
    ...params.asset,
    fileName: params.fileName || params.asset.fileName,
    mimeType: params.blob.type || params.asset.mimeType || 'audio/mpeg',
    size: params.blob.size,
    audioDurationSec: params.audioDurationSec ?? params.asset.audioDurationSec,
    lastUsedAt: now,
  };
  await saveProfileLibraryAssetRecord(nextAsset, params.blob);
  return nextAsset;
}

export async function deleteCustomLibraryAsset(
  ownerProfileId: string,
  assetId: string,
): Promise<void> {
  await deleteProfileLibraryAssetRecord(ownerProfileId, assetId);
}

/**
 * Checks whether an audio library entry is currently bound to any active sound slot in the project.
 */
export function isAudioEntryUsedInProject(
  project: Project,
  entry: UnifiedLibraryEntry,
): boolean {
  if (entry.category !== 'audio') return false;
  const audio = project.runnerGame?.audio;
  if (!audio) return false;
  const activeRefs = new Set<string>(
    [
      audio.menuMusicId,
      audio.gameplayMusicId,
      audio.atmosphereId,
      project.runnerGame?.introStory?.audioAssetId,
      project.runnerGame?.character?.gameplay?.meleeSoundPreset,
      project.runnerGame?.character?.gameplay?.projectileSoundPreset,
      ...Object.values(audio.sfxPresets || {}),
    ].filter((v): v is string => Boolean(v)),
  );

  if (entry.sourceKind === 'standard') {
    if (entry.ref.startsWith('preset:audio:music:')) {
      return activeRefs.has(entry.ref.slice('preset:audio:music:'.length));
    }
    if (entry.ref.startsWith('preset:audio:atmo:')) {
      return activeRefs.has(entry.ref.slice('preset:audio:atmo:'.length));
    }
    if (entry.ref.startsWith('preset:audio:sfx:')) {
      const parts = entry.ref.split(':');
      const presetId = parts[parts.length - 1];
      return activeRefs.has(presetId);
    }
    return false;
  }

  const snapRef = `blob:proj_${entry.id}`;
  if (activeRefs.has(snapRef) || activeRefs.has(entry.ref)) return true;

  // Also check customAudioMeta entries that share the exact fileName + size or title snapshot
  const fileName = entry.profileAsset?.fileName;
  if (!fileName) return false;
  for (const [ref, meta] of Object.entries(audio.customAudioMeta || {})) {
    if (activeRefs.has(ref) && meta?.fileName === fileName) {
      return true;
    }
  }
  return false;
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
  const libBlobRec = await getProfileLibraryBlob(ownerId, entry.profileAsset.id);
  const existingBlob = await getAssetBlob(project.projectId, snapAssetId);
  if (!existingBlob && libBlobRec) {
    await saveAssetBlob(
      project.projectId,
      snapAssetId,
      libBlobRec.blob,
      entry.profileAsset.fileName || `${snapAssetId}.${entry.category === 'audio' ? 'mp3' : 'png'}`,
    );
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
            : entry.category === 'audio'
              ? 'audio'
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
    decorPlacement: entry.profileAsset.decorPlacement,
    visualScale: entry.profileAsset.visualScale,
    visualOffsetX: entry.profileAsset.visualOffsetX,
    visualOffsetY: entry.profileAsset.visualOffsetY,
    surfaceOffsetPx: entry.profileAsset.surfaceOffsetPx,
    originalAssetId: entry.profileAsset.originalAssetId,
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
    if (entry.category === 'audio') return null;
    const { resolvePresetAssetDataUrlAsync } = await import('../assets/starterLibrary');
    return resolvePresetAssetDataUrlAsync(entry.ref);
  }
  const owner = ownerProfileId || entry.profileAsset?.ownerProfileId;
  if (!owner || !entry.profileAsset) return null;
  const blobRec = await getProfileLibraryBlob(owner, entry.profileAsset.id);
  if (!blobRec) return null;
  return URL.createObjectURL(blobRec.blob);
}
