import {
  BACKGROUND_PRESETS,
  THEME_PACKS,
} from '../assets/starterLibrary';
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
  sourceProjectId?: string;
  sourceAssetId?: string;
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
    ...(params.sourceProjectId ? { sourceProjectId: params.sourceProjectId } : {}),
    ...(params.sourceAssetId ? { sourceAssetId: params.sourceAssetId } : {}),
  };
  await saveProfileLibraryAssetRecord(asset, params.blob);
  if (params.sourceProjectId && params.sourceAssetId) {
    markProjectAssetSynced(params.ownerProfileId, params.sourceProjectId, params.sourceAssetId);
  }
  return asset;
}

const MEMORY_SYNCED_PROJECT_ASSETS = new Map<string, Set<string>>();

function getSyncedLedgerStorageKey(ownerProfileId: string): string {
  return `renderia_lib_synced_assets_${ownerProfileId}`;
}

function makeSyncedAssetKey(projectId: string, assetId: string): string {
  return `${projectId}::${assetId}`;
}

function readSyncedProjectAssetKeys(ownerProfileId: string): Set<string> {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(getSyncedLedgerStorageKey(ownerProfileId));
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return new Set(parsed.filter((item): item is string => typeof item === 'string'));
        }
      }
      return new Set();
    }
  } catch {
    // ignore storage read errors
  }
  return new Set(MEMORY_SYNCED_PROJECT_ASSETS.get(ownerProfileId) || []);
}

export function markProjectAssetSynced(
  ownerProfileId: string,
  projectId: string,
  assetId: string,
): void {
  if (!ownerProfileId || ownerProfileId === UNASSIGNED_PROFILE_ID || !projectId || !assetId) {
    return;
  }
  const key = makeSyncedAssetKey(projectId, assetId);
  const current = readSyncedProjectAssetKeys(ownerProfileId);
  if (current.has(key)) return;
  current.add(key);
  try {
    if (typeof localStorage !== 'undefined') {
      // Keep bounded to last 800 entries per profile to avoid quota bloat
      const arr = Array.from(current).slice(-800);
      localStorage.setItem(getSyncedLedgerStorageKey(ownerProfileId), JSON.stringify(arr));
      return;
    }
  } catch {
    // ignore storage write errors
  }
  MEMORY_SYNCED_PROJECT_ASSETS.set(ownerProfileId, current);
}

interface ProjectLibraryCandidate {
  assetId: string;
  category: LibraryCategoryId;
  title: string;
  tags: string[];
  purpose: AssetPurpose;
  materialRole?: ProfileLibraryAsset['materialRole'];
  fileName: string;
  width?: number;
  height?: number;
  hasAlpha?: boolean;
  createdAt: string;
  aspectPreset?: '21:9' | '4:1' | '8:1';
  audioSubcategory?: AudioSubcategory;
  audioTargetRole?: string;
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
}

const POSE_SLOT_TITLE_MAP: Record<string, string> = {
  idle: 'Поза покоя (Idle)',
  runA: 'Анимация бега · Кадр A',
  runB: 'Анимация бега · Кадр B',
  jump: 'Поза прыжка (Jump)',
  fall: 'Поза падения (Fall)',
  attack: 'Поза атаки (Attack)',
  hit: 'Поза урона (Hit)',
  death: 'Поза поражения (Death)',
};

function extractBlobAssetId(ref?: string | null): string | null {
  if (!ref || typeof ref !== 'string') return null;
  if (!ref.startsWith('blob:')) return null;
  const id = ref.slice('blob:'.length).trim();
  return id || null;
}

function isInternalOrSkippedProjectAsset(rec: AssetRecord): boolean {
  if (!rec.assetId) return true;
  if (rec.internalWorkshopOnly || rec.isBackupKit) return true;
  if (rec.assetId.startsWith('proj_lib_') || rec.assetId.startsWith('orig-')) return true;
  if (rec.purpose === 'video' || rec.purpose === 'poster' || rec.purpose === 'preview') return true;
  // Raw workshop masks & backups use purpose 'other' without materialRole or userLevelMaterial
  if (rec.purpose === 'other' && !rec.userLevelMaterial && !rec.materialRole) return true;
  return false;
}

function resolveCandidateCategoryFromRecord(
  rec: AssetRecord,
  project: Project,
): LibraryCategoryId | null {
  if (rec.purpose === 'background') return 'backgrounds';
  if (rec.purpose === 'collectible' || rec.materialRole === 'collectible') return 'bonuses';
  if (rec.purpose === 'enemy' || rec.materialRole === 'enemy') return 'enemies';
  if (rec.purpose === 'audio' || rec.materialRole === 'audio') return 'audio';
  if (rec.purpose === 'character') {
    const blobRef = `blob:${rec.assetId}`;
    const char = project.runnerGame?.character;
    const isAttackAsset =
      rec.poseSlot === 'attack' ||
      rec.assetId.startsWith('l3-attack-') ||
      rec.assetId.startsWith('l3-proj-') ||
      char?.poses?.attack === blobRef ||
      char?.attackFrames?.includes(blobRef) ||
      char?.gameplay?.projectileSpriteRef === blobRef;
    return isAttackAsset ? 'attacks' : 'characters';
  }
  if (rec.purpose === 'other') {
    if (rec.materialRole === 'decor' || rec.decorPlacement) return 'decorations';
    if (rec.materialRole === 'block' || rec.userLevelMaterial) return 'platforms';
  }
  return null;
}

export function extractProjectLibraryCandidates(project: Project): ProjectLibraryCandidate[] {
  const byAssetId = new Map<string, ProjectLibraryCandidate>();
  const worldTitle = project.gameBrief?.world?.trim();
  const heroTitle =
    project.runnerGame?.character?.name?.trim() || project.gameBrief?.hero?.trim();
  const l3 = project.missions?.['mission-03']?.lesson3;
  const audioMeta = project.runnerGame?.audio?.customAudioMeta || {};

  const upsertCandidate = (cand: ProjectLibraryCandidate) => {
    if (
      !cand.assetId ||
      cand.assetId.startsWith('proj_lib_') ||
      cand.assetId.startsWith('orig-')
    ) {
      return;
    }
    const existing = byAssetId.get(cand.assetId);
    if (!existing) {
      byAssetId.set(cand.assetId, cand);
      return;
    }
    byAssetId.set(cand.assetId, {
      ...existing,
      ...cand,
      tags: Array.from(new Set([...existing.tags, ...cand.tags])),
    });
  };

  for (const rec of project.assets || []) {
    if (isInternalOrSkippedProjectAsset(rec)) continue;
    const category = resolveCandidateCategoryFromRecord(rec, project);
    if (!category) continue;

    const blobRef = `blob:${rec.assetId}`;
    const isPanorama =
      category === 'backgrounds' &&
      (l3?.customPanoramaRef === blobRef ||
        (Boolean(rec.width && rec.height) && (rec.width || 0) / Math.max(1, rec.height || 1) >= 2.0));
    const aspectPreset: '21:9' | '4:1' | '8:1' | undefined =
      l3?.customPanoramaRef === blobRef
        ? l3.customPanoramaAspect || '4:1'
        : isPanorama
          ? (rec.width || 0) / Math.max(1, rec.height || 1) >= 5.5
            ? '8:1'
            : (rec.width || 0) / Math.max(1, rec.height || 1) >= 3.0
              ? '4:1'
              : '21:9'
          : undefined;

    let title = rec.label?.trim() || rec.fileName?.replace(/\.[^.]+$/, '') || 'Мой ассет';
    if (category === 'backgrounds' && title === 'Фон игрового мира' && worldTitle) {
      title = `Фон игры: ${worldTitle}`;
    }

    const materialRole: ProfileLibraryAsset['materialRole'] =
      category === 'backgrounds'
        ? 'background'
        : category === 'characters'
          ? 'character'
          : category === 'attacks'
            ? rec.assetId.startsWith('l3-proj-') ||
              project.runnerGame?.character?.gameplay?.projectileSpriteRef === blobRef
              ? 'projectile'
              : 'attack'
            : category === 'bonuses'
              ? 'collectible'
              : category === 'enemies'
                ? 'enemy'
                : category === 'decorations'
                  ? 'decor'
                  : category === 'audio'
                    ? 'audio'
                    : 'block';

    let audioSubcategory: AudioSubcategory | undefined;
    let audioTargetRole: string | undefined;
    if (category === 'audio') {
      const isIntroVoice =
        rec.assetId.startsWith('intro-voice-') ||
        project.runnerGame?.introStory?.audioAssetId === blobRef ||
        l3?.storyAudioAssetId === blobRef;
      if (isIntroVoice) {
        audioSubcategory = 'voice';
        audioTargetRole = 'Озвучка вступления';
      } else if (
        rec.assetId.includes('music') ||
        project.runnerGame?.audio?.menuMusicId === blobRef ||
        project.runnerGame?.audio?.gameplayMusicId === blobRef
      ) {
        audioSubcategory = 'music';
        audioTargetRole = audioMeta[blobRef]?.targetRole || 'Музыка';
      } else {
        audioSubcategory = 'sfx';
        audioTargetRole = audioMeta[blobRef]?.targetRole || 'Звуковой эффект';
      }
    }

    const tags: string[] = [];
    if (category === 'backgrounds') {
      tags.push('фон', 'игра');
      if (rec.assetId.startsWith('asset-bg-')) tags.push('урок 1');
      if (worldTitle) tags.push(worldTitle);
    } else if (category === 'characters') {
      tags.push('герой', 'персонаж', 'анимация');
      if (heroTitle) tags.push(heroTitle);
      if (rec.poseSlot) tags.push(rec.poseSlot);
    } else if (category === 'attacks') {
      tags.push('атака');
    } else if (category === 'platforms') {
      tags.push('платформа');
    } else if (category === 'bonuses') {
      tags.push('бонус');
    } else if (category === 'decorations') {
      tags.push('декор');
    } else if (category === 'enemies') {
      tags.push('враг');
    } else if (category === 'audio') {
      tags.push('аудио');
    }

    upsertCandidate({
      assetId: rec.assetId,
      category,
      title,
      tags,
      purpose: rec.purpose,
      materialRole,
      fileName: rec.fileName || `${rec.assetId}.png`,
      width: rec.width,
      height: rec.height,
      hasAlpha: rec.hasAlpha,
      createdAt: rec.createdAt || project.updatedAt || new Date().toISOString(),
      aspectPreset,
      audioSubcategory,
      audioTargetRole,
      platformSize: rec.platformSize,
      spanCols: rec.spanCols,
      widthCells: rec.widthCells,
      heightCells: rec.heightCells,
      platformShape: rec.platformShape,
      platformMaterial: rec.platformMaterial,
      platformPlacementMode: rec.platformPlacementMode,
      decorPlacement: rec.decorPlacement,
      visualScale: rec.visualScale,
      visualOffsetX: rec.visualOffsetX,
      visualOffsetY: rec.visualOffsetY,
      surfaceOffsetPx: rec.surfaceOffsetPx,
      originalAssetId: rec.originalAssetId,
    });
  }

  // Fallback scan of runnerGame direct blob references in case any were added without an AssetRecord
  const fallbackCreatedAt = project.updatedAt || project.createdAt || new Date().toISOString();
  const startBgId = extractBlobAssetId(project.runnerGame?.startScreen?.backgroundRef);
  if (startBgId && !byAssetId.has(startBgId)) {
    upsertCandidate({
      assetId: startBgId,
      category: 'backgrounds',
      title: worldTitle ? `Фон игры: ${worldTitle}` : 'Фон игрового мира (Урок 1)',
      tags: ['фон', 'урок 1', 'игра', ...(worldTitle ? [worldTitle] : [])],
      purpose: 'background',
      materialRole: 'background',
      fileName: `${startBgId}.png`,
      createdAt: fallbackCreatedAt,
    });
  }

  (project.runnerGame?.levels || []).forEach((lvl, idx) => {
    const bgId = extractBlobAssetId(lvl.backgroundRef);
    if (bgId && !byAssetId.has(bgId)) {
      upsertCandidate({
        assetId: bgId,
        category: 'backgrounds',
        title: lvl.name ? `Фон: ${lvl.name}` : `Фон уровня ${idx + 1}`,
        tags: ['фон', 'уровень', ...(worldTitle ? [worldTitle] : [])],
        purpose: 'background',
        materialRole: 'background',
        fileName: `${bgId}.png`,
        createdAt: fallbackCreatedAt,
      });
    }
  });

  const char = project.runnerGame?.character;
  if (char) {
    const l1HeroId = extractBlobAssetId(char.lesson1HeroRef);
    if (l1HeroId && !byAssetId.has(l1HeroId)) {
      upsertCandidate({
        assetId: l1HeroId,
        category: 'characters',
        title: heroTitle ? `Герой: ${heroTitle}` : 'Герой игры (Урок 1)',
        tags: ['герой', 'персонаж', 'урок 1', ...(heroTitle ? [heroTitle] : [])],
        purpose: 'character',
        materialRole: 'character',
        fileName: `${l1HeroId}.png`,
        hasAlpha: true,
        createdAt: fallbackCreatedAt,
      });
    }

    const poseEntries = Object.entries(char.poses || {});
    for (const [slotKey, ref] of poseEntries) {
      const id = extractBlobAssetId(ref);
      if (!id || byAssetId.has(id)) continue;
      const isAttack = slotKey === 'attack';
      upsertCandidate({
        assetId: id,
        category: isAttack ? 'attacks' : 'characters',
        title: POSE_SLOT_TITLE_MAP[slotKey] || `Поза героя (${slotKey})`,
        tags: isAttack
          ? ['атака', ...(heroTitle ? [heroTitle] : [])]
          : ['герой', 'поза', 'анимация', slotKey, ...(heroTitle ? [heroTitle] : [])],
        purpose: 'character',
        materialRole: isAttack ? 'attack' : 'character',
        fileName: `${id}.png`,
        hasAlpha: true,
        createdAt: fallbackCreatedAt,
      });
    }

    const frameGroups: Array<{
      list?: string[];
      label: string;
      category: LibraryCategoryId;
      tag: string;
    }> = [
      { list: char.idleFrames, label: 'Покой (Idle)', category: 'characters', tag: 'idle' },
      { list: char.runFrames, label: 'Анимация бега', category: 'characters', tag: 'run' },
      { list: char.jumpFrames, label: 'Прыжок (Jump)', category: 'characters', tag: 'jump' },
      { list: char.fallFrames, label: 'Падение (Fall)', category: 'characters', tag: 'fall' },
      { list: char.hitFrames, label: 'Урон (Hit)', category: 'characters', tag: 'hit' },
      { list: char.deathFrames, label: 'Поражение (Death)', category: 'characters', tag: 'death' },
      { list: char.attackFrames, label: 'Атака героя', category: 'attacks', tag: 'attack' },
    ];
    for (const grp of frameGroups) {
      (grp.list || []).forEach((ref, idx) => {
        const id = extractBlobAssetId(ref);
        if (!id || byAssetId.has(id)) return;
        upsertCandidate({
          assetId: id,
          category: grp.category,
          title: `${grp.label} · Кадр ${idx + 1}`,
          tags:
            grp.category === 'attacks'
              ? ['атака', grp.tag]
              : ['герой', 'анимация', grp.tag, ...(heroTitle ? [heroTitle] : [])],
          purpose: 'character',
          materialRole: grp.category === 'attacks' ? 'attack' : 'character',
          fileName: `${id}.png`,
          hasAlpha: true,
          createdAt: fallbackCreatedAt,
        });
      });
    }

    const projId = extractBlobAssetId(char.gameplay?.projectileSpriteRef);
    if (projId && !byAssetId.has(projId)) {
      upsertCandidate({
        assetId: projId,
        category: 'attacks',
        title: 'Снаряд героя',
        tags: ['снаряд', 'атака'],
        purpose: 'character',
        materialRole: 'projectile',
        fileName: `${projId}.png`,
        hasAlpha: true,
        createdAt: fallbackCreatedAt,
      });
    }
  }

  return Array.from(byAssetId.values());
}

export async function syncSingleProjectAssetToLibrary(params: {
  project: Project;
  assetId: string;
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
  aspectPreset?: '21:9' | '4:1' | '8:1';
  audioSubcategory?: AudioSubcategory;
  audioDurationSec?: number;
  audioTargetRole?: string;
}): Promise<ProfileLibraryAsset | null> {
  const ownerProfileId = params.project.ownerProfileId;
  if (!ownerProfileId || ownerProfileId === UNASSIGNED_PROFILE_ID) return null;
  if (!params.assetId || params.assetId.startsWith('proj_lib_') || params.assetId.startsWith('orig-')) {
    return null;
  }

  const existing = await listProfileLibraryAssetsByOwner(ownerProfileId);
  const existingMatch = existing.find(
    (item) =>
      (item.sourceProjectId === params.project.projectId &&
        item.sourceAssetId === params.assetId) ||
      (item.category === params.category &&
        item.fileName === params.fileName &&
        item.size === params.blob.size),
  );
  if (existingMatch) {
    markProjectAssetSynced(ownerProfileId, params.project.projectId, params.assetId);
    return existingMatch;
  }

  return saveCustomAssetToLibrary({
    ownerProfileId,
    category: params.category,
    title: params.title,
    tags: params.tags,
    purpose: params.purpose,
    materialRole: params.materialRole,
    blob: params.blob,
    fileName: params.fileName,
    width: params.width,
    height: params.height,
    hasAlpha: params.hasAlpha,
    source: params.source || 'user-upload',
    aspectPreset: params.aspectPreset,
    audioSubcategory: params.audioSubcategory,
    audioDurationSec: params.audioDurationSec,
    audioTargetRole: params.audioTargetRole,
    sourceProjectId: params.project.projectId,
    sourceAssetId: params.assetId,
  });
}

export async function syncProjectAssetsToProfileLibrary(
  project: Project,
): Promise<{ syncedCount: number }> {
  const ownerProfileId = project.ownerProfileId;
  if (!ownerProfileId || ownerProfileId === UNASSIGNED_PROFILE_ID) {
    return { syncedCount: 0 };
  }

  const candidates = extractProjectLibraryCandidates(project);
  if (candidates.length === 0) return { syncedCount: 0 };

  const syncedKeys = readSyncedProjectAssetKeys(ownerProfileId);
  const existingAssets = await listProfileLibraryAssetsByOwner(ownerProfileId);
  let syncedCount = 0;

  for (const cand of candidates) {
    const key = makeSyncedAssetKey(project.projectId, cand.assetId);
    if (syncedKeys.has(key)) continue;

    const alreadyInLibrary = existingAssets.some(
      (item) =>
        (item.sourceProjectId === project.projectId && item.sourceAssetId === cand.assetId) ||
        (item.category === cand.category &&
          item.fileName === cand.fileName &&
          (cand.width === undefined || item.width === cand.width) &&
          (cand.height === undefined || item.height === cand.height)),
    );
    if (alreadyInLibrary) {
      markProjectAssetSynced(ownerProfileId, project.projectId, cand.assetId);
      continue;
    }

    const blobRec = await getAssetBlob(project.projectId, cand.assetId);
    if (!blobRec?.blob) continue;

    const saved = await saveCustomAssetToLibrary({
      ownerProfileId,
      category: cand.category,
      title: cand.title,
      tags: cand.tags,
      purpose: cand.purpose,
      materialRole: cand.materialRole,
      blob: blobRec.blob,
      fileName: blobRec.fileName || cand.fileName,
      width: cand.width,
      height: cand.height,
      hasAlpha: cand.hasAlpha,
      source: 'user-upload',
      aspectPreset: cand.aspectPreset,
      audioSubcategory: cand.audioSubcategory,
      audioTargetRole: cand.audioTargetRole,
      platformSize: cand.platformSize,
      spanCols: cand.spanCols,
      widthCells: cand.widthCells,
      heightCells: cand.heightCells,
      platformShape: cand.platformShape,
      platformMaterial: cand.platformMaterial,
      platformPlacementMode: cand.platformPlacementMode,
      decorPlacement: cand.decorPlacement,
      visualScale: cand.visualScale,
      visualOffsetX: cand.visualOffsetX,
      visualOffsetY: cand.visualOffsetY,
      surfaceOffsetPx: cand.surfaceOffsetPx,
      originalAssetId: cand.originalAssetId,
      sourceProjectId: project.projectId,
      sourceAssetId: cand.assetId,
    });
    existingAssets.push(saved);
    syncedCount += 1;
  }

  return { syncedCount };
}

export async function listProjectFallbackLibraryEntries(
  project: Project,
): Promise<UnifiedLibraryEntry[]> {
  const candidates = extractProjectLibraryCandidates(project);
  const results: UnifiedLibraryEntry[] = [];
  for (const cand of candidates) {
    const blobRec = await getAssetBlob(project.projectId, cand.assetId);
    if (!blobRec?.blob) continue;
    const ownerId = project.ownerProfileId || UNASSIGNED_PROFILE_ID;
    const syntheticAsset: ProfileLibraryAsset = {
      id: `projlive:${cand.assetId}`,
      ownerProfileId: ownerId,
      category: cand.category,
      title: cand.title,
      tags: cand.tags,
      purpose: cand.purpose,
      materialRole: cand.materialRole,
      fileName: blobRec.fileName || cand.fileName,
      mimeType: blobRec.mimeType || blobRec.blob.type || 'image/png',
      size: blobRec.blob.size,
      width: cand.width,
      height: cand.height,
      hasAlpha: cand.hasAlpha,
      source: 'user-upload',
      createdAt: cand.createdAt,
      aspectPreset: cand.aspectPreset,
      audioSubcategory: cand.audioSubcategory,
      audioTargetRole: cand.audioTargetRole,
      sourceProjectId: project.projectId,
      sourceAssetId: cand.assetId,
    };
    const entry = profileAssetToLibraryEntry(syntheticAsset);
    results.push({
      ...entry,
      ref: `blob:${cand.assetId}`,
      statusLabel: cand.category === 'backgrounds' ? 'Фон из игры' : 'Создан в игре',
      canDelete: false,
    });
  }
  return results;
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

  // Fallback entry directly referencing an active project blob (e.g. when no profile is bound)
  if (entry.profileAsset.id.startsWith('projlive:') && entry.profileAsset.sourceAssetId) {
    return {
      ref: `blob:${entry.profileAsset.sourceAssetId}`,
      entry,
    };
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
  fallbackProjectId?: string | null,
): Promise<string | null> {
  if (entry.sourceKind === 'standard') {
    if (entry.category === 'audio') return null;
    const { resolvePresetAssetDataUrlAsync } = await import('../assets/starterLibrary');
    return resolvePresetAssetDataUrlAsync(entry.ref);
  }
  if (entry.profileAsset?.id.startsWith('projlive:') && entry.profileAsset.sourceAssetId) {
    const pid = fallbackProjectId || entry.profileAsset.sourceProjectId;
    if (!pid) return null;
    const blobRec = await getAssetBlob(pid, entry.profileAsset.sourceAssetId);
    if (!blobRec) return null;
    return URL.createObjectURL(blobRec.blob);
  }
  const owner = ownerProfileId || entry.profileAsset?.ownerProfileId;
  if (!owner || !entry.profileAsset) return null;
  const blobRec = await getProfileLibraryBlob(owner, entry.profileAsset.id);
  if (!blobRec) return null;
  return URL.createObjectURL(blobRec.blob);
}
