import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { STANDALONE_RUNNER_JS } from '../src/engine/runnerRuntimeScript.ts';
import {
  buildDefaultPlatformerTilemap,
  buildStarterManualPlatformerTilemap,
} from '../src/storage/projectFactory.ts';
import { computeHeroWorldMetrics } from '../src/utils/heroConfig.ts';
import {
  LEVEL_EDITOR_TABS,
  buildLevelEditorCatalog,
} from '../src/utils/levelEditorLibrary.ts';
import { evaluateSourceVideoResolution } from '../src/utils/videoFrameExtractor.ts';
import { VIDEO_RUN_CONFIG } from '../src/utils/videoRunConfig.ts';
import { analyzeAndNormalizeFrames } from '../src/utils/videoSpriteProcessor.ts';

function readSrc(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

test('TZ 1: Fullscreen playtest overlay & modals stay inside editorRootRef and header stays on top', () => {
  const editorSrc = readSrc('src/components/game-builder/TilemapEditor.tsx');
  const stageSrc = readSrc('src/components/game-builder/PlayPreviewStage.tsx');

  const rootOpenIdx = editorSrc.indexOf('ref={editorRootRef}');
  const headerIdx = editorSrc.indexOf('<header className="relative z-30');
  const playtestInRootIdx = editorSrc.indexOf('data-testid="level-editor-playtest"', rootOpenIdx);
  const inlineFallbackMarker = editorSrc.indexOf('Integrated Live Play Test Overlay fallback');

  assert.ok(rootOpenIdx > 0, 'editorRootRef exists');
  assert.ok(headerIdx > rootOpenIdx, 'header is inside editorRootRef with relative z-30');
  assert.ok(
    playtestInRootIdx > rootOpenIdx && playtestInRootIdx < inlineFallbackMarker,
    'Playtest overlay renders inside editorRootRef for native requestFullscreen',
  );
  assert.equal(
    stageSrc.includes('document.fullscreenElement === containerRef.current'),
    true,
    'PlayPreviewStage must not force-exit editor native fullscreen',
  );
});

test('TZ 2: Cloud library has 2 variants, seam-free cloud rendering, and unified moving cloud group <= 3 cells', () => {
  const catalog = buildLevelEditorCatalog({
    themeId: 'clouds',
    showAllWorlds: true,
    assets: [],
  });
  const clouds = catalog.blocks.filter((b) => b.ref.includes('cloud'));
  assert.deepEqual(
    clouds.map((c) => [c.ref, c.title]),
    [
      ['preset:tile:set:cloud', 'Неподвижное облако'],
      ['preset:tile:cloud-moving', 'Движущееся облако'],
    ],
  );

  assert.equal(STANDALONE_RUNNER_JS.includes('var mMaxDist = mDirMode === \'vertical\' ? 3 : 10;'), true);
  assert.equal(STANDALONE_RUNNER_JS.includes("id: 'mpg-' +"), true);
  assert.equal(STANDALONE_RUNNER_JS.includes('drawModularCloudTile'), true);
  assert.equal(STANDALONE_RUNNER_JS.includes('traceRuntimeCloudTop'), true);
});

test('TZ 3: Physical hero hitbox width stays narrow & feet-based regardless of large charScale', () => {
  const ts = 45;
  const m100 = computeHeroWorldMetrics(ts, { widthCells: 0.76, heightCells: 1.56 }, 1.0);
  const m140 = computeHeroWorldMetrics(ts, { widthCells: 1.15, heightCells: 1.56 }, 1.4);

  assert.ok(m100.hitW <= Math.round(ts * 0.78), `1.0x hitbox width ${m100.hitW} must stay <= 0.78 * ts`);
  assert.ok(m140.hitW <= Math.round(ts * 0.78), `1.4x hitbox width ${m140.hitW} must never inflate over 0.78 * ts`);
  assert.ok(m140.drawBoxH > m100.drawBoxH, 'Visual sprite size still scales normally');
  assert.equal(
    STANDALONE_RUNNER_JS.includes('function getPlayerFootSupportBox(metricsOpt)'),
    true,
  );
  assert.equal(
    STANDALONE_RUNNER_JS.includes('var supportHalfPlat = Math.min(Math.floor(hitWPlat * 0.46), Math.max(10, Math.round(hitWPlat * 0.40)));'),
    true,
  );
  assert.equal(
    STANDALONE_RUNNER_JS.includes('var airLandHalf = halfW;'),
    true,
  );
});

test('TZ 4 & 5: Editor exposes Мой герой tab with live scale/physics controls and 0.82 collectible visual scaling', () => {
  const editorSrc = readSrc('src/components/game-builder/TilemapEditor.tsx');
  const settingsSrc = readSrc('src/components/game-builder/EditorSettingsSidebar.tsx');
  const studioSrc = readSrc('src/components/game-builder/UnifiedStudioView.tsx');

  assert.equal(settingsSrc.includes('data-testid="editor-tab-hero"'), true);
  assert.equal(settingsSrc.includes('data-testid="editor-hero-panel"'), true);
  assert.equal(settingsSrc.includes('Масштаб героя'), true);
  assert.equal(settingsSrc.includes('Высота прыжка'), true);
  assert.equal(settingsSrc.includes('Сбросить параметры'), true);
  assert.equal(studioSrc.includes('onUpdateHeroConfig='), true);

  assert.equal(STANDALONE_RUNNER_JS.includes('var colVisScale = 0.82;'), true);
  assert.equal(editorSrc.includes('Math.round(cellPx * 0.2)'), true);
});

test('TZ 6: High-resolution lossless PNG frame extraction without artificial 480px cap & low-res warning', () => {
  assert.ok(VIDEO_RUN_CONFIG.analysisMaxDim >= 1080, 'analysisMaxDim preserves HD resolution');
  assert.ok(VIDEO_RUN_CONFIG.normalizedMaxDim >= 720, 'normalizedMaxDim preserves crisp output');

  const low = evaluateSourceVideoResolution(320, 240);
  const ok = evaluateSourceVideoResolution(1280, 720);
  assert.equal(low.isLowResolution, true);
  assert.ok(low.warning && low.warning.includes('320×240'));
  assert.equal(ok.isLowResolution, false);

  // Verify 1:1 lossless pixel copy inside analyzeAndNormalizeFrames when scale === 1
  const w = 160;
  const h = 160;
  const makeSolidSprite = (shiftX: number) => {
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let y = 20; y < 120; y++) {
      for (let x = 40 + shiftX; x < 100 + shiftX; x++) {
        const o = (y * w + x) * 4;
        rgba[o] = 220;
        rgba[o + 1] = 40;
        rgba[o + 2] = 60;
        rgba[o + 3] = 255;
      }
    }
    return { width: w, height: h, rgba };
  };
  const norm = analyzeAndNormalizeFrames([makeSolidSprite(0), makeSolidSprite(2)], {
    precomputedMasks: [{ skipBgRemoval: true }, { skipBgRemoval: true }],
  });
  assert.equal(norm.frames.length, 2);
  let hasExactRedPixel = false;
  for (let i = 0; i < norm.frames[0].rgba.length; i += 4) {
    if (norm.frames[0].rgba[i + 3] === 255 && norm.frames[0].rgba[i] === 220) {
      hasExactRedPixel = true;
      break;
    }
  }
  assert.equal(hasExactRedPixel, true, '1:1 normalized frame must preserve exact pixel color & alpha');
});

test('TZ 7: Separate Декор tab and removal of glow flowers & decorative lanterns from catalog and starter templates', () => {
  assert.ok(LEVEL_EDITOR_TABS.some((t) => t.id === 'decor' && t.label === 'Декор'));

  const allWorlds = buildLevelEditorCatalog({
    themeId: 'forest',
    showAllWorlds: true,
    assets: [],
  });

  // No decor items inside blocks tab
  assert.equal(allWorlds.blocks.some((b) => b.kind === 'decor'), false);
  // No glow flowers or lanterns anywhere in standard catalog
  const allRefs = [...allWorlds.blocks, ...allWorlds.decor, ...allWorlds.bonuses, ...allWorlds.hazards, ...allWorlds.enemies].map(
    (i) => i.ref,
  );
  assert.equal(allRefs.includes('preset:tile:decor-glow'), false);
  assert.equal(allRefs.includes('preset:tile:decor-lantern'), false);
  assert.ok(allWorlds.decor.length > 0, 'Decor tab contains remaining valid decorations');

  const starter = buildStarterManualPlatformerTilemap('forest', 'easy');
  const def = buildDefaultPlatformerTilemap('forest', 'easy');
  for (const map of [starter, def]) {
    assert.equal(map.cells.some((c) => c.ref === 'preset:tile:decor-glow'), false);
    assert.equal(map.cells.some((c) => c.ref === 'preset:tile:decor-lantern'), false);
  }
});
