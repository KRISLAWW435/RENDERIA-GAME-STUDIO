import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { computeSeamlessEditorBgTiles } from '../src/utils/levelBackgroundUpload';
import { analyzeTilemapShrink, resizeLevel2TilemapCols } from '../src/utils/lesson3Prompts';
import { buildDefaultPlatformerTilemap } from '../src/storage/projectFactory';

function readSrc(relPath: string): string {
  return fs.readFileSync(path.resolve(relPath), 'utf8');
}

test('computeSeamlessEditorBgTiles mirrors alternating tiles even for wide panoramas to eliminate hard seams', () => {
  // Wide 21:9 panorama across a very long 120-col level canvas
  const tiles = computeSeamlessEditorBgTiles(4800, 480, 2100, 900);
  assert.ok(tiles.length >= 4);
  for (let i = 0; i < tiles.length; i++) {
    assert.equal(tiles[i].mirrored, i % 2 === 1, `tile ${i} should alternate mirror state`);
    if (i > 0) {
      assert.ok(
        tiles[i - 1].x + tiles[i - 1].w >= tiles[i].x,
        `tile ${i - 1} must cover up to tile ${i} with no gap`,
      );
    }
  }
  const last = tiles[tiles.length - 1];
  assert.ok(last.x + last.w >= 4800, 'last tile must cover full canvas width');
});

test('analyzeTilemapShrink and resizeLevel2TilemapCols support safe bidirectional map resizing', () => {
  const base = buildDefaultPlatformerTilemap('clouds', 'easy');
  const expanded = resizeLevel2TilemapCols(base, 80, 'clouds');
  assert.equal(expanded.cols, 80);

  // Add an object near the far right edge so shrinking must detect it
  const withFarBlock = {
    ...expanded,
    cells: [
      ...expanded.cells,
      { col: 75, row: 8, ref: 'preset:tile:grass', category: 'surface' as const, kind: 'solid' as const },
    ],
  };

  const analysis = analyzeTilemapShrink(withFarBlock, 48);
  assert.equal(analysis.nextCols, 48);
  assert.ok(analysis.removedCellsCount >= 1);
  assert.equal(analysis.portalWillMove, true);

  const shrunk = resizeLevel2TilemapCols(withFarBlock, 48, 'clouds');
  assert.equal(shrunk.cols, 48);
  assert.ok(shrunk.portal.col < 48);
  assert.ok(shrunk.spawn.col < shrunk.portal.col);
  assert.equal(shrunk.cells.some((c) => c.col >= 48), false);
});

test('TilemapEditor exposes 2-mode right sidebar, unified Settings with HUD & bidirectional map resize, and no duplicate HUD button', () => {
  const editorSrc = readSrc('src/components/game-builder/TilemapEditor.tsx');
  const settingsSrc = readSrc('src/components/game-builder/EditorSettingsSidebar.tsx');

  // Seamless helper wired into editor canvas
  assert.ok(editorSrc.includes('computeSeamlessEditorBgTiles'));
  assert.equal(editorSrc.includes('if (!isPanorama && i % 2 === 1)'), false);

  // Clean 2-tab mode switch in right column
  assert.ok(editorSrc.includes('data-testid="editor-mode-materials-btn"'));
  assert.ok(editorSrc.includes('data-testid="editor-mode-settings-btn"'));
  assert.ok(editorSrc.includes('<EditorSettingsSidebar'));

  // Duplicate HUD menu item removed from top toolbar and overflow menu
  assert.equal(editorSrc.includes('Интерфейс игры (HUD)'), false);
  assert.equal(editorSrc.includes('>HUD игры<'), false);

  // Settings sidebar exposes real game rules, map shrink/expand, HUD, background, and hero controls
  assert.ok(settingsSrc.includes('data-testid="editor-settings-rules"'));
  assert.ok(settingsSrc.includes('data-testid={`settings-lives-${lv}`}'));
  assert.ok(settingsSrc.includes('data-testid={`settings-clear-pts-${pts}`}'));
  assert.ok(settingsSrc.includes('data-testid={`settings-timer-${t.id}`}'));
  assert.ok(settingsSrc.includes('data-testid="shrink-map-width-btn"'));
  assert.ok(settingsSrc.includes('data-testid="expand-map-width-btn"'));
  assert.ok(settingsSrc.includes('data-testid="shrink-map-confirm-bar"'));
  assert.ok(settingsSrc.includes('data-testid="editor-settings-hud"'));
  assert.ok(settingsSrc.includes('data-testid="editor-ui-theme-btn"'));
  assert.ok(settingsSrc.includes('data-testid={`settings-bg-mode-${opt.id}`}'));
});
