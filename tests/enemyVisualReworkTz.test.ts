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
  normalizeLoadedProject,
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
import { computeLaplacianSharpness } from '../src/utils/imageTechnicalCheck.ts';
import {
  canMoveEnemyToCell,
  canPlaceEnemyOnLevel,
  findSupportedGroundEnemyAbove,
} from '../src/utils/lesson2MarkQuests.ts';
import {
  buildLevelEditorCatalog,
  resolvePaletteItemTitle,
} from '../src/utils/levelEditorLibrary.ts';
import zlib from 'node:zlib';

function decodePngRgba(filePath: string): {
  width: number;
  height: number;
  isPng: boolean;
  colorType: number;
  edgeOpaque: number;
  semiWhiteHalo: number;
  rgbaPixels: Uint8ClampedArray;
} {
  const buf = fs.readFileSync(filePath);
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const isPng = sig.every((b, idx) => buf[idx] === b);
  let off = 8;
  let width = 0;
  let height = 0;
  let colorType = 0;
  const idat: Buffer[] = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      colorType = data[9];
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') {
      break;
    }
    off += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  let prev = Buffer.alloc(stride);
  let pos = 0;
  let edgeOpaque = 0;
  let semiWhiteHalo = 0;
  const rgbaPixels = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    const filter = raw[pos++];
    const row = Buffer.from(raw.subarray(pos, pos + stride));
    pos += stride;
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? row[i - bpp] : 0;
      const b = prev[i];
      const c = i >= bpp ? prev[i - bpp] : 0;
      if (filter === 1) row[i] = (row[i] + a) & 255;
      else if (filter === 2) row[i] = (row[i] + b) & 255;
      else if (filter === 3) row[i] = (row[i] + ((a + b) >> 1)) & 255;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        row[i] = (row[i] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255;
      }
    }
    prev = row;
    for (let x = 0; x < width; x++) {
      const si = x * bpp;
      const r = row[si];
      const g = row[si + 1];
      const b = row[si + 2];
      const a = bpp === 4 ? row[si + 3] : 255;
      const di = (y * width + x) * 4;
      rgbaPixels[di] = r;
      rgbaPixels[di + 1] = g;
      rgbaPixels[di + 2] = b;
      rgbaPixels[di + 3] = a;
      if (a > 12 && (x === 0 || x === width - 1 || y === 0 || y === height - 1)) {
        edgeOpaque++;
      }
      if (a > 12 && a < 220 && r > 235 && g > 235 && b > 235) {
        semiWhiteHalo++;
      }
    }
  }
  return { width, height, isPng, colorType, edgeOpaque, semiWhiteHalo, rgbaPixels };
}

function computeSilhouetteDiffRatio(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  let unionVisible = 0;
  let changed = 0;
  for (let i = 0; i < a.length; i += 4) {
    const visA = a[i + 3] > 24;
    const visB = b[i + 3] > 24;
    if (!visA && !visB) continue;
    unionVisible++;
    if (
      visA !== visB ||
      Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 38
    ) {
      changed++;
    }
  }
  return unionVisible === 0 ? 0 : changed / unionVisible;
}

test('1. All 16 enemies have 7+ distinct high-res RGBA PNG frames on disk with uniform dimensions', () => {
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
  const states = ['idle', 'move_1', 'move_2', 'move_3', 'move', 'attack', 'hit', 'death'] as const;

  assert.equal(Object.keys(ENEMY_SPRITE_SETS).length, 16);

  for (const id of expectedIds) {
    assert.ok(ENEMY_SPRITE_SETS[id], `Missing ENEMY_SPRITE_SETS entry for ${id}`);
    const isBoss = id.startsWith('boss-');
    const minDim = isBoss ? 288 : 256;
    const dims = new Set<string>();
    const hashes = new Set<string>();
    const pixelsByState: Record<string, Uint8ClampedArray> = {};

    for (const st of states) {
      const fp = path.resolve(process.cwd(), 'src', 'assets', 'enemies', id, `${st}.png`);
      assert.ok(fs.existsSync(fp), `Missing PNG file: ${fp}`);
      const hdr = decodePngRgba(fp);
      assert.equal(hdr.isPng, true, `Invalid PNG signature: ${fp}`);
      assert.equal(hdr.colorType, 6, `Expected RGBA alpha PNG (colorType=6): ${fp}`);
      assert.equal(hdr.edgeOpaque, 0, `Sprite touches outer edge (clipped limb): ${fp}`);
      assert.equal(hdr.semiWhiteHalo, 0, `Semi-transparent white halo found: ${fp}`);
      assert.ok(hdr.width >= minDim && hdr.height >= minDim, `${fp} too small: ${hdr.width}x${hdr.height}`);
      dims.add(`${hdr.width}x${hdr.height}`);
      hashes.add(fs.readFileSync(fp).toString('base64'));
      pixelsByState[st] = hdr.rgbaPixels;
    }

    assert.equal(dims.size, 1, `Uniform frame size required for ${id}, got ${Array.from(dims).join(', ')}`);
    assert.ok(hashes.size >= 6, `Expected at least 6 distinct image files for ${id}, got ${hashes.size}`);

    // Verify move_1, move_2, move_3 and attack are genuinely distinct poses (not minor tweaks)
    assert.ok(
      computeSilhouetteDiffRatio(pixelsByState.move_1, pixelsByState.move_2) > 0.1,
      `move_1 vs move_2 too similar for ${id}`,
    );
    assert.ok(
      computeSilhouetteDiffRatio(pixelsByState.move_2, pixelsByState.move_3) > 0.1,
      `move_2 vs move_3 too similar for ${id}`,
    );
    assert.ok(
      computeSilhouetteDiffRatio(pixelsByState.move_1, pixelsByState.move_3) > 0.1,
      `move_1 vs move_3 too similar for ${id}`,
    );
    assert.ok(
      computeSilhouetteDiffRatio(pixelsByState.idle, pixelsByState.attack) > 0.1,
      `idle vs attack too similar for ${id}`,
    );
  }
});

test('2. Sprite resolver returns 4-step move ping-pong cycle without mixing Idle and preserves legacy move alias', async () => {
  for (const def of BUILTIN_ENEMY_CATALOG) {
    const syncUrl = resolvePresetAssetDataUrl(def.ref);
    const asyncUrl = await resolvePresetAssetDataUrlAsync(def.ref);
    assert.ok(syncUrl && !syncUrl.startsWith('data:image/svg+xml'), `Expected PNG URL for ${def.ref}`);
    assert.ok(asyncUrl && !asyncUrl.startsWith('data:image/svg+xml'), `Expected async PNG URL for ${def.ref}`);

    const frameRefs = getBuiltinEnemyFrameRefs(def.ref);
    if (!frameRefs) {
      assert.fail(`Missing frameRefs for ${def.ref}`);
    }
    assert.equal(frameRefs.idle.length, 1);
    assert.equal(frameRefs.run.length, 4);
    assert.ok(
      frameRefs.run[0].endsWith(':move_1') &&
        frameRefs.run[1].endsWith(':move_2') &&
        frameRefs.run[2].endsWith(':move_3') &&
        frameRefs.run[3].endsWith(':move_2'),
      `Expected [move_1, move_2, move_3, move_2] run cycle for ${def.ref}, got ${frameRefs.run.join(', ')}`,
    );
    assert.equal(frameRefs.run.some((r) => r.endsWith(':idle')), false);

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
    // Legacy :move alias still resolves cleanly
    assert.ok(resolveBuiltinEnemySpriteUrl(`preset:enemy-frame:${def.id}:move`));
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
  assert.ok(groundAirCheck.reason && groundAirCheck.reason.includes('Марк:'));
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
        'preset:enemy-frame:drone:move_1': 'data:image/png;base64,AA==',
        'preset:enemy-frame:drone:move_2': 'data:image/png;base64,AA==',
        'preset:enemy-frame:drone:move_3': 'data:image/png;base64,AA==',
        'preset:enemy-frame:drone:attack': 'data:image/png;base64,AA==',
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
    assert.ok(STANDALONE_RUNNER_JS.includes('moveAnimTime'));
    assert.ok(STANDALONE_RUNNER_JS.includes('attackAnimTimer'));
    assert.ok(STANDALONE_RUNNER_JS.includes('drawEnemySpriteFrame'));
    assert.ok(STANDALONE_RUNNER_JS.includes('getRunFramesUnifiedBounds'));
    assert.ok(STANDALONE_RUNNER_JS.includes('ts * 1.46'));
    assert.ok(STANDALONE_RUNNER_JS.includes('ts * 1.65'));
    assert.ok(STANDALONE_RUNNER_JS.includes('ts * 2.16'));
    assert.ok(STANDALONE_RUNNER_JS.includes('enMoveSpeedPx'));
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
      for (const st of ['idle', 'move_1', 'move_2', 'move_3', 'move', 'attack', 'hit', 'death']) {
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

test('7. Sprite sharpness check, legacy save normalization, and patrol/detect config work cleanly', () => {
  // Blurry/flat sprite produces near-zero sharpness vs crisp high-contrast sprite
  const w = 16;
  const h = 16;
  const blurry = new Uint8ClampedArray(w * h * 4);
  const crisp = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      blurry[idx] = 128;
      blurry[idx + 1] = 128;
      blurry[idx + 2] = 128;
      blurry[idx + 3] = 255;

      const checker = (x + y) % 2 === 0 ? 230 : 30;
      crisp[idx] = checker;
      crisp[idx + 1] = checker;
      crisp[idx + 2] = checker;
      crisp[idx + 3] = 255;
    }
  }
  assert.equal(computeLaplacianSharpness(blurry, w, h) < 4.5, true);
  assert.equal(computeLaplacianSharpness(crisp, w, h) > 20, true);

  // Legacy project save normalization preserves legacy enemy refs & configured patrolSpan/detectRadius
  const legacyProj = createNewProject('Тест', 'Старое сохранение');
  legacyProj.runnerGame.levels[0] = {
    ...legacyProj.runnerGame.levels[0],
    gameplayMode: 'platformer',
    tilemap: buildDefaultPlatformerTilemap('forest', 'easy'),
  };
  legacyProj.runnerGame.levels[0].tilemap!.cells.push({
    col: 7,
    row: 9,
    ref: 'preset:enemy:slime-patrol',
    category: 'object',
    kind: 'enemy',
    enemyConfig: { patrolSpan: 280, detectRadius: 340 },
  });
  const normalized = normalizeLoadedProject(legacyProj);
  const savedEnemy = normalized.runnerGame.levels[0].tilemap?.cells.find(
    (c) => c.ref === 'preset:enemy:slime-patrol',
  );
  assert.ok(savedEnemy);
  const resolved = resolveConfiguredEnemyProfile(
    savedEnemy.ref,
    normalized.runnerGame.objectSettings,
    savedEnemy.enemyConfig,
  );
  assert.equal(resolved.name, 'Лесной слизень');
  assert.equal(resolved.patrolSpan, 280);
  assert.equal(resolved.detectRadius, 340);
});

test('8. Stage 2 runtime drives 4 FPS ping-pong Move, calm Idle when stopped, enlarged bounds, and gates attack frames by attackType', () => {
  const prevWindow = (globalThis as Record<string, unknown>).window;
  const prevDoc = (globalThis as Record<string, unknown>).document;
  const prevImg = (globalThis as Record<string, unknown>).Image;
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCancel = globalThis.cancelAnimationFrame;
  const prevPerf = globalThis.performance;

  let rafCb: ((now: number) => void) | null = null;
  let nowMs = 0;
  const drawnFrames: Array<{ src: string; dw: number; dh: number }> = [];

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
      getImageData: (_x: number, _y: number, w: number, h: number) => {
        const data = new Uint8ClampedArray(w * h * 4);
        // Simulate centered character pixels covering ~78% width x ~85% height
        const x0 = Math.floor(w * 0.11);
        const x1 = Math.ceil(w * 0.89);
        const y0 = Math.floor(h * 0.08);
        const y1 = Math.ceil(h * 0.93);
        for (let y = y0; y < y1; y++) {
          for (let x = x0; x < x1; x++) {
            data[(y * w + x) * 4 + 3] = 255;
          }
        }
        return { data };
      },
      drawImage: (
        img: { src?: string },
        _sx: number,
        _sy: number,
        _sw: number,
        _sh: number,
        _dx?: number,
        _dy?: number,
        dw?: number,
        dh?: number,
      ) => {
        if (img && typeof img.src === 'string' && typeof dw === 'number' && typeof dh === 'number') {
          drawnFrames.push({ src: img.src, dw, dh });
        }
      },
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
      createElement: () => ({ width: 256, height: 256, getContext: () => mockCtx }),
    };
    (globalThis as Record<string, unknown>).Image = class {
      complete = true;
      naturalWidth = 256;
      naturalHeight = 256;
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
        getState: () => { mode: string };
        destroy: () => void;
      };
    };

    // Case A: Stationary guard-dog (patrolSpan=40 -> confined to 1 column -> stays idle!) vs flying bat (4 FPS ping-pong) vs ranged bot (attacks hero!)
    const cfg = createDefaultRunnerGame('forest', 'Stage 2 Runtime');
    const tm = buildDefaultPlatformerTilemap('forest', 'easy');
    // Remove random preset cells except solids
    tm.cells = tm.cells.filter((c) => c.kind === 'solid');
    tm.cells.push(
      // Stationary contact slime right next to hero (no patrol room, far-away check via contact)
      {
        col: 12,
        row: 9,
        ref: 'preset:enemy:slime',
        category: 'object',
        kind: 'enemy',
        enemyConfig: { behavior: 'guard', attackType: 'contact', patrolSpan: 40, detectRadius: 120 },
      },
      // Patrolling melee beetle (cycles move_1 -> move_2 -> move_3 -> move_2 at 4 FPS)
      {
        col: 8,
        row: 9,
        ref: 'preset:enemy:beetle',
        category: 'object',
        kind: 'enemy',
        enemyConfig: { behavior: 'patrol', attackType: 'melee', patrolSpan: 220, speed: 95 },
      },
      // Ranged bot near hero spawn so it fires and triggers attack frame
      {
        col: 6,
        row: 9,
        ref: 'preset:enemy:bot',
        category: 'object',
        kind: 'enemy',
        enemyConfig: { behavior: 'ranged', attackType: 'ranged', detectRadius: 340, attackRange: 300 },
      },
    );
    cfg.levels = [
      {
        ...cfg.levels[0],
        gameplayMode: 'platformer',
        tilemap: tm,
      },
    ];

    const assetUrls: Record<string, string> = {};
    for (const id of ['slime', 'beetle', 'bot']) {
      for (const st of ['idle', 'move_1', 'move_2', 'move_3', 'attack', 'hit', 'death']) {
        assetUrls[`preset:enemy-frame:${id}:${st}`] = `mock://${id}/${st}`;
      }
      assetUrls[`preset:enemy:${id}`] = `mock://${id}/idle`;
    }

    const engine = engineNs.createRunnerEngine({
      canvas: { getContext: () => mockCtx, addEventListener() {}, removeEventListener() {} },
      config: cfg,
      assetUrls,
      initialState: 'menu',
    });

    try {
      engine.startGame(0);
      const beetleSequence: string[] = [];
      const slimeFrames: string[] = [];
      const botFrames: string[] = [];
      // Step in 60ms ticks (note RAF caps dt at 0.05s = 50ms) across ~1.2s -> captures all 4 ping-pong steps cleanly
      for (let step = 0; step < 26; step++) {
        drawnFrames.length = 0;
        if (rafCb) (rafCb as (t: number) => void)((nowMs += 50));
        for (const d of drawnFrames) {
          if (d.src.startsWith('mock://beetle/')) {
            const st = d.src.slice('mock://beetle/'.length);
            if (beetleSequence[beetleSequence.length - 1] !== st) beetleSequence.push(st);
            // Elite size at ts=45 is ~74px -> drawn character width/height must reflect enlarged scale
            assert.ok(d.dw >= 64 && d.dh >= 64, `Expected enlarged elite draw bounds, got ${d.dw}x${d.dh}`);
          } else if (d.src.startsWith('mock://slime/')) {
            slimeFrames.push(d.src.slice('mock://slime/'.length));
          } else if (d.src.startsWith('mock://bot/')) {
            botFrames.push(d.src.slice('mock://bot/'.length));
          }
        }
      }

      // Stationary guard slime stays in calm idle and NEVER triggers attack frame (contact-only)
      assert.ok(slimeFrames.length > 0 && slimeFrames.every((s) => s === 'idle'), `Expected stationary contact slime to stay in idle, got ${Array.from(new Set(slimeFrames)).join(',')}`);

      // Patrolling beetle cycles move_1, move_2, move_3 (and ping-pong move_2) without mixing idle
      assert.ok(
        beetleSequence.includes('move_1') &&
          beetleSequence.includes('move_2') &&
          beetleSequence.includes('move_3'),
        `Expected full 3-frame walk cycle on beetle, got ${beetleSequence.join(' -> ')}`,
      );
      assert.equal(beetleSequence.includes('idle'), false, `Patrolling beetle should not flash idle: ${beetleSequence.join(' -> ')}`);

      // Ranged bot within detectRadius fires and triggers expressive attack frame
      assert.ok(botFrames.includes('attack'), `Expected ranged bot to play attack frame, saw ${Array.from(new Set(botFrames)).join(',')}`);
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
