import assert from 'node:assert/strict';
import test from 'node:test';
import { STANDALONE_RUNNER_JS } from '../src/engine/runnerRuntimeScript.ts';
import {
  buildDefaultPlatformerTilemap,
  createNewProject,
} from '../src/storage/projectFactory.ts';
import type { TilemapCell } from '../src/types/project.ts';
import { drawModularTileCell } from '../src/utils/tileRenderer.ts';

interface SimState {
  mode: string;
  playerX: number;
  playerY: number;
  playerVx: number;
  playerVy: number;
  scrollX: number;
  isGrounded: boolean;
  lives: number;
  ridingPlatformId: string | null;
  solidTiles: Array<{
    col: number;
    row: number;
    x: number;
    y: number;
    w: number;
    h: number;
    platformType: string;
    platState: string;
    isSolidActive: boolean;
  }>;
  movingPlatforms: Array<{
    id: string;
    x: number;
    y: number;
    minY: number;
    maxY: number;
    dx: number;
    dy: number;
  }>;
}

function createPhysicsHarness() {
  const listeners: Record<string, Array<(e: unknown) => void>> = {};
  const qCurves: Array<{ cpx: number; cpy: number; x: number; y: number }> = [];

  const mockCtx: Record<string, unknown> = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    globalAlpha: 1,
    imageSmoothingEnabled: true,
    save() {},
    restore() {},
    clearRect() {},
    fillRect() {},
    strokeRect() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo(cpx: number, cpy: number, x: number, y: number) {
      qCurves.push({ cpx, cpy, x, y });
    },
    bezierCurveTo() {},
    arc() {},
    ellipse() {},
    roundRect() {},
    clip() {},
    stroke() {},
    fill() {},
    translate() {},
    scale() {},
    rotate() {},
    drawImage() {},
    fillText() {},
    setLineDash() {},
    measureText: (t: string) => ({ width: String(t || '').length * 8 }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    getImageData: (_x: number, _y: number, w: number, h: number) => ({
      data: new Uint8ClampedArray(Math.max(1, w * h * 4)).fill(255),
    }),
  };

  const mockCanvas: Record<string, unknown> = {
    width: 960,
    height: 540,
    clientWidth: 960,
    clientHeight: 540,
    getContext: () => mockCtx,
    addEventListener(type: string, cb: (e: unknown) => void) {
      listeners[type] = listeners[type] || [];
      listeners[type].push(cb);
    },
    removeEventListener(type: string, cb: (e: unknown) => void) {
      if (listeners[type]) listeners[type] = listeners[type].filter((fn) => fn !== cb);
    },
  };

  let nowMs = 0;
  let rafCallback: ((t: number) => void) | null = null;
  const g = globalThis as Record<string, unknown>;
  const prev = {
    window: g.window,
    document: g.document,
    performance: g.performance,
    requestAnimationFrame: g.requestAnimationFrame,
    cancelAnimationFrame: g.cancelAnimationFrame,
    Image: g.Image,
    addEventListener: g.addEventListener,
    removeEventListener: g.removeEventListener,
    RenderiaRunnerEngine: g.RenderiaRunnerEngine,
  };

  g.window = g;
  g.document = {
    activeElement: mockCanvas,
    createElement: () => ({
      width: 64,
      height: 64,
      getContext: () => mockCtx,
    }),
  };
  g.performance = { now: () => nowMs };
  g.requestAnimationFrame = (cb: (t: number) => void) => {
    rafCallback = cb;
    return 1;
  };
  g.cancelAnimationFrame = () => {
    rafCallback = null;
  };
  g.Image = class MockImage {
    complete = false;
    naturalWidth = 0;
    naturalHeight = 0;
    src = '';
  };
  g.addEventListener = (type: string, cb: (e: unknown) => void) => {
    listeners[type] = listeners[type] || [];
    listeners[type].push(cb);
  };
  g.removeEventListener = (type: string, cb: (e: unknown) => void) => {
    if (listeners[type]) listeners[type] = listeners[type].filter((fn) => fn !== cb);
  };

  const fn = new Function(STANDALONE_RUNNER_JS);
  fn();

  const engineNs = g.RenderiaRunnerEngine as {
    createRunnerEngine: (opts: Record<string, unknown>) => {
      jump: () => void;
      getState: () => SimState;
      destroy: () => void;
    };
  };

  return {
    engineNs,
    mockCanvas,
    mockCtx,
    qCurves,
    stepFrames(count: number, dtMs = 20) {
      for (let i = 0; i < count; i++) {
        nowMs += dtMs;
        if (rafCallback) rafCallback(nowMs);
      }
    },
    dispatchKey(type: 'keydown' | 'keyup', code: string) {
      for (const cb of [...(listeners[type] || [])]) {
        cb({ code, preventDefault() {} });
      }
    },
    restore() {
      g.window = prev.window;
      g.document = prev.document;
      g.performance = prev.performance;
      g.requestAnimationFrame = prev.requestAnimationFrame;
      g.cancelAnimationFrame = prev.cancelAnimationFrame;
      g.Image = prev.Image;
      g.addEventListener = prev.addEventListener;
      g.removeEventListener = prev.removeEventListener;
      g.RenderiaRunnerEngine = prev.RenderiaRunnerEngine;
    },
  };
}

function makeProject(cells: TilemapCell[], spawn: { col: number; row: number }) {
  const proj = createNewProject('Tester', 'Cloud Physics Test');
  const baseMap = buildDefaultPlatformerTilemap('forest');
  proj.runnerGame.levels[0] = {
    ...proj.runnerGame.levels[0],
    gameplayMode: 'platformer',
    tilemap: {
      ...baseMap,
      cols: 40,
      rows: 12,
      tileSize: 45,
      spawn,
      portal: { col: 36, row: 9 },
      cells,
      decorCells: [],
    },
  };
  return proj;
}

test('Cloud regression: static spanCols>1 and moving clouds use stable colHint without shimmer across scroll/motion', () => {
  const sim = createPhysicsHarness();
  try {
    const cells: TilemapCell[] = [
      // Ground so hero can walk horizontally and scroll camera
      ...Array.from({ length: 24 }, (_, c) => ({
        col: c,
        row: 10,
        kind: 'solid' as const,
        category: 'surface' as const,
        ref: 'preset:tile:grass',
      })),
      // Multi-span static cloud
      {
        col: 8,
        row: 6,
        spanCols: 2,
        anchorCol: 8,
        isSpanPart: false,
        kind: 'solid',
        category: 'platform',
        ref: 'preset:tile:set:cloud',
      },
      {
        col: 9,
        row: 6,
        spanCols: 2,
        anchorCol: 8,
        isSpanPart: true,
        kind: 'solid',
        category: 'platform',
        ref: 'preset:tile:set:cloud',
      },
      // Horizontal moving cloud
      {
        col: 12,
        row: 5,
        kind: 'solid',
        category: 'platform',
        ref: 'preset:tile:cloud-moving',
        platformConfig: { type: 'moving', direction: 'right', distanceCells: 4, speedPxSec: 120 },
      },
      {
        col: 13,
        row: 5,
        kind: 'solid',
        category: 'platform',
        ref: 'preset:tile:cloud-moving',
        platformConfig: { type: 'moving', direction: 'right', distanceCells: 4, speedPxSec: 120 },
      },
    ];
    const proj = makeProject(cells, { col: 2, row: 9 });
    const eng = sim.engineNs.createRunnerEngine({
      canvas: sim.mockCanvas,
      config: proj.runnerGame,
      assetUrls: {},
      initialState: 'playing',
    });

    try {
      sim.dispatchKey('keydown', 'ArrowRight');
      const staticCrestLiftsAtCol8: number[] = [];
      for (let i = 0; i < 60; i++) {
        sim.qCurves.length = 0;
        sim.stepFrames(1, 20);
        // Find top rim curves around row 6 (y = 270..273) in first segment
        const row6Curves = sim.qCurves.filter((q) => q.y >= 270 && q.y <= 274);
        if (row6Curves.length > 0) {
          staticCrestLiftsAtCol8.push(Number((row6Curves[0].y - row6Curves[0].cpy).toFixed(2)));
        }
      }
      assert.ok(staticCrestLiftsAtCol8.length >= 20, 'Static spanCols>1 cloud draws modular top crests');
      const uniqueLifts = new Set(staticCrestLiftsAtCol8);
      assert.equal(
        uniqueLifts.size,
        1,
        `Cloud crest geometry must never flip parity while scrolling, got ${[...uniqueLifts].join(', ')}`,
      );
    } finally {
      eng.destroy();
    }

    // Verify drawModularTileCell respects colHint independently of pixel x
    const qA: number[] = [];
    const qB: number[] = [];
    const ctx = sim.mockCtx as unknown as CanvasRenderingContext2D;
    sim.qCurves.length = 0;
    drawModularTileCell(ctx, 100, 100, 45, 45, 'preset:tile:set:cloud', {
      top: false,
      bottom: false,
      left: false,
      right: true,
    }, { drawMovingBadge: false, colHint: 4 });
    qA.push(...sim.qCurves.map((c) => c.cpy));
    sim.qCurves.length = 0;
    drawModularTileCell(ctx, 123, 100, 45, 45, 'preset:tile:set:cloud', {
      top: false,
      bottom: false,
      left: false,
      right: true,
    }, { drawMovingBadge: false, colHint: 4 });
    qB.push(...sim.qCurves.map((c) => c.cpy));
    assert.deepEqual(qA, qB, 'colHint keeps cloud crest lift identical regardless of fractional screen x');
  } finally {
    sim.restore();
  }
});

test('Cloud regression: retyped cloud-moving does not duplicate entities and top-edge vertical cloud stays bounded', () => {
  const sim = createPhysicsHarness();
  try {
    const cells: TilemapCell[] = [
      { col: 2, row: 10, kind: 'solid', category: 'surface', ref: 'preset:tile:grass' },
      // Retyped moving cloud -> normal static block (must NOT create a moving platform!)
      {
        col: 4,
        row: 8,
        kind: 'solid',
        category: 'platform',
        ref: 'preset:tile:cloud-moving',
        platformConfig: { type: 'normal' },
      },
      // Vertical moving cloud near top row 1
      {
        col: 6,
        row: 1,
        kind: 'solid',
        category: 'platform',
        ref: 'preset:tile:cloud-moving',
        platformConfig: { type: 'moving', direction: 'vertical', distanceCells: 3, speedPxSec: 80 },
      },
    ];
    const proj = makeProject(cells, { col: 2, row: 9 });
    const eng = sim.engineNs.createRunnerEngine({
      canvas: sim.mockCanvas,
      config: proj.runnerGame,
      assetUrls: {},
      initialState: 'playing',
    });

    try {
      const st0 = eng.getState();
      assert.equal(st0.solidTiles.length, 2, 'Static grass + retyped normal cloud should both be solidTiles');
      assert.equal(st0.movingPlatforms.length, 1, 'Retyped cloud-moving must NOT spawn duplicate moving platform');
      const topCloud = st0.movingPlatforms[0];
      assert.ok(topCloud.y <= 45, `Top vertical cloud must start at or above placed row (45px), got ${topCloud.y}`);
      for (let i = 0; i < 80; i++) {
        sim.stepFrames(1, 20);
        const cur = eng.getState().movingPlatforms[0];
        assert.ok(cur.y >= 22 && cur.y <= 45.01, `Top vertical cloud y=${cur.y} must never dive below placed row 1 (45px)`);
      }
    } finally {
      eng.destroy();
    }
  } finally {
    sim.restore();
  }
});

test('Physics regression: shoulder-width upward headbonk prevents ceiling clipping and sideways wall teleport', () => {
  const sim = createPhysicsHarness();
  try {
    // Ground at row 10; overhang ceiling block at col 3, row 7 (x=135..180, y=315..360)
    // Hero starts at col 2 (x = 112.5). Walk right until center is ~123 so footRight (123 + 9 = 132 < 135)
    // stays OUTSIDE col 3, while shoulder (123 + 17 = 140 > 135) IS UNDER col 3!
    const cells: TilemapCell[] = [
      { col: 1, row: 10, kind: 'solid', category: 'surface', ref: 'preset:tile:grass' },
      { col: 2, row: 10, kind: 'solid', category: 'surface', ref: 'preset:tile:grass' },
      { col: 3, row: 10, kind: 'solid', category: 'surface', ref: 'preset:tile:grass' },
      { col: 4, row: 10, kind: 'solid', category: 'surface', ref: 'preset:tile:grass' },
      { col: 3, row: 7, kind: 'solid', category: 'platform', ref: 'preset:tile:set:stone' },
    ];
    const proj = makeProject(cells, { col: 2, row: 9 });
    const eng = sim.engineNs.createRunnerEngine({
      canvas: sim.mockCanvas,
      config: proj.runnerGame,
      assetUrls: {},
      initialState: 'playing',
    });

    try {
      sim.stepFrames(1, 20);
      // Walk gently to edge before col 3
      sim.dispatchKey('keydown', 'ArrowRight');
      for (let i = 0; i < 10; i++) {
        sim.stepFrames(1, 10);
        if (eng.getState().playerX >= 122) break;
      }
      sim.dispatchKey('keyup', 'ArrowRight');
      assert.ok(eng.getState().playerX >= 120 && eng.getState().playerX <= 128);

      // Jump straight up under overhang corner, then alternate Left/Right
      eng.jump();
      let prevX = eng.getState().playerX;
      for (let f = 0; f < 40; f++) {
        if (f === 8) sim.dispatchKey('keydown', 'ArrowLeft');
        if (f === 12) {
          sim.dispatchKey('keyup', 'ArrowLeft');
          sim.dispatchKey('keydown', 'ArrowRight');
        }
        sim.stepFrames(1, 20);
        const st = eng.getState();
        const stepDx = Math.abs(st.playerX - prevX);
        assert.ok(
          stepDx <= 15,
          `Frame ${f}: Hero horizontal delta ${stepDx.toFixed(2)}px must never teleport from shoulder headbonk`,
        );
        // Never allow torso to embed into col 3 row 7 when overlapping its X range
        if (st.playerX + 16 > 135 && st.playerX - 16 < 180) {
          const hitHApprox = 70;
          const headY = st.playerY - hitHApprox;
          assert.ok(
            headY >= 359 || st.playerY <= 316,
            `Frame ${f}: Hero headY=${headY.toFixed(1)} must never clip inside ceiling [315..360]`,
          );
        }
        prevX = st.playerX;
      }
    } finally {
      eng.destroy();
    }
  } finally {
    sim.restore();
  }
});

test('Physics regression: rising vertical moving cloud stops cleanly below static ceiling without crushing hero inside wall', () => {
  const sim = createPhysicsHarness();
  try {
    const cells: TilemapCell[] = [
      // Vertical moving cloud at col 3,4 row 8 moving up 3 cells (up to row 5 = 225px)
      {
        col: 3,
        row: 8,
        kind: 'solid',
        category: 'platform',
        ref: 'preset:tile:cloud-moving',
        platformConfig: { type: 'moving', direction: 'vertical', distanceCells: 3, speedPxSec: 120 },
      },
      {
        col: 4,
        row: 8,
        kind: 'solid',
        category: 'platform',
        ref: 'preset:tile:cloud-moving',
        platformConfig: { type: 'moving', direction: 'vertical', distanceCells: 3, speedPxSec: 120 },
      },
      // Static ceiling right above hero's ride path at col 3 row 5 (y = 225..270)
      { col: 3, row: 5, kind: 'solid', category: 'platform', ref: 'preset:tile:set:stone' },
    ];
    const proj = makeProject(cells, { col: 3, row: 7 });
    const eng = sim.engineNs.createRunnerEngine({
      canvas: sim.mockCanvas,
      config: proj.runnerGame,
      assetUrls: {},
      initialState: 'playing',
    });

    try {
      const startX = eng.getState().playerX;
      for (let f = 0; f < 90; f++) {
        sim.stepFrames(1, 20);
        const st = eng.getState();
        const headY = st.playerY - 70;
        assert.ok(
          headY >= 269,
          `Frame ${f}: Rising cloud must not shove hero head (headY=${headY.toFixed(1)}) into ceiling bottom (270)`,
        );
        assert.ok(
          Math.abs(st.playerX - startX) < 5,
          `Frame ${f}: Hero X (${st.playerX}) must remain stable when blocked by overhead ceiling`,
        );
      }
    } finally {
      eng.destroy();
    }
  } finally {
    sim.restore();
  }
});

test('Physics regression: disappearing platform delays respawn until overlapping hero clears tile', () => {
  const sim = createPhysicsHarness();
  try {
    const cells: TilemapCell[] = [
      { col: 2, row: 10, kind: 'solid', category: 'surface', ref: 'preset:tile:grass' },
      { col: 3, row: 10, kind: 'solid', category: 'surface', ref: 'preset:tile:grass' },
      // Floor safely below disappearing platform so hero can overlap disappearing cell without abyss death
      { col: 4, row: 11, kind: 'solid', category: 'surface', ref: 'preset:tile:grass' },
      { col: 5, row: 11, kind: 'solid', category: 'surface', ref: 'preset:tile:grass' },
      { col: 6, row: 11, kind: 'solid', category: 'surface', ref: 'preset:tile:grass' },
      {
        col: 4,
        row: 9,
        kind: 'solid',
        category: 'platform',
        ref: 'preset:tile:set:cloud',
        platformConfig: { type: 'disappearing', fadeDelaySec: 0.16, respawnDelaySec: 0.5 },
      },
    ];
    const proj = makeProject(cells, { col: 4, row: 8 });
    const eng = sim.engineNs.createRunnerEngine({
      canvas: sim.mockCanvas,
      config: proj.runnerGame,
      assetUrls: {},
      initialState: 'playing',
    });

    try {
      // Wait for tile (4,9) to trigger and disappear (0.16s), letting hero drop onto (4,11) while torso overlaps (4,9)
      sim.stepFrames(20, 20);
      const tileGone = eng.getState().solidTiles.find((t) => t.col === 4 && t.row === 9)!;
      assert.equal(tileGone.isSolidActive, false, 'Disappearing cloud vanishes after fadeDelaySec');

      // Wait well past respawnDelaySec (0.5s) while hero still stands directly in col 4 overlapping row 9
      sim.stepFrames(40, 20);
      assert.equal(
        tileGone.isSolidActive,
        false,
        'Disappearing cloud must NOT respawn while hero overlaps its cell',
      );

      // Walk right to col 6 so hero clears tile (4,9), then step 0.2s
      sim.dispatchKey('keydown', 'ArrowRight');
      sim.stepFrames(35, 20);
      sim.dispatchKey('keyup', 'ArrowRight');
      assert.equal(
        tileGone.isSolidActive,
        true,
        'Disappearing cloud respawns cleanly once hero is no longer overlapping it',
      );
    } finally {
      eng.destroy();
    }
  } finally {
    sim.restore();
  }
});

test('Physics regression: hero falls immediately upon stepping off static or moving platform edge', () => {
  const sim = createPhysicsHarness();
  try {
    // Static platform cols 2..4 at row 8 -> right edge at x = 5 * 45 = 225
    const staticCells: TilemapCell[] = [
      { col: 2, row: 8, kind: 'solid', category: 'platform', ref: 'preset:tile:grass' },
      { col: 3, row: 8, kind: 'solid', category: 'platform', ref: 'preset:tile:grass' },
      { col: 4, row: 8, kind: 'solid', category: 'platform', ref: 'preset:tile:grass' },
    ];
    const staticProj = makeProject(staticCells, { col: 4, row: 7 });
    const engStatic = sim.engineNs.createRunnerEngine({
      canvas: sim.mockCanvas,
      config: staticProj.runnerGame,
      assetUrls: {},
      initialState: 'playing',
    });

    try {
      sim.dispatchKey('keydown', 'ArrowRight');
      let fellAtX: number | null = null;
      for (let i = 0; i < 40; i++) {
        sim.stepFrames(1, 10);
        const st = engStatic.getState();
        if (!st.isGrounded && st.playerVy > 0) {
          fellAtX = st.playerX;
          break;
        }
      }
      assert.ok(fellAtX !== null, 'Hero must fall after walking past static platform edge');
      assert.ok(
        fellAtX >= 238 && fellAtX <= 245,
        `Hero must stay supported while invisible box overlaps edge x=225 and fall immediately once box clears it (fell at x=${fellAtX})`,
      );
      sim.dispatchKey('keyup', 'ArrowRight');
    } finally {
      engStatic.destroy();
    }

    // Moving cloud at cols 2..3 row 8 -> right edge at x = 4 * 45 = 180 (vertical movement keeps x=180)
    const movingCells: TilemapCell[] = [
      {
        col: 2,
        row: 8,
        kind: 'solid',
        category: 'platform',
        ref: 'preset:tile:cloud-moving',
        platformConfig: { type: 'moving', direction: 'vertical', distanceCells: 2, speedPxSec: 40 },
      },
      {
        col: 3,
        row: 8,
        kind: 'solid',
        category: 'platform',
        ref: 'preset:tile:cloud-moving',
        platformConfig: { type: 'moving', direction: 'vertical', distanceCells: 2, speedPxSec: 40 },
      },
    ];
    const movingProj = makeProject(movingCells, { col: 3, row: 7 });
    const engMoving = sim.engineNs.createRunnerEngine({
      canvas: sim.mockCanvas,
      config: movingProj.runnerGame,
      assetUrls: {},
      initialState: 'playing',
    });

    try {
      sim.dispatchKey('keydown', 'ArrowRight');
      let fellMovingAtX: number | null = null;
      for (let i = 0; i < 40; i++) {
        sim.stepFrames(1, 10);
        const st = engMoving.getState();
        if (!st.isGrounded && st.playerVy > 0) {
          fellMovingAtX = st.playerX;
          break;
        }
      }
      assert.ok(fellMovingAtX !== null, 'Hero must fall after walking past moving cloud edge');
      assert.ok(
        fellMovingAtX >= 193 && fellMovingAtX <= 200,
        `Hero must stay supported while invisible box overlaps moving cloud edge x=180 and fall once box clears it (fell at x=${fellMovingAtX})`,
      );
      sim.dispatchKey('keyup', 'ArrowRight');
    } finally {
      engMoving.destroy();
    }
  } finally {
    sim.restore();
  }
});

test('Physics regression: jumping on solid platform under overhang, horizontal moving cloud, rising cloud beside wall, or wide span never falls without a pit', () => {
  const sim = createPhysicsHarness();
  try {
    // 1. Ceiling bonk on solid platform/ground must recompute yMaxRow and never tunnel hero through floor
    for (const charScale of [1.32, 1.33, 1.34]) {
      const bonkCells: TilemapCell[] = [
        { col: 2, row: 10, kind: 'solid', category: 'surface', ref: 'preset:tile:grass' },
        { col: 3, row: 10, kind: 'solid', category: 'surface', ref: 'preset:tile:grass' },
        { col: 4, row: 10, kind: 'solid', category: 'surface', ref: 'preset:tile:grass' },
        { col: 3, row: 7, kind: 'solid', category: 'platform', ref: 'preset:tile:set:stone' },
      ];
      const bonkProj = makeProject(bonkCells, { col: 3, row: 9 });
      bonkProj.runnerGame.character.scale = charScale;
      const engBonk = sim.engineNs.createRunnerEngine({
        canvas: sim.mockCanvas,
        config: bonkProj.runnerGame,
        assetUrls: {},
        initialState: 'playing',
      });
      try {
        sim.stepFrames(2, 20);
        engBonk.jump();
        sim.stepFrames(45, 20);
        const st = engBonk.getState();
        assert.equal(st.lives, 3, `charScale=${charScale}: hero must not fall through solid floor after ceiling bonk`);
        assert.equal(st.isGrounded, true, `charScale=${charScale}: hero must land cleanly on solid floor`);
        assert.equal(st.playerY, 450, `charScale=${charScale}: hero Y must stay on row 10 top (450px)`);
      } finally {
        engBonk.destroy();
      }
    }

    // 2. Vertical jump from a horizontal moving cloud keeps platform carry and lands back on the cloud
    const horizCells: TilemapCell[] = [
      {
        col: 10,
        row: 8,
        kind: 'solid',
        category: 'platform',
        ref: 'preset:tile:cloud-moving',
        platformConfig: { type: 'moving', direction: 'right', distanceCells: 6, speedPxSec: 150 },
      },
      {
        col: 11,
        row: 8,
        kind: 'solid',
        category: 'platform',
        ref: 'preset:tile:cloud-moving',
        platformConfig: { type: 'moving', direction: 'right', distanceCells: 6, speedPxSec: 150 },
      },
      {
        col: 12,
        row: 8,
        kind: 'solid',
        category: 'platform',
        ref: 'preset:tile:cloud-moving',
        platformConfig: { type: 'moving', direction: 'right', distanceCells: 6, speedPxSec: 150 },
      },
    ];
    const horizProj = makeProject(horizCells, { col: 11, row: 7 });
    const engHoriz = sim.engineNs.createRunnerEngine({
      canvas: sim.mockCanvas,
      config: horizProj.runnerGame,
      assetUrls: {},
      initialState: 'playing',
    });
    try {
      sim.stepFrames(3, 20);
      engHoriz.jump();
      sim.stepFrames(60, 20);
      const st = engHoriz.getState();
      assert.equal(st.lives, 3, 'Hero jumping vertically on horizontal moving cloud must not fall into abyss');
      assert.equal(st.isGrounded, true, 'Hero must land back on horizontal moving cloud');
      assert.ok(st.ridingPlatformId !== null, 'Hero must re-attach to horizontal moving cloud on landing');
    } finally {
      engHoriz.destroy();
    }

    // 3. Rising vertical cloud beside a side block must stay solid rather than dropping hero through
    const sideWallCells: TilemapCell[] = [
      {
        col: 3,
        row: 8,
        kind: 'solid',
        category: 'platform',
        ref: 'preset:tile:cloud-moving',
        platformConfig: { type: 'moving', direction: 'vertical', distanceCells: 3, speedPxSec: 120 },
      },
      {
        col: 4,
        row: 8,
        kind: 'solid',
        category: 'platform',
        ref: 'preset:tile:cloud-moving',
        platformConfig: { type: 'moving', direction: 'vertical', distanceCells: 3, speedPxSec: 120 },
      },
      { col: 2, row: 7, kind: 'solid', category: 'platform', ref: 'preset:tile:set:stone' },
    ];
    const sideProj = makeProject(sideWallCells, { col: 3, row: 7 });
    const engSide = sim.engineNs.createRunnerEngine({
      canvas: sim.mockCanvas,
      config: sideProj.runnerGame,
      assetUrls: {},
      initialState: 'playing',
    });
    try {
      sim.stepFrames(2, 20);
      engSide.getState().playerX = 145;
      sim.stepFrames(40, 20);
      const st = engSide.getState();
      assert.equal(st.lives, 3, 'Side block adjacent to rising cloud must never drop hero through the cloud');
      assert.equal(st.isGrounded, true, 'Hero must remain grounded on rising cloud beside side block');
    } finally {
      engSide.destroy();
    }

    // 4. spanCols > 1 anchor cell without explicit isSpanPart siblings remains solid across all spanned columns
    const spanCells: TilemapCell[] = [
      {
        col: 3,
        row: 9,
        kind: 'solid',
        category: 'platform',
        ref: 'preset:tile:plat-long',
        spanCols: 3,
        anchorCol: 3,
        isSpanPart: false,
      },
    ];
    const spanProj = makeProject(spanCells, { col: 5, row: 8 });
    const engSpan = sim.engineNs.createRunnerEngine({
      canvas: sim.mockCanvas,
      config: spanProj.runnerGame,
      assetUrls: {},
      initialState: 'playing',
    });
    try {
      sim.stepFrames(5, 20);
      engSpan.jump();
      sim.stepFrames(50, 20);
      const st = engSpan.getState();
      assert.equal(st.lives, 3, 'Hero jumping on trailing column of spanCols=3 platform must not fall through');
      assert.equal(st.isGrounded, true, 'Trailing column of spanCols=3 platform must remain solid');
      assert.equal(st.playerY, 405);
    } finally {
      engSpan.destroy();
    }
  } finally {
    sim.restore();
  }
});

test('Edge jump (coyote time) and airborne ledge-catch land cleanly on nearby higher staggered platforms without falling or snagging', () => {
  const sim = createPhysicsHarness();
  try {
    // Lower platform P1: cols 2..4 row 9 (x: 90..225, top y: 405)
    // Nearby higher platform P2: cols 6..8 row 8 (x: 270..405, top y: 360)
    const staggeredCells: TilemapCell[] = [
      { col: 2, row: 9, kind: 'solid', category: 'platform', ref: 'preset:tile:set:stone' },
      { col: 3, row: 9, kind: 'solid', category: 'platform', ref: 'preset:tile:set:stone' },
      { col: 4, row: 9, kind: 'solid', category: 'platform', ref: 'preset:tile:set:stone' },
      { col: 6, row: 8, kind: 'solid', category: 'platform', ref: 'preset:tile:set:stone' },
      { col: 7, row: 8, kind: 'solid', category: 'platform', ref: 'preset:tile:set:stone' },
      { col: 8, row: 8, kind: 'solid', category: 'platform', ref: 'preset:tile:set:stone' },
    ];

    // 1. Stepping slightly past P1's edge (x=228..244) and jumping within coyote time reaches P2
    for (const jumpAtX of [228, 236, 244]) {
      const proj = makeProject(staggeredCells, { col: 3, row: 8 });
      const eng = sim.engineNs.createRunnerEngine({
        canvas: sim.mockCanvas,
        config: proj.runnerGame,
        assetUrls: {},
        initialState: 'playing',
      });
      try {
        sim.stepFrames(3, 20);
        sim.dispatchKey('keydown', 'ArrowRight');
        let jumped = false;
        for (let f = 0; f < 90; f++) {
          sim.stepFrames(1, 20);
          const st = eng.getState();
          if (!jumped && st.playerX >= jumpAtX) {
            eng.jump();
            jumped = true;
          }
          if (jumped && st.isGrounded && st.playerY === 360 && f > 15) {
            break;
          }
        }
        sim.dispatchKey('keyup', 'ArrowRight');
        const st = eng.getState();
        assert.equal(jumped, true, `Should reach x=${jumpAtX} and trigger edge jump`);
        assert.equal(st.lives, 3, `Edge jump at x=${jumpAtX} must not fall into abyss`);
        assert.equal(st.isGrounded, true, `Edge jump at x=${jumpAtX} must land on higher platform`);
        assert.equal(st.playerY, 360, `Edge jump at x=${jumpAtX} must land on row 8 top (y=360)`);
      } finally {
        eng.destroy();
      }
    }

    // 2. Walking off P1 without jumping must fall cleanly past edge=225 with zero backward bounce
    {
      const proj = makeProject(staggeredCells, { col: 3, row: 8 });
      const eng = sim.engineNs.createRunnerEngine({
        canvas: sim.mockCanvas,
        config: proj.runnerGame,
        assetUrls: {},
        initialState: 'playing',
      });
      try {
        sim.stepFrames(3, 20);
        sim.dispatchKey('keydown', 'ArrowRight');
        let prevX = eng.getState().playerX;
        let sawDropPastEdge = false;
        for (let f = 0; f < 30; f++) {
          sim.stepFrames(1, 20);
          const st = eng.getState();
          if (st.playerY > 405 && !st.isGrounded) {
            sawDropPastEdge = true;
          }
          assert.ok(
            st.playerX >= prevX - 0.01,
            `Walk-off must not bounce backward (frame ${f}: ${prevX} -> ${st.playerX})`,
          );
          prevX = st.playerX;
        }
        sim.dispatchKey('keyup', 'ArrowRight');
        assert.equal(sawDropPastEdge, true, 'Walking off P1 without jumping must still fall off the edge');
      } finally {
        eng.destroy();
      }
    }

    // 3. Airborne ledge-catch: falling onto P2 left corner (x=260..268) catches top y=360 cleanly
    for (const dropX of [260, 264, 268]) {
      const proj = makeProject(staggeredCells, { col: 6, row: 6 });
      const eng = sim.engineNs.createRunnerEngine({
        canvas: sim.mockCanvas,
        config: proj.runnerGame,
        assetUrls: {},
        initialState: 'playing',
      });
      try {
        const st0 = eng.getState();
        st0.playerX = dropX;
        st0.playerY = 352;
        st0.playerVy = 120;
        st0.isGrounded = false;
        sim.stepFrames(25, 20);
        const st = eng.getState();
        assert.equal(st.lives, 3, `Corner drop at x=${dropX} must catch P2 ledge`);
        assert.equal(st.isGrounded, true, `Corner drop at x=${dropX} must settle grounded on P2`);
        assert.equal(st.playerY, 360, `Corner drop at x=${dropX} must rest on row 8 top (y=360)`);
      } finally {
        eng.destroy();
      }
    }

    // 4. Sliding down alongside a 2-tile vertical wall while holding Right must not snag on the lower wall tile
    const tallWallCells: TilemapCell[] = [
      { col: 3, row: 9, kind: 'solid', category: 'platform', ref: 'preset:tile:set:stone' },
      { col: 4, row: 9, kind: 'solid', category: 'platform', ref: 'preset:tile:set:stone' },
      { col: 6, row: 7, kind: 'solid', category: 'platform', ref: 'preset:tile:set:stone' },
      { col: 6, row: 8, kind: 'solid', category: 'platform', ref: 'preset:tile:set:stone' },
      { col: 7, row: 7, kind: 'solid', category: 'platform', ref: 'preset:tile:set:stone' },
    ];
    {
      const proj = makeProject(tallWallCells, { col: 5, row: 6 });
      const eng = sim.engineNs.createRunnerEngine({
        canvas: sim.mockCanvas,
        config: proj.runnerGame,
        assetUrls: {},
        initialState: 'playing',
      });
      try {
        const st0 = eng.getState();
        st0.playerX = 252;
        st0.playerY = 345;
        st0.playerVy = 60;
        st0.isGrounded = false;
        sim.dispatchKey('keydown', 'ArrowRight');
        sim.stepFrames(20, 20);
        sim.dispatchKey('keyup', 'ArrowRight');
        const st = eng.getState();
        assert.ok(
          st.playerY > 360,
          `Falling alongside vertical wall col 6 rows 7..8 must pass row 8 without snagging (got y=${st.playerY})`,
        );
      } finally {
        eng.destroy();
      }
    }

    // 5. Jumping right while hugging a tall step (col 5 row 7) lands cleanly on top (y=315)
    {
      const stepCells: TilemapCell[] = [
        { col: 3, row: 9, kind: 'solid', category: 'platform', ref: 'preset:tile:set:stone' },
        { col: 4, row: 9, kind: 'solid', category: 'platform', ref: 'preset:tile:set:stone' },
        { col: 5, row: 7, kind: 'solid', category: 'platform', ref: 'preset:tile:set:stone' },
        { col: 6, row: 7, kind: 'solid', category: 'platform', ref: 'preset:tile:set:stone' },
        { col: 7, row: 7, kind: 'solid', category: 'platform', ref: 'preset:tile:set:stone' },
        { col: 8, row: 7, kind: 'solid', category: 'platform', ref: 'preset:tile:set:stone' },
      ];
      const proj = makeProject(stepCells, { col: 4, row: 8 });
      const eng = sim.engineNs.createRunnerEngine({
        canvas: sim.mockCanvas,
        config: proj.runnerGame,
        assetUrls: {},
        initialState: 'playing',
      });
      try {
        sim.stepFrames(3, 20);
        sim.dispatchKey('keydown', 'ArrowRight');
        sim.stepFrames(10, 20);
        eng.jump();
        for (let f = 0; f < 50; f++) {
          sim.stepFrames(1, 20);
          const st = eng.getState();
          if (f > 5 && st.isGrounded && st.playerY === 315) {
            sim.dispatchKey('keyup', 'ArrowRight');
          }
        }
        sim.dispatchKey('keyup', 'ArrowRight');
        const st = eng.getState();
        assert.equal(st.lives, 3, 'Jump hugging tall nearby step must not fall');
        assert.equal(st.isGrounded, true, 'Hero must land on tall nearby step');
        assert.equal(st.playerY, 315, 'Hero must stand on row 7 top (y=315)');
      } finally {
        eng.destroy();
      }
    }
  } finally {
    sim.restore();
  }
});

test('Jump landing regression: airborne corner hitbox overlap, top-lip graze, sub-pixel overshoot, and descending cloud never drop hero past platform', () => {
  const sim = createPhysicsHarness();
  try {
    // Platform at cols 6..8 row 8 -> x = 270..405, top y = 360
    const cells: TilemapCell[] = [
      { col: 2, row: 9, kind: 'solid', category: 'platform', ref: 'preset:tile:grass' },
      { col: 6, row: 8, kind: 'solid', category: 'platform', ref: 'preset:tile:set:stone' },
      { col: 7, row: 8, kind: 'solid', category: 'platform', ref: 'preset:tile:set:stone' },
      { col: 8, row: 8, kind: 'solid', category: 'platform', ref: 'preset:tile:set:stone' },
    ];

    // 1. Stationary corner descent where core foot/leg overlaps tile edge x=270 (x=260..264)
    for (const cornerX of [260, 262, 264]) {
      const proj = makeProject(cells, { col: 6, row: 6 });
      const eng = sim.engineNs.createRunnerEngine({
        canvas: sim.mockCanvas,
        config: proj.runnerGame,
        assetUrls: {},
        initialState: 'playing',
      });
      try {
        const st0 = eng.getState();
        st0.playerX = cornerX;
        st0.playerY = 356;
        st0.playerVy = 120;
        st0.playerVx = 0;
        st0.isGrounded = false;
        sim.stepFrames(15, 16);
        const st = eng.getState();
        assert.equal(st.lives, 3, `Corner overlap x=${cornerX} must not fall past platform`);
        assert.equal(st.isGrounded, true, `Corner overlap x=${cornerX} must land on platform`);
        assert.equal(st.playerY, 360, `Corner overlap x=${cornerX} must rest on row 8 top (y=360)`);
      } finally {
        eng.destroy();
      }
    }

    // 2. Diagonal jump grazing top 4px lip of platform corner (x=250 -> moving right at y=364, vy=40)
    {
      const proj = makeProject(cells, { col: 2, row: 8 });
      const eng = sim.engineNs.createRunnerEngine({
        canvas: sim.mockCanvas,
        config: proj.runnerGame,
        assetUrls: {},
        initialState: 'playing',
      });
      try {
        const st0 = eng.getState();
        st0.playerX = 250;
        st0.playerY = 364;
        st0.playerVx = 240;
        st0.playerVy = 40;
        st0.isGrounded = false;
        sim.dispatchKey('keydown', 'ArrowRight');
        sim.stepFrames(12, 16);
        sim.dispatchKey('keyup', 'ArrowRight');
        const st = eng.getState();
        assert.equal(st.lives, 3, 'Top-lip graze during jump must step onto platform instead of dropping');
        assert.equal(st.isGrounded, true);
        assert.equal(st.playerY, 360);
      } finally {
        eng.destroy();
      }
    }

    // 3. Core sub-pixel overshoot (preMoveBottom = tileTop + 1.8) must catch instead of tunneling through
    {
      const proj = makeProject(cells, { col: 7, row: 6 });
      const eng = sim.engineNs.createRunnerEngine({
        canvas: sim.mockCanvas,
        config: proj.runnerGame,
        assetUrls: {},
        initialState: 'playing',
      });
      try {
        const st0 = eng.getState();
        st0.playerX = 337;
        st0.playerY = 361.8;
        st0.playerVy = 160;
        st0.isGrounded = false;
        sim.stepFrames(10, 16);
        const st = eng.getState();
        assert.equal(st.lives, 3);
        assert.equal(st.isGrounded, true);
        assert.equal(st.playerY, 360);
      } finally {
        eng.destroy();
      }
    }

    // 4. Descending vertical moving cloud must catch jumping hero cleanly without falling through
    {
      const mpCells: TilemapCell[] = [
        {
          col: 6,
          row: 7,
          kind: 'solid',
          category: 'platform',
          ref: 'preset:tile:cloud-moving',
          spanCols: 2,
          anchorCol: 6,
          platformConfig: { type: 'moving', direction: 'vertical', distanceCells: 2, speedPxSec: 90 },
        },
      ];
      const proj = makeProject(mpCells, { col: 6, row: 5 });
      const eng = sim.engineNs.createRunnerEngine({
        canvas: sim.mockCanvas,
        config: proj.runnerGame,
        assetUrls: {},
        initialState: 'playing',
      });
      try {
        sim.stepFrames(8, 20); // let cloud move downward
        const mp = eng.getState().movingPlatforms[0];
        const st0 = eng.getState();
        st0.playerX = mp.x + 45;
        st0.playerY = mp.y + 1.5;
        st0.playerVy = 180;
        st0.isGrounded = false;
        sim.stepFrames(12, 20);
        const st = eng.getState();
        assert.equal(st.lives, 3, 'Hero landing on descending vertical cloud must not fall through');
        assert.equal(st.isGrounded, true);
        assert.ok(st.ridingPlatformId !== null);
      } finally {
        eng.destroy();
      }
    }

    // 5. Cloud obstacle + lower platform (row 10) + higher adjacent right platform (row 8):
    //    Falling down in the chute/gap next to row 8 (including under an overhead cloud) must descend cleanly to row 10
    //    without teleporting onto row 8 or hover-stuttering in mid-air.
    {
      const chuteCells: TilemapCell[] = [
        // Upper cloud on left & overhead
        { col: 4, row: 6, kind: 'solid', category: 'platform', ref: 'preset:tile:cloud-soft' },
        { col: 6, row: 6, kind: 'solid', category: 'platform', ref: 'preset:tile:cloud-soft' },
        // Lower target platform across cols 4..6, row 10 (y=450)
        { col: 4, row: 10, kind: 'solid', category: 'surface', ref: 'preset:tile:grass' },
        { col: 5, row: 10, kind: 'solid', category: 'surface', ref: 'preset:tile:grass' },
        { col: 6, row: 10, kind: 'solid', category: 'surface', ref: 'preset:tile:grass' },
        // Higher adjacent platform on right: cols 6..8, row 8 (x=270.., y=360)
        { col: 6, row: 8, kind: 'solid', category: 'platform', ref: 'preset:tile:set:stone' },
        { col: 7, row: 8, kind: 'solid', category: 'platform', ref: 'preset:tile:set:stone' },
        { col: 8, row: 8, kind: 'solid', category: 'platform', ref: 'preset:tile:set:stone' },
      ];
      // 5a: Falling inside col 5 gap (x=248..254) even while steering slightly or falling past y=360
      for (const testCase of [
        { x: 252, y: 345, vy: 180, holdKey: 'ArrowRight' as const, label: 'falling past wall while holding right' },
        { x: 254, y: 356, vy: 140, holdKey: 'ArrowLeft' as const, label: 'falling beside higher platform while steering left' },
        { x: 258, y: 357, vy: 140, holdKey: null, label: 'falling under overhead cloud where inward nudge is blocked' },
      ]) {
        const proj = makeProject(chuteCells, { col: 4, row: 5 });
        const eng = sim.engineNs.createRunnerEngine({
          canvas: sim.mockCanvas,
          config: proj.runnerGame,
          assetUrls: {},
          initialState: 'playing',
        });
        try {
          const st0 = eng.getState();
          st0.playerX = testCase.x;
          st0.playerY = testCase.y;
          st0.playerVy = testCase.vy;
          st0.isGrounded = false;
          if (testCase.holdKey) sim.dispatchKey('keydown', testCase.holdKey);
          let keyReleased = false;
          for (let f = 0; f < 35; f++) {
            sim.stepFrames(1, 16);
            const cur = eng.getState();
            if (testCase.holdKey && !keyReleased && cur.playerY > 385) {
              sim.dispatchKey('keyup', testCase.holdKey);
              keyReleased = true;
            }
            assert.ok(
              !(cur.isGrounded && cur.playerY === 360),
              `${testCase.label}: must NOT snap/hover on higher right platform y=360 (frame ${f}, x=${cur.playerX.toFixed(1)})`,
            );
          }
          if (testCase.holdKey && !keyReleased) sim.dispatchKey('keyup', testCase.holdKey);
          const finalSt = eng.getState();
          assert.equal(finalSt.isGrounded, true, `${testCase.label}: must land cleanly on lower platform`);
          assert.equal(finalSt.playerY, 450, `${testCase.label}: must reach lower platform row 10 (y=450)`);
        } finally {
          eng.destroy();
        }
      }
    }
  } finally {
    sim.restore();
  }
});

test('Wooden bridge (1x1 diagonal/isolated) landing: stops cleanly without edge slide-off or razor-thin overhang', () => {
  const sim = createPhysicsHarness();
  try {
    // 1. Isolated 1x1 wooden bridge at col 4 row 8 (x=180..225, y=360) over abyss
    const isolatedWood: TilemapCell[] = [
      { col: 4, row: 8, kind: 'solid', category: 'platform', ref: 'preset:tile:wood' },
    ];
    for (const dropX of [168, 174, 180, 195, 210, 215, 218, 220]) {
      const proj = makeProject(isolatedWood, { col: 4, row: 7 });
      const eng = sim.engineNs.createRunnerEngine({
        canvas: sim.mockCanvas,
        config: proj.runnerGame,
        assetUrls: {},
        initialState: 'playing',
      });
      try {
        const st0 = eng.getState();
        st0.playerX = dropX;
        st0.playerY = 352;
        st0.playerVx = 240;
        st0.playerVy = 140;
        st0.isGrounded = false;
        sim.stepFrames(40, 20);
        const st = eng.getState();
        assert.equal(st.lives, 3, `Isolated 1x1 wood drop x=${dropX} must not slide off into abyss`);
        assert.equal(st.isGrounded, true, `Isolated 1x1 wood drop x=${dropX} must remain grounded`);
        assert.equal(st.playerY, 360, `Isolated 1x1 wood drop x=${dropX} must stay at row 8 top`);
        assert.equal(st.playerVx, 0, `Isolated 1x1 wood drop x=${dropX} must stop cleanly on release`);
        assert.ok(
          st.playerX >= 186 && st.playerX <= 219,
          `Isolated 1x1 wood drop x=${dropX} must settle safely inside [186..219], got x=${st.playerX.toFixed(1)}`,
        );
      } finally {
        eng.destroy();
      }
    }

    // 2. Diagonal 1x1 wooden bridge staircase flanked by grass & cloud (exact user layout)
    const staircaseCells: TilemapCell[] = [
      { col: 1, row: 10, kind: 'solid', category: 'surface', ref: 'preset:tile:grass' },
      { col: 2, row: 10, kind: 'solid', category: 'platform', ref: 'preset:tile:wood' },
      { col: 3, row: 9, kind: 'solid', category: 'platform', ref: 'preset:tile:wood' },
      { col: 4, row: 8, kind: 'solid', category: 'platform', ref: 'preset:tile:wood' },
      { col: 5, row: 9, kind: 'solid', category: 'platform', ref: 'preset:tile:wood' },
      { col: 6, row: 10, kind: 'solid', category: 'platform', ref: 'preset:tile:wood' },
      { col: 7, row: 10, kind: 'solid', category: 'platform', ref: 'preset:tile:cloud-soft' },
    ];
    for (const relX of [175, 185, 195]) {
      const proj = makeProject(staircaseCells, { col: 3, row: 8 });
      const eng = sim.engineNs.createRunnerEngine({
        canvas: sim.mockCanvas,
        config: proj.runnerGame,
        assetUrls: {},
        initialState: 'playing',
      });
      try {
        sim.stepFrames(2, 20);
        sim.dispatchKey('keydown', 'ArrowRight');
        eng.jump();
        let released = false;
        for (let f = 0; f < 50; f++) {
          sim.stepFrames(1, 20);
          const cur = eng.getState();
          if (!released && cur.playerX >= relX) {
            sim.dispatchKey('keyup', 'ArrowRight');
            released = true;
          }
        }
        sim.dispatchKey('keyup', 'ArrowRight');
        const st = eng.getState();
        assert.equal(st.lives, 3, `Staircase jump relX=${relX} must not fall off wood bridge`);
        assert.equal(st.isGrounded, true, `Staircase jump relX=${relX} must settle grounded`);
        assert.equal(st.playerY, 360, `Staircase jump relX=${relX} must rest on peak 1x1 bridge (y=360)`);
        assert.ok(
          st.playerX >= 186 && st.playerX <= 219,
          `Staircase jump relX=${relX} must stay inside [186..219] instead of teetering past edge (got ${st.playerX.toFixed(1)})`,
        );
      } finally {
        eng.destroy();
      }
    }

    // 3. Standing / walking near edge of 1x1 wooden bridge (180..225): invisible box keeps hero grounded
    //    at 6..12px past tile edge while box still overlaps bridge, and drops cleanly once box clears it.
    for (const edgeOffset of [-12, -8, 8, 12]) {
      const proj = makeProject(isolatedWood, { col: 4, row: 7 });
      const eng = sim.engineNs.createRunnerEngine({
        canvas: sim.mockCanvas,
        config: proj.runnerGame,
        assetUrls: {},
        initialState: 'playing',
      });
      try {
        const edgeX = edgeOffset < 0 ? 180 + edgeOffset : 225 + edgeOffset;
        const st0 = eng.getState();
        st0.playerX = edgeX;
        st0.playerY = 360;
        st0.playerVx = 0;
        st0.playerVy = 0;
        st0.isGrounded = true;
        sim.stepFrames(20, 20);
        const st = eng.getState();
        assert.equal(st.lives, 3, `1x1 wood edge x=${edgeX} must keep hero supported by invisible box`);
        assert.equal(st.isGrounded, true, `1x1 wood edge x=${edgeX} must remain grounded while box overlaps`);
        assert.equal(st.playerY, 360, `1x1 wood edge x=${edgeX} must remain on top row 8 (y=360)`);
      } finally {
        eng.destroy();
      }
    }
    {
      const proj = makeProject(isolatedWood, { col: 4, row: 7 });
      const eng = sim.engineNs.createRunnerEngine({
        canvas: sim.mockCanvas,
        config: proj.runnerGame,
        assetUrls: {},
        initialState: 'playing',
      });
      try {
        sim.dispatchKey('keydown', 'ArrowRight');
        let fellX: number | null = null;
        for (let f = 0; f < 45; f++) {
          sim.stepFrames(1, 10);
          const st = eng.getState();
          if (!st.isGrounded && st.playerVy > 0) {
            fellX = st.playerX;
            break;
          }
        }
        sim.dispatchKey('keyup', 'ArrowRight');
        assert.ok(fellX !== null && fellX >= 238 && fellX <= 245, `Hero walking past 1x1 wood right edge must drop once box clears 225+14 (got ${fellX})`);
      } finally {
        eng.destroy();
      }
    }

    // 4. Outer box corner landing on 1x1 wooden bridge while briefly holding movement key at touchdown
    for (const cornerCase of [
      { x: 165, key: 'ArrowRight' as const, label: 'left outer box corner while holding right' },
      { x: 237, key: 'ArrowLeft' as const, label: 'right outer box corner while holding left' },
    ]) {
      const proj = makeProject(isolatedWood, { col: 4, row: 7 });
      const eng = sim.engineNs.createRunnerEngine({
        canvas: sim.mockCanvas,
        config: proj.runnerGame,
        assetUrls: {},
        initialState: 'playing',
      });
      try {
        const st0 = eng.getState();
        st0.playerX = cornerCase.x;
        st0.playerY = 356;
        st0.playerVx = cornerCase.key === 'ArrowRight' ? 140 : -140;
        st0.playerVy = 120;
        st0.isGrounded = false;
        sim.dispatchKey('keydown', cornerCase.key);
        sim.stepFrames(3, 16);
        sim.dispatchKey('keyup', cornerCase.key);
        sim.stepFrames(25, 20);
        const st = eng.getState();
        assert.equal(st.lives, 3, `${cornerCase.label}: invisible box must catch 1x1 wood corner`);
        assert.equal(st.isGrounded, true, `${cornerCase.label}: must settle grounded on 1x1 wood`);
        assert.equal(st.playerY, 360, `${cornerCase.label}: must stay on top row 8 (y=360)`);
      } finally {
        eng.destroy();
      }
    }
  } finally {
    sim.restore();
  }
});

test('Asymmetric tail sprite centers feet inside invisible box on 1x1 wooden bridge', () => {
  const g = globalThis as Record<string, unknown>;
  const prev = {
    window: g.window,
    document: g.document,
    performance: g.performance,
    requestAnimationFrame: g.requestAnimationFrame,
    cancelAnimationFrame: g.cancelAnimationFrame,
    Image: g.Image,
    addEventListener: g.addEventListener,
    removeEventListener: g.removeEventListener,
    RenderiaRunnerEngine: g.RenderiaRunnerEngine,
  };

  let nowMs = 0;
  const rafState: { cb: ((t: number) => void) | null } = { cb: null };
  const mockCtx: Record<string, unknown> = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    globalAlpha: 1,
    imageSmoothingEnabled: true,
    _img: null as { src?: string } | null,
    save() {},
    restore() {},
    clearRect() {},
    fillRect() {},
    strokeRect() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    bezierCurveTo() {},
    arc() {},
    ellipse() {},
    roundRect() {},
    clip() {},
    stroke() {},
    fill() {},
    translate() {},
    scale() {},
    rotate() {},
    drawImage(img: { src?: string }) {
      mockCtx._img = img;
    },
    fillText() {},
    setLineDash() {},
    measureText: (t: string) => ({ width: String(t || '').length * 8 }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    getImageData: (_x: number, _y: number, w: number, h: number) => {
      const data = new Uint8ClampedArray(Math.max(1, w * h * 4));
      // Large tail on left (x: 4..36, y: 20..76) and narrow torso+boots on right (x: 40..56, y: 8..95)
      for (let py = 20; py <= 76; py++) {
        for (let px = 4; px <= 36; px++) {
          if (py < h && px < w) data[(py * w + px) * 4 + 3] = 255;
        }
      }
      for (let py = 8; py < h; py++) {
        for (let px = 40; px <= 56; px++) {
          if (px < w) data[(py * w + px) * 4 + 3] = 255;
        }
      }
      return { data };
    },
  };

  const mockCanvas: Record<string, unknown> = {
    width: 960,
    height: 540,
    clientWidth: 960,
    clientHeight: 540,
    getContext: () => mockCtx,
    addEventListener() {},
    removeEventListener() {},
  };

  try {
    g.window = g;
    g.document = {
      activeElement: mockCanvas,
      createElement: () => ({
        width: 64,
        height: 96,
        getContext: () => mockCtx,
      }),
    };
    g.performance = { now: () => nowMs };
    g.requestAnimationFrame = (cb: (t: number) => void) => {
      rafState.cb = cb;
      return 1;
    };
    g.cancelAnimationFrame = () => {
      rafState.cb = null;
    };
    g.Image = class FoxMockImage {
      complete = true;
      naturalWidth = 64;
      naturalHeight = 96;
      src = '';
    };
    g.addEventListener = () => {};
    g.removeEventListener = () => {};

    const runnerFn = new Function('window', `${STANDALONE_RUNNER_JS}; return window.RenderiaRunnerEngine;`);
    const engineNs = runnerFn(g) as {
      createRunnerEngine: (opts: Record<string, unknown>) => {
        getState: () => SimState & {
          lastHeroSpriteRect: { x: number; y: number; w: number; h: number } | null;
        };
        destroy: () => void;
      };
    };

    const proj = makeProject(
      [{ col: 4, row: 8, kind: 'solid', category: 'platform', ref: 'preset:tile:wood' }],
      { col: 4, row: 7 },
    );
    proj.runnerGame.character.poses.idle = 'fox://idle';
    const eng = engineNs.createRunnerEngine({
      canvas: mockCanvas,
      config: proj.runnerGame,
      assetUrls: { 'fox://idle': 'fox://idle' },
      initialState: 'playing',
    });
    try {
      for (let i = 0; i < 4; i++) {
        nowMs += 20;
        rafState.cb?.(nowMs);
      }
      const st = eng.getState();
      assert.equal(st.isGrounded, true);
      assert.equal(st.playerY, 360);
      assert.ok(st.lastHeroSpriteRect !== null, 'Sprite rect must be recorded');
      // Boots span x=40..56 (center 48.5/64 = 0.758 of image width), so rect.x + 0.75*w aligns near playerX (202.5)
      const bootCenterScreenX = st.lastHeroSpriteRect!.x + st.lastHeroSpriteRect!.w * (48.5 / 64);
      assert.ok(
        Math.abs(bootCenterScreenX - st.playerX) < 6,
        `Boots center (${bootCenterScreenX.toFixed(1)}) must align with playerX (${st.playerX.toFixed(1)}) instead of being pulled onto left tail`,
      );
    } finally {
      eng.destroy();
    }
  } finally {
    g.window = prev.window;
    g.document = prev.document;
    g.performance = prev.performance;
    g.requestAnimationFrame = prev.requestAnimationFrame;
    g.cancelAnimationFrame = prev.cancelAnimationFrame;
    g.Image = prev.Image;
    g.addEventListener = prev.addEventListener;
    g.removeEventListener = prev.removeEventListener;
    g.RenderiaRunnerEngine = prev.RenderiaRunnerEngine;
  }
});
