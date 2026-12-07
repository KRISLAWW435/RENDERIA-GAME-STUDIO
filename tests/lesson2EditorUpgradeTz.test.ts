import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import {
  LEVEL_EDITOR_TOUR_STEPS,
  LEVEL_EDITOR_TOUR_STORAGE_KEY,
} from '../src/components/game-builder/LevelEditorOnboarding.tsx';
import { STANDALONE_RUNNER_JS } from '../src/engine/runnerRuntimeScript.ts';
import {
  buildDefaultPlatformerTilemap,
  buildStarterManualPlatformerTilemap,
  createNewProject,
  normalizeLoadedProject,
} from '../src/storage/projectFactory.ts';
import type { ThemeId } from '../src/types/project.ts';
import { buildLevelEditorCatalog } from '../src/utils/levelEditorLibrary.ts';
import { getPlatformSetPreviewDataUrl } from '../src/utils/platformSets.ts';
import { analyzePlatformerPassability } from '../src/utils/platformerPassability.ts';
import {
  drawModularTileCell,
  getModularTileThumbDataUrl,
  isModularTileRef,
} from '../src/utils/tileRenderer.ts';

test('TZ Stage 2: Clean light RENDERIA editor, single Save/Test toolbar, Hand banner, and direct fullscreen Step 6', () => {
  const editorSrc = fs.readFileSync(
    path.resolve('src/components/game-builder/TilemapEditor.tsx'),
    'utf8',
  );
  const studioSrc = fs.readFileSync(
    path.resolve('src/components/game-builder/UnifiedStudioView.tsx'),
    'utf8',
  );
  const inspectorSrc = fs.readFileSync(
    path.resolve('src/components/game-builder/SelectedCellInspector.tsx'),
    'utf8',
  );

  // Light RENDERIA studio chrome & no dark slate sidebar duplicate Save/Test dock
  assert.equal(editorSrc.includes('bg-[#F4F8F7]'), true);
  assert.equal(editorSrc.includes('bg-slate-950 text-slate-100'), false);
  assert.equal(editorSrc.includes('СОХРАНИТЬ'), false);
  assert.equal(editorSrc.includes('ТЕСТ ИГРЫ'), false);

  // Hand mode clarity, browser fullscreen toggle, and Step 6 direct fullscreen launch
  assert.equal(editorSrc.includes('data-testid="hand-tool-hint"'), true);
  assert.equal(editorSrc.includes('handleCenterOnSpawn'), true);
  assert.equal(editorSrc.includes('handleToggleBrowserFullscreen'), true);
  assert.equal(studioSrc.includes('defaultFullscreen={isLesson2 && lesson2Stage === \'level-build\'}'), true);
  assert.equal(studioSrc.includes('Открыть редактор на весь экран'), true);

  // Light inspector styling
  assert.equal(inspectorSrc.includes('bg-white/95'), true);
  assert.equal(inspectorSrc.includes('bg-slate-900/95'), false);
});

test('TZ Stage 3: Distinct platform set silhouettes, 2-variant cloud library + legacy aliases, and runtime parity', () => {
  const catalog = buildLevelEditorCatalog({
    themeId: 'forest',
    showAllWorlds: true,
    assets: [],
    simplifiedLesson2: true,
  });

  const staticCloud = catalog.blocks.find((b) => b.ref === 'preset:tile:set:cloud');
  const movingCloud = catalog.blocks.find((b) => b.ref === 'preset:tile:cloud-moving');
  const cloudItems = catalog.blocks.filter((b) => b.ref.includes('cloud'));

  assert.equal(cloudItems.length, 2, 'Catalog must contain exactly 2 cloud variants (static & moving)');
  assert.ok(staticCloud && staticCloud.title === 'Неподвижное облако');
  assert.ok(movingCloud && movingCloud.title === 'Движущееся облако');
  assert.ok(movingCloud.defaultPlatformConfig?.type === 'moving');

  // Distinct SVG previews per material & cloud shape
  const previews = [
    getPlatformSetPreviewDataUrl('grass-dirt'),
    getPlatformSetPreviewDataUrl('stone'),
    getPlatformSetPreviewDataUrl('wood-bridge'),
    getPlatformSetPreviewDataUrl('ice'),
    getPlatformSetPreviewDataUrl('neon'),
    getPlatformSetPreviewDataUrl('cloud'),
    getPlatformSetPreviewDataUrl('cloud-moving'),
  ];
  assert.equal(new Set(previews).size, previews.length, 'Every platform set & cloud variant has a unique SVG preview');

  const cloudThumb = getModularTileThumbDataUrl('preset:tile:set:cloud');
  assert.ok(cloudThumb.startsWith('data:image/svg+xml'));

  // Headless mock rendering for all variants (including legacy aliases for backward compatibility)
  const mockCtx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    fillRect() {},
    strokeRect() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    bezierCurveTo() {},
    arc() {},
    clip() {},
    fill() {},
    stroke() {},
    fillText() {},
    save() {},
    restore() {},
    createLinearGradient: () => ({ addColorStop() {} }),
  } as unknown as CanvasRenderingContext2D;

  const refsToDraw = [
    'preset:tile:set:grass-dirt',
    'preset:tile:set:stone',
    'preset:tile:set:wood-bridge',
    'preset:tile:set:ice',
    'preset:tile:set:neon',
    'preset:tile:set:sand',
    'preset:tile:set:underwater-coral',
    'preset:tile:set:asphalt',
    'preset:tile:set:cloud',
    'preset:tile:cloud-short',
    'preset:tile:cloud-long',
    'preset:tile:cloud-puff',
    'preset:tile:cloud-moving',
  ];
  for (const ref of refsToDraw) {
    assert.equal(isModularTileRef(ref), true);
    assert.equal(
      drawModularTileCell(mockCtx, 0, 0, 44, 44, ref, {
        top: false,
        bottom: false,
        left: false,
        right: false,
      }),
      true,
      `drawModularTileCell must render ${ref}`,
    );
  }

  // Runtime script parity
  assert.equal(STANDALONE_RUNNER_JS.includes('drawModularCloudTile'), true);
  assert.equal(STANDALONE_RUNNER_JS.includes("'cloud-short': 'cloud'"), true);
  assert.equal(STANDALONE_RUNNER_JS.includes("'cloud-long': 'cloud'"), true);
  assert.equal(STANDALONE_RUNNER_JS.includes("'cloud-puff': 'cloud'"), true);
});

test('TZ Stage 4: Buildable Lesson 2 starter level (visible Start/Finish + open gap) & rich default platformer across all themes, plus legacy 30-col compatibility', () => {
  const themes: ThemeId[] = ['forest', 'space', 'desert', 'underwater', 'cyber', 'ice', 'clouds'];
  for (const theme of themes) {
    const map = buildStarterManualPlatformerTilemap(theme, 'easy');
    assert.equal(map.cols, 48);
    assert.ok(map.portal.col <= 16, `${theme} Finish visible on initial screen`);
    assert.equal(map.cells.some((c) => c.kind === 'enemy'), false, `${theme} starter has 0 enemies`);
    assert.equal(map.cells.some((c) => c.kind === 'hazard'), false, `${theme} starter has 0 hazards`);

    const initialReport = analyzePlatformerPassability(map);
    assert.equal(initialReport.portalReachable, false, `${theme} starter must NOT pass Quest 1 before building`);

    const bridged = structuredClone(map);
    for (let col = 4; col <= 11; col++) {
      bridged.cells.push({
        col,
        row: 10,
        ref: 'preset:tile:set:grass-dirt',
        category: 'surface',
        kind: 'solid',
      });
    }
    const bridgedReport = analyzePlatformerPassability(bridged);
    assert.equal(bridgedReport.status, 'passable', `${theme} becomes passable once road built`);
    assert.equal(bridgedReport.portalReachable, true);

    const richDefault = buildDefaultPlatformerTilemap(theme, 'easy');
    assert.ok(richDefault.cols >= 48);
    assert.equal(analyzePlatformerPassability(richDefault).portalReachable, true);
  }

  // Backwards compatibility: saved legacy 30-col level loads unchanged
  const legacyProj = createNewProject('Миша', 'Тест');
  legacyProj.runnerGame.levels[0] = {
    ...legacyProj.runnerGame.levels[0],
    gameplayMode: 'platformer',
    tilemap: {
      cols: 30,
      rows: 12,
      tileSize: 45,
      spawn: { col: 2, row: 9 },
      portal: { col: 16, row: 9 },
      cells: [
        { col: 2, row: 10, ref: 'preset:tile:grass', category: 'surface', kind: 'solid' },
        { col: 16, row: 10, ref: 'preset:tile:grass', category: 'surface', kind: 'solid' },
      ],
    },
  };
  const loaded = normalizeLoadedProject(JSON.parse(JSON.stringify(legacyProj)));
  assert.equal(loaded.runnerGame.levels[0].tilemap?.cols, 30);
  assert.equal(loaded.runnerGame.levels[0].tilemap?.cells.length, 2);
});

test('TZ Stage 5: 6-step Interactive LevelEditorOnboarding tour covers all core editor workflow steps', () => {
  assert.equal(LEVEL_EDITOR_TOUR_STEPS.length, 6);
  assert.deepEqual(
    LEVEL_EDITOR_TOUR_STEPS.map((s) => s.target),
    ['canvas', 'library', 'tool-brush', 'tool-select', 'tool-hand', 'playtest-btn'],
  );
  assert.ok(LEVEL_EDITOR_TOUR_STORAGE_KEY.length > 5);

  const editorSrc = fs.readFileSync(
    path.resolve('src/components/game-builder/TilemapEditor.tsx'),
    'utf8',
  );
  assert.equal(editorSrc.includes('LevelEditorOnboarding'), true);
  assert.equal(editorSrc.includes('Пройти обучение заново'), true);
  for (const step of LEVEL_EDITOR_TOUR_STEPS) {
    const literalAttr = `data-tour-target="${step.target}"`;
    const dynamicToolAttr = step.target.startsWith('tool-')
      ? 'data-tour-target={`tool-${tool.id}`}'
      : literalAttr;
    assert.equal(
      editorSrc.includes(literalAttr) || editorSrc.includes(dynamicToolAttr),
      true,
      `TilemapEditor must expose tour target ${step.target}`,
    );
  }
});
