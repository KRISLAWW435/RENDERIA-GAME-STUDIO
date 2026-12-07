import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { STANDALONE_RUNNER_JS } from '../src/engine/runnerRuntimeScript.ts';
import {
  buildStarterManualPlatformerTilemap,
  createDefaultRunnerGame,
} from '../src/storage/projectFactory.ts';
import type { Project } from '../src/types/project.ts';
import {
  buildLevelEditorCatalog,
  getWorldTitle,
  inferThemeIdFromWorld,
} from '../src/utils/levelEditorLibrary.ts';
import { analyzePlatformerPassability } from '../src/utils/platformerPassability.ts';
import {
  drawModularTileCell,
  isModularTileRef,
  normalizeModularTileKey,
} from '../src/utils/tileRenderer.ts';

test('Level Editor Library: theme matching, custom world name, and junk/internal asset filtering', () => {
  assert.equal(getWorldTitle('forest', 'Тёмный замок'), 'Тёмный замок');
  assert.equal(getWorldTitle('forest'), 'Волшебный лес');
  assert.equal(inferThemeIdFromWorld('Волшебный лес'), 'forest');
  assert.equal(inferThemeIdFromWorld('Тёмный замок подземелье'), 'forest');
  assert.equal(inferThemeIdFromWorld('Неоновый кибер город'), 'cyber');

  const sampleAssets: Project['assets'] = [
    {
      assetId: 'hero-idle-1',
      fileName: 'hero_idle.png',
      mimeType: 'image/png',
      size: 1200,
      width: 128,
      height: 128,
      hasAlpha: true,
      alphaRatio: 0.4,
      purpose: 'character',
      label: 'Герой Idle',
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    {
      assetId: 'mask-1',
      fileName: 'hero_mask.png',
      mimeType: 'image/png',
      size: 800,
      width: 128,
      height: 128,
      hasAlpha: true,
      alphaRatio: 0.4,
      purpose: 'other',
      userLevelMaterial: true,
      label: 'mask',
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    {
      assetId: 'workshop-tmp',
      fileName: 'tmp_frame.png',
      mimeType: 'image/png',
      size: 500,
      width: 128,
      height: 128,
      hasAlpha: true,
      alphaRatio: 0.4,
      purpose: 'collectible',
      internalWorkshopOnly: true,
      label: 'Временный кадр',
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    {
      assetId: 'untagged-other',
      fileName: 'random_photo.png',
      mimeType: 'image/png',
      size: 900,
      width: 128,
      height: 128,
      hasAlpha: false,
      alphaRatio: 0,
      purpose: 'other',
      label: 'Случайный снимок',
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    {
      assetId: 'user-block-1',
      fileName: 'brick_custom.png',
      mimeType: 'image/png',
      size: 1500,
      width: 64,
      height: 64,
      hasAlpha: true,
      alphaRatio: 0.2,
      purpose: 'other',
      userLevelMaterial: true,
      label: 'Кирпич игрока',
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    {
      assetId: 'user-coin-1',
      fileName: 'gem_custom.png',
      mimeType: 'image/png',
      size: 1500,
      width: 64,
      height: 64,
      hasAlpha: true,
      alphaRatio: 0.3,
      purpose: 'collectible',
      userLevelMaterial: true,
      label: 'Кристалл игрока',
      createdAt: '2026-01-01T00:00:00.000Z',
    },
  ];

  const forestOnly = buildLevelEditorCatalog({
    themeId: 'forest',
    showAllWorlds: false,
    assets: sampleAssets,
  });

  // Structural blocks + forest earth present, cross-world ice blocks excluded
  assert.ok(forestOnly.blocks.some((b) => b.ref === 'preset:tile:set:grass-dirt'));
  assert.ok(forestOnly.blocks.some((b) => b.ref === 'preset:tile:set:stone'));
  assert.ok(forestOnly.blocks.some((b) => b.ref === 'preset:tile:set:wood-bridge'));
  assert.equal(forestOnly.blocks.some((b) => b.ref === 'preset:tile:set:ice'), false);

  // Deduplication check
  const blockRefs = forestOnly.blocks.map((b) => b.ref);
  assert.equal(new Set(blockRefs).size, blockRefs.length);

  // Forest hazards/enemies filtered properly
  assert.ok(forestOnly.hazards.some((h) => h.ref === 'preset:obs:forest-roots'));
  assert.equal(forestOnly.hazards.some((h) => h.ref === 'preset:obs:space-laser'), false);
  assert.equal(forestOnly.enemies.some((e) => e.ref === 'preset:enemy:drone'), false);

  // My materials excludes masks, character poses, internalWorkshopOnly, and untagged other
  const myRefs = forestOnly['my-materials'].map((m) => m.ref);
  assert.equal(myRefs.includes('blob:hero-idle-1'), false);
  assert.equal(myRefs.includes('blob:mask-1'), false);
  assert.equal(myRefs.includes('blob:workshop-tmp'), false);
  assert.equal(myRefs.includes('blob:untagged-other'), false);
  assert.equal(myRefs.includes('blob:user-block-1'), true);
  assert.equal(myRefs.includes('blob:user-coin-1'), true);

  // All-worlds toggle unlocks cross-world blocks & enemies
  const allWorlds = buildLevelEditorCatalog({
    themeId: 'forest',
    showAllWorlds: true,
    assets: sampleAssets,
  });
  assert.ok(allWorlds.blocks.some((b) => b.ref === 'preset:tile:set:ice'));
  assert.ok(allWorlds.hazards.some((h) => h.ref === 'preset:obs:space-laser'));
  assert.ok(allWorlds.enemies.some((e) => e.ref === 'preset:enemy:drone'));
});

test('Modular 2D Tile Renderer: identifies modular tiles and draws neighbor-connected seamless faces', () => {
  assert.equal(isModularTileRef('preset:tile:grass'), true);
  assert.equal(isModularTileRef('preset:tile:forest-grass-top'), true);
  assert.equal(isModularTileRef('preset:tile:plat-medium'), true);
  assert.equal(isModularTileRef('blob:custom-123'), false);

  assert.equal(normalizeModularTileKey('preset:tile:forest-grass-top'), 'set:grass-dirt');
  assert.equal(normalizeModularTileKey('preset:tile:forest-dirt-fill'), 'set:grass-dirt');
  assert.equal(normalizeModularTileKey('preset:tile:plat-steps'), 'set:stone');

  const rects: Array<{ x: number; y: number; w: number; h: number }> = [];
  const mockCtx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    fillRect(x: number, y: number, w: number, h: number) {
      rects.push({ x, y, w, h });
    },
    strokeRect() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    fill() {},
    stroke() {},
    save() {},
    restore() {},
  } as unknown as CanvasRenderingContext2D;

  const ok = drawModularTileCell(mockCtx, 100, 200, 44, 44, 'preset:tile:grass', {
    top: false,
    bottom: true,
    left: true,
    right: true,
  });
  assert.equal(ok, true);
  assert.ok(rects.length >= 2, 'Modular tile draws flat-top surface and base layers');
  assert.equal(rects[0].x, 100);
  assert.equal(rects[0].y, 200);
  assert.ok(rects[0].w >= 44 && rects[0].h >= 44, 'Seamless fill covers full cell');
});

test('Starter Manual Platformer Tilemap and Finish Hazard Passability Check', () => {
  const starter = buildStarterManualPlatformerTilemap('forest', 'easy');
  assert.ok(starter.spawn);
  assert.ok(starter.portal);
  assert.equal(starter.cols, 48);
  assert.ok(starter.portal.col <= 16, 'Finish is visible near initial viewport');
  assert.ok(starter.cells.some((c) => c.kind === 'solid'));
  assert.equal(
    starter.cells.some((c) => c.kind === 'enemy'),
    false,
    'Starter Lesson 2 template has 0 enemies for friendly onboarding',
  );
  assert.equal(
    starter.cells.filter((c) => c.kind === 'hazard').length,
    0,
    'Starter Lesson 2 template has 0 pre-placed hazards so child builds them in Quest 2',
  );

  const initialReport = analyzePlatformerPassability(starter);
  assert.equal(initialReport.status, 'unpassable');
  assert.equal(initialReport.portalReachable, false);

  const bridged = structuredClone(starter);
  for (let col = 4; col <= 11; col++) {
    bridged.cells.push({
      col,
      row: 10,
      ref: 'preset:tile:set:grass-dirt',
      category: 'surface',
      kind: 'solid',
    });
  }
  const starterReport = analyzePlatformerPassability(bridged);
  assert.equal(starterReport.status, 'passable');
  assert.equal(starterReport.portalReachable, true);

  const hazardOnPortal = structuredClone(bridged);
  hazardOnPortal.cells.push({
    col: hazardOnPortal.portal.col,
    row: hazardOnPortal.portal.row,
    ref: 'preset:obs:forest-roots',
    category: 'object',
    kind: 'hazard',
  });
  const hazardReport = analyzePlatformerPassability(hazardOnPortal);
  assert.equal(hazardReport.status, 'unpassable');
  assert.ok(hazardReport.issues.some((i) => i.toLowerCase().includes('финиш')));
});

test('Runtime Engine: updateConfig syncs level changes immediately and crops sprites with > 80 threshold', () => {
  assert.equal(STANDALONE_RUNNER_JS.includes('> 80'), true);
  assert.equal(STANDALONE_RUNNER_JS.includes('drawModularSolidTile'), true);
  assert.equal(STANDALONE_RUNNER_JS.includes('getSpriteContentBounds(sImg)'), true);

  const prevWindow = (globalThis as Record<string, unknown>).window;
  const prevDoc = (globalThis as Record<string, unknown>).document;
  const prevImg = (globalThis as Record<string, unknown>).Image;
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCancel = globalThis.cancelAnimationFrame;
  const prevPerf = globalThis.performance;

  let rafCb: ((now: number) => void) | null = null;
  let nowMs = 0;
  const mockCtx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    shadowColor: '',
    shadowBlur: 0,
    clearRect() {},
    fillRect() {},
    strokeRect() {},
    beginPath() {},
    closePath() {},
    ellipse() {},
    arc() {},
    rect() {},
    roundRect() {},
    fill() {},
    stroke() {},
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    scale() {},
    drawImage() {},
    getImageData(_x: number, _y: number, w: number, h: number) {
      return { data: new Uint8ClampedArray(w * h * 4) };
    },
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    measureText: (t: string) => ({ width: String(t || '').length * 10 }),
    fillText() {},
    strokeText() {},
  };

  try {
    const mockWin: Record<string, unknown> = {
      addEventListener() {},
      removeEventListener() {},
    };
    (globalThis as Record<string, unknown>).window = mockWin;
    (globalThis as Record<string, unknown>).document = {
      createElement: () => ({ width: 64, height: 64, getContext: () => mockCtx }),
    };
    (globalThis as Record<string, unknown>).Image = class {
      complete = true;
      naturalWidth = 64;
      naturalHeight = 64;
      src = '';
    };
    globalThis.performance = { now: () => nowMs } as Performance;
    globalThis.requestAnimationFrame = ((cb: (t: number) => void) => {
      rafCb = cb;
      return 1;
    }) as unknown as typeof requestAnimationFrame;
    globalThis.cancelAnimationFrame = () => {};

    const evalEngine = new Function(
      'window',
      `${STANDALONE_RUNNER_JS}; return window.RenderiaRunnerEngine;`,
    );
    const engineNs = evalEngine(mockWin) as {
      createRunnerEngine: (opts: unknown) => {
        updateConfig: (cfg: unknown, urls: Record<string, string>) => void;
        startGame: () => void;
        getState: () => {
          spawnX: number;
          portalBox: { col: number; drawX: number } | null;
          playerY: number;
          isGrounded: boolean;
        };
        destroy: () => void;
      };
    };

    const cfg = createDefaultRunnerGame('forest', 'Sync Test');
    const tm1 = buildStarterManualPlatformerTilemap('forest', 'easy');
    cfg.levels[0] = { ...cfg.levels[0], gameplayMode: 'platformer', tilemap: tm1 };

    const engine = engineNs.createRunnerEngine({
      canvas: { getContext: () => mockCtx, addEventListener() {}, removeEventListener() {} },
      config: cfg,
      assetUrls: {},
      initialState: 'menu',
    });

    try {
      const tm2 = structuredClone(tm1);
      tm2.cols = 48;
      tm2.portal = { col: 36, row: 9 };
      const cfg2 = structuredClone(cfg);
      cfg2.levels[0].tilemap = tm2;
      engine.updateConfig(cfg2, {});
      engine.startGame();
      if (rafCb) (rafCb as (t: number) => void)((nowMs += 16));

      const st = engine.getState();
      assert.equal(st.portalBox?.col, 36);
      assert.equal(st.portalBox?.drawX, 36 * tm2.tileSize);
      assert.equal(st.isGrounded, true);
    } finally {
      engine.destroy();
    }
  } finally {
    (globalThis as Record<string, unknown>).window = prevWindow;
    (globalThis as Record<string, unknown>).document = prevDoc;
    (globalThis as Record<string, unknown>).Image = prevImg;
    globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCancel;
    globalThis.performance = prevPerf;
  }
});

test('UI Source Contracts: Pixel-style fullscreen editor, tools, and zero Lesson 2 Auto-Runner clutter', () => {
  const editorSrc = fs.readFileSync(
    path.resolve('src/components/game-builder/TilemapEditor.tsx'),
    'utf8',
  );
  const panelSrc = fs.readFileSync(
    path.resolve('src/components/game-builder/panels/LevelWorkspacePanel.tsx'),
    'utf8',
  );
  const runnerSrc = fs.readFileSync(
    path.resolve('src/components/mission-runner/MissionRunner.tsx'),
    'utf8',
  );

  for (const token of [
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
    'PlayPreviewStage',
    'Вернуться в урок',
  ]) {
    assert.equal(editorSrc.includes(token), true, `TilemapEditor must include ${token}`);
  }

  assert.equal(
    panelSrc.includes('mode="lesson2-basic"') && panelSrc.includes('UnifiedStudioView'),
    true,
    'Lesson 2 Steps 6-7 open unified studio directly inside guarded mode',
  );

  const l2Start = panelSrc.indexOf("{mode === 'lesson2-basic'");
  const l3Start = panelSrc.indexOf("{(mode === 'lesson3-full'");
  assert.ok(l2Start >= 0 && l3Start > l2Start);
  const l2Slice = panelSrc.slice(l2Start, l3Start);
  assert.equal(l2Slice.includes('renderDifficultySection'), false);
  assert.equal(l2Slice.includes('Скорость бега'), false);

  assert.equal(
    runnerSrc.includes('onPlayTested={'),
    true,
    'MissionRunner connects fullscreen playtest callbacks to step gating',
  );
});
