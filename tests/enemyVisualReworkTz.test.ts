import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import {
  resolvePresetAssetDataUrl,
  resolvePresetAssetDataUrlAsync,
} from '../src/assets/starterLibrary.ts';
import { STANDALONE_RUNNER_JS } from '../src/engine/runnerRuntimeScript.ts';
import { buildStandaloneGameHtml } from '../src/storage/htmlExport.ts';
import {
  buildDefaultPlatformerTilemap,
  createDefaultRunnerGame,
  createNewProject,
} from '../src/storage/projectFactory.ts';
import {
  BUILTIN_ENEMY_CATALOG,
  ENEMY_MOVEMENT_LABELS,
  getEnemyCapabilities,
  getEnemyMovementType,
  resolveConfiguredEnemyProfile,
} from '../src/utils/enemyCatalog.ts';
import {
  ENEMY_SPRITE_SETS,
  getBuiltinEnemyFrameRefs,
  resolveBuiltinEnemySpriteUrl,
  resolveCanonicalEnemyRef,
} from '../src/utils/enemySprites.ts';
import {
  canMoveEnemyToCell,
  canPlaceEnemyOnLevel,
  findSupportedGroundEnemyAbove,
} from '../src/utils/lesson2MarkQuests.ts';
import {
  buildLevelEditorCatalog,
  resolvePaletteItemTitle,
} from '../src/utils/levelEditorLibrary.ts';

function readPngHeader(filePath: string): { width: number; height: number; isPng: boolean } {
  const buf = fs.readFileSync(filePath);
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const isPng = sig.every((b, idx) => buf[idx] === b);
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  return { width, height, isPng };
}

test('1. All 16 enemies have 5 high-res RGBA PNG sprite states on disk with uniform dimensions', () => {
  const expectedIds = [
    'bat',
    'beetle',
    'boss-cyberlord',
    'boss-forest',
    'boss-titan',
    'bot',
    'crab',
    'drone',
    'forest-monster',
    'ghost',
    'golem',
    'guard-dog',
    'mini-dragon',
    'sky-griffin',
    'slime',
    'spark',
  ];
  const states = ['idle', 'move', 'attack', 'hit', 'death'] as const;

  assert.equal(Object.keys(ENEMY_SPRITE_SETS).length, 16);

  for (const id of expectedIds) {
    assert.ok(ENEMY_SPRITE_SETS[id], `Missing ENEMY_SPRITE_SETS entry for ${id}`);
    const isBoss = id.startsWith('boss-');
    const minDim = isBoss ? 288 : 256;
    const dims = new Set<string>();
    const hashes = new Set<string>();

    for (const st of states) {
      const fp = path.resolve(process.cwd(), 'src', 'assets', 'enemies', id, `${st}.png`);
      assert.ok(fs.existsSync(fp), `Missing PNG file: ${fp}`);
      const hdr = readPngHeader(fp);
      assert.equal(hdr.isPng, true, `Invalid PNG signature: ${fp}`);
      assert.ok(hdr.width >= minDim && hdr.height >= minDim, `${fp} too small: ${hdr.width}x${hdr.height}`);
      dims.add(`${hdr.width}x${hdr.height}`);
      hashes.add(fs.readFileSync(fp).toString('base64'));
    }

    assert.equal(dims.size, 1, `Uniform frame size required for ${id}, got ${Array.from(dims).join(', ')}`);
    assert.ok(hashes.size >= 3, `Expected distinct animation frames for ${id}, got ${hashes.size}`);
  }
});

test('2. Sprite resolver & aliases return PNG assets for all enemies and animation states', async () => {
  for (const def of BUILTIN_ENEMY_CATALOG) {
    const syncUrl = resolvePresetAssetDataUrl(def.ref);
    const asyncUrl = await resolvePresetAssetDataUrlAsync(def.ref);
    assert.ok(syncUrl && !syncUrl.startsWith('data:image/svg+xml'), `Expected PNG URL for ${def.ref}`);
    assert.ok(asyncUrl && !asyncUrl.startsWith('data:image/svg+xml'), `Expected async PNG URL for ${def.ref}`);

    const frameRefs = getBuiltinEnemyFrameRefs(def.ref);
    if (!frameRefs) {
      assert.fail(`Missing frameRefs for ${def.ref}`);
    }
    for (const st of ['idle', 'run', 'attack', 'hit', 'death'] as const) {
      const refs: string[] = frameRefs[st];
      assert.ok(Array.isArray(refs) && refs.length > 0, `Missing ${st} frame refs for ${def.ref}`);
      for (const fRef of refs) {
        assert.ok(fRef.startsWith('preset:enemy-frame:'), `Unexpected frame ref ${fRef}`);
        const frameUrl = resolveBuiltinEnemySpriteUrl(fRef);
        assert.ok(frameUrl, `Missing resolved sprite URL for ${fRef}`);
        assert.equal(resolvePresetAssetDataUrl(fRef), frameUrl);
      }
    }
  }

  assert.equal(resolveCanonicalEnemyRef('preset:enemy:slime-patrol'), 'preset:enemy:slime');
  assert.equal(resolveCanonicalEnemyRef('preset:enemy:dog'), 'preset:enemy:guard-dog');
  assert.equal(resolveCanonicalEnemyRef('preset:enemy:dragon'), 'preset:enemy:mini-dragon');
  assert.equal(resolveCanonicalEnemyRef('preset:enemy:forest'), 'preset:enemy:forest-monster');
  assert.equal(resolveCanonicalEnemyRef('preset:enemy:griffin'), 'preset:enemy:sky-griffin');
  assert.equal(resolvePaletteItemTitle('preset:enemy:slime-patrol'), 'Лесной слизень');
  assert.equal(resolvePaletteItemTitle('preset:enemy:guard-dog'), 'Злая механическая собака');
});

test('3. Enemy catalog & editor library include new characters, distinct Golem/Titan, and movement categories', () => {
  assert.equal(BUILTIN_ENEMY_CATALOG.length, 16);
  const forestMonster = BUILTIN_ENEMY_CATALOG.find((e) => e.id === 'forest-monster');
  const skyGriffin = BUILTIN_ENEMY_CATALOG.find((e) => e.id === 'sky-griffin');
  const guardDog = BUILTIN_ENEMY_CATALOG.find((e) => e.id === 'guard-dog');
  const golem = BUILTIN_ENEMY_CATALOG.find((e) => e.id === 'golem');
  const titan = BUILTIN_ENEMY_CATALOG.find((e) => e.id === 'boss-titan');
  const drone = BUILTIN_ENEMY_CATALOG.find((e) => e.id === 'drone');

  assert.ok(forestMonster && forestMonster.movementType === 'ground' && !forestMonster.canFly);
  assert.ok(skyGriffin && skyGriffin.movementType === 'air' && skyGriffin.canFly);
  assert.ok(guardDog && guardDog.title === 'Злая механическая собака');
  assert.ok(drone && drone.canFly && drone.movementType === 'air');
  assert.ok(golem && titan && golem.movementType === 'ground' && titan.movementType === 'boss');
  assert.notEqual(golem.title, titan.title);
  assert.notEqual(
    resolveConfiguredEnemyProfile('preset:enemy:golem').name,
    resolveConfiguredEnemyProfile('preset:enemy:boss-titan').name,
  );

  assert.equal(getEnemyMovementType('preset:enemy:bat'), 'air');
  assert.equal(getEnemyMovementType('preset:enemy:drone'), 'air');
  assert.equal(getEnemyMovementType('preset:enemy:slime'), 'ground');
  assert.equal(getEnemyMovementType('preset:enemy:boss-forest'), 'boss');
  assert.equal(ENEMY_MOVEMENT_LABELS.ground, 'Наземные');
  assert.equal(ENEMY_MOVEMENT_LABELS.air, 'Воздушные');
  assert.equal(ENEMY_MOVEMENT_LABELS.boss, 'Боссы');

  const allCatalog = buildLevelEditorCatalog({
    themeId: 'forest',
    showAllWorlds: true,
    assets: [],
  });
  assert.equal(allCatalog.enemies.length, 16);
  for (const item of allCatalog.enemies) {
    assert.ok(
      item.enemyMovementType === 'ground' ||
        item.enemyMovementType === 'air' ||
        item.enemyMovementType === 'boss',
      `Missing movement category for ${item.ref}`,
    );
    assert.ok(item.tooltipText && item.tooltipText.includes('Размещение:'));
  }

  // World filter still excludes drone in forest when showAllWorlds=false
  const forestCatalog = buildLevelEditorCatalog({
    themeId: 'forest',
    showAllWorlds: false,
    assets: [],
  });
  assert.equal(forestCatalog.enemies.some((e) => e.ref === 'preset:enemy:drone'), false);
  assert.equal(forestCatalog.enemies.some((e) => e.ref === 'preset:enemy:forest-monster'), true);
  assert.equal(forestCatalog.enemies.some((e) => e.ref === 'preset:enemy:sky-griffin'), true);
});

test('4. Ground vs Air enemy placement & floor-erase protection work across all levels', () => {
  const tm = buildDefaultPlatformerTilemap('forest', 'easy');
  // Remove ground blocks around col 8..10 and row 10 so (8, 6) and (8, 9) are mid-air void
  tm.cells = tm.cells.filter((c) => !(c.col >= 8 && c.col <= 10 && c.row === 10));

  // Ground enemy & boss cannot be placed in empty air on Level 1 or Level 2
  const groundAirCheck = canPlaceEnemyOnLevel(tm, [8], 6, {
    levelIndex: 1,
    isLesson2: false,
    enemyRef: 'preset:enemy:slime',
  });
  assert.equal(groundAirCheck.allowed, false);
  assert.ok(groundAirCheck.reason && groundAirCheck.reason.includes('платформ'));

  const bossAirCheck = canPlaceEnemyOnLevel(tm, [8], 6, {
    levelIndex: 2,
    isLesson2: false,
    enemyRef: 'preset:enemy:boss-titan',
  });
  assert.equal(bossAirCheck.allowed, false);

  // Ground enemy CAN be placed on solid platform at col 5, row 9 (solid at col 5, row 10)
  const groundOk = canPlaceEnemyOnLevel(tm, [5], 9, {
    levelIndex: 0,
    isLesson2: true,
    enemyRef: 'preset:enemy:forest-monster',
  });
  assert.equal(groundOk.allowed, true);

  // Ground enemy CANNOT be placed directly inside a solid block
  const insideSolid = canPlaceEnemyOnLevel(tm, [5], 10, {
    levelIndex: 1,
    isLesson2: false,
    enemyRef: 'preset:enemy:golem',
  });
  assert.equal(insideSolid.allowed, false);

  // Flying enemies CAN be placed in open mid-air (and above platforms)
  for (const flyerRef of [
    'preset:enemy:bat',
    'preset:enemy:drone',
    'preset:enemy:ghost',
    'preset:enemy:mini-dragon',
    'preset:enemy:sky-griffin',
  ]) {
    assert.equal(getEnemyCapabilities(flyerRef).canFly, true);
    const flyAirOk = canPlaceEnemyOnLevel(tm, [8], 6, {
      levelIndex: 1,
      isLesson2: false,
      enemyRef: flyerRef,
    });
    assert.equal(flyAirOk.allowed, true, `Expected ${flyerRef} to be allowed in mid-air`);
  }

  // Moving a ground enemy over void is blocked; moving a flying enemy into air is allowed
  tm.cells.push(
    { col: 5, row: 9, ref: 'preset:enemy:guard-dog', category: 'object', kind: 'enemy' },
    { col: 6, row: 6, ref: 'preset:enemy:sky-griffin', category: 'object', kind: 'enemy' },
  );
  const moveGroundToVoid = canMoveEnemyToCell(tm, 5, 9, 8, 6, {
    levelIndex: 1,
    isLesson2: false,
  });
  assert.equal(moveGroundToVoid.allowed, false);

  const moveFlyerToAir = canMoveEnemyToCell(tm, 6, 6, 8, 5, {
    levelIndex: 1,
    isLesson2: false,
  });
  assert.equal(moveFlyerToAir.allowed, true);

  // Floor protection: erasing solid block (5, 10) underneath ground enemy (5, 9) is flagged!
  const supported = findSupportedGroundEnemyAbove(tm, 5, 10);
  assert.ok(supported && supported.ref === 'preset:enemy:guard-dog');

  // If a flyer sits above a solid block at (4, 9), removing (4, 10) is NOT blocked
  tm.cells.push({ col: 4, row: 9, ref: 'preset:enemy:bat', category: 'object', kind: 'enemy' });
  assert.equal(findSupportedGroundEnemyAbove(tm, 4, 10), null);
});

test('5. Runtime engine sets up presetFrames, drone.canFly, new enemies, and dying/death state animation', () => {
  const prevWindow = (globalThis as Record<string, unknown>).window;
  const prevDoc = (globalThis as Record<string, unknown>).document;
  const prevImg = (globalThis as Record<string, unknown>).Image;
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCancel = globalThis.cancelAnimationFrame;
  const prevPerf = globalThis.performance;

  let rafCb: ((now: number) => void) | null = null;
  let nowMs = 0;
  const mockCtx = new Proxy(
    {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      font: '',
      textAlign: 'left',
      globalAlpha: 1,
      createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }),
      measureText: (t: string) => ({ width: String(t || '').length * 10 }),
      getImageData: (_x: number, _y: number, w: number, h: number) => ({
        data: new Uint8ClampedArray(w * h * 4),
      }),
    },
    {
      get(target, prop) {
        if (prop in target) return (target as Record<PropertyKey, unknown>)[prop];
        return () => {};
      },
    },
  );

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
        startGame: (idx?: number) => void;
        attack: () => void;
        getState: () => { mode: string };
        destroy: () => void;
      };
    };

    const cfg = createDefaultRunnerGame('forest', 'Enemy Rework Runtime');
    const tm = buildDefaultPlatformerTilemap('forest', 'easy');
    tm.cells.push(
      { col: 7, row: 7, ref: 'preset:enemy:drone', category: 'object', kind: 'enemy' },
      { col: 8, row: 9, ref: 'preset:enemy:forest-monster', category: 'object', kind: 'enemy' },
      { col: 9, row: 6, ref: 'preset:enemy:sky-griffin', category: 'object', kind: 'enemy' },
    );
    cfg.levels = [
      {
        ...cfg.levels[0],
        gameplayMode: 'platformer',
        tilemap: tm,
        enemyRefs: [
          'preset:enemy:drone',
          'preset:enemy:forest-monster',
          'preset:enemy:sky-griffin',
        ],
      },
    ];

    const engine = engineNs.createRunnerEngine({
      canvas: { getContext: () => mockCtx, addEventListener() {}, removeEventListener() {} },
      config: cfg,
      assetUrls: {
        'preset:enemy-frame:drone:idle': 'data:image/png;base64,AA==',
        'preset:enemy-frame:drone:move': 'data:image/png;base64,AA==',
        'preset:enemy-frame:forest-monster:idle': 'data:image/png;base64,AA==',
        'preset:enemy-frame:sky-griffin:idle': 'data:image/png;base64,AA==',
      },
      initialState: 'menu',
    });

    try {
      engine.startGame(0);
      for (let i = 0; i < 6; i++) {
        if (rafCb) (rafCb as (t: number) => void)((nowMs += 32));
      }
      assert.equal(engine.getState().mode, 'playing');
    } finally {
      engine.destroy();
    }

    assert.ok(STANDALONE_RUNNER_JS.includes("'forest-monster'"));
    assert.ok(STANDALONE_RUNNER_JS.includes("'sky-griffin'"));
    assert.ok(STANDALONE_RUNNER_JS.includes('buildBuiltinPresetFrames'));
    assert.ok(STANDALONE_RUNNER_JS.includes('deathTimer'));
    assert.ok(STANDALONE_RUNNER_JS.includes("drone: { name: 'Патрульный дрон', tier: 'elite', canFly: true"));
  } finally {
    (globalThis as Record<string, unknown>).window = prevWindow;
    (globalThis as Record<string, unknown>).document = prevDoc;
    (globalThis as Record<string, unknown>).Image = prevImg;
    globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCancel;
    globalThis.performance = prevPerf;
  }
});

test('6. Offline HTML Export bundles all 5 enemy PNG animation frames (idle, move, attack, hit, death)', async () => {
  const prevDoc = (globalThis as Record<string, unknown>).document;
  const noop = () => {};
  const gradStub = { addColorStop: noop };
  const mockCtx = new Proxy(
    {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      font: '',
      textAlign: 'left',
      globalAlpha: 1,
      createLinearGradient: () => gradStub,
      createRadialGradient: () => gradStub,
      measureText: () => ({ width: 20 }),
      getImageData: (_x: number, _y: number, w: number, h: number) => ({
        data: new Uint8ClampedArray(w * h * 4),
      }),
    },
    {
      get(target, prop) {
        if (prop in target) return (target as Record<PropertyKey, unknown>)[prop];
        return noop;
      },
    },
  );
  (globalThis as Record<string, unknown>).document = {
    createElement: () => ({
      width: 96,
      height: 96,
      getContext: () => mockCtx,
      toDataURL: () => 'data:image/png;base64,AA==',
    }),
  };

  try {
    const proj = createNewProject('Тест', 'Экспорт Врагов');
    proj.runnerGame.levels[0] = {
      ...proj.runnerGame.levels[0],
      gameplayMode: 'platformer',
      tilemap: buildDefaultPlatformerTilemap('forest', 'easy'),
    };
    proj.runnerGame.levels[0].tilemap!.cells.push(
      { col: 8, row: 9, ref: 'preset:enemy:forest-monster', category: 'object', kind: 'enemy' },
      { col: 10, row: 6, ref: 'preset:enemy:sky-griffin', category: 'object', kind: 'enemy' },
    );

    const exported = await buildStandaloneGameHtml(proj);
    for (const id of ['forest-monster', 'sky-griffin']) {
      assert.ok(exported.html.includes(`preset:enemy:${id}`), `Missing base ref for ${id}`);
      for (const st of ['idle', 'move', 'attack', 'hit', 'death']) {
        assert.ok(
          exported.html.includes(`preset:enemy-frame:${id}:${st}`),
          `Missing exported frame preset:enemy-frame:${id}:${st}`,
        );
      }
    }
  } finally {
    (globalThis as Record<string, unknown>).document = prevDoc;
  }
});
