import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { MISSION_02_V3 } from '../src/data/missionsV3.ts';
import {
  buildStarterManualPlatformerTilemap,
  createNewProject,
} from '../src/storage/projectFactory.ts';
import type { AssetRecord } from '../src/types/project.ts';
import {
  LEVEL_EDITOR_TABS,
  buildLevelEditorCatalog,
  inferThemeIdFromWorld,
  isUserLevelMaterialAsset,
  isWorkshopTechnicalAsset,
} from '../src/utils/levelEditorLibrary.ts';
import { evaluateStepRequirements } from '../src/utils/stepGating.ts';
import { GENERATED_IMAGES, getExtractedSpriteUrl } from '../src/utils/spriteAssets.ts';

function readSrc(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

test('Lesson 2 Part I: m2-s1-intro gates on learningCompleted and hero readiness', () => {
  const proj = createNewProject('Тимур', 'Лесов');
  proj.runnerGame.character.poses.idle = 'preset:char:explorer-boy';
  const introStep = MISSION_02_V3.steps.find((s) => s.id === 'm2-s1-intro')!;
  assert.ok(introStep);

  // Initially before answering the quiz -> cannot advance m2-s1-intro
  const beforeEval = evaluateStepRequirements(proj, MISSION_02_V3, introStep);
  assert.equal(beforeEval.canAdvance, false);

  // After learningCompleted: true -> can advance
  proj.missions['mission-02'] ??= {
    missionId: 'mission-02',
    status: 'in_progress',
    steps: {},
  };
  proj.missions['mission-02'].steps['m2-s1-intro'] = {
    stepId: 'm2-s1-intro',
    status: 'in_progress',
    completedChecklist: [],
    interactionData: { learningCompleted: true },
    updatedAt: new Date().toISOString(),
  };
  const afterEval = evaluateStepRequirements(proj, MISSION_02_V3, introStep);
  assert.equal(afterEval.canAdvance, true);
});

test('Lesson 2 Part I: Raster educational illustrations and tilemap/pose sprite sheets exist in spriteAssets', async () => {
  assert.ok(GENERATED_IMAGES.poseExampleIdle);
  assert.ok(GENERATED_IMAGES.poseExampleRunA);
  assert.ok(GENERATED_IMAGES.poseExampleRunB);
  assert.ok(GENERATED_IMAGES.poseExampleJump);
  assert.ok(GENERATED_IMAGES.poseExampleFall);
  assert.ok(GENERATED_IMAGES.tilemapTerrainPlatforms);
  assert.ok(GENERATED_IMAGES.tilemapDecorProps);

  assert.equal(await getExtractedSpriteUrl('mark-portrait'), GENERATED_IMAGES.markPortrait);
  assert.equal(await getExtractedSpriteUrl('backup-cave'), GENERATED_IMAGES.caveBackground);

  const spriteSrc = readSrc('src/utils/spriteAssets.ts');
  for (const key of ['tile-grass', 'plat-floating', 'decor-plant', 'obj-spring-pad', 'obj-checkpoint-flag']) {
    assert.ok(spriteSrc.includes(`'${key}'`), `Missing sprite spec ${key}`);
  }
});

test('Level Editor Library: Strictly blocks workshop frames, masks, videos, and legacy leaks from My Materials', () => {
  const mkAsset = (partial: Partial<AssetRecord>): AssetRecord => ({
    assetId: 'a1',
    fileName: 'img.png',
    mimeType: 'image/png',
    size: 1024,
    width: 128,
    height: 128,
    hasAlpha: true,
    alphaRatio: 0.4,
    purpose: 'other',
    label: 'Custom',
    createdAt: new Date().toISOString(),
    ...partial,
  });

  const technicalAssets: AssetRecord[] = [
    mkAsset({ assetId: 'run-orig-0', purpose: 'character', label: 'Исходник #1', internalWorkshopOnly: true }),
    mkAsset({ assetId: 'run-automask-0', purpose: 'other', label: 'Автоочистка 1' }),
    mkAsset({ assetId: 'run-effmask-0', purpose: 'other', label: 'Итоговый контур 1' }),
    mkAsset({ assetId: 'run-touchmask-0', purpose: 'other', label: 'Правки кистью 1' }),
    mkAsset({ assetId: 'run-photoroom-0', purpose: 'character', label: 'PhotoRoom кадр #1' }),
    mkAsset({ assetId: 'idle-frame-1', purpose: 'character', label: 'Поза покоя' }),
    mkAsset({ assetId: 'run-video-1', purpose: 'video', mimeType: 'video/mp4', fileName: 'run.mp4', label: 'Видео бега' }),
    mkAsset({ assetId: 'poster-1', purpose: 'poster', label: 'Афиша' }),
    mkAsset({ assetId: 'startscreen-bg', purpose: 'preview', label: 'Заставка' }),
    mkAsset({ assetId: 'legacy-untagged-other', purpose: 'other', label: 'Случайный файл' }),
  ];

  for (const asset of technicalAssets) {
    assert.equal(
      isUserLevelMaterialAsset(asset),
      false,
      `Technical asset ${asset.assetId} (${asset.label}) leaked into user level materials`,
    );
    if (asset.assetId !== 'legacy-untagged-other') {
      assert.equal(isWorkshopTechnicalAsset(asset), true, `${asset.assetId} should be technical`);
    }
  }

  const validUserBlock = mkAsset({
    assetId: 'tile-12345',
    purpose: 'other',
    userLevelMaterial: true,
    label: 'Мой мостик',
  });
  const validUserCoin = mkAsset({
    assetId: 'tile-99999',
    purpose: 'collectible',
    userLevelMaterial: true,
    label: 'Волшебный жёлудь',
  });

  assert.equal(isUserLevelMaterialAsset(validUserBlock), true);
  assert.equal(isUserLevelMaterialAsset(validUserCoin), true);
});

test('Level Editor Library: 6 tabs including Декор, strict ref deduplication, and world filtering for Волшебный лес', () => {
  assert.deepEqual(
    LEVEL_EDITOR_TABS.map((t) => t.id),
    ['blocks', 'decor', 'bonuses', 'hazards', 'enemies', 'my-materials'],
  );
  assert.equal(inferThemeIdFromWorld('Волшебный лес'), 'forest');

  const forestOnly = buildLevelEditorCatalog({
    themeId: 'forest',
    showAllWorlds: false,
    assets: [],
  });
  const allWorlds = buildLevelEditorCatalog({
    themeId: 'forest',
    showAllWorlds: true,
    assets: [],
  });

  for (const tabId of Object.keys(forestOnly) as Array<keyof typeof forestOnly>) {
    const refs = forestOnly[tabId].map((i) => i.ref);
    assert.equal(new Set(refs).size, refs.length, `Duplicate refs in forest tab ${tabId}`);
  }
  for (const tabId of Object.keys(allWorlds) as Array<keyof typeof allWorlds>) {
    const refs = allWorlds[tabId].map((i) => i.ref);
    assert.equal(new Set(refs).size, refs.length, `Duplicate refs in allWorlds tab ${tabId}`);
  }

  assert.ok(forestOnly.blocks.some((b) => b.ref === 'preset:tile:set:grass-dirt'));
  assert.ok(forestOnly.bonuses.some((b) => b.ref === 'preset:col:forest-berry'));
  assert.ok(forestOnly.hazards.some((h) => h.ref === 'preset:obs:forest-thorns'));
  assert.ok(forestOnly.enemies.some((e) => e.themeIds?.includes('forest')));
  assert.ok(allWorlds.blocks.length >= forestOnly.blocks.length);
  assert.ok(allWorlds.hazards.length > forestOnly.hazards.length);
});

test('Lesson 2 Starter Map: buildStarterManualPlatformerTilemap creates visible Start & Finish with open buildable road gap and zero enemies', () => {
  const starter = buildStarterManualPlatformerTilemap('forest', 'easy');

  const starterCollectibles = starter.cells.filter((c) => c.kind === 'collectible').length;
  const starterEnemies = starter.cells.filter((c) => c.kind === 'enemy').length;
  const starterHazards = starter.cells.filter((c) => c.kind === 'hazard').length;
  const starterSolids = starter.cells.filter((c) => c.kind === 'solid').length;

  assert.equal(starter.cols, 48);
  assert.equal(starterEnemies, 0);
  assert.equal(starterHazards, 0);
  assert.equal(starterCollectibles, 0);
  assert.ok(starterSolids >= 16);
  assert.deepEqual(starter.spawn, { col: 2, row: 9 });
  assert.deepEqual(starter.portal, { col: 14, row: 9 });
});

test('Lesson 2 UI & Runtime Guards: No Auto-Runner toggle in Lesson 2, 12 editor tools present, and ground/tile flush bounds', () => {
  const workspaceSrc = readSrc('src/components/game-builder/panels/LevelWorkspacePanel.tsx');
  const lesson2SectionStart = workspaceSrc.indexOf("{mode === 'lesson2-basic'");
  const lesson3SectionStart = workspaceSrc.indexOf("{(mode === 'lesson3-full'");
  assert.ok(lesson2SectionStart > 0 && lesson3SectionStart > lesson2SectionStart);
  const lesson2Slice = workspaceSrc.slice(lesson2SectionStart, lesson3SectionStart);

  assert.equal(lesson2Slice.includes('Авто-раннер (классика)'), false);
  assert.equal(lesson2Slice.includes('режим авто-раннер'), false);

  const editorSrc = readSrc('src/components/game-builder/TilemapEditor.tsx');
  for (const requiredMarker of [
    "id: 'select'",
    "id: 'brush'",
    "id: 'hand'",
    "id: 'erase'",
    "id: 'spawn'",
    "id: 'portal'",
    'handleUndo',
    'handleRedo',
    'handleZoomDelta',
    'showGrid',
    'handleFitToScreen',
    'handleSaveNow',
    'minimapCanvasRef',
    'data-fullscreen',
  ]) {
    assert.ok(editorSrc.includes(requiredMarker), `TilemapEditor missing ${requiredMarker}`);
  }

  const runtimeSrc = readSrc('src/engine/runnerRuntimeScript.ts');
  assert.ok(runtimeSrc.includes('> 80'));
  assert.ok(runtimeSrc.includes('getSpriteContentBounds(sImg)'));
  assert.ok(runtimeSrc.includes('ctx.drawImage(sImg, sb.x, sb.y, sb.w, sb.h, tx, stile.y'));
});

test('spriteAssets: loads same-origin sprite sheets without crossOrigin="anonymous" and clears failed cache entries on retry', async () => {
  const g = globalThis as Record<string, unknown>;
  const prevWindow = g.window;
  const prevDocument = g.document;
  const prevImage = g.Image;
  const prevFetch = g.fetch;

  const seenCrossOrigin: Array<string | undefined> = [];
  let shouldFailFirst = true;

  const mockCtx = {
    drawImage() {},
    getImageData: (_x: number, _y: number, w: number, h: number) => ({
      data: new Uint8ClampedArray(Math.max(1, w * h * 4)).fill(255),
    }),
    putImageData() {},
  };

  class MockImage {
    crossOrigin?: string;
    naturalWidth = 256;
    naturalHeight = 256;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    _src = '';
    get src() {
      return this._src;
    }
    set src(val: string) {
      this._src = val;
      seenCrossOrigin.push(this.crossOrigin);
      queueMicrotask(() => {
        if (shouldFailFirst) {
          shouldFailFirst = false;
          this.onerror?.();
        } else {
          this.onload?.();
        }
      });
    }
  }

  g.window = { location: { href: 'https://ais-dev.example.run.app/', origin: 'https://ais-dev.example.run.app' } };
  g.document = {
    createElement: () => ({
      width: 64,
      height: 64,
      getContext: () => mockCtx,
      toDataURL: () => 'data:image/png;base64,MOCK_SPRITE',
    }),
  };
  g.Image = MockImage;
  g.fetch = async () => {
    throw new Error('offline');
  };

  try {
    await assert.rejects(() => getExtractedSpriteUrl('obj-coin-gold'));
    const retryUrl = await getExtractedSpriteUrl('obj-coin-gold');
    assert.equal(retryUrl, 'data:image/png;base64,MOCK_SPRITE');
    assert.ok(seenCrossOrigin.length >= 2);
    for (const co of seenCrossOrigin) {
      assert.equal(co, undefined, 'Same-origin sprite asset must NOT set img.crossOrigin="anonymous"');
    }
  } finally {
    g.window = prevWindow;
    g.document = prevDocument;
    g.Image = prevImage;
    g.fetch = prevFetch;
  }
});

