import { saveAssetBlob } from '../storage/indexeddb';
import { syncSingleProjectAssetToLibrary } from '../storage/profileAssetLibrary';
import { appendBuildEvent } from '../storage/projectFactory';
import type { AssetRecord, Project, RunnerLevelConfig } from '../types/project';
import { runTechnicalImageCheck } from './imageTechnicalCheck';

export interface UploadLevelBackgroundResult {
  ok: boolean;
  ref?: string;
  label?: string;
  isPanorama?: boolean;
  error?: string;
}

export function inferPanoramaAspectFromDimensions(
  width?: number,
  height?: number,
): '21:9' | '4:1' | '8:1' | undefined {
  if (!width || !height || width <= 0 || height <= 0) return undefined;
  const ratio = width / height;
  if (ratio < 2.0) return undefined;
  if (ratio >= 5.5) return '8:1';
  if (ratio >= 3.0) return '4:1';
  return '21:9';
}

export async function uploadAndAssignLevelBackground(params: {
  project: Project;
  levelIndex: number;
  file: File;
  onUpdateProject?: (updater: (prev: Project) => Project) => void;
  onUpdateLevel?: (
    patch: Partial<RunnerLevelConfig>,
    eventLabel?: string,
    eventDetail?: string,
  ) => void;
}): Promise<UploadLevelBackgroundResult> {
  const { project, levelIndex, file, onUpdateProject, onUpdateLevel } = params;

  const isImage =
    file.type.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(file.name);
  if (!isImage) {
    return {
      ok: false,
      error: 'Пожалуйста, выбери картинку в формате PNG, JPG или WEBP.',
    };
  }
  if (file.size <= 0) {
    return {
      ok: false,
      error: 'Файл пустой — попробуй выбрать другую картинку.',
    };
  }

  const check = await runTechnicalImageCheck(file, 'background');
  if (!check.passed && check.width === 0) {
    return {
      ok: false,
      error: check.warnings[0] || 'Не удалось прочитать изображение.',
    };
  }

  const assetId = `bg-${Date.now()}`;
  await saveAssetBlob(project.projectId, assetId, file, file.name);

  const ref = `blob:${assetId}`;
  const label = file.name.replace(/\.[^.]+$/, '').trim() || `Фон уровня ${levelIndex + 1}`;
  const aspectPreset = inferPanoramaAspectFromDimensions(check.width, check.height);
  const isPanorama = Boolean(aspectPreset);

  void syncSingleProjectAssetToLibrary({
    project,
    assetId,
    category: 'backgrounds',
    title: label,
    tags: isPanorama ? ['backgrounds', 'panorama'] : ['backgrounds'],
    purpose: 'background',
    materialRole: 'background',
    blob: file,
    fileName: file.name,
    width: check.width,
    height: check.height,
    hasAlpha: check.hasAlpha,
    source: 'user-upload',
    ...(aspectPreset ? { aspectPreset } : {}),
  }).catch(() => {});

  const assetRecord: AssetRecord = {
    assetId,
    fileName: file.name,
    mimeType: file.type || 'image/png',
    size: file.size,
    width: check.width,
    height: check.height,
    hasAlpha: check.hasAlpha,
    alphaRatio: check.alphaRatio,
    purpose: 'background',
    label,
    createdAt: new Date().toISOString(),
  };

  const levelPatch: Partial<RunnerLevelConfig> = {
    backgroundRef: ref,
    backgroundScrollMode: isPanorama ? 'panorama' : 'auto',
    ...(aspectPreset ? { panoramicAspectPreset: aspectPreset } : {}),
  };

  if (onUpdateProject) {
    onUpdateProject((prev) => ({
      ...prev,
      assets: [assetRecord, ...prev.assets.filter((a) => a.assetId !== assetRecord.assetId)],
      runnerGame: {
        ...prev.runnerGame,
        levels: prev.runnerGame.levels.map((lvl, idx) =>
          idx === levelIndex ? { ...lvl, ...levelPatch } : lvl,
        ),
      },
      buildEvents: appendBuildEvent(
        prev.buildEvents,
        `Фон уровня ${levelIndex + 1} обновлён`,
        `Загружена фоновая картинка «${label}».`,
      ),
    }));
  } else if (onUpdateLevel) {
    onUpdateLevel(
      levelPatch,
      `Фон уровня ${levelIndex + 1} обновлён`,
      `Загружена фоновая картинка «${label}».`,
    );
  }

  return {
    ok: true,
    ref,
    label,
    isPanorama,
  };
}

export interface SeamlessBgTileRect {
  x: number;
  w: number;
  mirrored: boolean;
}

/**
 * Computes alternating horizontally mirrored background tiles covering [0, totalW]
 * with a 1px overlap so adjacent edges match pixel-for-pixel with zero hard seams.
 */
export function computeSeamlessEditorBgTiles(
  totalW: number,
  totalH: number,
  natW: number,
  natH: number,
): SeamlessBgTileRect[] {
  const safeW = Math.max(1, Math.round(totalW));
  const safeH = Math.max(1, Math.round(totalH));
  const bgAspect = Math.max(0.1, Math.max(1, natW) / Math.max(1, natH));
  const tileW = Math.max(160, Math.round(bgAspect * safeH));
  const count = Math.ceil(safeW / tileW);
  const tiles: SeamlessBgTileRect[] = [];
  for (let i = 0; i < count; i++) {
    tiles.push({
      x: i * tileW,
      w: tileW + 1,
      mirrored: i % 2 === 1,
    });
  }
  return tiles;
}

