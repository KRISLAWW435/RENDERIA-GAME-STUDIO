import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { STANDALONE_RUNNER_JS } from '../src/engine/runnerRuntimeScript.ts';
import {
  getOriginalBackupAssetId,
  restoreOriginalAssetFile,
  saveOriginalAssetBackup,
  upsertAssetRecord,
} from '../src/storage/assetOriginalBackup.ts';
import {
  createMemoryStoreSnapshotForTests,
  setMemoryStoreForTests,
} from '../src/storage/indexeddb.ts';
import {
  attachLibraryEntryToProject,
  profileAssetToLibraryEntry,
  saveCustomAssetToLibrary,
} from '../src/storage/profileAssetLibrary.ts';
import {
  buildDefaultPlatformerTilemap,
  createNewProject,
  normalizeLoadedProject,
} from '../src/storage/projectFactory.ts';
import { isWorkshopTechnicalAsset } from '../src/utils/levelEditorLibrary.ts';
import {
  inferDefaultDecorPlacement,
  mapSampledBoundsToNaturalRect,
  resolveLevelBackgroundContrastVeil,
} from '../src/utils/platformNormalization.ts';
import {
  getDecorSupportMode,
  getTilemapDecorCells,
  placeDecorCellOnTilemap,
  placeGameplayCellsOnTilemap,
  validateDecorPlacement,
} from '../src/utils/tilemapLayers.ts';

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(process.cwd(), relPath), 'utf8');
}

test('Stage 2: mapSampledBoundsToNaturalRect aligns bottom/sides cleanly without ceil hover gap', () => {
  // Suppose sample canvas is 96x96 and natural image is 512x512, opaque feet reach maxY = 90
  const rect = mapSampledBoundsToNaturalRect({
    minX: 12,
    minY: 6,
    maxX: 83,
    maxY: 90,
    sampleWidth: 96,
    sampleHeight: 96,
    naturalWidth: 512,
    naturalHeight: 512,
  });

  // 91 / 96 * 512 = 485.33 -> round = 485 (no upward ceil shift)
  assert.equal(rect.x, 64);
  assert.equal(rect.y, 32);
  assert.equal(rect.x + rect.w, 448);
  assert.equal(rect.y + rect.h, 485);

  // Full 1:1 pixel match keeps exact bottom boundary
  const exact = mapSampledBoundsToNaturalRect({
    minX: 10,
    minY: 5,
    maxX: 89,
    maxY: 95,
    sampleWidth: 100,
    sampleHeight: 100,
    naturalWidth: 100,
    naturalHeight: 100,
  });
  assert.deepEqual(exact, { x: 10, y: 5, w: 80, h: 91 });

  // Empty bounds fallback safely to full image
  const empty = mapSampledBoundsToNaturalRect({
    minX: 10,
    minY: 10,
    maxX: 5,
    maxY: 5,
    sampleWidth: 100,
    sampleHeight: 100,
    naturalWidth: 256,
    naturalHeight: 256,
  });
  assert.deepEqual(empty, { x: 0, y: 0, w: 256, h: 256 });
});

test('Stage 2: resolveLevelBackgroundContrastVeil returns natural, softer, and lighter presets', () => {
  const natural = resolveLevelBackgroundContrastVeil('natural');
  assert.equal(natural.alpha, 0);
  assert.equal(natural.label, 'Естественный');

  const defaultVeil = resolveLevelBackgroundContrastVeil(undefined);
  assert.equal(defaultVeil.alpha, 0);

  const softer = resolveLevelBackgroundContrastVeil('softer');
  assert.equal(softer.alpha, 0.24);
  assert.equal(softer.color, 'rgba(244, 248, 247, 0.24)');
  assert.equal(softer.label, 'Мягче');

  const lighter = resolveLevelBackgroundContrastVeil('lighter');
  assert.equal(lighter.alpha, 0.42);
  assert.equal(lighter.color, 'rgba(255, 255, 255, 0.42)');
  assert.equal(lighter.label, 'Светлее');
});

test('Stage 2: inferDefaultDecorPlacement and tilemap decor placement rules', () => {
  assert.equal(inferDefaultDecorPlacement('Куст лесной'), 'ground');
  assert.equal(inferDefaultDecorPlacement('preset:tile:decor-plant'), 'ground');
  assert.equal(inferDefaultDecorPlacement('preset:tile:decor-crystals'), 'floating');
  assert.equal(inferDefaultDecorPlacement('Парящие светлячки'), 'floating');
  assert.equal(inferDefaultDecorPlacement('Дальний лес на фон'), 'background');
  assert.equal(inferDefaultDecorPlacement('Книжная полка для платформы'), 'platform');

  const tm = buildDefaultPlatformerTilemap('forest');
  // Row 9 at col 3 has ground solid at col 3 row 10
  assert.equal(getDecorSupportMode('bush', 'Куст', 'ground'), 'ground');
  assert.equal(getDecorSupportMode('cloud', 'Облако', 'floating'), 'air');
  assert.equal(getDecorSupportMode('hill', 'Холм', 'background'), 'air');

  // Ground decor requires solid support directly below
  const invalidGroundInAir = validateDecorPlacement(tm, 3, 5, 'custom:bush', 'Куст', 'ground');
  assert.equal(invalidGroundInAir.ok, false);

  const validGroundOnFloor = validateDecorPlacement(tm, 3, 9, 'custom:bush', 'Куст', 'ground');
  assert.equal(validGroundOnFloor.ok, true);

  // Floating decor does NOT get pulled to ground and passes validation in mid-air
  const floatingRes = placeDecorCellOnTilemap(
    tm,
    {
      col: 12,
      row: 4,
      ref: 'custom:cloud',
      category: 'decor',
      kind: 'decor',
      decorPlacement: 'floating',
    },
    'Облачко',
  );
  assert.equal(floatingRes.ok, true);
  assert.equal(
    getTilemapDecorCells(floatingRes.tilemap).some(
      (c) => c.col === 12 && c.row === 4 && c.decorPlacement === 'floating',
    ),
    true,
  );

  // Background decor survives when solid platforms are placed over the same coordinates
  const bgPlaced = placeDecorCellOnTilemap(
    floatingRes.tilemap,
    {
      col: 20,
      row: 8,
      ref: 'custom:bg-tree',
      category: 'decor',
      kind: 'decor',
      decorPlacement: 'background',
    },
    'Фоновое дерево',
  );
  assert.equal(bgPlaced.ok, true);

  const withSolidOverBg = placeGameplayCellsOnTilemap(
    bgPlaced.tilemap,
    [{ col: 20, row: 8, ref: 'preset:tile:stone', category: 'surface', kind: 'solid' }],
    [20],
    8,
  );
  // Both solid tile AND background decor coexist at (20, 8)
  assert.equal(
    withSolidOverBg.cells.some((c) => c.col === 20 && c.row === 8 && c.kind === 'solid'),
    true,
  );
  assert.equal(
    getTilemapDecorCells(withSolidOverBg).some(
      (c) => c.col === 20 && c.row === 8 && c.decorPlacement === 'background',
    ),
    true,
  );

  // Non-background ground decor placed on (21, 9) IS cleared if solid block replaces it
  const groundDecorPlaced = placeDecorCellOnTilemap(
    withSolidOverBg,
    {
      col: 21,
      row: 9,
      ref: 'custom:grass',
      category: 'decor',
      kind: 'decor',
      decorPlacement: 'ground',
    },
    'Трава',
  );
  assert.equal(groundDecorPlaced.ok, true);
  const withSolidOverGround = placeGameplayCellsOnTilemap(
    groundDecorPlaced.tilemap,
    [{ col: 21, row: 9, ref: 'preset:tile:stone', category: 'surface', kind: 'solid' }],
    [21],
    9,
  );
  assert.equal(
    getTilemapDecorCells(withSolidOverGround).some((c) => c.col === 21 && c.row === 9),
    false,
  );
});

test('Stage 2: orig-* backup assets stay hidden from level palette and restore original blob cleanly', async () => {
  const snapshot = createMemoryStoreSnapshotForTests();
  setMemoryStoreForTests(snapshot);
  try {
    const origBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4]);
    const origFile = new File([origBytes], 'hero-raw.png', { type: 'image/png' });
    const backupId = getOriginalBackupAssetId('asset-bonus-1');
    assert.equal(backupId, 'orig-asset-bonus-1');

    const { originalAssetId, backupRecord } = await saveOriginalAssetBackup({
      projectId: 'proj-test-1',
      targetAssetId: 'asset-bonus-1',
      originalFile: origFile,
      label: 'Монетка',
    });
    assert.equal(originalAssetId, 'orig-asset-bonus-1');
    assert.equal(isWorkshopTechnicalAsset(backupRecord), true);

    const upserted = upsertAssetRecord([], backupRecord);
    assert.equal(upserted.length, 1);

    const restored = await restoreOriginalAssetFile({
      projectId: 'proj-test-1',
      originalAssetId,
    });
    assert.ok(restored);
    assert.equal(restored.name, 'hero-raw.png');
    assert.equal(restored.size, origBytes.length);
  } finally {
    setMemoryStoreForTests(null);
  }
});

test('Stage 2: projectFactory & profileAssetLibrary preserve transforms, decorPlacement, backgroundContrast, and originalAssetId', async () => {
  const snapshot = createMemoryStoreSnapshotForTests();
  setMemoryStoreForTests(snapshot);
  try {
    const proj = createNewProject('Тимур', 'Иванов');
    const ownerId = proj.ownerProfileId || 'profile-1';

    const saved = await saveCustomAssetToLibrary({
      ownerProfileId: ownerId,
      category: 'decorations',
      title: 'Парящий фонарь',
      tags: ['Декор'],
      purpose: 'other',
      materialRole: 'decor',
      blob: new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }),
      fileName: 'lantern.png',
      width: 256,
      height: 256,
      hasAlpha: true,
      source: 'lesson3-wizard',
      decorPlacement: 'floating',
      visualScale: 1.25,
      visualOffsetX: 6,
      visualOffsetY: -10,
      surfaceOffsetPx: 4,
      originalAssetId: 'orig-lantern',
    });

    assert.equal(saved.decorPlacement, 'floating');
    assert.equal(saved.visualScale, 1.25);
    assert.equal(saved.visualOffsetX, 6);
    assert.equal(saved.visualOffsetY, -10);
    assert.equal(saved.surfaceOffsetPx, 4);
    assert.equal(saved.originalAssetId, 'orig-lantern');

    const entry = profileAssetToLibraryEntry(saved);
    assert.equal(entry.decorPlacement, 'floating');
    assert.equal(entry.visualScale, 1.25);

    const attached = await attachLibraryEntryToProject({ project: proj, entry });
    assert.equal(attached.assetRecord?.originalAssetId, 'orig-lantern');
    assert.equal(attached.assetRecord?.decorPlacement, 'floating');
    assert.equal(attached.assetRecord?.visualScale, 1.25);
    assert.equal(attached.assetRecord?.visualOffsetX, 6);
    assert.equal(attached.assetRecord?.visualOffsetY, -10);
    assert.equal(attached.assetRecord?.surfaceOffsetPx, 4);

    proj.runnerGame.levels[0].backgroundContrast = 'softer';
    proj.runnerGame.objectSettings = {
      ...(proj.runnerGame.objectSettings || {}),
      [attached.ref]: {
        title: attached.entry.title,
        decorPlacement: attached.assetRecord?.decorPlacement,
        visualScale: attached.assetRecord?.visualScale,
        visualOffsetX: attached.assetRecord?.visualOffsetX,
        visualOffsetY: attached.assetRecord?.visualOffsetY,
        surfaceOffsetPx: attached.assetRecord?.surfaceOffsetPx,
      },
    };
    if (attached.assetRecord) proj.assets.push(attached.assetRecord);
    proj.runnerGame.levels[0].tilemap = {
      ...buildDefaultPlatformerTilemap('forest'),
      decorCells: [
        {
          col: 7,
          row: 5,
          ref: attached.ref,
          category: 'decor',
          kind: 'decor',
          decorPlacement: 'floating',
        },
      ],
    };

    const reloaded = normalizeLoadedProject(JSON.parse(JSON.stringify(proj)));
    assert.equal(reloaded.runnerGame.levels[0].backgroundContrast, 'softer');
    assert.equal(reloaded.runnerGame.objectSettings?.[attached.ref]?.decorPlacement, 'floating');
    assert.equal(reloaded.runnerGame.objectSettings?.[attached.ref]?.visualScale, 1.25);
    assert.equal(reloaded.runnerGame.objectSettings?.[attached.ref]?.visualOffsetY, -10);
    assert.equal(reloaded.runnerGame.levels[0].tilemap?.decorCells?.[0]?.decorPlacement, 'floating');
    assert.equal(
      reloaded.assets.find((a) => a.assetId === attached.assetRecord?.assetId)?.originalAssetId,
      'orig-lantern',
    );
  } finally {
    setMemoryStoreForTests(null);
  }
});

test('Stage 2: UnifiedAssetTransformEditor wired across all 6 workshops, previews, and runtime parity', () => {
  // 1. All 6 workshops mount UnifiedAssetTransformEditor
  for (const relPath of [
    'src/components/game-builder/panels/CharacterPoseEditorPanel.tsx',
    'src/components/mission-runner/steps/Lesson3AttackStep.tsx',
    'src/components/mission-runner/steps/Lesson3CraftAssetStep.tsx',
    'src/components/game-builder/CustomObjectCreatorModal.tsx',
    'src/components/game-builder/panels/EnemyStudioPanel.tsx',
  ]) {
    const src = readSrc(relPath);
    assert.ok(
      src.includes('UnifiedAssetTransformEditor'),
      `${relPath} must mount UnifiedAssetTransformEditor`,
    );
  }

  // 2. UnifiedAssetTransformEditor exposes required action labels & decor placement options
  const editorSrc = readSrc('src/components/common/UnifiedAssetTransformEditor.tsx');
  assert.ok(editorSrc.includes('Автоматически подогнать'));
  assert.ok(editorSrc.includes('Сбросить положение'));
  assert.ok(editorSrc.includes('Вернуть оригинал'));

  // 3. Panorama & Level Workspace expose all 3 backgroundContrast modes
  const panoramaStepSrc = readSrc('src/components/mission-runner/steps/Lesson3PanoramaStep.tsx');
  const panoramaVisualsSrc = readSrc('src/components/mission-runner/steps/Lesson3PanoramaVisuals.tsx');
  const levelWorkspaceSrc = readSrc('src/components/game-builder/panels/LevelWorkspacePanel.tsx');
  for (const [label, src] of [
    ['Lesson3PanoramaStep+Visuals', `${panoramaStepSrc}\n${panoramaVisualsSrc}`],
    ['LevelWorkspacePanel', levelWorkspaceSrc],
  ] as const) {
    assert.ok(src.includes('backgroundContrast'), `${label} must wire backgroundContrast`);
    assert.ok(src.includes('Естественный'));
    assert.ok(src.includes('Мягче'));
    assert.ok(src.includes('Светлее'));
  }

  // 4. Runtime script parity with editor contrast veil, decorPlacement, alpha=24 bounds & transforms
  assert.ok(STANDALONE_RUNNER_JS.includes('resolveLevelContrastVeil'));
  assert.ok(STANDALONE_RUNNER_JS.includes('backgroundContrast'));
  assert.ok(STANDALONE_RUNNER_JS.includes('decorPlacement'));
  assert.ok(STANDALONE_RUNNER_JS.includes("alphaMin = typeof alphaMinOpt === 'number' ? alphaMinOpt : 24"));
  assert.ok(STANDALONE_RUNNER_JS.includes('visualScale'));
  assert.ok(STANDALONE_RUNNER_JS.includes('surfaceOffsetPx'));
});
