import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  HAZARD_BEHAVIOR_OPTIONS,
  PLATFORM_BEHAVIOR_OPTIONS,
  buildHazardConfigForType,
  buildPlatformConfigForType,
  buildPlaytestRouteFeedback,
  resolveCellHazardConfig,
  resolveCellPlatformConfig,
  updateCellAtCoordinates,
} from '../src/utils/cellProperties';
import { analyzePlatformerPassability } from '../src/utils/platformerPassability';
import {
  buildStarterManualPlatformerTilemap,
  createNewProject,
  normalizeLoadedProject,
} from '../src/storage/projectFactory';

test('Stage 2 Step 6 Start Screen & No Pre-Test Unpassable / Jump Math UI', () => {
  const studioSrc = fs.readFileSync(
    path.resolve('src/components/game-builder/UnifiedStudioView.tsx'),
    'utf8',
  );
  const editorSrc = fs.readFileSync(
    path.resolve('src/components/game-builder/TilemapEditor.tsx'),
    'utf8',
  );

  for (const requiredPhrase of [
    'Построй свой первый игровой маршрут!',
    'Создай путь от старта до финиша. Размести платформы, добавь несколько препятствий и проверь, сможет ли твой герой пройти весь маршрут.',
    '1. Старт.',
    '2. Платформы и препятствия.',
    '3. Финишный портал.',
    '4. Проверка игры.',
  ]) {
    assert.equal(
      studioSrc.includes(requiredPhrase),
      true,
      `UnifiedStudioView must include Step 6 intro phrase: ${requiredPhrase}`,
    );
  }

  const passabilitySrc = fs.readFileSync(
    path.resolve('src/utils/platformerPassability.ts'),
    'utf8',
  );
  const balanceSrc = fs.readFileSync(
    path.resolve('src/utils/balanceCheck.ts'),
    'utf8',
  );

  assert.equal(
    editorSrc.includes('Уровень непроходим'),
    false,
    'TilemapEditor must NOT show misleading "Уровень непроходим" text',
  );
  assert.equal(
    passabilitySrc.includes('Уровень непроходим'),
    false,
    'platformerPassability must NOT label a level "Уровень непроходим"',
  );
  assert.equal(
    balanceSrc.includes('Может быть непроходимо'),
    false,
    'balanceCheck must NOT label a level "Может быть непроходимо"',
  );
  assert.equal(editorSrc.includes('jumpHeightTiles'), false, 'No jumpHeightTiles UI math');
  assert.equal(editorSrc.includes('jumpReachTiles'), false, 'No jumpReachTiles UI math');
  assert.equal(editorSrc.includes('Прыжок: ~'), false, 'No technical jump arc readout');
});

test('Stage 2 Playtest Route Check: Lesson 2 solution hints vs Lesson 3 neutral notification', () => {
  const starterMap = buildStarterManualPlatformerTilemap('forest', 'easy');
  const starterReport = analyzePlatformerPassability(starterMap);
  assert.equal(starterReport.status, 'unpassable');
  assert.equal(starterReport.portalReachable, false);
  assert.equal(buildPlaytestRouteFeedback(starterReport, true).hasProblem, true);

  const unpassableMap = {
    cols: 30,
    rows: 12,
    tileSize: 45,
    spawn: { col: 2, row: 9 },
    portal: { col: 16, row: 9 },
    moveSpeedPxSec: 265,
    jumpVelocityPxSec: 720,
    cells: [
      ...[0, 1, 2, 3, 4].map((col) => ({
        col,
        row: 10,
        ref: 'preset:tile:grass',
        category: 'surface' as const,
        kind: 'solid' as const,
      })),
      ...[14, 15, 16, 17, 18].map((col) => ({
        col,
        row: 10,
        ref: 'preset:tile:grass',
        category: 'surface' as const,
        kind: 'solid' as const,
      })),
    ],
  };
  const report = analyzePlatformerPassability(unpassableMap);

  assert.equal(report.status, 'unpassable');
  assert.ok(report.problemCells.length > 0, 'Unpassable gap has problemCells');
  for (const issue of report.issues) {
    assert.equal(
      /\(прыжок:\s*\d|шириной\s+\d+\s+кл/i.test(issue),
      false,
      `Issue text must not expose jump-arc math: ${issue}`,
    );
  }

  const lesson2Dialog = buildPlaytestRouteFeedback(report, true);
  assert.equal(lesson2Dialog.hasProblem, true);
  assert.ok(lesson2Dialog.message.length > 10);
  assert.ok(
    lesson2Dialog.solutionHint && lesson2Dialog.solutionHint.length > 10,
    'Lesson 2 must provide concrete solution hint',
  );

  const lesson3Dialog = buildPlaytestRouteFeedback(report, false);
  assert.equal(lesson3Dialog.hasProblem, true);
  assert.equal(
    lesson3Dialog.solutionHint,
    undefined,
    'Lesson 3 must NOT provide automatic fix instructions',
  );

  // Bridge the gap so route becomes passable
  const bridgedMap = {
    ...unpassableMap,
    cells: [
      ...unpassableMap.cells,
      ...[5, 6, 7, 8, 9, 10, 11, 12, 13].map((col) => ({
        col,
        row: 10,
        ref: 'preset:tile:grass',
        category: 'surface' as const,
        kind: 'solid' as const,
      })),
    ],
  };
  const passReport = analyzePlatformerPassability(bridgedMap);
  assert.equal(passReport.status, 'passable');
  const okFeedback = buildPlaytestRouteFeedback(passReport, true);
  assert.equal(okFeedback.hasProblem, false);
});

test('Stage 2 Editor Contracts: No blocking passability dialogs and SelectedCellInspector present', () => {
  const editorSrc = fs.readFileSync(
    path.resolve('src/components/game-builder/TilemapEditor.tsx'),
    'utf8',
  );
  const inspectorSrc = fs.readFileSync(
    path.resolve('src/components/game-builder/SelectedCellInspector.tsx'),
    'utf8',
  );

  for (const removedToken of [
    'playtest-route-dialog',
    'level-route-tested-banner',
    'level-route-untested-banner',
    'Уровень непроходим',
  ]) {
    assert.equal(
      editorSrc.includes(removedToken),
      false,
      `TilemapEditor must NOT include ${removedToken}`,
    );
  }

  for (const token of [
    'SelectedCellInspector',
    'updateCellAtCoordinates',
    'Технические параметры движения',
  ]) {
    assert.equal(editorSrc.includes(token), true, `TilemapEditor must include ${token}`);
  }

  for (const token of [
    'selected-cell-inspector',
    'Тип платформы',
    'Название опасности',
    'Поведение опасности',
    'Технические параметры',
  ]) {
    assert.equal(
      inspectorSrc.includes(token),
      true,
      `SelectedCellInspector must include ${token}`,
    );
  }
});

test('Stage 2 Contextual Cell Properties: per-cell isolation, 7 platform types, hazard fields & persistence', () => {
  assert.deepEqual(
    PLATFORM_BEHAVIOR_OPTIONS.map((o) => o.type),
    ['normal', 'moving', 'breakable', 'disappearing', 'slippery', 'sticky', 'bouncy'],
  );
  assert.ok(HAZARD_BEHAVIOR_OPTIONS.some((o) => o.type === 'bomb'));
  assert.ok(HAZARD_BEHAVIOR_OPTIONS.some((o) => o.type === 'falling_meteor'));
  assert.ok(HAZARD_BEHAVIOR_OPTIONS.some((o) => o.type === 'rolling_boulder'));

  const movingCfg = buildPlatformConfigForType('moving');
  assert.equal(movingCfg.type, 'moving');
  assert.equal('bounceMultiplier' in movingCfg, false);

  const bouncyCfg = buildPlatformConfigForType('bouncy');
  assert.equal(bouncyCfg.type, 'bouncy');
  assert.equal('distanceCells' in bouncyCfg, false);

  const baseMap = buildStarterManualPlatformerTilemap('forest', 'easy');
  const mapWithPair = {
    ...baseMap,
    cells: [
      ...baseMap.cells,
      {
        col: 8,
        row: 8,
        ref: 'preset:tile:wood',
        category: 'platform' as const,
        kind: 'solid' as const,
      },
      {
        col: 9,
        row: 8,
        ref: 'preset:tile:wood',
        category: 'platform' as const,
        kind: 'solid' as const,
      },
      {
        col: 10,
        row: 9,
        ref: 'preset:obs:forest-bomb',
        category: 'object' as const,
        kind: 'hazard' as const,
      },
      {
        col: 11,
        row: 9,
        ref: 'preset:obs:forest-bomb',
        category: 'object' as const,
        kind: 'hazard' as const,
      },
    ],
  };

  // Edit ONLY platform at (8, 8) -> (9, 8) must remain 'normal'
  const afterPlatEdit = updateCellAtCoordinates(mapWithPair, 8, 8, (c) => ({
    ...c,
    platformConfig: {
      ...buildPlatformConfigForType('moving'),
      direction: 'horizontal',
      distanceCells: 4,
    },
  }));
  const cell8 = afterPlatEdit.cells.find((c) => c.col === 8 && c.row === 8)!;
  const cell9 = afterPlatEdit.cells.find((c) => c.col === 9 && c.row === 8)!;
  assert.equal(resolveCellPlatformConfig(cell8).type, 'moving');
  assert.equal(resolveCellPlatformConfig(cell8).distanceCells, 4);
  assert.equal(resolveCellPlatformConfig(cell9).type, 'normal');

  // Edit ONLY hazard at (10, 9) -> (11, 9) must stay untouched
  const afterHazardEdit = updateCellAtCoordinates(afterPlatEdit, 10, 9, (c) => ({
    ...c,
    hazardConfig: {
      ...buildHazardConfigForType('bomb', resolveCellHazardConfig(c, 'Лесная бомба')),
      name: 'Моя мега-бомба',
      blastRadiusCells: 3.5,
      fuseSeconds: 2.4,
      fuseSec: 2.4,
    },
  }));
  const haz10 = afterHazardEdit.cells.find((c) => c.col === 10 && c.row === 9)!;
  const haz11 = afterHazardEdit.cells.find((c) => c.col === 11 && c.row === 9)!;
  assert.equal(haz10.hazardConfig?.name, 'Моя мега-бомба');
  assert.equal(haz10.hazardConfig?.blastRadiusCells, 3.5);
  assert.equal(haz11.hazardConfig, undefined);

  // Verify roundtrip persistence through normalizeLoadedProject
  const proj = createNewProject('Алиса', 'Тестова');
  assert.equal(proj.runnerGame.lives, 3);
  assert.equal(proj.runnerGame.gameRules?.timerMode, 'off');

  proj.runnerGame.levels[0] = {
    ...proj.runnerGame.levels[0],
    gameplayMode: 'platformer',
    tilemap: afterHazardEdit,
  };
  const reloaded = normalizeLoadedProject(JSON.parse(JSON.stringify(proj)));
  const reloadedMap = reloaded.runnerGame.levels[0].tilemap!;
  const rCell8 = reloadedMap.cells.find((c) => c.col === 8 && c.row === 8)!;
  const rHaz10 = reloadedMap.cells.find((c) => c.col === 10 && c.row === 9)!;
  assert.equal(rCell8.platformConfig?.type, 'moving');
  assert.equal(rCell8.platformConfig?.distanceCells, 4);
  assert.equal(rHaz10.hazardConfig?.name, 'Моя мега-бомба');
  assert.equal(rHaz10.hazardConfig?.blastRadiusCells, 3.5);
});
