import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import {
  GOOGLE_FLOW_HELP_URL,
  GOOGLE_FLOW_URL,
  PHOTOROOM_REMOVER_URL,
} from '../src/components/common/AssetBackgroundHelp.tsx';
import { MISSION_03_V3 } from '../src/data/missionsV3.ts';
import { STANDALONE_RUNNER_JS } from '../src/engine/runnerRuntimeScript.ts';
import {
  createMemoryStoreSnapshotForTests,
  setMemoryStoreForTests,
} from '../src/storage/indexeddb.ts';
import {
  attachLibraryEntryToProject,
  deleteCustomLibraryAsset,
  listUnifiedLibraryEntries,
  profileAssetToLibraryEntry,
  saveCustomAssetToLibrary,
} from '../src/storage/profileAssetLibrary.ts';
import {
  buildDefaultPlatformerTilemap,
  createNewProject,
  normalizeLoadedProject,
} from '../src/storage/projectFactory.ts';
import { analyzeCharacterRasterPixels, isJpegImageFile } from '../src/utils/imageTechnicalCheck.ts';
import {
  PLATFORM_MATERIAL_OPTIONS,
  PLATFORM_SHAPE_OPTIONS,
  PLATFORM_SIZE_OPTIONS,
  buildLesson3PlatformPrompt,
  getPlatformSizeSpec,
  getRecommendedPlatformMaterials,
} from '../src/utils/lesson3Prompts.ts';
import {
  buildCatalogItemTooltip,
  buildLevelEditorCatalog,
} from '../src/utils/levelEditorLibrary.ts';
import {
  getPlatformMaterialSvgDataUrl,
  getPlatformShapeSvgDataUrl,
  getPlatformSizeSvgDataUrl,
} from '../src/utils/platformVisuals.ts';
import {
  buildSpanPlatformCells,
  eraseTilemapCellByLayer,
  getSpanGroupCells,
  placeGameplayCellsOnTilemap,
} from '../src/utils/tilemapLayers.ts';

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(process.cwd(), relPath), 'utf8');
}

function makeRgbaBuffer(
  sw: number,
  sh: number,
  fillRect?: { x0: number; y0: number; x1: number; y1: number; alpha: number },
  bgAlpha = 0,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(sw * sh * 4);
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      const idx = (y * sw + x) * 4;
      const inRect =
        fillRect &&
        x >= fillRect.x0 &&
        x < fillRect.x1 &&
        y >= fillRect.y0 &&
        y < fillRect.y1;
      out[idx] = inRect ? 180 : 255;
      out[idx + 1] = inRect ? 110 : 255;
      out[idx + 2] = inRect ? 60 : 255;
      out[idx + 3] = inRect ? fillRect.alpha : bgAlpha;
    }
  }
  return out;
}

test('TZ Parts 1-4: Mission 3 Step 3 copy, size/shape/material specs, world recommendations, and unique SVG illustrations', () => {
  const step3 = MISSION_03_V3.steps.find((s) => s.id === 'm3-s2-platform');
  assert.ok(step3);
  assert.equal(step3.title, 'Создай свою платформу');
  assert.ok(step3.goalSummary.includes('игровую дорогу'));
  assert.ok(step3.whyNeeded.includes('мосты'));
  assert.ok(step3.whyNeeded.includes('острова'));

  // Sizes: 1x1 modular, 2x1 recommended cohesive, 3x1 cohesive
  assert.deepEqual(
    PLATFORM_SIZE_OPTIONS.map((o) => o.id),
    ['1x1', '2x1', '3x1'],
  );
  assert.equal(getPlatformSizeSpec('1x1').placementMode, 'modular');
  assert.equal(getPlatformSizeSpec('2x1').placementMode, 'single');
  assert.equal(getPlatformSizeSpec('2x1').recommended, true);
  assert.equal(getPlatformSizeSpec('3x1').placementMode, 'single');
  assert.equal(getPlatformSizeSpec('3x1').widthCells, 3);

  // Shapes: 6 options including custom
  assert.deepEqual(
    PLATFORM_SHAPE_OPTIONS.map((s) => s.id),
    ['block', 'island', 'bridge', 'floating-slab', 'stepped', 'custom'],
  );

  // Materials: 7 illustrated options
  assert.deepEqual(
    PLATFORM_MATERIAL_OPTIONS.map((m) => m.id),
    ['wood', 'stone', 'ice', 'cloud', 'crystal', 'metal', 'magic'],
  );

  // World-aware soft recommendations without locking other choices
  assert.equal(getRecommendedPlatformMaterials('Облачное королевство').materialIds[0], 'cloud');
  assert.equal(getRecommendedPlatformMaterials('Подводный океан').materialIds[0], 'crystal');
  assert.equal(getRecommendedPlatformMaterials('Кибер город').materialIds[0], 'metal');
  assert.equal(getRecommendedPlatformMaterials('Снежный лес', 'ice').materialIds[0], 'ice');

  // Distinct multi-detail SVG illustrations
  const matSvgs = new Set(PLATFORM_MATERIAL_OPTIONS.map((m) => getPlatformMaterialSvgDataUrl(m.id)));
  assert.equal(matSvgs.size, 7);
  for (const url of matSvgs) {
    assert.ok(url.startsWith('data:image/svg+xml'));
  }
  const shapeSvgs = new Set(PLATFORM_SHAPE_OPTIONS.map((s) => getPlatformShapeSvgDataUrl(s.id)));
  assert.equal(shapeSvgs.size, 6);
  const sizeSvgs = new Set(PLATFORM_SIZE_OPTIONS.map((sz) => getPlatformSizeSvgDataUrl(sz.id)));
  assert.equal(sizeSvgs.size, 3);
});

test('TZ Part 5: Upgraded prompt builder enforces 2D side-view, flat walkable top, organic clouds, modular vs cohesive, and #FFFFFF bg', () => {
  const cloudBridgePrompt = buildLesson3PlatformPrompt({
    sizeId: '2x1',
    shapeId: 'bridge',
    styleId: 'cloud',
    customIdea: 'золотые фонарики по бокам',
    brief: {
      world: 'Небесная долина',
      visualStyle: 'Яркая мультяшная 2D-графика',
      moodPalette: 'лазурный и золотой',
    },
    themeId: 'forest',
  });

  assert.ok(cloudBridgePrompt.includes('2D side-view'));
  assert.ok(cloudBridgePrompt.includes('никакой 3D-перспективы'));
  assert.ok(cloudBridgePrompt.includes('ровной') || cloudBridgePrompt.includes('горизонтальной'));
  assert.ok(cloudBridgePrompt.includes('#FFFFFF'));
  assert.ok(cloudBridgePrompt.includes('Без текста'));
  assert.ok(cloudBridgePrompt.includes('без персонажа'));
  assert.ok(cloudBridgePrompt.includes('пушистое облако'));
  assert.ok(cloudBridgePrompt.includes('без жёсткого прямоугольника'));
  assert.ok(cloudBridgePrompt.includes('ОДНУ цельную неделимую платформу'));
  assert.ok(cloudBridgePrompt.includes('золотые фонарики по бокам'));

  const modularStonePrompt = buildLesson3PlatformPrompt({
    sizeId: '1x1',
    shapeId: 'block',
    styleId: 'stone',
    customIdea: '',
    brief: { world: 'Горный замок' },
  });
  assert.ok(modularStonePrompt.includes('бесшовные левый и правый края'));
  assert.ok(modularStonePrompt.includes('1×1'));

  const customShapePrompt = buildLesson3PlatformPrompt({
    sizeId: '3x1',
    shapeId: 'custom',
    customShapeNote: 'длинный корабельный трап с канатами',
    styleId: 'wood',
    customIdea: '',
    brief: { world: 'Пиратская бухта' },
  });
  assert.ok(customShapePrompt.includes('длинный корабельный трап с канатами'));
  assert.ok(customShapePrompt.includes('3:1'));
});

test('TZ Part 9B: JPG files are explicitly rejected while wide 2x1 and 3x1 transparent PNG platforms pass technical check', () => {
  assert.equal(isJpegImageFile({ name: 'bridge.jpg', type: 'image/jpeg' }), true);
  assert.equal(isJpegImageFile({ name: 'BRIDGE.JPEG', type: '' }), true);
  assert.equal(isJpegImageFile({ name: 'bridge.png', type: 'image/png' }), false);

  // Reject JPG for platform
  const opaqueRgb = makeRgbaBuffer(120, 60, { x0: 10, y0: 5, x1: 110, y1: 55, alpha: 255 }, 255);
  const jpgRes = analyzeCharacterRasterPixels(opaqueRgb, 120, 60, 512, 256, {
    fileName: 'platform.jpg',
    mimeType: 'image/jpeg',
    mode: 'platform',
    expectedPlatformSize: '2x1',
  });
  assert.equal(jpgRes.passed, false);
  assert.equal(jpgRes.hasAlpha, false);
  assert.match(jpgRes.warnings.join(' '), /JPG/i);

  // Accept 2x1 and 3x1 wide transparent PNGs without failing square-aspect check
  const wideRgba = makeRgbaBuffer(180, 60, { x0: 8, y0: 4, x1: 172, y1: 54, alpha: 255 }, 0);
  const res3x1 = analyzeCharacterRasterPixels(wideRgba, 180, 60, 768, 256, {
    fileName: 'long-bridge.png',
    mimeType: 'image/png',
    mode: 'platform',
    expectedPlatformSize: '3x1',
  });
  assert.equal(res3x1.passed, true);
  assert.equal(res3x1.hasAlpha, true);
  assert.equal(res3x1.aspectOk, true);
  assert.equal(res3x1.qualityWarning, undefined);

  // Square PNG uploaded as 2x1 emits friendly proportion hint without blocking
  const squareRgba = makeRgbaBuffer(100, 100, { x0: 10, y0: 10, x1: 90, y1: 90, alpha: 255 }, 0);
  const squareAs2x1 = analyzeCharacterRasterPixels(squareRgba, 100, 100, 256, 256, {
    fileName: 'square-block.png',
    mimeType: 'image/png',
    mode: 'platform',
    expectedPlatformSize: '2x1',
  });
  assert.equal(squareAs2x1.passed, true);
  assert.ok(squareAs2x1.qualityWarning && squareAs2x1.qualityWarning.includes('2×1'));
});

test('TZ Parts 6 & 8: Cohesive 2x1/3x1 tilemap placement, atomic erasure, catalog brushes, and persistence after library deletion', async () => {
  const tm = buildDefaultPlatformerTilemap('forest');
  const spanCells = buildSpanPlatformCells({
    startCol: 6,
    row: 6,
    spanCols: 3,
    template: {
      ref: 'blob:plat-3x1',
      category: 'surface',
      kind: 'solid',
      platformSize: '3x1',
      platformShape: 'bridge',
      platformMaterial: 'wood',
      platformPlacementMode: 'single',
    },
  });

  assert.equal(spanCells.length, 3);
  assert.equal(spanCells[0].isSpanPart, false);
  assert.equal(spanCells[1].isSpanPart, true);
  assert.equal(spanCells[2].isSpanPart, true);
  assert.equal(spanCells[2].anchorCol, 6);
  assert.equal(spanCells[2].spanCols, 3);

  const placedTm = placeGameplayCellsOnTilemap(tm, spanCells, [6, 7, 8], 6);
  const groupFromRightEdge = getSpanGroupCells(placedTm, 8, 6);
  assert.equal(groupFromRightEdge.length, 3);

  // Erasing middle column removes the entire cohesive 3x1 platform atomically
  const erased = eraseTilemapCellByLayer(placedTm, 7, 6);
  assert.equal(erased.erasedLayer, 'foreground');
  assert.equal(erased.tilemap.cells.some((c) => c.ref === 'blob:plat-3x1'), false);

  // Project normalization preserves span metadata even if library item is deleted
  const snapshot = createMemoryStoreSnapshotForTests();
  setMemoryStoreForTests(snapshot);
  try {
    const proj = createNewProject('Алиса', 'Романова');
    const ownerId = proj.ownerProfileId || 'profile-1';
    const saved = await saveCustomAssetToLibrary({
      ownerProfileId: ownerId,
      category: 'platforms',
      title: 'Небесный мост',
      tags: ['2×1', 'Мост', 'Облачная'],
      purpose: 'other',
      materialRole: 'block',
      blob: new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }),
      fileName: 'sky-bridge.png',
      width: 512,
      height: 256,
      hasAlpha: true,
      source: 'lesson3-wizard',
      platformSize: '2x1',
      spanCols: 2,
      widthCells: 2,
      heightCells: 1,
      platformShape: 'bridge',
      platformMaterial: 'cloud',
      platformPlacementMode: 'single',
    });

    const entries = await listUnifiedLibraryEntries(ownerId);
    const libEntry = entries.find((e) => e.id === saved.id) || profileAssetToLibraryEntry(saved);
    assert.equal(libEntry.platformSize, '2x1');
    assert.equal(libEntry.spanCols, 2);
    assert.equal(libEntry.platformPlacementMode, 'single');

    const attached = await attachLibraryEntryToProject({ project: proj, entry: libEntry });
    assert.equal(attached.assetRecord?.platformSize, '2x1');
    assert.equal(attached.assetRecord?.spanCols, 2);
    assert.equal(attached.assetRecord?.platformShape, 'bridge');
    assert.equal(attached.assetRecord?.platformMaterial, 'cloud');
    if (attached.assetRecord) {
      proj.assets.push(attached.assetRecord);
    }

    // Catalog assigns cohesive brushSpanCols = 2 and helpful tooltip
    const catalog = buildLevelEditorCatalog({
      themeId: 'forest',
      showAllWorlds: true,
      assets: proj.assets,
    });
    const surfaceItem =
      catalog['my-materials'].find((s) => s.ref === attached.ref) ||
      catalog.blocks.find((s) => s.ref === attached.ref);
    assert.ok(surfaceItem);
    assert.equal(surfaceItem.brushSpanCols, 2);
    assert.ok(buildCatalogItemTooltip(surfaceItem).includes('2×1'));

    // Place in level, delete from library, reload project -> placed platform survives intact
    const lvlTm =
      proj.runnerGame.levels[0].tilemap || buildDefaultPlatformerTilemap('forest');
    proj.runnerGame.levels[0].tilemap = placeGameplayCellsOnTilemap(
      lvlTm,
      buildSpanPlatformCells({
        startCol: 4,
        row: 7,
        spanCols: 2,
        template: {
          ref: attached.ref,
          category: 'surface',
          kind: 'solid',
          platformSize: '2x1',
          platformPlacementMode: 'single',
        },
      }),
      [4, 5],
      7,
    );

    await deleteCustomLibraryAsset(ownerId, saved.id);
    const reloaded = normalizeLoadedProject(JSON.parse(JSON.stringify(proj)));
    const placedCells = reloaded.runnerGame.levels[0].tilemap!.cells.filter(
      (c) => c.ref === attached.ref,
    );
    assert.equal(placedCells.length, 2);
    assert.equal(placedCells[0].spanCols, 2);
    assert.equal(placedCells[1].isSpanPart, true);
  } finally {
    setMemoryStoreForTests(null);
  }
});

test('TZ Part 6 & 9A: Cohesive runtime rendering/collision contract and unified AssetBackgroundHelp exclusions', () => {
  // Runtime draws cohesive platforms once across spanCols * w and skips isSpanPart duplicate draw
  assert.ok(STANDALONE_RUNNER_JS.includes('stile.isSpanPart'));
  assert.ok(STANDALONE_RUNNER_JS.includes('var spanW = stile.w * (stile.spanCols > 1 ? stile.spanCols : 1)'));
  assert.ok(STANDALONE_RUNNER_JS.includes('lt.anchorCol + sc'));
  assert.ok(STANDALONE_RUNNER_JS.includes('bouncedTile.anchorCol + bsc'));

  // Unified AssetBackgroundHelp content contract
  const helpSrc = readSrc('src/components/common/AssetBackgroundHelp.tsx');
  assert.ok(helpSrc.includes('Перед добавлением в игру удали фон!'));
  assert.ok(helpSrc.includes(GOOGLE_FLOW_URL));
  assert.ok(helpSrc.includes(PHOTOROOM_REMOVER_URL));
  assert.ok(helpSrc.includes(GOOGLE_FLOW_HELP_URL));
  assert.ok(helpSrc.includes('Пошаговая инструкция (7 простых шагов):'));

  // Embedded across ALL overlaid object workflows
  for (const relPath of [
    'src/components/mission-runner/steps/Lesson3CraftAssetStep.tsx',
    'src/components/game-builder/CustomObjectCreatorModal.tsx',
    'src/components/mission-runner/steps/Lesson3AttackStep.tsx',
    'src/components/mission-runner/steps/HeroPoseWorkshopStep.tsx',
    'src/components/game-builder/panels/LevelWorkspacePanel.tsx',
    'src/components/mission-runner/steps/StartScreenPipelineStep.tsx',
  ]) {
    const src = readSrc(relPath);
    assert.ok(src.includes('AssetBackgroundHelp'), `${relPath} must use AssetBackgroundHelp`);
  }

  // Strictly EXCLUDED from full-screen backgrounds (Lesson3PanoramaStep + StartScreen Stage 2 & Stage 4)
  const panoramaSrc = readSrc('src/components/mission-runner/steps/Lesson3PanoramaStep.tsx');
  assert.equal(panoramaSrc.includes('AssetBackgroundHelp'), false);
  assert.equal(panoramaSrc.toLowerCase().includes('photoroom'), false);

  const startSrc = readSrc('src/components/mission-runner/steps/StartScreenPipelineStep.tsx');
  const stage2Start = startSrc.indexOf('stage === 2');
  const stage3Start = startSrc.indexOf('stage === 3');
  const stage4Start = startSrc.indexOf('stage === 4');
  const stage5Start = startSrc.indexOf('stage === 5');
  assert.ok(stage2Start > 0 && stage3Start > stage2Start && stage4Start > stage3Start && stage5Start > stage4Start);

  const stage2Slice = startSrc.slice(stage2Start, stage3Start);
  const stage3Slice = startSrc.slice(stage3Start, stage4Start);
  const stage4Slice = startSrc.slice(stage4Start, stage5Start);

  assert.equal(stage2Slice.includes('AssetBackgroundHelp'), false);
  assert.equal(stage2Slice.toLowerCase().includes('photoroom'), false);
  assert.equal(stage3Slice.includes('AssetBackgroundHelp'), true);
  assert.equal(stage4Slice.includes('AssetBackgroundHelp'), false);
  assert.equal(stage4Slice.toLowerCase().includes('photoroom'), false);

  // Auto-save Library confirmation & 3-mode Preview in Lesson3CraftAssetStep
  const craftSrc = readSrc('src/components/mission-runner/steps/Lesson3CraftAssetStep.tsx');
  assert.equal(craftSrc.includes('Добавить платформу в мою библиотеку'), false);
  assert.ok(craftSrc.includes('добавлена в твою библиотеку и готова к сборке уровня!'));
  assert.ok(craftSrc.includes('PlatformPreviewPanel'));
  const transformEditorSrc = readSrc('src/components/common/UnifiedAssetTransformEditor.tsx');
  assert.ok(transformEditorSrc.includes('Как подогнать платформу под ноги героя:'));
  assert.ok(transformEditorSrc.includes('Подтянуть под ноги'));
  const previewSrc = readSrc('src/components/game-builder/PlatformPreviewPanel.tsx');
  assert.ok(previewSrc.includes('Посмотреть в игре'));
  assert.ok(previewSrc.includes('Фон и края'));
  assert.ok(previewSrc.includes('Сетка и стыковка'));
});
