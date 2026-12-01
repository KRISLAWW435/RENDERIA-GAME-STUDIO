import backupCaveBgUrl from '../assets/images/backup_game_cave_bg_1796050068185.jpg';
import backupHeroAndItemsUrl from '../assets/images/backup_game_hero_and_items_1796050069029.jpg';
import gameSplashSceneUrl from '../assets/images/casual_game_splash_scene_1796057915451.jpg';
import rewardsPackUrl from '../assets/images/casual_rewards_pack_1796050067671.jpg';
import compExampleBadUrl from '../assets/images/comp_example_bad_1796094528435.jpg';
import compExampleGoodUrl from '../assets/images/comp_example_good_1796094527891.jpg';
import markArtDirectorUrl from '../assets/images/mark_art_director_1796050066488.jpg';
import markExpressionsExtraUrl from '../assets/images/mark_3d_expressions_extra_1796057912068.png';
import markExpressionsPrimaryUrl from '../assets/images/mark_3d_expressions_primary_1796057912492.png';
import objectsCollectiblesGridUrl from '../assets/images/objects_collectibles_grid_1796094528361.jpg';
import objectsEnemiesGridUrl from '../assets/images/objects_enemies_grid_1796094527848.jpg';
import objectsHazardsGridUrl from '../assets/images/objects_hazards_grid_1796094527869.jpg';
import studioBackgroundUrl from '../assets/images/studio_background_1796050065217.jpg';
import visualStylesShowcaseUrl from '../assets/images/visual_styles_showcase_1796057916114.jpg';
import worldsGalleryAUrl from '../assets/images/worlds_gallery_a_1796057913315.jpg';
import worldsGalleryBUrl from '../assets/images/worlds_gallery_b_1796057914967.jpg';
import type { AssetPurpose, MarkEmotion } from '../types/project';

export const GENERATED_IMAGES = {
  studioBackground: studioBackgroundUrl,
  markPortrait: markArtDirectorUrl,
  markExpressionsPrimary: markExpressionsPrimaryUrl,
  markExpressionsExtra: markExpressionsExtraUrl,
  rewardsSheet: rewardsPackUrl,
  caveBackground: backupCaveBgUrl,
  heroAndItemsSheet: backupHeroAndItemsUrl,
  worldsGalleryA: worldsGalleryAUrl,
  worldsGalleryB: worldsGalleryBUrl,
  visualStylesShowcase: visualStylesShowcaseUrl,
  gameSplashScene: gameSplashSceneUrl,
  compExampleBad: compExampleBadUrl,
  compExampleGood: compExampleGoodUrl,
  objectsCollectiblesGrid: objectsCollectiblesGridUrl,
  objectsHazardsGrid: objectsHazardsGridUrl,
  objectsEnemiesGrid: objectsEnemiesGridUrl,
} as const;

interface SpriteSliceSpec {
  src: string;
  col: number;
  row: number;
  gridCols?: number;
  gridRows?: number;
  removeWhiteBg: boolean;
  fullImage?: boolean;
  squareCrop?: boolean;
  alignBottom?: boolean;
  cropHeightRatio?: number;
  edgePadPx?: number;
  padTopPx?: number;
}

const SPRITE_SPECS: Record<string, SpriteSliceSpec> = {
  // Unified 3D Mark 1:1 transparent RGBA PNG sheets (2x2 grid, native alpha preserved)
  'mark-fullbody': {
    src: GENERATED_IMAGES.markExpressionsPrimary,
    col: 0,
    row: 0,
    removeWhiteBg: false,
    squareCrop: true,
    alignBottom: true,
    edgePadPx: 0,
  },
  'mark-welcome': {
    src: GENERATED_IMAGES.markExpressionsPrimary,
    col: 0,
    row: 0,
    removeWhiteBg: false,
    squareCrop: true,
    alignBottom: true,
    edgePadPx: 0,
  },
  'mark-speaking': {
    src: GENERATED_IMAGES.markExpressionsPrimary,
    col: 1,
    row: 0,
    removeWhiteBg: false,
    squareCrop: true,
    alignBottom: true,
    edgePadPx: 0,
  },
  'mark-explaining': {
    src: GENERATED_IMAGES.markExpressionsPrimary,
    col: 1,
    row: 0,
    removeWhiteBg: false,
    squareCrop: true,
    alignBottom: true,
    edgePadPx: 0,
  },
  'mark-thinking': {
    src: GENERATED_IMAGES.markExpressionsPrimary,
    col: 0,
    row: 1,
    removeWhiteBg: false,
    squareCrop: true,
    alignBottom: true,
    edgePadPx: 0,
    padTopPx: 2,
  },
  'mark-approved': {
    src: GENERATED_IMAGES.markExpressionsPrimary,
    col: 1,
    row: 1,
    removeWhiteBg: false,
    squareCrop: true,
    alignBottom: true,
    edgePadPx: 0,
    padTopPx: 2,
  },
  'mark-interested': {
    src: GENERATED_IMAGES.markExpressionsExtra,
    col: 0,
    row: 0,
    removeWhiteBg: false,
    squareCrop: true,
    alignBottom: true,
    edgePadPx: 0,
  },
  'mark-waiting': {
    src: GENERATED_IMAGES.markExpressionsExtra,
    col: 1,
    row: 0,
    removeWhiteBg: false,
    squareCrop: true,
    alignBottom: true,
    edgePadPx: 0,
  },
  'mark-concerned': {
    src: GENERATED_IMAGES.markExpressionsExtra,
    col: 0,
    row: 1,
    removeWhiteBg: false,
    squareCrop: true,
    alignBottom: true,
    edgePadPx: 0,
    padTopPx: 2,
  },
  'mark-revision': {
    src: GENERATED_IMAGES.markExpressionsExtra,
    col: 0,
    row: 1,
    removeWhiteBg: false,
    squareCrop: true,
    alignBottom: true,
    edgePadPx: 0,
    padTopPx: 2,
  },
  'mark-celebrating': {
    src: GENERATED_IMAGES.markExpressionsExtra,
    col: 1,
    row: 1,
    removeWhiteBg: false,
    squareCrop: true,
    alignBottom: true,
    edgePadPx: 0,
    padTopPx: 2,
  },
  // Rewards
  recoin: {
    src: GENERATED_IMAGES.rewardsSheet,
    col: 0,
    row: 0,
    removeWhiteBg: true,
  },
  'save-chest': {
    src: GENERATED_IMAGES.rewardsSheet,
    col: 1,
    row: 0,
    removeWhiteBg: true,
  },
  'medal-star': {
    src: GENERATED_IMAGES.rewardsSheet,
    col: 0,
    row: 1,
    removeWhiteBg: true,
  },
  'medal-palette': {
    src: GENERATED_IMAGES.rewardsSheet,
    col: 1,
    row: 1,
    removeWhiteBg: true,
  },
  // Backup kit items
  'backup-hero': {
    src: GENERATED_IMAGES.heroAndItemsSheet,
    col: 0,
    row: 0,
    removeWhiteBg: true,
  },
  'backup-robot': {
    src: GENERATED_IMAGES.heroAndItemsSheet,
    col: 1,
    row: 0,
    removeWhiteBg: true,
  },
  'backup-key': {
    src: GENERATED_IMAGES.heroAndItemsSheet,
    col: 0,
    row: 1,
    removeWhiteBg: true,
  },
  'backup-map': {
    src: GENERATED_IMAGES.heroAndItemsSheet,
    col: 1,
    row: 1,
    removeWhiteBg: true,
  },
  // Illustrated 16:9 game worlds (no white keying)
  'world-forest': {
    src: GENERATED_IMAGES.worldsGalleryA,
    col: 0,
    row: 0,
    removeWhiteBg: false,
  },
  'world-space': {
    src: GENERATED_IMAGES.worldsGalleryA,
    col: 1,
    row: 0,
    removeWhiteBg: false,
  },
  'world-desert': {
    src: GENERATED_IMAGES.worldsGalleryA,
    col: 0,
    row: 1,
    removeWhiteBg: false,
  },
  'world-underwater': {
    src: GENERATED_IMAGES.worldsGalleryA,
    col: 1,
    row: 1,
    removeWhiteBg: false,
  },
  'world-cyber': {
    src: GENERATED_IMAGES.worldsGalleryB,
    col: 0,
    row: 0,
    removeWhiteBg: false,
  },
  'world-ice': {
    src: GENERATED_IMAGES.worldsGalleryB,
    col: 1,
    row: 0,
    removeWhiteBg: false,
  },
  'world-clouds': {
    src: GENERATED_IMAGES.worldsGalleryB,
    col: 0,
    row: 1,
    removeWhiteBg: false,
  },
  'world-amusement': {
    src: GENERATED_IMAGES.worldsGalleryB,
    col: 1,
    row: 1,
    removeWhiteBg: false,
  },
  // Visual art styles showcase (16:9 quadrants)
  'style-3d': {
    src: GENERATED_IMAGES.visualStylesShowcase,
    col: 0,
    row: 0,
    removeWhiteBg: false,
  },
  'style-2d': {
    src: GENERATED_IMAGES.visualStylesShowcase,
    col: 1,
    row: 0,
    removeWhiteBg: false,
  },
  'style-pixel': {
    src: GENERATED_IMAGES.visualStylesShowcase,
    col: 0,
    row: 1,
    removeWhiteBg: false,
  },
  'style-fairytale': {
    src: GENERATED_IMAGES.visualStylesShowcase,
    col: 1,
    row: 1,
    removeWhiteBg: false,
  },
  // Raster transparent PNG object sheets (3x3 grids)
  'obj-coin-gold': { src: GENERATED_IMAGES.objectsCollectiblesGrid, col: 0, row: 0, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
  'obj-coin-silver': { src: GENERATED_IMAGES.objectsCollectiblesGrid, col: 1, row: 0, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
  'obj-crystal-green': { src: GENERATED_IMAGES.objectsCollectiblesGrid, col: 2, row: 0, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
  'obj-crystal-red': { src: GENERATED_IMAGES.objectsCollectiblesGrid, col: 0, row: 1, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
  'obj-berry-magic': { src: GENERATED_IMAGES.objectsCollectiblesGrid, col: 1, row: 1, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
  'obj-star-gold': { src: GENERATED_IMAGES.objectsCollectiblesGrid, col: 2, row: 1, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
  'obj-key-gold': { src: GENERATED_IMAGES.objectsCollectiblesGrid, col: 0, row: 2, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
  'obj-chest-treasure': { src: GENERATED_IMAGES.objectsCollectiblesGrid, col: 1, row: 2, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
  'obj-heart-gem': { src: GENERATED_IMAGES.objectsCollectiblesGrid, col: 2, row: 2, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },

  'obj-spikes-wood': { src: GENERATED_IMAGES.objectsHazardsGrid, col: 0, row: 0, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
  'obj-spikes-ice': { src: GENERATED_IMAGES.objectsHazardsGrid, col: 1, row: 0, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
  'obj-bomb-classic': { src: GENERATED_IMAGES.objectsHazardsGrid, col: 2, row: 0, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
  'obj-mine-space': { src: GENERATED_IMAGES.objectsHazardsGrid, col: 0, row: 1, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
  'obj-cactus': { src: GENERATED_IMAGES.objectsHazardsGrid, col: 1, row: 1, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
  'obj-laser-gate': { src: GENERATED_IMAGES.objectsHazardsGrid, col: 2, row: 1, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
  'obj-trap-jaw': { src: GENERATED_IMAGES.objectsHazardsGrid, col: 0, row: 2, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
  'obj-boulder-moss': { src: GENERATED_IMAGES.objectsHazardsGrid, col: 1, row: 2, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
  'obj-storm-cloud': { src: GENERATED_IMAGES.objectsHazardsGrid, col: 2, row: 2, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },

  'obj-enemy-slime': { src: GENERATED_IMAGES.objectsEnemiesGrid, col: 0, row: 0, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
  'obj-enemy-drone': { src: GENERATED_IMAGES.objectsEnemiesGrid, col: 1, row: 0, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
  'obj-enemy-crab': { src: GENERATED_IMAGES.objectsEnemiesGrid, col: 2, row: 0, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
  'obj-enemy-ghost': { src: GENERATED_IMAGES.objectsEnemiesGrid, col: 0, row: 1, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
  'obj-enemy-spark': { src: GENERATED_IMAGES.objectsEnemiesGrid, col: 1, row: 1, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
  'obj-enemy-beetle': { src: GENERATED_IMAGES.objectsEnemiesGrid, col: 2, row: 1, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
  'obj-enemy-bot': { src: GENERATED_IMAGES.objectsEnemiesGrid, col: 0, row: 2, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
  'obj-enemy-bat': { src: GENERATED_IMAGES.objectsEnemiesGrid, col: 1, row: 2, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
  'obj-enemy-golem': { src: GENERATED_IMAGES.objectsEnemiesGrid, col: 2, row: 2, gridCols: 3, gridRows: 3, removeWhiteBg: true, squareCrop: true, edgePadPx: 6 },
};

const cachedDataUrls = new Map<string, Promise<string>>();
const imageLoadCache = new Map<string, Promise<HTMLImageElement>>();

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  const existing = imageLoadCache.get(src);
  if (existing) return existing;

  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Не удалось загрузить изображение ${src}`));
    img.src = src;
  });
  imageLoadCache.set(src, promise);
  return promise;
}

/**
 * Flood-fill near-white background connected to cell edges so interior white details
 * (like Mark's t-shirt, eyes, or crystal highlights) stay intact while outer backdrop becomes transparent.
 */
function keyOuterWhiteBackground(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;

  const isNearWhite = (idx: number) => {
    const p = idx * 4;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    return r > 232 && g > 232 && b > 232 && maxC - minC < 24;
  };

  const pushIfBg = (x: number, y: number) => {
    const idx = y * width + x;
    if (visited[idx]) return;
    if (isNearWhite(idx)) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < width; x++) {
    pushIfBg(x, 0);
    pushIfBg(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    pushIfBg(0, y);
    pushIfBg(width - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % width;
    const y = (idx - x) / width;

    const p = idx * 4;
    data[p + 3] = 0;

    if (x > 0) pushIfBg(x - 1, y);
    if (x < width - 1) pushIfBg(x + 1, y);
    if (y > 0) pushIfBg(x, y - 1);
    if (y < height - 1) pushIfBg(x, y + 1);
  }

  // Soft 1px edge feathering next to transparent pixels
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      const p = idx * 4;
      if (data[p + 3] === 0) continue;
      const hasTransparentNeighbor =
        data[((y - 1) * width + x) * 4 + 3] === 0 ||
        data[((y + 1) * width + x) * 4 + 3] === 0 ||
        data[(y * width + x - 1) * 4 + 3] === 0 ||
        data[(y * width + x + 1) * 4 + 3] === 0;
      if (hasTransparentNeighbor && data[p] > 210 && data[p + 1] > 210 && data[p + 2] > 210) {
        data[p + 3] = 90;
      }
    }
  }

  ctx.putImageData(imageData, 0, 0);
}

async function sliceSpriteCanvas(spec: SpriteSliceSpec): Promise<HTMLCanvasElement> {
  const img = await loadHtmlImage(spec.src);
  const canvas = document.createElement('canvas');

  if (spec.fullImage) {
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D недоступен');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    if (spec.removeWhiteBg) {
      keyOuterWhiteBackground(ctx, canvas.width, canvas.height);
    }
    if (spec.cropHeightRatio && spec.cropHeightRatio > 0 && spec.cropHeightRatio < 1) {
      const cropped = document.createElement('canvas');
      cropped.width = canvas.width;
      cropped.height = Math.max(1, Math.floor(canvas.height * spec.cropHeightRatio));
      const cCtx = cropped.getContext('2d');
      if (!cCtx) throw new Error('Canvas 2D недоступен');
      cCtx.drawImage(
        canvas,
        0,
        0,
        canvas.width,
        cropped.height,
        0,
        0,
        cropped.width,
        cropped.height,
      );
      return cropped;
    }
    return canvas;
  }

  const cols = spec.gridCols ?? 2;
  const rows = spec.gridRows ?? 2;
  const cellW = Math.floor(img.naturalWidth / cols);
  const cellH = Math.floor(img.naturalHeight / rows);
  const pad = spec.edgePadPx ?? (spec.removeWhiteBg ? Math.floor(Math.min(cellW, cellH) * 0.015) : 2);
  const padTop = spec.padTopPx ?? 0;

  const srcW = Math.max(1, cellW - pad * 2);
  const srcH = Math.max(1, cellH - pad * 2 - padTop);
  const srcX = spec.col * cellW + pad;
  const srcY = spec.row * cellH + pad + padTop;

  if (spec.squareCrop) {
    const side = Math.max(srcW, srcH);
    canvas.width = side;
    canvas.height = side;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D недоступен');
    const drawX = Math.floor((side - srcW) / 2);
    const drawY = spec.alignBottom ? side - srcH : Math.floor((side - srcH) / 2);
    ctx.drawImage(img, srcX, srcY, srcW, srcH, drawX, drawY, srcW, srcH);
    if (spec.removeWhiteBg) {
      keyOuterWhiteBackground(ctx, side, side);
    }
    return canvas;
  }

  canvas.width = srcW;
  canvas.height = srcH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D недоступен');

  ctx.drawImage(img, srcX, srcY, srcW, srcH, 0, 0, srcW, srcH);

  if (spec.removeWhiteBg) {
    keyOuterWhiteBackground(ctx, canvas.width, canvas.height);
  }
  return canvas;
}

export function getExtractedSpriteUrl(spriteKey: string): Promise<string> {
  if (spriteKey === 'mark-portrait') {
    return Promise.resolve(GENERATED_IMAGES.markPortrait);
  }
  if (spriteKey === 'backup-cave') {
    return Promise.resolve(GENERATED_IMAGES.caveBackground);
  }
  if (spriteKey === 'game-splash-scene') {
    return Promise.resolve(GENERATED_IMAGES.gameSplashScene);
  }
  if (spriteKey === 'comp-example-bad') {
    return Promise.resolve(GENERATED_IMAGES.compExampleBad);
  }
  if (spriteKey === 'comp-example-good') {
    return Promise.resolve(GENERATED_IMAGES.compExampleGood);
  }

  const existing = cachedDataUrls.get(spriteKey);
  if (existing) return existing;

  const spec = SPRITE_SPECS[spriteKey];
  if (!spec) {
    const error = new Error(`Неизвестный spriteKey "${spriteKey}" — ассет не зарегистрирован.`);
    if (import.meta.env?.DEV) {
      console.error('[spriteAssets]', error.message);
    }
    return Promise.reject(error);
  }

  const promise = sliceSpriteCanvas(spec)
    .then((canvas) => canvas.toDataURL('image/png'))
    .catch((err) => {
      if (import.meta.env?.DEV) {
        console.error(
          `[spriteAssets] Не удалось загрузить или подготовить спрайт "${spriteKey}" (${spec.src}):`,
          err,
        );
      }
      throw err;
    });

  cachedDataUrls.set(spriteKey, promise);
  return promise;
}

export function getMarkSpriteKey(emotion: MarkEmotion): string {
  switch (emotion) {
    case 'portrait':
      return 'mark-portrait';
    case 'welcome':
      return 'mark-welcome';
    case 'speaking':
    case 'explaining':
      return 'mark-explaining';
    case 'thinking':
      return 'mark-thinking';
    case 'interested':
      return 'mark-interested';
    case 'waiting':
      return 'mark-waiting';
    case 'concerned':
      return 'mark-revision';
    case 'approved':
      return 'mark-approved';
    case 'celebrating':
      return 'mark-celebrating';
    default:
      return 'mark-welcome';
  }
}

export interface BackupKitAssetItem {
  id: string;
  spriteKey: string;
  fileName: string;
  label: string;
  purpose: AssetPurpose;
  description: string;
}

export const BACKUP_STUDIO_ASSETS: BackupKitAssetItem[] = [
  {
    id: 'cave-bg',
    spriteKey: 'backup-cave',
    fileName: 'crystal_cave_location.jpg',
    label: 'Кристальная пещера (фон 16:9)',
    purpose: 'background',
    description: 'Готовая локация с древней аркой, факелом и свободным низом под диалог.',
  },
  {
    id: 'explorer-boy',
    spriteKey: 'backup-hero',
    fileName: 'explorer_leo_character.png',
    label: 'Исследователь Лео (персонаж)',
    purpose: 'character',
    description: 'Главный герой-путешественник на прозрачном фоне для Figma.',
  },
  {
    id: 'helper-robot',
    spriteKey: 'backup-robot',
    fileName: 'helper_pixel_robot.png',
    label: 'Робот-помощник Пиксель (персонаж)',
    purpose: 'character',
    description: 'Компаньон героя на прозрачном фоне.',
  },
  {
    id: 'golden-key',
    spriteKey: 'backup-key',
    fileName: 'ancient_golden_key.png',
    label: 'Золотой ключ (предмет)',
    purpose: 'collectible',
    description: 'Собираемый предмет для уровня раннера.',
  },
  {
    id: 'treasure-map',
    spriteKey: 'backup-map',
    fileName: 'rolled_treasure_map.png',
    label: 'Карта сокровищ (предмет)',
    purpose: 'collectible',
    description: 'Бонусный предмет-артефакт для уровня.',
  },
];

export async function createBackupAssetBlob(
  item: BackupKitAssetItem,
): Promise<{ blob: Blob; width: number; height: number; hasAlpha: boolean }> {
  if (item.spriteKey === 'backup-cave') {
    const res = await fetch(GENERATED_IMAGES.caveBackground);
    const blob = await res.blob();
    const img = await loadHtmlImage(GENERATED_IMAGES.caveBackground);
    return {
      blob,
      width: img.naturalWidth,
      height: img.naturalHeight,
      hasAlpha: false,
    };
  }

  const spec = SPRITE_SPECS[item.spriteKey];
  if (!spec) {
    throw new Error('Неизвестный резервный ассет');
  }
  const canvas = await sliceSpriteCanvas(spec);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Не удалось сформировать PNG'))),
      'image/png',
    );
  });
  return {
    blob,
    width: canvas.width,
    height: canvas.height,
    hasAlpha: true,
  };
}
